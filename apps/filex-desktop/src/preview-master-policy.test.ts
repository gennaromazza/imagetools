import assert from "node:assert/strict";
import test from "node:test";
import {
  PREVIEW_MASTER_DIMENSION,
  canDeriveFromPreviewMaster,
  shouldBuildPreviewMaster,
} from "./preview-master-policy.js";

const KEY = "E:\\2026\\Sposi\\A.jpg|20123456:1764000000000";

test("master locale: le taglie minori si ricavano dalla copia a 2400 px, mai quelle uguali o maggiori", () => {
  assert.equal(PREVIEW_MASTER_DIMENSION, 2400);
  for (const size of [200, 360, 720, 1400]) assert.equal(canDeriveFromPreviewMaster(size, KEY, true), true, String(size));
  assert.equal(canDeriveFromPreviewMaster(2400, KEY, true), false, "la master è già quella taglia");
  assert.equal(canDeriveFromPreviewMaster(4000, KEY, true), false, "una copia ridotta non può dare più dettaglio");
  assert.equal(canDeriveFromPreviewMaster(0, KEY, true), false);
});

test("master locale: serve un'impronta del file (dimensione e data), altrimenti una foto modificata resterebbe vecchia", () => {
  assert.equal(canDeriveFromPreviewMaster(200, undefined, true), false);
  assert.equal(canDeriveFromPreviewMaster(200, "", true), false);
});

test("master locale: si crea solo per le foto pesanti, dove rileggere l'originale costa davvero", () => {
  assert.equal(shouldBuildPreviewMaster(20 * 1024 * 1024, 200, KEY, true), true);
  assert.equal(shouldBuildPreviewMaster(1024 * 1024, 200, KEY, true), false, "un JPG leggero si rilegge senza problemi");
  assert.equal(shouldBuildPreviewMaster(20 * 1024 * 1024, 2400, KEY, true), false);
  assert.equal(shouldBuildPreviewMaster(20 * 1024 * 1024, 200, undefined, true), false);
});

test("master locale: solo su richiesta esplicita (Album Flow); Selector e altri tool tornano alla miniatura diretta, circa 3 volte più veloce", () => {
  for (const requested of [false, undefined]) {
    assert.equal(canDeriveFromPreviewMaster(320, KEY, requested), false, String(requested));
    assert.equal(shouldBuildPreviewMaster(20 * 1024 * 1024, 320, KEY, requested), false, String(requested));
  }
  assert.equal(shouldBuildPreviewMaster(20 * 1024 * 1024, 320, KEY, true), true);
});
