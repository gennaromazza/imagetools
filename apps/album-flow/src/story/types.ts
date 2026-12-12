/** Tipi del motore del racconto: dalle schede dell'AI e dallo Stile alla proposta dell'album. */

/** Una foto con la sua scheda, pronta per il racconto. */
export interface StoryPhoto {
  assetId: string;
  /** Nome del file senza estensione (come negli altri comandi del connettore). */
  ref: string;
  /** Ora di scatto in ms (0 se manca). */
  time: number;
  orientation: "o" | "v";
  /** Larghezza / altezza. */
  aspect: number;
  moment: string;
  kind: string;
  role: string;
  expression: string;
  notes: string;
  strength: number;
  full: boolean;
  subject: "sx" | "c" | "dx";
  /** Consegnata già in bianco e nero (note «BN»). */
  mono: boolean;
  score: number;
  /** Con chi sono gli sposi («madre+padre»); "" se la foto non è con i parenti. */
  relation: string;
  /** Sposi con genitori, fratelli, testimoni (o la suocera con il bouquet): non si tralasciano. */
  mandatory: boolean;
  chapterId: string | null;
}

export type PageName = "left" | "right" | "full";

export interface StorySpread {
  chapterId: string;
  left?: string[];
  right?: string[];
  full?: string[];
  hero?: string[];
  /** Pagine in «riempi» (le altre a foto intera). */
  fill: PageName[];
  /** Il perché della doppia, per il fotografo e per l'AI. */
  reason: string;
  time: number;
  /** Foglio fisso dello Stile da cui viene. */
  sheetId?: string;
}

export interface StoryProposal {
  styleId: string;
  spreads: StorySpread[];
  leftOut: Array<{ ref: string; reason: string }>;
  warnings: string[];
}
