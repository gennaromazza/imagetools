import type { ContextMenuParams, MenuItemConstructorOptions } from "electron";

/**
 * Menu del tasto destro nei campi di testo, con il controllo ortografico italiano di Electron (Chromium):
 * suggerimenti per la parola sottolineata, «Aggiungi al dizionario» e le voci di modifica. Fuori dai campi non c'è menu.
 */

export type EditMenuParams = Pick<ContextMenuParams, "isEditable" | "misspelledWord" | "dictionarySuggestions" | "editFlags">;

export interface EditMenuActions {
  replace: (word: string) => void;
  addToDictionary: (word: string) => void;
}

export const MAX_SUGGESTIONS = 5;

export function buildEditMenuTemplate(params: EditMenuParams, actions: EditMenuActions): MenuItemConstructorOptions[] {
  if (!params.isEditable) return [];
  const menu: MenuItemConstructorOptions[] = [];
  const word = params.misspelledWord;
  if (word) {
    const suggestions = params.dictionarySuggestions.slice(0, MAX_SUGGESTIONS);
    if (suggestions.length === 0) menu.push({ label: "Nessun suggerimento", enabled: false });
    for (const suggestion of suggestions) menu.push({ label: suggestion, click: () => actions.replace(suggestion) });
    menu.push({ label: "Aggiungi al dizionario", click: () => actions.addToDictionary(word) }, { type: "separator" });
  }
  const flags = params.editFlags;
  menu.push(
    { label: "Annulla", role: "undo", enabled: flags.canUndo },
    { label: "Ripeti", role: "redo", enabled: flags.canRedo },
    { type: "separator" },
    { label: "Taglia", role: "cut", enabled: flags.canCut },
    { label: "Copia", role: "copy", enabled: flags.canCopy },
    { label: "Incolla", role: "paste", enabled: flags.canPaste },
    { type: "separator" },
    { label: "Seleziona tutto", role: "selectAll", enabled: flags.canSelectAll },
  );
  return menu;
}

/** Su macOS il correttore è quello del sistema e riconosce la lingua da solo: lì la lingua non si imposta. */
export function spellCheckerLanguagesFor(platform: NodeJS.Platform): string[] | null {
  return platform === "darwin" ? null : ["it-IT"];
}
