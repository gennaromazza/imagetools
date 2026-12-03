import type { AlbumColorLook, PhotoColorLook } from "@photo-tools/shared-types";
import { touch, type Project } from "./project";

/**
 * «Look» colore da LUT 3D (.cube): per esempio un preset di Camera Raw convertito in LUT.
 * La LUT si applica ai valori sRGB della foto prima dei cursori del ritocco, con un'intensità che mescola la foto e il look
 * (0 = foto com'è, 100 = look pieno). Una sola funzione fa il calcolo, per lo schermo e per l'esportazione.
 */

/** Griglia massima conservata: 33 punti per lato bastano per un look fotografico e tengono il progetto leggero (circa 290 kB per look). */
export const LOOK_MAX_GRID = 33;
/** Griglia più grande accettata in un file .cube (65 è il massimo che esportano Photoshop e Resolve). */
export const CUBE_MAX_GRID = 129;

export type ParsedCube =
  | { ok: true; name: string; size: number; data: Float32Array; domainMin: [number, number, number]; domainMax: [number, number, number] }
  | { ok: false; message: string };

const baseName = (fileName: string) => fileName.replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, "").trim() || "Look";

/** Legge il testo di un file .cube (formato Adobe/Resolve). Solo LUT 3D: le 1D non cambiano i colori in modo selettivo. */
export function parseCube(text: string, fileName: string): ParsedCube {
  let name = "";
  let size = 0;
  let domainMin: [number, number, number] = [0, 0, 0];
  let domainMax: [number, number, number] = [1, 1, 1];
  const values: number[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const [keyword, ...rest] = line.split(/\s+/);
    if (keyword === "TITLE") { name = line.slice(5).trim().replace(/^"|"$/g, "").trim(); continue; }
    if (keyword === "LUT_1D_SIZE") return { ok: false, message: "Questo file è una LUT 1D: serve una LUT 3D (LUT_3D_SIZE), come quelle esportate da Photoshop o Resolve." };
    if (keyword === "LUT_3D_SIZE") { size = Number(rest[0]); continue; }
    if (keyword === "DOMAIN_MIN" || keyword === "DOMAIN_MAX") {
      const triple = rest.slice(0, 3).map(Number);
      if (triple.length !== 3 || triple.some((value) => !Number.isFinite(value))) return { ok: false, message: `Il valore ${keyword} del file non è valido.` };
      if (keyword === "DOMAIN_MIN") domainMin = triple as [number, number, number]; else domainMax = triple as [number, number, number];
      continue;
    }
    if (keyword === "LUT_3D_INPUT_RANGE") {
      // Variante di Resolve: lo stesso intervallo per i tre canali.
      const [min, max] = rest.slice(0, 2).map(Number);
      if (!Number.isFinite(min) || !Number.isFinite(max)) return { ok: false, message: "Il valore LUT_3D_INPUT_RANGE del file non è valido." };
      domainMin = [min, min, min];
      domainMax = [max, max, max];
      continue;
    }
    if (/^[A-Z][A-Z0-9_]*$/.test(keyword)) continue; // altre parole chiave: non servono
    const triple = [keyword, ...rest].map(Number);
    if (triple.length !== 3 || triple.some((value) => !Number.isFinite(value))) return { ok: false, message: `Riga non valida nel file: «${line.slice(0, 40)}».` };
    values.push(triple[0], triple[1], triple[2]);
  }
  if (!size) return { ok: false, message: "Il file non è una LUT 3D valida: manca LUT_3D_SIZE." };
  if (!Number.isInteger(size) || size < 2 || size > CUBE_MAX_GRID) return { ok: false, message: `La griglia della LUT (${size}) non è supportata: va da 2 a ${CUBE_MAX_GRID} punti per lato.` };
  if (domainMax.some((max, index) => max <= domainMin[index])) return { ok: false, message: "DOMAIN_MIN e DOMAIN_MAX del file non sono validi." };
  const expected = size * size * size * 3;
  if (values.length !== expected) return { ok: false, message: `La LUT dovrebbe avere ${size ** 3} colori, ne ha ${values.length / 3}: il file è incompleto o rovinato.` };
  return { ok: true, name: name || baseName(fileName), size, data: Float32Array.from(values), domainMin, domainMax };
}

const clamp01 = (value: number) => (value <= 0 ? 0 : value >= 1 ? 1 : value);

/** Un colore (0-1) attraverso una griglia `size`³ di colori, con interpolazione tetraedrica. */
export function sampleLook(lut: Float32Array, size: number, r: number, g: number, b: number): [number, number, number] {
  const out: [number, number, number] = [0, 0, 0];
  sampleInto(lut, size, r, g, b, out);
  return out;
}

