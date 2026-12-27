import type { Rect } from "../engine/geometry";
import { pointInRect } from "../engine/geometry";

/**
 * Le decisioni dei gesti sullo spread (tasti, clic, trascinamenti), separate dall'interfaccia così si possono provare da sole.
 * Qui non c'è stato: ogni funzione dice solo «con questa situazione, cosa deve succedere».
 */

/** Solo il tasto principale avvia un gesto: il destro apre il menu, il centrale non fa nulla. */
export const isPrimaryButton = (event: { button: number }): boolean => event.button === 0;

/** Il puntatore si è mosso più di `minPx` (somma dei due assi) dal punto di partenza: è un trascinamento, non un clic. */
export function pointerTravelled(from: { x: number; y: number }, to: { x: number; y: number }, minPx: number): boolean {
  return Math.abs(to.x - from.x) + Math.abs(to.y - from.y) > minPx;
}

/** Sotto questa distanza (pixel) la pressione su un separatore è un clic e le foto non si toccano. */
export const DIVIDER_MOVE_PX = 3;
const DIVIDER_SNAPS = [0.5, 1 / 3, 2 / 3];
const DIVIDER_SNAP_RANGE = 0.014;
const DIVIDER_MIN = 0.08;
const DIVIDER_MAX = 0.92;

/**
 * Rapporto di un separatore mentre lo si trascina (mm lungo l'asse della divisione). `grabOffset` è la distanza tra il punto in cui lo si è
 * preso e il centro della linea: senza, prendendolo fuori centro il separatore farebbe un saltino al primo movimento.
 */
export function dividerRatioAt(input: { position: number; grabOffset: number; start: number; gap: number; span: number; snap: boolean }): number | null {
  if (!(input.span > 0)) return null;
  let ratio = (input.position - input.grabOffset - input.start - input.gap / 2) / input.span;
  if (input.snap) for (const snap of DIVIDER_SNAPS) if (Math.abs(ratio - snap) < DIVIDER_SNAP_RANGE) ratio = snap;
  return Math.min(DIVIDER_MAX, Math.max(DIVIDER_MIN, ratio));
}

export type ArrowIntent = "pan" | "nudge" | "navigate" | "shuffle" | "explain-free";

/**
 * Cosa fa una freccia sullo spread:
 * - in ritaglio muove l'inquadratura (mai lo spread né il layout: si starebbe lavorando sulla foto);
 * - con foto libere scelte le sposta;
 * - altrimenti sinistra e destra cambiano spread, su e giù cambiano layout, ma non su una pagina libera: lì le posizioni sono fatte a
 *   mano e un tasto premuto per sbaglio non deve buttarle (per rimescolarla c'è Mescola nella striscia della pagina).
 */
export function arrowIntent(input: { key: string; cropMode: boolean; movable: boolean; areaFree: boolean }): ArrowIntent {
  if (input.cropMode) return "pan";
  if (input.movable) return "nudge";
  if (input.key === "ArrowLeft" || input.key === "ArrowRight") return "navigate";
  return input.areaFree ? "explain-free" : "shuffle";
}

/** Selezione sullo spread: una foto selezionata (barra, maniglia, ritaglio) oppure più foto scelte insieme, mai le due cose mescolate. */
export interface PickState {
  selected: string | null;
  picked: readonly string[];
}

const settle = (ids: readonly string[]): PickState => (ids.length > 1 ? { selected: null, picked: [...ids] } : { selected: ids[0] ?? null, picked: [] });

/** Maiusc o Ctrl/⌘ + clic: aggiunge o toglie una foto. Con una sola foto rimasta, quella diventa la foto selezionata. */
export function togglePicked(state: PickState, itemId: string): PickState {
  const base = state.picked.length > 0 ? state.picked : state.selected ? [state.selected] : [];
  return settle(base.includes(itemId) ? base.filter((id) => id !== itemId) : [...base, itemId]);
}

/** Le foto su cui vale «Canc»: tutte quelle scelte, oppure la foto selezionata. */
export function deleteTargets(state: PickState): string[] {
  return [...new Set(state.picked.length > 1 ? state.picked : state.selected ? [state.selected] : [])];
}

/** La pagina sotto un punto dello spread (mm); fuori da ogni pagina resta `fallback`. */
export function areaIndexAt(outers: readonly Rect[], x: number, y: number, fallback: number): number {
  const index = outers.findIndex((rect) => pointInRect(x, y, rect));
  return index < 0 ? fallback : index;
}
