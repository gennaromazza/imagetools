import type { PhotoBandMix, PhotoColorBand, PhotoColorTone, PhotoCurveChannel, PhotoGrade, PhotoToneRange } from "@photo-tools/shared-types";
import { sampleLook } from "./colorLook";
import { touch, type Project } from "./project";

/**
 * Correzioni non lineari stile Lightroom: Luci, Ombre, Bianchi, Neri, Vividezza, Curva di viraggio, Bianco e nero, Mixer colori e Color grading.
 * Lavorano sui valori sRGB (0-1) di ogni pixel, dopo il look e prima dei cursori lineari, sempre in quest'ordine:
 *   1. Luci, Ombre, Bianchi e Neri: una curva della luminanza che non si inverte mai; il colore del pixel resta lo stesso, cambia solo quanto è chiaro;
 *   2. Curva di viraggio: quella di tutti i canali, poi quelle di rosso, verde e blu;
 *   3. Bianco e nero (con il contributo di ogni colore) oppure Mixer colori (tonalità, saturazione e luminanza degli otto colori,
 *      con passaggi morbidi fra colori vicini e nessun effetto sui grigi) e Vividezza;
 *   4. Color grading: una spinta di colore a luminanza zero, pesata sull'intervallo tonale; per ultimo, così colora anche il bianco e nero.
 * Il look e queste correzioni si fondono in una sola LUT 3D per foto ({@link gradeTable}): stesso calcolo a schermo e nell'esportazione.
 */

export const TONE_LIMIT = 100;
export const TONE_RANGES: readonly PhotoToneRange[] = ["shadows", "midtones", "highlights"];
export const CURVE_CHANNELS: readonly PhotoCurveChannel[] = ["rgb", "red", "green", "blue"];
/** Punti della curva: da 2 (gli estremi) a 16. */
export const CURVE_MAX_POINTS = 16;
export const COLOR_BANDS: readonly PhotoColorBand[] = ["red", "orange", "yellow", "green", "aqua", "blue", "purple", "magenta"];
const BAND_KEYS = ["hue", "saturation", "luminance"] as const;

export const TONE_RANGE_LABELS: Record<PhotoToneRange, string> = { shadows: "Ombre", midtones: "Mezzitoni", highlights: "Luci" };
export const COLOR_BAND_LABELS: Record<PhotoColorBand, { label: string; swatch: string }> = {
  red: { label: "Rossi", swatch: "#e5484d" },
  orange: { label: "Arancioni", swatch: "#f08c2e" },
  yellow: { label: "Gialli", swatch: "#f2d13a" },
  green: { label: "Verdi", swatch: "#46b450" },
  aqua: { label: "Acqua", swatch: "#2fc4c4" },
  blue: { label: "Blu", swatch: "#3b6fe0" },
  purple: { label: "Viola", swatch: "#8a4fd8" },
  magenta: { label: "Magenta", swatch: "#d63fb0" },
};
/** Centro di ogni colore sul cerchio delle tonalità (gradi), come nel mixer di Lightroom. */
const BAND_HUES: Record<PhotoColorBand, number> = { red: 0, orange: 30, yellow: 60, green: 120, aqua: 180, blue: 240, purple: 270, magenta: 300 };

const finite = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);
const clampTo = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
/** Mezzo punto di precisione, come i cursori lineari. */
const snap = (value: number, min = -TONE_LIMIT, max = TONE_LIMIT) => Math.round(clampTo(finite(value), min, max) * 2) / 2;
const snapHue = (value: number) => { const hue = Math.round(finite(value)) % 360; return hue < 0 ? hue + 360 : hue; };

