# Album Flow — Stile del fotografo, parte 1: connettore su main e Stile · Piano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** portare il connettore AI sull'Album Flow attuale e dargli lo Stile del fotografo: salvato in Album Flow, scelto per progetto, letto da ogni AI collegata e modificabile dal connettore e dalla finestra «Connetti AI».

**Architecture:** si unisce il branch `claude/mcp-server-album-flow-06b280` in `claude/album-fluo-connector-3d1d71`. Lo Stile è un modulo puro del renderer (`apps/album-flow/src/style/`), con archivio in localStorage come i modelli (`model/templates.ts`) ed esporta/importa su file `.filex-stile.json`. Il progetto ricorda `styleId`. La guida servita dal server MCP (`get_style_notes` → `style_guide`) diventa il testo generato dallo Stile attivo. Il motore del racconto è nel piano della parte 2: qui lo Stile contiene già i campi che il motore userà (fogli fissi, punteggi), ma nessuno li applica ancora.

**Tech Stack:** TypeScript, React 19, `node:test` con `tsx --test`, zod nel server MCP.

**Spec:** `docs/superpowers/specs/2026-11-30-album-flow-stile-fotografo-design.md` (parti 1 e 2 di «Parti e ordine»).

## Global Constraints

- Comandi dalla radice con `npm`; tipi IPC da `@photo-tools/desktop-contracts`, mai duplicati.
- Ogni test nuovo: script `test:*` alla radice + descrizione in `apps/filex-dev-console/server/index.ts` (`testDescription`; la categoria `album-flow` è automatica per `test:album-flow-*`) + typecheck di `@photo-tools/filex-dev-console`.
- Descrizioni dei comandi MCP brevi (una frase, dicono cosa restituiscono).
- Nessun dato dei clienti nel repository (schede, nomi di sposi, percorsi E:\).
- Testi dell'interfaccia in italiano semplice; nessuna release, push o pacchetto in questo piano.
- Commit piccoli con `git add <file>` mirato; mai `git add -A`, `git stash`, `reset --hard`.

## Review Focus

1. File di Stile rovinato, di un'altra app o di versione futura importato → messaggio chiaro, nessun crash, nessuno Stile esistente sovrascritto senza `replace`. (Task 2 e 3)
2. localStorage non disponibile o pieno → Album Flow lavora con lo Stile di base e il salvataggio risponde `false`, senza eccezioni. (Task 3)
3. Progetto con `styleId` di uno Stile cancellato o di un altro PC → si usa lo Stile di base e `status` lo dice. (Task 3 e 5)
4. Le vecchie note di stile (`filex.albumFlow.agentStyleNotes`) migrano una volta sola nello Stile attivo, senza duplicarsi a ogni avvio. (Task 5)
5. La guida generata resta corta (costa token a ogni sessione): Stile di Gennaro sotto 7.000 caratteri. (Task 5)

---

### Task 1: Unire il connettore all'Album Flow attuale

**Files:**
- Modify (conflitti noti da `git merge-tree`): `apps/album-flow/src/App.tsx`, `apps/album-flow/src/components/Workspace.tsx`, `apps/album-flow/src/styles.css`, `package.json`

- [ ] **Step 1:** `git status -sb` pulito, poi `git merge --no-ff claude/mcp-server-album-flow-06b280`.
- [ ] **Step 2:** Risolvi i 4 conflitti tenendo entrambe le parti: in `package.json` tutti gli script `test:*` di main e del connettore (`test:album-flow-agent`, `test:album-flow-agent-bridge`); in `App.tsx`/`Workspace.tsx` il tasto «AI», `useAgentBridge` e il ponte agente insieme a «Salva sul file» (0.2.57); in `styles.css` le due aggiunte.
- [ ] **Step 3:** Verifica, devono passare tutti:
  `npm run test:album-flow-agent`, `npm run test:album-flow-agent-bridge`, `npm run test:album-flow-model`, `npm run test:album-flow-flow`, `npm run test:album-flow-scenarios`,
  `npx tsc -p apps/album-flow --noEmit`, `npm --workspace @photo-tools/filex-desktop run typecheck`, `npm --workspace @photo-tools/filex-dev-console run typecheck`.
  Se un test di main fallisce per colpa del connettore (es. `portability` con `agentNote`), correggi il connettore, non il test.
