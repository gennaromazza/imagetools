import type { AlbumAgentNote, AlbumAssetV2 } from "@photo-tools/shared-types";
import { createEmptyProject, type Project } from "../model/project";

/**
 * Un matrimonio sintetico con le schede dell'AI, per i test del motore del racconto: orari di una giornata vera
 * (casa sposo, casa sposa, uscita, chiesa, esterni, ristorante) e i ruoli che lo Stile riconosce.
 */

const DAY = Date.UTC(2026, 5, 26);
const at = (hhmm: string, plusSeconds = 0) => {
  const [h, m] = hhmm.split(":").map(Number);
  return DAY + (h * 3600 + m * 60 + plusSeconds) * 1000;
};

interface Scene {
  start: string;
  /** Secondi tra uno scatto e l'altro. */
  every?: number;
  moment: string;
  kind: string;
  role: string;
  /** Una per foto (si ripete l'ultima se sono meno). */
  expressions: string[];
  count?: number;
  strength?: number | number[];
  full?: boolean;
  /** «o», «v» o una sequenza che si ripete («oov»). */
  shape?: string;
  notes?: string;
}

const SCENES: Scene[] = [
  { start: "09:00", every: 40, moment: "PSO", kind: "D", role: "dettaglio", expressions: ["scarpe dello sposo", "orologio", "gemelli", "profumo", "cravatta", "giacca appesa"], strength: [4, 3, 4, 3, 3, 4] },
  { start: "09:20", every: 30, moment: "PSO", kind: "R", role: "vestizione", expressions: ["sposo si allaccia la camicia", "sposo si annoda la cravatta", "sposo allo specchio"], count: 8, strength: [3, 4, 5, 3, 4, 3, 4, 3], shape: "vo", full: true },
  { start: "09:40", every: 20, moment: "PSO", kind: "MB", role: "con-parenti", expressions: ["sposo con la madre"], count: 3, strength: [4, 3, 3] },
  { start: "09:45", every: 20, moment: "PSO", kind: "MB", role: "con-parenti", expressions: ["sposo con il padre"], count: 3, strength: [4, 3, 4] },
  { start: "09:52", every: 30, moment: "PSO", kind: "FI", role: "spontanea", expressions: ["sposo ride con gli amici"], count: 6, strength: [3, 4, 3, 3, 4, 3] },
  { start: "10:30", every: 40, moment: "PSA", kind: "D", role: "dettaglio", expressions: ["abito appeso", "scarpe della sposa", "bouquet", "fedi", "profumo", "orecchini"], strength: [4, 4, 3, 4, 3, 3] },
  { start: "10:50", every: 40, moment: "PSA", kind: "R", role: "vestizione", expressions: ["sposa al trucco", "sposa indossa l'abito", "sposa allo specchio"], count: 10, strength: [3, 4, 4, 5, 3, 3, 4, 3, 4, 3], shape: "vvo" },
  { start: "11:10", every: 20, moment: "PSA", kind: "MB", role: "con-parenti", expressions: ["sposa con la madre"], count: 3, strength: [5, 4, 3] },
  { start: "11:20", every: 20, moment: "PSA", kind: "MB", role: "con-parenti", expressions: ["sposa con il padre"], count: 3, strength: [4, 4, 3] },
  { start: "11:30", every: 20, moment: "PSA", kind: "MB", role: "bouquet-suocera", expressions: ["la suocera consegna il bouquet"], count: 2, strength: [4, 3] },
  { start: "11:40", every: 30, moment: "PSA", kind: "R", role: "ritratto", expressions: ["ritratto della sposa"], count: 8, strength: [3, 4, 5, 4, 3, 4, 3, 4], shape: "ovo", full: true },
  { start: "12:02", every: 20, moment: "USC", kind: "FI", role: "spontanea", expressions: ["la sposa esce di casa"], count: 3, strength: [4, 3, 3] },
  { start: "12:30", every: 30, moment: "CER", kind: "FI", role: "ingresso", expressions: ["ingresso della sposa con il padre"], count: 4, strength: [4, 5, 3, 3] },
  { start: "12:35", every: 30, moment: "CER", kind: "D", role: "dettaglio-chiesa", expressions: ["facciata", "ventagli sui banchi", "altare", "libretti", "fiori sull'altare", "portale"], strength: [3, 4, 3, 3, 4, 3] },
  { start: "12:40", every: 30, moment: "CER", kind: "A", role: "chiesa-intera", expressions: ["la chiesa dal fondo"], count: 2, strength: [4, 3], shape: "o" },
  { start: "12:42", every: 60, moment: "CER", kind: "FI", role: "rito", expressions: ["sposi seduti", "lettura", "sposi si guardano", "scambio delle fedi", "sposi ridono", "omelia"], count: 12, strength: [4, 3, 4, 5, 4, 3, 3, 4, 3, 4, 3, 3] },
  { start: "12:50", every: 30, moment: "CER", kind: "G", role: "invitati", expressions: ["invitati nei banchi"], count: 5, strength: [3, 3, 4, 3, 3] },
  { start: "13:05", every: 30, moment: "CER", kind: "MB", role: "firme", expressions: ["sposa firma", "sposo firma", "testimone firma"], count: 6, strength: [4, 4, 3, 3, 4, 3] },
  { start: "13:12", every: 30, moment: "CER", kind: "G", role: "gruppo-posa", expressions: ["sposi con i genitori all'altare", "sposi con i testimoni all'altare"], count: 6, strength: [4, 4, 3, 4, 3, 3], shape: "o" },
  { start: "13:20", every: 30, moment: "CER", kind: "FI", role: "gruppi-altare", expressions: ["sposi all'altare", "sposi lungo la navata"], count: 5, strength: [4, 5, 3, 4, 3] },
  { start: "13:35", every: 30, moment: "USC", kind: "FI", role: "uscita-chiesa", expressions: ["lancio del riso", "sposi escono dalla chiesa"], count: 6, strength: [4, 5, 4, 3, 4, 3], shape: "o" },
  { start: "13:50", every: 40, moment: "RIC", kind: "FI", role: "rinfresco", expressions: ["brindisi sul sagrato", "pasticcini"], count: 4, strength: [3, 4, 3, 3] },
  { start: "16:00", every: 150, moment: "COP", kind: "FI", role: "coppia", expressions: ["sposi si baciano", "sposi camminano", "sposi ridono", "abbraccio al tramonto"], count: 16, strength: [4, 5, 4, 3, 5, 4, 3, 4, 5, 3, 4, 4, 3, 5, 4, 3], shape: "oov", full: true },
  { start: "20:00", every: 40, moment: "RIC", kind: "D", role: "dettaglio", expressions: ["tavolo imperiale", "centrotavola", "tableau", "segnaposto", "candele", "menu", "sala", "vista dal terrazzo"], strength: [4, 3, 4, 3, 3, 3, 4, 4] },
  { start: "20:10", every: 30, moment: "DET", kind: "D", role: "dettaglio", expressions: ["bomboniere"], count: 1, strength: 3 },
  { start: "20:20", every: 20, moment: "RIC", kind: "FI", role: "ricevimento", expressions: ["arrivo degli sposi in sala"], count: 3, strength: [5, 4, 3], shape: "o" },
  { start: "20:25", every: 20, moment: "RIC", kind: "MB", role: "brindisi", expressions: ["brindisi di benvenuto"], count: 3, strength: [4, 3, 3] },
  { start: "21:00", every: 120, moment: "RIC", kind: "FI", role: "ballo", expressions: ["primo ballo", "sposi ballano", "la sposa balla con il padre"], count: 15, strength: [5, 4, 4, 3, 4, 5, 3, 4, 4, 3, 4, 3, 4, 3, 4], shape: "oov" },
  { start: "22:00", every: 150, moment: "RIC", kind: "G", role: "festa", expressions: ["trenino", "amici ballano con gli sposi"], count: 10, strength: [4, 3, 4, 4, 3, 3, 4, 3, 3, 4] },
  { start: "23:00", every: 30, moment: "RIC", kind: "FI", role: "torta", expressions: ["taglio della torta", "brindisi degli sposi", "fontane"], count: 6, strength: [5, 4, 4, 3, 4, 3], shape: "o" },
  { start: "23:10", every: 30, moment: "RIC", kind: "MB", role: "brindisi", expressions: ["brindisi con i genitori"], count: 3, strength: [4, 3, 3] },
  { start: "23:15", every: 30, moment: "RIC", kind: "G", role: "con-parenti", expressions: ["sposi con i testimoni", "sposi con i nonni"], count: 4, strength: [4, 3, 4, 3] },
];

