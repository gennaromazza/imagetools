import { test } from "node:test";
import assert from "node:assert/strict";
import type { AlbumAssetV2 } from "@photo-tools/shared-types";
import { addTextOverlay, addTextStack } from "./design";
import { parseAlbumProject, serializeAlbumProject } from "./portability";
import { preflightReport } from "./preflight";
import { makeAsset, makeProject } from "./fixtures";
import { createSpread, type Project } from "./project";
import {
  eventDateClues,
  fillEventDate,
  findDates,
  fixTextDate,
  folderDay,
  formatEventDay,
  ignoreDateMismatch,
  setEventDate,
  templateHasDate,
  textDateMismatches,
} from "./eventDate";

/** `count` foto scattate il giorno indicato a partire da `hour:minute`, una al minuto (ora locale). */
function shoot(start: [number, number, number, number, number], count: number, camera?: string, from = 0): AlbumAssetV2[] {
  const [year, month, day, hour, minute] = start;
  const base = new Date(year, month - 1, day, hour, minute).getTime();
  return Array.from({ length: count }, (_, index) => makeAsset(from + index, {
    id: `s${from + index}`,
    captureTimeMs: base + index * 60_000,
    ...(camera ? { cameraModel: camera } : {}),
  }));
}

function projectWith(assets: AlbumAssetV2[], overrides: Partial<Project> = {}): Project {
  return { ...makeProject(0), assets, ...overrides };
}

// ---------------------------------------------------------------- cartella

test("la data nel nome della cartella si legge in tutti i formati usati dai fotografi", () => {
  assert.equal(folderDay("D:\\Foto\\2026\\2026-09-26 Elena e Marco"), "2026-09-26");
  assert.equal(folderDay("D:\\Foto\\2026_09_26"), "2026-09-26");
  assert.equal(folderDay("/Users/studio/Lavori/20260926_Elena"), "2026-09-26");
  assert.equal(folderDay("C:\\Lavori\\Elena 26.09.2026"), "2026-09-26");
  assert.equal(folderDay("C:\\Lavori\\04-11-2026 Carla"), "2026-11-04");
  assert.equal(folderDay("C:\\Lavori\\04_11_2026"), "2026-11-04");
  assert.equal(folderDay("C:\\Lavori\\Matrimonio 26 settembre 2026"), "2026-09-26");
  assert.equal(folderDay("C:\\Lavori\\4 nov 2026 Carla e Nicola"), "2026-11-04");
  assert.equal(folderDay("C:\\Lavori\\2026\\Settembre\\26 settembre 2026\\JPG"), "2026-09-26", "gli ultimi tre livelli");
});

test("nella cartella non si inventano date: numeri qualsiasi, giorni inesistenti, livelli lontani", () => {
  assert.equal(folderDay("C:\\Lavori\\99999999"), null);
  assert.equal(folderDay("C:\\Lavori\\2026-02-30 Rossi"), null);
  assert.equal(folderDay("C:\\Lavori\\DSC12345678"), null);
  assert.equal(folderDay("D:\\2025-01-01\\a\\b\\c"), null);
  assert.equal(folderDay(""), null);
});

// ---------------------------------------------------------------- indizi dalle foto

test("anteprima e matrimonio: due giorni, suggerito quello con più foto, la scelta resta al fotografo", () => {
  const assets = [...shoot([2026, 9, 10, 17, 10], 38), ...shoot([2026, 9, 26, 14, 0], 412, undefined, 100)];
  const clues = eventDateClues(projectWith(assets));
  assert.deepEqual(clues.candidates.map((c) => [c.day, c.photos]), [["2026-09-26", 412], ["2026-09-10", 38]]);
  assert.equal(clues.suggested, "2026-09-26");
  assert.equal(clues.clear, false);
  assert.equal(clues.candidates[0].sampleAssetIds.length, 3);
});

test("la festa che finisce dopo mezzanotte resta un giorno solo", () => {
  const assets = [...shoot([2026, 9, 26, 14, 0], 300), ...shoot([2026, 9, 27, 0, 10], 40, undefined, 400)];
  const clues = eventDateClues(projectWith(assets));
  assert.equal(clues.candidates.length, 1);
  assert.equal(clues.candidates[0].day, "2026-09-26");
  assert.equal(clues.candidates[0].photos, 340);
  assert.equal(clues.clear, true);
  assert.equal(new Date(clues.candidates[0].lastMs!).getDate(), 27);
});

