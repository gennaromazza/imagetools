import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sanitizeStyle } from "../style/sanitize";
import type { AlbumStyle } from "../style/types";
import { refAt, weddingProject, weddingTime } from "./fixtures";
import { relationOf, storyPhotos } from "./photos";
import { allocateSpreads, capScenes, fitRhythm, scenesOf } from "./budget";
import { fixedSheetsFor, slotMatches } from "./fixed";
import { cutSpreads, pagesFor, selectUnits } from "./paginate";
import { proposeAlbum } from "./engine";
import { applyProposal } from "./apply";
import { checkStyle } from "./check";
import { applyAlbumPlan, moveSpread, setSpread, spreadRevision } from "../agent/plan";
import { setPagesStyle } from "../agent/layouts";
import type { Project } from "../model/project";
import { assertProjectInvariants } from "../model/fixtures";
import { refOf } from "../agent/refs";
import { parseAlbumProject, serializeAlbumProject } from "../model/portability";
import type { StoryPhoto } from "./types";

const GENNARO_FILE = new URL("../../../../tools/album-ai/stile/gennaro.filex-stile.json", import.meta.url);
export function gennaro(): AlbumStyle {
  const result = sanitizeStyle(JSON.parse(readFileSync(GENNARO_FILE, "utf8")));
  assert.ok(result.ok);
  return (result as { style: AlbumStyle }).style;
}

// ---------------------------------------------------------------------------
// Foto del racconto
// ---------------------------------------------------------------------------

test("foto: le foto senza scheda sono segnalate", () => {
  const project = weddingProject();
  for (const index of [0, 5, 9]) project.assets[index] = { ...project.assets[index], agentNote: undefined };
  const { photos, missing } = storyPhotos(project, gennaro());
  assert.equal(missing.length, 3);
  assert.equal(photos.length, project.assets.length - 3);
});

test("foto: i momenti ambigui vanno nel capitolo più vicino nel tempo", () => {
  const project = weddingProject();
  const { photos } = storyPhotos(project, gennaro());
  const chapterOf = (hhmm: string) => photos.find((photo) => photo.ref === refAt(project, hhmm))?.chapterId;
  assert.equal(chapterOf("12:02"), "casa-sposa", "uscita di casa");
  assert.equal(chapterOf("13:35"), "chiesa", "uscita dalla chiesa");
  assert.equal(chapterOf("20:10"), "ristorante", "dettaglio senza capitolo");
  assert.equal(chapterOf("09:00"), "casa-sposo");
  assert.equal(photos.some((photo) => photo.chapterId === "apertura"), false);
});

test("foto: parenti, obbligatorie e punteggio dallo Stile", () => {
  assert.equal(relationOf("lo sposo con la madre e il padre"), "madre+padre");
  assert.equal(relationOf("sposi ridono"), "");
  const project = weddingProject();
  const { photos } = storyPhotos(project, gennaro());
  const withMother = photos.find((photo) => photo.ref === refAt(project, "09:40"))!;
  assert.equal(withMother.mandatory, true);
  assert.equal(withMother.relation, "madre");
  const dance = photos.find((photo) => photo.role === "ballo" && photo.strength === 4 && photo.full);
  const plain = photos.find((photo) => photo.role === "ballo" && photo.strength === 4 && !photo.full)!;
  assert.equal(plain.score, 4 + 0.6);
  if (dance) assert.equal(dance.score, 4 + 0.5 + 0.6);
  assert.equal(photos.find((photo) => photo.role === "spontanea")!.relation, "");
});

test("foto: un capitolo senza foto «sicure» prende il tempo tra i capitoli vicini", () => {
  const style = gennaro();
  style.chapters = style.chapters.map((chapter) => (chapter.id === "chiesa" ? { ...chapter, moments: ["CER", "USC", "RIC"] } : chapter));
  const project = weddingProject();
  const { photos } = storyPhotos(project, style);
  const chapterOf = (hhmm: string) => photos.find((photo) => photo.ref === refAt(project, hhmm))?.chapterId;
  assert.equal(chapterOf("13:50"), "chiesa", "rinfresco sul sagrato");
  assert.equal(chapterOf("20:20"), "ristorante", "arrivo in sala");
  assert.equal(chapterOf("23:00"), "ristorante", "torta");
});

