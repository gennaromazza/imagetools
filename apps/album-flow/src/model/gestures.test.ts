import { test } from "node:test";
import assert from "node:assert/strict";
import { areaIndexAt, arrowIntent, deleteTargets, dividerRatioAt, DIVIDER_MOVE_PX, isPrimaryButton, pointerTravelled, togglePicked } from "./gestures";

test("frecce: su una pagina libera senza foto da spostare non rimescolano il layout fatto a mano", () => {
  assert.equal(arrowIntent({ key: "ArrowUp", cropMode: false, movable: false, areaFree: true }), "explain-free");
  assert.equal(arrowIntent({ key: "ArrowDown", cropMode: false, movable: false, areaFree: true }), "explain-free");
  assert.equal(arrowIntent({ key: "ArrowUp", cropMode: false, movable: false, areaFree: false }), "shuffle", "pagina automatica: resta Mescola");
  assert.equal(arrowIntent({ key: "ArrowLeft", cropMode: false, movable: false, areaFree: true }), "navigate", "sinistra e destra restano la navigazione");
});

test("frecce: con foto libere scelte spostano le foto", () => {
  for (const key of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]) assert.equal(arrowIntent({ key, cropMode: false, movable: true, areaFree: true }), "nudge");
});

test("frecce: durante il ritaglio muovono l'inquadratura, mai lo spread né il layout", () => {
  for (const key of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]) {
    assert.equal(arrowIntent({ key, cropMode: true, movable: false, areaFree: false }), "pan");
    assert.equal(arrowIntent({ key, cropMode: true, movable: true, areaFree: true }), "pan");
  }
});

test("selezione multipla: togliendo una foto da due resta selezionata l'altra", () => {
  const two = togglePicked({ selected: "a", picked: [] }, "b");
  assert.deepEqual(two, { selected: null, picked: ["a", "b"] }, "con due foto scelte non c'è una foto singola selezionata");
  assert.deepEqual(togglePicked(two, "a"), { selected: "b", picked: [] }, "tolta A resta B, non A");
  assert.deepEqual(togglePicked(two, "c"), { selected: null, picked: ["a", "b", "c"] });
});

test("selezione multipla: la prima foto scelta è una selezione normale, togliendola non resta nulla", () => {
  const one = togglePicked({ selected: null, picked: [] }, "a");
  assert.deepEqual(one, { selected: "a", picked: [] });
  assert.deepEqual(togglePicked(one, "a"), { selected: null, picked: [] });
});

test("Canc: vale per tutte le foto scelte, non solo per la prima", () => {
  assert.deepEqual(deleteTargets({ selected: null, picked: ["a", "b", "c"] }), ["a", "b", "c"]);
  assert.deepEqual(deleteTargets({ selected: "a", picked: [] }), ["a"]);
  assert.deepEqual(deleteTargets({ selected: null, picked: [] }), []);
  assert.deepEqual(deleteTargets({ selected: "a", picked: ["a", "b"] }), ["a", "b"], "nessun doppione");
});

test("separatore: un clic senza trascinare non conta come spostamento", () => {
  assert.equal(pointerTravelled({ x: 100, y: 100 }, { x: 101, y: 101 }, DIVIDER_MOVE_PX), false);
  assert.equal(pointerTravelled({ x: 100, y: 100 }, { x: 100 + DIVIDER_MOVE_PX + 1, y: 100 }, DIVIDER_MOVE_PX), true);
});

test("separatore: preso fuori centro non salta, parte da dov'è", () => {
  // Separatore a metà di un ramo largo 200 mm che parte da 10, con 4 mm di spazio: il centro della linea è a 110.
  const divider = { start: 10, gap: 4, span: 196 };
  const center = 110;
  const grab = 3; // preso 3 mm a destra del centro
  assert.ok(Math.abs(dividerRatioAt({ ...divider, position: center + grab, grabOffset: grab, snap: false })! - 0.5) < 1e-9, "senza muovere il mouse il rapporto resta quello di prima");
  const moved = dividerRatioAt({ ...divider, position: center + grab + 19.6, grabOffset: grab, snap: false });
  assert.ok(Math.abs(moved! - 0.6) < 1e-9, "poi segue il mouse di quanto si è mosso");
});

test("separatore: aggancio a metà e ai terzi, limiti rispettati", () => {
  const divider = { start: 0, gap: 0, span: 300, grabOffset: 0 };
  assert.equal(dividerRatioAt({ ...divider, position: 151, snap: true }), 0.5);
  assert.ok(Math.abs(dividerRatioAt({ ...divider, position: 151, snap: false })! - 151 / 300) < 1e-9, "Alt: senza aggancio");
  assert.equal(dividerRatioAt({ ...divider, position: -50, snap: true }), 0.08);
  assert.equal(dividerRatioAt({ ...divider, position: 500, snap: true }), 0.92);
  assert.equal(dividerRatioAt({ ...divider, span: 0, position: 10, snap: true }), null);
});

test("pagina attiva: il clic sullo sfondo attiva la pagina sotto il puntatore", () => {
  const pages = [{ x: 0, y: 0, w: 300, h: 300 }, { x: 300, y: 0, w: 300, h: 300 }];
  assert.equal(areaIndexAt(pages, 450, 150, 0), 1);
  assert.equal(areaIndexAt(pages, 20, 150, 1), 0);
  assert.equal(areaIndexAt(pages, 900, 150, 1), 1, "fuori da ogni pagina resta quella di prima");
});

test("solo il tasto principale del mouse avvia un gesto", () => {
  assert.equal(isPrimaryButton({ button: 0 }), true);
  assert.equal(isPrimaryButton({ button: 2 }), false, "tasto destro: apre il menu, non sposta");
  assert.equal(isPrimaryButton({ button: 1 }), false);
});
