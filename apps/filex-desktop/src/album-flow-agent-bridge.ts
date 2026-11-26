import { randomBytes, timingSafeEqual } from "node:crypto";
import { chmodSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server, type Socket } from "node:net";
import { dirname, join } from "node:path";
import type { DesktopAgentRequest, DesktopAgentResponse } from "@photo-tools/desktop-contracts";

/**
 * Canale locale del connettore AI di Album Flow: il server MCP (avviato dal client AI) si collega a questa pipe e
 * manda una riga JSON per comando, con il gettone letto dal file endpoint. Nessuna porta di rete.
 */

export interface AgentBridgeOptions {
  pipePath: string;
  endpointFile: string;
  forward: (request: DesktopAgentRequest) => Promise<DesktopAgentResponse>;
  /** Tempo massimo per un comando (predefinito 120 s). */
  timeoutMs?: number;
  onActivity?: (tool: string) => void;
}

export interface AgentBridge {
  close(): Promise<void>;
  status(): { listening: boolean; clientConnected: boolean; lastAction: string | null };
}

const DEFAULT_TIMEOUT_MS = 120_000;
/** Un client si considera collegato se ha mandato un comando negli ultimi due minuti. */
const CONNECTED_WINDOW_MS = 120_000;
/** Le richieste sono piccole (le immagini viaggiano solo nelle risposte): oltre 1 MB la connessione si chiude. */
const MAX_REQUEST_BYTES = 1_000_000;
/** Comandi in attesa per connessione: oltre si rifiutano invece di accumularli. */
const MAX_PENDING_PER_CONNECTION = 20;

export function agentPipePath(userName: string, platform: NodeJS.Platform, userDataDir: string): string {
  if (platform === "win32") return `\\\\.\\pipe\\filex-album-flow-${userName.replace(/[^A-Za-z0-9_.-]/g, "_") || "utente"}`;
  return join(userDataDir, "album-flow-agent.sock");
}

const failure = (id: string, text: string): DesktopAgentResponse => ({ id, ok: false, content: [{ type: "text", text }] });