// ---------------------------------------------------------------------------
// Scene, tetto per scena, doppie per capitolo, ritmo
// ---------------------------------------------------------------------------

let counter = 0;
export function photo(overrides: Partial<StoryPhoto> = {}): StoryPhoto {
  counter += 1;
  return { assetId: `p${counter}`, ref: `P${counter}`, time: 0, orientation: "o", aspect: 1.5, moment: "PSO", kind: "R", role: "ritratto", expression: "", notes: "", strength: 3, full: false, subject: "c", mono: false, score: 3, relation: "", mandatory: false, chapterId: "a", ...overrides };
}
const MIN = 60_000;

test("budget: una pausa più lunga di 2 minuti apre una scena nuova", () => {
  const photos = [photo({ time: 0 }), photo({ time: 60_000 }), photo({ time: 60_000 + 3 * MIN }), photo({ time: 60_000 + 3 * MIN + 10_000 })];
  assert.deepEqual(scenesOf(photos, 120).map((scene) => scene.length), [2, 2]);
});

test("budget: per scena al più base + foto al minuto, le migliori", () => {
  const style = gennaro();
  const scene = Array.from({ length: 20 }, (_, index) => photo({ time: index * 30_000, score: index % 7 }));
  const kept = capScenes(scene, style, 1);
  assert.equal(kept.length, Math.round(style.scenes.basePhotos + style.scenes.photosPerMinute * 9.5));
  assert.ok(kept.every((entry, index) => index === 0 || entry.time >= kept[index - 1].time), "in ordine di tempo");
  const dropped = scene.filter((entry) => !kept.includes(entry));
  assert.ok(Math.max(...dropped.map((entry) => entry.score)) <= Math.min(...kept.map((entry) => entry.score)));
  assert.equal(capScenes(scene, style, 2).length, 20);
});

test("budget: doppie per capitolo nei limiti, le doppie in più dove ci sono foto forti", () => {
  const style = gennaro();
  style.chapters = [
    { id: "apertura", title: "Apertura", moments: [], spreads: { min: 1, max: 1 } },
    { id: "a", title: "A", moments: ["PSO"], spreads: { min: 2, max: 4 }, photosPerSpread: 4 },
    { id: "b", title: "B", moments: ["PSA"], spreads: { min: 2, max: 4 }, photosPerSpread: 4 },
  ];
  const perChapter = {
    a: [...Array.from({ length: 20 }, () => photo({ strength: 4 })), ...Array.from({ length: 10 }, () => photo({ strength: 3 }))],
    b: Array.from({ length: 6 }, () => photo({ strength: 3, chapterId: "b" })),
  };
  assert.deepEqual(allocateSpreads(style, perChapter, {}, 6, 8), { a: 5, b: 2 });
  assert.deepEqual(allocateSpreads(style, { a: [], b: [] }, {}, 6, 8), { a: 2, b: 2 });
});

test("budget: il ritmo si riduce se le foto non bastano, le doppie leggere restano", () => {
  assert.deepEqual(fitRhythm([5, 6, 2, 4], 12), [3, 3, 2, 4]);
  assert.deepEqual(fitRhythm([3, 3], 2), [3, 3]);
  assert.deepEqual(fitRhythm([5, 4], 20), [5, 4]);
});

// ---------------------------------------------------------------------------
// Fogli fissi
// ---------------------------------------------------------------------------

function chapterPhotos(chapterId: string, project = weddingProject()) {
  return storyPhotos(project, gennaro()).photos.filter((entry) => entry.chapterId === chapterId);
}
const byRef = (photos: readonly StoryPhoto[]) => new Map(photos.map((entry) => [entry.ref, entry]));

