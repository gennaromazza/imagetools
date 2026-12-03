import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { AlbumAssetV2, AlbumProjectV2, AlbumSpread, AlbumSplitMode, AreaAlign, AreaStyle, AreaTemplate } from "@photo-tools/shared-types";
import type { DropTarget } from "../engine/drop";
import { spreadSizeMm, type Rect } from "../engine/geometry";
import { hasDesktop } from "../desktop/api";
import { isFavoriteLayout } from "../model/areas";
import { BACKGROUND_SWATCHES, STYLE_LIMITS } from "../model/defaults";
import { accumulateWheel, clampAngle, itemBorderColor, placeItem, wheelNotches, type ItemView } from "../model/placement";
import { itemAspect } from "../model/project";
import { ShapePicker } from "./ShapePicker";
import { isScopeLocked, type LockScope } from "../model/layoutLock";
import { textInsertionPoint } from "../model/design";
import { getSnapEnabled, setSnapEnabled, subscribeSnap } from "../model/snapSettings";
import { areaGeometryFor, hasFreeLayout, placementStyle } from "../model/project";
import { AreaStrip } from "./AreaStrip";
import { DesignPanel, type DesignActions, type DesignTab } from "./DesignPanel";
import type { DesignHandlers } from "./DesignLayers";
import { Icon } from "./icons";
import { useNewFeature } from "../hooks/useNewFeature";
import { LayoutBrowser } from "./LayoutBrowser";
import { SpreadView, type Draft, type ToolbarParts } from "./SpreadView";
import { AlternativesPicker } from "./AlternativesPicker";
import { ColorEditor, type ColorEditorActions } from "./ColorEditor";
import { isNeutralAdjust } from "../model/colorAdjust";
import { AlignBar } from "./AlignBar";
import { movableFrames } from "../model/freeGroup";
import type { AlignMode, Boxed } from "../engine/arrange";
import type { CellAlternatives } from "../model/similar";
import { ColorDots, ContextMenu, IconButton, NumberField, Popover, Stars, type MenuItem } from "./ui";

export interface StageActions {
  activateArea: (areaIndex: number) => void;
  selectItem: (itemId: string | null, areaIndex: number) => void;
  toggleCrop: (itemId: string) => void;
  dropAssets: (target: DropTarget, assetIds: string[]) => void;
  dropItem: (target: DropTarget, itemId: string) => void;
  setDraft: (draft: Draft | null) => void;
  commitRatio: (areaIndex: number, path: string, ratio: number) => void;
  resetRatio: (areaIndex: number, path: string) => void;
  commitView: (itemId: string, view: Partial<ItemView>) => void;
  style: (areaIndex: number, changes: Partial<AreaStyle>, coalesceKey?: string, relayout?: boolean) => void;
  align: (areaIndex: number, align: AreaAlign) => void;
  split: (mode: AlbumSplitMode) => void;
  link: () => void;
  swapAreas: () => void;
  shuffleArea: (areaIndex: number) => void;
  shuffleSpread: () => void;
  lockArea: (areaIndex: number, locked: boolean) => void;
  lockSpread: (scope: LockScope, locked: boolean) => void;
  freeArea: (areaIndex: number) => void;
  restoreArea: (areaIndex: number) => void;
  toggleFavorite: (areaIndex: number) => void;
  openLayouts: (open: boolean) => void;
  applyLayout: (areaIndex: number, candidateIndex: number) => void;
  applyFavorite: (areaIndex: number, favoriteId: string) => void;
  removeFavorite: (favoriteId: string) => void;
  applyStyle: (areaIndex: number, scope: "spread" | "album") => void;
  deleteSpread: () => void;
  duplicateSpread: () => void;
  clearSpread: () => void;
  mirror: (areaIndex: number) => void;
  editItem: (itemId: string) => void;
  /** Maiusc+clic: aggiunge o toglie una foto dalla selezione multipla dello spread. */
  togglePick: (itemId: string, areaIndex: number) => void;
  /** Selezione a rettangolo: queste foto formano la selezione multipla (una sola = foto selezionata, nessuna = niente). */
  pickItems: (itemIds: string[], areaIndex: number) => void;
  /** Più foto libere spostate insieme: ogni cornice nel suo rettangolo (mm nello spread). */
  commitFrames: (frames: Boxed[], options?: { copy?: boolean }) => void;
  /** Ctrl/⌘ + A: sceglie tutte le foto libere dello spread. */
  pickAll: () => void;
  togglePickMode: () => void;
  toggleMarqueeMode: () => void;
  marqueeDone: () => void;
  alignGroup: (mode: AlignMode) => void;
  distributeGroup: (axis: "x" | "y") => void;
  /** Apre nell'editor esterno (Photoshop o altro) le foto indicate, in un'unica richiesta. */
  editItems: (itemIds: string[]) => void;
  removeItem: (itemId: string) => void;
  lockItem: (itemId: string) => void;
  setItemBorder: (itemId: string, change: { cm?: number | null; color?: string | null }) => void;
  viewItem: (itemId: string) => void;
  /** Ritocco colore della foto (luminosità, contrasto, saturazione, temperatura, tinta), abbinamento ai colori dello spread e scrittura sul file. */
  color: ColorEditorActions;
  revealItem: (itemId: string) => void;
  copyItemName: (itemId: string) => void;
  locateInLibrary: (itemId: string) => void;
  setCover: (itemId: string) => void;
  resetItemView: (itemId: string) => void;
  replaceWithSelection: (itemId: string) => void;
  rate: (assetId: string, rating: number) => void;
  /** Segna o toglie «Per i social» a una foto: il carosello la userà per prima. */
  toggleSocial: (assetId: string) => void;
  goTo: (index: number) => void;
  setZoom: (zoom: number) => void;
  toggleGuides: () => void;
  toggleSizes: () => void;
  addSpreadAfter: () => void;
  alignPhotos: (scope: "spread" | "album") => void;
  newTemplate: (areaIndex: number) => void;
  editTemplate: (templateId: string, asCopy?: boolean) => void;
  deleteTemplate: (templateId: string) => void;
  saveAsTemplate: (areaIndex: number) => void;
  commitFrame: (itemId: string, frame: { x: number; y: number; w: number; h: number }) => void;
  /** Maniglie del ritaglio: su una pagina libera la cornice va in `rect` (mm nello spread) e la foto resta ferma; su una automatica `rect` diventa il formato della foto e le altre si adattano. */
  commitFrameCrop: (itemId: string, rect: Rect, axis?: "height" | "width") => void;
  orderFrame: (itemId: string, where: "front" | "back") => void;
  rotateFrame: (itemId: string, deltaDeg: number) => void;
  /** Foto libera trascinata sull'altra pagina libera: passa lì restando dove è stata lasciata (mm nello spread). */
  moveFrameAcross: (itemId: string, areaIndex: number, rect: Rect) => void;
  /** Sposta la foto nell'altra pagina dello spread (menu della foto). */
  moveToPage: (itemId: string, areaIndex: number) => void;
  /** Ruota la foto (in tutto l'album) di un quarto di giro: 1 = orario, -1 = antiorario. */
  rotatePhoto: (itemId: string, quarter: 1 | -1) => void;
  /** Accende o spegne lo strumento «linea»: si traccia una linea lungo l'orizzonte e la foto si raddrizza. */
  toggleLineTool: () => void;
  finishLineTool: () => void;  fillSpread: () => void;
  toggleDone: () => void;
  /** Tasto A / Maiusc+A: la variante simile successiva o precedente nella cella. */
  cycleAlternative: (itemId: string, step: 1 | -1) => void;
  /** Mette nella cella una variante simile scelta guardandola. */
  chooseAlternative: (itemId: string, assetId: string) => void;
  addAlternatives: (itemId: string, assetIds: string[]) => void;
}

