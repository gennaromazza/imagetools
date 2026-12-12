import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sanitizeStyle } from "./sanitize";
import { BASE_STYLE } from "./base";
import { migrateLegacyNotes, styleGuideText } from "./guide";
import { STYLE_STORAGE_KEY, activeStyle, ensurePersonalStyle, makeDefaultStyle, withRuleAdded, withRuleRemoved, exportStyleText, importStyleText, loadStyles, removeStyle, saveStyles, styleOfProject, upsertStyle } from "./store";
import { makeProject } from "../model/fixtures";
import { parseAlbumProject, serializeAlbumProject } from "../model/portability";
import { STYLE_FORMAT, STYLE_VERSION, type AlbumStyle } from "./types";

/** Uno Stile piccolo ma completo, valido. */
export function sampleStyle(overrides: Partial<AlbumStyle> = {}): AlbumStyle {
  return {
    format: STYLE_FORMAT,
    version: STYLE_VERSION,
    id: "prova",
    name: "Stile di prova",
    event: "matrimonio",
    updatedAt: "2026-11-30T10:00:00.000Z",
    sheet: { widthCm: 40, heightCm: 30 },
    size: { spreads: { min: 40, target: 45, max: 55 }, photosPerSpread: { min: 4, target: 4.5, max: 5 }, selectionShare: { min: 0.4, max: 0.5 } },
    rhythm: { photosPerSpread: [5, 2, 6], lightMaxPhotos: 2, lightInARow: 1 },
    chapters: [
      { id: "casa-sposo", title: "Casa sposo", moments: ["PSO"], spreads: { min: 8, max: 9 } },
      { id: "chiesa", title: "Chiesa", moments: ["CER"], spreads: { min: 10, max: 11 }, photosPerSpread: 6 },
    ],
    scenes: { pauseSeconds: 120, basePhotos: 4, photosPerMinute: 0.7, maxGrowth: 0.5 },
    similar: { neverApart: true, coupleVariants: 2 },
    pages: { singlePhoto: "fill", multiPhoto: "fit", fullSheetShare: { min: 0.1, max: 0.2 }, fullSheetPhotos: { min: 2, max: 12 }, marginCm: 0, gapCm: 0.2, maxSingleVertical: 2, mono: "delivered-only", preferredShapes: ["R(o,o)"] },
    scoring: { minStrength: 3, roleBonus: { ballo: 0.6 } },
    fixedSheets: [{ id: "firme", title: "Firme e gruppi all'altare", chapter: "chiesa", anchor: { after: "rito" }, left: { roles: ["firme"], max: 6 }, right: { roles: ["gruppi-altare"], max: 4 } }],
    vocabulary: { moments: [{ code: "PSO", label: "preparazione sposo" }, { code: "CER", label: "cerimonia" }], kinds: [{ code: "R", label: "ritratto" }], roles: [{ code: "firme", label: "firme" }, { code: "gruppi-altare", label: "gruppi all'altare" }, { code: "rito", label: "rito" }] },
    rules: [{ id: "r1", text: "Gli sposi mai più piccoli dei parenti.", source: "told", date: "2026-11-27" }],
    ...overrides,
  };
}

test("stile: uno Stile valido passa uguale e senza avvisi", () => {
  const style = sampleStyle();
  const result = sanitizeStyle(JSON.parse(JSON.stringify(style)));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.warnings, []);
  assert.deepEqual(result.style, style);
});

test("stile: un file che non è uno Stile viene rifiutato con un messaggio chiaro", () => {
  for (const raw of [null, 42, "testo", [], { format: "filex-album-project" }, { ...sampleStyle(), format: "altro" }]) {
    const result = sanitizeStyle(raw);
    assert.equal(result.ok, false, JSON.stringify(raw));
    if (!result.ok) assert.match(result.error, /non è uno Stile di Album Flow/);
  }
});

test("stile: una versione futura viene rifiutata", () => {
  const result = sanitizeStyle({ ...sampleStyle(), version: STYLE_VERSION + 1 });
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /più recente/);
});