- [ ] **Step 4:** `git commit` (messaggio: `merge: connettore AI di Album Flow sull'Album Flow 0.2.57`).

### Task 2: Tipi e controllo dello Stile

**Files:**
- Create: `apps/album-flow/src/style/types.ts`, `apps/album-flow/src/style/sanitize.ts`
- Test: `apps/album-flow/src/style/style.test.ts`; script radice `"test:album-flow-style": "tsx --test apps/album-flow/src/style/style.test.ts"`; descrizione nella Dev Console: «Verifica lo Stile del fotografo usato dal connettore AI: lettura e controllo dei file di Stile (anche rovinati o di versioni future), archivio, Stile del progetto, Stile di base e di Gennaro, guida per l'AI e migrazione delle vecchie note. Non prova il motore d'impaginazione.»

**Interfaces — Produces** (in `types.ts`, usati da tutti i task e dalla parte 2):

```ts
export const STYLE_FORMAT = "filex-album-style";
export const STYLE_VERSION = 1;
export interface Range { min: number; target?: number; max: number }
export type PageFit = "fill" | "fit";
export type RuleSource = "measured" | "told" | "learned" | "base";
export interface StyleRule { id: string; text: string; source: RuleSource; from?: string; date: string }
export interface StyleChapter { id: string; title: string; moments: string[]; spreads: Range; photosPerSpread?: number; sceneFactor?: number; note?: string }
export interface SheetSlot { roles: string[]; min?: number; max: number; words?: string[]; kinds?: string[]; orientation?: "o" | "v"; varyKinds?: boolean }
export type SheetAnchor = { at: "start" | "end" } | { before: string } | { after: string };
export interface FixedSheet { id: string; title: string; chapter: string; anchor: SheetAnchor; left?: SheetSlot; right?: SheetSlot; group?: SheetSlot }
export interface Term { code: string; label: string }
export interface AlbumStyle {
  format: typeof STYLE_FORMAT; version: number;
  id: string; name: string; event: string; updatedAt: string;
  sheet: { widthCm: number; heightCm: number };
  size: { spreads: Range; photosPerSpread: Range; selectionShare: Range };
  rhythm: { photosPerSpread: number[]; lightMaxPhotos: number; lightInARow: number };
  chapters: StyleChapter[];
  scenes: { pauseSeconds: number; basePhotos: number; photosPerMinute: number; maxGrowth: number };
  similar: { neverApart: boolean; coupleVariants: number };
  pages: { singlePhoto: PageFit; multiPhoto: PageFit; fullSheetShare: Range; fullSheetPhotos: Range; marginCm: number; gapCm: number; maxSingleVertical: number; mono: "delivered-only" | "allowed"; preferredShapes: string[] };
  scoring: { minStrength: number; roleBonus: Record<string, number> };
  fixedSheets: FixedSheet[];
  vocabulary: { moments: Term[]; kinds: Term[]; roles: Term[] };
  rules: StyleRule[];
}
export type StyleResult = { ok: true; style: AlbumStyle; warnings: string[] } | { ok: false; error: string };
```

- [ ] **Step 1: test che falliscono** in `style.test.ts`:
  - `sanitizeStyle(valido)` → `ok: true`, `warnings: []`, oggetto uguale.
  - JSON non oggetto, `format` diverso → `ok: false`, `error` contiene «non è uno Stile di Album Flow».
  - `version: 2` → `ok: false`, `error` contiene «più recente».
  - numeri fuori misura (`spreads.min: -3`, `max < min`, `gapCm: 50`) → `ok: true` con valori riportati nei limiti (`spreads.min ≥ 1`, `min ≤ max`, `gapCm ≤ 3`, `marginCm ≤ 10`) e un avviso per ognuno.
  - un foglio fisso con `chapter` inesistente → tolto, con avviso che ne cita il titolo.
  - campi sconosciuti ignorati; `rules` con testo vuoto tolte.
