import type { AlbumArea, AlbumAssetV2, AlbumSpread } from "@photo-tools/shared-types";
import { alignFactor, layoutCells } from "../engine/geometry";
import { generateLayoutsCached } from "../engine/generate";
import { naturalRatios } from "../engine/tree";
import { areaCandidates, relayoutArea, sanitizeStyle, setAreaStyle } from "../model/areas";
import { placeItem } from "../model/placement";
import { areaGeometry, createArea, createItem, itemAspect, mapSpread, naturalOptions, normalizeArea, nowIso, placementStyle, type Project } from "../model/project";
import { AgentError, checkRevision, refuseProtected, isProtectedSpread, spreadAt } from "./guards";

export type PageName = "left" | "right" | "full";

type Rect = { x: number; y: number; w: number; h: number };

export interface PageReport {
  /** Quota della pagina non coperta da foto (0-1), compresi margine e spazi. */
  white: number;
  /** Quota della pagina occupata da ogni foto (0-1), nell'ordine della pagina. */
  shares: Array<{ assetId: string; share: number }>;
}

/** Quanto spazio prende davvero ogni foto di una pagina, come la disegna Album Flow. */
export function pageReport(project: Project, spread: AlbumSpread, areaIndex: number): PageReport {
  const area = spread.areas[areaIndex];
  const { outer, cells } = areaGeometry(project, spread, areaIndex);
  const assets = new Map(project.assets.map((asset) => [asset.id, asset]));
  const page = outer.w * outer.h;
  const shares = area.items.map((item) => {
    const cell = cells.find((candidate) => candidate.itemId === item.id);
    if (!cell) return { assetId: item.assetId, share: 0 };
    const { content } = placeItem(cell.rect, item, assets.get(item.assetId), placementStyle(area, cell), null, cell.anchor);
    return { assetId: item.assetId, share: (content.w * content.h) / page };
  });
  return { white: Math.max(0, 1 - shares.reduce((sum, entry) => sum + entry.share, 0)), shares };
}

/** Fino a qui si provano anche gli altri ordini delle foto nella pagina. */
const MAX_REORDERED = 6;
/** Ordini provati al massimo: con tante proporzioni diverse sarebbero centinaia e l'app si fermerebbe. */
const MAX_ORDERS = 24;
/** Bianco in più che si accetta pur di tenere l'ordine di lettura chiesto. */
const ORDER_TOLERANCE = 0.02;

/** Gli ordini diversi per forma delle foto (il primo è quello chiesto); la protagonista conta come forma a sé. */
function orders(assets: readonly AlbumAssetV2[], heroId: string | undefined): AlbumAssetV2[][] {
  if (assets.length > MAX_REORDERED) return [[...assets]];
  const found = new Map<string, AlbumAssetV2[]>();
  const walk = (head: AlbumAssetV2[], rest: readonly AlbumAssetV2[]) => {
    if (found.size >= MAX_ORDERS) return;
    if (rest.length === 0) {
      const key = head.map((asset) => `${asset.id === heroId ? "H" : ""}${itemAspect(asset).toFixed(1)}`).join(" ");
      if (!found.has(key)) found.set(key, head);
      return;
    }
    rest.forEach((asset, index) => walk([...head, asset], rest.filter((_, other) => other !== index)));
  };
  walk([], assets);
  return [...found.values()];
}

/**
 * Una pagina «a foto intere»: tra tutte le disposizioni del motore quella che lascia meno bianco, con lo stile dell'album.
 * Con una protagonista vince tra le disposizioni in cui spicca di più (almeno il doppio delle altre, se si può).
 */
export function fittedArea(project: Project, assets: readonly AlbumAssetV2[], rect: Rect, heroId?: string): AlbumArea {
  const { style, items, picked } = pickFitted(project, assets, rect, heroId);
  return normalizeArea({ ...createArea(style), items: picked.order.map((asset) => items.get(asset.id)!), layout: picked.tree, seed: 0 });
}

