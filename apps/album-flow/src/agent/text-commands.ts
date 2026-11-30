import { spreadSizeMm } from "../engine/geometry";
import { addTextOverlay, overlaysOf, removeOverlay, updateOverlay } from "../model/design";
import { areaGeometry, type Project } from "../model/project";
import { insertStory, proposeStory, storyContextFor } from "../model/story";
import { BASE_GROUP, TEXT_PRESETS } from "../model/typography";
import { describeSpreads } from "./describe";
import type { AgentHost } from "./dispatch";
import { AgentError, checkRevision, refuseProtected, spreadAt } from "./guards";
import { areaNamed, type PageName } from "./layouts";

const TEXT_ACTIONS = ["presets", "add", "edit", "remove", "phrase"] as const;
/** Stile proposto quando l'AI non ne sceglie uno: il titolo di un servizio. */
const DEFAULT_PRESET = "headline";

const pageOf = (value: unknown): PageName => {
  if (value === "left" || value === "right" || value === "full") return value;
  throw new AgentError("Indica page: «left», «right» o «full».");
};

const presetOf = (value: unknown): string | undefined => {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !TEXT_PRESETS.some((preset) => preset.id === value)) throw new AgentError("Stile di testo sconosciuto: elencali con action «presets».");
  return value;
};

/** Gli stili di testo, raggruppati come nel pannello Testo di Album Flow. */
function presetsText(): string {
  const groups = new Map<string, string[]>();
  for (const preset of TEXT_PRESETS) {
    const group = preset.group ?? BASE_GROUP;
    groups.set(group, [...(groups.get(group) ?? []), `${preset.id} · ${preset.name} · ${preset.use}`]);
  }
  return [...groups].map(([group, lines]) => `${group}:\n${lines.join("\n")}`).join("\n");
}

/** Comando `text`: stili, aggiunta, modifica e rimozione dei testi, frase del Racconto. Mai versi di canzoni (regola della skill). */
export function textCommand(host: AgentHost, args: Record<string, unknown>, commit: (updater: (project: Project) => Project) => Project): string {
  const action = String(args.action ?? "");
  if (!(TEXT_ACTIONS as readonly string[]).includes(action)) throw new AgentError(`Azioni di text: ${TEXT_ACTIONS.join(", ")}.`);
  if (action === "presets") return presetsText();

  const project = host.active();
  if (!project) throw new AgentError("Apri prima un progetto con open_project.");
  const index = typeof args.index === "number" && Number.isFinite(args.index) ? Math.floor(args.index) - 1 : NaN;
  const spread = spreadAt(project, index);
  if (typeof args.revision !== "string" || !args.revision.trim()) throw new AgentError("Manca la revisione: leggila con describe_spreads.");
  checkRevision(spread, args.revision.trim());
  refuseProtected(spread, index);
  const describe = (next: Project) => describeSpreads(next, index, 1, true);
  const words = typeof args.text === "string" ? args.text.trim() : "";

  switch (action) {
    case "add": {
      const areaIndex = areaNamed(spread, index, pageOf(args.page), false);
      if (!words) throw new AgentError("Manca il testo da scrivere.");
      const presetId = presetOf(args.preset) ?? DEFAULT_PRESET;
      // Al centro della pagina scelta (vale anche con le divisioni a terzi), all'altezza chiesta.
      const outer = areaGeometry(project, spread, areaIndex).outer;
      const x = (outer.x + outer.w / 2) / spreadSizeMm(project.settings.sheet).width;
      const y = typeof args.y === "number" && Number.isFinite(args.y) ? Math.min(0.95, Math.max(0, args.y)) : 0.5;
      let added = false;
      const next = commit((current) => {
        const result = addTextOverlay(current, spread.id, { presetId, text: words, at: { x, y } });
        added = result.overlayId !== null;
        return result.project;
      });
      if (!added) throw new AgentError(`Lo spread ${index + 1} ha già il numero massimo di testi e grafiche.`);
      return describe(next);
    }
    case "edit":
    case "remove": {
      const id = typeof args.id === "string" ? args.id.trim() : "";
      if (!overlaysOf(spread).some((overlay) => overlay.id === id && overlay.kind === "text")) throw new AgentError(`Il testo ${id || "?"} non è nello spread ${index + 1}: gli id sono in describe_spreads con details.`);
      if (action === "remove") return describe(commit((current) => removeOverlay(current, spread.id, id)));
      const presetId = presetOf(args.preset);
      if (!words && !presetId) throw new AgentError("Indica text o preset.");
      const style = presetId ? TEXT_PRESETS.find((preset) => preset.id === presetId)!.style : {};
      // Con uno stile nuovo il colore resta quello scelto prima (il preset non deve rimettere il colore provvisorio o un altro colore).
      const color = (overlaysOf(spread).find((overlay) => overlay.id === id) as { color?: string } | undefined)?.color;
      return describe(commit((current) => updateOverlay(current, spread.id, id, { ...style, ...(presetId && color ? { color } : {}), ...(words ? { text: words } : {}) })));
    }
    case "phrase": {
      const areaIndex = areaNamed(spread, index, pageOf(args.page), false);
      const context = storyContextFor(project, spread.id, areaIndex);
      const proposal = context ? proposeStory(context) : null;
      if (!proposal) throw new AgentError("Il Racconto non ha frasi adatte a questa pagina: scrivi tu il testo con action «add».");
      let inserted = false;
      const next = commit((current) => {
        const result = insertStory(current, spread.id, areaIndex, proposal);
        inserted = Boolean(result?.overlayIds.length);
        return result?.project ?? current;
      });
      if (!inserted) throw new AgentError(`Non c'è posto per altri testi nello spread ${index + 1}.`);
      return describe(next);
    }
  }
  throw new AgentError(`Azioni di text: ${TEXT_ACTIONS.join(", ")}.`);
}
