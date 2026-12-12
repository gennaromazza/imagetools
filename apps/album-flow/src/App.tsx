import { useCallback, useEffect, useRef, useState } from "react";
import type { AlbumProjectV2, AlbumStage } from "@photo-tools/shared-types";
import { hasDesktop } from "./desktop/api";
import { Home } from "./components/Home";
import type { NewAlbumResult } from "./components/NewAlbumDialog";
import { Workspace } from "./components/Workspace";
import { pushRecentFormat } from "./model/formats";
import { parseAlbumProject, readEmbeddedMedia } from "./model/portability";
import { restoreEmbeddedMedia } from "./model/mediaStore";
import { WhatsNewDialog } from "./components/WhatsNewDialog";
import { WHATS_NEW, lastSeenVersion, releasesToShow, rememberVersion, shouldShowWhatsNew, type WhatsNewRelease } from "./model/whatsNew";
import { autoBackupEnabled, backupOnClose, CLOSE_BACKUP_BUDGET_MS, projectsToBackup, loadBackupMarks, setAutoBackupEnabled } from "./desktop/autoBackup";
import { FileSyncDialog } from "./components/FileSyncDialog";
import { useFileSync } from "./hooks/useFileSync";
import { backupToDrive, driveAvailable, driveStatus } from "./desktop/cloud";
import { createEmptyProject, nowIso, touch } from "./model/project";
import { newId } from "./model/ids";
import { useLicenseNotice } from "./hooks/useLicense";
import {
  createDemoProject, loadActiveProjectId, loadProjects, mergeIncomingProject, projectFromHandoff, saveActiveProjectId, saveProjects,
} from "./model/store";
import { browserWriter, chooseDesktopWriter, exportProjectFile } from "./render/export";
import { useAgentBridge } from "./agent/useAgentBridge";

const WAITING = "In attesa di una selezione da Image Select Pro.";

