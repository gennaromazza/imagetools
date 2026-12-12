# Album Flow: lo Stile del fotografo e il motore del racconto nel connettore AI

Data: 2026-11-30 · Stato: proposta da approvare · Segue: `2026-11-26-album-flow-mcp-design.md`

## Perché

Il connettore AI di Album Flow (server MCP, branch `claude/mcp-server-album-flow-06b280`, non unito) non è stato
rilasciato perché impagina in modo «matematico»: espone solo i comandi base (metti queste foto in questa pagina,
scegli la disposizione con meno bianco, margine/riempi) e lascia all'AI tutto il ragionamento, guidato da una skill
scritta a parole. Sul matrimonio di Gaetano e Adelaide (2026-11-27) l'AI non ha seguito la skill: il fotografo ha
dovuto tenere solo 41 pagine su 91, togliere 60 foto e aggiungerne 45, rifare chiesa e case, correggere bianco,
margini e ritagli, e su alcuni comandi l'AI è ripiegata sul mouse.

Il vecchio impaginatore a script (`tools/album-ai/`) funzionava meglio perché l'AI scriveva **solo le schede** delle
foto; scelta, abbinamento, fogli fissi e controlli li faceva un motore a regole (`motore_stile.py`,
`ricette_ruoli.py`) guidato da un profilo (`stile-gennaro.json`). Con il connettore quel motore è sparito.

Il connettore è un **prodotto da rivendere**: ogni fotografo deve avere il suo stile e poterlo insegnare. Lo stile
quindi non può vivere in una skill di Claude: deve vivere dentro Album Flow ed essere servito a qualunque AI collegata.

## Obiettivi

1. **Lo Stile del fotografo dentro Album Flow**: un profilo per fotografo (numeri, fogli fissi, preferenze di scelta,
   abitudini di pagina) che il connettore legge a ogni sessione e applica a ogni comando.
2. **Il motore del racconto in Album Flow**: dalle schede dell'AI e dallo Stile, Album Flow propone l'album intero
   (scene, scelta delle foto, abbinamenti, fogli fissi, riempi/foto intera, inquadratura sul soggetto) con il perché
   di ogni doppia. L'AI guarda le foto, scrive le schede, guarda le anteprime e corregge.
3. **Controllo sullo Stile**: `check_album` segnala le violazioni dello Stile del fotografo (come «Violazioni:
   nessuna» del vecchio motore), non solo problemi tecnici.
