import { test } from "node:test";
import assert from "node:assert/strict";
import { CONTACT_SHEET, gridLayout, MAX_IMAGE_SIDE } from "./imaging";

test("gridLayout: 25 celle in 5 colonne con lo spazio per l'etichetta", () => {
  const cells = gridLayout(25, 5, 300, 300, 24);
  assert.equal(cells.length, 25);
  assert.deepEqual(cells[24], { x: 1200, y: 4 * 324, w: 300, h: 300 });
  assert.deepEqual(cells[5], { x: 0, y: 324, w: 300, h: 300 });
});

test("il provino di 25 foto resta entro il lato massimo per l'AI", () => {
  const { columns, cell, label } = CONTACT_SHEET;
  const rows = Math.ceil(25 / columns);
  assert.ok(columns * cell <= MAX_IMAGE_SIDE);
  assert.ok(rows * (cell + label) <= MAX_IMAGE_SIDE);
  assert.equal(MAX_IMAGE_SIDE, 1568);
});

test("spreadSheetSize: 8 spread entrano interi per pagine quadrate e verticali", async () => {
  const { spreadSheetSize } = await import("./imaging");
  for (const spreadAspect of [2, 1.5, 80 / 30]) {
    const size = spreadSheetSize(8, spreadAspect);
    assert.ok(size.width <= MAX_IMAGE_SIDE && size.height <= MAX_IMAGE_SIDE, `aspetto ${spreadAspect}: ${size.width}×${size.height}`);
    assert.equal(size.rows * size.columns >= 8, true);
    assert.ok(Math.abs(size.tileW / size.tileH - spreadAspect) < 0.02);
  }
  assert.equal(spreadSheetSize(1, 2).columns, 1);
});
