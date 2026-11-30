import type { AlbumSpread } from "@photo-tools/shared-types";
import type { Project } from "../model/project";
import type { LibraryAnalysis } from "../model/similar";
import type { AlbumStyle, FixedSheet, SheetSlot } from "../style/types";
import { slotMatches } from "./fixed";
import { storyPhotos } from "./photos";
import type { StoryPhoto } from "./types";

/**
 * Controllo di un album (fatto dal motore, dall'AI o a mano) rispetto allo Stile del fotografo: numeri, fogli fissi,
 * regole di pagina e del racconto. Solo lettura; usa le schede dell'AI (le foto senza scheda non contano).
 */

export interface StyleIssue { spread?: number; message: string }
export interface StyleCheck {
  issues: StyleIssue[];
  sheets: Array<{ title: string; state: "ok" | "missing" | "n/a"; spread?: number }>;
}

const fmt = (value: number) => String(Math.round(value * 10) / 10).replace(".", ",");
const range = (min: number, max: number) => (min === max ? fmt(min) : `${fmt(min)}–${fmt(max)}`);

/** Il capitolo più presente tra le foto con scheda dello spread. */
export function spreadChapter(spread: AlbumSpread, photoOf: ReadonlyMap<string, StoryPhoto>): string | null {
  const counts = new Map<string, number>();
  for (const area of spread.areas) for (const item of area.items) {
    const chapter = photoOf.get(item.assetId)?.chapterId;
    if (chapter) counts.set(chapter, (counts.get(chapter) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

const pagePhotos = (spread: AlbumSpread, areaIndex: number, photoOf: ReadonlyMap<string, StoryPhoto>) =>
  (spread.areas[areaIndex]?.items ?? []).map((item) => photoOf.get(item.assetId)).filter((photo): photo is StoryPhoto => Boolean(photo));

const enough = (photos: readonly StoryPhoto[], slot: SheetSlot, need: number) => photos.filter((photo) => slotMatches(photo, slot)).length >= need;

/** Il primo spread (indice) del capitolo che realizza il foglio fisso; -1 se nessuno, null se non applicabile. */
function findSheet(sheet: FixedSheet, chapterPhotos: readonly StoryPhoto[], spreads: ReadonlyArray<{ spread: AlbumSpread; index: number }>, photoOf: ReadonlyMap<string, StoryPhoto>): number | null {
  const sides = (["left", "right", "group"] as const).filter((side) => sheet[side]);
  if (sides.some((side) => !enough(chapterPhotos, sheet[side]!, sheet[side]!.min ?? 1))) return null;
  for (const { spread, index } of spreads) {
    if (sheet.group) {
      const available = chapterPhotos.filter((photo) => slotMatches(photo, sheet.group!)).length;
      const all = spread.areas.flatMap((_, areaIndex) => pagePhotos(spread, areaIndex, photoOf));
      if (enough(all, sheet.group, Math.min(sheet.group.min ?? 2, available))) return index;
      continue;
    }
    if (spread.split === "full") continue;
    const left = pagePhotos(spread, 0, photoOf);
    const right = pagePhotos(spread, 1, photoOf);
    if ((!sheet.left || enough(left, sheet.left, sheet.left.min ?? 1)) && (!sheet.right || enough(right, sheet.right, sheet.right.min ?? 1))) return index;
  }
  return -1;
}

export function checkStyle(project: Project, style: AlbumStyle, analysis?: LibraryAnalysis): StyleCheck {
  void analysis;
  const { photos } = storyPhotos(project, style);
  const photoOf = new Map(photos.map((photo) => [photo.assetId, photo]));
  const issues: StyleIssue[] = [];
  const opening = style.chapters[0]?.moments.length === 0 ? style.chapters[0] : undefined;
  const chapterOfSpread = project.spreads.map((spread, index) => (opening && index === 0 ? opening.id : spreadChapter(spread, photoOf)));

  // Numeri.
  const total = project.spreads.length;
  const { spreads: wanted, photosPerSpread } = style.size;
  if (total < wanted.min || total > wanted.max) issues.push({ message: `L'album ha ${total} doppie, lo Stile ne vuole ${range(wanted.min, wanted.max)}.` });
  for (const chapter of style.chapters) {
    const count = chapterOfSpread.filter((id) => id === chapter.id).length;
    if (count < chapter.spreads.min || count > chapter.spreads.max) issues.push({ message: `${chapter.title}: ${count} doppie, lo Stile ne vuole ${range(chapter.spreads.min, chapter.spreads.max)}.` });
  }
  if (total > 0) {
    const placed = project.spreads.reduce((sum, spread) => sum + spread.areas.reduce((n, area) => n + area.items.length, 0), 0);
    const average = placed / total;
    if (average < photosPerSpread.min || average > photosPerSpread.max) issues.push({ message: `${fmt(average)} foto per doppia, lo Stile ne vuole ${range(photosPerSpread.min, photosPerSpread.max)}.` });
    const share = project.spreads.filter((spread) => spread.split === "full").length / total;
    const { min, max } = style.pages.fullSheetShare;
    if (share < min || share > max) issues.push({ message: `Fogli interi ${Math.round(share * 100)}%, lo Stile ne vuole ${Math.round(min * 100)}–${Math.round(max * 100)}%.` });
  }

  // Fogli fissi.
  const sheets: StyleCheck["sheets"] = [];
  for (const sheet of style.fixedSheets) {
    const chapterPhotos = photos.filter((photo) => photo.chapterId === sheet.chapter);
    const candidates = project.spreads.map((spread, index) => ({ spread, index })).filter(({ index }) => chapterOfSpread[index] === sheet.chapter);
    const found = findSheet(sheet, chapterPhotos, candidates, photoOf);
    sheets.push(found === null ? { title: sheet.title, state: "n/a" } : found < 0 ? { title: sheet.title, state: "missing" } : { title: sheet.title, state: "ok", spread: found + 1 });
  }
  return { issues, sheets };
}