/**
 * Interpolazione tetraedrica (come DaVinci Resolve e i motori colore professionali): il cubo fra otto punti si divide in sei
 * tetraedri e si mescolano solo quattro punti. Rispetto alla trilineare segue meglio la diagonale dei grigi e non sporca i neutri.
 */
function sampleInto(lut: Float32Array, size: number, r: number, g: number, b: number, out: [number, number, number]): void {
  const max = size - 1;
  const fr = clamp01(r) * max, fg = clamp01(g) * max, fb = clamp01(b) * max;
  const r0 = Math.min(Math.floor(fr), max - 1), g0 = Math.min(Math.floor(fg), max - 1), b0 = Math.min(Math.floor(fb), max - 1);
  const dr = fr - r0, dg = fg - g0, db = fb - b0;
  const sr = 3, sg = size * 3, sb = size * size * 3;
  const i000 = (b0 * size + g0) * size * 3 + r0 * 3;
  // Vertici del tetraedro: dal più vicino all'origine al più lontano, seguendo l'ordine delle frazioni.
  let a: number, c: number, wa: number, wb: number, wc: number;
  if (dr >= dg) {
    if (dg >= db) { a = i000 + sr; c = i000 + sr + sg; wa = dr - dg; wb = dg - db; wc = db; }
    else if (dr >= db) { a = i000 + sr; c = i000 + sr + sb; wa = dr - db; wb = db - dg; wc = dg; }
    else { a = i000 + sb; c = i000 + sr + sb; wa = db - dr; wb = dr - dg; wc = dg; }
  } else {
    if (db >= dg) { a = i000 + sb; c = i000 + sg + sb; wa = db - dg; wb = dg - dr; wc = dr; }
    else if (db >= dr) { a = i000 + sg; c = i000 + sg + sb; wa = dg - db; wb = db - dr; wc = dr; }
    else { a = i000 + sg; c = i000 + sr + sg; wa = dg - dr; wb = dr - db; wc = db; }
  }
  const i111 = i000 + sr + sg + sb;
  const w0 = 1 - wa - wb - wc;
  for (let k = 0; k < 3; k += 1) out[k] = w0 * lut[i000 + k] + wa * lut[a + k] + wb * lut[c + k] + wc * lut[i111 + k];
}

/** Rumore deterministico in [-0,5; 0,5) per pixel: lo stesso a schermo e nell'esportazione, niente bande nelle sfumature. */
function ditherAt(index: number): number {
  let x = Math.imul(index ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16;
  return (x >>> 0) / 4294967296 - 0.5;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** FNV-1a a 32 bit, due volte con semi diversi: un id breve e stabile per il contenuto della tabella. */
function contentId(text: string): string {
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 0x01000193);
    b = Math.imul(b ^ code, 0x5bd1e995);
  }
  return `lut-${(a >>> 0).toString(16).padStart(8, "0")}${(b >>> 0).toString(16).padStart(8, "0")}`;
}

/** Il look da conservare: griglia ridotta a {@link LOOK_MAX_GRID} se serve, ingresso riportato a 0-1, valori a 16 bit. */
export function lookFromCube(cube: Extract<ParsedCube, { ok: true }>): AlbumColorLook {
  const size = Math.min(cube.size, LOOK_MAX_GRID);
  const sameDomain = cube.domainMin.every((value) => value === 0) && cube.domainMax.every((value) => value === 1);
  const words = new Uint16Array(size * size * size * 3);
  let index = 0;
  for (let b = 0; b < size; b += 1) for (let g = 0; g < size; g += 1) for (let r = 0; r < size; r += 1) {
    const color = [r, g, b].map((step, channel) => {
      const value = step / (size - 1);
      // L'ingresso della foto è sempre 0-1: con un dominio diverso si cerca il punto corrispondente nella griglia del file.
      return sameDomain ? value : (value - cube.domainMin[channel]) / (cube.domainMax[channel] - cube.domainMin[channel]);
    });
    const out = size === cube.size && sameDomain
      ? [cube.data[index], cube.data[index + 1], cube.data[index + 2]]
      : sampleLook(cube.data, cube.size, color[0], color[1], color[2]);
    for (let c = 0; c < 3; c += 1) words[index + c] = Math.round(clamp01(out[c]) * 65535);
    index += 3;
  }
  const bytes = new Uint8Array(words.length * 2);
  for (let i = 0; i < words.length; i += 1) { bytes[i * 2] = words[i] & 0xff; bytes[i * 2 + 1] = words[i] >> 8; }
  const table = toBase64(bytes);
  return { id: contentId(`${size}:${table}`), name: cube.name.slice(0, 80), size, table };
}

