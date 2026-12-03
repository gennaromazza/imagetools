import { createContext, useContext, useEffect, useState } from "react";
import type { AlbumColorLook, PhotoColorLook } from "@photo-tools/shared-types";
import { lookObjectUrl } from "../render/lookImage";

/** I look colore del progetto aperto, per id: le celle li cercano qui senza ricevere tutto il progetto. */
export const ColorLooksContext = createContext<ReadonlyMap<string, AlbumColorLook>>(new Map());

/** Immagini con il look pieno già calcolate, per «id del look | sorgente». Le più vecchie escono (e il loro URL si libera). */
const cache = new Map<string, Promise<string | null>>();
const CACHE_LIMIT = 160;

function lookedImage(src: string, look: AlbumColorLook): Promise<string | null> {
  const key = `${look.id}|${src}`;
  const hit = cache.get(key);
  if (hit) { cache.delete(key); cache.set(key, hit); return hit; }
  const job = lookObjectUrl(src, look, 100);
  cache.set(key, job);
  while (cache.size > CACHE_LIMIT) {
    const [oldest, gone] = cache.entries().next().value as [string, Promise<string | null>];
    cache.delete(oldest);
    void gone.then((url) => { if (url) setTimeout(() => URL.revokeObjectURL(url), 30_000); });
  }
  return job;
}

/**
 * Sorgente della foto con il look pieno, da sovrapporre alla foto con l'opacità dell'intensità (mescolare con l'opacità
 * è lo stesso calcolo dell'esportazione, ma il cursore resta immediato). Stringa vuota finché non è pronta o senza look.
 */
export function useLookSrc(src: string, colorLook: PhotoColorLook | undefined): string {
  const looks = useContext(ColorLooksContext);
  const look = colorLook ? looks.get(colorLook.lookId) : undefined;
  const [looked, setLooked] = useState("");
  useEffect(() => {
    setLooked("");
    if (!src || !look) return;
    let alive = true;
    void lookedImage(src, look).then((url) => { if (alive) setLooked(url ?? ""); });
    return () => { alive = false; };
  }, [src, look]);
  return looked;
}
