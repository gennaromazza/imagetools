# Album Flow — Stile del fotografo, parte 2: il motore del racconto · Piano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** dalle schede dell'AI e dallo Stile del fotografo, Album Flow propone l'album intero (capitoli, scelta delle foto, fogli fissi, abbinamenti, foglio intero o diviso, riempi o foto intera, inquadratura sul soggetto) con il perché di ogni doppia; il connettore lo espone con `propose_album`.

**Architecture:** nuovo modulo puro `apps/album-flow/src/story/` (niente DOM, niente React), porting di `tools/album-ai/motore_stile.py:genera` e `ricette_ruoli.py` resi parametrici sullo Stile. La geometria del vecchio motore (colonne, `miglior_area`, modelli) **non** si porta: si valutano le pagine con la geometria di Album Flow (`agent/layouts.ts:fittedArea`). La proposta si applica con `agent/plan.ts:applyAlbumPlan` (copia di sicurezza, Ctrl+Z, spread protetti) più riempi per pagina e inquadratura sul soggetto; la proposta resta nel progetto per l'apprendimento (parte 6).

**Tech Stack:** TypeScript, `node:test` con `tsx --test`.

**Spec:** `docs/superpowers/specs/2026-11-30-album-flow-stile-fotografo-design.md` (sezione «2. Il motore del racconto», «3. Il flusso del connettore», criterio di riuscita). Parte 1: `docs/superpowers/plans/2026-11-30-album-flow-stile-parte1.md` (tipi in `apps/album-flow/src/style/types.ts`).

## Global Constraints

- Regole di `AGENTS.md` e `apps/album-flow/AGENTS.md`: logica solo in moduli puri con test; nuove operazioni sul progetto nel fuzz (`OPERATIONS` in `model/scenarios.test.ts`); invarianti `assertProjectInvariants`; nessun canale IPC nuovo.
- Test nuovo: `"test:album-flow-narrative": "tsx --test apps/album-flow/src/story/story.test.ts"` alla radice, dentro `test:album-flow-all`, descrizione nella Dev Console («Verifica il motore del racconto del connettore AI: capitoli dalle schede, scene, doppie per capitolo, fogli fissi dello Stile, scelta senza foto simili su fogli diversi, tagli tra le doppie, foglio intero o diviso, riempi e inquadratura sul soggetto, proposta applicata con copia di sicurezza. Non prova la qualità del gusto: quella si misura con lo script di confronto su un album vero.»).
- Riferimenti alle foto: nome del file senza estensione (`agent/refs.ts`), come gli altri comandi.
- Il motore **propone**; applica solo con `apply: true`. Spread finiti o bloccati non si toccano.
- Dati dei clienti mai nel repository: lo script di confronto legge un album dal disco (sola lettura) e stampa numeri.
- Non fanno parte di questo piano (decisione mia, vedi «Rulings»): sequenze in raffica (lo Stile di Gennaro le ha a 0), varianti della coppia ritagliate o in bianco e nero (`recupera_varianti`/`tratta_varianti`), testo dell'Apertura.

## Review Focus

1. Progetto senza schede o con poche schede → `propose_album` rifiuta con «Mancano le schede di N foto: usa annotate_photos» e non cambia nulla. (Task 5)
2. Capitolo con poche foto rispetto alle doppie minime → meno doppie (mai sotto 1), nessuna foto ripetuta, nessuna doppia vuota. (Task 2 e 4)
3. Foto con orari di due fotocamere sfalsati che finiscono in un capitolo «sbagliato» per momento → restano nel capitolo del loro momento; solo i momenti ambigui si risolvono col tempo. (Task 1)
4. Pagina con una sola foto verticale → mai, salvo foglio fisso che lo chiede; due orizzontali sole in pagina → mai. (Task 4)
5. `apply: true` su un album già lavorato senza `replace` → aggiunge in coda; con `replace` copia di sicurezza prima. (Task 6)

## File

