import type { AlbumStyle } from "../style/types";
import type { StoryPhoto } from "./types";

/** Scene: foto consecutive senza pause più lunghe di `pauseSeconds` (porting di `scene_di`). */
export function scenesOf(photos: readonly StoryPhoto[], pauseSeconds: number): StoryPhoto[][] {
  const sorted = [...photos].sort((a, b) => a.time - b.time);
  const scenes: StoryPhoto[][] = [];
  sorted.forEach((photo, index) => {
    if (index === 0 || photo.time - sorted[index - 1].time > pauseSeconds * 1000) scenes.push([]);
    scenes[scenes.length - 1].push(photo);
  });
  return scenes;
}

/** Per scena al più round((base + foto al minuto × durata) × fattore) foto, le migliori; restano in ordine di tempo (porting di `limita_scene`). */
export function capScenes(photos: readonly StoryPhoto[], style: AlbumStyle, factor: number): StoryPhoto[] {
  const { pauseSeconds, basePhotos, photosPerMinute } = style.scenes;
  const kept = new Set<StoryPhoto>();
  for (const scene of scenesOf(photos, pauseSeconds)) {
    const minutes = (scene[scene.length - 1].time - scene[0].time) / 60_000;
    const cap = Math.round((basePhotos + photosPerMinute * minutes) * factor);
    for (const photo of [...scene].sort((a, b) => b.score - a.score).slice(0, cap)) kept.add(photo);
  }
  return [...photos].filter((photo) => kept.has(photo)).sort((a, b) => a.time - b.time);
}

/**
 * Doppie per capitolo (porting di `ripartisci`): si parte dal minimo; fino a `target` una doppia alla volta va al capitolo
 * con più foto buone avanzate (forza ≥ 3) senza superarne il massimo; da `target` a `max` solo con foto forti (forza ≥ 4)
 * e al più una doppia oltre il massimo del capitolo. I capitoli senza momenti (Apertura) non contano.
 */
export function allocateSpreads(style: AlbumStyle, perChapter: Record<string, readonly StoryPhoto[]>, fixedCount: Record<string, number>, target: number, max: number): Record<string, number> {
  const chapters = style.chapters.filter((chapter) => chapter.moments.length > 0);
  const rhythm = style.rhythm.photosPerSpread;
  const average = rhythm.length ? rhythm.reduce((sum, n) => sum + n, 0) / rhythm.length : style.size.photosPerSpread.target ?? style.size.photosPerSpread.min;
  const count: Record<string, number> = Object.fromEntries(chapters.map((chapter) => [chapter.id, chapter.spreads.min]));
  const spare = (id: string, perSpread: number, threshold: number) => (perChapter[id] ?? []).filter((photo) => photo.strength >= threshold).length / perSpread - (count[id] - (fixedCount[id] ?? 0));
  const total = () => Object.values(count).reduce((sum, n) => sum + n, 0);
  const grow = (limit: number, threshold: number, extra: number) => {
    while (total() < limit) {
      const open = chapters.filter((chapter) => count[chapter.id] < chapter.spreads.max + extra && spare(chapter.id, chapter.photosPerSpread ?? average, threshold) >= 1);
      if (open.length === 0) return;
      const best = open.reduce((a, b) => (spare(b.id, b.photosPerSpread ?? average, threshold) > spare(a.id, a.photosPerSpread ?? average, threshold) ? b : a));
      count[best.id] += 1;
    }
  };
  grow(target, 3, 0);
  grow(max, 4, 1);
  return count;
}

/** Meno foto per doppia quando le foto non bastano: si riduce la più grande fino a 3; le doppie leggere restano (porting di `adatta_ritmo`). */
export function fitRhythm(sizes: readonly number[], available: number): number[] {
  const result = [...sizes];
  while (result.reduce((sum, n) => sum + n, 0) > available) {
    const index = result.reduce((best, n, i) => (n > result[best] ? i : best), 0);
    if (result[index] <= 3) break;
    result[index] -= 1;
  }
  return result;
}
