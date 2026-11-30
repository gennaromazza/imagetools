---
name: impagina-album
description: Impagina un matrimonio nello stile di Gennaro direttamente dentro Album Flow con il connettore AI (strumenti MCP album-flow), oppure, se il connettore non c'è, producendo il progetto .filex-album.json con gli script di tools/album-ai. Usala quando Gennaro dà una cartella di JPG o un lavoro aperto in Album Flow e chiede l'impaginato, l'album o la prova AI; anche per imparare dalle sue correzioni a un album già consegnato.
---

# Impagina album (stile Gennaro)

Due modi, nell'ordine:
1. **Connettore AI** (preferito): gli strumenti MCP `album-flow` (in Claude Code `mcp__album-flow__*`). L'album si
   costruisce in Album Flow, in diretta; Gennaro annulla con Ctrl+Z. Serve Album Flow con «Connetti AI» acceso.
2. **Script** (ripiego, senza connettore): procedura «Senza connettore» in fondo, con `tools/album-ai/`.

Prima di tutto chiama `status`. Se risponde che Album Flow non è aperto, chiedi a Gennaro di aprirlo e di accendere
«Connetti AI»; se non può, usa gli script.

## Regole che non si discutono
- Le cartelle delle foto originali sono **sola lettura**: mai scriverci, rinominare o spostare file.
- Non scrivere versi di canzoni: i testi dell'apertura li sceglie Gennaro.
- Non sostituire un album già lavorato (`build_album` con `replace: true`, `remove_spread`) senza che Gennaro l'abbia
  chiesto: Album Flow fa una copia di sicurezza, ma il lavoro a mano si perde dall'editor.
- I dev server dell'utente (porte 4175, 3003) non si toccano.

## Cosa chiedere (solo se manca)
1. Il lavoro in Album Flow (nome) oppure la cartella dei JPG (es. `E:\2026\MATRIMONI\<matrimonio>\SELEZIONE`) e, se c'è,
   l'elenco delle foto da usare («Copia nomi» di Image Select Pro).
2. Il formato, se il lavoro è nuovo (di solito pagina 40×30, doppia 80×30).
3. Nomi degli sposi e data, se non si ricavano dalla cartella.

## Procedura con il connettore
1. **Lavoro.** `open_project` con il nome. Se non esiste: `create_project` con `pageWidthCm: 40, pageHeightCm: 30,
   fill: false, paddingCm: 0, gapCm: 0.2`, poi `import_photos` sulla cartella (mai le sottocartelle di scarto). In un
   lavoro che esiste già controlla lo stile e, se serve, `set_style { fill: false, marginCm: 0, gapCm: 0.2 }`.
2. **Capitoli.** `set_chapters` nell'ordine: Apertura, Casa sposo, Casa sposa, Chiesa, Esterni, Ristorante (a blocchi:
   prima lo sposo, poi la sposa). Assegna le foto quando hai le schede.
3. **Orologi.** `list_photos`: per fotocamera, prima e ultima foto; cerca le stesse scene da macchine diverse (lo sposo
   con la madre da 5D e da 6D). Uno scarto netto e costante si tiene a mente nell'ordine del racconto (Album Flow ordina
   per ora di scatto): lo sposo non può essere vestito prima di vestirsi. Se lo scarto rompe l'ordine dei fogli, dillo a
   Gennaro.
4. **Schede** (il passo più costoso). `contact_sheet` a blocchi di 25, in ordine; `view_photos` solo per decidere tra foto
   simili; `similar_groups` per i quasi doppioni. Poi `annotate_photos` a blocchi (anche 50 alla volta), 9 campi:
   - `moment`: PSO preparazione sposo, PSA preparazione sposa, USC uscita, CER cerimonia, COP ritratti di coppia,
     RIC ricevimento, DET dettagli, ALT altro;
   - `kind`: D dettaglio, R ritratto, MB mezzo busto, FI figura intera, G gruppo, A ambiente;
   - `expression`: cosa succede e con chi («sposa con il padre», «la suocera consegna il bouquet»);
   - `strength` 1-5, `full` (regge una pagina da sola), `subject` sx/c/dx;
   - `role`: dettaglio, vestizione, ritratto, con-parenti (sposi con genitori, fratelli, testimoni: non si tralasciano),
     parenti (senza sposi), gruppo-posa, spontanea, invitati, bouquet-suocera, ingresso, rito, dettaglio-chiesa,
     chiesa-intera (grandangolo dal fondo), firme, gruppi-altare, uscita-chiesa, rinfresco, coppia, ricevimento (arrivo
     al ristorante), ballo, torta, brindisi, festa;
   - `notes`: `BN` se la foto è già in bianco e nero, `simile a NNNN` per i quasi doppioni, `DOPO:NOME` per le foto fuori
     ordine. I dettagli indossati (sciabola in mano, mani sul cordone) sono vestizione o ritratto, non dettaglio.
   Avvisa Gennaro ogni 2-3 provini a che punto sei.
