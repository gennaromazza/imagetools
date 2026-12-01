import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { AlbumAssetV2 } from "@photo-tools/shared-types";
import { useAssetSrc } from "../hooks/useAssetSrc";
import { canRedo, canUndo, createHistory, pushHistory, redo, replacePresent, undo, type History } from "../history";
import type { Project } from "../model/project";
import { suggestKindOf } from "../social/suggest";
import { canvasMeasure, loadFonts } from "../render/fonts";
import { carouselReport } from "../social/check";
import { FONT_PAIRS, PALETTES, brandFontIds, defaultBrand, fontPairOf } from "../social/brand";
import {
  acceptSelection, addPanorama, addSlide, duplicateSlide, moveSlide, removeSlide, renameCarousel, replacePhoto, resetSlideText, setCaption, setFormat, setSlideSpread,
  bestSlotFor, enterFreeMode, leaveFreeMode, removeFreeFrame, reorderFreeFrame, addToPool, reselectSlidePhotos, resizeCarousel, setCarouselPool, unusedRanked, hideElement, resetMovedElements, setFreeFrame, showHiddenElements, setFreeFramePhoto, setLayerOffset, setTextOffset, swapPhotos, type PhotoSpot, setSlideFlip, setSlideFraming, setSlideTemplate, setSlideText, setSlideTone, setWholePhotos, updateBrand, usedAssetIds,
} from "../social/edit";
import { dedupeTexts, repeatedTexts, setSlideTextStyle, suggestCarouselTexts, suggestFieldText, suggestSlideTexts } from "../social/edit-text";
import { buildSlide } from "../social/build";
import { rotateDelta } from "../social/framing";
import { boundsOf, grabbablePhotos, photoAt } from "../social/hit";
import { SNAP_MARGIN, snapBox, snapLines, snapTargets, snapValue, type Guide } from "../social/snap";
import { layoutOf } from "../social/kit";
import { usePhotoDrag, type DropTarget } from "../social/usePhotoDrag";
import { usePreviewInteraction, type ElementKind, type PreviewMode } from "../social/usePreviewInteraction";
import { carouselPoolIds, envFor, isPromoCarousel, outsidePoolIds, planCarousel, reselectPhotos, reselectRanked, restyle, selectionBasis, selectionChanged, setBrand, setCarouselPromo, variation } from "../social/plan";
import { renderSlideSvg } from "../social/render";
import { loadCarousels, saveBrand, saveCarousels } from "../social/store";
import { BLANK_ID, SETS, setInfo, templateOf, templatesForSet } from "../social/templates";
import { MAX_SLIDES, SOCIAL_FORMATS, formatOf, type Carousel, type PhotoLayer, type Slide, type Tone } from "../social/types";
import { clearPreviewCache, useBrandFonts, usePreviewMedia } from "../social/useSocialMedia";
import "../social/social.css";
import { Icon } from "./icons";
import { SocialExportDialog } from "./SocialExportDialog";
import { SocialFreePanel } from "./SocialFreePanel";
import { addPhotosToSlide, applyTemplateToPhotos, availableInOrder, isOwnTemplate, photoCountOf, templatesForCount, tidySlide } from "../social/manual";
import { SocialNewDialog } from "./SocialNewDialog";
import { SocialFraming } from "./SocialFraming";
import { SocialTextFields } from "./SocialTextFields";
import { SocialPhotoPicker } from "./SocialPhotoPicker";
import { Segmented, Switch } from "./ui";

const MAGNETS_KEY = "filex.albumFlow.social.magnets";

