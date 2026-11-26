import * as electron from "electron";
import type { BrowserWindow as BrowserWindowInstance, IpcMainInvokeEvent } from "electron";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, userInfo } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { DesktopAgentClientSetup, DesktopAgentRequest, DesktopAgentResponse, DesktopAgentStatus } from "@photo-tools/desktop-contracts";
import { agentPipePath, createReplyRegistry, startAgentBridge, type AgentBridge } from "./album-flow-agent-bridge.js";
import { agentClientSetup, claudeDesktopConfigPath, mergeClaudeDesktopConfig, pruneBackups, setupMatches } from "./album-flow-agent-config.js";

const { app, ipcMain } = electron;

/** Copie di sicurezza tenute prima delle sostituzioni decise dall'AI. */
const BACKUPS_KEPT = 10;
const MAX_BACKUP_BYTES = 200_000_000;

const failure = (id: string, text: string): DesktopAgentResponse => ({ id, ok: false, content: [{ type: "text", text }] });
const stamp = () => new Date().toISOString().replace(/[:.]/g, "-");

/**
 * Connettore AI di Album Flow nel processo principale: accende e spegne la pipe, inoltra i comandi alla finestra e
 * prepara la configurazione dei client AI. Registra i propri canali IPC; li accetta solo dalla finestra di Album Flow.
 */
export function registerAlbumFlowAgent(getWindow: () => BrowserWindowInstance | null): { shutdown(): Promise<void> } {
  const userData = app.getPath("userData");
  const endpointFile = join(userData, "album-flow-agent.json");
  const pipePath = agentPipePath(userInfo().username, process.platform, userData);
  const serverScript = join(dirname(fileURLToPath(import.meta.url)), "album-flow-mcp", "main.js");
  const configPath = claudeDesktopConfigPath(process.platform, process.env, homedir());
  const setup = (): DesktopAgentClientSetup => agentClientSetup({ execPath: process.execPath, serverScript, endpointFile, launchExe: app.isPackaged ? process.execPath : null, claudeDesktopConfigPath: configPath });

  let bridge: AgentBridge | null = null;
  const replies = createReplyRegistry();

  const fromAlbumWindow = (event: IpcMainInvokeEvent) => {
    const window = getWindow();
    return Boolean(window && !window.isDestroyed() && event.sender === window.webContents);
  };

  const forward = (request: DesktopAgentRequest): Promise<DesktopAgentResponse> => {
    const window = getWindow();
    if (!window || window.isDestroyed()) return Promise.resolve(failure(request.id, "La finestra di Album Flow non è aperta."));
    const reply = replies.wait(request.id);
    window.webContents.send("filex:agent-request", request);
    return reply;
  };

  const status = (): DesktopAgentStatus => {
    const current = bridge?.status();
    return { enabled: Boolean(bridge), listening: current?.listening ?? false, clientConnected: current?.clientConnected ?? false, lastAction: current?.lastAction ?? null, endpointFile: bridge ? endpointFile : null };
  };

  const readConfig = (): string | null => (configPath && existsSync(configPath) ? readFileSync(configPath, "utf8") : null);

  const writeClaudeDesktop = (): { ok: boolean; message: string; backupPath?: string } => {
    if (!configPath) return { ok: false, message: "Claude Desktop non è disponibile su questo sistema: usa il blocco da copiare." };
    const existing = readConfig();
    const merged = mergeClaudeDesktopConfig(existing, setup());
    if (!merged.ok) return { ok: false, message: merged.message };
    mkdirSync(dirname(configPath), { recursive: true });
    let backupPath: string | undefined;
    if (existing !== null) {
      backupPath = `${configPath}.bak-${stamp()}`;
      copyFileSync(configPath, backupPath);
    }
    writeFileSync(configPath, merged.text, "utf8");
    return { ok: true, message: "Claude Desktop è configurato: chiudilo del tutto e riaprilo.", backupPath };
  };

  /** Dopo un aggiornamento che sposta l'eseguibile, la voce già presente si riallinea da sola. */
  const refreshClaudeDesktop = () => {
    // Solo l'app installata: una build di sviluppo riscriverebbe la voce con il proprio electron.exe.
    if (!app.isPackaged) return;
    try { if (setupMatches(readConfig(), setup()) === "different") writeClaudeDesktop(); } catch { /* resta la configurazione di prima */ }
  };

  ipcMain.handle("filex:agent-respond", (event, response: DesktopAgentResponse) => {
    if (!fromAlbumWindow(event) || !response || typeof response.id !== "string") return;
    replies.deliver(response);
  });
  ipcMain.handle("filex:agent-status", (event) => (fromAlbumWindow(event) ? status() : null));
  ipcMain.handle("filex:agent-set-enabled", async (event, enabled: boolean) => {
    if (!fromAlbumWindow(event)) return null;
    if (enabled && !bridge) {
      bridge = await startAgentBridge({ pipePath, endpointFile, forward });
      refreshClaudeDesktop();
    } else if (!enabled && bridge) {
      const closing = bridge;
      bridge = null;
      await closing.close();
      replies.failAll("Il connettore AI è stato spento in Album Flow.");
    }
    return status();
  });
  ipcMain.handle("filex:agent-client-setup", (event) => (fromAlbumWindow(event) ? setup() : null));
  ipcMain.handle("filex:agent-configure-claude-desktop", (event) => {
    if (!fromAlbumWindow(event)) return { ok: false, message: "Richiesta non valida." };
    try { return writeClaudeDesktop(); } catch (error) { return { ok: false, message: error instanceof Error ? error.message : "Configurazione non riuscita." }; }
  });
  ipcMain.handle("filex:agent-save-backup", (event, projectJson: string, label: string) => {
    if (!fromAlbumWindow(event) || typeof projectJson !== "string" || projectJson.length > MAX_BACKUP_BYTES) throw new Error("Copia di sicurezza non valida.");
    const directory = join(userData, "album-flow-agent-backups");
    mkdirSync(directory, { recursive: true });
    const safeLabel = String(label ?? "album").replace(/[^A-Za-z0-9_-]+/g, "-").slice(0, 60) || "album";
    const file = join(directory, `${stamp()}-${safeLabel}.filex-album.json`);
    writeFileSync(file, projectJson, "utf8");
    for (const name of pruneBackups(readdirSync(directory).filter((entry) => entry.endsWith(".filex-album.json")), BACKUPS_KEPT)) rmSync(join(directory, name), { force: true });
    return file;
  });

  return {
    shutdown: async () => {
      const closing = bridge;
      bridge = null;
      await closing?.close();
    },
  };
}
