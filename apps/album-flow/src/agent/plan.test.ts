import { test } from "node:test";
import assert from "node:assert/strict";
import { areaOuterRects, insetRect, layoutCells } from "../engine/geometry";
import { assertProjectInvariants, makeProject } from "../model/fixtures";
import type { Project } from "../model/project";
import { AgentError, applyAlbumPlan, moveSpread, removeSpreads, setSpread, spreadRevision, swapPhoto } from "./plan";
import { photoRefs, refOf } from "./refs";

// I nomi delle foto di prova sono DSC01000, DSC01001, …
const R = (index: number) => `DSC${String(1000 + index).padStart(5, "0")}`;
const ids = (project: Project, spreadIndex: number, areaIndex: number) => project.spreads[spreadIndex].areas[areaIndex].items.map((item) => item.assetId);

test("riferimenti: nome del file senza estensione, doppioni con ~2", () => {
  const project = makeProject(3);
  project.assets[2] = { ...project.assets[2], fileName: "DSC01000.JPG" };
  const refs = photoRefs(project);
  assert.equal(refs.get("DSC01000"), "a0");
  assert.equal(refs.get("DSC01000~2"), "a2");
  assert.equal(refOf(project).get("a1"), "DSC01001");
});

test("piano: pagine separate e foglio intero", () => {
  const project = makeProject(10);
  const built = applyAlbumPlan(project, { spreads: [{ left: [R(1), R(2)], right: [R(3)] }, { full: [R(4)] }] });
  assertProjectInvariants(built, "piano");
  assert.equal(built.spreads.length, 2);
  assert.equal(built.spreads[0].split, "half");
  assert.deepEqual(ids(built, 0, 0), ["a1", "a2"]);
  assert.deepEqual(ids(built, 0, 1), ["a3"]);
  assert.equal(built.spreads[1].split, "full");
  assert.deepEqual(ids(built, 1, 0), ["a4"]);
});

test("piano: una pagina sola lascia l'altra vuota", () => {
  const built = applyAlbumPlan(makeProject(4), { spreads: [{ right: [R(0)] }] });
  assert.equal(built.spreads[0].areas[0].items.length, 0);
  assert.deepEqual(ids(built, 0, 1), ["a0"]);
});

test("piano: la protagonista prende la cella più grande quando l'ordine lo permette", () => {
  // DSC01001 è verticale, le altre due orizzontali: senza protagonista vincerebbe DSC01003 (più stelle).
  const project = makeProject(10);
  const built = applyAlbumPlan(project, { spreads: [{ left: [R(1), R(2), R(3)], hero: [R(1)] }] });
  const area = built.spreads[0].areas[0];
  const style = built.settings.defaultStyle;
  const rect = insetRect(areaOuterRects(built.settings.sheet, "half")[0], style.paddingCm * 10);
  const cells = layoutCells(area.layout!, rect, style.gapCm * 10).cells;
  const sizeOf = (assetId: string) => {
    const itemId = area.items.find((item) => item.assetId === assetId)!.id;
    const cell = cells.find((candidate) => candidate.itemId === itemId)!;
    return cell.rect.w * cell.rect.h;
  };
  assert.ok(sizeOf("a1") >= sizeOf("a2") && sizeOf("a1") >= sizeOf("a3"));
});

test("piano: se l'ordine non lo permette, la protagonista ha la cella più ampia possibile", () => {
  const project = makeProject(10);
  const withHero = applyAlbumPlan(project, { spreads: [{ left: [R(1), R(2), R(3)], hero: [R(2)] }] });
  const area = withHero.spreads[0].areas[0];
  const style = withHero.settings.defaultStyle;
  const rect = insetRect(areaOuterRects(withHero.settings.sheet, "half")[0], style.paddingCm * 10);
  const cells = layoutCells(area.layout!, rect, style.gapCm * 10).cells;
  const heroItem = area.items.find((item) => item.assetId === "a2")!.id;
  const heroCell = cells.find((cell) => cell.itemId === heroItem)!;
  // Tra i layout del motore per questo ordine la cella più ampia di DSC01002 è quella del primo (circa 25.000 mm²).
  assert.ok(heroCell.rect.w * heroCell.rect.h > 20_000);
});