test("stile: i numeri fuori misura tornano nei limiti, con un avviso per ognuno", () => {
  const raw = sampleStyle();
  raw.size.spreads = { min: -3, max: 55 };
  raw.chapters[0].spreads = { min: 9, max: 8 };
  raw.pages.gapCm = 50;
  raw.pages.marginCm = -1;
  const result = sanitizeStyle(raw);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.ok(result.style.size.spreads.min >= 1);
  assert.ok(result.style.chapters[0].spreads.min <= result.style.chapters[0].spreads.max);
  assert.ok(result.style.pages.gapCm <= 3);
  assert.equal(result.style.pages.marginCm, 0);
  assert.equal(result.warnings.length, 4, result.warnings.join(" | "));
});

test("stile: un foglio fisso di un capitolo che non c'è viene tolto, con avviso", () => {
  const raw = sampleStyle();
  raw.fixedSheets.push({ id: "torta", title: "Torta degli sposi", chapter: "ristorante", anchor: { at: "end" }, group: { roles: ["torta"], max: 6 } });
  const result = sanitizeStyle(raw);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.style.fixedSheets.map((sheet) => sheet.id), ["firme"]);
  assert.ok(result.warnings.some((warning) => warning.includes("Torta degli sposi")));
});

test("stile: campi sconosciuti ignorati, regole vuote tolte, valori mancanti presi dai predefiniti", () => {
  const raw = { ...sampleStyle(), segreto: "x", rules: [{ id: "a", text: "  ", source: "told", date: "2026-11-30" }, { id: "b", text: "Una pagina sola di dettagli.", source: "told", date: "2026-11-30" }] } as Record<string, unknown>;
  delete (raw.pages as Record<string, unknown>).preferredShapes;
  const result = sanitizeStyle(raw);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal("segreto" in result.style, false);
  assert.deepEqual(result.style.rules.map((rule) => rule.id), ["b"]);
  assert.deepEqual(result.style.pages.preferredShapes, []);
});

// ---------------------------------------------------------------------------
// Archivio degli Stili e Stile del progetto
// ---------------------------------------------------------------------------

class MemoryStorage {
  readonly data = new Map<string, string>();
  getItem(key: string): string | null { return this.data.get(key) ?? null; }
  setItem(key: string, value: string): void { this.data.set(key, value); }
  removeItem(key: string): void { this.data.delete(key); }
}
const setStorage = (value: unknown) => { (globalThis as unknown as { localStorage: unknown }).localStorage = value; };

test("archivio: salva e ricarica gli Stili", () => {
  setStorage(new MemoryStorage());
  const list = upsertStyle([], sampleStyle());
  assert.equal(saveStyles(list), true);
  assert.deepEqual(loadStyles(), list);
  assert.deepEqual(removeStyle(list, "prova"), []);
});

test("archivio: senza localStorage o con archivio rovinato si lavora lo stesso", () => {
  setStorage({ getItem: () => { throw new Error("bloccato"); }, setItem: () => { throw new Error("pieno"); } });
  assert.deepEqual(loadStyles(), []);
  assert.equal(saveStyles([sampleStyle()]), false);
  const broken = new MemoryStorage();
  broken.setItem(STYLE_STORAGE_KEY, "{non è json");
  setStorage(broken);
  assert.deepEqual(loadStyles(), []);
  broken.setItem(STYLE_STORAGE_KEY, JSON.stringify([sampleStyle(), { format: "altro" }]));
  assert.deepEqual(loadStyles().map((style) => style.id), ["prova"]);
});

test("archivio: lo Stile del progetto, con ripiego se manca", () => {
  const fallback = sampleStyle({ id: "base", name: "Base" });
  const mine = sampleStyle({ id: "mio", name: "Il mio stile" });
  assert.deepEqual(styleOfProject(makeProject(1, { styleId: "mio" }), [mine], fallback), { style: mine, fallback: false });
  assert.deepEqual(styleOfProject(makeProject(1, { styleId: "di-un-altro-pc" }), [mine], fallback), { style: fallback, fallback: true });
  assert.deepEqual(styleOfProject(makeProject(1), [mine], fallback), { style: fallback, fallback: true });
});