export interface StageProps {
  project: AlbumProjectV2;
  spread: AlbumSpread;
  spreadIndex: number;
  assets: ReadonlyMap<string, AlbumAssetV2>;
  activeArea: number;
  selectedItemId: string | null;
  highlightItemId: string | null;
  /** Foto aggiunte alla selezione con Maiusc+clic (la foto selezionata ne fa sempre parte). */
  pickedItemIds: readonly string[];
  cropMode: boolean;
  pickMode: boolean;
  marqueeMode: boolean;
  /** Lo strumento «linea» del raddrizzamento è acceso. */
  lineTool: boolean;
  draft: Draft | null;
  zoom: number;
  guides: boolean;
  sizes: boolean;
  layoutsOpen: boolean;
  templates: readonly AreaTemplate[];
  /** Varianti simili delle foto di questo spread, per id dell'elemento. */
  alternatives: ReadonlyMap<string, CellAlternatives>;
  actions: StageActions;
  design: {
    open: boolean;
    tab: DesignTab;
    focusSignal: number;
    selectedOverlayId: string | null;
    extraOverlayIds: readonly string[];
    actions: DesignActions;
    handlers: DesignHandlers;
    onToggle: () => void;
    onTab: (tab: DesignTab) => void;
    /** Riquadro «Data dell'evento» mostrato in cima alla scheda Testo. */
    dateBox?: ReactNode;
  };
}

function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

function formatTime(ms: number | undefined): string | null {
  return typeof ms === "number" && Number.isFinite(ms) ? new Date(ms).toLocaleString("it-IT", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : null;
}

/** Zona di lavoro: spread grande al centro, una striscia di controlli per ogni pagina, barra inferiore con sfondo, navigazione e vista. */
/** Campo dell'angolo di raddrizzamento: si scrive il valore (virgola o punto), con le frecce ↑↓ si cambia di 0,1° (1° con Maiusc). */
/**
 * Zona del raddrizzamento: la rotella del mouse, con il puntatore sul cursore, sul numero o sull'etichetta, cambia l'angolo
 * (0,1° a scatto, 1° con Maiusc) senza dover scrivere i numeri. Ascoltatore non passivo per bloccare lo scorrimento.
 */
function WheelAngle({ value, onChange, children }: { value: number; onChange: (angle: number) => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const live = useRef({ value, onChange });
  live.current = { value, onChange };
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      const delta = event.deltaY || event.deltaX;
      if (!delta) return;
      event.preventDefault();
      const angle = Number(clampAngle(live.current.value + (delta < 0 ? -1 : 1) * (event.shiftKey ? 1 : 0.1) * wheelNotches(delta)).toFixed(2));
      live.current.value = angle; // gli scatti veloci si sommano anche prima del ridisegno
      live.current.onChange(angle);
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, []);
  return <div ref={ref} className="straighten" role="group" aria-label="Raddrizza la foto">{children}</div>;
}

function AngleField({ value, onChange }: { value: number; onChange: (angle: number) => void }) {
  const format = (angle: number) => angle.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  const [text, setText] = useState(() => format(value));
  const editing = useRef(false);
  useEffect(() => { if (!editing.current) setText(format(value)); }, [value]);
  const commit = () => {
    const parsed = Number(text.trim().replace(",", "."));
    if (text.trim() !== "" && Number.isFinite(parsed)) onChange(parsed);
    else setText(format(value));
  };
  return (
    <span className="straighten__field">
      <input spellCheck={false}
        className="straighten__num"
        inputMode="decimal"
        aria-label="Angolo di raddrizzamento in gradi"
        title="Angolo in gradi: scrivilo oppure usa ↑ e ↓ (Maiusc = 1°)"
        value={text}
        onFocus={(event) => { editing.current = true; event.currentTarget.select(); }}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => { editing.current = false; commit(); }}
        onKeyDown={(event) => {
          if (event.key === "Enter") { event.preventDefault(); commit(); event.currentTarget.blur(); }
          else if (event.key === "Escape") { event.stopPropagation(); setText(format(value)); event.currentTarget.blur(); }
          else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            const step = (event.shiftKey ? 1 : 0.1) * (event.key === "ArrowUp" ? 1 : -1);
            onChange(Number((value + step).toFixed(2)));
          }
        }}
      />
      <span aria-hidden="true">°</span>
    </span>
  );
}

