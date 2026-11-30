# Album Flow — connettore AI (MCP) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** L'AI del fotografo, collegata con il tasto «Connetti», apre un lavoro in Album Flow, guarda le foto, le annota e impagina l'album con ragionamento, in diretta e annullabile.

**Architecture:** Un server MCP stdio (script Node eseguito con l'Electron di Album Flow, `ELECTRON_RUN_AS_NODE=1`) parla con il main process di Album Flow su una named pipe locale con gettone; il main inoltra al renderer via IPC; il renderer esegue i comandi con funzioni pure del modello (`apps/album-flow/src/agent/`) passando dal `commit` dell'editor. Provini e anteprime li disegna il renderer con canvas.

**Tech Stack:** TypeScript, Electron, React 19, `@modelcontextprotocol/sdk` + `zod` (solo in `apps/filex-desktop`), test con `tsx --test`.

**Spec:** `docs/superpowers/specs/2026-11-26-album-flow-mcp-design.md`

## Global Constraints

- Comandi npm dalla radice; nessun pnpm. Tipi IPC solo in `@photo-tools/desktop-contracts`.
- Cartelle delle foto originali: solo lettura. Nessun comando MCP cancella progetti.
- Canale: solo named pipe `\\.\pipe\filex-album-flow-<utente>` (socket Unix nella cartella dati su macOS); nessuna porta TCP; gettone casuale da 32 byte per ogni avvio, richiesto a ogni messaggio.
- Connettore dietro l'interruttore «Connettore AI — sperimentale», spento di default (`localStorage` `filex.albumFlow.agentEnabled`).
- `build_album` aggiunge in coda di default; sostituisce solo con `replace: true`; prima di sostituire o rimuovere spread si salva una copia del progetto in `<userData>/album-flow-agent-backups/` (ultime 10).
- Immagini restituite all'AI: JPEG, lato lungo ≤ 1568 px. Provini: 25 foto (5×5) per immagine; anteprime: fino a 8 spread per immagine.
- Foto indicate all'AI con il nome del file senza estensione (es. `DSCF1234`); se due foto hanno lo stesso nome, la seconda diventa `DSCF1234~2`.
- Testi per l'utente in italiano; nomi degli strumenti MCP in inglese come nella spec.
- Ogni test nuovo: script `test:album-flow-agent*` alla radice + descrizione in `apps/filex-dev-console/server/index.ts` (categoria automatica `album-flow` per il prefisso).
- Prima versione solo interna (build di sviluppo); nessuna release, nessun tag.
- Codice: Claude scrive test e rivede; la logica la può scrivere Gemini via `omniroute --output json chat --file <prompt> -m gemini/gemini-3.1-pro-preview --no-history`; DeepSeek (`omniroute_route_request`, combo `deepseek-review`) rivede i Task 4, 5 e 6. Ai modelli esterni solo estratti di codice.

## Review Focus

- Album Flow chiuso o appena aperto quando arriva un comando: l'AI deve ricevere «Album Flow non è aperto» o aspettare la pipe, mai un blocco senza risposta (timeout 120 s per comando, 30 s per l'avvio). → test in Task 4 e Task 5.
- Il fotografo modifica lo spread mentre l'AI lavora: `set_spread` con revisione vecchia va rifiutato con «Lo spread è cambiato: rileggi». → test in Task 2.
- Riferimenti a foto inesistenti, ripetute nello stesso piano o già usate altrove: errore che elenca i nomi sbagliati, nessuna modifica parziale. → test in Task 2.
- Configurazione di Claude Desktop assente, vuota, con altre voci o con JSON rotto: le altre voci restano, il JSON rotto non viene sovrascritto. → test in Task 6.
- Nessun album aperto quando arriva un comando di impaginazione: risposta «Apri prima un progetto con open_project», niente eccezione. → test in Task 7.

---

### Task 1: Schede nelle foto e tipi del canale

