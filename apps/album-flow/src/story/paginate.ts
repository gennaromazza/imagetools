import type { AlbumAssetV2 } from "@photo-tools/shared-types";
import { bestCoverage } from "../agent/layouts";
import { pageRect } from "../model/autobuild";
import type { Project } from "../model/project";
import type { AlbumStyle } from "../style/types";
import { fillFor } from "./fixed";
import type { StoryPhoto, StorySpread } from "./types";

/** Scelta e impaginazione del racconto libero (porting di `seleziona`, dei tagli di `genera` e di `componi`). */

const MAX_PAGE = 12;
const LONG_PAUSE_MS = 120_000;
const MAX_SAME_RELATION = 2;
const NOT_HEROES = new Set(["parenti", "invitati"]);

/**
 * Le foto del capitolo da raccontare: prima le obbligatorie (al più 2 per parente in ogni scena), poi per punteggio; una sola per
 * gruppo di simili (le obbligatorie si confrontano solo con i fogli fissi, `taken`). Restituite in ordine di tempo.
 */
export function selectUnits(candidates: readonly StoryPhoto[], count: number, similarOf: (assetId: string) => string | undefined, taken: ReadonlySet<string>, sceneOf: (assetId: string) => number = () => 0): StoryPhoto[] {
  const ordered = [...candidates].sort((a, b) => Number(b.mandatory) - Number(a.mandatory) || b.score - a.score || a.time - b.time);
  const chosen: StoryPhoto[] = [];
  const groups = new Set<string>();
  const relations = new Map<string, number>();
  for (const photo of ordered) {
    if (chosen.length >= count) break;
    const group = similarOf(photo.assetId);
    if (group && (taken.has(group) || (!photo.mandatory && groups.has(group)))) continue;
    if (photo.mandatory) {
      const key = `${sceneOf(photo.assetId)}|${photo.relation}`;
      const seen = relations.get(key) ?? 0;
      if (seen >= MAX_SAME_RELATION) continue;
      relations.set(key, seen + 1);
    }
    chosen.push(photo);
    if (group) groups.add(group);
  }
  return chosen.sort((a, b) => a.time - b.time);
}

type CutOption = number[];
const better = (a: CutOption, b: CutOption) => { for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return a[i] > b[i]; return false; };

/**
 * Divide le foto scelte (in ordine di tempo) in doppie di circa `sizes[i]` foto. Si taglia dove cambia il parente o il
 * bianco e nero, dove cade un foglio fisso, o nella pausa più lunga; una doppia leggera da 2 solo con due orizzontali;
 * l'ultima raccoglie le rimaste fino a 12.
 */
export function cutSpreads(chosen: readonly StoryPhoto[], sizes: readonly number[], fixedTimes: readonly number[]): StoryPhoto[][] {
  const queue = [...chosen].sort((a, b) => a.time - b.time);
  const spreads: StoryPhoto[][] = [];
  sizes.forEach((size, index) => {
    if (queue.length === 0) return;
    const last = index === sizes.length - 1;
    let k = size;
    if (last && k !== 2) k = Math.min(MAX_PAGE, Math.max(k, queue.length));
    if (k === 2) {
      if (queue.length >= 2 && queue[0].orientation === "o" && queue[1].orientation === "o") { spreads.push(queue.splice(0, 2)); return; }
      k = 3;
    }
    if (k > 2 && !last) k = Math.max(3, Math.round(queue.length / (sizes.length - index)));
    let best: CutOption | null = null;
    for (let m = 1; m <= queue.length && m <= Math.min(MAX_PAGE, k + 1); m += 1) {
      const a = queue[m - 1];
      const b = queue[m];
      const change = Boolean(b) && (a.relation !== b.relation || a.mono !== b.mono || fixedTimes.some((time) => a.time < time && time <= b.time));
      if (m >= Math.max(2, k - 2) || (change && m >= 2)) {
        const pause = b ? b.time - a.time : Number.MAX_SAFE_INTEGER;
        const option = k <= 3
          ? [Number(change), -Math.abs(m - k), Number(pause >= LONG_PAUSE_MS), pause, m]
          : [Number(change), Number(pause >= LONG_PAUSE_MS), pause, -Math.abs(m - k), m];
        if (!best || better(option, best)) best = option;
      }
    }
    let m = best ? best[best.length - 1] : Math.min(k, queue.length);
    // Una foto sola (magari verticale) non fa una doppia: prende la successiva.
    if (m === 1 && queue.length > 1) m = 2;
    spreads.push(queue.splice(0, m));
  });
  // Ciò che resta va nell'ultima doppia, fino a 12 foto.
  if (queue.length && spreads.length) {
    const lastSpread = spreads[spreads.length - 1];
    lastSpread.push(...queue.splice(0, Math.max(0, MAX_PAGE - lastSpread.length)));
  }
  return spreads;
}

const coverageCache = new WeakMap<Project, Map<string, number>>();

/** Bianco di una pagina (0 = piena) come la disegnerebbe Album Flow; in «riempi» la pagina è piena. */
function white(project: Project, style: AlbumStyle, photos: readonly StoryPhoto[], split: "half" | "full", heroId?: string): number {
  if ((photos.length === 1 ? style.pages.singlePhoto : style.pages.multiPhoto) === "fill") return 0;
  let cache = coverageCache.get(project);
  if (!cache) { cache = new Map(); coverageCache.set(project, cache); }
  const key = `${split}|${photos.map((photo) => `${photo.assetId === heroId ? "H" : ""}${photo.aspect.toFixed(2)}`).join(",")}`;
  let coverage = cache.get(key);
  if (coverage === undefined) {
    const assets = new Map(project.assets.map((asset) => [asset.id, asset]));
    coverage = bestCoverage(project, photos.map((photo) => assets.get(photo.assetId)).filter((asset): asset is AlbumAssetV2 => Boolean(asset)), pageRect(project, split), heroId);
    cache.set(key, coverage);
  }
  return 1 - coverage;
}

