import { STYLE_FORMAT, STYLE_VERSION, type AlbumStyle, type FixedSheet, type PageFit, type Range, type RuleSource, type SheetAnchor, type SheetSlot, type StyleChapter, type StyleRule, type StyleResult, type Term } from "./types";

/**
 * Legge uno Stile arrivato da un file o dall'archivio. Non lancia mai: rifiuta solo ciò che non è uno Stile (o è di una
 * versione più recente); il resto lo riporta nei limiti, con un avviso per ogni valore corretto o tolto.
 */

type Raw = Record<string, unknown>;

const isRecord = (value: unknown): value is Raw => typeof value === "object" && value !== null && !Array.isArray(value);
const asRecord = (value: unknown): Raw => (isRecord(value) ? value : {});
const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const asText = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const asTexts = (value: unknown): string[] => asList(value).map(asText).filter(Boolean);
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

const NOT_A_STYLE = "Il file non è uno Stile di Album Flow.";
const PAGE_FITS: readonly PageFit[] = ["fill", "fit"];
const SOURCES: readonly RuleSource[] = ["measured", "told", "learned", "base"];

class Reader {
  readonly warnings: string[] = [];

  warn(message: string): void { this.warnings.push(message); }

  /** Numero nei limiti; fuori misura o mancante → riportato, con avviso. */
  num(value: unknown, path: string, min: number, max: number, fallback: number): number {
    if (!finite(value)) { this.warn(`${path}: valore mancante, uso ${fallback}.`); return fallback; }
    if (value < min || value > max) {
      const fixed = Math.min(max, Math.max(min, value));
      this.warn(`${path}: ${value} fuori dai limiti, uso ${fixed}.`);
      return fixed;
    }
    return value;
  }

  /** Intervallo: estremi nei limiti e min ≤ max (un solo avviso per intervallo). */
  range(value: unknown, path: string, lo: number, hi: number, fallback: Range): Range {
    const raw = asRecord(value);
    const clamp = (n: unknown, d: number) => (finite(n) ? Math.min(hi, Math.max(lo, n)) : d);
    let min = clamp(raw.min, fallback.min);
    let max = clamp(raw.max, fallback.max);
    let target = raw.target === undefined ? undefined : clamp(raw.target, (min + max) / 2);
    let changed = min !== raw.min || max !== raw.max || (raw.target !== undefined && target !== raw.target);
    if (min > max) { [min, max] = [max, min]; changed = true; }
    if (target !== undefined && (target < min || target > max)) { target = Math.min(max, Math.max(min, target)); changed = true; }
    if (changed) this.warn(`${path}: intervallo corretto in ${min}–${max}.`);
    return target === undefined ? { min, max } : { min, target, max };
  }

  oneOf<T>(value: unknown, allowed: readonly T[], path: string, fallback: T): T {
    if (allowed.includes(value as T)) return value as T;
    this.warn(`${path}: valore non valido, uso «${String(fallback)}».`);
    return fallback;
  }
}

function terms(value: unknown): Term[] {
  return asList(value).flatMap((entry) => {
    const raw = asRecord(entry);
    const code = asText(raw.code);
    return code ? [{ code, label: asText(raw.label) || code }] : [];
  });
}

function chapters(read: Reader, value: unknown): StyleChapter[] {
  return asList(value).flatMap((entry, index) => {
    const raw = asRecord(entry);
    const id = asText(raw.id);
    const title = asText(raw.title);
    if (!id || !title) { read.warn(`Capitolo ${index + 1} senza id o titolo: tolto.`); return []; }
    const chapter: StyleChapter = { id, title, moments: asTexts(raw.moments), spreads: read.range(raw.spreads, `Capitolo «${title}», doppie`, 0, 100, { min: 1, max: 4 }) };
    if (raw.photosPerSpread !== undefined) chapter.photosPerSpread = read.num(raw.photosPerSpread, `Capitolo «${title}», foto per doppia`, 1, 24, 4);
    if (raw.sceneFactor !== undefined) chapter.sceneFactor = read.num(raw.sceneFactor, `Capitolo «${title}», fattore delle scene`, 0.1, 10, 1);
    const note = asText(raw.note);
    if (note) chapter.note = note;
    return [chapter];
  });
}

