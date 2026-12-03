import { type CSSProperties, useContext, useEffect, useRef, useState } from "react";
import type { PhotoColorLook, PhotoColorTone } from "@photo-tools/shared-types";
import { ColorLooksContext } from "../hooks/useLookSrc";
import { applyLookToPixels } from "../model/colorLook";
import { GRADE_SIZE, isNeutralTone, toneKey } from "../model/colorTone";
import { DRAFT_GRADE_SIZE, gradeFor } from "../render/lookImage";

/** Lato lungo della bozza mostrata mentre si trascina un cursore: si ricalcola in una decina di millisecondi. */
const DRAFT_PIXELS = 640;
/** Dopo quanto tempo dall'ultimo ritocco arriva la versione piena. */
const SETTLE_MS = 180;

interface Sources { src: string; full: ImageData; draft: ImageData }

function readSources(src: string): Promise<Sources | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => {
      const grab = (width: number, height: number) => {
        const canvas = document.createElement("canvas");
        canvas.width = width; canvas.height = height;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) return null;
        context.drawImage(image, 0, 0, width, height);
        try { return context.getImageData(0, 0, width, height); } catch { return null; } finally { canvas.width = canvas.height = 0; }
      };
      const width = Math.max(1, image.naturalWidth), height = Math.max(1, image.naturalHeight);
      const scale = Math.min(1, DRAFT_PIXELS / Math.max(width, height));
      const full = grab(width, height);
      const draft = grab(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
      resolve(full && draft ? { src, full, draft } : null);
    };
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

/**
 * La foto con look e correzioni disegnata direttamente su una tela, per la finestra «Colore»: mentre si trascina un cursore si vede
 * subito una bozza (tabella 17³ su 640 px, un fotogramma), quando la mano si ferma arriva la versione piena (33³ sull'anteprima intera).
 * Niente compressione JPEG in mezzo: il cursore segue il dito. Nulla da disegnare se la foto non ha look né correzioni.
 */
export function GradedCanvas({ src, colorLook, colorTone, hidden, style }: { src: string; colorLook: PhotoColorLook | undefined; colorTone: PhotoColorTone | undefined; hidden: boolean; style: CSSProperties }) {
  const looks = useContext(ColorLooksContext);
  const look = colorLook ? looks.get(colorLook.lookId) : undefined;
  const amount = colorLook?.amount ?? 100;
  const active = Boolean(look && amount > 0) || !isNeutralTone(colorTone);
  const signature = `${look?.id ?? "-"}|${amount}|${toneKey(colorTone)}`;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [sources, setSources] = useState<Sources | null>(null);
  const [painted, setPainted] = useState(false);
  /** La foto è già stata disegnata in piena qualità: i ritocchi successivi passano dalla bozza. */
  const drawn = useRef(false);
  const toneRef = useRef(colorTone);
  toneRef.current = colorTone;

  useEffect(() => {
    let alive = true;
    setSources(null); setPainted(false); drawn.current = false;
    if (src) void readSources(src).then((next) => { if (alive) setSources(next); });
    return () => { alive = false; };
  }, [src]);

  useEffect(() => {
    if (!sources || !active) { drawn.current = false; return; }
    const paint = (data: ImageData, size: number) => {
      const node = canvas.current;
      const context = node?.getContext("2d");
      if (!node || !context) return;
      const grade = gradeFor(look, amount, toneRef.current, size);
      const out = new ImageData(new Uint8ClampedArray(data.data), data.width, data.height);
      if (grade) applyLookToPixels(out.data, grade.lut, grade.size, grade.amount);
      if (node.width !== data.width || node.height !== data.height) { node.width = data.width; node.height = data.height; }
      context.putImageData(out, 0, 0);
      setPainted(true);
    };
    if (!drawn.current) { drawn.current = true; paint(sources.full, GRADE_SIZE); return; }
    // Più ritocchi nello stesso fotogramma: si disegna solo l'ultimo.
    const frame = requestAnimationFrame(() => paint(sources.draft, DRAFT_GRADE_SIZE));
    const timer = window.setTimeout(() => paint(sources.full, GRADE_SIZE), SETTLE_MS);
    return () => { cancelAnimationFrame(frame); window.clearTimeout(timer); };
    // La firma riassume look, intensità e correzioni.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sources, active, signature]);

  if (!active) return null;
  return <canvas ref={canvas} className="colordlg__graded" aria-hidden style={{ ...style, visibility: hidden || !painted ? "hidden" : "visible" }} />;
}
