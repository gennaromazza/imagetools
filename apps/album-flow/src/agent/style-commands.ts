import { styleGuideText } from "../style/guide";
import { importStyleText, withRuleAdded, withRuleRemoved } from "../style/store";
import type { AlbumStyle } from "../style/types";
import type { StoryProposal } from "../story/types";
import { AgentError } from "./guards";
import type { AgentHost } from "./dispatch";

/** Comandi del connettore sullo Stile del fotografo: leggerlo, sceglierlo, insegnargli regole, importarlo da file. */

const styleLine = (style: AlbumStyle, activeId: string) => `${style.id} · ${style.name} · ${style.event}${style.id === activeId ? " (in uso)" : ""}`;
const rulesText = (style: AlbumStyle) => style.rules.map((rule, index) => `${index + 1}. [${rule.id}] ${rule.text}`).join("\n") || "Nessuna regola.";

function save(host: AgentHost, list: AlbumStyle[]): void {
  if (!host.saveStyles(list)) throw new AgentError("Non riesco a salvare lo Stile in Album Flow.");
}

export function styleProfile(host: AgentHost): string {
  const { style } = host.style();
  return `${styleGuideText(style)}\n## Stili disponibili\n${host.styles().map((entry) => styleLine(entry, style.id)).join("\n")}\n`;
}

export function useStyleProfile(host: AgentHost, id: string): string {
  const list = host.styles();
  const style = list.find((entry) => entry.id === id);
  if (!style) throw new AgentError(`Stile non trovato: ${id}. Stili: ${list.map((entry) => entry.id).join(", ") || "nessuno"}.`);
  if (!host.commit((project) => ({ ...project, styleId: style.id }))) throw new AgentError("Apri prima un progetto.");
  return `Il progetto usa lo Stile «${style.name}».`;
}

export function styleRule(host: AgentHost, add: string, remove: string): string {
  if (!add && !remove) throw new AgentError("Indica add o remove.");
  const list = host.styles();
  const activeId = host.style().style.id;
  const target = list.find((entry) => entry.id === activeId);
  if (!target) throw new AgentError("Lo Stile in uso non è nell'archivio di Album Flow: importalo o scegline un altro.");
  if (remove && !target.rules.some((rule) => rule.id === remove)) throw new AgentError(`Regola non trovata: ${remove}.`);
  const updated = withRuleAdded(remove ? withRuleRemoved(target, remove) : target, add);
  save(host, list.map((entry) => (entry.id === activeId ? updated : entry)));
  return `Regole di «${updated.name}»:\n${rulesText(updated)}`;
}

export async function importStyleProfile(host: AgentHost, path: string, replace: boolean): Promise<string> {
  const raw = await host.readProjectFile(path);
  if (raw === null) throw new AgentError(`Non riesco a leggere il file ${path}.`);
  const result = importStyleText(raw, host.styles(), replace);
  if ("error" in result) throw new AgentError(result.error);
  save(host, result.list);
  const warnings = result.warnings.length ? `\nCorrezioni:\n${result.warnings.map((warning) => `- ${warning}`).join("\n")}` : "";
  return `Stile «${result.style.name}» importato (id ${result.style.id}). Per usarlo nel progetto: use_style_profile.${warnings}`;
}

const pageText = (refs: string[] | undefined, hero: readonly string[], filled: boolean) => (refs?.length ? `${refs.map((ref) => (hero.includes(ref) ? `${ref}*` : ref)).join(", ")}${filled ? " (riempi)" : ""}` : "—");

/** La proposta in righe compatte: una per doppia, con il perché; poi fogli fissi mancanti e foto lasciate fuori. */
export function proposalText(proposal: StoryProposal, style: AlbumStyle): string {
  const titles = new Map(style.chapters.map((chapter) => [chapter.id, chapter.title]));
  const photos = proposal.spreads.reduce((sum, spread) => sum + (spread.left?.length ?? 0) + (spread.right?.length ?? 0) + (spread.full?.length ?? 0), 0);
  const lines = proposal.spreads.map((spread, index) => {
    const hero = spread.hero ?? [];
    const pages = spread.full
      ? `foglio: ${pageText(spread.full, hero, spread.fill.includes("full"))}`
      : `sx: ${pageText(spread.left, hero, spread.fill.includes("left"))} | dx: ${pageText(spread.right, hero, spread.fill.includes("right"))}`;
    return `#${index + 1} ${titles.get(spread.chapterId) ?? spread.chapterId} | ${pages} | ${spread.reason}`;
  });
  const shown = proposal.leftOut.slice(0, 30).map((entry) => `${entry.ref} (${entry.reason})`).join("; ");
  return [
    `Proposta con lo Stile «${style.name}»: ${proposal.spreads.length} doppie, ${photos} foto (* = protagonista).`,
    ...lines,
    ...(proposal.warnings.length ? ["Attenzione:", ...proposal.warnings.map((warning) => `- ${warning}`)] : []),
    `Lasciate fuori: ${proposal.leftOut.length}${shown ? `. Le prime: ${shown}` : ""}.`,
    "Per impaginarla: propose_album apply:true (replace:true rifà tutto l'album, con copia di sicurezza).",
  ].join("\n");
}