function slot(read: Reader, value: unknown, path: string): SheetSlot | undefined {
  if (value === undefined) return undefined;
  const raw = asRecord(value);
  const roles = asTexts(raw.roles);
  if (roles.length === 0) { read.warn(`${path}: nessun ruolo, lato tolto.`); return undefined; }
  const result: SheetSlot = { roles, max: read.num(raw.max, `${path}, foto massime`, 1, 24, 1) };
  if (raw.min !== undefined) result.min = read.num(raw.min, `${path}, foto minime`, 0, result.max, 1);
  const words = asTexts(raw.words).map((word) => word.toLowerCase());
  if (words.length) result.words = words;
  const kinds = asTexts(raw.kinds);
  if (kinds.length) result.kinds = kinds;
  if (raw.orientation === "o" || raw.orientation === "v") result.orientation = raw.orientation;
  if (raw.varyKinds === true) result.varyKinds = true;
  return result;
}

function anchor(read: Reader, value: unknown, path: string): SheetAnchor {
  const raw = asRecord(value);
  if (raw.at === "start" || raw.at === "end") return { at: raw.at };
  if (asText(raw.before)) return { before: asText(raw.before) };
  if (asText(raw.after)) return { after: asText(raw.after) };
  read.warn(`${path}: posizione non valida, va all'inizio del capitolo.`);
  return { at: "start" };
}

function fixedSheets(read: Reader, value: unknown, chapterIds: ReadonlySet<string>): FixedSheet[] {
  return asList(value).flatMap((entry, index) => {
    const raw = asRecord(entry);
    const title = asText(raw.title) || `Foglio fisso ${index + 1}`;
    const chapter = asText(raw.chapter);
    if (!chapterIds.has(chapter)) { read.warn(`Foglio fisso «${title}»: il capitolo «${chapter}» non c'è, foglio tolto.`); return []; }
    const path = `Foglio fisso «${title}»`;
    const sheet: FixedSheet = { id: asText(raw.id) || `foglio-${index + 1}`, title, chapter, anchor: anchor(read, raw.anchor, path) };
    const left = slot(read, raw.left, `${path}, sinistra`);
    const right = slot(read, raw.right, `${path}, destra`);
    const group = slot(read, raw.group, `${path}, gruppo`);
    if (left) sheet.left = left;
    if (right) sheet.right = right;
    if (group) sheet.group = group;
    if (!left && !right && !group) { read.warn(`${path}: nessuna foto indicata, foglio tolto.`); return []; }
    return [sheet];
  });
}

function rules(read: Reader, value: unknown): StyleRule[] {
  return asList(value).flatMap((entry, index) => {
    const raw = asRecord(entry);
    const text = asText(raw.text);
    if (!text) return [];
    const rule: StyleRule = { id: asText(raw.id) || `regola-${index + 1}`, text, source: read.oneOf(raw.source, SOURCES, `Regola «${text.slice(0, 40)}», provenienza`, "told"), date: asText(raw.date) };
    const from = asText(raw.from);
    if (from) rule.from = from;
    return [rule];
  });
}