function sameToken(expected: Buffer, received: unknown): boolean {
  if (typeof received !== "string") return false;
  const given = Buffer.from(received, "utf8");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Comandi in corso: alla chiusura del canale si chiudono tutti, così nessun timer resta acceso. */
type Pending = Set<(response: DesktopAgentResponse) => void>;

function withTimeout(promise: Promise<DesktopAgentResponse>, id: string, ms: number, pending: Pending): Promise<DesktopAgentResponse> {
  return new Promise((resolve) => {
    const finish = (response: DesktopAgentResponse) => { clearTimeout(timer); pending.delete(finish); resolve(response); };
    const timer = setTimeout(() => finish(failure(id, `Album Flow non ha risposto in tempo (tempo scaduto dopo ${Math.round(ms / 1000)} s).`)), ms);
    pending.add(finish);
    promise.then(finish, (error: unknown) => finish(failure(id, error instanceof Error ? error.message : "Comando non riuscito.")));
  });
}

function writeEndpoint(file: string, content: object): void {
  mkdirSync(dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  writeFileSync(temporary, JSON.stringify(content), { encoding: "utf8", mode: 0o600 });
  renameSync(temporary, file);
}

export async function startAgentBridge(options: AgentBridgeOptions): Promise<AgentBridge> {
  const token = randomBytes(32).toString("hex");
  const expected = Buffer.from(token, "utf8");
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const sockets = new Set<Socket>();
  const pending: Pending = new Set();
  let lastAction: string | null = null;
  let lastAt = 0;
  let listening = false;

  const handleLine = async (line: string): Promise<DesktopAgentResponse> => {
    let message: Record<string, unknown>;
    try {
      const parsed = JSON.parse(line) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return failure("", "Richiesta non valida.");
      message = parsed as Record<string, unknown>;
    } catch {
      return failure("", "Richiesta non valida: JSON illeggibile.");
    }
    const id = typeof message.id === "string" ? message.id : "";
    if (!sameToken(expected, message.token)) return failure(id, "Non autorizzato: il connettore va ricollegato da Album Flow.");
    if (typeof message.tool !== "string" || !message.tool) return failure(id, "Richiesta non valida: manca il comando.");
    const args = message.args && typeof message.args === "object" && !Array.isArray(message.args) ? (message.args as Record<string, unknown>) : {};
    lastAction = message.tool;
    lastAt = Date.now();
    options.onActivity?.(message.tool);
    return withTimeout(Promise.resolve().then(() => options.forward({ id, tool: message.tool as string, args })), id, timeoutMs, pending);
  };

  const server: Server = createServer((socket) => {
    sockets.add(socket);
    socket.setEncoding("utf8");
    let buffer = "";
    let queue = Promise.resolve();
    let pending = 0;
    socket.on("data", (chunk: string) => {
      buffer += chunk;
      if (buffer.length > MAX_REQUEST_BYTES) { socket.destroy(); return; }
      let end = buffer.indexOf("\n");
      while (end >= 0) {
        const line = buffer.slice(0, end).trim();
        buffer = buffer.slice(end + 1);
        if (!line) { end = buffer.indexOf("\n"); continue; }
        if (pending >= MAX_PENDING_PER_CONNECTION) {
          // Rifiuto immediato: le risposte si abbinano alle richieste con l'id, non con l'ordine.
          let id = "";
          try { const parsed = JSON.parse(line) as { id?: unknown }; id = typeof parsed.id === "string" ? parsed.id : ""; } catch { /* id sconosciuto */ }
          socket.write(`${JSON.stringify(failure(id, "Troppi comandi in attesa: aspetta le risposte e riprova."))}\n`);
        } else {
          pending += 1;
          // Una connessione esegue un comando alla volta, nell'ordine di arrivo.
          queue = queue.then(async () => {
            const response = await handleLine(line);
            pending -= 1;
            if (!socket.destroyed) socket.write(`${JSON.stringify(response)}\n`);
          });
        }
        end = buffer.indexOf("\n");
      }
    });
    socket.on("error", () => undefined);
    socket.on("close", () => { sockets.delete(socket); });
  });

  if (process.platform !== "win32") rmSync(options.pipePath, { force: true });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.pipePath, () => { server.off("error", reject); resolve(); });
  });
  // Su macOS/Linux il socket è un file: solo l'utente corrente può aprirlo.
  if (process.platform !== "win32") chmodSync(options.pipePath, 0o600);
  listening = true;
  writeEndpoint(options.endpointFile, { pipe: options.pipePath, token, pid: process.pid });

  return {
    status: () => ({ listening, clientConnected: listening && lastAt > 0 && Date.now() - lastAt < CONNECTED_WINDOW_MS, lastAction }),
    close: async () => {
      if (!listening) return;
      listening = false;
      rmSync(options.endpointFile, { force: true });
      for (const finish of [...pending]) finish(failure("", "Il connettore AI è stato spento in Album Flow."));
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      if (process.platform !== "win32") rmSync(options.pipePath, { force: true });
    },
  };
}

/** Risposte attese dalla finestra di Album Flow, con scadenza: nessuna resta appesa se la finestra non risponde. */
export function createReplyRegistry(timeoutMs = DEFAULT_TIMEOUT_MS + 5_000) {
  const waiting = new Map<string, { resolve: (response: DesktopAgentResponse) => void; timer: ReturnType<typeof setTimeout> }>();
  const settle = (id: string, response: DesktopAgentResponse): boolean => {
    const entry = waiting.get(id);
    if (!entry) return false;
    clearTimeout(entry.timer);
    waiting.delete(id);
    entry.resolve(response);
    return true;
  };
  return {
    wait: (id: string): Promise<DesktopAgentResponse> => new Promise((resolve) => {
      const timer = setTimeout(() => settle(id, failure(id, "La finestra di Album Flow non ha risposto.")), timeoutMs);
      waiting.set(id, { resolve, timer });
    }),
    deliver: (response: DesktopAgentResponse): boolean => settle(response.id, response),
    failAll: (text: string): void => { for (const id of [...waiting.keys()]) settle(id, failure(id, text)); },
    size: (): number => waiting.size,
  };
}
