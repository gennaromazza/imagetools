# Changelog

<!--
  FORMATO OBBLIGATORIO PER GLI HEADER DI VERSIONE "FileX Suite"
  =========================================================
  release-filex-suite.bat legge automaticamente da qui la versione piu
  recente della FileX Suite: cerca la prima riga che rispetta ESATTAMENTE
  questo pattern (regex, ancorata a inizio riga):

      ^## YYYY-MM-DD - FileX Suite X.Y.Z

  Esempio valido:
      ## 2026-08-19 - FileX Suite 0.1.38

  Regole da rispettare quando si aggiunge una nuova entry (umano o AI):
  1. Data in formato YYYY-MM-DD.
  2. Nome prodotto ESATTAMENTE "FileX Suite" (case-sensitive). NON usare
     varianti tipo "Filex Suite", "FileX-Suite", "Suite FileX": lo script
     non le riconoscerebbe e tornerebbe al prompt manuale.
  3. Versione in formato semver semplice X.Y.Z. Niente prefisso "v",
     niente suffissi pre-release come "-beta.1" (lo script li scarta).
  4. Le entry degli altri tool del monorepo (FileX Backup Guard, FileX
     Send, ecc.) NON devono contenere la stringa "FileX Suite" nel loro
     header, altrimenti verrebbero lette per errore al posto della Suite.
  5. Le nuove entry vanno sempre aggiunte in cima al file, subito sotto
     questo commento: lo script prende la PRIMA corrispondenza trovata,
     quindi l'ordine cronologico decrescente e' essenziale.

  Se questo formato cambia, aggiornare anche la regex corrispondente in
  release-filex-suite.bat, sezione "4. Richiesta nuova versione".
-->

## 2026-12-27 - Album Flow 0.2.65

- Gesti più sicuri sullo spread: il tasto destro non sposta più le foto, un clic su un separatore non lo muove, le frecce non rimescolano una pagina libera e in ritaglio muovono l'inquadratura, Canc toglie tutte le foto scelte, Ctrl + trascina lascia selezionata solo la copia, il clic su una pagina vuota la attiva ed Esc annulla un trascinamento in corso.

## 2026-12-12 - Image Select Pro 0.1.57

- Più veloce: il caricamento delle miniature era rallentato dal 30 novembre. Per ogni JPG oltre 4 MB il servizio immagini creava prima una copia a 2400 px (codifica, scrittura in cache su disco) e solo dopo la miniatura. Misurato su 12 JPG reali da 16,8 MB: da 204 a 604 ms a miniatura, con 0,6 MB scritti per foto. Ora la miniatura si ricava di nuovo direttamente dall'originale.
- Corretto: con più foto selezionate e il cursore su un'altra foto (raggiunta con le frecce o tolta dalla selezione col clic), P, stelle, colori (Ctrl+6…9, V, 0) ed etichette da tastiera finivano sulle foto selezionate, e P toglieva loro il Pick. Ora, come in Lightroom, valgono per tutta la selezione solo se il cursore è su una foto selezionata; altrimenti solo per la foto col cursore. Una foto nascosta dai filtri non diventa mai il bersaglio.
- Corretto: Maiusc+clic partiva sempre dall'ultima foto cliccata col mouse, anche dopo frecce, avanzamento automatico o anteprima grande, e selezionava foto in più. Ora il punto di partenza segue anche quei movimenti; Maiusc+frecce estende la selezione (prima spostava solo il cursore).
- Interno: la copia locale a 2400 px (`usePreviewMaster` in `DesktopThumbnailRequestOptions` e `DesktopPreviewOptions`) è facoltativa e la chiede solo Album Flow, che resta invariato sui dischi di rete; `resolveClassificationTargetIds` e il nuovo `resolveShiftArrowSelection` in `photo-selection.ts`. Prove: `test:photo-selector-selection`, `test:album-flow-network` e il nuovo `test:photo-selector-colors` (assegnazione e filtro colori), nella Dev Console.

## 2026-12-10 - Archivio Flow 0.1.47

- Lavori sempre nell'elenco: le cartelle dei lavori create ad app chiusa, o rimaste da un'importazione interrotta, ricompaiono all'avvio e si ritrovano in «Lavoro esistente».
- «Interrompi» non lascia più cartelle vuote senza lavoro: se nessuna foto è stata copiata le cartelle create si tolgono, altrimenti il lavoro resta nell'elenco e l'importazione si riprende da dove si era fermata; una cartella vuota rimasta si può riusare per lo stesso lavoro.
- Controllo della scheda visibile: prima della copia lo schermo mostra quanti file sono già stati controllati invece di sembrare bloccato, e «Interrompi» lo ferma subito.
- Riepilogo della scelta diviso per giorno (es. «2302 foto scelte di 2 giorni: 9 dic (1781), 10 dic (521)»), così si vede prima di copiare se sono entrate foto di altre date.



## 2026-12-12 - Album Flow 0.2.64