/** I valori nei limiti e arrotondati, senza gli zeri; `undefined` se non resta nessun effetto. Ordine delle chiavi sempre lo stesso. */
export function sanitizeTone(value: PhotoColorTone | undefined | null): PhotoColorTone | undefined {
  if (!value) return undefined;
  const out: PhotoColorTone = {};
  const highlights = snap(value.highlights ?? 0);
  const shadows = snap(value.shadows ?? 0);
  if (highlights) out.highlights = highlights;
  if (shadows) out.shadows = shadows;
  for (const key of ["whites", "blacks", "vibrance"] as const) { const next = snap(value[key] ?? 0); if (next) out[key] = next; }
  const curve: Partial<Record<PhotoCurveChannel, number[]>> = {};
  for (const channel of CURVE_CHANNELS) { const points = sanitizeCurve(value.curve?.[channel]); if (points) curve[channel] = points; }
  if (Object.keys(curve).length) out.curve = curve;
  const grading: Partial<Record<PhotoToneRange, PhotoGrade>> = {};
  for (const range of TONE_RANGES) {
    const grade = value.grading?.[range];
    const saturation = grade ? snap(grade.saturation, 0, TONE_LIMIT) : 0;
    if (grade && saturation) grading[range] = { hue: snapHue(grade.hue), saturation };
  }
  if (Object.keys(grading).length) out.grading = grading;
  const mixer: Partial<Record<PhotoColorBand, PhotoBandMix>> = {};
  for (const band of COLOR_BANDS) {
    const mix = value.mixer?.[band];
    if (!mix) continue;
    const clean: PhotoBandMix = {};
    for (const key of BAND_KEYS) { const next = snap(mix[key] ?? 0); if (next) clean[key] = next; }
    if (Object.keys(clean).length) mixer[band] = clean;
  }
  if (Object.keys(mixer).length) out.mixer = mixer;
  if (value.mono) {
    const mix: Partial<Record<PhotoColorBand, number>> = {};
    for (const band of COLOR_BANDS) { const next = snap(value.mono.mix?.[band] ?? 0); if (next) mix[band] = next; }
    out.mono = Object.keys(mix).length ? { mix } : {};
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * Una curva ripulita: coppie intere 0-255, ingressi crescenti senza doppioni, estremi 0 e 255 sempre presenti, al massimo
 * {@link CURVE_MAX_POINTS} punti. `undefined` se è la diagonale (nessun effetto) o se non si legge.
 */
export function sanitizeCurve(points: readonly number[] | undefined | null): number[] | undefined {
  if (!points || points.length < 4) return undefined;
  const pairs: Array<[number, number]> = [];
  for (let i = 0; i + 1 < points.length; i += 2) {
    const x = Math.round(clampTo(finite(points[i]), 0, 255)), y = Math.round(clampTo(finite(points[i + 1]), 0, 255));
    pairs.push([x, y]);
  }
  pairs.sort((a, b) => a[0] - b[0]);
  const unique: Array<[number, number]> = [];
  for (const pair of pairs) if (!unique.length || unique[unique.length - 1][0] !== pair[0]) unique.push(pair); else unique[unique.length - 1] = pair;
  if (unique[0][0] !== 0) unique.unshift([0, 0]);
  if (unique[unique.length - 1][0] !== 255) unique.push([255, 255]);
  const kept = unique.length > CURVE_MAX_POINTS ? [...unique.slice(0, CURVE_MAX_POINTS - 1), unique[unique.length - 1]] : unique;
  if (kept.every(([x, y]) => x === y)) return undefined;
  return kept.flat();
}

export const isNeutralTone = (value: PhotoColorTone | undefined | null): boolean => sanitizeTone(value) === undefined;
/** Firma stabile di una correzione (per confronti e cache). */
export const toneKey = (value: PhotoColorTone | undefined | null): string => JSON.stringify(sanitizeTone(value) ?? {});
export const sameTone = (a: PhotoColorTone | undefined | null, b: PhotoColorTone | undefined | null): boolean => toneKey(a) === toneKey(b);

// ------------------------------------------------------------------ calcolo

const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const unit = (value: number) => (value <= 0 ? 0 : value >= 1 ? 1 : value);

/** Quanto spostano la luminanza Ombre e Luci al massimo: abbastanza per aprire un controluce, senza bruciare. */
const TONE_AMPLITUDE = 0.22;
/** Campane morbide, nulle (e piatte) sul nero e sul bianco: le ombre hanno il massimo verso 0,4, le luci verso 0,6. */
const SHADOW_BELL = (l: number) => 28.94 * l * l * (1 - l) ** 3;
const LIGHT_BELL = (l: number) => 28.94 * l ** 3 * (1 - l) ** 2;
const CURVE_STEPS = 1024;

/** Bianchi e Neri spostano gli estremi: al massimo di un quinto della scala, con un effetto che scende morbido verso il centro. */
const ENDS_AMPLITUDE = 0.2;
const curves = new Map<string, Float32Array>();

/** La curva della luminanza per Luci, Ombre, Bianchi e Neri, campionata e resa monotona (una curva che si inverte darebbe aloni). */
function toneCurve(tone: PhotoColorTone): Float32Array {
  const shadows = (tone.shadows ?? 0) / TONE_LIMIT, highlights = (tone.highlights ?? 0) / TONE_LIMIT;
  const whites = (tone.whites ?? 0) / TONE_LIMIT, blacks = (tone.blacks ?? 0) / TONE_LIMIT;
  const key = `${shadows}|${highlights}|${whites}|${blacks}`;
  const hit = curves.get(key);
  if (hit) return hit;
  const curve = new Float32Array(CURVE_STEPS + 1);
  let previous = 0;
  for (let i = 0; i <= CURVE_STEPS; i += 1) {
    const l = i / CURVE_STEPS;
    const bells = TONE_AMPLITUDE * (shadows * SHADOW_BELL(l) + highlights * LIGHT_BELL(l));
    const ends = ENDS_AMPLITUDE * (whites * l ** 3 + blacks * (1 - l) ** 3);
    const value = unit(l + bells + ends);
    previous = i === 0 ? value : Math.max(previous, value);
    curve[i] = previous;
  }
  if (curves.size > 64) curves.clear();
  curves.set(key, curve);
  return curve;
}

const pointCurves = new Map<string, Float32Array>();

/**
 * La curva di viraggio come tabella di 256 valori (0-1), con un'interpolazione morbida che non oscilla tra i punti
 * (Fritsch-Carlson): fra due punti che salgono la curva sale sempre, come in Lightroom.
 */
export function curveTable(points: readonly number[]): Float32Array {
  const key = points.join(",");
  const hit = pointCurves.get(key);
  if (hit) return hit;
  const xs: number[] = [], ys: number[] = [];
  for (let i = 0; i + 1 < points.length; i += 2) { xs.push(points[i]); ys.push(points[i + 1]); }
  const n = xs.length;
  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i += 1) slopes.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  const tangents = new Array<number>(n);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];
  for (let i = 1; i < n - 1; i += 1) tangents[i] = slopes[i - 1] * slopes[i] <= 0 ? 0 : (slopes[i - 1] + slopes[i]) / 2;
  for (let i = 0; i < n - 1; i += 1) {
    if (slopes[i] === 0) { tangents[i] = 0; tangents[i + 1] = 0; continue; }
    const a = tangents[i] / slopes[i], b = tangents[i + 1] / slopes[i];
    const h = a * a + b * b;
    if (h > 9) { const t = 3 / Math.sqrt(h); tangents[i] = t * a * slopes[i]; tangents[i + 1] = t * b * slopes[i]; }
  }
  const table = new Float32Array(256);
  let segment = 0;
  for (let x = 0; x < 256; x += 1) {
    while (segment < n - 2 && x > xs[segment + 1]) segment += 1;
    const x0 = xs[segment], x1 = xs[segment + 1], width = x1 - x0;
    const t = width > 0 ? (x - x0) / width : 0;
    const t2 = t * t, t3 = t2 * t;
    const y = (2 * t3 - 3 * t2 + 1) * ys[segment] + (t3 - 2 * t2 + t) * width * tangents[segment] + (-2 * t3 + 3 * t2) * ys[segment + 1] + (t3 - t2) * width * tangents[segment + 1];
    table[x] = unit(y / 255);
  }
  if (pointCurves.size > 64) pointCurves.clear();
  pointCurves.set(key, table);
  return table;
}

