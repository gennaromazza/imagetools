import type { AlbumAssetTag, AlbumAssetV2, AlbumSortKey, ColorLabel, PickStatus } from "@photo-tools/shared-types";
import { removeItems } from "./items";
import { alignChanged, touch, type Project } from "./project";
import { withSimilarityCleaned } from "./similarityOverrides";
import { removeUnusedLooks } from "./colorLook";

const collator = new Intl.Collator("it", { numeric: true, sensitivity: "base" });

const timeOf = (asset: AlbumAssetV2) => asset.captureTimeMs ?? asset.createdAt ?? Number.POSITIVE_INFINITY;

/** Confronto per l'ordinamento scelto; a parità si ricade su ora di scatto, nome e identificativo. */
export function compareAssets(sortKey: AlbumSortKey): (a: AlbumAssetV2, b: AlbumAssetV2) => number {
  const byName = (a: AlbumAssetV2, b: AlbumAssetV2) => collator.compare(a.fileName, b.fileName) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const byTime = (a: AlbumAssetV2, b: AlbumAssetV2) => {
    const ta = timeOf(a);
    const tb = timeOf(b);
    if (ta === tb) return byName(a, b);
    return ta < tb ? -1 : 1;
  };
  switch (sortKey) {
    case "file-name": return byName;
    case "selector-order": return (a, b) => (a.selectionOrder ?? Number.POSITIVE_INFINITY) - (b.selectionOrder ?? Number.POSITIVE_INFINITY) || byTime(a, b);
    case "manual": return (a, b) => (a.manualOrder ?? Number.POSITIVE_INFINITY) - (b.manualOrder ?? Number.POSITIVE_INFINITY) || byTime(a, b);
    default: return byTime;
  }
}

export function sortAssets(assets: readonly AlbumAssetV2[], sortKey: AlbumSortKey): AlbumAssetV2[] {
  return [...assets].sort(compareAssets(sortKey));
}

export type LibraryTab = "all" | "none" | string;

export interface AssetUsageRef {
  spreadIndex: number;
  spreadId: string;
  areaIndex: number;
  itemId: string;
}

/** Dove ogni foto è usata nell'album (una foto può comparire più volte). */
export function assetUsage(project: Project): Map<string, AssetUsageRef[]> {
  const usage = new Map<string, AssetUsageRef[]>();
  project.spreads.forEach((spread, spreadIndex) => {
    spread.areas.forEach((area, areaIndex) => {
      for (const item of area.items) {
        const refs = usage.get(item.assetId) ?? [];
        refs.push({ spreadIndex, spreadId: spread.id, areaIndex, itemId: item.id });
        usage.set(item.assetId, refs);
      }
    });
  });
  return usage;
}

export function unusedAssets(project: Project): AlbumAssetV2[] {
  const usage = assetUsage(project);
  return project.assets.filter((asset) => !usage.has(asset.id));
}

export function duplicatedAssetIds(project: Project): string[] {
  return [...assetUsage(project)].filter(([, refs]) => refs.length > 1).map(([id]) => id);
}

/** Foto di una scheda della libreria, nell'ordine scelto. "all" = tutte, "none" = senza capitolo, altrimenti id del capitolo. */
export function assetsInTab(project: Project, tab: LibraryTab): AlbumAssetV2[] {
  const sorted = sortAssets(project.assets, project.settings.sortKey);
  if (tab === "all") return sorted;
  const assigned = new Set(project.chapters.flatMap((chapter) => chapter.assetIds));
  if (tab === "none") return sorted.filter((asset) => !assigned.has(asset.id));
  const chapter = project.chapters.find((candidate) => candidate.id === tab);
  if (!chapter) return [];
  const members = new Set(chapter.assetIds);
  return sorted.filter((asset) => members.has(asset.id));
}

