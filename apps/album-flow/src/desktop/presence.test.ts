import { test } from "node:test";
import assert from "node:assert/strict";
import { findMissing } from "./presence";

const noWait = async () => undefined;
const entries = (count: number) => Array.from({ length: count }, (_, index) => ({ id: `a${index}`, path: `Z:\\x\\${index}.jpg` }));

test("foto mancanti: solo quelle che il disco non trova per due volte di fila", async () => {
  let call = 0;
  // Al primo giro la rete «perde» la foto 3 (risposta lenta), al secondo la trova.
  const stat = async (paths: string[]) => { call += 1; return paths.filter((path) => !path.endsWith("\\7.jpg") && !(call === 1 && path.endsWith("\\3.jpg"))).map((absolutePath) => ({ absolutePath })); };
  const missing = await findMissing(entries(10), stat, { wait: noWait });
  assert.deepEqual([...(missing ?? [])], ["a7"]);
});

test("foto mancanti: blocchi piccoli, mai centinaia di richieste in rete nello stesso istante", async () => {
  const sizes: number[] = [];
  const stat = async (paths: string[]) => { sizes.push(paths.length); return paths.map((absolutePath) => ({ absolutePath })); };
  assert.equal((await findMissing(entries(130), stat, { wait: noWait }))?.size, 0);
  assert.ok(Math.max(...sizes) <= 48);
  assert.equal(sizes.reduce((sum, size) => sum + size, 0), 130, "nessun secondo giro se non manca nulla");
});

test("foto mancanti: un errore del disco non diventa un avviso", async () => {
  const stat = async () => { throw new Error("rete"); };
  assert.equal((await findMissing(entries(5), stat, { wait: noWait }))?.size, 0);
  let call = 0;
  const flaky = async (paths: string[]) => { call += 1; if (call > 1) throw new Error("rete"); return paths.slice(1).map((absolutePath) => ({ absolutePath })); };
  assert.equal((await findMissing(entries(3), flaky, { wait: noWait }))?.size, 0, "secondo controllo fallito: nessuna certezza");
});

test("foto mancanti: si può interrompere (album chiuso nel frattempo)", async () => {
  const stat = async (paths: string[]) => paths.map((absolutePath) => ({ absolutePath }));
  assert.equal(await findMissing(entries(100), stat, { wait: noWait, alive: () => false }), null);
});
