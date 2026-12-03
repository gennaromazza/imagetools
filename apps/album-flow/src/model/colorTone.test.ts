import { test } from "node:test";
import assert from "node:assert/strict";
import { applyTone, gradeTable, GRADE_SIZE, isNeutralTone, sameTone, sanitizeTone, setColorTone, toneKey } from "./colorTone";
import { copyColorCorrection } from "./colorOps";
import { decodeLook, lookFromCube, parseCube, sampleLook } from "./colorLook";
import { assertProjectInvariants, makeProject } from "./fixtures";
import { parseAlbumProject, serializeAlbumProject } from "./portability";

const luma = ([r, g, b]: readonly number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const close = (a: number, b: number, eps: number, what: string) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a} invece di ${b}`);

test("sanitizeTone: limiti, zeri tolti, tonalità sul cerchio; tutto a zero = nessuna correzione", () => {
  assert.equal(sanitizeTone(undefined), undefined);
  assert.equal(sanitizeTone({ shadows: 0, highlights: 0, grading: { shadows: { hue: 200, saturation: 0 } }, mixer: { red: { hue: 0 } } }), undefined);
  assert.deepEqual(sanitizeTone({ shadows: 150, highlights: -40.26, grading: { midtones: { hue: 370, saturation: 120 } }, mixer: { green: { saturation: -300, luminance: Number.NaN } } }), {
    highlights: -40.5, shadows: 100, grading: { midtones: { hue: 10, saturation: 100 } }, mixer: { green: { saturation: -100 } },
  });
  assert.ok(isNeutralTone({ mixer: {} }));
  assert.ok(sameTone({ shadows: 20, mixer: { blue: { hue: 0 } } }, { shadows: 20 }));
  assert.notEqual(toneKey({ shadows: 20 }), toneKey({ highlights: 20 }));
});

test("Ombre e Luci: il nero e il bianco restano, le ombre si aprono, le luci si abbassano, la curva non si inverte", () => {
  for (const tone of [{ shadows: 100 }, { shadows: -100 }, { highlights: 100 }, { highlights: -100 }, { shadows: 100, highlights: -100 }]) {
    close(luma(applyTone(0, 0, 0, tone)), 0, 0.002, `nero con ${JSON.stringify(tone)}`);
    close(luma(applyTone(1, 1, 1, tone)), 1, 0.002, `bianco con ${JSON.stringify(tone)}`);
    let previous = -1;
    for (let i = 0; i <= 100; i += 1) {
      const value = luma(applyTone(i / 100, i / 100, i / 100, tone));
      assert.ok(value >= previous - 1e-9, `curva monotona con ${JSON.stringify(tone)} a ${i}`);
      previous = value;
    }
  }
  assert.ok(luma(applyTone(0.2, 0.2, 0.2, { shadows: 100 })) > 0.27, "ombre aperte");
  assert.ok(luma(applyTone(0.8, 0.8, 0.8, { highlights: -100 })) < 0.73, "luci recuperate");
  close(luma(applyTone(0.8, 0.8, 0.8, { shadows: 100 })), 0.8, 0.04, "le ombre toccano poco le luci");
  const tinted = applyTone(0.3, 0.2, 0.1, { shadows: 60 });
  close(tinted[0] / tinted[2], 3, 0.05, "il colore resta lo stesso (solo più chiaro)");
});

test("Color grading: le ombre prendono la tinta scelta, la luminosità resta quella", () => {
  const blueShadows = { grading: { shadows: { hue: 220, saturation: 80 } } };
  const dark = applyTone(0.15, 0.15, 0.15, blueShadows);
  assert.ok(dark[2] > dark[0] + 0.03, "ombre verso il blu");
  close(luma(dark), 0.15, 0.004, "luminosità delle ombre");
  const bright = applyTone(0.9, 0.9, 0.9, blueShadows);
  assert.ok(Math.abs(bright[2] - bright[0]) < 0.015, "le luci quasi non cambiano");
  const warmHighlights = applyTone(0.85, 0.85, 0.85, { grading: { highlights: { hue: 35, saturation: 70 } } });
  assert.ok(warmHighlights[0] > warmHighlights[2] + 0.03, "luci calde");
});

test("Mixer colori: agisce solo sul colore scelto e lascia i grigi", () => {
  const greens = { mixer: { green: { saturation: -100 } } };
  const grass = applyTone(0.2, 0.6, 0.2, greens);
  assert.ok(Math.max(...grass) - Math.min(...grass) < 0.02, `prato spento: ${grass}`);
  const sky = applyTone(0.3, 0.5, 0.9, greens);
  close(sky[2], 0.9, 0.01, "il cielo resta blu");
  assert.deepEqual(applyTone(0.5, 0.5, 0.5, greens).map((v) => Number(v.toFixed(4))), [0.5, 0.5, 0.5]);
  const skin = [0.85, 0.6, 0.45] as const;
  const darkerOrange = applyTone(...skin, { mixer: { orange: { luminance: -60 } } });
  assert.ok(luma(darkerOrange) < luma(skin) - 0.03, "arancioni più scuri");
  const shifted = applyTone(0.9, 0.1, 0.1, { mixer: { red: { hue: 100 } } });
  assert.ok(shifted[1] > 0.2, "rosso spostato verso l'arancione");
});

test("gradeTable: look all'intensità e poi tono, in una tabella sola; senza nulla da fare non c'è tabella", () => {
  assert.equal(gradeTable(undefined, 100, undefined), null);
  const cube = ["LUT_3D_SIZE 2"];
  for (let b = 0; b < 2; b += 1) for (let g = 0; g < 2; g += 1) for (let r = 0; r < 2; r += 1) cube.push(`${1 - r} ${1 - g} ${1 - b}`);
  const parsed = parseCube(cube.join("\n"), "negativo.cube");
  assert.ok(parsed.ok);
  if (!parsed.ok) return;
  const look = lookFromCube(parsed);
  const half = gradeTable({ lut: decodeLook(look), size: look.size }, 50, undefined);
  assert.ok(half);
  close(sampleLook(half!, GRADE_SIZE, 0.2, 0.2, 0.2)[0], 0.5, 0.01, "negativo a metà intensità = grigio medio");
  const toned = gradeTable(undefined, 100, { shadows: 80 })!;
  const direct = applyTone(0.25, 0.25, 0.25, { shadows: 80 });
  close(sampleLook(toned, GRADE_SIZE, 0.25, 0.25, 0.25)[0], direct[0], 0.01, "tabella = calcolo diretto");
});

test("setColorTone e copyColorCorrection: si applica, si copia a pagine e spread, si salva e si rilegge", () => {
  const project = makeProject(4);
  const [a, b, c] = project.assets.map((asset) => asset.id);
  const toned = setColorTone(project, [a], { shadows: 30, mixer: { blue: { hue: -20 } } });
  assert.deepEqual(toned.assets[0].colorTone, { shadows: 30, mixer: { blue: { hue: -20 } } });
  assert.equal(setColorTone(toned, [a], { shadows: 30, mixer: { blue: { hue: -20 } } }), toned, "nessun cambiamento = stesso progetto");
  const withAdjust = { ...toned, assets: toned.assets.map((asset) => (asset.id === a ? { ...asset, colorAdjust: { brightness: 10 } } : asset)) };

  const lookOnly = copyColorCorrection(withAdjust, a, [b, c], false);
  assert.equal(lookOnly.assets.find((asset) => asset.id === b)?.colorTone, undefined, "senza «anche le regolazioni» si copia solo il look");
  const all = copyColorCorrection(withAdjust, a, [b, c], true);
  for (const id of [b, c]) {
    const asset = all.assets.find((candidate) => candidate.id === id);
    assert.deepEqual(asset?.colorTone, { shadows: 30, mixer: { blue: { hue: -20 } } });
    assert.deepEqual(asset?.colorAdjust, { brightness: 10 });
  }
  assertProjectInvariants(all);

  const reread = parseAlbumProject(serializeAlbumProject(all));
  assert.deepEqual(reread.assets.find((asset) => asset.id === c)?.colorTone, { shadows: 30, mixer: { blue: { hue: -20 } } });
  const broken = JSON.parse(serializeAlbumProject(all));
  (broken.project ?? broken).assets[0].colorTone.mixer.blue.hue = 500;
  assert.throws(() => parseAlbumProject(JSON.stringify(broken)), "valore fuori scala");
  const unknown = JSON.parse(serializeAlbumProject(all));
  (unknown.project ?? unknown).assets[0].colorTone.mixer.verdino = { hue: 1 };
  assert.throws(() => parseAlbumProject(JSON.stringify(unknown)), "colore sconosciuto");
});