export interface LibraryFilter {
  query?: string;
  minRating?: number;
  /** Stelle esatte (0 = senza stelle); ha la precedenza su minRating. */
  exactRating?: number;
  /** Solo foto con questa etichetta del Selector. */
  labelId?: string;
  /** «selector»: solo foto arrivate dalla selezione di Image Select Pro; «manual»: solo quelle aggiunte qui. */
  origin?: "all" | "selector" | "manual";
  usage?: "all" | "unused" | "used";
  /** Solo foto con questo segnalino («Per i social», «Copertina»…). */
  tag?: AlbumAssetTag;
}

/** Quante foto portano il segnalino indicato (per il contatore accanto al filtro). */
export function countTagged(assets: readonly AlbumAssetV2[], tag: AlbumAssetTag): number {
  return assets.reduce((total, asset) => total + (asset.albumTags?.includes(tag) ? 1 : 0), 0);
}

const stemOf = (name: string) => name.replace(/\.[a-z0-9]{2,5}$/i, "");

/** Vero se il testo cercato corrisponde al nome file. Accetta anche un nome incollato più lungo
 *  (prefisso numerico e suffisso casuale aggiunti dall'importazione): basta che contenga il nome originale. */
export function fileNameMatches(fileName: string, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return true;
  const name = fileName.toLocaleLowerCase();
  if (name.includes(needle)) return true;
  const stem = stemOf(name);
  if (stem.length >= 4 && needle.includes(stem)) return true;
  const needleStem = stemOf(needle);
  return needleStem.split(/[^\p{L}\p{N}]+/u).some((token) => token.length >= 4 && /\d/.test(token) && stem.includes(token) && token.length >= Math.min(stem.length, 6));
}

export function filterAssets(project: Project, assets: readonly AlbumAssetV2[], filter: LibraryFilter): AlbumAssetV2[] {
  const needle = (filter.query ?? "").trim().toLocaleLowerCase();
  const usage = filter.usage && filter.usage !== "all" ? assetUsage(project) : null;
  return assets.filter((asset) => {
    if (needle && !fileNameMatches(asset.fileName, needle)) return false;
    if (filter.exactRating !== undefined) { if ((asset.rating ?? 0) !== filter.exactRating) return false; }
    else if (filter.minRating && (asset.rating ?? 0) < filter.minRating) return false;
    if (filter.labelId && !(asset.labelIds ?? []).includes(filter.labelId)) return false;
    if (filter.origin === "selector" && asset.selectionOrder === undefined) return false;
    if (filter.origin === "manual" && asset.selectionOrder !== undefined) return false;
    if (filter.tag && !asset.albumTags?.includes(filter.tag)) return false;
    if (usage) {
      const used = usage.has(asset.id);
      if (filter.usage === "unused" && used) return false;
      if (filter.usage === "used" && !used) return false;
    }
    return true;
  });
}

export function setSortKey(project: Project, sortKey: AlbumSortKey): Project {
  if (project.settings.sortKey === sortKey) return project;
  return touch({ ...project, settings: { ...project.settings, sortKey } });
}

export function setRating(project: Project, assetId: string, rating: number): Project {
  const value = Math.max(0, Math.min(5, Math.round(rating)));
  const asset = project.assets.find((candidate) => candidate.id === assetId);
  if (!asset || (asset.rating ?? 0) === value) return project;
  return touch({ ...project, assets: project.assets.map((candidate) => (candidate.id === assetId ? { ...candidate, rating: value } : candidate)) });
}

/** Selezionata / scartata / senza segno, come in Lightroom (P, X, U). Vale per più foto insieme. */
export function setPickStatus(project: Project, assetIds: readonly string[], status: PickStatus): Project {
  const ids = new Set(assetIds);
  if (!project.assets.some((asset) => ids.has(asset.id) && (asset.pickStatus ?? "unmarked") !== status)) return project;
  return touch({ ...project, assets: project.assets.map((asset) => (ids.has(asset.id) && (asset.pickStatus ?? "unmarked") !== status ? { ...asset, pickStatus: status } : asset)) });
}

