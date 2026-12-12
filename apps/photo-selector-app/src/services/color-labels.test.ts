import assert from "node:assert/strict";
import test from "node:test";
import type { ImageAsset } from "@photo-tools/shared-types";
import { matchesPhotoFilters, resolvePhotoClassificationShortcut } from "./photo-classification";
import { resolveClassificationTargetIds } from "./photo-selection";

const ctrl = (code: string, key = code.replace(/^(Digit|Numpad)/, "")) =>
  resolvePhotoClassificationShortcut({ key, code, ctrlKey: true });

test("colori da tastiera: Ctrl/Cmd+6-9 e V assegnano, Ctrl+0 toglie, anche dal tastierino", () => {
  assert.deepEqual(ctrl("Digit6"), { colorLabel: "red" });
  assert.deepEqual(ctrl("Digit7"), { colorLabel: "yellow" });
  assert.deepEqual(ctrl("Digit8"), { colorLabel: "green" });
  assert.deepEqual(ctrl("Digit9"), { colorLabel: "blue" });
  assert.deepEqual(ctrl("KeyV", "v"), { colorLabel: "purple" });
  assert.deepEqual(ctrl("Digit0"), { colorLabel: null });
  assert.deepEqual(ctrl("Numpad6"), { colorLabel: "red" });
  assert.deepEqual(resolvePhotoClassificationShortcut({ key: "6", code: "Digit6", metaKey: true }), { colorLabel: "red" });
});

test("colori da tastiera: senza Ctrl il 6 non colora e il tasto tenuto premuto non ripete", () => {
  assert.equal(resolvePhotoClassificationShortcut({ key: "6", code: "Digit6" }), null);
  assert.equal(resolvePhotoClassificationShortcut({ key: "6", code: "Digit6", ctrlKey: true, repeat: true }), null);
  // Con il layout italiano Maiusc+6 dà «&»: il codice fisico del tasto resta Digit6.
  assert.deepEqual(resolvePhotoClassificationShortcut({ key: "&", code: "Digit6", ctrlKey: true }), { colorLabel: "red" });
});

test("colori sulla foto giusta: con il cursore fuori dalla selezione il colore va solo a quella foto", () => {
  assert.deepEqual(resolveClassificationTargetIds(["a", "b"], "c"), ["c"]);
  assert.deepEqual(resolveClassificationTargetIds(["a", "b"], "b"), ["a", "b"]);
});

const photo = (id: string, colorLabel: ImageAsset["colorLabel"], pickStatus: ImageAsset["pickStatus"] = "unmarked") =>
  ({ id, fileName: `${id}.jpg`, colorLabel, pickStatus, rating: 0 }) as ImageAsset;

const photos = [photo("rossa", "red"), photo("gialla", "yellow"), photo("senza", null), photo("rossa-pick", "red", "picked")];
const visible = (colorLabel: "all" | "red" | "yellow" | "green" | "blue" | "purple", pickStatus: "all" | "picked" = "all") =>
  photos.filter((asset) => matchesPhotoFilters(asset, { pickStatus, colorLabel, ratingFilter: "any" })).map((asset) => asset.id);

test("filtro colori: mostra solo le foto di quel colore, «tutti» le mostra tutte", () => {
  assert.deepEqual(visible("all"), ["rossa", "gialla", "senza", "rossa-pick"]);
  assert.deepEqual(visible("red"), ["rossa", "rossa-pick"]);
  assert.deepEqual(visible("yellow"), ["gialla"]);
  assert.deepEqual(visible("green"), []);
});

test("filtro colori insieme allo stato: rosso + Pick mostra solo le rosse con Pick", () => {
  assert.deepEqual(visible("red", "picked"), ["rossa-pick"]);
});