function readTable(table: Float32Array, value: number): number {
  const position = unit(value) * 255;
  const index = Math.min(Math.floor(position), 254);
  return table[index] + (table[index + 1] - table[index]) * (position - index);
}

function readCurve(curve: Float32Array, l: number): number {
  const position = unit(l) * CURVE_STEPS;
  const index = Math.min(Math.floor(position), CURVE_STEPS - 1);
  return curve[index] + (curve[index + 1] - curve[index]) * (position - index);
}

/** RGB pieno (0-1) di una tonalità, con la sua luminanza tolta: una spinta di colore che non schiarisce né scurisce. */
function chromaOf(hue: number): [number, number, number] {
  const [r, g, b] = hslToRgb(hue, 1, 0.5);
  const l = luma(r, g, b);
  return [r - l, g - l, b - l];
}

/** Quanto spinge il Color grading alla saturazione 100. */
const GRADE_STRENGTH = 0.22;

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s <= 0) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t: number) => {
    let x = t;
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  const hue = (((h % 360) + 360) % 360) / 360;
  return [channel(hue + 1 / 3), channel(hue), channel(hue - 1 / 3)];
}

// ---- Spazio percettivo OKLab / OKLCH (Björn Ottosson, 2020): tonalità che non virano cambiando saturazione o luminosità.

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