test("fogli fissi: casa sposo, dettagli di tipi diversi a sinistra e lo sposo che si prepara a destra", () => {
  const photos = chapterPhotos("casa-sposo");
  const result = fixedSheetsFor("casa-sposo", photos, gennaro());
  const sheet = result.spreads.find((entry) => entry.sheetId === "casa-sposo-dettagli")!;
  assert.ok(sheet, "foglio dei dettagli");
  const refs = byRef(photos);
  const left = sheet.left!.map((ref) => refs.get(ref)!);
  assert.ok(left.length >= 2 && left.length <= 6);
  assert.ok(left.every((entry) => entry.role === "dettaglio"));
  assert.equal(new Set(left.map((entry) => entry.expression.split(" ")[0])).size, left.length, "tipi diversi");
  assert.ok(sheet.right!.length <= 2 && sheet.right!.every((ref) => refs.get(ref)!.role === "vestizione"));
  assert.ok(sheet.reason.includes("Dettagli e ritratto dello sposo"));
  assert.ok(photos.filter((entry) => entry.role === "dettaglio").every((entry) => result.excluded.has(entry.assetId)), "i dettagli non tornano nel racconto");
  assert.ok(sheet.time < Math.min(...photos.map((entry) => entry.time)), "all'inizio");
});

test("fogli fissi: chiesa, firme a sinistra e gruppi a destra dopo il rito; i dettagli restano nella loro pagina", () => {
  const photos = chapterPhotos("chiesa");
  const result = fixedSheetsFor("chiesa", photos, gennaro());
  const refs = byRef(photos);
  const firme = result.spreads.find((entry) => entry.sheetId === "chiesa-firme")!;
  assert.ok(firme.left!.every((ref) => refs.get(ref)!.role === "firme"));
  assert.ok(firme.right!.every((ref) => ["gruppi-altare", "gruppo-posa"].includes(refs.get(ref)!.role)));
  const lastRite = Math.max(...photos.filter((entry) => entry.role === "rito").map((entry) => entry.time));
  assert.ok(firme.time > lastRite);
  assert.ok(photos.filter((entry) => entry.role === "dettaglio-chiesa").every((entry) => result.excluded.has(entry.assetId)));
  const used = [...result.spreads.flatMap((entry) => [...(entry.left ?? []), ...(entry.right ?? [])]), ...result.groups.flatMap((group) => group.photos.map((entry) => entry.ref))];
  assert.equal(new Set(used).size, used.length, "nessuna foto in due fogli");
});

test("fogli fissi: senza foto delle firme il foglio non si fa e lo si dice", () => {
  const photos = chapterPhotos("chiesa").filter((entry) => entry.role !== "firme" && entry.role !== "rinfresco");
  const result = fixedSheetsFor("chiesa", photos, gennaro());
  assert.equal(result.spreads.some((entry) => entry.sheetId === "chiesa-firme"), false);
  assert.ok(result.missing.includes("Firme e gruppi all'altare"));
  assert.ok(photos.filter((entry) => entry.kind === "G" && entry.role === "gruppo-posa").some((entry) => !result.excluded.has(entry.assetId)), "i gruppi tornano disponibili");
});

test("fogli fissi: torta e famiglia alla fine del ristorante, nell'ordine dello Stile", () => {
  const photos = chapterPhotos("ristorante");
  const result = fixedSheetsFor("ristorante", photos, gennaro());
  const last = Math.max(...photos.map((entry) => entry.time));
  const torta = result.groups.find((group) => group.sheetId === "ristorante-torta")!;
  const famiglia = result.spreads.find((entry) => entry.sheetId === "ristorante-famiglia")!;
  assert.ok(torta.time > last && famiglia.time > torta.time);
  assert.ok(torta.photos.every((entry) => entry.role === "torta"));
});

// ---------------------------------------------------------------------------
// Scelta e impaginazione del racconto libero
// ---------------------------------------------------------------------------

test("scelta: una sola foto per gruppo di simili; al più 2 per parente; le obbligatorie prima", () => {
  const a = photo({ score: 5, time: 1 });
  const b = photo({ score: 4, time: 2 });
  const c = photo({ score: 3, time: 3 });
  const mothers = [1, 2, 3].map((n) => photo({ score: 2, mandatory: true, relation: "madre", time: 10 + n, role: "con-parenti" }));
  const group = new Map([[a.assetId, "g1"], [b.assetId, "g1"]]);
  const chosen = selectUnits([a, b, c, ...mothers], 10, (id) => group.get(id), new Set());
  assert.ok(chosen.includes(a) && !chosen.includes(b) && chosen.includes(c));
  assert.equal(chosen.filter((entry) => entry.relation === "madre").length, 2);
  assert.deepEqual(selectUnits([a, c, ...mothers], 2, () => undefined, new Set()).map((entry) => entry.relation), ["madre", "madre"], "obbligatorie prima");
  assert.equal(selectUnits([a, c], 5, (id) => group.get(id), new Set(["g1"])).includes(a), false, "simile a una foto dei fogli fissi");
  assert.ok(chosen.every((entry, index) => index === 0 || entry.time >= chosen[index - 1].time), "in ordine di tempo");
});