const slug = (text: string): string => text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function sanitizeStyle(raw: unknown): StyleResult {
  if (!isRecord(raw) || raw.format !== STYLE_FORMAT) return { ok: false, error: NOT_A_STYLE };
  if (!finite(raw.version) || raw.version > STYLE_VERSION) return { ok: false, error: "Lo Stile è stato salvato da una versione di Album Flow più recente: aggiorna Album Flow per aprirlo." };
  const read = new Reader();
  const name = asText(raw.name) || "Stile senza nome";
  const size = asRecord(raw.size);
  const rhythm = asRecord(raw.rhythm);
  const scenes = asRecord(raw.scenes);
  const similar = asRecord(raw.similar);
  const pages = asRecord(raw.pages);
  const scoring = asRecord(raw.scoring);
  const vocabulary = asRecord(raw.vocabulary);
  const sheet = asRecord(raw.sheet);
  const chapterList = chapters(read, raw.chapters);

  const roleBonus: Record<string, number> = {};
  for (const [role, bonus] of Object.entries(asRecord(scoring.roleBonus))) {
    if (finite(bonus)) roleBonus[role] = read.num(bonus, `Punteggio del ruolo «${role}»`, -5, 5, 0);
  }

  const style: AlbumStyle = {
    format: STYLE_FORMAT,
    version: STYLE_VERSION,
    id: asText(raw.id) || slug(name) || "stile",
    name,
    event: asText(raw.event) || "matrimonio",
    updatedAt: asText(raw.updatedAt),
    sheet: { widthCm: read.num(sheet.widthCm, "Larghezza della pagina", 5, 100, 40), heightCm: read.num(sheet.heightCm, "Altezza della pagina", 5, 100, 30) },
    size: {
      spreads: read.range(size.spreads, "Doppie dell'album", 1, 200, { min: 40, max: 55 }),
      photosPerSpread: read.range(size.photosPerSpread, "Foto per doppia", 1, 24, { min: 4, max: 5 }),
      selectionShare: read.range(size.selectionShare, "Quota della selezione", 0, 1, { min: 0.4, max: 0.5 }),
    },
    rhythm: {
      photosPerSpread: asList(rhythm.photosPerSpread).filter(finite).map((n) => Math.min(24, Math.max(1, Math.round(n)))),
      lightMaxPhotos: read.num(rhythm.lightMaxPhotos, "Foto di una doppia leggera", 1, 6, 2),
      lightInARow: read.num(rhythm.lightInARow, "Doppie leggere di fila", 1, 10, 1),
    },
    chapters: chapterList,
    scenes: {
      pauseSeconds: read.num(scenes.pauseSeconds, "Pausa che chiude una scena", 10, 3600, 120),
      basePhotos: read.num(scenes.basePhotos, "Foto di base per scena", 1, 50, 4),
      photosPerMinute: read.num(scenes.photosPerMinute, "Foto per minuto di scena", 0, 10, 0.7),
      maxGrowth: read.num(scenes.maxGrowth, "Crescita massima di un capitolo", 0, 2, 0.5),
    },
    similar: { neverApart: similar.neverApart !== false, coupleVariants: read.num(similar.coupleVariants ?? 1, "Varianti della coppia", 0, 5, 1) },
    pages: {
      singlePhoto: read.oneOf(pages.singlePhoto, PAGE_FITS, "Foto sola in pagina", "fill"),
      multiPhoto: read.oneOf(pages.multiPhoto, PAGE_FITS, "Più foto in pagina", "fit"),
      fullSheetShare: read.range(pages.fullSheetShare, "Quota di fogli interi", 0, 1, { min: 0.1, max: 0.3 }),
      fullSheetPhotos: read.range(pages.fullSheetPhotos, "Foto in un foglio intero", 1, 24, { min: 2, max: 12 }),
      marginCm: read.num(pages.marginCm, "Margine", 0, 10, 0),
      gapCm: read.num(pages.gapCm, "Spazio tra le foto", 0, 3, 0.2),
      maxSingleVertical: read.num(pages.maxSingleVertical ?? 2, "Verticali sole in una pagina", 0, 100, 2),
      mono: read.oneOf(pages.mono ?? "delivered-only", ["delivered-only", "allowed"] as const, "Bianco e nero", "delivered-only"),
      preferredShapes: asTexts(pages.preferredShapes),
    },
    scoring: { minStrength: read.num(scoring.minStrength ?? 3, "Forza minima", 1, 5, 3), roleBonus },
    fixedSheets: fixedSheets(read, raw.fixedSheets, new Set(chapterList.map((chapter) => chapter.id))),
    vocabulary: { moments: terms(vocabulary.moments), kinds: terms(vocabulary.kinds), roles: terms(vocabulary.roles) },
    rules: rules(read, raw.rules),
  };
  return { ok: true, style, warnings: read.warnings };
}