/** sRGB (0-1) → OKLCH: luminosità percettiva 0-1, croma, tonalità in gradi. */
export function rgbToOklch(r: number, g: number, b: number): [number, number, number] {
  const lr = toLinear(r), lg = toLinear(g), lb = toLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const h = (Math.atan2(B, A) * 180) / Math.PI;
  return [L, Math.hypot(A, B), h < 0 ? h + 360 : h];
}

/** OKLCH → sRGB lineare non tagliato (può uscire da 0-1). */
function oklchToLinear(L: number, C: number, h: number): [number, number, number] {
  const rad = (h * Math.PI) / 180;
  const A = C * Math.cos(rad), B = C * Math.sin(rad);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}

const inGamut = ([r, g, b]: readonly number[]) => r >= -1e-4 && g >= -1e-4 && b >= -1e-4 && r <= 1.0001 && g <= 1.0001 && b <= 1.0001;

/**
 * OKLCH → sRGB (0-1). Se il colore chiesto non esiste in sRGB si riduce solo il croma, tenendo tonalità e luminosità
 * (mappatura della gamma): un colore spinto troppo diventa meno saturo, non cambia tinta né si appiattisce in un tono pieno.
 */
export function oklchToRgb(L: number, C: number, h: number): [number, number, number] {
  const light = clampTo(L, 0, 1);
  let rgb = oklchToLinear(light, C, h);
  if (!inGamut(rgb)) {
    let lo = 0, hi = C;
    for (let i = 0; i < 14; i += 1) { const mid = (lo + hi) / 2; if (inGamut(oklchToLinear(light, mid, h))) lo = mid; else hi = mid; }
    rgb = oklchToLinear(light, lo, h);
  }
  return [toGamma(unit(rgb[0])), toGamma(unit(rgb[1])), toGamma(unit(rgb[2]))];
}

/** Tonalità OKLCH dei colori del mixer: le stesse tinte pure di prima (rosso 0°, arancio 30°… in HSL) misurate nello spazio percettivo. */
const BAND_OK_HUES: Record<PhotoColorBand, number> = Object.fromEntries(COLOR_BANDS.map((band) => [band, rgbToOklch(...hslToRgb(BAND_HUES[band], 1, 0.5))[2]])) as Record<PhotoColorBand, number>;

/** Pesi dei colori del mixer per una tonalità OKLCH: i due colori vicini si dividono il pixel, con un passaggio lineare. */
function bandWeights(hue: number): Array<[PhotoColorBand, number]> {
  const first = BAND_OK_HUES[COLOR_BANDS[0]];
  let h = ((hue % 360) + 360) % 360;
  if (h < first) h += 360;
  for (let i = 0; i < COLOR_BANDS.length; i += 1) {
    const from = COLOR_BANDS[i], to = COLOR_BANDS[(i + 1) % COLOR_BANDS.length];
    const start = BAND_OK_HUES[from];
    const end = BAND_OK_HUES[to] + (i === COLOR_BANDS.length - 1 ? 360 : 0);
    if (h >= start && h < end) { const t = (h - start) / (end - start); return [[from, 1 - t], [to, t]]; }
  }
  return [["red", 1]];
}

