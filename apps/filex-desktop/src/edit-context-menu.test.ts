import { test } from "node:test";
import assert from "node:assert/strict";
import { buildEditMenuTemplate, spellCheckerLanguagesFor, type EditMenuParams } from "./edit-context-menu.js";

const allowed = { canUndo: true, canRedo: true, canCut: true, canCopy: true, canPaste: true, canSelectAll: true, canDelete: true, canEditRichly: false };

function params(overrides: Partial<EditMenuParams> = {}): EditMenuParams {
  return { isEditable: true, misspelledWord: "", dictionarySuggestions: [], editFlags: allowed, ...overrides };
}

function spy() {
  const calls: string[] = [];
  return { calls, actions: { replace: (word: string) => calls.push(`sostituisci:${word}`), addToDictionary: (word: string) => calls.push(`dizionario:${word}`) } };
}

test("parola sbagliata: al massimo 5 suggerimenti, poi «Aggiungi al dizionario» e le voci di modifica in italiano", () => {
  const { calls, actions } = spy();
  const menu = buildEditMenuTemplate(params({ misspelledWord: "matrimonoi", dictionarySuggestions: ["matrimoni", "matrimonio", "matrimonia", "matrimonie", "matrimono", "matrimonii", "matrimonioo"] }), actions);
  const labels = menu.map((item) => item.type === "separator" ? "—" : item.label);
  assert.deepEqual(labels, ["matrimoni", "matrimonio", "matrimonia", "matrimonie", "matrimono", "Aggiungi al dizionario", "—", "Annulla", "Ripeti", "—", "Taglia", "Copia", "Incolla", "—", "Seleziona tutto"]);
  (menu[1].click as () => void)();
  (menu[5].click as () => void)();
  assert.deepEqual(calls, ["sostituisci:matrimonio", "dizionario:matrimonoi"]);
  assert.deepEqual(menu.filter((item) => item.role).map((item) => item.role), ["undo", "redo", "cut", "copy", "paste", "selectAll"]);
});

test("parola sbagliata senza suggerimenti: «Nessun suggerimento» disattivato", () => {
  const menu = buildEditMenuTemplate(params({ misspelledWord: "Xyzzq" }), spy().actions);
  assert.equal(menu[0].label, "Nessun suggerimento");
  assert.equal(menu[0].enabled, false);
  assert.equal(menu[1].label, "Aggiungi al dizionario");
});

test("parola giusta: solo le voci di modifica, attive secondo quello che il campo permette", () => {
  const menu = buildEditMenuTemplate(params({ editFlags: { ...allowed, canUndo: false, canCut: false, canCopy: false } }), spy().actions);
  assert.equal(menu[0].label, "Annulla");
  const enabled = Object.fromEntries(menu.filter((item) => item.role).map((item) => [item.label, item.enabled]));
  assert.deepEqual(enabled, { Annulla: false, Ripeti: true, Taglia: false, Copia: false, Incolla: true, "Seleziona tutto": true });
});

test("fuori dai campi di testo nessun menu: restano quelli di Album Flow", () => {
  assert.deepEqual(buildEditMenuTemplate(params({ isEditable: false, misspelledWord: "matrimonoi", dictionarySuggestions: ["matrimonio"] }), spy().actions), []);
});

test("lingua del correttore: italiano su Windows e Linux, nessuna impostazione su macOS (decide il sistema)", () => {
  assert.deepEqual(spellCheckerLanguagesFor("win32"), ["it-IT"]);
  assert.deepEqual(spellCheckerLanguagesFor("linux"), ["it-IT"]);
  assert.equal(spellCheckerLanguagesFor("darwin"), null);
});