/** Quota della pagina coperta dalle foto (0-1) con la disposizione che `fittedArea` sceglierebbe, a foto intere. */
export function bestCoverage(project: Project, assets: readonly AlbumAssetV2[], rect: Rect, heroId?: string): number {
  return pickFitted(project, assets, rect, heroId).picked.coverage;
}

function pickFitted(project: Project, assets: readonly AlbumAssetV2[], rect: Rect, heroId?: string) {
  const style = { ...project.settings.defaultStyle, mode: "fit" as const };
  const gapMm = style.gapCm * 10;
  const items = new Map(assets.map((asset) => [asset.id, createItem(asset.id)]));

  const options = orders(assets, heroId).flatMap((order, orderIndex) => {
    const photos = order.map((asset) => ({ id: items.get(asset.id)!.id, aspect: itemAspect(asset) }));
    const aspects = new Map(photos.map((photo) => [photo.id, photo.aspect]));
    const natural = naturalOptions({ style, items: order.map((asset) => items.get(asset.id)!) });
    return generateLayoutsCached(photos, { rect, gapMm, limit: 12 }).map((candidate) => {
      const tree = naturalRatios(candidate.tree, (id) => aspects.get(id) ?? 1.5, rect, gapMm, natural);
      const sizes = new Map(layoutCells(tree, rect, gapMm, undefined, alignFactor(style.align)).cells.map((cell) => {
        const aspect = aspects.get(cell.itemId)!;
        const width = Math.min(cell.rect.w, cell.rect.h * aspect);
        return [cell.itemId, (width * width) / aspect];
      }));
      const heroSize = heroId ? sizes.get(items.get(heroId)!.id)! : 0;
      const rival = Math.max(0, ...[...sizes].filter(([id]) => !heroId || id !== items.get(heroId)!.id).map(([, size]) => size));
      return {
        order,
        orderIndex,
        tree,
        coverage: [...sizes.values()].reduce((sum, size) => sum + size, 0) / (rect.w * rect.h),
        smallest: Math.min(...sizes.values()),
        // Quanto la protagonista stacca le altre; oltre il doppio non conta più.
        lead: heroId && rival > 0 ? Math.min(2, heroSize / rival) : 2,
      };
    });
  });

  const bestLead = Math.max(...options.map((option) => option.lead));
  const leading = options.filter((option) => option.lead >= bestLead - 0.05);
  const bestCoverage = Math.max(...leading.map((option) => option.coverage));
  const picked = leading
    .filter((option) => option.coverage >= bestCoverage - ORDER_TOLERANCE)
    .sort((a, b) => Number(a.orderIndex > 0) - Number(b.orderIndex > 0) || b.coverage - a.coverage || b.smallest - a.smallest)[0];
  return { style, items, picked };
}

/** Indice dell'area chiamata per nome; errore se lo spread non è fatto così (o, con `requireItems`, se la pagina è vuota). */
export function areaNamed(spread: AlbumSpread, index: number, page: PageName, requireItems = true): number {
  const full = spread.split === "full";
  if (full !== (page === "full")) throw new AgentError(full ? `Lo spread ${index + 1} è a foglio intero: usa page «full».` : `Lo spread ${index + 1} ha due pagine: usa page «left» o «right».`);
  const areaIndex = page === "right" ? 1 : 0;
  if (requireItems && !spread.areas[areaIndex]?.items.length) throw new AgentError(`La pagina indicata dello spread ${index + 1} è vuota.`);
  return areaIndex;
}

export interface PageLayoutOption extends PageReport {
  /** Numero da passare a set_layout. */
  n: number;
  current: boolean;
}

const signature = (project: Project, spread: AlbumSpread, areaIndex: number) =>
  areaGeometry(project, spread, areaIndex).cells.map((cell) => `${cell.itemId}:${Math.round(cell.rect.x)},${Math.round(cell.rect.y)},${Math.round(cell.rect.w)},${Math.round(cell.rect.h)}`).sort().join(";");

const withLayout = (spread: AlbumSpread, areaIndex: number, area: AlbumArea): AlbumSpread => ({ ...spread, areas: spread.areas.map((old, index) => (index === areaIndex ? area : old)) });