test("scatti notturni senza nulla il giorno prima restano nel loro giorno", () => {
  const clues = eventDateClues(projectWith(shoot([2026, 9, 27, 2, 0], 20)));
  assert.equal(clues.suggested, "2026-09-27");
});

test("una fotocamera con l'orologio indietro di un giorno viene riconosciuta", () => {
  const assets = [...shoot([2026, 9, 26, 14, 0], 300, "Canon EOS R5"), ...shoot([2026, 9, 25, 15, 0], 61, "X-T3", 500)];
  const clues = eventDateClues(projectWith(assets));
  assert.equal(clues.suggested, "2026-09-26");
  const shifted = clues.candidates.find((c) => c.day === "2026-09-25");
  assert.deepEqual(shifted?.clockShift, { camera: "X-T3", days: -1 });
  assert.equal(clues.candidates.find((c) => c.day === "2026-09-26")?.clockShift, undefined);
});

test("due fotocamere sullo stesso giorno adiacente non sono un orologio sfasato", () => {
  const assets = [...shoot([2026, 9, 26, 14, 0], 300, "Canon EOS R5"), ...shoot([2026, 9, 25, 15, 0], 30, "Canon EOS R5", 500)];
  assert.equal(eventDateClues(projectWith(assets)).candidates.find((c) => c.day === "2026-09-25")?.clockShift, undefined);
});

test("la cartella decide fra i giorni delle foto e compare anche se non ha foto", () => {
  const assets = [...shoot([2026, 9, 10, 17, 10], 38), ...shoot([2026, 9, 26, 14, 0], 412, undefined, 100)];
  const preview = eventDateClues(projectWith(assets, { sourceFolderPath: "D:\\Foto\\2026-09-10 prova trucco" }));
  assert.equal(preview.suggested, "2026-09-10");
  assert.equal(preview.candidates.find((c) => c.day === "2026-09-10")?.fromFolder, true);
  const other = eventDateClues(projectWith(shoot([2026, 9, 26, 14, 0], 100), { sourceFolderPath: "D:\\Foto\\2026-10-03 Rossi" }));
  assert.equal(other.suggested, "2026-09-26");
  assert.equal(other.clear, false, "cartella e foto non concordano");
  assert.deepEqual(other.candidates.map((c) => [c.day, c.photos, c.fromFolder]), [["2026-09-26", 100, false], ["2026-10-03", 0, true]]);
});

test("una foto isolata in un album grande non diventa un giorno da scegliere", () => {
  const assets = [...shoot([2026, 8, 1, 12, 0], 1), ...shoot([2026, 9, 26, 14, 0], 400, undefined, 10)];
  const clues = eventDateClues(projectWith(assets));
  assert.deepEqual(clues.candidates.map((c) => c.day), ["2026-09-26"]);
  assert.equal(clues.clear, true);
});

test("senza EXIF si usano le date dei file, segnate come indizio debole; con l'EXIF si ignorano", () => {
  const created = new Date(2026, 8, 26, 18, 0).getTime();
  const noExif = Array.from({ length: 12 }, (_, index) => makeAsset(index, { id: `f${index}`, captureTimeMs: undefined, createdAt: created + index * 1000 }));
  const weak = eventDateClues(projectWith(noExif));
  assert.equal(weak.suggested, "2026-09-26");
  assert.equal(weak.candidates[0].fromFiles, true);
  const mixed = eventDateClues(projectWith([...noExif, ...shoot([2026, 9, 20, 14, 0], 30, undefined, 50)]));
  assert.deepEqual(mixed.candidates.map((c) => c.day), ["2026-09-20"]);
  assert.equal(mixed.candidates[0].fromFiles, false);
});

test("progetto vuoto: nessun candidato e nessun suggerimento", () => {
  const clues = eventDateClues(projectWith([]));
  assert.deepEqual(clues, { candidates: [], suggested: null, folderDay: null, clear: false });
});

// ---------------------------------------------------------------- date nei testi