test("tagli: madre e padre in doppie diverse, la scena non si spezza, nessuna foto persa", () => {
  const mother = [0, 1, 2].map((n) => photo({ time: n * 20_000, relation: "madre", mandatory: true }));
  const father = [3, 4, 5].map((n) => photo({ time: n * 20_000, relation: "padre", mandatory: true }));
  assert.deepEqual(cutSpreads([...mother, ...father], [3, 3], []), [mother, father]);
  const first = [0, 1, 2, 3, 4].map((n) => photo({ time: n * 30_000 }));
  const second = [0, 1, 2, 3, 4].map((n) => photo({ time: 10 * MIN + n * 30_000 }));
  const cut = cutSpreads([...first, ...second], [4, 6], []);
  assert.deepEqual(cut[0], first, "taglio nella pausa lunga");
  assert.equal(cut.flat().length, 10);
});

test("tagli: un foglio fisso in mezzo è un punto di taglio", () => {
  const photos = [0, 1, 2, 3, 4, 5].map((n) => photo({ time: n * 20_000 }));
  const cut = cutSpreads(photos, [3, 3], [2 * 20_000 + 1]);
  assert.deepEqual(cut.map((spread) => spread.length), [3, 3]);
});

test("pagine: niente verticale sola, foglio intero con molte foto, riempi sulla foto sola", () => {
  const project = weddingProject();
  const style = gennaro();
  const { photos } = storyPhotos(project, style);
  const vertical = photos.find((entry) => entry.orientation === "v")!;
  const horizontals = photos.filter((entry) => entry.orientation === "o" && entry.role === "coppia");
  const refs = byRef(photos);
  const mixed = pagesFor(project, style, [vertical, ...horizontals.slice(0, 3)], { full: 5, total: 10 });
  for (const page of [mixed.left, mixed.right, mixed.full]) {
    if (page?.length === 1) assert.equal(refs.get(page[0])!.orientation, "o", "una verticale non sta da sola");
  }
  const many = pagesFor(project, style, horizontals.slice(0, 8), { full: 0, total: 0 });
  assert.equal(many.full?.length, 8, "foglio intero quando mancano fogli interi");
  const pair = pagesFor(project, style, horizontals.slice(0, 2), { full: 5, total: 10 });
  assert.equal(pair.left?.length, 1);
  assert.deepEqual(pair.fill.sort(), ["left", "right"]);
  const crowded = pagesFor(project, style, horizontals.slice(0, 6), { full: 5, total: 10 });
  for (const page of [crowded.left, crowded.right]) if (page && page.length > 1) assert.ok((crowded.hero ?? []).filter((ref) => page.includes(ref)).length <= 1);
});

// ---------------------------------------------------------------------------
// proposeAlbum
// ---------------------------------------------------------------------------

/** Lo Stile di Gennaro in scala per il matrimonio di prova (circa 180 foto invece di 550). */
function smallGennaro(): AlbumStyle {
  const style = gennaro();
  const spreads: Record<string, { min: number; max: number }> = { apertura: { min: 1, max: 1 }, "casa-sposo": { min: 2, max: 3 }, "casa-sposa": { min: 3, max: 4 }, chiesa: { min: 4, max: 6 }, esterni: { min: 2, max: 3 }, ristorante: { min: 3, max: 5 } };
  return { ...style, size: { ...style.size, spreads: { min: 15, target: 17, max: 20 } }, chapters: style.chapters.map((chapter) => ({ ...chapter, spreads: spreads[chapter.id] })) };
}