/** Le disposizioni di una pagina (le stesse di «Tutti i layout»), dalla meno bianca. */
export function listPageLayouts(project: Project, index: number, page: PageName): PageLayoutOption[] {
  const spread = spreadAt(project, index);
  const areaIndex = areaNamed(spread, index, page);
  const now = signature(project, spread, areaIndex);
  let found = false;
  return areaCandidates(project, spread, areaIndex)
    .map((candidate, position) => {
      const next = withLayout(spread, areaIndex, normalizeArea({ ...spread.areas[areaIndex], layout: candidate.tree, free: undefined }));
      const current = !found && signature(project, next, areaIndex) === now;
      found ||= current;
      return { n: position + 1, current, ...pageReport(project, next, areaIndex) };
    })
    .sort((a, b) => a.white - b.white || a.n - b.n);
}

/** Applica a una pagina la disposizione numero `n` di `listPageLayouts`. */
export function setPageLayout(project: Project, index: number, revision: string, page: PageName, n: number): Project {
  const spread = spreadAt(project, index);
  checkRevision(spread, revision);
  refuseProtected(spread, index);
  const areaIndex = areaNamed(spread, index, page);
  const total = areaCandidates(project, spread, areaIndex).length;
  if (!Number.isInteger(n) || n < 1 || n > total) throw new AgentError(`Il layout ${n} non esiste: la pagina ne ha ${total}.`);
  return mapSpread(project, spread.id, (current) => withLayout(current, areaIndex, relayoutArea(project, current, areaIndex, n - 1)));
}

export interface PagesStyle {
  /** Primo e ultimo spread (da 1); senza, tutto l'album. */
  from?: number;
  to?: number;
  page?: PageName;
  fill?: boolean;
  marginCm?: number;
  gapCm?: number;
  /** Bianco e nero. */
  mono?: boolean;
}

/** Margine, spazio tra le foto e foto intera/riempi su una o più pagine. Gli spread finiti o bloccati restano com'erano. */
export function setPagesStyle(project: Project, wanted: PagesStyle): { project: Project; changed: number; skipped: number[] } {
  const changes = {
    ...(wanted.fill === undefined ? {} : { mode: wanted.fill ? ("fill" as const) : ("fit" as const) }),
    ...(wanted.marginCm === undefined ? {} : { paddingCm: wanted.marginCm }),
    ...(wanted.gapCm === undefined ? {} : { gapCm: wanted.gapCm }),
    ...(wanted.mono === undefined ? {} : { mono: wanted.mono }),
  };
  if (Object.keys(changes).length === 0) throw new AgentError("Indica almeno uno tra fill, marginCm, gapCm e mono.");
  const from = wanted.from ?? 1;
  const to = wanted.to ?? (wanted.from ?? project.spreads.length);
  // Su tutto l'album la scelta vale anche per le pagine che verranno (come «Su tutto l'album» dell'editor).
  const everywhere = wanted.from === undefined && wanted.to === undefined && !wanted.page;
  const empty = everywhere && project.spreads.length === 0;
  if (!empty && (from < 1 || to < from || to > project.spreads.length)) throw new AgentError(`Intervallo non valido: l'album ha ${project.spreads.length} spread.`);

  let next = everywhere ? { ...project, updatedAt: nowIso(), settings: { ...project.settings, defaultStyle: sanitizeStyle({ ...project.settings.defaultStyle, ...changes }) } } : project;
  let changed = 0;
  const skipped: number[] = [];
  for (let index = from - 1; index < to; index += 1) {
    const spread = next.spreads[index];
    if (isProtectedSpread(spread)) { skipped.push(index + 1); continue; }
    const areas = spread.areas.map((_, areaIndex) => areaIndex).filter((areaIndex) => {
      if (!wanted.page) return true;
      return spread.split === "full" ? wanted.page === "full" : areaIndex === (wanted.page === "right" ? 1 : 0) && wanted.page !== "full";
    });
    const before = next.spreads[index];
    for (const areaIndex of areas) next = setAreaStyle(next, spread.id, areaIndex, changes);
    if (next.spreads[index] !== before) changed += 1;
  }
  return { project: next, changed, skipped };
}
