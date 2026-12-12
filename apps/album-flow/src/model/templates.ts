import type { AlbumArea, AlbumAssetV2, AlbumSpread, AreaTemplate, FreeFrame, LayoutNode, SheetSpec, TemplateTarget } from "@photo-tools/shared-types";
import { BEHIND_LEVEL, areaOuterRects, insetRect, layoutCells, type Rect } from "../engine/geometry";
import { cropFraction, generateLayoutsCached } from "../engine/generate";
import { applyShape, countLeaves, leaf, leafIds, shapeOfTree, split } from "../engine/tree";
import { newId } from "./ids";
import { MAX_ITEMS_PER_AREA } from "./defaults";
import { alignedForFit, areaGeometry, assetMap, effectiveAspect, hasFreeLayout, mapSpread, nowIso, normalizeArea, replaceArea, touch, findItem, type Project } from "./project";

/**
 * Template disegnati dall'utente: si salvano nel computer (valgono per tutti gli album), si riconoscono dal numero di foto e
 * dal tipo di area, e il motore li propone scegliendo per ogni cella la foto che ritaglia meno.
 */

export const TEMPLATE_STORAGE_KEY = "filex.albumFlow.v2.templates";
export const MAX_TEMPLATES = 200;
/** Fino a questo numero di foto si provano tutte le assegnazioni foto → cella (7! = 5040). */
const PERMUTATION_LIMIT = 7;

export const TARGET_LABELS: Record<TemplateTarget, string> = { page: "Pagina", full: "Foglio intero", third: "Un terzo", "two-thirds": "Due terzi" };

/** Tipo di area di uno spread: pagina (metà), foglio intero, un terzo o due terzi. */
export function templateTarget(spread: Pick<AlbumSpread, "split">, areaIndex: number): TemplateTarget {
  switch (spread.split) {
    case "full": return "full";
    case "half": return "page";
    case "third": return areaIndex === 0 ? "third" : "two-thirds";
    default: return areaIndex === 0 ? "two-thirds" : "third";
  }
}

/** Rettangolo utile (mm) in cui si disegna e si applica un template di quel tipo, con lo stile dato. */
export function targetInner(sheet: Pick<SheetSpec, "widthCm" | "heightCm">, target: TemplateTarget, paddingCm: number): Rect {
  const outer = target === "full" ? areaOuterRects(sheet, "full")[0]
    : target === "page" ? areaOuterRects(sheet, "half")[0]
    : target === "third" ? areaOuterRects(sheet, "third")[0]
    : areaOuterRects(sheet, "third")[1];
  return insetRect(outer, paddingCm * 10);
}

// ---------------------------------------------------------------------------
// Controlli e salvataggio
// ---------------------------------------------------------------------------

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));

/**
 * Misure (frazione dell'area utile) di una nuova cornice libera con il rapporto `aspect` (larghezza/altezza della foto)
 * su un'area con rapporto `canvasRatio`: le proporzioni sono sempre quelle chieste, anche su un foglio molto largo.
 */
export function frameForAspect(aspect: number, canvasRatio: number): { w: number; h: number } {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const safeCanvas = Number.isFinite(canvasRatio) && canvasRatio > 0 ? canvasRatio : 1;
  let h = 0.7;
  let w = (h * safeAspect) / safeCanvas;
  if (w > 0.6) {
    w = 0.6;
    h = (w * safeCanvas) / safeAspect;
  }
  return { w, h };
}

export type StackMove = "front" | "back" | "forward" | "backward";

/**
 * Cambia la sovrapposizione di una cornice (in primo piano, in fondo, o di un livello alla volta) e restituisce
 * tutte le cornici con i livelli rinumerati 0…n-1, così i livelli non crescono né scendono sotto zero a ogni clic.
 */
export function restackFrames<T extends { id: string; z: number }>(frames: readonly T[], id: string, move: StackMove): T[] {
  const order = frames.map((frame, index) => ({ frame, index })).sort((a, b) => a.frame.z - b.frame.z || a.index - b.index).map((entry) => entry.frame.id);
  const at = order.indexOf(id);
  if (at < 0) return [...frames];
  order.splice(at, 1);
  const target = move === "front" ? order.length : move === "back" ? 0 : move === "forward" ? Math.min(order.length, at + 1) : Math.max(0, at - 1);
  order.splice(target, 0, id);
  return frames.map((frame) => ({ ...frame, z: order.indexOf(frame.id) }));
}

