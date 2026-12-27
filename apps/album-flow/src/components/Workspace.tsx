import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AlbumAssetTag, AlbumAssetV2, AlbumProjectV2, AlbumSortKey, AlbumStage, AreaTemplate } from "@photo-tools/shared-types";
import { shapeOfTree } from "../engine/tree";
import { describeDrop } from "../engine/drop";
import { getDesktop, hasDesktop, hasOriginalBackup, openInEditor, refreshChangedFiles, restoreOriginalFile, revealInFolder, readSidecar, writeColorToFile, writeFlagsToXmp, writeRatingToXmp } from "../desktop/api";
import { sampleAssets } from "../desktop/colorSample";
import { colorTransform, saturationMatrix } from "../model/colorAdjust";
import { albumAssetIds, areaAssetIds, chapterAssetIds, colorClipOf, COLOR_PART_LABELS, COLOR_PARTS, matchSpread, matchToOthers, pasteColor, setColorAdjust, spreadAssetIds, withoutColorAdjust, type ColorClip, type ColorPart } from "../model/colorOps";
import { isNeutralTone, setColorTone } from "../model/colorTone";
import type { ColorEditorActions } from "./ColorEditor";
import { candidatesFromFiles, chooseFolderAndScan, fileKey, scanDroppedPaths } from "../desktop/importer";
import { setAlbumGap, alignFitAreas, refreshAssetShapes, applyCandidate, applyCandidateByNumber, applyFavoriteLayout, applyStyleToAlbum, applyStyleToSpread, mirrorArea, removeFavoriteLayout, resetDividerRatio, sanitizeStyle, saveFavoriteLayout, setAreaStyle, setDividerRatio, setLinked, shuffleArea, shuffleSpread } from "../model/areas";
import { autoBuildAlbum, fillSpread, nextEmptySpread, nextUnusedAssets, type AutoBuildOptions } from "../model/autobuild";
import { applyChapterPreset, assignAssets, createChapter, moveChapter, recolorChapter, removeChapter, renameChapter, type ChapterPreset } from "../model/chapters";
import { applyImport, folderOf, planImport } from "../model/import";
import { alignArea, appendAssets, dropOnSpreadPlanned, moveFrameToArea, moveItemToArea, moveRefusal, moveToNewSpread, moveToSpread, removeItem, removeItems, removeRefusal, replaceItemAsset, resetItemView, setItemBorder, setItemView, toggleItemLock } from "../model/items";
import { applySidecarReadings, setColorLabel, setPickStatus, rotateAssetQuarter, rotationRefusal, setCoverAsset, assetUsage, unusedAssets, clearRatings, setRatingPolicy, locateAsset, removeAssets, reorderAssets, setRating, setSortKey, toggleAssetsTag, type LibraryTab } from "../model/library";
import { countItems, findItem, hasFreeLayout, nowIso, touch } from "../model/project";
import { addSpread, clearSpread, duplicateSpread, moveSpread, moveSpreads, removeSpread, setSpreadDone, setSplitMode, splitRefusal, swapAreas, swapRefusal } from "../model/spreads";
import { STAGES } from "../model/store";
import { canRedo, canUndo, createHistory, mapHistory, pushHistory, redo, replacePresent, undo, type History } from "../history";
import { ContactSheet } from "./ContactSheet";
import { AutoBuildDialog } from "./AutoBuildDialog";
import { ChapterManager } from "./ChapterManager";
import { ClientPreview } from "./ClientPreview";
import { isExternalFileDrag } from "./dnd";
import { ExportDialog } from "./ExportDialog";
import { SocialStudio } from "./SocialStudio";
import { FormatDialog } from "./FormatDialog";
import { TemplateEditor, seedFromArea, type TemplateSeed } from "./TemplateEditor";
import { cropFrameTo } from "../model/freeCrop";
import { arrowIntent, deleteTargets, togglePicked } from "../model/gestures";
import { alignFrames, applyFrameRects, distributeFrames, duplicateFrames, movableFrames, nudgeFrames } from "../model/freeGroup";
import { applyTemplate as applyTemplateModel, applyTemplatesToAlbum, createTemplateId, loadTemplates, removeTemplate, reorderFrame, saveTemplates, setFrame, templateFromArea, templateTarget, upsertTemplate } from "../model/templates";
import { Filmstrip } from "./Filmstrip";
import { Icon } from "./icons";
import { ImportDialog, type ImportDecision, type ImportSource } from "./ImportDialog";
import { LibraryDock } from "./LibraryDock";
import { PhotoViewer } from "./PhotoViewer";
import { ColorDialog, type ColorStop } from "./ColorDialog";
import { ShortcutsDialog } from "./ShortcutsDialog";
import type { Draft } from "./SpreadView";
import type { FileStatus } from "../model/fileLink";
import { Stage, type StageActions } from "./Stage";
import type { DesignActions, DesignTab } from "./DesignPanel";
import { CloudDialog } from "./CloudDialog";
import { RelinkDialog } from "./RelinkDialog";
import { useMissingPhotos } from "../hooks/useMissingPhotos";
import { useNewFeature } from "../hooks/useNewFeature";
import { applyRelink } from "../model/relinkAssets";
import { applyPathMoves, autoRelink, dominantRemap, loadPathRemaps, relinkCandidates, rememberPathRemaps } from "../model/pathRemap";
import { driveAvailable } from "../desktop/cloud";
import { addTextBelow, alignOverlayToPage } from "../model/designAlign";
import { makeAreaFree, restoreAutomatic, setAreaLocked, setSpreadLock } from "../model/layoutLock";
import { canvasMeasure } from "../render/fonts";
import { insertPhrase, insertStory, planAlbumStories, proposalFromUnit, replaceWithPhrase, replaceWithStory, suggestStoryForSpread, type SuggestResult } from "../model/story";
import { storyById } from "../model/storyLibrary";
import { addGraphicOverlay, addTextOverlay, addTextStack, duplicateOverlay, orderOverlay, groupOverlays, moveOverlayGroup, removeOverlay, scaleOverlays, setAlbumBackground, setSpreadBackground, ungroupOverlay, updateOverlay, updateSpreadBackground } from "../model/design";
import { IconButton } from "./ui";
import { EventDateBox, EventDateDialog } from "./EventDate";
import { eventDateClues, fixTextDate, formatEventDay, ignoreDateMismatch, setEventDate, templateHasDate, textDateMismatches, type EventDateClues, type IsoDay } from "../model/eventDate";
import { useStableCallbacks } from "../hooks/useStableCallbacks";
import { useSimilarity } from "../hooks/useSimilarity";
import { ColorLooksContext } from "../hooks/useLookSrc";
import { setColorLook } from "../model/colorLook";
import { addAlternatives, addAlternativesRefusal, chooseAlternative, cycleAlternative, spreadAlternatives, suggestForSpread, type CellAlternatives, type SpreadSuggestion } from "../model/similar";
import { clearSimilarityOverrides, detachPhoto, joinPhotos, separatePhotos } from "../model/similarityOverrides";
import { SUGGESTED_TAB } from "./LibraryDock";
import type { WorkspaceAgent } from "../agent/useAgentBridge";
import { AgentConnectDialog, agentAvailable, useAgentStatus } from "./AgentConnectDialog";

const isTyping = (target: EventTarget | null) => {
  const element = target as HTMLElement | null;
  if (!element) return false;
  return element.tagName === "INPUT" || element.tagName === "TEXTAREA" || element.tagName === "SELECT" || element.isContentEditable;
};

function readNumber(key: string, fallback: number): number {
  try { const value = Number(localStorage.getItem(key)); return Number.isFinite(value) && value > 0 ? value : fallback; } catch { return fallback; }
}
function writeNumber(key: string, value: number) {
  try { localStorage.setItem(key, String(value)); } catch { /* preferenza non critica */ }
}

export interface WorkspaceProps {
  initial: AlbumProjectV2;
  onChange: (project: AlbumProjectV2) => void;
  onExit: () => void;
  /** Apre come album nuovo una copia (ripristino da Drive): quello attuale non viene toccato. */
  onOpenCopy?: (copy: AlbumProjectV2) => void;
  /** Il progetto nasce da «Nuovo carosello»: si apre subito la finestra dei social. */
  startInSocial?: boolean;
  /** Album collegato a un file su disco (lavoro da due PC); undefined senza app desktop. */
  fileStatus?: FileStatus | "unlinked";
  /** «Salva sul file»: restituisce il messaggio da mostrare, o null se annullato. */
  onSaveToFile?: () => Promise<string | null>;
  /** Dopo «Esporta → Salva progetto»: il file scritto (può diventare il collegamento). */
  onProjectFileSaved?: (path: string | null) => void;
  /** Percorso del file `.filex-album.json` collegato, su questo PC: serve a ritrovare da solo le foto viste da un altro PC. */
  projectFilePath?: string;
  /** Le foto sono state ritrovate da sole con un altro nome del disco: non è una modifica dell'album da salvare sul file. */
  onPathsRebased?: (before: AlbumProjectV2, after: AlbumProjectV2) => void;
  /** Connettore AI: l'editor offre le sue modifiche annullabili ai comandi dell'AI. */
  onAgent?: (agent: WorkspaceAgent | null) => void;
}

const FILE_STATE: Record<FileStatus, { text: string; tone: "ok" | "warn" | "danger" }> = {
  saved: { text: "Salvato sul file", tone: "ok" },
  unsaved: { text: "Modifiche non salvate sul file", tone: "warn" },
  "changed-elsewhere": { text: "Il file è stato cambiato da un altro PC", tone: "warn" },
  conflict: { text: "Il file è stato cambiato da un altro PC", tone: "warn" },
  unreachable: { text: "File non raggiungibile", tone: "danger" },
};

interface Toast { message: string; undo?: boolean }

const EMPTY_IDS: readonly string[] = [];
/** Dopo un rilascio che avrebbe lasciato la foto troppo piccola: la pagina è stata ridisposta (vedi `settleCellFloor`). */
const REBUILT_NOTE = "Lì la foto sarebbe diventata troppo piccola: ho ridisposto le foto della pagina.";
const NO_ALTERNATIVES: ReadonlyMap<string, CellAlternatives> = new Map();
const NO_SUGGESTIONS: readonly SpreadSuggestion[] = [];

/** L'editor: cronologia, selezione, gesti sulle foto, libreria, importazione, esportazione. */
/** Perché un cambio di layout non si può fare (spread finito o pagina bloccata), in una frase; null se si può. */
function layoutRefusal(spread: { done?: boolean; areas: ReadonlyArray<{ locked?: boolean }> } | undefined, areaIndex: number): string | null {
  if (spread?.done) return "Spread finito: riaprilo (D) per cambiare il layout.";
  if (spread?.areas[areaIndex]?.locked) return "Layout bloccato: sbloccalo (lucchetto) per cambiarlo.";
  return null;
}

type SidecarColor = "red" | "yellow" | "green" | "blue" | "purple" | null;

