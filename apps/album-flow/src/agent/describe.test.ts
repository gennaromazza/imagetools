import { test } from "node:test";
import assert from "node:assert/strict";
import type { AlbumAgentNote } from "@photo-tools/shared-types";
import { makeProject } from "../model/fixtures";
import { analyzeLibrary } from "../model/similar";
import { annotatePhotos, checkAlbum, describeSpreads, listPhotos, projectSummary, similarGroups } from "./describe";
import { AgentError, applyAlbumPlan } from "./plan";

const R = (index: number) => `DSC${String(1000 + index).padStart(5, "0")}`;
const NOTE: AlbumAgentNote = { moment: "PSA", kind: "R", expression: "sposa con la madre", strength: 5, full: true, role: "con-parenti", subject: "c", notes: "" };

test("listPhotos: intestazione e una riga per foto, usata e scheda", () => {
  const project = annotatePhotos(applyAlbumPlan(makeProject(3), { spreads: [{ left: [R(1)] }] }), [{ ref: R(2), ...NOTE }]);
  const lines = listPhotos(project, undefined).trim().split("\n");
  assert.equal(lines.length, 4);
  const row = (ref: string) => lines.find((line) => line.startsWith(`${ref}|`))!;
  assert.match(row(R(1)), /\|s\|n$/);
  assert.match(row(R(2)), /\|n\|s$/);
  assert.match(row(R(0)), /\|n\|n$/);
});

test("listPhotos: filtro solo non usate", () => {
  const project = applyAlbumPlan(makeProject(3), { spreads: [{ left: [R(1)] }] });
  const text = listPhotos(project, undefined, { unusedOnly: true });
  assert.ok(!text.includes(R(1)));
  assert.ok(text.includes(R(0)) && text.includes(R(2)));
});

test("listPhotos: 400 foto restano compatte", () => {
  const project = makeProject(400);
  assert.ok(listPhotos(project, analyzeLibrary(project)).length < 24_000);
});

test("annotatePhotos: salva la scheda, rifiuta un riferimento sconosciuto", () => {
  const project = annotatePhotos(makeProject(2), [{ ref: R(0), ...NOTE }]);
  assert.deepEqual(project.assets[0].agentNote, NOTE);
  assert.throws(() => annotatePhotos(project, [{ ref: "NOPE", ...NOTE }]), (error: unknown) => error instanceof AgentError && error.message.includes("NOPE"));
});

test("describeSpreads: una riga per spread con la revisione", () => {
  const project = applyAlbumPlan(makeProject(6), { spreads: [{ left: [R(0), R(1)], right: [R(2)] }, { full: [R(3)] }] });
  const lines = describeSpreads(project).trim().split("\n");
  assert.equal(lines.length, 2);
  assert.match(lines[0], new RegExp(`^#1 rev=\\S+ \\| sx: ${R(0)},${R(1)} \\| dx: ${R(2)}$`));
  assert.match(lines[1], new RegExp(`^#2 rev=\\S+ \\| intero: ${R(3)}$`));
});

test("checkAlbum: segnala foto in due spread e foto non usate", () => {
  const built = applyAlbumPlan(makeProject(4), { spreads: [{ left: [R(0)] }, { left: [R(1)] }] });
  const twice = { ...built, spreads: [built.spreads[0], { ...built.spreads[1], areas: built.spreads[0].areas }] };
  const report = checkAlbum(twice, undefined);
  assert.ok(report.includes(R(0)));
  assert.ok(report.includes(R(3)));
});

test("checkAlbum: album pulito, e le pagine con molto bianco segnalate", () => {
  const base = makeProject(2);
  const filled = { ...base, settings: { ...base.settings, defaultStyle: { ...base.settings.defaultStyle, mode: "fill" as const } } };
  assert.equal(checkAlbum(applyAlbumPlan(filled, { spreads: [{ left: [R(0)], right: [R(1)] }] }), undefined), "Nessun problema");
  // A foto intere, una sola foto 3:2 o 2:3 su una pagina quadrata lascia più di un quarto di bianco.
  assert.match(checkAlbum(applyAlbumPlan(base, { spreads: [{ left: [R(0)], right: [R(1)] }] }), undefined), /molto bianco.*#1 sx \d+%; #1 dx \d+%/);
});

test("projectSummary e similarGroups non sono vuoti", () => {
  const project = makeProject(5);
  assert.ok(projectSummary(project).includes("Matrimonio Rossi"));
  assert.equal(typeof similarGroups(project, analyzeLibrary(project)), "string");
});

test("listPhotos: ordine di scatto anche se la libreria è ordinata per nome", () => {
  const base = makeProject(3);
  const assets = base.assets.map((asset, index) => ({ ...asset, captureTimeMs: asset.captureTimeMs! - index * 200_000 }));
  const project = { ...base, assets, settings: { ...base.settings, sortKey: "file-name" as const } };
  const refs = listPhotos(project, undefined).split("\n").slice(1).map((line) => line.split("|")[0]);
  assert.deepEqual(refs, [R(2), R(1), R(0)]);
});
