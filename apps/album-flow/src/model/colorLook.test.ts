import { test } from "node:test";
import assert from "node:assert/strict";
import { LOOK_MAX_GRID, applyLookToPixels, decodeLook, lookFromCube, parseCube, removeUnusedLooks, sanitizeLookAmount, sampleLook, setColorLook } from "./colorLook";
import { assertProjectInvariants, makeProject } from "./fixtures";
import { parseAlbumProject, serializeAlbumProject } from "./portability";

/** Una LUT .cube generata da una funzione colore (rosso che varia più in fretta, come vuole il formato). */
function cube(size: number, color: (r: number, g: number, b: number) => [number, number, number], header = ""): string {
  const lines = [header, `LUT_3D_SIZE ${size}`];
  for (let b = 0; b < size; b += 1) for (let g = 0; g < size; g += 1) for (let r = 0; r < size; r += 1) {
    lines.push(color(r / (size - 1), g / (size - 1), b / (size - 1)).map((value) => value.toFixed(6)).join(" "));
  }
  return lines.join("\n");
}
const identity = (r: number, g: number, b: number): [number, number, number] => [r, g, b];
/** Un look «verde vivo»: i verdi si spingono, il resto quasi fermo. */
const vividGreen = (r: number, g: number, b: number): [number, number, number] => [r * 0.95, Math.min(1, g * 1.15 + 0.02), b * 0.9];

const pixels = (...colors: Array<[number, number, number]>) => new Uint8ClampedArray(colors.flatMap(([r, g, b]) => [r, g, b, 255]));

test("parseCube: legge titolo, dimensione e dati, ignora commenti e righe vuote", () => {
  const parsed = parseCube(`# fatto in Photoshop\nTITLE "Image Vivid Green"\n\n${cube(2, identity)}`, "file.cube");
  assert.ok(parsed.ok);
  if (!parsed.ok) return;
  assert.equal(parsed.name, "Image Vivid Green");
  assert.equal(parsed.size, 2);
  assert.equal(parsed.data.length, 2 * 2 * 2 * 3);
  const unnamed = parseCube(cube(2, identity), "Verde.cube");
  assert.ok(unnamed.ok && unnamed.name === "Verde", "senza TITLE il nome è quello del file");
});

test("parseCube: rifiuta file che non sono LUT 3D valide, con un messaggio comprensibile", () => {
  for (const [text, reason] of [
    ["", "vuoto"],
    ["LUT_1D_SIZE 1024\n0 0 0", "LUT 1D"],
    ["LUT_3D_SIZE 2\n0 0 0\n1 1 1", "righe mancanti"],
    [`${cube(2, identity)}\n0.5 0.5 0.5`, "righe in più"],
    ["LUT_3D_SIZE 2\n0 0 x\n" + "0 0 0\n".repeat(7), "numero non valido"],
    ["LUT_3D_SIZE 300\n0 0 0", "griglia enorme"],
    ["LUT_3D_SIZE 1\n0 0 0", "griglia di un punto"],
  ] as const) {
    const parsed = parseCube(text, "x.cube");
    assert.equal(parsed.ok, false, reason);
    if (!parsed.ok) assert.ok(parsed.message.length > 10, `${reason}: messaggio`);
  }
});

test("parseCube: DOMAIN_MIN/MAX diversi da 0-1 riportano l'ingresso sulla scala giusta", () => {
  const parsed = parseCube(`DOMAIN_MIN 0 0 0\nDOMAIN_MAX 2 2 2\n${cube(3, identity)}`, "d.cube");
  assert.ok(parsed.ok);
  if (!parsed.ok) return;
  const look = lookFromCube(parsed);
  const [r] = sampleLook(decodeLook(look), look.size, 0.5, 0.5, 0.5);
  assert.ok(Math.abs(r - 0.25) < 0.01, `a metà scala dell'ingresso 0-2 (0,5 → ${r})`);
});

test("parseCube: le parole chiave con numeri (LUT_3D_INPUT_RANGE di Resolve) si leggono, quelle sconosciute si saltano", () => {
  const parsed = parseCube(`LUT_3D_INPUT_RANGE 0.0 2.0\nLUT_IN_VIDEO_RANGE\n${cube(3, identity)}`, "resolve.cube");
  assert.ok(parsed.ok, parsed.ok ? "" : parsed.message);
  if (!parsed.ok) return;
  assert.deepEqual(parsed.domainMax, [2, 2, 2]);
  const plain = parseCube(`LUT_3D_INPUT_RANGE 0.0 1.0\n${cube(3, identity)}`, "resolve.cube");
  assert.ok(plain.ok);
});

test("lookFromCube: la LUT identità lascia i pixel come sono, anche dopo il passaggio a 16 bit", () => {
  const parsed = parseCube(cube(17, identity), "id.cube");
  assert.ok(parsed.ok);
  if (!parsed.ok) return;
  const look = lookFromCube(parsed);
  const before = pixels([0, 0, 0], [255, 255, 255], [12, 130, 250], [200, 90, 40]);
  const after = new Uint8ClampedArray(before);
  applyLookToPixels(after, decodeLook(look), look.size, 100);
  for (let i = 0; i < before.length; i += 1) assert.ok(Math.abs(after[i] - before[i]) <= 1, `canale ${i}: ${before[i]} → ${after[i]}`);
});