/** Croma OKLCH oltre il quale un colore conta «pieno» nel mixer (sotto, l'effetto sfuma fino a zero sui grigi). */
const CHROMA_PRESENT = 0.08;
/** Croma di un colore già molto saturo, per la Vividezza. */
const CHROMA_VIVID = 0.25;

/** Spostamento di tonalità massimo del mixer (gradi). */
const MIX_HUE = 30;
/** Spostamento di luminosità massimo del mixer. */
const MIX_LIGHT = 0.3;
/** Quanto un colore del mixer B/N schiarisce o scurisce il suo grigio al massimo. */
const MONO_STRENGTH = 0.6;
/** Spinta della Vividezza su un colore spento. */
const VIBRANCE_STRENGTH = 1.2;

/** Un pixel (0-1) attraverso Luci/Ombre, Color grading e Mixer colori. */
export function applyTone(r: number, g: number, b: number, value: PhotoColorTone | undefined | null): [number, number, number] {
  const tone = sanitizeTone(value);
  if (!tone) return [r, g, b];
  return toneStep(tone, r, g, b);
}

/** Il calcolo vero, su una correzione già ripulita (nella costruzione della tabella si ripulisce una volta sola). */
function toneStep(tone: PhotoColorTone, r0: number, g0: number, b0: number): [number, number, number] {
  let r = r0, g = g0, b = b0;
  // 1. Luci, Ombre, Bianchi, Neri: cambia solo quanto è chiaro il pixel, non il suo colore.
  if (tone.shadows || tone.highlights || tone.whites || tone.blacks) {
    const l = luma(r, g, b);
    const next = readCurve(toneCurve(tone), l);
    if (l > 1e-4) { const k = next / l; r = unit(r * k); g = unit(g * k); b = unit(b * k); }
    else { r = g = b = next; }
  }
  // 2. Curva di viraggio: prima quella di tutti i canali, poi quelle dei singoli canali.
  if (tone.curve) {
    const all = tone.curve.rgb ? curveTable(tone.curve.rgb) : null;
    if (all) { r = readTable(all, r); g = readTable(all, g); b = readTable(all, b); }
    if (tone.curve.red) r = readTable(curveTable(tone.curve.red), r);
    if (tone.curve.green) g = readTable(curveTable(tone.curve.green), g);
    if (tone.curve.blue) b = readTable(curveTable(tone.curve.blue), b);
  }
  if (tone.mono) {
    // 3a. Bianco e nero: ogni colore schiarisce o scurisce il suo grigio (come il mixer B/N di Lightroom).
    let gray = luma(r, g, b);
    if (tone.mono.mix) {
      const [, c, h] = rgbToOklch(r, g, b);
      if (c > 1e-4) {
        let shift = 0;
        for (const [band, weight] of bandWeights(h)) shift += weight * ((tone.mono.mix[band] ?? 0) / TONE_LIMIT);
        gray = unit(gray * (1 + shift * MONO_STRENGTH * Math.min(1, c / CHROMA_PRESENT)));
      }
    }
    r = g = b = gray;
  } else {
    // 3b. Mixer colori e Vividezza, in OKLCH: la tonalità resta quella (un blu saturato non diventa viola) e il colore resta nella gamma.
    if (tone.mixer || tone.vibrance) {
      let [L, c, h] = rgbToOklch(r, g, b);
      if (c > 1e-4) {
        if (tone.mixer) {
          let hueShift = 0, satShift = 0, lightShift = 0;
          for (const [band, weight] of bandWeights(h)) {
            const mix = tone.mixer[band];
            if (!mix || weight <= 0) continue;
            hueShift += weight * ((mix.hue ?? 0) / TONE_LIMIT) * MIX_HUE;
            satShift += weight * ((mix.saturation ?? 0) / TONE_LIMIT);
            lightShift += weight * ((mix.luminance ?? 0) / TONE_LIMIT);
          }
          // I colori poco saturi (pelle chiara, grigi caldi) si muovono meno: niente scatti dove il colore è appena accennato.
          const presence = Math.min(1, c / CHROMA_PRESENT);
          h += hueShift * presence;
          c = Math.max(0, c * (1 + satShift * presence));
          L = clampTo(L + lightShift * MIX_LIGHT * presence * Math.min(L, 1 - L) * 2, 0, 1);
        }
        if (tone.vibrance) {
          // Più effetto sui colori spenti, metà effetto sulla pelle (tonalità OKLCH fra 35° e 80°).
          const skin = h >= 35 && h <= 80 ? 0.5 : 1;
          const room = Math.max(0, 1 - c / CHROMA_VIVID);
          c = Math.max(0, c * (1 + (tone.vibrance / TONE_LIMIT) * room * skin * VIBRANCE_STRENGTH));
        }
        [r, g, b] = oklchToRgb(L, c, h);
      }
    }
  }
  // 4. Color grading per ultimo: colora anche il bianco e nero (viraggio).
  if (tone.grading) {
    const l = luma(r, g, b);
    const weights: Record<PhotoToneRange, number> = { shadows: (1 - l) ** 2, midtones: 2 * l * (1 - l), highlights: l * l };
    let dr = 0, dg = 0, db = 0;
    for (const range of TONE_RANGES) {
      const grade = tone.grading[range];
      if (!grade) continue;
      const push = weights[range] * (grade.saturation / TONE_LIMIT) * GRADE_STRENGTH;
      const [cr, cg, cb] = chromaOf(grade.hue);
      dr += cr * push; dg += cg * push; db += cb * push;
    }
    r = unit(r + dr); g = unit(g + dg); b = unit(b + db);
  }
  return [unit(r), unit(g), unit(b)];
}

