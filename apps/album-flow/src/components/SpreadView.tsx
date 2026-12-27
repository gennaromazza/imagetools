import { createPortal } from "react-dom";
import { snapEqualGaps, snapMove, snapResize, type SnapGuide } from "../engine/snap";
import { gapMeasures, groupScaleFactor, marqueeHits, rectFromPoints, scaleRects, translateRect, unionRect, type Boxed, type GapMeasure } from "../engine/arrange";
import { getSnapEnabled } from "../model/snapSettings";
import { areaIndexAt, dividerRatioAt, DIVIDER_MOVE_PX, isPrimaryButton, pointerTravelled } from "../model/gestures";
import { type ReactNode, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { AlbumAssetV2, AlbumItem, AlbumArea, AlbumSpread, SheetSpec } from "@photo-tools/shared-types";
import { describeDrop, dropHighlight, resolveDropTarget, type DropTarget } from "../engine/drop";
import { paintOrder, spreadSizeMm, stackBand, type Divider, type LeafCell, type Rect } from "../engine/geometry";
import { useAssetSrc } from "../hooks/useAssetSrc";
import { previewDropRect } from "../model/items";
import { angleFromLine, clampAngle, describeSize, itemBorderColor, nextWheelZoom, placeItem, toolbarModeFor, wheelIntent, wheelNotches, type ItemView } from "../model/placement";
import { mediaIdsOfSpread } from "../model/design";
import { useMediaUrls } from "../hooks/useMedia";
import { BackgroundLayer, OverlayLayer, type DesignHandlers } from "./DesignLayers";
import { planFrameCrop, type FrameCrop } from "../model/freeCrop";
import { areaGeometryFor, hasFreeLayout, needsShapeAlignment, placementStyle, type AreaGeometry } from "../model/project";
import { cropCenter } from "../slot-geometry";
import { PhotoBox } from "./PhotoBox";
import { AlternativesStrip } from "./AlternativesStrip";
import type { CellAlternatives } from "../model/similar";
import { currentDrag, endDrag, beginDrag } from "./dnd";
import { Icon } from "./icons";

export type SpreadVariant = "stage" | "thumb" | "present";

/** Modifiche provvisorie durante un gesto (separatore o inquadratura), prima del salvataggio nella cronologia. */
export type Draft =
  | { kind: "ratio"; areaIndex: number; path: string; ratio: number }
  | { kind: "view"; itemId: string; view: Partial<ItemView> }
  | { kind: "frame"; itemId: string; rect: Rect; guides?: SnapGuide[]; /** Distanze dalle foto vicine. */ gaps?: GapMeasure[]; /** Ctrl/⌘ + trascinamento: l'originale resta e `rect` è dove nascerà la copia. */ copy?: boolean; /** Ritaglio libero: inquadratura che tiene ferma la foto mentre la cornice cambia. */ view?: Partial<ItemView> }
  /** Più foto libere spostate insieme (mm nello spread). */
  | { kind: "group"; rects: Boxed[]; guides?: SnapGuide[]; gaps?: GapMeasure[]; copy?: boolean };

/** Ctrl (o ⌘) davvero premuto: il pinch del touchpad arriva come rotella con Ctrl, ma senza che il tasto sia giù. */
let controlHeld = false;
if (typeof window !== "undefined") {
  const track = (down: boolean) => (event: KeyboardEvent) => { if (event.key === "Control" || event.key === "Meta") controlHeld = down; };
  window.addEventListener("keydown", track(true), true);
  window.addEventListener("keyup", track(false), true);
  window.addEventListener("blur", () => { controlHeld = false; });
}
const controlIsDown = () => controlHeld;

/** Dopo un trascinamento il clic che il browser genera sullo sfondo o sulla foto non deve cambiare la selezione appena fatta. */
function swallowClick(): void {
  const stop = (event: Event) => { event.stopPropagation(); event.preventDefault(); };
  window.addEventListener("click", stop, true);
  window.setTimeout(() => window.removeEventListener("click", stop, true), 0);
}

/** Esc durante un trascinamento lo annulla (e non arriva alle altre scorciatoie). Restituisce la funzione che smette di ascoltare. */
function onEscape(cancel: () => void): () => void {
  const onKey = (event: KeyboardEvent) => { if (event.key !== "Escape") return; event.stopPropagation(); event.preventDefault(); cancel(); };
  window.addEventListener("keydown", onKey, true);
  return () => window.removeEventListener("keydown", onKey, true);
}

/** Cattura il puntatore su un elemento: il cursore resta il suo per tutto il gesto e le altre foto non si accendono al passaggio. */
function capturePointer(element: Element | null | undefined, pointerId: number): void {
  try { element?.setPointerCapture(pointerId); } catch { /* puntatore non più attivo: il gesto prosegue con gli ascoltatori sulla finestra */ }
}
function releasePointer(element: Element | null | undefined, pointerId: number): void {
  try { if (element?.hasPointerCapture(pointerId)) element.releasePointerCapture(pointerId); } catch { /* già rilasciato */ }
}

export interface SpreadViewProps {
  sheet: SheetSpec;
  spread: AlbumSpread;
  assets: ReadonlyMap<string, AlbumAssetV2>;
  variant: SpreadVariant;
  showGuides?: boolean;
  activeArea?: number;
  /** Dove finirà il prossimo testo: segnaposto sul foglio finché il pannello «Personalizza» è aperto e nessun testo è selezionato (fraz. dello spread). */
  insertMarker?: { x: number; y: number; label: string };
  selectedItemId?: string | null;
  highlightItemId?: string | null;
  /** Foto aggiunte alla selezione con Maiusc+clic (per azioni su più foto, come aprirle nell'editor). */
  pickedItemIds?: readonly string[];
  /** Maiusc+clic su una foto: la aggiunge o la toglie dalla selezione multipla. */
  onTogglePick?: (itemId: string, areaIndex: number) => void;
  /** Selezione a rettangolo trascinando sullo sfondo: le foto sfiorate (con Maiusc si aggiungono a quelle già scelte). */
  onPickItems?: (itemIds: string[], areaIndex: number) => void;
  /** Più foto libere spostate insieme: ogni cornice nel suo nuovo rettangolo (mm nello spread). */
  onCommitFrames?: (frames: Boxed[], options?: { copy?: boolean }) => void;
  cropMode?: boolean;
  /** «Scegli più foto»: il clic su una foto la aggiunge o la toglie dalla selezione (come Maiusc + clic). */
  pickMode?: boolean;
  /** «Selezione ad area» accesa: trascinando, anche sopra le foto, si traccia un rettangolo che sceglie le foto toccate. */
  marqueeMode?: boolean;
  /** Il rettangolo di selezione è finito (la modalità si spegne da sola). */
  onMarqueeDone?: () => void;
  draft?: Draft | null;
  lowDpi?: number;
  /** Mostra su ogni foto la misura stampata (cm) e la risoluzione effettiva. */
  showSizes?: boolean;
  onActivateArea?: (areaIndex: number) => void;
  onSelectItem?: (itemId: string | null, areaIndex: number) => void;
  /** Tasto destro su una foto dello spread (la foto è già stata selezionata). */
  onContextItem?: (itemId: string, areaIndex: number, x: number, y: number) => void;
  onToggleCrop?: (itemId: string) => void;
  onDropAssets?: (target: DropTarget, assetIds: string[]) => void;
  onDropItem?: (target: DropTarget, itemId: string) => void;
  onDraft?: (draft: Draft | null) => void;
  onCommitRatio?: (areaIndex: number, path: string, ratio: number) => void;
  onResetRatio?: (areaIndex: number, path: string) => void;
  onCommitView?: (itemId: string, view: Partial<ItemView>) => void;
  /** Lo strumento «linea» del raddrizzamento è acceso: la foto selezionata si raddrizza tracciandovi sopra una linea. */
  straightenTool?: boolean;
  /** Il gesto dello strumento «linea» è finito (con o senza linea valida): lo strumento si spegne. */
  onStraightenDone?: () => void;
  /** Selezione e modifica di testi e grafiche (solo nell'area di lavoro). */
  design?: DesignHandlers;
  /** Con il pannello «Personalizza» aperto le foto non si selezionano né si spostano: si lavora solo su testi e grafiche. */
  photosLocked?: boolean;
  /** Una foto di una disposizione libera è stata spostata o ridimensionata (frazioni dell'area utile). */
  onCommitFrame?: (itemId: string, frame: { x: number; y: number; w: number; h: number }) => void;
  /** Ritaglio libero: la cornice della foto va in questo rettangolo (mm nello spread) e la foto resta ferma. */
  /** `axis`: lato mosso dalla maniglia (alto/basso = altezza, sinistra/destra = larghezza; assente per un angolo). */
  onCommitCrop?: (itemId: string, rect: Rect, axis?: CropAxis) => void;
  /** Una foto libera trascinata sopra l'altra pagina, a sua volta libera: passa a quella pagina restando dove è stata lasciata (mm nello spread). */
  onMoveFrameAcross?: (itemId: string, areaIndex: number, rect: Rect) => void;
  /** Contenuto della barra che compare sulla foto selezionata. */
  renderToolbar?: (itemId: string) => ToolbarParts | null;
  /** Segnalino delle varianti simili per id dell'elemento («2/3»). */
  altLabels?: ReadonlyMap<string, string>;
  /** Le varianti simili di ogni foto dello spread: il segnalino sulla foto apre la striscia per sceglierle. */
  alternatives?: ReadonlyMap<string, CellAlternatives>;
  onChooseAlternative?: (itemId: string, assetId: string) => void;
  /** «Usa anche questa»: affianca altre foto simili alla foto, senza sostituirla. */
  onAddAlternatives?: (itemId: string, assetIds: string[]) => void;
}

/** Le foto libere e mobili (né bloccate né in una pagina con il layout bloccato) tra quelle della selezione multipla, con la cornice attuale. */
function freeMembers(geometry: readonly AreaGeometry[], spread: AlbumSpread, picked: readonly string[]): Boxed[] {
  return geometry.flatMap((entry, areaIndex) => {
    const area = spread.areas[areaIndex];
    if (!hasFreeLayout(area) || area.locked) return [];
    return entry.cells.filter((cell) => picked.includes(cell.itemId) && !area.items.find((candidate) => candidate.id === cell.itemId)?.locked).map((cell) => ({ id: cell.itemId, rect: cell.rect }));
  });
}

const pct = (value: number) => `${Number(value.toFixed(4))}%`;

type DropHint = { target: DropTarget; rect: Rect; /** Foto della libreria o già nello spread: cambia la frase («sostituisce» o «scambia»). */ kind?: "assets" | "item" } | null;
/** Stesso bersaglio e stesso riquadro: non serve ridisegnare (nelle pagine libere il riquadro segue il puntatore). */
const sameHint = (a: DropHint, b: DropHint): boolean => a === b || (a !== null && b !== null && a.target.areaIndex === b.target.areaIndex && a.target.itemId === b.target.itemId
  && a.target.zone === b.target.zone && a.target.node === b.target.node && Math.abs(a.rect.x - b.rect.x) < 0.5 && Math.abs(a.rect.y - b.rect.y) < 0.5 && Math.abs(a.rect.w - b.rect.w) < 0.5 && Math.abs(a.rect.h - b.rect.h) < 0.5);
/** Distanza (pixel sullo schermo) entro cui una foto si aggancia alle altre durante lo spostamento. */
const SNAP_PX = 6;
/** Le foto delle disposizioni libere si agganciano ai bordi (e al centro con il centro) entro questa distanza in pixel: abbastanza per sentire la calamita, poco per non frenare. */
const FRAME_SNAP_PX = 7;
/** Sotto questa distanza (pixel) Ctrl/⌘ + trascinamento non crea la copia. */
const COPY_MIN_PX = 10;

interface CellProps {
  cell: LeafCell;
  item: AlbumItem;
  asset: AlbumAssetV2 | undefined;
  area: AlbumArea;
  areaIndex: number;
  origin: Rect;
  variant: SpreadVariant;
  selected: boolean;
  highlighted: boolean;
  /** Fa parte della selezione multipla (Maiusc+clic). */
  picked: boolean;
  cropActive: boolean;
  pickMode: boolean;
  /** «Selezione ad area» accesa: trascinare, anche sopra una foto, traccia il rettangolo invece di spostarla. */
  marqueeMode: boolean;
  view: Partial<ItemView> | null;
  lowDpi: number;
  showSizes: boolean;
  /** La disposizione dell'area è libera: la foto si sposta e si ridimensiona trascinandola. */
  free: boolean;
  /** Rettangoli a cui la foto si aggancia spostandola (altre foto, bordi e centro dell'area, piega); solo nelle disposizioni libere. */
  snapTargets?: Array<{ id: string; rect: Rect }>;
  /** Spazi standard (mm) a cui la foto si ferma dalle vicine: lo «spazio tra le foto» della pagina. */
  standardGaps?: readonly number[];
  /** Lo strumento «linea» del raddrizzamento è acceso per questa foto. */
  lineTool: boolean;
  /** La foto ha varianti simili: posizione tra le varianti («2/3»). */
  altLabel?: string;
  handlers: Pick<SpreadViewProps, "onSelectItem" | "onTogglePick" | "onContextItem" | "onToggleCrop" | "onDraft" | "onCommitView" | "renderToolbar" | "onStraightenDone"> & {
    onCommitFrameRect?: (itemId: string, rect: Rect) => void;
    /** Pressione su una foto della selezione multipla: true se parte lo spostamento di gruppo (allora la foto non si muove da sola). */
    onGroupDown?: (event: React.PointerEvent, itemId: string) => boolean;
    /** Clic sul segnalino «N simili» di una foto: apre o chiude la striscia delle varianti. */
    onOpenAlternatives?: (itemId: string, areaIndex: number) => void;
    /** Ctrl/⌘ + trascinamento di una foto libera: la copia nasce nel rettangolo dato (mm nello spread). */
    onCommitCopies?: (frames: Boxed[]) => void;
    /** Ritaglio libero: cosa servirebbe per portare la cornice in `rect` tenendo ferma la foto (null = non si può). */
    onPlanCrop?: (itemId: string, rect: Rect) => FrameCrop | null;
    onCommitCropRect?: (itemId: string, rect: Rect, axis?: CropAxis) => void;
    /** La foto libera trascinata è sopra un punto dello spread: mostra se lasciandola lì passerebbe all'altra pagina (null = fine del gesto). */
    onFrameOver?: (itemId: string, pointer: { clientX: number; clientY: number } | null) => void;
    /** Rilascio della foto libera: true se è passata all'altra pagina (allora la cornice non si salva qui). */
    onFrameDrop?: (itemId: string, clientX: number, clientY: number, rect: Rect) => boolean;
  };
}

/** Pixel utili a schermo pieno: niente 2400 px su un monitor che ne mostra meno (decodifica e lettura più veloci). */
export function presentPixels(): number {
  const ratio = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  const width = typeof window === "undefined" ? 1600 : window.innerWidth;
  return Math.min(2400, Math.max(1200, Math.round(width * ratio)));
}

type CropEdge = "n" | "e" | "s" | "w" | "ne" | "se" | "sw" | "nw";
const CROP_EDGES: readonly CropEdge[] = ["n", "e", "s", "w", "ne", "se", "sw", "nw"];
export type CropAxis = "height" | "width";
/** Lato della cella che cambia con questa maniglia: alto e basso l'altezza, sinistra e destra la larghezza; un angolo nessuno in particolare. */
const cropAxisOf = (edge: CropEdge): CropAxis | undefined => (edge === "n" || edge === "s" ? "height" : edge === "e" || edge === "w" ? "width" : undefined);

/** Cornice dopo aver trascinato un lato o un angolo di (dx, dy) mm; con `keepRatio` un angolo mantiene le proporzioni di partenza. */
export function cropRectFor(base: Rect, edge: CropEdge, dx: number, dy: number, keepRatio: boolean): Rect {
  let left = base.x;
  let top = base.y;
  let right = base.x + base.w;
  let bottom = base.y + base.h;
  if (edge.includes("w")) left += dx;
  if (edge.includes("e")) right += dx;
  if (edge.includes("n")) top += dy;
  if (edge.includes("s")) bottom += dy;
  if (keepRatio && edge.length === 2) {
    const scale = Math.max((right - left) / base.w, (bottom - top) / base.h);
    const w = base.w * scale;
    const h = base.h * scale;
    if (edge.includes("w")) left = right - w; else right = left + w;
    if (edge.includes("n")) top = bottom - h; else bottom = top + h;
  }
  return { x: Math.min(left, right), y: Math.min(top, bottom), w: Math.abs(right - left), h: Math.abs(bottom - top) };
}

const Cell = memo(function Cell({ cell, item, asset, area, areaIndex, origin, variant, selected, highlighted, picked, cropActive, pickMode, marqueeMode, view, lowDpi, showSizes, free, snapTargets, standardGaps, lineTool, altLabel, handlers }: CellProps) {
  // Lavorazione veloce: anteprime leggere; la qualità piena solo per la foto selezionata o in ritaglio e nell'anteprima cliente.
  const pixels = variant === "thumb" ? 200 : variant === "present" ? presentPixels() : selected || cropActive ? 1400 : 720;
  // Anteprima cliente: subito la versione leggera (spesso già in cache), poi quella nitida sopra.
  const sharp = useAssetSrc(asset, pixels);
  const quick = useAssetSrc(asset, variant === "present" ? 720 : pixels);
  const src = sharp || quick;
  const style = useMemo(() => placementStyle(area, cell), [area, cell]);
  const placement = useMemo(() => placeItem(cell.rect, item, asset, style, view, cell.anchor), [cell.anchor, cell.rect, item, asset, style, view]);
  const interactive = variant === "stage";
  const ref = useRef<HTMLDivElement>(null);
  const pan = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);
  const canCrop = selected && cropActive && !item.locked;

  const contentRect = () => ref.current?.querySelector<HTMLElement>(".cell__content")?.getBoundingClientRect();

  // Rotella: ascoltatore non passivo per bloccare lo scorrimento.
  // In ritaglio la rotella zooma e con Alt raddrizza (0,5° a scatto, 0,1° con Maiusc).
  // Fuori dal ritaglio, sulla cella: Alt + rotella zooma, Ctrl/⌘ + Alt + rotella raddrizza (stessi scatti).
  const canAdjust = !item.locked;
  const stored = view?.zoom ?? item.zoom;
  const live = useRef({ zoom: placement.zoom, stored, angle: placement.angle, view, canCrop, canAdjust, handlers, itemId: item.id, lineTool });
  live.current = { zoom: placement.zoom, stored, angle: placement.angle, view, canCrop, canAdjust, handlers, itemId: item.id, lineTool };
  useEffect(() => {
    const element = ref.current;
    if (!element || !interactive) return;
    const onWheel = (event: WheelEvent) => {
      const state = live.current;
      const intent = wheelIntent({ ctrl: event.ctrlKey, meta: event.metaKey, alt: event.altKey, shift: event.shiftKey, ctrlHeld: controlIsDown(), canCrop: state.canCrop, canAdjust: state.canAdjust, lineTool: state.lineTool });
      if (intent === "none") return;
      event.preventDefault();
      const rotate = intent === "rotate";
      // Il pinch manda eventi piccoli e continui: lo zoom segue la quantità (come per il foglio) invece di fare un passo a evento.
      const pinch = event.ctrlKey && !controlIsDown();
      if (rotate) {
        const delta = event.deltaY || event.deltaX;
        const direction = delta < 0 ? -1 : 1;
        const angle = clampAngle(state.angle + direction * (event.shiftKey ? 0.1 : 0.5) * wheelNotches(delta));
        state.angle = angle; // gli scatti veloci della rotella si sommano anche prima del ridisegno
        state.handlers.onCommitView?.(state.itemId, { angle });
        return;
      }
      const zoom = nextWheelZoom(state.stored, state.zoom, event.deltaY < 0, pinch ? Math.abs(event.deltaY) * 0.105 : wheelNotches(event.deltaY));
      state.stored = zoom; // come per il raddrizzamento: gli scatti veloci si sommano anche prima del ridisegno
      state.zoom = zoom;
      state.handlers.onCommitView?.(state.itemId, { zoom });
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [interactive]);

  // Con il layout della pagina bloccato (lucchetto) le foto libere restano ferme: si trascinano solo per sostituirle o scambiarle, come nelle pagine automatiche.
  const freeFrame = free && interactive && !item.locked && !area.locked;
  const frameDrag = useRef<{ mode: "move" | "resize"; x: number; y: number; rect: Rect; mmPerPx: number; moved: boolean; far: boolean; copy: boolean; /** Smette di ascoltare Esc e rilascia il puntatore. */ stop: () => void } | null>(null);
  const startFrame = (event: React.PointerEvent, mode: "move" | "resize") => {
    const parent = ref.current?.parentElement?.getBoundingClientRect();
    if (!isPrimaryButton(event) || !parent || parent.width === 0) return;
    event.preventDefault();
    event.stopPropagation();
    const holder = event.currentTarget as HTMLElement;
    const pointerId = event.pointerId;
    capturePointer(holder, pointerId);
    const stopEscape = onEscape(() => { abortGesture(); releasePointer(holder, pointerId); });
    frameDrag.current = { mode, x: event.clientX, y: event.clientY, rect: cell.rect, mmPerPx: origin.w / parent.width, moved: false, far: false, copy: mode === "move" && (event.ctrlKey || event.metaKey), stop: stopEscape };
    // Maiusc o Ctrl/⌘ + clic aggiungono la foto alla selezione (lo fa il clic che segue): selezionarla già qui azzererebbe le foto scelte prima.
    if (mode === "move" && !(pickMode || event.shiftKey || event.ctrlKey || event.metaKey)) handlers.onSelectItem?.(item.id, areaIndex);
  };
  const snapGuides = useRef<SnapGuide[]>([]);
  const frameGaps = useRef<GapMeasure[]>([]);
  const frameRect = (event: React.PointerEvent): Rect | null => {
    const drag = frameDrag.current;
    snapGuides.current = [];
    frameGaps.current = [];
    if (!drag) return null;
    const dx = (event.clientX - drag.x) * drag.mmPerPx;
    const dy = (event.clientY - drag.y) * drag.mmPerPx;
    if (Math.abs(event.clientX - drag.x) + Math.abs(event.clientY - drag.y) > 2) drag.moved = true;
    // La copia (Ctrl/⌘ + trascinamento) parte solo con un trascinamento vero: un Ctrl+clic con la mano che trema non deve lasciare foto sovrapposte.
    if (Math.abs(event.clientX - drag.x) + Math.abs(event.clientY - drag.y) > COPY_MIN_PX) drag.far = true;
    const raw: Rect = drag.mode === "move"
      ? { ...drag.rect, x: drag.rect.x + dx, y: drag.rect.y + dy }
      : (() => { const w = Math.max(8, drag.rect.w + Math.max(dx, (dy * drag.rect.w) / drag.rect.h)); return { ...drag.rect, w, h: (w * drag.rect.h) / drag.rect.w }; })();
    // Aggancio come negli editor grafici: bordi e centri si attaccano a quelli delle altre foto e dell'area, con una linea guida. Alt = senza aggancio.
    // Le distanze dalle foto vicine si mostrano sempre (anche con Alt); l'aggancio no.
    const photos = snapTargets?.filter((target) => target.id !== item.id && !target.id.startsWith("__")).map((target) => target.rect) ?? [];
    if (event.altKey || !snapTargets || !getSnapEnabled()) { frameGaps.current = gapMeasures(raw, photos); return raw; }
    const targets = snapTargets.filter((target) => target.id !== item.id).map((target) => target.rect);
    const snapped = drag.mode === "move" ? snapMove(raw, targets, FRAME_SNAP_PX * drag.mmPerPx, { targetCenters: false }) : snapResize(raw, targets, FRAME_SNAP_PX * drag.mmPerPx);
    snapGuides.current = snapped.guides;
    // «Stessa distanza»: sugli assi dove la foto non si è già agganciata a un bordo, si ferma dove lo spazio dalle vicine è uguale.
    const equal = drag.mode === "move"
      ? snapEqualGaps(snapped.rect, photos, FRAME_SNAP_PX * drag.mmPerPx, { x: Math.abs(snapped.rect.x - raw.x) < 1e-6, y: Math.abs(snapped.rect.y - raw.y) < 1e-6 }, standardGaps)
      : { rect: snapped.rect, matched: {} };
    frameGaps.current = gapMeasures(equal.rect, photos, equal.matched);
    return equal.rect;
  };
  const moveFrame = (event: React.PointerEvent) => {
    const rect = frameRect(event);
    if (rect) handlers.onDraft?.({ kind: "frame", itemId: item.id, rect, guides: snapGuides.current, gaps: frameGaps.current, copy: frameDrag.current?.copy });
    if (frameDrag.current?.mode === "move") handlers.onFrameOver?.(item.id, { clientX: event.clientX, clientY: event.clientY });
  };
  const endFrame = (event: React.PointerEvent) => {
    const drag = frameDrag.current;
    const rect = frameRect(event);
    frameDrag.current = null;
    drag?.stop();
    handlers.onDraft?.(null);
    if (!drag?.moved || !rect) { handlers.onFrameOver?.(item.id, null); return; }
    // Il clic che il browser manda dopo il rilascio non è un clic sulla foto: con Ctrl/⌘ o Maiusc premuti la aggiungerebbe alla selezione.
    swallowClick();
    if (drag.copy) { handlers.onFrameOver?.(item.id, null); if (drag.far) handlers.onCommitCopies?.([{ id: item.id, rect }]); return; }
    // Lasciata sopra l'altra pagina la foto passa a quella pagina; altrimenti resta nella sua, nella nuova posizione.
    if (drag.mode === "move" && handlers.onFrameDrop?.(item.id, event.clientX, event.clientY, rect)) return;
    handlers.onCommitFrameRect?.(item.id, rect);
  };

  // Ritaglio libero: in modalità ritaglio i lati e gli angoli della cornice si trascinano dove si vuole e la foto resta ferma.
  const cropHandles = canCrop && interactive && Boolean(asset) && !area.locked && (cell.rotation ?? 0) === 0 && Boolean(handlers.onPlanCrop) && !(canCrop && lineTool);
  const cropDrag = useRef<{ edge: CropEdge; x: number; y: number; base: Rect; mmPerPx: number; last: FrameCrop | null; moved: boolean } | null>(null);
  const visible: Rect = { x: placement.content.x - placement.borderMm, y: placement.content.y - placement.borderMm, w: placement.content.w + placement.borderMm * 2, h: placement.content.h + placement.borderMm * 2 };
  const startCrop = (event: React.PointerEvent, edge: CropEdge) => {
    const parent = ref.current?.parentElement?.getBoundingClientRect();
    if (!isPrimaryButton(event) || !parent || parent.width === 0) return;
    event.preventDefault();
    event.stopPropagation();
    capturePointer(event.currentTarget as HTMLElement, event.pointerId);
    cropDrag.current = { edge, x: event.clientX, y: event.clientY, base: visible, mmPerPx: origin.w / parent.width, last: null, moved: false };
  };
  const moveCrop = (event: React.PointerEvent) => {
    const drag = cropDrag.current;
    if (!drag || !handlers.onPlanCrop) return;
    event.stopPropagation();
    if (Math.abs(event.clientX - drag.x) + Math.abs(event.clientY - drag.y) > 2) drag.moved = true;
    const wanted = cropRectFor(drag.base, drag.edge, (event.clientX - drag.x) * drag.mmPerPx, (event.clientY - drag.y) * drag.mmPerPx, event.shiftKey);
    let plan = handlers.onPlanCrop(item.id, wanted);
    if (!plan) {
      // Oltre i limiti della foto: la cornice si ferma sul punto valido più vicino (ricerca a metà strada tra l'ultimo valido e quello voluto).
      let near = drag.last?.rect ?? drag.base;
      let far = wanted;
      for (let step = 0; step < 7; step += 1) {
        const mid = { x: (near.x + far.x) / 2, y: (near.y + far.y) / 2, w: (near.w + far.w) / 2, h: (near.h + far.h) / 2 };
        const found = handlers.onPlanCrop(item.id, mid);
        if (found) { near = mid; plan = found; } else far = mid;
      }
    }
    if (plan) drag.last = plan;
    if (drag.last) handlers.onDraft?.({ kind: "frame", itemId: item.id, rect: drag.last.rect, view: drag.last.view });
  };
  const endCrop = (event: React.PointerEvent) => {
    const drag = cropDrag.current;
    if (!drag) return;
    event.stopPropagation();
    cropDrag.current = null;
    handlers.onDraft?.(null);
    if (drag.moved && drag.last) handlers.onCommitCropRect?.(item.id, drag.last.rect, cropAxisOf(drag.edge));
  };

  // Strumento «linea»: si traccia una linea sullo schermo lungo l'orizzonte (o un lato che deve essere verticale) e la foto si raddrizza di conseguenza.
  const lineActive = canCrop && lineTool;
  const [line, setLine] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const lineRef = useRef<typeof line>(null);
  const startLine = (event: React.PointerEvent) => {
    event.preventDefault();
    capturePointer(event.currentTarget as HTMLElement, event.pointerId);
    lineRef.current = { x1: event.clientX, y1: event.clientY, x2: event.clientX, y2: event.clientY };
    setLine(lineRef.current);
  };
  const moveLine = (event: React.PointerEvent) => {
    if (!lineRef.current) return;
    lineRef.current = { ...lineRef.current, x2: event.clientX, y2: event.clientY };
    setLine(lineRef.current);
  };
  const endLine = (event: React.PointerEvent) => {
    const drawn = lineRef.current;
    lineRef.current = null;
    setLine(null);
    if (!drawn) return;
    const dx = event.clientX - drawn.x1;
    const dy = event.clientY - drawn.y1;
    if (lineActive && Math.hypot(dx, dy) >= 12) {
      // la linea in riferimento alla cornice: una cornice libera può essere ruotata
      const rad = ((cell.rotation ?? 0) * Math.PI) / 180;
      const local = { x: dx * Math.cos(rad) + dy * Math.sin(rad), y: -dx * Math.sin(rad) + dy * Math.cos(rad) };
      const angle = angleFromLine({ x: 0, y: 0 }, local, placement.angle);
      if (angle !== null) handlers.onCommitView?.(item.id, { angle });
    }
    handlers.onStraightenDone?.();
  };

  // Se la foto sparisce a metà trascinamento (annulla, cambio spread) non resta in ascolto di Esc.
  useEffect(() => () => frameDrag.current?.stop(), []);

  /** Il gesto in corso si interrompe senza salvare nulla: puntatore perso (finestra cambiata, tocco annullato) o Esc. */
  const abortGesture = () => {
    const active = Boolean(frameDrag.current || cropDrag.current || pan.current || lineRef.current);
    const frame = frameDrag.current;
    frameDrag.current = null;
    cropDrag.current = null;
    pan.current = null;
    frame?.stop();
    if (lineRef.current) { lineRef.current = null; setLine(null); }
    if (!active) return;
    handlers.onDraft?.(null);
    if (frame) handlers.onFrameOver?.(item.id, null);
  };

  const onPointerDown = (event: React.PointerEvent) => {
    // Solo il tasto principale sposta, inquadra o traccia: il destro apre il menu senza muovere la foto.
    if (!isPrimaryButton(event)) return;
    // Selezione ad area: il gesto è dello spread, la foto non parte (l'evento sale fino al rettangolo di selezione).
    if (marqueeMode) return;
    if (lineActive) { startLine(event); return; }
    // Alt + trascinamento (come in AlbumTeller): riposiziona la foto nella cella senza aprire il ritaglio, così come Alt + rotella la ingrandisce.
    const quickPan = event.altKey && !canCrop && interactive && !item.locked && !freeFrame && event.button === 0 && Boolean(asset);
    if (freeFrame && !canCrop) { if (picked && handlers.onGroupDown?.(event, item.id)) return; startFrame(event, "move"); return; }
    if (!canCrop && !quickPan) return;
    if (quickPan) handlers.onSelectItem?.(item.id, areaIndex);
    event.preventDefault();
    capturePointer(event.currentTarget as HTMLElement, event.pointerId);
    const center = cropCenter(placement.crop);
    pan.current = { x: event.clientX, y: event.clientY, cx: center.x, cy: center.y };
  };
  const moved = (event: React.PointerEvent) => {
    const state = pan.current;
    const box = contentRect();
    if (!state || !box) return null;
    // Il movimento sullo schermo si riporta nel riferimento dell'immagine (ruotata dal raddrizzamento).
    const rad = (placement.angle * Math.PI) / 180;
    const dx = event.clientX - state.x;
    const dy = event.clientY - state.y;
    const imageDx = dx * Math.cos(rad) + dy * Math.sin(rad);
    const imageDy = -dx * Math.sin(rad) + dy * Math.cos(rad);
    const imageWidthPx = (box.width * placement.image.w) / placement.content.w;
    const imageHeightPx = (box.height * placement.image.h) / placement.content.h;
    return { cx: state.cx - imageDx / imageWidthPx, cy: state.cy - imageDy / imageHeightPx };
  };
  const onPointerMove = (event: React.PointerEvent) => {
    if (lineRef.current) { moveLine(event); return; }
    if (frameDrag.current) { moveFrame(event); return; }
    const next = moved(event);
    if (next) handlers.onDraft?.({ kind: "view", itemId: item.id, view: next });
  };
  const onPointerUp = (event: React.PointerEvent) => {
    if (lineRef.current) { endLine(event); return; }
    if (frameDrag.current) { endFrame(event); return; }
    const next = moved(event);
    const start = pan.current;
    pan.current = null;
    if (next && start && Math.abs(event.clientX - start.x) + Math.abs(event.clientY - start.y) > 1) handlers.onCommitView?.(item.id, next);
    else if (next) handlers.onDraft?.(null);
  };

  const classes = [
    selected || picked ? "cell--selected" : "",
    canCrop ? "cell--cropping" : "",
    canCrop && placement.angle ? "cell--straightening" : "",
    canCrop && (placement.angle || lineActive) ? "cell--fine" : "",
    lineActive ? "cell--line" : "",
    item.locked ? "cell--locked" : "",
    freeFrame ? "cell--free" : "",
    highlighted ? "cell--flash" : "",
    interactive && placement.dpi < lowDpi ? "cell--lowres" : "",
  ].filter(Boolean).join(" ");

  return (
    <PhotoBox
      ref={ref}
      origin={origin}
      placement={placement}
      src={src}
      rotation={asset?.rotationDegrees}
      mono={area.style.mono}
      adjust={asset?.colorAdjust}
      look={asset?.colorLook}
      tone={asset?.colorTone}
      borderColor={itemBorderColor(item, area.style)}
      className={classes}
      style={cell.z !== undefined ? { zIndex: stackBand(cell) < 0 ? 1 : 10, transform: cell.rotation ? `rotate(${cell.rotation}deg)` : undefined } : undefined}
      alt={asset?.fileName}
      data-item-id={item.id}
      data-asset-id={item.assetId}
      data-area-index={areaIndex}
      draggable={interactive && !canCrop && !item.locked && !freeFrame}
      onDragStart={(event) => { if (pan.current || event.altKey) { event.preventDefault(); return; } beginDrag(event, { kind: "item", itemId: item.id }); }}
      onMouseMove={(event) => { if (!interactive) return; const grab = event.altKey && !canCrop && !item.locked && !freeFrame; if (grab !== (event.currentTarget.style.cursor === "grab")) event.currentTarget.style.cursor = grab ? "grab" : ""; }}
      onDragEnd={endDrag}
      onClick={(event) => { if (interactive) { event.stopPropagation(); if ((pickMode || event.shiftKey || event.ctrlKey || event.metaKey) && handlers.onTogglePick) handlers.onTogglePick(item.id, areaIndex); else handlers.onSelectItem?.(item.id, areaIndex); } }}
      onDoubleClick={(event) => { if (interactive) { event.stopPropagation(); handlers.onToggleCrop?.(item.id); } }}
      onContextMenu={(event) => { if (!interactive || !handlers.onContextItem) return; event.preventDefault(); event.stopPropagation(); if (!picked) handlers.onSelectItem?.(item.id, areaIndex); handlers.onContextItem(item.id, areaIndex, event.clientX, event.clientY); }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={abortGesture}
      onLostPointerCapture={abortGesture}
    >
      {canCrop ? <span className="cell__grid" /> : null}
      {cropHandles ? (
        <span className="cell__crop-frame" style={{ left: pct(((visible.x - placement.frame.x) / placement.frame.w) * 100), top: pct(((visible.y - placement.frame.y) / placement.frame.h) * 100), width: pct((visible.w / placement.frame.w) * 100), height: pct((visible.h / placement.frame.h) * 100) }}>
          {CROP_EDGES.map((edge) => (
            <span
              key={edge}
              className={`crop-handle crop-handle--${edge}`}
              title="Trascina per ritagliare questo lato; Maiusc sugli angoli mantiene le proporzioni"
              onPointerDown={(event) => startCrop(event, edge)}
              onPointerMove={moveCrop}
              onPointerUp={endCrop}
              onClick={(event) => event.stopPropagation()}
              onDoubleClick={(event) => event.stopPropagation()}
            />
          ))}
        </span>
      ) : null}
      {lineActive ? <span className="cell__hint">Trascina lungo l'orizzonte, o lungo un lato che deve essere verticale</span> : null}
      {line ? createPortal(
        <svg className="straight-line" aria-hidden="true">
          <line x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2} />
          <circle cx={line.x1} cy={line.y1} r={4} />
          <circle cx={line.x2} cy={line.y2} r={4} />
        </svg>,
        document.body,
      ) : null}
      {canCrop && placement.angle ? <span className="cell__angle">{placement.angle.toLocaleString("it-IT")}°</span> : null}
      {canCrop && placement.zoom > 1.005 ? <span className="cell__zoom" title="Ingrandimento rispetto alla foto che riempie lo spazio">×{placement.zoom.toLocaleString("it-IT", { maximumFractionDigits: 2 })}</span> : null}
      {freeFrame && selected && !canCrop ? <span className="cell__resize" style={{ right: pct(((placement.frame.x + placement.frame.w - placement.content.x - placement.content.w) / placement.frame.w) * 100), bottom: pct(((placement.frame.y + placement.frame.h - placement.content.y - placement.content.h) / placement.frame.h) * 100) }} title="Trascina per ridimensionare (le proporzioni restano)" onPointerDown={(event) => startFrame(event, "resize")} onPointerMove={moveFrame} onPointerUp={endFrame} /> : null}
      {interactive && selected ? <span className="cell__name">{asset?.fileName.replace(/\.[^.]+$/, "")}</span> : null}
      {interactive && item.locked ? <span className="cell__badge cell__badge--lock"><Icon name="lock" size={12} /></span> : null}
      {interactive && altLabel ? <button type="button" className="cell__alts" title="Questa foto ha varianti simili: clicca per vederle e scegliere (oppure A / Maiusc+A per scorrerle)" onPointerDown={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); handlers.onOpenAlternatives?.(item.id, areaIndex); }}>{altLabel}</button> : null}
      {interactive && showSizes ? (() => { const size = describeSize(placement); return <span className={`cell__size cell__size--${size.level}`} title="Misura stampata della foto e risoluzione effettiva">{size.widthCm.toLocaleString("it-IT")} × {size.heightCm.toLocaleString("it-IT")} cm · {size.dpi} dpi</span>; })() : null}
      {interactive && !showSizes && placement.dpi < lowDpi ? <span className="cell__badge cell__badge--warn" title={`Risoluzione effettiva ${Math.round(placement.dpi)} dpi`}>{Math.round(placement.dpi)} dpi</span> : null}
    </PhotoBox>
  );
});

/** I comandi della foto selezionata, divisi per lato: ogni lato è una barra piccola (null = nessuna barra). */
export interface ToolbarParts { top: ReactNode; bottom: ReactNode; left: ReactNode; right: ReactNode; /** Cursore del raddrizzamento (solo in ritaglio): barra larga, sempre orizzontale. */ straighten: ReactNode; /** Ritaglia: il comando più usato, in una capsula visibile accanto al «⋯». */ quick: ReactNode }
type ToolbarSide = "top" | "bottom" | "left" | "right" | "more" | "menu";
/** Distanza dai bordi della foto: i separatori e le zone di rilascio sui bordi restano raggiungibili. */
const INSET = 16;
const LEAN_TOOLBAR_KEY = "filex.albumFlow.photoToolbar";
/** Barra discreta di base: solo chi sceglie «tutti i comandi» la vede completa. */
const readLeanToolbar = (): boolean => { try { return localStorage.getItem(LEAN_TOOLBAR_KEY) !== "full"; } catch { return true; } };
const TOOLBAR_SIDES: readonly ToolbarSide[] = ["top", "bottom", "left", "right", "more", "menu"];

/**
 * Barre della foto selezionata: vivono sopra lo spread (non dentro la cella, che ritaglia) e restano dentro i suoi bordi. Si adattano alla foto:
 * - grande: quattro barre, una per lato (2-3 comandi ciascuna), così nessuna è grande e il centro resta libero;
 * - piccola: due colonne ai lati, il raddrizzamento in una barra sotto;
 * - minuscola: un solo pulsante «⋯» all'angolo che apre i comandi in una barra fuori dalla foto, e si richiude da solo.
 * Spariscono mentre si trascina.
 */
function FloatingToolbar({ rect, size, container, parts, away }: { rect: Rect; size: { width: number; height: number }; container: React.RefObject<HTMLDivElement | null>; parts: ToolbarParts; away: boolean }) {
  const [boxWidth, setBoxWidth] = useState(0);
  const cellPx = boxWidth > 0 ? { w: (rect.w * boxWidth) / size.width, h: (rect.h * boxWidth) / size.width } : null;
  const minSide = cellPx ? Math.min(cellPx.w, cellPx.h) : Infinity;
  const mode = toolbarModeFor(minSide);
  // Di base la barra è discreta: un solo «⋯» sull'angolo (come per le foto minuscole); «Mostra sempre tutti i comandi» la riporta completa.
  const [lean, setLean] = useState(readLeanToolbar);
  const chooseLean = (next: boolean) => { setLean(next); try { localStorage.setItem(LEAN_TOOLBAR_KEY, next ? "lean" : "full"); } catch { /* senza archivio resta valida la scelta di questa sessione */ } };
  const tinyPhoto = mode === "tiny";
  const tiny = tinyPhoto || lean;
  const compact = mode === "compact";
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => { if (!tiny) setMenuOpen(false); }, [tiny]);
  useEffect(() => {
    if (!menuOpen) return undefined;
    const close = (event: PointerEvent) => { if (!(event.target as Element | null)?.closest?.(".spread__toolbar, .popover")) setMenuOpen(false); };
    document.addEventListener("pointerdown", close, true);
    return () => document.removeEventListener("pointerdown", close, true);
  }, [menuOpen]);
  // Il raddrizzamento resta sulla foto mentre la si ritaglia (è lì che serve); fuori dal ritaglio non c'è.
  const leanStraighten = lean && !tinyPhoto ? parts.straighten : null;
  const everything = <>{parts.top}{parts.left}{parts.right}{leanStraighten ? null : parts.straighten}{parts.bottom}{lean ? <button type="button" className="icon-btn" title="Mostra sempre tutti i comandi sulla foto" aria-label="Mostra sempre tutti i comandi" onClick={() => { chooseLean(false); setMenuOpen(false); }}><Icon name="plus" size={16} /></button> : null}</>;
  const bars: Partial<Record<ToolbarSide, ReactNode>> = tiny
    ? {
      more: <>{parts.quick}<button type="button" className={`icon-btn${menuOpen ? " is-active" : ""}`} aria-label="Comandi della foto" aria-expanded={menuOpen} title="Tutti i comandi della foto" onClick={() => setMenuOpen((on) => !on)}><Icon name="dots" size={18} /></button></>,
      menu: menuOpen ? everything : null,
      ...(leanStraighten ? { bottom: leanStraighten } : {}),
    }
    : compact
      ? { left: parts.top || parts.left ? <>{parts.top}{parts.left}</> : null, right: <>{parts.right}{parts.bottom}</>, bottom: parts.straighten }
      : { top: <>{parts.top}<button type="button" className="icon-btn" title="Barra discreta: un solo pulsante «⋯» sulla foto" aria-label="Barra discreta" onClick={() => chooseLean(true)}><Icon name="minus" size={16} /></button></>, left: parts.left, right: parts.right, bottom: parts.straighten || parts.bottom ? <>{parts.straighten}{parts.bottom}</> : null };
  const refs = useRef<Partial<Record<ToolbarSide, HTMLDivElement | null>>>({});
  const [pos, setPos] = useState<Partial<Record<ToolbarSide, { x: number; y: number }>> | null>(null);
  const [tick, setTick] = useState(0);
  // Mentre una foto viene trascinata (o spostata, ridimensionata) le barre si fanno da parte e non intercettano né clic né rilasci.
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    const start = () => setDragging(true);
    const end = () => setDragging(false);
    document.addEventListener("dragstart", start, true);
    document.addEventListener("dragend", end, true);
    document.addEventListener("drop", end, true);
    return () => { document.removeEventListener("dragstart", start, true); document.removeEventListener("dragend", end, true); document.removeEventListener("drop", end, true); };
  }, []);
  useEffect(() => {
    const element = container.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setTick((value) => value + 1));
    observer.observe(element);
    return () => observer.disconnect();
  }, [container]);
  useLayoutEffect(() => {
    const box = container.current?.getBoundingClientRect();
    if (!box || box.width === 0) return;
    setBoxWidth((previous) => (Math.abs(previous - box.width) < 0.5 ? previous : box.width));
    const k = box.width / size.width;
    const cellLeft = rect.x * k;
    const cellRight = (rect.x + rect.w) * k;
    const cellTop = rect.y * k;
    const cellBottom = (rect.y + rect.h) * k;
    const clampX = (x: number, w: number) => Math.min(Math.max(0, x), Math.max(0, box.width - w));
    const clampY = (y: number, h: number) => Math.min(Math.max(4, y), Math.max(4, box.height - h - 4));
    const next: Partial<Record<ToolbarSide, { x: number; y: number }>> = {};
    for (const side of TOOLBAR_SIDES) {
      const element = refs.current[side];
      if (!element) continue;
      const w = element.offsetWidth;
      const h = element.offsetHeight;
      const centerX = clampX((cellLeft + cellRight) / 2 - w / 2, w);
      const centerY = clampY((cellTop + cellBottom) / 2 - h / 2, h);
      // La barra dei comandi di una foto minuscola sta fuori dalla foto: sotto, oppure sopra se sotto non c'è posto.
      const below = cellBottom + 6;
      const menuY = below + h <= box.height - 4 ? below : cellTop - h - 6 >= 4 ? cellTop - h - 6 : clampY(cellBottom - h - 30, h);
      next[side] =
        side === "top" ? { x: centerX, y: clampY(cellTop + INSET, h) }
        : side === "bottom" ? { x: centerX, y: clampY(cellBottom - h - 30, h) }
        : side === "left" ? { x: clampX(cellLeft + INSET, w), y: centerY }
        : side === "right" ? { x: clampX(cellRight - w - INSET, w), y: centerY }
        : side === "more" ? { x: clampX(cellRight - w - 4, w), y: clampY(cellTop + 4, h) }
        : { x: centerX, y: menuY };
    }
    setPos((previous) => (previous && TOOLBAR_SIDES.every((side) => Math.abs((previous[side]?.x ?? 0) - (next[side]?.x ?? 0)) < 0.5 && Math.abs((previous[side]?.y ?? 0) - (next[side]?.y ?? 0)) < 0.5) ? previous : next));
  }, [rect.x, rect.y, rect.w, rect.h, size.width, size.height, container, tick, parts, compact, tiny, menuOpen]);
  const stop = {
    onClick: (event: React.MouseEvent) => event.stopPropagation(),
    onDoubleClick: (event: React.MouseEvent) => event.stopPropagation(),
    onPointerDown: (event: React.PointerEvent) => event.stopPropagation(),
    draggable: true,
    onDragStart: (event: React.DragEvent) => { event.preventDefault(); event.stopPropagation(); },
  };
  // Le barre orizzontali non superano la larghezza della foto (le righe vanno a capo) e il raddrizzamento si stringe con lei.
  const widthLimit = (side: ToolbarSide): number | undefined => {
    if (side === "menu") return Math.min(Math.max(boxWidth - 8, 160), 460);
    if (side === "top" || side === "bottom") return cellPx ? Math.max(150, cellPx.w - 2 * INSET) : undefined;
    return undefined;
  };
  return (
    <>
      {TOOLBAR_SIDES.map((side) => bars[side] ? (
        <div key={side} ref={(element) => { refs.current[side] = element; }} className={`cell__toolbar spread__toolbar${side === "left" || side === "right" ? " spread__toolbar--col" : ""}${side === "more" ? " spread__toolbar--more" : ""}${side === "menu" ? " spread__toolbar--menu" : ""}${(away || dragging) && side !== "more" ? " is-away" : ""}`} style={{ left: pos?.[side]?.x ?? 0, top: pos?.[side]?.y ?? 0, maxWidth: widthLimit(side), visibility: pos?.[side] ? "visible" : "hidden" }} {...stop}>{bars[side]}</div>
      ) : null)}
    </>
  );
}

