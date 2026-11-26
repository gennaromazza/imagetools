# Album Flow — connettore AI (server MCP nativo)

Data: 2026-11-26 · Stato: approvato da Gennaro (2026-11-26)

## Perché

Oggi l'AI può impaginare un album con ragionamento (18° di Giusy, 2026-11-26) solo passando da fuori: export del
progetto, script sul JSON, riapertura con «Apri progetto…», e computer use per i clic. È lento e fragile.
L'impaginazione automatica dell'app è schematica: non sa chi c'è nella foto né che cosa racconta.

Obiettivo: il fotografo collega la **sua** AI ad Album Flow con un tasto «Connetti» e le dice, anche dal telefono,
«vai nella cartella X, apri il lavoro Y e impaginalo». L'AI guarda le foto, ragiona sul racconto e costruisce l'album
direttamente nell'app, che resta la fonte di verità. Prima lo prova Gennaro internamente; in futuro può diventare un
modulo a pagamento.

## Obiettivi (prima versione)

1. Tasto **Connetti** in Album Flow con la procedura guidata per collegare l'AI del fotografo.
2. Server MCP incluso nell'installazione di Album Flow: il fotografo non installa Node né altro.
3. Comandi di servizio: stato, elenco/apertura/creazione progetti, lettura di una cartella, importazione di foto.
4. Comandi per **vedere**: provini numerati, ingrandimenti, gruppi di foto simili, orari e fotocamere.
5. Comandi per **annotare**: schede per foto (momento, ruolo, con chi, forza, tiene la pagina), salvate nel progetto.
6. Comandi per **impaginare**: l'AI decide quali foto vanno in ogni pagina/foglio, quale è protagonista e se il foglio
   è intero; Album Flow calcola la geometria con il suo motore (`engine/generate.ts`).
7. Comandi per **controllarsi**: anteprima degli spread disegnata dall'app, controllo dei problemi (foto non usate,
   doppioni, risoluzione bassa).
8. Una **guida di stile** servita dall'MCP (come impaginare un racconto: matrimonio, festa), più le note di stile del
   fotografo modificabili nell'app.
9. Ogni modifica dell'AI si vede in diretta e si annulla con Ctrl+Z.

## Non obiettivi (prima versione)

- Licenza e pagamento del modulo (serve il server licenze: dopo la prova con 3–5 fotografi). Per ora il connettore è
  attivo per tutti gli utenti di Album Flow con licenza valida, oppure dietro un interruttore (vedi «Scelte»).
- Testi e frasi sugli spread, sfondi e decorazioni.
- Selezione degli scatti grezzi (resta a Image Select Pro): all'AI arrivano foto già scelte.
- AI integrata nell'app con chiave API propria (approccio 3, scartato).
- macOS: il disegno non lo esclude, ma si prova solo su Windows.

## Anti-obiettivi (sarebbe un fallimento anche se funziona)

- L'AI scrive o sposta file nelle cartelle delle foto originali.
- L'AI cancella progetti o lavoro del fotografo senza poterlo annullare.
- Un canale aperto in rete che altri programmi o altri PC possono usare.
- Strumenti così verbosi che un matrimonio costa decine di dollari di token.
- Il fotografo deve modificare file di configurazione a mano per collegarsi.

## Vincoli

- Monorepo npm, TypeScript; tipi condivisi in `@photo-tools/desktop-contracts` (AGENTS.md).
- Album Flow è la shell `apps/filex-desktop` avviata con `FILEX_TOOL=album-flow`; il renderer è `apps/album-flow`.
  I progetti vivono nel `localStorage` del renderer (`model/store.ts`); le modifiche dell'editor passano da `commit`
  in `components/Workspace.tsx` con cronologia annulla/ripeti (`history.ts`).
- Ogni modulo nuovo importato dal main process va nella whitelist `files` di `electron-builder.config.mjs`, con test
  sulla chiusura delle dipendenze e smoke test sul pacchetto (AGENTS.md, «Release»).
- Ogni test nuovo raggiungibile dalla Dev Console (script `test:*` alla radice + categoria Album Flow).
- La licenza FileX All Access resta controllata dal main process: il connettore non la aggira.

## Approcci considerati