test("riconosce le date dei template e dei testi scritti a mano", () => {
  const kinds = (text: string) => findDates(text).map((m) => [m.raw, m.kind, m.day ?? m.season ?? m.month ?? null, m.year]);
  assert.deepEqual(kinds("26 settembre 2026"), [["26 settembre 2026", "day", "2026-09-26", 2026]]);
  assert.deepEqual(kinds("Il nostro giorno · 26.09.2026"), [["26.09.2026", "day", "2026-09-26", 2026]]);
  assert.deepEqual(kinds("26/09/2026 e 2026-09-26 e 6-9-2026"), [["26/09/2026", "day", "2026-09-26", 2026], ["2026-09-26", "day", "2026-09-26", 2026], ["6-9-2026", "day", "2026-09-06", 2026]]);
  assert.deepEqual(kinds("Matrimonio · Primavera 2026"), [["Primavera 2026", "season", "primavera", 2026]]);
  assert.deepEqual(kinds("Matrimonio 2026"), [["2026", "year", null, 2026]]);
  assert.deepEqual(kinds("Con amore · 2026"), [["2026", "year", null, 2026]]);
  assert.deepEqual(kinds("Sabato 26 settembre 2026, Roma"), [["Sabato 26 settembre 2026", "day", "2026-09-26", 2026]]);
  assert.deepEqual(kinds("settembre 2026"), [["settembre 2026", "monthYear", 9, 2026]]);
  assert.deepEqual(kinds("4 nov. 2026"), [["4 nov. 2026", "day", "2026-11-04", 2026]]);
  assert.deepEqual(kinds("1° maggio 2027"), [["1° maggio 2027", "day", "2027-05-01", 2027]]);
});

test("orari, numeri di pagina e quantità non sono date", () => {
  for (const text of ["Ore 16.30 · Villa Adriana", "— 12 —", "Villa Adriana, ore 17.10", "120 foto", "16.30 · La cerimonia\n17.30 · L'aperitivo", "1.000 invitati", "31.02.2026", "DSC12345.jpg", "Tavolo 2026B"]) {
    assert.deepEqual(findDates(text), [], text);
  }
});

test("la data dell'evento si scrive nel formato del testo, senza toccare il resto", () => {
  const day = "2027-05-02";
  assert.equal(fillEventDate("26 settembre 2026", day), "2 maggio 2027");
  assert.equal(fillEventDate("Il nostro giorno · 26.09.2026", day), "Il nostro giorno · 02.05.2027");
  assert.equal(fillEventDate("26/09/2026", day), "02/05/2027");
  assert.equal(fillEventDate("6/9/2026", day), "2/5/2027");
  assert.equal(fillEventDate("2026-09-26", day), "2027-05-02");
  assert.equal(fillEventDate("Matrimonio · Primavera 2026", "2027-01-10"), "Matrimonio · Inverno 2027");
  assert.equal(fillEventDate("MATRIMONIO · AUTUNNO 2026", day), "MATRIMONIO · PRIMAVERA 2027");
  assert.equal(fillEventDate("Sabato 26 settembre 2026", day), "Domenica 2 maggio 2027");
  assert.equal(fillEventDate("Matrimonio 2026", day), "Matrimonio 2027");
  assert.equal(fillEventDate("26.09.2026 · ore 16.30", day), "02.05.2027 · ore 16.30");
  assert.equal(fillEventDate("26 set 2026", day), "2 mag 2027");
  assert.equal(fillEventDate("Settembre 2026", day), "Maggio 2027");
  assert.equal(fillEventDate("Elena & Marco", day), "Elena & Marco");
});

test("formatEventDay scrive il giorno per esteso in italiano", () => {
  assert.equal(formatEventDay("2026-09-26"), "sabato 26 settembre 2026");
});

// ---------------------------------------------------------------- controllo dei testi

function withTexts(texts: string[], overrides: Partial<Project> = {}): { project: Project; ids: string[]; spreadId: string } {
  let project = makeProject(2, overrides);
  const spread = createSpread(project);
  project = { ...project, spreads: [spread] };
  const ids: string[] = [];
  for (const text of texts) {
    const made = addTextOverlay(project, spread.id, { text });
    project = made.project;
    ids.push(made.overlayId!);
  }
  return { project, ids, spreadId: spread.id };
}

test("segnala le date dei testi diverse da quella dell'evento, con la correzione nel loro formato", () => {
  const { project, ids } = withTexts(["26 settembre 2025", "Primavera 2026", "Matrimonio 2026", "26.09.2026", "Mamma e papà, 12 giugno 1985"], { eventDate: "2026-09-26" });
  const found = textDateMismatches(project);
  assert.deepEqual(found.map((m) => [m.overlayId, m.raw, m.replacement, m.spreadIndex]), [
    [ids[0], "26 settembre 2025", "26 settembre 2026", 0],
    [ids[1], "Primavera 2026", "Autunno 2026", 0],
  ]);
});