- Create `apps/album-flow/src/story/types.ts` — tipi del motore.
- Create `apps/album-flow/src/story/photos.ts` — schede → foto del racconto: capitolo, punteggio, parenti.
- Create `apps/album-flow/src/story/budget.ts` — scene, tetto per scena, doppie per capitolo, ritmo.
- Create `apps/album-flow/src/story/fixed.ts` — fogli fissi dello Stile.
- Create `apps/album-flow/src/story/paginate.ts` — scelta e tagli del racconto libero, pagine, foglio intero, protagonista, riempi.
- Create `apps/album-flow/src/story/engine.ts` — `proposeAlbum`.
- Create `apps/album-flow/src/story/apply.ts` — applicazione della proposta.
- Create `apps/album-flow/src/story/story.test.ts`, `apps/album-flow/src/story/fixtures.ts` (progetto sintetico di matrimonio con schede).
- Modify `apps/album-flow/src/agent/layouts.ts` (esporta la copertura), `apps/album-flow/src/agent/dispatch.ts`, `apps/filex-desktop/src/album-flow-mcp/tools.ts`, `apps/filex-desktop/src/album-flow-mcp/style-guide.ts`, `packages/shared-types/src/album-flow-v2.ts`, `apps/album-flow/src/model/portability.ts`, `apps/album-flow/src/style/base.ts`, `tools/album-ai/stile/gennaro.filex-stile.json`.
- Create `tools/album-ai/confronta-motore.ts` — confronto con un album finito (locale).

---

### Task 1: Foto del racconto (capitolo, punteggio, parenti)

**Files:** Create `story/types.ts`, `story/photos.ts`, `story/fixtures.ts`, `story/story.test.ts`; script radice e Dev Console (Global Constraints).

**Interfaces — Produces** (`story/types.ts`):
```ts
export interface StoryPhoto {
  assetId: string; ref: string; time: number;            // captureTimeMs (0 se manca)
  orientation: "o" | "v"; aspect: number;                 // larghezza/altezza
  moment: string; kind: string; role: string; expression: string; notes: string;
  strength: number; full: boolean; subject: "sx" | "c" | "dx";
  mono: boolean;                                          // notes contiene «BN»
  score: number; relation: string;                        // "" se non è con-parenti/bouquet-suocera
  mandatory: boolean;                                     // role con-parenti o bouquet-suocera
  chapterId: string | null;
}
export type PageName = "left" | "right" | "full";
export interface StorySpread { chapterId: string; left?: string[]; right?: string[]; full?: string[]; hero?: string[]; fill: PageName[]; reason: string; time: number; sheetId?: string }
export interface StoryProposal { styleId: string; spreads: StorySpread[]; leftOut: Array<{ ref: string; reason: string }>; warnings: string[] }
```
**Produces** (`story/photos.ts`): `storyPhotos(project: Project, style: AlbumStyle): { photos: StoryPhoto[]; missing: string[] }` (`missing` = ref senza scheda), `relationOf(expression: string): string`, `RELATIONS = /madre|mamma|padre|pap[aà]|sorell|fratell|testimon|suocer|genitor|nonn/g` (da `motore_stile.py:RELAZIONI`).

Regole:
- `score = strength + (full ? 0.5 : 0) − (notes contiene «variante» ? 0.5 : 0) + (style.scoring.roleBonus[role] ?? 0)`.
- `relation` = parole di `RELATIONS` trovate nell'espressione, ordinate e unite con «+», solo per i ruoli obbligatori.
- Capitolo: momento presente in un solo capitolo → quello; in più capitoli (es. USC) o in nessuno (DET, ALT) → il capitolo candidato (o qualunque, se nessuno lo elenca) con la foto «sicura» più vicina nel tempo; capitoli senza momenti (Apertura) non ricevono foto.