4. **Apprendimento**: lo Stile si misura sugli album finiti del fotografo e impara dalle sue correzioni (confronto tra
   la proposta del connettore e l'album finale), con regole nuove proposte e approvate dal fotografo.
5. **Tutte le funzioni utili dell'app nel connettore**, così nulla richiede il mouse: inquadratura della foto, testi
   e Racconto, foglio intero, modelli e preferiti, Mescola, bianco e nero, segna finito, varianti delle foto simili.
6. **Guida per chi compra**: come insegnare il proprio stile, dentro Album Flow e sul sito.

Criterio di riuscita: sul matrimonio di Gaetano e Adelaide, a partire dalle 555 schede già salvate, la proposta del
motore con lo Stile di Gennaro è molto più vicina al suo album finale del 28/11 di quanto lo fosse quella del
27/11 (oggi 41 pagine su 91 uguali, 60 foto cambiate), e rispetta tutti i fogli fissi.

## Non obiettivi

- Licenza e prezzo del modulo a pagamento (si decide a parte).
- Impaginare senza AI: il motore propone, ma le schede (cosa c'è nella foto, chi è il soggetto, l'espressione) le
  scrive l'AI guardando le foto. Nessun riconoscimento di immagini dentro Album Flow.
- Riscrivere Auto Build dell'app: resta com'è per chi non usa il connettore.
- Altri tipi di evento oltre al matrimonio nello Stile di base: il formato li permette, ma si consegna solo il
  matrimonio (le regole della festa di 18 anni restano note di Gennaro).

## Anti-obiettivi (cose che lo renderebbero un fallimento anche se «funziona»)

- L'AI che sceglie e abbina le foto a modo suo ignorando lo Stile (il problema di oggi).
- Uno Stile che solo Gennaro sa scrivere: chi compra non deve compilare JSON né scrivere 160 righe di regole.
- Regole apprese da un solo album imposte come leggi: una preferenza vista una volta si annota, non si impone.
- Lavoro a mano del fotografo cancellato: spread finiti o bloccati non si toccano, ogni modifica si annulla con Ctrl+Z.
- Cartelle delle foto originali toccate: sono sola lettura.

## Vincoli

- Monorepo npm, TypeScript; Album Flow in `apps/album-flow`, connettore nel main di `apps/filex-desktop`
  (`album-flow-mcp/`, `album-flow-agent-*.ts`), tipi in `packages/shared-types` e
  `packages/desktop-contracts` (regole di `AGENTS.md`).
- Il connettore va prima portato sull'Album Flow attuale: il branch è fermo al 2026-11-27, `main` ha 0.2.57
  («Salva sul file») e altri lavori. Conflitti possibili con Workspace, App, main, preload, contratti, portability.
- Le descrizioni dei comandi MCP restano brevi (ogni parola costa token a ogni richiesta).
- Ogni nuovo test va raggiungibile dalla Dev Console (`test:*` alla radice + categoria in
  `apps/filex-dev-console/server/index.ts`).
- Prima di un rilascio pubblico restano i punti già noti del connettore: il coordinatore aggiornamenti vede il server
  MCP come Album Flow aperto (stesso exe), test di chiusura delle dipendenze del pacchetto, fuse RunAsNode acceso,
  blocco a istanza singola tra build di sviluppo e installato.
- I dati dei clienti (schede, album, foto) non vanno nel repository: i test usano dati sintetici; le prove sui
  matrimoni veri si fanno in locale.

## Approcci considerati

- **A. Stile in Album Flow + motore del racconto in Album Flow (scelto da Gennaro).** Il vecchio motore Python viene
  riscritto in TypeScript dentro Album Flow e guidato da uno Stile per fotografo. Pro: le regole si applicano sempre
  allo stesso modo, con qualunque AI; il fotografo vede il perché di ogni doppia; meno token (l'AI non pianifica 50
  doppie a mente). Contro: è il lavoro più grande.
- **B. Ogni fotografo scrive la sua skill; al connettore solo i comandi mancanti.** Scartato: funziona bene solo con
  Claude, nessun cliente scriverà la skill, niente apprendimento, e l'AI continua a scegliere a modo suo.
- **C. Album Flow impagina da solo senza AI.** Scartato: si perde la lettura delle foto (soggetto, espressione, chi
  c'è), che è ciò che rende buono il racconto.
- **Variante scartata di A:** lasciare la scelta all'AI e controllarla con lo Stile solo alla fine. Costa meno ma è
  esattamente il problema visto il 27/11.

## Disegno

### 1. Lo Stile

Un documento per fotografo, salvato da Album Flow (come i modelli: archivio dell'app, più esporta/importa su file
`.filex-stile.json` per backup e secondo PC). Un fotografo può avere più Stili (es. «Matrimonio», «18 anni»); il
progetto ricorda quale usa. Album Flow ne include uno di base «Matrimonio».

Contenuto (riprende `stile-gennaro.json`, reso generico):
- **Formato e numeri**: doppie min/obiettivo/max, foto per doppia, quota della selezione, ritmo (alternanza di doppie
  dense e leggere, mai due leggere di fila).
- **Capitoli**: titolo, ordine, momenti che contiene, doppie min/max, foto per doppia, fattore delle scene.
- **Scene e simili**: pausa che chiude una scena (120 s), foto massime per scena (base + al minuto), «due foto quasi
  uguali mai su pagine diverse», varianti ammesse per la coppia.
- **Abitudini di pagina**: riempi o foto intera (anche per caso: es. «foto sola in pagina = riempi, più foto =
  intere»), quota di fogli interi, margini e pagine di pausa, bianco e nero, quante verticali sole, composizioni
  preferite (da `stile/modelli.json`).
- **Scelta delle foto**: punteggio dalla scheda (forza, regge la pagina, ruolo) con pesi del fotografo: priorità alle
  spontanee, ai parenti stretti, ai balli; penalità a soli invitati; chi può avere la cella grande (soggetto, non
  presenza; sposi mai più piccoli dei parenti).
- **Fogli fissi** (ricette) come dati, non codice: per capitolo, dove va (all'inizio, dopo un ruolo, alla fine), cosa
  va a sinistra e a destra (ruoli, quante foto, varietà di tipi), oppure un gruppo da impaginare insieme. Le ricette
  di `ricette_ruoli.py` (casa, chiesa, ristorante, torta, esterni) diventano i fogli fissi dello Stile di Gennaro e,
  rese generiche, di quello di base.
- **Vocabolario delle schede**: momenti, tipi e ruoli che le ricette riconoscono (oggi elenco fisso nella skill).
- **Regole a parole**: note del fotografo che non si traducono in numeri; il connettore le passa all'AI così come sono.
- **Provenienza** di ogni regola (misurata da quali album, detta dal fotografo, appresa da una correzione) e data.

### 2. Il motore del racconto (in Album Flow)

Riscrittura in TypeScript di `motore_stile.py` + `ricette_ruoli.py`, parametrica sullo Stile. Dalle schede del
progetto produce un **piano** (non lo applica da solo):
1. scarta le foto deboli e gli scarti; un solo scatto per gruppo di simili (gruppi di Album Flow, pacchetto condiviso
   delle foto simili), le altre restano varianti;
2. divide in scene per tempo (tenendo conto della correzione degli orologi già decisa);
3. ripartisce le doppie tra i capitoli secondo lo Stile (con il passaggio delle doppie avanzate);
4. applica i fogli fissi del capitolo, poi riempie il racconto libero scena per scena con le foto migliori, senza
   spezzare le scene, senza mescolare persone diverse in una pagina, senza dettagli tra i ritratti;
5. abbina le foto nelle pagine (forme che si incastrano, protagonista, foglio intero o diviso secondo lo Stile e la
   piega) e sceglie riempi/foto intera e l'inquadratura sul soggetto (`subject` della scheda);
6. ogni doppia porta il suo **perché** (ricetta usata, scena, foto escluse e motivo).

Il piano si applica con gli stessi meccanismi già esistenti (`build_album`, copia di sicurezza, Ctrl+Z, spread
protetti) e Album Flow conserva nel progetto una **copia della proposta** per il confronto successivo.

### 3. Il flusso del connettore

1. `status` restituisce anche lo Stile attivo; la guida servita a ogni AI (`style_guide`) è **generata dallo Stile**,
   così ogni AI la legge a ogni sessione.
2. L'AI guarda i provini e scrive le schede (`annotate_photos`, vocabolario dallo Stile); se mancano schede il motore
   lo dice e non propone.
3. **Nuovo `propose_album`**: il motore produce il piano con i perché; l'AI lo applica (o lo applica direttamente con
   un'opzione) e guarda le anteprime.
4. L'AI corregge con i comandi; **`check_album` controlla lo Stile** (fogli fissi spuntati uno per uno, numeri per
   capitolo, chi è grande, bianco, simili sparsi, cronologia) e i problemi tecnici.
5. Consegna: riepilogo per capitolo e cosa è rimasto fuori e perché.

### 4. Comandi nuovi del connettore (funzioni dell'app oggi non raggiungibili)

In ordine di utilità per il matrimonio:
1. inquadratura di una foto: zoom, spostamento, punto del soggetto, rotazione/raddrizza (`setItemView` e simili);
2. foglio intero/diviso di uno spread, scambio delle pagine, duplica spread;
3. testi: titolo e testo dell'Apertura, frasi del Racconto (`model/design.ts`, `model/story.ts`);
4. modelli e preferiti del fotografo, Mescola, specchia, divisore (`model/areas.ts`, `model/templates.ts`);
5. bianco e nero, bordo di una foto, segna finito, lucchetto;
6. varianti delle foto simili («Cambia variante»), momenti della giornata, controlli prima dell'export
   (`model/preflight.ts`).
Ritocco colore, layout libero sovrapposto, sfondi e grafiche: dopo, se servono.

### 5. Apprendimento

- **Misura dagli album finiti** (`learn_style` o comando simile): legge uno o più progetti finiti del fotografo in
  Album Flow e propone i numeri dello Stile (porta in TypeScript `analizza_progetti.py` ed `estrai_modelli.py`).
- **Dalle correzioni**: confronta la proposta salvata con l'album com'è ora (porta `confronta.py`): foto tolte e
  aggiunte con le loro schede, pagine rifatte, riempi/margini cambiati, doppie per capitolo. Ne ricava regole
  candidate; il fotografo (tramite l'AI) le approva o le scarta. Una differenza vista in un solo album resta nota.
- Le regole approvate entrano nello Stile con la provenienza.

### 6. Guida per chi compra

- In Album Flow, accanto a «Connetti AI»: «Insegna il tuo stile» (parti dallo Stile di base, fai misurare i tuoi
  album finiti, correggi la prima proposta e approva le regole).
- Sul sito: pagina dedicata al connettore e allo Stile (regola del sito in `AGENTS.md`).

## Parti e ordine

1. **Portare il connettore su main**: unire `claude/mcp-server-album-flow-06b280` nel branch di lavoro, risolvere i
   conflitti con 0.2.57, test e typecheck verdi.
2. **Stile**: tipi, archivio, esporta/importa, Stile di Gennaro (da `stile-gennaro.json`, ricette, skill e album del
   28/11) e Stile di base; `style_guide` generata dallo Stile.
3. **Motore del racconto** + `propose_album` + copia della proposta; taratura su Gaetano e Adelaide e su Nicola e
   Carla (in locale).
4. **`check_album` sullo Stile**.
5. **Comandi nuovi** (sezione 4).
6. **Apprendimento** (misura e confronto).
7. **Guida**: «Insegna il tuo stile» e pagina del sito; skill `impagina-album` ridotta a «usa il connettore e lo Stile».

Ogni parte si chiude con test e verifica; la 3 è la più rischiosa e va provata presto su un matrimonio vero.

## Verifica

- Test unitari del motore con schede sintetiche: una scena non si spezza, simili mai su fogli diversi, ogni foglio
  fisso presente quando le foto ci sono, numeri per capitolo nei limiti, sposi mai più piccoli dei parenti.
- Test di parità con il vecchio motore: stesse violazioni su un insieme di schede sintetico passato a entrambi.
- Prova reale in locale: proposta sulle schede di Gaetano e Adelaide confrontata con l'album finale del 28/11
  (pagine uguali, foto in comune, fogli fissi), stesso su Nicola e Carla.
- Prova nella finestra di Album Flow con Claude collegato, e misura dei token su un matrimonio intero.

## Scelte mie da controllare

- Lo Stile si salva nell'app (come i modelli) con esporta/importa su file, non dentro ogni progetto; il progetto
  ricorda solo quale Stile usa e conserva la proposta del connettore.
- Più Stili per fotografo (uno per tipo di evento); si consegna solo quello del matrimonio.
- I fogli fissi diventano dati; ciò che oggi le ricette riconoscono con parole nell'espressione («seduti», «con la
  madre») diventa un filtro di parole nel foglio fisso.
- Il motore propone e l'AI applica; c'è un'opzione per applicare subito.
- Lo Stile di Gennaro parte dal vecchio `stile-gennaro.json` (riempi sulle foto sole, metà fogli interi), che
  corrisponde al suo album del 28/11 meglio delle regole aggiunte il 27/11 («niente riempi», «niente fogli interi»):
  queste ultime diventano casi («foto sola = riempi, più foto = intere») misurati sul suo album.

## Lasciato a chi costruisce

Struttura dei file del motore, nomi esatti dei comandi nuovi, formato interno dello Stile, come mostrare il perché
nell'app, ordine dei sottopassi dentro ogni parte.