**Files:**
- Modify: `packages/shared-types/src/album-flow-v2.ts` (interfaccia `AlbumAssetV2`)
- Modify: `apps/album-flow/src/model/portability.ts` (validazione)
- Modify: `packages/desktop-contracts/src/index.ts`
- Test: `apps/album-flow/src/agent/agent-model.test.ts` (nuovo)
- Modify: `package.json` (radice), `apps/filex-dev-console/server/index.ts`

**Interfaces:**
- Produces:
  ```ts
  // shared-types
  export interface AlbumAgentNote { moment: string; kind: string; expression: string; strength: 1|2|3|4|5; full: boolean; role: string; subject: "sx"|"c"|"dx"; notes: string }
  // AlbumAssetV2: agentNote?: AlbumAgentNote
  // desktop-contracts
  export interface DesktopAgentRequest { id: string; tool: string; args: Record<string, unknown> }
  export type DesktopAgentContent = { type: "text"; text: string } | { type: "image"; mimeType: "image/jpeg"; data: string /* base64 */ };
  export interface DesktopAgentResponse { id: string; ok: boolean; content: DesktopAgentContent[] }
  export interface DesktopAgentStatus { enabled: boolean; listening: boolean; clientConnected: boolean; lastAction: string | null; endpointFile: string | null }
  // FileXDesktopApi (tutti facoltativi): onAgentRequest(listener: (r: DesktopAgentRequest) => void): () => void;
  // respondAgentRequest(r: DesktopAgentResponse): Promise<void>; getAgentStatus(): Promise<DesktopAgentStatus>;
  // setAgentEnabled(on: boolean): Promise<DesktopAgentStatus>; saveAgentBackup(projectJson: string, label: string): Promise<string>;
  // getAgentClientSetup(): Promise<DesktopAgentClientSetup>; configureClaudeDesktop(): Promise<{ ok: boolean; message: string; backupPath?: string }>
  export interface DesktopAgentClientSetup { command: string; args: string[]; env: Record<string, string>; claudeCodeCommand: string; jsonSnippet: string; claudeDesktopConfigPath: string | null }
  ```

- [ ] **Step 1:** Test `agentNote sopravvive a export e import`: crea progetto con un asset con `agentNote` completo, `parseAlbumProject(serializeAlbumProject(p))` → stesso `agentNote`; test `agentNote non valido rifiutato`: `strength: 9` → `projectProblem` non null.
- [ ] **Step 2:** `tsx --test apps/album-flow/src/agent/agent-model.test.ts` → FAIL.
- [ ] **Step 3:** Aggiungi tipi e validazione facoltativa (assente = valido).
- [ ] **Step 4:** Test → PASS; `npm --workspace @photo-tools/album-flow run build` → nessun errore di tipo.
- [ ] **Step 5:** Script radice `"test:album-flow-agent": "tsx --test apps/album-flow/src/agent/*.test.ts"` e descrizione Dev Console («Verifica il connettore AI dal lato dell'album: schede delle foto, piano d'impaginazione, ritocchi, controllo e riferimenti alle foto. Non prova la pipe né il client AI.»). `npm --workspace @photo-tools/filex-dev-console run typecheck` → OK. Commit.

### Task 2: Piano d'impaginazione dell'AI

