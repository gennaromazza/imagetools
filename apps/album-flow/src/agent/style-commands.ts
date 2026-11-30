import { styleGuideText } from "../style/guide";
import { importStyleText } from "../style/store";
import type { AlbumStyle } from "../style/types";
import { AgentError } from "./guards";
import type { AgentHost } from "./dispatch";

/** Comandi del connettore sullo Stile del fotografo: leggerlo, sceglierlo, insegnargli regole, importarlo da file. */

const styleLine = (style: AlbumStyle, activeId: string) => `${style.id} · ${style.name} · ${style.event}${style.id === activeId ? " (in uso)" : ""}`;
const rulesText = (style: AlbumStyle) => style.rules.map((rule, index) => `${index + 1}. [${rule.id}] ${rule.text}`).join("\n") || "Nessuna regola.";
const today = () => new Date().toISOString().slice(0, 10);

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
  let rules = target.rules;
  if (remove) {
    if (!rules.some((rule) => rule.id === remove)) throw new AgentError(`Regola non trovata: ${remove}.`);
    rules = rules.filter((rule) => rule.id !== remove);
  }
  if (add) rules = [...rules, { id: `regola-${Date.now().toString(36)}`, text: add, source: "told", date: today() }];
  const updated: AlbumStyle = { ...target, rules, updatedAt: new Date().toISOString() };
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