export function Stage({ project, spread, spreadIndex, assets, activeArea, selectedItemId, highlightItemId, pickedItemIds, cropMode, pickMode, marqueeMode, lineTool, draft, zoom, guides, sizes, layoutsOpen, templates, alternatives, actions, design }: StageProps) {
  const [centerRef, centerSize] = useElementSize<HTMLDivElement>();
  // Segnalino «2/3» sulle celle che hanno varianti simili.
  const altLabels = useMemo(() => new Map([...alternatives].map(([itemId, entry]) => [itemId, entry.ids.length === 2 ? "1 simile" : `${entry.ids.length - 1} simili`])), [alternatives]);
  const [infoFor, setInfoFor] = useState<string | null>(null);
  const [applyOpen, setApplyOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const snapOn = useSyncExternalStore(subscribeSnap, getSnapEnabled);
  const [lockOpen, setLockOpen] = useState(false);
  const desktop = hasDesktop();
  const [photoMenu, setPhotoMenu] = useState<{ x: number; y: number; itemId: string } | null>(null);

  const sheet = project.settings.sheet;
  const size = spreadSizeMm(sheet);
  const ratio = size.width / size.height;
  const fit = Math.max(0, Math.min(centerSize.width - 24, (centerSize.height - 20) * ratio));
  const width = fit * zoom;
  const area = spread.areas[Math.min(activeArea, spread.areas.length - 1)];
  const areaIndex = Math.min(activeArea, spread.areas.length - 1);
  const favorite = isFavoriteLayout(project, area);
  const count = project.spreads.length;
  const two = spread.areas.length > 1;

  // Touchpad e rotella sul foglio (fuori dal ritaglio, dove la rotella è della foto):
  //  · pinch (rotella + Ctrl) o Ctrl + rotella: ingrandisce il foglio invece di ingrandire tutta l'interfaccia;
  //  · Maiusc + due dita su/giù: cambia lo spazio tra le foto; Maiusc + Alt: il margine della pagina attiva;
  //  · doppio clic o doppio tocco sullo sfondo: il foglio torna a «Adatta alla finestra».
  const zoomNow = useRef(zoom);
  zoomNow.current = zoom;
  const live = useRef({ cropMode, style: area.style, areaIndex });
  live.current = { cropMode, style: area.style, areaIndex };
  const wheelRest = useRef(0);
  useEffect(() => {
    const element = centerRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      if (event.defaultPrevented) return;
      const state = live.current;
      if (event.ctrlKey || event.metaKey) {
        if (state.cropMode && (event.target as HTMLElement | null)?.closest?.(".cell--selected")) return;
        event.preventDefault();
        const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
        const next = Math.min(3, Math.max(0.4, zoomNow.current * Math.exp(-delta * 0.01)));
        zoomNow.current = next;
        actions.setZoom(Number(next.toFixed(2)));
        return;
      }
      if (!event.shiftKey || state.cropMode) return;
      event.preventDefault();
      const which = event.altKey ? ("paddingCm" as const) : ("gapCm" as const);
      const gathered = accumulateWheel(wheelRest.current, event.deltaY || event.deltaX, event.deltaMode);
      wheelRest.current = gathered.rest;
      if (gathered.steps === 0) return;
      const limits = STYLE_LIMITS[which];
      const value = Math.min(limits.max, Math.max(limits.min, Number((state.style[which] + gathered.steps * limits.step).toFixed(3))));
      if (value !== state.style[which]) actions.style(state.areaIndex, { [which]: value }, which === "gapCm" ? "gap" : "padding");
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [centerRef, actions]);

  // Chiude i pannelli quando si cambia spread.
  useEffect(() => { setInfoFor(null); setApplyOpen(false); setSettingsOpen(false); setLockOpen(false); setPhotoMenu(null); setBorderFor(null); setSliderFor(null); setColorFor(null); }, [spread.id]);

  const newShape = useNewFeature("forma-foto");
  const newBorder = useNewFeature("bordo-foto");
  const newColor = useNewFeature("ritocco-colore");
  const newLook = useNewFeature("look-lut");
  const [colorFor, setColorFor] = useState<string | null>(null);
  const [borderFor, setBorderFor] = useState<string | null>(null);
  const [sliderFor, setSliderFor] = useState<string | null>(null);
  const toolbar = useCallback((itemId: string): ToolbarParts | null => {
    const found = spread.areas.flatMap((candidate, index) => candidate.items.map((item) => ({ item, area: candidate, index }))).find((entry) => entry.item.id === itemId);
    if (!found) return null;
    const asset = assets.get(found.item.assetId);
    const geometry = areaGeometryFor(sheet, spread, found.index);
    const cell = geometry.cells.find((candidate) => candidate.itemId === itemId);
    const placement = cell ? placeItem(cell.rect, found.item, asset, placementStyle(found.area, cell), null, cell.anchor) : null;
    const canCrop = !found.item.locked;
    const captured = formatTime(asset?.captureTimeMs);
    // Quattro lati: sopra l'inquadratura, a sinistra rotazione e bordo, a destra guarda/modifica/info, sotto raddrizza (in ritaglio), blocco e cestino.
    const top = (
      <>
        <IconButton icon="crop" label={canCrop ? "Ritaglia e sposta nello slot (Invio)" : found.item.locked ? "Foto bloccata" : "Per ritagliare passa a «Riempi lo spazio»"} active={cropMode} disabled={!canCrop} onClick={() => actions.toggleCrop(itemId)} size={16} />
        {canCrop ? (
          <ShapePicker
            shape={found.item.shape}
            originalAspect={itemAspect(asset)}
            isNew={newShape.isNew}
            onSeen={newShape.markSeen}
            onPick={(shape) => actions.commitView(itemId, { shape })}
          />
        ) : null}
        {alternatives.get(itemId) ? (
          <AlternativesPicker alternatives={alternatives.get(itemId)!} assets={assets} locked={Boolean(found.item.locked)} onStep={(step) => actions.cycleAlternative(itemId, step)} onPick={(assetId) => actions.chooseAlternative(itemId, assetId)} />
        ) : null}
      </>
    );
    // Rotazione e livello delle foto libere cambiano la disposizione: con il layout bloccato (lucchetto) non ci sono.
    const movable = hasFreeLayout(found.area) && !found.area.locked;
    const left = canCrop || movable ? (
      <>
        {canCrop ? (
          <>
            <IconButton icon="rotateLeft" label="Ruota la foto di 90° a sinistra (in tutto l'album)" onClick={() => actions.rotatePhoto(itemId, -1)} size={16} />
            <IconButton icon="rotateRight" label="Ruota la foto di 90° a destra (in tutto l'album)" onClick={() => actions.rotatePhoto(itemId, 1)} size={16} />
          </>
        ) : null}
        {movable ? (
          <>
            <button type="button" className="icon-btn" title="Ruota a sinistra di 5°" aria-label="Ruota a sinistra" onClick={() => actions.rotateFrame(itemId, -5)}>↺</button>
            <button type="button" className="icon-btn" title="Ruota a destra di 5°" aria-label="Ruota a destra" onClick={() => actions.rotateFrame(itemId, 5)}>↻</button>
            <IconButton icon="chevronUp" label="Porta davanti alle altre" onClick={() => actions.orderFrame(itemId, "front")} size={16} />
            <IconButton icon="chevronDown" label="Porta dietro le altre" onClick={() => actions.orderFrame(itemId, "back")} size={16} />
          </>
        ) : null}
        {canCrop ? (
          <div className="anchor">
            <IconButton icon="frame" label={newBorder.isNew ? "Bordo di questa foto (spessore e colore) — novità" : "Bordo di questa foto (spessore e colore)"} active={found.item.borderCm !== undefined || found.item.borderColor !== undefined || borderFor === itemId} onClick={() => { newBorder.markSeen(); setBorderFor(borderFor === itemId ? null : itemId); }} size={16} />
            {newBorder.isNew ? <span className="new-dot" aria-hidden="true" /> : null}
            <Popover open={borderFor === itemId} onClose={() => setBorderFor(null)} side="top" className="popover--info">
              <div className="straighten" style={{ gap: 8 }}>
                <NumberField label="cm" value={found.item.borderCm ?? found.area.style.borderCm} {...STYLE_LIMITS.borderCm} onChange={(value) => actions.setItemBorder(itemId, { cm: value })} title="Spessore del bordo di questa foto (cm)" />
                <ColorDots value={itemBorderColor(found.item, found.area.style)} swatches={["#000000", "#ffffff"]} onChange={(color) => actions.setItemBorder(itemId, { color })} label="Colore del bordo di questa foto" />
                <button type="button" className="icon-btn" title="La foto torna a seguire il bordo dell'area" disabled={found.item.borderCm === undefined && found.item.borderColor === undefined} onClick={() => actions.setItemBorder(itemId, { cm: null, color: null })}>Come l'area</button>
              </div>
            </Popover>
          </div>
        ) : null}
      </>
    ) : null;
    const right = (
      <>
        <IconButton icon="eye" label="Guarda in grande (Spazio)" onClick={() => actions.viewItem(itemId)} size={16} />
        {asset ? (
          <div className="anchor">
            <IconButton icon="colorAdjust" label={newColor.isNew || newLook.isNew ? "Ritocco colore: look da LUT, luminosità, contrasto, saturazione e abbinamento allo spread — novità" : "Ritocco colore: look da LUT, luminosità, contrasto, saturazione e abbinamento allo spread"} active={colorFor === itemId || !isNeutralAdjust(asset.colorAdjust) || Boolean(asset.colorLook)} onClick={() => { newColor.markSeen(); newLook.markSeen(); setColorFor(colorFor === itemId ? null : itemId); }} size={16} />
            {newColor.isNew || newLook.isNew ? <span className="new-dot" aria-hidden="true" /> : null}
            <Popover open={colorFor === itemId} onClose={() => setColorFor(null)} side="top" className="popover--color">
              <ColorEditor asset={asset} photosInSpread={new Set(spread.areas.flatMap((candidate) => candidate.items.map((item) => item.assetId))).size} canWriteFile={desktop && Boolean(asset.absolutePath) && /\.jpe?g$/i.test(asset.absolutePath ?? "")} actions={actions.color} />
            </Popover>
          </div>
        ) : null}
        {desktop && asset?.absolutePath ? <IconButton icon="pencil" label="Modifica nell'editor (Photoshop)" onClick={() => actions.editItem(itemId)} size={16} /> : null}
        <div className="anchor">
          <IconButton icon="info" label="Informazioni sulla foto" active={infoFor === itemId} onClick={() => setInfoFor(infoFor === itemId ? null : itemId)} size={16} />
          <Popover open={infoFor === itemId} onClose={() => setInfoFor(null)} side="top" className="popover--info">
            <dl className="info">
              <div><dt>File</dt><dd>{asset?.fileName ?? "—"}</dd></div>
              <div><dt>Misure</dt><dd>{asset ? `${asset.width} × ${asset.height} px` : "—"}</dd></div>
              <div><dt>Risoluzione</dt><dd>{placement && Number.isFinite(placement.dpi) ? `${Math.round(placement.dpi)} dpi effettivi${placement.dpi < 150 ? " (bassa)" : ""}` : "—"}</dd></div>
              {captured ? <div><dt>Scatto</dt><dd>{captured}</dd></div> : null}
              {asset?.absolutePath ? <div><dt>Percorso</dt><dd className="info__path">{asset.absolutePath}</dd></div> : null}
              <div><dt>Stelle</dt><dd>{asset ? <Stars value={asset.rating} size={14} onChange={(rating) => actions.rate(asset.id, rating)} /> : "—"}</dd></div>
            </dl>
          </Popover>
        </div>
      </>
    );
    const straighten = cropMode && canCrop ? (
      <>
        {cropMode && canCrop ? (
          <WheelAngle value={found.item.angle ?? 0} onChange={(angle) => actions.commitView(itemId, { angle })}>
            <IconButton icon="level" label="Raddrizza con una linea: trascina lungo l'orizzonte o lungo un lato che deve essere verticale" active={lineTool} onClick={actions.toggleLineTool} size={16} />
            <AngleField value={found.item.angle ?? 0} onChange={(angle) => actions.commitView(itemId, { angle })} />
            <button type="button" className="icon-btn" title="Azzera il raddrizzamento" aria-label="Azzera il raddrizzamento" disabled={!found.item.angle} onClick={() => actions.commitView(itemId, { angle: 0 })}>0°</button>
            {/* Il cursore largo non sta più nella barra: si apre solo se serve, e la rotella sulla foto o le frecce nel numero bastano per i ritocchi fini. */}
            <div className="anchor">
              <IconButton icon="sliders" label="Cursore dell'angolo" active={sliderFor === itemId} onClick={() => setSliderFor(sliderFor === itemId ? null : itemId)} size={16} />
              <Popover open={sliderFor === itemId} onClose={() => setSliderFor(null)} side="top" className="popover--info">
                <WheelAngle value={found.item.angle ?? 0} onChange={(angle) => actions.commitView(itemId, { angle })}>
                  <input type="range" style={{ width: 180 }} min={-45} max={45} step={0.1} value={found.item.angle ?? 0} aria-label="Raddrizza la foto" title="Rotella del mouse qui sopra: 0,1° a scatto (Maiusc: 1°). Doppio clic: azzera" onChange={(event) => actions.commitView(itemId, { angle: Number(event.target.value) })} onDoubleClick={() => actions.commitView(itemId, { angle: 0 })} />
                </WheelAngle>
              </Popover>
            </div>
          </WheelAngle>
        ) : null}
      </>
    ) : null;
    const bottom = (
      <>
        <IconButton icon={found.item.locked ? "lock" : "unlock"} label={found.item.locked ? "Sblocca la foto (L)" : "Blocca la foto (L)"} active={found.item.locked} onClick={() => actions.lockItem(itemId)} size={16} />
        <IconButton icon="trash" label="Togli dallo spread (Canc)" danger onClick={() => actions.removeItem(itemId)} size={16} />
      </>
    );
    // Il comando più usato sta nella capsula sempre visibile sulla foto, accanto al «⋯».
    const quick = (
      <>
        <IconButton icon="crop" label={canCrop ? "Ritaglia e sposta nello slot (Invio)" : "Foto bloccata"} active={cropMode} disabled={!canCrop} onClick={() => actions.toggleCrop(itemId)} size={18} />      </>
    );
    return { top, left, right, bottom, straighten, quick };
  }, [actions, alternatives, assets, borderFor, colorFor, newColor.isNew, newColor.markSeen, sliderFor, cropMode, desktop, infoFor, lineTool, newBorder.isNew, newBorder.markSeen, newShape.isNew, newShape.markSeen, sheet, spread]);

  /** Voci del tasto destro su una foto dello spread. */
  const photoMenuItems = (itemId: string): MenuItem[] => {
    const found = spread.areas.flatMap((candidate, index) => candidate.items.map((item) => ({ item, area: candidate, index }))).find((entry) => entry.item.id === itemId);
    if (!found) return [];
    const asset = assets.get(found.item.assetId);
    const hasFile = desktop && Boolean(asset?.absolutePath);
    const canCrop = !found.item.locked;
    const free = hasFreeLayout(found.area) && !found.area.locked;
    // Sposta nell'altra pagina: con due pagine, foto e pagina di partenza non bloccate.
    const otherPage = spread.areas.length === 2 ? 1 - found.index : -1;
    const spreadItemIds = spread.areas.flatMap((candidate) => candidate.items.map((item) => item.id));
    const multi = pickedItemIds.length > 1 && pickedItemIds.includes(itemId) ? pickedItemIds : null;
    return [
      { label: "Guarda in grande", icon: "eye", hint: "Spazio", onClick: () => actions.viewItem(itemId) },
      { label: "Trova nella libreria", icon: "search", onClick: () => actions.locateInLibrary(itemId) },
      { label: project.coverAssetId === found.item.assetId ? "È la copertina del progetto" : "Imposta come copertina", icon: "book", disabled: project.coverAssetId === found.item.assetId, onClick: () => actions.setCover(itemId) },
      { separator: true, label: "-" },
      { label: cropMode && selectedItemId === itemId ? "Chiudi il ritaglio" : "Ritaglia e sposta nello slot", icon: "crop", hint: "Invio", disabled: !canCrop, onClick: () => actions.toggleCrop(itemId) },
      { label: "Ripristina ritaglio, zoom e forma", icon: "undo", hint: "0", disabled: found.item.locked, onClick: () => actions.resetItemView(itemId) },
      { label: "Ruota a sinistra di 90°", icon: "rotateLeft", disabled: found.item.locked, onClick: () => actions.rotatePhoto(itemId, -1) },
      { label: "Ruota a destra di 90°", icon: "rotateRight", disabled: found.item.locked, onClick: () => actions.rotatePhoto(itemId, 1) },
      { label: "Sostituisci con la foto scelta in libreria", icon: "image", disabled: found.item.locked, onClick: () => actions.replaceWithSelection(itemId) },
      ...(alternatives.get(itemId) ? [{
        label: "Varianti simili", icon: "layouts" as const, hint: "A", disabled: found.item.locked,
        children: alternatives.get(itemId)!.ids.map((id) => ({ label: `${assets.get(id)?.fileName.replace(/\.[^.]+$/, "") ?? id}${id === found.item.assetId ? " (questa)" : ""}`, disabled: id === found.item.assetId, onClick: () => actions.chooseAlternative(itemId, id) })),
      }] : []),
      ...(free ? [
        { label: "Porta davanti alle altre", icon: "chevronUp" as const, onClick: () => actions.orderFrame(itemId, "front") },
        { label: "Porta dietro le altre", icon: "chevronDown" as const, onClick: () => actions.orderFrame(itemId, "back") },
      ] : []),
      ...(otherPage >= 0 ? [
        { label: otherPage === 1 ? "Sposta nella pagina destra" : "Sposta nella pagina sinistra", icon: "swap" as const, disabled: found.item.locked, onClick: () => actions.moveToPage(itemId, otherPage) },
      ] : []),
      { separator: true, label: "-" },
      multi
        ? { label: `Modifica ${multi.length} foto nell'editor`, icon: "pencil", disabled: !desktop, onClick: () => actions.editItems([...multi]) }
        : { label: "Modifica nell'editor", icon: "pencil", disabled: !hasFile, onClick: () => actions.editItem(itemId) },
      { label: "Modifica tutte le foto dello spread nell'editor", icon: "pencil", disabled: !desktop || spreadItemIds.length < 2, onClick: () => actions.editItems(spreadItemIds) },
      { label: "Apri la cartella del file", icon: "folder", disabled: !hasFile, onClick: () => actions.revealItem(itemId) },
      { label: "Copia il nome del file", icon: "copy", onClick: () => actions.copyItemName(itemId) },
      { label: "Valuta", icon: "star", disabled: !asset, children: [0, 1, 2, 3, 4, 5].map((rating) => ({ label: rating === 0 ? "Nessuna stella" : "★".repeat(rating), onClick: () => asset && actions.rate(asset.id, rating) })) },
      { label: asset?.albumTags?.includes("social") ? "Togli da «Per i social»" : "Segna «Per i social»", icon: "image", hint: "I", disabled: !asset, onClick: () => asset && actions.toggleSocial(asset.id) },
      { separator: true, label: "-" },
      { label: found.item.locked ? "Sblocca la foto" : "Blocca la foto", icon: found.item.locked ? "unlock" : "lock", hint: "L", onClick: () => actions.lockItem(itemId) },
      { label: "Togli dallo spread", icon: "trash", danger: true, hint: "Canc", onClick: () => actions.removeItem(itemId) },
    ];
  };

  const spreadActions = (
    <div className="stage__tools" role="toolbar" aria-label="Azioni sullo spread">
      <button type="button" className="bar-btn" title="Riempi le pagine vuote con le prossime foto non usate (F)" aria-label="Riempi lo spread con le prossime foto" onClick={actions.fillSpread} disabled={!spread.areas.some((candidate) => candidate.items.length === 0)}><Icon name="wand" size={18} /></button>
      <button type="button" className="bar-btn bar-btn--gold" title="Cambia disposizione a tutto lo spread" aria-label="Cambia disposizione a tutto lo spread" onClick={actions.shuffleSpread} disabled={spread.areas.every((candidate) => candidate.items.length === 0)}><Icon name="shuffle" size={18} /></button>
      <button type="button" className={`bar-btn${layoutsOpen ? " is-active" : ""}`} title="Tutti i layout possibili per questa pagina (B)" aria-label="Mostra tutti i layout" aria-pressed={layoutsOpen} onClick={() => actions.openLayouts(!layoutsOpen)}><Icon name="layouts" size={18} /></button>
      <button type="button" className={`bar-btn${favorite ? " is-active" : ""}`} title={hasFreeLayout(area) ? "Una disposizione libera si salva come template: Tutti i layout (B) → «Salva questa»" : favorite ? "Questo layout è nei preferiti" : "Salva questo layout nei preferiti"} aria-label="Salva il layout nei preferiti" aria-pressed={favorite} disabled={area.items.length === 0 || hasFreeLayout(area)} onClick={() => actions.toggleFavorite(areaIndex)}><Icon name="heart" size={18} style={{ fill: favorite ? "currentColor" : "none" }} /></button>
      <div className="anchor">
        <button type="button" className={`bar-btn${applyOpen ? " is-active" : ""}`} title="Applica questo stile a più pagine" aria-label="Applica lo stile a più pagine" onClick={() => setApplyOpen(!applyOpen)}><Icon name="applyAll" size={18} /></button>
        <Popover open={applyOpen} onClose={() => setApplyOpen(false)} side="top" className="popover--wide">
          <p className="popover__title">Copia lo stile di questa pagina</p>
          <button type="button" className="popover__row" onClick={() => { actions.applyStyle(areaIndex, "spread"); setApplyOpen(false); }}>Sull'intero spread</button>
          <button type="button" className="popover__row" onClick={() => { actions.applyStyle(areaIndex, "album"); setApplyOpen(false); }}>Su tutto l'album ({count} spread)</button>
          <p className="popover__hint">Spazio, margine, bordo, sfondo, modo e allineamento.</p>
        </Popover>
      </div>
      <div className="anchor">
        <button type="button" className={`bar-btn${lockOpen || spread.areas.some((candidate) => candidate.locked) ? " is-active" : ""}`} title="Blocca o sblocca il layout: pagina sinistra, pagina destra o tutto il foglio" aria-label="Layout bloccato o sbloccato" onClick={() => setLockOpen(!lockOpen)}><Icon name={spread.areas.every((candidate) => candidate.locked) ? "lock" : "unlock"} size={18} /></button>
        <Popover open={lockOpen} onClose={() => setLockOpen(false)} side="top" className="popover--wide">
          <p className="popover__title">Layout dello spread</p>
          {(two ? (["left", "right", "all"] as const) : (["all"] as const)).map((scope) => {
            const closed = isScopeLocked(spread, scope);
            const name = scope === "left" ? "della pagina sinistra" : scope === "right" ? "della pagina destra" : two ? "di tutto il foglio" : "della pagina";
            return <button key={scope} type="button" className="popover__row" onClick={() => { actions.lockSpread(scope, !closed); setLockOpen(false); }}><Icon name={closed ? "unlock" : "lock"} size={15} /> {closed ? "Sblocca" : "Blocca"} il layout {name}</button>;
          })}
          <p className="popover__hint">Un layout bloccato non cambia con Mescola, con i layout proposti né con Auto Build.</p>
        </Popover>
      </div>
      <div className="anchor">
        <button type="button" className={`bar-btn${settingsOpen ? " is-active" : ""}`} title="Altre azioni sullo spread" aria-label="Altre azioni sullo spread" onClick={() => setSettingsOpen(!settingsOpen)}><Icon name="sliders" size={18} /></button>
        <Popover open={settingsOpen} onClose={() => setSettingsOpen(false)} side="top" className="popover--wide">
          <button type="button" className="popover__row" onClick={() => { actions.alignPhotos("spread"); setSettingsOpen(false); }}><Icon name="alignCenter" size={15} /> Allinea le foto di questo spread</button>
          <button type="button" className="popover__row" onClick={() => { actions.alignPhotos("album"); setSettingsOpen(false); }}><Icon name="alignCenter" size={15} /> Allinea le foto di tutto l'album</button>
          <button type="button" className="popover__row" disabled={!desktop || spread.areas.every((candidate) => candidate.items.length === 0)} onClick={() => { actions.editItems(spread.areas.flatMap((candidate) => candidate.items.map((item) => item.id))); setSettingsOpen(false); }}><Icon name="pencil" size={15} /> Apri le foto dello spread nell'editor</button>
          <button type="button" className="popover__row" onClick={() => { actions.toggleDone(); setSettingsOpen(false); }}><Icon name="check" size={15} /> {spread.done ? "Riapri lo spread" : "Segna come finito"} <kbd>D</kbd></button>
          <button type="button" className="popover__row" onClick={() => { actions.duplicateSpread(); setSettingsOpen(false); }}><Icon name="copy" size={15} /> Duplica lo spread <kbd>Ctrl/⌘ D</kbd></button>
          <button type="button" className="popover__row" disabled={area.items.length < 2} onClick={() => { actions.mirror(areaIndex); setSettingsOpen(false); }}><Icon name="mirror" size={15} /> Specchia il layout</button>
          <button type="button" className="popover__row" onClick={() => { actions.clearSpread(); setSettingsOpen(false); }}><Icon name="close" size={15} /> Svuota lo spread</button>
        </Popover>
      </div>
      <button type="button" className="bar-btn bar-btn--danger" title="Elimina lo spread" aria-label="Elimina lo spread" onClick={actions.deleteSpread}><Icon name="trash" size={18} /></button>
    </div>
  );

  // Ritaglio e scelta delle foto: sempre nella barra, fuori dal foglio, solo icone (il testo si legge al passaggio del mouse).
  // Restano al loro posto anche quando non servono (spenti) così la barra non cambia altezza e il foglio non si ridimensiona.
  const newMarquee = useNewFeature("selezione-ad-area");
  const freeActive = hasFreeLayout(area) && !area.locked;
  const anyFree = spread.areas.some((candidate) => hasFreeLayout(candidate) && !candidate.locked);
  const selectedFrame = selectedItemId ? spread.areas.flatMap((candidate) => candidate.items).find((item) => item.id === selectedItemId) : undefined;
  const photoTools = (
    <div className="stage__tools" role="toolbar" aria-label="Ritaglio e scelta delle foto">
      <button type="button" className={`bar-btn${cropMode ? " bar-btn--gold" : ""}`} aria-pressed={cropMode} aria-label={cropMode ? "Chiudi il ritaglio" : "Ritaglia la foto scelta"}
        title={cropMode ? "Chiudi il ritaglio (Invio o Esc). Intanto trascina la foto per inquadrarla e usa la rotella per ingrandirla" : selectedFrame ? (selectedFrame.locked ? "Foto bloccata: sbloccala per ritagliarla" : "Ritaglia la foto scelta: trascina per inquadrarla, rotella per ingrandirla (doppio clic sulla foto o Invio)") : "Ritaglia: prima scegli una foto"}
        disabled={!cropMode && (!selectedFrame || selectedFrame.locked)} onClick={() => selectedItemId && actions.toggleCrop(selectedItemId)}><Icon name="crop" size={18} /></button>
      <button type="button" className={`bar-btn${pickMode && anyFree ? " is-active" : ""}`} aria-pressed={pickMode && anyFree} aria-label="Scegli più foto"
        title={anyFree ? (pickMode ? "Scelta di più foto accesa: ogni clic aggiunge o toglie una foto. Clic qui per spegnerla" : "Scegli più foto: con questo acceso ogni clic su una foto la aggiunge o la toglie, poi si spostano e allineano insieme (anche con Maiusc o Ctrl/⌘ + clic)") : "Scegli più foto: disponibile quando la pagina è libera (sblocca il layout dal lucchetto)"}
        disabled={!anyFree} onClick={actions.togglePickMode}><Icon name="pickMany" size={18} /></button>
      <button type="button" className={`bar-btn${marqueeMode && anyFree ? " is-active" : ""}`} aria-pressed={marqueeMode && anyFree} aria-label="Selezione ad area"
        title={anyFree ? (marqueeMode ? "Selezione ad area accesa: trascina un rettangolo sul foglio, anche sopra le foto. Clic qui per spegnerla" : "Selezione ad area: trascina un rettangolo sul foglio, anche sopra le foto, per sceglierle in una volta (poi si spostano insieme)") : "Selezione ad area: disponibile quando la pagina è libera (sblocca il layout dal lucchetto)"}
        disabled={!anyFree} onClick={() => { newMarquee.markSeen(); actions.toggleMarqueeMode(); }}><Icon name="marquee" size={18} />{newMarquee.isNew ? <span className="new-dot" aria-hidden="true" /> : null}</button>
      <button type="button" className="bar-btn" aria-label="Scegli tutte le foto" title={anyFree ? "Scegli tutte le foto libere dello spread (Ctrl/⌘ + A)" : "Scegli tutte le foto: disponibile quando la pagina è libera"} disabled={!anyFree} onClick={actions.pickAll}><Icon name="selectAll" size={18} /></button>
      <button type="button" className="bar-btn" aria-label="Torna al layout automatico" title={freeActive ? "Torna al layout automatico: le foto tornano dove le aveva messe il programma (Annulla le riporta dove le avevi messe)" : "Torna al layout automatico: disponibile quando questa pagina è libera"} disabled={!freeActive} onClick={() => actions.restoreArea(areaIndex)}><Icon name="restoreAuto" size={18} /></button>
    </div>
  );

  const strip = (side: "left" | "right") => {
    const index = Math.min(side === "left" ? 0 : 1, spread.areas.length - 1);
    return (
      <AreaStrip
        side={side}
        area={spread.areas[index]}
        split={spread.split}
        linked={spread.linked}
        active={activeArea === index}
        twoAreas={two}
        onActivate={() => actions.activateArea(index)}
        onShuffle={() => actions.shuffleArea(index)}
        onStyle={(changes, key, relayout) => actions.style(index, changes, key, relayout)}
        onAlign={(align) => actions.align(index, align)}
        onSplit={actions.split}
        onLink={actions.link}
        onSwapAreas={actions.swapAreas}
        locked={Boolean(spread.areas[index]?.locked)}
        free={hasFreeLayout(spread.areas[index])}
        onLock={(locked) => actions.lockArea(index, locked)}
        onFree={() => actions.freeArea(index)}
        onRestore={() => actions.restoreArea(index)}
      />
    );
  };

  const newDesign = useNewFeature("personalizza");
  const bg = useMemo(() => BACKGROUND_SWATCHES, []);
  // Allinea e distribuisci hanno senso solo con almeno due foto libere e non bloccate tra quelle scelte.
  const pickedMovable = useMemo(() => (pickedItemIds.length > 1 ? movableFrames(project, pickedItemIds).length : 0), [project, pickedItemIds]);
  const where = !two ? "foglio intero" : areaIndex === 0 ? "pagina sinistra" : "pagina destra";

  return (
    <main className="stage" aria-label="Area di lavoro">
      <div className="stage__row">
        {strip("left")}
        <div className={`stage__center${design.open ? " stage__center--drawer" : ""}`} ref={centerRef} data-testid="stage-center" onDoubleClick={(event) => { if (event.target === event.currentTarget) actions.setZoom(1); }}>
          <div className="stage__spread" style={{ width: width || undefined }}>
            <SpreadView
              sheet={sheet}
              spread={spread}
              assets={assets}
              variant="stage"
              showGuides={guides}
              showSizes={sizes}
              activeArea={areaIndex}
              insertMarker={design.open && !design.selectedOverlayId && design.tab !== "backgrounds" && design.tab !== "story" ? { ...textInsertionPoint(spread.areas.length, areaIndex), label: `Il testo va qui · ${where}` } : undefined}
              selectedItemId={selectedItemId}
              highlightItemId={highlightItemId}
              pickedItemIds={pickedItemIds}
              onTogglePick={actions.togglePick}
              onPickItems={actions.pickItems}
              onCommitFrames={actions.commitFrames}
              cropMode={cropMode}
              pickMode={pickMode}
              marqueeMode={marqueeMode}
              onMarqueeDone={actions.marqueeDone}
              straightenTool={lineTool && cropMode}
              onStraightenDone={actions.finishLineTool}
              draft={draft}
              onActivateArea={actions.activateArea}
              onSelectItem={actions.selectItem}
              onContextItem={(itemId, _area, x, y) => setPhotoMenu({ x, y, itemId })}
              onToggleCrop={actions.toggleCrop}
              onDropAssets={actions.dropAssets}
              onDropItem={actions.dropItem}
              onDraft={actions.setDraft}
              onCommitRatio={actions.commitRatio}
              onResetRatio={actions.resetRatio}
              onCommitView={actions.commitView}
              onCommitFrame={actions.commitFrame}
              onCommitCrop={actions.commitFrameCrop}
              onMoveFrameAcross={actions.moveFrameAcross}
              renderToolbar={toolbar}
              altLabels={altLabels}
              alternatives={alternatives}
              onChooseAlternative={actions.chooseAlternative}
              onAddAlternatives={actions.addAlternatives}
              design={design.handlers}
              photosLocked={design.open}
            />
            {!design.open && pickedMovable > 1 ? <AlignBar count={pickedMovable} onAlign={actions.alignGroup} onDistribute={actions.distributeGroup} /> : null}
          </div>
        </div>
        {strip("right")}
        {design.open ? (
          <DesignPanel
            project={project}
            spread={spread}
            two={two}
            areaIndex={areaIndex}
            tab={design.tab}
            onTab={design.onTab}
            selectedOverlayId={design.selectedOverlayId}
            extraOverlayIds={design.extraOverlayIds}
            focusSignal={design.focusSignal}
            actions={design.actions}
            dateBox={design.dateBox}
            onClose={design.onToggle}
          />
        ) : null}
        {layoutsOpen ? (
          <LayoutBrowser
            project={project}
            spread={spread}
            areaIndex={areaIndex}
            assets={assets}
            onApply={(candidate) => actions.applyLayout(areaIndex, candidate)}
            onApplyFavorite={(id) => actions.applyFavorite(areaIndex, id)}
            onRemoveFavorite={actions.removeFavorite}
            templates={templates}
            onNewTemplate={() => actions.newTemplate(areaIndex)}
            onEditTemplate={actions.editTemplate}
            onDeleteTemplate={actions.deleteTemplate}
            onSaveAsTemplate={() => actions.saveAsTemplate(areaIndex)}
            onClose={() => actions.openLayouts(false)}
          />
        ) : null}
      </div>

      <footer className="stage__bar">
        <div className="stage__bar-group" aria-label={`Sfondo della ${where}`}>
          <span className="stage__bar-label">Sfondo · {where}</span>
          <ColorDots value={area.style.background} swatches={bg} onChange={(color) => actions.style(areaIndex, { background: color })} label="Colore di sfondo" />
          <button type="button" className={`chip${area.style.mono ? " is-active" : ""}`} onClick={() => actions.style(areaIndex, { mono: !area.style.mono })} aria-pressed={area.style.mono} title="Mostra in bianco e nero le foto di questa pagina">B/N</button>
        </div>
        <div className="stage__bar-group stage__bar-group--center">
          <IconButton icon="chevronLeft" label="Spread precedente (←)" onClick={() => actions.goTo(spreadIndex - 1)} disabled={spreadIndex === 0} />
          <span className="stage__count">Spread <strong>{spreadIndex + 1}</strong> di {count}{spread.done ? <em className="stage__done" title="Finito: Auto Build e Mescola non lo toccano"> · finito</em> : null}</span>
          <IconButton icon="chevronRight" label="Spread successivo (→)" onClick={() => actions.goTo(spreadIndex + 1)} disabled={spreadIndex >= count - 1} />
          <button type="button" className="bar-btn" title="Aggiungi uno spread vuoto dopo questo" aria-label="Aggiungi uno spread dopo questo" onClick={actions.addSpreadAfter}><Icon name="plus" size={18} /></button>
          <span className="stage__sep" aria-hidden="true" />
          {spreadActions}
          <span className="stage__sep" aria-hidden="true" />
          {photoTools}
        </div>
        <div className="stage__bar-group stage__bar-group--end">
          <IconButton icon="minus" label="Riduci (−)" onClick={() => actions.setZoom(Math.max(0.4, Number((zoom - 0.15).toFixed(2))))} size={15} />
          <button type="button" className="btn btn--sm" onClick={() => actions.setZoom(1)} title="Adatta alla finestra (0)">{Math.round(zoom * 100)}%</button>
          <IconButton icon="plus" label="Ingrandisci (+)" onClick={() => actions.setZoom(Math.min(3, Number((zoom + 0.15).toFixed(2))))} size={15} />
          <button type="button" className={`chip${design.open ? " is-active" : ""}`} onClick={design.onToggle} aria-pressed={design.open} title="Sfondi a immagine, testi in stile rivista, frasi e grafiche" onClickCapture={newDesign.markSeen}>Personalizza{newDesign.isNew ? <span className="new-pill">Nuovo</span> : null}</button>
          <button type="button" className={`chip${sizes ? " is-active" : ""}`} onClick={actions.toggleSizes} aria-pressed={sizes} title="Mostra su ogni foto la misura stampata e la risoluzione (S)">Misure</button>
          <button type="button" className={`chip${snapOn ? " is-active" : ""}`} onClick={() => setSnapEnabled(!snapOn)} aria-pressed={snapOn} title="Calamite: le foto libere, i testi e le grafiche si agganciano a bordi, centro e piega mentre li sposti. Spegnile per muoverli senza scatti">Calamite</button>
          <button type="button" className={`chip${guides ? " is-active" : ""}`} onClick={actions.toggleGuides} aria-pressed={guides} title="Mostra zona sicura, piega e centro di ogni pagina (G)">Guide</button>
        </div>
      </footer>
      {photoMenu ? <ContextMenu x={photoMenu.x} y={photoMenu.y} items={photoMenuItems(photoMenu.itemId)} onClose={() => setPhotoMenu(null)} /> : null}
    </main>
  );
}