test("proposta: album completo, ordinato, senza foto ripetute, con tutti i fogli fissi possibili", () => {
  const project = weddingProject();
  const style = smallGennaro();
  const proposal = proposeAlbum(project, style);
  const refs = proposal.spreads.flatMap((spread) => [...(spread.left ?? []), ...(spread.right ?? []), ...(spread.full ?? [])]);
  assert.equal(new Set(refs).size, refs.length, "nessuna foto ripetuta");
  assert.equal(proposal.styleId, style.id);
  const order = style.chapters.map((chapter) => chapter.id);
  const positions = proposal.spreads.map((spread) => order.indexOf(spread.chapterId));
  assert.ok(positions.every((position, index) => index === 0 || position >= positions[index - 1]), "capitoli in ordine");
  const opening = proposal.spreads[0];
  assert.equal(opening.chapterId, "apertura");
  assert.equal(opening.left, undefined);
  assert.equal(opening.right?.length, 1);
  for (const chapter of style.chapters) {
    const count = proposal.spreads.filter((spread) => spread.chapterId === chapter.id).length;
    assert.ok(count >= 1 && count <= chapter.spreads.max + 1, `${chapter.title}: ${count} doppie`);
  }
  const sheets = new Set(proposal.spreads.map((spread) => spread.sheetId).filter(Boolean));
  for (const sheet of style.fixedSheets) assert.ok(sheets.has(sheet.id), `foglio fisso ${sheet.title}`);
  assert.ok(proposal.spreads.every((spread) => spread.reason.length > 5));
  const byName = byRef(storyPhotos(project, style).photos);
  for (const spread of proposal.spreads.filter((entry) => !entry.sheetId)) {
    for (const page of [spread.left, spread.right, spread.full]) if (page?.length === 1) assert.equal(byName.get(page[0])!.orientation, "o", spread.reason);
  }
  assert.deepEqual(proposeAlbum(project, style), proposal, "stessa proposta a ogni chiamata");
  assert.ok(proposal.leftOut.every((entry) => entry.reason.length > 0));
});

test("proposta: senza schede non si propone niente", () => {
  const project = weddingProject();
  project.assets = project.assets.map((asset, index) => (index < 4 ? { ...asset, agentNote: undefined } : asset));
  assert.throws(() => proposeAlbum(project, smallGennaro()), /Mancano le schede di 4 foto/);
});

test("fogli fissi: le parole valgono solo per i ruoli indicati", () => {
  const slot = { roles: ["invitati", "rito"], max: 11, words: ["sedut"], wordRoles: ["rito"] };
  assert.equal(slotMatches(photo({ role: "invitati", expression: "invitati nei banchi" }), slot), true);
  assert.equal(slotMatches(photo({ role: "rito", expression: "omelia" }), slot), false);
  assert.equal(slotMatches(photo({ role: "rito", expression: "sposi seduti" }), slot), true);
  const result = sanitizeStyle({ ...gennaro(), fixedSheets: [{ id: "x", title: "X", chapter: "chiesa", anchor: { at: "start" }, group: slot }] });
  assert.ok(result.ok && result.style.fixedSheets[0].group?.wordRoles?.[0] === "rito");
});

// ---------------------------------------------------------------------------
// Applicare la proposta
// ---------------------------------------------------------------------------

test("applicare: pagine giuste, riempi sulla foto sola, inquadratura sul soggetto, proposta conservata", () => {
  const project = weddingProject();
  const style = smallGennaro();
  const proposal = proposeAlbum(project, style);
  const built = applyProposal(project, proposal, false);
  assertProjectInvariants(built, "proposta applicata");
  assert.equal(built.spreads.length, proposal.spreads.length);
  const refs = refOf(built);
  const names = (spreadIndex: number, areaIndex: number) => built.spreads[spreadIndex].areas[areaIndex].items.map((item) => refs.get(item.assetId));
  proposal.spreads.forEach((spread, index) => {
    if (spread.full) assert.deepEqual(names(index, 0).sort(), [...spread.full].sort());
    else {
      assert.deepEqual(names(index, 0).sort(), [...(spread.left ?? [])].sort());
      assert.deepEqual(names(index, 1).sort(), [...(spread.right ?? [])].sort());
    }
    built.spreads[index].areas.forEach((area, areaIndex) => {
      if (area.items.length === 0) return;
      const page = spread.full ? "full" : areaIndex === 0 ? "left" : "right";
      assert.equal(area.style.mode, spread.fill.includes(page) ? "fill" : built.settings.defaultStyle.mode, `${spread.reason} ${page}`);
    });
  });
  const filled = built.spreads.flatMap((spread) => spread.areas.filter((area) => area.style.mode === "fill" && area.items.length === 1).map((area) => area.items[0]));
  const subjectOf = new Map(built.assets.map((asset) => [asset.id, asset.agentNote?.subject]));
  const right = filled.find((item) => subjectOf.get(item.assetId) === "dx");
  if (right) assert.equal(right.cx, 0.65);
  const left = filled.find((item) => subjectOf.get(item.assetId) === "sx");
  if (left) assert.equal(left.cx, 0.35);
  assert.ok(right || left, "almeno una foto inquadrata sul soggetto");
  const saved = parseAlbumProject(serializeAlbumProject(built)).agentProposal!;
  assert.equal(saved.styleId, style.id);
  assert.equal(saved.spreads.length, proposal.spreads.length);
  assert.ok(saved.spreads.flatMap((spread) => [...(spread.left ?? []), ...(spread.right ?? []), ...(spread.full ?? [])]).every((id) => built.assets.some((asset) => asset.id === id)));
});

