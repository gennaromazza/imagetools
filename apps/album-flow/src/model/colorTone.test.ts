import { test } from "node:test";
import assert from "node:assert/strict";
import { applyTone, CURVE_MAX_POINTS, oklchToRgb, rgbToOklch, curveTable, gradeTable, GRADE_SIZE, isNeutralTone, sameTone, sanitizeCurve, sanitizeTone, setColorTone, toneKey } from "./colorTone";
import { albumAssetIds, chapterAssetIds, colorClipOf, COLOR_PARTS, copyColorCorrection, pasteColor, setColorAdjust } from "./colorOps";
import { applyTransform, colorTransform } from "./colorAdjust";
import { clippingMask, finishPixels, histogramOf, whiteBalanceFor } from "./colorPixels";
import { applyLookToPixels, decodeLook, lookFromCube, parseCube, sampleLook } from "./colorLook";
import { assertProjectInvariants, makeProject } from "./fixtures";
import { assignAssets, createChapter } from "./chapters";
import { autoBuildAlbum, DEFAULT_AUTO_BUILD } from "./autobuild";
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

test("Bianchi, Neri e Vividezza: estremi spostati, curva monotona, la vividezza rispetta i colori già saturi", () => {
  close(luma(applyTone(1, 1, 1, { whites: -100 })), 0.8, 0.01, "bianco abbassato");
  close(luma(applyTone(0, 0, 0, { blacks: 100 })), 0.2, 0.01, "nero alzato");
  close(luma(applyTone(1, 1, 1, { whites: 100 })), 1, 0.002, "bianco al massimo");
  for (const tone of [{ whites: 100 }, { whites: -100 }, { blacks: 100 }, { blacks: -100 }]) {
    let previous = -1;
    for (let i = 0; i <= 100; i += 1) {
      const value = luma(applyTone(i / 100, i / 100, i / 100, tone));
      assert.ok(value >= previous - 1e-9, `curva monotona con ${JSON.stringify(tone)} a ${i}`);
      previous = value;
    }
  }
  const spread = ([r, g, b]: readonly number[]) => Math.max(r, g, b) - Math.min(r, g, b);
  const dull: [number, number, number] = [0.45, 0.5, 0.6], vivid: [number, number, number] = [0.1, 0.2, 0.9];
  const dullGain = spread(applyTone(...dull, { vibrance: 100 })) / spread(dull);
  const vividGain = spread(applyTone(...vivid, { vibrance: 100 })) / spread(vivid);
  assert.ok(dullGain > 1.3, "la vividezza ravviva i colori spenti");
  assert.ok(dullGain > vividGain + 0.3, "e tocca meno, in proporzione, quelli già saturi");
  const grey = applyTone(0.5, 0.5, 0.5, { vibrance: 100 });
  close(spread(grey), 0, 0.002, "i grigi restano grigi");
});

test("Curva di viraggio: punti puliti, diagonale = nessuna curva, interpolazione monotona, canali separati", () => {
  assert.equal(sanitizeCurve([0, 0, 255, 255]), undefined);
  assert.equal(sanitizeCurve([0, 0, 128, 128, 255, 255]), undefined);
  assert.deepEqual(sanitizeCurve([128.4, 160, 64, 50]), [0, 0, 64, 50, 128, 160, 255, 255]);
  assert.deepEqual(sanitizeCurve([64, 50, 64, 90, 300, -5]), [0, 0, 64, 90, 255, 0], "a parità di x vale l'ultimo punto; gli estremi si possono spostare");
  const many = Array.from({ length: 40 }, (_, i) => [i * 6 + 3, i * 6 + 10]).flat();
  assert.ok((sanitizeCurve(many)?.length ?? 0) <= CURVE_MAX_POINTS * 2, "al massimo 16 punti");
  const table = curveTable([0, 0, 64, 40, 192, 220, 255, 255]);
  assert.equal(table.length, 256);
  for (let i = 1; i < 256; i += 1) assert.ok(table[i] >= table[i - 1] - 1e-6, `monotona a ${i}`);
  close(table[64], 40 / 255, 0.002, "passa dal punto");
  const darker = applyTone(0.5, 0.5, 0.5, { curve: { rgb: [0, 0, 128, 90, 255, 255] } });
  assert.ok(darker[0] < 0.4 && Math.abs(darker[0] - darker[2]) < 0.002, "la curva RGB scurisce senza tingere");
  const red = applyTone(0.5, 0.5, 0.5, { curve: { red: [0, 0, 128, 170, 255, 255] } });
  assert.ok(red[0] > 0.6 && Math.abs(red[1] - 0.5) < 0.002, "la curva del rosso tocca solo il rosso");
  assert.deepEqual(sanitizeTone({ curve: { rgb: [0, 0, 255, 255], green: [0, 20, 255, 255] } }), { curve: { green: [0, 20, 255, 255] } });
});