/** Lato della tabella che fonde look e correzioni: 33 punti per canale, come i look. */
export const GRADE_SIZE = 33;

/**
 * Una sola LUT 3D (`GRADE_SIZE`³, rosso più veloce) con il look mescolato all'intensità e poi Luci/Ombre, Color grading e Mixer.
 * `null` se non c'è nulla da fare (nessun look o intensità zero, e nessuna correzione).
 */
export function gradeTable(look: { lut: Float32Array; size: number } | undefined, amount: number, value: PhotoColorTone | undefined | null, size = GRADE_SIZE): Float32Array | null {
  const tone = sanitizeTone(value);
  const mix = look ? clampTo(finite(amount), 0, 100) / 100 : 0;
  if (!tone && mix === 0) return null;
  const n = Math.max(2, Math.round(size));
  const out = new Float32Array(n * n * n * 3);
  let index = 0;
  for (let bi = 0; bi < n; bi += 1) for (let gi = 0; gi < n; gi += 1) for (let ri = 0; ri < n; ri += 1) {
    let r = ri / (n - 1), g = gi / (n - 1), b = bi / (n - 1);
    if (look && mix > 0) {
      const [lr, lg, lb] = sampleLook(look.lut, look.size, r, g, b);
      r += (lr - r) * mix; g += (lg - g) * mix; b += (lb - b) * mix;
    }
    if (tone) [r, g, b] = toneStep(tone, r, g, b);
    out[index] = r; out[index + 1] = g; out[index + 2] = b;
    index += 3;
  }
  return out;
}

/** Imposta (o toglie, con `undefined`) Luci/Ombre, Color grading e Mixer di una o più foto. Lo stesso progetto se non cambia nulla. */
export function setColorTone(project: Project, assetIds: readonly string[], value: PhotoColorTone | undefined): Project {
  const next = sanitizeTone(value);
  const ids = new Set(assetIds);
  if (!project.assets.some((asset) => ids.has(asset.id) && !sameTone(asset.colorTone, next))) return project;
  return touch({
    ...project,
    assets: project.assets.map((asset) => {
      if (!ids.has(asset.id) || sameTone(asset.colorTone, next)) return asset;
      const { colorTone: _old, ...rest } = asset;
      return next ? { ...rest, colorTone: next } : rest;
    }),
  });
}