test("applicare: con replace restano gli spread protetti", () => {
  const project = weddingProject();
  const style = smallGennaro();
  const first = applyProposal(project, proposeAlbum(project, style), false);
  const locked = { ...first, spreads: first.spreads.map((spread, index) => (index === 2 ? { ...spread, done: true } : spread)) };
  const kept = locked.spreads[2];
  const free = { ...locked, assets: locked.assets };
  const again = applyProposal(free, { ...proposeAlbum(project, style), spreads: proposeAlbum(project, style).spreads.filter((spread) => {
    const ids = new Set(kept.areas.flatMap((area) => area.items.map((item) => refOf(locked).get(item.assetId))));
    return ![...(spread.left ?? []), ...(spread.right ?? []), ...(spread.full ?? [])].some((ref) => ids.has(ref));
  }) }, true);
  assert.ok(again.spreads.some((spread) => spread.id === kept.id), "lo spread finito resta");
  assertProjectInvariants(again, "replace");
});

test("taratura: un momento ambiguo tra due capitoli resta in quello già cominciato", () => {
  const project = weddingProject();
  const style = gennaro();
  // L'uscita di casa 3 minuti prima della cerimonia: è ancora casa della sposa.
  project.assets = project.assets.map((asset) => (asset.agentNote?.moment === "USC" && asset.captureTimeMs! < weddingTime("12:10") ? { ...asset, captureTimeMs: weddingTime("12:27") } : asset));
  const { photos } = storyPhotos(project, style);
  const early = photos.filter((entry) => entry.moment === "USC" && entry.time < weddingTime("12:30"));
  assert.ok(early.length > 0 && early.every((entry) => entry.chapterId === "casa-sposa"));
});

test("taratura: con lo stesso parente al più 2 foto per scena, non per capitolo", () => {
  const morning = [0, 1, 2].map((n) => photo({ time: n * 10_000, mandatory: true, relation: "madre", score: 4 }));
  const evening = [0, 1, 2].map((n) => photo({ time: 60 * MIN + n * 10_000, mandatory: true, relation: "madre", score: 4 }));
  const scene = new Map([...morning.map((entry) => [entry.assetId, 0] as const), ...evening.map((entry) => [entry.assetId, 1] as const)]);
  const chosen = selectUnits([...morning, ...evening], 10, () => undefined, new Set(), (id) => scene.get(id) ?? 0);
  assert.equal(chosen.length, 4);
});

// ---------------------------------------------------------------------------
// Controllo dell'album sullo Stile
// ---------------------------------------------------------------------------

let standardAlbum: { project: Project; proposal: ReturnType<typeof proposeAlbum>; style: AlbumStyle } | undefined;
/** L'album del motore sul matrimonio di prova (calcolato una volta: i test non lo modificano, ne fanno copie). */
function engineAlbum(project?: Project, style?: AlbumStyle) {
  if (!project && !style && standardAlbum) return standardAlbum;
  const usedProject = project ?? weddingProject();
  const usedStyle = style ?? smallGennaro();
  const proposal = proposeAlbum(usedProject, usedStyle);
  const result = { project: applyProposal(usedProject, proposal, false), proposal, style: usedStyle };
  if (!project && !style) standardAlbum = result;
  return result;
}
const sheetState = (check: ReturnType<typeof checkStyle>, title: string) => check.sheets.find((sheet) => sheet.title === title);