/** La protagonista di una pagina con più foto: la migliore, se forte e non un parente o un invitato da solo. */
function heroOf(page: readonly StoryPhoto[]): StoryPhoto | undefined {
  if (page.length < 2) return undefined;
  const best = [...page].sort((a, b) => b.score - a.score)[0];
  return best.strength >= 4 && !NOT_HEROES.has(best.role) ? best : undefined;
}

/** Una pagina che mescola parenti diversi (mamma e papà) costa come una pagina vuota: si cerca un'altra divisione. */
const MIXED_COST = 2;
const TWO_HORIZONTALS_COST = 0.3;
const relationWords = (relation: string) => new Set(relation.split("+").filter(Boolean));

/** Le due foto con parenti senza parole in comune (es. «madre» e «padre») nella stessa pagina, o undefined. */
export function mixedRelatives(page: readonly StoryPhoto[]): [StoryPhoto, StoryPhoto] | undefined {
  const withRelatives = page.filter((photo) => photo.mandatory && photo.relation);
  for (const a of withRelatives) {
    const words = relationWords(a.relation);
    const b = withRelatives.find((other) => ![...relationWords(other.relation)].some((word) => words.has(word)));
    if (b) return [a, b];
  }
  return undefined;
}

const loneVertical = (page: readonly StoryPhoto[]) => page.length === 1 && page[0].orientation === "v";
const twoHorizontals = (page: readonly StoryPhoto[]) => page.length === 2 && page.every((photo) => photo.orientation === "o");

/** Foglio intero o due pagine per un gruppo di foto, con protagonista e riempi secondo lo Stile. */
export function pagesFor(project: Project, style: AlbumStyle, group: readonly StoryPhoto[], fullSoFar: { full: number; total: number }): Omit<StorySpread, "chapterId" | "reason" | "time"> {
  const photos = [...group].sort((a, b) => a.time - b.time);
  const refs = (page: readonly StoryPhoto[]) => page.map((photo) => photo.ref);
  const heroes = (pages: StoryPhoto[][]) => pages.map(heroOf).filter((photo): photo is StoryPhoto => Boolean(photo)).map((photo) => photo.ref);

  const halves: Array<{ cost: number; left: StoryPhoto[]; right: StoryPhoto[] }> = [];
  for (let cut = 1; cut < photos.length; cut += 1) {
    const left = photos.slice(0, cut);
    const right = photos.slice(cut);
    if ([left, right].some((page) => loneVertical(page) || page.length > MAX_PAGE)) continue;
    const bonus = [left, right].some((page) => page.length === 1 && page[0].full && page[0].strength === 5) ? -0.25 : 0;
    // Due orizzontali sole in pagina: da evitare, ma meglio che mescolare mamma e papà.
    const mixed = [left, right].filter((page) => mixedRelatives(page)).length * MIXED_COST + [left, right].filter(twoHorizontals).length * TWO_HORIZONTALS_COST;
    const cost = white(project, style, left, "half", heroOf(left)?.assetId) + white(project, style, right, "half", heroOf(right)?.assetId) + 0.12 * Math.abs(left.length - right.length) + bonus + mixed;
    halves.push({ cost, left, right });
  }
  const bestHalf = halves.sort((a, b) => a.cost - b.cost)[0];
  const share = { min: style.pages.fullSheetShare.min, max: style.pages.fullSheetShare.max };
  const fullAllowed = photos.length >= style.pages.fullSheetPhotos.min && photos.length <= Math.min(MAX_PAGE, style.pages.fullSheetPhotos.max) && (fullSoFar.full === 0 || (fullSoFar.full + 1) / (fullSoFar.total + 1) <= share.max);
  if (fullAllowed) {
    const fullCost = white(project, style, photos, "full", heroOf(photos)?.assetId) + (mixedRelatives(photos) ? MIXED_COST : 0);
    const wanted = photos.length >= 7 || fullSoFar.total === 0 || fullSoFar.full / fullSoFar.total < share.min;
    // Un foglio intero che mescola parenti diversi non vince mai su due pagine che li separano.
    const cleanHalf = bestHalf && !mixedRelatives(bestHalf.left) && !mixedRelatives(bestHalf.right);
    const blocked = Boolean(mixedRelatives(photos) && cleanHalf);
    if (!bestHalf || (!blocked && wanted && fullCost <= bestHalf.cost + 0.2)) {
      const hero = heroes([photos]);
      return { full: refs(photos), ...(hero.length ? { hero } : {}), fill: fillFor(style, { full: photos }) };
    }
  }
  if (bestHalf) {
    const hero = heroes([bestHalf.left, bestHalf.right]);
    return { left: refs(bestHalf.left), right: refs(bestHalf.right), ...(hero.length ? { hero } : {}), fill: fillFor(style, { left: bestHalf.left, right: bestHalf.right }) };
  }
  // Nessuna divisione possibile (es. una verticale sola): tutto in una pagina.
  return { left: refs(photos), fill: fillFor(style, { left: photos }) };
}
