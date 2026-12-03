import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { AlbumColorLook, PhotoColorLook, PhotoColorTone } from "@photo-tools/shared-types";
import { decodeLook } from "../model/colorLook";
import { isNeutralTone, toneKey } from "../model/colorTone";
import { gradeFor, lookObjectUrl } from "../render/lookImage";

/** I look colore del progetto aperto, per id: le celle li cercano qui senza ricevere tutto il progetto. */
export const ColorLooksContext = createContext<ReadonlyMap<string, AlbumColorLook>>(new Map());

/** Una cache LRU di immagini calcolate: le più vecchie escono e il loro URL si libera (con calma: un'immagine può ancora mostrarlo). */
function makeCache(limit: number) {
  const cache = new Map<string, Promise<string | null>>();
  return (key: string, make: () => Promise<string | null>): Promise<string | null> => {
    const hit = cache.get(key);
    if (hit) { cache.delete(key); cache.set(key, hit); return hit; }
    const job = make();
    cache.set(key, job);
    while (cache.size > limit) {
      const [oldest, gone] = cache.entries().next().value as [string, Promise<string | null>];
      cache.delete(oldest);
      void gone.then((url) => { if (url) setTimeout(() => URL.revokeObjectURL(url), 30_000); });
    }
    return job;
  };
}

/** Look pieno (intensità 100) per «look | sorgente»: l'intensità si fa con l'opacità, quindi il cursore resta immediato. */
const lookCache = makeCache(160);
/** Look all'intensità + Luci/Ombre, Color grading e Mixer: cambia a ogni ritocco, quindi se ne tengono meno. */
const gradeCache = makeCache(48);

export interface GradedSrc {
  /** Immagine da sovrapporre alla foto; vuota finché non è pronta o se non c'è nulla da applicare. */
  src: string;
  /** Opacità della sovrapposizione: l'intensità del look da solo, oppure 1 quando l'immagine contiene già tutto. */
  opacity: number;
}

/**
 * La foto con il look e le correzioni tonali, da sovrapporre alla foto. Senza correzioni tonali è il look pieno, mescolato con l'opacità
 * (lo stesso calcolo dell'esportazione); con le correzioni è l'immagine finita. Durante un ritocco resta visibile l'immagine precedente
 * finché la nuova non è pronta: niente lampeggi mentre si trascina un cursore.
 */
export function useLookSrc(src: string, colorLook: PhotoColorLook | undefined, colorTone?: PhotoColorTone): GradedSrc {
  const looks = useContext(ColorLooksContext);
  const look = colorLook ? looks.get(colorLook.lookId) : undefined;
  const amount = colorLook?.amount ?? 100;
  const toned = !isNeutralTone(colorTone);
  const signature = toned ? `${look?.id ?? "-"}:${amount}:${toneKey(colorTone)}` : look ? look.id : "";
  const [state, setState] = useState<{ src: string; for: string; opacity: number; toned: boolean }>({ src: "", for: "", opacity: 0, toned: false });
  const toneRef = useRef(colorTone);
  toneRef.current = colorTone;

  useEffect(() => {
    if (!src || !signature) { setState({ src: "", for: "", opacity: 0, toned: false }); return; }
    // Un'altra foto: via subito l'immagine vecchia. Stessa foto: resta finché la nuova non arriva.
    setState((previous) => (previous.for === src ? previous : { src: "", for: "", opacity: 0, toned: false }));
    let alive = true;
    const run = () => {
      const job = toned
        ? gradeCache(`${signature}|${src}`, () => { const grade = gradeFor(look, amount, toneRef.current); return grade ? lookObjectUrl(src, grade) : Promise.resolve(null); })
        : look ? lookCache(`${look.id}|${src}`, () => lookObjectUrl(src, { lut: decodeLook(look), size: look.size, amount: 100 })) : Promise.resolve(null);
      void job.then((url) => { if (alive) setState({ src: url ?? "", for: src, opacity: toned ? 1 : amount / 100, toned }); });
    };
    // Mentre si trascina un cursore si calcola solo quando la mano si ferma: la finestra «Colore» ha la sua anteprima veloce,
    // e le foto dello spread dietro non devono rubarle tempo a ogni scatto del cursore.
    const timer = toned ? setTimeout(run, 260) : null;
    if (!timer) run();
    return () => { alive = false; if (timer) clearTimeout(timer); };
  }, [src, signature, look, toned, amount]);

  if (!signature || state.for !== src || state.toned !== toned) return { src: "", opacity: 0 };
  // Il look da solo: l'opacità segue subito il cursore dell'intensità, anche prima che l'immagine si ricalcoli (non serve).
  return { src: state.src, opacity: toned ? state.opacity : amount / 100 };
}
