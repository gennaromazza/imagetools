import { useCallback, useState } from "react";
import type { AlbumColorLook } from "@photo-tools/shared-types";
import { lookFromCube, parseCube } from "../model/colorLook";

/** I look caricati dal fotografo restano su questo computer, pronti per ogni album (il progetto conserva solo quelli che usa). */
const KEY = "filex.albumFlow.colorLooks";
/** Un file .cube più grande di così non è una LUT fotografica (una 65³ pesa circa 7 MB). */
const MAX_FILE_BYTES = 12 * 1024 * 1024;

function read(): AlbumColorLook[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(parsed) ? parsed.filter((look): look is AlbumColorLook => Boolean(look) && typeof look.id === "string" && typeof look.table === "string" && typeof look.size === "number" && typeof look.name === "string") : [];
  } catch {
    return [];
  }
}

function write(looks: AlbumColorLook[]): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(looks)); return true; } catch { return false; }
}

export interface LookImportResult {
  look?: AlbumColorLook;
  message: string;
}

export function useLookLibrary() {
  const [looks, setLooks] = useState<AlbumColorLook[]>(read);

  /** Legge un file .cube e lo aggiunge alla libreria (una LUT già presente non si duplica). */
  const importCube = useCallback(async (file: File): Promise<LookImportResult> => {
    if (!/\.cube$/i.test(file.name)) return { message: "Scegli un file .cube (LUT 3D)." };
    if (file.size > MAX_FILE_BYTES) return { message: "Il file è troppo grande per essere una LUT." };
    const parsed = parseCube(await file.text(), file.name);
    if (!parsed.ok) return { message: parsed.message };
    const look = lookFromCube(parsed);
    const current = read();
    const existing = current.find((candidate) => candidate.id === look.id);
    if (existing) return { look: existing, message: `«${existing.name}» era già nei tuoi look.` };
    const next = [...current, look];
    if (!write(next)) return { look, message: `«${look.name}» si usa in questo album, ma non c'è spazio per conservarlo fra i tuoi look.` };
    setLooks(next);
    return { look, message: `«${look.name}» aggiunto ai tuoi look.` };
  }, []);

  /** Toglie un look dalla libreria; le foto degli album che lo usano lo conservano nel loro progetto. */
  const forget = useCallback((id: string) => {
    const next = read().filter((look) => look.id !== id);
    write(next);
    setLooks(next);
  }, []);

  return { looks, importCube, forget };
}