**Files:**
- Modify: `apps/album-flow/src/model/autobuild.ts` (estrarre `makeArea`)
- Create: `apps/album-flow/src/agent/refs.ts`, `apps/album-flow/src/agent/plan.ts`
- Test: `apps/album-flow/src/agent/plan.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // autobuild.ts
  export function buildArea(project: Project, assets: AlbumAssetV2[], rect: Rect, opts: { heroAssetId?: string; heroLargest: boolean; fitMode: AreaFitMode }): AlbumArea
  // refs.ts
  export function photoRefs(project: Project): Map<string, string> // ref -> assetId (regola ~2 della spec)
  export function refOf(project: Project): Map<string, string>     // assetId -> ref
  // plan.ts
  export interface PlanSpread { left?: string[]; right?: string[]; full?: string[]; hero?: string[] }
  export interface AlbumPlan { spreads: PlanSpread[]; replace?: boolean; at?: number }
  export function applyAlbumPlan(project: Project, plan: AlbumPlan): Project      // lancia AgentError
  export function setSpread(project: Project, index: number, revision: string, spread: PlanSpread): Project
  export function moveSpread(project: Project, from: number, to: number): Project
  export function removeSpreads(project: Project, indexes: number[]): Project
  export function swapPhoto(project: Project, outRef: string, inRef: string): Project
  export function spreadRevision(spread: AlbumSpread): string // hash stabile del contenuto
  export class AgentError extends Error {}
  ```
  `hero` vale per pagina: al massimo un riferimento per `left`, `right` o `full`, che deve stare in quella pagina. Uno spread ha `full` oppure `left`/`right` (anche uno solo: l'altra pagina resta vuota).

- [ ] **Step 1:** Test (valori esatti): 10 foto `F01..F10`; piano `[{left:["F01","F02"], right:["F03"]}, {full:["F04"]}]` → 2 spread, il primo `split:"half"` con 2 e 1 foto, il secondo `split:"full"` con 1; `hero:["F02"]` → la cella di F02 ha l'area maggiore della pagina; riferimento `"X99"` → `AgentError` che contiene `X99` e progetto invariato; `F01` due volte → errore con `F01`; piano su album con 3 spread senza `replace` → 5 spread; con `replace:true` → 2; `setSpread` con revisione sbagliata → errore «Lo spread è cambiato: rileggi»; `swapPhoto("F01","F09")` → F09 al posto di F01, stessa cella; i test esistenti `npm run test:album-flow-flow` restano verdi.
- [ ] **Step 2:** `npm run test:album-flow-agent` → FAIL.
- [ ] **Step 3:** Estrai `makeArea` in `buildArea` (comportamento di `autoBuildAlbum` invariato: chiama `buildArea`); scrivi `refs.ts` e `plan.ts`. Le foto già usate in spread non toccati dal piano vanno rifiutate con errore che le elenca.
- [ ] **Step 4:** `npm run test:album-flow-agent`, `npm run test:album-flow-flow`, `npm run test:album-flow-engine`, `npm run test:album-flow-scenarios` → PASS. Commit.

### Task 3: Descrizioni compatte e controllo dell'album

**Files:**
- Create: `apps/album-flow/src/agent/describe.ts`
- Test: `apps/album-flow/src/agent/describe.test.ts`

**Interfaces:**
- Consumes: `photoRefs`, `refOf` (Task 2); `LibraryAnalysis` da `model/similar.ts`.
- Produces:
  ```ts
  export function projectSummary(project: Project): string
  export function listPhotos(project: Project, analysis: LibraryAnalysis | undefined, filter?: { chapter?: string; unusedOnly?: boolean; from?: number; count?: number }): string
  export function describeSpreads(project: Project, from?: number, count?: number): string
  export function annotatePhotos(project: Project, notes: Array<{ ref: string } & AlbumAgentNote>): Project
  export function similarGroups(project: Project, analysis: LibraryAnalysis): string
  export function checkAlbum(project: Project, analysis: LibraryAnalysis | undefined): string
  ```
  `listPhotos`: una riga per foto `REF|HH:MM:SS|fotocamera|O/V/Q|stelle|capitolo|gruppo|usata s/n|scheda s/n`, in ordine di scatto, con intestazione dei campi una volta sola. `describeSpreads`: una riga per spread `#n rev=… | sx: REF,REF | dx: REF` (o `intero:`). `checkAlbum`: foto non usate, foto in due spread, due foto dello stesso gruppo di simili nello stesso spread, DPI sotto 200 (`describeSize`), capitoli fuori ordine; «Nessun problema» se vuoto.

- [ ] **Step 1:** Test: 3 foto → `listPhotos` ha 4 righe (intestazione + 3) e la riga di F02 contiene `|s|` per usata dopo un piano; `annotatePhotos` con ref sconosciuto → `AgentError`; `checkAlbum` su album con F01 in due spread → riga che contiene `F01`; album pulito → `"Nessun problema"`; lunghezza di `listPhotos` per 400 foto < 24.000 caratteri.
- [ ] **Step 2:** FAIL → **Step 3:** implementa → **Step 4:** `npm run test:album-flow-agent` PASS. Commit.

### Task 4: Pipe nel main process

**Files:**
- Create: `apps/filex-desktop/src/album-flow-agent-bridge.ts`
- Test: `apps/filex-desktop/src/album-flow-agent-bridge.test.ts`
- Modify: `package.json` (radice), Dev Console

**Interfaces:**
- Produces:
  ```ts
  export interface AgentBridgeOptions { pipePath: string; endpointFile: string; forward: (r: DesktopAgentRequest) => Promise<DesktopAgentResponse>; timeoutMs?: number /* 120000 */ ; onActivity?: (tool: string) => void }
  export interface AgentBridge { close(): Promise<void>; status(): { listening: boolean; clientConnected: boolean; lastAction: string | null } }
  export function startAgentBridge(o: AgentBridgeOptions): Promise<AgentBridge>
  export function agentPipePath(userName: string, platform: NodeJS.Platform, userDataDir: string): string
  ```
  Messaggi: una riga JSON per messaggio, `{"token","id","tool","args"}` → `DesktopAgentResponse`. Il file endpoint (`{"pipe","token","pid"}`) si scrive all'avvio e si cancella alla chiusura.

- [ ] **Step 1:** Test con pipe vera in una cartella temporanea: risposta corretta inoltrata; gettone sbagliato → `ok:false` «Non autorizzato» e `forward` mai chiamato; `forward` che non risponde con `timeoutMs: 200` → `ok:false` con «tempo scaduto»; riga non JSON → errore senza chiudere il server; dopo `close()` il file endpoint non esiste.
- [ ] **Step 2:** FAIL → **Step 3:** implementa con `node:net` → **Step 4:** PASS.
- [ ] **Step 5:** Script `"test:album-flow-agent-bridge": "tsx --test apps/filex-desktop/src/album-flow-agent-bridge.test.ts apps/filex-desktop/src/album-flow-mcp/*.test.ts apps/filex-desktop/src/album-flow-agent-config.test.ts"` e descrizione Dev Console («Verifica il canale tra AI e Album Flow: pipe locale con gettone, tempi scaduti, server MCP e scrittura della configurazione di Claude Desktop»). Revisione DeepSeek del file. Commit.

### Task 5: Server MCP

**Files:**
- Create: `apps/filex-desktop/src/album-flow-mcp/server.ts`, `apps/filex-desktop/src/album-flow-mcp/tools.ts`, `apps/filex-desktop/src/album-flow-mcp/style-guide.md`
- Test: `apps/filex-desktop/src/album-flow-mcp/server.test.ts`
- Modify: `apps/filex-desktop/package.json` (dipendenze `@modelcontextprotocol/sdk`, `zod`; la copia di `style-guide.md` in `.output/electron/album-flow-mcp/` nello script `build:shell`)

**Interfaces:**
- Consumes: formato messaggi e file endpoint (Task 4).
- Produces: eseguibile `.output/electron/album-flow-mcp/server.js`, argomenti `--endpoint <file> [--launch <exe>]`.
  ```ts
  export const TOOL_NAMES = ["status","list_projects","open_project","create_project","list_folder","import_photos","set_chapters","list_photos","contact_sheet","view_photos","similar_groups","annotate_photos","build_album","set_spread","insert_spread","move_spread","remove_spread","swap_photo","render_spreads","check_album","describe_spreads"] as const;
  export function createAlbumFlowMcpServer(call: (tool: string, args: unknown) => Promise<DesktopAgentResponse>, styleGuide: string): McpServer
  ```
  `insert_spread` = `build_album` con `at`; `describe_spreads` usa `describeSpreads`. Schemi zod con `strict`; descrizioni di una riga. Risorsa e prompt `style_guide` = `style-guide.md` + le note di stile del fotografo (strumento interno `get_style_notes`). Se la pipe non risponde e c'è `--launch`, avvia l'eseguibile staccato e riprova per 30 s; senza `--launch`, risponde «Album Flow non è aperto: aprilo e riprova».

- [ ] **Step 1:** Test con `InMemoryTransport` dell'SDK e un `call` finto: `tools/list` restituisce esattamente `TOOL_NAMES`; `build_album` con `spreads` non array → errore di schema senza chiamare `call`; una risposta con immagine diventa contenuto MCP `image` con `mimeType: "image/jpeg"`; `call` che lancia → risultato `isError: true` con il messaggio.
- [ ] **Step 2:** FAIL → **Step 3:** implementa; `style-guide.md` = guida generica (ordine cronologico, un momento non si spezza su due fogli, una pagina di dettagli raccolta, protagonista grande, niente simili nello stesso spread, ogni foto deve servire al racconto, controllarsi con `render_spreads` e `check_album` prima di consegnare) con il flusso tipo della spec.
- [ ] **Step 4:** `npm run test:album-flow-agent-bridge` PASS; `npm --workspace @photo-tools/filex-desktop run build:shell` OK. Revisione DeepSeek. Commit.

### Task 6: Configurazione dei client, backup e IPC nel main

**Files:**
- Create: `apps/filex-desktop/src/album-flow-agent-config.ts`
- Test: `apps/filex-desktop/src/album-flow-agent-config.test.ts`
- Modify: `apps/filex-desktop/src/main.ts` (solo con `requestedTool.id === "album-flow"`), `apps/filex-desktop/src/preload.ts`

**Interfaces:**
- Consumes: `startAgentBridge`, `agentPipePath` (Task 4); tipi Task 1.
- Produces:
  ```ts
  export function agentClientSetup(o: { execPath: string; serverScript: string; endpointFile: string; launchExe: string | null; claudeDesktopConfigPath: string | null }): DesktopAgentClientSetup
  export function mergeClaudeDesktopConfig(existing: string | null, setup: DesktopAgentClientSetup): { ok: true; text: string } | { ok: false; message: string }
  export function pruneBackups(names: string[], keep: number): string[] // nomi da eliminare
  ```
  Voce MCP: nome `album-flow`, `command` = `execPath`, `args` = `[serverScript, "--endpoint", endpointFile, ...(launchExe ? ["--launch", launchExe] : [])]`, `env` = `{ ELECTRON_RUN_AS_NODE: "1" }`. `launchExe` = `process.execPath` solo con `app.isPackaged`. Percorso configurazione Claude Desktop: `%APPDATA%\Claude\claude_desktop_config.json` (macOS `~/Library/Application Support/Claude/`). Claude Code: `claude mcp add album-flow --scope user -e ELECTRON_RUN_AS_NODE=1 -- "<execPath>" "<serverScript>" --endpoint "<endpointFile>"`. Prima di scrivere, copia del file in `claude_desktop_config.json.bak-<data>`.

- [ ] **Step 1:** Test: `mergeClaudeDesktopConfig(null, s)` → JSON con solo `mcpServers["album-flow"]`; con altre voci → restano identiche; con `"{rotto"` → `ok:false` e messaggio che dice di sistemarlo a mano; voce `album-flow` già presente → sostituita; `pruneBackups` di 12 nomi ordinati per data con `keep: 10` → i 2 più vecchi.
- [ ] **Step 2:** FAIL → **Step 3:** implementa; in `main.ts` avvia il bridge quando il renderer attiva l'interruttore (`setAgentEnabled`), `forward` = `webContents.send("filex:agent-request")` + attesa di `filex:agent-response` con lo stesso `id`; handler per tutti i metodi del Task 1; All'avvio, se la voce `album-flow` di Claude Desktop esiste e `command`/`args` differiscono da `agentClientSetup` (aggiornamento che ha spostato l'eseguibile), la riscrive con `mergeClaudeDesktopConfig`. `saveAgentBackup` scrive in `<userData>/album-flow-agent-backups/<data>-<label>.filex-album.json` e pota. Preload espone i metodi.
- [ ] **Step 4:** `npm run test:album-flow-agent-bridge` PASS; `build:shell` OK. Revisione DeepSeek di `main.ts` (parte nuova) e del config. Commit.

### Task 7: Esecutore dei comandi nel renderer

**Files:**
- Create: `apps/album-flow/src/agent/dispatch.ts`, `apps/album-flow/src/agent/useAgentBridge.ts`
- Test: `apps/album-flow/src/agent/dispatch.test.ts`
- Modify: `apps/album-flow/src/App.tsx`, `apps/album-flow/src/components/Workspace.tsx`

**Interfaces:**
- Consumes: Task 2 e 3; `scanDroppedPaths`, `enrichCandidates` (`desktop/importer.ts`); `planImport`, `applyImport` (`model/import.ts`); `parseAlbumProject`.
- Produces:
  ```ts
  export interface AgentHost {
    projects(): Project[]; active(): Project | null; openProject(id: string): void; addProject(p: Project): void;
    commit(updater: (p: Project) => Project): void; analysis(): LibraryAnalysis | undefined;
    backup(p: Project, label: string): Promise<void>; images: AgentImaging; styleNotes(): string; scanFolder(path: string): Promise<ImportCandidate[]>;
  }
  export async function dispatchAgent(host: AgentHost, tool: string, args: Record<string, unknown>): Promise<DesktopAgentContent[]>
  export function useAgentBridge(host: AgentHost | null): void
  ```
  Workspace registra `commit`/`analysis` presso App con una callback (`onAgentHost`); App costruisce `AgentHost`. `open_project` cerca per nome (contiene, senza maiuscole): 0 → errore con l'elenco, >1 → errore con i candidati, accetta anche un percorso `.filex-album.json` (letto via desktop). `build_album` con `replace` o `remove_spread` → `host.backup` prima del `commit`. Il risultato di ogni comando che modifica termina con `describeSpreads` degli spread toccati. `list_folder` riporta solo conteggi per sottocartella (mai i file uno a uno oltre 200). `dispatchAgent` copre tutti i `TOOL_NAMES` del Task 5: `set_chapters {chapters:[{title, refs?}]}` crea/rinomina/ordina con `createChapter`/`assignAssets` (`model/chapters.ts`); `create_project {name}` usa `createEmptyProject`; `import_photos {path, chapter?}` usa `scanFolder` + `planImport`/`applyImport` saltando i duplicati.

- [ ] **Step 1:** Test con `AgentHost` finto: `build_album` senza progetto attivo → testo «Apri prima un progetto con open_project»; `open_project {name:"giusy"}` con due progetti che contengono «Giusy» → errore con entrambi i nomi; `build_album {replace:true}` → `backup` chiamato prima di `commit`; strumento sconosciuto → errore «Comando sconosciuto».
- [ ] **Step 2:** FAIL → **Step 3:** implementa → **Step 4:** `npm run test:album-flow-agent` PASS, build Album Flow OK. Commit.

### Task 8: Provini e anteprime

**Files:**
- Create: `apps/album-flow/src/agent/imaging.ts`
- Test: `apps/album-flow/src/agent/imaging.test.ts` (solo la parte pura: griglia)

**Interfaces:**
- Produces:
  ```ts
  export interface AgentImaging { contactSheet(p: Project, refs: string[]): Promise<string>; viewPhotos(p: Project, refs: string[]): Promise<string[]>; renderSpreads(p: Project, indexes: number[]): Promise<string> } // base64 JPEG
  export function gridLayout(count: number, columns: number, cellW: number, cellH: number, labelH: number): Array<{ x: number; y: number; w: number; h: number }>
  export function createAgentImaging(): AgentImaging
  ```
  Provino 5×5, celle 300×300 con etichetta REF e ora; miniature dal caricatore di `desktop/api.ts` (bucket 360). `viewPhotos` fino a 6, lato lungo 1024. `renderSpreads`: `renderSpreadSvg` + `embedSpreadAssets` a bassa risoluzione, griglia 2 colonne, fino a 8, etichetta `#n`. Tutti i JPEG ≤ 1568 px di lato.

- [ ] **Step 1:** Test `gridLayout(25,5,300,300,24)` → 25 celle, ultima a `x=1200`, `y=4*324`. **Step 2:** FAIL → **Step 3:** implementa → **Step 4:** PASS; prova a mano nel Task 11. Commit.

### Task 9: Tasto «Connetti» e interruttore

**Files:**
- Create: `apps/album-flow/src/components/AgentConnectDialog.tsx`
- Modify: `apps/album-flow/src/components/Home.tsx`, barra dell'editor in `Workspace.tsx`, `apps/album-flow/src/styles.css`

Comportamento (spec, «Tasto Connetti»): interruttore «Connettore AI — sperimentale»; scelta Claude Desktop (bottone «Collega Claude Desktop» → `configureClaudeDesktop`, poi «Riavvia Claude Desktop»), Claude Code (comando con «Copia»), Altro client (JSON con «Copia»); stato «In attesa dell'AI…» / «AI collegata» da `getAgentStatus` ogni 2 s mentre la finestra è aperta; riga «Ultima azione: …»; esempi di frasi («Apri il lavoro *Rossi* e impagina la cerimonia»); nota privacy e token; campo «Le mie note di stile» (`localStorage` `filex.albumFlow.agentStyleNotes`). Spia nella barra dell'editor quando un client è collegato. Fuori da FileX (browser) il tasto non c'è.

- [ ] **Step 1:** `npm run dev:album-flow` dalla shell (`npm --workspace @photo-tools/filex-desktop run dev:album-flow`), apri la finestra, verifica a schermo i tre percorsi e la spia; console senza errori. **Step 2:** build Album Flow OK. Commit.

### Task 10: Stile dei matrimoni di Gennaro sugli strumenti MCP

**Files:**
- Modify: `.claude/skills/impagina-album/SKILL.md`
- Modify: `tools/album-ai/LEGGIMI.md` (rimando)

Riscrivi la procedura sugli strumenti MCP mantenendo regole e gusto: schede con i 9 campi e i ruoli di `LEGGIMI.md` scritte con `annotate_photos`; controllo orologi con `list_photos` (ora e fotocamera); numeri per capitolo, fogli fissi e quote da `stile-gennaro.json` e `ricette_ruoli.py` trascritti come regole leggibili; correzioni da `gusto-impaginazione-feste`; consegna con `render_spreads` + `check_album`. Il flusso Python resta come ripiego per chi non ha il connettore. Nessun dato di clienti nel file.

- [ ] **Step 1:** Scrivi; **Step 2:** rileggi contro `LEGGIMI.md` che nessuna regola sia persa (elenco ruoli e fogli fissi completo). Commit.

### Task 11: Prova vera e misura dei token

- [ ] **Step 1:** `npm run test:album-flow-agent`, `npm run test:album-flow-agent-bridge`, `npm run test:album-flow-flow`, `npm run test:album-flow-scenarios`, `npm run typecheck`, `npm run lint` → tutto verde.
- [ ] **Step 2:** Build di sviluppo aperta, connettore acceso, Claude Code collegato con il comando del Task 9 (scope utente). Su una copia di un progetto reale (foto in sola lettura): `status` → `open_project` → `list_photos` → `contact_sheet` → `annotate_photos` → `build_album` → `render_spreads` → `check_album`; Ctrl+Z annulla l'ultimo comando; con Album Flow chiuso la risposta è quella prevista.
- [ ] **Step 3:** Annota token e tempo dell'impaginazione completa (dal riepilogo del client) e i problemi visti; riportali a Gennaro.
- [ ] **Step 4:** Cancello di revisione: `security-review`, `simplify`, `code-review`, DeepSeek sul diff; correggi i problemi veri. `npm run check:git-hygiene` su albero pulito. Commit.