- [ ] **Step 1: test che falliscono** (fixture `weddingProject()` in `fixtures.ts`: ~120 foto con `agentNote` e orari di una giornata: PSO 9-10, PSA 10-12, USC 12:05, CER 12:30-13:30 con firme/gruppi-altare/uscita-chiesa/rinfresco, COP 16-17, RIC 20-23 con torta/brindisi/ballo; due foto USC: una 12:05, una 13:35):
  - `storyPhotos` su un progetto con 3 foto senza scheda → `missing` le elenca.
  - USC delle 12:05 → `casa-sposa`; USC delle 13:35 → `chiesa`; DET delle 20:10 → `ristorante`.
  - `relationOf("lo sposo con la madre e il padre")` = `"madre+padre"`; una foto `con-parenti` è `mandatory`.
  - `score` di una foto forza 4, `full`, ruolo `ballo` con lo Stile di Gennaro = 4 + 0,5 + 0,6.
- [ ] **Step 2:** `npm run test:album-flow-narrative` → FAIL (modulo mancante). **Step 3:** implementa. **Step 4:** PASS. **Step 5:** commit (con script e descrizione Dev Console; `test:album-flow-system` deve passare).

### Task 2: Scene, tetto per scena, doppie per capitolo, ritmo

**Files:** Create `story/budget.ts`; test in `story.test.ts`.

**Produces:**
```ts
export function scenesOf(photos: readonly StoryPhoto[], pauseSeconds: number): StoryPhoto[][];          // in ordine di tempo
export function capScenes(photos: readonly StoryPhoto[], style: AlbumStyle, factor: number): StoryPhoto[]; // per scena tiene round((basePhotos + photosPerMinute × minuti) × factor) migliori per score
export function allocateSpreads(style: AlbumStyle, perChapter: Record<string, StoryPhoto[]>, fixedCount: Record<string, number>, target: number, max: number): Record<string, number>; // porting di ripartisci
export function fitRhythm(sizes: number[], available: number): number[];                               // porting di adatta_ritmo
```
`allocateSpreads`: parte dal minimo di ogni capitolo (Apertura esclusa); fino a `target` aggiunge una doppia al capitolo con più «avanzo» (foto con forza ≥ 3 / foto per doppia del capitolo − doppie libere), senza superarne il massimo; da `target` a `max` solo con foto forza ≥ 4 e al più una doppia oltre il massimo del capitolo. `target` e `max` = `style.size.spreads.target ?? min` e `max`, meno le doppie dell'Apertura.

- [ ] **Step 1: test che falliscono:** pausa 120 s divide due scene distanti 3 minuti; `capScenes` su una scena di 10 minuti con 20 foto e base 5 + 0,9/min tiene 14; `allocateSpreads` rispetta min/max di ogni capitolo con poche foto e dà le doppie in più al capitolo con più foto forti; `fitRhythm([5,6,2,4], 12)` riduce le più grandi fino a 3 lasciando il 2 (`[3,3,2,4]` → somma 12).
- [ ] **Step 2–5:** FAIL, implementa, PASS, commit.

### Task 3: Fogli fissi dello Stile

**Files:** Create `story/fixed.ts`; test in `story.test.ts`.