/** Lunghezza in caratteri base64 della tabella di una griglia `size`³. */
export const lookTableLength = (size: number): number => Math.ceil((size ** 3 * 3 * 2) / 3) * 4;

const decoded = new Map<string, Float32Array>();

/** La tabella del look come numeri 0-1 (decodificata una volta sola per id). */
export function decodeLook(look: AlbumColorLook): Float32Array {
  const cached = decoded.get(look.id);
  if (cached) return cached;
  const bytes = fromBase64(look.table);
  const lut = new Float32Array(bytes.length / 2);
  for (let i = 0; i < lut.length; i += 1) lut[i] = (bytes[i * 2] | (bytes[i * 2 + 1] << 8)) / 65535;
  if (decoded.size > 32) decoded.clear();
  decoded.set(look.id, lut);
  return lut;
}

/** Intensità del look: intera, da 0 a 100; un valore non numerico vale il look pieno. */
export const sanitizeLookAmount = (value: number): number => (Number.isFinite(value) ? Math.round(Math.min(Math.max(value, 0), 100)) : 100);

/** Applica il look ai pixel RGBA (0-255), sul posto, mescolato alla foto secondo l'intensità. La trasparenza resta com'è. */
export function applyLookToPixels(pixels: Uint8ClampedArray, lut: Float32Array, size: number, amount: number): void {
  const mix = sanitizeLookAmount(amount) / 100;
  if (mix === 0) return;
  const out: [number, number, number] = [0, 0, 0];
  // Il risultato ha più precisione degli 8 bit dell'immagine: un rumore di mezzo livello prima dell'arrotondamento
  // (dithering) evita le bande nei cieli e nelle sfumature dopo curve e look forti.
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
    sampleInto(lut, size, r / 255, g / 255, b / 255, out);
    const noise = ditherAt(i >>> 2);
    pixels[i] = r + (out[0] * 255 - r) * mix + noise;
    pixels[i + 1] = g + (out[1] * 255 - g) * mix + noise;
    pixels[i + 2] = b + (out[2] * 255 - b) * mix + noise;
  }
}

/** Il look di una foto, se il progetto lo contiene. */
export function lookOf(project: Pick<Project, "colorLooks">, colorLook: PhotoColorLook | undefined): AlbumColorLook | undefined {
  return colorLook ? project.colorLooks?.find((look) => look.id === colorLook.lookId) : undefined;
}

/** Toglie dal progetto i look che nessuna foto usa più. Lo stesso progetto se non c'è nulla da togliere. */
export function removeUnusedLooks(project: Project): Project {
  if (!project.colorLooks) return project;
  const used = new Set(project.assets.map((asset) => asset.colorLook?.lookId).filter(Boolean));
  const kept = project.colorLooks.filter((look) => used.has(look.id));
  if (kept.length === project.colorLooks.length) return project;
  const { colorLooks: _old, ...rest } = project;
  return kept.length ? { ...rest, colorLooks: kept } : rest;
}

/**
 * Applica un look (o lo toglie, con `undefined`) a una o più foto, con la sua intensità. Il look entra nel progetto se non c'è,
 * ed esce quando nessuna foto lo usa più. Lo stesso progetto se non cambia nulla.
 */
export function setColorLook(project: Project, assetIds: readonly string[], look: AlbumColorLook | undefined, amount: number): Project {
  const ids = new Set(assetIds);
  const next: PhotoColorLook | undefined = look ? { lookId: look.id, amount: sanitizeLookAmount(amount) } : undefined;
  const same = (current: PhotoColorLook | undefined) => (current?.lookId ?? null) === (next?.lookId ?? null) && (!next || current?.amount === next.amount);
  if (!project.assets.some((asset) => ids.has(asset.id) && !same(asset.colorLook))) return project;
  const assets = project.assets.map((asset) => {
    if (!ids.has(asset.id) || same(asset.colorLook)) return asset;
    const { colorLook: _old, ...rest } = asset;
    return next ? { ...rest, colorLook: next } : rest;
  });
  const looks = look && !project.colorLooks?.some((candidate) => candidate.id === look.id) ? [...(project.colorLooks ?? []), look] : project.colorLooks;
  return touch(removeUnusedLooks({ ...project, assets, ...(looks ? { colorLooks: looks } : {}) }));
}
