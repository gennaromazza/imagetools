import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { connect } from "node:net";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { DesktopAgentContent, DesktopAgentResponse } from "@photo-tools/desktop-contracts";
import { TOOL_DEFINITIONS, TOOL_NAMES, type ToolName } from "./tools.js";

export { TOOL_NAMES };

export type AgentCall = (tool: string, args: unknown) => Promise<DesktopAgentResponse>;

const STYLE_URI = "album-flow://style-guide";

type McpContent = { type: "text"; text: string } | { type: "image"; mimeType: string; data: string };

const toMcp = (content: readonly DesktopAgentContent[]): McpContent[] =>
  content.length ? content.map((part) => (part.type === "image" ? { type: "image", mimeType: part.mimeType, data: part.data } : { type: "text", text: part.text })) : [{ type: "text", text: "Fatto." }];

/** Server MCP di Album Flow: ogni strumento passa ad Album Flow tramite `call`. */
export function createAlbumFlowMcpServer(call: AgentCall, styleGuide: string, version = "0.1.0"): McpServer {
  const server = new McpServer({ name: "album-flow", version }, { instructions: "Album Flow impagina album fotografici. Leggi prima il prompt o la risorsa style_guide." });

  for (const name of TOOL_NAMES) {
    const definition = TOOL_DEFINITIONS[name as ToolName];
    server.registerTool(name, { description: definition.description, inputSchema: definition.inputSchema }, async (args: unknown) => {
      try {
        const response = await call(name, args ?? {});
        return { content: toMcp(response.content), isError: !response.ok };
      } catch (error) {
        return { content: [{ type: "text" as const, text: error instanceof Error ? error.message : "Comando non riuscito." }], isError: true };
      }
    });
  }

  const guideWithNotes = async (): Promise<string> => {
    try {
      const response = await call("get_style_notes", {});
      const notes = response.ok ? response.content.map((part) => (part.type === "text" ? part.text : "")).join("\n").trim() : "";
      // Album Flow risponde con lo Stile del fotografo già scritto per l'AI (titoli compresi).
      return notes ? `${styleGuide}\n${notes}\n` : styleGuide;
    } catch {
      return styleGuide;
    }
  };

  server.registerPrompt("style_guide", { description: "Come impaginare con Album Flow, con le note di stile del fotografo." }, async () => ({
    messages: [{ role: "user" as const, content: { type: "text" as const, text: await guideWithNotes() } }],
  }));
  server.registerResource("style_guide", STYLE_URI, { description: "Guida all'impaginazione con Album Flow", mimeType: "text/markdown" }, async (uri) => ({
    contents: [{ uri: uri.href, mimeType: "text/markdown", text: await guideWithNotes() }],
  }));
  return server;
}

// ---------------------------------------------------------------------------
// Collegamento alla pipe di Album Flow
// ---------------------------------------------------------------------------

export interface PipeCallerOptions {
  endpointFile: string;
  /** Eseguibile da avviare se Album Flow è chiuso; null = non avviarlo (build di sviluppo). */
  launchExe: string | null;
  /** Attesa massima per l'avvio di Album Flow (predefinito 30 s). */
  launchWaitMs?: number;
  /** Attesa massima per una risposta (predefinito 130 s, poco più del limite di Album Flow). */
  responseWaitMs?: number;
  /** Avvio di Album Flow (sostituibile nei test). */
  launch?: (exe: string) => void;
}

interface Endpoint { pipe: string; token: string }

const notOpen = (id: string, text: string): DesktopAgentResponse => ({ id, ok: false, content: [{ type: "text", text }] });

function readEndpoint(file: string): Endpoint | null {
  try {
    const value = JSON.parse(readFileSync(file, "utf8")) as Partial<Endpoint>;
    return typeof value.pipe === "string" && typeof value.token === "string" ? { pipe: value.pipe, token: value.token } : null;
  } catch {
    return null;
  }
}

/**
 * Una richiesta su una connessione nuova. Rifiuta solo se la pipe non risponde (Album Flow chiuso o file endpoint vecchio):
 * se la connessione cade dopo l'invio, il comando può essere già stato eseguito e non va né ripetuto né seguito da un riavvio.
 */
function sendOnce(endpoint: Endpoint, id: string, tool: string, args: unknown, waitMs: number): Promise<DesktopAgentResponse> {
  return new Promise((resolve, reject) => {
    const socket = connect(endpoint.pipe);
    let buffer = "";
    let answered = false;
    let sent = false;
    const timer = setTimeout(() => { answered = true; socket.destroy(); resolve(notOpen(id, "Album Flow non ha risposto in tempo.")); }, waitMs);
    const ended = (error: Error) => {
      clearTimeout(timer);
      if (answered) return;
      answered = true;
      if (sent) resolve(notOpen(id, "La connessione con Album Flow si è chiusa durante il comando (app chiusa o connettore spento): controlla con status e describe_spreads prima di riprovare."));
      else reject(error);
    };
    socket.setEncoding("utf8");
    socket.on("connect", () => { sent = true; socket.write(`${JSON.stringify({ token: endpoint.token, id, tool, args })}\n`); });
    socket.on("data", (chunk: string) => {
      buffer += chunk;
      let end = buffer.indexOf("\n");
      while (end >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 1);
        try {
          const response = JSON.parse(line) as DesktopAgentResponse;
          if (response.id === id || response.id === "") { answered = true; clearTimeout(timer); socket.end(); resolve(response); return; }
        } catch { /* riga illeggibile: si aspetta la prossima */ }
        end = buffer.indexOf("\n");
      }
    });
    socket.on("error", (error) => ended(error));
    socket.on("close", () => ended(new Error("Connessione chiusa da Album Flow.")));
  });
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function launch(exe: string): void {
  // L'Electron che esegue questo script ha ELECTRON_RUN_AS_NODE: Album Flow deve partire come app, non come Node.
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(exe, [], { detached: true, stdio: "ignore", env, windowsHide: false });
  child.on("error", () => undefined);
  child.unref();
}

export function createPipeCaller(options: PipeCallerOptions): AgentCall {
  const launchWaitMs = options.launchWaitMs ?? 30_000;
  const responseWaitMs = options.responseWaitMs ?? 130_000;
  return async (tool, args) => {
    const id = randomUUID();
    const attempt = async (): Promise<DesktopAgentResponse | null> => {
      const endpoint = readEndpoint(options.endpointFile);
      if (!endpoint) return null;
      try { return await sendOnce(endpoint, id, tool, args, responseWaitMs); } catch { return null; }
    };
    const first = await attempt();
    if (first) return first;
    if (!options.launchExe) return notOpen(id, "Album Flow non è aperto (o il connettore AI è spento): aprilo, accendi il connettore e riprova.");
    (options.launch ?? launch)(options.launchExe);
    const deadline = Date.now() + launchWaitMs;
    while (Date.now() < deadline) {
      await pause(1000);
      const response = await attempt();
      if (response) return response;
    }
    return notOpen(id, "Ho avviato Album Flow ma il connettore AI non risponde: controlla che sia acceso in Album Flow (Connetti) e riprova.");
  };
}