test("senza data dell'evento nessun avviso; «Va bene così» lo spegne per quel testo", () => {
  assert.deepEqual(textDateMismatches(withTexts(["26 settembre 2025"]).project), []);
  const { project } = withTexts(["26 settembre 2025", "Primavera 2026"], { eventDate: "2026-09-26" });
  const [first] = textDateMismatches(project);
  const quiet = ignoreDateMismatch(project, first.key);
  assert.deepEqual(textDateMismatches(quiet).map((m) => m.raw), ["Primavera 2026"]);
  assert.deepEqual(ignoreDateMismatch(quiet, first.key).eventDateIgnored, [first.key], "nessun doppione");
});

test("«Correggi» cambia solo la data nel testo giusto", () => {
  const { project, ids, spreadId } = withTexts(["Elena & Marco · 26 settembre 2025 · ore 16.30", "26 settembre 2025"], { eventDate: "2026-09-26" });
  const [first] = textDateMismatches(project);
  const fixed = fixTextDate(project, first);
  const texts = fixed.spreads[0].overlays!.map((o) => (o.kind === "text" ? o.text : ""));
  assert.deepEqual(texts, ["Elena & Marco · 26 settembre 2026 · ore 16.30", "26 settembre 2025"]);
  assert.equal(fixed.spreads[0].id, spreadId);
  assert.equal(textDateMismatches(fixed).length, 1);
  assert.equal(ids.length, 2);
});

// ---------------------------------------------------------------- template, preflight, file del progetto

test("un template con data si inserisce con la data dell'evento nel suo formato", () => {
  let project = makeProject(2);
  const spread = createSpread(project);
  project = { ...project, spreads: [spread] };
  const made = addTextStack(project, spread.id, { presetId: "cover-nomi", eventDate: "2027-05-02" });
  const texts = made.project.spreads[0].overlays!.map((o) => (o.kind === "text" ? o.text : ""));
  assert.deepEqual(texts, ["Elena & Marco", "2 maggio 2027", "Villa Adriana · Roma"]);
  const single = addTextStack(project, spread.id, { presetId: "det-data", eventDate: "2027-05-02" });
  assert.ok(single.project.spreads[0].overlays!.some((o) => o.kind === "text" && o.text === "02.05.2027"));
  const plain = addTextStack(project, spread.id, { presetId: "cover-nomi" });
  assert.ok(plain.project.spreads[0].overlays!.some((o) => o.kind === "text" && o.text === "26 settembre 2026"), "senza data resta l'esempio");
  assert.equal(templateHasDate("cover-nomi"), true);
  assert.equal(templateHasDate("quote-scelta"), false);
});

test("il controllo prima dell'export avvisa delle date sbagliate senza bloccare", () => {
  const { project } = withTexts(["26 settembre 2025"], { eventDate: "2026-09-26" });
  const dated = preflightReport(project).issues.filter((issue) => issue.message.includes("data"));
  assert.equal(dated.length, 1);
  assert.equal(dated[0].level, "warning");
  assert.equal(dated[0].spreadIndex, 0);
  assert.match(dated[0].message, /26 settembre 2025.*26 settembre 2026/);
  const [mismatch] = textDateMismatches(project);
  assert.equal(preflightReport(ignoreDateMismatch(project, mismatch.key)).issues.filter((issue) => issue.message.includes("data")).length, 0);
});

test("il file del progetto conserva data e avvisi ignorati e rifiuta valori rovinati", () => {
  const { project } = withTexts(["26 settembre 2025"], { eventDate: "2026-09-26", eventDateIgnored: ["x|26 settembre 2025"] });
  const reopened = parseAlbumProject(serializeAlbumProject(project));
  assert.equal(reopened.eventDate, "2026-09-26");
  assert.deepEqual(reopened.eventDateIgnored, ["x|26 settembre 2025"]);
  const old = parseAlbumProject(serializeAlbumProject(makeProject(2)));
  assert.equal(old.eventDate, undefined);
  assert.throws(() => parseAlbumProject(serializeAlbumProject({ ...project, eventDate: "2026-02-30" })));
  assert.throws(() => parseAlbumProject(serializeAlbumProject({ ...project, eventDateIgnored: [3 as unknown as string] })));
});

test("setEventDate accetta solo giorni veri e con null toglie la data", () => {
  const project = makeProject(1);
  assert.equal(setEventDate(project, "2026-09-26").eventDate, "2026-09-26");
  assert.equal(setEventDate(project, "2026-13-01").eventDate, undefined);
  assert.equal("eventDate" in setEventDate({ ...project, eventDate: "2026-09-26" }, null), false);
});
