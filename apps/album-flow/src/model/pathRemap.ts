import type { AlbumAssetV2 } from "@photo-tools/shared-types";
import type { KeyValueStorage } from "../desktop/autoBackup";
import { normalizePathKey } from "./import";
import type { Project } from "./project";

/**
 * Lo stesso disco visto con nomi diversi dai PC dello studio: su uno è «E:», sull'altro «Z:» o «\\PC\E».
 * Una corrispondenza `from → to` cambia solo l'inizio del percorso; il resto (anno, evento, cartelle, nome) resta uguale.
 * Qui c'è solo la logica, senza disco: chi la usa passa la funzione che controlla quali file esistono.
 */
export interface PathRemap {
  from: string;
  to: string;
}

type Style = "win" | "posix";
interface Split { style: Style; root: string; parts: string[] }

const UNC = /^[\\/]{2}([^\\/]+)[\\/]+([^\\/]+)(.*)$/;
const DRIVE = /^([A-Za-z]:)(.*)$/;

function splitPath(path: string): Split | null {
  const text = path.trim();
  const unc = UNC.exec(text);
  if (unc) return { style: "win", root: `\\\\${unc[1]}\\${unc[2]}`, parts: unc[3].split(/[\\/]+/).filter(Boolean) };
  const drive = DRIVE.exec(text);
  if (drive) return { style: "win", root: drive[1], parts: drive[2].split(/[\\/]+/).filter(Boolean) };
  if (text.startsWith("/")) return { style: "posix", root: "", parts: text.split("/").filter(Boolean) };
  return null;
}

function joinPath(style: Style, root: string, parts: readonly string[]): string {
  if (style === "win") return parts.length ? `${root}\\${parts.join("\\")}` : root;
  return `/${parts.join("/")}`;
}

/** Windows non distingue maiuscole e minuscole nei percorsi; macOS e Linux sì (per sicurezza). */
const fold = (style: Style, value: string) => (style === "win" ? value.toLowerCase() : value);
const sameRoot = (a: Split, b: Split) => a.style === b.style && fold(a.style, a.root) === fold(b.style, b.root);
const keyOf = (path: string) => { const split = splitPath(path); return split ? fold(split.style, joinPath(split.style, split.root, split.parts)) : path; };

/** Il percorso con il nuovo inizio, o null se la corrispondenza non lo riguarda. Il prefisso vale per cartelle intere. */
export function remapPath(path: string, remap: PathRemap): string | null {
  const source = splitPath(path);
  const from = splitPath(remap.from);
  const to = splitPath(remap.to);
  if (!source || !from || !to || !sameRoot(source, from) || from.parts.length > source.parts.length) return null;
  if (from.parts.some((part, index) => fold(from.style, part) !== fold(from.style, source.parts[index]))) return null;
  return joinPath(to.style, to.root, [...to.parts, ...source.parts.slice(from.parts.length)]);
}

/**
 * Corrispondenze possibili tra la cartella di una foto (come l'ha salvata l'altro PC) e la cartella in cui questo PC vede
 * il file del progetto. Si allineano le cartelle con lo stesso nome («2026\MATRIMONI\Sposi»): ciò che sta prima è il nome
 * del disco sui due PC. Dalla più convincente (più cartelle in comune) alla meno; vanno sempre verificate sul disco.
 */
export function deriveRemaps(assetPath: string, fileDirectory: string): PathRemap[] {
  const asset = splitPath(assetPath);
  const file = splitPath(fileDirectory);
  if (!asset || !file) return [];
  const folders = asset.parts.slice(0, -1);
  const caseless = asset.style === "win" || file.style === "win";
  const same = (a: string, b: string) => (caseless ? a.toLowerCase() === b.toLowerCase() : a === b);
  const best = new Map<string, { remap: PathRemap; score: number; skew: number }>();
  for (let i = asset.style === "posix" ? 1 : 0; i < folders.length; i += 1) {
    for (let j = file.style === "posix" ? 1 : 0; j < file.parts.length; j += 1) {
      let shared = 0;
      while (i + shared < folders.length && j + shared < file.parts.length && same(folders[i + shared], file.parts[j + shared])) shared += 1;
      if (shared === 0) continue;
      const remap = { from: joinPath(asset.style, asset.root, folders.slice(0, i)), to: joinPath(file.style, file.root, file.parts.slice(0, j)) };
      if (keyOf(remap.from) === keyOf(remap.to)) continue;
      const key = `${keyOf(remap.from)}→${keyOf(remap.to)}`;
      const skew = Math.abs(i - j);
      const previous = best.get(key);
      if (!previous || shared > previous.score || (shared === previous.score && skew < previous.skew)) best.set(key, { remap, score: shared, skew });
    }
  }
  return [...best.values()].sort((a, b) => b.score - a.score || a.skew - b.skew).map((entry) => entry.remap);
}

