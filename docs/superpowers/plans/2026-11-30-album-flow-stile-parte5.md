# Album Flow — Stile del fotografo, parte 5: i comandi che mancano al connettore · Piano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** tutto ciò che il fotografo fa con il mouse su una foto, uno spread o un testo si fa anche dal connettore: inquadratura, rotazione, bordo, lucchetto, varianti simili; foglio intero/diviso/terzi, scambio delle pagine, duplica, finito, lucchetto, Mescola, specchia, modelli e preferiti; testi (Apertura con nomi e data, frasi del Racconto); bianco e nero.

**Architecture:** solo collegamento: ogni azione chiama una funzione **già esistente** di `apps/album-flow/src/model/` (nessuna logica nuova di layout). Per non far crescere il costo in token delle descrizioni (vanno all'AI a ogni richiesta) i comandi nuovi sono **tre strumenti con un campo `action`**: `photo`, `spread`, `text`; più `mono` in `set_style`. Il codice di collegamento sta in tre file nuovi di `apps/album-flow/src/agent/`, `dispatch.ts` li smista.

**Tech Stack:** TypeScript, zod (schemi MCP), `node:test` (`npm run test:album-flow-agent`, `test:album-flow-agent-bridge`).

**Spec:** `docs/superpowers/specs/2026-11-30-album-flow-stile-fotografo-design.md`, sezione «4. Comandi nuovi del connettore». I «controlli prima dell'export» sono già in `check_album` (usa `preflightReport`): nessun comando nuovo. I «momenti della giornata» non servono al connettore (il motore usa le scene).

## Global Constraints

- Le foto si indicano con `ref` (nome del file senza estensione), gli spread con `index` da 1 e `revision` letta con `describe_spreads` per ogni azione che modifica (come `set_spread`); spread finiti o bloccati: solo `done` e `lock` li toccano (`refuseProtected`).
- Ogni modifica passa da `host.commit` (annullabile con Ctrl+Z). Errori chiari in italiano con `AgentError`, mai eccezioni grezze.
- Le funzioni del modello che rifiutano un gesto (`rotationRefusal`, `splitRefusal`, `swapRefusal`, `addAlternativesRefusal`) danno il loro messaggio all'AI.
- Descrizioni brevi: i tre strumenti nuovi insieme aggiungono **al più 2.500 caratteri** alle descrizioni (`TOOL_DEFINITIONS`), verificato da un test.
- Nessun canale IPC nuovo; i modelli del fotografo arrivano dall'archivio locale con `host.templates()` (`model/templates.ts:loadTemplates`).

## Review Focus

1. Foto impaginata due volte (errore già segnalato da `check_album`) → `photo` agisce sulla prima e lo dice. (Task 1)
2. Azione su uno spread finito o bloccato → rifiutata con il motivo, nessuna modifica. (Task 2)
3. `text add` su uno spread senza la pagina indicata (foglio intero con `page: left`) → errore chiaro. (Task 3)
4. `variants` con l'editor chiuso (nessuna analisi dei simili) → «Apri l'album nell'editor per vedere le varianti». (Task 1)
5. Revisione vecchia dopo una modifica fatta dal fotografo → «Lo spread è cambiato: rileggi con describe_spreads.» (Task 2 e 3)

---

### Task 1: strumento `photo`

**Files:** Create `apps/album-flow/src/agent/photo-commands.ts`; Modify `agent/dispatch.ts` (case `"photo"`), `agent/dispatch.test.ts`.

`photo { ref, action, … }` — azioni:
- `frame` { zoom?: 1–6, cx?: 0–1, cy?: 0–1, angle?: −45–45 } → `setItemView`; `reset` → `resetItemView`.
- `rotate` { quarter: 1 | −1 } → `rotationRefusal` poi `rotateAssetQuarter` (vale per il file in tutto l'album).
- `border` { cm?: 0–3 | null, color?: "#rrggbb" | null } → `setItemBorder`.
- `lock` { locked: boolean } → `toggleItemLock` solo se lo stato è diverso.
- `variants` → `alternativesForItem(project, analysis, itemId)`: elenco `ref (motivo)`; `use_variant` { variant: ref } → `chooseAlternative`. Senza `host.analysis()` → errore Review Focus 4.

Risposta: una riga con lo stato nuovo della foto (zoom, centro, angolo, bordo, lucchetto) o l'elenco delle varianti.

- [ ] **Step 1: test che falliscono** (`makeProject(6)` + `build_album`): `frame` cambia zoom/cx dell'elemento e un secondo `frame` con valori fuori misura viene riportato nei limiti; `reset` torna a zoom 1; `rotate` su foto bloccata in uno spread → messaggio di `rotationRefusal`; `border` cm 0,5 colore #000000; `lock` true poi `frame` → errore «bloccata»; `variants` senza analisi → errore; ref non impaginata → «La foto X non è impaginata»; azione sconosciuta → errore con l'elenco delle azioni.
- [ ] **Step 2–5:** FAIL, implementa, PASS, commit.

### Task 2: strumento `spread`

**Files:** Create `apps/album-flow/src/agent/spread-commands.ts`; Modify `agent/dispatch.ts`, `agent/dispatch.test.ts`, `agent/useAgentBridge.ts` (`templates: loadTemplates`), `AgentHost` (`templates(): AreaTemplate[]`).

`spread { index, revision?, action, page?, … }` — azioni:
- `split` { mode: full|half|third|two-thirds } → `splitRefusal` / `setSplitMode`; `swap_pages` → `swapRefusal` / `swapAreas`; `duplicate` → `duplicateSpread`.
- `done` { done } → `setSpreadDone`; `lock` { scope: left|right|all, locked } → `setSpreadLock` (queste due anche su spread protetti e senza `revision`).
- `shuffle` { page, direction?: 1|−1 } → `shuffleArea` (con i modelli del fotografo); `mirror` { page, axis: horizontal|vertical } → `mirrorArea`.
- `templates` { page } → elenco: preferiti (`favoritesFor`) e modelli (`matchTemplates` con `host.templates()`), `id · nome`; `apply_template` { page, id } → `applyFavoriteLayout` o `applyTemplate` (il primo `TemplateMatch` con quell'id, con il suo `order`); `save_favorite` { page, name? } → `saveFavoriteLayout`.

Risposta: la riga di `describe_spreads` dello spread dopo la modifica (nuova revisione inclusa).

- [ ] **Step 1: test che falliscono:** `split full` su uno spread diviso → `split: "full"`; `swap_pages` scambia le foto delle due pagine; `duplicate` aggiunge uno spread vuoto o copiato come fa l'app (stesso comportamento di `duplicateSpread`); `done true` poi `shuffle` → rifiutato; `lock all` poi `done` funziona; `templates` elenca almeno un preferito dopo `save_favorite`; `apply_template` con quell'id applica il layout; revisione vecchia → errore Review Focus 5; `page: left` su foglio intero → errore.
- [ ] **Step 2–5:** FAIL, implementa, PASS, commit.

### Task 3: strumento `text` e testi in `describe_spreads`

**Files:** Create `apps/album-flow/src/agent/text-commands.ts`; Modify `agent/dispatch.ts`, `agent/describe.ts` (`describeSpreads` con `details` elenca i testi: `testo id «prime 40 lettere»`), `agent/dispatch.test.ts`.

`text { action, index?, page?, … }` — azioni:
- `presets` → gli stili di testo (`TEXT_PRESETS`), `id · nome · uso` in una riga ciascuno, raggruppati.
- `add` { index, revision, page: left|right|full, text, preset? (predefinito: il primo del gruppo dei titoli), y?: 0–1 } → `addTextOverlay` con `at` al centro della pagina (x 0,25 / 0,75 / 0,5) e `y` (predefinito 0,5).
- `edit` { index, revision, id, text?, preset? } → `updateOverlay` (testo; con `preset` lo stile del preset); `remove` { index, revision, id } → `removeOverlay`.
- `phrase` { index, revision, page } → `storyContextFor` + `proposeStory` + `insertStory` (come il pulsante del Racconto): inserisce una frase adatta allo spread.

Il testo dell'Apertura (nomi e data) lo scrive il fotografo o l'AI con `add`; versi di canzoni mai (regola della skill, scritta anche nella descrizione: «niente versi di canzoni»).

- [ ] **Step 1: test che falliscono:** `presets` contiene almeno un id e un nome; `add` sulla pagina sinistra del primo spread crea un testo con quel contenuto e `describe_spreads details` lo mostra con l'id; `edit` cambia il testo; `remove` lo toglie; `add` con `page: left` su foglio intero → errore; `phrase` inserisce almeno un testo; revisione vecchia → errore.
- [ ] **Step 2–5:** FAIL, implementa, PASS, commit.

### Task 4: `mono` in `set_style`, registrazione degli strumenti e guida

**Files:** Modify `agent/layouts.ts` (`PagesStyle.mono?: boolean` → `mono` nell'`AreaStyle`), `agent/dispatch.ts` (`set_style` passa `mono`), `apps/filex-desktop/src/album-flow-mcp/tools.ts` (`photo`, `spread`, `text`, `mono` in `set_style`), `apps/filex-desktop/src/album-flow-mcp/style-guide.ts` (sezione «Comandi»: una riga per strumento), `apps/filex-desktop/src/album-flow-mcp/server.test.ts`, `.claude/skills/impagina-album/SKILL.md` (passo 6: «Tutto si fa dal connettore» con i tre strumenti).

Schemi zod: un oggetto per strumento con `action` enum e campi facoltativi (`.strict()`), descrizioni di una riga per campo solo dove servono.

- [ ] **Step 1: test che falliscono:** in `server.test.ts` i tre strumenti sono registrati e la somma delle descrizioni (strumento + campi) dei tre nuovi è ≤ 2.500 caratteri; in `dispatch.test.ts` `set_style { mono: true }` su una pagina mette `mono` nello stile dell'area.
- [ ] **Step 2–5:** FAIL, implementa, PASS (`test:album-flow-agent`, `test:album-flow-agent-bridge`), typecheck album-flow e filex-desktop, commit.

### Chiusura

- [ ] `npm run test:album-flow-all`, typecheck (album-flow, filex-desktop, Dev Console), build di Album Flow, `check:git-hygiene` (worktree altrui solo riportati).
- [ ] Cancello di revisione; nessun push.
