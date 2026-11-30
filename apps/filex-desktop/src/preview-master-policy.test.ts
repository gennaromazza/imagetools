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
  for (const size of [200, 360, 720, 1400]) assert.equal(canDeriveFromPreviewMaster(size, KEY), true, String(size));
  assert.equal(canDeriveFromPreviewMaster(2400, KEY), false, "la master è già quella taglia");
  assert.equal(canDeriveFromPreviewMaster(4000, KEY), false, "una copia ridotta non può dare più dettaglio");
  assert.equal(canDeriveFromPreviewMaster(0, KEY), false);
});

test("master locale: serve un'impronta del file (dimensione e data), altrimenti una foto modificata resterebbe vecchia", () => {
  assert.equal(canDeriveFromPreviewMaster(200, undefined), false);
  assert.equal(canDeriveFromPreviewMaster(200, ""), false);
});

test("master locale: si crea solo per le foto pesanti, dove rileggere l'originale costa davvero", () => {
  assert.equal(shouldBuildPreviewMaster(20 * 1024 * 1024, 200, KEY), true);
  assert.equal(shouldBuildPreviewMaster(1024 * 1024, 200, KEY), false, "un JPG leggero si rilegge senza problemi");
  assert.equal(shouldBuildPreviewMaster(20 * 1024 * 1024, 2400, KEY), false);
  assert.equal(shouldBuildPreviewMaster(20 * 1024 * 1024, 200, undefined), false);
});