test("piano: riferimento sconosciuto, progetto invariato", () => {
  const project = makeProject(5);
  assert.throws(() => applyAlbumPlan(project, { spreads: [{ left: [R(1), "X99"] }] }), (error: unknown) => error instanceof AgentError && error.message.includes("X99"));
  assert.equal(project.spreads.length, 0);
});

test("piano: foto ripetuta rifiutata", () => {
  assert.throws(() => applyAlbumPlan(makeProject(5), { spreads: [{ left: [R(1)] }, { right: [R(1)] }] }), (error: unknown) => error instanceof AgentError && error.message.includes(R(1)));
});

test("piano: protagonista fuori dalla pagina rifiutata", () => {
  assert.throws(() => applyAlbumPlan(makeProject(5), { spreads: [{ left: [R(1)], right: [R(2)], hero: [R(3)] }] }), AgentError);
});

test("piano: aggiunge in coda, sostituisce solo con replace", () => {
  const start = applyAlbumPlan(makeProject(12), { spreads: [{ left: [R(0)] }, { left: [R(1)] }, { left: [R(2)] }] });
  const added = applyAlbumPlan(start, { spreads: [{ left: [R(3)] }, { full: [R(4)] }] });
  assert.equal(added.spreads.length, 5);
  assert.deepEqual(ids(added, 3, 0), ["a3"]);
  const replaced = applyAlbumPlan(start, { replace: true, spreads: [{ left: [R(0)] }, { full: [R(4)] }] });
  assert.equal(replaced.spreads.length, 2);
});

test("piano: foto già usata in un altro spread rifiutata", () => {
  const start = applyAlbumPlan(makeProject(6), { spreads: [{ left: [R(0)] }] });
  assert.throws(() => applyAlbumPlan(start, { spreads: [{ left: [R(0)] }] }), (error: unknown) => error instanceof AgentError && error.message.includes(R(0)));
});

test("piano: inserimento in una posizione", () => {
  const start = applyAlbumPlan(makeProject(6), { spreads: [{ left: [R(0)] }, { left: [R(1)] }] });
  const inserted = applyAlbumPlan(start, { at: 1, spreads: [{ left: [R(5)] }] });
  assert.deepEqual(inserted.spreads.map((spread) => spread.areas[0].items[0].assetId), ["a0", "a5", "a1"]);
});

test("setSpread: rifà uno spread, rifiuta una revisione vecchia", () => {
  const start = applyAlbumPlan(makeProject(8), { spreads: [{ left: [R(0)], right: [R(1)] }] });
  const revision = spreadRevision(start.spreads[0]);
  const changed = setSpread(start, 0, revision, { full: [R(0), R(2)] });
  assert.equal(changed.spreads[0].split, "full");
  assert.deepEqual(ids(changed, 0, 0), ["a0", "a2"]);
  assert.throws(() => setSpread(changed, 0, revision, { left: [R(3)] }), (error: unknown) => error instanceof AgentError && error.message.includes("Lo spread è cambiato: rileggi"));
});

test("moveSpread e removeSpreads", () => {
  const start = applyAlbumPlan(makeProject(6), { spreads: [{ left: [R(0)] }, { left: [R(1)] }, { left: [R(2)] }] });
  const rev = (i: number) => spreadRevision(start.spreads[i]);
  assert.deepEqual(moveSpread(start, 0, 2, rev(0)).spreads.map((spread) => spread.areas[0].items[0].assetId), ["a1", "a2", "a0"]);
  assert.deepEqual(removeSpreads(start, [{ index: 0, revision: rev(0) }, { index: 2, revision: rev(2) }]).spreads.map((spread) => spread.areas[0].items[0].assetId), ["a1"]);
  assert.throws(() => removeSpreads(start, [{ index: 7, revision: "x" }]), /Lo spread 8 non esiste/);
});

