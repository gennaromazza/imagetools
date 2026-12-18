# Sviluppo — editor fotografico personale al posto di Lightroom e Camera Raw

Documento di progetto: viene prima del codice. Ogni funzione elencata qui avrà una scheda propria, con il parere di DeepSeek,
prima di essere scritta.

## Perché
Gennaro (Image Studio Fotografico) usa Lightroom, Camera Raw e Photoshop. Li trova pesanti e costosi, e di quei programmi usa
solo una piccola parte. Il suo flusso reale è questo:
- sceglie le foto;
- applica un look (una LUT);
- regola base colore, luci e ombre;
- usa poche maschere, un filtro graduato o radiale;
- raddrizza;
- usa «migliora ritratto»: pelle appena levigata, iride più chiara, luce negli occhi;
- ogni tanto fa un ritocco generativo: togliere le mani che reggono un neonato, allargare l'inquadratura, togliere lo scotch dal pavimento;
- manda le foto all'album.

Vuole un programma nuovo, non un clone di Lightroom: intuitivo, «smart», semplice, veloce. È **solo per lui**: non è un
prodotto da vendere, quindi non servono licenze, onboarding o casi generici. Scatta quasi sempre JPEG (Fujifilm X-T5, 40 MP),
a volte RAF, quindi serve anche il RAW.

## Cosa sappiamo già (prova del 2026-12-18)
Il flusso è stato provato in Python, fuori dalla suite, su una sessione vera di 378 JPEG. Gennaro lo ha giudicato «andato alla
grande». Ora esiste come skill `sviluppa-sessione`, nella cartella delle skill personali, con gli script.

**Cosa ha funzionato**
- Il motore colore di Album Flow regge anche fuori dall'album: `colorLook`, `colorTone`, `colorAdjust` e il fusore `gradeTable`.
  - Un profilo Look di Camera Raw (Liberty 04 S) è stato convertito in .cube decodificando `crs:RGBTable`, senza Adobe.
- YuNet (OpenCV, ONNX) trova i volti in modo affidabile, se si tiene solo chi ha un punteggio > 0.85. Sotto quella soglia
  prendeva per volti anche peluche e renne.
- L'esposizione funziona così: misura la pelle, applica un guadagno con tetto 1.3, un radiale morbido sui soggetti e protegge le luci.
  - Con un tetto più alto (1.45) Gennaro ha visto foto troppo chiare: il limite basso è voluto.
- Gli occhi vanno ritoccati solo se sono a fuoco. Su un occhio sfocato il ritocco lascia un anello visibile.
- Il bianco e nero si fa con la sua LUT «B&N Foratura».

**Cosa non ha funzionato da solo**
- Il raddrizzamento automatico (Hough): delle 14 candidate ne erano giuste 7. Serve la conferma a occhio.
- Lo scotch sul pavimento:
  - l'inpainting classico (Telea) lascia macchie;
  - il timbro clone con allineamento della luce è accettabile;
  - un modello vero (LaMa) farebbe meglio.

## Obiettivi
1. **Sessione automatica.** Da una cartella si arriva a una cartella Elab pronta, in pochi minuti, con un controllo visivo
   rapido. È la prova di oggi dentro la suite, con un'interfaccia.
2. **Ritocco foto per foto** sulle foto che lo meritano. L'insieme è piccolo e scelto:
   - base: esposizione, contrasto, luci, ombre, bianchi, neri, temperatura e tinta;
   - look e intensità;
   - raddrizza e ritaglia;
   - maschere: radiale, graduato, pennello, soggetto;
   - migliora ritratto;
   - rimozione generativa.
3. **Non distruttivo.** Gli originali non si scrivono mai. Ogni foto ha una «ricetta» modificabile in qualunque momento.
4. **Stessa resa** in anteprima e in esportazione, verificata da test.
5. **JPEG subito, RAW dopo**, senza dover rifare l'interfaccia.

## Non obiettivi
- Catalogo con parole chiave, collezioni, mappe, stampa, web, libro: ci sono già Image Select Pro, Album Flow e Print Flow.
- Sincronizzazione cloud, più utenti, licenze, marketing. Nessuna pagina sul sito: è uno strumento personale. Questo è
  un'eccezione voluta alla regola del sito in `AGENTS.md`, da confermare con Gennaro.
- Pannelli «da Lightroom» che lui non usa: calibrazione, effetti, dettagli avanzati, correzione obiettivo manuale. Si aggiungono
  solo quando li chiede.

