import { useCallback, useEffect, useMemo, useRef } from "react";
import type { DesktopAgentRequest } from "@photo-tools/desktop-contracts";
import { getDesktop } from "../desktop/api";
import { enrichCandidates, scanDroppedPaths } from "../desktop/importer";
import { restoreEmbeddedMedia } from "../model/mediaStore";
import { readEmbeddedMedia, serializeAlbumProject } from "../model/portability";
import type { Project } from "../model/project";
import type { LibraryAnalysis } from "../model/similar";
import { loadTemplates } from "../model/templates";
import { dispatchAgent, type AgentHost } from "./dispatch";
import { createAgentImaging } from "./imaging";
import { migrateLegacyNotes } from "../style/guide";
import { activeStyle, ensurePersonalStyle, loadStyles, saveStyles } from "../style/store";

const ENABLED_KEY = "filex.albumFlow.agentEnabled";
const NOTES_KEY = "filex.albumFlow.agentStyleNotes";

export const agentEnabledSetting = (): boolean => { try { return localStorage.getItem(ENABLED_KEY) === "1"; } catch { return false; } };
export const saveAgentEnabledSetting = (on: boolean) => { try { localStorage.setItem(ENABLED_KEY, on ? "1" : "0"); } catch { /* preferenza non salvata */ } };
/** Le vecchie «note di stile» (prima dello Stile): si leggono solo per portarle nello Stile personale. */
const agentStyleNotes = (): string => { try { return localStorage.getItem(NOTES_KEY) ?? ""; } catch { return ""; } };
const clearAgentStyleNotes = () => { try { localStorage.removeItem(NOTES_KEY); } catch { /* resta: si riprova al prossimo avvio */ } };

/** Al primo avvio crea «Il mio stile» e vi porta le vecchie note di Connetti AI (una volta sola). */
function prepareStyles(): void {
  const own = ensurePersonalStyle(loadStyles());
  const { list } = migrateLegacyNotes(agentStyleNotes(), own, own[0].id);
  if (saveStyles(list)) clearAgentStyleNotes();
}

/** Ciò che l'editor aperto offre al connettore: modifiche annullabili e analisi delle foto simili. */
export interface WorkspaceAgent {
  projectId: string;
  current(): Project;
  commit(updater: (project: Project) => Project): Project;
  analysis(): LibraryAnalysis | undefined;
  notify(message: string): void;
}

export interface AgentBridgeOptions {
  projects: Project[];
  activeId: string | null;
  open(projectId: string): void;
  add(project: Project): void;
  /** Sostituisce il progetto attivo quando l'editor non è ancora pronto (senza annulla). */
  replace(project: Project): void;
}

const short = (text: string) => (text.length > 80 ? `${text.slice(0, 80)}…` : text);

/** Collega i comandi dell'AI (dal processo principale) all'app. Restituisce la funzione con cui l'editor si registra. */
export function useAgentBridge(options: AgentBridgeOptions): (agent: WorkspaceAgent | null) => void {
  const latest = useRef(options);
  latest.current = options;
  const workspace = useRef<WorkspaceAgent | null>(null);
  // Fino al prossimo render lo stato di React non vede i progetti appena aperti o creati dall'AI: si ricordano qui.
  const pending = useRef<{ activeId: string | null; added: Project[] }>({ activeId: options.activeId, added: [] });
  useEffect(() => { pending.current = { activeId: options.activeId, added: [] }; }, [options.activeId, options.projects]);

  const host = useMemo<AgentHost>(() => {
    const all = () => [...pending.current.added, ...latest.current.projects.filter((project) => !pending.current.added.some((added) => added.projectId === project.projectId))];
    const activeId = () => pending.current.activeId;
    return {
      projects: all,
      active: () => {
        const id = activeId();
        if (workspace.current && workspace.current.projectId === id) return workspace.current.current();
        return all().find((project) => project.projectId === id) ?? null;
      },
      openProject: (id) => { pending.current.activeId = id; latest.current.open(id); },
      addProject: (project) => { pending.current = { activeId: project.projectId, added: [project, ...pending.current.added] }; latest.current.add(project); },
      commit: (updater) => {
        const id = activeId();
        if (workspace.current && workspace.current.projectId === id) return workspace.current.commit(updater);
        const current = all().find((project) => project.projectId === id);
        if (!current) return null;
        const next = updater(current);
        pending.current = { activeId: id, added: [next, ...pending.current.added.filter((project) => project.projectId !== next.projectId)] };
        latest.current.replace(next);
        return next;
      },
      analysis: () => (workspace.current && workspace.current.projectId === activeId() ? workspace.current.analysis() : undefined),
      backup: async (project, label) => {
        const api = getDesktop();
        if (!api?.saveAgentBackup) return;
        await api.saveAgentBackup(serializeAlbumProject(project), `${project.projectName}-${label}`);
      },
      images: createAgentImaging(),
      style: () => {
        const id = activeId();
        const project = workspace.current && workspace.current.projectId === id ? workspace.current.current() : all().find((entry) => entry.projectId === id) ?? null;
        return activeStyle(project, loadStyles());
      },
      styles: () => ensurePersonalStyle(loadStyles()),
      saveStyles,
      templates: loadTemplates,
      scanFolder: async (path) => {
        const scan = await scanDroppedPaths([path]);
        return enrichCandidates(scan.candidates, null);
      },
      readProjectFile: async (path) => {
        const file = await getDesktop()?.readFile(path).catch(() => null);
        if (!file) return null;
        const raw = new TextDecoder().decode(file.bytes);
        await restoreEmbeddedMedia(readEmbeddedMedia(raw));
        return raw;
      },
    };
  }, []);

  useEffect(() => {
    const api = getDesktop();
    if (!api?.onAgentRequest || !api.respondAgentRequest) return undefined;
    prepareStyles();
    if (agentEnabledSetting()) void api.setAgentEnabled?.(true).catch(() => undefined);
    // Un comando alla volta: due modifiche dell'AI non si accavallano mai.
    let queue = Promise.resolve();
    const handle = async (request: DesktopAgentRequest) => {
      try {
        const content = await dispatchAgent(host, request.tool, request.args);
        if (request.tool !== "get_style_notes") workspace.current?.notify(`AI: ${request.tool.replaceAll("_", " ")}`);
        await api.respondAgentRequest!({ id: request.id, ok: true, content });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Comando non riuscito.";
        await api.respondAgentRequest!({ id: request.id, ok: false, content: [{ type: "text", text: message }] }).catch(() => undefined);
        workspace.current?.notify(`AI: ${short(message)}`);
      }
    };
    return api.onAgentRequest((request) => { queue = queue.then(() => handle(request)); });
  }, [host]);

  return useCallback((agent: WorkspaceAgent | null) => { workspace.current = agent; }, []);
}