test("archivio: importare uno Stile con lo stesso id non sovrascrive senza replace", () => {
  const mine = sampleStyle({ id: "mio", name: "Il mio stile" });
  const other = sampleStyle({ id: "mio", name: "Il mio stile", rules: [] });
  const copy = importStyleText(exportStyleText(other), [mine]);
  assert.ok(!("error" in copy));
  if ("error" in copy) return;
  assert.equal(copy.list.length, 2);
  assert.notEqual(copy.style.id, "mio");
  assert.equal(copy.style.name, "Il mio stile (copia)");
  assert.deepEqual(copy.list[0], mine);
  const replaced = importStyleText(exportStyleText(other), [mine], true);
  assert.ok(!("error" in replaced));
  if ("error" in replaced) return;
  assert.deepEqual(replaced.list.map((style) => style.rules.length), [0]);
  const same = importStyleText(exportStyleText(mine), [mine]);
  assert.ok(!("error" in same) && same.list.length === 1, "lo stesso Stile reimportato non crea copie");
});

test("archivio: un file rovinato non entra nell'archivio", () => {
  const mine = sampleStyle({ id: "mio" });
  for (const text of ["", "{rotto", JSON.stringify({ format: "filex-album-project" })]) {
    const result = importStyleText(text, [mine]);
    assert.ok("error" in result, text);
  }
});

test("progetto: lo Stile scelto resta nel file del progetto", () => {
  const project = makeProject(2, { styleId: "mio" });
  assert.equal(parseAlbumProject(serializeAlbumProject(project)).styleId, "mio");
  assert.equal(parseAlbumProject(serializeAlbumProject(makeProject(2))).styleId, undefined);
});

test("progetto: uno styleId che non è testo rende il file non valido", () => {
  const text = serializeAlbumProject(makeProject(2)).replace('"schemaVersion"', '"styleId": 42, "schemaVersion"');
  assert.throws(() => parseAlbumProject(text), /styleId/);
});

// ---------------------------------------------------------------------------
// Stile di base e Stile di Gennaro
// ---------------------------------------------------------------------------

const GENNARO_FILE = new URL("../../../../tools/album-ai/stile/gennaro.filex-stile.json", import.meta.url);
const gennaroText = () => readFileSync(GENNARO_FILE, "utf8");

function assertCoherent(style: AlbumStyle, label: string) {
  const chapterIds = new Set(style.chapters.map((chapter) => chapter.id));
  const roles = new Set(style.vocabulary.roles.map((term) => term.code));
  const moments = new Set(style.vocabulary.moments.map((term) => term.code));
  for (const chapter of style.chapters) for (const moment of chapter.moments) assert.ok(moments.has(moment), `${label}: momento ${moment} non nel vocabolario`);
  for (const sheet of style.fixedSheets) {
    assert.ok(chapterIds.has(sheet.chapter), `${label}: ${sheet.title}`);
    for (const side of [sheet.left, sheet.right, sheet.group]) for (const role of side?.roles ?? []) assert.ok(roles.has(role), `${label}: ruolo «${role}» di «${sheet.title}» non nel vocabolario`);
    if ("before" in sheet.anchor) assert.ok(roles.has(sheet.anchor.before), `${label}: ancora ${sheet.anchor.before}`);
    if ("after" in sheet.anchor) assert.ok(roles.has(sheet.anchor.after), `${label}: ancora ${sheet.anchor.after}`);
  }
}

test("stili inclusi: lo Stile di base è valido e coerente", () => {
  const result = sanitizeStyle(JSON.parse(JSON.stringify(BASE_STYLE)));
  assert.ok(result.ok);
  if (!result.ok) return;
  assert.deepEqual(result.warnings, []);
  assert.deepEqual(result.style, BASE_STYLE);
  assertCoherent(BASE_STYLE, "base");
  assert.equal(BASE_STYLE.rules.every((rule) => rule.source === "base"), true);
});

