import { test } from "node:test";
import assert from "node:assert/strict";
import { agentClientSetup, claudeDesktopConfigPath, mergeClaudeDesktopConfig, pruneBackups, setupMatches } from "./album-flow-agent-config.js";

const setup = agentClientSetup({ execPath: "C:\\Programmi\\Album Flow\\Album Flow.exe", serverScript: "C:\\Programmi\\Album Flow\\resources\\app.asar\\.output\\electron\\album-flow-mcp\\main.js", endpointFile: "C:\\Users\\G\\AppData\\Roaming\\FileX\\album-flow-agent.json", launchExe: "C:\\Programmi\\Album Flow\\Album Flow.exe", claudeDesktopConfigPath: "C:\\Users\\G\\AppData\\Roaming\\Claude\\claude_desktop_config.json" });

test("agentClientSetup: comando, argomenti e ambiente", () => {
  assert.equal(setup.command, "C:\\Programmi\\Album Flow\\Album Flow.exe");
  assert.deepEqual(setup.args, [setup.args[0], "--endpoint", "C:\\Users\\G\\AppData\\Roaming\\FileX\\album-flow-agent.json", "--launch", "C:\\Programmi\\Album Flow\\Album Flow.exe"]);
  assert.deepEqual(setup.env, { ELECTRON_RUN_AS_NODE: "1" });
  assert.match(setup.claudeCodeCommand, /^claude mcp add album-flow --scope user -e ELECTRON_RUN_AS_NODE=1 -- "C:\\Programmi\\Album Flow\\Album Flow.exe" ".*main\.js" --endpoint ".*album-flow-agent\.json" --launch ".*Album Flow\.exe"$/);
  assert.deepEqual(JSON.parse(setup.jsonSnippet), { mcpServers: { "album-flow": { command: setup.command, args: setup.args, env: setup.env } } });
});

test("agentClientSetup: senza eseguibile da avviare niente --launch", () => {
  const dev = agentClientSetup({ execPath: "electron.exe", serverScript: "main.js", endpointFile: "e.json", launchExe: null, claudeDesktopConfigPath: null });
  assert.deepEqual(dev.args, ["main.js", "--endpoint", "e.json"]);
});

test("mergeClaudeDesktopConfig: file assente", () => {
  const merged = mergeClaudeDesktopConfig(null, setup);
  assert.ok(merged.ok);
  if (merged.ok) assert.deepEqual(Object.keys(JSON.parse(merged.text).mcpServers), ["album-flow"]);
});

test("mergeClaudeDesktopConfig: le altre voci restano identiche", () => {
  const existing = JSON.stringify({ globalShortcut: "Ctrl+Space", mcpServers: { omniroute: { command: "omniroute", args: ["--mcp"] } } }, null, 2);
  const merged = mergeClaudeDesktopConfig(existing, setup);
  assert.ok(merged.ok);
  if (!merged.ok) return;
  const value = JSON.parse(merged.text);
  assert.equal(value.globalShortcut, "Ctrl+Space");
  assert.deepEqual(value.mcpServers.omniroute, { command: "omniroute", args: ["--mcp"] });
  assert.equal(value.mcpServers["album-flow"].command, setup.command);
});

test("mergeClaudeDesktopConfig: voce album-flow già presente, sostituita", () => {
  const merged = mergeClaudeDesktopConfig(JSON.stringify({ mcpServers: { "album-flow": { command: "vecchio.exe", args: [] } } }), setup);
  assert.ok(merged.ok);
  if (merged.ok) assert.equal(JSON.parse(merged.text).mcpServers["album-flow"].command, setup.command);
});

test("mergeClaudeDesktopConfig: file vuoto vale come nuovo, JSON rotto non si tocca", () => {
  assert.ok(mergeClaudeDesktopConfig("  \n", setup).ok);
  const broken = mergeClaudeDesktopConfig("{rotto", setup);
  assert.equal(broken.ok, false);
  if (!broken.ok) assert.match(broken.message, /a mano/);
  assert.equal(mergeClaudeDesktopConfig("[1,2]", setup).ok, false);
});

test("setupMatches: riconosce una voce da aggiornare dopo un aggiornamento", () => {
  const current = JSON.stringify({ mcpServers: { "album-flow": { command: setup.command, args: setup.args, env: setup.env } } });
  assert.equal(setupMatches(current, setup), "same");
  const moved = JSON.stringify({ mcpServers: { "album-flow": { command: "D:\\vecchio\\Album Flow.exe", args: setup.args, env: setup.env } } });
  assert.equal(setupMatches(moved, setup), "different");
  assert.equal(setupMatches(JSON.stringify({ mcpServers: {} }), setup), "absent");
  assert.equal(setupMatches(null, setup), "absent");
});

test("claudeDesktopConfigPath per piattaforma", () => {
  assert.equal(claudeDesktopConfigPath("win32", { APPDATA: "C:\\Users\\G\\AppData\\Roaming" }, "C:\\Users\\G"), "C:\\Users\\G\\AppData\\Roaming\\Claude\\claude_desktop_config.json");
  assert.equal(claudeDesktopConfigPath("darwin", {}, "/Users/g"), "/Users/g/Library/Application Support/Claude/claude_desktop_config.json");
  assert.equal(claudeDesktopConfigPath("linux", {}, "/home/g"), null);
});

test("pruneBackups: tiene le 10 più recenti", () => {
  const names = Array.from({ length: 12 }, (_, i) => `2026-11-${String(10 + i).padStart(2, "0")}T10-00-00-album.filex-album.json`);
  assert.deepEqual(pruneBackups([...names].reverse(), 10), [names[0], names[1]]);
  assert.deepEqual(pruneBackups(names.slice(0, 3), 10), []);
});
