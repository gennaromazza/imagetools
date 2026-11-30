import type { AlbumStyle, FixedSheet, Range, SheetSlot } from "./types";

/**
 * Lo Stile in parole, per l'AI collegata: arriva a ogni sessione dentro la guida `style_guide`, quindi va tenuto corto.
 */

const num = (value: number) => String(Math.round(value * 100) / 100).replace(".", ",");
const range = (r: Range) => (r.min === r.max ? num(r.min) : `${num(r.min)}–${num(r.max)}`) + (r.target !== undefined ? ` (di solito ${num(r.target)})` : "");
const percent = (r: Range) => `${Math.round(r.min * 100)}–${Math.round(r.max * 100)}%`;
const fit = (value: "fill" | "fit") => (value === "fill" ? "riempi" : "foto intera");

function slot(side: SheetSlot): string {
  const parts = [side.roles.join("/"), side.min !== undefined ? `${side.min}–${side.max} foto` : `fino a ${side.max} foto`];
  if (side.kinds?.length) parts.push(`tipi ${side.kinds.join("/")}`);
  if (side.orientation) parts.push(side.orientation === "o" ? "orizzontale" : "verticale");
  if (side.varyKinds) parts.push("di tipi diversi");
  if (side.words?.length) parts.push(`${side.wordRoles?.length ? `${side.wordRoles.join("/")} solo ` : ""}con «${side.words.join("», «")}»`);
  return parts.join(", ");
}

function anchor(sheet: FixedSheet): string {
  const a = sheet.anchor;
  if ("at" in a) return a.at === "start" ? "all'inizio" : "alla fine";
  if ("before" in a) return `prima di ${a.before}`;
  return `dopo ${a.after}`;
}

function sheetLine(sheet: FixedSheet, chapterTitle: string): string {
  const sides = [sheet.left && `sinistra ${slot(sheet.left)}`, sheet.right && `destra ${slot(sheet.right)}`, sheet.group && `insieme ${slot(sheet.group)}`].filter(Boolean);
  return `- ${chapterTitle}, ${anchor(sheet)}: **${sheet.title}** — ${sides.join("; ")}`;
}

export function styleGuideText(style: AlbumStyle): string {
  const { size, pages, scenes } = style;
  const titleOf = new Map(style.chapters.map((chapter) => [chapter.id, chapter.title]));
  const lines: string[] = [
    `# Stile del fotografo: ${style.name}`,
    "Segui questo Stile in ogni scelta. Se una richiesta del fotografo lo contraddice, chiedi prima di decidere.",
    "",
    "## Numeri",
    `- Pagina ${num(style.sheet.widthCm)}×${num(style.sheet.heightCm)} cm. Doppie ${range(size.spreads)}; foto per doppia ${range(size.photosPerSpread)}; ${percent(size.selectionShare)} della selezione.`,
    `- Ritmo: ${style.rhythm.photosPerSpread.join(", ")} foto per doppia; una doppia leggera ha al più ${style.rhythm.lightMaxPhotos} foto, mai più di ${style.rhythm.lightInARow} di fila.`,
    `- Scene: finiscono dopo ${scenes.pauseSeconds} s senza scatti; al massimo ${num(scenes.basePhotos)} foto + ${num(scenes.photosPerMinute)} al minuto.${style.similar.neverApart ? " Due foto quasi uguali mai su pagine diverse: insieme o una sola." : ""}`,
    "",
    "## Capitoli (in ordine)",
    ...style.chapters.map((chapter) => `- ${chapter.title}: ${chapter.spreads.max === 1 ? "1 doppia" : `${range(chapter.spreads)} doppie`}${chapter.photosPerSpread ? `, ${num(chapter.photosPerSpread)} foto per doppia` : ""}${chapter.moments.length ? ` [${chapter.moments.join(", ")}]` : ""}${chapter.note ? ` — ${chapter.note}` : ""}`),
    "",
    "## Pagine",
    `- Foto sola in pagina: ${fit(pages.singlePhoto)}; più foto: ${fit(pages.multiPhoto)}.`,
    `- Fogli interi ${percent(pages.fullSheetShare)} dell'album, con ${range(pages.fullSheetPhotos)} foto. Margine ${num(pages.marginCm)} cm, spazio tra le foto ${num(pages.gapCm)} cm.`,
    `- Al massimo ${pages.maxSingleVertical} verticali da sole in una pagina. Bianco e nero: ${pages.mono === "delivered-only" ? "solo le foto consegnate già in B/N" : "permesso"}.`,
  ];
  if (pages.preferredShapes.length) lines.push(`- Composizioni preferite: ${pages.preferredShapes.join(", ")}.`);
  if (style.fixedSheets.length) {
    lines.push("", "## Fogli fissi (sempre così, spuntali prima di consegnare)", ...style.fixedSheets.map((sheet) => sheetLine(sheet, titleOf.get(sheet.chapter) ?? sheet.chapter)));
  }
  const bonus = Object.entries(style.scoring.roleBonus);
  lines.push("", "## Scelta delle foto", `- Forza minima ${style.scoring.minStrength}.${bonus.length ? ` Priorità: ${bonus.map(([role, value]) => `${role} ${value > 0 ? "+" : ""}${num(value)}`).join(", ")}.` : ""}`);
  const { moments, kinds, roles } = style.vocabulary;
  lines.push("", "## Schede (annotate_photos)",
    `- moment: ${moments.map((term) => `${term.code} ${term.label}`).join("; ")}`,
    `- kind: ${kinds.map((term) => `${term.code} ${term.label}`).join("; ")}`,
    `- role: ${roles.map((term) => term.code).join(", ")}`);
  if (style.rules.length) lines.push("", "## Regole del fotografo", ...style.rules.map((rule) => `- ${rule.text}`));
  const guide = `${lines.join("\n")}\n`;
  if (guide.length <= MAX_GUIDE) return guide;
  const cut = guide.lastIndexOf("\n", MAX_GUIDE);
  return `${guide.slice(0, cut > 0 ? cut : MAX_GUIDE)}\n… (Stile troppo lungo: il resto è stato omesso; chiedi al fotografo di accorciarlo.)\n`;
}

/** Oltre questa lunghezza la guida si taglia: va all'AI a ogni sessione (circa 3.000 token). */
const MAX_GUIDE = 12000;

const today = () => new Date().toISOString().slice(0, 10);

/** Le vecchie «note di stile» di Connetti AI diventano una regola dello Stile attivo, una volta sola. */
export function migrateLegacyNotes(notes: string, list: readonly AlbumStyle[], activeId: string): { list: AlbumStyle[]; migrated: boolean } {
  const text = notes.trim();
  const target = list.find((style) => style.id === activeId);
  if (!text || !target || target.rules.some((rule) => rule.text === text)) return { list: [...list], migrated: false };
  const updated: AlbumStyle = { ...target, rules: [...target.rules, { id: `note-${Date.now().toString(36)}`, text, source: "told", from: "note di Connetti AI", date: today() }] };
  return { list: list.map((style) => (style.id === activeId ? updated : style)), migrated: true };
}
