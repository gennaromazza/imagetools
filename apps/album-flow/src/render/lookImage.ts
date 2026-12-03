import type { AlbumColorLook, PhotoColorTone } from "@photo-tools/shared-types";
import { applyLookToPixels, decodeLook } from "../model/colorLook";
import { GRADE_SIZE, gradeTable, isNeutralTone, toneKey } from "../model/colorTone";

/**
 * Il look (LUT 3D) applicato a un'immagine nel browser: si disegna su una tela, si passano i pixel nella LUT e si rilegge.
 * Stesso calcolo di `applyLookToPixels` per lo schermo e per l'esportazione.
 */

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Immagine non leggibile."));
    image.src = src;
  });
}

/** La tabella da applicare: il look da solo (con l'intensità) o, se ci sono correzioni tonali, look e correzioni fusi in una LUT. */
export interface GradeTable { lut: Float32Array; size: number; amount: number }

/** Lato della tabella veloce usata mentre si trascina un cursore: 17³ si calcola in pochi millisecondi. */
export const DRAFT_GRADE_SIZE = 17;

/** Le ultime tabelle calcolate: anteprima, istogramma ed esportazione della stessa foto non le rifanno. */
const tables = new Map<string, GradeTable | null>();

/** La tabella da applicare; `size` più piccolo per l'anteprima mentre si trascina (stesso calcolo, meno punti). */
export function gradeFor(look: AlbumColorLook | undefined, amount: number, tone: PhotoColorTone | undefined, size = GRADE_SIZE): GradeTable | null {
  if (isNeutralTone(tone)) return look && amount > 0 ? { lut: decodeLook(look), size: look.size, amount } : null;
  const key = `${look?.id ?? "-"}|${amount}|${toneKey(tone)}|${size}`;
  const hit = tables.get(key);
  if (hit !== undefined) { tables.delete(key); tables.set(key, hit); return hit; }
  const lut = gradeTable(look ? { lut: decodeLook(look), size: look.size } : undefined, amount, tone, size);
  const grade = lut ? { lut, size, amount: 100 } : null;
  tables.set(key, grade);
  while (tables.size > 8) tables.delete(tables.keys().next().value as string);
  return grade;
}

async function gradedCanvas(src: string, grade: GradeTable): Promise<HTMLCanvasElement> {
  const image = await loadImage(src);
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context || !canvas.width || !canvas.height) throw new Error("Tela non disponibile.");
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  applyLookToPixels(pixels.data, grade.lut, grade.size, grade.amount);
  context.putImageData(pixels, 0, 0);
  return canvas;
}

/** Immagine con il look, come data URL JPEG (per l'esportazione: SVG e JPG autonomi). `null` se l'immagine non si legge. */
export async function lookDataUrl(src: string, grade: GradeTable, quality = 0.95): Promise<string | null> {
  try {
    const canvas = await gradedCanvas(src, grade);
    const url = canvas.toDataURL("image/jpeg", quality);
    canvas.width = canvas.height = 0;
    return url;
  } catch {
    return null;
  }
}

/** Immagine con il look, come URL a oggetto (per lo schermo). `null` se l'immagine non si legge. */
export async function lookObjectUrl(src: string, grade: GradeTable): Promise<string | null> {
  try {
    const canvas = await gradedCanvas(src, grade);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    canvas.width = canvas.height = 0;
    return blob ? URL.createObjectURL(blob) : null;
  } catch {
    return null;
  }
}