5. **Piano.** `propose_album`: Album Flow propone l'album con lo Stile di Gennaro (scelta, fogli fissi, pagine).
   Leggila con le regole qui sotto, guarda le foto dubbie, poi `propose_album { apply: true }`. Un `build_album` con
   un piano tuo (`left`/`right`, `full`, `hero`) solo se la proposta non va e lo dici a Gennaro.
6. **Controllo, doppia per doppia.** `describe_spreads` con `details: true` (bianco di ogni pagina e quota di ogni
   foto: chi è grande?), `render_spreads` a blocchi di 8 e `check_album` (segnala le pagine con molto bianco). Cerca:
   fogli fissi mancanti (spuntali uno per uno), parenti più grandi degli sposi, molto bianco, ordine cronologico rotto,
   stessa situazione su due fogli, persone diverse (mamma/papà) mescolate, dettagli in mezzo ai ritratti o alla festa,
   parenti stretti mancanti, piedi tagliati, simili nello stesso spread. Per cambiare disposizione senza cambiare foto:
   `page_layouts` e `set_layout`; per foto o pagine: `set_spread`, `swap_photo`, `move_spread`; poi ricontrolla.
   **Tutto si fa dal connettore**, mai con il mouse o il computer use:
   - `photo`: inquadratura (piedi tagliati, raddrizza), rotazione, bordo, lucchetto, varianti tra le simili;
   - `spread`: foglio intero/diviso/terzi, scambio delle pagine, duplica, finito, lucchetto, Mescola, specchia,
     modelli e preferiti di Gennaro;
   - `text`: nomi e data dell'Apertura (`add`), frasi del Racconto (`phrase`), mai versi di canzoni;
   - `set_style { mono: true }` per il bianco e nero.
   Se manca un comando, dillo a Gennaro.
7. **Consegna.** Dì a Gennaro quante doppie, quante foto per capitolo e cosa hai lasciato fuori e perché. Le correzioni
   le fa lui nell'app.

## Lo stile (da `tools/album-ai/stile-gennaro.json` e dalle sue correzioni)
**Numeri.** 50 doppie di solito, fino a 55 solo con molte foto belle; 4,3-5,2 foto per doppia (media 4,8); circa il 45%
della selezione. Per capitolo: Apertura 1 doppia; Casa sposo 8-9; Casa sposa 14-16 (4,3 foto per doppia, compresa
l'uscita da casa); Chiesa 10-11 (6 per doppia, compresi uscita e rinfresco sul sagrato); Esterni 11-12 (2-3 foto
grandi per foglio); Ristorante 8-9 (7 per doppia: la festa e i balli sono il momento più bello, fogli da 9-12 foto).
Se un capitolo non ha abbastanza foto diverse, le doppie passano a quelli con foto buone avanzate (mai oltre +50%).

**Fogli** (indicazione di Gennaro sul matrimonio di Gaetano e Adelaide, 2026-11-27). Sempre divisi in due pagine
(`left`/`right`): la piega non deve trafiggere le foto. Il foglio intero (`full`) solo se Gennaro lo chiede.
Foto **intere**: Gennaro non ama cambiare il formato delle foto, quindi niente «riempi» se non lo chiede. Poco
bianco: scegli per pagina combinazioni che si incastrano (1 orizzontale; 2 verticali; 1 verticale + 2 orizzontali;
4 orizzontali) e lascia che il connettore scelga la disposizione; con `hero` la protagonista resta la più grande
anche a costo di un po' di bianco. Mai una verticale sola in una pagina né due orizzontali sole. Mai due doppie
leggere di fila. Il bianco non è uguale ovunque: margine 0 di base, e `set_style` su una pagina solo dove serve.

**Chi va grande.** Le celle grandi (pagina intera, protagonista `hero`) vanno prima agli sposi, soprattutto nelle
foto spontanee. Parenti e invitati (anche la mamma che balla) possono essere un po' più grandi, mai giganti. Conta il
**soggetto** della foto: non basta che lo sposo compaia (di spalle, di quinta o sfocato non vale: es. il fratello che
si annoda la cravatta davanti allo sposo di spalle va piccolo). Nella stessa doppia le foto dello sposo o della sposa
da soli non sono mai più piccole di quelle dei parenti. Controllalo doppia per doppia prima di consegnare.