/** Etichetta colore (rosso, giallo, verde, blu, viola) o nessuna. Lightroom la legge come etichetta colore della foto. */
export function setColorLabel(project: Project, assetIds: readonly string[], color: ColorLabel | null): Project {
  const ids = new Set(assetIds);
  if (!project.assets.some((asset) => ids.has(asset.id) && (asset.colorLabel ?? null) !== color)) return project;
  return touch({ ...project, assets: project.assets.map((asset) => (ids.has(asset.id) && (asset.colorLabel ?? null) !== color ? { ...asset, colorLabel: color } : asset)) });
}

/** Ciò che un file XMP dice di una foto: stelle, segno e colore, come li ha lasciati Lightroom (o il Selector). */
export interface SidecarReading {
  assetId: string;
  rating: number | null;
  pickStatus: PickStatus;
  colorLabel: ColorLabel | null;
}

/**
 * Riporta nell'album ciò che è cambiato nei file XMP (per esempio dopo aver lavorato in Lightroom).
 * Le stelle seguono la regola dell'album: con «Solo di questo album» restano le tue.
 */
export function applySidecarReadings(project: Project, readings: readonly SidecarReading[]): { project: Project; changed: number } {
  const byId = new Map(readings.map((reading) => [reading.assetId, reading]));
  const stars = project.settings.ratingPolicy !== "project";
  let changed = 0;
  const assets = project.assets.map((asset) => {
    const reading = byId.get(asset.id);
    if (!reading) return asset;
    const rating = stars && reading.rating !== null ? reading.rating : asset.rating;
    const next: AlbumAssetV2 = { ...asset, pickStatus: reading.pickStatus, colorLabel: reading.colorLabel };
    if (rating !== undefined) { next.rating = rating; if (stars && reading.rating !== null) next.selectorRating = reading.rating; }
    const same = (asset.rating ?? 0) === (next.rating ?? 0) && (asset.pickStatus ?? "unmarked") === reading.pickStatus && (asset.colorLabel ?? null) === reading.colorLabel;
    if (same) return asset;
    changed += 1;
    return next;
  });
  return { project: changed ? touch({ ...project, assets }) : project, changed };
}

export function toggleAssetTag(project: Project, assetId: string, tag: AlbumAssetTag): Project {
  if (!project.assets.some((asset) => asset.id === assetId)) return project;
  return touch({
    ...project,
    assets: project.assets.map((asset) => {
      if (asset.id !== assetId) return asset;
      const tags = asset.albumTags ?? [];
      return { ...asset, albumTags: tags.includes(tag) ? tags.filter((item) => item !== tag) : [...tags, tag] };
    }),
  });
}

/** Segna più foto insieme: se manca a qualcuna si mette a tutte, se ce l'hanno tutte si toglie a tutte (invertirle una per una scambierebbe lo stato di quelle miste). */
export function toggleAssetsTag(project: Project, assetIds: readonly string[], tag: AlbumAssetTag): Project {
  const known = [...new Set(assetIds)].filter((id) => project.assets.some((asset) => asset.id === id));
  if (known.length === 0) return project;
  const has = (id: string) => project.assets.find((asset) => asset.id === id)?.albumTags?.includes(tag) ?? false;
  const remove = known.every(has);
  return known.reduce((current, id) => (has(id) === remove ? toggleAssetTag(current, id, tag) : current), project);
}

/**
 * Porta le foto davanti a `beforeAssetId` nella lista corrente (null = in fondo) e passa all'ordine manuale.
 * `visibleIds` è l'elenco mostrato, nell'ordine attuale.
 */
