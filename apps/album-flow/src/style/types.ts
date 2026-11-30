/**
 * Lo Stile del fotografo: come impagina (numeri, capitoli, fogli fissi, abitudini di pagina, scelta delle foto).
 * Vive in Album Flow, si esporta in un file `.filex-stile.json` e il connettore AI lo legge a ogni sessione.
 * Il motore del racconto (parte 2) usa gli stessi campi per proporre l'album.
 */

export const STYLE_FORMAT = "filex-album-style";
export const STYLE_VERSION = 1;

export interface Range { min: number; target?: number; max: number }
export type PageFit = "fill" | "fit";
/** Da dove viene una regola: misurata su un album, detta dal fotografo, imparata da una correzione, Stile di base. */
export type RuleSource = "measured" | "told" | "learned" | "base";

export interface StyleRule { id: string; text: string; source: RuleSource; from?: string; date: string }

export interface StyleChapter {
  id: string;
  title: string;
  /** Momenti delle schede che appartengono al capitolo (codici del vocabolario). */
  moments: string[];
  spreads: Range;
  photosPerSpread?: number;
  /** Moltiplica le foto massime per scena (la festa ne regge di più). */
  sceneFactor?: number;
  note?: string;
}

/** Un lato di un foglio fisso: quali foto ci vanno. */
export interface SheetSlot {
  roles: string[];
  min?: number;
  max: number;
  /** Parole da cercare nell'espressione della scheda (minuscole, anche parziali: «sedut»). */
  words?: string[];
  /** Ruoli a cui valgono le parole (gli altri ruoli del lato entrano senza); assente = tutti. */
  wordRoles?: string[];
  kinds?: string[];
  orientation?: "o" | "v";
  /** Dettagli di tipi diversi (non tre anelli). */
  varyKinds?: boolean;
}

export type SheetAnchor = { at: "start" | "end" } | { before: string } | { after: string };

/** Un foglio che il fotografo impagina sempre allo stesso modo (es. firme a sinistra, gruppi all'altare a destra). */
export interface FixedSheet {
  id: string;
  title: string;
  /** Id del capitolo. */
  chapter: string;
  anchor: SheetAnchor;
  left?: SheetSlot;
  right?: SheetSlot;
  /** Foto da impaginare insieme sul foglio, disposizione libera. */
  group?: SheetSlot;
}

export interface Term { code: string; label: string }

export interface AlbumStyle {
  format: typeof STYLE_FORMAT;
  version: number;
  id: string;
  name: string;
  /** Tipo di evento (es. «matrimonio»). */
  event: string;
  updatedAt: string;
  sheet: { widthCm: number; heightCm: number };
  size: { spreads: Range; photosPerSpread: Range; selectionShare: Range };
  rhythm: { photosPerSpread: number[]; lightMaxPhotos: number; lightInARow: number };
  chapters: StyleChapter[];
  scenes: { pauseSeconds: number; basePhotos: number; photosPerMinute: number; maxGrowth: number };
  similar: { neverApart: boolean; coupleVariants: number };
  pages: {
    singlePhoto: PageFit;
    multiPhoto: PageFit;
    fullSheetShare: Range;
    fullSheetPhotos: Range;
    marginCm: number;
    gapCm: number;
    maxSingleVertical: number;
    mono: "delivered-only" | "allowed";
    /** Composizioni preferite, nella notazione dei modelli (es. «R(o,C(o,o))»). */
    preferredShapes: string[];
  };
  scoring: { minStrength: number; roleBonus: Record<string, number> };
  fixedSheets: FixedSheet[];
  vocabulary: { moments: Term[]; kinds: Term[]; roles: Term[] };
  rules: StyleRule[];
}

export type StyleResult = { ok: true; style: AlbumStyle; warnings: string[] } | { ok: false; error: string };