export function Workspace({ initial, onChange, onExit, onOpenCopy, startInSocial = false, fileStatus, onSaveToFile, onProjectFileSaved, projectFilePath, onPathsRebased, onAgent }: WorkspaceProps) {
  const [history, setHistoryState] = useState<History<AlbumProjectV2>>(() => createHistory(initial));
  // La cronologia più recente vive anche in una ref: i comandi si applicano in modo sincrono (una sola volta, anche in
  // StrictMode) e due modifiche nello stesso istante si compongono invece di sovrascriversi.
  const historyRef = useRef(history);
  const setHistory = useCallback((next: History<AlbumProjectV2>) => { historyRef.current = next; setHistoryState(next); }, []);
  const project = history.present;
  const lastCoalesce = useRef<{ key: string; at: number } | null>(null);
  const first = useRef(true);
  /** «Salva sul file» per la scorciatoia Ctrl/⌘+S (assegnato più sotto, a ogni render). */
  const saveToFileRef = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    onChange(project);
  }, [onChange, project]);

  const [spreadIndex, setSpreadIndex] = useState(0);
  const [activeArea, setActiveArea] = useState(0);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  /** Foto aperta nella finestra «Colore» (null = chiusa). */
  const [colorAssetId, setColorAssetId] = useState<string | null>(null);
  // Selezione multipla dello spread (Maiusc+clic): vale per «Modifica nell'editor»; un clic normale la azzera.
  const [pickedItemIds, setPickedItemIds] = useState<string[]>([]);
  const pickedRef = useRef(pickedItemIds);
  pickedRef.current = pickedItemIds;
  const selectedRef = useRef(selectedItemId);
  selectedRef.current = selectedItemId;
  // «Personalizza»: pannello di sfondi, testi e libreria; il testo o la grafica selezionati stanno sopra le foto.
  const [designOpen, setDesignOpen] = useState(false);
  const [designTab, setDesignTab] = useState<DesignTab>("text");
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  /** Scelta della data dell'evento: aperta da «Cambia» o inserendo un template con data quando le foto hanno più giorni. */
  const [dateDialog, setDateDialog] = useState<{ clues: EventDateClues; pending?: { options: Parameters<DesignActions["addText"]>[0]; behavior?: { stay?: boolean } } } | null>(null);
  const [focusSignal, setFocusSignal] = useState(0);
  // Elementi selezionati insieme al principale (Maiusc o Ctrl+clic), per agganciarli.
  const [extraOverlayIds, setExtraOverlayIds] = useState<string[]>([]);
  useEffect(() => { if (!selectedOverlayId) setExtraOverlayIds([]); }, [selectedOverlayId]);
  const [highlightItemId, setHighlightItemId] = useState<string | null>(null);
  const [cropMode, setCropMode] = useState(false);
  /** «Scegli più foto»: ogni clic su una foto la aggiunge o la toglie dalla selezione, senza tastiera (solo sulle pagine libere). */
  const [pickMode, setPickMode] = useState(false);
  /** «Selezione ad area»: finché è accesa, trascinare (anche sopra una foto) traccia il rettangolo di selezione; si spegne da sola a fine gesto. */
  const [marqueeMode, setMarqueeMode] = useState(false);
  const [lineTool, setLineTool] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [libTab, setLibTab] = useState<LibraryTab>("all");
  const [libSelection, setLibSelection] = useState<string[]>([]);
  const libSelectionRef = useRef(libSelection);
  libSelectionRef.current = libSelection;
  /** Il colore messo da parte con «Copia impostazioni» (Ctrl/⌘+Maiusc+C), da incollare su altre foto. */
  const [colorClip, setColorClip] = useState<{ clip: ColorClip; parts: ColorPart[]; from: string } | null>(null);
  const colorClipRef = useRef(colorClip);
  colorClipRef.current = colorClip;
  /** Le parti del colore da copiare o applicare: si ricordano fra una sessione e l'altra (predefinito: solo il look). */
  const [colorParts, setColorPartsState] = useState<ColorPart[]>(() => {
    try { const stored = JSON.parse(localStorage.getItem("filex.albumFlow.colorParts") ?? "null"); if (Array.isArray(stored)) return COLOR_PARTS.filter((part) => stored.includes(part)); } catch { /* preferenza non valida */ }
    return ["look"];
  });
  const colorPartsRef = useRef(colorParts);
  colorPartsRef.current = colorParts;
  const setColorParts = useCallback((parts: ColorPart[]) => {
    setColorPartsState(parts);
    try { localStorage.setItem("filex.albumFlow.colorParts", JSON.stringify(parts)); } catch { /* preferenza non critica */ }
  }, []);
  /** Richiesta di mostrare una foto nella libreria (tasto destro → «Trova nella libreria»). */
  const [revealAsset, setRevealAsset] = useState<{ id: string; n: number } | null>(null);
  const [thumbSize, setThumbSize] = useState(() => readNumber("filex.albumFlow.thumbSize", 120));
  // Altezza della libreria: finché non la sposti tu si adatta alla finestra (null).
  const [dockHeight, setDockHeight] = useState<number | null>(() => { const stored = readNumber("filex.albumFlow.dockHeight", 0); return stored >= 120 ? stored : null; });
  const [dockCollapsed, setDockCollapsed] = useState(() => readNumber("filex.albumFlow.dockCollapsed", 0) === 1);
  const toggleDock = useCallback(() => setDockCollapsed((collapsed) => { writeNumber("filex.albumFlow.dockCollapsed", collapsed ? 0 : 1); return !collapsed; }), []);
  const [zoom, setZoom] = useState(1);
  const [guides, setGuides] = useState(false);
  const [sizes, setSizes] = useState(() => readNumber("filex.albumFlow.sizes", 0) === 1);
  const [layoutsOpen, setLayoutsOpen] = useState(false);
  const [zone, setZone] = useState<"stage" | "library">("stage");
  const [dialog, setDialog] = useState<null | "autobuild" | "export" | "shortcuts" | "chapters" | "format" | "template" | "cloud" | "relink" | "contact" | "social">(startInSocial ? "social" : null);
  /** Dopo aver importato le prime foto dalla finestra dei social, ci si ritorna da soli. */
  const reopenSocial = useRef(false);
  const [templates, setTemplates] = useState<AreaTemplate[]>(() => loadTemplates());
  const [templateEdit, setTemplateEdit] = useState<{ initial?: AreaTemplate; seed?: TemplateSeed } | null>(null);
  const [viewer, setViewer] = useState<null | { ids: string[]; index: number; fromLibrary: boolean }>(null);
  /** Ultima foto guardata nella vista grande: alla chiusura la libreria si porta lì (e la seleziona), così non si perde il punto. */
  const lastViewedRef = useRef<string | null>(null);
  const [presenting, setPresenting] = useState(false);
  const [importSource, setImportSource] = useState<ImportSource | null>(null);
  const [dropOverlay, setDropOverlay] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const flashTimer = useRef<number | undefined>(undefined);
  const fileInput = useRef<HTMLInputElement>(null);
  const desktop = hasDesktop();

  const notify = useCallback((message: string, undoable = false) => {
    setToast({ message, undo: undoable });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), undoable ? 7000 : 4500);
  }, []);

  const storeTemplates = useCallback((next: AreaTemplate[]) => { setTemplates(next); if (!saveTemplates(next)) notify("Non riesco a salvare i template su questo computer."); }, [notify]);

  const commit = useCallback((updater: (current: AlbumProjectV2) => AlbumProjectV2, coalesceKey?: string) => {
    const current = historyRef.current;
    let next: AlbumProjectV2;
    try { next = updater(current.present); } catch (error) {
      notify(error instanceof Error ? error.message : "Operazione non riuscita.");
      return;
    }
    const now = Date.now();
    const previous = lastCoalesce.current;
    const merge = Boolean(coalesceKey) && previous !== null && previous.key === coalesceKey && now - previous.at < 900;
    lastCoalesce.current = coalesceKey ? { key: coalesceKey, at: now } : null;
    setHistory(merge ? replacePresent(current, next) : pushHistory(current, next));
  }, [notify, setHistory]);

  const assets = useMemo(() => new Map(project.assets.map((asset) => [asset.id, asset])), [project.assets]);
  const colorLooks = useMemo(() => new Map((project.colorLooks ?? []).map((look) => [look.id, look])), [project.colorLooks]);
  const usage = useMemo(() => assetUsage(project), [project]);
  /** Tutte le foto dell'album, spread per spread: le frecce della finestra «Colore» le percorrono in ordine. */
  const colorStops = useMemo<ColorStop[]>(() => (colorAssetId ? project.spreads.flatMap((candidate, spreadAt) => spreadAssetIds(project, candidate.id).map((assetId) => ({ spreadIndex: spreadAt, assetId }))) : []), [colorAssetId, project]);
  const count = project.spreads.length;
  const index = Math.min(spreadIndex, Math.max(count - 1, 0));
  const spread = project.spreads[index];
  // La finestra «Colore» segue le frecce anche nello spread vicino; si chiude se la foto non è più nello spread aperto.
  useEffect(() => {
    if (colorAssetId && !(spread && spread.areas.some((area) => area.items.some((item) => item.assetId === colorAssetId)))) setColorAssetId(null);
  }, [colorAssetId, spread]);
  const areaIndex = spread ? Math.min(activeArea, spread.areas.length - 1) : 0;
  // Momenti e foto simili: l'analisi dipende solo dalla libreria; i comandi la leggono dalla ref (gestori stabili).
  const { analysis, progress: similarityProgress } = useSimilarity(project);
  const analysisRef = useRef(analysis);
  analysisRef.current = analysis;
  // Connettore AI: i comandi dell'AI passano dalla stessa cronologia dei pulsanti (Ctrl+Z li annulla uno per uno).
  const projectId = project.projectId;
  const [connecting, setConnecting] = useState(false);
  const agentStatus = useAgentStatus(agentAvailable());
  useEffect(() => {
    if (!onAgent) return undefined;
    onAgent({
      projectId,
      current: () => historyRef.current.present,
      // L'updater gira qui, fuori da commit: così un errore arriva all'AI invece di diventare un avviso a schermo.
      commit: (updater) => { const next = updater(historyRef.current.present); commit(() => next); return historyRef.current.present; },
      analysis: () => analysisRef.current,
      notify: (message) => notify(message, true),
    });
    return () => onAgent(null);
  }, [commit, notify, onAgent, projectId]);
  const [grouping, setGrouping] = useState(() => readNumber("filex.albumFlow.groupSimilar", 1) === 1);
  const alternatives = useMemo(() => (spread ? spreadAlternatives(project, analysis, spread.id, usage) : NO_ALTERNATIVES), [analysis, project, spread, usage]);
  const suggestions = useMemo(() => (spread && libTab === SUGGESTED_TAB ? suggestForSpread(project, analysis, spread.id, 30, usage) : NO_SUGGESTIONS), [analysis, libTab, project, spread, usage]);

  useEffect(() => { if (spreadIndex !== index) setSpreadIndex(index); }, [index, spreadIndex]);
  useEffect(() => {
    if (selectedItemId && !spread?.areas.some((area) => area.items.some((item) => item.id === selectedItemId))) { setSelectedItemId(null); setCropMode(false); }
  }, [selectedItemId, spread]);
  useEffect(() => {
    if (pickedItemIds.length === 0) return;
    const present = new Set(spread?.areas.flatMap((area) => area.items.map((item) => item.id)));
    if (pickedItemIds.some((id) => !present.has(id))) setPickedItemIds((ids) => ids.filter((id) => present.has(id)));
  }, [pickedItemIds, spread]);
  useEffect(() => { if (activeArea !== areaIndex) setActiveArea(areaIndex); }, [activeArea, areaIndex]);
  // Lo strumento «linea» vale solo per la foto in ritaglio: cambiando foto o chiudendo il ritaglio si spegne.
  useEffect(() => { setLineTool(false); }, [selectedItemId, cropMode]);

  // Un file modificato fuori dal programma (per esempio salvato da Photoshop): al ritorno nella finestra le foto si rileggono
  // e, se le misure sono cambiate, i layout si riallineano.
  useEffect(() => {
    if (!hasDesktop()) return undefined;
    let busy = false;
    let last = 0;
    const check = async () => {
      if (busy || document.visibilityState === "hidden" || Date.now() - last < 1500) return;
      busy = true;
      last = Date.now();
      try {
        const withPath = historyRef.current.present.assets.filter((asset) => asset.absolutePath);
        const changed = new Set(await refreshChangedFiles(withPath.map((asset) => asset.absolutePath!)));
        if (changed.size === 0) return;
        const updates: Array<{ assetId: string; width: number; height: number }> = [];
        for (const asset of withPath) {
          if (!changed.has(asset.absolutePath!)) continue;
          const size = await getDesktop()?.getImageDimensions?.(asset.absolutePath!).catch(() => null);
          if (size) updates.push({ assetId: asset.id, width: size.width, height: size.height });
        }
        if (updates.length) commit((p) => refreshAssetShapes(p, updates));
        notify(changed.size === 1 ? "Una foto è stata modificata sul disco: l'ho aggiornata." : `${changed.size} foto sono state modificate sul disco: le ho aggiornate.`);
      } finally { busy = false; }
    };
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => { window.removeEventListener("focus", check); document.removeEventListener("visibilitychange", check); };
  }, [commit, notify]);

  // Le stelle cambiate (anche con annulla/ripeti) vengono scritte nel file XMP accanto alla foto, come fa il Selector.
  const ratings = useRef<Map<string, number>>(new Map());
  useEffect(() => {
    for (const asset of project.assets) {
      const value = asset.rating ?? 0;
      const known = ratings.current.get(asset.id);
      if (known === undefined) ratings.current.set(asset.id, value);
      else if (known !== value) {
        ratings.current.set(asset.id, value);
        if (asset.absolutePath && getDesktop() && project.settings.ratingPolicy !== "project") void writeRatingToXmp(asset.absolutePath, value).then((ok) => { if (!ok) notify("Non sono riuscito a scrivere le stelle nel file XMP: restano salvate nell'album."); });
      }
    }
  }, [project.assets, notify]);

  // Segno (selezionata/scartata), colore ed etichette: stesso schema delle stelle. Le etichette vanno nel file anche come parole chiave, che Lightroom mostra.
  const flagsKey = (asset: { pickStatus?: string; colorLabel?: string | null; customLabels?: string[] }) => `${asset.pickStatus ?? "unmarked"}|${asset.colorLabel ?? ""}|${(asset.customLabels ?? []).join("")}`;
  const flags = useRef<Map<string, string>>(new Map());
  useEffect(() => {
    for (const asset of project.assets) {
      const key = flagsKey(asset);
      const known = flags.current.get(asset.id);
      if (known === undefined) flags.current.set(asset.id, key);
      else if (known !== key) {
        flags.current.set(asset.id, key);
        if (asset.absolutePath && getDesktop() && project.settings.ratingPolicy !== "project") void writeFlagsToXmp(asset.absolutePath, { pickStatus: asset.pickStatus ?? "unmarked", colorLabel: asset.colorLabel ?? null, customLabels: asset.customLabels ?? [] }).then((ok) => { if (!ok) notify("Non sono riuscito a scrivere il segno o il colore nel file XMP: restano salvati nell'album."); });
      }
    }
  }, [project.assets, project.settings.ratingPolicy, notify]);

  const pickMany = useCallback((ids: string[], status: "picked" | "rejected" | "unmarked") => commit((p) => setPickStatus(p, ids, status)), [commit]);
  const colorMany = useCallback((ids: string[], color: "red" | "yellow" | "green" | "blue" | "purple" | null) => commit((p) => setColorLabel(p, ids, color)), [commit]);

  // Scrive in tutti i file XMP segno, colore ed etichette (anche come parole chiave): per far vedere a Lightroom ciò che c'è già nell'album.
  const writeAllToLightroom = useCallback(async () => {
    const assets = historyRef.current.present.assets.filter((asset) => asset.absolutePath);
    if (!getDesktop() || assets.length === 0) { notify("Serve l'app desktop e foto prese da una cartella."); return; }
    notify(`Scrivo i dati di ${assets.length} foto nei file XMP…`);
    let failed = 0;
    for (let offset = 0; offset < assets.length; offset += 6) {
      await Promise.all(assets.slice(offset, offset + 6).map(async (asset) => {
        flags.current.set(asset.id, flagsKey(asset));
        const ok = await writeFlagsToXmp(asset.absolutePath!, { pickStatus: asset.pickStatus ?? "unmarked", colorLabel: asset.colorLabel ?? null, customLabels: asset.customLabels ?? [], ratingIfNew: asset.rating ?? 0 });
        if (!ok) failed += 1;
      }));
    }
    notify(failed ? `Scritti i file XMP, ma ${failed} non sono riuscito a scriverli.` : "Fatto. In Lightroom: Metadati → Leggi metadati dal file.", true);
  }, [notify]);

  // Rilegge dai file XMP stelle, segno e colore cambiati fuori (per esempio in Lightroom).
  const readFromLightroom = useCallback(async () => {
    const assets = historyRef.current.present.assets.filter((asset) => asset.absolutePath);
    if (!getDesktop() || assets.length === 0) { notify("Serve l'app desktop e foto prese da una cartella."); return; }
    notify(`Leggo i file XMP di ${assets.length} foto…`);
    const readings: Array<{ assetId: string; rating: number | null; pickStatus: "picked" | "rejected" | "unmarked"; colorLabel: SidecarColor }> = [];
    for (let offset = 0; offset < assets.length; offset += 8) {
      await Promise.all(assets.slice(offset, offset + 8).map(async (asset) => {
        const info = await readSidecar(asset.absolutePath!);
        if (info) readings.push({ assetId: asset.id, rating: info.rating, pickStatus: info.pickStatus, colorLabel: info.colorLabel });
      }));
    }
    const result = applySidecarReadings(historyRef.current.present, readings);
    if (result.changed === 0) { notify("Nessuna differenza: l'album è già allineato ai file XMP.", true); return; }
    // I valori letti sono già nel file: non vanno riscritti.
    for (const asset of result.project.assets) { flags.current.set(asset.id, flagsKey(asset)); ratings.current.set(asset.id, asset.rating ?? 0); }
    commit(() => result.project);
    notify(result.changed === 1 ? "Aggiornata 1 foto da Lightroom." : `Aggiornate ${result.changed} foto da Lightroom.`, true);
  }, [commit, notify]);

  const goTo = useCallback((next: number) => {
    setSpreadIndex(Math.min(Math.max(next, 0), Math.max(count - 1, 0)));
    setSelectedItemId(null); setPickedItemIds([]); setSelectedOverlayId(null); setCropMode(false); setPickMode(false); setMarqueeMode(false); setDraft(null); setActiveArea(0);
  }, [count]);

  const doUndo = useCallback(() => { lastCoalesce.current = null; setHistory(undo(historyRef.current)); setDraft(null); }, [setHistory]);
  const doRedo = useCallback(() => { lastCoalesce.current = null; setHistory(redo(historyRef.current)); setDraft(null); }, [setHistory]);

  // ------------------------------------------------------------------- libreria
  /** Avviso per le foto già presenti altrove nell'album: una foto dalla libreria si copia, quindi finirebbe in due posti. */
  const usedNote = useCallback((ids: readonly string[], _where?: number): string => {
    const spreads = new Set<number>();
    let count = 0;
    for (const id of ids) {
      const refs = usage.get(id) ?? [];
      if (refs.length) { count += 1; refs.forEach((ref) => spreads.add(ref.spreadIndex + 1)); }
    }
    if (count === 0) return "";
    return ` Attenzione: ${count === 1 ? "è già" : `${count} sono già`} nell'album (spread ${[...spreads].sort((a, b) => a - b).slice(0, 4).join(", ")}): ora ${count === 1 ? "compare" : "compaiono"} due volte.`;
  }, [usage]);

  const placeAssets = useCallback((assetIds: string[]) => {
    if (assetIds.length === 0) return;
    let targetSpread = index;
    const created = project.spreads.length === 0;
    commit((p) => {
      let next = p;
      if (next.spreads.length === 0) next = addSpread(next);
      const current = next.spreads[Math.min(index, next.spreads.length - 1)];
      const area = Math.min(areaIndex, current.areas.length - 1);
      const after = selectedItemId && current.areas[area].items.some((item) => item.id === selectedItemId) ? selectedItemId : undefined;
      return appendAssets(next, current.id, area, assetIds, after);
    });
    if (created) { targetSpread = 0; setSpreadIndex(0); }
    const room = project.spreads[targetSpread]?.areas[areaIndex]?.items.length ?? 0;
    notify(room + assetIds.length > 12 ? "Un'area contiene al massimo 12 foto." : `${assetIds.length === 1 ? "Foto aggiunta" : `${assetIds.length} foto aggiunte`} allo spread ${targetSpread + 1}.${usedNote(assetIds, targetSpread)}`);
  }, [areaIndex, commit, index, notify, project.spreads, selectedItemId]);

  const rate = useCallback((assetId: string, rating: number) => commit((p) => setRating(p, assetId, rating)), [commit]);
  const rateMany = useCallback((ids: string[], rating: number) => commit((p) => ids.reduce((current, id) => setRating(current, id, rating), p)), [commit]);
  const tagMany = useCallback((ids: string[], tag: AlbumAssetTag) => {
    commit((p) => toggleAssetsTag(p, ids, tag));
    notify(tag === "social"
      ? "Segnalazione aggiornata: nel carosello le foto «Per i social» vengono scelte per prime (pulsante «Riscegli le foto» se ne hai già uno)."
      : "Segnalazione aggiornata: con Auto Build le foto «copertina» e «principale» hanno un'area propria, il «panorama» un foglio intero.");
  }, [commit, notify]);

  const assign = useCallback((ids: string[], chapterId: string | null) => {
    commit((p) => assignAssets(p, ids, chapterId));
    const chapter = chapterId ? project.chapters.find((candidate) => candidate.id === chapterId) : null;
    notify(`${ids.length === 1 ? "Foto spostata" : `${ids.length} foto spostate`} ${chapter ? `in «${chapter.title}»` : "fuori dai capitoli"}.`);
  }, [commit, notify, project.chapters]);

  const localize = useCallback((assetId: string) => {
    const ref = locateAsset(project, assetId);
    if (!ref) { notify("Questa foto non è ancora in nessuno spread."); return; }
    goTo(ref.spreadIndex);
    setActiveArea(ref.areaIndex);
    setSelectedItemId(ref.itemId);
    setHighlightItemId(ref.itemId);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setHighlightItemId(null), 1800);
  }, [goTo, notify, project]);

  const openViewer = useCallback((assetId: string, ids: string[], fromLibrary = true) => {
    const at = ids.indexOf(assetId);
    lastViewedRef.current = assetId;
    setViewer({ ids: ids.length ? ids : [assetId], index: Math.max(0, at), fromLibrary });
  }, []);

  const viewItem = useCallback((itemId: string) => {
    if (!spread) return;
    const ids = spread.areas.flatMap((area) => area.items.map((item) => item.assetId));
    const found = findItem(project, itemId);
    if (found) openViewer(found.item.assetId, Array.from(new Set(ids)), false);
  }, [openViewer, project, spread]);

  const edit = useCallback(async (assetId: string) => {
    const asset = assets.get(assetId);
    if (!asset?.absolutePath) return;
    const result = await openInEditor(asset.absolutePath);
    notify(result.message);
  }, [assets, notify]);

  /** Apre in un colpo solo più foto dello spread nell'editor esterno (senza ripetizioni dello stesso file). */
  const editMany = useCallback(async (itemIds: string[]) => {
    const paths = new Set<string>();
    for (const itemId of itemIds) {
      const found = findItem(historyRef.current.present, itemId);
      const path = found ? assets.get(found.item.assetId)?.absolutePath : undefined;
      if (path) paths.add(path);
    }
    if (paths.size === 0) { notify("Queste foto non hanno un file sul disco da aprire."); return; }
    const result = await openInEditor([...paths]);
    notify(result.message);
  }, [assets, notify]);

  const reveal = useCallback(async (assetId: string) => {
    const asset = assets.get(assetId);
    if (asset?.absolutePath && !(await revealInFolder(asset.absolutePath))) notify("Il file non si trova più nella sua cartella.");
  }, [assets, notify]);

  /** Copia uno o più nomi di file, uno per riga, nell'ordine in cui sono nella libreria. */
  const copyName = useCallback(async (assetIds: string[]) => {
    const chosen = assetIds.map((id) => assets.get(id)).filter((asset): asset is NonNullable<typeof asset> => Boolean(asset));
    if (chosen.length === 0) return;
    const order = new Map(project.assets.map((asset, index) => [asset.id, index]));
    chosen.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
    try {
      await navigator.clipboard.writeText(chosen.map((asset) => asset.fileName).join("\n"));
      notify(chosen.length === 1 ? `Nome copiato: ${chosen[0].fileName}` : `${chosen.length} nomi copiati, uno per riga.`);
    } catch { notify("Non riesco a copiare negli appunti."); }
  }, [assets, notify, project.assets]);

  // ------------------------------------------------------------------ importazione
  const importFolder = useCallback(async () => {
    try {
      const result = await chooseFolderAndScan();
      if (!result) return;
      if (result.candidates.length === 0) { notify("Nessuna foto trovata nella cartella scelta."); return; }
      setImportSource({ candidates: result.candidates, label: result.sourceName ? `Cartella «${result.sourceName}»` : "Cartella scelta", ignoredRaw: result.ignoredRaw, folders: result.folders, originals: null });
    } catch (error) { notify(error instanceof Error ? error.message : "Impossibile leggere la cartella."); }
  }, [notify]);

  const importFromFiles = useCallback((files: File[]) => {
    const candidates = candidatesFromFiles(files);
    if (candidates.length === 0) { notify("Nessun file immagine riconosciuto (JPG, PNG, WebP, TIFF, RAW)."); return; }
    const originals = new Map(files.map((file) => [fileKey(file), file]));
    setImportSource({ candidates, label: candidates.length === 1 ? candidates[0].fileName : `${candidates.length} foto scelte`, ignoredRaw: 0, folders: 0, originals });
  }, [notify]);

  const confirmImport = useCallback((decision: ImportDecision) => {
    setImportSource(null);
    let added = 0;
    let skipped = 0;
    let chapterTitle = "";
    let targetTab: LibraryTab = libTab;
    commit((p) => {
      let next = p;
      let chapterId = decision.chapterId;
      if (decision.newChapterTitle) {
        next = createChapter(next, decision.newChapterTitle);
        chapterId = next.chapters[next.chapters.length - 1].id;
      }
      const plan = planImport(next, decision.candidates);
      const result = applyImport(next, plan, { chapterId, duplicates: decision.duplicates });
      added = result.addedAssetIds.length;
      skipped = result.skipped;
      chapterTitle = chapterId ? result.project.chapters.find((chapter) => chapter.id === chapterId)?.title ?? "" : "";
      targetTab = chapterId ?? "all";
      const firstPath = decision.candidates.find((candidate) => candidate.absolutePath)?.absolutePath;
      return result.project.sourceFolderPath || !firstPath ? result.project : touch({ ...result.project, sourceFolderPath: folderOf(firstPath) });
    });
    setLibTab(targetTab);
    notify(added === 0 ? "Nessuna nuova foto da importare." : `${added} ${added === 1 ? "foto importata" : "foto importate"}${chapterTitle ? ` in «${chapterTitle}»` : ""}${skipped ? `, ${skipped} già presenti saltate` : ""}.`);
  }, [commit, libTab, notify]);

  // Trascinamento di file e cartelle dal sistema sulla finestra.
  useEffect(() => {
    const over = (event: DragEvent) => {
      if (!isExternalFileDrag(event as unknown as { dataTransfer: DataTransfer | null })) return;
      event.preventDefault();
      setDropOverlay(true);
    };
    const leave = (event: DragEvent) => { if (event.relatedTarget === null) setDropOverlay(false); };
    const drop = (event: DragEvent) => {
      if (!isExternalFileDrag(event as unknown as { dataTransfer: DataTransfer | null })) return;
      event.preventDefault();
      setDropOverlay(false);
      const files = Array.from(event.dataTransfer?.files ?? []);
      if (files.length === 0) return;
      const api = getDesktop();
      if (api?.getPathForFile) {
        const paths = files.map((file) => { try { return api.getPathForFile(file); } catch { return ""; } }).filter(Boolean);
        void scanDroppedPaths(paths).then((result) => {
          if (result.candidates.length === 0) { notify("Nessuna foto trovata tra gli elementi trascinati."); return; }
          setImportSource({ candidates: result.candidates, label: result.folders ? `${result.folders} ${result.folders === 1 ? "cartella trascinata" : "cartelle trascinate"}` : `${result.candidates.length} foto trascinate`, ignoredRaw: result.ignoredRaw, folders: result.folders, originals: null });
        });
      } else importFromFiles(files);
    };
    window.addEventListener("dragenter", over);
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => { window.removeEventListener("dragenter", over); window.removeEventListener("dragover", over); window.removeEventListener("dragleave", leave); window.removeEventListener("drop", drop); };
  }, [importFromFiles, notify]);

  // -------------------------------------------------------------------- azioni dello spread
  const spreadId = spread?.id ?? "";
  /** Ritocco colore: cursori, abbinamento ai colori dello spread, scrittura sul file originale (dopo la conferma nel pannello) e ripristino. */
  const colorActions = useMemo<ColorEditorActions>(() => ({
    adjust: (assetId, adjust) => commit((p) => setColorAdjust(p, [assetId], adjust), `adj:${assetId}`),
    tone: (assetId, tone) => commit((p) => setColorTone(p, [assetId], tone), `tone:${assetId}`),
    look: (assetId, look, amount) => commit((p) => setColorLook(p, [assetId], look, amount), `look:${assetId}`),
    copyTo: (assetId, scope, parts) => {
      const now = historyRef.current.present;
      const targets = scope.kind === "spread" ? spreadAssetIds(now, spreadId)
        : scope.kind === "page" ? areaAssetIds(now, spreadId, scope.index)
        : scope.kind === "chapter" ? chapterAssetIds(now, assetId)
        : scope.kind === "album" ? albumAssetIds(now)
        : libSelectionRef.current;
      const ids = targets.filter((id) => id !== assetId && now.assets.some((asset) => asset.id === id));
      const where = scope.kind === "spread" ? "dello spread" : scope.kind === "page" ? (scope.index === 0 ? "della pagina sinistra" : "della pagina destra")
        : scope.kind === "chapter" ? "del capitolo" : scope.kind === "album" ? "dell'album" : "selezionate";
      if (ids.length === 0) return `Non ci sono altre foto ${where}.`;
      const clip = colorClipOf(now, assetId);
      if (!clip || !parts.length) return "Scegli almeno una parte da copiare.";
      commit((p) => pasteColor(p, ids, clip, parts));
      if (historyRef.current.present === now) return `Le foto ${where} hanno già questo colore.`;
      const what = parts.map((part) => COLOR_PART_LABELS[part]).join(", ");
      return `${what} su ${ids.length === 1 ? "1 foto" : `${ids.length} foto`} ${where}. Annulla (Ctrl/⌘+Z) se non ti convince.`;
    },
    copyClip: (assetId, parts) => {
      const now = historyRef.current.present;
      const clip = colorClipOf(now, assetId);
      if (!clip) return "Foto non trovata.";
      if (!parts.length) return "Scegli almeno una parte da copiare.";
      const from = now.assets.find((asset) => asset.id === assetId)?.fileName ?? "la foto";
      setColorClip({ clip, parts: [...parts], from });
      return `Copiato da ${from}: ${parts.map((part) => COLOR_PART_LABELS[part]).join(", ")}. Incolla con Ctrl/⌘+Maiusc+V.`;
    },
    pasteClip: (assetIds) => {
      const held = colorClipRef.current;
      if (!held) return "Prima copia le impostazioni da una foto (Ctrl/⌘+Maiusc+C).";
      const now = historyRef.current.present;
      const ids = assetIds.filter((id) => now.assets.some((asset) => asset.id === id));
      if (!ids.length) return "Scegli una foto su cui incollare.";
      commit((p) => pasteColor(p, ids, held.clip, held.parts));
      if (historyRef.current.present === now) return ids.length === 1 ? "La foto ha già questo colore." : "Le foto hanno già questo colore.";
      return `Incollato (${held.parts.map((part) => COLOR_PART_LABELS[part]).join(", ")}) su ${ids.length === 1 ? "1 foto" : `${ids.length} foto`}. Annulla con Ctrl/⌘+Z.`;
    },
    scopes: (assetId) => {
      const now = historyRef.current.present;
      const chapter = now.chapters.find((candidate) => candidate.assetIds.includes(assetId));
      const others = (ids: readonly string[]) => ids.filter((id) => id !== assetId).length;
      return {
        chapter: chapter ? { name: chapter.title, count: others(chapterAssetIds(now, assetId)) } : null,
        album: others(albumAssetIds(now)),
        selection: others(libSelectionRef.current),
      };
    },
    match: async (assetId, scope) => {
      const now = historyRef.current.present;
      const ids = spreadAssetIds(now, spreadId);
      const samples = await sampleAssets(now.assets.filter((asset) => ids.includes(asset.id)));
      if (samples.size < 2 || !samples.has(assetId)) return "Non riesco a leggere abbastanza foto dello spread per confrontarle.";
      const before = historyRef.current.present;
      commit((p) => (scope === "spread" ? matchSpread(p, spreadId, samples) : matchToOthers(p, spreadId, assetId, samples)));
      if (historyRef.current.present === before) return scope === "spread" ? "Le foto dello spread hanno già colori simili: non serve cambiare nulla." : "Questa foto ha già colori simili alle altre: non serve cambiare nulla.";
      return scope === "spread" ? "Colori dello spread uniformati. Puoi ritoccare ogni foto o annullare." : "Foto adattata alle altre dello spread. Puoi ritoccarla o annullare.";
    },
    save: async (assetId) => {
      const asset = historyRef.current.present.assets.find((candidate) => candidate.id === assetId);
      if (!asset?.absolutePath) return { ok: false, message: "Questa foto non ha un file sul disco." };
      if (asset.colorLook) return { ok: false, message: "Con un look attivo la correzione resta nell'album: per ora sul file si scrivono solo i cursori." };
      if (!isNeutralTone(asset.colorTone)) return { ok: false, message: "Luci, Ombre, Color grading e Mixer restano nell'album: per ora sul file si scrivono solo i cursori lineari." };
      if (!asset.colorAdjust) return { ok: false, message: "Non c'è nessuna correzione da scrivere." };
      const t = colorTransform(asset.colorAdjust);
      const result = await writeColorToFile(asset.absolutePath, { matrix: saturationMatrix(t.saturation).flat(), slope: t.slope, intercept: t.intercept });
      if (!result.ok) return result;
      // Il file ora contiene la correzione: si rilegge l'immagine e la correzione esce dal progetto, in ogni passo della cronologia
      // (un «Annulla» non deve riapplicarla sopra un file già corretto).
      await refreshChangedFiles([asset.absolutePath]);
      const size = await getDesktop()?.getImageDimensions?.(asset.absolutePath).catch(() => null);
      setHistory(mapHistory(historyRef.current, (state) => withoutColorAdjust(state, assetId)));
      if (size) commit((p) => refreshAssetShapes(p, [{ assetId, width: size.width, height: size.height }]));
      return result;
    },
    restore: async (assetId) => {
      const asset = historyRef.current.present.assets.find((candidate) => candidate.id === assetId);
      if (!asset?.absolutePath) return { ok: false, message: "Questa foto non ha un file sul disco." };
      const result = await restoreOriginalFile(asset.absolutePath);
      if (!result.ok) return result;
      await refreshChangedFiles([asset.absolutePath]);
      const size = await getDesktop()?.getImageDimensions?.(asset.absolutePath).catch(() => null);
      if (size) commit((p) => refreshAssetShapes(p, [{ assetId, width: size.width, height: size.height }]));
      return result;
    },
    hasBackup: async (assetId) => {
      const asset = historyRef.current.present.assets.find((candidate) => candidate.id === assetId);
      return asset?.absolutePath ? hasOriginalBackup(asset.absolutePath) : false;
    },
  }), [commit, setHistory, spreadId]);

  const actions: StageActions = useMemo(() => ({
    activateArea: (i) => setActiveArea(i),
    togglePick: (itemId, i) => {
      setZone("stage"); setActiveArea(i); setSelectedOverlayId(null); setCropMode(false);
      // Una foto selezionata oppure più foto scelte, mai le due cose insieme: con una sola foto rimasta, quella diventa la selezionata.
      const next = togglePicked({ selected: selectedRef.current, picked: pickedRef.current }, itemId);
      setPickedItemIds([...next.picked]);
      setSelectedItemId(next.selected);
    },
    editItems: (itemIds) => void editMany(itemIds),
    pickItems: (itemIds, i) => {
      setZone("stage"); setActiveArea(i); setSelectedOverlayId(null); setCropMode(false);
      // Una sola foto presa dal rettangolo è una foto selezionata come le altre; più foto formano la selezione multipla (senza foto singola selezionata).
      setPickedItemIds(itemIds.length > 1 ? itemIds : []);
      setSelectedItemId(itemIds.length === 1 ? itemIds[0] : null);
    },
    commitFrames: (frames, options) => {
      if (!options?.copy) { commit((p) => applyFrameRects(p, frames)); return; }
      // Copia: le nuove foto si riconoscono dagli id che prima non c'erano, e diventano la selezione (così si possono rimettere a posto subito).
      const before = historyRef.current.present;
      const known = new Set(before.spreads.flatMap((s) => s.areas.flatMap((a) => a.items.map((item) => item.id))));
      commit((p) => duplicateFrames(p, frames));
      const after = historyRef.current.present;
      if (after === before) { notify("Non si può copiare: la pagina è piena (12 foto) o ha il layout bloccato."); return; }
      const created = after.spreads.flatMap((s) => s.areas.flatMap((a) => a.items.map((item) => item.id))).filter((id) => !known.has(id));
      setSelectedOverlayId(null); setCropMode(false);
      setPickedItemIds(created.length > 1 ? created : []);
      setSelectedItemId(created.length === 1 ? created[0] : null);
    },
    togglePickMode: () => { setCropMode(false); setMarqueeMode(false); setPickMode((on) => !on); },
    toggleMarqueeMode: () => { setCropMode(false); setPickMode(false); setMarqueeMode((on) => !on); },
    marqueeDone: () => setMarqueeMode(false),
    pickAll: () => {
      const current = historyRef.current.present.spreads.find((s) => s.id === spreadId);
      const ids = movableFrames(historyRef.current.present, current ? current.areas.flatMap((a) => a.items.map((item) => item.id)) : []).map((frame) => frame.id);
      if (ids.length === 0) { notify("Per sceglierle tutte, la pagina deve essere libera (Layout → Sposta le foto liberamente)."); return; }
      setZone("stage"); setSelectedOverlayId(null); setCropMode(false);
      setPickedItemIds(ids.length > 1 ? ids : []);
      setSelectedItemId(ids.length === 1 ? ids[0] : null);
    },
    alignGroup: (mode) => commit((p) => alignFrames(p, pickedRef.current, mode)),
    distributeGroup: (axis) => commit((p) => distributeFrames(p, pickedRef.current, axis)),
    selectItem: (itemId, i) => { setPickedItemIds([]); setZone("stage"); setActiveArea(i); setSelectedOverlayId(null); setSelectedItemId(itemId); if (!itemId) setCropMode(false); else setCropMode((on) => (itemId === selectedItemId ? on : false)); },
    toggleCrop: (itemId) => {
      const found = findItem(project, itemId);
      if (!found) return;
      if (found.item.locked) { notify("La foto è bloccata: sbloccala per ritagliarla."); return; }
      setSelectedItemId(itemId);
      setActiveArea(found.areaIndex);
      setCropMode((on) => (selectedItemId === itemId ? !on : true));
    },
    dropAssets: (target, ids) => {
      const area = spread?.areas[target.areaIndex];
      if (area?.locked && !(target.zone === "center" && target.itemId)) { notify("Layout bloccato: puoi sostituire una foto (rilascio al centro), ma per aggiungerne sblocca il layout (lucchetto)."); return; }
      let rebuilt = false;
      commit((p) => { const plan = dropOnSpreadPlanned(p, spreadId, target, { kind: "assets", assetIds: ids }); rebuilt = plan.rebuilt; return plan.project; });
      setLibSelection([]); // la selezione non deve restare: il trascinamento successivo porterebbe di nuovo tutte le stesse foto
      setActiveArea(target.areaIndex);
      if (rebuilt) notify(`${REBUILT_NOTE}${usedNote(ids, index)}`, true);
      else if (area && area.items.length + ids.length > 12 && target.zone !== "center") notify("Un'area contiene al massimo 12 foto.");
      else notify(`${describeDrop(target, "assets").done}${usedNote(ids, index)}`, true);
    },
    dropItem: (target, itemId) => {
      const source = findItem(historyRef.current.present, itemId);
      if ((spread?.areas[target.areaIndex]?.locked && !(target.zone === "center" && target.itemId)) || (source?.area.locked && source.spread.id === spread?.id && !(target.zone === "center" && target.itemId))) { notify("Layout bloccato: puoi scambiare due foto (rilascio al centro), ma per spostarle sblocca il layout (lucchetto)."); return; }
      let rebuilt = false;
      const before = historyRef.current.present;
      commit((p) => { const plan = dropOnSpreadPlanned(p, spreadId, target, { kind: "item", itemId }); rebuilt = plan.rebuilt; return plan.project; });
      // Niente è cambiato (pagina piena, foto bloccata): si dice, invece di annunciare uno spostamento che non c'è stato.
      if (historyRef.current.present === before) { notify("La foto non si può mettere lì: la pagina ha già 12 foto oppure una delle due foto è bloccata."); return; }
      setActiveArea(target.areaIndex);
      // Ogni rilascio dice cosa è successo e si annulla con un clic (prima solo il ripiegamento del layout lo diceva).
      if (rebuilt) notify(REBUILT_NOTE, true);
      else notify(describeDrop(target, "item").done, true);
    },
    setDraft,
    commitRatio: (i, path, ratio) => { setDraft(null); commit((p) => setDividerRatio(p, spreadId, i, path, ratio), `ratio:${spreadId}:${i}:${path}`); },
    resetRatio: (i, path) => commit((p) => resetDividerRatio(p, spreadId, i, path)),
    commitView: (itemId, view) => {
      setDraft(null);
      commit((p) => setItemView(p, itemId, { zoom: view.zoom, cx: view.cx, cy: view.cy, angle: view.angle, shape: view.shape }), `view:${itemId}`);
      if (view.shape && findItem(historyRef.current.present, itemId)?.area.locked) notify("Layout bloccato: la forma vale solo dentro la cella e le altre foto non si spostano. Sblocca il layout (lucchetto) per riallinearle.");
    },
    style: (i, changes, key, relayout) => {
      commit((p) => setAreaStyle(p, spreadId, i, changes, relayout), key ? `style:${spreadId}:${i}:${key}` : undefined);
      // Margine, spazio e bordo hanno un massimo che dipende dalla pagina e dal numero di foto: se il valore chiesto è stato fermato, lo si dice.
      const settled = historyRef.current.present.spreads.find((candidate) => candidate.id === spreadId)?.areas[i]?.style;
      const requested = spread?.areas[i] ? sanitizeStyle({ ...spread.areas[i].style, ...changes }) : null;
      if (settled && requested && (["gapCm", "paddingCm", "borderCm"] as const).some((name) => name in changes && Math.abs(settled[name] - requested[name]) > 1e-6)) {
        notify("Oltre questo valore le foto di questa pagina diventerebbero troppo piccole: l'ho fermato qui.");
        return;
      }
      // «Modo» (e spazio, margine, bordo) non riadatta le foto in alcuni casi: lo si dice, invece di sembrare un pulsante rotto.
      const target = spread?.areas[i];
      if (!target || target.items.length === 0 || !("mode" in changes || "gapCm" in changes || "paddingCm" in changes || "borderCm" in changes)) return;
      if (spread?.done) notify("Spread segnato come finito: lo stile cambia ma le foto non si riadattano. Riaprilo (tasto D) per adattarle.");
      else if (target.locked) notify("Layout bloccato: lo stile cambia ma le foto restano dove sono. Sblocca il lucchetto per adattarle.");
      else if (hasFreeLayout(target)) notify("Disposizione libera: le foto non si adattano da sole. Usa «Torna al layout automatico» per adattarle.");
      else if ("mode" in changes && target.items.some((item) => item.shape)) notify("Alcune foto hanno una forma scelta: restano a finestra esatta anche in «Riempi». Togli la forma per vedere la differenza.");
    },
    align: (i, align) => commit((p) => alignArea(p, spreadId, i, align)),
    split: (mode) => {
      const refusal = splitRefusal(historyRef.current.present, spreadId, mode);
      if (refusal) { notify(refusal); return; }
      commit((p) => setSplitMode(p, spreadId, mode)); setActiveArea(0); setSelectedItemId(null);
    },
    link: () => commit((p) => setLinked(p, spreadId, !spread?.linked)),
    swapAreas: () => {
      const refusal = swapRefusal(historyRef.current.present, spreadId);
      if (refusal) { notify(refusal); return; }
      commit((p) => swapAreas(p, spreadId));
    },
    shuffleArea: (i) => {
      if (spread?.done) { notify("Spread finito: riaprilo (D) per cambiare il layout."); return; }
      if (spread?.areas[i]?.locked) { notify("Layout bloccato: sbloccalo (lucchetto) per cambiarlo."); return; }
      commit((p) => shuffleArea(p, spreadId, i, 1, templates));
    },
    shuffleSpread: () => {
      if (spread?.done) { notify("Spread finito: riaprilo (D) per cambiare il layout."); return; }
      if (spread?.areas.every((area) => area.locked)) { notify("Layout bloccato: sbloccalo (lucchetto) per cambiarlo."); return; }
      // Le pagine libere non si rimescolano da qui: le posizioni scelte a mano non si perdono per cambiare l'altra pagina.
      const free = spread?.areas.filter((area) => hasFreeLayout(area) && !area.locked).length ?? 0;
      if (free > 0 && spread?.areas.every((area) => area.locked || area.items.length === 0 || hasFreeLayout(area))) { notify("Le pagine libere non si mescolano con tutto lo spread: usa Mescola nella striscia della pagina (le foto tornano ai layout automatici)."); return; }
      commit((p) => shuffleSpread(p, spreadId, 1, templates));
      if (free > 0) notify("La pagina libera è rimasta com'è: per rimescolarla usa Mescola nella sua striscia.");
    },
    lockArea: (i, locked) => { commit((p) => setAreaLocked(p, spreadId, i, locked)); notify(locked ? "Layout bloccato: le foto restano ferme e Mescola e Auto Build non lo toccano." : "Layout sbloccato."); },
    lockSpread: (scope, locked) => { commit((p) => setSpreadLock(p, spreadId, scope, locked)); notify(locked ? "Layout bloccato: le foto restano ferme e Mescola e Auto Build non lo toccano." : "Layout sbloccato."); },
    freeArea: (i) => {
      const before = historyRef.current.present;
      commit((p) => makeAreaFree(p, spreadId, i));
      notify(historyRef.current.present === before ? "Non c'è nulla da liberare: la pagina è vuota o bloccata." : "Ora puoi spostare e ridimensionare le foto a piacere (Ctrl/⌘ + Z per annullare).");
    },
    restoreArea: (i) => { commit((p) => restoreAutomatic(p, spreadId, i)); notify("Tornato al layout di prima. Annulla rimette le foto dove le avevi messe.", true); },
    fillSpread: () => {
      if (!spread) return;
      if (spread.done) { notify("Spread finito: riaprilo (D) per modificarlo."); return; }
      const before = unusedAssets(historyRef.current.present).length;
      commit((p) => fillSpread(p, spreadId, 3, analysisRef.current));
      const added = before - unusedAssets(historyRef.current.present).length;
      notify(added > 0 ? `${added} ${added === 1 ? "foto aggiunta" : "foto aggiunte"} allo spread ${index + 1}.` : before === 0 ? "Non ci sono più foto da usare." : "Lo spread non ha pagine vuote da riempire.", added > 0);
    },
    toggleDone: () => { if (!spread) return; commit((p) => setSpreadDone(p, spreadId, !spread.done)); notify(spread.done ? `Spread ${index + 1} riaperto.` : `Spread ${index + 1} segnato come finito: Auto Build e Mescola non lo toccano.`, true); },
    cycleAlternative: (itemId, step) => {
      const before = historyRef.current.present;
      commit((p) => cycleAlternative(p, analysisRef.current, itemId, step));
      if (historyRef.current.present !== before) return;
      const found = findItem(before, itemId);
      notify(found?.item.locked ? "Foto bloccata: sbloccala (L) per cambiarla." : "Questa foto non ha varianti simili libere.");
    },
    chooseAlternative: (itemId, assetId) => commit((p) => chooseAlternative(p, analysisRef.current, itemId, assetId)),
    addAlternatives: (itemId, assetIds) => {
      const why = addAlternativesRefusal(historyRef.current.present, itemId);
      if (why) { notify(why); return; }
      const before = assetUsage(historyRef.current.present).size;
      commit((p) => addAlternatives(p, analysisRef.current, itemId, assetIds));
      const added = assetUsage(historyRef.current.present).size - before;
      notify(added > 0 ? `${added === 1 ? "Foto simile aggiunta" : `${added} foto simili aggiunte`} allo spread (Ctrl/⌘ + Z per annullare).` : "Nessuna foto simile libera da aggiungere.", added > 0);
    },
    toggleFavorite: (i) => {
      const area = spread?.areas[i];
      if (!area?.layout) return;
      const signature = JSON.stringify(shapeOfTree(area.layout));
      const existing = project.favoriteLayouts.find((favorite) => JSON.stringify(favorite.layout) === signature);
      if (existing) { commit((p) => removeFavoriteLayout(p, existing.id)); notify("Layout tolto dai preferiti."); }
      else { commit((p) => saveFavoriteLayout(p, spreadId, i)); notify("Layout salvato nei preferiti: lo ritrovi tra i layout con lo stesso numero di foto."); }
    },
    openLayouts: (open) => { setLayoutsOpen(open); if (open) setDesignOpen(false); },
    applyLayout: (i, candidate) => { const why = layoutRefusal(spread, i); if (why) { notify(why); return; } commit((p) => applyCandidate(p, spreadId, i, candidate, templates)); },
    newTemplate: (i) => { const area = spread?.areas[i]; setTemplateEdit({ seed: area && spread ? seedFromArea(area, templateTarget(spread, i)) ?? { kind: "tree", target: templateTarget(spread, i) } : undefined }); setDialog("template"); },
    editTemplate: (templateId, asCopy) => { const found = templates.find((candidate) => candidate.id === templateId); const initial = found && asCopy ? { ...found, id: createTemplateId(), name: `${found.name} (copia)`, createdAt: new Date().toISOString() } : found; if (initial) { setTemplateEdit({ initial }); setDialog("template"); } },
    deleteTemplate: (templateId) => { const old = templates.find((candidate) => candidate.id === templateId); storeTemplates(removeTemplate(templates, templateId)); notify(`Template «${old?.name ?? ""}» eliminato.`); },
    saveAsTemplate: (i) => {
      const made = templateFromArea(historyRef.current.present, spreadId, i, "");
      if (!made) { notify("Serve un layout con delle foto."); return; }
      try { storeTemplates(upsertTemplate(templates, { ...made, name: `${made.kind === "free" ? "Libero" : "Divisioni"} ${made.count} foto` })); notify("Layout salvato nei tuoi template: lo trovi nell'elenco dei layout."); } catch (error) { notify(error instanceof Error ? error.message : "Template non salvato."); }
    },
    commitFrame: (itemId, frame) => commit((p) => setFrame(p, itemId, frame), `frame:${itemId}`),
    // Su una pagina automatica le maniglie cambiano il formato della foto e le altre si adattano (la pagina resta automatica, come con il menu Forma).
    commitFrameCrop: (itemId, rect, axis) => commit((p) => cropFrameTo(p, itemId, rect, axis), `crop:${itemId}`),
    moveFrameAcross: (itemId, areaIndex, rect) => {
      const before = historyRef.current.present;
      const found = findItem(before, itemId);
      if (found?.spread.areas[areaIndex]?.locked) { notify("Layout bloccato nell'altra pagina: sbloccalo (lucchetto) per portarci la foto."); return; }
      commit((p) => moveFrameToArea(p, itemId, areaIndex, rect));
      if (historyRef.current.present === before) notify("La foto non si può spostare lì: l'altra pagina ha già 12 foto.");
      else setActiveArea(areaIndex);
    },
    moveToPage: (itemId, areaIndex) => {
      const before = historyRef.current.present;
      const found = findItem(before, itemId);
      if (!found) return;
      if (found.item.locked) { notify("La foto è bloccata: sbloccala (L) per spostarla."); return; }
      if (found.area.locked || found.spread.areas[areaIndex]?.locked) { notify("Layout bloccato: sbloccalo (lucchetto) per spostare le foto tra le pagine."); return; }
      commit((p) => moveItemToArea(p, itemId, areaIndex));
      if (historyRef.current.present === before) notify("La foto non si può spostare: l'altra pagina ha già 12 foto.");
      else { setActiveArea(areaIndex); setSelectedItemId(itemId); }
    },
    orderFrame: (itemId, where) => commit((p) => reorderFrame(p, itemId, where)),
    rotateFrame: (itemId, delta) => commit((p) => { const f = findItem(p, itemId); const current = f?.area.free?.[itemId]; return current ? setFrame(p, itemId, { rotation: current.rotation + delta }) : p; }, `rotate:${itemId}`),
    applyFavorite: (i, favoriteId) => { const why = layoutRefusal(spread, i); if (why) { notify(why); return; } commit((p) => applyFavoriteLayout(p, spreadId, i, favoriteId)); },
    removeFavorite: (favoriteId) => commit((p) => removeFavoriteLayout(p, favoriteId)),
    applyStyle: (i, scope) => { commit((p) => (scope === "spread" ? applyStyleToSpread(p, spreadId, i) : applyStyleToAlbum(p, spreadId, i))); notify(scope === "spread" ? "Stile copiato sull'intero spread." : "Stile copiato su tutto l'album."); },
    deleteSpread: () => { commit((p) => removeSpread(p, spreadId)); setSelectedItemId(null); notify(`Spread ${index + 1} eliminato.`, true); },
    duplicateSpread: () => { commit((p) => duplicateSpread(p, spreadId)); setSpreadIndex(index + 1); },
    clearSpread: () => { commit((p) => clearSpread(p, spreadId)); setSelectedItemId(null); notify("Spread svuotato.", true); },
    mirror: (i) => commit((p) => mirrorArea(p, spreadId, i, "horizontal")),
    editItem: (itemId) => { const found = findItem(project, itemId); if (found) void edit(found.item.assetId); },
    removeItem: (itemId) => {
      const why = removeRefusal(historyRef.current.present, itemId);
      if (why) { notify(why); return; }
      commit((p) => removeItem(p, itemId));
      setSelectedItemId(null);
      setCropMode(false);
    },
    lockItem: (itemId) => commit((p) => toggleItemLock(p, itemId)),
    setItemBorder: (itemId, change) => commit((p) => setItemBorder(p, itemId, change), `border:${itemId}`),
    rotatePhoto: (itemId, quarter) => {
      const found = findItem(project, itemId);
      if (!found) return;
      const why = rotationRefusal(project, found.item.assetId);
      if (why) { notify(why); return; }
      commit((p) => rotateAssetQuarter(p, found.item.assetId, quarter));
    },
    toggleLineTool: () => setLineTool((on) => !on),
    finishLineTool: () => setLineTool(false),
    viewItem,
    color: colorActions,
    openColor: () => {
      if (!spread) return;
      const ids = spreadAssetIds(project, spread.id);
      const selected = selectedItemId ? spread.areas.flatMap((area) => area.items).find((item) => item.id === selectedItemId)?.assetId : undefined;
      const target = selected ?? ids[0];
      if (target) setColorAssetId(target);
      else notify("Lo spread è vuoto: metti una foto per regolarne il colore.");
    },
    revealItem: (itemId) => { const found = findItem(project, itemId); if (found) void reveal(found.item.assetId); },
    copyItemName: (itemId) => { const found = findItem(project, itemId); if (found) void copyName([found.item.assetId]); },
    setCover: (itemId) => { const found = findItem(project, itemId); if (!found) return; commit((p) => setCoverAsset(p, found.item.assetId)); notify("Copertina del progetto impostata: la vedi nella Home.", true); },
    locateInLibrary: (itemId) => {
      const found = findItem(project, itemId);
      if (!found) return;
      setLibTab("all");
      setLibSelection([found.item.assetId]);
      setDockCollapsed((collapsed) => { if (collapsed) writeNumber("filex.albumFlow.dockCollapsed", 0); return false; });
      setRevealAsset((previous) => ({ id: found.item.assetId, n: (previous?.n ?? 0) + 1 }));
    },
    resetItemView: (itemId) => commit((p) => resetItemView(p, itemId)),
    replaceWithSelection: (itemId) => {
      const chosen = keys.current.libSelection;
      if (chosen.length !== 1) { notify("Scegli prima UNA foto nella libreria in basso, poi usa questa voce."); return; }
      commit((p) => replaceItemAsset(p, itemId, chosen[0]));
    },
    rate,
    toggleSocial: (assetId: string) => tagMany([assetId], "social"),
    goTo,
    setZoom,
    toggleGuides: () => setGuides((on) => !on),
    toggleSizes: () => setSizes((on) => { writeNumber("filex.albumFlow.sizes", on ? 0 : 1); return !on; }),
    alignPhotos: (scope) => {
      const before = historyRef.current.present;
      commit((p) => alignFitAreas(p, scope === "spread" ? spreadId : undefined));
      notify(historyRef.current.present === before ? "Le foto sono già allineate (l'allineamento vale per le aree in «foto intera»)." : scope === "spread" ? "Foto dello spread allineate." : "Foto di tutto l'album allineate.", historyRef.current.present !== before);
    },
    addSpreadAfter: () => { commit((p) => addSpread(p, index + 1)); setSpreadIndex(index + 1); setSelectedItemId(null); setActiveArea(0); },
  }), [commit, edit, editMany, goTo, index, notify, project, rate, selectedItemId, spread, spreadId, storeTemplates, tagMany, templates, viewItem]);

  // ------------------------------------------------------------- sfondi, testi e grafiche
  /** Inserisce un testo; con `newDay` imposta nello stesso passo (un solo «Annulla») anche la data dell'evento. */
  const placeText = useCallback((options: Parameters<DesignActions["addText"]>[0], behavior?: { stay?: boolean }, newDay?: IsoDay) => {
    if (!spreadId) return;
    let created: string | null = null;
    commit((p) => { const made = addTextStack(newDay ? setEventDate(p, newDay) : p, spreadId, options); created = made.overlayId; return made.project; });
    if (!created) { notify("Su questo spread ci sono già troppi elementi."); return; }
    setSelectedOverlayId(created); setSelectedItemId(null); setCropMode(false);
    // Dalla «Libreria» si resta dove si è: si inseriscono più frasi di fila senza tornare a cercarle.
    if (!behavior?.stay) { setDesignTab("text"); setFocusSignal((value) => value + 1); }
  }, [commit, notify, spreadId]);

  const designActions: DesignActions = useMemo(() => ({
    addText: (options, behavior) => {
      if (!spreadId) return;
      const current = historyRef.current.present;
      // Un template con data riceve la data dell'evento; se non è ancora scelta e le foto hanno più giorni, decide il fotografo.
      const needsDate = Boolean(options.presetId) && options.text === undefined && !options.style && templateHasDate(options.presetId ?? "");
      if (!needsDate) { placeText(options, behavior); return; }
      if (current.eventDate) { placeText({ ...options, eventDate: current.eventDate }, behavior); return; }
      const clues = eventDateClues(current);
      if (!clues.clear || !clues.suggested) { setDateDialog({ clues, pending: { options, behavior } }); return; }
      placeText({ ...options, eventDate: clues.suggested }, behavior, clues.suggested);
      notify(`Data dell'evento: ${formatEventDay(clues.suggested)}, dalle foto. Puoi cambiarla dal riquadro «Data dell'evento».`);
    },
    addTextBelow: (overlayId, options) => {
      if (!spreadId) return;
      const out: { id: string | null; reason?: "limit" | "room" } = { id: null };
      commit((p) => { const made = addTextBelow(p, spreadId, overlayId, options, canvasMeasure); out.id = made.overlayId; out.reason = made.reason; return made.project; });
      if (!out.id) { notify(out.reason === "room" ? "Sotto non c'è più posto in questa pagina: riduci il testo o spostalo più in alto." : "Su questo spread ci sono già troppi elementi."); return; }
      setSelectedOverlayId(out.id); setSelectedItemId(null); setCropMode(false); setExtraOverlayIds([]);
      setFocusSignal((value) => value + 1);
    },
    addGraphic: (options) => {
      if (!spreadId) return;
      let created: string | null = null;
      commit((p) => { const made = addGraphicOverlay(p, spreadId, options); created = made.overlayId; return made.project; });
      if (!created) { notify("Su questo spread ci sono già troppi elementi."); return; }
      setSelectedOverlayId(created); setSelectedItemId(null); setCropMode(false); setDesignTab("text");
    },
    update: (overlayId, patch) => commit((p) => updateOverlay(p, spreadId, overlayId, patch), `ov:${overlayId}`),
    remove: (overlayId) => { commit((p) => removeOverlay(p, spreadId, overlayId)); setSelectedOverlayId(null); },
    duplicate: (overlayId) => {
      let created: string | null = null;
      commit((p) => { const made = duplicateOverlay(p, spreadId, overlayId); created = made.overlayId; return made.project; });
      if (created) setSelectedOverlayId(created);
    },
    group: (overlayIds) => { commit((p) => groupOverlays(p, spreadId, overlayIds)); setExtraOverlayIds([]); notify("Elementi agganciati: ora si spostano insieme."); },
    ungroup: (overlayId) => { commit((p) => ungroupOverlay(p, spreadId, overlayId)); notify("Elemento sganciato: ora si sposta da solo."); },
    order: (overlayId, where) => commit((p) => orderOverlay(p, spreadId, overlayId, where)),
    select: (overlayId) => { setSelectedOverlayId(overlayId); if (overlayId) { setSelectedItemId(null); setCropMode(false); } },
    setBackground: (scope, choice, wholeAlbum) => {
      if (wholeAlbum) { commit((p) => setAlbumBackground(p, scope, choice)); notify("Sfondo applicato a tutti gli spread (quelli finiti sono rimasti com'erano).", true); }
      else commit((p) => setSpreadBackground(p, spreadId, scope, choice));
    },
    updateBackground: (scope, patch) => commit((p) => updateSpreadBackground(p, spreadId, scope, patch), `bg:${spreadId}:${scope}`),
    alignTo: (overlayId, where) => commit((p) => alignOverlayToPage(p, spreadId, overlayId, where, canvasMeasure)),
    suggestStory: (areaIndex, options) => {
      if (!spreadId) return null;
      const out: { value: SuggestResult | null } = { value: null };
      commit((p) => { out.value = suggestStoryForSpread(p, spreadId, areaIndex, options); return out.value ? out.value.project : p; });
      if (out.value) setSelectedOverlayId(null);
      return out.value;
    },
    insertStoryUnit: (unitId, areaIndex) => {
      const unit = storyById(unitId);
      if (!spreadId || !unit) return false;
      const out = { ok: false };
      commit((p) => { const made = insertStory(p, spreadId, areaIndex, proposalFromUnit(unit)); out.ok = Boolean(made); return made ? made.project : p; });
      if (!out.ok) notify("Su questo spread ci sono già troppi elementi.");
      return out.ok;
    },
    replaceWithStoryUnit: (overlayId, unitId) => {
      const unit = storyById(unitId);
      if (unit) commit((p) => replaceWithStory(p, spreadId, overlayId, unit));
    },
    insertPhrase: (text, areaIndex, backdrop) => {
      if (!spreadId || !text.trim()) return false;
      const out = { ok: false };
      commit((p) => { const made = insertPhrase(p, spreadId, areaIndex, text, backdrop); out.ok = Boolean(made); return made ? made.project : p; });
      if (!out.ok) notify("Su questo spread ci sono già troppi elementi.");
      return out.ok;
    },
    replaceWithPhrase: (overlayId, text) => commit((p) => replaceWithPhrase(p, spreadId, overlayId, text)),
    planStories: () => {
      const out = { count: 0 };
      commit((p) => { const plan = planAlbumStories(p); out.count = plan.planned.length; return plan.planned.length ? plan.project : p; });
      return out.count;
    },
    scale: (overlayIds, factor, pivot) => commit((p) => scaleOverlays(p, spreadId, overlayIds, factor, pivot)),
    styleMany: (overlayIds, patch) => commit((p) => overlayIds.reduce((current, id) => updateOverlay(current, spreadId, id, patch), p), `ovs:${overlayIds.join(",")}`),
    setArea: (areaIndex) => { setActiveArea(areaIndex); },
    removeOverlays: (overlayIds) => { commit((p) => overlayIds.reduce((current, id) => removeOverlay(current, spreadId, id), p)); setSelectedOverlayId(null); },
    notify,
  }), [commit, notify, placeText, spreadId]);
  const dateMismatches = useMemo(() => textDateMismatches(project), [project]);
  const dateBox = (
    <EventDateBox
      project={project}
      mismatches={dateMismatches}
      onOpen={() => setDateDialog({ clues: eventDateClues(historyRef.current.present) })}
      onFix={(mismatch) => { commit((p) => fixTextDate(p, mismatch)); notify(`Scritto «${mismatch.replacement}» al posto di «${mismatch.raw}».`, true); }}
      onShow={(mismatch) => { goTo(mismatch.spreadIndex); setSelectedOverlayId(mismatch.overlayId); setDesignTab("text"); }}
      onIgnore={(mismatch) => commit((p) => ignoreDateMismatch(p, mismatch.key))}
    />
  );
  const designHandlers = useMemo(() => ({
    selectedId: selectedOverlayId,
    extraIds: extraOverlayIds,
    onSelect: (overlayId: string | null, additive?: boolean, openPanel = true) => {
      if (additive && overlayId && selectedOverlayId && overlayId !== selectedOverlayId) { setExtraOverlayIds((current) => (current.includes(overlayId) ? current.filter((id) => id !== overlayId) : [...current, overlayId])); return; }
      if (additive && overlayId && !selectedOverlayId) { setSelectedOverlayId(overlayId); setSelectedItemId(null); setCropMode(false); if (openPanel) { setDesignOpen(true); setDesignTab("text"); } return; }
      setExtraOverlayIds([]);
      setSelectedOverlayId(overlayId); if (overlayId) { setSelectedItemId(null); setCropMode(false); if (openPanel) { setDesignOpen(true); setDesignTab("text"); } } },
    onCommit: (overlayId: string, patch: Parameters<typeof updateOverlay>[3]) => commit((p) => updateOverlay(p, spreadId, overlayId, patch), `ov:${overlayId}`),
    onMoveBy: (overlayId: string, dx: number, dy: number) => commit((p) => moveOverlayGroup(p, spreadId, overlayId, dx, dy), `ov:${overlayId}`),
    onScale: (overlayIds: readonly string[], factor: number, pivot: { x: number; y: number }) => commit((p) => scaleOverlays(p, spreadId, overlayIds, factor, pivot)),
    onEdit: (overlayId: string) => { setSelectedOverlayId(overlayId); setDesignOpen(true); setDesignTab("text"); setFocusSignal((value) => value + 1); },
  }), [commit, extraOverlayIds, selectedOverlayId, spreadId]);
  useEffect(() => { if (designOpen) { setLayoutsOpen(false); setSelectedItemId(null); setCropMode(false); } }, [designOpen]);

  // --------------------------------------------------------------------- scorciatoie
  const keys = useRef({ spread, areaIndex, selectedItemId, selectedOverlayId, cropMode, lineTool, count, index, zone, libSelection, layoutsOpen });
  keys.current = { spread, areaIndex, selectedItemId, selectedOverlayId, cropMode, lineTool, count, index, zone, libSelection, layoutsOpen };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      // Ctrl/⌘+S vale anche mentre si scrive (per esempio il nome dell'album): prima si conferma il campo, poi si salva.
      if (mod && !event.altKey && key === "s") {
        event.preventDefault();
        if (dialog || colorAssetId || presenting || viewer || importSource || !saveToFileRef.current) return;
        if (isTyping(event.target)) (event.target as HTMLElement).blur();
        window.setTimeout(() => saveToFileRef.current?.(), 60);
        return;
      }
      if (isTyping(event.target) || dialog || colorAssetId || presenting || viewer || importSource) return;
      const state = keys.current;
      if (mod && event.shiftKey && !event.altKey && (key === "c" || key === "v")) {
        // Copia e incolla il colore come in Lightroom: dalla foto scelta nello spread (o nella libreria) alle foto scelte.
        event.preventDefault();
        const stageItems = pickedRef.current.length > 1 ? pickedRef.current : state.selectedItemId ? [state.selectedItemId] : [];
        const stageIds = [...new Set(stageItems.map((itemId) => findItem(historyRef.current.present, itemId)?.item.assetId ?? "").filter(Boolean))];
        const ids = state.zone === "library" ? (state.libSelection.length ? state.libSelection : stageIds) : (stageIds.length ? stageIds : state.libSelection);
        if (!ids.length) { notify(key === "c" ? "Scegli la foto da cui copiare il colore." : "Scegli le foto su cui incollare il colore."); return; }
        if (key === "c") notify(colorActions.copyClip(ids[ids.length - 1], colorPartsRef.current));
        else notify(colorActions.pasteClip(ids), true);
        return;
      }
      if (mod && key === "z") { event.preventDefault(); if (event.shiftKey) doRedo(); else doUndo(); return; }
      if (mod && key === "y") { event.preventDefault(); doRedo(); return; }
      if (mod && key === "a" && state.spread && state.zone === "stage") { event.preventDefault(); actions.pickAll(); return; }
      if (mod && key === "d") { event.preventDefault(); if (state.spread) actions.duplicateSpread(); return; }
      if (!mod && key === "v" && state.count > 1) { event.preventDefault(); setDialog("contact"); return; }
      if (mod && key === "b") { event.preventDefault(); setDialog("autobuild"); return; }
      if (mod && key === "e") { event.preventDefault(); setDialog("export"); return; }
      if (mod && key === "l") { event.preventDefault(); if (state.spread && state.spread.areas.length > 1) actions.link(); return; }
      if (mod && key === "j") { event.preventDefault(); toggleDock(); return; }
      if (!mod && !event.altKey && (key === "f" || key === "d" || key === "n" || key === "u") && state.spread) {
        event.preventDefault();
        if (key === "f") actions.fillSpread();
        else if (key === "d") actions.toggleDone();
        else if (key === "n") { const next = nextEmptySpread(historyRef.current.present, state.index); if (next >= 0) goTo(next); else notify("Nessuno spread ha pagine vuote."); }
        else {
          const [asset] = nextUnusedAssets(historyRef.current.present, 1, state.spread.areas.flatMap((area) => area.items.map((item) => item.assetId)), analysisRef.current);
          if (asset) placeAssets([asset.id]); else notify("Non ci sono più foto da usare.");
        }
        return;
      }
      if (mod || event.altKey) return;
      // A / Maiusc+A: la variante simile successiva o precedente della foto selezionata nello spread.
      if (key === "a" && state.selectedItemId && state.zone === "stage") { event.preventDefault(); actions.cycleAlternative(state.selectedItemId, event.shiftKey ? -1 : 1); return; }
      // Frecce con foto libere scelte: spostano la foto (o il gruppo) di 1 mm, con Maiusc di 10 mm. Senza foto libere scelte restano la navigazione tra gli spread.
      if (event.key.startsWith("Arrow") && state.zone === "stage") {
        const ids = pickedRef.current.length > 1 ? pickedRef.current : state.selectedItemId ? [state.selectedItemId] : [];
        const intent = arrowIntent({ key: event.key, cropMode: state.cropMode, movable: ids.length > 0 && movableFrames(historyRef.current.present, ids).length > 0, areaFree: Boolean(state.spread && hasFreeLayout(state.spread.areas[state.areaIndex])) });
        const sx = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
        const sy = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
        if (intent === "nudge") {
          const step = event.shiftKey ? 10 : 1;
          event.preventDefault();
          commit((p) => nudgeFrames(p, ids, sx * step, sy * step), `nudge:${ids.join(",")}`);
          return;
        }
        if (intent === "pan") {
          // In ritaglio le frecce muovono la foto nella cornice (come trascinarla): 1% a colpo, 5% con Maiusc. Mai lo spread né il layout.
          event.preventDefault();
          const target = state.selectedItemId;
          const item = target ? findItem(historyRef.current.present, target)?.item : undefined;
          if (!target || !item) return;
          const step = event.shiftKey ? 0.05 : 0.01;
          commit((p) => setItemView(p, target, { cx: item.cx - sx * step, cy: item.cy - sy * step }), `view:${target}`);
          return;
        }
        if (intent === "explain-free") {
          event.preventDefault();
          notify("Pagina libera: le frecce spostano la foto scelta. Per cambiare layout usa Mescola nella striscia della pagina.");
          return;
        }
      }
      switch (event.key) {
        case "ArrowLeft": event.preventDefault(); goTo(state.index - 1); return;
        case "ArrowRight": event.preventDefault(); goTo(state.index + 1); return;
        case "ArrowUp": event.preventDefault(); if (state.spread) actions.shuffleArea(state.areaIndex); return;
        case "ArrowDown": event.preventDefault(); if (state.spread) commit((p) => shuffleArea(p, state.spread!.id, state.areaIndex, -1, templates)); return;
        case "Home": event.preventDefault(); goTo(0); return;
        case "End": event.preventDefault(); goTo(state.count - 1); return;
        case "Delete": case "Backspace":
          if (state.selectedOverlayId && state.spread) { event.preventDefault(); const target = state.selectedOverlayId; commit((p) => removeOverlay(p, state.spread!.id, target)); setSelectedOverlayId(null); return; }
          if (state.zone === "stage") {
            const targets = deleteTargets({ selected: state.selectedItemId, picked: pickedRef.current });
            if (targets.length === 1) { event.preventDefault(); actions.removeItem(targets[0]); }
            else if (targets.length > 1) {
              // Più foto scelte: si tolgono tutte quelle che si possono togliere (non le bloccate né quelle di una pagina bloccata).
              event.preventDefault();
              const allowed = targets.filter((id) => !removeRefusal(historyRef.current.present, id));
              if (allowed.length === 0) { notify("Le foto scelte sono bloccate (o la pagina ha il layout bloccato): sbloccale per toglierle."); return; }
              commit((p) => removeItems(p, allowed));
              setPickedItemIds([]); setSelectedItemId(null); setCropMode(false);
              notify(`${allowed.length} foto tolte dallo spread${allowed.length < targets.length ? ` (${targets.length - allowed.length} bloccate sono rimaste)` : ""}.`, true);
            }
          }
          return;
        case "Enter": if (state.selectedItemId) { event.preventDefault(); actions.toggleCrop(state.selectedItemId); } return;
        case "Escape":
          if (state.lineTool) setLineTool(false);
          else if (state.cropMode) setCropMode(false);
          else if (state.selectedOverlayId) setSelectedOverlayId(null);
          else if (pickedRef.current.length > 0) setPickedItemIds([]);
          else if (state.selectedItemId) setSelectedItemId(null);
          else if (state.libSelection.length) setLibSelection([]);
          else if (state.layoutsOpen) setLayoutsOpen(false);
          return;
        case " ":
          event.preventDefault();
          if (state.zone === "library" && state.libSelection.length) openViewer(state.libSelection[state.libSelection.length - 1], state.libSelection);
          else if (state.selectedItemId) viewItem(state.selectedItemId);
          return;
        case "F5": event.preventDefault(); if (state.count > 0) setPresenting(true); return;
        case "+": case "=": setZoom((value) => Math.min(3, Number((value + 0.15).toFixed(2)))); return;
        case "-": setZoom((value) => Math.max(0.4, Number((value - 0.15).toFixed(2)))); return;
        case "?": setDialog("shortcuts"); return;
        default:
      }
      if (/^[1-9]$/.test(event.key) && state.spread && state.spread.areas[state.areaIndex].items.length > 0) { const why = layoutRefusal(state.spread, state.areaIndex); if (why) { notify(why); return; } commit((p) => applyCandidateByNumber(p, state.spread!.id, state.areaIndex, Number(event.key), templates)); return; }
      if (key === "0") { if (state.selectedItemId) commit((p) => resetItemView(p, state.selectedItemId!)); else setZoom(1); }
      else if ((key === "," || key === ".") && state.cropMode && state.selectedItemId) {
        const current = findItem(historyRef.current.present, state.selectedItemId)?.item.angle ?? 0;
        commit((p) => setItemView(p, state.selectedItemId!, { angle: current + (key === "." ? 0.5 : -0.5) }), `view:${state.selectedItemId}`);
      }
      else if (key === "g") setGuides((on) => !on);
      else if (key === "s") actions.toggleSizes();
      else if (key === "b" && state.spread) setLayoutsOpen((open) => !open);
      else if (key === "l" && state.selectedItemId) actions.lockItem(state.selectedItemId);
      else if ((key === "k" || key === "p" || key === "m" || key === "i")) {
        const tag: AlbumAssetTag = key === "k" ? "cover" : key === "p" ? "panorama" : key === "i" ? "social" : "main";
        // Vale la foto che hai in mano: con il focus sullo spread la foto (o le foto scelte) dello spread, con il focus in libreria la selezione della libreria.
        // Senza questa distinzione una selezione rimasta in libreria vinceva sempre, e il tasto sullo spread segnava un'altra foto.
        const stageItems = pickedRef.current.length > 1 ? pickedRef.current : state.selectedItemId ? [state.selectedItemId] : [];
        const stageIds = [...new Set(stageItems.map((itemId) => findItem(historyRef.current.present, itemId)?.item.assetId ?? "").filter(Boolean))];
        const ids = state.zone === "library" ? (state.libSelection.length ? state.libSelection : stageIds) : (stageIds.length ? stageIds : state.libSelection);
        if (ids.length) tagMany(ids, tag);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [actions, colorActions, colorAssetId, commit, dialog, doRedo, doUndo, goTo, importSource, notify, openViewer, placeAssets, presenting, tagMany, templates, toggleDock, viewItem, viewer]);

  // ------------------------------------------------------------------ dock ridimensionabile
  const startDockResize = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const startY = event.clientY;
    const dock = event.currentTarget.nextElementSibling as HTMLElement | null;
    const start = dockCollapsed ? 180 : dock?.offsetHeight ?? 260;
    const move = (e: PointerEvent) => {
      setDockCollapsed(false);
      setDockHeight(Math.round(Math.min(window.innerHeight * 0.6, Math.max(120, start + (startY - e.clientY)))));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setDockHeight((value) => { if (value !== null) writeNumber("filex.albumFlow.dockHeight", value); return value; });
      writeNumber("filex.albumFlow.dockCollapsed", 0);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const runAutoBuild = (options: AutoBuildOptions, useTemplates = false) => {
    setDialog(null);
    try {
      const plain = autoBuildAlbum(project, options, analysis);
      if (plain === project) { notify("Tutte le foto sono già nell'album."); return; }
      const firstNew = options.scope === "unused" ? project.spreads.length : 0;
      // I template dell'utente si usano dove il numero di foto coincide e il ritaglio è paragonabile; gli spread finiti restano come sono.
      const fresh = new Set(plain.spreads.filter((candidate) => !project.spreads.some((old) => old.id === candidate.id)).map((candidate) => candidate.id));
      const withTemplates = useTemplates ? applyTemplatesToAlbum(plain, templates, 0.12, fresh) : { project: plain, applied: 0 };
      const built = withTemplates.project;
      commit(() => built);
      setSpreadIndex(firstNew); setSelectedItemId(null); setActiveArea(0);
      notify(`${built.spreads.length - (options.scope === "unused" ? project.spreads.length : 0)} spread pronti${withTemplates.applied ? `, ${withTemplates.applied} con i tuoi template` : ""}. Ognuno resta modificabile.`, true);
    } catch (error) { notify(error instanceof Error ? error.message : "Auto Build non riuscito."); }
  };

  const manage = {
    create: (title: string, color?: string) => commit((p) => createChapter(p, title, color)),
    rename: (id: string, title: string) => commit((p) => renameChapter(p, id, title)),
    recolor: (id: string, color: string) => commit((p) => recolorChapter(p, id, color)),
    move: (id: string, direction: -1 | 1) => commit((p) => moveChapter(p, id, direction)),
    remove: (id: string) => commit((p) => removeChapter(p, id)),
    preset: (preset: ChapterPreset) => commit((p) => applyChapterPreset(p, preset)),
  };

  const { missingIds, checking: checkingPhotos } = useMissingPhotos(project.assets);
  // Lo stesso disco ha un nome diverso su ogni PC («E:» qui, «Z:» o «\\PC\E» sull'altro): le foto si ritrovano da sole,
  // senza «Ricollega» e senza un passo da annullare. Una sola prova per ogni gruppo di foto mancanti.
  const autoRelinkTried = useRef(new Set<string>());
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    const api = getDesktop();
    if (checkingPhotos || missingIds.size === 0 || !api?.statFiles) return;
    const key = `${projectFilePath ?? ""}|${[...missingIds].sort().join(",")}`;
    if (autoRelinkTried.current.has(key)) return;
    autoRelinkTried.current.add(key);
    void (async () => {
      const start = historyRef.current.present;
      const candidates = relinkCandidates(start.assets, missingIds, loadPathRemaps(), projectFilePath);
      if (candidates.length === 0) return;
      const { found, used } = await autoRelink(start.assets, missingIds, candidates, (paths) => api.statFiles!(paths));
      if (!mounted.current || found.size === 0) return;
      const before = historyRef.current.present;
      setHistory(mapHistory(historyRef.current, (state) => applyPathMoves(state, found, used)));
      rememberPathRemaps(used);
      onPathsRebased?.(before, historyRef.current.present);
      notify(`${found.size} ${found.size === 1 ? "foto ritrovata" : "foto ritrovate"} da sole in «${used[0].to}» (prima erano in «${used[0].from}»).`);
    })().catch(() => undefined);
  }, [checkingPhotos, missingIds, projectFilePath, setHistory, notify, onPathsRebased]);
  useEffect(() => {
    if (reopenSocial.current && project.assets.length > 0 && !importSource && !dialog) { reopenSocial.current = false; setDialog("social"); }
  }, [project.assets.length, importSource, dialog]);
  const newDrive = useNewFeature("drive");
  const newSaveFile = useNewFeature("salva-file");
  const [savingFile, setSavingFile] = useState(false);
  const saveToFile = onSaveToFile ? async () => {
    if (savingFile) return;
    newSaveFile.markSeen();
    setSavingFile(true);
    try { const message = await onSaveToFile(); if (message) notify(message); } finally { setSavingFile(false); }
  } : null;
  saveToFileRef.current = saveToFile;
  const fileState = fileStatus && fileStatus !== "unlinked" ? FILE_STATE[fileStatus] : null;
  const newSocial = useNewFeature("carosello");
  const rename = (name: string) => commit((p) => ({ ...p, projectName: name, updatedAt: nowIso() }));
  const setStage = (stage: AlbumStage) => commit((p) => (p.stage === stage ? p : touch({ ...p, stage })));
  const hasPhotos = project.assets.length > 0;
  const subtitle = `${project.settings.sheet.widthCm.toLocaleString("it-IT")} × ${project.settings.sheet.heightCm.toLocaleString("it-IT")} cm · ${count} spread · ${project.assets.length} foto`;

  // Gestori con identità stabile: la libreria (centinaia di miniature) non si ridisegna quando cambia solo lo spread mostrato.
  const libraryHandlers = useStableCallbacks({
    onSelection: setLibSelection,
    onTab: setLibTab,
    onThumbSize: (size: number) => { setThumbSize(size); writeNumber("filex.albumFlow.thumbSize", size); },
    onToggleCollapse: toggleDock,
    onSetRatingPolicy: (policy: "selector" | "project") => { commit((p) => setRatingPolicy(p, policy)); notify(policy === "project" ? "Le stelle ora sono solo di questo album: i file XMP non vengono modificati." : "Stelle riallineate a quelle di Image Select Pro.", true); },
    onClearRatings: () => { commit((p) => clearRatings(p)); notify("Stelle azzerate in questo album.", true); },
    onFocusZone: () => setZone("library"),
    onPlace: placeAssets,
    onOpenViewer: openViewer,
    onRate: rate,
    onRateMany: rateMany,
    onPickMany: pickMany,
    onColorMany: colorMany,
    onWriteLightroom: writeAllToLightroom,
    onReadLightroom: readFromLightroom,
    onAssign: assign,
    onImportFolder: () => void importFolder(),
    onImportFiles: () => fileInput.current?.click(),
    onReveal: (id: string) => void reveal(id),
    onEdit: (id: string) => void edit(id),
    onCopyName: (ids: string[]) => void copyName(ids),
    onRemove: (ids: string[]) => { commit((p) => removeAssets(p, ids)); setLibSelection([]); notify(`${ids.length === 1 ? "Foto rimossa" : `${ids.length} foto rimosse`} dall'album (i file restano sul disco).`, true); },
    onLocalize: localize,
    onRotate: (assetIds: string[], quarter: 1 | -1) => {
      // Una foto bloccata in uno spread non si ruota (la rotazione vale per il file, quindi cambierebbe anche quel punto).
      const allowed = assetIds.filter((id) => !rotationRefusal(historyRef.current.present, id));
      if (allowed.length === 0) { notify(rotationRefusal(historyRef.current.present, assetIds[0]) ?? "Nessuna foto da ruotare."); return; }
      commit((p) => allowed.reduce((current, id) => rotateAssetQuarter(current, id, quarter), p));
      const skipped = assetIds.length - allowed.length;
      notify(`${allowed.length === 1 ? "Foto ruotata" : `${allowed.length} foto ruotate`} di 90° a ${quarter === 1 ? "destra" : "sinistra"}.${skipped ? ` ${skipped === 1 ? "Una non è stata ruotata perché è bloccata" : `${skipped} non sono state ruotate perché sono bloccate`} in uno spread.` : ""}`, true);
    },
    onSetCover: (assetId: string) => { commit((p) => setCoverAsset(p, assetId)); notify("Copertina del progetto impostata: la vedi nella Home.", true); },
    onSetSort: (key: AlbumSortKey) => commit((p) => setSortKey(p, key)),
    onReorder: (visibleIds: string[], moving: string[], before: string | null) => { commit((p) => reorderAssets(p, visibleIds, moving, before)); notify("Ordine manuale attivato."); },
    onTag: tagMany,
    onManageChapters: () => setDialog("chapters"),
    onRemoveItem: (itemId: string) => actions.removeItem(itemId),
    onGrouping: (on: boolean) => { setGrouping(on); writeNumber("filex.albumFlow.groupSimilar", on ? 1 : 2); },
    onSeparate: (ids: string[]) => { commit((p) => separatePhotos(p, ids)); notify(`Gruppo separato: ${ids.length} foto tornano singole.`, true); },
    onDetach: (assetId: string, groupIds: string[]) => { commit((p) => detachPhoto(p, assetId, groupIds)); notify("Foto tolta dal gruppo delle simili.", true); },
    onJoin: (ids: string[]) => { commit((p) => joinPhotos(p, ids)); notify(`${ids.length} foto unite come simili: nella libreria diventano una pila.`, true); },
    onResetGroups: () => { commit((p) => clearSimilarityOverrides(p)); notify("Gruppi delle foto simili ripristinati come calcolati.", true); },
  });

  return (
    <ColorLooksContext.Provider value={colorLooks}>
    <div className="ws" data-testid="workspace" style={{ ["--dock-h" as string]: dockCollapsed ? "46px" : dockHeight !== null ? `${dockHeight}px` : "clamp(176px, 26vh, 300px)" }}>
      <header className="topbar">
        <button type="button" className="btn btn--ghost" onClick={onExit} aria-label="Torna ai progetti"><Icon name="chevronLeft" size={16} /> Album</button>
        <div className="topbar__title-wrap">
          <input
            className="topbar__title"
            defaultValue={project.projectName}
            key={project.projectName}
            aria-label="Nome dell'album"
            onBlur={(event) => { const value = event.target.value.trim(); if (value && value !== project.projectName) rename(value); else event.target.value = project.projectName; }}
            onKeyDown={(event) => { if (event.key === "Enter") (event.target as HTMLInputElement).blur(); }}
          />
          <button type="button" className="topbar__meta topbar__meta--btn" onClick={() => setDialog("format")} title="Formato e spazio tra le foto dell'album">{subtitle}</button>
        </div>
        <div className="btn-group">
          <IconButton icon="undo" label="Annulla (Ctrl/⌘+Z)" onClick={doUndo} disabled={!canUndo(history)} />
          <IconButton icon="redo" label="Ripeti (Ctrl/⌘+Maiusc+Z)" onClick={doRedo} disabled={!canRedo(history)} />
        </div>
        <span className="spacer" />
        <label className="stage-select" title="Fase del progetto: la decidi tu">
          <span className={`stage-dot stage-dot--${project.stage}`} />
          <select value={project.stage} onChange={(event) => setStage(event.target.value as AlbumStage)} aria-label="Fase del progetto">
            {STAGES.map((stage) => <option key={stage.id} value={stage.id}>{stage.label}</option>)}
          </select>
        </label>
        {missingIds.size > 0 ? <button type="button" className="btn btn--warn" onClick={() => setDialog("relink")} title="Alcune foto non si trovano più sul disco: indica dove sono adesso">{missingIds.size} {missingIds.size === 1 ? "foto non trovata" : "foto non trovate"} · Ricollega</button> : null}
        {driveAvailable() ? <button type="button" className="btn" onClick={() => { newDrive.markSeen(); setDialog("cloud"); }} title="Backup del progetto su Google Drive (le foto non vengono caricate)"><Icon name="archive" size={16} /> <span className="topbar__label">Drive</span>{newDrive.isNew ? <span className="new-pill">Nuovo</span> : null}</button> : null}
        <button type="button" className="btn" onClick={() => setDialog("contact")} disabled={count < 2} title="Provino: tutti gli spread in una vista, per cambiare l'ordine (V)"><Icon name="grid" size={16} /> <span className="topbar__label">Provino</span></button>
        <button type="button" className="btn" onClick={() => { newSocial.markSeen(); reopenSocial.current = false; setDialog("social"); }} title="Crea un carosello o una storia per Instagram con le foto di questo album"><Icon name="image" size={16} /> <span className="topbar__label">Carosello</span>{newSocial.isNew ? <span className="new-pill">Nuovo</span> : null}</button>
        <button type="button" className="btn" onClick={() => setDialog("autobuild")} disabled={!hasPhotos} title="Auto Build (Ctrl/⌘+B)"><Icon name="wand" size={16} /> <span className="topbar__label">Auto Build</span></button>
        <IconButton icon="play" label="Anteprima per il cliente (F5)" onClick={() => setPresenting(true)} disabled={count === 0} size={20} className="icon-btn--round" />
        {saveToFile ? (
          <button
            type="button"
            className={`btn filesave${fileState ? ` filesave--${fileState.tone}` : ""}`}
            onClick={() => void saveToFile()}
            disabled={savingFile}
            title={`Salva sul file (Ctrl/⌘+S)${fileState ? ` · ${fileState.text}` : " · L'album non è ancora collegato a un file: scegli la cartella, per esempio sul disco condiviso"}`}
            aria-label={`Salva sul file${fileState ? `. ${fileState.text}` : ""}`}
          >
            <Icon name="folder" size={16} />
            {fileState ? <span className="filesave__dot" aria-hidden="true" /> : null}
            <span className="topbar__label">Salva sul file</span>
            {fileState ? <span className="filesave__state">{fileState.text}</span> : null}
            {newSaveFile.isNew ? <span className="new-pill">Nuovo</span> : null}
          </button>
        ) : null}
        <button type="button" className="btn btn--primary" onClick={() => setDialog("export")} disabled={count === 0} title="Esporta (Ctrl/⌘+E)"><Icon name="export" size={16} /> Esporta</button>
        {agentAvailable() ? <button type="button" className="btn btn--ghost" onClick={() => setConnecting(true)} title={agentStatus?.clientConnected ? "L'AI è collegata e può modificare questo album" : "Collega la tua intelligenza artificiale"}><span className={`agent-dot${agentStatus?.enabled ? (agentStatus.clientConnected ? " agent-dot--on" : " agent-dot--wait") : ""}`} aria-hidden="true" /> AI</button> : null}
        {connecting ? <AgentConnectDialog onClose={() => setConnecting(false)} /> : null}
        <button type="button" className="btn btn--ghost" onClick={() => setDialog("shortcuts")} title="Guida con esempi e scorciatoie (?)"><Icon name="keyboard" size={16} /> Guida</button>
      </header>

      {spread ? (
        <Stage
          project={project}
          spread={spread}
          spreadIndex={index}
          assets={assets}
          activeArea={areaIndex}
          selectedItemId={selectedItemId}
          highlightItemId={highlightItemId}
          pickedItemIds={pickedItemIds.length > 1 ? pickedItemIds : EMPTY_IDS}
          cropMode={cropMode}
          pickMode={pickMode && spread.areas.some((candidate) => hasFreeLayout(candidate))}
          marqueeMode={marqueeMode && spread.areas.some((candidate) => hasFreeLayout(candidate))}
          lineTool={lineTool}
          draft={draft}
          zoom={zoom}
          guides={guides}
          sizes={sizes}
          layoutsOpen={layoutsOpen}
          templates={templates}
          alternatives={alternatives}
          actions={actions}
          design={{ open: designOpen, tab: designTab, focusSignal, selectedOverlayId, extraOverlayIds, actions: designActions, handlers: designHandlers, dateBox, onToggle: () => { setDesignOpen((on) => { if (on) setSelectedOverlayId(null); return !on; }); }, onTab: setDesignTab }}
        />
      ) : (
        <main className="stage stage--empty" aria-label="Area di lavoro">
          <div className="empty-card">
            <Icon name="book" size={34} />
            <h2>{hasPhotos ? "Pronto per impaginare" : "Cominciamo dalle foto"}</h2>
            <p className="muted">{hasPhotos
              ? `Hai ${project.assets.length} foto${project.chapters.length ? ` in ${project.chapters.length} capitoli` : ""}. Lascia fare all'impaginazione automatica, oppure parti da uno spread vuoto e trascina le foto dalla libreria.`
              : "Importa le foto: una cartella intera, singoli file, oppure trascinale su questa finestra. Puoi caricarne più di quante ne servono, poi scegli."}</p>
            <div className="btn-row btn-row--center">
              {hasPhotos ? <button type="button" className="btn btn--primary" onClick={() => setDialog("autobuild")}><Icon name="wand" size={16} /> Auto Build</button>
                : <button type="button" className="btn btn--primary" onClick={() => (desktop ? void importFolder() : fileInput.current?.click())}><Icon name="import" size={16} /> Importa foto</button>}
              <button type="button" className="btn" onClick={() => { commit((p) => addSpread(p)); setSpreadIndex(0); }}>Impagina a mano</button>
            </div>
          </div>
        </main>
      )}

      <div className="ws__film">
        <Filmstrip
          project={project}
          assets={assets}
          current={index}
          activeArea={activeArea}
          onSelect={goTo}
          onAdd={() => { commit((p) => addSpread(p)); setSpreadIndex(count); setSelectedItemId(null); setActiveArea(0); }}
          onAddAt={(at) => { commit((p) => addSpread(p, at)); setSpreadIndex(at); setSelectedItemId(null); setActiveArea(0); }}
          onDuplicate={(i) => { commit((p) => duplicateSpread(p, p.spreads[i].id)); setSpreadIndex(i + 1); }}
          onRemove={(i) => { commit((p) => removeSpread(p, p.spreads[i].id)); notify(`Spread ${i + 1} eliminato.`, true); }}
          onDropOn={(at, payload) => {
            const before = historyRef.current.present;
            const targetId = before.spreads[at]?.id;
            if (!targetId) return;
            commit((p) => moveToSpread(p, targetId, payload));
            const after = historyRef.current.present;
            if (after === before) { const why = moveRefusal(before, targetId, payload); if (why) notify(why); return; }
            if (payload.kind === "assets") setLibSelection([]);
            // Una foto presa dallo spread aperto: si resta lì, per continuare a spostare le altre. Dalla libreria si va a vedere dove è finita.
            if (payload.kind === "assets") { setSpreadIndex(at); setActiveArea(0); }
            setSelectedItemId(null);
            const wanted = payload.kind === "assets" ? payload.assetIds.filter((id) => before.assets.some((asset) => asset.id === id)).length : 1;
            const added = payload.kind === "assets" ? countItems(after) - countItems(before) : 1;
            notify(added < wanted
              ? `${added} ${added === 1 ? "foto aggiunta" : "foto aggiunte"} su ${wanted} allo spread ${at + 1}: ogni pagina contiene al massimo 12 foto.`
              : `${payload.kind === "item" ? "Foto spostata" : "Foto aggiunta"} allo spread ${at + 1}.${payload.kind === "assets" ? usedNote(payload.assetIds, at) : ""}`, true);
          }}
          onDropNew={(at, payload) => {
            let created = false;
            const before = historyRef.current.present;
            commit((p) => { const made = moveToNewSpread(p, at, payload); created = made.spreadId !== null; return made.project; });
            if (!created) { const why = moveRefusal(before, null, payload); if (why) notify(why); return; }
            if (payload.kind === "assets") setLibSelection([]);
            if (payload.kind === "assets") { setSpreadIndex(at); setActiveArea(0); }
            else setSpreadIndex(at <= index ? index + 1 : index); // il nuovo spread può finire davanti a quello aperto: si resta su quello
            setSelectedItemId(null);
            const wanted = payload.kind === "assets" ? payload.assetIds.filter((id) => before.assets.some((asset) => asset.id === id)).length : 1;
            const added = payload.kind === "assets" ? countItems(historyRef.current.present) - countItems(before) : 1;
            notify(added < wanted
              ? `Nuovo spread ${at + 1} con ${added} foto su ${wanted}: un'area contiene al massimo 12 foto.`
              : `Nuovo spread ${at + 1} con ${wanted === 1 ? "la foto" : `${wanted} foto`}.${payload.kind === "assets" ? usedNote(payload.assetIds, at) : ""}`, true);
          }}
          onMove={(from, to) => { commit((p) => moveSpread(p, from, to)); setSpreadIndex(to); }}
        />
      </div>

      <div className="ws__resizer" role="separator" aria-orientation="horizontal" aria-label="Ridimensiona la libreria" onPointerDown={startDockResize} onDoubleClick={toggleDock} title="Trascina per ridimensionare, doppio clic per nascondere o mostrare la libreria (Ctrl/⌘+J)" />

      <LibraryDock
        project={project}
        usage={usage}
        selection={libSelection}
        tab={libTab}
        thumbSize={thumbSize}
        collapsed={dockCollapsed}
        revealAsset={revealAsset}
        analysis={analysis}
        analysisProgress={similarityProgress}
        grouping={grouping}
        suggestions={suggestions}
        hasSpreadPhotos={Boolean(spread?.areas.some((area) => area.items.length > 0))}
        {...libraryHandlers}
      />

      <input ref={fileInput} type="file" accept="image/*,.cr2,.cr3,.nef,.arw,.raf,.orf,.rw2,.dng,.heic,.tif,.tiff" multiple hidden data-testid="import-input" onChange={(event) => { const files = Array.from(event.target.files ?? []); event.target.value = ""; importFromFiles(files); }} />

      {dropOverlay ? <div className="drop-overlay" aria-hidden="true"><Icon name="import" size={44} /><strong>Rilascia per importare</strong><span>Foto o cartelle intere: potrai scegliere il capitolo</span></div> : null}
      {toast ? <div className={`toast${viewer ? " toast--high" : ""}`} role="status">{toast.message}{toast.undo ? <button type="button" className="toast__action" onClick={() => { doUndo(); setToast(null); }}>Annulla</button> : null}</div> : null}

      {dialog === "contact" ? (
        <ContactSheet
          project={project}
          assets={assets}
          current={index}
          onClose={() => setDialog(null)}
          onOpen={(i) => { goTo(i); setDialog(null); }}
          onMove={(indices, before) => {
            const currentId = project.spreads[index]?.id;
            commit((p) => moveSpreads(p, indices, before));
            const moved = historyRef.current.present.spreads.findIndex((candidate) => candidate.id === currentId);
            if (moved >= 0) setSpreadIndex(moved);
          }}
          onDuplicate={(i) => commit((p) => duplicateSpread(p, p.spreads[i].id))}
          onRemove={(i) => { commit((p) => removeSpread(p, p.spreads[i].id)); notify(`Spread ${i + 1} eliminato.`, true); }}
        />
      ) : null}
      {dateDialog ? (
        <EventDateDialog
          project={project}
          clues={dateDialog.clues}
          inserting={Boolean(dateDialog.pending)}
          onClose={() => setDateDialog(null)}
          onChoose={(day) => {
            const pending = dateDialog.pending;
            setDateDialog(null);
            if (pending) placeText({ ...pending.options, eventDate: day }, pending.behavior, day);
            else { commit((p) => setEventDate(p, day)); notify(`Data dell'evento: ${formatEventDay(day)}.`, true); }
          }}
        />
      ) : null}
      {dialog === "autobuild" ? <AutoBuildDialog project={project} analysis={analysis} templateCount={templates.length} onClose={() => setDialog(null)} onRun={runAutoBuild} /> : null}
      {dialog === "social" ? <SocialStudio project={project} onClose={() => setDialog(null)} onStatus={notify} onImportFolder={() => { reopenSocial.current = true; setDialog(null); if (desktop) void importFolder(); else fileInput.current?.click(); }} onImportFiles={() => { reopenSocial.current = true; setDialog(null); fileInput.current?.click(); }} /> : null}
      {dialog === "export" ? <ExportDialog project={project} analysis={analysis} currentIndex={index} onClose={() => setDialog(null)} onStatus={notify} onGoTo={goTo} onProjectSaved={onProjectFileSaved} /> : null}
      {dialog === "format" ? <FormatDialog sheet={project.settings.sheet} gapCm={project.settings.defaultStyle.gapCm} onClose={() => setDialog(null)} onApply={(sheet, gapCm) => { const out = { updated: 0 }; commit((p) => { const gapped = setAlbumGap(touch({ ...p, settings: { ...p.settings, sheet } }), gapCm); out.updated = gapped.updated; return gapped.project; }); setDialog(null); notify(out.updated > 0 ? `Formato e spazio aggiornati: ${out.updated} ${out.updated === 1 ? "pagina" : "pagine"} con il nuovo spazio tra le foto.` : "Formato cambiato: i layout si sono adattati al nuovo foglio.", true); }} /> : null}
      {dialog === "template" && templateEdit ? <TemplateEditor sheet={project.settings.sheet} style={project.settings.defaultStyle} initial={templateEdit.initial} seed={templateEdit.seed} onClose={() => { setDialog(null); setTemplateEdit(null); }} onSave={(template) => { try { storeTemplates(upsertTemplate(templates, template)); notify(`Template «${template.name}» salvato.`); setDialog(null); setTemplateEdit(null); } catch (error) { notify(error instanceof Error ? error.message : "Template non salvato."); } }} /> : null}
      {dialog === "cloud" ? <CloudDialog project={project} onClose={() => setDialog(null)} onOpenCopy={(copy) => { setDialog(null); onOpenCopy?.(copy); }} /> : null}
      {dialog === "relink" ? <RelinkDialog project={project} missingIds={missingIds} onClose={() => setDialog(null)} onApply={(result) => {
        // Il disco ha cambiato nome? Lo si ricorda su questo PC, così gli altri album si ritrovano da soli.
        const learned = dominantRemap(project.assets.flatMap((asset) => { const hit = result.found.get(asset.id); return hit && asset.absolutePath ? [{ from: asset.absolutePath, to: hit.absolutePath }] : []; }));
        if (learned) rememberPathRemaps([learned]);
        commit((p) => applyRelink(p, result)); notify(`${result.found.size} ${result.found.size === 1 ? "foto ricollegata" : "foto ricollegate"}.`, true); }} /> : null}
      {dialog === "shortcuts" ? <ShortcutsDialog onClose={() => setDialog(null)} /> : null}
      {dialog === "chapters" ? (
        <ChapterManager project={project} onClose={() => setDialog(null)} onCreate={manage.create} onRename={manage.rename} onRecolor={manage.recolor} onMove={manage.move} onRemove={manage.remove} onApplyPreset={manage.preset} onError={notify} />
      ) : null}
      {importSource ? <ImportDialog project={project} source={importSource} defaultChapterId={libTab !== "all" && libTab !== "none" ? libTab : null} onClose={() => setImportSource(null)} onConfirm={confirmImport} /> : null}
      {colorAssetId && spread && assets.get(colorAssetId) ? (
        <ColorDialog
          stops={colorStops}
          spreadIndex={index}
          spreadCount={count}
          spreadAssets={spreadAssetIds(project, spread.id).map((id) => assets.get(id)).filter((asset): asset is AlbumAssetV2 => Boolean(asset))}
          asset={assets.get(colorAssetId)!}
          pages={spread.areas.length}
          canWriteFile={(asset) => desktop && Boolean(asset.absolutePath) && /\.jpe?g$/i.test(asset.absolutePath ?? "")}
          actions={colorActions}
          parts={colorParts}
          onPartsChange={setColorParts}
          clipboard={colorClip ? { from: colorClip.from, parts: colorClip.parts } : null}
          onNavigate={(stop) => { if (stop.spreadIndex !== index) goTo(stop.spreadIndex); setColorAssetId(stop.assetId); }}
          onClose={() => setColorAssetId(null)}
          onUndo={doUndo}
          onRedo={doRedo}
        />
      ) : null}
      {viewer ? (
        <PhotoViewer
          project={project}
          ids={viewer.ids}
          startIndex={viewer.index}
          usage={usage}
          similarOf={(assetId) => analysis.groupOf.get(assetId)}
          onIndex={(assetId) => { lastViewedRef.current = assetId; }}
          onClose={() => {
            const last = lastViewedRef.current;
            const fromLibrary = viewer.fromLibrary;
            setViewer(null);
            // Dalla libreria: si torna alla foto in cui si era arrivati scorrendo (selezionata e portata in vista).
            if (fromLibrary && last) { setLibSelection((previous) => (previous.includes(last) ? previous : [last])); setRevealAsset((previous) => ({ id: last, n: (previous?.n ?? 0) + 1 })); }
          }}
          onRate={rate}
          onPlace={(id) => placeAssets([id])}
          onReveal={(id) => void reveal(id)}
          onEdit={(id) => void edit(id)}
          onAssign={(id, chapterId) => assign([id], chapterId)}
          onTag={(id, tag) => tagMany([id], tag)}
        />
      ) : null}
      {presenting ? <ClientPreview project={project} assets={assets} startIndex={index} onClose={() => setPresenting(false)} /> : null}
    </div>
    </ColorLooksContext.Provider>
  );
}