test("controllo: l'album del motore ha tutti i fogli fissi e i numeri a posto", () => {
  const { project, style } = engineAlbum();
  const check = checkStyle(project, style);
  for (const sheet of style.fixedSheets) assert.equal(sheetState(check, sheet.title)?.state, "ok", sheet.title);
  assert.ok(check.sheets.every((sheet) => sheet.state !== "ok" || (sheet.spread ?? 0) >= 1));
});

test("controllo: un foglio fisso tolto o fatto a foglio intero manca; senza foto non è applicabile", () => {
  const { project, proposal, style } = engineAlbum();
  const index = proposal.spreads.findIndex((spread) => spread.sheetId === "chiesa-firme");
  const removed = { ...project, spreads: project.spreads.filter((_, position) => position !== index) };
  assert.equal(sheetState(checkStyle(removed, style), "Firme e gruppi all'altare")?.state, "missing");
  const refs = refOf(project);
  const firme = project.spreads[index];
  const all = firme.areas.flatMap((area) => area.items.map((item) => refs.get(item.assetId)!));
  const merged = setSpread(project, index, spreadRevision(firme), { full: all });
  assert.equal(sheetState(checkStyle(merged, style), "Firme e gruppi all'altare")?.state, "missing");
  const noSignatures = weddingProject();
  noSignatures.assets = noSignatures.assets.filter((asset) => asset.agentNote?.role !== "firme");
  const without = engineAlbum(noSignatures, style);
  assert.equal(sheetState(checkStyle(without.project, style), "Firme e gruppi all'altare")?.state, "n/a");
});

test("controllo: numeri fuori dallo Stile e album vuoto", () => {
  const { project, style } = engineAlbum();
  const strict = { ...style, chapters: style.chapters.map((chapter) => (chapter.id === "chiesa" ? { ...chapter, spreads: { min: 20, max: 22 } } : chapter)) };
  assert.ok(checkStyle(project, strict).issues.some((issue) => /^Chiesa: \d+ doppie, lo Stile ne vuole 20–22/.test(issue.message)));
  const empty = checkStyle({ ...project, spreads: [] }, style);
  assert.ok(empty.issues.some((issue) => /0 doppie/.test(issue.message)));
  assert.ok(empty.issues.every((issue) => issue.spread === undefined));
});

const planned = (spreads: Parameters<typeof applyAlbumPlan>[1]["spreads"]) => applyAlbumPlan(weddingProject(), { spreads });
const messages = (project: Project, style = gennaro()) => checkStyle(project, style).issues.map((issue) => issue.message);