- Nuovo: connettore AI (server MCP). «Connetti AI» in Home e «AI» nell'editor collegano il tuo assistente AI ad Album Flow: legge le foto, scrive una scheda per ciascuna e impagina l'album con gli stessi layout, margini, cornici e ritocchi dell'editor. Il canale è locale (named pipe con gettone, nessun dato in rete), l'interruttore è spento di default e ogni modifica dell'AI passa dalla cronologia dell'editor, quindi si annulla con Ctrl+Z un passo alla volta.
- Nuovo: Stile del fotografo («Il tuo stile» nella finestra Connetti AI). Archivio di Stili con uno Stile per progetto, Stile di base del matrimonio, importazione ed esportazione di file di Stile, regole dette a parole; l'AI lo legge a ogni sessione e `check_album` controlla l'album anche sui fogli fissi e sulle regole dello Stile.
- Nuovo: motore del racconto (`propose_album`): propone l'album dalle schede delle foto con scene, tetto per scena, doppie per capitolo e ritmo; si applica solo con conferma esplicita e l'ultima proposta resta nel progetto (`agentProposal`) per imparare dalle correzioni.
- Nuovo: strumenti `photo`, `spread` e `text` (inquadratura, rotazione, bordo, blocco, varianti, divisione, scambio, duplica, Mescola, specchia, modelli, testi), `mono` in `set_style`, `page_layouts` e `set_layout`, provini e anteprime in ordine di scatto.
- Interno: server MCP in `apps/filex-desktop/src/album-flow-mcp/` (eseguito con l'exe di Album Flow e `ELECTRON_RUN_AS_NODE=1`), servizio nel processo principale, esecutore nel renderer (`apps/album-flow/src/agent/`), motore in `src/story/`, Stile in `src/style/`. Prove nella Dev Console: `test:album-flow-agent`, `test:album-flow-agent-bridge`, `test:album-flow-style`, `test:album-flow-narrative`.

## 2026-12-03 - Album Flow 0.2.63

- Migliorato: cursori fluidi nella finestra «Colore». Durante il trascinamento la foto si ridisegna su tela a ogni fotogramma con una bozza (tabella 17³ su 640 px, circa 20 ms invece di circa 100 ms più la codifica JPEG); dopo 180 ms di pausa arriva la versione piena (33³ sull'anteprima intera). Le foto dello spread dietro la finestra ricalcolano solo a cursore fermo, l'istogramma dopo 200 ms. Misurati circa 39 fps durante un trascinamento continuo.
- Migliorato: Mixer colori, Vividezza e mixer del bianco e nero lavorano in OKLCH (spazio percettivo): la tonalità resta stabile quando si cambia saturazione o luminanza, i colori fuori gamma perdono solo croma (mappatura della gamma a tonalità e luminosità costanti). I colori del mixer restano gli stessi otto, misurati nel nuovo spazio.
- Migliorato: le LUT (look e correzioni fuse) si applicano con interpolazione tetraedrica, esatta sulla diagonale dei grigi, e con un dithering deterministico di mezzo livello che elimina le bande nelle sfumature; stesso risultato a schermo e nell'esportazione.
- Sito: pagine «Editor del colore» e «Look da LUT» aggiornate con le nuove specifiche.
- Interno: `gradeTable` con lato variabile, cache delle tabelle in `render/lookImage.ts`, `components/GradedCanvas.tsx`, `rgbToOklch`/`oklchToRgb` in `model/colorTone.ts`. Due nuovi test in `test:album-flow-tone` (precisione e colori percettivi).

## 2026-12-03 - Album Flow 0.2.62

- Nuovo: finestra «Colore» (pulsante «Colore» nella colonna sinistra, dopo «Scambia le due pagine»): la foto selezionata in grande con i pannelli Look, Base, Curva, Color grading, Mixer colori, Copia e applica, Abbina ai colori dello spread e File originale. ← → passano alla foto precedente o successiva dell'album, anche negli spread vicini; «Prima» e \ mostrano l'originale; Ctrl/⌘+Z annulla anche dentro la finestra. Il pulsante colore della barra della foto è stato tolto (più spazio sugli schermi piccoli).
- Nuovo: istogramma RGB della foto finita con «Ombre chiuse» e «Luci bruciate» in percentuale; J o i triangoli mostrano i tagli sulla foto (rosso e blu). «Contagocce» (W) imposta Temperatura e Tinta da un punto grigio o bianco.
- Nuovo: in Base Luci, Ombre, Bianchi, Neri e Vividezza (la pelle si muove a metà); pannello «Curva» con curva RGB e per canale (fino a 16 punti, interpolazione monotona); «Bianco e nero» per foto con il suo mixer a otto colori e viraggio dal Color grading; Color grading per Ombre, Mezzitoni e Luci; Mixer colori (tonalità, saturazione, luminanza) su otto colori.
- Nuovo: «Copia impostazioni» (Ctrl/⌘+Maiusc+C) e «Incolla» (Ctrl/⌘+Maiusc+V) con la scelta delle parti, nella finestra e sulle foto selezionate dello spread o della libreria; «Applica a» pagina sinistra o destra, «Tutto lo spread», «Tutto il capitolo», «Tutto l'album» e «Foto selezionate» in libreria. Le parti scelte si ricordano.
- Correzioni: tutte le regolazioni restano nell'album e nell'esportazione (stessa tabella 3D per schermo, istogramma ed export); «Salva sul file» scrive ancora solo i cursori lineari ed è spento con look o altre correzioni. A 1100×740 i cursori della finestra non escono più dal pannello.
- Sito: nuova pagina «Editor del colore» (`website/strumenti/album-flow/editor-colore/`), collegata dalla pagina di Album Flow e da quella sui look, e nelle sitemap.
- Interno: campo facoltativo `colorTone` delle foto nello schema v2 (luci, ombre, bianchi, neri, vividezza, curve, bianco e nero, color grading, mixer; i progetti precedenti si aprono come prima), `model/colorTone.ts`, `model/colorPixels.ts` (istogramma, maschera dei tagli, contagocce), `pasteColor`/`ColorClip` in `model/colorOps.ts`, `hooks/usePhotoPixels.ts`, `components/ColorDialog.tsx` e `ColorTools.tsx`. Nuovo test `test:album-flow-tone` nella Dev Console e nel gate, tre operazioni sul colore nel fuzz di `scenarios.test.ts`.

## 2026-12-03 - Album Flow 0.2.61

- Nuovo: sezione «Look (LUT 3D)» nel «Ritocco colore». «Carica .cube…» aggiunge una LUT 3D (Adobe/Resolve, griglia 2-129, TITLE, DOMAIN_MIN/MAX, LUT_3D_INPUT_RANGE) ai look del fotografo, conservati su questo computer per tutti gli album; LUT 1D e file incompleti vengono rifiutati con un messaggio chiaro.
- Nuovo: per ogni foto si sceglie il look e la sua «Intensità» (0-100, mescola foto e look); i cursori del ritocco lavorano dopo il look. «Applica a tutto lo spread» mette lo stesso look a tutte le foto dello spread, «Togli dai miei look» lo toglie dall'elenco senza toccare gli album che lo usano.
- Il look si vede a schermo e nell'esportazione degli spread (JPG e SVG). Con un look attivo «Salva sul file» del ritocco è disattivato: scrivere il look nel JPG originale richiederà una release della Suite.
- Interno: `model/colorLook.ts` (lettura .cube, griglia ridotta a 33, tabella a 16 bit, interpolazione trilineare), campi facoltativi `colorLooks` del progetto e `colorLook` delle foto nello schema v2 (i progetti precedenti si aprono come prima), `render/lookImage.ts`, `hooks/useLookSrc.ts`, `hooks/useLookLibrary.ts`. Nuovo test `test:album-flow-look` nella Dev Console e nel gate, look nel fuzz di `scenarios.test.ts`. Pagina del sito «Look da LUT».

## 2026-12-01 - Album Flow 0.2.60

- Nuovo: riquadro «Data dell'evento» nella scheda Testo. Album Flow raccoglie i giorni dalle date di scatto, dal nome della cartella e (solo se mancano gli EXIF) dalle date dei file; le foto fra mezzanotte e le 5 contano come il giorno prima. Con più giorni si apre «Quale giorno è l'evento?», con numero di foto, orari e tre miniature per giorno, l'indicazione «come la cartella» e il sospetto di una fotocamera con l'orologio avanti o indietro di un giorno; «Un'altra data…» accetta un giorno scritto a mano (anni 1900-2100).
- Nuovo: i template con data (es. «Nomi e data») ricevono la data dell'evento nel loro formato: «26 settembre 2026», «26.09.2026», «Primavera 2026», giorno della settimana compreso. Se la data non è scelta e le foto hanno più giorni, Album Flow la chiede prima di inserire il template.
- Nuovo: le date dei testi diverse da quella dell'evento compaiono nel riquadro con «Correggi» (riscrive nello stesso formato), «Mostra» e «Va bene così», e come avviso non bloccante nel controllo prima dell'export. Le date lontane più di due anni dall'evento non vengono controllate.
- Nuovo: controllo ortografico italiano nei campi di testo della finestra di Album Flow, con suggerimenti (al massimo cinque), «Aggiungi al dizionario» e le voci di modifica al tasto destro. Usa il correttore del sistema operativo; è spento nei campi di numeri, colori, ricerca e nei nomi utente dei social. Sottolinea i testi mentre si scrivono o si modificano.
- Sito: nuova pagina «Testi senza errori e la data giusta» (`website/strumenti/album-flow/testi-e-date/`), collegata dalla pagina di Album Flow e nelle sitemap.
- Interno: `model/eventDate.ts` (indizi, date nei testi, correzione), campi facoltativi `eventDate`, `eventDateIgnored` del progetto e `cameraModel` delle foto nello schema v2 (i progetti precedenti si aprono come prima); menu del tasto destro in `apps/filex-desktop/src/edit-context-menu.ts`, attivo solo per Album Flow. Nuovi test `test:album-flow-event-date` e `test:album-flow-spellcheck` nella Dev Console e nel gate, tre operazioni sulla data nel fuzz di `scenarios.test.ts`.

## 2026-12-01 - Album Flow 0.2.59

- Corretto: su una pagina automatica, trascinando le maniglie del ritaglio (doppio clic sulla foto) la pagina non diventa più «Disposizione libera». Il riquadro disegnato diventa il nuovo formato della foto, come scegliendolo dal menu Forma, e le altre foto della pagina si adattano da sole; si continua a vedere la stessa parte della foto.
- Migliorato: con «Riempi lo spazio» la maniglia in alto o in basso cambia l'altezza e si adatta la foto sopra o sotto; la maniglia laterale cambia la larghezza e si adatta la foto accanto. Prima veniva sempre allargata la foto vicina, anche trascinando il lato alto.
- Invariato: sulle pagine già libere la cornice si sposta e la foto resta ferma, come prima. Non compare più l'avviso «la pagina ora è libera».
- Interno: `cropFrameTo` in `model/freeCrop.ts` distingue pagina automatica e libera; `fitShapedCells` accetta il lato preferito (`ShapeAxisPreference`); nuove prove in `freeCrop.test.ts` e nel fuzz di `scenarios.test.ts`. Schema v2 invariato.

## 2026-11-30 - Album Flow 0.2.58

- Corretto: aprendo lo stesso album da due PC non chiede più ogni volta di ricollegare le foto. Quando il disco condiviso ha un nome diverso su ciascun PC (per esempio `E:` su quello che lo condivide e `Z:` o `\\PC\E` sull'altro), Album Flow lo capisce dalla cartella in cui si trova il file del progetto, prova la corrispondenza su un campione di foto e solo se le trova le ricollega tutte da sole. Prima ogni «Ricollega» riscriveva i percorsi nel file e l'altro PC doveva ricollegare di nuovo, all'infinito.
- Nuovo: la corrispondenza trovata (anche con un «Ricollega» fatto a mano) resta ricordata su quel PC e vale per tutti gli album; non entra mai nel file. Ritrovare le foto non conta come modifica: un album salvato resta «Salvato sul file» e uscendo non chiede di salvare.
- Migliorato: con le foto su un disco di rete l'album si carica molto più in fretta. Alla prima lettura di una foto pesante (oltre 4 MB) il PC ne tiene una copia locale a 2400 px e da lì ricava miniature e anteprime, invece di riscaricare ogni volta tutto l'originale (circa 20 MB a foto); due richieste della stessa foto leggono il file una volta sola. Su foto reali dal disco condiviso: 3,6 volte meno dati letti dalla rete e circa il 30% più veloce già dalla prima apertura; dalla seconda le immagini arrivano dal disco locale.
- Corretto: una risposta lenta della rete non fa più comparire foto «non trovate». Una foto conta come mancante solo se due controlli riusciti non la trovano; il controllo procede a piccoli gruppi e, se manca qualcosa, si ripete tornando nella finestra (per esempio dopo aver ricollegato l'unità di rete).
- Interno: `model/pathRemap.ts` (corrispondenze, campione, archivio locale), `desktop/presence.ts` (controllo dei file), `preview-master-policy.ts` e copia a 2400 px in `native-image-service.ts` (stessa chiave della cache delle anteprime a quella taglia, solo con l'impronta dimensione+data del file); 17 prove in `test:album-flow-network` (nella Dev Console). Schema v2 invariato, nessun canale IPC nuovo.

## 2026-11-27 - Album Flow 0.2.57

- Nuovo: «Salva sul file» (in alto, accanto a «Esporta»; `Ctrl/⌘+S`) per lavorare sullo stesso album da due PC in rete. Un album aperto da un file `.filex-album.json` con «Apri progetto…» resta collegato a quel file su questo PC; il pallino accanto al pulsante dice se il file è aggiornato, se ci sono modifiche non salvate, se un altro PC l'ha cambiato o se non si raggiunge. Un album non ancora collegato chiede la cartella la prima volta.
- Nuovo: uscendo dall'album con modifiche non salvate sul file chiede Salva / Non salvare / Annulla; aprendo un album collegato (dalla Home o da «Apri progetto…») avvisa se un altro PC ha salvato una versione più nuova o se il file è diverso, invece di sostituire l'album in silenzio come prima.
- Nuovo: non sovrascrive mai il file se un altro PC l'ha cambiato senza chiedere (Sovrascrivi / Carica la sua versione / Annulla); alla chiusura del programma salva da solo sul file solo se nessun altro l'ha toccato, altrimenti lascia le modifiche su questo PC.
- Migliorato: sotto 1400 px di larghezza Drive, Provino, Carosello, Auto Build e Salva sul file mostrano solo l'icona (il nome resta nel suggerimento): a 1100×740 nessun pulsante esce più dalla barra in alto.
- Da sapere: il collegamento al file sta nell'archivio locale di ciascun PC (schema v2 invariato, nessun canale IPC nuovo); le foto non sono nel file, quindi i due PC devono vedere il disco delle foto con la stessa lettera (es. `E:`); i caroselli per i social non viaggiano nel file. Lavorare sullo stesso album nello stesso momento da due PC non è gestito: vince la versione salvata per ultima, dopo la domanda.
- Interno: logica pura in `model/fileLink.ts`, accesso al disco in `desktop/projectFile.ts`, interfaccia in `hooks/useFileSync.ts` e `components/FileSyncDialog.tsx`; 14 prove in `test:album-flow-filelink` (nella Dev Console). Specifica e piano in `docs/superpowers/`.

## 2026-11-27 - FileX Suite 0.1.68

- Nella Suite e nella FileX Dock lo strumento di stampa compare con il suo nome attuale, Print Flow, al posto di Batch Print Layout.
- La scheda di Print Flow descrive il ritaglio in serie degli ordini di stampa. Allineati anche i testi del sito.

## 2026-11-26 - Print Flow 0.3.0

- Print Flow è stato rifatto: carichi le foto di un ordine, le dividi in gruppi (formato, «Riempi» o «Foto intera», bordino bianco, logo), controlli i ritagli ed esporti una cartella di JPG a 300 DPI per ogni gruppo, senza mai sovrascrivere.
- Restano i formati Polaroid, Instax e Hi-Print con la loro cornice, il logo, le copie per foto e l'arrivo delle foto da Archivio Flow. L'ordine resta salvato alla chiusura.
- Nuovo: «Ordine cliente» (la cartella di esportazione porta nome e data) o «Lavoro veloce» senza nome. Interfaccia ridisegnata nello stile della Suite.
- JPG, PNG e WebP si esportano partendo dal file originale, ridotti alla misura di stampa con un filtro di qualità e salvati con il colore a piena risoluzione.
- Nuova vista «Tutte le foto»: carichi la cartella una volta e scegli il formato foto per foto, anche dalla finestra di ritaglio.
- Nel ritaglio vedi l'originale a piena risoluzione, i suoi dati, un punteggio di stampa per ogni formato e la foto intera con il riquadro del taglio.
- «Modifica in Photoshop»: apre una copia accanto all'originale e si aggiorna quando salvi; con più versioni installate scegli tu quale usare.
- Cronologia dei lavori nella schermata iniziale; a fine export la cartella si apre da sola.
- Corretto: negli export lunghi con foto molto grandi compariva «The source image cannot be decoded».
- Non ci sono più: più foto sullo stesso foglio, scelta della carta, export PDF, TIFF, PNG e ZIP, bianco e nero, segni di taglio.

## 2026-11-19 - Image Select Pro 0.1.56

- Corretto: nell'anteprima grande, tenere premuto un tasto di classificazione (stelle, P, X, U, colori) non assegna più il voto a raffica alle foto successive. Con l'avanzamento automatico attivo un «5» tenuto premuto valutava foto consecutive e P o X facevano lampeggiare lo stato. Ora un tasto premuto vale una sola decisione.
- Corretto: se il file del progetto non si riesce a leggere (per esempio bloccato dall'antivirus o da un servizio di sincronizzazione, oppure danneggiato) il salvataggio automatico non lo riscrive più da zero. Prima poteva perdere il tipo di progetto e l'identificativo del master, e la cartella non veniva più riconosciuta come master.
- Interno: `resolvePhotoClassificationShortcut` ignora `KeyboardEvent.repeat`; `buildProjectFileAutosave` in `workspace-mode.ts`; `updatePhotoSelectorProjectFile` accetta `null` per rifiutare la scrittura. Prove in `pick-toggle.test.ts` e `project-file-autosave.test.ts` (`test:photo-selector-pick-toggle` e `test:photo-selector-project-autosave`, nella Dev Console).

## 2026-10-30 - Image Select Pro 0.1.54

- Corretto: RAW e JPG della stessa foto tenuti in cartelle diverse (per esempio «RAW» e «JPG») comparivano come due schede separate, perché l'abbinamento funzionava solo con i due file nella stessa cartella. Ora l'abbinamento vale anche tra cartelle diverse e lo scatto resta una sola scheda con il badge «RAW + JPG» (`groupEntriesByBaseName`).
- Prudenza: tra cartelle diverse il nome uguale non basta, perché il contatore di una fotocamera può ripartire (IMG_0001 in due servizi diversi). I due file si uniscono solo se sono gli unici candidati con quel nome e sono stati scritti a meno di 60 secondi l'uno dall'altro; senza una data di modifica attendibile, o con più candidati ugualmente vicini, restano separati. Nella stessa cartella non cambia nulla.
- Interno: la logica d'abbinamento è in `raw-jpg-pairing.ts` (prima stava dentro `folder-access.ts`) con 12 prove in `raw-jpg-pairing.test.ts` (`test:photo-selector-raw-jpg-pairing`, nella Dev Console).
- Da sapere: la scheda di una coppia sta nella cartella del JPG, quindi il filtro per la cartella «RAW» non la mostra; copia, sposta e Cestino agiscono su entrambi i file anche se stanno in cartelle diverse.

## 2026-11-18 - Album Flow 0.2.56

- Migliorato: «Salva sul file…» del ritocco colore ora rifiuta con un messaggio chiaro i JPG che non può correggere in modo fedele: foto CMYK, in scala di grigi o con un profilo colore diverso da sRGB (Adobe RGB, Display P3…), perché sul file i colori non coinciderebbero con quelli visti a schermo; per queste foto resta «Modifica nell'editor» (Photoshop). Il file non viene toccato e non resta nessuna copia di sicurezza.
- Migliorato: la copia di sicurezza dell'originale si fa solo quando la nuova immagine è pronta, così un'elaborazione fallita non lascia copie inutili.
- Interno: prove nuove in `photo-color-service.test.ts` (`test:album-flow-adjust-file`, nella Dev Console). Da sapere, dall'audit: se si sposta la cartella delle foto dopo una correzione, la copia di sicurezza (legata al percorso del file) non viene ritrovata e una nuova correzione ne salverebbe una del file già corretto; il canale di scrittura accetta solo veri JPG ma non verifica che il file appartenga all'album.

## 2026-11-18 - Album Flow 0.2.55

- Nuovo: «Ritocco colore» sulla foto (pulsante nella barra della foto selezionata, dal «⋯»): luminosità, contrasto, saturazione, temperatura e tinta (da -100 a 100) e «Reimposta». La correzione è non distruttiva: sta nel progetto (`AlbumAssetV2.colorAdjust`, campo facoltativo, un file album vecchio si apre uguale) e si vede nell'album, nelle anteprime dei layout e nell'esportazione; il file della foto non cambia.
- Nuovo: abbinamento dei colori con le altre foto dello spread. «Adatta questa foto» avvicina la foto all'aspetto delle altre; «Uniforma lo spread» avvicina tutte al loro aspetto medio (sostituisce le correzioni già fatte su quelle foto). Si misura luminosità, contrasto, dominante e intensità dei colori in Lab su una miniatura e si cercano i cursori con margini prudenti (tinta ±30, contrasto ±45); il risultato è una correzione normale, modificabile e annullabile.
- Nuovo: «Salva sul file…» scrive la correzione sul JPG originale, solo dopo una conferma esplicita («Sì, sovrascrivi il file»). Alla prima scrittura l'originale viene copiato nella cartella dati del programma e «Ripristina l'originale» lo rimette com'era; EXIF, profilo colore e orientamento restano e la foto non viene ruotata. Dopo il salvataggio la correzione esce dal progetto in ogni passo della cronologia, così «Annulla» non la riapplica su un file già corretto. Vale solo per i JPG; «Modifica nell'editor» (Photoshop) resta com'era.
- Interno: una sola matematica (saturazione, poi pendenza e intercetta per canale) letta come filtro SVG a schermo e nell'esportazione e come `recomb` + `linear` di sharp nel file (`colorAdjust.ts`, `colorMatch.ts`, `colorOps.ts`, servizio `photo-color-service.ts`); nuovi canali `applyPhotoColorToFile`, `restorePhotoOriginal`, `hasPhotoOriginalBackup` in `@photo-tools/desktop-contracts`. Prove nuove: `test:album-flow-adjust` e `test:album-flow-adjust-file`, entrambe nella Dev Console.
- Da sapere: provato in Electron su foto sintetiche, non su uno spread reale (l'abbinamento va tarato); su foto con profilo colore non sRGB il filtro a schermo non è stato verificato; nessun confronto prima/dopo.

## 2026-11-18 - Album Flow 0.2.54

- Migliorato: la calamita delle foto nelle pagine libere si sente di più. Aggancia entro 7 px (prima 4), le linee guida sono più spesse, il centro di una foto si allinea al centro di un'altra (due foto una sotto l'altra con larghezze diverse si centrano) e una foto accanto o sotto un'altra si ferma alla distanza «spazio tra le foto» della pagina, anche quando non ci sono altre foto da imitare (`snapMove`, `snapEqualGaps` con `standardGaps`). Vale anche per lo spostamento di più foto insieme; Alt la esclude e il pulsante «Calamite» la spegne.
- Nuovo: «Aggiungi sotto» nella scheda Testo. Con un testo selezionato si continua il blocco (Paragrafo, Occhiello, Riga piccola, Titolo, Didascalia) senza tornare all'elenco degli stili: il nuovo testo nasce sotto tutto il blocco con la stessa larghezza, lo stesso asse e lo stesso colore e resta agganciato al gruppo. Se sotto non c'è posto nella pagina il blocco sale quanto serve; se nemmeno così ci sta, un avviso lo dice e non cambia nulla (`addTextBelow`).
- Interno: prove nuove in `snap.test.ts` (`test:album-flow-snap`) e `design.test.ts` (`test:album-flow-design`), già nella Dev Console. Da sapere: i gesti sono stati provati nell'app Electron in sviluppo; non c'è un test automatico dell'interfaccia.

## 2026-11-17 - Album Flow 0.2.53

- Nuovo: i comandi della pagina libera non coprono più il foglio. Ritaglio, «Scegli più foto», «Selezione ad area», «Scegli tutte le foto» e «Torna al layout automatico» sono icone nella barra in basso (testo al passaggio del mouse, spente quando non servono); sono spariti i pulsanti dentro il foglio e anche «Fine ritaglio» sulla foto.
- Nuovo: «Selezione ad area»: con il pulsante acceso il rettangolo si trascina anche sopra le foto, per sceglierne molte e muoverle, allinearle o ridimensionarle insieme; «Scegli più foto» e Maiusc/Ctrl + clic non azzerano più la scelta quando si prende una foto.
- Nuovo: stessa distanza tra le foto. Spostando o ridimensionando una foto (o un gruppo) la calamita aggancia lo spazio uguale a quello tra altre due foto e le quote in cm diventano verdi con «=» quando coincidono (`snapEqualGaps`, `gapMeasures`).
- Nuovo: mentre si trascina una foto la frase accanto al riquadro dice cosa succederà («Scambia le due foto», «Nuova colonna a sinistra»…) e dopo il rilascio un avviso conferma con «Annulla» (`describeDrop`); un ritaglio che rende libera la pagina lo segnala e «Torna al layout automatico» ha il suo avviso con «Annulla».
- Migliorato: le strisce ai lati del foglio restano in una colonna ordinata con livelli compatto e minimo (container query), la barra inferiore va sempre a capo e il pulsante di scambio delle pagine sta sotto quello del collegamento.
- Nuovo: nell'anteprima per il cliente la lente in alto accende le zone sulle foto e un clic apre la foto in grande con zoom, rotella, trascinamento, frecce e Esc (nuovo `PreviewLightbox.tsx`).
- Interno: prove nuove in `snap.test.ts` ed `engine.test.ts` (già in `test:album-flow-snap` e `test:album-flow-engine`, nella Dev Console). Da sapere: i gesti (calamita «=», rilascio con frase) hanno solo prove sulla logica, non test automatici dell'interfaccia.

## 2026-11-10 - Album Flow 0.2.52

- Nuovo: nella libreria le foto simili si vedono tutte di base (pile aperte), così non si sceglie per errore; la casella «Mostra tutte le foto di ogni gruppo (pile aperte)» nei filtri riporta le pile chiuse, e la scelta si ricorda.
- Nuovo: pulsante «Simili» nella barra della libreria per attivare o disattivare raggruppamento e momenti in un clic (prima stava solo nei filtri).
- Nuovo: nella vista grande (Spazio) Backspace aggiunge all'elenco tutte le foto simili del gruppo della foto mostrata, restando su quella; un secondo Backspace le nasconde.

## 2026-11-06 - Album Flow 0.2.51

- Nuovo: Lightroom vede le tue classificazioni. Dal menu di una foto della libreria (tasto destro) i nuovi «Segno» (selezionata, scartata, nessuno) e «Colore» (rosso, giallo, verde, blu, viola) valgono anche per più foto insieme e vengono scritti nel file XMP accanto alla foto, come già le stelle: Lightroom li legge come stato e come etichetta colore (con «Solo di questo album» i file non cambiano). Le etichette personalizzate arrivano in Lightroom come parole chiave.
- Nuovo: nel filtro della libreria, sezione «Lightroom»: «Scrivi nei file per Lightroom» scrive in tutti i file segno, colore ed etichette (le stelle di un file già esistente non si toccano); «Rileggi da Lightroom» riporta nell'album stelle, segno e colore cambiati in Lightroom (con «Solo di questo album» le stelle restano le tue). In Lightroom serve Metadati › Leggi metadati dal file; per i JPG Lightroom legge l'XMP incorporato nel file, non il sidecar.
- Interno: `upsertXmpFlags`, `readXmpKeywords` e `dc:subject` in `packages/photo-metadata`; `setPickStatus`, `setColorLabel`, `applySidecarReadings` in `model/library.ts`; `lightroom.test.ts` (`test:album-flow-lightroom`, nella Dev Console) e nuovi casi in `test:photo-metadata-xmp`.

## 2026-11-06 - Image Select Pro 0.1.55

- Corretto: P e X ora si comportano come in Lightroom: premuti su una foto già selezionata (o scartata) tolgono lo stato. Con più foto selezionate lo stato si toglie solo se ce l'hanno tutte; U, stelle e colori non cambiano. Vale in griglia, anteprima veloce, striscia e foto simili.
- Nuovo: le etichette personalizzate vengono scritte anche come parole chiave nel file XMP, quindi Lightroom le mostra nel pannello Parole chiave (le tue parole chiave restano).
- Interno: `toggleOffPickShortcut` in `photo-classification.ts`, `pick-toggle.test.ts` (`test:photo-selector-pick-toggle`, nella Dev Console).

## 2026-11-03 - Album Flow 0.2.50

- Nuovo: caroselli con impaginazione manuale. Alla creazione di un carosello si sceglie «Impaginazione manuale» (predefinita) o «Impaginazione automatica». Con la manuale le slide partono vuote: le foto di ogni slide le metti tu, nell'ordine che preferisci (l'elenco è in ordine di scatto, senza classifica), e si dispongono da sole in una griglia con le foto intere, finché non ne sposti una a mano; «Ordina le foto» rimette tutto in ordine. Solo dopo, nella scheda «Modello», compaiono i modelli adatti a quante foto hai messo in quella slide («Modelli per N foto», prima quelli del tuo stile e poi «Altri stili»): il modello usa esattamente le tue foto, ognuna nello spazio che le sta meglio, senza aggiungerne né toglierne. Dalla scheda «Foto» si torna alla disposizione libera. Le slide si aggiungono con «Vuota»; stile, colori e «Non ritagliare le foto» cambiano solo l'aspetto. Nel carosello a mano nessuna funzione automatica rifà le slide (riscelta, variante, numero di slide, vendita).
- Nuovo: modello «Slide vuota» (`sh-blank`), una tela senza foto in disposizione libera; l'impaginazione automatica resta com'era. `Carousel.manual`, modulo `social/manual.ts` (`blankCarousel`, `addPhotosToSlide`, `tidySlide`, `tidyRects`, `templatesForCount`, `applyTemplateToPhotos`, `availableInOrder`) e `social-manual.test.ts` con 11 prove.

## 2026-11-03 - Album Flow 0.2.49

- Nuovo: nei caroselli per i social l'interruttore «Non ritagliare le foto» (nello Studio, sotto «Tipo di carosello», e nella finestra «Nuovo carosello»). Con l'interruttore acceso ogni foto, in qualunque stile e modello, si vede intera con le sue proporzioni vere, centrata nel suo spazio e dentro la tela, con il fondo della slide attorno e sempre rettangolare (niente forme tonde o ad arco). Restano com'erano le inquadrature scelte a mano, gli sfondi sfocati e i panorami. L'opzione si salva nel carosello (`Carousel.whole`) e sopravvive a cambio di stile, «Altra variante», «Riscegli le foto» e passaggio a «Con vendita».
- Nuovo: stile «Minimal» per i caroselli, solo foto intere su fondo chiaro: sette modelli (una foto con margine, a tutta slide, con grande margine, due affiancate, due in colonna, tre in colonna, quattro in griglia), nessun testo, nessuna forma, nessuna slide di vendita; dei modelli comuni solo il panorama. Gli altri quattro stili non cambiano.
- Corretto: il tasto I («Per i social») sullo spread segnava la foto selezionata in libreria, se ce n'era una, invece di quella dello spread (valeva anche per K, P e M). Ora conta la zona attiva: sullo spread la foto (o le foto scelte insieme), in libreria la selezione della libreria. Segnando più foto insieme, se la segnalazione manca a qualcuna si mette a tutte, se ce l'hanno tutte si toglie a tutte (prima ogni foto veniva invertita da sola). Funzione pura `toggleAssetsTag` con test.
- Test: nuovo `social-whole.test.ts` (foto intere in ogni modello e formato, Minimal, salvataggio e passaggi di stile); quattro test sugli stili escludono Minimal con un commento.

## 2026-11-03 - Album Flow 0.2.48

- Nuovo: dalla striscia delle foto simili («N simili» sulla foto) si possono usare anche altre foto dello stesso gruppo, non solo sostituire quella attuale. Il «+» su una miniatura la aggiunge allo spread, nella stessa pagina e dopo la foto di partenza; «Usa tutte (N)» aggiunge tutte le simili libere in un colpo solo. In una pagina libera le nuove foto partono accanto alla prima (a destra, a sinistra se non c'è posto) o a cascata, mai sopra. Con la pagina bloccata o con 12 foto non si aggiunge nulla e un messaggio dice perché; Ctrl/⌘ + Z annulla. Funzione pura `addAlternatives` in `model/similar.ts`, con tre test in `similar-alternatives.test.ts`.
- Corretto: le barre della foto selezionata («ritaglia» e «⋯», raddrizzamento) usavano sfocatura dello sfondo, ombra larga e dissolvenza: su alcuni PC lasciavano capsule scure sovrapposte nei punti dove la barra era stata prima. Ora hanno sfondo pieno e ombra leggera, senza sfocatura né dissolvenza. Non riproducibile con le foto di prova: se sull'album vero le capsule fantasma tornano, serve il gesto che le fa comparire.

## 2026-11-03 - Album Flow 0.2.47

- Corretto: spostando una foto o un gruppo nelle pagine libere la calamita non centrava nella pagina: i bersagli erano solo i bordi delle altre foto, i bordi dell'area e la piega, ma non il centro della pagina. Ora il centro di ogni pagina è un punto di aggancio (orizzontale e verticale; con la piega anche il centro dello spread), per una foto sola e per un gruppo; Alt resta «senza aggancio».
- Corretto: Ctrl/⌘ + trascinamento creava una copia anche con un clic appena tremato, lasciando foto identiche sovrapposte e nascoste (e raddoppiate in stampa). Ora la copia parte solo oltre 10 px di trascinamento, `duplicateFrames` non crea mai una copia a meno di 2 mm dall'originale e Ctrl/⌘ + clic aggiunge o toglie la foto dalla selezione multipla, come Maiusc + clic.
- Corretto: la striscia delle varianti simili, aperta dal segnalino «N simili», usciva dal foglio con le foto alte fino al bordo dello spread. Ora sta sotto la foto se resta almeno il 28% dello spread, altrimenti dentro la foto, appoggiata in basso sopra il segnalino.
- Test: `snap.test.ts` ha il caso del punto-centro della pagina e `freeGroup.test.ts` quello della copia sopra l'originale.

## 2026-11-02 - Album Flow 0.2.46

- Nuovo: gesti da programma di grafica nelle pagine libere (Layout → «Sposta le foto liberamente»). Trascinando sullo sfondo si traccia un rettangolo di selezione che prende le foto sfiorate, in qualunque direzione (Maiusc le aggiunge); Ctrl/⌘ + A sceglie tutte le foto libere dello spread; Esc toglie la selezione. Trascinando una foto della selezione si muove tutto il gruppo con la calamita sul riquadro che lo contiene (Alt = senza aggancio); quattro maniglie d'angolo ingrandiscono o riducono tutte le foto insieme tenendo fermo l'angolo opposto, senza deformarne nessuna e fermandosi prima del limite del 4% della pagina. Frecce: 1 mm, Maiusc + frecce: 10 mm (senza foto libere scelte restano la navigazione tra gli spread). Con due o più foto mobili compare la barra «N foto» con sei allineamenti e «distribuisci» in orizzontale e verticale (spazi uguali, servono tre foto). Logica pura in `engine/arrange.ts` e `model/freeGroup.ts`; foto bloccate e pagine con il layout bloccato restano ferme.
- Nuovo: durante lo spostamento di una foto o di un gruppo compaiono le distanze in cm dalle foto vicine (la più vicina per ogni lato, solo tra foto che si fronteggiano; visibili anche con Alt). Ctrl/⌘ + trascinamento copia la foto o il gruppo: l'originale resta, un riquadro tratteggiato mostra dove nascerà la copia, che mantiene inquadratura, forma, bordo e rotazione e sta davanti alle altre (`duplicateFrames`); non copia su pagine piene (12 foto) o bloccate. Una foto usata due volte compare tra gli avvisi del controllo prima dell'export.
- Migliorato: le varianti simili si trovano a colpo d'occhio. Ogni foto che ne ha mostra sempre il segnalino «N simili» (prima compariva solo se non era selezionata ed era un'etichetta senza clic): un clic apre una striscia di miniature ancorata alla foto, passando il mouse su una miniatura la foto sullo spread cambia solo per prova e torna com'era uscendo, il clic la sceglie. Esc chiude la striscia senza togliere la selezione; A / Maiusc+A restano per scorrere le varianti. Le foto bloccate mostrano la striscia ma non si cambiano.
- Test: nuovo `test:album-flow-group` (`freeGroup.test.ts`, nella Dev Console e in `test:album-flow-all`) su selezione a rettangolo, allineamento, distribuzione, scala di gruppo, distanze, copia con inquadratura e bordo, pagine piene e bloccate; il fuzz di `scenarios.test.ts` ha due operazioni in più (gesti di gruppo, copia). Pagina del sito dedicata ai gesti sulle pagine libere.

## 2026-10-29 - Album Flow 0.2.45

- Corretto: riempiendo una pagina a mano (rilasci sul bordo o tra due foto, scambi, aggiunte) le foto potevano ridursi a pochi millimetri o a zero e sparire in stampa senza alcun avviso: nelle prove con «foto intera» su mezza pagina, con 8 foto una cella scendeva sotto i 2 cm nel 61% dei casi e a 12 foto circa una volta su trenta arrivava a 0 mm. Ora nessuna cella scende sotto 15 mm (`MIN_CELL_MM`) per colpa di un gesto: se succederebbe, le stesse foto, nello stesso ordine, si ridispongono con il primo layout calcolato che rispetta la soglia (`settleCellFloor`, chiamato da `aligned`; `dropOnSpreadPlanned` dice se è successo) e un messaggio lo spiega. Non tocca pagine bloccate, libere o non peggiorate dal gesto. `areaCandidates` scarta inoltre i candidati con una cella sotto 1 mm.
- Corretto: margine, spazio tra le foto e bordo avevano limiti validi per qualunque pagina (spazio fino a 3 cm, margine fino a 10 cm): su un terzo di foglio o con dodici foto portavano le celle a zero. Ora un aumento si ferma dove l'area utile resta di almeno 5 cm per lato e nessuna cella scende sotto soglia (`usableStyle`); vale anche con le pagine collegate e con «Applica a tutto l'album». Le diminuzioni passano sempre e, se il valore è stato fermato, un messaggio lo dice.
- Corretto: «Togli dallo spread» (Canc) ignorava il lucchetto della pagina e richiudeva il layout bloccato (`removeRefusal`). Togliere la foto dall'album la toglie comunque anche dalle pagine bloccate.
- Corretto: sbloccare una pagina non riallineava le foto, anche se il messaggio di una forma scelta a pagina bloccata dice «sblocca per riallinearle». Ora le foto in «foto intera» si riallineano (come con «Allinea foto»); non nello spread segnato come finito.
- Corretto: ruotare una foto la ruotava anche negli altri spread dove era bloccata. Ora una foto bloccata in un qualunque spread non si ruota (`rotationRefusal`); dalla libreria le altre foto selezionate si ruotano e il messaggio dice quante sono state saltate.
- Migliorato: il controllo prima dell'export avvisa delle foto che misurano meno di 15 mm sul lato corto (`stats.tooSmall`): prima una foto minuscola aveva moltissimi dpi e il controllo non la vedeva.
- Test: `manual.test.ts` (`test:album-flow-manual`, nella Dev Console) riempie pagine con 160 prove di rilasci in punti casuali, prova scambi in pagine fitte, stili estremi, lucchetto, sblocco, rotazione e controllo prima dell'export; il fuzz di `scenarios.test.ts` ha due operazioni in più (rilascio da un punto del foglio, rotazione) e gli invarianti rifiutano celle sotto 1 mm.

## 2026-10-27 - Album Flow 0.2.44

- Corretto: «Riscegli le foto» usa sempre e soltanto le foto segnate «Per i social» di adesso, anche se il carosello aveva un elenco più largo (foto aggiunte a mano e non segnate non rientrano) o più stretto (le segnate lasciate fuori tornano). Solo se nessuna foto è segnata pesca tra le foto del carosello. Dopo la riscelta la lista del carosello torna quella di partenza (le segnate).
- Migliorato: se le foto segnate non bastano per le slide, «Riscegli le foto» di tutto il carosello riduce il numero di slide al più alto con cui nessuna foto si ripete (`fitSlideCount`, mai sotto 2) invece di ripetere foto, e un messaggio lo dice; con foto in abbondanza il numero resta. Una slide con disposizione libera la tiene solo se le sue foto sono tra quelle scelte. Nota: con pochissime foto segnate (meno di quelle che servono ad apertura e chiusura dello stile, per esempio meno di sei in «Galleria») qualche ripetizione resta, perché le slide non scendono sotto 2.
- Migliorato: anche «Riscegli le foto» di una sola slide pesca sempre tra le foto segnate di adesso (oltre a non mettere mai foto già usate e a cambiare modello se le libere non bastano).
- Test: `social-simple.test.ts` e `social.test.ts` provano la riscelta sulle sole foto segnate, la riduzione delle slide senza ripetizioni, il numero invariato con foto in abbondanza, la foto aggiunta a mano che non rientra e la disposizione libera.

## 2026-10-27 - Album Flow 0.2.43

- Corretto: nei caroselli già fatti restavano foto non segnate «Per i social». Nella 0.2.42 le foto già mostrate da una slide venivano considerate sempre «del carosello»: quelle rimaste da prima (quando le scelte automatiche pescavano da tutto l'album) restavano nell'elenco e «Riscegli le foto» le ripescava, soprattutto quando le foto segnate erano meno degli spazi. Ora le foto del carosello sono solo quelle dell'elenco (`assetIds`, o le segnate «Per i social»); una foto scelta a mano con «Scegli la foto» o il panorama entra nell'elenco da sola.
- Nuovo: avviso in alto quando una slide mostra foto fuori elenco (non segnate o scartate), con «Sostituiscile» (le cambia con foto dell'elenco, le altre slide non cambiano) e «Tienile» (le aggiunge all'elenco). In «Foto del carosello» si vede anche quante foto dell'elenco non sono segnate e quante foto segnate sono scartate.
- Migliorato: «Riscegli le foto» di una sola slide non mette mai foto già usate in altre slide (né quelle che la slide ha già, così ne esce una nuova). Se le foto libere non bastano per il modello, o hanno la forma sbagliata, la slide passa a un altro modello dello stesso stile e tipo con tante foto quante ce ne sono (testi dei campi comuni conservati) e un messaggio lo dice; senza foto libere non cambia nulla e suggerisce «Scegli le foto…».
- Test: `social-simple.test.ts` riproduce il carosello vecchio con foto non segnate (ogni scelta automatica resta nelle segnate, «Sostituiscile» e «Tienile») e prova «Riscegli le foto» di una slide (mai foto già usate, cambio di modello con poche foto o forma sbagliata, nessuna foto libera).

## 2026-10-26 - Image Select Pro 0.1.53

- Corretto: nel pannello «Simili» lo Spazio su una foto appena cliccata la teneva (Pick) e scartava le altre varianti invece di ingrandirla. Ora un clic sulla foto la sceglie e basta, lo Spazio apre l'anteprima grande limitata alle foto del gruppo (con gli stessi tasti della griglia) e per tenere una foto si usa «Tieni solo questa», P o Invio.
- Nuovo: «Simili» è una schermata a tutto schermo, gruppo per gruppo: varianti grandi in ordine di scatto con stelle e Pick/Scartata/Neutra su ognuna (tasti 1-5, P, X, U), elenco dei gruppi a lato, ← → tra le foto, ↑ ↓ tra i gruppi, N per il prossimo da decidere ed Esc per tornare alla griglia. «Nella griglia» chiude la schermata e porta la foto in vista.
- Nuovo: lente (L, rotella per l'ingrandimento): lo stesso punto ingrandito su tutte le varianti, per confrontare occhi e dettagli.
- Nuovo: più foto da tenere nello stesso gruppo: P su ognuna, poi Invio o «Scarta le altre» chiude il gruppo. «Scarta le più morbide» scarta solo le varianti nettamente meno nitide (sotto il 70% della migliore). Con foto a colori e in bianco e nero nello stesso gruppo non c'è una consigliata, perché il contrasto del bianco e nero falserebbe la nitidezza.
- Nuovo: dopo ogni decisione un avviso con «Annulla»; Ctrl+Z riporta anche al gruppo annullato. Le anteprime dei prossimi gruppi si preparano in anticipo.
- Corretto: il motivo della foto consigliata diceva «prima della serie» anche quando non era il primo scatto; ora dice «di poco più nitida» o «esposizione migliore».

## 2026-10-23 - Album Flow 0.2.42

- Nuovo: caroselli «Solo foto». Un carosello nuovo contiene soltanto le foto, in layout diversi e al massimo con una parola o una frase breve: niente più «Prenota», domande frequenti, data da segnare, recensione, elenchi di servizi o pagine dell'album, che prima comparivano in ogni stile. Nella creazione guidata si sceglie «Solo foto» o «Con slide di vendita»; sotto «Stile» si passa dall'uno all'altro tenendo foto e testi dei modelli che restano; le singole slide di vendita si aggiungono a mano dal gruppo «Vendita e contatti» (anche nell'elenco dei modelli). 18 modelli sono marcati come «di vendita»; ogni stile ha apertura e chiusura con una foto. I caroselli già salvati non cambiano: se contengono slide di vendita restano «Con vendita».
- Corretto: il carosello prendeva anche foto non segnate «Per i social». Solo il piano iniziale rispettava la selezione; «Riscegli le foto», «Altra variante», cambio di stile, slide nuove, cambio di modello e «Riscegli» della singola slide ripescavano da tutto l'album, e le foto segnate erano solo favorite con un punteggio. Ora il carosello ha le sue «Foto del carosello» (le segnate «Per i social», o la scelta fatta nella creazione guidata) e ogni scelta automatica resta lì dentro; una foto messa a mano resta del carosello. «Scegli le foto…» (colonna di sinistra) aggiunge o toglie foto e sostituisce quelle tolte che erano già in una slide.
- Nuovo: filtro «Per i social» nella libreria. Accanto a «da usare» e «usate» c'è «N per i social», e in Filtri la sezione «Segnalini»; si somma agli altri filtri.
- Nuovo: la finestra di esportazione segnala (come informazione, senza bloccare) le foto del carosello che non sono segnate «Per i social» quando l'album ne ha di segnate.
- Migliorato: l'avviso «sono cambiate le stelle o le foto segnate» chiarisce che «Riscegli le foto» riparte dalle foto segnate adesso.
- Test: nuovo `social-simple.test.ts` (modelli di vendita, «Solo foto» in ogni stile/formato/seme, passaggio da un tipo all'altro, foto del carosello in ogni operazione automatica, salvataggio, avviso in esportazione, filtro della libreria), raggiungibile dalla Dev Console con `test:album-flow-social`.

## 2026-10-23 - Album Flow 0.2.41

- Nuovo: raffiche e foto simili in pile. Nella libreria gli scatti a raffica e le foto ripetute della stessa inquadratura stanno in una pila «×3» con in cima la consigliata, scelta per stelle e poi per nitidezza ed esposizione; il clic sulla pila la apre. Con il tasto destro «Togli dal gruppo delle simili», «Separa il gruppo (non sono simili)» e, con più foto selezionate, «Unisci … foto come simili»: le correzioni si salvano nel file dell'album e «Ripristina i gruppi automatici» le annulla.
- Nuovo: tasto A e Maiusc+A sulla foto selezionata passano alla variante successiva o precedente dello stesso scatto senza cambiare la cornice; le frecce accanto alla foto fanno lo stesso.
- Nuovo: momenti della giornata dalle pause tra gli scatti. Un clic sull'ora di un momento in libreria ne seleziona le consigliate; la scheda «Adatte a questo spread» propone le foto dello stesso momento e con toni simili a quelle già in pagina; F e U pescano dal momento giusto.
- Nuovo: Auto Build con «Una pagina non mescola due momenti» e l'interruttore «Una sola foto per gruppo di simili». L'interruttore è spento di default, così entrano tutte le foto scelte nel Selector: sulle foto di un matrimonio reale un gruppo univa due foto all'altare con persone diverse, e accesa una delle due sarebbe rimasta fuori senza avviso.
- Nuovo: i controlli prima dell'export avvisano di due foto quasi uguali nello stesso spread, del bianco e nero accanto al colore e di un momento diviso tra due spread.
- Corretto: il motivo della foto consigliata diceva «prima della serie» anche quando non era il primo scatto; ora dice «di poco più nitida» o «esposizione migliore».

## 2026-10-23 - Image Select Pro 0.1.52

- Nuovo: raffiche e foto quasi uguali. Image Select Pro riconosce gli scatti fatti a raffica (stessa fotocamera, pochi istanti di distanza) e le foto della stessa inquadratura scattate poco dopo, confrontando le miniature. Ogni variante ha in basso a sinistra un badge «≈ 2/5»; la foto consigliata, in oro con la scritta «Consigliata», è scelta in base alle stelle e poi a nitidezza ed esposizione.
- Nuovo: pannello «Simili», dal pulsante «Simili (N)» nella barra in basso o con un clic sul badge di una foto. Mostra ogni gruppo con la consigliata per prima: un clic su una foto la tiene (Pick) e segna come Scartate le altre varianti, in un solo passo che si annulla con Ctrl+Z; i file non vengono toccati. «Tieni la consigliata», «Seleziona», «Confronta» e il filtro «Solo da decidere» aiutano a passare in fretta da un gruppo all'altro.
- Nuovo: se un gruppo è sbagliato, «Separa» lo scioglie, la × su una foto la toglie dal gruppo e «Unisci la selezione come simili» crea un gruppo a mano. Le correzioni valgono finché la cartella resta aperta; «Ripristina gruppi automatici» le annulla.
- Migliorato: il riconoscimento è lo stesso di Album Flow e lavora in background a griglia ferma, senza rallentare lo scorrimento; dare stelle cambia solo la foto consigliata, senza ricalcolare i gruppi.

## 2026-10-23 - Album Flow 0.2.40

- Nuovo: ritaglio libero con le maniglie. Con il ritaglio aperto (doppio clic sulla foto, Invio o il pulsante «Ritaglia» sulla foto) compaiono otto maniglie su lati e angoli: trascini un bordo dove vuoi, senza seguire le proporzioni, e la foto resta ferma: si taglia solo ciò che esce dalla cornice. Maiusc su un angolo mantiene le proporzioni; il bordo si ferma dove finisce la foto. Funziona anche con la foto raddrizzata, in «Foto intera» e in «Riempi lo spazio».
- Migliorato: al primo ritaglio libero la pagina diventa a disposizione libera senza cambiare a vista, e «Torna al layout automatico» la riporta com'era.
- Migliorato: sulla foto selezionata il piccolo «⋯» è diventato una capsula scura ben visibile con «Ritaglia» e «⋯», leggibile anche su foto chiare; i comandi completi restano dietro «⋯» e nel tasto destro.
- Corretto: trascinando il separatore della libreria le barre dei comandi a sinistra e a destra del foglio non passano più da una a due colonne (con i nomi di spazio, margine e bordo che sparivano): il formato a due colonne dipende ora dalla finestra, non dall'altezza della zona di lavoro.

## 2026-10-23 - Image Select Pro 0.1.51

- Corretto: nella finestra «Esporta» il menu «Preset di partenza» mostrava nome e descrizione sulla stessa riga; il testo lungo allargava il contenuto oltre il riquadro e tagliava il campo «Cartella di destinazione», il pulsante «Scegli…» e il pulsante «Esporta». Ora il menu mostra solo il nome, la descrizione sta sotto, e il contenuto scorre se la finestra è bassa.
- Corretto: la nota sui RAW diceva che sarebbero stati saltati, ma vengono convertiti. Ora spiega che escono dall'anteprima JPEG incorporata dalla fotocamera, senza le modifiche di Camera Raw, e che per includerle si esporta da Camera Raw o Photoshop.

## 2026-10-21 - Image Select Pro 0.1.50

- Corretto: Maiusc+clic nella griglia ora sostituisce la selezione con il nuovo intervallo invece di aggiungerlo a quella precedente. Dopo aver lavorato sulle foto 1–20, Maiusc+clic sulla 21 e poi sulla 40 lascia selezionate solo le 21–40, senza deselezionare a mano il gruppo precedente. Per aggiungere un intervallo alla selezione esistente usa Ctrl+Maiusc+clic (Cmd+Maiusc su Mac), come già avviene con il lasso.

## 2026-10-20 - Image Select Pro 0.1.49

- Migliorato: nell'anteprima grande la barra sotto la foto è ora una sola riga ordinata. Restano a vista le stelle, Confronta, lo zoom (slider, percentuale, «Adatta» e un lucchetto per «Mantieni zoom»), Info, «Apri pannelli» e la ✕ per chiudere. Ruota sinistra/destra, Schermo intero, Salva copia, Condividi, «Stelle sulla foto», «Avanza dopo classificazione» e «Mantieni zoom» sono nel nuovo menu «⋯». I dati di benchmark non occupano più la barra: compaiono in piccolo in fondo al menu. Il pulsante zoom mostra «220%» o «Adatta» e la riga info del file è più corta.

## 2026-10-20 - Image Select Pro 0.1.48

- Nuovo: nell'anteprima grande un badge sopra la foto, in alto a sinistra, mostra a colpo d'occhio le stelle assegnate (in oro, le altre in grigio), Pick o Scartata e il pallino del colore; non compare se la foto non ha niente di assegnato e non compare nel Confronto. Il pulsante «Valutazione: …» della barra lo imposta su Sempre, Al cambio foto (visibile circa tre secondi poi sfuma) o Nascosta; la scelta resta su questo PC.
- Migliorato: nell'anteprima grande la barra con nome file, dimensioni e pulsanti passa sotto la foto, seguita da Stelle, Stato, Colore e dalla fascia delle miniature; la foto occupa tutta la parte alta e l'ordine con il tasto Tab segue quello che si vede. Corretto anche il calcolo dell'altezza quando si apre il pannello Condividi.

## 2026-10-20 - Album Flow 0.2.39

- Migliorato: le foto passano da una pagina all'altra nei due sensi anche quando una delle due è a disposizione libera. Trascina la foto sull'altra pagina (la pagina d'arrivo si evidenzia) oppure usa «Sposta nella pagina destra» / «Sposta nella pagina sinistra» dal tasto destro sulla foto; in una pagina libera la foto arriva dove la lasci.
- Corretto: «Torna al layout automatico» mostrava una fila di strisce dopo un template libero o dopo l'arrivo di una foto dall'altra pagina; ora ripristina un layout vero, con le foto allineate in «Foto intera».
- Corretto: in «Foto intera» i template a divisioni e i layout preferiti disallineavano le foto; ora tengono la loro forma e le divisioni si regolano perché le foto restino a filo.
- Corretto: cambiando la divisione dello spread con una sola pagina libera diventava libera anche l'altra. Aggiungere una foto o cambiare divisione non cambia più il ritaglio fatto a mano delle altre foto.
- Corretto: «Scambia le due pagine» portava il layout bloccato nella pagina sbloccata e schiacciava le foto libere con le divisioni un terzo / due terzi; ora con il lucchetto o con lo spread finito non scambia e lo spiega, e le foto restano allineate e nelle loro proporzioni.
- Corretto: una foto libera che sborda nell'altra pagina poteva comparire sopra a schermo e sotto nel JPG esportato (o il contrario con «Porta dietro le altre»), e una foto rilasciata su quella parte finiva nella pagina sotto. Ora schermo, esportazione e rilascio seguono lo stesso ordine.
- Migliorato: Mescola di tutto lo spread lascia com'è la pagina libera e lo dice con un messaggio; Mescola della singola pagina la riporta ai layout automatici.
- Migliorato: con il lucchetto le foto della pagina restano ferme anche a mano (spostamento, misura, rotazione e livello delle foto libere, separatori, specchio); si possono ancora sostituire e scambiare. Il cuore dei preferiti non salva più una pagina libera: si salva come template.

## 2026-10-20 - Image Select Pro 0.1.47

- Selezione con il controller: supporto ai pad Xbox 360 e generici (Gamepad API). Croce o levetta sinistra spostano la foto attiva, LT/RT scorrono le foto, A = Pick, X = Scartata, Back/View = Neutra, LB/RB = una stella in meno o in più, Y = zoom, Start/Menu apre e chiude l'anteprima, B la chiude, la levetta destra sposta la foto ingrandita. Ogni pulsante riusa le scorciatoie da tastiera già esistenti, quindi valgono le stesse regole su selezione multipla e avanzamento automatico; un pulsante tenuto premuto classifica una sola volta.
- Pulsanti personalizzabili: da «Info» > «Personalizza pulsanti…» (o dalla scheda Controller delle Impostazioni) si assegna ogni comando al pulsante premuto sul pad; un pulsante comanda una sola azione e la mappatura resta su questo PC. I pad senza layout standard mostrano «Pulsante N».
- Impostazioni riorganizzate in sei schede (Generale, Etichette, Controller, Prestazioni, Filtri, Diagnostica) al posto di un'unica colonna lunga; i dati tecnici di cache e RAM sono raccolti in «Dettagli tecnici», chiusi di default. Le funzioni non cambiano.

## 2026-10-16 - Album Flow 0.2.38

- Corretto: le strisce dei comandi a sinistra e a destra del foglio si adattano allo spazio che la zona di lavoro ha davvero, non all'altezza della finestra. Su schermi ad alta risoluzione con scala di Windows (per esempio 2880 × 1800 al 200%) la striscia verticale non ci stava e tagliava i pulsanti in fondo («Collega» e «Scambia»): ora passa da sola al formato a due colonne.
- Corretto: con il touchpad, dopo il doppio clic su una foto (ritaglio) il pinch ingrandisce la foto invece di raddrizzarla. Ctrl, Alt o ⌘ premuti davvero raddrizzano come prima.

## 2026-10-16 - Album Flow 0.2.37

- Corretto: sui portatili con schermo piccolo o scala di Windows al 125-150% la finestra di Album Flow usciva dallo schermo (strisce di destra e pulsanti in alto tagliati, tasto di chiusura fuori vista). Ora la finestra si adatta all'area utile dello schermo e si apre centrata.

## 2026-10-16 - Album Flow 0.2.36

- Corretto: sugli schermi piccoli le strisce a sinistra e a destra del foglio tornano allineate. Spazio e Margine uscivano dalla colonna e venivano tagliati («cm» ora sta sotto il valore), Bordo occupa tutta la riga e le sigle non vanno a capo. Le strisce ripiegabili della 0.2.35 sono state tolte: non servono più.
- Corretto: dopo aver ritagliato una foto (ingrandita o spostata), Mescola, i layout proposti e i tasti 1-9 ne mantengono il taglio: nella nuova cella si vede ancora tutta la parte che avevi scelto.
- Corretto: dopo aver scelto il formato di una foto («Quadrata 1:1», 3:2…) Mescola non resta più ferma con poche foto: propone anche altre disposizioni, con il formato applicato nelle celle.
- Corretto: «Dividi» su una pagina con foto libere non lascia più foto quasi tutte fuori pagina.
- Nuovo test automatico che prova ogni pulsante di uno spread e le loro combinazioni (oltre 2000 passi casuali), raggiungibile dalla Dev Console.

## 2026-10-15 - Album Flow 0.2.35

- Nuovo: sul touchpad il pinch (due dita che si allargano o si chiudono) ingrandisce e riduce il foglio, come Ctrl + rotella; il doppio clic sullo sfondo lo riporta a «Adatta alla finestra».
- Nuovo: Maiusc + due dita su e giù sul foglio cambiano lo spazio tra le foto; con Alt anche il margine della pagina attiva.
- Corretto: sui campi Spazio, Margine e Bordo la strisciata a due dita del touchpad ora cambia il valore un passo ogni poco movimento, invece di schizzare al massimo.
- Nuovo: le strisce dei comandi accanto al foglio si possono ripiegare con la freccia in alto, per dare più spazio al foglio sui notebook; la scelta resta per le aperture successive. Sotto i 1280 px di larghezza passano al formato compatto e la barra inferiore va a capo.
- Migliorato: se «Modo», Spazio, Margine o Bordo non adattano le foto perché il layout è bloccato, lo spread è segnato come finito, la disposizione è libera o ci sono foto con forma scelta, compare un avviso che spiega il motivo.

## 2026-10-14 - Album Flow 0.2.34

- Corretto: nella finestra «Esporta l'album» le schede JPG e SVG scelgono soltanto il formato; l'esportazione parte dal pulsante «Esporta N spread», così puoi regolare prima risoluzione, qualità e spread.
- Nuovo: se la cartella scelta contiene già file con gli stessi nomi, compare un avviso con l'elenco e si sostituiscono solo dopo conferma («Sostituisci»). Prima gli omonimi venivano rinominati.
- Corretto: dopo l'esportazione la cartella si apre davvero sul file creato.
- Nuovo: ogni testo appena aggiunto (manuale, Racconto, Libreria, stili) parte in rosso acceso, per non lasciarlo mimetizzato su una foto scura. Il colore si cambia come sempre.
- Nuovo: i controlli prima dell'export segnalano i testi sopra una foto, quasi trasparenti, minuscoli, vuoti, fuori pagina, del colore dello sfondo o ancora rossi, con «Vai» per raggiungerli. Con testi segnalati l'esportazione richiede la spunta «Ho controllato i testi».
- Migliorato: la ricerca per nome file trova la foto anche incollando il nome lungo con prefisso e suffisso aggiunti all'importazione.
- Migliorato: l'anteprima per il cliente è più simile a un album (movimento di pagina, piega centrale, clic su metà pagina, barra di avanzamento), carica in anticipo gli spread vicini e mostra subito una versione leggera delle foto.

## 2026-10-12 - Album Flow 0.2.33

- Nuovo: 56 nuove frasi di partenza nella Libreria di «Personalizza», in cinque gruppi: Racconto (15), Famiglia (12), Fotografia e ricordi (15), Momenti ed emozioni (8) e Infanzia e crescita (6). Chi ha già una libreria le riceve una sola volta, senza perdere le proprie frasi né far ricomparire quelle cancellate.

## 2026-10-12 - Album Flow 0.2.32

- Nuovo: la scheda «Libreria» di «Personalizza» inserisce le frasi come il «Racconto»: c'è la scelta della pagina (sinistra o destra), lo stile «Automatico (come Racconto)» sceglie carattere e misura dalla lunghezza della frase e dalla pagina (a metà se è libera, in basso se ci sono foto, colore leggibile sullo sfondo) e, con un testo selezionato, l'icona con le frecce ne cambia il testo lasciandone lo stile. Dopo l'inserimento si resta sulla Libreria.
- Nuovo: il centro di ogni pagina si vede bene: con «Guide» e mentre si trascina una foto compaiono due linee tratteggiate (verticale e orizzontale) sopra le foto, anche nelle disposizioni libere.
- Migliorato: la barra dei comandi sulla foto è discreta di base (un solo «⋯» sull'angolo); «Mostra sempre tutti i comandi» la riporta completa e la scelta resta memorizzata.
- Migliorato: il raddrizzamento è più piccolo: campo dell'angolo e «0°» nella barra, il cursore si apre da una piccola icona.
- Migliorato: sui notebook le strisce laterali degli spread sono più strette e più basse e non scorrono più.

## 2026-10-10 - Album Flow 0.2.31

- Corretto: le foto restano sempre allineate. Il formato scelto per una foto (1:1, 3:2, 2:3…) è esatto: un 1:1 è davvero quadrato. Bordo, spazio tra le foto e «Allinea» entrano nel calcolo e le foto si riallineano quando li cambi.
- Corretto: in «foto intera» e con forme scelte i separatori non si trascinano più (le divisioni seguono le proporzioni delle foto). In «riempi», la foto con una forma ha la cella esatta di quella forma, le altre riempiono e la pagina resta piena.
- Migliorato: «Mescola», le frecce, il browser dei layout e i tasti 1-9 non propongono più layout identici, e anche una panoramica accanto a una verticale stretta ha sempre un layout.
- Migliorato: trascinando insieme più foto sul bordo di una foto, le foto successive stanno affiancate sul lato perpendicolare (due foto sotto una foto larga formano una riga sotto di essa).
- Corretto: «Sposta le foto liberamente» non sposta più le foto; aggiungere una foto a una pagina libera non azzera le posizioni (la nuova arriva a cascata) e si può rilasciare una foto su uno spazio vuoto.
- Corretto: una foto libera più grande del foglio si vede solo nella parte che sta nel foglio.
- Corretto: il lucchetto protegge davvero il layout (forma, sostituzioni, rilasci e divisione non lo cambiano) e dice perché un'azione non si può fare; cambiare la divisione non fa più perdere il blocco in silenzio.
- Nuovo: striscia delle miniature con lo spread aperto ben riconoscibile (cornice, freccia, numero evidenziato) e la pagina attiva (sinistra o destra) evidenziata; il trattino del capitolo non si confonde più.
- Nuovo: comandi della foto più compatti: il formato si sceglie con piccole icone in scala, il raddrizzamento si adatta alla foto, e sulle foto piccole i comandi diventano due colonne o un solo «⋯» che si apre fuori dalla foto.
- Nuovo: 90 nuovi testi per i racconti in nove temi (Mani, Amore, Racconto, Storia, Emozioni, Ritratti di coppia, Bellezza ed essenza, Fotografia, Ricordo ed eternità), nella scheda Racconto di «Personalizza».

## 2026-10-09 - Album Flow 0.2.30

- Aggiornati i materiali editoriali e la copertina ufficiale di Album Flow.

## 2026-10-09 - Album Flow 0.2.29

- Nuovo: i testi hanno un segnaposto sul foglio, «+ Il testo va qui», che mostra la pagina e il punto esatto dove finirà il prossimo testo; nel pannello «Personalizza» (Testo e Racconto) puoi scegliere «Pagina sinistra» o «Pagina destra», e la pagina attiva è evidenziata.
- Nuovo: un gruppo di testi (per esempio titolo e sottotitolo dello stile) o più testi selezionati hanno un riquadro tratteggiato con una maniglia tonda sull'angolo in basso a destra: trascinandola si ingrandiscono o riducono tutti insieme in proporzione, come in Canva. Nel pannello ci sono anche «Ingrandisci o riduci insieme» (−25%, −10%, +10%, +25%) e «Stile per tutti i testi» (carattere, colore, allineamento).
- Nuovo: un nuovo spread eredita la divisione e lo stile (spazio, margine, bordo, modo, sfondo) dello spread precedente, invece di partire sempre da «metà» con le impostazioni di base.
- Migliorato: chiudendo la vista grande (Spazio) aperta dalla libreria, la libreria torna alla foto in cui eri arrivato scorrendo e la seleziona.
- Corretto: il «+» tra le miniature sparisce durante il trascinamento di una foto e un clic subito dopo un rilascio non aggiunge uno spread vuoto in più.

## 2026-10-09 - Album Flow 0.2.28

- Cambiato: la rotella non sfoglia più l'album dallo spread (si confondeva con le azioni sulle foto): ora scorre le miniature in basso, con il puntatore sulla striscia delle pagine.
- Corretto: trascinando una foto sul centro di un'altra, il riquadro verde mostra ora lo spazio che la foto occuperà davvero dopo il rilascio (con le sue proporzioni e gli altri spostamenti già applicati), non più un riquadro più largo e scostato.
- Migliorato: le foto restano sempre allineate. Se scegli una forma (2:3, 3:4…) che con il layout attuale non si può ottenere senza disallineare le foto, la forma non viene applicata e ti dice come procedere: cambia layout oppure sblocca il layout della pagina con «Sposta le foto liberamente» per metterla dove vuoi.

## 2026-10-09 - Album Flow 0.2.27

- Migliorato: i comandi della foto selezionata sono divisi sui quattro lati della foto (sopra ritaglio e forma, a sinistra rotazione e bordo, a destra guarda/editor/info, sotto lucchetto e cestino); sulle foto piccole diventano due colonne. Si nascondono mentre trascini o sposti e restano staccati dai bordi, così non si sbaglia clic.
- Corretto: nella disposizione libera la maniglia per ingrandire la foto era a qualche millimetro dal bordo; ora sta sull'angolo della foto.
- Corretto: cambiando la divisione dello spread (foglio intero, metà, un terzo) le foto con disposizione libera restano dove sono invece di essere rimpaginate.
- Corretto: in modalità libera «Porta davanti» e «Porta dietro le altre» (le frecce su e giù) sembravano non fare nulla perché la foto selezionata restava sempre in primo piano; ora l'ordine si vede subito.
- Nuovo: nella disposizione libera una foto si può ingrandire oltre la sua pagina (fino a tre volte), per esempio uno sfondo che passa anche sull'altra metà del foglio; «Porta dietro le altre» la manda sotto anche le foto dell'altra pagina.

## 2026-10-09 - Album Flow 0.2.26

- Migliorato: la barra della foto selezionata è divisa in due barre piccole ai lati della foto: a sinistra ritaglio, forma, rotazione e bordo; a destra anteprima, editor, info, lucchetto e cestino. Non copre più il centro della foto; nelle celle strette la barra di destra sale sopra l'altra.

## 2026-10-09 - Album Flow 0.2.25

- Nuovo: nella striscia delle miniature, passando il mouse tra due spread (o dopo l'ultimo) compare un «+» che aggiunge uno spread vuoto proprio lì.
- Nuovo: la rotella del mouse sopra lo spread sfoglia l'album, uno spread alla volta (Ctrl/⌘, Alt e Maiusc con la rotella restano per zoom e raddrizzamento).
- Migliorato: su una pagina che ha già il testo del template ma nessuna foto, «Trascina qui le foto» non si sovrappone più al testo: resta il bordo tratteggiato e un'icona nell'angolo, la scritta compare al passaggio del mouse o trascinando una foto.

## 2026-10-08 - Album Flow 0.2.24

- Nuovo: in libreria, accanto a «N da usare», il pulsante «N usate» mostra solo le foto già usate nell'album (il filtro «Usate» era già in Filtri → Uso).
- Nuovo: Maiusc+clic seleziona più foto dello spread; tasto destro → «Modifica N foto nell'editor» le apre insieme in Photoshop (o nell'editor scelto). «Modifica tutte le foto dello spread nell'editor» le apre tutte, anche da «Altre azioni sullo spread».
- Nuovo: Alt + trascinamento riposiziona la foto nella sua cella senza aprire il ritaglio (con Alt + rotella che ingrandisce), come in AlbumTeller.
- Corretto: premendo Alt la pagina si spostava di qualche pixel perché compariva la barra dei menu di Windows. Ora Alt da solo non la mostra più.
- Migliorato: il pulsante «Bordo» della barra della foto è un'icona compatta e occupa meno spazio.
- Migliorato: duplica ed elimina spread non compaiono più sopra le miniature; sono nel tasto destro sulla miniatura (insieme a «Sposta all'inizio» e «Sposta in fondo»).

## 2026-10-08 - Image Select Pro 0.1.46

- Selezione della griglia più coerente: lasso e Ctrl+A seguono le stesse regole e non si ostacolano più.
- Il lasso ricalcola le foto a ogni movimento: restringere il rettangolo toglie le foto che non tocca più (prima restavano selezionate). Resta agganciato alle foto anche quando la griglia scorre da sola ai bordi.
- Il lasso sostituisce la selezione; con Maiusc, Ctrl o Cmd premuto la aggiunge. Un lasso che non tocca nulla o un clic sullo sfondo deselezionano tutto (il clic sulla barra di scorrimento no).
- Ctrl+A seleziona le foto visibili e, se lo sono già tutte, le deseleziona. Dopo lasso o Ctrl+A il focus e il punto di partenza di Maiusc+clic passano a una foto selezionata.
- Scorciatoie di classificazione (1-5, P, X, U, colori): con più foto selezionate valgono per tutta la selezione, anche se il focus è rimasto su un'altra foto; con una sola foto valgono per quella col focus.

## 2026-10-08 - Album Flow 0.2.23

- Nuovo: bordo per singola foto. Dalla barra della foto, il pulsante «Bordo» imposta spessore e colore di quella foto; «Come l'area» la fa tornare al bordo dell'area. Vale in tutti i layout, anche nel disegno libero, e anche nell'esportazione. Un album con bordi per foto non si apre con le versioni precedenti.
- Corretto: spostando o ridimensionando una foto nel disegno libero la foto inseguiva il mouse con ritardo e la maniglia di ridimensionamento compariva fuori dal bordo. Ora il movimento è immediato e la maniglia resta sull'angolo (vale anche per lo spostamento dentro il ritaglio).
- Corretto: nel Template libero le foto aggiunte («+ 1:1 quadrata», «+ 3:4 verticale»…) uscivano sempre con proporzioni sbagliate (il quadrato diventava 4:3) su fogli larghi. Ora mantengono le proporzioni scelte.
- Nuovo: nel Template libero «Avanti di uno» e «Indietro di uno» portano una foto sopra o sotto un'altra un livello alla volta; «Porta davanti» e «Porta dietro» restano. Prima, premendo più volte «Porta dietro», la foto poteva sparire.
- Corretto: duplicando uno spread con disposizione libera la copia poteva risultare non valida e dare errore al salvataggio o alla riapertura.

## 2026-10-08 - Album Flow 0.2.22

- Corretto: «Ricollega le foto» non ritrovava le foto che erano state ri-salvate dopo la creazione dell'album (per esempio da Lightroom o Camera Raw), perché cercava nome e peso identici e un file modificato ha un peso diverso. Ora, se il peso non corrisponde, la foto si ritrova per nome purché in quella cartella ci sia un solo file con quel nome; con nomi doppi non si indovina.

## 2026-10-08 - Album Flow 0.2.21

- Corretto: Photoshop (o un altro programma) poteva non riuscire a salvare una foto mentre Album Flow ne generava le miniature o le anteprime, soprattutto con TIFF e PNG grandi: ora Album Flow tiene la foto occupata solo il tempo di leggerla e non più per tutta l'elaborazione, e le dimensioni di JPEG, PNG e WebP si leggono dall'intestazione senza exiftool. L'ora di scatto, letta all'importazione, usa ancora exiftool.

## 2026-10-07 - Print Flow 0.2.0

- Nuovo nome e nuova interfaccia: Batch Print Layout diventa Print Flow e ti guida passo dopo passo: Foto, Carta, Cosa stampi, Impagina, Esporta. Scegli la carta che hai (anche una misura tua o la carta Hi-Print) e il programma ti dice quante foto entrano, consiglia la carta che spreca meno e suggerisce se stampare in verticale o in orizzontale.
- Nuovo: «Più foto su ogni pagina». Scegli 1, 2, 3, 4, 6, 8, 9, 12 o un altro numero e Print Flow calcola la misura più grande che ci sta, senza strisce. Con il formato istantaneo (Polaroid, Instax, Hi-Print) vedi su ogni formato quante foto entrano nella carta scelta; se con i margini standard ne manca una per pochi millimetri, ti propone la stampa a bordo vivo.
- Nuovo: Polaroid classica, Polaroid Round Frame e Instax Mini, Square e Wide hanno la cornice vera, con la foto in alto e il bordo inferiore ampio, insieme alla Polaroid Go.
- Nuovo: ogni foto ha le sue copie, le foto si riordinano trascinandole e si aggiungono trascinando file o intere cartelle sulla pagina. In «Impagina» regoli margini e distanze con il conteggio dei fogli dal vivo, inquadri trascinando le foto e rifinisci con bianco e nero, logo, bordo e segni di taglio.
- Corretto: i campi numerici non permettevano di scrivere misure come 15, l'anteprima non rispettava le misure del foglio e il numero di foto per pagina non veniva rispettato.

## 2026-10-08 - Album Flow 0.2.20

- Nuovo: nei caroselli si possono eliminare testi ed elementi del modello (linee, riquadri, ornamenti, numero di pagina) dal modo «Testo/grafiche» con Canc o «Elimina elemento», e rimetterli con «Rimetti eliminati». Calamite e griglia: spostando o ridimensionando foto, testi e grafiche ci si aggancia a centro, margini e altri elementi con linee guida (Alt per spostare senza aggancio); «Griglia» mostra centro, terzi e margini e, ridimensionando, si vedono misura e proporzioni della foto. Niente più frasi ripetute: un carosello nuovo non ripete la stessa frase, sotto un campo compare un avviso se è già usata in un'altra slide, «Evita frasi ripetute» le sostituisce con frasi nuove e il controllo prima dell'esportazione le segnala.

## 2026-10-08 - Album Flow 0.2.19

- Nuovo: nei caroselli il modo «Testo/grafiche» sposta testi, linee, riquadri, ornamenti, numero di pagina e doppie pagine del modello senza toccare le foto, con contorno sull'elemento scelto e «Riporta tutto al posto». Il trascinamento del testo non si confonde più con quello delle foto: i modi sotto l'anteprima sono «Inquadra», «Sposta foto», «Scambia» e «Testo/grafiche». Otto nuovi modelli semplici a una foto, in testa all'elenco: foto intera, foto con margine, bordo bianco, cornice sottile, foto e didascalia, foto tonda, foto con banda e foto su riquadro.

## 2026-10-08 - Album Flow 0.2.18

- Nuovo: nei caroselli ogni foto si ridimensiona con le maniglie ai bordi e si gira con il cerchio in alto; usando una maniglia la slide passa da sola alla disposizione libera, dove sposti le foto dove vuoi, le sovrapponi, scegli forma (rettangolo, tonda, arco), bordo bianco e ombra, e porti davanti o dietro. Nella scheda «Foto» compaiono le altre foto disponibili, cioè quelle segnate «Per i social» non ancora usate, da aggiungere con un clic. I testi si trascinano dove vuoi sulla slide (un clic li modifica ancora) e «riporta al posto» li rimette nel modello. Tredici nuovi modelli con tre o quattro foto: mosaico, colonne, polaroid, pellicola, cerchi, archi, collage sovrapposto e altri. Sotto l'anteprima i modi sono «Inquadra», «Sposta» e «Scambia». I caroselli già salvati si aprono come prima.

## 2026-10-08 - Album Flow 0.2.17

- Nuovo: i caroselli si organizzano direttamente dalla slide. «Nuovo carosello» apre una creazione guidata: vedi le foto segnate «Per i social» (o le migliori dell'album), Album Flow propone quante slide servono per usarle tutte e lo cambi con un cursore prima di creare. Le foto si spostano tra le slide trascinandole: nell'anteprima, con l'interruttore «Sposta», o dalle miniature a destra, su un'altra foto, su uno spazio vuoto o su una slide della striscia; due foto si scambiano, mai doppioni nella stessa slide. I testi si scrivono cliccandoli sulla slide, con «Suggerisci» e «Stile» nel riquadro. Il pannello a destra è diviso in schede (Modello, Foto, Testi, Aspetto) e a sinistra «Aiuto automatico» applica «Riscegli le foto» e «Suggerisci i testi» a una slide sola o a tutto il carosello. Corretto lo zoom e lo spostamento delle foto sui modelli con testi e sfumature sopra la foto. I caroselli già salvati si aprono come prima.

## 2026-10-06 - Album Flow 0.2.16

- Nuovo: caroselli e storie per Instagram dal tuo album. Dal pulsante «Carosello» (o da «Nuovo carosello» nella Home) Album Flow propone subito 10 slide con le foto migliori già in pagina, in quattro stili e 50 modelli: copertine tipografiche, foto tra due parole, collage con bordo bianco, polaroid, foto ad arco, panorama su più slide e le pagine vere dell'album in una scena. Formati Post 4:5, quadrato e Storia 9:16, da 2 a 20 slide con il cursore «Numero di slide»; esporti un JPG numerato per slide e il testo del post. Le foto si segnano «Per i social» (tasto destro, «Segna come», o il tasto I, anche dallo spread) e «Riscegli le foto» aggiorna la scelta quando cambiano stelle o segnalini. Le foto si inquadrano nello spazio (trascinamento, rotella, forma 1:1, 4:5, 3:2, 16:9), i testi si ritoccano (carattere, dimensione, colore, allineamento) e «Suggerisci» propone titoli e frasi dalla libreria editoriale. Ogni carosello esce con un ordine diverso dei modelli; «Altra variante» lo rifà tenendo foto e testi. I caroselli restano sul computer in cui li crei (non nel file progetto né nel backup Drive) e Album Flow non pubblica su Instagram: esporta le immagini.

## 2026-10-06 - Album Flow 0.2.15

- Nuovo: la rotella del mouse raddrizza la foto. Nel ritaglio, con il puntatore sul cursore «Raddrizza», sul campo dell'angolo o sull'etichetta, la rotella cambia l'angolo (0,1° a scatto, 1° con Maiusc) senza scrivere i numeri; Ctrl/⌘ + rotella sulla foto raddrizza e, con lo strumento «linea» acceso, basta la rotella. Spostare le foto è più fluido: interruttore «Calamite» nella barra in basso (vale anche per testi e grafiche), calamite più leggere sulle foto libere (solo bordi e piega), foto libere che possono uscire in parte dal margine e barra delle azioni che non compare più mentre trascini.

## 2026-10-06 - Image Select Pro 0.1.45

- Quick Preview con zoom attivo: le frecce sinistra e destra cambiano foto mantenendo lo zoom; la foto si sposta con le frecce su e giu', con Alt+frecce, trascinando o con i pulsanti a schermo.
- Zoom a qualita' piena: quando ingrandisci viene caricata la foto fino a 8000 px sul lato lungo (prima restava alla dimensione della finestra) e compare l'indicatore "Caricamento qualita' piena...". Per i RAW si usa il JPEG incorporato piu' grande disponibile nel file.
- Diagnostica prestazioni solo locale (Impostazioni, sezione prestazioni): registra scatti dell'interfaccia durante lo scroll e caratteristiche del PC, senza nomi di file ne' percorsi e senza inviare nulla; il file si esporta con "Esporta diagnostica" e si puo' disattivare.

## 2026-10-06 - Album Flow 0.2.14

- Nuovo: spazio tra le foto predefinito di tutto l'album. Si cambia dalla finestra «Formato e spazi dell'album» (clic sul formato in alto) e si applica alle pagine dove non l'hai modificato a mano; i fogli personalizzati dalla striscia «Spazio» e gli spread finiti restano come sono, e i nuovi spread nascono con il nuovo spazio.

## 2026-10-06 - Album Flow 0.2.13

- Nuovo: lucchetto del layout per pagina (striscia laterale, etichetta LAYOUT) e per tutto il foglio (barra in basso): «Sposta le foto liberamente» rende libera la pagina, «Proteggi il layout» impedisce a Mescola, ai layout proposti e ad Auto Build di cambiarla (segnalino «Layout bloccato» in pagina); tornando al layout automatico si sceglie se tornare a prima o tenere la disposizione nuova. Personalizza: nuova scheda «Grafiche» accanto a Libreria per caricare PNG (con trasparenza), SVG, WebP o JPG come loghi e ornamenti da posizionare liberamente sopra le foto.

## 2026-10-06 - Album Flow 0.2.12

- Nuovo: scheda «Racconto» in Personalizza con una libreria di oltre 300 testi narrativi per i matrimoni (aperture, preparativi, cerimonia, festa, finale…): «Proponi un testo» sceglie in base alla fase dell'album e allo spazio, «Rigenera testo» ne propone un altro, «Proponi i testi per l'album» li mette sulle pagine libere senza mai ripetere; filtri per categoria, tipo, lunghezza, tono, intensità e origine. Testi e grafiche: calamite con linee guida (bordi, centro, piega, margini, foto, altri testi; Alt le esclude), pulsanti «Allinea alla pagina», gruppi che si fermano insieme al bordo, un elemento non esce più del tutto dalla pagina, ridimensionare un testo ruotato non lo fa più scappare e il testo incollato viene ripulito.

## 2026-10-05 - Album Flow 0.2.11

- Nuovo: raddrizza con una linea (pulsante «linea» nel ritaglio: tracci l'orizzonte e l'angolo si calcola da solo), campo numerico per l'angolo e rotazione di 90° delle foto (↺ ↻ nella barra della foto e nei menu). Spostare le foto: nessuna foto sparisce più (anche trascinata sul separatore accanto), le foto bloccate restano ferme, compaiono avvisi quando uno spread è pieno, l'ordine di un elenco filtrato non rimescola il resto e, spostando una foto su un altro spread, la vista resta dov'eri. Zoom e ritaglio più precisi: la parte visibile sta sempre dentro la cella, senza angoli vuoti. Personalizza: 31 modelli di testo già composti per il matrimonio (capitoli, copertine, citazioni, didascalie, dediche) e 45 frasi nuove nella libreria.

## 2026-10-05 - Album Flow 0.2.10

- Correzioni: l'album non sparisce più dalla Home se dopo un cambio di divisione una pagina supera le 12 foto (il cambio viene rifiutato con un messaggio; un album già in quello stato viene riparato all'apertura). Il pannello «Personalizza» non copre più lo spread e non si apre più mentre trascini un testo. Salvataggi ed esportazioni funzionano ora anche su dischi exFAT/FAT32 (senza hard link).

## 2026-10-05 - Album Flow 0.2.9

- Nuovo: copertina del progetto. Clic destro su una foto (nella libreria o nello spread) e «Imposta come copertina»: la foto compare nella Home, nella lista dei progetti. Senza una scelta resta la prima foto impaginata.

## 2026-10-05 - Album Flow 0.2.8

- Nuovo: vista a provino. Il pulsante «Provino» (tasto V) mostra tutti gli spread dell'album in una sola schermata: si trascinano, anche più d'uno insieme (Maiusc o Ctrl/⌘), per cambiare l'ordine; Alt + ← → li sposta di un posto, doppio clic o Invio aprono lo spread. L'esportazione e il file di progetto seguono l'ordine assegnato.

## 2026-10-05 - Album Flow 0.2.7

- Nuovo: aggancio (calamita) e linee guida spostando o ridimensionando le foto di un template libero: bordi e centri si attaccano a quelli delle altre foto, dell'area e della piega, con una linea che mostra l'allineamento. Alt durante il trascinamento disattiva l'aggancio.

## 2026-10-05 - Album Flow 0.2.6

- Forma per foto: cambiando la forma di una foto la sua cella segue la nuova proporzione e le altre foto si adattano; se la disposizione attuale non lo permette si passa a un layout che lo permette. Se la cella ha già quasi la forma scelta la foto la riempie, senza fasce bianche, anche passando a «Riempi».
- La forma resta alla foto quando la sposti in un altro spread o in uno spread nuovo; «Ripristina ritaglio, zoom e forma» la toglie.
- Anteprima del trascinamento fedele anche in «Riempi» quando nell'area ci sono foto con una forma scelta.

## 2026-10-05 - Album Flow 0.2.5

- Corretto: i layout proposti (Mescola, frecce, tasti 1-9, browser dei layout, allineamento di «Foto intera» e abbinamento dei template) ora tengono conto della forma scelta per la foto con il menu «Forma»: una foto orizzontale tagliata in verticale viene trattata come verticale.

## 2026-10-05 - Album Flow 0.2.4

- Nuovo: Alt + clic sul pulsante Modo (Riempi / Foto intera) cambia modo e ridisegna anche la disposizione migliore; il clic semplice tiene la disposizione e riempie solo gli spazi bianchi.

## 2026-10-05 - Album Flow 0.2.3

- Nuovo: forma per foto. Dalla barra della foto, il menu «Forma» cambia la proporzione di una singola foto (quadrata, verticale, orizzontale, panoramica o come l'originale) senza cambiare il layout; zoom, spostamento e raddrizzamento valgono dentro la forma e «Ripristina» la toglie.
- Nuovo: Alt + rotella sulla foto la ingrandisce direttamente nel suo spazio, senza aprire il ritaglio; Ctrl/⌘ + Alt + rotella la raddrizza (Maiusc per passi più fini). Ruotando, la foto si ingrandisce da sola quanto serve per coprire lo spazio.
- Zoom, ritaglio e raddrizzamento funzionano anche in «Foto intera»: la foto modificata riempie la sua cella e le altre restano intere.
- Cambiando modo tra «Riempi» e «Foto intera» la disposizione resta la stessa (prima veniva ricalcolata), e con «Riempi» spariscono le fasce vuote sopra e sotto.
- Corretto: trascinando una foto in «Foto intera», il riquadro di anteprima era un'enorme striscia che non corrispondeva allo spazio reale; ora mostra lo spazio che la foto occuperà davvero.
- Corretto: dopo avere trascinato più foto dalla libreria la selezione restava attiva e il trascinamento successivo portava di nuovo tutte le stesse foto, creando un nuovo foglio con foto già usate.

## 2026-10-03 - FileX Suite 0.1.67

- Nuova voce «Assistenza» nella barra laterale: scrivi al supporto direttamente dalla Suite, scegliendo se hai un problema, un suggerimento o una domanda, lo strumento coinvolto, l'email per la risposta e il messaggio. Ricevi subito un numero richiesta.
- Le informazioni tecniche (versione, sistema, stato della licenza) vengono inviate solo se lasci spuntata la casella e puoi vedere prima cosa parte. Non vengono mai inviati foto, nomi di file, cartelle né la chiave di licenza.
- Se l'invio non riesce il testo resta nella finestra e puoi copiarlo o scrivere con la tua email. Funziona anche prima di avere una licenza.

## 2026-10-03 - Archivio Flow 0.1.46

- Icona del software sempre presente: finestra, barra delle applicazioni, icona vicino all'orologio, finestre di avviso e di stampa usano il logo di Archivio Flow invece dell'icona generica di Electron, con ripiego automatico se un formato non si carica.

## 2026-10-03 - Album Flow 0.2.2

- Corretto: il logo di Album Flow nella Home non si vedeva nel programma installato (percorso assoluto che puntava alla radice del disco); ora è sempre visibile e un controllo automatico impedisce che si ripeta.

## 2026-10-03 - Album Flow 0.2.1

- Anteprima intera al passaggio del mouse sulle miniature della libreria: foto verticali e panorami si vedono completi, più grandi, con nome e dimensioni.
- Finestra «Novità» dopo ogni aggiornamento, con i nomi dei pulsanti dove trovare le funzioni nuove; etichetta «Nuovo» sui pulsanti aggiunti (Personalizza, Drive) e pulsante «Novità» nella Home per rivederla.
- Corretto: con un testo sopra una foto, la barra della foto (Raddrizza, anteprima, blocco) veniva coperta dal testo.

## 2026-10-03 - Album Flow 0.2.0

- Raddrizza le foto: nel ritaglio (doppio clic) Alt + rotella, il cursore «Raddrizza» o i tasti virgola e punto ruotano la foto fino a 45° per lato, con griglia a terzi; l'ingrandimento sale da solo per non lasciare angoli vuoti e il raddrizzamento è nel progetto, nell'anteprima e nell'esportazione.
- Nuovo pannello «Personalizza»: sfondi a immagine (di serie o caricati da te) per spread o per pagina, e testi in stile rivista con stili di partenza (testata, titolo, occhiello, testo, capolettera, citazione, didascalia, firma) che creano più box separati, uno sotto l'altro, agganciati tra loro. I testi si trascinano, ridimensionano e ruotano sullo spread; con il pannello aperto le foto sono ferme.
- Quindici famiglie di font, tutte open source (licenza SIL OFL) e incluse nell'app, incorporate negli SVG esportati. Archivio personale di frasi, stili di testo e grafiche (PNG, SVG) valido per tutti gli album. Il testo inserito sceglie un colore che si legge sullo sfondo della pagina.
- Backup del solo progetto su Google Drive dal pulsante «Drive» (mai le foto), con elenco delle versioni e ripristino come copia che non sovrascrive l'album del computer; backup automatico alla chiusura attivabile dalla Home.
- Ricollegamento delle foto su un altro computer o dopo uno spostamento: scegli la cartella e le foto si ritrovano per percorso, poi per nome e dimensione, senza mai indovinare tra nomi doppi.
- Anteprima grande (Spazio): la foto si apre sempre intera, zoom con rotella, + e −, 1:1 e spostamento solo nell'anteprima, e i comandi non si confondono più con l'immagine.
- Corretto: «Svuota spread» e «Scambia pagine» potevano lasciare cornici libere orfane che rendevano il progetto non riapribile.

## 2026-10-03 - Archivio Flow 0.1.45

- Importazione guidata a domande in quattro tappe (scegli le foto, per quale lavoro, in che cartella, controlla e avvia): una domanda per schermata, Invio per avanzare, suggerimento del lavoro probabile con "Sì / No", ricerca del lavoro esistente e schermata finale con durata, apertura cartella, espulsione della scheda e apertura in Adobe Bridge se installato.
- Riepilogo con dimensione, tempo stimato (impara dalle tue importazioni) e spazio libero in destinazione; "Avvia" si ferma con un motivo chiaro se il disco non basta.
- Foto già in archivio riconosciute anche in un altro lavoro o da una scheda di backup (dimensione, impronta e conferma sul contenuto): etichetta in griglia, avviso se la scheda è già scaricata, "Solo le nuove" e salto facoltativo in importazione.
- I file di accompagnamento (.xmp e simili) non compaiono più come foto e vengono copiati con la loro foto con lo stesso nome base, così Lightroom e Bridge li abbinano.
- Miniature molto più veloci: miniatura EXIF dei RAW Sony ARW, Canon CR2, Nikon NEF, DNG e Fujifilm RAF letta da pochi KB invece dell'anteprima intera (da circa 1 secondo a pochi millisecondi per file sull'ARW provato); le foto verticali non compaiono più girate di lato.
- Griglia della scheda più fluida con 20.000 foto: scorrimento e selezione senza ridisegni inutili, frecce/Home/Fine/Pagina su-giù, ingrandimento con Invio o doppio clic, scelte rapide (tutte, oggi, ultimo giorno, ultimi 100) e anteprima grande che parte dalla miniatura.
- Copia più sicura: verifica SHA-256 del contenuto, ritentativi solo per errori transitori, messaggio chiaro a disco pieno, recupero dei file temporanei dopo un crash e rollback segnalato se una rinomina fallisce.
- Ripresa di un'importazione interrotta dalla scheda, interruzione con conferma e messaggio rassicurante, elenco delle ultime importazioni, scelta tra più schede collegate senza perdere la selezione.
- Server locale dell'app limitato a localhost, apertura cartelle solo su directory reali e senza comandi di shell; barra laterale compatta con voci ridotte durante il percorso.

## 2026-10-02 - FileX Suite 0.1.66

- Licenza sempre allineata: dashboard e dock ricevono subito attivazione, disattivazione, scadenza e revoca. Controllo locale ogni 30 secondi e verifica col server ogni 15 minuti; le richieste contemporanee condividono una sola verifica. La notifica di licenza rimossa ricompare se la licenza si perde di nuovo e i giorni di prova rimasti si aggiornano.
- Aggiornamenti della Suite: controllo ogni 6 ore anche con la Suite aperta in background, notifica quando l'aggiornamento e' pronto e la finestra e' chiusa. L'installazione non parte piu' da sola dopo 10 secondi: la avvii tu con Installa ora e durante l'installazione i tool non si possono riaprire.
- Chiusura dei tool per gli aggiornamenti: attesa di 15 secondi (prima 9) allineata al tempo di salvataggio dei tool, segnale di chiusura con 5 secondi e un secondo tentativo, nessun passaggio inutile per i tool che si nascondono alla chiusura e messaggio che segnala una finestra di salvataggio in attesa.

## 2026-10-01 - FileX Suite 0.1.64

- Nuovo strumento nella Suite: Album Flow, il software di impaginazione per album fotografici incluso in FileX All Access. Compare nell'elenco dei tool, nel dock e nelle notifiche come gli altri e si avvia dalla Suite con le stesse regole di licenza. Icona di Album Flow e controllo della licenza dentro l'app.

## 2026-10-01 - Album Flow 0.1.0

- Prima versione di Album Flow: software di impaginazione per album fotografici, incluso in FileX All Access. Riceve le foto scelte in Image Select Pro con stelle ed etichette, organizza i capitoli, calcola layout dinamici per ogni spread, permette di disegnare template propri, trascinare le foto con anteprima esatta del posto, mantiene le foto allineate in foto intera, mostra misure e risoluzione stampata e controlla tutto prima dell'export JPG e SVG.

## 2026-10-01 - Archivio Flow 0.1.44

- Nuova icona di Archivio Flow, applicata a finestra, barra delle applicazioni, area di notifica di Windows, installer, interfaccia e sito.

## 2026-09-30 - Image Select Pro 0.1.44

- Durante la classificazione la vista resta ferma: con ordinamento per valutazione o filtri attivi le foto appena valutate non si spostano e non spariscono, finche' non cambi filtro, ordinamento o cartella oppure premi "Aggiorna vista".

## 2026-09-30 - Image Select Pro 0.1.43

- Assegnazione di rating, Pick ed etichette molto piu' reattiva: la latenza del tasto scende da circa 80 ms a 26 ms su 1.200 foto, senza blocchi dell'interfaccia.
- Miniature decodificate fuori dal thread principale con sharp: interfaccia piu' fluida durante il caricamento di cartelle grandi.
- Etichette personalizzate coerenti tra PC: il colore viaggia con la cartella nei sidecar XMP; il colore definito sul PC ha sempre la precedenza (con avviso in caso di differenza) e le scorciatoie restano personali.

## 2026-09-30 - FileX Suite 0.1.63

- Aggiornamento dei tool: la Suite rileva subito la nuova versione appena installata, senza restare fino a 5 minuti su "Installazione..." e senza segnalare un falso errore.
- In caso di errore il pulsante del tool torna allo stato corretto e l'elenco viene ricaricato.

## 2026-09-30 - Image Select Pro 0.1.42

- Scorciatoie di classificazione (1-5, P, X, U, Ctrl+6-9) attive da qualsiasi punto della griglia, sulla foto attiva o sull'intera selezione multipla; nessuna ripetizione con tasto tenuto premuto.
- Classificazioni calcolate sempre sullo stato piu' recente, senza sovrascrivere aggiornamenti arrivati in background.
- Sidecar XMP: colore e Pick non si perdono piu' al riavvio, i sidecar illeggibili non vengono sovrascritti e la scrittura e' atomica.

## 2026-09-30 - Image Converter 0.1.6

- Nuovo preset "RAW in JPG massima qualita": JPG a risoluzione originale con il look della fotocamera e metadati del RAW (modello, obiettivo, ISO) senza orientamento o dimensioni errati.
- Scelta della preview incorporata a piu' alta risoluzione, con avviso quando l'anteprima e troppo piccola.
- Conversioni parallele senza sovrascritture, rilancio senza file duplicati e JPG affiancati ai RAW ignorati.
- Campi lasciati vuoti (qualita, formato, destinazione) non alterano piu' le impostazioni del preset.
- Interfaccia rinnovata e pagina prodotto del sito aggiornata.

## 2026-10-01 - FileX ID Photo 0.1.6

- Corretto il falso blocco «la foto sorgente è cambiata» che impediva l'esportazione e riportava allo step Foto: la verifica di integrità ora confronta la data di modifica con la stessa precisione dell'importazione.
- Nello step Esporta il pulsante «Vai all'export» non compare più; compare nello step Impagina, dove serve.

## 2026-09-30 - FileX ID Photo 0.1.5

- Flusso più semplice in quattro passaggi: eliminati il controllo qualità bloccante e la gestione commesse, così non compaiono più blocchi come «Ricarica la sorgente modificata».
- Nello step Prepara puoi riposizionare la foto trascinandola e zoomare con la rotella del mouse.
- Ogni esportazione crea automaticamente una cartella con l'ID ordine (ID-AAAAMMGG-HHMMSS) nella destinazione scelta e la apre a verifica completata.

## 2026-09-30 - FileX ID Photo 0.1.4

- Il controllo di risoluzione ora misura i pixel reali della foto originale e non più quelli dell'anteprima: le foto ad alta risoluzione con ritaglio zoomato non vengono più bloccate per errore.
- Se la risoluzione è davvero insufficiente, il messaggio indica pixel disponibili e richiesti; export e stampa restano possibili dopo una conferma esplicita dell'operatore.

## 2026-09-25 - Image Select Pro 0.1.41

- Selezione e sfogliamento più fluidi: trascinamento multi-foto affidabile, copia dei nomi file e spostamento nel Cestino; feedback di selezione coerenti, classificazione senza interrompere la navigazione, rotazione automatica EXIF e rotazione batch, lasso più rapido e zoom mantenuto in Quick Preview.

## 2026-09-11 - Archivio Flow 0.1.43

- Migliorata la gestione delle destinazioni e dei percorsi durante l'importazione, con controlli più affidabili sui lavori e sulle cartelle suggerite.

## 2026-09-09 - Trova Foto da Lista 0.1.6

- Le corrispondenze ambigue mostrano miniature e percorso: si scelgono una o più foto prima della copia o dello spostamento, senza lasciare fuori risultati ritenuti corretti.
- Aggiunto trascinamento diretto delle cartelle sorgente e destinazione; parser più tollerante per nomi quotati e copia protetta da sovrascritture concorrenti.
- La scansione può essere annullata anche mentre è in corso e la verifica usa solo i file selezionati nell'anteprima, evitando una seconda ricerca completa dell'archivio.

## 2026-09-09 - Archivio Flow 0.1.42

- Importazione SD più affidabile su schede grandi: inventario progressivo, paginazione cronologica e gruppi di scatto modificabili anche oltre la mezzanotte.
- Selezione esplicita dei file importati, protezione dalle richieste concorrenti e avanzamento correlato alla singola operazione; anteprime virtualizzate con coda annullabile e cache separata per scheda.
- Aggiornati i test disponibili dalla Dev Console e le pagine ufficiali con il nuovo flusso di importazione.

## 2026-09-07 - Image Party Frame 0.1.32

- Editor testo sul canvas, font locali, loghi e template portabili; prova All Access di 30 giorni, controllo obbligatorio della licenza, chiusura dopo avviso e token Windows condiviso con migrazione dei profili precedenti.

## 2026-09-07 - FileX Suite 0.1.62

- Prova All Access di 30 giorni, licenza firmata obbligatoria, protezione di cache e scadenze, avviso e chiusura dopo 60 secondi senza licenza valida. Launcher orizzontale, temi, preferiti, ricerca, notifiche e icone Windows; attivazione prova tramite account verificato.

## 2026-09-07 - FileX Backup Guard 0.2.6

- Prova All Access di 30 giorni, licenza firmata obbligatoria, protezione di cache e scadenze, avviso e chiusura dopo 60 secondi senza licenza valida.

## 2026-09-07 - FileX Send 0.1.23

- Prova All Access di 30 giorni, licenza firmata obbligatoria, protezione di cache e scadenze, avviso e chiusura dopo 60 secondi senza licenza valida. Notifiche di ricezione integrate nella Suite.

## 2026-09-07 - FileX Adobe Cleaner 0.1.5

- Prova All Access di 30 giorni, licenza firmata obbligatoria, protezione di cache e scadenze, avviso e chiusura dopo 60 secondi senza licenza valida.

## 2026-09-07 - Trova Foto da Lista 0.1.5

- Prova All Access di 30 giorni, licenza firmata obbligatoria, protezione di cache e scadenze, avviso e chiusura dopo 60 secondi senza licenza valida.

## 2026-09-07 - Image Converter 0.1.5

- Prova All Access di 30 giorni, licenza firmata obbligatoria, protezione di cache e scadenze, avviso e chiusura dopo 60 secondi senza licenza valida.

## 2026-09-07 - Archivio Flow 0.1.41

- Prova All Access di 30 giorni, licenza firmata obbligatoria, protezione di cache e scadenze, avviso e chiusura dopo 60 secondi senza licenza valida.

## 2026-09-07 - FileX ID Photo 0.1.3

- Prova All Access di 30 giorni, licenza firmata obbligatoria, protezione di cache e scadenze, avviso e chiusura dopo 60 secondi senza licenza valida.

## 2026-09-07 - Batch Print Layout 0.1.6

- Prova All Access di 30 giorni, licenza firmata obbligatoria, protezione di cache e scadenze, avviso e chiusura dopo 60 secondi senza licenza valida.

## 2026-09-07 - Image Party Frame 0.1.31

- Preparazione annullata prima della pubblicazione degli installer: sostituita dalla 0.1.32 dopo il collaudo online dei token. Il tag originale resta conservato.

- Prova All Access di 30 giorni, licenza firmata obbligatoria, protezione di cache e scadenze, avviso e chiusura dopo 60 secondi senza licenza valida. Editor testo sul canvas, font locali, loghi, varianti, template portabili e correzioni rendering.

## 2026-09-07 - Image Select Pro 0.1.40

- Prova All Access di 30 giorni, licenza firmata obbligatoria, protezione di cache e scadenze, avviso e chiusura dopo 60 secondi senza licenza valida.

## Note comuni del ciclo di release — 2026-09-07

### Prova gratuita e controllo licenze

- Prova FileX All Access di 30 giorni su un PC, attivata dalla Suite tramite account con email verificata, senza carta di credito e senza rinnovo automatico.
- Verifica obbligatoria della licenza firmata in tutti i tool, cache protetta, controlli su scadenze e revoche, gestione concorrente delle attivazioni e recupero della prova senza nuovi giorni.
- Alla perdita del diritto di utilizzo, avviso e chiusura del tool dopo 60 secondi; la riattivazione rilevata in tempo annulla la chiusura.
- Aggiornati sito, area account e documentazione; aggiunti test del runtime, delle schermate e dell'integrazione con emulatori Firebase.

### Image Party Frame

- Editor di testo direttamente sul canvas, font locali, loghi ridimensionabili e trascinabili, anteprima coerente di opacità e varianti.
- Salvataggio e riapertura dei template e dei pacchetti portabili con testo e logo; correzioni a bordi, validazione e rendering delle esportazioni.

### Launcher FileX e integrazione Windows

- La dock si apre dalla barra delle applicazioni come una striscia orizzontale di sole icone, con nomi al passaggio del mouse o al focus da tastiera. Si centra sopra il punto cliccato e conserva il riferimento quando cambia larghezza.
- Comandi laterali espandibili con ‹, ricerca aperta dalla lente, preferiti persistenti e temi verde FileX, nero, automatico Windows e colore personalizzato.
- Campanella con cronologia e conteggio delle notifiche; il segnale delle notifiche non lette resta visibile anche con i comandi chiusi. Integrata la ricezione locale e remota di FileX Send, che richiede anche il tool aggiornato.
- Launcher avviabile dalla Dev Console, con stato pronto verificato dopo il caricamento della finestra Electron. Avvio automatico ridotto e gestione Suite separata.
- Identità Windows distinta per le build Dev e icone esplicite per le finestre dei tool. Aggiunti audit e riparazione con backup dei collegamenti legacy, più un controllo automatico delle icone e degli installer per tutti i componenti del catalogo.
- Test del launcher, del posizionamento, delle notifiche e delle icone disponibili dalla Dev Console; aggiornate documentazione tecnica e pagine del sito dedicate al launcher e a FileX Send.

## 2026-09-04 - Image Select Pro 0.1.39

- Il tasto destro su una cartella apre direttamente il progetto giusto o la modalità libera, senza chiedere ogni volta: riconosce i master sopra e dentro la cartella e ricorda la scelta per fingerprint.
- All'avvio l'app riprende da sola l'ultima sessione con selezione e classificazioni.
- Nuovo ordinamento per data di scatto EXIF con subsecondi, cache e diagnosi degli orologi sfasati tra corpi macchina.
- Rilevati i probabili duplicati per peso e dimensioni, con azioni di gruppo reversibili.
- Rinomina batch con anteprima (data di scatto o nome personalizzato con sequenza, XMP al seguito) e ordinamento manuale della griglia applicabile ai nomi.
- Esportazione selezionate integrata con il motore Image Converter (JPEG/WebP, qualità, dimensioni, destinazione, metadati).
- Condivisione da Quick Preview: copia, WhatsApp con numero, email e download, con messaggi di stato chiari.

## 2026-09-04 - Archivio Flow 0.1.40

- La voce "Nuovo lavoro" della sidebar apre la Home SD, raggiungibile manualmente anche senza scheda inserita; senza SD viene mostrato lo stato vuoto "In attesa di una scheda".
- Con SD già inserita la schermata mostra subito la preview esistente, senza avviare nuove scansioni inutili al ritorno da Archivio, Drive o Impostazioni.
- Il pulsante "Importa questa SD" mantiene il flusso esistente verso la schermata di importazione.
- Nell'elenco lavori il pulsante Apri è ora il primo ed è evidenziato in giallo; anche il nome del lavoro apre direttamente la cartella.
- La barra di invio ai tool FileX è più compatta e il pulsante Tutte seleziona con un click tutte le foto compatibili del filtro corrente.
- I tool non installati mostrano il badge "Da installare": il click apre FileX Suite per installarli.
- Doppio click su una foto per vederla a schermo intero e sfogliarla con frecce o tastiera, con tasto Condividi per copiarla o inviarla al cliente via WhatsApp (con inserimento numero) o email.

## 2026-09-01 - Image Select Pro 0.1.38

- Corretto l'avvio dell'app installata: il motore BiRefNet di FileX ID Photo non viene più caricato da Image Select Pro.
- Aggiunto alla pipeline ufficiale lo smoke test del main process realmente impacchettato, così una dipendenza runtime mancante blocca la release prima della pubblicazione.

## 2026-09-01 - Image Select Pro 0.1.37

- Corretta la selezione nella griglia: clic, checkbox e deselezione ora aggiornano uno stato unico e non vengono ripristinati da sincronizzazioni XMP tardive.
- `Ctrl+A` con filtri attivi seleziona soltanto le foto visibili; i conteggi distinguono chiaramente foto visibili, selezionate nel filtro e selezionate fuori filtro.
- La rotazione da card, Quick Preview e `Ctrl+R` agisce soltanto sulla foto corrente; la rotazione multipla resta disponibile come azione batch esplicita.

## 2026-09-01 - FileX ID Photo 0.1.2

- I controlli di qualità sono ora consultivi e non bloccano export o stampa; restano bloccanti soltanto risoluzione insufficiente e sorgente modificata non ricaricata.
- Aggiunte regolazioni non distruttive di luminosità e contrasto, applicate in modo coerente ad anteprima, esportazione e stampa.
- Nel preset studio è disponibile la pulizia o sostituzione dello sfondo con BiRefNet MIT eseguito localmente, senza costi per immagine e senza upload delle fotografie.
- Aggiunto un pannello FileX con anteprima reale, selezione stampante e copie; le proprietà avanzate del driver restano disponibili separatamente.
- Mantenuto il flusso Photoshop opzionale su copia gestita, senza interferire con chi preferisce completare manualmente il ritocco.

## 2026-09-01 - Image Select Pro 0.1.36

- Google Drive mostra l'account collegato, consente cambio e disconnessione e recupera in sicurezza le selezioni su altri computer o dischi.

## 2026-09-01 - FileX Suite 0.1.61

- Aggiunto FileX ID Photo alla Suite stabile come strumento completo per fototessere, passaporti e documenti d'identità destinato ai fotografi professionisti.
- Integrati importazione di una singola foto, selezione da cartella e trascinamento diretto nella finestra.
- Collegati il pannello di stampa nativo di Windows e macOS e gli output professionali JPG/PDF del nuovo flusso ID Photo.
- Resi disponibili dalla Suite i collegamenti di Archivio Flow verso Image Party Frame, Batch Print Layout e FileX ID Photo.

## 2026-09-01 - Archivio Flow 0.1.39

- Aggiunti i comandi per inviare direttamente le fotografie selezionate a Image Party Frame, Batch Print Layout e FileX ID Photo.
- Supportata la selezione multipla fino a dieci fotografie per Image Party Frame e Batch Print Layout e una singola fotografia per ID Photo.
- Conservato il flusso locale dalla scheda di memoria agli strumenti FileX, senza duplicare o caricare online le immagini originali.

## 2026-09-01 - FileX ID Photo 0.1.1

- Aggiunte importazione di una singola fotografia, importazione da cartella e drag & drop sull'intera finestra.
- L'esportazione crea sempre la fotografia singola in JPG e il foglio impaginato 10×15 o 15×20 in JPG oppure PDF, nello stesso comando e senza sovrascritture.
- Aggiunta l'apertura del pannello di stampa nativo Windows/macOS con dimensioni fisiche reali e controllo operativo di scala 100% e adattamento pagina disattivato.
- Rafforzati i test automatici del runtime impacchettato, della stampa nativa, degli output atomici e del passaggio da Archivio Flow.

## 2026-08-31 - Image Select Pro 0.1.35

- Aggiunta la rotazione non distruttiva a sinistra e a destra direttamente dalla griglia principale e dalla Quick Preview.
- Aggiunta la scorciatoia `Ctrl+R` per ruotare di 90° a destra la foto corrente o tutte le foto selezionate.
- La rotazione partecipa a undo/redo e viene salvata nei progetti, nelle selezioni libere e nei backup Google Drive senza modificare gli originali o i sidecar XMP.

## 2026-08-31 - FileX ID Photo 0.1.0

- Prima release del flusso professionale Commessa, Prepara, Verifica, Impagina ed Esporta per fototessere CIE, passaporto italiano e formato studio generico.
- Aggiunto il tutorial operativo sempre raggiungibile in ogni schermata, con istruzioni contestuali per tutti gli step e per il passaggio Photoshop.
- Integrato il ritocco Photoshop su copie di lavoro gestite, con rientro controllato, revisioni ripristinabili e originali invariati.
- Aggiunti fogli 10×15 e 15×20 in PDF o JPG, scrittura senza sovrascritture e verifica persistente SHA-256 degli output.
- Collegato Archivio Flow a FileX ID Photo con invio locale di una singola foto; esteso lo stesso flusso a Image Party Frame e Batch Print Layout per selezioni multiple.
- Aggiunte integrazione Suite e licenza, Dev Console, test, installer indipendente, pagina prodotto e manuale ufficiale per fotografi.

## 2026-08-31 - Image Select Pro 0.1.34

- Supporto nativo ai PSD: miniature e anteprime leggono il composito salvato senza modificare il file originale.
- Conversione in batch dei PSD in JPEG separati, protetta da sovrascritture e sempre impostata alla massima qualità di stampa (qualità 100, colore 4:4:4).

## 2026-08-31 - FileX Send 0.1.22

- Allineata l'icona dell'applicazione, della tray e del catalogo web allo stile grafico FileX Suite.

## 2026-08-31 - FileX Send 0.1.18

- Allineata l'icona dell'applicazione, della tray e del catalogo web allo stile grafico FileX Suite.

## 2026-08-31 - Batch Print Layout 0.1.5

- Allineata l'icona dell'applicazione, della tray e del catalogo web allo stile grafico FileX Suite.

## 2026-08-31 - FileX Send 0.1.17

- Allineata l'icona dell'applicazione, della tray e del catalogo web allo stile grafico FileX Suite.

## 2026-08-31 - FileX Suite 0.1.60

- Uniformate le icone di tutti gli strumenti al linguaggio grafico FileX Suite, con copie coerenti in finestre, tray, installer e catalogo web.

## 2026-08-31 - FileX Adobe Cleaner 0.1.4

- Allineata l'icona dell'applicazione, della tray e del catalogo web allo stile grafico FileX Suite.

## 2026-08-31 - Trova Foto da Lista 0.1.4

- Allineata l'icona dell'applicazione, della tray e del catalogo web allo stile grafico FileX Suite.

## 2026-08-31 - Image Converter 0.1.4

- Allineata l'icona dell'applicazione, della tray e del catalogo web allo stile grafico FileX Suite.

## 2026-08-31 - Batch Print Layout 0.1.4

- Allineata l'icona dell'applicazione, della tray e del catalogo web allo stile grafico FileX Suite.

## 2026-08-31 - FileX Send 0.1.16

- Allineata l'icona dell'applicazione, della tray e del catalogo web allo stile grafico FileX Suite.

## 2026-08-31 - FileX Backup Guard 0.2.5

- Allineata l'icona dell'applicazione, della tray e del catalogo web allo stile grafico FileX Suite.

## 2026-08-31 - Archivio Flow 0.1.38

- Allineata l'icona dell'applicazione, della tray e del catalogo web allo stile grafico FileX Suite.

## 2026-08-31 - Image Party Frame 0.1.30

- Allineata l'icona dell'applicazione, della tray e del catalogo web allo stile grafico FileX Suite.

## 2026-08-31 - Image Select Pro 0.1.33

- Allineata l'icona dell'applicazione, della tray e del catalogo web allo stile grafico FileX Suite.

## 2026-08-30 - FileX Suite 0.1.59

### Integrazioni native piu affidabili
- Il bridge desktop distingue in modo stabile sorgenti locali, supporti rimovibili e cartelle Google Drive per i nuovi flussi di Image Select Pro.
- Persistenza SQLite e contratti condivisi gestiscono selezioni libere, progetti master, stato delle singole foto e backup senza confondere identita o percorsi.
- Party Frame riceve cartelle native verificate, token di sessione e controlli di compatibilita del server prima di avviare import ed export.
- Le build installate applicano sempre il blocco FileX All Access ai tool `shared-runtime` quando la licenza manca, anche se il servizio remoto non e raggiungibile.

### Pacchetti e diagnostica di release
- Le verifiche del pacchetto reale includono ora i moduli runtime e i server richiesti da Party Frame e Image Select Pro.
- Nuovi test automatici sono disponibili nella Dev Console e nella CI per impedire regressioni di packaging, modalita libera ed export.

## 2026-08-30 - Image Party Frame 0.1.29

### Anteprima e controllo del progetto
- Il canvas verticale e orizzontale si adatta allo spazio disponibile senza tagliare la composizione, con pannelli e comandi piu compatti e leggibili.
- Crop, zoom, orientamento EXIF e geometria cover condividono lo stesso modello tra anteprima ed export.
- Progetti recenti, file spostati e pacchetti portabili vengono validati e possono essere ricollegati senza perdere regolazioni e approvazioni.

### Template senza duplicati
- Un template appena salvato conserva la propria identita quando viene usato in un progetto e non compare piu una seconda volta come bozza non salvata.
- Modifiche reali al template separano correttamente la bozza dalla versione in libreria; import e sostituzione degli sfondi non generano falsi duplicati.

### Export professionale e osservabile
- Il server verifica realmente la scrivibilita della cartella scelta, accetta percorsi Windows validi e restituisce errori operativi coerenti.
- L'esportazione usa job monitorabili con avanzamento per file, annullamento, ripresa del monitoraggio e scrittura atomica dei risultati.
- Stati di caricamento, incompatibilita del server e riepilogo finale rendono sempre visibile se il software sta lavorando.

### Robustezza e verifiche
- Aggiunti limiti espliciti, validazione dei file, protezioni CORS e token desktop, prenotazione dei nomi e pulizia dei file parziali.
- La suite di regressione copre stato progetto, crop, template, pacchetti portabili, import, canvas adattivo ed export server.

## 2026-08-30 - Image Select Pro 0.1.32

### Selezione libera e progetto master
- Ogni cartella, scheda SD o disco puo essere aperto in modalita libera senza creare un progetto, mantenendo selezioni e classificazioni tra una sessione e l'altra.
- I progetti master restano separati e riconoscibili, con identita stabili e integrazione dedicata con Archivio Flow.
- L'interfaccia mostra chiaramente la modalita attiva e propone azioni coerenti con il flusso scelto.

### Backup Google Drive sicuro
- Selezioni libere e progetti possono essere salvati e ripristinati manualmente su Google Drive senza caricare le fotografie originali.
- I manifest vengono validati, i percorsi non sicuri vengono rifiutati e il matching usa identita della sorgente e metadati verificabili.
- La lettura dei backup e paginata e coordinata, evitando duplicati e attese inutili su raccolte estese.

### Persistenza e compatibilita
- Database locale, cartelle recenti e stato foto distinguono selezione, classificazione e appartenenza alla sorgente.
- I metadati XMP restano disponibili sulle sorgenti scrivibili e le migrazioni preservano i cataloghi creati dalle versioni precedenti.
- Aggiunti test automatici per modalita libera, workflow progetto, spostamento cartelle, XMP, prestazioni e runtime impacchettato.

## 2026-08-30 - FileX Suite 0.1.58

### Dock disponibile anche all'avvio di Windows
- La Dock viene ora creata anche quando la Suite parte in background con Windows, senza aprire forzatamente la finestra principale.
- Avvii successivi, riattivazione dal tray e notifiche non creano finestre Dock duplicate.

### Dock sempre facoltativa
- Aggiunto il comando **Disattiva Dock** nelle impostazioni della Dock, con conferma esplicita.
- La preferenza viene salvata nel profilo dell'utente; chi aggiorna mantiene la Dock attiva per impostazione predefinita.
- La Dock può essere riattivata in qualsiasi momento dal menu della Suite nell'area di notifica di Windows.

### Controlli sul pacchetto reale
- Aggiunto un test dedicato alla policy di avvio e alla preferenza della Dock, disponibile anche dalla FileX Dev Console.
- Il controllo pre-release verifica la chiusura transitiva degli import nell'ASAR e avvia realmente il main process impacchettato con una Dock di prova.

## 2026-08-28 - FileX Suite 0.1.57

### Nuova FileX Dock laterale e interattiva
- Aggiunti ancoraggio a sinistra, destra o in basso, reveal al passaggio del mouse e riordino coerente con l'orientamento scelto.
- La Dock conserva posizione e centro verticale, resta nell'area utile del monitor e recupera una posizione valida dopo cambi di schermo.
- Integrato un centro notifiche per aggiornamenti Suite e tool, stato licenza e azioni contestuali.
- Pubblicata la pagina tecnica e marketing dedicata alla FileX Dock nel sito ufficiale.

## 2026-08-28 - Image Select Pro 0.1.31

### Quick Preview e RAW piu fluidi
- Lo spostamento della foto ingrandita segue il puntatore tramite aggiornamenti sincronizzati al rendering, eliminando gli scatti e il blocco del pan dopo lo zoom.
- Il pre-caricamento delle anteprime privilegia la direzione di navigazione e prepara in sequenza soltanto le foto vicine, riducendo l'attesa tra file RAW consecutivi.
- Il caricamento asincrono evita che decodifiche obsolete o trascinamenti nativi interferiscano con la foto attualmente visibile.

### Cache e prestazioni controllabili
- Le impostazioni RAM e cache disco vengono applicate subito e mostrano chiaramente che non richiedono il riavvio del software.
- La cache di sviluppo e' isolata da quella di produzione; pulizia, migrazione, budget e pruning su disco sono coordinati con le cache in memoria.
- Code a priorita indicizzate, slot riservati al viewport e aggiornamenti per singola card riducono lavoro in background e micro-lag su cataloghi estesi.

### Verifiche e documentazione
- Aggiunti test automatici per coordinatore prestazioni, cache, store delle miniature e regressioni della Quick Preview.
- Aggiornati audit tecnico, Dev Console e pagina prodotto con le nuove caratteristiche prestazionali.

## 2026-08-27 - FileX Send 0.1.15

- Aggiunta la gestione del `content-type` per i file condivisi in locale e remoto, così i download mantengono il tipo originale.
- Corretto il logo mostrato nelle pagine FileX Send (locale e remoto) puntando al logo applicativo corretto.
- Aggiunta una funzione "Scarica tutti" nel client remoto che avvia i download progressivi di tutti i file da una singola azione.

## 2026-08-26 - Archivio Flow 0.1.37

- Corretto il caricamento del server IPC nell'installer: il percorso compilato e le dipendenze locali vengono ora verificati prima della pubblicazione.

## 2026-08-26 - FileX Suite 0.1.56

### Installazioni tool controllate fino alla conclusione
- Gli installer NSIS dei tool vengono avviati direttamente con `/S`, attesi fino alla chiusura e convalidati tramite exit code e versione realmente installata.
- Rimossa l'attesa indefinita su `shell.openPath` che poteva lasciare la Suite bloccata su “Conferma su Windows” senza alcun installer attivo.
- La Suite riprova soltanto gli errori di avvio: un installer già partito e terminato con errore non viene eseguito nuovamente alla cieca.
- Il segnale di chiusura cooperativa ha un timeout rigoroso: le versioni legacy non possono più impedire l'accesso al fallback controllato.

### Ciclo pulito e ripetibile
- Installazione e disinstallazione eliminano le sole cache rigenerabili degli aggiornamenti, preservando profilo, licenza e preferenze.
- Aggiunto un preflight protetto per rimuovere cache e residui verificati della legacy 0.1.14 prima delle prove locali di ogni release.
- L'uninstaller della Suite permette di scegliere esplicitamente se conservare i tool indipendenti oppure rimuoverli tutti; la modalità silenziosa li conserva sempre.
- Il flusso completo usa un marker monouso riservato ai test di release; una disinstallazione `/S` ordinaria non rimuove mai i tool.
- Aggiunti test comportamentali, controllo ASAR e smoke test del main process impacchettato alla procedura di rilascio.

## 2026-08-25 - FileX Suite 0.1.55

### Avvio Suite ripristinato
- Incluso nel pacchetto Electron il nuovo modulo `process-snapshot-cache.js`, necessario al coordinatore degli aggiornamenti.
- Aggiunta verifica sul pacchetto reale per impedire release con dipendenze runtime mancanti.

## 2026-08-25 - FileX Suite 0.1.54

### Test comportamentali dell'updater
- La cache degli snapshot mantiene un solo fetch condiviso fino alla risoluzione, anche quando `tasklist.exe` è lento.
- Aggiunto un test comportamentale eseguibile dalla Dev Console per verificare la deduplicazione delle chiamate concorrenti.

## 2026-08-25 - FileX Suite 0.1.53

### Chiusura parallela più leggera e robusta
- I tool chiusi in parallelo condividono gli snapshot di `tasklist.exe`, evitando process-listing duplicati durante l'aggiornamento.
- I nomi processo non validi vengono segnalati nei log e l'apertura dell'installer ritenta automaticamente in caso di errore temporaneo.

## 2026-08-25 - FileX Suite 0.1.52

### Chiusura tool senza bloccare Electron
- Le verifiche dei processi Windows durante la preparazione degli aggiornamenti sono ora asincrone e non bloccano più il main process Electron.
- Aggiunta protezione sui nomi processo e logging del fallback `taskkill` per rendere il flusso più diagnostico e sicuro.

## 2026-08-25 - FileX Suite 0.1.51

### Aggiornamento Windows senza falsi blocchi
- La Suite non considera più fallita l'installazione solo perché il processo NSIS elevato non è visibile a Electron.
- La riuscita viene determinata dalla versione realmente installata, anche quando UAC o SmartScreen eseguono l'installer su un processo separato.

## 2026-08-25 - FileX Suite 0.1.50

### Installer Windows più affidabili
- La Suite verifica che l'installer del tool sia stato realmente avviato da Windows dopo la richiesta a SmartScreen/UAC.
- Se Windows non apre l'installer, l'aggiornamento termina entro 30 secondi con un messaggio operativo invece di restare bloccato su "Conferma su Windows...".

## 2026-08-25 - FileX Suite 0.1.49

### Aggiornamenti affidabili dei tool
- La Suite chiede ora al solo tool selezionato di chiudersi in modo cooperativo, lasciandogli il tempo di rilasciare file e processi figli prima dell'installazione.
- Se il tool è una versione precedente, resta disponibile il fallback compatibile limitato al suo eseguibile e ai nomi legacy dichiarati, senza chiudere FileX Suite.
- Gli installer Windows hanno un'identità NSIS separata per componente: un aggiornamento tool non può più usare il disinstallatore storico della Suite.

## 2026-08-25 - FileX Backup Guard 0.2.4

- Aggiunta la chiusura cooperativa richiesta dalla Suite prima dell'aggiornamento, con fallback sicuro per le installazioni precedenti.

## 2026-08-25 - FileX Send 0.1.14

- Aggiunta la chiusura cooperativa richiesta dalla Suite prima dell'aggiornamento, con fallback sicuro per le installazioni precedenti.

## 2026-08-25 - FileX Adobe Cleaner 0.1.3

- Aggiunta la chiusura cooperativa richiesta dalla Suite prima dell'aggiornamento, con fallback sicuro per le installazioni precedenti.

## 2026-08-25 - Trova Foto da Lista 0.1.3

- Aggiunta la chiusura cooperativa richiesta dalla Suite prima dell'aggiornamento, con fallback sicuro per le installazioni precedenti.

## 2026-08-25 - Image Converter 0.1.3

- Aggiunta la chiusura cooperativa richiesta dalla Suite prima dell'aggiornamento, con fallback sicuro per le installazioni precedenti.

## 2026-08-25 - Archivio Flow 0.1.36

- Aggiunta la chiusura cooperativa richiesta dalla Suite prima dell'aggiornamento, con fallback sicuro per le installazioni precedenti.

## 2026-08-25 - Batch Print Layout 0.1.3

- Aggiunta la chiusura cooperativa richiesta dalla Suite prima dell'aggiornamento, con fallback sicuro per le installazioni precedenti.

## 2026-08-25 - Image Party Frame 0.1.28

- Aggiunta la chiusura cooperativa richiesta dalla Suite prima dell'aggiornamento, con fallback sicuro per le installazioni precedenti.

## 2026-08-25 - Image Select Pro 0.1.30

- Aggiunta la chiusura cooperativa richiesta dalla Suite prima dell'aggiornamento, con fallback sicuro per le installazioni precedenti.

## 2026-08-25 - Archivio Flow 0.1.35

- Miniature ricaricate correttamente al cambio data, con coda annullabile, cache più veloce e anteprime incorporate per i file RAW.
- Durante l'aggiunta a un lavoro esistente vengono mostrate le cartelle foto/video già presenti, con suggerimenti contro la creazione di nomi duplicati o molto simili.
- Al termine di un'importazione con foto e video si aprono automaticamente entrambe le cartelle di destinazione per consentire una verifica immediata.

## 2026-08-25 - Archivio Flow 0.1.34

- La rimozione della SD non chiude più Archivio Flow: l'app resta disponibile nell'area di notifica e torna automaticamente alla schermata archivio.
- Il conteggio dei file filtrati per data viene calcolato subito, senza mostrare temporaneamente il totale errato della scheda.
- Destinazione automatica, riepilogo e avanzamento mostrano ora lo stesso percorso effettivo, evitando indicazioni discordanti tra categorie.

## 2026-08-25 - Archivio Flow 0.1.33

- Rilevamento automatico della sostituzione delle SD, aggiornamento della schermata, pulsanti di aggiornamento ed espulsione sicura.
- Anteprime SD scorrevoli con caricamento graduale e miniature più leggere per foto e video.
- Importazione dell'intera SD oppure per data rilevata automaticamente, con il filtro trasferito alla copia dei file.

## 2026-08-24 - FileX Send 0.1.13

- Download multipli diretti per i clienti, con supporto a file di grandi dimensioni e sessioni attive preservate.

## 2026-08-24 - FileX Suite 0.1.48

### Correzione aggiornamenti tool
- Corretto l'errore `toolName is not defined` che poteva interrompere l'aggiornamento di un tool dalla Suite quando era necessario mostrare la finestra di chiusura forzata.

## 2026-08-24 - FileX Send 0.1.12

- Corretto il percorso del logo nell’app pubblicata per garantirne la visualizzazione anche nel pacchetto installato.

## 2026-08-24 - FileX Send 0.1.11

- Drag and drop e selezione ricorsiva di file e cartelle, storico ricercabile e cancellabile, modifica della scadenza dei link e interfaccia aggiornata.

## 2026-08-24 - FileX Suite 0.1.47

### Aggiornamento della Suite
- Esteso il controllo di chiusura dei processi anche all'aggiornamento di FileX Suite.
- Se un tool impedisce l'installazione della Suite, viene mostrato il pulsante “Forza chiusura” direttamente nella Suite, senza richiedere operazioni manuali in Windows.
- Aggiornato il messaggio degli update dei tool per indirizzare l'utente al pulsante di chiusura assistita.

## 2026-08-24 - FileX Suite 0.1.46

### Aggiornamenti e affidabilità
- FileX Suite controlla periodicamente gli aggiornamenti dei tool anche in background e mostra una notifica Windows quando sono disponibili nuove versioni.
- Aggiunto un riepilogo centrale degli aggiornamenti nella Suite, con accesso diretto ai tool da aggiornare.
- Se un tool non si chiude automaticamente prima dell'installazione, la Suite propone il pulsante “Forza chiusura”, senza richiedere Gestione attività o la tray di Windows.
- Dopo una chiusura forzata e l'aggiornamento riuscito, la Suite prova a riaprire automaticamente il tool.

## 2026-08-24 - Archivio Flow 0.1.32

- Aggiunta la schermata Photo First alla lettura della SD, con conteggi distinti di foto e video, verifica di sicurezza e avvio del flusso di importazione.
- Le miniature dei video vengono generate progressivamente con FFmpeg e cache locale; importazione foto e video è organizzata in destinazioni separate.
- Migliorati importazione su lavori esistenti, conteggio preventivo dei file, avanzamento, impostazioni richiudibili, avvio con Windows e collegamento diretto a Backup Guard.

## 2026-08-22 - Archivio Flow 0.1.31

- Riorganizzato il flusso di importazione: archivio iniziale, import guidato, aggiunta rapida dei file e cronologia delle ultime importazioni.

## 2026-08-22 - FileX Suite 0.1.45

### Piattaforma e distribuzione
- completata la preparazione coordinata delle nuove release stabili della Suite e di tutti i tool FileX
- aggiornati i flussi commerciali e l'area account del sito FileX, con test automatici per API, PayPal e rilascio dei componenti

## 2026-08-22 - Image Select Pro 0.1.29

- Pubblicazione coordinata di manutenzione con catalogo stabile e checksum dell'installer verificati.

## 2026-08-22 - Image Party Frame 0.1.27

- Pubblicazione coordinata di manutenzione con catalogo stabile e checksum dell'installer verificati.

## 2026-08-22 - Batch Print Layout 0.1.2

- Pubblicazione coordinata di manutenzione con catalogo stabile e checksum dell'installer verificati.

## 2026-08-22 - Archivio Flow 0.1.30

- Pubblicazione coordinata di manutenzione con catalogo stabile e checksum dell'installer verificati.

## 2026-08-22 - Image Converter 0.1.2

- Pubblicazione coordinata di manutenzione con catalogo stabile e checksum dell'installer verificati.

## 2026-08-22 - Trova Foto da Lista 0.1.2

- Pubblicazione coordinata di manutenzione con catalogo stabile e checksum dell'installer verificati.

## 2026-08-22 - FileX Adobe Cleaner 0.1.2

- Pubblicazione coordinata di manutenzione con catalogo stabile e checksum dell'installer verificati.

## 2026-08-22 - FileX Send 0.1.10

- Aggiornati i flussi di licenza, pagamento e gestione account collegati al servizio FileX Send.

## 2026-08-22 - FileX Backup Guard 0.2.3

- Pubblicazione coordinata di manutenzione con catalogo stabile e checksum dell'installer verificati.

## 2026-08-22 - Archivio Flow 0.1.29

- Aggiornamenti e correzioni del componente.

## 2026-08-22 - Archivio Flow 0.1.28

- Aggiornamenti e correzioni del componente.

## 2026-08-22 - FileX Send 0.1.9

- Aggiornamenti e correzioni del componente.

## 2026-08-22 - FileX Send 0.1.8

- Aggiornamenti e correzioni del componente.

## 2026-08-22 - FileX Send 0.1.7

- Aggiornamenti e correzioni del componente.

## 2026-08-22 - FileX Send 0.1.6

- Aggiornamenti e correzioni del componente.

## 2026-08-22 - FileX Send 0.1.5

- recupero automatico delle sessioni Internet attive e supporto per qualsiasi tipo di file

## 2026-08-21 - FileX Suite 0.1.44

### Aggiornamento dei tool
- prima di aggiornare un tool gia installato, la Suite avvisa che chiudera il tool automaticamente e indica di chiudere anche FileX Suite se l'installer rileva ancora un processo aperto
- la pipeline verifica correttamente gli installer di Batch Print Layout, Image Converter e Trova Foto da Lista, mostrando un errore esplicito per eventuali componenti non supportati
- aggiunto un controllo automatico che confronta tutti i componenti pubblicabili del workflow con quelli supportati dal verificatore, impedendo di aggiungere nuovi tool senza aggiornare anche la verifica dell'installer

## 2026-08-21 - FileX Suite 0.1.43

### Distribuzione e licenze
- corretta la licenza offline firmata: non viene piu mostrata come attiva se non puo' avviare i tool, mentre un'attestazione valida ripristina correttamente l'uso offline
- la cache degli installer elimina i download FileX conclusi o falliti non piu' in uso, senza toccare aggiornamenti attivi
- il catalogo incluso conserva le release tool piu' recenti se il catalogo remoto e' temporaneamente arretrato; ripristinati Adobe Cleaner e Image Select Pro aggiornato
- consentita la pubblicazione senza certificato: la firma si abilita automaticamente quando i secret sono configurati e, in alternativa, l'installer viene aperto visibilmente per permettere la conferma di SmartScreen
- la Suite attende fino a cinque minuti la versione realmente installata e indica chiaramente quando confermare l'avviso di sicurezza di Windows; anche il proprio aggiornamento apre l'installer in modalita visibile

### Dev Console e release indipendenti
- aggiunta la pubblicazione controllata di ogni tool dal pannello Dev, con stato del workflow GitHub e stop selettivo
- il pannello riconosce correttamente le release storiche dai loro asset, senza confondere un tag generico della Suite con una versione gia' pubblicata di un tool
- completata la pipeline per Batch Print Layout, Image Converter e Trova Foto da Lista
- preparate le nuove patch di tutti i tool con note di release e changelog dedicati

## 2026-08-21 - FileX Dev Console

- la release Suite viene proposta soltanto quando il changelog contiene una versione piu nuova dell'ultima pubblicata; rimossa la generazione automatica di patch inesistenti
- campo versione e pulsante di pubblicazione restano disabilitati finche non viene aggiunta una nuova voce FileX Suite al changelog
- la verifica remota delle release ritenta errori HTTP temporanei come 504, elimina i download parziali e controlla nuovamente feed, catalogo e checksum prima di dichiarare un fallimento

## 2026-08-21 - Image Select Pro 0.1.28

- riallineati catalogo stabile e checksum; l'installer non firmato viene confermato tramite l'interfaccia di sicurezza di Windows

## 2026-08-21 - Image Party Frame 0.1.26

- pubblicazione di manutenzione con checksum verificato e installazione visibile su Windows

## 2026-08-21 - Batch Print Layout 0.1.1

- installer Windows avviato visibilmente dalla Suite per consentire la conferma di sicurezza

## 2026-08-21 - Archivio Flow 0.1.27

- pubblicazione di manutenzione con checksum verificato e installazione visibile su Windows

## 2026-08-21 - Image Converter 0.1.1

- installer Windows avviato visibilmente dalla Suite per consentire la conferma di sicurezza

## 2026-08-21 - Trova Foto da Lista 0.1.1

- installer Windows avviato visibilmente dalla Suite per consentire la conferma di sicurezza

## 2026-08-21 - FileX Adobe Cleaner 0.1.1

- ripristinata la distribuzione nel catalogo stabile con checksum verificato

## 2026-08-21 - FileX Send 0.1.4

- pubblicazione di manutenzione con checksum verificato e installazione visibile su Windows

## 2026-08-21 - FileX Backup Guard 0.2.2

- pubblicazione di manutenzione con checksum verificato e installazione visibile su Windows

## 2026-08-20 - FileX Suite 0.1.42

### Dev Console: test e qualità progetto
- riorganizzata la sezione Test in pannelli espandibili per prodotto, con ricerca e descrizioni disponibili al passaggio del mouse
- aggiunto l'audit locale in sola lettura per individuare dipendenze candidate da verificare, TODO/FIXME/HACK e placeholder espliciti
- aggiunta la categoria `Archivio Flow — Caccia bug` con test avversariali su dataset generati, percorsi ostili, nomi riservati Windows e transizioni SQLite vietate
- impedite le transizioni impossibili delle sessioni di importazione e neutralizzati nomi Windows o caratteri bidi che potevano produrre destinazioni non valide
- estesa la Caccia bug a tutti i tool attivi, con sezioni dedicate e comandi eseguibili singolarmente dalla Dev Console
- corretti il parsing dei nomi con virgole tra virgolette, i conteggi progetto obsoleti di Image Party Frame e il riconoscimento multipiattaforma degli output di Image Converter
- formalizzata la regola di repository che rende obbligatoria l'integrazione di ogni nuovo test nella categoria corretta della Dev Console
- resa non distruttiva la verifica dipendenze della release avviata dalla dashboard: non esegue più `npm ci` mentre la Console usa `esbuild` e valida invece workspace, comandi e runtime Electron presenti
- aggiunto il ripristino deterministico del runtime Electron Windows dopo un'installazione pulita, evitando pacchetti presenti ma privi di `electron.exe`
- corretto il launcher Windows della Console per eseguire direttamente gli eseguibili con percorsi contenenti spazi
- rimosso il workspace orfano `AlbumWiew`, non collegato a Suite, dashboard, CI o release

## 2026-08-20 - FileX Suite 0.1.41

### Dev Console e pubblicazione
- la FileX Dev Console propone automaticamente la prossima patch e riunisce preflight, commit, tag, pubblicazione e verifica in un solo pulsante
- le modifiche locali preparate durante lo sviluppo vengono incluse nel commit di release dopo una conferma nel browser, senza richiedere comandi o token manuali
- mantenuto il blocco di sicurezza: la pubblicazione è consentita esclusivamente dal branch `main` e mostra nel log ogni fase del workflow
- corretto il controllo delle dipendenze: un semplice incremento di versione non avvia più `npm ci` mentre la Dev Console è aperta, evitando blocchi di `esbuild`

## 2026-08-20 - FileX Backup Guard 0.2.1

- riconosciute le rinomine non ambigue delle cartelle gia' protette: Backup Guard verifica integralmente i contenuti con SHA-256 e rinomina la cartella direttamente sul clone, senza eliminare o ritrasferire le fotografie
- aggiunto un blocco fail-safe: se struttura, metadati o checksum non corrispondono, la rinomina viene annullata prima di modificare il clone

## 2026-08-20 - FileX Suite 0.1.40

### Affidabilita' dei tool e rilascio
- inclusa nella Suite la correzione di Archivio Flow per l'indicizzazione incrementale, la rinomina osservabile e il registro Google Drive dei soli manifest
- aggiornata l'esperienza di FileX Backup Guard con testata compatta e gestione sicura delle cartelle rinominate
- consolidati controlli e documentazione di release per distinguere gli artefatti locali dai file distribuibili

## 2026-08-20 - FileX Suite 0.1.39

### Google Drive e runtime desktop
- configurato un client OAuth Google di tipo `Desktop app` condiviso dai tool FileX, con Authorization Code, PKCE e callback loopback dinamico su `127.0.0.1`
- aggiunti Client ID e Client Secret alla configurazione locale esclusa da Git e ai secret del workflow Windows; le release vengono ora bloccate se una delle due credenziali manca
- limitato l'accesso allo scope `drive.file`, cifrati i token utente con Electron `safeStorage` e condiviso l'account soltanto fra i tool dello stesso profilo del sistema operativo
- aggiunta la revoca del refresh token durante lo scollegamento dell'account e corretti i messaggi di configurazione OAuth incompleta
- integrati nella shell Electron i servizi StudioFlow di Archivio Flow per stato, riconciliazione, ripresa importazioni, verifica SD e sincronizzazione del registro Drive

### Sviluppo e verifiche
- aggiunta la licenza FileX All Access automatica esclusivamente alle build Electron non pacchettizzate, con override `FILEX_LICENSE_ENFORCEMENT=enforce` per collaudare il percorso commerciale reale
- consolidata FileX Dev Console come dashboard locale per avvio, arresto, riapertura, log e build dei tool Electron
- verificata la build TypeScript della shell con configurazione OAuth Desktop completa

## 2026-08-20 - Archivio Flow 0.1.26

### StudioFlow local-first
- introdotto il database SQLite persistente per lavori, impostazioni, indice archivio, schede, sessioni, prove file e coda di sincronizzazione
- resa l'importazione riprendibile e fail-closed, con file temporanei, verifica finale, fingerprint, SHA-256 nei casi critici e stato sicuro della SD basato su prove locali
- aggiunti mapping categorie guidati, anteprima delle destinazioni, registrazione delle cartelle esterne e correzione assistita dei nomi senza rinomina automatica
- impedita la ricostruzione completa dell'indice a ogni avvio o modifica: un indice SQLite valido viene riutilizzato, mentre importazioni, rinomine e watcher aggiornano soltanto il sottoalbero del lavoro coinvolto
- mantenuti stato e risultato del controllo nomi quando si cambia sezione, con loading visibile, tempo trascorso e indicazione dell'attività nella barra laterale
- resa atomica e osservabile la rinomina confermata: una sola operazione alla volta, avanzamento persistente tra le sezioni e nessuna nuova scansione completa prima o dopo la modifica

### Google Drive e interfaccia
- aggiunta una sezione Google Drive reale per collegare l'account dell'utente, mostrare stato e coda e sincronizzare soltanto manifest StudioFlow, mai fotografie
- condiviso l'account Google autorizzato con gli altri tool FileX nello stesso profilo del computer
- resa compatta la testata laterale e letta la versione reale `0.1.26` dal package del tool

### Verifiche
- completati typecheck, build web, build server e copia del server nella shell Electron
- superati 9 test automatici, inclusi il riuso dell'indice persistito e il blocco delle richieste di rinomina duplicate

## 2026-08-19 - FileX Suite 0.1.38

### Release e aggiornamenti
- aggiunto `release-filex-suite.bat` per automatizzare l'intero ciclo di pubblicazione della FileX Suite
- aggiunti controlli preventivi sullo stato Git, sul branch `main`, sulle modifiche locali e sull'allineamento tra `HEAD` e `origin/main`
- automatizzati aggiornamento della versione, commit, push, creazione del tag `suite-vX.Y.Z` e avvio della GitHub Action ufficiale
- aggiunta l'attesa automatica del workflow GitHub Actions con interruzione della procedura in caso di build o pubblicazione fallita
- aggiunta la verifica finale degli asset della release e del feed `suite-channel-stable/latest.yml`
- verificata la presenza dell'alias permanente `FileX-Suite-stable-x64-setup.exe`, utilizzato sia dal sito sia dal sistema di aggiornamento
- aggiunto il controllo che il `latest.yml` remoto contenga effettivamente la nuova versione prima di considerare conclusa la release
- integrato il deploy del sito FileX tramite `npm run deploy:website`
- normalizzati i link di download del sito verso il canale stabile dedicato, evitando la dipendenza da `releases/latest`
- mantenute indipendenti le versioni e le release dei singoli tool FileX
## 2026-08-14 - FileX Suite 0.1.35

- eliminato il rettangolo grigio residuo dietro la dock ridotta, causato dal `backdrop-filter` della finestra trasparente su Windows
- resi completamente trasparenti sfondo, bordo e contenitore esterno quando la dock e' chiusa, lasciando visibile soltanto l'icona arrotondata
- pubblicata soltanto FileX Suite 0.1.35; le versioni e il catalogo remoto dei tool indipendenti restano invariati

## 2026-08-14 - FileX Backup Guard 0.2.0

- promossa FileX Backup Guard a prima release ufficiale stabile nel catalogo standard di FileX Suite
- mantenute sincronizzazione master-clone verificata, propagazione controllata delle cancellazioni e importazione dei soli file nuovi dal clone
- confermate verifica SHA-256, controllo spazio, velocita, ETA, pausa, annullamento sicuro, verifica profonda e cestino recuperabile
- incluse cronologia ricercabile ed esportabile, gestione dei conflitti, protezione Lightroom e integrazione con Archivio Flow
- pubblicato soltanto FileX Backup Guard 0.2.0 nel catalogo stabile; FileX Suite e gli altri tool restano invariati

## 2026-08-14 - FileX Backup Guard 0.2.0-beta.1

- pubblicata la prima beta indipendente di FileX Backup Guard per i tester FileX
- aggiunte sincronizzazione master-clone, importazione controllata dal clone, propagazione delle cancellazioni e cestino recuperabile
- aggiunti SHA-256, verifica profonda, controllo spazio, velocita, ETA, pausa e annullamento sicuro
- aggiunte gestione esplicita dei conflitti, snapshot Lightroom e collegamento con i nuovi lavori di Archivio Flow
- esteso il workflow Windows e il catalogo beta per costruire e distribuire soltanto Backup Guard
- aggiunta la pagina pubblica di Backup Guard al sito FileX; Suite e versioni degli altri tool restano invariate

## 2026-08-14 - FileX Send 0.1.3

- aggiunta la scelta iniziale tra ricezione e invio di file dal PC al cliente
- introdotta la condivisione tramite QR nella rete locale con download protetto dei soli file selezionati
- introdotta la consegna remota PC → cloud → cliente tramite link temporaneo revocabile
- migliorata la selezione mobile con accessi separati a galleria e altri file, istruzioni e anteprime
- pubblicato soltanto FileX Send 0.1.3; FileX Suite e gli altri tool restano invariati

## 2026-08-14 - FileX Suite 0.1.34

- rimossa l'ombra rettangolare nativa della finestra trasparente della dock su Windows
- alleggeriti ombra, bordo e superficie effetto vetro della dock nei temi chiaro e scuro
- resa piu' compatta la dock ridotta e aggiunti separatore, animazioni di ingresso e focus da tastiera
- ridotta la magnification delle icone per un'interazione piu' stabile e leggibile
- stabilizzata l'installazione delle dipendenze nel runner Windows evitando download Electron concorrenti durante `npm ci`
- pubblicata soltanto FileX Suite 0.1.34; le versioni e il catalogo remoto dei tool indipendenti restano invariati

## 2026-08-14 - FileX Suite 0.1.33

- corretto il comando `Verifica ora` della licenza: mostra lo stato di avanzamento, conferma l'orario della verifica e torna sempre cliccabile anche dopo una richiesta asincrona
- ripristinati logo, categoria e descrizione completa di FileX Backup Guard nel catalogo della Suite
- corretto il creatore amministrativo di licenze prova affinche' riusi in modo temporaneo e sicuro il login Firebase CLI locale
- resa effettiva la modalita' remota `enforce` tramite override esplicito: i tool sono accessibili soltanto con licenza attiva, commerciale o creata manualmente dall'amministratore
- pubblicata soltanto FileX Suite 0.1.33; le versioni e il catalogo remoto dei tool indipendenti restano invariati

## 2026-08-13 - FileX Suite 0.1.32

- introdotto l'entitlement unico FileX All Access per tutti i tool, con due dispositivi, sette giorni di cortesia e attestazione offline firmata valida fino a 14 giorni
- aggiunti attivazione, validazione, disattivazione, webhook Lemon Squeezy firmati, rate limit e retention automatica dei log tecnici
- aggiunta gestione licenza nella Suite e gate per runtime condiviso e applicazioni Electron autonome
- resa obbligatoria nel manifest la strategia licenza di ogni tool e aggiunto il test `test:filex-license-coverage` per proteggere anche i tool futuri
- pubblicati sito, condizioni, privacy, EULA, rimborsi e pagina post-acquisto; configurato Lemon Squeezy Test mode con piani da 12 EUR/mese e 100 EUR/anno
- aggiunto il creatore amministrativo cliccabile di licenze prova, con durata configurabile e copia automatica della chiave
- enforcement mantenuto in `observe` fino all'approvazione e al collaudo live dello store
- pubblicata soltanto FileX Suite 0.1.32; le versioni dei tool indipendenti restano invariate

## 2026-08-11 - Image Select Pro 0.1.27

- impedita l'esecuzione tardiva del polling delle modifiche esterne dopo la chiusura o il rinnovo del relativo effetto
- evitati aggiornamenti asincroni obsoleti delle anteprime quando cambia rapidamente la selezione o viene chiuso il tool
- mantenute invariate le versioni di FileX Suite e degli altri tool

## 2026-08-10 - Image Select Pro 0.1.27

### Image Select Pro
- la scrittura dei sidecar XMP non modifica piu' il file immagine sorgente e conserva data e ora originali
- un sidecar XMP gia' invariato non viene piu' riscritto, evitando tocchi superflui su disco e cartelle recenti
- deduplicati i target sidecar quando sorgente e companion RAWs condividono lo stesso file `.xmp`
- ridotti i ri-render del pannello di classificazione durante i batch di miniature: la memoizzazione dei metadati non dipende piu' dall'identita' dell'array foto
- lo scroll della griglia non torna piu' in alto dopo aggiornamenti asincroni che non cambiano l'insieme filtrato
- aggiunte verifiche automatiche che il sidecar non alteri il sorgente e che non venga riscritto se identico

### Release engineering
- release indipendente di Image Select Pro con tag `photo-selector-app-v0.1.27`, installer Windows x64 e catalogo stabile dedicato
- FileX Suite e gli altri tool mantengono invariata la propria versione

## 2026-08-10 - FileX Send 0.1.2

- corretto l'aggiornamento delle installazioni esistenti che terminava con codice `2`
- aggiunto un percorso NSIS compatibile che preserva i dati e non richiede la disinstallazione manuale
- mostrata stabilmente la versione installata nel titolo della finestra di FileX Send

## 2026-08-10 - FileX Send 0.1.1

- corretto il falso errore `Sessione chiusa o scaduta` dopo il primo gruppo di foto inviato
- lo stesso link remoto accetta ora più invii consecutivi fino alla data e ora impostate dal fotografo
- chiudere FileX Send sul PC continua a lasciare operativo il collegamento; soltanto scadenza o `Archivia invio` lo invalidano
- aggiunto nella pagina cliente il comando `Invia altri file` dopo ogni consegna completata

## 2026-08-09 - FileX Suite 0.1.31

- aggiunto FileX Send al launcher e al Dock della Suite con installazione e aggiornamenti indipendenti
- aggiunta la sezione predefinita `Consegna`, compatibile con le sezioni personalizzabili introdotte nella Suite 0.1.29
- aggiornati catalogo, sito download e workflow Windows per la nuova applicazione

## 2026-08-09 - FileX Send 0.1.0

- aggiunto il nuovo tool per ricevere foto e video dal telefono del cliente sulla rete locale del negozio tramite QR code
- introdotte sessioni locali isolate e link cloud con scadenza configurabile da 15 minuti a 7 giorni
- aggiunti upload a flusso fino a 25 GB per file, file temporanei protetti e rinomina automatica dei duplicati
- realizzate l'interfaccia desktop per il fotografo e la pagina mobile senza app o account
- aggiunto il flusso guidato a due QR: connessione Wi-Fi con credenziali incorporate e successiva apertura della pagina di invio
- aggiunto il rilevamento automatico del profilo Wi-Fi Windows, con riuso via Ethernet e password memorizzata tramite cifratura Windows
- aggiunta la scelta iniziale `Qui con me` / `A distanza`, mantenendo invariato il flusso locale
- introdotto FileX Cloud con link attivi anche a PC spento, upload via Internet e download automatico alla riapertura di FileX Send
- mantenuti nel cloud i file non ancora scaricati e programmata la cancellazione un'ora dopo il download locale verificato
- creato FileX Cloud su Firebase con Hosting HTTPS, Functions europee, Firestore privato, Storage europeo e pulizia automatica
- aggiunta la ripresa della sessione remota dopo il riavvio del PC, con token cifrato tramite Windows DPAPI e notifica Windows alla ricezione
- aggiunta un'identità Firebase anonima per installazione, creata automaticamente e conservata cifrata tramite Windows DPAPI
- verificato il flusso cloud end-to-end reale: scadenza personalizzata, upload con desktop inattivo, recupero, download integro, conferma e retention di 60 minuti
- integrati catalogo e Dock della Suite, branding, build indipendente, test e controlli CI
- documentata la configurazione consigliata con access point dedicato e i limiti dell'MVP

## 2026-08-09 - FileX Suite 0.1.30

- corretta la rinomina delle sezioni personali nel launcher Electron
- sostituito il prompt nativo non supportato con un editor integrato nella finestra `Organizza sezioni`
- aggiunti salvataggio con `Invio` o pulsante di conferma e annullamento con `Esc`

## 2026-08-09 - FileX Suite 0.1.29

- spostato FileX Adobe Cleaner nella sezione generale `Utility`, eliminando la categoria separata `Utility Adobe`
- aggiunte sezioni personali persistenti, creabili, rinominabili, riordinabili ed eliminabili dall'utente
- consentita l'assegnazione dello stesso tool a più sezioni tramite selezione multipla o trascinamento
- aggiunto il ripristino sicuro dell'organizzazione predefinita senza disinstallare o modificare alcun tool

## 2026-08-09 - FileX Adobe Cleaner 0.1.0

### FileX Adobe Cleaner
- aggiunto il nuovo tool Windows per rilevare le applicazioni Adobe installate e pulire soltanto cache esplicitamente supportate
- chiarito nell'interfaccia, nella Suite e nei testi marketing che il tool lavora esclusivamente sui programmi Adobe e non è un pulitore generico del PC
- introdotti profili consigliato, personalizzato e profondo con anteprima dello spazio, conseguenze e conferma prima della cancellazione
- la chiusura dei processi Adobe coinvolti avviene prima in modalita normale; la terminazione forzata richiede una seconda conferma
- aggiunte protezioni sui percorsi, blocco dei processi ancora attivi e report degli elementi eliminati, saltati o non accessibili
- corretto il formato CommonJS del preload sandboxed, rendendo disponibile il bridge nativo anche nella build Windows pacchettizzata
- adottato il nome FileX Adobe Cleaner e chiarito il posizionamento esclusivamente dedicato alle applicazioni Adobe
- aggiunto il rilevamento conservativo delle vecchie versioni affiancate e la rimozione tramite Adobe HDBox con preferenze conservate e conferma UAC

### Release engineering
- aggiunti workspace, branding, build indipendente, installer Windows selettivo e controlli CI per il canale stabile

## 2026-08-09 - FileX Suite 0.1.28

- aggiunto FileX Adobe Cleaner al launcher e al Dock della Suite con installazione e aggiornamenti indipendenti
- il catalogo riconosce `cache-sweep` e richiede FileX Suite 0.1.28 o successiva
- aggiornati sito download, documentazione e workflow Windows per la nuova applicazione

## 2026-08-09 - FileX Suite 0.1.27

- corretta la verifica della versione dei tool installati: la Suite legge prima `package.json` tramite il filesystem ASAR virtuale di Electron
- mantenuto il reader ASAR esplicito come fallback per test, diagnostica e installazioni non eseguite dentro Electron
- eliminato il falso errore "il tool è stato installato ma non è stato possibile verificarne la versione" dopo un aggiornamento riuscito
- Image Select Pro e gli altri tool mantengono invariata la propria versione

## 2026-08-09 - Image Select Pro 0.1.26

### Image Select Pro
- la schermata Sfoglia permette ora di scorrere tutte le cartelle e i progetti recenti mantenendo fissa la testata
- la modalita Confronta usa da 2 a 4 foto selezionate e visibili nella griglia, conserva l'ordine corrente e resta accessibile anche nei pannelli stretti
- aggiunta la scorciatoia `Ctrl+B` per aprire e chiudere rapidamente il confronto
- durante lo scorrimento della griglia le ombre diffuse delle card vengono sospese, mantenendo visibili bordi di selezione ed etichette colore

### Release engineering
- prima release indipendente di Image Select Pro con tag `photo-selector-app-v0.1.26`, installer Windows x64, requisito minimo FileX Suite `0.1.26` e catalogo stabile dedicato
- FileX Suite e gli altri tool mantengono invariata la propria versione

## 2026-08-09 - FileX Suite 0.1.26

- versionamento separato per FileX Suite, Image Select Pro, Image Party Frame e Archivio Flow
- build Windows selettiva del solo componente pubblicato
- feed Suite e catalogo tool separati dagli alias GitHub `releases/latest`
- tag namespaced e controllo aggiornamenti distinto nell'interfaccia della Suite

## 2026-08-08 - FileX Suite 0.1.25

### Image Select Pro
- l'anteprima rapida ora copre correttamente la testata dell'applicazione, evitando comandi e contenuti nascosti sotto il layout principale
- aggiunto un interruttore visibile e accessibile `Avanza dopo classificazione`: in `OFF` stelle, Pick/Scarta, colori ed etichette restano sulla foto corrente, mentre le frecce continuano a navigare manualmente
- la preferenza di avanzamento automatico viene conservata tra le sessioni
- i conteggi distinguono chiaramente selezioni nella cartella, selezioni complessive del progetto e fotografie visibili con i filtri
- il filtro stelle mostra sia il numero minimo (`1 stella o piu`) sia il totale esatto della singola valutazione

### Release engineering
- FileX Suite, Image Party Frame, Image Select Pro e Archivio Flow vengono riallineati alla versione `0.1.25` con installer per-user, blockmap, `latest.yml` e manifest stabile verificato

## 2026-08-08 - FileX Suite 0.1.24

### Aggiornamento dei tool
- corretto il lock di `resources/app.asar` causato dalla lettura della versione installata: FileX Suite non mantiene piu' aperti i file di Image Select Pro e degli altri tool
- l'installer silenzioso non resta piu' sospeso dietro una finestra di errore; restituisce alla Suite il codice di file occupato, che viene ritentato con attese progressive
- la chiusura della Suite ora attende i servizi nativi prima di terminare, riducendo i processi residui e i file ancora in uso
- aggiunto un test di regressione Windows che legge la versione dall'ASAR e verifica che l'archivio possa essere rinominato immediatamente

### Release engineering
- FileX Suite, Image Party Frame, Image Select Pro e Archivio Flow vengono riallineati alla versione `0.1.24` con installer per-user, blockmap, `latest.yml` e manifest stabile verificato

## 2026-08-08 - FileX Suite 0.1.23

### Image Select Pro
- nuova area di lavoro modulare: pannelli Selezione, Vista, Filtri e Statistiche sono compatti, richiudibili e riposizionabili senza coprire la griglia
- barra superiore e comandi contestuali riorganizzati per ridurre ingombro e clic ripetuti; corretti contenuti tagliati, sovrapposizioni e livelli dei modali
- caricamento esplicito per servizi con migliaia di fotografie, rendering alleggerito e diagnostica reale dell'accelerazione hardware nel pannello impostazioni
- in anteprima rapida l'avanzamento dopo una classificazione e' ora disattivabile direttamente con `Avanza: ON/OFF`; eliminato il doppio salto causato dall'interazione con i filtri attivi
- navigazione manuale avanti/indietro preservata anche quando la classificazione corrente non soddisfa piu' il filtro visibile
- riconnessione Google Drive disponibile quando il refresh del token scade o viene revocato, con messaggio operativo al posto dell'errore generico 400
- sincronizzazione XMP resa piu' robusta e verificabile sulle varianti di metadati usate dai principali software fotografici

### FileX Suite e aggiornamenti
- FileX Suite e i tool Windows distribuiti vengono riallineati alla versione `0.1.23` tramite un'unica release stabile
- installer per-user, blockmap, `latest.yml` e manifest `stable.json` sono pubblicati insieme per consentire l'aggiornamento sia della Suite sia di Image Select Pro dalle installazioni precedenti
- rilevamento processi, chiusura ordinata e individuazione degli eseguibili installati resi piu' affidabili durante gli aggiornamenti

## 2026-08-07 - FileX Suite 0.1.22 (per-user)

### Aggiornamenti senza privilegi amministrativi
- gli installer dei tool passano a NSIS one-click per-user (`perMachine: false`): installazione in `%LOCALAPPDATA%\Programs\<ToolName>` senza UAC
- `packElevateHelper: false`: nessun helper di elevazione incorporato negli installer
- l'aggiornamento di un tool chiude SOLO quel tool, esegue l'installer con `/S` e riapre il tool se era in esecuzione; la Suite e gli altri tool restano aperti
- eliminato PowerShell dal flusso di aggiornamento: chiusura processi via `tasklist`/`taskkill`, lettura versione da `resources/app.asar/package.json`
- rimosse le funzioni NSIS di disinstallazione legacy HKLM/HKCU (`uninstallLegacyVersions`, `uninstallByDisplayName`, `loop_hkcu`, `loop_hklm`)
- `extraMetadata.name` impostato sull'`executableName` di ogni tool: con one-click per-user electron-builder deriva la cartella di installazione dal nome del package, che era condiviso tra tutti i tool e causava installazioni sovrapposte in `@photo-toolsfilex-desktop`
- ogni finestra mostra nel titolo il nome del tool e la versione installata, letta direttamente dal package Electron

### Migrazione
- le installazioni precedenti in `C:\Program Files\...` possono restare temporaneamente: la Suite cerca sia `%LOCALAPPDATA%\Programs` sia `Program Files` e sceglie la versione più recente
- dopo la verifica della nuova architettura, rimuovere manualmente le vecchie installazioni per-machine

## 2026-08-05 - FileX Suite 0.1.20

### FileX Suite
- corretto il completamento del download degli aggiornamenti: l'installer viene usato solo dopo la chiusura del file temporaneo e la rinomina effettiva in `.exe`
- gli errori transitori di lock di Windows vengono ritentati prima della verifica SHA-256, evitando riavvii o richieste UAC su installer non disponibili

### Release engineering
- FileX Suite, Image Party Frame, Image Select Pro e Archivio Flow vengono ripubblicati alla versione `0.1.20` con manifest stabile, installer, blockmap e `latest.yml` coerenti

## 2026-08-05 - FileX Suite 0.1.19

### Image Select Pro
- anteprima rapida in modalita focus con filtri e dock richiudibili per dedicare piu spazio allo scatto
- controllo zoom diretto e pulsanti di spostamento disponibili quando l'immagine e' ingrandita

### Release engineering
- FileX Suite, Image Party Frame, Image Select Pro e Archivio Flow vengono pubblicati insieme alla versione `0.1.19`
- manifest stabile, installer, blockmap e `latest.yml` sono distribuiti dalla stessa GitHub Release per gli aggiornamenti nel launcher

## 2026-08-04 - FileX Suite 0.1.18

### FileX Suite
- descrizioni operative complete per tutti i software presenti nel launcher
- dettagli della nuova versione mostrati direttamente nella scheda prima del pulsante `Aggiorna`
- note di rilascio obbligatorie per ogni tool: il manifest non viene generato se le novità non sono specificate

### Aggiornamenti coordinati
- chiusura dell'intera famiglia di processi FileX prima di aggiornare la Suite o un singolo tool
- tentativo di chiusura ordinata seguito dalla terminazione dei soli processi rimasti bloccati
- riavvio automatico di FileX Suite al termine dell'installer
- ripristino automatico dei tool che erano aperti prima dell'aggiornamento

### Release engineering
- Image Party Frame entra nella pipeline insieme a FileX Suite, Image Select Pro e Archivio Flow
- manifest stabile completo di versione, checksum, URL e novità per ciascun tool pubblicato
- chiusura processi già predisposta anche per Batch Print Layout, Image Converter e Trova Foto da Lista quando torneranno disponibili i relativi workspace applicativi

## 2026-08-04 - FileX Suite 0.1.17

### Archivio Flow
- mappatura persistente delle cartelle archivio create fuori da Archivio Flow
- nuovo modulo guidato per correggere nome e data e riallineare in sicurezza i nomi delle cartelle
- anteprima, selezione esplicita, controllo collisioni, rollback e scrollbar sempre visibile nel modulo di riallineamento
- import piu' sicuro: blocco destinazioni interne alla SD, gestione link, confronto contenuti e risultati parziali espliciti
- generazione BASSA_QUALITA piu' robusta e riutilizzabile anche sui file gia' importati
- icona Windows corretta al posto dell'icona Electron

### Integrazione FileX Suite e Image Select Pro
- rilevamento esteso delle installazioni attuali e legacy di Image Select Pro
- apertura automatica della cartella selezionata da Archivio Flow
- cambio cartella affidabile quando Image Select Pro e' gia' aperto, senza creare finestre duplicate
- forwarding Windows irrobustito tramite dati single-instance e argomento `--open-folder=...`

### Release engineering
- FileX Suite, Image Select Pro e Archivio Flow pubblicati insieme al manifest stabile aggiornato
- contratto permanente "pubblica e builda" documentato per versioni, changelog, sito, installer e verifica updater

## 2026-08-01 - FileX Suite 0.1.5

### Aggiornamento automatico della Suite
- controllo automatico della versione stabile all'avvio
- download in background con avanzamento e velocità visibili nel launcher
- verifica SHA-512 dell'installer tramite electron-updater
- installazione automatica con conto alla rovescia, possibilità di installare subito o rimandare
- gestione non bloccante delle connessioni lente o temporaneamente assenti
- pubblicazione obbligatoria di `latest.yml` e blockmap nelle release future

## 2026-08-01 - FileX Suite 0.1.4

### Dock adattiva
- avvio ridotto a icona anche per gli utenti provenienti dalle versioni precedenti
- tema chiaro o scuro sincronizzato automaticamente con Windows
- animazione di ingrandimento più fluida e progressiva in stile macOS
- riordino delle icone tramite trascinamento con ordine persistente
- finestra trasparente ridimensionata al contenuto per limitare l'area occupata e l'intercettazione del mouse
- riduzione automatica dopo l'avvio di un tool o un breve periodo di inattività

## 2026-08-01 - FileX Suite 0.1.3

### Pulizia strumenti dismessi
- rimossi definitivamente dal launcher ImageAlbumMaker, Ripara Disco Rete e Image ID Print
- la Suite distribuita mostra esclusivamente i sei strumenti supportati
- mantenuta la gestione degli installer tramite manifesto remoto con URL di release versionati

## 2026-03-27 - Desktop workflows, performance e branding

Commit: `01e61e7` - `feat: improve desktop workflows and suite branding`

### Image Select Pro
- migliorata in modo sostanziale la velocita' di browsing su griglie grandi e quick preview
- aggiunte pipeline piu' native per RAW, thumbnail e preview con cache piu' aggressive
- resa piu' coerente la navigazione tra griglia e preview `Space`
- aggiunti filtri label custom, scorciatoie, assegnazione piu' solida e drag/drop desktop
- aggiunto suggerimento smart per spostare la cache pesante su un disco piu' capiente con migrazione guidata

### Image ID Print
- introdotto editor di refine scontorno con pennello, undo/redo, hardness, zoom e pan
- migliorata la logica di recupero soggetto e refine dei bordi
- aggiunta stampa DNP RX1 con pipeline dedicata e fix di export/preview
- corretti bug su upload, export, crop reset, auto-align e preview ruotate

### Desktop shell e packaging
- branding unificato per le app della suite e uso corretto dei loghi nei bundle
- packaging Windows migliorato con icone, naming coerente e script multi-tool
- migliorata integrazione con editor esterni e rilevamento Photoshop
- rafforzata la cache desktop thumbnail/preview e la gestione dei percorsi

### Auto Layout e integrazioni
- preparata integrazione piu' stretta con `Image Select Pro` tramite etichette custom e metadati condivisi
- aggiornati storage/export per supportare meglio il flusso di selezione reale