/**
 * Corrispondenze da provare per le foto mancanti: prima quelle già confermate su questo PC, poi quelle ricavate dalla
 * cartella in cui si trova il file del progetto (per le cartelle con più foto mancanti).
 */
export function relinkCandidates(assets: readonly AlbumAssetV2[], missingIds: ReadonlySet<string>, remembered: readonly PathRemap[], projectFilePath?: string): PathRemap[] {
  const candidates = [...remembered];
  const cut = projectFilePath ? Math.max(projectFilePath.lastIndexOf("\\"), projectFilePath.lastIndexOf("/")) : -1;
  if (projectFilePath && cut > 0) {
    const fileDirectory = projectFilePath.slice(0, cut);
    const byFolder = new Map<string, { path: string; count: number }>();
    for (const asset of assets) {
      if (!missingIds.has(asset.id) || !asset.absolutePath) continue;
      const folder = normalizePathKey(asset.absolutePath.replace(/[\\/][^\\/]*$/, ""));
      const entry = byFolder.get(folder);
      if (entry) entry.count += 1; else byFolder.set(folder, { path: asset.absolutePath, count: 1 });
    }
    for (const { path } of [...byFolder.values()].sort((a, b) => b.count - a.count).slice(0, 3)) candidates.push(...deriveRemaps(path, fileDirectory).slice(0, 3));
  }
  return candidates;
}

export type StatPaths =(paths: string[]) => Promise<ReadonlyArray<{ absolutePath: string }>>;

const STAT_CHUNK = 64;
const SAMPLE = 12;
const MAX_TRIES = 12;
/** Quota del campione che deve esistere davvero: un solo file con lo stesso nome non basta a spostare un album. */
const MIN_SHARE = 0.75;

async function existing(stat: StatPaths, paths: string[]): Promise<Set<string>> {
  const present = new Set<string>();
  for (let start = 0; start < paths.length; start += STAT_CHUNK) {
    try {
      for (const hit of await stat(paths.slice(start, start + STAT_CHUNK))) present.add(normalizePathKey(hit.absolutePath));
    } catch { /* disco non raggiungibile: quei file risultano assenti, non si inventa nulla */ }
  }
  return present;
}

/** Elementi distribuiti su tutto l'elenco (non solo i primi: la prima cartella potrebbe essere l'unica giusta per caso). */
function spreadSample<T>(items: readonly T[], size: number): T[] {
  if (items.length <= size) return [...items];
  return Array.from({ length: size }, (_, index) => items[Math.floor((index * items.length) / size)]);
}

/**
 * Ricollega da solo le foto non trovate provando le corrispondenze nell'ordine dato: prima su un campione, poi su tutte
 * quelle che la corrispondenza riguarda. Tiene solo i file che esistono; le altre foto restano da ricollegare a mano.
 */
export async function autoRelink(
  assets: readonly AlbumAssetV2[],
  missingIds: ReadonlySet<string>,
  candidates: readonly PathRemap[],
  stat: StatPaths,
): Promise<{ found: Map<string, string>; used: PathRemap[] }> {
  const found = new Map<string, string>();
  const used: PathRemap[] = [];
  let pending = assets.filter((asset) => missingIds.has(asset.id) && asset.absolutePath);
  const tried = new Set<string>();
  for (const remap of candidates) {
    if (pending.length === 0 || tried.size >= MAX_TRIES) break;
    const key = `${keyOf(remap.from)}→${keyOf(remap.to)}`;
    if (tried.has(key)) continue;
    tried.add(key);
    const mapped = pending.flatMap((asset) => { const path = remapPath(asset.absolutePath!, remap); return path ? [{ asset, path }] : []; });
    if (mapped.length === 0) continue;
    const probe = spreadSample(mapped, SAMPLE);
    const probeHits = await existing(stat, probe.map((entry) => entry.path));
    const hits = probe.filter((entry) => probeHits.has(normalizePathKey(entry.path))).length;
    if (hits === 0 || hits < Math.ceil(probe.length * MIN_SHARE)) continue;
    const rest = mapped.filter((entry) => !probe.includes(entry));
    const restHits = await existing(stat, rest.map((entry) => entry.path));
    for (const entry of mapped) {
      const key = normalizePathKey(entry.path);
      if (probeHits.has(key) || restHits.has(key)) found.set(entry.asset.id, entry.path);
    }
    used.push(remap);
    pending = pending.filter((asset) => !found.has(asset.id));
  }
  return { found, used };
}