test("controllo pagine: sposi più piccoli dei parenti e pagina intera agli invitati", () => {
  const p = weddingProject();
  const guest = p.assets.find((asset) => asset.agentNote?.role === "invitati")!.fileName.replace(/.[^.]+$/, "");
  const project = planned([{ left: [guest], right: [refAt(p, "11:40"), refAt(p, "12:42"), refAt(p, "12:43"), refAt(p, "12:44")] }]);
  const found = messages(project);
  assert.ok(found.some((message) => /^#1: \S+ \(sposi\) più piccola di \S+ \(parenti\/invitati\)/.test(message)), found.join("\n"));
  assert.ok(found.some((message) => /^#1 sx: pagina intera a parenti\/invitati/.test(message)), found.join("\n"));
});

test("controllo pagine: madre e padre nella stessa pagina, dettagli tra i ritratti", () => {
  const p = weddingProject();
  const project = planned([{ left: [refAt(p, "09:40"), refAt(p, "09:45")], right: [refAt(p, "09:00"), refAt(p, "09:21")] }]);
  const found = messages(project);
  assert.ok(found.some((message) => /^#1 sx: madre e padre nella stessa pagina/.test(message)), found.join("\n"));
  assert.ok(found.some((message) => /^#1 dx: dettagli tra i ritratti/.test(message)), found.join("\n"));
});

test("controllo pagine: verticali sole e foto sola a foto intera", () => {
  const p = weddingProject();
  const vertical = p.assets.find((asset) => asset.width < asset.height && asset.agentNote?.role === "vestizione")!.fileName.replace(/\.[^.]+$/, "");
  let project = planned([{ left: [vertical], right: [refAt(p, "16:00")] }]);
  project = setPagesStyle(project, { from: 1, to: 1, page: "right", fill: false }).project;
  const style = gennaro();
  style.pages.maxSingleVertical = 0;
  const found = messages(project, style);
  assert.ok(found.some((message) => /^Verticali sole in pagina: 1 \(lo Stile ne ammette 0\): #1 sx/.test(message)), found.join("\n"));
  assert.ok(found.some((message) => /^#1 dx: foto sola a foto intera, lo Stile dice riempi/.test(message)), found.join("\n"));
});

test("controllo pagine: l'album del motore rispetta le regole di pagina", () => {
  const { project, style } = engineAlbum();
  const found = checkStyle(project, style).issues.map((issue) => issue.message);
  assert.deepEqual(found.filter((message) => /più piccola|pagina intera a parenti|nella stessa pagina|dettagli tra i ritratti|foto sola a foto intera|più foto a riempi|più foto a foto intera/.test(message)), []);
});

test("controllo racconto: simili su doppie diverse", () => {
  const p = weddingProject();
  const a = refAt(p, "16:00");
  const b = refAt(p, "16:05");
  p.assets = p.assets.map((asset) => (asset.fileName.startsWith(b) ? { ...asset, agentNote: { ...asset.agentNote!, notes: `simile a ${a}` } } : asset));
  const project = applyAlbumPlan(p, { spreads: [{ left: [a], right: [refAt(p, "16:10")] }, { left: [b], right: [refAt(p, "16:15")] }] });
  const found = messages(project);
  assert.ok(found.some((message) => message.startsWith("Simili su doppie diverse:") && message.includes(`${a} (#1)`) && message.includes(`${b} (#2)`)), found.join("\n"));
});

test("controllo racconto: doppie fuori ordine nel capitolo; l'album del motore è in ordine", () => {
  const { project, proposal, style } = engineAlbum();
  const ordered = checkStyle(project, style).issues.map((issue) => issue.message);
  assert.deepEqual(ordered.filter((message) => /fuori ordine|Simili su doppie diverse/.test(message)), []);
  const index = proposal.spreads.findIndex((spread, position) => !spread.sheetId && spread.chapterId === "esterni" && proposal.spreads[position + 1]?.chapterId === "esterni" && !proposal.spreads[position + 1].sheetId);
  assert.ok(index > 0);
  const swapped = moveSpread(project, index, index + 1, spreadRevision(project.spreads[index]));
  assert.ok(checkStyle(swapped, style).issues.some((issue) => issue.spread === index + 2 && /fuori ordine/.test(issue.message)));
});

test("controllo racconto: una foto ripetuta in due spread non manda in errore il controllo", () => {
  const { project, style } = engineAlbum();
  const copy = { ...project.spreads[3], id: "doppione" };
  assert.doesNotThrow(() => checkStyle({ ...project, spreads: [...project.spreads, copy] }, style));
});

test("controllo racconto: una foto con l'orologio sfasato non rende «fuori ordine» le doppie dopo", () => {
  const p = weddingProject();
  // La prima doppia di Esterni ha anche una foto «delle 17:30» (altra fotocamera); la seconda va dalle 16:10 alle 16:15.
  const odd = refAt(p, "16:35");
  const project = applyAlbumPlan(p, { spreads: [{ left: [refAt(p, "16:00"), refAt(p, "16:05")], right: [odd] }, { left: [refAt(p, "16:10")], right: [refAt(p, "16:15")] }] });
  project.assets = project.assets.map((asset) => (asset.fileName.startsWith(odd) ? { ...asset, captureTimeMs: weddingTime("17:30") } : asset));
  assert.equal(messages(project).some((message) => /fuori ordine/.test(message)), false);
});

test("controllo pagine: più foto in riempi non è un problema; la foto sola sì", () => {
  const p = weddingProject();
  let project = applyAlbumPlan(p, { spreads: [{ left: [refAt(p, "16:00"), refAt(p, "16:05")], right: [refAt(p, "16:10")], fill: ["left"] }] });
  project = setPagesStyle(project, { from: 1, to: 1, page: "right", fill: false }).project;
  const found = messages(project);
  assert.equal(found.some((message) => /più foto a riempi/.test(message)), false, found.join("\n"));
  assert.ok(found.some((message) => /#1 dx: foto sola a foto intera/.test(message)));
});