1. **Ponte verso la finestra aperta — scelto.** Il server MCP (processo stdio avviato dall'AI) parla con Album Flow
   aperto tramite un canale locale; la finestra esegue i comandi con le funzioni dell'app. Diretta, annulla, anteprime
   vere. Costo: Album Flow deve essere aperto (il server lo avvia se è chiuso) e un canale da proteggere.
2. **Lavoro sul file di progetto.** Più semplice e funziona ad app chiusa, ma niente diretta, rischio di sovrascrivere
   l'album aperto e serve un secondo motore di disegno per le anteprime. Scartato.
3. **AI dentro Album Flow con chiave API.** Controllo totale dei token, ma non è MCP, il fotografo gestisce una chiave
   e diventa un altro prodotto. Scartato.

Gennaro ha scelto l'approccio 1, con la bozza e i ritocchi su richiesta, licenza dopo.

## Come funziona

```
AI del fotografo (Claude Desktop, Claude Code, …)
   │ stdio (MCP)
   ▼
album-flow-mcp  (script Node incluso nell'installazione, eseguito con l'Electron di Album Flow
   │             in modalità ELECTRON_RUN_AS_NODE: nessun Node da installare)
   │ named pipe locale \\.\pipe\filex-album-flow-<utente>  + gettone segreto
   ▼
main process Album Flow (filex-desktop, FILEX_TOOL=album-flow)
   │ IPC (tipi in desktop-contracts)
   ▼
renderer Album Flow: modulo «agente» che esegue i comandi sul progetto attivo via commit (annullabile)
```

- **Avvio:** se la pipe non risponde, il server MCP avvia Album Flow (percorso dell'eseguibile scritto nella
  configurazione dal tasto Connetti) e aspetta che sia pronto. Così il comando dal telefono funziona anche se l'app
  è chiusa, purché il PC sia acceso e l'AI del fotografo ci giri sopra.
- **Sicurezza:** solo named pipe dell'utente Windows corrente (nessuna porta TCP); gettone casuale salvato nella
  cartella dati dell'utente e letto dal server MCP; ogni richiesta senza gettone valido è rifiutata. Le cartelle delle
  foto si leggono soltanto. Nessun comando cancella progetti; le modifiche all'album sono passi annullabili.
- **Indicatore:** in Album Flow una spia «AI collegata» e una riga di stato con l'ultima azione dell'AI; un tasto per
  scollegare. Mentre l'AI lavora, le modifiche manuali restano possibili (l'AI rilegge lo stato prima di ogni comando;
  ogni comando che tocca uno spread porta la revisione letta e viene rifiutato se nel frattempo è cambiato).

## Tasto «Connetti»

Finestra guidata in Album Flow (Home e barra dell'editor):
1. Scegli l'AI: **Claude Desktop** (configurazione automatica), **Claude Code** (comando pronto da copiare),
   **Altro client MCP** (blocco JSON da copiare, con percorso e argomenti).
2. Per Claude Desktop: con il consenso del fotografo, aggiunge la voce `album-flow` in `claude_desktop_config.json`
   facendo prima una copia di sicurezza, senza toccare le altre voci; poi chiede di riavviare Claude Desktop.
3. Prova: «Scrivi a Claude: *Album Flow, sei collegato?*»; la finestra mostra quando arriva la prima richiesta.
4. Aiuto: cosa chiedere all'AI (esempi di frasi), privacy (le anteprime vanno al fornitore dell'AI), consumo di token.

## Gli strumenti MCP

Risposte compatte in testo/JSON essenziale; immagini solo quando servono. Nomi in inglese breve (più stabili per i
modelli), descrizioni e messaggi in italiano.

| Gruppo | Strumenti | Note |
|---|---|---|
| Servizio | `status`, `list_projects`, `open_project`, `create_project`, `list_folder`, `import_photos` | `import_photos` accetta una cartella (con sottocartelle opzionali) o un elenco di file; capitolo di destinazione opzionale |
| Capitoli | `set_chapters` | crea/rinomina/ordina capitoli e assegna foto in un colpo |
| Vedere | `list_photos`, `contact_sheet`, `view_photos`, `similar_groups` | `list_photos`: una riga per foto (numero, ora, fotocamera, orientamento, stelle, capitolo, gruppo simili, già usata, scheda sì/no). `contact_sheet`: provino JPEG con 20–30 foto numerate, in ordine di scatto. `view_photos`: fino a 6 foto più grandi |
| Annotare | `annotate_photos` | schede in blocco (i 9 campi di `tools/album-ai/LEGGIMI.md`), salvate nel progetto |
| Impaginare | `build_album`, `set_spread`, `insert_spread`, `move_spread`, `remove_spread`, `swap_photo` | `build_album`: l'intero piano in una chiamata (elenco di fogli; per ciascuno pagina sinistra/destra o foglio intero, foto in ordine, protagonista facoltativa); `set_spread` per i ritocchi. Il motore sceglie il layout migliore per quelle foto; l'AI può chiedere una variante |
| Controllare | `render_spreads`, `check_album` | `render_spreads`: panoramica di più spread in un'immagine (6–12 per immagine) o uno spread grande; `check_album`: foto non usate, doppioni, simili nello stesso foglio, DPI bassi, capitoli fuori ordine |
| Stile | risorsa/prompt `style_guide` | procedura e gusto (dal metodo di oggi e da `gusto-impaginazione-feste`), più le note di stile del fotografo |