test("Bianco e nero: grigi in uscita, il mixer B/N schiarisce solo il colore scelto, il color grading può virare", () => {
  const sky: [number, number, number] = [0.2, 0.4, 0.9], grass: [number, number, number] = [0.3, 0.7, 0.2];
  const plain = applyTone(...sky, { mono: {} });
  close(plain[0], plain[1], 0.002, "grigio"); close(plain[1], plain[2], 0.002, "grigio");
  const darkSky = applyTone(...sky, { mono: { mix: { blue: -100 } } });
  assert.ok(darkSky[0] < plain[0] - 0.05, "cielo più scuro col blu in basso");
  close(applyTone(...grass, { mono: { mix: { blue: -100 } } })[0], applyTone(...grass, { mono: {} })[0], 0.01, "il prato non cambia");
  const toned = applyTone(0.2, 0.2, 0.2, { mono: {}, grading: { shadows: { hue: 30, saturation: 80 } } });
  assert.ok(toned[0] > toned[2], "ombre virate al caldo");
  assert.deepEqual(sanitizeTone({ mono: { mix: { red: 0 } } }), { mono: {} });
  assert.ok(!isNeutralTone({ mono: {} }), "il bianco e nero da solo è una correzione");
});

test("Copia e incolla: solo le parti scelte, le altre restano; capitolo e album; salvataggio fedele", () => {
  const photos = makeProject(12);
  const withChapters = createChapter(createChapter(photos, "Cerimonia"), "Festa");
  const [ceremony, party] = withChapters.chapters.map((chapter) => chapter.id);
  const assigned = assignAssets(assignAssets(withChapters, photos.assets.slice(0, 6).map((asset) => asset.id), ceremony), photos.assets.slice(6).map((asset) => asset.id), party);
  const base = autoBuildAlbum(assigned, { ...DEFAULT_AUTO_BUILD, photosPerArea: 2 });
  const ids = albumAssetIds(base);
  assert.ok(ids.length >= 3, "servono foto nell'album");
  const [a, b, c] = ids;
  let project = setColorTone(base, [a], { shadows: 30, whites: 20, curve: { rgb: [0, 0, 128, 100, 255, 255] }, mono: { mix: { red: 20 } }, grading: { highlights: { hue: 40, saturation: 30 } } });
  project = setColorAdjust(project, [a], { temperature: 25 });
  project = setColorTone(project, [b], { vibrance: 40, grading: { shadows: { hue: 200, saturation: 50 } } });
  const clip = colorClipOf(project, a)!;
  const pasted = pasteColor(project, [b, c], clip, ["base", "curve"]);
  assertProjectInvariants(pasted);
  const toneB = pasted.assets.find((asset) => asset.id === b)!.colorTone!;
  assert.equal(toneB.shadows, 30); assert.equal(toneB.whites, 20); assert.equal(toneB.vibrance, undefined, "base sostituita per intero");
  assert.deepEqual(toneB.curve, { rgb: [0, 0, 128, 100, 255, 255] });
  assert.deepEqual(toneB.grading, { shadows: { hue: 200, saturation: 50 } }, "il color grading non scelto resta");
  assert.equal(toneB.mono, undefined, "il bianco e nero non scelto non arriva");
  assert.equal(pasted.assets.find((asset) => asset.id === c)!.colorAdjust?.temperature, 25, "la base porta anche la temperatura");
  assert.equal(pasteColor(project, [b], clip, []), project, "senza parti non cambia nulla");
  const all = pasteColor(project, [c], clip, COLOR_PARTS);
  assert.ok(sameTone(all.assets.find((asset) => asset.id === c)!.colorTone, clip.tone), "tutte le parti = stessa correzione");
  const reread = parseAlbumProject(serializeAlbumProject(all));
  assert.ok(sameTone(reread.assets.find((asset) => asset.id === c)!.colorTone, clip.tone), "si salva e si rilegge");
  const chapter = base.chapters.find((candidate) => candidate.assetIds.includes(a));
  assert.ok(chapter, "la prima foto ha un capitolo");
  const inChapter = chapterAssetIds(base, a);
  assert.ok(inChapter.length > 1 && inChapter.length < ids.length, "il capitolo è una parte dell'album");
  assert.ok(inChapter.every((id) => chapter!.assetIds.includes(id) && ids.includes(id)), "solo foto del capitolo nell'album");
  assert.deepEqual(chapterAssetIds(base, "nessuna"), []);
});