/** Un SVG già pronto, disegnato dentro un riquadro. */
function SlideView({ svg, className = "" }: { svg: string; className?: string }) {
  return <div className={`social-slide ${className}`} dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** Miniatura di una foto del carosello, nell'elenco in alto a sinistra. */
function PoolMini({ asset }: { asset: AlbumAssetV2 | undefined }) {
  const src = useAssetSrc(asset, 120);
  return <span className="social-new__mini">{src ? <img src={src} alt="" draggable={false} /> : null}</span>;
}

function SlotThumb({ asset, label, slot, dropping, onPick, onClear, onDragBegin }: {
  asset: AlbumAssetV2 | undefined; label: string; slot: number; dropping: boolean;
  onPick: () => void; onClear?: () => void; onDragBegin?: (event: { clientX: number; clientY: number; pointerId: number }) => void;
}) {
  const src = useAssetSrc(asset, 200);
  return (
    <div className={`social-slot${dropping ? " is-drop" : ""}`} data-slot-thumb={slot}>
      <button type="button" className={`social-slot__img${asset && onDragBegin ? " is-draggable" : ""}`} onClick={onPick} title={asset && onDragBegin ? "Clic per cambiare foto · trascinala su un'altra foto o su una slide per spostarla" : "Cambia foto"} aria-label={`${label}: cambia foto`}
        onPointerDown={(event) => { if (asset && onDragBegin && event.button === 0) onDragBegin(event); }}>
        {src ? <img src={src} alt="" draggable={false} /> : <span className="social-slot__empty"><Icon name="plus" size={18} /></span>}
      </button>
      <span className="social-slot__label">{label}</span>
      {asset && onClear ? <button type="button" className="icon-btn icon-btn--sm social-slot__clear" onClick={onClear} aria-label={`${label}: togli la foto`}><Icon name="close" size={12} /></button> : null}
    </div>
  );
}

export function SocialStudio({ project, onClose, onStatus, onImportFolder, onImportFiles }: {
  project: Project;
  onClose: () => void;
  onStatus: (message: string) => void;
  onImportFolder: () => void;
  onImportFiles: () => void;
}) {
  // I caroselli salvati si rileggono così come sono; il primo carosello nasce dalla creazione guidata, non da solo.
  const [hist, setHist] = useState<History<Carousel[]>>(() => createHistory(loadCarousels(project.projectId)));
  const list = hist.present;
  const [activeId, setActiveId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [picker, setPicker] = useState<null | { kind: "slot"; slideId: string; slot: number } | { kind: "panorama" }>(null);
  const [panoCount, setPanoCount] = useState<"2" | "3" | "4">("2");
  const [adding, setAdding] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const lastEdit = useRef({ key: "", time: 0 });
  const mainRef = useRef<HTMLDivElement>(null);
  const [activeSlot, setActiveSlot] = useState(0);
  const [activeField, setActiveField] = useState<string | null>(null);
  const [inlineField, setInlineField] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  /** Scelta delle foto del carosello: l'elenco che si sta preparando (si applica con «Fatto»). */
  const [poolDraft, setPoolDraft] = useState<string[] | null>(null);
  const [mode, setMode] = useState<PreviewMode>("frame");
  const [magnets, setMagnets] = useState(() => { try { return localStorage.getItem(MAGNETS_KEY) !== "0"; } catch { return true; } });
  const [grid, setGrid] = useState(false);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [gestureInfo, setGestureInfo] = useState("");
  const [selElement, setSelElement] = useState<{ kind: ElementKind; id: string } | null>(null);
  const frameDrag = useRef(0);
  const [scope, setScope] = useState<"slide" | "all">("slide");
  const [tab, setTab] = useState<"model" | "photos" | "texts" | "look">("model");
  const suggestions = useRef(new Map<string, number>());
  const [textAttempt, setTextAttempt] = useState(0);

  const carousel = list.find((candidate) => candidate.id === activeId) ?? list[0] ?? null;
  const activeRef = useRef<string | null>(carousel?.id ?? null);
  activeRef.current = carousel?.id ?? null;

  // Salvataggio locale a ogni modifica.
  useEffect(() => { saveCarousels(project.projectId, list); }, [project.projectId, list]);
  useEffect(() => () => clearPreviewCache(), []);


  const commit = useCallback((fn: (current: Carousel) => Carousel, coalesce?: string) => {
    const now = Date.now();
    const merge = Boolean(coalesce) && lastEdit.current.key === coalesce && now - lastEdit.current.time < 1200;
    lastEdit.current = { key: coalesce ?? "", time: now };
    setHist((current) => {
      const next = current.present.map((item) => (item.id === activeRef.current ? fn(item) : item));
      return merge ? replacePresent(current, next) : pushHistory(current, next);
    });
  }, []);

  const commitList = useCallback((fn: (current: Carousel[]) => Carousel[]) => {
    lastEdit.current = { key: "", time: 0 };
    setHist((current) => pushHistory(current, fn(current.present)));
  }, []);

  const doUndo = () => setHist((current) => undo(current));
  const doRedo = () => setHist((current) => redo(current));

  // ----------------------------------------------------------------- disegno
  const env = useMemo(() => envFor(project, canvasMeasure), [project]);
  const fontTick = useBrandFonts(carousel?.brand ?? defaultBrand(""));
  const [setFontTick, setSetFontTick] = useState(0);
  useEffect(() => {
    const ids = [...new Set(SETS.flatMap((set) => brandFontIds({ name: "", handle: "", paletteId: set.paletteId, fontPairId: set.fontPairId })))];
    let cancelled = false;
    void loadFonts(ids).then(() => { if (!cancelled) setSetFontTick((value) => value + 1); });
    return () => { cancelled = true; };
  }, []);

  const selectedIndex = carousel ? Math.max(0, carousel.slides.findIndex((slide) => slide.id === selectedId)) : 0;
  const slide = carousel?.slides[selectedIndex] ?? null;
  const template = slide && carousel ? templateOf(slide.templateId) ?? templateOf(setInfo(carousel.setId).arc.open) : undefined;
  // Una slide vuota di un carosello a mano apre subito la scheda delle foto: è la prima cosa da fare.
  const emptyManual = Boolean(carousel?.manual && slide?.free && slide.free.length === 0);
  useEffect(() => { if (emptyManual) setTab("photos"); }, [emptyManual, slide?.id]);

  const photosSignature = carousel ? carousel.slides.map((item) => item.photos.join(",") + (item.free ? `|${item.free.map((frame) => frame.assetId).join(",")}` : "")).join(";") : "";
  const setPreviews = useMemo(() => (carousel ? SETS.map((set) => ({
    set,
    // Un carosello a mano ha slide vuote o scelte da te: l'anteprima dello stile mostra un piccolo esempio con le tue foto.
    carousel: carousel.manual
      ? planCarousel(project, { setId: set.id, format: carousel.format, count: 2, brand: setBrand(carousel.brand, set.id), assetIds: carousel.assetIds ?? [], whole: carousel.whole })
      : restyle(project, carousel, set.id),
  })) : []),
    // La proposta dei set dipende dalle foto scelte e dalla marca, non dai testi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [project, photosSignature, carousel?.format, carousel?.brand.name, carousel?.brand.handle, carousel?.promo, carousel?.assetIds]);
  // Le miniature dei modelli si ricalcolano con calma: mentre si trascina una foto o si scrive, l'anteprima grande resta fluida.
  const deferredCarousel = useDeferredValue(carousel);
  const deferredSlide = deferredCarousel?.slides.find((item) => item.id === slide?.id) ?? null;
  const tiles = useMemo(() => {
    if (!deferredCarousel || !deferredSlide || deferredSlide.span) return [];
    // Slide libera (o vuota): i modelli si propongono solo dopo, in base a quante foto ci sono, e usano esattamente le tue foto.
    if (deferredSlide.free) {
      const aspectOf = (assetId: string) => env.photos.get(assetId)?.aspect;
      return templatesForCount(deferredCarousel, photoCountOf(deferredSlide)).map((candidate) => {
        const trial = applyTemplateToPhotos(deferredCarousel, deferredSlide.id, candidate.id, aspectOf);
        return { template: candidate, carousel: trial, index: trial.slides.findIndex((item) => item.id === deferredSlide.id) };
      });
    }
    return templatesForSet(deferredCarousel.setId)
      .filter((candidate) => candidate.id !== "sh-pano" && candidate.id !== BLANK_ID && (candidate.id !== "sh-mockup" || project.spreads.length > 0))
      .map((candidate) => {
        const trial = setSlideTemplate(deferredCarousel, project, deferredSlide.id, candidate.id);
        return { template: candidate, carousel: trial, index: trial.slides.findIndex((item) => item.id === deferredSlide.id) };
      });
  }, [deferredCarousel, deferredSlide, project, env]);

  const wantedAssets = useMemo(() => {
    const ids = new Set<string>();
    if (carousel) for (const id of usedAssetIds(carousel)) ids.add(id);
    for (const preview of setPreviews) for (const id of preview.carousel.slides[0]?.photos ?? []) if (id) ids.add(id);
    for (const tile of tiles) for (const id of tile.carousel.slides[tile.index]?.photos ?? []) if (id) ids.add(id);
    return [...ids];
  }, [carousel, setPreviews, tiles]);
  const wantedSpreads = useMemo(() => {
    const ids = new Set<string>();
    const add = (item: { spreadId?: string | null; spreadId2?: string | null } | undefined) => { if (item?.spreadId) ids.add(item.spreadId); if (item?.spreadId2) ids.add(item.spreadId2); };
    if (carousel) for (const item of carousel.slides) add(item);
    for (const tile of tiles) add(tile.carousel.slides[tile.index]);
    return [...ids];
  }, [carousel, tiles]);
  const media = usePreviewMedia(project, wantedAssets, wantedSpreads);

  const svgOf = useCallback((target: Carousel, index: number, prefix: string) => {
    try { return renderSlideSvg(target, index, env, media, { idPrefix: prefix, placeholders: true }); } catch { return ""; }
    // `fontTick` e `setFontTick` forzano il ridisegno quando i font sono pronti.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [env, media, fontTick, setFontTick]);

  const mainSvg = useMemo(() => (carousel ? svgOf(carousel, selectedIndex, "main") : ""), [svgOf, carousel, selectedIndex]);
  // Ogni slide si ridisegna solo se è cambiata lei (o la marca, il formato, le immagini): trascinando una foto non si rifanno le altre 19.
  const thumbCache = useMemo(() => new WeakMap<Slide, Map<string, string>>(), [svgOf, carousel?.brand, carousel?.format, carousel?.setId]);
  const thumbSvgs = useMemo(() => {
    if (!carousel) return [];
    return carousel.slides.map((item, index) => {
      const key = `${index}/${carousel.slides.length}`;
      let perSlide = thumbCache.get(item);
      if (!perSlide) { perSlide = new Map(); thumbCache.set(item, perSlide); }
      let svg = perSlide.get(key);
      if (svg === undefined) { svg = svgOf(carousel, index, `t-${item.id}`); perSlide.set(key, svg); }
      return svg;
    });
  }, [svgOf, carousel, thumbCache]);
  const tileSvgs = useMemo(() => tiles.map((tile) => svgOf(tile.carousel, tile.index, `tile-${tile.template.id}`)), [tiles, svgOf]);

  // Anteprima grande: livelli già calcolati, per trascinare le foto e cliccare i testi.
  const mainLayers = useMemo(() => {
    if (!carousel) return [];
    try { return buildSlide(carousel, selectedIndex, env).layers; } catch { return []; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carousel, selectedIndex, env, fontTick, setFontTick]);
  useEffect(() => { setActiveSlot(0); setActiveField(null); setInlineField(null); setSelElement(null); }, [slide?.id]);
  const canvasWidth = carousel ? formatOf(carousel.format).width : 1080;
  const canvasHeight = carousel ? formatOf(carousel.format).height : 1350;
  const interaction = usePreviewInteraction({
    wrapRef: mainRef, layers: mainLayers, env, canvasWidth, slideId: slide?.id,
    mode,
    canvasHeight, elementMode: mode === "text" && !slide?.span,
    elementOffsetOf: (kind, id) => (kind === "field" ? slide?.textOffset?.[id] : slide?.layerOffset?.[id]) ?? { dx: 0, dy: 0 },
    onElementMove: (kind, id, offset, key) => commit((current) => (kind === "field" ? setTextOffset(current, slide!.id, id, offset) : setLayerOffset(current, slide!.id, id, offset)), key),
    onElementSelect: setSelElement,
    magnets, onGuides: setGuides,
    onPlaceStart: (photoSlot, pointer) => { const layer = grabbablePhotos(mainLayers).find((item) => item.slot === photoSlot); if (layer) startGesture("move", layer, pointer); },
    onFraming: (photoSlot, patch, key) => commit((current) => {
      const target = current.slides.find((item) => item.id === slide!.id);
      return target?.free ? (target.free[photoSlot] ? setFreeFrame(current, slide!.id, target.free[photoSlot].id, patch) : current) : setSlideFraming(current, slide!.id, photoSlot, patch);
    }, key),
    onSlot: setActiveSlot,
    onField: (field) => { setInlineField(field); },
    onEmptySlot: (photoSlot) => setPicker({ kind: "slot", slideId: slide!.id, slot: photoSlot }),
    onMoveStart: (photoSlot, assetId, pointer) => startDrag(photoSlot, assetId, pointer),
  });

  // Spostare le foto: dall'anteprima (modo «Sposta») o dalle miniature a destra, su un'altra foto, su uno spazio vuoto o su una slide della striscia.
  const resolveDrop = (clientX: number, clientY: number): DropTarget | null => {
    const hit = document.elementFromPoint(clientX, clientY);
    if (!hit || !slide) return null;
    const strip = hit.closest("[data-strip-slide]");
    if (strip) return { kind: "slide", slideId: strip.getAttribute("data-strip-slide")! };
    const thumb = hit.closest("[data-slot-thumb]");
    if (thumb) return { kind: "slot", slideId: slide.id, slot: Number(thumb.getAttribute("data-slot-thumb")) };
    const svg = mainRef.current?.querySelector("svg");
    if (svg && mainRef.current?.contains(hit)) {
      const rect = svg.getBoundingClientRect();
      const scale = rect.width > 0 ? canvasWidth / rect.width : 1;
      const layer = photoAt(mainLayers, (clientX - rect.left) * scale, (clientY - rect.top) * scale);
      if (layer) return { kind: "slot", slideId: slide.id, slot: layer.slot };
    }
    return null;
  };
  const dropPhoto = (from: PhotoSpot, assetId: string, target: DropTarget) => {
    if (!carousel) return;
    if (carousel.slides.find((item) => item.id === target.slideId)?.free || slide?.free) { onStatus("Una slide con la disposizione libera non scambia le foto: spostale direttamente nell'anteprima."); return; }
    const slot = target.kind === "slot" ? target.slot : bestSlotFor(carousel, target.slideId, env.photos.get(assetId)?.aspect);
    if (slot === null) { onStatus("Questa slide non ha spazi per le foto (o è un panorama): scegli un'altra slide."); return; }
    const to: PhotoSpot = { slideId: target.slideId, slot };
    if (to.slideId === from.slideId && to.slot === from.slot) return;
    if (swapPhotos(carousel, from, to) === carousel) { onStatus("Non posso spostarla qui: la slide ha già questa foto, oppure è un panorama."); return; }
    commit((current) => swapPhotos(current, from, to));
  };
  const { drag, begin: beginDrag } = usePhotoDrag({ resolve: resolveDrop, onDrop: dropPhoto });
  // Maniglie sulla foto: spostare, ridimensionare, girare. Da una slide con il modello si passa da sola alla disposizione libera.
  const gesture = useRef(0);
  const startGesture = (kind: "move" | "rot" | "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w", layer: PhotoLayer, pointer: { clientX: number; clientY: number }) => {
    const svg = mainRef.current?.querySelector("svg");
    if (!svg || !slide || slide.span) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const index = grabbablePhotos(mainLayers).findIndex((item) => item.slot === layer.slot);
    if (index < 0) return;
    const slideId = slide.id;
    const snapshot = mainLayers;
    const frameId = slide.free ? slide.free[index]?.id : `fr-${index}`;
    if (!frameId) return;
    const scale = canvasWidth / rect.width;
    const rotation = layer.rotation ?? 0;
    const start = { x: layer.x, y: layer.y, w: layer.w, h: layer.h };
    const cx0 = start.x + start.w / 2, cy0 = start.y + start.h / 2;
    const sign = { nw: [-1, -1], n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0] } as const;
    const minPx = 0.06 * canvasWidth;
    const key = `gesture:${slideId}:${frameId}:${++gesture.current}`;
    const targets = snapTargets(snapshot, (item) => item.id === layer.id, env.measure, canvasWidth, canvasHeight);
    const lines = snapLines(targets, canvasWidth, canvasHeight);
    const threshold = 8 * scale;
    setActiveSlot(layer.slot);
    const apply = (patch: { x: number; y: number; w: number; h: number; rotation?: number }) => {
      commit((current) => setFreeFrame(enterFreeMode(current, slideId, snapshot), slideId, frameId, {
        x: patch.x / canvasWidth, y: patch.y / canvasHeight, w: patch.w / canvasWidth, h: patch.h / canvasHeight, ...(patch.rotation !== undefined ? { rotation: patch.rotation } : {}),
      }), key);
    };
    const onMove = (event: PointerEvent) => {
      const dx = (event.clientX - pointer.clientX) * scale;
      const dy = (event.clientY - pointer.clientY) * scale;
      if (kind === "move") {
        let x = start.x + dx, y = start.y + dy;
        if (magnets && !rotation && !event.altKey) {
          const snapped = snapBox({ x, y, w: start.w, h: start.h }, targets, canvasWidth, canvasHeight, threshold);
          x += snapped.dx; y += snapped.dy;
          setGuides(snapped.guides);
        } else setGuides([]);
        apply({ ...start, x, y });
        return;
      }
      if (kind === "rot") {
        const px = (event.clientX - rect.left) * scale, py = (event.clientY - rect.top) * scale;
        let degrees = (Math.atan2(py - cy0, px - cx0) * 180) / Math.PI + 90;
        if (degrees > 180) degrees -= 360;
        for (const snap of [0, 90, -90, 180, -180]) if (Math.abs(degrees - snap) < 4) degrees = snap;
        apply({ ...start, rotation: Math.round(degrees * 10) / 10 });
        return;
      }
      const [sx, sy] = sign[kind];
      const local = rotateDelta(dx, dy, rotation);
      let w = Math.max(minPx, start.w + sx * local.dx);
      let h = Math.max(minPx, start.h + sy * local.dy);
      if (sx !== 0 && sy !== 0) { const factor = Math.max(w / start.w, h / start.h); w = Math.max(minPx, start.w * factor); h = Math.max(minPx, start.h * factor); }
      const edgeGuides: Guide[] = [];
      if (magnets && !rotation && !event.altKey) {
        if (sx !== 0 && sy === 0) {
          const edge = sx > 0 ? start.x + w : start.x + start.w - w;
          const line = snapValue(edge, lines.xs, threshold);
          if (line !== null) { w = Math.max(minPx, sx > 0 ? line - start.x : start.x + start.w - line); edgeGuides.push({ axis: "x", pos: line }); }
        }
        if (sy !== 0 && sx === 0) {
          const edge = sy > 0 ? start.y + h : start.y + start.h - h;
          const line = snapValue(edge, lines.ys, threshold);
          if (line !== null) { h = Math.max(minPx, sy > 0 ? line - start.y : start.y + start.h - line); edgeGuides.push({ axis: "y", pos: line }); }
        }
      }
      setGuides(edgeGuides);
      setGestureInfo(`${Math.round(w)} × ${Math.round(h)} px · proporzioni ${(w / h).toFixed(2).replace(".", ",")} : 1`);
      const shift = rotateDelta((sx * (w - start.w)) / 2, (sy * (h - start.h)) / 2, -rotation);
      apply({ x: cx0 + shift.dx - w / 2, y: cy0 + shift.dy - h / 2, w, h });
    };
    const stop = () => { setGuides([]); setGestureInfo(""); window.removeEventListener("pointermove", onMove, true); window.removeEventListener("pointerup", stop, true); window.removeEventListener("pointercancel", stop, true); };
    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerup", stop, true);
    window.addEventListener("pointercancel", stop, true);
  };
  const startDrag = (photoSlot: number, assetId: string, pointer: { clientX: number; clientY: number }, immediate = true) => {
    if (!slide) return;
    if (slide.span) { onStatus("Un panorama si sposta insieme: usa le frecce «Sposta prima / dopo»."); return; }
    setActiveSlot(photoSlot);
    beginDrag({ slideId: slide.id, slot: photoSlot }, assetId, pointer, immediate);
  };

  const report = useMemo(() => (carousel ? carouselReport(carousel, project) : null), [carousel, project]);
  const repeats = useMemo(() => (carousel ? repeatedTexts(carousel, project.projectName) : []), [carousel, project.projectName]);

  // ----------------------------------------------------------------- tastiera
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);
      if (event.key === "Escape") {
        event.stopPropagation();
        if (poolDraft) setPoolDraft(null); else if (picker) setPicker(null); else if (inlineField) setInlineField(null); else if (creating) setCreating(false); else if (adding) setAdding(false); else if (!exporting) onClose();
        return;
      }
      if (typing || exporting || picker || creating || poolDraft) return;
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (mod && key === "z") { event.preventDefault(); if (event.shiftKey) doRedo(); else doUndo(); return; }
      if (mod && key === "y") { event.preventDefault(); doRedo(); return; }
      if (!carousel) return;
      if ((event.key === "Delete" || event.key === "Backspace") && mode === "text" && selElement && slide && !slide.span) {
        event.preventDefault();
        commit((current) => hideElement(current, slide.id, selElement.kind, selElement.id));
        setSelElement(null);
        return;
      }
      if (event.key === "ArrowLeft" && selectedIndex > 0) { event.preventDefault(); setSelectedId(carousel.slides[selectedIndex - 1].id); }
      if (event.key === "ArrowRight" && selectedIndex < carousel.slides.length - 1) { event.preventDefault(); setSelectedId(carousel.slides[selectedIndex + 1].id); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [picker, poolDraft, adding, exporting, creating, inlineField, carousel, selectedIndex, onClose, mode, selElement, slide, commit]);

  // ----------------------------------------------------------------- vuoto
  if ((!carousel || !slide) && project.assets.length > 0) {
    return <SocialNewDialog project={project} name="Carosello 1" setId="editoriale" onCancel={onClose}
      onCreate={(created) => { commitList((current) => [...current, created]); setActiveId(created.id); setSelectedId(null); }} />;
  }
  if (!carousel || !slide) {
    return (
      <div className="social" role="dialog" aria-label="Carosello per i social">
        <header className="social__bar">
          <button type="button" className="btn btn--ghost" onClick={onClose}><Icon name="chevronLeft" size={16} /> Album</button>
          <h2 className="social__title">Carosello per i social</h2>
        </header>
        <div className="social__empty">
          <div className="empty-card">
            <Icon name="image" size={34} />
            <h2>Servono delle foto</h2>
            <p className="muted">Il carosello nasce dalle foto dell'album: sceglie da solo le più belle e le mette in pagina. Importa le foto, poi torna qui.</p>
            <div className="btn-row btn-row--center">
              <button type="button" className="btn btn--primary" onClick={onImportFolder}><Icon name="import" size={16} /> Importa una cartella</button>
              <button type="button" className="btn" onClick={onImportFiles}>Scegli file…</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const format = formatOf(carousel.format);
  const ratio = format.width / format.height;
  const selectSlide = (id: string) => setSelectedId(id);
  const assetOf = (id: string | null | undefined) => (id ? project.assets.find((asset) => asset.id === id) : undefined);
  const usedNow = usedAssetIds(carousel);
  const inPanorama = Boolean(slide.span);
  const framingSlot = slide.free ? Math.min(activeSlot, Math.max(0, slide.free.length - 1)) : Math.min(activeSlot, Math.max(0, slide.photos.length - 1));
  const hasFramingPhoto = slide.free ? false : Boolean(slide.photos[framingSlot]);
  // Altre foto disponibili: quelle del carosello (di partenza, le segnate «Per i social») che nessuna slide usa ancora.
  // Nel carosello a mano l'elenco va in ordine di scatto, senza classifica: le foto le scegli tu.
  const availablePhotos = carousel.manual
    ? availableInOrder(carousel, project)
    : unusedRanked(carousel, project).map((ranked) => assetOf(ranked.assetId)).filter((asset): asset is AlbumAssetV2 => Boolean(asset));
  const poolIds = carouselPoolIds(project, carousel);
  const promoNow = isPromoCarousel(carousel);
  // Foto in uso che non sono tra le foto del carosello (caroselli fatti quando la selezione non contava, o foto poi scartate).
  const outsideIds = outsidePoolIds(project, carousel);
  const rejectedIds = new Set(project.assets.filter((asset) => asset.pickStatus === "rejected").map((asset) => asset.id));
  const keepableOutside = outsideIds.filter((id) => !rejectedIds.has(id));
  const markedIds = new Set(project.assets.filter((asset) => asset.albumTags?.includes("social")).map((asset) => asset.id));
  const poolAdded = poolIds.filter((id) => !markedIds.has(id)).length;
  const rejectedMarked = project.assets.filter((asset) => asset.pickStatus === "rejected" && asset.albumTags?.includes("social")).length;
  const hasMarked = project.assets.some((asset) => asset.albumTags?.includes("social"));
  const toneNow: Tone = slide.tone ?? template?.tone ?? "dark";

  /** «Riscegli le foto» di tutto il carosello: sempre sulle foto segnate; se non bastano per le slide, è il numero di slide a ridursi, e lo dice. */
  const reselectAll = () => {
    const next = reselectPhotos(project, carousel);
    commit(() => next);
    if (next.slides.length < carousel.slides.length) {
      onStatus(`Le foto da usare sono ${reselectRanked(project, carousel).length}: bastano per ${next.slides.length} slide senza ripetere foto, quindi il carosello passa da ${carousel.slides.length} a ${next.slides.length} slide. Puoi annullare.`);
    }
  };

  const afterEdit = (next: Carousel, pickId?: (before: Set<string>) => string | undefined) => {
    const before = new Set(carousel.slides.map((item) => item.id));
    commit(() => next);
    const added = pickId ? pickId(before) : next.slides.find((item) => !before.has(item.id))?.id;
    if (added) setSelectedId(added);
  };

  // Sopra l'anteprima: lo spazio su cui si sta per rilasciare la foto, la foto che si trascina e il campo del testo in modifica.
  const svgBox = mainRef.current?.querySelector("svg")?.getBoundingClientRect();
  const px = svgBox && svgBox.width > 0 ? svgBox.width / canvasWidth : 1;
  const overSlot = drag?.over?.kind === "slot" && drag.over.slideId === slide.id ? mainLayers.find((layer) => layer.kind === "photo" && !layer.blur && layer.slot === (drag.over as { slot: number }).slot) : undefined;
  const textField = inlineField ? template?.fields.find((field) => field.key === inlineField) : undefined;
  const textLayer = textField ? mainLayers.find((layer) => layer.kind === "text" && layer.field === textField.key) : undefined;
  let editorBox: { left: number; top: number } | null = null;
  if (svgBox && textLayer && textLayer.kind === "text") {
    const textHeight = layoutOf(textLayer, env.measure).height * px;
    const below = svgBox.top + textLayer.y * px + textHeight + 10;
    editorBox = { left: Math.max(8, Math.min(window.innerWidth - 340, svgBox.left + textLayer.x * px)), top: below + 176 > window.innerHeight ? Math.max(8, svgBox.top + textLayer.y * px - 186) : below };
  }
  const selLayer = !inPanorama && mode !== "swap" && mode !== "text" && !drag ? grabbablePhotos(mainLayers).find((layer) => layer.slot === framingSlot && Boolean(layer.assetId)) : undefined;
  const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;
  const elementBox = (() => {
    if (!selElement || mode !== "text" || inPanorama) return null;
    const boxes = mainLayers
      .filter((layer) => (selElement.kind === "field" ? layer.kind === "text" && layer.field === selElement.id : layer.id === selElement.id))
      .map((layer) => boundsOf(layer, env.measure, canvasWidth, canvasHeight))
      .filter((box): box is NonNullable<typeof box> => Boolean(box));
    if (boxes.length === 0) return null;
    const x1 = Math.min(...boxes.map((box) => box.x)), y1 = Math.min(...boxes.map((box) => box.y));
    const x2 = Math.max(...boxes.map((box) => box.x + box.w)), y2 = Math.max(...boxes.map((box) => box.y + box.h));
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  })();
  const overlays = (
    <>
      {grid && svgBox ? (
        <>
          {[1 / 3, 1 / 2, 2 / 3].map((fraction) => <div key={`gx${fraction}`} className={`social-grid social-grid--v${fraction === 1 / 2 ? " is-center" : ""}`} style={{ left: svgBox.left + fraction * canvasWidth * px, top: svgBox.top, height: svgBox.height }} />)}
          {[1 / 3, 1 / 2, 2 / 3].map((fraction) => <div key={`gy${fraction}`} className={`social-grid social-grid--h${fraction === 1 / 2 ? " is-center" : ""}`} style={{ top: svgBox.top + fraction * canvasHeight * px, left: svgBox.left, width: svgBox.width }} />)}
          <div className="social-grid social-grid--margin" style={{ left: svgBox.left + SNAP_MARGIN * px, top: svgBox.top + SNAP_MARGIN * px, width: (canvasWidth - 2 * SNAP_MARGIN) * px, height: (canvasHeight - 2 * SNAP_MARGIN) * px }} />
        </>
      ) : null}
      {svgBox ? guides.map((guide, index) => (guide.axis === "x"
        ? <div key={`g${index}`} className="social-guide social-guide--v" style={{ left: svgBox.left + guide.pos * px, top: svgBox.top, height: svgBox.height }} />
        : <div key={`g${index}`} className="social-guide social-guide--h" style={{ top: svgBox.top + guide.pos * px, left: svgBox.left, width: svgBox.width }} />)) : null}
      {elementBox && svgBox ? <div className="social-elsel" style={{ left: svgBox.left + elementBox.x * px - 4, top: svgBox.top + elementBox.y * px - 4, width: elementBox.w * px + 8, height: elementBox.h * px + 8 }} /> : null}
      {selLayer && svgBox ? (
        <div className="social-sel" style={{ left: svgBox.left + selLayer.x * px, top: svgBox.top + selLayer.y * px, width: selLayer.w * px, height: selLayer.h * px, transform: selLayer.rotation ? `rotate(${selLayer.rotation}deg)` : undefined }}>
          {HANDLES.map((handle) => (
            <span key={handle} className={`social-sel__h social-sel__h--${handle}`} onPointerDown={(event) => { event.stopPropagation(); event.preventDefault(); startGesture(handle, selLayer, event); }} />
          ))}
          <span className="social-sel__stem" />
          <span className="social-sel__rot" title="Gira la foto" onPointerDown={(event) => { event.stopPropagation(); event.preventDefault(); startGesture("rot", selLayer, event); }} />
        </div>
      ) : null}
      {drag && svgBox && overSlot && overSlot.kind === "photo" ? <div className="social-drop" style={{ left: svgBox.left + overSlot.x * px, top: svgBox.top + overSlot.y * px, width: overSlot.w * px, height: overSlot.h * px }} /> : null}
      {drag ? <div className="social-ghost" style={{ left: drag.x + 14, top: drag.y + 14 }}>{media.photos.get(drag.assetId) ? <img src={media.photos.get(drag.assetId)!.url} alt="" draggable={false} /> : null}</div> : null}
      {editorBox && textField ? (
        <div className="social-inline" style={editorBox} role="group" aria-label={`Scrivi: ${textField.label}`}
          onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setInlineField(null); }}>
          <label htmlFor="social-inline-input">{textField.label}</label>
          {(() => {
            const value = slide.texts[textField.key] ?? textField.fallback({ brand: carousel.brand, albumName: project.projectName });
            const write = (next: string) => commit((current) => setSlideText(current, slide.id, textField.key, next), `t:${slide.id}:${textField.key}`);
            return textField.multiline
              ? <textarea id="social-inline-input" className="input" rows={3} autoFocus value={value} onChange={(event) => write(event.target.value)} />
              : <input id="social-inline-input" className="input" autoFocus value={value} onChange={(event) => write(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") setInlineField(null); }} />;
          })()}
          <div className="social-inline__row">
            {suggestKindOf(textField.key) ? <button type="button" className="btn btn--sm" onClick={() => { const attempt = (suggestions.current.get(`${slide.id}:${textField.key}`) ?? -1) + 1; suggestions.current.set(`${slide.id}:${textField.key}`, attempt); commit((current) => suggestFieldText(current, slide.id, textField.key, attempt)); }}><Icon name="wand" size={13} /> Suggerisci</button> : null}
            <button type="button" className="btn btn--sm btn--ghost" onClick={() => { setActiveField(textField.key); setTab("texts"); setInlineField(null); }} title="Carattere, dimensione, colore, allineamento">Aa Stile</button>
            <span className="spacer" />
            <button type="button" className="btn btn--sm btn--primary" onClick={() => setInlineField(null)}>Fine</button>
          </div>
        </div>
      ) : null}
    </>
  );

  return (
    <div className="social" role="dialog" aria-label="Carosello per i social" style={{ ["--ratio" as string]: ratio }}>
      <header className="social__bar">
        <button type="button" className="btn btn--ghost" onClick={onClose}><Icon name="chevronLeft" size={16} /> Album</button>
        <input className="social__title-input" key={`${carousel.id}:${carousel.name}`} defaultValue={carousel.name} aria-label="Nome del carosello"
          onBlur={(event) => { const value = event.target.value.trim(); if (value && value !== carousel.name) commit((current) => renameCarousel(current, value)); else event.target.value = carousel.name; }}
          onKeyDown={(event) => { if (event.key === "Enter") (event.target as HTMLInputElement).blur(); }} />
        {list.length > 1 ? (
          <select className="select social__select" value={carousel.id} onChange={(event) => { setActiveId(event.target.value); setSelectedId(null); }} aria-label="Altri caroselli di questo album">
            {list.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        ) : null}
        <button type="button" className="btn btn--sm" onClick={() => setCreating(true)} title="Un altro carosello dallo stesso album, scegliendo foto e numero di slide"><Icon name="plus" size={14} /> Nuovo</button>
        <button type="button" className={`btn btn--sm btn--danger${confirmDelete ? " is-armed" : ""}`} onClick={() => {
          if (!confirmDelete) { setConfirmDelete(true); window.setTimeout(() => setConfirmDelete(false), 3000); return; }
          setConfirmDelete(false);
          commitList((current) => current.filter((item) => item.id !== carousel.id));
          setActiveId(null); setSelectedId(null);
        }} title="Elimina questo carosello (l'album non cambia)"><Icon name="trash" size={14} /> {confirmDelete ? "Conferma" : "Elimina"}</button>
        <span className="spacer" />
        <div className="btn-group">
          <button type="button" className="icon-btn" onClick={doUndo} disabled={!canUndo(hist)} aria-label="Annulla (Ctrl/⌘+Z)" title="Annulla (Ctrl/⌘+Z)"><Icon name="undo" /></button>
          <button type="button" className="icon-btn" onClick={doRedo} disabled={!canRedo(hist)} aria-label="Ripeti (Ctrl/⌘+Maiusc+Z)" title="Ripeti (Ctrl/⌘+Maiusc+Z)"><Icon name="redo" /></button>
        </div>
        <Segmented label="Formato" value={carousel.format} onChange={(value) => commit((current) => setFormat(current, value))} options={SOCIAL_FORMATS.map((item) => ({ value: item.id, label: item.label }))} />
        <button type="button" className="btn btn--primary" onClick={() => setExporting(true)} title="Esporta le immagini per Instagram">
          <Icon name="export" size={16} /> Esporta{report && report.warnings > 0 ? <span className="social__badge" title={`${report.warnings} avvisi`}>{report.warnings}</span> : null}
        </button>
      </header>

      {selectionChanged(project, carousel) ? (
        <div className="social__notice" role="status">
          <Icon name="info" size={16} />
          <span>Da quando hai creato questo carosello sono cambiate le stelle o le foto segnate «Per i social». Le foto scelte non si aggiornano da sole: «Riscegli le foto» riparte dalle foto segnate adesso e, se non bastano per le slide, riduce le slide.</span>
          <button type="button" className="btn btn--sm btn--primary" onClick={reselectAll}>Riscegli le foto</button>
          <button type="button" className="btn btn--sm btn--ghost" onClick={() => commit((current) => acceptSelection(current, selectionBasis(project)))}>Tienilo così</button>
        </div>
      ) : null}

      {outsideIds.length > 0 ? (
        <div className="social__notice" role="status">
          <Icon name="info" size={16} />
          <span>
            {outsideIds.length === 1 ? "Una foto in uso non è" : `${outsideIds.length} foto in uso non sono`} tra le foto del carosello
            {hasMarked ? " (non segnate «Per i social» o scartate)" : " (scartate)"}: le scelte automatiche non {outsideIds.length === 1 ? "la" : "le"} userebbero più.
          </span>
          <button type="button" className="btn btn--sm btn--primary" onClick={() => commit((current) => setCarouselPool(current, project, carouselPoolIds(project, current)))}
            title="Mette al loro posto altre foto del carosello; le altre slide non cambiano">Sostituiscile</button>
          {keepableOutside.length > 0 ? (
            <button type="button" className="btn btn--sm btn--ghost" onClick={() => commit((current) => addToPool(current, project, outsidePoolIds(project, current)))}
              title="Le aggiunge alle foto del carosello">Tienile</button>
          ) : null}
        </div>
      ) : null}

      <div className="social__body">
        <aside className="social__side social__side--left" aria-label="Stile">
          <h3>Foto del carosello</h3>
          <div className="social-pool">
            <div className="social-new__minis">
              {poolIds.slice(0, 7).map((id) => <PoolMini key={id} asset={assetOf(id)} />)}
              {poolIds.length > 7 ? <span className="social-new__more">+{poolIds.length - 7}</span> : null}
            </div>
            {carousel.manual ? (
              <p className="muted small social-hint">Le {poolIds.length} foto tra cui scegli per le slide{poolIds.some((id) => !usedNow.has(id)) ? ` (${poolIds.filter((id) => !usedNow.has(id)).length} non ancora usate)` : ""}. Con «Scegli le foto…» ne aggiungi o ne togli.</p>
            ) : (
            <p className="muted small social-hint">
              Le scelte automatiche usano solo queste {poolIds.length} foto{poolIds.some((id) => !usedNow.has(id)) ? ` (${poolIds.filter((id) => !usedNow.has(id)).length} non ancora usate)` : ""}.
              {!hasMarked ? " Nessuna foto è segnata «Per i social»: parte dalle migliori." : poolAdded > 0 ? ` ${poolAdded === 1 ? "Una non è segnata" : `${poolAdded} non sono segnate`} «Per i social»: l'hai aggiunta tu.` : " Sono quelle segnate «Per i social»."}
              {rejectedMarked > 0 ? ` ${rejectedMarked === 1 ? "Una foto segnata è scartata" : `${rejectedMarked} foto segnate sono scartate`} e non entra.` : ""}
            </p>
            )}
            <button type="button" className="btn btn--sm social__full" onClick={() => setPoolDraft(poolIds)} title="Aggiungi o togli foto: il carosello non ne userà altre"><Icon name="plus" size={14} /> Scegli le foto…</button>
          </div>

          <h3>Stile</h3>
          <div className="social-sets">
            {setPreviews.map(({ set, carousel: preview }) => (
              <button key={set.id} type="button" className={`social-set${set.id === carousel.setId ? " is-active" : ""}`} onClick={() => commit((current) => restyle(project, current, set.id))} title={set.note}>
                <SlideView svg={svgOf(preview, 0, `set-${set.id}`)} className="social-set__preview" />
                <strong>{set.label}</strong>
              </button>
            ))}
          </div>
          <p className="muted small social-hint">{setInfo(carousel.setId).note}. Cambiare stile mantiene le foto e i testi.</p>
          {setInfo(carousel.setId).plain || carousel.manual ? null : (
            <>
              <Segmented<"photos" | "promo"> label="Tipo di carosello" value={promoNow ? "promo" : "photos"} onChange={(value) => commit((current) => setCarouselPromo(project, current, value === "promo"))}
                options={[{ value: "photos", label: "Solo foto" }, { value: "promo", label: "Con vendita" }]} />
              <p className="muted small social-hint">{promoNow
                ? "Comprende le slide per presentarti: prenota, domande frequenti, data, recensione, pagine dell'album."
                : "Niente slide di vendita. Le trovi comunque tra i modelli, in «Vendita e contatti»."}</p>
            </>
          )}
          <Switch checked={Boolean(carousel.whole) || Boolean(setInfo(carousel.setId).plain)} onChange={(on) => commit((current) => setWholePhotos(current, on))} label="Non ritagliare le foto" />
          <p className="muted small social-hint">{setInfo(carousel.setId).plain
            ? "Nello stile Minimal le foto sono sempre intere."
            : carousel.whole
              ? "Ogni foto si vede intera dentro il suo spazio, con il fondo della slide attorno, e senza forme tonde o ad arco. Le inquadrature scelte a mano restano; i panorami non cambiano."
              : "Di base i modelli ritagliano la foto per riempire lo spazio. Attivalo per vederle sempre intere."}</p>
          {carousel.manual ? (
            <p className="notice social-hint">Carosello fatto a mano: scegli tu le foto di ogni slide e, solo dopo, il modello. Aggiungi le slide con «Vuota» sotto l'anteprima.</p>
          ) : (
            <>
            <button type="button" className="btn btn--sm social__full" onClick={() => commit((current) => variation(project, current))} title="Stesse foto e stessi testi, ma modelli in un altro ordine e qualche slide specchiata: per non fare sempre lo stesso carosello">
              <Icon name="shuffle" size={14} /> Altra variante
            </button>

            <h3>Numero di slide</h3>
            <div className="social-count">
              <input type="range" min={2} max={MAX_SLIDES} step={1} value={carousel.slides.length} aria-label="Numero di slide"
                onChange={(event) => commit((current) => resizeCarousel(current, project, Number(event.target.value)), "count")} />
              <strong>{carousel.slides.length}</strong>
            </div>
            <p className="muted small social-hint">Instagram ne accetta fino a {MAX_SLIDES}. Si aggiungono e si tolgono prima della chiusura, senza toccare le altre.</p>
            </>
          )}

          <h3>Colori</h3>
          <div className="social-palettes">
            {PALETTES.map((palette) => (
              <button key={palette.id} type="button" className={`social-palette${palette.id === carousel.brand.paletteId ? " is-active" : ""}`} title={palette.label} aria-label={palette.label}
                onClick={() => { const brand = { ...carousel.brand, paletteId: palette.id }; saveBrand(brand); commit((current) => updateBrand(current, { paletteId: palette.id })); }}>
                <span style={{ background: palette.dark }} /><span style={{ background: palette.light }} /><span style={{ background: palette.accent }} /><span style={{ background: palette.soft }} />
              </button>
            ))}
          </div>

          <h3>Caratteri</h3>
          <select className="select social__full" value={carousel.brand.fontPairId} aria-label="Coppia di caratteri" onChange={(event) => { saveBrand({ ...carousel.brand, fontPairId: event.target.value }); commit((current) => updateBrand(current, { fontPairId: event.target.value })); }}>
            {FONT_PAIRS.map((pair) => <option key={pair.id} value={pair.id}>{pair.label}</option>)}
          </select>
          <p className="muted small social-hint">Titoli {fontPairOf(carousel.brand.fontPairId).display.replaceAll("-", " ")}, parole calligrafiche e testi piccoli: tutti inclusi nell'app.</p>

          <h3>Aiuto automatico</h3>
          <Segmented<"slide" | "all"> label="A cosa si applica" value={scope} onChange={setScope}
            options={[{ value: "slide", label: `Slide ${selectedIndex + 1}` }, { value: "all", label: "Tutto il carosello" }]} />
          <button type="button" className="btn btn--sm social__full social-auto" onClick={() => {
            if (scope === "all") { reselectAll(); return; }
            // Una slide sola: mai foto già usate altrove; se non bastano cambia modello, e se non ce ne sono lo dice.
            const next = reselectSlidePhotos(carousel, project, slide.id);
            if (next === carousel) { onStatus(slide.span || slide.free ? "Questa slide (panorama o disposizione libera) non si riscegle da qui." : "Non ci sono altre foto libere tra quelle del carosello: aggiungine con «Scegli le foto…»."); return; }
            commit(() => next);
            const changed = next.slides.find((item) => item.id === slide.id);
            if (changed && changed.templateId !== slide.templateId) onStatus(`Poche foto libere per «${template?.label ?? "questo modello"}»: ho scelto «${templateOf(changed.templateId)?.label ?? "un altro modello"}», che le usa meglio.`);
          }}
            title="Sceglie di nuovo le foto, sempre tra quelle segnate «Per i social»: per una slide mai foto già usate in altre slide (se ne mancano cambia il modello della slide); per tutto il carosello, se le foto non bastano, si riducono le slide. Sostituisce le foto scelte a mano: puoi annullare.">
            <Icon name="wand" size={14} /> Riscegli le foto
          </button>
          <button type="button" className="btn btn--sm social__full social-auto" onClick={() => {
            const key = scope === "all" ? "*" : slide.id;
            const attempt = (suggestions.current.get(`${key}:all`) ?? -1) + 1;
            suggestions.current.set(`${key}:all`, attempt);
            commit((current) => (scope === "all" ? suggestCarouselTexts(current, attempt) : suggestSlideTexts(current, slide.id, attempt)));
          }} title="Propone titoli, parole e frasi dalla libreria editoriale dei fotolibri. Sostituisce i testi attuali: puoi annullare.">
            <Icon name="wand" size={14} /> Suggerisci i testi
          </button>
          <button type="button" className="btn btn--sm social__full social-auto" disabled={repeats.length === 0} onClick={() => commit((current) => dedupeTexts(current, project.projectName))}
            title="Cerca le frasi che compaiono più volte nel carosello e sostituisce le ripetizioni con frasi nuove, diverse da tutte le altre">
            <Icon name="shuffle" size={14} /> Evita frasi ripetute{repeats.length > 0 ? ` (${repeats.length})` : ""}
          </button>
          <p className="muted small social-hint">{scope === "all"
            ? "Agisce su tutte le slide. «Riscegli le foto» usa solo le foto segnate «Per i social» (clic destro in libreria → «Segna come»), prima quelle con più stelle; se non bastano per tutte le slide, le slide si riducono."
            : `Agisce solo sulla slide ${selectedIndex + 1}. Ogni clic propone qualcosa di nuovo.`}</p>

          <h3>Il tuo studio</h3>
          <label className="field"><span className="field__label">Nome</span>
            <input className="input" value={carousel.brand.name} placeholder={project.projectName} onChange={(event) => { saveBrand({ ...carousel.brand, name: event.target.value }); commit((current) => updateBrand(current, { name: event.target.value }), "brand-name"); }} /></label>
          <label className="field"><span className="field__label">Profilo</span>
            <input spellCheck={false} className="input" value={carousel.brand.handle} placeholder="@iltuostudio" onChange={(event) => { saveBrand({ ...carousel.brand, handle: event.target.value }); commit((current) => updateBrand(current, { handle: event.target.value }), "brand-handle"); }} /></label>

          <h3>Testo del post</h3>
          <textarea className="input social__caption" rows={5} maxLength={2200} value={carousel.caption} placeholder="Scrivi qui la didascalia: si salva accanto alle immagini quando esporti."
            onChange={(event) => commit((current) => setCaption(current, event.target.value), "caption")} />
          <span className="field__hint">{carousel.caption.length} / 2200</span>
        </aside>

        <main className="social__stage" aria-label="Anteprima">
          <div className="social__canvas">
            <button type="button" className="icon-btn icon-btn--round social__nav social__nav--prev" disabled={selectedIndex === 0} onClick={() => selectSlide(carousel.slides[selectedIndex - 1].id)} aria-label="Slide precedente"><Icon name="chevronLeft" /></button>
            <div ref={mainRef} className="social-main" onPointerDown={interaction.onPointerDown} onPointerMove={interaction.onPointerMove} onPointerUp={interaction.onPointerUp} onPointerCancel={interaction.onPointerUp}>
              <SlideView svg={mainSvg} className="social-slide--main" />
            </div>
            <button type="button" className="icon-btn icon-btn--round social__nav social__nav--next" disabled={selectedIndex >= carousel.slides.length - 1} onClick={() => selectSlide(carousel.slides[selectedIndex + 1].id)} aria-label="Slide successiva"><Icon name="chevronRight" /></button>
          </div>
          {overlays}
          <div className="social__tools">
            <Segmented<PreviewMode> label="Trascinando una foto nella slide" value={mode} onChange={setMode}
              options={[{ value: "frame", label: "Inquadra" }, { value: "place", label: "Sposta foto" }, { value: "swap", label: "Scambia" }, { value: "text", label: "Testo/grafiche" }]} />
            <button type="button" className={`chip${magnets ? " is-active" : ""}`} aria-pressed={magnets} onClick={() => { const next = !magnets; setMagnets(next); try { localStorage.setItem(MAGNETS_KEY, next ? "1" : "0"); } catch { /* preferenza non salvata */ } }} title="Calamite: spostando o ridimensionando ci si aggancia a centro, margini e altri elementi (Alt = senza)">Calamite</button>
            <button type="button" className={`chip${grid ? " is-active" : ""}`} aria-pressed={grid} onClick={() => setGrid((value) => !value)} title="Mostra centro, terzi e margini della slide">Griglia</button>
            {mode === "text" && selElement ? <button type="button" className="btn btn--sm btn--danger" onClick={() => { commit((current) => hideElement(current, slide.id, selElement.kind, selElement.id)); setSelElement(null); }} title="Toglie l'elemento dalla slide (Canc)"><Icon name="trash" size={13} /> Elimina elemento</button> : null}
            {slide.hidden ? <button type="button" className="btn btn--sm" onClick={() => commit((current) => showHiddenElements(current, slide.id))} title="Rimette gli elementi cancellati">Rimetti eliminati ({slide.hidden.length})</button> : null}
            {mode === "text" && (slide.textOffset || slide.layerOffset) ? <button type="button" className="btn btn--sm" onClick={() => commit((current) => resetMovedElements(current, slide.id))} title="Riporta testi ed elementi al posto del modello, rimettendo anche quelli eliminati">Riporta tutto al posto</button> : null}
            {gestureInfo ? <strong className="social__info">{gestureInfo}</strong> : null}
            <span className="muted small">{mode === "frame" ? "Trascina la foto per inquadrarla, rotella per lo zoom; le maniglie la ridimensionano. Clic su un testo per scriverlo." : mode === "place" ? "Trascina la foto dove vuoi nella slide, anche sopra le altre." : mode === "text" ? "Clicca un elemento per sceglierlo: trascinalo o eliminalo con Canc. Clic su un testo per scriverlo. Le foto non si muovono." : "Trascina una foto su un'altra foto, su uno spazio vuoto o su una slide qui sotto."}</span>
          </div>
          <div className="social__strip-wrap">
            <div className="social__strip" role="listbox" aria-label="Slide del carosello">
              {carousel.slides.map((item, index) => (
                <button key={item.id} type="button" role="option" aria-selected={index === selectedIndex} data-strip-slide={item.id} className={`social__thumb${index === selectedIndex ? " is-selected" : ""}${item.span && item.span.index > 0 ? " is-joined" : ""}${drag?.over?.kind === "slide" && drag.over.slideId === item.id ? " is-drop" : ""}`} onClick={() => selectSlide(item.id)} aria-label={`Slide ${index + 1}`}>
                  <SlideView svg={thumbSvgs[index] ?? ""} className="social-slide--thumb" />
                  <span className="social__num">{index + 1}</span>
                </button>
              ))}
              <div className="social__add">
                <button type="button" className="btn btn--sm" disabled={carousel.slides.length >= MAX_SLIDES} onClick={() => { setAdding(false); afterEdit(addSlide(carousel, project, BLANK_ID, slide.id)); setTab("photos"); }} title="Una slide vuota: scegli tu le foto e il modello viene dopo"><Icon name="plus" size={14} /> Vuota</button>
                {carousel.manual ? null : <button type="button" className="btn btn--sm" disabled={carousel.slides.length >= MAX_SLIDES} onClick={() => setAdding((value) => !value)}><Icon name="plus" size={14} /> Slide</button>}
                <button type="button" className="btn btn--sm" disabled={carousel.slides.length + 2 > MAX_SLIDES} onClick={() => setPicker({ kind: "panorama" })} title="Una foto larga distesa su più slide: invita a scorrere"><Icon name="columns" size={14} /> Panorama</button>
              </div>
            </div>
            <p className="social__count muted small">{carousel.slides.length} {carousel.slides.length === 1 ? "slide" : "slide"} su {MAX_SLIDES} · {format.width} × {format.height} px</p>
            {adding ? (
              <div className="social__tray" role="menu" aria-label="Aggiungi una slide">
                {(() => {
                  const addable = templatesForSet(carousel.setId).filter((candidate) => candidate.id !== "sh-pano" && candidate.id !== BLANK_ID && (candidate.id !== "sh-mockup" || project.spreads.length > 0));
                  const chip = (candidate: (typeof addable)[number]) => (
                    <button key={candidate.id} type="button" className="chip" role="menuitem" title={candidate.note} onClick={() => { setAdding(false); afterEdit(addSlide(carousel, project, candidate.id, slide.id)); }}>{candidate.label}</button>
                  );
                  return (
                    <>
                      {addable.filter((candidate) => !candidate.promo).map(chip)}
                      <span className="social__tray-title muted small">Vendita e contatti</span>
                      {addable.filter((candidate) => candidate.promo).map(chip)}
                    </>
                  );
                })()}
              </div>
            ) : null}
          </div>
        </main>

        <aside className="social__side social__side--right" aria-label="Slide selezionata">
          <div className="social__side-head">
            <h3>Slide {selectedIndex + 1}{template ? <span className="muted"> · {template.label}</span> : null}</h3>
            <div className="btn-group">
              <button type="button" className="icon-btn icon-btn--sm" disabled={selectedIndex === 0} onClick={() => commit((current) => moveSlide(current, slide.id, -1))} aria-label="Sposta prima" title="Sposta prima"><Icon name="chevronLeft" size={14} /></button>
              <button type="button" className="icon-btn icon-btn--sm" disabled={selectedIndex >= carousel.slides.length - 1} onClick={() => commit((current) => moveSlide(current, slide.id, 1))} aria-label="Sposta dopo" title="Sposta dopo"><Icon name="chevronRight" size={14} /></button>
              <button type="button" className="icon-btn icon-btn--sm" disabled={inPanorama || carousel.slides.length >= MAX_SLIDES} onClick={() => afterEdit(duplicateSlide(carousel, slide.id))} aria-label="Duplica la slide" title="Duplica"><Icon name="copy" size={14} /></button>
              <button type="button" className="icon-btn icon-btn--sm icon-btn--danger" disabled={carousel.slides.length <= 2} onClick={() => { const next = removeSlide(carousel, slide.id); commit(() => next); setSelectedId(next.slides[Math.min(selectedIndex, next.slides.length - 1)]?.id ?? null); }} aria-label="Elimina la slide" title="Elimina"><Icon name="trash" size={14} /></button>
            </div>
          </div>

          <div className="social__tabs" role="tablist" aria-label="Cosa modificare in questa slide">
            {([["model", "Modello"], ["photos", "Foto"], ["texts", "Testi"], ["look", "Aspetto"]] as const).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "is-active" : ""} onClick={() => setTab(id)}>{label}</button>
            ))}
          </div>

          {tab !== "model" ? null : inPanorama ? (
            <p className="notice social-hint">Questa slide è la parte {slide.span!.index + 1} di {slide.span!.count} di un <strong>panorama</strong>: la foto continua da una slide all'altra. Cambiando foto cambia su tutte le parti; spostarla o eliminarla riguarda l'intero panorama.</p>
          ) : (
            <>
              {(() => {
                const tileButton = (tile: (typeof tiles)[number]) => (
                  <button key={tile.template.id} type="button" className={`social-tile${tile.template.id === slide.templateId ? " is-active" : ""}`} onClick={() => commit((current) => (slide.free ? applyTemplateToPhotos(current, slide.id, tile.template.id, (assetId) => env.photos.get(assetId)?.aspect) : setSlideTemplate(current, project, slide.id, tile.template.id)))} title={tile.template.note}>
                    <SlideView svg={tileSvgs[tiles.indexOf(tile)] ?? ""} className="social-slide--tile" />
                    <span>{tile.template.label}</span>
                  </button>
                );
                const promoTiles = tiles.filter((tile) => tile.template.promo);
                if (slide.free) {
                  const count = photoCountOf(slide);
                  return (
                    <>
                      <h4>Modelli per {count === 1 ? "1 foto" : `${count} foto`}</h4>
                      {count === 0 ? (
                        <p className="notice social-hint">La slide è vuota. Nella scheda <strong>Foto</strong> scegli le foto che vuoi: quando ci sono, qui compaiono i modelli adatti a quante sono.</p>
      ) : tiles.length === 0 ? (
                        <p className="notice social-hint">Per {count} foto non ci sono modelli: lascia la disposizione libera, oppure sposta qualche foto in un'altra slide.</p>
                      ) : (
                        <>
                          <p className="muted small social-hint">Le tue foto restano quelle, nell'ordine in cui le hai messe; il modello decide solo come stanno nella slide. Dalla scheda Foto torni alla disposizione libera.</p>
                          {tiles.some((tile) => isOwnTemplate(carousel, tile.template)) ? <div className="social-tiles">{tiles.filter((tile) => isOwnTemplate(carousel, tile.template)).map(tileButton)}</div> : null}
                          {tiles.some((tile) => !isOwnTemplate(carousel, tile.template)) ? (
                            <>
                              <h4>Altri stili</h4>
                              <div className="social-tiles">{tiles.filter((tile) => !isOwnTemplate(carousel, tile.template)).map(tileButton)}</div>
                            </>
                          ) : null}
                        </>
                      )}
                    </>
                  );
                }
                return (
                  <>
                    <h4>Modello</h4>
                    <div className="social-tiles">{tiles.filter((tile) => !tile.template.promo).map(tileButton)}</div>
                    {promoTiles.length > 0 ? (
                      <>
                        <h4>Vendita e contatti</h4>
                        <p className="muted small social-hint">Prenota, domande frequenti, data, recensione, elenchi: per quando il carosello deve anche presentarti.</p>
                        <div className="social-tiles">{promoTiles.map(tileButton)}</div>
                      </>
                    ) : null}
                  </>
                );
              })()}
            </>
          )}

          {tab !== "photos" || (template && !template.needsSpread) ? null : (
            <>
              <h4>Pagine dell'album</h4>
              {([1, 2] as const).map((which) => (
                <select key={which} className="select social__full social__spread-select" value={(which === 1 ? slide.spreadId : slide.spreadId2) ?? ""} aria-label={which === 1 ? "Prima doppia pagina" : "Seconda doppia pagina (facoltativa)"}
                  onChange={(event) => commit((current) => setSlideSpread(current, slide.id, which, event.target.value || null))}>
                  <option value="">{which === 1 ? "Scegli la doppia pagina…" : "Seconda doppia pagina (facoltativa)"}</option>
                  {project.spreads.map((spread, index) => <option key={spread.id} value={spread.id}>Doppia pagina {index + 1}</option>)}
                </select>
              ))}
              <p className="muted small social-hint">Con due doppie pagine, nei formati alti si mostrano impilate.</p>
            </>
          )}

          {tab === "photos" && !inPanorama && template ? (
            <SocialFreePanel
              slide={slide} selected={framingSlot} onSelect={setActiveSlot} assetOf={assetOf} available={availablePhotos} hasMarked={hasMarked} manual={carousel.manual}
              onEnter={() => commit((current) => enterFreeMode(current, slide.id, mainLayers))}
              onLeave={() => commit((current) => leaveFreeMode(current, slide.id))}
              onPatch={(frameId, patch, key) => commit((current) => setFreeFrame(current, slide.id, frameId, patch), key)}
              onRemove={(frameId) => commit((current) => removeFreeFrame(current, slide.id, frameId))}
              onReorder={(frameId, to) => commit((current) => reorderFreeFrame(current, slide.id, frameId, to))}
              onAdd={(assetId) => commit((current) => addPhotosToSlide(current, slide.id, [assetId], (id) => env.photos.get(id)?.aspect))}
              onTidy={() => commit((current) => tidySlide(current, slide.id, (id) => env.photos.get(id)?.aspect))}
              onUseHere={(assetId) => commit((current) => replacePhoto(current, slide.id, framingSlot, assetId))}
              onPick={(index) => setPicker({ kind: "slot", slideId: slide.id, slot: index })}
            />
          ) : null}

          {tab === "photos" && template && !slide.free && template.slots.length > 0 ? (
            <>
              <h4>{inPanorama ? "Foto del panorama" : "Foto"}</h4>
              <div className="social-slots">
                {(inPanorama ? [slide.photos[0] ?? null] : slide.photos).map((assetId, slot) => (
                  <SlotThumb key={slot} asset={assetOf(assetId)} label={inPanorama ? "Panorama" : `Foto ${slot + 1}`} slot={slot}
                    dropping={drag?.over?.kind === "slot" && drag.over.slideId === slide.id && drag.over.slot === slot}
                    onDragBegin={inPanorama || !assetId ? undefined : (pointer) => startDrag(slot, assetId, pointer, false)}
                    onPick={() => setPicker({ kind: "slot", slideId: slide.id, slot })}
                    onClear={inPanorama ? undefined : () => commit((current) => replacePhoto(current, slide.id, slot, null))} />
                ))}
              </div>
              {hasFramingPhoto ? (
                <SocialFraming slide={slide} slot={framingSlot} onSlot={setActiveSlot} shapeLocked={inPanorama}
                  onChange={(patch, key) => commit((current) => setSlideFraming(current, slide.id, framingSlot, patch), key)} />
              ) : null}
            </>
          ) : null}

          {template && tab === "texts" ? (
            <>
              <SocialTextFields
                slide={slide} template={template} brand={carousel.brand} albumName={project.projectName} tone={toneNow}
                activeField={activeField} onActiveField={setActiveField}
                onText={(key, value) => commit((current) => setSlideText(current, slide.id, key, value), `t:${slide.id}:${key}`)}
                onReset={(key) => commit((current) => resetSlideText(current, slide.id, key))}
                repeatOf={Object.fromEntries(repeats.filter((repeat) => repeat.slideIndex === selectedIndex).map((repeat) => [repeat.key, repeat.firstIndex + 1]))}
                moved={slide.textOffset ? Object.keys(slide.textOffset) : []}
                onResetPosition={(key) => commit((current) => setTextOffset(current, slide.id, key, null))}
                onStyle={(key, patch) => commit((current) => setSlideTextStyle(current, slide.id, key, patch), patch && "scale" in patch ? `style:${slide.id}:${key}` : undefined)}
                onSuggest={(key) => { const attempt = (suggestions.current.get(`${slide.id}:${key}`) ?? -1) + 1; suggestions.current.set(`${slide.id}:${key}`, attempt); commit((current) => suggestFieldText(current, slide.id, key, attempt)); }}
                onSuggestAll={() => { const attempt = (suggestions.current.get(`${slide.id}:*`) ?? -1) + 1; suggestions.current.set(`${slide.id}:*`, attempt); commit((current) => suggestSlideTexts(current, slide.id, attempt)); }}
              />
            </>
          ) : null}

          {template && tab === "look" ? (
            <>
              <h4>Fondo</h4>
              <Segmented<"auto" | Tone> label="Fondo della slide" value={slide.tone ?? "auto"} onChange={(value) => commit((current) => setSlideTone(current, slide.id, value === "auto" ? undefined : value))}
                options={[{ value: "auto", label: "Del modello" }, { value: "dark", label: "Scuro" }, { value: "light", label: "Chiaro" }]} />
              {inPanorama ? null : (
                <>
                  <h4>Disposizione</h4>
                  <Segmented<"normal" | "mirror"> label="Disposizione della slide" value={slide.flip ? "mirror" : "normal"} onChange={(value) => commit((current) => setSlideFlip(current, slide.id, value === "mirror"))}
                    options={[{ value: "normal", label: "Normale" }, { value: "mirror", label: "Specchiata" }]} />
                  <p className="muted small social-hint">Specchiata scambia destra e sinistra: lo stesso modello, con un altro aspetto.</p>
                </>
              )}
            </>
          ) : null}
        </aside>
      </div>

      {picker ? (
        <SocialPhotoPicker
          project={project}
          title={picker.kind === "panorama" ? "Scegli la foto da distendere su più slide" : "Scegli la foto"}
          used={usedNow}
          wideOnly={picker.kind === "panorama"}
          onClose={() => setPicker(null)}
          onPick={(assetId) => {
            if (picker.kind === "panorama") { setPicker(null); afterEdit(addPanorama(addToPool(carousel, project, [assetId]), assetId, Number(panoCount), slide.id)); return; }
            commit((current) => {
              const base = addToPool(current, project, [assetId]);
              const target = base.slides.find((item) => item.id === picker.slideId);
              return target?.free ? (target.free[picker.slot] ? setFreeFramePhoto(base, picker.slideId, target.free[picker.slot].id, assetId) : base) : replacePhoto(base, picker.slideId, picker.slot, assetId);
            });
            setPicker(null);
          }}
          footer={picker.kind === "panorama" ? (
            <div className="social-pick__pano">
              <span className="muted small">Su quante slide? Più slide chiedono una foto più larga.</span>
              <Segmented<"2" | "3" | "4"> label="Slide del panorama" value={panoCount} onChange={setPanoCount} options={[{ value: "2", label: "2" }, { value: "3", label: "3" }, { value: "4", label: "4" }]} />
            </div>
          ) : null}
        />
      ) : null}

      {poolDraft ? (
        <SocialPhotoPicker project={project} title="Foto del carosello" used={new Set(poolDraft)} onClose={() => setPoolDraft(null)}
          onPick={(assetId) => setPoolDraft((current) => (current ? (current.includes(assetId) ? current.filter((id) => id !== assetId) : [...current, assetId]) : current))}
          footer={(
            <div className="social-pick__pano">
              <span className="muted small">{poolDraft.length} {poolDraft.length === 1 ? "foto" : "foto"}. Clic su una foto per aggiungerla o toglierla. Una foto tolta che è già in una slide viene sostituita da un'altra dell'elenco.</span>
              <button type="button" className="btn btn--primary btn--sm" disabled={poolDraft.length === 0} onClick={() => { const next = poolDraft; setPoolDraft(null); commit((current) => setCarouselPool(current, project, next)); }}>Fatto</button>
            </div>
          )} />
      ) : null}

      {creating ? <SocialNewDialog project={project} name={`Carosello ${list.length + 1}`} setId={carousel.setId} onCancel={() => setCreating(false)}
        onCreate={(created) => { setCreating(false); commitList((current) => [...current, created]); setActiveId(created.id); setSelectedId(null); }} /> : null}
      {exporting ? <SocialExportDialog project={project} carousel={carousel} onClose={() => setExporting(false)} onStatus={onStatus} onGoTo={(index) => setSelectedId(carousel.slides[index]?.id ?? null)} /> : null}
    </div>
  );
}

