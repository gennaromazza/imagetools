# Ortografia e data dell'evento — piano di implementazione

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Data dell'evento scelta fra i giorni delle foto, che compila i template e segnala date sbagliate nei testi; controllo ortografico italiano nei campi di Album Flow.

**Architecture:** Un modulo puro `apps/album-flow/src/model/eventDate.ts` (indizi, riconoscimento e sostituzione delle date) usato da `design.ts` (template), `preflight.ts` (avvisi) e dall'interfaccia (riquadro e dialogo nel pannello Testo). Ortografia nel processo principale Electron con un modulo puro `apps/filex-desktop/src/edit-context-menu.ts` per il menu.

**Tech Stack:** TypeScript, React 19, Electron 41, `tsx --test`.

**Spec:** `docs/superpowers/specs/2026-12-01-album-flow-ortografia-data-evento-design.md`

## Global Constraints

- Campi nuovi tutti opzionali: `AlbumProjectV2.eventDate?: string` (`YYYY-MM-DD`), `eventDateIgnored?: string[]`, `AlbumAssetV2.cameraModel?: string`.
- Scatti 00:00–04:59 al giorno prima se quel giorno ha scatti. Giorno candidato: ≥ 5 foto o ≥ 2% delle foto datate. Date dei file solo se nessuna foto ha EXIF.
- Cartella: ultimi tre livelli; formati `YYYY-MM-DD`, `YYYY_MM_DD`, `YYYYMMDD`, `DD-MM-YYYY`, `DD.MM.YYYY`, `DD_MM_YYYY`, `D mese YYYY`, `D mes YYYY`; anno 1990–2100; solo date esistenti.
- Stagioni meteorologiche: dic–feb inverno, mar–mag primavera, giu–ago estate, set–nov autunno.
- Gli orari («16.30», «ore 17.10») non sono date.
- Ortografia solo per il tool `album-flow`; `setSpellCheckerLanguages` saltato su macOS; massimo 5 suggerimenti.
- Avvisi mai bloccanti (livello `warning` in preflight).

## Review Focus

1. Testo con orario e data insieme («26.09.2026 · ore 16.30»): solo la data cambia.
2. Matrimonio che finisce alle 2 di notte: un solo giorno, non due candidati.
3. Progetto vecchio senza `cameraModel` né `eventDate`: si apre e funziona, nessun avviso.
4. Anno da solo dentro un numero più lungo o un numero di pagina («— 12 —», «120 foto»): non è una data.
5. «Va bene così» su un testo: l'avviso non ricompare, anche dopo il salvataggio e la riapertura.

---

### Task 1: modulo `eventDate.ts` (indizi e date nei testi)

**Files:** Create `apps/album-flow/src/model/eventDate.ts`, `apps/album-flow/src/model/eventDate.test.ts`.

**Produces:**
- `type IsoDay = string`
- `interface DayCandidate { day: IsoDay; photos: number; firstMs: number | null; lastMs: number | null; cameras: string[]; sampleAssetIds: string[]; fromFolder: boolean; fromFiles: boolean; clockShift?: { camera: string; days: number } }`
- `interface EventDateClues { candidates: DayCandidate[]; suggested: IsoDay | null; folderDay: IsoDay | null; clear: boolean }`
- `eventDateClues(project: Project): EventDateClues` — candidati ordinati per foto decrescenti; `clear` = un solo candidato.
- `folderDay(path: string): IsoDay | null`
- `interface DateMention { start: number; end: number; raw: string; kind: "day" | "monthYear" | "season" | "year"; day?: IsoDay; year: number; month?: number; season?: string }`
- `findDates(text: string): DateMention[]`
- `fillEventDate(text: string, day: IsoDay): string` — ogni data riscritta nel formato in cui era (giorno della settimana incluso, maiuscole iniziali conservate).
- `mentionMatches(mention: DateMention, day: IsoDay): boolean`
- `interface DateMismatch { key: string; spreadId: string; spreadIndex: number; overlayId: string; raw: string; replacement: string }`
- `textDateMismatches(project: Project): DateMismatch[]` — vuoto senza `eventDate`; salta le chiavi in `eventDateIgnored` (chiave `overlayId|raw`).
- `formatEventDay(day: IsoDay): string` («sabato 26 settembre 2026»).

