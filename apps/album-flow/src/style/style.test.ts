import { test } from "node:test";
import assert from "node:assert/strict";
import { sanitizeStyle } from "./sanitize";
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
