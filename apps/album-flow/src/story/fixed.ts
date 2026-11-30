import type { AlbumStyle, FixedSheet, SheetSlot } from "../style/types";
import type { PageName, StoryPhoto, StorySpread } from "./types";

/**
 * I fogli fissi dello Stile (porting generico di `ricette_ruoli.py`): fogli che il fotografo impagina sempre allo stesso
 * modo. Un lato prende le foto migliori che ne soddisfano le condizioni; le foto che soddisfano un foglio fatto non
 * tornano nel racconto libero (i dettagli stanno nella loro pagina).
 */

/** Foglio fisso «insieme»: le pagine le decide il motore (`pagesFor`). */
export interface FixedGroup { sheetId: string; title: string; chapterId: string; photos: StoryPhoto[]; time: number }

export interface FixedResult {
  spreads: StorySpread[];
  groups: FixedGroup[];
  /** assetId delle foto messe nei fogli. */
  used: Set<string>;
  /** assetId delle foto che restano fuori dal racconto libero. */
  excluded: Set<string>;
  /** Titoli dei fogli fissi che non si sono potuti fare (mancano le foto). */
  missing: string[];
}

export function slotMatches(photo: StoryPhoto, slot: SheetSlot): boolean {
  if (!slot.roles.includes(photo.role)) return false;
  if (slot.kinds?.length && !slot.kinds.includes(photo.kind)) return false;
  if (slot.orientation && photo.orientation !== slot.orientation) return false;
  if (slot.words?.length && (!slot.wordRoles?.length || slot.wordRoles.includes(photo.role))) {
    const text = photo.expression.toLowerCase();
    if (!slot.words.some((word) => text.includes(word))) return false;
  }
  return true;
}

/** Riempi sulle pagine con una foto o con più foto, come dice lo Stile. */
export function fillFor(style: AlbumStyle, pages: Partial<Record<PageName, readonly unknown[]>>): PageName[] {
  return (Object.entries(pages) as Array<[PageName, readonly unknown[] | undefined]>)
    .filter(([, photos]) => photos && photos.length > 0 && (photos.length === 1 ? style.pages.singlePhoto : style.pages.multiPhoto) === "fill")
    .map(([page]) => page);
}

/** Le migliori per punteggio fino a `max`; con `varyKinds` prima una per «famiglia» (prima parola dell'espressione). Poi in ordine di tempo. */
function pick(candidates: readonly StoryPhoto[], slot: SheetSlot): StoryPhoto[] {
  const ranked = [...candidates].sort((a, b) => b.score - a.score || a.time - b.time);
  let chosen: StoryPhoto[] = [];
  if (slot.varyKinds) {
    const families = new Set<string>();
    for (const photo of ranked) {
      const family = photo.expression.toLowerCase().split(/\s+/)[0] ?? "";
      if (families.has(family)) continue;
      families.add(family);
      chosen.push(photo);
      if (chosen.length === slot.max) break;
    }
    for (const photo of ranked) {
      if (chosen.length >= slot.max) break;
      if (!chosen.includes(photo)) chosen.push(photo);
    }
  } else {
    chosen = ranked.slice(0, slot.max);
  }
  return chosen.sort((a, b) => a.time - b.time);
}

function anchorTime(sheet: FixedSheet, photos: readonly StoryPhoto[], chosen: readonly StoryPhoto[], endIndex: number): number {
  const times = photos.map((photo) => photo.time);
  const first = Math.min(...times);
  const last = Math.max(...times);
  const anchor = sheet.anchor;
  if ("at" in anchor) return anchor.at === "start" ? first - 1 : last + 1 + endIndex;
  const role = "after" in anchor ? anchor.after : anchor.before;
  const ofRole = photos.filter((photo) => photo.role === role).map((photo) => photo.time);
  if (ofRole.length === 0) return Math.min(...chosen.map((photo) => photo.time));
  return "after" in anchor ? Math.max(...ofRole) + 1 : Math.min(...ofRole) - 1;
}

export function fixedSheetsFor(chapterId: string, photos: readonly StoryPhoto[], style: AlbumStyle): FixedResult {
  const result: FixedResult = { spreads: [], groups: [], used: new Set(), excluded: new Set(), missing: [] };
  if (photos.length === 0) return result;
  let endIndex = 0;
  for (const sheet of style.fixedSheets.filter((entry) => entry.chapter === chapterId)) {
    const available = photos.filter((photo) => !result.used.has(photo.assetId));
    const sides = (["left", "right", "group"] as const).filter((side) => sheet[side]);
    const chosen: Partial<Record<"left" | "right" | "group", StoryPhoto[]>> = {};
    let possible = true;
    for (const side of sides) {
      const slot = sheet[side]!;
      const taken = new Set(Object.values(chosen).flat().map((photo) => photo.assetId));
      const picked = pick(available.filter((photo) => !taken.has(photo.assetId) && slotMatches(photo, slot)), slot);
      if (picked.length < (slot.min ?? 1)) { possible = false; break; }
      chosen[side] = picked;
    }
    if (!possible) { result.missing.push(sheet.title); continue; }
    const all = Object.values(chosen).flat();
    const time = anchorTime(sheet, photos, all, "at" in sheet.anchor && sheet.anchor.at === "end" ? endIndex++ : 0);
    for (const photo of all) result.used.add(photo.assetId);
    for (const photo of photos) if (sides.some((side) => slotMatches(photo, sheet[side]!))) result.excluded.add(photo.assetId);
    const reason = `Foglio fisso: ${sheet.title}`;
    if (chosen.group) {
      result.groups.push({ sheetId: sheet.id, title: sheet.title, chapterId, photos: chosen.group, time });
    } else {
      const pages = { left: chosen.left?.map((photo) => photo.ref), right: chosen.right?.map((photo) => photo.ref) };
      result.spreads.push({ chapterId, ...(pages.left ? { left: pages.left } : {}), ...(pages.right ? { right: pages.right } : {}), fill: fillFor(style, pages), reason, time, sheetId: sheet.id });
    }
  }
  return result;
}