**Produces:**
```ts
export interface FixedResult { spreads: StorySpread[]; used: Set<string>; excluded: Set<string> }   // assetId
export function fixedSheetsFor(chapterId: string, photos: readonly StoryPhoto[], style: AlbumStyle): FixedResult;
export function slotMatches(photo: StoryPhoto, slot: SheetSlot): boolean;
```
- Un lato prende le foto che soddisfano `slotMatches` (ruolo in `roles`; se ci sono `kinds`, tipo tra quelli; se c'è `orientation`, quella; se ci sono `words`, almeno una parola nell'espressione), le migliori per `score` fino a `max`, con `varyKinds`: prima una per «famiglia» (prima parola dell'espressione), poi le altre; poi in ordine di tempo. Un lato con meno di `min ?? 1` foto → il foglio non si fa (e lo dice in `reason` di una nota in `warnings` del motore, Task 5).
- `left`/`right` → spread diviso; `group` → spread con le foto insieme (pagine decise da `paginate.ts:pagesFor`, Task 4).
- Tempo del foglio (`time`): `at: start` → prima foto del capitolo − 1; `at: end` → ultima + 1 (in ordine: i fogli `end` nell'ordine dello Stile); `after: ruolo` → prima foto di quel ruolo + 1; `before: ruolo` → prima foto di quel ruolo − 1; ruolo assente → tempo della prima foto scelta.
- `excluded` = tutte le foto che soddisfano un lato di un foglio del capitolo (anche non scelte): non tornano nel racconto libero (come le ricette: i dettagli stanno nella loro pagina). `used` = le scelte.
- `reason` = «Foglio fisso: <titolo>».

- [ ] **Step 1: test che falliscono** (fixture del Task 1, Stile di Gennaro): casa sposo → un foglio con dettagli a sinistra (2–6, famiglie diverse) e vestizione a destra; chiesa → firme a sinistra e gruppi (G) a destra, dopo il rito; i dettagli della chiesa sono tutti in `excluded`; un capitolo senza foto di firme non ha quel foglio; i fogli `end` del ristorante vengono dopo tutte le foto del capitolo.
- [ ] **Step 2–5:** FAIL, implementa, PASS, commit.

### Task 4: Scelta e impaginazione del racconto libero

**Files:** Create `story/paginate.ts`; Modify `agent/layouts.ts` (estrai ed esporta `bestCoverage(project, assets, rect, heroId?): number` usato da `fittedArea`, nessun cambio di comportamento: `npm run test:album-flow-agent` resta verde); test in `story.test.ts`.

**Produces:**
```ts
export function selectUnits(candidates: readonly StoryPhoto[], count: number, similarOf: (assetId: string) => string | undefined, taken: ReadonlySet<string>): StoryPhoto[]; // porting di seleziona
export function cutSpreads(chosen: readonly StoryPhoto[], sizes: readonly number[], fixedTimes: readonly number[]): StoryPhoto[][];                                  // porting dei tagli di genera
export function pagesFor(project: Project, style: AlbumStyle, group: readonly StoryPhoto[], fullSoFar: { full: number; total: number }): Omit<StorySpread, "chapterId" | "reason" | "time">;
```
- `selectUnits`: in ordine di `score` (obbligatorie prima, `senza_ripetizioni`: al più 2 per scena con la stessa `relation`), salta una foto se un'altra dello stesso gruppo di simili è già presa o in `taken` (le obbligatorie solo contro `taken`); si ferma a `count`.
- `cutSpreads`: porting fedele del ciclo di tagli di `genera` (situazioni intere: taglio nella pausa più lunga tra k−2 e k+2 foto; cambio di `relation` o di `mono` o un tempo di foglio fisso = taglio preferito; doppia leggera da 2 solo con due orizzontali consecutive, altrimenti 3; l'ultima doppia raccoglie le rimaste fino a 12; i gruppi impossibili si uniscono al successivo).
- `pagesFor`: prova il foglio intero (2–12 foto) e ogni taglio in due pagine in ordine di tempo, scartando le pagine con una verticale sola, due orizzontali sole (Stile: verticali sole al più `maxSingleVertical` per album, contate dal chiamante) o più di 12 foto; costo = bianco (1 − `bestCoverage`) di ogni pagina + 0,12 × |differenza di foto| − 0,25 se una pagina ha una sola foto `full` e forza 5; il foglio intero vince se il gruppo ha ≥ 7 foto o la quota di fogli interi è sotto `fullSheetShare.min`, a parità di costo + 0,2, e mai oltre `fullSheetShare.max`. `hero` = per ogni pagina con più foto, la foto con `score` più alto se ha forza ≥ 4 e ruolo non `parenti`/`invitati` (al più una per pagina). `fill` = pagine con una foto se `style.pages.singlePhoto === "fill"`, pagine con più foto se `multiPhoto === "fill"`.

- [ ] **Step 1: test che falliscono:** due foto simili (stesso gruppo) non sono mai entrambe scelte; una con-parenti con la madre e una con il padre finiscono in doppie diverse quando il taglio lo permette; una scena non si spezza tra due doppie se c'è una pausa > 120 s entro k±2; `pagesFor` con 1 verticale + 3 orizzontali non lascia la verticale da sola; con 8 foto e quota fogli interi a 0 propone `full`; `fill` contiene la pagina con una foto sola con lo Stile di Gennaro.
- [ ] **Step 2–5:** FAIL, implementa, PASS + `npm run test:album-flow-agent`, commit.

### Task 5: `proposeAlbum`

**Files:** Create `story/engine.ts`; Modify `style/base.ts` e `tools/album-ai/stile/gennaro.filex-stile.json` (capitolo Chiesa: momenti `["CER", "USC", "RIC"]`, così il rinfresco sul sagrato resta in chiesa e la cena va al ristorante per vicinanza di tempo); test in `story.test.ts`.

**Produces:** `proposeAlbum(project: Project, style: AlbumStyle, analysis?: LibraryAnalysis): StoryProposal` (lancia `AgentError` se mancano schede: «Mancano le schede di N foto: usa annotate_photos.»; senza `analysis` i simili si leggono da `notes` «simile a NNNN» e da `analyzeLibrary(project)`).

Passi (ordine di `genera`): foto utilizzabili (forza ≥ `scoring.minStrength`, o ≥ 2 se obbligatorie); un solo scatto per gruppo di simili; Apertura (primo capitolo senza momenti: pagina sinistra vuota per il testo, a destra la foto orizzontale `full` con `score` più alto tra gli ultimi due capitoli, riempi); per capitolo: fogli fissi → `excluded`; `capScenes` con `sceneFactor`; `allocateSpreads`; per capitolo con poche foto allarga il tetto (1,25 / 1,5 / 2 / 3) come `genera`; ritmo (`chapter.photosPerSpread` o `rhythm.photosPerSpread` a rotazione) con `fitRhythm`; `selectUnits` (obbligatorie prima); `cutSpreads`; `pagesFor`; spread dei fogli fissi inseriti per `time`; capitoli nell'ordine dello Stile. `reason` di ogni doppia libera: «<capitolo>, <ora inizio>–<ora fine>: <ruoli principali>» (es. «Chiesa, 12:41–12:47: rito, con-parenti»). `leftOut`: le foto buone non usate con il motivo («simile a X», «oltre il tetto della scena», «fuori dai fogli fissi», «forza bassa»).

- [ ] **Step 1: test che falliscono** (fixture, Stile di Gennaro con numeri ridotti dal test): nessuna foto ripetuta; doppie per capitolo dentro min–max dello Stile (con il ripiego se le foto mancano); tutti i fogli fissi possibili presenti, ognuno al suo posto; capitoli in ordine; la prima doppia è l'Apertura con la sinistra vuota; ogni `StorySpread` ha `reason`; nessuna pagina con una verticale sola fuori dai fogli fissi; progetto con foto senza scheda → errore con il numero; stessa proposta a ogni chiamata (deterministico).
- [ ] **Step 2–5:** FAIL, implementa, PASS, commit.

### Task 6: Applicare la proposta

**Files:** Create `story/apply.ts`; Modify `agent/plan.ts` (`PlanSpread` accetta `fill?: PageName[]`: quelle pagine si costruiscono in «riempi», le altre con lo stile dell'album), `packages/shared-types/src/album-flow-v2.ts` (`AlbumProjectV2.agentProposal?: { styleId: string; createdAt: string; spreads: Array<{ left?: string[]; right?: string[]; full?: string[] }> }` con id delle foto), `model/portability.ts` (validazione facoltativa), `model/scenarios.test.ts` (nuova operazione nel fuzz); test in `story.test.ts`.

**Produces:** `applyProposal(project: Project, proposal: StoryProposal, replace: boolean): Project` — `applyAlbumPlan` con gli spread della proposta (`hero`, `fill`); poi per ogni foto in una pagina `fill` imposta `cx` dal soggetto della scheda (`sx` 0,35 · `c` 0,5 · `dx` 0,65) con `setItemView`; salva `agentProposal` (id delle foto, `styleId`, ora).

- [ ] **Step 1: test che falliscono:** gli spread applicati hanno le foto della proposta nelle pagine giuste; la pagina con una foto è in `mode: "fill"` e le altre seguono lo stile dell'album; la foto con soggetto `dx` ha `cx` 0,65; `agentProposal` salvato e riletto da `parseAlbumProject`; `replace` mantiene gli spread protetti; `assertProjectInvariants` passa; fuzz verde.
- [ ] **Step 2–5:** FAIL, implementa, PASS + `test:album-flow-scenarios` + `test:album-flow-agent`, commit.

### Task 7: Comando `propose_album`

**Files:** Modify `agent/dispatch.ts`, `apps/filex-desktop/src/album-flow-mcp/tools.ts`, `apps/filex-desktop/src/album-flow-mcp/style-guide.ts`, `agent/dispatch.test.ts`, `apps/filex-desktop/src/album-flow-mcp/server.test.ts`.

- `propose_album { apply?: boolean, replace?: boolean }` (descrizione: «Album Flow propone l'album dalle schede e dallo Stile: una riga per doppia con il perché; apply:true lo impagina (replace:true sostituisce tutto, con copia di sicurezza).»). Risposta: per doppia `#n capitolo | sx: … | dx: … (riempi) | perché`, poi «Fogli fissi mancanti: …», «Lasciate fuori: N (le prime 30 con il motivo)». Con `apply` usa `host.backup` prima del `replace` come `build_album` e `host.commit(applyProposal)`. Lo Stile è `host.style().style`, i simili `host.analysis()`.
- Guida generica, sezione «Flusso»: il passo 5 diventa «propose_album: leggi la proposta, guarda le foto dubbie, poi propose_album apply:true; correggi solo dove serve con set_spread/swap_photo e controlla con render_spreads».

- [ ] **Step 1: test che falliscono:** `propose_album` su un progetto senza schede → errore; su `weddingProject()` restituisce una riga per doppia e non cambia il progetto; con `apply: true` il progetto ha gli spread; con `replace: true` c'è il backup nel log; in `server.test.ts` lo strumento è registrato.
- [ ] **Step 2–5:** FAIL, implementa, PASS (`test:album-flow-agent`, `test:album-flow-agent-bridge`, `test:album-flow-narrative`), typecheck album-flow e filex-desktop, commit.

### Task 8: Confronto con un album vero e taratura

**Files:** Create `tools/album-ai/confronta-motore.ts`; Modify (se serve) i numeri di `tools/album-ai/stile/gennaro.filex-stile.json`; `tools/album-ai/LEGGIMI.md` (una riga sullo script).

`npx tsx tools/album-ai/confronta-motore.ts "<album finito .filex-album.json>" tools/album-ai/stile/gennaro.filex-stile.json` legge l'album (solo lettura), usa le schede (`agentNote`) delle sue foto, esegue `proposeAlbum` e stampa: doppie (proposta / album), foto in comune (su quelle dell'album), pagine identiche come insieme di foto, doppie per capitolo, fogli fissi trovati / mancanti. Nessun nome di cliente nello script.

Riferimento (album di Gaetano e Adelaide del 28/11, percorso dato dall'utente in chat, sola lettura): la proposta dell'AI del 27/11 aveva 179 foto in comune su 224 (80%) e 41 pagine identiche su 91 (45%).

- [ ] **Step 1:** scrivi lo script; eseguilo sull'album di riferimento; annota i numeri nel ledger.
- [ ] **Step 2:** se la proposta non supera **entrambi** i riferimenti (> 80% foto in comune, > 45% pagine identiche), cerca la causa sulle differenze più frequenti (capitolo, scena, foglio fisso) e correggi **lo Stile** (numeri) o il motore con un test che la fissi; al più 3 giri, poi riporta i numeri come sono.
- [ ] **Step 3:** commit (script e, se cambiato, Stile).

### Chiusura del piano

- [ ] `npm run test:album-flow-all`, typecheck di album-flow, filex-desktop (`npx tsc -p apps/filex-desktop/tsconfig.json --noEmit`) e Dev Console, `npm --workspace @photo-tools/album-flow run build`, `npm run check:git-hygiene` (i worktree di altre sessioni si riportano, non si toccano).
- [ ] Cancello di revisione e DeepSeek sui punti dubbi; nessun push né release.