Un'impaginazione tipo: `status` → `open_project` → `list_photos` → `contact_sheet` ×N → `annotate_photos` →
`build_album` → `render_spreads` → ritocchi → `check_album`.

## Risparmio di token

- La geometria la calcola Album Flow: l'AI manda solo elenchi di numeri.
- Provini numerati invece di foto singole; ingrandimenti solo sui dubbi; gruppi di simili calcolati in locale
  (`packages/photo-similarity`).
- Piano intero in una sola chiamata (`build_album`), schede in blocco.
- Dimensioni delle immagini scelte per stare sotto ~1.600 token l'una; descrizioni degli strumenti brevi.
- Le schede restano nel progetto: un ritocco il giorno dopo non richiede di riguardare tutte le foto.
- Da misurare sul prototipo con un matrimonio vero: token totali e costo con Sonnet e Opus.

## Metodo di costruzione

Claude progetta, scrive i test e rivede; la logica la scrive Gemini via OmniRoute
(`omniroute --output json chat --file prompt.txt -m gemini/gemini-3.1-pro-preview --no-history`), DeepSeek (combo
`deepseek-review`) fa il secondo parere sui punti rischiosi (canale, sicurezza, scrittura della configurazione).
Ai modelli esterni si mandano solo estratti di codice: niente segreti, percorsi privati o foto dei clienti.

## Scelte fatte da Claude (da controllare)

- **Dal telefono:** l'AI con l'MCP gira sul PC (Claude Code o Claude Desktop) e Gennaro la guida dal telefono con
  Remote Control. Nessun canale di rete nuovo: l'anti-obiettivo resta valido.
- **Prima versione interna:** si prova con la build di sviluppo (`dev:album-flow`) sul PC di Gennaro. La release
  pubblica (Novità, sito, test licenza e pacchetto, smoke test dello script MCP nell'installer) è un passo successivo
  e separato, con tutte le regole di AGENTS.md.
- **«Cartella X, lavoro Y»:** `open_project` cerca per nome tra i progetti dell'app (anche parziale; se più risultati,
  li elenca) e accetta anche un `.filex-album.json` su disco; `create_project` + `import_photos` partono da una
  cartella. Nessun progetto viene sostituito senza conferma esplicita nel comando.
- **Album già impaginato:** `build_album` aggiunge in coda di default; sostituisce solo con `replace: true`. Prima di
  ogni sostituzione o rimozione di spread Album Flow salva una copia del progetto nella cartella dati dell'utente
  (ultime 10), così si recupera anche dopo un riavvio, quando l'annulla non c'è più.
- **Avvio di Album Flow:** il tasto Connetti scrive nella configurazione il percorso dell'eseguibile in uso
  (`process.execPath`) e a ogni avvio dell'app lo ricontrolla e lo corregge se è cambiato dopo un aggiornamento. Con
  l'app già aperta il blocco a istanza singola la porta in primo piano; il server MCP aspetta la pipe pronta.
- **Guida di stile:** nel pacchetto va una guida generica sul racconto (ordine, momenti, protagonista, niente doppioni,
  pagine dettagli raccolte). Il gusto personale di Gennaro (`gusto-impaginazione-feste`, `stile-gennaro.json`) va nelle
  sue note di stile nell'app, non nella guida di tutti. **Per i matrimoni (decisione di Gennaro, 2026-11-26)** le sue
  note di stile sono la skill `impagina-album` (`.claude/skills/impagina-album/SKILL.md` e le regole di
  `tools/album-ai/`: formato schede, ruoli, fogli fissi, numeri per capitolo), riscritta per lavorare con gli
  strumenti MCP invece che con gli script Python.
- **Motore:** l'autoimpaginazione sa già dare la cella più grande alla foto con più stelle (`heroLargest`) e scegliere
  pagine separate o foglio intero (`splitMode`); il costruttore estende queste funzioni per la protagonista scelta
  dall'AI, con i test di `engine/` e `model/`.
- Il connettore nella prima versione è attivo con un interruttore nelle impostazioni di Album Flow («Connettore AI —
  sperimentale»), spento di default.
- Schede salvate nel progetto (campo nuovo e facoltativo per foto): viaggiano con «Esporta progetto».
- Una sola AI collegata alla volta; Album Flow serve il progetto attivo nella finestra.
- Claude Desktop è il primo client con configurazione automatica; gli altri con istruzioni da copiare.

## Lasciato al costruttore

- Formato esatto dei messaggi sulla pipe e gestione delle risposte lente (rendering).
- Dimensioni dei provini e numero di foto per provino, da tarare.
- Dove montare il modulo «agente» nel renderer, purché le modifiche passino dalla cronologia dell'editor.
- Come impacchettare lo script MCP (extraResources o ASAR spacchettato) rispettando le regole di release.