function DividerHandle({ divider, areaIndex, size, toMm, onDraft, onCommit, onReset }: {
  divider: Divider;
  areaIndex: number;
  size: { width: number; height: number };
  toMm: (clientX: number, clientY: number) => { x: number; y: number };
  onDraft?: (draft: Draft | null) => void;
  onCommit?: (areaIndex: number, path: string, ratio: number) => void;
  onReset?: (areaIndex: number, path: string) => void;
}) {
  const [active, setActive] = useState(false);
  /** Dove è stato preso il separatore: punto sullo schermo (per distinguere un clic da un trascinamento) e distanza dal centro della linea (mm). */
  const grab = useRef<{ x: number; y: number; offset: number; moved: boolean } | null>(null);
  const along = (clientX: number, clientY: number) => { const point = toMm(clientX, clientY); return divider.dir === "row" ? point.x : point.y; };
  const ratioAt = (event: React.PointerEvent): number | null => {
    const gap = divider.dir === "row" ? divider.line.w : divider.line.h;
    return dividerRatioAt({ position: along(event.clientX, event.clientY), grabOffset: grab.current?.offset ?? 0, start: divider.start, gap, span: divider.span, snap: !event.altKey });
  };
  const stop = () => { if (!grab.current) return; grab.current = null; setActive(false); onDraft?.(null); };
  const rect = divider.nodeRect;
  const style = divider.dir === "row"
    ? { left: pct(((divider.line.x + divider.line.w / 2) / size.width) * 100), top: pct((rect.y / size.height) * 100), height: pct((rect.h / size.height) * 100), width: 0 }
    : { left: pct((rect.x / size.width) * 100), top: pct(((divider.line.y + divider.line.h / 2) / size.height) * 100), width: pct((rect.w / size.width) * 100), height: 0 };
  return (
    <div
      className={`divider divider--${divider.dir}${active ? " is-active" : ""}`}
      style={style}
      role="separator"
      aria-orientation={divider.dir === "row" ? "vertical" : "horizontal"}
      aria-label="Trascina per ridimensionare le foto"
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => { event.stopPropagation(); onReset?.(areaIndex, divider.path); }}
      onPointerDown={(event) => {
        if (!isPrimaryButton(event)) return;
        event.preventDefault();
        event.stopPropagation();
        capturePointer(event.currentTarget as HTMLElement, event.pointerId);
        const center = divider.dir === "row" ? divider.line.x + divider.line.w / 2 : divider.line.y + divider.line.h / 2;
        grab.current = { x: event.clientX, y: event.clientY, offset: along(event.clientX, event.clientY) - center, moved: false };
        setActive(true);
      }}
      onPointerMove={(event) => {
        const held = grab.current;
        if (!held) return;
        // Un clic (o un doppio clic per azzerare) non sposta le foto: il separatore parte solo con un trascinamento vero.
        if (!held.moved && !pointerTravelled(held, { x: event.clientX, y: event.clientY }, DIVIDER_MOVE_PX)) return;
        held.moved = true;
        const ratio = ratioAt(event);
        if (ratio !== null) onDraft?.({ kind: "ratio", areaIndex, path: divider.path, ratio });
      }}
      onPointerUp={(event) => {
        const held = grab.current;
        if (!held) return;
        const ratio = held.moved ? ratioAt(event) : null;
        stop();
        if (ratio !== null) onCommit?.(areaIndex, divider.path, ratio);
      }}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
    >
      <span className="divider__bar" />
    </div>
  );
}