test("Foto finita: istogramma, luci bruciate e ombre chiuse, contagocce del bianco", () => {
  const pixels = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 128, 128, 128, 255, 10, 10, 10, 0]);
  const histogram = histogramOf(pixels);
  assert.equal(histogram.total, 3, "i trasparenti non contano");
  assert.equal(histogram.clippedHigh, 1); assert.equal(histogram.clippedLow, 1);
  assert.equal(histogram.red[128], 1);
  const mask = clippingMask(pixels, { high: true, low: false });
  assert.equal(mask[3], 255); assert.equal(mask[7], 0, "ombre non richieste");
  const both = clippingMask(pixels, { high: true, low: true });
  assert.equal(both[7], 255); assert.equal(both[11], 0, "il grigio resta trasparente");
  const finished = new Uint8ClampedArray([100, 100, 100, 255]);
  finishPixels(finished, null, { brightness: 50 });
  assert.ok(finished[0] > 100, "i cursori lineari si applicano");
  for (const sample of [[0.6, 0.5, 0.42], [0.45, 0.5, 0.6], [0.5, 0.45, 0.5]] as Array<[number, number, number]>) {
    const adjust = whiteBalanceFor(sample, { contrast: 20 });
    assert.ok(adjust, `contagocce su ${sample}`);
    assert.equal(adjust!.contrast, 20, "gli altri cursori restano");
    const [r, g, b] = applyTransform(...sample, colorTransform(adjust));
    close(r, g, 0.012, `neutro r/g su ${sample}`); close(g, b, 0.012, `neutro g/b su ${sample}`);
  }
  assert.equal(whiteBalanceFor([0.4, 0.5, 0.72], undefined)?.temperature, 100, "un blu forte arriva al massimo del cursore");
  assert.equal(whiteBalanceFor([0.005, 0.005, 0.005], undefined), null, "troppo scuro");
  assert.equal(whiteBalanceFor([1, 1, 1], undefined), null, "bruciato");
});

test("Precisione: interpolazione tetraedrica fedele sui grigi, dithering che non sposta la media né crea salti", () => {
  // Una LUT che sui grigi è lineare ma fuori dalla diagonale è molto storta: la tetraedrica resta esatta sui grigi.
  const size = 5, lut = new Float32Array(size ** 3 * 3);
  for (let b = 0; b < size; b += 1) for (let g = 0; g < size; g += 1) for (let r = 0; r < size; r += 1) {
    const i = ((b * size + g) * size + r) * 3, v = (r + g + b) / (3 * (size - 1));
    lut[i] = r === g && g === b ? v : (r / (size - 1)) ** 2; lut[i + 1] = r === g && g === b ? v : g / (size - 1); lut[i + 2] = r === g && g === b ? v : 1 - b / (size - 1);
  }
  for (const v of [0.1, 0.33, 0.5, 0.77, 0.95]) {
    const [r, g, b] = sampleLook(lut, size, v, v, v);
    close(r, v, 1e-6, `grigio ${v} rosso`); close(g, v, 1e-6, `grigio ${v} verde`); close(b, v, 1e-6, `grigio ${v} blu`);
  }
  const identity = new Float32Array(2 ** 3 * 3);
  for (let b = 0; b < 2; b += 1) for (let g = 0; g < 2; g += 1) for (let r = 0; r < 2; r += 1) identity.set([r, g, b], ((b * 2 + g) * 2 + r) * 3);
  const pixels = new Uint8ClampedArray(4096 * 4);
  for (let i = 0; i < 4096; i += 1) pixels.set([i % 256, 128, 200, 255], i * 4);
  const before = Uint8ClampedArray.from(pixels);
  applyLookToPixels(pixels, identity, 2, 100);
  let sum = 0, worst = 0;
  for (let i = 0; i < pixels.length; i += 4) { sum += pixels[i + 1] - before[i + 1]; worst = Math.max(worst, Math.abs(pixels[i] - before[i]), Math.abs(pixels[i + 1] - before[i + 1])); }
  assert.ok(worst <= 1, "il dithering sposta al massimo di un livello");
  assert.ok(Math.abs(sum / 4096) < 0.05, "e in media non sposta nulla");
  const again = Uint8ClampedArray.from(before);
  applyLookToPixels(again, identity, 2, 100);
  assert.deepEqual(again, pixels, "stesso risultato a ogni calcolo (schermo ed esportazione uguali)");
});

test("Colori percettivi: OKLCH va e torna, saturare un blu non lo fa diventare viola, i colori restano nella gamma", () => {
  for (const color of [[0.2, 0.4, 0.9], [0.9, 0.6, 0.4], [0.3, 0.7, 0.2], [0.5, 0.5, 0.5], [1, 0, 0]] as Array<[number, number, number]>) {
    const back = oklchToRgb(...rgbToOklch(...color));
    for (let k = 0; k < 3; k += 1) close(back[k], color[k], 1e-4, `andata e ritorno ${color}`);
  }
  const blue: [number, number, number] = [0.25, 0.35, 0.85];
  const hueBefore = rgbToOklch(...blue)[2];
  const boosted = applyTone(...blue, { mixer: { blue: { saturation: 100 } } });
  close(rgbToOklch(...boosted)[2], hueBefore, 2, "tonalità del blu saturato");
  for (const tone of [{ vibrance: 100 }, { mixer: { red: { saturation: 100, luminance: 100 }, blue: { saturation: 100, hue: 100 } } }]) {
    for (const color of [[1, 0.1, 0.1], [0.1, 0.1, 1], [0.95, 0.9, 0.2]] as Array<[number, number, number]>) {
      const out = applyTone(...color, tone);
      assert.ok(out.every((v) => v >= 0 && v <= 1 && Number.isFinite(v)), `dentro la gamma: ${out}`);
    }
  }
  const lightBefore = rgbToOklch(...blue)[0];
  close(rgbToOklch(...applyTone(...blue, { vibrance: 100 }))[0], lightBefore, 0.01, "la vividezza non cambia la luminosità percettiva");
});