/**
 * Applica i percorsi ritrovati (e la cartella dell'album, se una corrispondenza la riguarda). Non tocca `updatedAt`:
 * lo stesso album visto da un altro PC non è un album modificato.
 */
export function applyPathMoves(project: Project, found: ReadonlyMap<string, string>, used: readonly PathRemap[]): Project {
  if (found.size === 0) return project;
  const assets = project.assets.map((asset) => {
    const path = found.get(asset.id);
    return path && path !== asset.absolutePath ? { ...asset, absolutePath: path } : asset;
  });
  const root = project.sourceFolderPath ? used.map((remap) => remapPath(project.sourceFolderPath!, remap)).find((path) => path !== null) : null;
  return { ...project, assets, ...(root ? { sourceFolderPath: root } : {}) };
}

/** Corrispondenza che spiega lo spostamento di un file: la parte finale comune (almeno una cartella e il nome) resta uguale. */
export function remapFromMove(oldPath: string, newPath: string): PathRemap | null {
  const before = splitPath(oldPath);
  const after = splitPath(newPath);
  if (!before || !after) return null;
  const caseless = before.style === "win" || after.style === "win";
  const same = (a: string, b: string) => (caseless ? a.toLowerCase() === b.toLowerCase() : a === b);
  let tail = 0;
  while (tail < before.parts.length && tail < after.parts.length && same(before.parts[before.parts.length - 1 - tail], after.parts[after.parts.length - 1 - tail])) tail += 1;
  if (tail < 2) return null;
  const remap = { from: joinPath(before.style, before.root, before.parts.slice(0, -tail)), to: joinPath(after.style, after.root, after.parts.slice(0, -tail)) };
  return keyOf(remap.from) === keyOf(remap.to) ? null : remap;
}

/** La corrispondenza che spiega la maggior parte degli spostamenti (almeno il 60%), o null. */
export function dominantRemap(moves: ReadonlyArray<{ from: string; to: string }>): PathRemap | null {
  const counts = new Map<string, { remap: PathRemap; count: number }>();
  for (const move of moves) {
    const remap = remapFromMove(move.from, move.to);
    if (!remap) continue;
    const key = `${keyOf(remap.from)}→${keyOf(remap.to)}`;
    const entry = counts.get(key);
    if (entry) entry.count += 1; else counts.set(key, { remap, count: 1 });
  }
  const best = [...counts.values()].sort((a, b) => b.count - a.count)[0];
  return best && best.count / moves.length >= 0.6 ? best.remap : null;
}

// ---------------------------------------------------------------------------
// Corrispondenze di questo PC: archivio locale, mai nel file dell'album (sull'altro PC sarebbero sbagliate)
// ---------------------------------------------------------------------------

export const PATH_REMAPS_KEY = "filex.albumFlow.pathRemaps";
const MAX_REMEMBERED = 16;

const defaultStorage = (): KeyValueStorage | null => {
  try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
};

export function loadPathRemaps(storage: KeyValueStorage | null = defaultStorage()): PathRemap[] {
  try {
    const parsed = JSON.parse(storage?.getItem(PATH_REMAPS_KEY) ?? "[]") as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is PathRemap => Boolean(item) && typeof item.from === "string" && typeof item.to === "string");
  } catch { return []; }
}

/** Le nuove prima; per ogni origine vale l'ultima destinazione confermata. */
export function rememberPathRemaps(remaps: readonly PathRemap[], storage: KeyValueStorage | null = defaultStorage()): void {
  if (remaps.length === 0) return;
  const seen = new Set<string>();
  const next = [...remaps, ...loadPathRemaps(storage)].filter((remap) => {
    const key = keyOf(remap.from);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, MAX_REMEMBERED);
  try { storage?.setItem(PATH_REMAPS_KEY, JSON.stringify(next)); } catch { /* archivio pieno: si ricaverà di nuovo alla prossima apertura */ }
}
