import type { PhotoColorAdjust } from "@photo-tools/shared-types";
import { ADJUST_LIMIT, applyTransform, colorTransform, isNeutralAdjust, sanitizeAdjust, saturationMatrix } from "./colorAdjust";
import { applyLookToPixels } from "./colorLook";

/**
 * La foto finita, pixel per pixel, come la vede il fotografo: tabella del colore (look e correzioni non lineari) e poi i cursori lineari.
 * Serve all'istogramma, all'avviso di luci bruciate e ombre chiuse e al contagocce: stesso calcolo dello schermo e dell'esportazione.
 */

export interface PixelGrade { lut: Float32Array; size: number; amount: number }

/** Applica tabella e cursori lineari ai pixel RGBA (0-255), sul posto. */
export function finishPixels(pixels: Uint8ClampedArray, grade: PixelGrade | null, adjust: PhotoColorAdjust | undefined): void {
  if (grade) applyLookToPixels(pixels, grade.lut, grade.size, grade.amount);
  if (isNeutralAdjust(adjust)) return;
  const transform = colorTransform(adjust);
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b] = applyTransform(pixels[i] / 255, pixels[i + 1] / 255, pixels[i + 2] / 255, transform);
    pixels[i] = Math.round(r * 255); pixels[i + 1] = Math.round(g * 255); pixels[i + 2] = Math.round(b * 255);
  }
}

export interface ColorHistogram {
  red: Uint32Array;
  green: Uint32Array;
  blue: Uint32Array;
  /** Pixel con almeno un canale al massimo (luci bruciate) e con tutti i canali a zero (ombre chiuse), su `total`. */
  clippedHigh: number;
  clippedLow: number;
  total: number;
}

/** Soglie dell'avviso: un canale a 254-255 è bruciato, tutti i canali a 0-1 sono ombre chiuse. */
export const CLIP_HIGH = 254;
export const CLIP_LOW = 1;

const isHigh = (r: number, g: number, b: number) => r >= CLIP_HIGH || g >= CLIP_HIGH || b >= CLIP_HIGH;
const isLow = (r: number, g: number, b: number) => r <= CLIP_LOW && g <= CLIP_LOW && b <= CLIP_LOW;

/** Istogramma per canale dei pixel RGBA, con il conto dei pixel bruciati e chiusi. I pixel trasparenti non contano. */
export function histogramOf(pixels: Uint8ClampedArray): ColorHistogram {
  const red = new Uint32Array(256), green = new Uint32Array(256), blue = new Uint32Array(256);
  let clippedHigh = 0, clippedLow = 0, total = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] === 0) continue;
    const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
    red[r] += 1; green[g] += 1; blue[b] += 1; total += 1;
    if (isHigh(r, g, b)) clippedHigh += 1;
    else if (isLow(r, g, b)) clippedLow += 1;
  }
  return { red, green, blue, clippedHigh, clippedLow, total };
}

/** Maschera da sovrapporre alla foto: rosso dove le luci sono bruciate, blu dove le ombre sono chiuse, trasparente altrove. */
export function clippingMask(pixels: Uint8ClampedArray, which: { high: boolean; low: boolean }): Uint8ClampedArray<ArrayBuffer> {
  const mask = new Uint8ClampedArray(pixels.length);
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
    if (which.high && isHigh(r, g, b)) { mask[i] = 255; mask[i + 1] = 40; mask[i + 2] = 40; mask[i + 3] = 255; }
    else if (which.low && isLow(r, g, b)) { mask[i] = 40; mask[i + 1] = 110; mask[i + 2] = 255; mask[i + 3] = 255; }
  }
  return mask;
}

const LIMIT_WARM = 0.3;
const LIMIT_MAGENTA = 0.2;
const MIN_CHANNEL = 4 / 255;

/**
 * Contagocce del bilanciamento del bianco: Temperatura e Tinta che rendono neutro il colore campionato (0-1, dopo il look e le correzioni
 * non lineari, prima dei cursori). Gli altri cursori restano come sono. `null` se il punto è troppo scuro o troppo saturo per decidere.
 */
export function whiteBalanceFor(sample: readonly [number, number, number], adjust: PhotoColorAdjust | undefined): PhotoColorAdjust | null {
  const current = sanitizeAdjust(adjust) ?? {};
  const matrix = saturationMatrix(colorTransform(current).saturation);
  const [sr, sg, sb] = matrix.map((row) => row[0] * sample[0] + row[1] * sample[1] + row[2] * sample[2]);
  if (Math.min(sr, sg, sb) < MIN_CHANNEL || Math.max(sr, sg, sb) > 0.995) return null;
  // Pendenze dei canali: 2^caldo, 2^-magenta, 2^-caldo (lo stesso fattore comune non cambia la neutralità).
  const warm = Math.log2(sb / sr) / 2;
  const magenta = Math.log2(sg / (2 ** warm * sr));
  const temperature = (warm / LIMIT_WARM) * ADJUST_LIMIT;
  const tint = (magenta / LIMIT_MAGENTA) * ADJUST_LIMIT;
  if (Math.abs(temperature) > ADJUST_LIMIT * 1.5 || Math.abs(tint) > ADJUST_LIMIT * 1.5) return null;
  return sanitizeAdjust({ ...current, temperature, tint }) ?? {};
}
