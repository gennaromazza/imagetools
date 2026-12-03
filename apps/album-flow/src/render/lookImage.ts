import type { AlbumColorLook } from "@photo-tools/shared-types";
import { applyLookToPixels, decodeLook } from "../model/colorLook";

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

async function lookCanvas(src: string, look: AlbumColorLook, amount: number): Promise<HTMLCanvasElement> {
  const image = await loadImage(src);
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context || !canvas.width || !canvas.height) throw new Error("Tela non disponibile.");
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  applyLookToPixels(pixels.data, decodeLook(look), look.size, amount);
  context.putImageData(pixels, 0, 0);
  return canvas;
}

/** Immagine con il look, come data URL JPEG (per l'esportazione: SVG e JPG autonomi). `null` se l'immagine non si legge. */
export async function lookDataUrl(src: string, look: AlbumColorLook, amount: number, quality = 0.95): Promise<string | null> {
  try {
    const canvas = await lookCanvas(src, look, amount);
    const url = canvas.toDataURL("image/jpeg", quality);
    canvas.width = canvas.height = 0;
    return url;
  } catch {
    return null;
  }
}

/** Immagine con il look, come URL a oggetto (per lo schermo). `null` se l'immagine non si legge. */
export async function lookObjectUrl(src: string, look: AlbumColorLook, amount: number): Promise<string | null> {
  try {
    const canvas = await lookCanvas(src, look, amount);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    canvas.width = canvas.height = 0;
    return blob ? URL.createObjectURL(blob) : null;
  } catch {
    return null;
  }
}