## Anti-obiettivi (fallimento anche se «funziona»)
- Un originale toccato, rinominato o perso.
- Foto bruciate o ritocchi visibili («meglio non toccare che rovinare»).
- Un'interfaccia piena di cursori: se servono più di tre clic per il flusso di tutti i giorni, è sbagliata.
- Foto di clienti, spesso bambini, mandate a un servizio esterno senza che lui lo decida foto per foto.

## Approcci considerati
- **A. App separata nella suite, con il motore colore in un pacchetto condiviso.** *Scelto.* Gennaro ha lasciato a me la scelta
  («sono nelle tue mani»); era anche la mia raccomandazione e quella di DeepSeek.
  - Pro: Album Flow e Sviluppo usano la stessa matematica, e ognuna delle due app resta semplice.
  - Contro: spostare il motore in `packages/` tocca Album Flow e va fatto con i suoi test.
- **B. Dentro Image Select Pro.** Scegliere e sviluppare starebbero nello stesso posto, ma il selettore diventerebbe pesante e
  il suo ciclo di release è già fitto. Scartato.
- **C. Album Flow in modalità «solo foto».** È il riuso più rapido, ma mescola due mestieri e rende Album Flow più complesso.
  Scartato.

## Decisioni (con il parere di DeepSeek)
DeepSeek (via OmniRoute; ha risposto il ripiego 3.2) si è detto **d'accordo su tutte e nove** le proposte. I rischi che ha indicato
sono riportati qui sotto.

| # | Decisione | Rischio indicato | Come lo copriamo |
|---|---|---|---|
| 1 | App nuova `apps/sviluppo`; motore colore spostato in un pacchetto `packages/photo-color`, che Album Flow importa | versioni del motore | un solo pacchetto nel monorepo, senza versioni separate; test di Album Flow e di Sviluppo insieme |
| 2 | Ricetta JSON per foto, non distruttiva | conflitti tra istanze | una sola istanza scrive; scrittura atomica (file temporaneo e poi rinomina) |
| 3 | Anteprima WebGL2 (LUT 3D come texture, maschere come texture); export a piena risoluzione nel processo principale con la stessa matematica | divergenze tra anteprima ed export | test di equivalenza su immagini campione: differenza media < 1/255 |
| 4 | RAW: fase 1 con la JPEG incorporata; fase 2 con demosaicizzazione vera (LibRaw) | build nativa | in fase 2 uno spike che confronta un binding nativo con un eseguibile LibRaw distribuito come exiftool |
| 5 | Raddrizzamento: proposta automatica con griglia, sempre confermata | lentezza dell'interfaccia | un tasto «Raddrizza» propone l'angolo; Invio conferma, Esc annulla |
| 6 | Ritratto: YuNet più un modello di face parsing (BiSeNet ONNX) per le maschere pelle e iride; levigatura leggera a separazione di frequenze | maschere su pose difficili | si applica solo su volti grandi con punteggio > 0.85 e sugli occhi a fuoco, come nella prova |
| 7 | Generativo: LaMa ONNX in locale per le piccole rimozioni; FLUX Fill o un servizio simile a pagamento per mani ed espansione, solo su richiesta | latenza e costo | sempre un'anteprima con «Annulla»; il costo stimato si mostra prima dell'invio; niente invii in automatico |
| 8 | Maschere: radiale, graduata, pennello; «soggetto» con BiRefNet, già presente in FileX | qualità e velocità a 40 MP | la segmentazione gira su una copia da 1024 px e la maschera si ingrandisce con un filtro guidato |
| 9 | Ordine: prima la sessione automatica, poi l'editor foto per foto | rifattorizzazione | la ricetta nasce subito completa (decisione 2), così l'editor riempie campi che esistono già |

**Dove la penso diversamente da DeepSeek o aggiungo qualcosa**
- **RAW fase 2.** DeepSeek propende per un binding o per il wasm. Io preferisco un eseguibile LibRaw distribuito accanto
  all'app, come già facciamo con exiftool: niente moduli nativi da ricompilare per Electron. Si decide con lo spike.
- **Privacy del generativo.** DeepSeek non l'ha sollevata. Sono foto di clienti e spesso di bambini: l'invio a un servizio esterno
  richiede una conferma esplicita per foto, e il servizio deve garantire che non conserva le immagini. È una condizione per
  scegliere il fornitore.
- **JPEG incorporata nei RAF dell'X-T5.** Non ho verificato che sia a piena risoluzione. Va controllato sul primo RAF reale, prima
  di dare per buona la fase 1.