- [ ] Test: anteprima 10/09 (38 foto) + evento 26/09 (412) → due candidati, suggerito 26/09, `clear` false; festa fino alle 01:30 → un candidato; X-T3 tutta il 25/09 e le altre il 26/09 → candidato 25/09 con `clockShift`; cartella `2026-09-26 Elena e Marco`, `20260926`, `26.09.2026`, `26 settembre 2026`, `99999999` nulla; nessun EXIF → date dei file con `fromFiles`; `findDates` su tutti i testi dei template di `typography.ts`; orari e «— 12 —» ignorati; `fillEventDate` per ogni formato; mismatches con ignorati.
- [ ] Verifica che fallisca, implementa, verifica che passi: `npx tsx --test apps/album-flow/src/model/eventDate.test.ts`.
- [ ] Commit.

### Task 2: schema, importazione, template, preflight, portabilità

**Files:** Modify `packages/shared-types/src/album-flow-v2.ts` (+ `.d.ts` se presente), `apps/album-flow/src/model/import.ts`, `apps/album-flow/src/desktop/importer.ts`, `apps/album-flow/src/model/design.ts` (`NewTextOptions.eventDate?: IsoDay`, applicato da `addTextStack`/`addTextOverlay` al testo d'esempio), `apps/album-flow/src/model/preflight.ts` (un avviso per mismatch, con `spreadIndex`), `apps/album-flow/src/model/portability.ts` (validazione: `eventDate` giorno valido, `eventDateIgnored` array di stringhe). Test nello stesso `eventDate.test.ts`.

- [ ] Test: template «Nomi e data» con `eventDate` → «2 maggio 2027»; preflight con testo «26 settembre 2025» e evento 2026 → un warning; con chiave ignorata → nessuno; progetto con `eventDate: "2026-02-30"` rifiutato dalla validazione, progetto senza campi accettato.
- [ ] Implementa, verifica, commit.

### Task 3: interfaccia

**Files:** Create `apps/album-flow/src/components/EventDate.tsx` (`EventDateBox`, `EventDateDialog`). Modify `DesignPanel.tsx` (riquadro in cima alla scheda Testo quando nulla è selezionato), `Workspace.tsx` (azioni `setEventDate`, `fixDate`, `ignoreDate`, `showDate`; inserimento di un template con data: con `eventDate` lo compila; senza, se `clear` la imposta e avvisa, altrimenti apre il dialogo e inserisce dopo la scelta), CSS dello stile esistente.

- [ ] Prova nell'anteprima (browser) con un progetto di prova: dialogo con due giorni, inserimento template, avviso e «Correggi».
- [ ] Commit.

### Task 4: ortografia

**Files:** Create `apps/filex-desktop/src/edit-context-menu.ts` (`buildEditMenuTemplate(params, actions): MenuItemConstructorOptions[]`), `apps/filex-desktop/src/edit-context-menu.test.ts`. Modify `main.ts` (`createMainWindow`, solo `album-flow`), `electron-builder.config.mjs` (whitelist), campi di Album Flow con `spellCheck={false}` (numeri, ricerca, colori, percorsi).

- [ ] Test: parola sbagliata con 7 suggerimenti → 5 voci + «Aggiungi al dizionario» + modifica; senza parola sbagliata → solo modifica; campo non modificabile → menu vuoto; voci disabilitate secondo `editFlags`.
- [ ] Implementa, verifica, commit.

### Task 5: script, Dev Console, verifica finale

- [ ] Script radice `test:album-flow-event-date` e `test:album-flow-spellcheck`, inclusi in `test:album-flow-all`; descrizioni in `apps/filex-dev-console/server/index.ts`.
- [ ] `npx tsc --noEmit -p apps/album-flow/tsconfig.json`, typecheck di filex-desktop e Dev Console, `npm run test:album-flow-all`.
- [ ] Prova Electron (`dev:album-flow`) del menu del tasto destro; revisione (security-review, simplify, code-review, DeepSeek); commit.