function SpreadViewInner(props: SpreadViewProps) {
  const { sheet, spread, assets, variant, showGuides = false, activeArea = 0, selectedItemId = null, highlightItemId = null, cropMode = false, pickMode = false, marqueeMode = false, draft = null, lowDpi = 150, showSizes = false } = props;
  const interactive = variant === "stage";
  const size = spreadSizeMm(sheet);
  const origin: Rect = useMemo(() => ({ x: 0, y: 0, w: size.width, h: size.height }), [size.width, size.height]);
  const ref = useRef<HTMLDivElement>(null);
  const [hint, setHint] = useState<DropHint>(null);
  const media = useMediaUrls(mediaIdsOfSpread(spread));

  const overrides = useMemo(() => (draft?.kind === "ratio" ? { [draft.areaIndex]: { [draft.path]: draft.ratio } } : undefined), [draft]);
  const geometry: AreaGeometry[] = useMemo(() => spread.areas.map((_, index) => {
    const base = areaGeometryFor(sheet, spread, index, overrides?.[index]);
    if (draft?.kind === "group" && !draft.copy) {
      const moved = new Map(draft.rects.map((entry) => [entry.id, entry.rect]));
      return base.cells.some((cell) => moved.has(cell.itemId)) ? { ...base, cells: base.cells.map((cell) => (moved.has(cell.itemId) ? { ...cell, rect: moved.get(cell.itemId)! } : cell)) } : base;
    }
    return draft?.kind === "frame" && !draft.copy && base.cells.some((cell) => cell.itemId === draft.itemId)
      ? { ...base, cells: base.cells.map((cell) => (cell.itemId === draft.itemId ? { ...cell, rect: draft.rect } : cell)) }
      : base;
  }), [sheet, spread, overrides, draft]);
  // Punti di aggancio per le foto delle disposizioni libere: le altre foto, il bordo e il centro dell'area utile e la piega al centro.
  const snapTargetsByArea = useMemo(() => spread.areas.map((area, index) => {
    if (!interactive || !hasFreeLayout(area)) return undefined;
    const base = areaGeometryFor(sheet, spread, index);
    return [
      ...base.cells.map((cell) => ({ id: cell.itemId, rect: cell.rect })),
      { id: "__area", rect: base.inner },
      { id: "__fold", rect: { x: size.width / 2, y: base.inner.y, w: 0, h: base.inner.h } },
      // Il centro della pagina: una foto o un gruppo si centrano nella pagina (e, con la piega, nello spread) anche senza altre foto con cui allinearsi.
      { id: "__center", rect: { x: base.inner.x + base.inner.w / 2, y: base.inner.y + base.inner.h / 2, w: 0, h: 0 } },
    ];
  }), [interactive, sheet, spread, size.width]);
  // Lo «spazio tra le foto» delle pagine libere: una foto accanto o sotto un'altra si ferma proprio a quella distanza.
  const standardGapsByArea = useMemo(() => spread.areas.map((area) => [area.style.gapCm * 10]), [spread]);
  const latest = useRef({ geometry, onCommitFrame: props.onCommitFrame });
  latest.current = { geometry, onCommitFrame: props.onCommitFrame };
  const cropLatest = useRef({ sheet, spread, assets, onCommitCrop: props.onCommitCrop });
  cropLatest.current = { sheet, spread, assets, onCommitCrop: props.onCommitCrop };
  const planCrop = useCallback((itemId: string, rect: Rect) => {
    const { sheet: currentSheet, spread: currentSpread, assets: currentAssets } = cropLatest.current;
    const areaIndex = currentSpread.areas.findIndex((candidate) => candidate.items.some((item) => item.id === itemId));
    const item = areaIndex < 0 ? undefined : currentSpread.areas[areaIndex].items.find((candidate) => candidate.id === itemId);
    return item ? planFrameCrop(currentSheet, currentSpread, areaIndex, itemId, currentAssets.get(item.assetId), rect) : null;
  }, []);
  const commitCropRect = useCallback((itemId: string, rect: Rect, axis?: CropAxis) => cropLatest.current.onCommitCrop?.(itemId, rect, axis), []);
  const commitFrameRect = useCallback((itemId: string, rect: Rect) => {
    const entry = latest.current.geometry.find((g) => g.cells.some((cell) => cell.itemId === itemId));
    if (!entry) return;
    const { inner } = entry;
    latest.current.onCommitFrame?.(itemId, { x: (rect.x - inner.x) / inner.w, y: (rect.y - inner.y) / inner.h, w: rect.w / inner.w, h: rect.h / inner.h });
  }, []);


  const toMm = useCallback((clientX: number, clientY: number) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box || box.width === 0) return { x: 0, y: 0 };
    return { x: ((clientX - box.left) / box.width) * size.width, y: ((clientY - box.top) / box.height) * size.height };
  }, [size.width, size.height]);

  const targetAt = useCallback((clientX: number, clientY: number): NonNullable<DropHint> | null => {
    const point = toMm(clientX, clientY);
    const target = resolveDropTarget(geometry.map((g, index) => ({ rect: g.outer, cells: g.cells, dividers: g.dividers, free: hasFreeLayout(spread.areas[index]) })), point.x, point.y);
    if (!target) return null;
    const cell = target.itemId ? geometry[target.areaIndex].cells.find((candidate) => candidate.itemId === target.itemId)?.rect ?? null : null;
    const payload = currentDrag();
    const dragged = payload?.kind === "assets" ? { assetId: payload.assetIds[0] } : payload?.kind === "item"
      ? { assetId: spread.areas.flatMap((area) => area.items).find((item) => item.id === payload.itemId)?.assetId ?? "", itemId: payload.itemId }
      : null;
    // L'anteprima mostra dove finirà davvero la foto (con le sue proporzioni); ripiega sulla mezza cella.
    const preview = dragged?.assetId ? previewDropRect(sheet, spread, assets, target, dragged) : null;
    return { target, kind: dragged && "itemId" in dragged ? "item" as const : "assets" as const, rect: preview ?? dropHighlight({ ...target, highlight: undefined }, cell, geometry[target.areaIndex].outer) };
  }, [geometry, toMm, sheet, spread, assets]);

  /**
   * Una foto libera spostata col puntatore fin sopra l'altra pagina: dove andrebbe lasciandola lì. Su una pagina libera passa a quella pagina
   * restando dove la si vede (si evidenzia la pagina); su una pagina automatica o vuota vale il rilascio normale (bordo, centro, spazio vuoto).
   * Le funzioni leggono i valori da una ref: restano le stesse durante il gesto e le celle non si ridisegnano tutte a ogni movimento.
   */
  const crossing = useRef({ geometry, spread, sheet, assets, toMm, onDropItem: props.onDropItem, onMoveFrameAcross: props.onMoveFrameAcross });
  crossing.current = { geometry, spread, sheet, assets, toMm, onDropItem: props.onDropItem, onMoveFrameAcross: props.onMoveFrameAcross };
  const crossTarget = useCallback((itemId: string, clientX: number, clientY: number): NonNullable<DropHint> | null => {
    const { geometry: areasNow, spread: spreadNow, sheet: sheetNow, assets: assetsNow, toMm: toSpread } = crossing.current;
    const from = spreadNow.areas.findIndex((area) => area.items.some((item) => item.id === itemId));
    const point = toSpread(clientX, clientY);
    const target = from < 0 ? null : resolveDropTarget(areasNow.map((g, index) => ({ rect: g.outer, cells: g.cells, dividers: g.dividers, free: hasFreeLayout(spreadNow.areas[index]) })), point.x, point.y, itemId);
    if (!target || target.areaIndex === from) return null;
    const area = spreadNow.areas[target.areaIndex];
    if (hasFreeLayout(area)) return { target: { areaIndex: target.areaIndex, itemId: null, zone: "area" }, kind: "item", rect: areasNow[target.areaIndex].inner };
    if (target.zone === "center" && target.itemId && area.items.find((candidate) => candidate.id === target.itemId)?.locked) return null;
    const assetId = spreadNow.areas[from].items.find((item) => item.id === itemId)?.assetId ?? "";
    const cell = target.itemId ? areasNow[target.areaIndex].cells.find((candidate) => candidate.itemId === target.itemId)?.rect ?? null : null;
    return { target, kind: "item", rect: previewDropRect(sheetNow, spreadNow, assetsNow, target, { assetId, itemId }) ?? dropHighlight({ ...target, highlight: undefined }, cell, areasNow[target.areaIndex].outer) };
  }, []);
  const frameOver = useCallback((itemId: string, pointer: { clientX: number; clientY: number } | null) => {
    const found = pointer ? crossTarget(itemId, pointer.clientX, pointer.clientY) : null;
    setHint((previous) => (sameHint(previous, found) ? previous : found));
  }, [crossTarget]);
  const frameDrop = useCallback((itemId: string, clientX: number, clientY: number, rect: Rect): boolean => {
    const found = crossTarget(itemId, clientX, clientY);
    setHint(null);
    if (!found) return false;
    const { spread: spreadNow, onDropItem, onMoveFrameAcross } = crossing.current;
    if (hasFreeLayout(spreadNow.areas[found.target.areaIndex])) onMoveFrameAcross?.(itemId, found.target.areaIndex, rect);
    else onDropItem?.(found.target, itemId);
    return true;
  }, [crossTarget]);

  // Gesti su più foto libere: spostamento di gruppo (una foto della selezione multipla trascinata) e selezione a rettangolo (trascinando sullo sfondo).
  // I movimenti si seguono sulla finestra e leggono i valori da una ref: il gesto non dipende dai ridisegni a ogni movimento.
  const groupLatest = useRef({ geometry, spread, size, picked: props.pickedItemIds, selectedItemId, snapTargetsByArea, standardGapsByArea, onDraft: props.onDraft, onCommitFrames: props.onCommitFrames, onPickItems: props.onPickItems, activeArea });
  groupLatest.current = { geometry, spread, size, picked: props.pickedItemIds, selectedItemId, snapTargetsByArea, standardGapsByArea, onDraft: props.onDraft, onCommitFrames: props.onCommitFrames, onPickItems: props.onPickItems, activeArea };
  const [marquee, setMarquee] = useState<Rect | null>(null);
  const [marqueeIds, setMarqueeIds] = useState<readonly string[]>([]);
  const startGroup = useCallback((event: React.PointerEvent, itemId: string): boolean => {
    const now = groupLatest.current;
    const picked = now.picked ?? [];
    const box = ref.current?.getBoundingClientRect();
    if (event.shiftKey || event.button !== 0 || picked.length < 2 || !picked.includes(itemId) || !box || box.width === 0) return false;
    const members = freeMembers(now.geometry, now.spread, picked);
    if (members.length < 2 || !members.some((member) => member.id === itemId)) return false;
    event.preventDefault();
    event.stopPropagation();
    const mmPerPx = now.size.width / box.width;
    const ids = new Set(members.map((member) => member.id));
    const targets = now.snapTargetsByArea.flatMap((list) => list ?? []).filter((target) => !ids.has(target.id)).map((target) => target.rect);
    const start = unionRect(members.map((member) => member.rect));
    const [startX, startY] = [event.clientX, event.clientY];
    const holder = event.currentTarget as HTMLElement;
    const pointerId = event.pointerId;
    const copy = event.ctrlKey || event.metaKey;
    const photos = now.geometry.flatMap((entry) => entry.cells).filter((cell) => !ids.has(cell.itemId)).map((cell) => cell.rect);
    let last: Boxed[] | null = null;
    let moved = false;
    let far = false;
    const onMove = (move: PointerEvent) => {
      const px = move.clientX - startX;
      const py = move.clientY - startY;
      if (Math.abs(px) + Math.abs(py) > 2) moved = true;
      if (Math.abs(px) + Math.abs(py) > COPY_MIN_PX) far = true;
      if (!moved) return;
      // Dal primo movimento vero il puntatore è della foto presa: cursore fermo e niente altre foto accese al passaggio.
      if (!holder.hasPointerCapture(pointerId)) capturePointer(holder, pointerId);
      let dx = px * mmPerPx;
      let dy = py * mmPerPx;
      let guides: SnapGuide[] = [];
      let matched: { x?: number; y?: number } = {};
      // Il riquadro che contiene tutto il gruppo si aggancia come una foto sola; Alt = senza aggancio.
      if (!move.altKey && getSnapEnabled() && targets.length > 0) {
        const snapped = snapMove(translateRect(start, dx, dy), targets, FRAME_SNAP_PX * mmPerPx, { targetCenters: false });
        dx = snapped.rect.x - start.x;
        dy = snapped.rect.y - start.y;
        guides = snapped.guides;
        const edgeRect = translateRect(start, dx, dy);
        const equal = snapEqualGaps(edgeRect, photos, FRAME_SNAP_PX * mmPerPx, { x: Math.abs(dx - px * mmPerPx) < 1e-6, y: Math.abs(dy - py * mmPerPx) < 1e-6 }, now.standardGapsByArea.flat());
        dx += equal.rect.x - edgeRect.x;
        dy += equal.rect.y - edgeRect.y;
        matched = equal.matched;
      }
      last = members.map((member) => ({ id: member.id, rect: translateRect(member.rect, dx, dy) }));
      groupLatest.current.onDraft?.({ kind: "group", rects: last, guides, gaps: gapMeasures(translateRect(start, dx, dy), photos, matched), copy });
    };
    const finish = (commitIt: boolean) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      stopEscape();
      releasePointer(holder, pointerId);
      groupLatest.current.onDraft?.(null);
      if (!moved) return;
      swallowClick();
      if (commitIt && last && (!copy || far)) groupLatest.current.onCommitFrames?.(last, copy ? { copy } : undefined);
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    const stopEscape = onEscape(onCancel);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    return true;
  }, []);
  /** Maniglia d'angolo del gruppo: tutte le foto si ingrandiscono o riducono insieme (proporzioni di ognuna invariate) tenendo fermo l'angolo opposto. */
  const startGroupScale = (event: React.PointerEvent, sx: 1 | -1, sy: 1 | -1) => {
    const now = groupLatest.current;
    const box = ref.current?.getBoundingClientRect();
    const members = freeMembers(now.geometry, now.spread, now.picked ?? []);
    if (event.button !== 0 || !box || box.width === 0 || members.length < 2) return;
    event.preventDefault();
    event.stopPropagation();
    const mmPerPx = now.size.width / box.width;
    const frame = unionRect(members.map((member) => member.rect));
    const anchor = { x: sx > 0 ? frame.x : frame.x + frame.w, y: sy > 0 ? frame.y : frame.y + frame.h };
    // Una cornice libera non scende sotto il 4% della sua pagina (`sanitizeFrame`): oltre quel limite la foto si deformerebbe, quindi il gruppo si ferma prima.
    const minFactor = Math.max(0.05, ...now.geometry.flatMap((entry) => members.filter((member) => entry.cells.some((cell) => cell.itemId === member.id)).map((member) => 1.02 * Math.max((0.04 * entry.inner.w) / member.rect.w, (0.04 * entry.inner.h) / member.rect.h))));
    const [startX, startY] = [event.clientX, event.clientY];
    const holder = event.currentTarget as HTMLElement;
    const pointerId = event.pointerId;
    capturePointer(holder, pointerId);
    let last: Boxed[] | null = null;
    let moved = false;
    const onMove = (move: PointerEvent) => {
      if (Math.abs(move.clientX - startX) + Math.abs(move.clientY - startY) > 2) moved = true;
      if (!moved) return;
      const factor = groupScaleFactor(frame, sx, sy, (move.clientX - startX) * mmPerPx, (move.clientY - startY) * mmPerPx, minFactor);
      last = scaleRects(members, anchor, factor);
      groupLatest.current.onDraft?.({ kind: "group", rects: last });
    };
    const finish = (commitIt: boolean) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      stopEscape();
      releasePointer(holder, pointerId);
      groupLatest.current.onDraft?.(null);
      if (!moved) return;
      swallowClick();
      if (commitIt && last) groupLatest.current.onCommitFrames?.(last);
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    const stopEscape = onEscape(onCancel);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  };
  // Varianti simili: striscia aperta dal segnalino sulla foto e anteprima (la foto dello spread cambia solo per prova).
  const [altOpen, setAltOpen] = useState<string | null>(null);
  const [altPreview, setAltPreview] = useState<{ itemId: string; assetId: string } | null>(null);
  const closeAlternatives = useCallback(() => setAltOpen(null), []);
  useEffect(() => { setAltOpen(null); setAltPreview(null); }, [spread.id]);
  const openAlternatives = useCallback((itemId: string, areaIndex: number) => {
    props.onActivateArea?.(areaIndex);
    props.onSelectItem?.(itemId, areaIndex);
    setAltPreview(null);
    setAltOpen((current) => (current === itemId ? null : itemId));
  }, [props.onActivateArea, props.onSelectItem]);
  const altOpenRef = useRef<string | null>(null);
  altOpenRef.current = altOpen;
  const previewAlternative = useCallback((assetId: string | null) => setAltPreview(assetId !== null && altOpenRef.current ? { itemId: altOpenRef.current, assetId } : null), []);
  const copyFrames = useCallback((frames: Boxed[]) => groupLatest.current.onCommitFrames?.(frames, { copy: true }), []);
  const startMarquee = (event: React.PointerEvent) => {
    const now = groupLatest.current;
    const box = ref.current?.getBoundingClientRect();
    if (!interactive || props.photosLocked || event.button !== 0 || !box || box.width === 0 || !now.spread.areas.some((area) => hasFreeLayout(area))) return;
    if ((event.target as HTMLElement).closest(props.marqueeMode ? ".divider, .spread__toolbar, .design-box, .design-group, .spread__empty-chip, .cell__resize, .spread__group-handle, button, input" : ".cell, .divider, .spread__toolbar, .design-box, .design-group, .spread__empty-chip, button, input")) return;
    event.preventDefault();
    const toMmPoint = (clientX: number, clientY: number) => ({ x: ((clientX - box.left) / box.width) * now.size.width, y: ((clientY - box.top) / box.height) * now.size.height });
    const from = toMmPoint(event.clientX, event.clientY);
    const additive = event.shiftKey;
    const kept = additive ? [...(now.picked ?? []), ...(now.selectedItemId ? [now.selectedItemId] : [])] : [];
    const candidates: Boxed[] = now.geometry.flatMap((entry, areaIndex) => (hasFreeLayout(now.spread.areas[areaIndex]) ? entry.cells.map((cell) => ({ id: cell.itemId, rect: cell.rect })) : []));
    let hits: string[] = [];
    let moved = false;
    const holder = ref.current;
    const pointerId = event.pointerId;
    const [startX, startY] = [event.clientX, event.clientY];
    const onMove = (move: PointerEvent) => {
      if (Math.abs(move.clientX - startX) + Math.abs(move.clientY - startY) > 3) moved = true;
      if (!moved) return;
      // Dal primo movimento vero il puntatore è del foglio: un clic senza trascinare resta un clic sulla foto che c'è sotto.
      if (holder && !holder.hasPointerCapture(pointerId)) capturePointer(holder, pointerId);
      const to = toMmPoint(move.clientX, move.clientY);
      const rect = rectFromPoints(from.x, from.y, to.x, to.y);
      hits = marqueeHits(rect, candidates);
      setMarquee(rect);
      setMarqueeIds(hits);
    };
    const finish = (commitIt: boolean) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      stopEscape();
      releasePointer(holder, pointerId);
      setMarquee(null);
      setMarqueeIds([]);
      if (!moved) return;
      swallowClick();
      if (commitIt) groupLatest.current.onPickItems?.([...new Set([...kept, ...hits])], groupLatest.current.activeArea);
      // La selezione ad area è «a un colpo»: finito il rettangolo si torna a spostare le foto scelte.
      if (props.marqueeMode) props.onMarqueeDone?.();
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    const stopEscape = onEscape(onCancel);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  };

  const handlers = useMemo(() => ({ onGroupDown: startGroup, onOpenAlternatives: openAlternatives, onCommitCopies: copyFrames, onSelectItem: props.onSelectItem, onTogglePick: props.onTogglePick, onContextItem: props.onContextItem, onToggleCrop: props.onToggleCrop, onDraft: props.onDraft, onCommitView: props.onCommitView, renderToolbar: props.renderToolbar, onStraightenDone: props.onStraightenDone, onCommitFrameRect: commitFrameRect, onPlanCrop: planCrop, onCommitCropRect: commitCropRect, onFrameOver: frameOver, onFrameDrop: frameDrop }),
    [startGroup, openAlternatives, copyFrames, props.onSelectItem, props.onTogglePick, props.onContextItem, props.onToggleCrop, props.onDraft, props.onCommitView, props.renderToolbar, props.onStraightenDone, commitFrameRect, planCrop, commitCropRect, frameOver, frameDrop]);

  const onDragOver = (event: React.DragEvent) => {
    const payload = currentDrag();
    if (!interactive || !payload || payload.kind === "spread") return;
    const found = targetAt(event.clientX, event.clientY);
    if (!found || (payload.kind === "item" && found.target.itemId === payload.itemId)) { setHint(null); return; }
    // Sul centro di una foto bloccata non si sostituisce né si scambia: il cursore lo dice e il rilascio non parte.
    if (found.target.zone === "center" && found.target.itemId && spread.areas[found.target.areaIndex]?.items.find((candidate) => candidate.id === found.target.itemId)?.locked) { setHint(null); return; }
    event.preventDefault();
    event.dataTransfer.dropEffect = payload.kind === "assets" ? "copy" : "move";
    setHint((previous) => (sameHint(previous, found) ? previous : found));
  };
  const onDrop = (event: React.DragEvent) => {
    const payload = currentDrag();
    if (!interactive || !payload || payload.kind === "spread") return;
    event.preventDefault();
    const found = targetAt(event.clientX, event.clientY);
    endDrag();
    setHint(null);
    if (!found) return;
    if (payload.kind === "assets") props.onDropAssets?.(found.target, payload.assetIds);
    else props.onDropItem?.(found.target, payload.itemId);
  };

  const page = size.width / 2;
  const margin = Math.max(0, sheet.marginCm * 10);

  return (
    <div
      ref={ref}
      className={`spread spread--${variant}${draft?.kind === "ratio" || draft?.kind === "frame" || draft?.kind === "group" || draft?.kind === "view" ? " is-resizing" : ""}${props.photosLocked ? " is-photos-locked" : ""}${hint ? " is-dropping" : ""}${props.marqueeMode ? " is-marquee-mode" : ""}`}
      style={{ aspectRatio: `${size.width} / ${size.height}` }}
      onClick={(event) => {
        if (!interactive) return;
        // Il clic sullo sfondo (pagina vuota, margine, spazio tra le foto) toglie la selezione e rende attiva la pagina che c'è sotto.
        const point = toMm(event.clientX, event.clientY);
        props.onSelectItem?.(null, areaIndexAt(geometry.map((entry) => entry.outer), point.x, point.y, activeArea));
      }}
      onPointerDown={startMarquee}
      onDragOver={onDragOver}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setHint(null); }}
      onDrop={onDrop}
      data-spread-id={spread.id}
    >
      {spread.areas.map((area, areaIndex) => {
        const outer = geometry[areaIndex].outer;
        return <div key={`bg-${area.id}`} className="spread__area" style={{ left: pct(((outer.x - origin.x) / origin.w) * 100), top: pct(((outer.y - origin.y) / origin.h) * 100), width: pct((outer.w / origin.w) * 100), height: pct((outer.h / origin.h) * 100), background: area.style.background }} />;
      })}

      <BackgroundLayer sheet={sheet} spread={spread} media={media} />

      {spread.areas.map((area, areaIndex) => {
        const empty = area.items.length === 0;
        const inner = geometry[areaIndex].inner;
        return empty && variant !== "present" ? (
          <div
            key={`empty-${area.id}`}
            className={`spread__empty${activeArea === areaIndex && interactive ? " is-active" : ""}`}
            style={{ left: pct(((inner.x - origin.x) / origin.w) * 100), top: pct(((inner.y - origin.y) / origin.h) * 100), width: pct((inner.w / origin.w) * 100), height: pct((inner.h / origin.h) * 100) }}
            onClick={(event) => { if (interactive) { event.stopPropagation(); props.onActivateArea?.(areaIndex); props.onSelectItem?.(null, areaIndex); } }}
          >
            {interactive ? <span className="spread__empty-chip" onClick={(event) => { event.stopPropagation(); props.onActivateArea?.(areaIndex); props.onSelectItem?.(null, areaIndex); }}><Icon name="image" size={16} /><em>Trascina qui le foto</em></span> : null}
          </div>
        ) : null;
      })}

      {/* Le foto nell'ordine di disegno di tutto lo spread (lo stesso dell'esportazione e del rilascio): una foto libera che sborda nell'altra pagina
          sta sopra o sotto come nel JPG. A parità di livello CSS decide l'ordine nel documento. */}
      {paintOrder(geometry.flatMap((entry, areaIndex) => entry.cells.map((cell, index) => ({ cell, areaIndex, index })))).map(({ cell, areaIndex }) => {
          const area = spread.areas[areaIndex];
          const item = area.items.find((candidate) => candidate.id === cell.itemId);
          if (!item) return null;
          return (
            <Cell
              key={item.id}
              cell={cell}
              item={item}
              asset={assets.get(altPreview && altPreview.itemId === item.id ? altPreview.assetId : item.assetId)}
              area={area}
              areaIndex={areaIndex}
              origin={origin}
              variant={variant}
              selected={selectedItemId === item.id}
              highlighted={highlightItemId === item.id}
              picked={Boolean(props.pickedItemIds?.includes(item.id)) || marqueeIds.includes(item.id)}
              cropActive={cropMode}
              pickMode={pickMode}
              marqueeMode={marqueeMode}
              view={(draft?.kind === "view" || draft?.kind === "frame") && draft.itemId === item.id ? draft.view ?? null : null}
              lowDpi={lowDpi}
              showSizes={showSizes}
              free={hasFreeLayout(area)}
              snapTargets={snapTargetsByArea[areaIndex]}
              standardGaps={standardGapsByArea[areaIndex]}
              lineTool={Boolean(props.straightenTool) && selectedItemId === item.id}
              altLabel={props.altLabels?.get(item.id)}
              handlers={handlers}
            />
          );
        })}

      {(draft?.kind === "frame" || draft?.kind === "group") && draft.guides?.length ? draft.guides.map((guide, index) => (
        <span
          key={`${guide.axis}-${index}`}
          className={`spread__snap spread__snap--${guide.axis}`}
          aria-hidden="true"
          style={guide.axis === "x"
            ? { left: pct((guide.at / size.width) * 100), top: pct((guide.from / size.height) * 100), height: pct(((guide.to - guide.from) / size.height) * 100) }
            : { top: pct((guide.at / size.height) * 100), left: pct((guide.from / size.width) * 100), width: pct(((guide.to - guide.from) / size.width) * 100) }}
        />
      )) : null}

      {interactive && !props.photosLocked && !cropMode && (props.pickedItemIds?.length ?? 0) > 1 ? (() => {
        const members = freeMembers(geometry, spread, props.pickedItemIds ?? []);
        if (members.length < 2) return null;
        const frame = unionRect(members.map((member) => member.rect));
        const corners: Array<{ sx: 1 | -1; sy: 1 | -1; x: number; y: number }> = [
          { sx: -1, sy: -1, x: frame.x, y: frame.y }, { sx: 1, sy: -1, x: frame.x + frame.w, y: frame.y },
          { sx: -1, sy: 1, x: frame.x, y: frame.y + frame.h }, { sx: 1, sy: 1, x: frame.x + frame.w, y: frame.y + frame.h },
        ];
        return (
          <div aria-hidden="true">
            <span className="spread__group" style={{ left: pct((frame.x / size.width) * 100), top: pct((frame.y / size.height) * 100), width: pct((frame.w / size.width) * 100), height: pct((frame.h / size.height) * 100) }} />
            {corners.map((corner) => (
              <span
                key={`${corner.sx}${corner.sy}`}
                className={`spread__group-handle spread__group-handle--${corner.sx === corner.sy ? "nwse" : "nesw"}`}
                style={{ left: pct((corner.x / size.width) * 100), top: pct((corner.y / size.height) * 100) }}
                title="Trascina per ingrandire o ridurre tutte le foto scelte (le proporzioni restano)"
                onPointerDown={(event) => startGroupScale(event, corner.sx, corner.sy)}
                onClick={(event) => event.stopPropagation()}
                onDoubleClick={(event) => event.stopPropagation()}
              />
            ))}
          </div>
        );
      })() : null}

      {(draft?.kind === "frame" || draft?.kind === "group") && draft.gaps?.length ? draft.gaps.map((gap, index) => (
        <span
          key={`gap-${gap.axis}-${index}`}
          className={`spread__gap spread__gap--${gap.axis}${gap.equal ? " is-equal" : ""}`}
          aria-hidden="true"
          style={gap.axis === "x"
            ? { left: pct((gap.from / size.width) * 100), top: pct((gap.at / size.height) * 100), width: pct(((gap.to - gap.from) / size.width) * 100) }
            : { top: pct((gap.from / size.height) * 100), left: pct((gap.at / size.width) * 100), height: pct(((gap.to - gap.from) / size.height) * 100) }}
        ><em>{(gap.mm / 10).toLocaleString("it-IT", { maximumFractionDigits: 1 })} cm</em></span>
      )) : null}

      {(draft?.kind === "frame" || draft?.kind === "group") && draft.copy ? (draft.kind === "frame" ? [draft.rect] : draft.rects.map((entry) => entry.rect)).map((rect, index) => (
        <span key={`copy-${index}`} className="spread__ghost" aria-hidden="true" style={{ left: pct((rect.x / size.width) * 100), top: pct((rect.y / size.height) * 100), width: pct((rect.w / size.width) * 100), height: pct((rect.h / size.height) * 100) }} />
      )) : null}

      <OverlayLayer sheet={sheet} spread={spread} media={media} interactive={interactive} handlers={props.design} />

      {interactive && selectedItemId && props.renderToolbar && draft?.kind !== "frame" && draft?.kind !== "group" ? (() => {
        const rect = geometry.flatMap((g) => g.cells).find((cell) => cell.itemId === selectedItemId)?.rect;
        const parts = rect ? props.renderToolbar(selectedItemId) : null;
        return rect && parts ? <FloatingToolbar key={selectedItemId} rect={rect} size={size} container={ref} parts={parts} away={draft !== null} /> : null;
      })() : null}

      {interactive && altOpen && props.alternatives?.get(altOpen) ? (() => {
        const entry = geometry.flatMap((g) => g.cells).find((cell) => cell.itemId === altOpen);
        const item = spread.areas.flatMap((area) => area.items).find((candidate) => candidate.id === altOpen);
        if (!entry || !item) return null;
        // Sotto la foto se resta spazio nello spread; altrimenti (foto alta fino al bordo) dentro la foto, appoggiata in basso sopra il segnalino: mai fuori dal foglio.
        const below = size.height - (entry.rect.y + entry.rect.h) >= size.height * 0.28;
        const style = {
          left: pct(Math.min(88, Math.max(12, ((entry.rect.x + entry.rect.w / 2) / size.width) * 100))),
          top: pct(((entry.rect.y + entry.rect.h) / size.height) * 100),
          transform: below ? "translate(-50%, 8px)" : "translate(-50%, calc(-100% - 36px))",
        };
        return <AlternativesStrip key={altOpen} alternatives={props.alternatives.get(altOpen)!} assets={assets} locked={Boolean(item.locked)} style={style} onPreview={previewAlternative} onPick={(assetId) => props.onChooseAlternative?.(altOpen, assetId)} onAdd={(assetIds) => props.onAddAlternatives?.(altOpen, assetIds)} onClose={closeAlternatives} />;
      })() : null}

      <div className="spread__fold" aria-hidden="true" />

      {/* Con le foto allineate («foto intera» o forme scelte) i separatori non si trascinano: le divisioni seguono le proporzioni delle foto. Né con il layout bloccato. */}
      {interactive ? spread.areas.map((area, areaIndex) => (needsShapeAlignment(area) || area.locked ? [] : geometry[areaIndex].dividers).map((divider) => (
        <DividerHandle key={`${area.id}-${divider.path}`} divider={divider} areaIndex={areaIndex} size={size} toMm={toMm} onDraft={props.onDraft} onCommit={props.onCommitRatio} onReset={props.onResetRatio} />
      ))) : null}

      {showGuides && interactive ? [0, 1].map((side) => (
        <div key={side} className="spread__safe" style={{ left: pct(((side * page + margin) / size.width) * 100), top: pct((margin / size.height) * 100), width: pct(((page - margin * 2) / size.width) * 100), height: pct(((size.height - margin * 2) / size.height) * 100) }} />
      )) : null}

      {/* Il centro di ogni pagina, sopra le foto: con «Guide» sempre, altrimenti mentre si trascina una foto (soprattutto nelle disposizioni libere, dove niente lo segna). */}
      {interactive && (showGuides || draft?.kind === "frame" || draft?.kind === "group") ? geometry.map((entry, areaIndex) => (
        <div key={`center-${spread.areas[areaIndex].id}`} aria-hidden="true">
          <span className="spread__center spread__center--x" style={{ left: pct(((entry.outer.x + entry.outer.w / 2) / size.width) * 100), top: pct((entry.outer.y / size.height) * 100), height: pct((entry.outer.h / size.height) * 100) }} />
          <span className="spread__center spread__center--y" style={{ top: pct(((entry.outer.y + entry.outer.h / 2) / size.height) * 100), left: pct((entry.outer.x / size.width) * 100), width: pct((entry.outer.w / size.width) * 100) }} />
        </div>
      )) : null}

      {interactive ? spread.areas.map((area, areaIndex) => (area.locked ? (
        <span key={`lock-${area.id}`} className="spread__locked" title="Layout bloccato: le foto restano ferme e Mescola e Auto Build non lo toccano (puoi sostituirle o scambiarle)" style={{ left: pct((geometry[areaIndex].outer.x / size.width) * 100), top: pct((geometry[areaIndex].outer.y / size.height) * 100) }}>
          <Icon name="lock" size={12} /> Layout bloccato
        </span>
      ) : null)) : null}

      {interactive && spread.areas.length > 1 ? (() => {
        const outer = geometry[Math.min(activeArea, spread.areas.length - 1)].outer;
        return <div className="spread__active" style={{ left: pct((outer.x / size.width) * 100), top: pct((outer.y / size.height) * 100), width: pct((outer.w / size.width) * 100), height: pct((outer.h / size.height) * 100) }} />;
      })() : null}

      {interactive && props.insertMarker ? (
        <div className="spread__insert" style={{ left: pct(props.insertMarker.x * 100), top: pct(props.insertMarker.y * 100) }} aria-hidden="true">
          <span>+ {props.insertMarker.label}</span>
        </div>
      ) : null}

      {marquee ? <div className="spread__marquee" aria-hidden="true" style={{ left: pct((marquee.x / size.width) * 100), top: pct((marquee.y / size.height) * 100), width: pct((marquee.w / size.width) * 100), height: pct((marquee.h / size.height) * 100) }} /> : null}

      {hint ? <div className={`spread__hint spread__hint--${hint.target.zone}`} style={{ left: pct((hint.rect.x / size.width) * 100), top: pct((hint.rect.y / size.height) * 100), width: pct((hint.rect.w / size.width) * 100), height: pct((hint.rect.h / size.height) * 100) }}>{(() => { const words = describeDrop(hint.target, hint.kind ?? "assets").hint; return words ? <em className="spread__hint-label">{words}</em> : null; })()}</div> : null}
    </div>
  );
}

export const SpreadView = memo(SpreadViewInner);