test("stili inclusi: lo Stile di Gennaro è valido, coerente e con i fogli fissi della chiesa", () => {
  const result = sanitizeStyle(JSON.parse(gennaroText()));
  assert.ok(result.ok);
  if (!result.ok) return;
  assert.deepEqual(result.warnings, []);
  const style = result.style;
  assertCoherent(style, "gennaro");
  const firme = style.fixedSheets.find((sheet) => sheet.left?.roles.includes("firme"));
  assert.ok(firme, "foglio delle firme");
  assert.deepEqual(firme?.right?.roles, ["gruppi-altare", "gruppo-posa"]);
  assert.ok(style.fixedSheets.some((sheet) => sheet.chapter === "chiesa" && sheet.right?.roles.includes("chiesa-intera")));
  assert.equal(style.fixedSheets.filter((sheet) => sheet.chapter === "chiesa").length, 6);
  assert.equal(style.pages.singlePhoto, "fill");
  assert.equal(style.pages.gapCm, 0.2);
  assert.deepEqual(style.chapters.map((chapter) => chapter.title), ["Apertura", "Casa sposo", "Casa sposa", "Chiesa", "Esterni", "Ristorante"]);
});

test("stili inclusi: nel file di Gennaro nessun nome di cliente", () => {
  assert.doesNotMatch(gennaroText(), /Gaetano|Adelaide|Nicola|Carla|Giusy|E:\\/);
});

// ---------------------------------------------------------------------------
// Guida per l'AI e migrazione delle vecchie note
// ---------------------------------------------------------------------------

const gennaroStyle = (): AlbumStyle => { const result = sanitizeStyle(JSON.parse(gennaroText())); assert.ok(result.ok); return (result as { style: AlbumStyle }).style; };

test("guida: contiene capitoli, fogli fissi, abitudini di pagina e regole del fotografo", () => {
  const style = gennaroStyle();
  const guide = styleGuideText(style);
  assert.match(guide, /Gennaro — Matrimonio/);
  assert.match(guide, /Chiesa/);
  assert.match(guide, /[Ff]irme/);
  assert.match(guide, /foto sola.*riempi/i);
  for (const rule of style.rules.filter((entry) => entry.source === "told")) assert.ok(guide.includes(rule.text), rule.id);
  for (const sheet of style.fixedSheets) assert.ok(guide.includes(sheet.title), sheet.title);
  for (const role of style.vocabulary.roles) assert.ok(guide.includes(role.code), role.code);
});

test("guida: resta corta (costa token a ogni sessione)", () => {
  assert.ok(styleGuideText(gennaroStyle()).length < 7000, `${styleGuideText(gennaroStyle()).length} caratteri`);
  assert.ok(styleGuideText(BASE_STYLE).length < 7000);
});

test("stile personale: al primo avvio si crea «Il mio stile» dallo Stile di base, una volta sola", () => {
  const first = ensurePersonalStyle([]);
  assert.equal(first.length, 1);
  assert.equal(first[0].name, "Il mio stile");
  assert.notEqual(first[0].id, BASE_STYLE.id);
  assert.deepEqual(first[0].fixedSheets, BASE_STYLE.fixedSheets);
  assert.deepEqual(ensurePersonalStyle(first), first);
});

test("migrazione: le vecchie note diventano una regola, una volta sola", () => {
  const list = [sampleStyle({ id: "mio", rules: [] })];
  const once = migrateLegacyNotes("  Niente bianco e nero.  ", list, "mio");
  assert.equal(once.migrated, true);
  assert.deepEqual(once.list[0].rules.map((rule) => [rule.text, rule.source, rule.from]), [["Niente bianco e nero.", "told", "note di Connetti AI"]]);
  const twice = migrateLegacyNotes("Niente bianco e nero.", once.list, "mio");
  assert.equal(twice.migrated, false);
  assert.equal(twice.list[0].rules.length, 1);
  assert.equal(migrateLegacyNotes("   ", list, "mio").migrated, false);
  assert.equal(migrateLegacyNotes("nota", list, "che-non-esiste").migrated, false);
});