export function sanitizeFrame(frame: FreeFrame): FreeFrame {
  // Fino a 3 volte l'area: una foto libera può diventare più grande della sua pagina (per esempio uno sfondo che passa anche sull'altra metà del foglio).
  const w = Number(clamp(frame.w, 0.04, 3).toFixed(5));
  const h = Number(clamp(frame.h, 0.04, 3).toFixed(5));
  // Una foto libera può uscire in parte dall'area (come i testi), ma almeno un quarto resta dentro: i limiti si calcolano
  // sulla misura già arrotondata e la posizione si arrotonda verso l'interno, così l'arrotondamento non la spinge fuori.
  const inside = (value: number, size: number) => {
    const low = -0.75 * size;
    const high = 1 - 0.25 * size;
    const rounded = Number(clamp(value, low, high).toFixed(5));
    return rounded < low ? Math.ceil(low * 1e5) / 1e5 : rounded > high ? Math.floor(high * 1e5) / 1e5 : rounded;
  };
  return {
    x: inside(frame.x, w),
    y: inside(frame.y, h),
    w,
    h,
    rotation: Number(clamp(frame.rotation, -180, 180).toFixed(2)),
    z: Math.round(clamp(frame.z, -1000, 1000)),
  };
}

/** Un template valido o null: nome, tipo, numero di foto coerente con la forma o con le cornici. */
export function sanitizeTemplate(raw: unknown): AreaTemplate | null {
  if (!raw || typeof raw !== "object") return null;
  const t = raw as Partial<AreaTemplate>;
  if (typeof t.id !== "string" || typeof t.name !== "string" || !t.name.trim()) return null;
  if (t.kind !== "tree" && t.kind !== "free") return null;
  if (!(["page", "full", "third", "two-thirds"] as const).includes(t.target as TemplateTarget)) return null;
  const base = { id: t.id, name: t.name.trim().slice(0, 60), target: t.target as TemplateTarget, createdAt: typeof t.createdAt === "string" ? t.createdAt : nowIso() };
  if (t.kind === "tree") {
    if (!t.shape) return null;
    const count = countLeaves(t.shape);
    if (count < 1 || count > MAX_ITEMS_PER_AREA) return null;
    return { ...base, kind: "tree", count, shape: shapeOfTree(t.shape) };
  }
  if (!Array.isArray(t.frames) || t.frames.length < 1 || t.frames.length > MAX_ITEMS_PER_AREA) return null;
  const frames = t.frames.map((frame) => sanitizeFrame(frame as FreeFrame));
  return { ...base, kind: "free", count: frames.length, frames };
}

function storage(): Storage | null {
  try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
}