**Racconto.** Una scena finisce dopo 2 minuti senza scatti; per scena al massimo circa 4 foto + 0,7 per minuto di
durata. Due foto quasi uguali mai su pagine diverse: o insieme in un blocco o una sola. Le foto dei soli sposi (Esterni)
sono poche e preziose: si può tenere una seconda variante con un gesto diverso. Il bianco e nero lo decide Gennaro:
restano solo le foto che consegna già in B/N, grandi, su pagine intere.

**Apertura.** Pagina sinistra con il testo (nomi e data; lo scrive o lo sceglie Gennaro), a destra una foto
orizzontale forte presa dalla fine della giornata. Testi solo nella prima doppia.

**Fogli fissi** (ricette di `tools/album-ai/ricette_ruoli.py`):
- *Casa sposo e casa sposa*: una pagina con i dettagli e di fronte una foto più stretta e grande di lui/lei mentre si
  prepara (non ancora vestito). Nel resto del capitolo niente dettagli tra i ritratti; i gruppetti in posa insieme.
- *Chiesa*: dettagli di tipi diversi a sinistra + grandangolo dal fondo a destra, subito dopo l'ingresso e la consegna
  della sposa; un foglio ricco con invitati e parenti nei banchi e gli sposi seduti (fino a 11 foto); firme a
  sinistra e gruppi all'altare a destra; gli sposi all'altare e l'uscita lungo la navata; l'uscita fuori (davanti e
  dietro); il gruppone grande accanto al rinfresco. Nel rito niente dettagli di mani e piedi: solo persone, in ordine.
- *Esterni*: i dettagli (bouquet, mani, paesaggi) restano nel racconto, tra le foto della coppia.
- *Ristorante*: a sinistra i dettagli della sala, a destra l'arrivo degli sposi (e il brindisi di benvenuto); i paesaggi
  degli esterni stanno qui; poi la festa senza dettagli; torta: un foglio con i soli sposi (taglio, brindisi, fontane) e
  un foglio con testimoni, genitori e regali.

**Correzioni di Gennaro su una festa** (18° compleanno, 2026-11-26): una sola pagina di dettagli della sala, ricca, e di
fronte l'ingresso della festeggiata; l'ingresso in sala nello stesso foglio dei primi balli; niente foto di soli
invitati o bambini senza la festeggiata; priorità ai balli più belli; del brindisi lo scatto con i sorrisi più belli.
Prima di consegnare: ogni foto parla della festeggiata (o degli sposi) o della famiglia?

## Imparare dalle correzioni di Gennaro
Quando ha sistemato l'album: `describe_spreads` e `list_photos` sul suo album finito, confronta con il tuo piano
(doppie e foto per capitolo, fogli interi, foto aggiunte o tolte, doppia per doppia). Trasforma le differenze
**ricorrenti** in regole di questa skill (sezione «Lo stile») o in `stile-gennaro.json`; una preferenza vista in un solo
album va annotata, non imposta. Il confronto a script resta: `python leggi_album_app.py` e `confronta.py` in
`tools/album-ai/` (vedi `LEGGIMI.md`).

## Senza connettore (script)
Strumento: `tools/album-ai/` (leggi `tools/album-ai/LEGGIMI.md`). Comandi da `tools/album-ai/`; dati del cliente in
`tools/album-ai/lavori/<lavoro>/` (esclusa da Git).
1. Lavoro `<sposo>-<sposa>-AAAA-MM-GG` ed elenco in `lavori/<lavoro>/elenco.txt` (con Write: niente heredoc con backslash).
2. Provini: `python crea_provini.py --cartella "<cartella>" --elenco lavori/<lavoro>/elenco.txt --uscita lavori/<lavoro>/provini --titolo "<Sposi> — impaginazione"`.
3. Orologi come sopra; correzione con `--correggi "Modello EXIF=+HH:MM:SS"` o `--correggi "DSCF9001..DSCF9548=-1d"`.
4. Schede: `ALBUM_DATI=<lavoro> python prepara_schede.py`, poi riscrivi `schede_parti/pNNN-MMM.txt` guardando
   `vista/vNNN.jpg` (stessi 9 campi, separati da `|`, nessun «?»).
5. Frasi: `lavori/<lavoro>/frasi.json` come `frasi-esempio.json` (citazione vuota).
6. `python impagina.py <lavoro>`: deve finire con «Violazioni: nessuna» e «OK: …».
7. Controllo a vista su `lavori/<lavoro>/panoramiche/<lavoro>_1.jpg` e `_2.jpg`; correggi le schede e rilancia.
8. Consegna: anteprima `anteprima-album-ai` (pagina `/<lavoro>/anteprime-stile/album.html`) e percorso completo del
   `.filex-album.json` da aprire con Home → «Apri progetto…». Il disco delle foto deve essere collegato.