test("swapPhoto: la foto nuova prende il posto della vecchia", () => {
  const start = applyAlbumPlan(makeProject(10), { spreads: [{ left: [R(1), R(2)] }] });
  const before = start.spreads[0].areas[0].items[0];
  const swapped = swapPhoto(start, R(1), R(9));
  const after = swapped.spreads[0].areas[0].items[0];
  assert.equal(after.assetId, "a9");
  assert.equal(after.id, before.id);
  assertProjectInvariants(swapped, "scambio");
  assert.throws(() => swapPhoto(swapped, R(5), R(6)), AgentError);
});

// ---------------------------------------------------------------- spread protetti e revisioni (revisione finale)

const protect = (project: Project, index: number, how: "done" | "locked"): Project => ({
  ...project,
  spreads: project.spreads.map((spread, i) => (i !== index ? spread : how === "done" ? { ...spread, done: true } : { ...spread, areas: spread.areas.map((area, a) => (a === 0 ? { ...area, locked: true } : area)) })),
});

test("spread finito o con pagina bloccata: setSpread, removeSpreads e swapPhoto rifiutano", () => {
  const start = protect(protect(applyAlbumPlan(makeProject(10), { spreads: [{ left: [R(0)] }, { left: [R(1)] }, { left: [R(2)] }] }), 0, "done"), 1, "locked");
  assert.throws(() => setSpread(start, 0, spreadRevision(start.spreads[0]), { left: [R(5)] }), /finito|bloccata/);
  assert.throws(() => removeSpreads(start, [{ index: 1, revision: spreadRevision(start.spreads[1]) }]), /finito|bloccata/);
  assert.throws(() => swapPhoto(start, R(0), R(9)), /finito|bloccata/);
  assert.equal(removeSpreads(start, [{ index: 2, revision: spreadRevision(start.spreads[2]) }]).spreads.length, 2);
});

test("replace: gli spread protetti restano al loro posto, le loro foto non si riusano", () => {
  const start = protect(applyAlbumPlan(makeProject(10), { spreads: [{ left: [R(0)] }, { left: [R(1)] }, { left: [R(2)] }] }), 1, "done");
  const rebuilt = applyAlbumPlan(start, { replace: true, spreads: [{ left: [R(5)] }, { left: [R(6)] }, { left: [R(7)] }] });
  assert.deepEqual(rebuilt.spreads.map((spread) => spread.areas[0].items[0]?.assetId), ["a5", "a1", "a6", "a7"]);
  assert.throws(() => applyAlbumPlan(start, { replace: true, spreads: [{ left: [R(1)] }] }), (error: unknown) => error instanceof AgentError && error.message.includes(R(1)));
});

test("moveSpread e removeSpreads vogliono la revisione letta", () => {
  const start = applyAlbumPlan(makeProject(6), { spreads: [{ left: [R(0)] }, { left: [R(1)] }, { left: [R(2)] }] });
  assert.throws(() => moveSpread(start, 0, 2, "vecchia"), /Lo spread è cambiato/);
  assert.throws(() => removeSpreads(start, [{ index: 0, revision: "vecchia" }]), /Lo spread è cambiato/);
  assert.deepEqual(moveSpread(start, 0, 2, spreadRevision(start.spreads[0])).spreads.map((spread) => spread.areas[0].items[0].assetId), ["a1", "a2", "a0"]);
});

test("applyAlbumPlan: le pagine dell'AI riempiono lo spazio anche se l'album è in «Foto intera»", () => {
  const base = makeProject(3);
  const project = { ...base, settings: { ...base.settings, defaultStyle: { ...base.settings.defaultStyle, mode: "fit" as const } } };
  const next = applyAlbumPlan(project, { spreads: [{ left: ["DSC01000"], right: ["DSC01001", "DSC01002"] }] });
  assert.deepEqual(next.spreads[0].areas.map((area) => area.style.mode), ["fill", "fill"]);
});
