# Album Flow — Stile del fotografo, parte 4: controllo dell'album sullo Stile · Piano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `check_album` controlla anche lo Stile del fotografo: fogli fissi spuntati uno per uno, numeri (doppie per capitolo, foto per doppia, fogli interi), chi è grande, persone e dettagli mescolati, verticali sole, riempi/foto intera, simili su doppie diverse, ordine nel capitolo. Vale per qualunque album (fatto dal motore, dall'AI o a mano), purché le foto abbiano le schede.

**Architecture:** modulo puro `apps/album-flow/src/story/check.ts` che legge il progetto com'è (spread, aree, quote delle foto con `agent/layouts.ts:pageReport`) e le schede (`story/photos.ts:storyPhotos`); `agent/describe.ts:checkAlbum` aggiunge la sezione «Stile» ai controlli tecnici di oggi, che restano invariati.

**Tech Stack:** TypeScript, `node:test` (`npm run test:album-flow-narrative`).

**Spec:** `docs/superpowers/specs/2026-11-30-album-flow-stile-fotografo-design.md` (obiettivo 3, sezione «3. Il flusso del connettore», punto 4). Parti precedenti: piani `…-parte1.md`, `…-parte2.md`.

## Global Constraints

- Nessuna modifica al progetto: solo lettura. Nessun canale IPC, nessun cambio di schema.
- Le foto senza scheda non entrano nei controlli di Stile; se nessuna foto dell'album ha la scheda: una riga «Stile: servono le schede (annotate_photos) per controllarlo».
- Output compatto (va all'AI): una riga per problema con il numero della doppia (`#n`), poi la lista dei fogli fissi con ✔/✘. Al più 40 righe di Stile, poi «… e altri N».
- Test nel file esistente `apps/album-flow/src/story/story.test.ts` (già nella Dev Console).

## Review Focus

1. Album fatto a mano con fogli interi dove lo Stile vuole pagine divise → i fogli fissi a due lati risultano ✘ (non ✔ per errore). (Task 1)
2. Album con un capitolo che non ha foto per un foglio fisso (es. niente firme) → il foglio è «non applicabile», non ✘. (Task 1)
3. Spread con foto senza scheda accanto a foto con scheda → si controllano solo quelle con la scheda, nessun crash. (Task 2)
4. Progetto vuoto o senza spread → nessun problema di Stile tranne i numeri («0 doppie»). (Task 1)
5. Foto ripetuta in due spread (errore tecnico già segnalato) → i controlli di Stile non vanno in errore. (Task 3)

## File

- Create `apps/album-flow/src/story/check.ts`.
- Modify `apps/album-flow/src/agent/describe.ts` (`checkAlbum(project, analysis, style?)`), `apps/album-flow/src/agent/dispatch.ts` (passa `host.style().style`), `apps/album-flow/src/agent/dispatch.test.ts`, `apps/album-flow/src/story/story.test.ts`, `apps/filex-desktop/src/album-flow-mcp/tools.ts` (descrizione di `check_album`).

---

### Task 1: Numeri e fogli fissi

**Produces** (`story/check.ts`):
```ts
export interface StyleIssue { spread?: number; message: string }          // spread da 1
export interface StyleCheck { issues: StyleIssue[]; sheets: Array<{ title: string; state: "ok" | "missing" | "n/a"; spread?: number }> }
export function checkStyle(project: Project, style: AlbumStyle, analysis?: LibraryAnalysis): StyleCheck;
export function spreadChapter(project: Project, spread: AlbumSpread, chapterOf: ReadonlyMap<string, string | null>): string | null; // capitolo più presente tra le foto con scheda
```
- Capitolo di uno spread = il più presente tra le sue foto con scheda (`storyPhotos(...).photos[].chapterId`); Apertura = primo spread se lo Stile ha un primo capitolo senza momenti.
- Numeri: doppie per capitolo fuori da `chapter.spreads` («Chiesa: 13 doppie, lo Stile ne vuole 10–11»); doppie totali fuori da `size.spreads`; media foto per doppia fuori da `size.photosPerSpread`; quota di fogli interi fuori da `pages.fullSheetShare`.
- Fogli fissi: per ogni foglio dello Stile, se nel capitolo non ci sono foto che soddisfano tutti i lati (`slotMatches`, almeno `min ?? 1` per lato) → `n/a`. Altrimenti `ok` con il numero del primo spread del capitolo in cui: lati `left`/`right` → spread diviso con almeno `min ?? 1` foto adatte nella pagina sinistra e nella destra; `group` → almeno `min(slot.min ?? 2, foto adatte del capitolo)` foto adatte nello stesso spread. Se nessuno → `missing`.

- [ ] **Step 1: test che falliscono:** album del motore (`applyProposal(project, proposeAlbum(project, smallGennaro()), false)`) → tutti i fogli dello Stile `ok` e nessun problema di numeri; togliendo lo spread delle firme (rimosso dal progetto) → «Firme e gruppi all'altare» `missing`; togliendo dal progetto le foto con ruolo `firme` → `n/a`; lo spread delle firme trasformato in foglio intero (`split: "full"`, aree unite con `applyAlbumPlan`/`setSpread` con `full`) → `missing`; Stile con Chiesa `spreads {min:20,max:22}` → problema «Chiesa: N doppie, lo Stile ne vuole 20–22»; progetto senza spread → solo problemi di numeri, nessun errore.
- [ ] **Step 2–5:** FAIL, implementa, PASS, commit.

### Task 2: Regole di pagina

In `checkStyle`, per ogni pagina (area) con foto:
- **Chi è grande** (ruoli `SOLO_COUPLE = ["ritratto", "vestizione", "coppia", "spontanea"]`, `RELATIVES = ["parenti", "invitati"]`): nello stesso spread una foto di `SOLO_COUPLE` più piccola (quota `pageReport`, normalizzata sull'area del foglio: pagina = metà) di una di `RELATIVES` → «#n: X (sposi) più piccola di Y (parenti)»; una foto di `RELATIVES` da sola in una pagina → «#n: pagina intera a parenti/invitati (Y)».
- **Persone mescolate**: due foto obbligatorie (`mandatory`) nella stessa pagina con parenti senza parole in comune («madre» e «padre») → «#n sx: madre e padre nella stessa pagina».
- **Dettagli tra i ritratti**: nei capitoli dove un foglio fisso ha un lato con ruoli di dettaglio (ruolo il cui `kind` più frequente è `D`, o ruolo `dettaglio`/`dettaglio-chiesa`), una pagina con un dettaglio e almeno una foto non di dettaglio, fuori dagli spread riconosciuti come fogli fissi → «#n dx: dettagli tra i ritratti (X)».
- **Verticali sole**: pagine con una sola foto verticale oltre `pages.maxSingleVertical` → «Verticali sole in pagina: 4 (lo Stile ne ammette 2): #3 sx, …».
- **Riempi / foto intera**: pagina con una foto il cui `style.mode` è diverso da `pages.singlePhoto` (e uguale per più foto e `multiPhoto`) → «#n sx: foto sola a foto intera, lo Stile dice riempi» (una riga riassuntiva se sono più di 5).

- [ ] **Step 1: test che falliscono** (album del motore + modifiche con `applyAlbumPlan`/`setPagesStyle`): spread con a sinistra una foto `parenti` da sola e a destra quattro foto tra cui un `ritratto` → entrambe le righe «più piccola» e «pagina intera a parenti»; pagina con una `con-parenti` «madre» e una «padre» → riga; pagina di Casa sposo con un `dettaglio` e una `vestizione` → riga; con `maxSingleVertical: 0` e una pagina con una verticale sola → riga; `setPagesStyle` foto intera su una pagina con una foto (Stile «riempi») → riga; album del motore → nessuna di queste righe.
- [ ] **Step 2–5:** FAIL, implementa, PASS, commit.

### Task 3: Regole del racconto

- **Simili su doppie diverse** (se `similar.neverApart`): foto dello stesso gruppo di simili (analisi di Album Flow o note «simile a» dell'AI, come `engine.ts:similarity`, da estrarre ed esportare da lì) in spread diversi → «Simili su doppie diverse: X (#4) e Y (#9)».
- **Ordine nel capitolo**: spread del capitolo (esclusi i fogli fissi riconosciuti e l'Apertura) la cui prima foto è più di `scenes.pauseSeconds` prima dell'ultima foto dello spread libero precedente dello stesso capitolo → «#n: fuori ordine (12:41 dopo 13:05)».

- [ ] **Step 1: test che falliscono:** due foto con nota «simile a» in spread diversi → riga; due spread liberi scambiati con `moveSpread` → riga «fuori ordine»; album del motore → nessuna delle due; foto ripetuta in due spread non fa fallire `checkStyle`.
- [ ] **Step 2–5:** FAIL, implementa (estrai `similarity` da `engine.ts` in `story/photos.ts` come `similarityOf(project, photos, analysis)`, `engine.ts` la importa senza cambiare comportamento), PASS (`test:album-flow-narrative`), commit.

### Task 4: `check_album` con lo Stile

- `checkAlbum(project, analysis, style?)`: dopo i problemi tecnici di oggi, se `style` c'è aggiunge «Stile «nome»:» + le righe dei problemi (al più 40) + «Fogli fissi: ✔ Titolo (#n) · ✘ Titolo · – Titolo (non applicabile)». «Nessun problema» solo se mancano sia i tecnici sia quelli di Stile e nessun foglio è ✘.
- `dispatch.ts`: `check_album` passa `host.style().style`.
- `tools.ts`: descrizione di `check_album` → «Problemi dell'album: tecnici (foto ripetute o non usate, simili, risoluzione, bianco) e rispetto allo Stile (fogli fissi, numeri, chi è grande, persone e dettagli mescolati, riempi, ordine).»

- [ ] **Step 1: test che falliscono** in `dispatch.test.ts`: `check_album` sul matrimonio di prova impaginato con `propose_album apply:true` contiene «Fogli fissi:» e «✔»; dopo `remove_spread` dello spread delle firme contiene «✘ Firme»; il test esistente sul bianco resta verde.
- [ ] **Step 2–5:** FAIL, implementa, PASS (`test:album-flow-agent`, `test:album-flow-agent-bridge`, `test:album-flow-narrative`), typecheck album-flow e filex-desktop, commit.

### Chiusura

- [ ] `npm run test:album-flow-all`, typecheck (album-flow, filex-desktop, Dev Console), build di Album Flow; prova di `check_album` con lo script `tools/album-ai/confronta-motore.ts` esteso con `--controlla` sull'album del 28/11 (stampa le righe di Stile dell'album finito: deve dare pochi problemi, visto che è quello che il fotografo ha approvato) e annota il risultato.
- [ ] Cancello di revisione, DeepSeek sui punti dubbi; nessun push.