- [ ] **Step 2:** `npm run test:album-flow-style` → FAIL (modulo mancante).
- [ ] **Step 3:** `sanitizeStyle(raw: unknown): StyleResult` in `sanitize.ts`. Riusa lo stile dei controlli di `model/portability.ts`; non lancia mai eccezioni.
- [ ] **Step 4:** test → PASS. **Step 5:** commit con script radice e descrizione Dev Console; `npm --workspace @photo-tools/filex-dev-console run typecheck` verde.

### Task 3: Archivio degli Stili e Stile del progetto

**Files:**
- Create: `apps/album-flow/src/style/store.ts`
- Modify: `packages/shared-types/src/album-flow-v2.ts` (in `AlbumProjectV2`: `/** Stile del fotografo usato dal connettore AI; assente = Stile di base. */ styleId?: string;`), `apps/album-flow/src/model/portability.ts` (`styleId` facoltativo, testo)
- Test: `apps/album-flow/src/style/style.test.ts`

**Interfaces — Consumes:** `AlbumStyle`, `sanitizeStyle` (Task 2). Lo Stile di ripiego arriva come parametro (nei test uno Stile di prova; nell'app `BASE_STYLE` del Task 4).
**Produces:**
```ts
export const STYLE_STORAGE_KEY = "filex.albumFlow.v2.styles";
export function loadStyles(): AlbumStyle[];                       // mai eccezioni; [] se l'archivio manca o è rovinato
export function saveStyles(list: readonly AlbumStyle[]): boolean;
export function upsertStyle(list: readonly AlbumStyle[], style: AlbumStyle): AlbumStyle[];   // stesso id = sostituisce
export function removeStyle(list: readonly AlbumStyle[], id: string): AlbumStyle[];
export function styleOfProject(project: Project, list: readonly AlbumStyle[], fallbackStyle: AlbumStyle): { style: AlbumStyle; fallback: boolean };
export function importStyleText(text: string, list: readonly AlbumStyle[], replace?: boolean): { list: AlbumStyle[]; style: AlbumStyle; warnings: string[] } | { error: string };
export function exportStyleText(style: AlbumStyle): string;      // JSON con format e version
```
- [ ] **Step 1: test che falliscono:** salva/carica andata e ritorno con localStorage finto; localStorage che lancia → `loadStyles()` = `[]` e `saveStyles` = `false`; `styleOfProject` con `styleId` assente o sconosciuto → lo Stile di ripiego e `fallback: true`; `importStyleText` di uno Stile con id già presente e contenuto diverso senza `replace` → nuovo id e nome con « (copia)»; con `replace: true` → sostituisce; testo rovinato → `{ error }`; progetto con `styleId` passa da `parseAlbumProject` (andata e ritorno).
- [ ] **Step 2:** FAIL. **Step 3:** implementa, sul modello di `loadTemplates`/`saveTemplates`. **Step 4:** PASS + `npm run test:album-flow-model`. **Step 5:** commit.

### Task 4: Stile di base e Stile di Gennaro

**Files:**
- Create: `apps/album-flow/src/style/base.ts` (`export const BASE_STYLE: AlbumStyle`, id `base-matrimonio`, nome «Matrimonio (base)»), `tools/album-ai/stile/gennaro.filex-stile.json`
- Test: `apps/album-flow/src/style/style.test.ts`

Valori dello **Stile di Gennaro** (fonti: `tools/album-ai/stile-gennaro.json`, `ricette_ruoli.py`, skill `impagina-album`, album finale 28/11 di un matrimonio 40×30: 49 doppie, 4,57 foto per doppia, 6 fogli interi, 32 pagine su 33 con foto sola in «riempi», margine 0, spazio 0,2):
- `sheet` 40×30; `size.spreads` {48, 50, 55}; `photosPerSpread` {4.3, 4.6, 5.2}; `selectionShare` {0.40, 0.45, 0.48}.
- `rhythm` da `stile-gennaro.json` (`[5,6,2,4,7,3,5,2,6,8]`, leggera = fino a 2 foto, 0 leggere di fila → `lightInARow: 1`).
- `chapters`, `scenes`, `similar` (`coupleVariants: 2`), `scoring.minStrength: 3` e i bonus (`ballo`/`festa` +0.6, `invitati` −0.7 fuori dalla chiesa, regge la pagina +0.5): copiati da `stile-gennaro.json` e `motore_stile.py:genera`.
- `pages`: `singlePhoto: "fill"`, `multiPhoto: "fit"`, `fullSheetShare` {0.08, 0.20} (misurato il 28/11: 12%; il vecchio 40–60% è superato), `fullSheetPhotos` {2, 12}, `marginCm: 0`, `gapCm: 0.2`, `maxSingleVertical: 2`, `mono: "delivered-only"`, `preferredShapes` da `dispositivi.preferiti`.
- `fixedSheets` tradotti da `ricette_ruoli.py` (casa sposo, casa sposa, chiesa 1–6, ristorante, torta sposi, torta famiglia); dove la ricetta cerca parole nell'espressione, mettile in `words` (es. chiesa «invitati e sposi seduti»: `sedut`, `si guardano`, `ridono`, `inginocch`, `sorrid`).
- `vocabulary`: momenti, tipi e ruoli della skill (sezione «Schede»).
- `rules` (`source: "told"`, con data): le regole della skill senza numero (chi va grande, soggetto non presenza, parenti mai giganti, dettagli raccolti, Apertura, festa: ogni foto parla dei festeggiati), più `source: "measured"` per i valori del 28/11.

Lo **Stile di base**: stessa struttura, numeri generici (doppie {40, 45, 55}, `fullSheetShare` {0.1, 0.3}), fogli fissi solo casa e chiesa (dettagli + ritratto, firme | gruppi), nessuna regola personale.

- [ ] **Step 1: test che falliscono:** `sanitizeStyle(BASE_STYLE)` e `sanitizeStyle(JSON del file di Gennaro)` → `ok`, `warnings: []`; ogni `fixedSheet.chapter` esiste nei capitoli; ogni ruolo usato nei fogli fissi è nel vocabolario; Gennaro ha i fogli fissi della chiesa con le firme a sinistra e i gruppi all'altare a destra; nessun nome di cliente nel file (`/Gaetano|Adelaide|Nicola|Carla|Giusy/` assente).
- [ ] **Step 2:** FAIL. **Step 3:** scrivi `base.ts` e il JSON. **Step 4:** PASS. **Step 5:** commit.

### Task 5: Guida per l'AI generata dallo Stile

**Files:**
- Create: `apps/album-flow/src/style/guide.ts`
- Modify: `apps/album-flow/src/agent/dispatch.ts` (`AgentHost.styleNotes(): string` → `AgentHost.style(): { style: AlbumStyle; fallback: boolean }`; `get_style_notes` restituisce `styleGuideText`; `status` aggiunge la riga `Stile: <nome>` o `Stile: Matrimonio (base) — lo Stile del progetto non c'è su questo PC`), `apps/album-flow/src/agent/useAgentBridge.ts` (host.style dallo store; migrazione note), `apps/album-flow/src/agent/dispatch.test.ts`
- Test: `apps/album-flow/src/style/style.test.ts`

**Produces:**
```ts
export function styleGuideText(style: AlbumStyle): string;  // markdown compatto: numeri, capitoli, abitudini di pagina, fogli fissi uno per riga, vocabolario delle schede, regole a parole
export function migrateLegacyNotes(notes: string, list: readonly AlbumStyle[], activeId: string): { list: AlbumStyle[]; migrated: boolean };
```
- [ ] **Step 1: test che falliscono:** la guida di Gennaro contiene «Chiesa», «firme», «riempi» per la foto sola e ogni regola `told`; è sotto 7.000 caratteri; `migrateLegacyNotes("…", list, id)` aggiunge una regola `told` (`from: "note di Connetti AI"`) la prima volta e nessuna la seconda (stesso testo già presente); con note vuote `migrated: false`; in `dispatch.test.ts`, `status` con `fallback: true` contiene «non c'è su questo PC».
- [ ] **Step 2:** FAIL. **Step 3:** implementa; in `useAgentBridge` la migrazione gira all'avvio del ponte, poi svuota la vecchia chiave. Il server MCP non cambia: continua ad aggiungere ciò che risponde `get_style_notes` sotto la guida generica (`style-guide.ts`); nella guida generica sostituisci la sezione «Pagine» con «Segui lo Stile del fotografo qui sotto; se lo Stile e una richiesta del fotografo si contraddicono, chiedi». **Step 4:** PASS + `npm run test:album-flow-agent` + `npm run test:album-flow-agent-bridge`. **Step 5:** commit.

### Task 6: Comandi dello Stile nel connettore

**Files:**
- Modify: `apps/filex-desktop/src/album-flow-mcp/tools.ts`, `apps/album-flow/src/agent/dispatch.ts`, `apps/album-flow/src/agent/useAgentBridge.ts`, `apps/album-flow/src/agent/dispatch.test.ts`, `apps/filex-desktop/src/album-flow-mcp/server.test.ts`

Comandi (nomi diversi da `set_style`, che resta margine/spazio/riempi delle pagine):
- `style_profile` {} → la guida dello Stile del progetto (come `get_style_notes`) più l'elenco degli Stili disponibili (`id · nome · evento`).
- `use_style_profile` { id } → il progetto aperto usa quello Stile (passo annullabile con `host.commit`).
- `style_rule` { add?: string, remove?: string(id) } → aggiunge una regola `told` (data di oggi) o ne toglie una; risponde con le regole numerate.
- `import_style_profile` { path, replace?: boolean } → legge il file con `host.readProjectFile`, `importStyleText`, salva; risponde con nome e avvisi.

`AgentHost` riceve `styles(): AlbumStyle[]` e `saveStyles(list): boolean`.

- [ ] **Step 1: test che falliscono** in `dispatch.test.ts`: ogni comando sul caso buono; `use_style_profile` con id inesistente → errore «Stile non trovato»; `style_rule` senza `add`/`remove` → errore; `import_style_profile` su file rovinato → errore leggibile, archivio invariato. In `server.test.ts`: i 4 strumenti sono registrati.
- [ ] **Step 2:** FAIL. **Step 3:** implementa. **Step 4:** PASS (`test:album-flow-agent`, `test:album-flow-agent-bridge`, `test:album-flow-style`) + typecheck di album-flow e filex-desktop. **Step 5:** commit.

### Task 7: Stile nella finestra «Connetti AI»

**Files:**
- Modify: `apps/album-flow/src/components/AgentConnectDialog.tsx`, `apps/album-flow/src/styles.css`

La casella «note di stile» lascia il posto alla sezione **Il tuo stile**: menu con gli Stili (il primo avvio crea «Il mio stile» copiando lo Stile di base), «Importa…» e «Esporta…» (`.filex-stile.json`, con i dialoghi file già usati dall'app), elenco delle regole a parole con «Togli» e una casella «Aggiungi una regola». Testo di aiuto in una riga: «L'AI legge il tuo stile a ogni sessione. Puoi anche dirle: "ricorda che…"».

- [ ] **Step 1:** implementa. **Step 2:** `npx tsc -p apps/album-flow --noEmit`. **Step 3:** prova nel pannello browser con il dev server di Album Flow (porta dichiarata in `apps/filex-desktop/package.json`, mai 4175/3003): crea, importa `tools/album-ai/stile/gennaro.filex-stile.json`, aggiungi e togli una regola, esporta; console senza errori; screenshot. **Step 4:** commit.

### Chiusura del piano

- [ ] Tutti i test `test:album-flow-*` toccati, typecheck di album-flow, filex-desktop e dev console; `npm run check:git-hygiene` su albero pulito.
- [ ] Cancello di revisione (`security-review`, `simplify`, `code-review`, DeepSeek sui punti dubbi).
- [ ] Nessun push né release: il piano della parte 2 (motore del racconto e `propose_album`) si scrive dopo, partendo dalle interfacce di questo.
