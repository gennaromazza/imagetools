import type { Project } from "../model/project";
import { BASE_STYLE } from "./base";
import { sanitizeStyle } from "./sanitize";
import type { AlbumStyle } from "./types";

/** Archivio degli Stili del fotografo, nell'app come i modelli (`model/templates.ts`); il file `.filex-stile.json` è il backup. */
export const STYLE_STORAGE_KEY = "filex.albumFlow.v2.styles";
const MAX_STYLES = 50;

function storage(): Storage | null {
  try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
}

/** Mai eccezioni: archivio assente o rovinato = nessuno Stile (si usa quello di base). */
export function loadStyles(): AlbumStyle[] {
  try {
    const raw = storage()?.getItem(STYLE_STORAGE_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return [];
    return list.flatMap((entry) => {
      const result = sanitizeStyle(entry);
      return result.ok ? [result.style] : [];
    }).slice(0, MAX_STYLES);
  } catch { return []; }
}

export function saveStyles(list: readonly AlbumStyle[]): boolean {
  try {
    const target = storage();
    if (!target) return false;
    target.setItem(STYLE_STORAGE_KEY, JSON.stringify(list.slice(0, MAX_STYLES)));
    return true;
  } catch { return false; }
}

/** Stesso id = sostituisce al suo posto; altrimenti in coda. */
export function upsertStyle(list: readonly AlbumStyle[], style: AlbumStyle): AlbumStyle[] {
  const index = list.findIndex((entry) => entry.id === style.id);
  return index < 0 ? [...list, style] : list.map((entry, position) => (position === index ? style : entry));
}

export function removeStyle(list: readonly AlbumStyle[], id: string): AlbumStyle[] {
  return list.filter((entry) => entry.id !== id);
}

/** Lo Stile del progetto; se manca (cancellato, o scelto su un altro PC) quello di ripiego, con `fallback: true`. */
export function styleOfProject(project: Project, list: readonly AlbumStyle[], fallbackStyle: AlbumStyle): { style: AlbumStyle; fallback: boolean } {
  const style = project.styleId ? list.find((entry) => entry.id === project.styleId) : undefined;
  return style ? { style, fallback: false } : { style: fallbackStyle, fallback: true };
}

export const PERSONAL_STYLE_ID = "mio-stile";

/** Al primo avvio il fotografo ha «Il mio stile», copia dello Stile di base: è quello che poi insegna. */
export function ensurePersonalStyle(list: readonly AlbumStyle[]): AlbumStyle[] {
  if (list.length > 0) return [...list];
  return [{ ...BASE_STYLE, id: PERSONAL_STYLE_ID, name: "Il mio stile", updatedAt: new Date().toISOString(), rules: [...BASE_STYLE.rules] }];
}

/** Lo Stile che il connettore usa: quello del progetto, oppure il primo dell'archivio (lo Stile personale). */
export function activeStyle(project: Project | null, list: readonly AlbumStyle[]): { style: AlbumStyle; fallback: boolean } {
  const own = ensurePersonalStyle(list);
  return project ? styleOfProject(project, own, own[0]) : { style: own[0], fallback: false };
}

/** Lo Stile scelto diventa il predefinito (il primo dell'archivio), usato dagli album che non ne indicano uno. */
export function makeDefaultStyle(list: readonly AlbumStyle[], id: string): AlbumStyle[] {
  const chosen = list.find((entry) => entry.id === id);
  return chosen ? [chosen, ...list.filter((entry) => entry.id !== id)] : [...list];
}

/** Una regola detta dal fotografo; testo vuoto o già presente = Stile invariato (stesso oggetto). */
export function withRuleAdded(style: AlbumStyle, text: string): AlbumStyle {
  const clean = text.trim();
  if (!clean || style.rules.some((rule) => rule.text === clean)) return style;
  const now = new Date();
  return { ...style, updatedAt: now.toISOString(), rules: [...style.rules, { id: `regola-${now.getTime().toString(36)}`, text: clean, source: "told", date: now.toISOString().slice(0, 10) }] };
}

export function withRuleRemoved(style: AlbumStyle, ruleId: string): AlbumStyle {
  if (!style.rules.some((rule) => rule.id === ruleId)) return style;
  return { ...style, updatedAt: new Date().toISOString(), rules: style.rules.filter((rule) => rule.id !== ruleId) };
}

export function exportStyleText(style: AlbumStyle): string {
  return `${JSON.stringify(style, null, 2)}\n`;
}

const sameContent = (a: AlbumStyle, b: AlbumStyle) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Importa uno Stile da file. Uno Stile con lo stesso id ma diverso diventa una copia, a meno di `replace`;
 * lo stesso identico Stile non crea copie.
 */
export function importStyleText(text: string, list: readonly AlbumStyle[], replace = false): { list: AlbumStyle[]; style: AlbumStyle; warnings: string[] } | { error: string } {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { error: "Il file non è uno Stile di Album Flow (non si riesce a leggere)." }; }
  const result = sanitizeStyle(raw);
  if (!result.ok) return { error: result.error };
  const existing = list.find((entry) => entry.id === result.style.id);
  if (!existing || replace) return { list: upsertStyle(list, result.style), style: result.style, warnings: result.warnings };
  if (sameContent(existing, result.style)) return { list: [...list], style: existing, warnings: result.warnings };
  let id = `${result.style.id}-copia`;
  for (let n = 2; list.some((entry) => entry.id === id); n += 1) id = `${result.style.id}-copia-${n}`;
  const copy = { ...result.style, id, name: `${result.style.name} (copia)` };
  return { list: [...list, copy], style: copy, warnings: result.warnings };
}