test("lookFromCube: una LUT grande si riduce alla griglia massima senza cambiare il look", () => {
  const parsed = parseCube(cube(65, vividGreen), "big.cube");
  assert.ok(parsed.ok);
  if (!parsed.ok) return;
  const look = lookFromCube(parsed);
  assert.equal(look.size, LOOK_MAX_GRID);
  const lut = decodeLook(look);
  for (const [r, g, b] of [[0.1, 0.5, 0.2], [0.8, 0.3, 0.6], [0.33, 0.66, 0.99]] as const) {
    const got = sampleLook(lut, look.size, r, g, b);
    const want = vividGreen(r, g, b);
    for (let c = 0; c < 3; c += 1) assert.ok(Math.abs(got[c] - want[c]) < 0.004, `${r},${g},${b} canale ${c}: ${got[c]} invece di ${want[c]}`);
  }
});

test("lookFromCube: la stessa LUT ha sempre lo stesso id, una diversa no", () => {
  const a = parseCube(cube(9, vividGreen, 'TITLE "A"'), "a.cube");
  const b = parseCube(cube(9, vividGreen, 'TITLE "B"'), "b.cube");
  const c = parseCube(cube(9, identity), "c.cube");
  assert.ok(a.ok && b.ok && c.ok);
  if (!a.ok || !b.ok || !c.ok) return;
  assert.equal(lookFromCube(a).id, lookFromCube(b).id, "il nome non cambia l'identità della tabella");
  assert.notEqual(lookFromCube(a).id, lookFromCube(c).id);
});

test("applyLookToPixels: l'intensità mescola foto e look (0 = foto, 100 = look pieno, 50 = a metà)", () => {
  const parsed = parseCube(cube(17, vividGreen), "g.cube");
  assert.ok(parsed.ok);
  if (!parsed.ok) return;
  const look = lookFromCube(parsed);
  const lut = decodeLook(look);
  const base = pixels([100, 120, 140]);
  const full = new Uint8ClampedArray(base); applyLookToPixels(full, lut, look.size, 100);
  const half = new Uint8ClampedArray(base); applyLookToPixels(half, lut, look.size, 50);
  const none = new Uint8ClampedArray(base); applyLookToPixels(none, lut, look.size, 0);
  assert.deepEqual([...none], [...base]);
  assert.ok(full[1] > base[1] + 10, "il verde sale");
  for (let c = 0; c < 3; c += 1) assert.ok(Math.abs(half[c] - (base[c] + full[c]) / 2) <= 1, `canale ${c} a metà`);
  assert.equal(full[3], 255, "la trasparenza non cambia");
});

test("sanitizeLookAmount: 0-100, numeri strani tornano al valore pieno", () => {
  assert.equal(sanitizeLookAmount(150), 100);
  assert.equal(sanitizeLookAmount(-3), 0);
  assert.equal(sanitizeLookAmount(Number.NaN), 100);
  assert.equal(sanitizeLookAmount(42.4), 42);
});

test("setColorLook: applica, cambia intensità, toglie; il progetto tiene solo i look usati", () => {
  const parsed = parseCube(cube(5, vividGreen), "g.cube");
  assert.ok(parsed.ok);
  if (!parsed.ok) return;
  const look = lookFromCube(parsed);
  const project = makeProject(4);
  const [a, b] = project.assets.map((asset) => asset.id);

  const applied = setColorLook(project, [a, b], look, 80);
  assert.notEqual(applied, project);
  assert.equal(applied.colorLooks?.length, 1);
  assert.deepEqual(applied.assets.find((asset) => asset.id === a)?.colorLook, { lookId: look.id, amount: 80 });
  assertProjectInvariants(applied);

  assert.equal(setColorLook(applied, [a, b], look, 80), applied, "nessun cambiamento = stesso progetto");

  const softer = setColorLook(applied, [a], look, 30);
  assert.equal(softer.assets.find((asset) => asset.id === a)?.colorLook?.amount, 30);
  assert.equal(softer.colorLooks?.length, 1, "il look non si duplica");

  const oneOff = setColorLook(softer, [a], undefined, 0);
  assert.equal(oneOff.assets.find((asset) => asset.id === a)?.colorLook, undefined);
  assert.equal(oneOff.colorLooks?.length, 1, "b usa ancora il look");

  const allOff = setColorLook(oneOff, [b], undefined, 0);
  assert.equal(allOff.colorLooks, undefined, "nessuna foto lo usa più: esce dal progetto");
  assert.equal(removeUnusedLooks(allOff), allOff);
});

test("file album: i look e le foto che li usano si salvano e si rileggono; riferimenti e tabelle rovinate vengono rifiutati", () => {
  const parsed = parseCube(cube(5, vividGreen, 'TITLE "Image Vivid Green"'), "g.cube");
  assert.ok(parsed.ok);
  if (!parsed.ok) return;
  const look = lookFromCube(parsed);
  const project = setColorLook(makeProject(3), [makeProject(3).assets[0].id], look, 65);
  const reread = parseAlbumProject(serializeAlbumProject(project));
  assert.deepEqual(reread.colorLooks, project.colorLooks);
  assert.deepEqual(reread.assets[0].colorLook, { lookId: look.id, amount: 65 });

  const broken = (mutate: (raw: Record<string, any>) => void) => {
    const raw = JSON.parse(serializeAlbumProject(project));
    mutate(raw.project ?? raw);
    return JSON.stringify(raw);
  };
  assert.throws(() => parseAlbumProject(broken((p) => { p.assets[0].colorLook.lookId = "manca"; })), "look che non esiste");
  assert.throws(() => parseAlbumProject(broken((p) => { p.assets[0].colorLook.amount = 300; })), "intensità fuori scala");
  assert.throws(() => parseAlbumProject(broken((p) => { p.colorLooks[0].table = "AAAA"; })), "tabella troncata");
  assert.throws(() => parseAlbumProject(broken((p) => { p.colorLooks[0].size = 400; })), "griglia impossibile");
});
