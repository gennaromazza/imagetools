import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { DesktopAgentResponse } from "@photo-tools/desktop-contracts";
import { agentPipePath, startAgentBridge } from "../album-flow-agent-bridge.js";
import { createAlbumFlowMcpServer, createPipeCaller, TOOL_NAMES } from "./server.js";

type Call = (tool: string, args: unknown) => Promise<DesktopAgentResponse>;

async function connected(call: Call) {
  const server = createAlbumFlowMcpServer(call, "GUIDA DI PROVA");
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  const client = new Client({ name: "prova", version: "1.0.0" });
  await client.connect(clientSide);
  return client;
}

const text = (result: unknown) => ((result as { content: Array<{ type: string; text?: string }> }).content.find((part) => part.type === "text")?.text ?? "");

test("tools/list restituisce esattamente gli strumenti previsti", async () => {
  const client = await connected(async () => ({ id: "", ok: true, content: [] }));
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((tool) => tool.name).sort(), [...TOOL_NAMES].sort());
  assert.ok(tools.every((tool) => (tool.description ?? "").length > 10 && (tool.description ?? "").length < 400));
});

test("argomenti sbagliati: errore senza chiamare Album Flow", async () => {
  let called = false;
  const client = await connected(async () => { called = true; return { id: "", ok: true, content: [] }; });
  let failed = false;
  try {
    const result = await client.callTool({ name: "build_album", arguments: { spreads: "tutto" } });
    failed = Boolean((result as { isError?: boolean }).isError);
  } catch { failed = true; }
  assert.ok(failed);
  assert.equal(called, false);
});

test("una risposta con immagine diventa contenuto image JPEG", async () => {
  const client = await connected(async (tool) => ({ id: "1", ok: true, content: [{ type: "text", text: `ok ${tool}` }, { type: "image", mimeType: "image/jpeg", data: "QUJD" }] }));
  const result = await client.callTool({ name: "contact_sheet", arguments: { from: 0, count: 25 } }) as { content: Array<{ type: string; mimeType?: string; data?: string }> };
  assert.equal(text(result), "ok contact_sheet");
  const image = result.content.find((part) => part.type === "image")!;
  assert.equal(image.mimeType, "image/jpeg");
  assert.equal(image.data, "QUJD");
});

test("risposta ok:false o eccezione: isError con il messaggio", async () => {
  const refused = await connected(async () => ({ id: "1", ok: false, content: [{ type: "text", text: "Apri prima un progetto con open_project" }] }));
  const first = await refused.callTool({ name: "check_album", arguments: {} });
  assert.equal((first as { isError?: boolean }).isError, true);
  assert.match(text(first), /Apri prima un progetto/);
  const broken = await connected(async () => { throw new Error("pipe rotta"); });
  const second = await broken.callTool({ name: "status", arguments: {} });
  assert.equal((second as { isError?: boolean }).isError, true);
  assert.match(text(second), /pipe rotta/);
});

test("la guida di stile è una risorsa e un prompt, con le note del fotografo", async () => {
  const client = await connected(async (tool) => ({ id: "1", ok: true, content: [{ type: "text", text: tool === "get_style_notes" ? "Le mie note: niente bianco e nero" : "" }] }));
  const prompt = await client.getPrompt({ name: "style_guide" });
  const body = JSON.stringify(prompt.messages);
  assert.match(body, /GUIDA DI PROVA/);
  assert.match(body, /niente bianco e nero/);
  const { resources } = await client.listResources();
  assert.ok(resources.some((resource) => resource.uri === "album-flow://style-guide"));
});

test("createPipeCaller: parla con il canale vero", async () => {
  const dir = mkdtempSync(join(tmpdir(), "af-mcp-"));
  const endpointFile = join(dir, "endpoint.json");
  const bridge = await startAgentBridge({ pipePath: agentPipePath(`mcp-${process.pid}-${Date.now()}`, process.platform, dir), endpointFile, forward: async (r) => ({ id: r.id, ok: true, content: [{ type: "text", text: `eseguito ${r.tool} ${JSON.stringify(r.args)}` }] }) });
  try {
    const call = createPipeCaller({ endpointFile, launchExe: null });
    const response = await call("list_photos", { count: 3 });
    assert.equal(response.ok, true);
    assert.match((response.content[0] as { text: string }).text, /eseguito list_photos \{"count":3\}/);
  } finally { await bridge.close(); }
});

test("createPipeCaller: Album Flow chiuso e nessun avvio possibile", async () => {
  const dir = mkdtempSync(join(tmpdir(), "af-mcp-"));
  const call = createPipeCaller({ endpointFile: join(dir, "manca.json"), launchExe: null });
  const response = await call("status", {});
  assert.equal(response.ok, false);
  assert.match((response.content[0] as { text: string }).text, /Album Flow non è aperto/);
});

test("createPipeCaller: connessione caduta a comando consegnato, niente riavvio né ripetizione", async () => {
  const dir = mkdtempSync(join(tmpdir(), "af-mcp-"));
  const endpointFile = join(dir, "endpoint.json");
  let delivered = 0;
  const bridge = await startAgentBridge({ pipePath: agentPipePath(`mcp-drop-${process.pid}-${Date.now()}`, process.platform, dir), endpointFile, forward: () => { delivered += 1; return new Promise(() => undefined); } });
  let launched = 0;
  const call = createPipeCaller({ endpointFile, launchExe: "album-flow.exe", launchWaitMs: 2000, launch: () => { launched += 1; } });
  const pending = call("build_album", { spreads: [] });
  await new Promise((resolve) => setTimeout(resolve, 150));
  await bridge.close();
  const response = await pending;
  assert.equal(response.ok, false);
  assert.match((response.content[0] as { text: string }).text, /durante il comando/);
  assert.equal(launched, 0);
  assert.equal(delivered, 1);
});

test("i comandi dello Stile del fotografo sono strumenti del connettore", () => {
  for (const name of ["style_profile", "use_style_profile", "style_rule", "import_style_profile"]) assert.ok((TOOL_NAMES as readonly string[]).includes(name), name);
});

test("propose_album è uno strumento del connettore", () => {
  assert.ok((TOOL_NAMES as readonly string[]).includes("propose_album"));
});

test("photo, spread e text: registrati, con descrizioni brevi (al più 2.500 caratteri insieme)", async () => {
  const client = await connected(async () => ({ id: "", ok: true, content: [] }));
  const { tools } = await client.listTools();
  const added = tools.filter((tool) => ["photo", "spread", "text"].includes(tool.name));
  assert.equal(added.length, 3);
  const fieldText = (schema: unknown) => Object.values((schema as { properties?: Record<string, { description?: string }> }).properties ?? {}).map((field) => field.description ?? "").join("");
  const size = added.reduce((sum, tool) => sum + (tool.description ?? "").length + fieldText(tool.inputSchema).length, 0);
  assert.ok(size <= 2500, `descrizioni dei tre strumenti: ${size} caratteri`);
  for (const tool of added) assert.ok(((tool.inputSchema as { required?: string[] }).required ?? []).includes("action"), `${tool.name} chiede action`);
  const setStyle = tools.find((tool) => tool.name === "set_style")!;
  assert.ok("mono" in ((setStyle.inputSchema as { properties?: object }).properties ?? {}));
});