export function reorderAssets(project: Project, visibleIds: readonly string[], movingIds: readonly string[], beforeAssetId: string | null): Project {
  const moving = visibleIds.filter((id) => movingIds.includes(id));
  if (moving.length === 0) return project;
  const rest = visibleIds.filter((id) => !moving.includes(id));
  const at = beforeAssetId === null ? rest.length : rest.indexOf(beforeAssetId);
  const ordered = [...rest.slice(0, at < 0 ? rest.length : at), ...moving, ...rest.slice(at < 0 ? rest.length : at)];
  // Riordinare un elenco filtrato (un capitolo, una ricerca, le stelle…) permuta solo quelle foto fra i posti che già occupavano
  // nell'ordine di tutto l'album: le altre restano dove sono e «Tutte» non si rimescola.
  const global = sortAssets(project.assets, project.settings.sortKey).map((asset) => asset.id);
  const known = new Set(global);
  const arranged = ordered.filter((id) => known.has(id));
  const arrangedSet = new Set(arranged);
  const slots = global.flatMap((id, index) => (arrangedSet.has(id) ? [index] : []));
  const finalOrder = [...global];
  slots.forEach((slot, index) => { finalOrder[slot] = arranged[index]; });
  const rank = new Map(finalOrder.map((id, index) => [id, index]));
  return touch({
    ...project,
    settings: { ...project.settings, sortKey: "manual" },
    assets: project.assets.map((asset) => ({ ...asset, manualOrder: rank.get(asset.id) ?? asset.manualOrder })),
  });
}

/** Toglie foto dall'album: spariscono dalla libreria, dai capitoli e dagli spread (il layout si richiude). Mai dal disco. */
export function removeAssets(project: Project, assetIds: readonly string[]): Project {
  const doomed = new Set(assetIds);
  if (![...doomed].some((id) => project.assets.some((asset) => asset.id === id))) return project;
  const itemIds = project.spreads.flatMap((spread) => spread.areas.flatMap((area) => area.items.filter((item) => doomed.has(item.assetId)).map((item) => item.id)));
  const cleaned = removeItems(project, itemIds);
  const { coverAssetId, ...withoutCover } = cleaned;
  const assets = cleaned.assets.filter((asset) => !doomed.has(asset.id));
  return touch(removeUnusedLooks(withSimilarityCleaned({
    ...(coverAssetId && !doomed.has(coverAssetId) ? cleaned : withoutCover),
    assets,
    chapters: cleaned.chapters.map((chapter) => ({ ...chapter, assetIds: chapter.assetIds.filter((id) => !doomed.has(id)) })),
  })));
}

/**
 * Perché una foto non si può ruotare, in una frase; null se si può. La rotazione vale per il file, quindi per ogni punto dell'album in cui compare:
 * se in uno qualunque la foto è bloccata, la rotazione la cambierebbe di nascosto (altra proporzione, altro ritaglio).
 */
export function rotationRefusal(project: Project, assetId: string): string | null {
  for (const [spreadIndex, spread] of project.spreads.entries()) {
    if (spread.areas.some((area) => area.items.some((item) => item.assetId === assetId && item.locked))) {
      return `La foto è bloccata nello spread ${spreadIndex + 1}: sbloccala (L) per ruotarla.`;
    }
  }
  return null;
}

/**
 * Ruota una foto di un quarto di giro (1 = in senso orario, -1 = antiorario) dappertutto: libreria, spread ed esportazione.
 * Le inquadrature seguono la foto: il centro del ritaglio ruota con l'immagine; zoom, raddrizzamento e forma restano quelli scelti.
 */
