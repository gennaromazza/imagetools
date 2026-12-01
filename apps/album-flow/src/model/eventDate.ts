import type { AlbumAssetV2 } from "@photo-tools/shared-types";
import type { Project } from "./project";
import { textPreset } from "./typography";

/**
 * Data dell'evento: indizi indipendenti (giorni di scatto EXIF, nome della cartella, date dei file) e date scritte nei testi.
 * Le foto possono avere più giorni (un'anteprima, la prova trucco, una fotocamera con l'orologio sfasato): qui si raccolgono
 * i candidati, la scelta resta al fotografo.
 */

/** Giorno di calendario locale, «YYYY-MM-DD». */
export type IsoDay = string;

export interface DayCandidate {
  day: IsoDay;
  photos: number;
  firstMs: number | null;
  lastMs: number | null;
  cameras: string[];
  /** Tre foto d'esempio, distribuite nella giornata. */
  sampleAssetIds: string[];
  /** Il nome della cartella del lavoro porta questa data. */
  fromFolder: boolean;
  /** Giorno ricavato dalle date dei file (nessuna foto ha l'EXIF): indizio debole. */
  fromFiles: boolean;
  /** Probabilmente non è un altro giorno ma una fotocamera con l'orologio sbagliato di `days` giorni. */
  clockShift?: { camera: string; days: number };
}

export interface EventDateClues {
  candidates: DayCandidate[];
  suggested: IsoDay | null;
  folderDay: IsoDay | null;
  /** Un solo giorno possibile e nessun disaccordo con la cartella: si può usare senza chiedere. */
  clear: boolean;
}

const MONTHS = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const MONTH_ABBR = MONTHS.map((name) => name.slice(0, 3));
const WEEKDAYS = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
const SEASONS = ["inverno", "primavera", "estate", "autunno"];

/** Gli scatti prima di quest'ora appartengono alla giornata precedente, se quella giornata ha scatti: le feste finiscono dopo mezzanotte. */
const NIGHT_END_HOUR = 5;
/** Un giorno è da proporre con almeno 5 foto o il 2% delle foto datate. */
const MIN_PHOTOS = 5;
const MIN_SHARE = 0.02;
/** Le date nei testi lontane più di due anni dall'evento parlano d'altro (le nozze dei genitori, una nascita): non si controllano. */
const TEXT_YEAR_WINDOW = 2;

const pad = (value: number) => String(value).padStart(2, "0");
const isoOf = (year: number, month: number, day: number): IsoDay => `${year}-${pad(month)}-${pad(day)}`;

function validDay(year: number, month: number, day: number, minYear = 1990, maxYear = 2100): IsoDay | null {
  if (!Number.isInteger(year) || year < minYear || year > maxYear || month < 1 || month > 12 || day < 1) return null;
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? isoOf(year, month, day) : null;
}

function splitDay(day: IsoDay): { year: number; month: number; date: number } {
  const [year, month, date] = day.split("-").map(Number);
  return { year, month, date };
}

