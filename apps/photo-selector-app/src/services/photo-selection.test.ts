import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  findLassoHitIds,
  pickSelectionAnchor,
  resolveClassificationTargetIds,
  resolveLassoSelection,
  resolveRangeSelection,
  resolveShiftArrowSelection,
  shouldSelectAllVisible,
  type LassoRect,
} from "./photo-selection.js";

// Griglia 3 colonne, card 100x100 senza spazi: a=(0,0) b=(100,0) c=(200,0) d=(0,100) ...
function gridRects(ids: string[], columns = 3): Map<string, LassoRect> {
  const rects = new Map<string, LassoRect>();
  ids.forEach((id, index) => {
    const left = (index % columns) * 100;
    const top = Math.floor(index / columns) * 100;
    rects.set(id, { left, top, right: left + 100, bottom: top + 100 });
  });
  return rects;
}

const ids = ["a", "b", "c", "d", "e", "f"];

describe("lasso", () => {
  it("restringere il rettangolo toglie le foto che non tocca più", () => {
    const rects = gridRects(ids);
    const wide = findLassoHitIds(rects, { left: 10, top: 10, right: 290, bottom: 190 });
    assert.deepEqual([...wide].sort(), ids);
    const narrow = findLassoHitIds(rects, { left: 10, top: 10, right: 90, bottom: 90 });
    assert.deepEqual([...narrow], ["a"]);
  });

  it("senza modificatori sostituisce la selezione, anche se non tocca nulla", () => {
    assert.deepEqual(resolveLassoSelection(["x", "y"], new Set(["a"]), false), ["a"]);
    assert.deepEqual(resolveLassoSelection(["x", "y"], new Set(), false), []);
  });

  it("con Maiusc o Ctrl aggiunge senza duplicare", () => {
    assert.deepEqual(resolveLassoSelection(["x", "a"], new Set(["a", "b"]), true), ["x", "a", "b"]);
  });
});

describe("Maiusc+click", () => {
  it("sostituisce la selezione precedente con il nuovo intervallo, in entrambe le direzioni", () => {
    assert.deepEqual(resolveRangeSelection(["a", "b"], ids, 2, 4, false), ["c", "d", "e"]);
    assert.deepEqual(resolveRangeSelection(["a", "b"], ids, 4, 2, false), ["c", "d", "e"]);
  });

  it("con Ctrl/Cmd+Maiusc aggiunge l'intervallo senza duplicare", () => {
    assert.deepEqual(resolveRangeSelection(["a", "c"], ids, 2, 3, true), ["a", "c", "d"]);
  });

  it("ignora un'ancora o una foto non più visibile", () => {
    assert.equal(resolveRangeSelection(["a"], ids, -1, 3, false), null);
    assert.equal(resolveRangeSelection(["a"], ids, 1, -1, false), null);
  });
});

describe("Ctrl+A", () => {
  it("seleziona le foto visibili, poi le deseleziona quando lo sono già tutte", () => {
    assert.equal(shouldSelectAllVisible(ids, new Set()), true);
    assert.equal(shouldSelectAllVisible(ids, new Set(["a", "b"])), true);
    assert.equal(shouldSelectAllVisible(ids, new Set(ids)), false);
    assert.equal(shouldSelectAllVisible(ids, new Set([...ids, "nascosta"])), false);
  });

  it("non considera «tutte selezionate» una griglia vuota", () => {
    assert.equal(shouldSelectAllVisible([], new Set(["a"])), true);
  });
});

describe("focus dopo lasso o Ctrl+A", () => {
  it("tiene il focus se la foto è nella nuova selezione, altrimenti la prima visibile selezionata", () => {
    assert.equal(pickSelectionAnchor(new Set(["b", "c"]), ids, "c"), "c");
    assert.equal(pickSelectionAnchor(new Set(["b", "c"]), ids, "a"), "b");
    assert.equal(pickSelectionAnchor(new Set(["b", "c"]), ids, null), "b");
    assert.equal(pickSelectionAnchor(new Set(), ids, "a"), null);
  });
});

describe("destinatari delle scorciatoie di classificazione", () => {
  it("con più foto selezionate e il focus su una di loro vale tutta la selezione", () => {
    assert.deepEqual(resolveClassificationTargetIds(["a", "b", "c"], "b"), ["a", "b", "c"]);
    assert.deepEqual(resolveClassificationTargetIds(["a", "b", "c"], null), ["a", "b", "c"]);
  });

  it("con il focus su una foto fuori dalla selezione vale solo quella foto (prova dal vivo: P toglieva il Pick alle selezionate)", () => {
    assert.deepEqual(resolveClassificationTargetIds(["a", "b"], "c"), ["c"]);
    assert.deepEqual(resolveClassificationTargetIds(["a", "b", "c"], "f"), ["f"]);
  });

  it("con una sola foto selezionata vale la foto col focus (frecce + tasto)", () => {
    assert.deepEqual(resolveClassificationTargetIds(["a"], "b"), ["b"]);
    assert.deepEqual(resolveClassificationTargetIds([], "b"), ["b"]);
  });

  it("senza focus usa la selezione, senza niente non fa nulla", () => {
    assert.deepEqual(resolveClassificationTargetIds(["a"], null), ["a"]);
    assert.deepEqual(resolveClassificationTargetIds([], null), []);
  });
});

describe("Maiusc+frecce", () => {
  const grid = ["a", "b", "c", "d", "e", "f", "g"];

  it("estende dall'ancora alla nuova foto e l'ancora non si sposta", () => {
    assert.deepEqual(resolveShiftArrowSelection(grid, "b", "b", 2), { selection: ["b", "c"], anchorId: "b" });
    assert.deepEqual(resolveShiftArrowSelection(grid, "b", "c", 5), { selection: ["b", "c", "d", "e", "f"], anchorId: "b" });
  });

  it("tornando indietro oltre l'ancora seleziona dall'altra parte, senza foto avanzate", () => {
    assert.deepEqual(resolveShiftArrowSelection(grid, "d", "f", 1), { selection: ["b", "c", "d"], anchorId: "d" });
  });

  it("senza ancora visibile parte dalla foto col focus, poi dalla nuova", () => {
    assert.deepEqual(resolveShiftArrowSelection(grid, "zz", "c", 3), { selection: ["c", "d"], anchorId: "c" });
    assert.deepEqual(resolveShiftArrowSelection(grid, null, null, 0), { selection: ["a"], anchorId: "a" });
  });

  it("fuori dalla griglia non fa nulla", () => {
    assert.equal(resolveShiftArrowSelection(grid, "a", "a", 99), null);
    assert.equal(resolveShiftArrowSelection([], null, null, 0), null);
  });
});
