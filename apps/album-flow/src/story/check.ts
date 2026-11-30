import type { AlbumSpread } from "@photo-tools/shared-types";
import { pageReport } from "../agent/layouts";
import { areaGeometry, type Project } from "../model/project";
import type { LibraryAnalysis } from "../model/similar";
import type { AlbumStyle, FixedSheet, SheetSlot } from "../style/types";
import { slotMatches } from "./fixed";
import { mixedRelatives } from "./paginate";
import { similarityOf, storyPhotos } from "./photos";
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
  const { photos } = storyPhotos(project, style);
  const photoOf = new Map(photos.map((photo) => [photo.assetId, photo]));
  const issues: StyleIssue[] = [];
  // Apertura: la prima doppia, se lo Stile ne prevede una e la doppia ha al più una foto (l'altra pagina è per il testo).
  const firstCount = project.spreads[0]?.areas.reduce((sum, area) => sum + area.items.length, 0) ?? 0;
  const opening = style.chapters[0]?.moments.length === 0 && project.spreads.length > 0 && firstCount <= 1 ? style.chapters[0] : undefined;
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

  const sheetSpreads = new Set(sheets.flatMap((sheet) => (sheet.spread ? [sheet.spread - 1] : [])));
  issues.push(...pageIssues(project, style, photos, photoOf, chapterOfSpread, sheetSpreads, opening ? 0 : -1));
  issues.push(...storyIssues(project, style, photoOf, chapterOfSpread, sheetSpreads, opening ? 0 : -1, similarityOf(project, photos, analysis, false)));
  return { issues, sheets };
}

const MAX_SIMILAR_LINES = 5;
const clock = (time: number) => { const date = new Date(time); return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`; };

/** Simili su doppie diverse e doppie fuori ordine nel capitolo (fogli fissi e Apertura esclusi). */
function storyIssues(project: Project, style: AlbumStyle, photoOf: ReadonlyMap<string, StoryPhoto>, chapterOfSpread: ReadonlyArray<string | null>, sheetSpreads: ReadonlySet<number>, openingIndex: number, similarOf: (assetId: string) => string | undefined): StyleIssue[] {
  const issues: StyleIssue[] = [];
  const inSpread = project.spreads.map((spread) => spread.areas.flatMap((area) => area.items.map((item) => photoOf.get(item.assetId))).filter((photo): photo is StoryPhoto => Boolean(photo)));
  if (style.similar.neverApart) {
    const seen = new Map<string, { photo: StoryPhoto; spread: number }>();
    const pairs: string[] = [];
    inSpread.forEach((photos, index) => {
      for (const photo of photos) {
        const group = similarOf(photo.assetId);
        if (!group) continue;
        const first = seen.get(group);
        if (!first) { seen.set(group, { photo, spread: index }); continue; }
        if (first.spread !== index && first.photo.assetId !== photo.assetId) pairs.push(`${first.photo.ref} (#${first.spread + 1}) e ${photo.ref} (#${index + 1})`);
      }
    });
    if (pairs.length) issues.push({ message: `Simili su doppie diverse: ${pairs.slice(0, MAX_SIMILAR_LINES).join("; ")}${pairs.length > MAX_SIMILAR_LINES ? ` … e altre ${pairs.length - MAX_SIMILAR_LINES}` : ""}` });
  }
  // Fuori ordine solo se TUTTE le foto della doppia sono state scattate prima di TUTTE quelle della doppia libera
  // precedente dello stesso capitolo: una foto di un'altra fotocamera con l'orologio sfasato non basta.
  const previousOfChapter = new Map<string, { first: number; last: number }>();
  inSpread.forEach((photos, index) => {
    const chapter = chapterOfSpread[index];
    if (!chapter || index === openingIndex || sheetSpreads.has(index) || photos.length === 0) return;
    const times = photos.map((photo) => photo.time);
    const current = { first: Math.min(...times), last: Math.max(...times) };
    const previous = previousOfChapter.get(chapter);
    if (previous && current.last < previous.first - style.scenes.pauseSeconds * 1000) issues.push({ spread: index + 1, message: `#${index + 1}: fuori ordine (${clock(current.first)}–${clock(current.last)} dopo ${clock(previous.first)})` });
    previousOfChapter.set(chapter, current);
  });
  return issues;
}

/** Ruoli degli sposi da soli e dei parenti/invitati senza sposi (vocabolario del matrimonio). */
const SOLO_COUPLE = new Set(["ritratto", "vestizione", "coppia", "spontanea"]);
const RELATIVES = new Set(["parenti", "invitati"]);
const TOLERANCE = 1.05;
const MAX_FILL_LINES = 5;

const pageName = (spread: AlbumSpread, areaIndex: number) => (spread.split === "full" ? "intero" : areaIndex === 0 ? "sx" : "dx");

