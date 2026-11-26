import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DesktopAgentRequest, DesktopAgentResponse } from "@photo-tools/desktop-contracts";
import { agentPipePath, createReplyRegistry, startAgentBridge } from "./album-flow-agent-bridge.js";

const uniquePipe = (dir: string) => agentPipePath(`test-${process.pid}-${Math.random().toString(36).slice(2)}`, process.platform, dir);

/** Manda una riga e aspetta una riga di risposta. */
function ask(pipe: string, line: string): Promise<DesktopAgentResponse> {
  return new Promise((resolve, reject) => {
    const socket = connect(pipe);
    let buffer = "";
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      const end = buffer.indexOf("\n");
      if (end >= 0) { socket.end(); resolve(JSON.parse(buffer.slice(0, end)) as DesktopAgentResponse); }
    });
    socket.on("error", reject);
    socket.write(`${line}\n`);
  });
}

async function setup(forward: (r: DesktopAgentRequest) => Promise<DesktopAgentResponse>, timeoutMs?: number) {
  const dir = mkdtempSync(join(tmpdir(), "af-agent-"));
  const endpointFile = join(dir, "endpoint.json");
  const pipePath = uniquePipe(dir);
  const bridge = await startAgentBridge({ pipePath, endpointFile, forward, timeoutMs });
  const { token } = JSON.parse(readFileSync(endpointFile, "utf8")) as { token: string; pipe: string };
  return { bridge, endpointFile, pipePath, token };
}

test("agentPipePath: named pipe su Windows, socket nella cartella dati altrove", () => {
  assert.equal(agentPipePath("Gennaro", "win32", "C:\\dati"), "\\\\.\\pipe\\filex-album-flow-Gennaro");
  assert.equal(agentPipePath("gennaro", "darwin", "/Users/g/dati"), join("/Users/g/dati", "album-flow-agent.sock"));
});

test("inoltra la richiesta e restituisce la risposta", async () => {
  const { bridge, pipePath, token } = await setup(async (r) => ({ id: r.id, ok: true, content: [{ type: "text", text: `ciao ${r.tool}` }] }));
  try {
    const response = await ask(pipePath, JSON.stringify({ token, id: "1", tool: "status", args: {} }));
    assert.deepEqual(response, { id: "1", ok: true, content: [{ type: "text", text: "ciao status" }] });
    assert.equal(bridge.status().lastAction, "status");
  } finally { await bridge.close(); }
});

test("gettone sbagliato: rifiutato senza inoltrare", async () => {
  let called = false;
  const { bridge, pipePath } = await setup(async (r) => { called = true; return { id: r.id, ok: true, content: [] }; });
  try {
    const response = await ask(pipePath, JSON.stringify({ token: "sbagliato", id: "2", tool: "status", args: {} }));
    assert.equal(response.ok, false);
    assert.match((response.content[0] as { text: string }).text, /Non autorizzato/);
    assert.equal(called, false);
  } finally { await bridge.close(); }
});

test("forward che non risponde: tempo scaduto", async () => {
  const { bridge, pipePath, token } = await setup(() => new Promise(() => undefined), 200);
  try {
    const response = await ask(pipePath, JSON.stringify({ token, id: "3", tool: "build_album", args: {} }));
    assert.equal(response.ok, false);
    assert.match((response.content[0] as { text: string }).text, /tempo scaduto/);
  } finally { await bridge.close(); }
});

test("riga non JSON: errore, il server resta su", async () => {
  const { bridge, pipePath, token } = await setup(async (r) => ({ id: r.id, ok: true, content: [] }));
  try {
    const bad = await ask(pipePath, "{non json");
    assert.equal(bad.ok, false);
    const good = await ask(pipePath, JSON.stringify({ token, id: "4", tool: "status", args: {} }));
    assert.equal(good.ok, true);
  } finally { await bridge.close(); }
});

test("troppi comandi in coda sulla stessa connessione: rifiutati", async () => {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const { bridge, pipePath, token } = await setup(async (r) => { await gate; return { id: r.id, ok: true, content: [] }; });
  try {
    const responses: DesktopAgentResponse[] = await new Promise((resolve, reject) => {
      const socket = connect(pipePath);
      const got: DesktopAgentResponse[] = [];
      let buffer = "";
      socket.on("data", (chunk) => {
        buffer += chunk.toString("utf8");
        let end = buffer.indexOf("\n");
        while (end >= 0) { got.push(JSON.parse(buffer.slice(0, end)) as DesktopAgentResponse); buffer = buffer.slice(end + 1); end = buffer.indexOf("\n"); }
        if (got.length === 25) { socket.end(); resolve(got); }
      });
      socket.on("error", reject);
      for (let i = 0; i < 25; i++) socket.write(`${JSON.stringify({ token, id: String(i), tool: "status", args: {} })}\n`);
      setTimeout(release, 100);
    });
    const refused = responses.filter((r) => !r.ok);
    assert.equal(refused.length, 5);
    assert.match((refused[0].content[0] as { text: string }).text, /Troppi comandi/);
  } finally { await bridge.close(); }
});

test("createReplyRegistry: risposta abbinata, scadenza ripulita, chiusura di tutte", async () => {
  const replies = createReplyRegistry(50);
  const answered = replies.wait("a");
  assert.equal(replies.deliver({ id: "a", ok: true, content: [] }), true);
  assert.equal((await answered).ok, true);
  assert.equal(replies.deliver({ id: "a", ok: true, content: [] }), false);
  const expired = await replies.wait("b");
  assert.equal(expired.ok, false);
  assert.equal(replies.size(), 0);
  const pending = replies.wait("c");
  replies.failAll("spento");
  assert.match(((await pending).content[0] as { text: string }).text, /spento/);
  assert.equal(replies.size(), 0);
});

test("close cancella il file endpoint", async () => {
  const { bridge, endpointFile } = await setup(async (r) => ({ id: r.id, ok: true, content: [] }));
  assert.ok(existsSync(endpointFile));
  await bridge.close();
  assert.equal(existsSync(endpointFile), false);
});