**Suggerimenti di DeepSeek che accolgo**
- Gestione colore esplicita: si lavora in sRGB per i JPEG; per il RAW serve uno spazio di lavoro lineare largo, con conversione
  in sRGB all'export.
- Cache su disco delle anteprime.
- Confronto prima/dopo.
- Applicazione della stessa ricetta a più foto («Sincronizza»).
- Backup delle ricette.

**Suggerimenti che rimando**
Prospettiva e aberrazioni cromatiche: Gennaro non le ha chieste.

## Decisioni di Gennaro (dopo la revisione)
- **Chi sceglie le foto nella sessione automatica:** Claude, poi Gennaro corregge. Come nella prova, Claude guarda i provini e
  sceglie col suo gusto tramite un **connettore MCP dell'app**, sul modello di quello di Album Flow. Gennaro poi toglie o aggiunge
  con un clic. L'app espone quindi strumenti per: elencare la sessione, mostrare i provini, segnare le scelte, lanciare lo
  sviluppo, leggere il controllo. F2 resta anche una vista manuale.
- **Distribuzione:** solo sul suo PC. Niente catalogo della Suite, licenza, installer, feed, changelog o «Novità»: si avvia dal
  monorepo con uno script `npm` o con una build personale. Il flusso di release di `AGENTS.md` non si applica; valgono le regole
  su Git, test e Dev Console.

## Il modello: la ricetta
Ogni foto ha una ricetta, cioè l'elenco ordinato di tutto ciò che le si fa. **La resa di riferimento è quella della prova che
Gennaro ha approvato**: l'ordine è il suo, e un test confronta le uscite dell'app con quelle degli script della skill.

1. **Sorgente**: file, tipo (jpeg | raw-incorporata | raw), orientamento.
2. **Esposizione e maschere locali, in luce lineare**: guadagno globale più un elenco di
   `{forma: radiale | graduata | pennello | soggetto, parametri, regolazioni}`, con protezione delle luci. Sono operazioni nuove:
   Album Flow non ha un'esposizione lineare (la sua «luminosità» è una pendenza in sRGB). Si aggiungono al pacchetto colore come
   funzioni separate, senza cambiare quelle che Album Flow usa.
3. **Look e tono**: un .cube con l'intensità, poi luci, ombre, bianchi, neri, contrasto, temperatura e tinta, fusi in una LUT con
   `gradeTable` e `colorTransform` come in Album Flow (look → tono → cursori lineari).
4. **Scelta**: stelle e bandiera, scritte anche nell'XMP accanto alla foto (`packages/photo-metadata`), così Image Select Pro le
   vede. *Mia scelta*.
5. **Ritratto**: per ogni volto, `{volto, pelle, iride, luce occhi}` con le intensità; i volti sono salvati con il loro box, così
   non si ricalcolano.
6. **Ritocchi generativi**: elenco di `{zona, tipo, file risultato, motore}`. Il risultato è una toppa salvata a parte e si
   fonde in fase di render.
7. **Geometria**: raddrizzamento in gradi, ritaglio normalizzato, proporzioni.
8. **Uscita**: formato, qualità, suffisso (per esempio `_BN`).

**Dove sta la ricetta.** In `<cartella sessione>\.sviluppo\<nome file>.json`, accanto alle foto. Così segue la cartella quando
cambia PC, come le altre funzioni «salva sul file». Gli originali non si toccano. Nella cartella del cliente le cose nuove sono
`.sviluppo`, `Elab` e gli XMP di stelle e bandiere (gli stessi di Image Select Pro).

**Elab quando una ricetta cambia** *(mia scelta)*: l'app rigenera solo i file che ha prodotto lei. Li riconosce da un registro in
`.sviluppo` con nome e impronta del file. Un file in Elab che non è nel registro, o che è stato modificato dopo, non si
sovrascrive mai. Si chiede prima.

**Bianco e nero** *(mia scelta)*: è una seconda uscita della stessa ricetta con il look B&N Foratura e il suffisso `_BN`, accanto
alla versione a colori, che resta. Le foto le sceglie Gennaro; l'app ne propone qualcuna (primi piani, abbracci, risate) da
accettare con un clic.

**Raddrizzamento nella sessione** *(mia scelta)*: nessun angolo si applica da solo. Le candidate si vedono tutte insieme in una
griglia: Invio conferma la proposta, Esc la scarta. Nella prova l'automatico sbagliava metà delle volte, anche sugli angoli piccoli.