/** Ruoli «di dettaglio»: quelli le cui foto sono per lo più di tipo D (più dettaglio e dettaglio-chiesa). */
function detailRoles(photos: readonly StoryPhoto[]): Set<string> {
  const counts = new Map<string, { d: number; all: number }>();
  for (const photo of photos) {
    const entry = counts.get(photo.role) ?? { d: 0, all: 0 };
    entry.all += 1;
    if (photo.kind === "D") entry.d += 1;
    counts.set(photo.role, entry);
  }
  return new Set([...[...counts].filter(([, entry]) => entry.d * 2 > entry.all).map(([role]) => role), "dettaglio", "dettaglio-chiesa"]);
}

function pageIssues(project: Project, style: AlbumStyle, photos: readonly StoryPhoto[], photoOf: ReadonlyMap<string, StoryPhoto>, chapterOfSpread: ReadonlyArray<string | null>, sheetSpreads: ReadonlySet<number>, openingIndex: number): StyleIssue[] {
  const issues: StyleIssue[] = [];
  const details = detailRoles(photos);
  const chaptersWithDetailSheets = new Set(style.fixedSheets.filter((sheet) => [sheet.left, sheet.right, sheet.group].some((slot) => slot?.roles.some((role) => details.has(role)))).map((sheet) => sheet.chapter));
  const sheetArea = style.sheet.widthCm * 2 * style.sheet.heightCm;
  const loneVerticals: string[] = [];
  const wrongFill: string[] = [];
  project.spreads.forEach((spread, index) => {
    if (index === openingIndex) return;
    const n = index + 1;
    const sized: Array<{ photo: StoryPhoto; share: number }> = [];
    spread.areas.forEach((area, areaIndex) => {
      if (area.items.length === 0) return;
      const name = pageName(spread, areaIndex);
      const page = pagePhotos(spread, areaIndex, photoOf);
      const report = pageReport(project, spread, areaIndex);
      const { outer } = areaGeometry(project, spread, areaIndex);
      const scale = sheetArea > 0 ? (outer.w * outer.h) / (sheetArea * 100) : 1;
      for (const entry of report.shares) {
        const photo = photoOf.get(entry.assetId);
        if (photo) sized.push({ photo, share: entry.share * scale });
      }
      if (page.length === 1 && area.items.length === 1 && RELATIVES.has(page[0].role)) issues.push({ spread: n, message: `#${n} ${name}: pagina intera a parenti/invitati (${page[0].ref})` });
      const clash = sheetSpreads.has(index) ? undefined : mixedRelatives(page);
      if (clash) issues.push({ spread: n, message: `#${n} ${name}: ${clash[0].relation} e ${clash[1].relation} nella stessa pagina` });
      const chapter = chapterOfSpread[index];
      if (chapter && chaptersWithDetailSheets.has(chapter) && !sheetSpreads.has(index)) {
        const detail = page.find((photo) => details.has(photo.role));
        if (detail && page.some((photo) => !details.has(photo.role))) issues.push({ spread: n, message: `#${n} ${name}: dettagli tra i ritratti (${detail.ref})` });
      }
      if (page.length === 1 && area.items.length === 1 && page[0].orientation === "v") loneVerticals.push(`#${n} ${name}`);
      // Solo la foto sola: con più foto i fotografi alternano riempi e foto intera (nell'album di Gennaro 22 pagine su 58 in riempi).
      const expected = style.pages.singlePhoto;
      if (area.items.length === 1 && area.style.mode !== expected) wrongFill.push(`#${n} ${name}: foto sola a ${area.style.mode === "fill" ? "riempi" : "foto intera"}, lo Stile dice ${expected === "fill" ? "riempi" : "foto intera"}`);
    });
    const couple = sized.filter((entry) => SOLO_COUPLE.has(entry.photo.role));
    const relatives = sized.filter((entry) => RELATIVES.has(entry.photo.role));
    if (couple.length && relatives.length) {
      const smallest = couple.reduce((a, b) => (b.share < a.share ? b : a));
      const largest = relatives.reduce((a, b) => (b.share > a.share ? b : a));
      if (smallest.share * TOLERANCE < largest.share) issues.push({ spread: n, message: `#${n}: ${smallest.photo.ref} (sposi) più piccola di ${largest.photo.ref} (parenti/invitati)` });
    }
  });
  if (loneVerticals.length > style.pages.maxSingleVertical) issues.push({ message: `Verticali sole in pagina: ${loneVerticals.length} (lo Stile ne ammette ${style.pages.maxSingleVertical}): ${loneVerticals.join(", ")}` });
  if (wrongFill.length > MAX_FILL_LINES) issues.push({ message: `Riempi o foto intera diversi dallo Stile in ${wrongFill.length} pagine, per esempio ${wrongFill.slice(0, 3).join("; ")}` });
  else for (const line of wrongFill) issues.push({ spread: Number(line.slice(1, line.indexOf(" "))), message: line });
  return issues;
}