const SHAPES = { o: [6000, 4000], v: [4000, 6000] } as const;

function asset(index: number, time: number, shape: "o" | "v", note: AlbumAgentNote): AlbumAssetV2 {
  const [width, height] = SHAPES[shape];
  const name = `WED${String(index + 1).padStart(5, "0")}`;
  return {
    id: `w${index}`,
    fileName: `${name}.jpg`,
    path: `${name}.jpg`,
    absolutePath: `C:\\Foto\\Matrimonio\\${name}.jpg`,
    width,
    height,
    aspectRatio: width / height,
    orientation: shape === "o" ? "horizontal" : "vertical",
    rating: 0,
    captureTimeMs: time,
    agentNote: note,
  } as AlbumAssetV2;
}

/** Il matrimonio di prova: ogni foto ha la sua scheda. */
export function weddingProject(): Project {
  const assets: AlbumAssetV2[] = [];
  for (const scene of SCENES) {
    const count = scene.count ?? scene.expressions.length;
    const shapes = scene.shape ?? (scene.kind === "D" ? "ov" : "o");
    for (let i = 0; i < count; i += 1) {
      const strength = Array.isArray(scene.strength) ? scene.strength[i % scene.strength.length] : scene.strength ?? 3;
      const shape = shapes[i % shapes.length] as "o" | "v";
      assets.push(asset(assets.length, at(scene.start, i * (scene.every ?? 30)), shape, {
        moment: scene.moment,
        kind: scene.kind,
        role: scene.role,
        expression: scene.expressions[Math.min(i, scene.expressions.length - 1)],
        strength: strength as AlbumAgentNote["strength"],
        full: Boolean(scene.full && strength >= 4 && shape === "o"),
        subject: (["sx", "c", "dx"] as const)[i % 3],
        notes: scene.notes ?? "",
      }));
    }
  }
  return { ...createEmptyProject("Matrimonio di prova"), assets };
}

/** Ref (nome senza estensione) della foto con quell'espressione e quell'orario «hh:mm». */
export function refAt(project: Project, hhmm: string): string {
  const time = at(hhmm);
  const found = project.assets.find((entry) => entry.captureTimeMs === time);
  if (!found) throw new Error(`Nessuna foto alle ${hhmm}`);
  return found.fileName.replace(/\.[^.]+$/, "");
}

export { at as weddingTime };