function localDay(ms: number): IsoDay {
  const date = new Date(ms);
  return isoOf(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

function previousDay(day: IsoDay): IsoDay {
  const { year, month, date } = splitDay(day);
  return localDay(new Date(year, month - 1, date - 1, 12).getTime());
}

function dayDistance(a: IsoDay, b: IsoDay): number {
  const at = (day: IsoDay) => { const { year, month, date } = splitDay(day); return Date.UTC(year, month - 1, date); };
  return Math.round((at(a) - at(b)) / 86_400_000);
}

function seasonIndex(month: number): number {
  return month === 12 || month <= 2 ? 0 : month <= 5 ? 1 : month <= 8 ? 2 : 3;
}

// ---------------------------------------------------------------------------
// Date scritte (testi e nomi di cartella)
// ---------------------------------------------------------------------------

export interface DateMention {
  start: number;
  end: number;
  raw: string;
  kind: "day" | "monthYear" | "season" | "year";
  day?: IsoDay;
  year: number;
  month?: number;
  season?: string;
}

type Shape =
  | { kind: "long"; weekday: string | null; month: string; abbreviated: boolean; ordinal: boolean }
  | { kind: "iso"; separator: string }
  | { kind: "dmy"; separator: string; padDay: boolean; padMonth: boolean }
  | { kind: "compact" }
  | { kind: "season"; word: string }
  | { kind: "monthYear"; word: string }
  | { kind: "year" };

interface Found extends DateMention { shape: Shape }

const B = "(?<![\\p{L}\\p{N}])";
const E = "(?![\\p{L}\\p{N}])";
const MONTH_WORD = `(${MONTHS.join("|")}|(?:${MONTH_ABBR.join("|")})\\.?)`;
const WEEKDAY_WORD = "(luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica)";

const PATTERNS: Array<{ re: RegExp; read: (m: RegExpExecArray) => { day?: IsoDay | null; kind: DateMention["kind"]; year: number; month?: number; season?: string; shape: Shape } | null }> = [
  {
    re: new RegExp(`${B}(?:${WEEKDAY_WORD},?\\s+)?(\\d{1,2})(°|º)?\\s+${MONTH_WORD}\\s+(\\d{4})${E}`, "giu"),
    read: (m) => {
      const word = m[4].toLowerCase().replace(".", "");
      const full = MONTHS.indexOf(word);
      const month = (full >= 0 ? full : MONTH_ABBR.indexOf(word)) + 1;
      const year = Number(m[5]);
      return { kind: "day", day: validDay(year, month, Number(m[2])), year, month, shape: { kind: "long", weekday: m[1] ?? null, month: m[4], abbreviated: full < 0, ordinal: Boolean(m[3]) } };
    },
  },
  {
    re: new RegExp(`${B}(\\d{4})([-/._])(\\d{1,2})\\2(\\d{1,2})${E}`, "gu"),
    read: (m) => ({ kind: "day", day: validDay(Number(m[1]), Number(m[3]), Number(m[4])), year: Number(m[1]), month: Number(m[3]), shape: { kind: "iso", separator: m[2] } }),
  },
  {
    re: new RegExp(`${B}(\\d{1,2})([-/._])(\\d{1,2})\\2(\\d{4})${E}`, "gu"),
    read: (m) => ({ kind: "day", day: validDay(Number(m[4]), Number(m[3]), Number(m[1])), year: Number(m[4]), month: Number(m[3]), shape: { kind: "dmy", separator: m[2], padDay: m[1].length === 2, padMonth: m[3].length === 2 } }),
  },
  {
    re: new RegExp(`${B}(primavera|estate|autunno|inverno)\\s+(\\d{4})${E}`, "giu"),
    read: (m) => ({ kind: "season", year: Number(m[2]), season: m[1].toLowerCase(), shape: { kind: "season", word: m[1] } }),
  },
  {
    re: new RegExp(`${B}(${MONTHS.join("|")})\\s+(\\d{4})${E}`, "giu"),
    read: (m) => ({ kind: "monthYear", year: Number(m[2]), month: MONTHS.indexOf(m[1].toLowerCase()) + 1, shape: { kind: "monthYear", word: m[1] } }),
  },
  {
    // L'anno da solo, non attaccato a punti, virgole o barre seguiti da cifre (1.000, 16.30, 12/2026 sono altro).
    re: /(?<![\p{L}\p{N}]|[\p{N}][.,/:-])(\d{4})(?![\p{L}\p{N}]|[.,/:-]\p{N})/gu,
    read: (m) => ({ kind: "year", year: Number(m[1]), shape: { kind: "year" } }),
  },
];

function scan(text: string, patterns: typeof PATTERNS): Found[] {
  const found: Found[] = [];
  const taken: Array<[number, number]> = [];
  const overlaps = (start: number, end: number) => taken.some(([a, b]) => start < b && end > a);
  for (const { re, read } of patterns) {
    re.lastIndex = 0;
    for (let m = re.exec(text); m; m = re.exec(text)) {
      const start = m.index;
      const end = start + m[0].length;
      if (overlaps(start, end)) continue;
      const parsed = read(m);
      if (!parsed || parsed.year < 1900 || parsed.year > 2100) { taken.push([start, end]); continue; }
      taken.push([start, end]);
      if (parsed.kind === "day" && !parsed.day) continue; // «31.02.2026»: sembra una data ma non esiste.
      found.push({ start, end, raw: m[0], kind: parsed.kind, year: parsed.year, shape: parsed.shape, ...(parsed.day ? { day: parsed.day } : {}), ...(parsed.month && parsed.kind !== "day" ? { month: parsed.month } : {}), ...(parsed.season ? { season: parsed.season } : {}) });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

/** Date scritte in un testo: giorno completo, mese e anno, stagione e anno, anno da solo. Gli orari («16.30») non sono date. */
export function findDates(text: string): DateMention[] {
  return scan(text, PATTERNS).map(({ shape: _shape, ...mention }) => mention);
}

/** Maiuscole come nella parola originale: TUTTO MAIUSCOLO, Iniziale maiuscola o minuscolo. */
function caseLike(model: string, word: string): string {
  const letters = model.replace(/[^\p{L}]/gu, "");
  if (letters.length > 1 && letters === letters.toUpperCase()) return word.toUpperCase();
  if (letters && letters[0] === letters[0].toUpperCase()) return word[0].toUpperCase() + word.slice(1);
  return word;
}

function rewrite(found: Found, day: IsoDay): string {
  const { year, month, date } = splitDay(day);
  const shape = found.shape;
  switch (shape.kind) {
    case "long": {
      const monthWord = shape.abbreviated ? MONTH_ABBR[month - 1] + (shape.month.endsWith(".") ? "." : "") : MONTHS[month - 1];
      const weekday = shape.weekday ? `${caseLike(shape.weekday, WEEKDAYS[new Date(year, month - 1, date).getDay()])}${found.raw.includes(",") ? "," : ""} ` : "";
      return `${weekday}${date}${shape.ordinal && date === 1 ? "°" : ""} ${caseLike(shape.month, monthWord)} ${year}`;
    }
    case "iso": return [year, pad(month), pad(date)].join(shape.separator);
    case "dmy": return [shape.padDay ? pad(date) : String(date), shape.padMonth ? pad(month) : String(month), String(year)].join(shape.separator);
    case "compact": return `${year}${pad(month)}${pad(date)}`;
    case "season": return `${caseLike(shape.word, SEASONS[seasonIndex(month)])} ${year}`;
    case "monthYear": return `${caseLike(shape.word, MONTHS[month - 1])} ${year}`;
    case "year": return String(year);
  }
}

/** Riscrive ogni data del testo con il giorno indicato, nello stesso formato (giorno della settimana e maiuscole compresi). */
export function fillEventDate(text: string, day: IsoDay): string {
  let out = "";
  let cursor = 0;
  for (const found of scan(text, PATTERNS)) {
    out += text.slice(cursor, found.start) + rewrite(found, day);
    cursor = found.end;
  }
  return out + text.slice(cursor);
}

/** La data scritta è compatibile con il giorno dell'evento (per la sua precisione: giorno, mese, stagione o anno). */
export function mentionMatches(mention: DateMention, day: IsoDay): boolean {
  const { year, month } = splitDay(day);
  if (mention.year !== year) return false;
  if (mention.kind === "day") return mention.day === day;
  if (mention.kind === "monthYear") return mention.month === month;
  if (mention.kind === "season") return mention.season === SEASONS[seasonIndex(month)];
  return true;
}

/** «sabato 26 settembre 2026». */
export function formatEventDay(day: IsoDay): string {
  const { year, month, date } = splitDay(day);
  return `${WEEKDAYS[new Date(year, month - 1, date).getDay()]} ${date} ${MONTHS[month - 1]} ${year}`;
}

const FOLDER_PATTERNS: typeof PATTERNS = [
  PATTERNS[0],
  PATTERNS[1],
  PATTERNS[2],
  {
    re: new RegExp(`${B}(\\d{4})(\\d{2})(\\d{2})${E}`, "gu"),
    read: (m) => ({ kind: "day", day: validDay(Number(m[1]), Number(m[2]), Number(m[3])), year: Number(m[1]), month: Number(m[2]), shape: { kind: "compact" } }),
  },
];

/** Data nel nome della cartella del lavoro (ultimi tre livelli, dal più vicino alle foto). */
export function folderDay(path: string): IsoDay | null {
  const levels = path.split(/[\\/]+/).filter(Boolean).slice(-3).reverse();
  for (const level of levels) {
    // Nei nomi di cartella «_» separa le parole: «20260926_Elena».
    const found = scan(level.replace(/_(?=\D)|(?<=\D)_/g, " "), FOLDER_PATTERNS).find((entry) => entry.day && entry.year >= 1990);
    if (found?.day) return found.day;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Indizi dalle foto
// ---------------------------------------------------------------------------

interface Dated { asset: AlbumAssetV2; ms: number }

function groupByWorkday(dated: Dated[]): Map<IsoDay, Dated[]> {
  const daytime = new Set(dated.filter(({ ms }) => new Date(ms).getHours() >= NIGHT_END_HOUR).map(({ ms }) => localDay(ms)));
  const groups = new Map<IsoDay, Dated[]>();
  for (const entry of dated) {
    let day = localDay(entry.ms);
    if (new Date(entry.ms).getHours() < NIGHT_END_HOUR && daytime.has(previousDay(day))) day = previousDay(day);
    groups.set(day, [...(groups.get(day) ?? []), entry]);
  }
  return groups;
}

function samples(entries: Dated[]): string[] {
  if (entries.length <= 3) return entries.map(({ asset }) => asset.id);
  return [0, Math.floor(entries.length / 2), entries.length - 1].map((index) => entries[index].asset.id);
}

/** Giorni candidati per la data dell'evento, dal più fotografato; la cartella sceglie fra loro quando concorda con uno. */
export function eventDateClues(project: Pick<Project, "assets" | "sourceFolderPath">): EventDateClues {
  const exif = project.assets.flatMap((asset) => (typeof asset.captureTimeMs === "number" && Number.isFinite(asset.captureTimeMs) ? [{ asset, ms: asset.captureTimeMs }] : []));
  const fromFiles = exif.length === 0;
  const dated = (fromFiles ? project.assets.flatMap((asset) => (typeof asset.createdAt === "number" && Number.isFinite(asset.createdAt) && asset.createdAt > 0 ? [{ asset, ms: asset.createdAt }] : [])) : exif)
    .sort((a, b) => a.ms - b.ms);
  const groups = groupByWorkday(dated);
  const folder = folderDay(project.sourceFolderPath ?? "");

  const candidates: DayCandidate[] = [...groups.entries()]
    .filter(([, entries]) => entries.length >= MIN_PHOTOS || entries.length >= dated.length * MIN_SHARE)
    .map(([day, entries]) => ({
      day,
      photos: entries.length,
      firstMs: entries[0].ms,
      lastMs: entries[entries.length - 1].ms,
      cameras: [...new Set(entries.flatMap(({ asset }) => (asset.cameraModel ? [asset.cameraModel] : [])))],
      sampleAssetIds: samples(entries),
      fromFolder: day === folder,
      fromFiles,
    }))
    .sort((a, b) => b.photos - a.photos || a.day.localeCompare(b.day));

  const main = candidates[0];
  if (main && main.cameras.length > 0) {
    for (const candidate of candidates.slice(1)) {
      const days = dayDistance(candidate.day, main.day);
      const onMain = new Set(main.cameras);
      if (Math.abs(days) === 1 && candidate.cameras.length === 1 && !onMain.has(candidate.cameras[0])) {
        candidate.clockShift = { camera: candidate.cameras[0], days };
      }
    }
  }
  if (folder && !candidates.some((candidate) => candidate.day === folder)) {
    candidates.push({ day: folder, photos: 0, firstMs: null, lastMs: null, cameras: [], sampleAssetIds: [], fromFolder: true, fromFiles: false });
  }
  const withPhotos = candidates.filter((candidate) => candidate.photos > 0);
  const suggested = withPhotos.some((candidate) => candidate.day === folder) ? folder : withPhotos[0]?.day ?? folder ?? null;
  return { candidates, suggested, folderDay: folder, clear: withPhotos.length === 1 && (folder === null || folder === withPhotos[0].day) };
}

// ---------------------------------------------------------------------------
// Controllo dei testi dell'album
// ---------------------------------------------------------------------------

export interface DateMismatch {
  /** «idTesto|data scritta»: identifica l'avviso per «Va bene così». */
  key: string;
  spreadId: string;
  spreadIndex: number;
  overlayId: string;
  raw: string;
  replacement: string;
}

/** Date dei testi che non corrispondono alla data dell'evento (vuoto se la data non è scelta). */
export function textDateMismatches(project: Project): DateMismatch[] {
  const day = project.eventDate;
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return [];
  const { year } = splitDay(day);
  const ignored = new Set(project.eventDateIgnored ?? []);
  const out: DateMismatch[] = [];
  project.spreads.forEach((spread, spreadIndex) => {
    for (const overlay of spread.overlays ?? []) {
      if (overlay.kind !== "text") continue;
      for (const found of scan(overlay.text, PATTERNS)) {
        if (Math.abs(found.year - year) > TEXT_YEAR_WINDOW || mentionMatches(found, day)) continue;
        const key = `${overlay.id}|${found.raw}`;
        if (ignored.has(key)) continue;
        out.push({ key, spreadId: spread.id, spreadIndex, overlayId: overlay.id, raw: found.raw, replacement: rewrite(found, day) });
      }
    }
  });
  return out;
}

/** Sostituisce nel testo la data segnalata con quella dell'evento. */
export function fixTextDate(project: Project, mismatch: Pick<DateMismatch, "spreadId" | "overlayId" | "raw" | "replacement">): Project {
  return {
    ...project,
    spreads: project.spreads.map((spread) => spread.id !== mismatch.spreadId ? spread : {
      ...spread,
      overlays: (spread.overlays ?? []).map((overlay) => overlay.kind === "text" && overlay.id === mismatch.overlayId && overlay.text.includes(mismatch.raw)
        ? { ...overlay, text: overlay.text.replace(mismatch.raw, mismatch.replacement) }
        : overlay),
    }),
  };
}

/** «Va bene così»: quell'avviso non torna più. */
export function ignoreDateMismatch(project: Project, key: string): Project {
  const current = project.eventDateIgnored ?? [];
  return current.includes(key) ? project : { ...project, eventDateIgnored: [...current, key] };
}

/** Il template (o lo stile) contiene una data d'esempio da sostituire con quella dell'evento. */
export function templateHasDate(presetId: string): boolean {
  const preset = textPreset(presetId);
  return (preset.stack?.map((part) => part.text) ?? [preset.sample]).some((text) => findDates(text).length > 0);
}

/** Imposta (o toglie, con null) la data dell'evento. */
export function setEventDate(project: Project, day: IsoDay | null): Project {
  if (day === null) {
    const { eventDate: _drop, ...rest } = project;
    return rest;
  }
  const { year, month, date } = splitDay(day);
  return validDay(year, month, date, 1900, 2100) === day ? { ...project, eventDate: day } : project;
}
