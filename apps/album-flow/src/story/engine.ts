import { AgentError } from "../agent/guards";
import type { Project } from "../model/project";
import { analyzeLibrary, type LibraryAnalysis } from "../model/similar";
import type { AlbumStyle, StyleChapter } from "../style/types";
import { allocateSpreads, capScenes, fitRhythm, scenesOf } from "./budget";
import { fillFor, fixedSheetsFor } from "./fixed";
import { cutSpreads, pagesFor, selectUnits } from "./paginate";
import { storyPhotos } from "./photos";
import type { StoryPhoto, StoryProposal, StorySpread } from "./types";

/**
 * Il motore del racconto (porting di `tools/album-ai/motore_stile.py:genera`, parametrico sullo Stile): dalle schede
 * dell'AI propone l'album intero, capitolo per capitolo, con il perché di ogni doppia. Non modifica il progetto.
 */

const LOOSER_SCENES = [1.25, 1.5, 2, 3];

const clock = (time: number) => {
  const date = new Date(time);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
};

/** I ruoli più presenti di un gruppo (al più 3), per il perché della doppia. */
function mainRoles(photos: readonly StoryPhoto[]): string {
  const counts = new Map<string, number>();
  for (const photo of photos) counts.set(photo.role, (counts.get(photo.role) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([role]) => role).join(", ");
}

/** Gruppo di simili di ogni foto: quelli di Album Flow, più le note «simile a NNNN» dell'AI. */
function similarity(project: Project, photos: readonly StoryPhoto[], analysis: LibraryAnalysis | undefined): (assetId: string) => string | undefined {
  const groups = (analysis ?? analyzeLibrary(project)).groupOf;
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

/** Apertura: a sinistra il testo, a destra la foto orizzontale più forte della fine della giornata. */
function openingSpread(style: AlbumStyle, chapter: StyleChapter, photos: readonly StoryPhoto[]): { spread: StorySpread; photo: StoryPhoto } | null {
  const late = style.chapters.filter((entry) => entry.moments.length > 0).slice(-2).map((entry) => entry.id);
  const candidates = photos.filter((photo) => photo.orientation === "o" && photo.chapterId && late.includes(photo.chapterId));
  if (candidates.length === 0) return null;
  const best = [...candidates].sort((a, b) => Number(b.full) - Number(a.full) || b.score - a.score || b.time - a.time)[0];
  return {
    photo: best,
    spread: { chapterId: chapter.id, right: [best.ref], fill: fillFor(style, { right: [best] }), reason: "Apertura: a sinistra il testo (nomi e data), a destra una foto forte della fine della giornata", time: Number.NEGATIVE_INFINITY },
  };
}

export function proposeAlbum(project: Project, style: AlbumStyle, analysis?: LibraryAnalysis): StoryProposal {
  const { photos, missing } = storyPhotos(project, style);
  if (missing.length) throw new AgentError(`Mancano le schede di ${missing.length} foto: usa annotate_photos.`);
  const similarOf = similarity(project, photos, analysis);
  const { minStrength } = style.scoring;
  const usable = photos.filter((photo) => photo.chapterId && (photo.strength >= minStrength || (photo.mandatory && photo.strength >= 2)));

  const spreads: StorySpread[] = [];
  const warnings: string[] = [];
  const used = new Set<string>();
  const reasons = new Map<string, string>();

  // Apertura.
  const openingChapter = style.chapters[0]?.moments.length === 0 ? style.chapters[0] : undefined;
  let pool = usable;
  if (openingChapter) {
    const opening = openingSpread(style, openingChapter, usable);
    if (opening) {
      spreads.push(opening.spread);
      used.add(opening.photo.assetId);
      pool = usable.filter((photo) => photo !== opening.photo);
    } else warnings.push("Apertura: nessuna foto orizzontale adatta alla fine della giornata.");
  }

  // Fogli fissi e foto libere di ogni capitolo.
  const chapters = style.chapters.filter((chapter) => chapter.moments.length > 0);
  const fixed = new Map(chapters.map((chapter) => [chapter.id, fixedSheetsFor(chapter.id, pool.filter((photo) => photo.chapterId === chapter.id), style)]));
  const free = new Map(chapters.map((chapter) => {
    const result = fixed.get(chapter.id)!;
    return [chapter.id, pool.filter((photo) => photo.chapterId === chapter.id && !result.used.has(photo.assetId) && !result.excluded.has(photo.assetId) && (photo.strength >= minStrength || photo.mandatory))];
  }));
  const capped = Object.fromEntries(chapters.map((chapter) => [chapter.id, capScenes(free.get(chapter.id)!, style, chapter.sceneFactor ?? 1)]));
  const fixedCount = Object.fromEntries(chapters.map((chapter) => [chapter.id, fixed.get(chapter.id)!.spreads.length + fixed.get(chapter.id)!.groups.length]));
  const opened = openingChapter ? 1 : 0;
  const allocation = allocateSpreads(style, capped, fixedCount, (style.size.spreads.target ?? style.size.spreads.min) - opened, style.size.spreads.max - opened);

  const fullStats = { full: 0, total: 0 };
  const rhythm = style.rhythm.photosPerSpread.length ? style.rhythm.photosPerSpread : [Math.round(style.size.photosPerSpread.target ?? style.size.photosPerSpread.min)];
  let step = 0;
  for (const chapter of chapters) {
    const result = fixed.get(chapter.id)!;
    for (const title of result.missing) warnings.push(`${chapter.title}: manca il foglio fisso «${title}» (non ci sono le foto).`);
    for (const photo of result.excluded) if (!result.used.has(photo)) reasons.set(photo, "fuori dai fogli fissi");
    const own: StorySpread[] = [];
    for (const spread of result.spreads) { own.push(spread); fullStats.total += 1; }
    for (const group of result.groups) {
      const pages = pagesFor(project, style, group.photos, fullStats);
      fullStats.total += 1;
      if (pages.full) fullStats.full += 1;
      own.push({ chapterId: chapter.id, ...pages, reason: `Foglio fisso: ${group.title}`, time: group.time, sheetId: group.sheetId });
    }
    for (const id of result.used) used.add(id);

    // Racconto libero.
    const all = free.get(chapter.id)!;
    let candidates = capped[chapter.id];
    let count = Math.max(0, allocation[chapter.id] - fixedCount[chapter.id]);
    const minimum = Math.max(0, chapter.spreads.min - fixedCount[chapter.id]);
    for (const factor of LOOSER_SCENES) {
      if (candidates.length >= 3 * count) break;
      candidates = capScenes(all, style, (chapter.sceneFactor ?? 1) * factor);
    }
    const mandatory = all.filter((photo) => photo.mandatory && !candidates.includes(photo));
    candidates = [...candidates, ...mandatory];
    let sizes: number[] = [];
    for (;;) {
      const base = chapter.photosPerSpread ? Array.from({ length: count }, () => Math.max(2, Math.round(chapter.photosPerSpread!))) : Array.from({ length: count }, (_, index) => rhythm[(step + index) % rhythm.length]);
      sizes = fitRhythm(base, candidates.length);
      if (sizes.reduce((sum, n) => sum + n, 0) <= candidates.length || count <= minimum) break;
      count -= 1;
    }
    step += count;
    const taken = new Set([...result.used].map(similarOf).filter((group): group is string => Boolean(group)));
    const sceneIndex = new Map(scenesOf(all, style.scenes.pauseSeconds).flatMap((scene, index) => scene.map((photo) => [photo.assetId, index] as const)));
    const chosen = selectUnits(candidates, sizes.reduce((sum, n) => sum + n, 0), similarOf, taken, (id) => sceneIndex.get(id) ?? 0);
    const fixedTimes = [...result.spreads, ...result.groups].map((entry) => entry.time);
    for (const group of cutSpreads(chosen, sizes, fixedTimes)) {
      const pages = pagesFor(project, style, group, fullStats);
      fullStats.total += 1;
      if (pages.full) fullStats.full += 1;
      const start = group[0].time;
      const end = group[group.length - 1].time;
      own.push({ chapterId: chapter.id, ...pages, reason: `${chapter.title}, ${clock(start)}–${clock(end)}: ${mainRoles(group)}`, time: start });
      for (const photo of group) used.add(photo.assetId);
    }
    if (own.length === 0) warnings.push(`${chapter.title}: nessuna foto per questo capitolo.`);
    spreads.push(...own.sort((a, b) => a.time - b.time));

    // Perché le foto buone del capitolo restano fuori.
    const cappedSet = new Set(candidates);
    const chosenGroups = new Map(chosen.map((photo) => [similarOf(photo.assetId), photo.ref]));
    for (const photo of all) {
      if (used.has(photo.assetId) || reasons.has(photo.assetId)) continue;
      const group = similarOf(photo.assetId);
      reasons.set(photo.assetId, group && chosenGroups.has(group) ? `simile a ${chosenGroups.get(group)}` : !cappedSet.has(photo) ? "oltre il tetto della scena" : "doppie del capitolo già piene");
    }
  }

  const leftOut = photos
    .filter((photo) => !used.has(photo.assetId))
    .map((photo) => ({ ref: photo.ref, reason: reasons.get(photo.assetId) ?? (!photo.chapterId ? "nessun capitolo" : "forza bassa"), score: photo.score }))
    .sort((a, b) => b.score - a.score || a.ref.localeCompare(b.ref))
    .map(({ ref, reason }) => ({ ref, reason }));
  return { styleId: style.id, spreads, leftOut, warnings };
}