**Bruciati** *(mia scelta)*: il controllo li segnala con il confronto prima/dopo e propone «meno luce» a un clic, che abbassa il
guadagno di quella foto e la rigenera. Niente correzioni automatiche in silenzio.

**Scotch a terra già nella fase 1** *(mia scelta)*: nella vista di controllo, «Togli scotch» con un rettangolo tracciato da
Gennaro e il timbro clone della skill. Si vede subito prima/dopo; se non convince, «Annulla». Nessun rilevamento automatico.
LaMa arriva in fase 2 (F12).

**Preimpostazioni.** «Sessione Natale» = look Liberty 04 S al 70%, tono e regole automatiche: è una ricetta parziale che si
applica a tante foto insieme.

## Le funzioni (ognuna avrà la sua scheda prima del codice)
| Funzione | Fase | Riusa | Nuovo |
|---|---|---|---|
| F1 Apri sessione: inventario JPEG/RAF/video, miniature in cache | 1 | thumbnail di FileX (sharp), exiftool | la vista sessione |
| F2 Scelta: provini, gruppi per scena, foto simili, stelle e bandiere compatibili con Image Select Pro | 1 | `photo-similarity`, `photo-metadata` | raggruppamento per scena (salti di orario) |
| F3 Look: carica un .cube, importa un profilo Camera Raw (RGBTable), intensità | 1 | `colorLook` | importatore RGBTable (portato dallo script Python) |
| F4 Esposizione automatica e radiale sui soggetti | 1 | — | servizio volti (YuNet su onnxruntime-node) e regola dell'esposizione |
| F5 Occhi | 1 | volti di F4 | nitidezza per occhio, ritocco iride e luce |
| F6 Raddrizza con proposta e griglia | 1 | — | rilevatore di linee e interfaccia di conferma |
| F7 Sviluppa sessione: applica la preimpostazione alla scelta e scrive Elab | 1 | — | coda di render nel processo principale, log, controllo dei bruciati |
| F8 Controllo: foglio prima/dopo, bruciati segnalati | 1 | — | vista a griglia |
| F9 Editor foto: base, look, geometria, con anteprima WebGL2 | 2 | `colorTone`, `colorAdjust` | shader e cursori |
| F10 Maschere: radiale, graduata, pennello, soggetto | 2 | BiRefNet | composizione delle maschere nello shader e nell'export |
| F11 Migliora ritratto: pelle, iride, luce | 2 | F4, F5 | face parsing ONNX, separazione di frequenze |
| F12 Rimozione locale (scotch, piccoli oggetti) | 2 | — | LaMa ONNX su GPU; timbro clone come ripiego |
| F13 Generativo esterno: mani, espansione | 3 | — | client API, conferma, costi, privacy |
| F14 Bianco e nero | 1 | `colorLook` | variante con suffisso `_BN` |
| F15 RAW vero | 3 | — | spike su LibRaw, poi spazio di lavoro lineare |
| F17 Connettore MCP: sessione, provini, scelte, sviluppa, controllo | 1 | modello del connettore di Album Flow | server MCP dell'app |
| F16 Manda all'album | 2 | progetto di Album Flow | importa la cartella Elab nel progetto |

## Vincoli
- Monorepo npm, TypeScript, Electron e React 19 come le altre app. Contratti IPC in `@photo-tools/desktop-contracts`. Test
  raggiungibili dalla Dev Console. Pacchetto Electron con tutti gli import runtime inclusi (regole di `AGENTS.md`).
- Spostare il motore colore in un pacchetto non deve cambiare un solo pixel in Album Flow: i test esistenti devono passare
  identici.
- Modelli ONNX distribuiti con l'app, scaricati da fonti ufficiali con licenza compatibile: YuNet (MIT), BiRefNet (già incluso),
  LaMa (Apache-2.0, da verificare), BiSeNet (da verificare).
- Velocità: una sessione di 60 foto da 40 MP sviluppata in meno di 3 minuti (la prova in Python ci ha messo 2 minuti con 3 processi).

## Lasciato al costruttore
- La forma esatta della ricetta in TypeScript (tipi, validazione, migrazioni di versione).
- Come dividere il render tra worker e processo principale.
- La disposizione dell'interfaccia, da proporre a Gennaro con un bozzetto prima di scriverla.

## Prossimi passi
1. Gennaro approva questo documento.
2. Una scheda per funzione, cominciando da F1–F8 (la fase 1), ognuna con il parere di DeepSeek.
3. Piano di lavoro (`superpowers:writing-plans`) per la fase 1.
4. Solo allora, il codice.