export function App() {
  const [initial] = useState(() => loadProjects());
  const [projects, setProjects] = useState<AlbumProjectV2[]>(initial.projects);
  /** All'avvio si può riaprire l'ultimo album oppure partire sempre dalla Home (predefinito). */
  const [reopenLast, setReopenLast] = useState(() => { try { return localStorage.getItem("filex.albumFlow.reopenLast") === "1"; } catch { return false; } });
  const changeReopenLast = (on: boolean) => { setReopenLast(on); try { localStorage.setItem("filex.albumFlow.reopenLast", on ? "1" : "0"); } catch { /* preferenza non salvata */ } };
  const [activeId, setActiveId] = useState<string | null>(() => {
    const stored = reopenLast ? loadActiveProjectId() : null;
    return stored && initial.projects.some((project) => project.projectId === stored) ? stored : null;
  });
  /** Cambia quando un progetto viene sostituito dall'esterno (nuovo invio dal Selector): rimonta l'editor. */
  const [revision, setRevision] = useState(0);
  const [banner, setBanner] = useState(WAITING);
  /** Un progetto nato da «Nuovo carosello» si apre direttamente sulla finestra dei social. */
  const [startInSocial, setStartInSocial] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  // Dopo un aggiornamento: cosa c'è di nuovo e dove trovarlo. Si ripresenta fino a «Ho capito».
  const currentVersion = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "0.0.0";
  const [whatsNew, setWhatsNew] = useState<readonly WhatsNewRelease[] | null>(() => {
    const seen = lastSeenVersion();
    return shouldShowWhatsNew(seen, currentVersion, initial.projects.length > 0) ? releasesToShow(seen, currentVersion) : null;
  });
  useEffect(() => { if (!whatsNew && lastSeenVersion() === null) rememberVersion(currentVersion); }, [whatsNew, currentVersion]);
  const closeWhatsNew = () => { rememberVersion(currentVersion); setWhatsNew(null); };
  const openWhatsNew = () => { const latest = WHATS_NEW.find((release) => release.version === currentVersion) ?? WHATS_NEW[0]; setWhatsNew([latest]); };
  const projectInput = useRef<HTMLInputElement>(null);
  const license = useLicenseNotice();

  useEffect(() => { setSaveFailed(!saveProjects(projects)); }, [projects]);

  // Backup automatico su Drive alla chiusura (se attivato): la shell desktop aspetta che il programma finisca prima di chiudere.
  const [autoBackup, setAutoBackup] = useState(() => autoBackupEnabled());
  const changeAutoBackup = (on: boolean) => { setAutoBackup(on); setAutoBackupEnabled(on); };
  const projectsRef = useRef(projects);
  projectsRef.current = projects;
  const fileSyncRef = useRef<ReturnType<typeof useFileSync> | null>(null);
  // Alla chiusura: prima gli album collegati a un file (solo se l'altro PC non l'ha cambiato), poi il backup su Drive.
  useEffect(() => {
    const api = window.filexDesktop;
    if (!api?.onPrepareClose || !api.completeClosePreparation) return;
    const removePrepare = api.onPrepareClose(() => {
      const deadline = Date.now() + CLOSE_BACKUP_BUDGET_MS;
      void (async () => {
        await fileSyncRef.current?.saveOnClose(deadline).catch(() => undefined);
        if (driveAvailable()) {
          await backupOnClose(projectsRef.current, {
            connected: async () => Boolean((await driveStatus())?.connected),
            backup: (project) => backupToDrive(project),
          }, Math.max(0, deadline - Date.now())).catch(() => undefined);
        }
      })().finally(() => { void api.completeClosePreparation(); });
    });
    // Se c'è qualcosa da salvare si chiede alla shell di aspettare; altrimenti la finestra si chiude subito.
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      const onDrive = driveAvailable() && autoBackupEnabled() && projectsToBackup(projectsRef.current, loadBackupMarks()).length > 0;
      if (!onDrive && !fileSyncRef.current?.hasUnsavedLinked()) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => { removePrepare(); window.removeEventListener("beforeunload", onBeforeUnload); };
  }, []);
  useEffect(() => { saveActiveProjectId(activeId); }, [activeId]);

  const active = projects.find((project) => project.projectId === activeId) ?? null;

  const upsert = useCallback((project: AlbumProjectV2, external: boolean) => {
    setProjects((current) => {
      const exists = current.some((item) => item.projectId === project.projectId);
      return exists ? current.map((item) => (item.projectId === project.projectId ? project : item)) : [project, ...current];
    });
    if (external) setRevision((value) => value + 1);
  }, []);

  const onWorkspaceChange = useCallback((project: AlbumProjectV2) => upsert(project, false), [upsert]);

  const openAlbum = useCallback((projectId: string) => { setStartInSocial(false); setActiveId(projectId); }, []);
  const fileSync = useFileSync({ projectsRef, active, upsert, open: openAlbum, setBanner });
  fileSyncRef.current = fileSync;
  const activeFileId = active?.projectId;
  const saveActiveToFile = useCallback(async () => (activeFileId ? fileSync.save(activeFileId) : null), [activeFileId, fileSync]);
  const exitAlbum = useCallback(async () => {
    if (activeFileId && !(await fileSync.confirmExit(activeFileId))) return;
    setStartInSocial(false);
    setActiveId(null);
  }, [activeFileId, fileSync]);
  const activeForLink = useRef(active);
  activeForLink.current = active;
  const onProjectFileSaved = useCallback((path: string | null) => { if (activeForLink.current) void fileSync.linkExported(activeForLink.current, path); }, [fileSync]);
  // Connettore AI (MCP): i comandi dell'AI collegata aprono, creano e impaginano album come i pulsanti.
  const registerAgent = useAgentBridge({
    projects,
    activeId,
    open: openAlbum,
    add: (project) => { upsert(project, true); setStartInSocial(false); setActiveId(project.projectId); },
    replace: (project) => upsert(project, true),
  });

  // Passaggio da Image Select Pro / Archivio Flow tramite l'app desktop.
  useEffect(() => {
    const api = window.filexDesktop;
    if (!api?.consumePendingOpenProjectPath || !api.consumePhotoSelectionHandoff || !api.markOpenProjectRequestReady || !api.onOpenProjectRequest) return;
    let alive = true;

    const consume = async (path: string) => {
      try {
        const handoff = await api.consumePhotoSelectionHandoff!(path);
        if (alive && handoff) {
          const incoming = projectFromHandoff(handoff);
          setProjects((current) => {
            const previous = current.find((item) => item.projectId === incoming.projectId);
            const merged = mergeIncomingProject(previous, incoming);
            return previous ? current.map((item) => (item.projectId === merged.projectId ? merged : item)) : [merged, ...current];
          });
          setRevision((value) => value + 1);
          setActiveId(incoming.projectId);
          setBanner(`${incoming.assets.length} foto ricevute da ${handoff.albumFlow?.sourceToolId === "archivio-flow" ? "Archivio Flow" : "Image Select Pro"}.`);
        }
      } catch (error) {
        if (alive) setBanner(error instanceof Error ? error.message : "Importazione dal Selector non riuscita.");
      } finally {
        await api.acknowledgeOpenProjectRequest?.(path).catch(() => undefined);
      }
    };
    const drain = async () => { const path = await api.consumePendingOpenProjectPath!(); if (path) await consume(path); };
    const remove = api.onOpenProjectRequest(() => { void drain(); });
    void api.markOpenProjectRequestReady().then(drain);
    return () => { alive = false; remove(); };
  }, []);

  const create = (result: NewAlbumResult) => {
    const project = createEmptyProject(result.name, result.sheet, result.style);
    pushRecentFormat({ widthCm: result.sheet.widthCm, heightCm: result.sheet.heightCm });
    upsert(project, true);
    setActiveId(project.projectId);
  };

  const createCarousel = () => {
    const project = createEmptyProject("Nuovo carosello");
    upsert(project, true);
    setStartInSocial(true);
    setActiveId(project.projectId);
  };

  const demo = () => {
    const project = createDemoProject();
    upsert(project, true);
    setActiveId(project.projectId);
  };

  const duplicate = (projectId: string) => {
    const source = projects.find((project) => project.projectId === projectId);
    if (!source) return;
    const copy: AlbumProjectV2 = { ...structuredClone(source), projectId: newId("album"), projectName: `${source.projectName} (copia)`, createdAt: nowIso(), updatedAt: nowIso() };
    setProjects((current) => [copy, ...current]);
  };

  /** Ripristino da Drive: l'album scaricato diventa un album nuovo accanto agli altri, mai in sostituzione. */
  const openCopy = (downloaded: AlbumProjectV2) => {
    const copy: AlbumProjectV2 = { ...downloaded, projectId: newId("album"), projectName: `${downloaded.projectName} (da Drive)`, createdAt: nowIso(), updatedAt: nowIso() };
    upsert(copy, true);
    setActiveId(copy.projectId);
    setBanner(`Copia di «${downloaded.projectName}» aperta da Google Drive.`);
  };

  const remove = (projectId: string) => {
    setProjects((current) => current.filter((project) => project.projectId !== projectId));
    fileSync.forget(projectId);
    if (activeId === projectId) setActiveId(null);
  };

  const setStage = (projectId: string, stage: AlbumStage) => {
    setProjects((current) => current.map((project) => (project.projectId === projectId && project.stage !== stage ? touch({ ...project, stage }) : project)));
  };

  const exportProject = async (projectId: string) => {
    const project = projects.find((candidate) => candidate.projectId === projectId);
    if (!project) return;
    try {
      const writer = hasDesktop() ? await chooseDesktopWriter() : browserWriter();
      if (!writer) return;
      const path = await exportProjectFile(project, writer);
      await fileSync.linkExported(project, path);
      setBanner(`Progetto «${project.projectName}» salvato (${writer.where()}).`);
    } catch (error) {
      setBanner(error instanceof Error ? error.message : "Impossibile salvare il progetto.");
    }
  };

  const importProjectFile = async (file: File | undefined) => {
    if (!file) return;
    // Con l'app desktop il file resta collegato all'album; senza, si importa come prima.
    if (await fileSync.openPicked(file)) return;
    try {
      const raw = await file.text();
      const project = parseAlbumProject(raw);
      await restoreEmbeddedMedia(readEmbeddedMedia(raw));
      upsert(project, true);
      setActiveId(project.projectId);
      setBanner(`Progetto «${project.projectName}» aperto.`);
    } catch (error) {
      setBanner(error instanceof Error ? error.message : "Impossibile aprire il progetto.");
    }
  };

  return (
    <div className="album-app">
      {license ? <div className={`license-notice license-notice--${license.level}`} role={license.level === "error" ? "alert" : "status"}>{license.text}</div> : null}
      {whatsNew ? <WhatsNewDialog releases={whatsNew} onClose={closeWhatsNew} /> : null}
      {fileSync.question ? <FileSyncDialog question={fileSync.question} /> : null}
      {active ? (
        <Workspace
          key={`${active.projectId}:${revision}`}
          initial={active}
          startInSocial={startInSocial}
          onChange={onWorkspaceChange}
          onExit={() => void exitAlbum()}
          onOpenCopy={openCopy}
          fileStatus={fileSync.status}
          onSaveToFile={fileSync.enabled ? saveActiveToFile : undefined}
          onProjectFileSaved={onProjectFileSaved}
          projectFilePath={fileSync.activePath}
          onPathsRebased={fileSync.rebaseSaved}
          onAgent={registerAgent}
        />
      ) : (
        <Home
          projects={projects}
          banner={saveFailed ? "Spazio di salvataggio locale esaurito: salva i progetti importanti in un file." : banner}
          legacy={initial.legacy}
          skipped={initial.skipped}
          onOpen={(id) => void fileSync.openFromHome(id)}
          autoBackup={autoBackup}
          onAutoBackup={driveAvailable() ? changeAutoBackup : undefined}
          onWhatsNew={openWhatsNew}
          reopenLast={reopenLast}
          onReopenLast={changeReopenLast}
          onCreate={create}
          onCreateCarousel={createCarousel}
          onDelete={remove}
          onDuplicate={duplicate}
          onStage={setStage}
          onExportProject={(id) => void exportProject(id)}
          onImportProject={() => projectInput.current?.click()}
          onDemo={demo}
        />
      )}
      <input ref={projectInput} type="file" accept=".json,application/json" hidden data-testid="project-input" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; void importProjectFile(file); }} />
    </div>
  );
}