test("stile attivo: senza progetto o senza scelta vale lo Stile personale", () => {
  const mine = sampleStyle({ id: "mio", name: "Il mio stile" });
  const other = sampleStyle({ id: "altro", name: "Altro" });
  assert.deepEqual(activeStyle(null, [mine, other]), { style: mine, fallback: false });
  assert.equal(activeStyle(makeProject(1), [mine, other]).style.id, "mio");
  assert.deepEqual(activeStyle(makeProject(1, { styleId: "altro" }), [mine, other]), { style: other, fallback: false });
  assert.equal(activeStyle(null, []).style.name, "Il mio stile");
});

test("regole: aggiungere e togliere aggiornano lo Stile senza toccare l'originale", () => {
  const style = sampleStyle({ rules: [] });
  const added = withRuleAdded(style, "  Il brindisi con i sorrisi più belli.  ");
  assert.equal(style.rules.length, 0);
  assert.equal(added.rules.length, 1);
  assert.equal(added.rules[0].text, "Il brindisi con i sorrisi più belli.");
  assert.equal(added.rules[0].source, "told");
  assert.match(added.rules[0].date, /^\d{4}-\d{2}-\d{2}$/);
  assert.notEqual(added.updatedAt, style.updatedAt);
  assert.equal(withRuleAdded(added, "   "), added, "testo vuoto: nessun cambiamento");
  assert.equal(withRuleAdded(added, "Il brindisi con i sorrisi più belli."), added, "regola già presente");
  assert.equal(withRuleRemoved(added, added.rules[0].id).rules.length, 0);
  assert.equal(withRuleRemoved(added, "non-esiste"), added);
});

test("stile predefinito: lo Stile scelto passa in cima all'archivio", () => {
  const list = [sampleStyle({ id: "a" }), sampleStyle({ id: "b" }), sampleStyle({ id: "c" })];
  assert.deepEqual(makeDefaultStyle(list, "c").map((style) => style.id), ["c", "a", "b"]);
  assert.deepEqual(makeDefaultStyle(list, "zzz").map((style) => style.id), ["a", "b", "c"]);
});

test("stile: un file enorme viene ridotto (la guida va all'AI a ogni sessione)", () => {
  const long = "parola ".repeat(400);
  const raw = sampleStyle({
    name: "N".repeat(500),
    rules: Array.from({ length: 300 }, (_, index) => ({ id: `r${index}`, text: `${index} ${long}`, source: "told" as const, date: "2026-11-30" })),
    chapters: Array.from({ length: 80 }, (_, index) => ({ id: `c${index}`, title: `Capitolo ${index}`, moments: ["PSO"], spreads: { min: 1, max: 2 }, note: long })),
  });
  raw.fixedSheets = Array.from({ length: 200 }, (_, index) => ({ id: `f${index}`, title: `Foglio ${index}`, chapter: "c0", anchor: { at: "start" as const }, group: { roles: Array.from({ length: 100 }, (__, r) => `ruolo${r}`), max: 4, words: Array.from({ length: 100 }, (__, w) => `w${w}`) } }));
  raw.vocabulary.roles = Array.from({ length: 500 }, (_, index) => ({ code: `ruolo${index}`, label: long }));
  const result = sanitizeStyle(raw);
  assert.ok(result.ok);
  if (!result.ok) return;
  const style = result.style;
  assert.ok(style.name.length <= 80);
  assert.ok(style.rules.length <= 40 && style.rules.every((rule) => rule.text.length <= 400));
  assert.match(styleGuideText(style), /omesso/);
  assert.ok(style.chapters.length <= 20 && style.chapters.every((chapter) => (chapter.note ?? "").length <= 200));
  assert.ok(style.fixedSheets.length <= 40);
  assert.ok(style.fixedSheets.every((sheet) => (sheet.group?.roles.length ?? 0) <= 20 && (sheet.group?.words?.length ?? 0) <= 20));
  assert.ok(style.vocabulary.roles.length <= 60 && style.vocabulary.roles.every((term) => term.label.length <= 80));
  assert.ok(result.warnings.some((warning) => /regole/i.test(warning)));
  assert.ok(styleGuideText(style).length <= 12100, `${styleGuideText(style).length} caratteri`);
});
