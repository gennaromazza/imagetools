import type { Project } from "../model/project";
import { analyzeLibrary, type LibraryAnalysis } from "../model/similar";
import type { AlbumStyle } from "../style/types";
import { refOf } from "../agent/refs";
import type { StoryPhoto } from "./types";

/** Parenti e testimoni che si riconoscono nell'espressione (da `motore_stile.py:RELAZIONI`). */
export const RELATIONS = /madre|mamma|padre|pap[aà]|sorell|fratell|testimon|suocer|genitor|nonn/g;
const MANDATORY_ROLES = new Set(["con-parenti", "bouquet-suocera"]);

/** Con chi sono gli sposi nella foto: parole trovate, ordinate e unite con «+» (es. «madre+padre»). */
export function relationOf(expression: string): string {
  return [...new Set(expression.toLowerCase().match(RELATIONS) ?? [])].sort().join("+");
}

/** Il capitolo di ogni foto: il suo momento, e per i momenti ambigui (o senza capitolo) la vicinanza nel tempo. */
function assignChapters(photos: StoryPhoto[], style: AlbumStyle): void {
  const chapters = style.chapters.filter((chapter) => chapter.moments.length > 0);
  const byMoment = new Map<string, string[]>();
  for (const chapter of chapters) for (const moment of chapter.moments) byMoment.set(moment, [...(byMoment.get(moment) ?? []), chapter.id]);
  const sure = new Map<string, number[]>();
  for (const photo of photos) {
    const candidates = byMoment.get(photo.moment) ?? [];
    if (candidates.length === 1) {
      photo.chapterId = candidates[0];
      sure.set(candidates[0], [...(sure.get(candidates[0]) ?? []), photo.time]);
    }
  }
  // Finestra di tempo di ogni capitolo: le sue foto «sicure»; senza, lo spazio tra i capitoli vicini (sono in ordine di tempo).
  const windows = new Map<string, { from: number; to: number }>();
  chapters.forEach((chapter, index) => {
    const own = sure.get(chapter.id);
    if (own?.length) { windows.set(chapter.id, { from: Math.min(...own), to: Math.max(...own) }); return; }
    const before = chapters.slice(0, index).flatMap((other) => sure.get(other.id) ?? []);
    const after = chapters.slice(index + 1).flatMap((other) => sure.get(other.id) ?? []);
    windows.set(chapter.id, { from: before.length ? Math.max(...before) : -Infinity, to: after.length ? Math.min(...after) : Infinity });
  });
  const distance = (chapterId: string, time: number) => {
    const window = windows.get(chapterId);
    if (!window) return Infinity;
    return time < window.from ? window.from - time : time > window.to ? time - window.to : 0;
  };
  for (const photo of photos) {
    if (photo.chapterId) continue;
    const listed = byMoment.get(photo.moment);
    if (listed?.length) {
      // Momento di più capitoli (uscita, rinfresco): il capitolo che lo contiene, altrimenti l'ultimo già cominciato
      // (l'uscita di casa poco prima della chiesa è ancora casa della sposa).
      const inside = listed.find((id) => distance(id, photo.time) === 0);
      const started = listed.filter((id) => (windows.get(id)?.from ?? Infinity) <= photo.time);
      photo.chapterId = inside ?? started[started.length - 1] ?? listed[0];
      continue;
    }
    // Momento senza capitolo (dettagli, altro): il capitolo più vicino nel tempo.
    const candidates = chapters.map((chapter) => chapter.id);
    if (candidates.length === 0) continue;
    photo.chapterId = candidates.reduce((best, id) => (distance(id, photo.time) < distance(best, photo.time) ? id : best), candidates[0]);
  }
}

/** Le foto con la scheda dell'AI, con capitolo, punteggio e parenti; `missing` sono quelle ancora senza scheda. */
export function storyPhotos(project: Project, style: AlbumStyle): { photos: StoryPhoto[]; missing: string[] } {
  const refs = refOf(project);
  const photos: StoryPhoto[] = [];
  const missing: string[] = [];
  for (const asset of project.assets) {
    const ref = refs.get(asset.id) ?? asset.id;
    const note = asset.agentNote;
    if (!note) { missing.push(ref); continue; }
    const aspect = asset.width > 0 && asset.height > 0 ? asset.width / asset.height : 1.5;
    const mandatory = MANDATORY_ROLES.has(note.role);
    photos.push({
      assetId: asset.id,
      ref,
      time: asset.captureTimeMs ?? 0,
      orientation: aspect >= 1 ? "o" : "v",
      aspect,
      moment: note.moment,
      kind: note.kind,
      role: note.role,
      expression: note.expression,
      notes: note.notes,
      strength: note.strength,
      full: note.full,
      subject: note.subject,
      mono: /\bBN\b/.test(note.notes),
      score: note.strength + (note.full ? 0.5 : 0) - (/variante/i.test(note.notes) ? 0.5 : 0) + (style.scoring.roleBonus[note.role] ?? 0),
      relation: mandatory ? relationOf(note.expression) : "",
      mandatory,
      chapterId: null,
    });
  }
  photos.sort((a, b) => a.time - b.time || a.ref.localeCompare(b.ref));
  assignChapters(photos, style);
  return { photos, missing };
}

/**
 * Gruppo di simili di ogni foto: quelli dell'analisi di Album Flow (se c'è) più le note «simile a NNNN» dell'AI.
 * Senza analisi, `computeIfMissing` la calcola dal solo orario (il motore la usa; il controllo no, sarebbe troppo largo).
 */
export function similarityOf(project: Project, photos: readonly StoryPhoto[], analysis: LibraryAnalysis | undefined, computeIfMissing: boolean): (assetId: string) => string | undefined {
  const groups = (analysis ?? (computeIfMissing ? analyzeLibrary(project) : undefined))?.groupOf ?? new Map<string, { id: string }>();
  const byRef = new Map(photos.map((photo) => [photo.ref.toLowerCase(), photo]));
  const noted = new Map<string, string>();
  for (const photo of photos) {
    const match = /simile a\s+([\w.~-]+)/i.exec(photo.notes);
    const other = match ? byRef.get(match[1].replace(/\.[a-z]+$/i, "").toLowerCase()) : undefined;
    if (!other) continue;
    const key = noted.get(other.assetId) ?? groups.get(other.assetId)?.id ?? `nota:${other.assetId}`;
    noted.set(other.assetId, key);
    noted.set(photo.assetId, key);
  }
  return (assetId) => noted.get(assetId) ?? groups.get(assetId)?.id;
}
