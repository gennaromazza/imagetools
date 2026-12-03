import { useContext, useEffect, useState } from "react";
import type { PhotoColorAdjust, PhotoColorLook, PhotoColorTone } from "@photo-tools/shared-types";
import { sanitizeAdjust } from "../model/colorAdjust";
import { applyLookToPixels } from "../model/colorLook";
import { finishPixels, histogramOf, type ColorHistogram } from "../model/colorPixels";
import { toneKey } from "../model/colorTone";
import { gradeFor } from "../render/lookImage";
import { ColorLooksContext } from "./useLookSrc";

/** Lato lungo dei pixel analizzati: basta per l'istogramma, l'avviso dei tagli e il contagocce, e si ricalcola in pochi millisecondi. */
const ANALYSIS_PIXELS = 720;
/** Attesa dopo l'ultimo ritocco prima di ricalcolare: mentre si trascina un cursore resta il risultato precedente. */
const SETTLE_MS = 200;

export interface PhotoPixels {
  width: number;
  height: number;
  /** Dopo look e correzioni non lineari, prima dei cursori lineari: è qui che il contagocce misura il colore. */
  graded: Uint8ClampedArray;
  /** La foto finita, come a schermo e nell'esportazione. */
  finished: Uint8ClampedArray;
  histogram: ColorHistogram;
}

let sourceCache: { src: string; data: Promise<ImageData | null> } | null = null;

/** I pixel della foto, ridotti: si leggono una volta per foto. */
function sourcePixels(src: string): Promise<ImageData | null> {
  if (sourceCache?.src === src) return sourceCache.data;
  const data = new Promise<ImageData | null>((resolve) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => {
      const scale = Math.min(1, ANALYSIS_PIXELS / Math.max(image.naturalWidth, image.naturalHeight, 1));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) { resolve(null); return; }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      try { resolve(context.getImageData(0, 0, canvas.width, canvas.height)); } catch { resolve(null); }
      canvas.width = canvas.height = 0;
    };
    image.onerror = () => resolve(null);
    image.src = src;
  });
  sourceCache = { src, data };
  return data;
}

/**
 * La foto finita in piccolo, per l'istogramma, l'avviso di luci bruciate e ombre chiuse e il contagocce: stesso calcolo dello schermo.
 * `null` finché non è pronta o se l'immagine non si legge.
 */
export function usePhotoPixels(src: string, colorLook: PhotoColorLook | undefined, colorTone: PhotoColorTone | undefined, colorAdjust: PhotoColorAdjust | undefined): PhotoPixels | null {
  const looks = useContext(ColorLooksContext);
  const look = colorLook ? looks.get(colorLook.lookId) : undefined;
  const amount = colorLook?.amount ?? 100;
  const signature = `${src}|${look?.id ?? "-"}:${amount}|${toneKey(colorTone)}|${JSON.stringify(sanitizeAdjust(colorAdjust) ?? {})}`;
  const [state, setState] = useState<{ src: string; pixels: PhotoPixels } | null>(null);

  useEffect(() => {
    if (!src) { setState(null); return; }
    let alive = true;
    const timer = window.setTimeout(() => {
      void sourcePixels(src).then((source) => {
        if (!alive) return;
        if (!source) { setState(null); return; }
        const graded = new Uint8ClampedArray(source.data);
        const grade = gradeFor(look, amount, colorTone);
        if (grade) applyLookToPixels(graded, grade.lut, grade.size, grade.amount);
        const finished = new Uint8ClampedArray(graded);
        finishPixels(finished, null, colorAdjust);
        setState({ src, pixels: { width: source.width, height: source.height, graded, finished, histogram: histogramOf(finished) } });
      });
    }, SETTLE_MS);
    return () => { alive = false; window.clearTimeout(timer); };
    // La firma riassume look, intensità, correzioni e cursori: ricalcolare solo quando cambia.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return state && state.src === src ? state.pixels : null;
}

/** Il colore medio (0-1) di un quadratino 5×5 intorno al punto (0-1 sull'immagine non ruotata), dai pixel prima dei cursori lineari. */
export function sampleAround(pixels: PhotoPixels, x: number, y: number): [number, number, number] {
  const cx = Math.round(Math.min(Math.max(x, 0), 1) * (pixels.width - 1));
  const cy = Math.round(Math.min(Math.max(y, 0), 1) * (pixels.height - 1));
  let r = 0, g = 0, b = 0, n = 0;
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      const px = cx + dx, py = cy + dy;
      if (px < 0 || py < 0 || px >= pixels.width || py >= pixels.height) continue;
      const i = (py * pixels.width + px) * 4;
      r += pixels.graded[i]; g += pixels.graded[i + 1]; b += pixels.graded[i + 2]; n += 1;
    }
  }
  return n ? [r / n / 255, g / n / 255, b / n / 255] : [0, 0, 0];
}
