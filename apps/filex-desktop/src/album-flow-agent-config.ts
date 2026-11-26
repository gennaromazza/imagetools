import { posix, win32 } from "node:path";
import type { DesktopAgentClientSetup } from "@photo-tools/desktop-contracts";

/** Configurazione dei client AI per il connettore di Album Flow (funzioni pure: la scrittura su disco la fa il main). */

export const MCP_SERVER_NAME = "album-flow";

export function agentClientSetup(options: { execPath: string; serverScript: string; endpointFile: string; launchExe: string | null; claudeDesktopConfigPath: string | null }): DesktopAgentClientSetup {
  const args = [options.serverScript, "--endpoint", options.endpointFile, ...(options.launchExe ? ["--launch", options.launchExe] : [])];
  const env = { ELECTRON_RUN_AS_NODE: "1" };
  const quoted = (value: string) => (/^--/.test(value) ? value : `"${value}"`);
  return {
    command: options.execPath,
    args,
    env,
    claudeCodeCommand: `claude mcp add ${MCP_SERVER_NAME} --scope user -e ELECTRON_RUN_AS_NODE=1 -- ${[options.execPath, ...args].map(quoted).join(" ")}`,
    jsonSnippet: JSON.stringify({ mcpServers: { [MCP_SERVER_NAME]: { command: options.execPath, args, env } } }, null, 2),
    claudeDesktopConfigPath: options.claudeDesktopConfigPath,
  };
}

export function claudeDesktopConfigPath(platform: NodeJS.Platform, env: Record<string, string | undefined>, homeDir: string): string | null {
  if (platform === "win32") return env.APPDATA ? win32.join(env.APPDATA, "Claude", "claude_desktop_config.json") : null;
  if (platform === "darwin") return posix.join(homeDir, "Library", "Application Support", "Claude", "claude_desktop_config.json");
  return null;
}

type Parsed = { ok: true; value: Record<string, unknown> } | { ok: false; message: string };

function parseConfig(existing: string | null): Parsed {
  if (existing === null || !existing.trim()) return { ok: true, value: {} };
  try {
    const value = JSON.parse(existing) as unknown;
    if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, message: "Il file di configurazione di Claude Desktop non ha il formato atteso: sistemalo a mano o usa il blocco da copiare." };
    return { ok: true, value: value as Record<string, unknown> };
  } catch {
    return { ok: false, message: "Il file di configurazione di Claude Desktop non è leggibile (JSON non valido): non lo tocco. Sistemalo a mano o usa il blocco da copiare." };
  }
}

/** Aggiunge o sostituisce la sola voce `album-flow`; tutto il resto del file resta com'è. */
export function mergeClaudeDesktopConfig(existing: string | null, setup: DesktopAgentClientSetup): { ok: true; text: string } | { ok: false; message: string } {
  const parsed = parseConfig(existing);
  if (!parsed.ok) return parsed;
  const servers = parsed.value.mcpServers && typeof parsed.value.mcpServers === "object" && !Array.isArray(parsed.value.mcpServers) ? (parsed.value.mcpServers as Record<string, unknown>) : {};
  const next = { ...parsed.value, mcpServers: { ...servers, [MCP_SERVER_NAME]: { command: setup.command, args: setup.args, env: setup.env } } };
  return { ok: true, text: `${JSON.stringify(next, null, 2)}\n` };
}

/** La voce `album-flow` del file è assente, uguale o diversa da quella attuale (per esempio dopo un aggiornamento che sposta l'eseguibile). */
export function setupMatches(existing: string | null, setup: DesktopAgentClientSetup): "absent" | "same" | "different" {
  const parsed = parseConfig(existing);
  if (!parsed.ok) return "absent";
  const entry = (parsed.value.mcpServers as Record<string, { command?: unknown; args?: unknown }> | undefined)?.[MCP_SERVER_NAME];
  if (!entry) return "absent";
  return entry.command === setup.command && JSON.stringify(entry.args) === JSON.stringify(setup.args) ? "same" : "different";
}

/** Copie di sicurezza da eliminare: i nomi iniziano con la data, quindi l'ordine alfabetico è quello cronologico. */
export function pruneBackups(names: readonly string[], keep: number): string[] {
  const sorted = [...names].sort();
  return sorted.slice(0, Math.max(0, sorted.length - keep));
}