export function loadTemplates(): AreaTemplate[] {
  try {
    const raw = storage()?.getItem(TEMPLATE_STORAGE_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as unknown;
    return Array.isArray(list) ? list.map(sanitizeTemplate).filter((item): item is AreaTemplate => item !== null).slice(0, MAX_TEMPLATES) : [];
  } catch { return []; }
}

export function saveTemplates(list: readonly AreaTemplate[]): boolean {
  try { storage()?.setItem(TEMPLATE_STORAGE_KEY, JSON.stringify(list.slice(0, MAX_TEMPLATES))); return true; } catch { return false; }
}

/** Aggiunge o sostituisce (stesso id) un template; il nome è reso unico per tipo. */
export function upsertTemplate(list: readonly AreaTemplate[], template: AreaTemplate): AreaTemplate[] {
  const clean = sanitizeTemplate(template);
  if (!clean) throw new Error("Template non valido: servono un nome e almeno una foto.");
  const others = list.filter((item) => item.id !== clean.id);
  let name = clean.name;
  for (let n = 2; others.some((item) => item.target === clean.target && item.name.toLocaleLowerCase() === name.toLocaleLowerCase()); n += 1) name = `${clean.name} (${n})`;
  if (others.length >= MAX_TEMPLATES) throw new Error(`Puoi salvare al massimo ${MAX_TEMPLATES} template.`);
  const next = { ...clean, name };
  const index = list.findIndex((item) => item.id === clean.id);
  return index >= 0 ? list.map((item) => (item.id === clean.id ? next : item)) : [...list, next];
}

export function removeTemplate(list: readonly AreaTemplate[], templateId: string): AreaTemplate[] {
  return list.filter((item) => item.id !== templateId);
}

export function createTemplateId(): string {
  return newId("tpl");
}

// ---------------------------------------------------------------------------
// Celle di un template e abbinamento con le foto
// ---------------------------------------------------------------------------

/** Rettangoli (mm) delle celle di un template dentro l'area utile, nell'ordine di lettura. */
export function templateCells(template: AreaTemplate, inner: Rect, gapMm: number): Array<{ rect: Rect; rotation: number; z: number }> {
  if (template.kind === "free") {
    return (template.frames ?? []).map((frame) => ({ rect: { x: inner.x + frame.x * inner.w, y: inner.y + frame.y * inner.h, w: frame.w * inner.w, h: frame.h * inner.h }, rotation: frame.rotation, z: frame.z }));
  }
  if (!template.shape) return [];
  const ids = Array.from({ length: template.count }, (_, index) => `t${index}`);
  const tree = applyShape(template.shape, ids);
  return tree ? layoutCells(tree, inner, gapMm).cells.map((cell) => ({ rect: cell.rect, rotation: 0, z: 0 })) : [];
}

export interface TemplateMatch {
  template: AreaTemplate;
  /** order[i] = indice (nell'ordine attuale delle foto dell'area) della foto che va nella cella i. */
  order: number[];
  /** Perdita media di ritaglio (0 = nessuna): più basso è meglio. */
  cost: number;
}

function permutations(n: number): number[][] {
  const out: number[][] = [];
  const walk = (prefix: number[], rest: number[]) => {
    if (rest.length === 0) { out.push(prefix); return; }
    rest.forEach((value, index) => walk([...prefix, value], [...rest.slice(0, index), ...rest.slice(index + 1)]));
  };
  walk([], Array.from({ length: n }, (_, index) => index));
  return out;
}

/** Assegna a ogni cella la foto che ritaglia meno, a parità preferendo l'ordine attuale delle foto. */
export function bestAssignment(cellAspects: readonly number[], photoAspects: readonly number[], keepOrder = false): { order: number[]; cost: number } {
  const n = cellAspects.length;
  const identity = Array.from({ length: n }, (_, index) => index);
  const costOf = (order: readonly number[]) => order.reduce((sum, photo, cell) => sum + cropFraction(cellAspects[cell], photoAspects[photo]), 0) / Math.max(1, n);
  if (keepOrder || n > PERMUTATION_LIMIT || n !== photoAspects.length) return { order: identity, cost: n === photoAspects.length ? costOf(identity) : 1 };
  let best = identity;
  let bestScore = costOf(identity);
  for (const order of permutations(n)) {
    const displacement = order.reduce((sum, photo, cell) => sum + Math.abs(photo - cell), 0) / Math.max(1, n * n);
    const score = costOf(order) + displacement * 0.02;
    if (score < bestScore - 1e-9) { best = order; bestScore = score; }
  }
  return { order: best, cost: costOf(best) };
}

function itemAspects(area: AlbumArea, assets: ReadonlyMap<string, AlbumAssetV2>): number[] {
  return area.items.map((item) => effectiveAspect(item, assets.get(item.assetId)));
}

/** Template adatti a un'area (stesso tipo e numero di foto), dal migliore. */
export function matchTemplates(project: Project, spread: AlbumSpread, areaIndex: number, templates: readonly AreaTemplate[]): TemplateMatch[] {
  const area = spread.areas[areaIndex];
  if (!area || area.items.length === 0) return [];
  const target = templateTarget(spread, areaIndex);
  const geometry = areaGeometry(project, spread, areaIndex);
  const photos = itemAspects(area, assetMap(project));
  const locked = area.items.some((item) => item.locked);
  const matches: TemplateMatch[] = [];
  for (const template of templates) {
    if (template.target !== target || template.count !== area.items.length) continue;
    const cells = templateCells(template, geometry.inner, geometry.gapMm);
    if (cells.length !== photos.length) continue;
    const { order, cost } = bestAssignment(cells.map((cell) => cell.rect.w / Math.max(cell.rect.h, 0.001)), photos, locked);
    matches.push({ template, order, cost });
  }
  return matches.sort((a, b) => a.cost - b.cost);
}

/** Albero «di riserva» per una disposizione libera: una catena di foglie nell'ordine delle foto. */
function chainTree(ids: readonly string[]): LayoutNode {
  return ids.slice(1).reduce<LayoutNode>((acc, id) => split("row", 0.5, acc, leaf(id)), leaf(ids[0]));
}

/** Applica un template a un'area: foto riordinate secondo l'abbinamento, inquadrature conservate. */
export function templateArea(area: AlbumArea, template: AreaTemplate, order?: readonly number[]): AlbumArea | null {
  if (area.items.length !== template.count) return null;
  const chosen = order && order.length === area.items.length && new Set(order).size === order.length ? order : area.items.map((_, index) => index);
  const items = chosen.map((index) => area.items[index]);
  const ids = items.map((item) => item.id);
  if (template.kind === "tree") {
    const layout = template.shape ? applyShape(template.shape, ids) : null;
    return layout ? normalizeArea({ ...area, items, layout, seed: 0, free: undefined }) : null;
  }
  if (!template.frames || template.frames.length !== ids.length) return null;
  const free = Object.fromEntries(ids.map((id, index) => [id, sanitizeFrame(template.frames![index])]));
  return normalizeArea({ ...area, items, layout: chainTree(ids), seed: 0, free });
}

/**
 * Rifinisce un'area a cui è stato appena applicato un template, con le misure vere della pagina:
 * - ad albero: in «foto intera» (o con forme scelte) le divisioni si regolano perché le foto risultino allineate, come per i layout calcolati;
 * - libero: l'albero di riserva diventa il layout calcolato migliore per quelle foto, così «Torna al layout automatico» non mostra una fila di strisce.
 */
export function finishTemplateArea(project: Project, spread: AlbumSpread, areaIndex: number, next: AlbumArea): AlbumArea {
  const { inner, gapMm } = areaGeometry(project, replaceArea(spread, areaIndex, { ...next, free: undefined }), areaIndex);
  if (!hasFreeLayout(next)) return alignedForFit(project, next, inner, gapMm);
  const assets = assetMap(project);
  const best = generateLayoutsCached(next.items.map((item) => ({ id: item.id, aspect: effectiveAspect(item, assets.get(item.assetId)) })), { rect: inner, gapMm, limit: 1 })[0];
  return best ? normalizeArea({ ...next, layout: best.tree }) : next;
}

export function applyTemplate(project: Project, spreadId: string, areaIndex: number, template: AreaTemplate, order?: readonly number[]): Project {
  return mapSpread(project, spreadId, (spread) => {
    const area = spread.areas[areaIndex];
    if (!area || spread.done || area.locked) return spread;
    const next = templateArea(area, template, order);
    return next ? replaceArea(spread, areaIndex, finishTemplateArea(project, spread, areaIndex, next)) : spread;
  });
}

/** Il layout attuale di un'area diventa un template (ad albero, oppure libero se l'area lo è già). */
export function templateFromArea(project: Project, spreadId: string, areaIndex: number, name: string): AreaTemplate | null {
  const spread = project.spreads.find((candidate) => candidate.id === spreadId);
  const area = spread?.areas[areaIndex];
  if (!spread || !area?.layout || area.items.length === 0) return null;
  const base = { id: createTemplateId(), name: name.trim() || `Template ${area.items.length} foto`, target: templateTarget(spread, areaIndex), count: area.items.length, createdAt: nowIso() };
  if (hasFreeLayout(area)) return sanitizeTemplate({ ...base, kind: "free", frames: area.items.map((item) => area.free![item.id]) });
  return sanitizeTemplate({ ...base, kind: "tree", shape: shapeOfTree(area.layout) });
}

// ---------------------------------------------------------------------------
// Cornici libere dentro l'album
// ---------------------------------------------------------------------------

/**
 * Cambia posizione, misure o rotazione della cornice di una foto in una disposizione libera.
 * Con il layout della pagina bloccato (lucchetto) le foto restano ferme: si possono solo sostituire o scambiare.
 */
export function setFrame(project: Project, itemId: string, change: Partial<FreeFrame>): Project {
  const found = findItem(project, itemId);
  if (!found || !hasFreeLayout(found.area) || found.item.locked || found.area.locked) return project;
  const old = found.area.free![itemId];
  const next = sanitizeFrame({ ...old, ...change });
  if (JSON.stringify(next) === JSON.stringify(old)) return project;
  return touch({
    ...project,
    spreads: project.spreads.map((spread) => (spread.id !== found.spread.id ? spread : replaceArea(spread, found.areaIndex, { ...found.area, free: { ...found.area.free!, [itemId]: next } }))),
  });
}

/**
 * Porta una foto davanti a tutte le altre (o dietro) in una disposizione libera. Contano le foto libere di tutto lo spread, così una foto
 * che sborda nell'altra pagina va davvero sopra (o sotto) anche a quelle; «dietro» la porta anche sotto le foto dei layout automatici
 * (vedi `paintOrder`, lo stesso ordine a schermo e nell'esportazione).
 */
export function reorderFrame(project: Project, itemId: string, where: "front" | "back"): Project {
  const found = findItem(project, itemId);
  if (!found || !hasFreeLayout(found.area)) return project;
  const levels = found.spread.areas.filter((area) => hasFreeLayout(area)).flatMap((area) => area.items.filter((item) => item.id !== itemId).map((item) => area.free![item.id].z));
  const own = found.area.free![itemId].z;
  // Già davanti (o dietro) a tutte: nessun cambio, così i livelli non crescono a ogni clic.
  if (where === "front") return own > BEHIND_LEVEL && levels.every((level) => own > level) ? project : setFrame(project, itemId, { z: Math.max(BEHIND_LEVEL + 1, ...levels.map((level) => level + 1)) });
  return own <= BEHIND_LEVEL && levels.every((level) => own < level) ? project : setFrame(project, itemId, { z: Math.min(BEHIND_LEVEL, ...levels.map((level) => level - 1)) });
}

/**
 * Cornici libere di una pagina portate su una pagina di altre misure (scambio delle pagine, un terzo ↔ due terzi, margini diversi):
 * la composizione si riduce o si ingrandisce in modo uniforme e resta centrata, così ogni foto mantiene le sue proporzioni.
 */
export function refitFrames(free: Record<string, FreeFrame>, from: Rect, to: Rect): Record<string, FreeFrame> {
  if (from.w <= 0 || from.h <= 0 || to.w <= 0 || to.h <= 0) return free;
  const scale = Math.min(to.w / from.w, to.h / from.h);
  const offsetX = (to.w - from.w * scale) / 2;
  const offsetY = (to.h - from.h * scale) / 2;
  if (Math.abs(scale - 1) < 1e-9 && Math.abs(offsetX) < 1e-9 && Math.abs(offsetY) < 1e-9) return free;
  return Object.fromEntries(Object.entries(free).map(([id, frame]) => [id, sanitizeFrame({
    ...frame,
    x: (offsetX + frame.x * from.w * scale) / to.w,
    y: (offsetY + frame.y * from.h * scale) / to.h,
    w: (frame.w * from.w * scale) / to.w,
    h: (frame.h * from.h * scale) / to.h,
  })]));
}

/** Foto della disposizione libera dalla più in primo piano alla più in fondo (per capire chi sta sopra). */
export function stackOrder(area: AlbumArea): string[] {
  if (!hasFreeLayout(area)) return leafIds(area.layout);
  return [...area.items].sort((a, b) => area.free![b.id].z - area.free![a.id].z).map((item) => item.id);
}

// ---------------------------------------------------------------------------
// Auto Build con i template dell'utente
// ---------------------------------------------------------------------------

/** Perdita media di ritaglio dell'area com'è ora. */
export function areaCost(project: Project, spread: AlbumSpread, areaIndex: number): number {
  const area = spread.areas[areaIndex];
  if (!area || area.items.length === 0) return 0;
  const photos = itemAspects(area, assetMap(project));
  const cells = areaGeometry(project, spread, areaIndex).cells;
  return cells.reduce((sum, cell, index) => sum + cropFraction(cell.rect.w / Math.max(cell.rect.h, 0.001), photos[index]), 0) / cells.length;
}

/**
 * Dopo l'impaginazione automatica, dove un template dell'utente si adatta (stesso tipo e numero di foto) e ritaglia quasi
 * quanto il layout calcolato (entro `tolerance`) lo si usa al posto del layout automatico.
 */
export function applyTemplatesToAlbum(project: Project, templates: readonly AreaTemplate[], tolerance = 0.1, onlySpreadIds?: ReadonlySet<string>): { project: Project; applied: number } {
  if (templates.length === 0) return { project, applied: 0 };
  let next = project;
  let applied = 0;
  for (const spread of project.spreads) {
    if (spread.done || (onlySpreadIds && !onlySpreadIds.has(spread.id))) continue;
    spread.areas.forEach((area, areaIndex) => {
      if (area.items.length === 0 || area.locked) return;
      const current = next.spreads.find((candidate) => candidate.id === spread.id)!;
      const [best] = matchTemplates(next, current, areaIndex, templates);
      if (!best || best.cost > areaCost(next, current, areaIndex) + tolerance) return;
      const after = applyTemplate(next, spread.id, areaIndex, best.template, best.order);
      if (after !== next) { next = after; applied += 1; }
    });
  }
  return { project: next, applied };
}
