import type { AlbumSplitMode } from "@photo-tools/shared-types";
import { applyFavoriteLayout, favoritesFor, mirrorArea, saveFavoriteLayout, shuffleArea } from "../model/areas";
import { setSpreadLock, type LockScope } from "../model/layoutLock";
import type { Project } from "../model/project";
import { duplicateSpread, setSplitMode, setSpreadDone, splitRefusal, swapAreas, swapRefusal } from "../model/spreads";
import { applyTemplate, matchTemplates } from "../model/templates";
import { describeSpreads } from "./describe";
import type { AgentHost } from "./dispatch";
import { AgentError, checkRevision, refuseProtected, spreadAt } from "./guards";
import { areaNamed, type PageName } from "./layouts";

const SPREAD_ACTIONS = ["split", "swap_pages", "duplicate", "done", "lock", "shuffle", "mirror", "templates", "apply_template", "save_favorite"] as const;
const SPLIT_MODES: readonly AlbumSplitMode[] = ["full", "half", "third", "two-thirds"];

const pageOf = (value: unknown): PageName => {
  if (value === "left" || value === "right" || value === "full") return value;
  throw new AgentError("Indica page: «left», «right» o «full».");
};

/** Comando `spread`: divisione, scambio, duplica, finito, lucchetto, Mescola, specchia, preferiti e modelli di uno spread. */
export function spreadCommand(host: AgentHost, args: Record<string, unknown>, commit: (updater: (project: Project) => Project) => Project): string {
  const project = host.active();
  if (!project) throw new AgentError("Apri prima un progetto con open_project.");
  const action = String(args.action ?? "");
  if (!(SPREAD_ACTIONS as readonly string[]).includes(action)) throw new AgentError(`Azioni di spread: ${SPREAD_ACTIONS.join(", ")}.`);
  const index = typeof args.index === "number" && Number.isFinite(args.index) ? Math.floor(args.index) - 1 : NaN;
  const spread = spreadAt(project, index);
  const describe = (next: Project, count = 1) => describeSpreads(next, index, count, true);

  // Finito e lucchetto si cambiano anche su uno spread protetto e senza revisione: sono il modo di proteggerlo o di riaprirlo.
  if (action === "done") {
    if (typeof args.done !== "boolean") throw new AgentError("Indica done: true o false.");
    const done = args.done;
    return describe(commit((current) => setSpreadDone(current, spread.id, done)));
  }
  if (action === "lock") {
    const scope = args.scope ?? "all";
    if (scope !== "left" && scope !== "right" && scope !== "all") throw new AgentError("Indica scope: «left», «right» o «all».");
    if (typeof args.locked !== "boolean") throw new AgentError("Indica locked: true o false.");
    const locked = args.locked;
    return describe(commit((current) => setSpreadLock(current, spread.id, scope as LockScope, locked)));
  }
  if (action === "templates") {
    const areaIndex = areaNamed(spread, index, pageOf(args.page));
    const favorites = favoritesFor(project, spread.areas[areaIndex]).map((favorite) => `${favorite.id} · ${favorite.name ?? "Preferito"} (preferito, ${favorite.itemCount} foto)`);
    const seen = new Set<string>();
    const models = matchTemplates(project, spread, areaIndex, host.templates())
      .filter((match) => !seen.has(match.template.id) && seen.add(match.template.id))
      .map((match) => `${match.template.id} · ${match.template.name} (modello, ${match.template.count} foto)`);
    const lines = [...favorites, ...models];
    return lines.length ? lines.join("\n") : `Nessun preferito o modello per questa pagina (${spread.areas[areaIndex].items.length} foto).`;
  }

  if (typeof args.revision !== "string" || !args.revision.trim()) throw new AgentError("Manca la revisione: leggila con describe_spreads.");
  checkRevision(spread, args.revision.trim());
  refuseProtected(spread, index);

  switch (action) {
    case "split": {
      const mode = args.mode as AlbumSplitMode;
      if (!SPLIT_MODES.includes(mode)) throw new AgentError(`Indica mode: ${SPLIT_MODES.join(", ")}.`);
      const refusal = splitRefusal(project, spread.id, mode);
      if (refusal) throw new AgentError(refusal);
      return describe(commit((current) => setSplitMode(current, spread.id, mode)));
    }
    case "swap_pages": {
      if (spread.areas.length < 2) throw new AgentError(`Lo spread ${index + 1} è a foglio intero: non ci sono pagine da scambiare.`);
      const refusal = swapRefusal(project, spread.id);
      if (refusal) throw new AgentError(refusal);
      return describe(commit((current) => swapAreas(current, spread.id)));
    }
    case "duplicate": {
      const next = commit((current) => duplicateSpread(current, spread.id));
      if (next.spreads.length === project.spreads.length) throw new AgentError("L'album ha già il numero massimo di spread.");
      return describe(next, 2);
    }
    case "shuffle":
    case "mirror": {
      const areaIndex = areaNamed(spread, index, pageOf(args.page));
      if (action === "shuffle") {
        const direction = args.direction === -1 ? -1 : 1;
        return describe(commit((current) => shuffleArea(current, spread.id, areaIndex, direction, host.templates())));
      }
      if (args.axis !== "horizontal" && args.axis !== "vertical") throw new AgentError("Indica axis: «horizontal» (sinistra↔destra) o «vertical» (alto↔basso).");
      const axis = args.axis;
      return describe(commit((current) => mirrorArea(current, spread.id, areaIndex, axis)));
    }
    case "save_favorite": {
      const areaIndex = areaNamed(spread, index, pageOf(args.page));
      const name = typeof args.name === "string" && args.name.trim() ? args.name.trim().slice(0, 60) : undefined;
      const next = commit((current) => saveFavoriteLayout(current, spread.id, areaIndex, name));
      const saved = next.favoriteLayouts.length > project.favoriteLayouts.length;
      return saved ? `Layout salvato tra i preferiti (${spread.areas[areaIndex].items.length} foto).` : "Questo layout è già tra i preferiti (o è una disposizione libera, che non si salva come preferito).";
    }
    case "apply_template": {
      const areaIndex = areaNamed(spread, index, pageOf(args.page));
      const id = typeof args.id === "string" ? args.id.trim() : "";
      if (project.favoriteLayouts.some((favorite) => favorite.id === id)) {
        if (!favoritesFor(project, spread.areas[areaIndex]).some((favorite) => favorite.id === id)) throw new AgentError("Questo preferito è per un altro numero di foto.");
        return describe(commit((current) => applyFavoriteLayout(current, spread.id, areaIndex, id)));
      }
      const match = matchTemplates(project, spread, areaIndex, host.templates()).find((candidate) => candidate.template.id === id);
      if (!match) throw new AgentError(`Modello ${id || "?"} non trovato per questa pagina: elencali con action «templates».`);
      return describe(commit((current) => applyTemplate(current, spread.id, areaIndex, match.template, match.order)));
    }
  }
  throw new AgentError(`Azioni di spread: ${SPREAD_ACTIONS.join(", ")}.`);
}