export function rotateAssetQuarter(project: Project, assetId: string, quarter: 1 | -1): Project {
  const asset = project.assets.find((candidate) => candidate.id === assetId);
  if (!asset || rotationRefusal(project, assetId)) return project;
  const rotationDegrees = ((((asset.rotationDegrees ?? 0) + 90 * quarter) % 360) + 360) % 360 as 0 | 90 | 180 | 270;
  const round = (value: number) => Number(Math.min(1, Math.max(0, value)).toFixed(5));
  const turn = (cx: number, cy: number): [number, number] => (quarter === 1 ? [1 - cy, cx] : [cy, 1 - cx]);
  const assets = project.assets.map((candidate) => (candidate.id !== assetId ? candidate : {
    ...candidate,
    rotationDegrees,
    orientation: candidate.orientation === "horizontal" ? "vertical" as const : candidate.orientation === "vertical" ? "horizontal" as const : candidate.orientation,
  }));
  const spreads = project.spreads.map((spread) => (spread.areas.some((area) => area.items.some((item) => item.assetId === assetId))
    ? {
      ...spread,
      areas: spread.areas.map((area) => (area.items.some((item) => item.assetId === assetId)
        ? { ...area, items: area.items.map((item) => { if (item.assetId !== assetId) return item; const [cx, cy] = turn(item.cx, item.cy); return { ...item, cx: round(cx), cy: round(cy) }; }) }
        : area)),
    }
    : spread));
  return alignChanged(project, touch({ ...project, assets, spreads }));
}

/** Sceglie (o toglie, con null) la foto di copertina del progetto. Senza copertina scelta la Home usa la prima foto impaginata. */
export function setCoverAsset(project: Project, assetId: string | null): Project {
  if (assetId === null) {
    if (project.coverAssetId === undefined) return project;
    const { coverAssetId: _removed, ...rest } = project;
    return touch(rest);
  }
  if (!project.assets.some((asset) => asset.id === assetId) || project.coverAssetId === assetId) return project;
  return touch({ ...project, coverAssetId: assetId });
}

/** Foto che rappresenta il progetto: la copertina scelta, altrimenti la prima foto impaginata, altrimenti la prima della libreria. */
export function coverAssetOf(project: Project): AlbumAssetV2 | undefined {
  const chosen = project.coverAssetId ? project.assets.find((asset) => asset.id === project.coverAssetId) : undefined;
  if (chosen) return chosen;
  const first = project.spreads.flatMap((spread) => spread.areas.flatMap((area) => area.items))[0];
  return (first && project.assets.find((asset) => asset.id === first.assetId)) ?? project.assets[0];
}

/** Primo spread (e foto) che usa questa foto, per «Localizza». */
export function locateAsset(project: Project, assetId: string): AssetUsageRef | null {
  return assetUsage(project).get(assetId)?.[0] ?? null;
}

/** Sceglie da dove vengono le stelle. Passando a «selector» le stelle tornano quelle ricevute da Image Select Pro (dove note). */
export function setRatingPolicy(project: Project, policy: "selector" | "project"): Project {
  if ((project.settings.ratingPolicy ?? "selector") === policy) return project;
  const assets = policy === "selector"
    ? project.assets.map((asset) => (asset.selectorRating !== undefined && asset.selectorRating !== asset.rating ? { ...asset, rating: asset.selectorRating } : asset))
    : project.assets;
  return touch({ ...project, assets, settings: { ...project.settings, ratingPolicy: policy } });
}

/** Azzera le stelle di tutte le foto: per ricominciare la scelta in questo album. */
export function clearRatings(project: Project): Project {
  if (project.assets.every((asset) => (asset.rating ?? 0) === 0)) return project;
  return touch({ ...project, assets: project.assets.map((asset) => ((asset.rating ?? 0) === 0 ? asset : { ...asset, rating: 0 })) });
}

/** Misura (px) con cui mostrare la foto intera nell'anteprima al passaggio del mouse. */
export function hoverPreviewSize(asset: Pick<AlbumAssetV2, "width" | "height" | "aspectRatio" | "rotationDegrees">, maxSide = 440): { width: number; height: number } {
  const base = asset.aspectRatio > 0 ? asset.aspectRatio : asset.width > 0 && asset.height > 0 ? asset.width / asset.height : 1.5;
  const turned = asset.rotationDegrees === 90 || asset.rotationDegrees === 270;
  const aspect = turned ? 1 / base : base;
  return aspect >= 1 ? { width: maxSide, height: Math.round(maxSide / aspect) } : { width: Math.round(maxSide * aspect), height: maxSide };
}
