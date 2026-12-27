/**
 * «Novità»: dopo un aggiornamento Album Flow mostra cosa è cambiato, indicando dove trovare ogni funzione nuova.
 * Ogni release di Album Flow deve aggiungere qui la sua voce (lo controlla `npm run test:album-flow-system`).
 */

export interface WhatsNewItem {
  title: string;
  text: string;
  /** Nomi esatti dei pulsanti, caselle o scorciatoie dove si trova la funzione: compaiono come etichette. */
  where?: readonly string[];
}

export interface WhatsNewRelease {
  version: string;
  /** Giorno della release, AAAA-MM-GG. */
  date: string;
  headline: string;
  items: readonly WhatsNewItem[];
}

/** Dal più recente al più vecchio. */
export const WHATS_NEW: readonly WhatsNewRelease[] = [
  {
    version: "0.2.65",
    date: "2026-12-27",
    headline: "Gesti più sicuri: niente più spostamenti per sbaglio",
    items: [
      {
        title: "Il mouse sposta solo quando vuoi tu",
        text: "Il tasto destro apre il menu senza muovere la foto, e un clic su un separatore non lo sposta più: parte solo se lo trascini, e non fa il saltino se lo prendi fuori centro. Con una foto selezionata il separatore si prende da entrambi i lati.",
        where: ["Tasto destro", "Separatore"],
      },
      {
        title: "Le frecce non rovinano la pagina libera",
        text: "Su una pagina libera le frecce spostano la foto scelta e non rimescolano più il layout fatto a mano. In ritaglio muovono l'inquadratura (di più con Maiusc) invece di cambiare spread.",
        where: ["Frecce", "Maiusc + frecce"],
      },
      {
        title: "Selezione di più foto più chiara",
        text: "Canc toglie tutte le foto scelte, non solo la prima. Togliendo una foto dalla selezione resta selezionata quella giusta, e copiando con Ctrl + trascina resta selezionata solo la copia.",
        where: ["Canc", "Ctrl + clic", "Ctrl + trascina"],
      },
      {
        title: "Esc annulla il trascinamento",
        text: "Se stai spostando una foto, un gruppo o un rettangolo di selezione e cambi idea, Esc rimette tutto com'era. Un clic su una pagina vuota o sul margine la rende la pagina attiva.",
        where: ["Esc"],
      },
    ],
  },
  {
    version: "0.2.64",
    date: "2026-12-12",
    headline: "Collega la tua AI e fai impaginare l'album",
    items: [
      {
        title: "Connetti la tua intelligenza artificiale",
        text: "Collega Claude (o un altro assistente che parla MCP) ad Album Flow: guarda le foto, le descrive e impagina l'album con i tuoi layout, margini e cornici, senza muovere il mouse. Funziona solo sul tuo PC, resta spento finché non lo accendi e ogni sua modifica si annulla con Ctrl+Z.",
        where: ["Connetti AI", "AI"],
      },
      {
        title: "Il tuo stile",
        text: "Scegli o importa lo Stile del fotografo: fogli fissi, regole sulle pagine e gusto per i momenti. L'AI lo rilegge a ogni sessione e Album Flow controlla l'album sulle tue regole prima della consegna.",
        where: ["Connetti AI", "Il tuo stile"],
      },
      {
        title: "Proposta dell'album dal racconto",
        text: "L'AI scrive una scheda per ogni foto e propone le pagine seguendo scene, capitoli e ritmo. La proposta si applica solo quando dai il via e puoi correggerla come un album normale.",
        where: ["Connetti AI"],
      },
    ],
  },
  {
    version: "0.2.63",
    date: "2026-12-03",
    headline: "Colore più preciso e cursori più fluidi",
    items: [
      {
        title: "Cursori che seguono il dito",
        text: "Nella finestra «Colore» la foto si aggiorna mentre trascini qualunque cursore, curva compresa, a ogni fotogramma; quando ti fermi arriva da sola la versione in piena qualità. Prima l'immagine arrivava con un attimo di ritardo.",
        where: ["Colore"],
      },
      {
        title: "Colori che non cambiano tinta",
        text: "Mixer colori, Vividezza e il mixer del bianco e nero ora lavorano in uno spazio colore percettivo: saturando un blu non diventa viola, schiarendo un arancio non si sbianca, e un colore spinto oltre il possibile perde saturazione invece di cambiare tinta.",
        where: ["Mixer colori", "Vividezza", "Mixer bianco e nero"],
      },
      {
        title: "Niente bande nei cieli",
        text: "Look e correzioni si applicano con un'interpolazione più fedele sui grigi e con un dithering leggerissimo: i cieli e le sfumature restano morbidi anche con curve e look forti, a schermo e nell'esportazione.",
        where: ["Curva", "Look"],
      },
    ],
  },
  {
    version: "0.2.62",
    date: "2026-12-03",
    headline: "La finestra «Colore»: un editor stile Lightroom dentro l'album",
    items: [
      {
        title: "Il colore della foto in una finestra tutta sua",
        text: "Selezioni una foto dello spread e premi «Colore» nella colonna di sinistra: la foto si apre in grande con i pannelli accanto. Le frecce ← → passano alla foto successiva o precedente dell'album, anche nello spread vicino; «Prima» (o il tasto \\) mostra la foto com'è nel file. Il pulsante del colore sulla barra della foto non c'è più.",
        where: ["Colore", "Prima", "Fatto"],
      },
      {
        title: "Istogramma, luci bruciate e contagocce",
        text: "In alto l'istogramma della foto finita con la percentuale di ombre chiuse e luci bruciate; il tasto J o i triangoli le colorano sulla foto (rosso e blu). «Contagocce» (tasto W): clicchi un grigio o un bianco e Temperatura e Tinta si regolano da sole.",
        where: ["Ombre chiuse", "Luci bruciate", "Contagocce"],
      },
      {
        title: "Base completa, curva e bianco e nero",
        text: "Nel pannello Base ci sono Luci, Ombre, Bianchi, Neri e Vividezza. Il pannello «Curva» ha la curva RGB e quelle di Rosso, Verde e Blu: clic per un punto, doppio clic per toglierlo. «Bianco e nero» trasforma la foto e il «Mixer bianco e nero» decide quanto è chiaro ogni colore; il Color grading lo vira.",
        where: ["Bianchi", "Neri", "Vividezza", "Curva", "Bianco e nero"],
      },
      {
        title: "Color grading e Mixer colori",
        text: "Il Color grading colora Ombre, Mezzitoni e Luci senza cambiare la luminosità; il Mixer colori cambia tonalità, saturazione e luminanza di otto colori.",
        where: ["Color grading", "Mixer colori"],
      },
      {
        title: "Copia e incolla il colore, anche su capitolo e album",
        text: "Nel pannello «Copia e applica» scegli le parti (Look, Base, Curva, Mixer colori e bianco e nero, Color grading). «Copia impostazioni» (Ctrl/⌘+Maiusc+C) e «Incolla» (Ctrl/⌘+Maiusc+V) funzionano nella finestra e sulle foto selezionate dello spread o della libreria; i pulsanti mettono il colore su una pagina, «Tutto lo spread», «Tutto il capitolo», «Tutto l'album» o le foto selezionate in libreria.",
        where: ["Copia e applica", "Copia impostazioni", "Incolla", "Tutto il capitolo", "Tutto l'album"],
      },
    ],
  },
  {
    version: "0.2.61",
    date: "2026-12-03",
    headline: "I tuoi look colore da LUT .cube, con l'intensità regolabile",
    items: [
      {
        title: "Carica i tuoi look come file .cube",
        text: "Nel «Ritocco colore» della foto c'è la sezione «Look (LUT 3D)». Con «Carica .cube…» aggiungi un look, per esempio il tuo preset di Camera Raw convertito in LUT: resta fra i tuoi look per tutti gli album.",
        where: ["Ritocco colore", "Carica .cube…"],
      },
      {
        title: "Scegli il look e regola l'intensità",
        text: "Dall'elenco scegli il look della foto; il cursore «Intensità» lo mescola alla foto, da 0 (foto com'è) a 100 (look pieno). I cursori di luminosità, contrasto e gli altri lavorano sopra il look. Si vede a schermo e nell'esportazione degli spread.",
        where: ["Nessun look", "Intensità"],
      },
      {
        title: "Lo stesso look su tutto lo spread",
        text: "«Applica a tutto lo spread» mette il look, con la stessa intensità, a tutte le foto dello spread. Il look viaggia nel file dell'album, quindi si vede uguale anche sull'altro PC. Con un look attivo «Salva sul file» resta disattivato: il file originale non viene toccato.",
        where: ["Applica a tutto lo spread", "Togli dai miei look"],
      },
    ],
  },
  {
    version: "0.2.60",
    date: "2026-12-01",
    headline: "La data dell'evento dalle foto e il correttore ortografico italiano",
    items: [
      {
        title: "Scegli la data dell'evento fra i giorni delle foto",
        text: "Nella scheda Testo c'è il riquadro «Data dell'evento». Album Flow guarda le date di scatto, il nome della cartella e le date dei file: se trova più giorni (un'anteprima, la prova trucco, una fotocamera con l'orologio sbagliato) te li mostra con qualche foto d'esempio e scegli tu quello giusto.",
        where: ["Data dell'evento", "Scegli la data", "Cambia"],
      },
      {
        title: "I template con data la scrivono da soli",
        text: "Inserendo un template con data, come «Nomi e data», il testo riceve la data dell'evento nel formato del template: «5 giugno 2026», «05.06.2026», «Primavera 2026».",
        where: ["Nomi e data"],
      },
      {
        title: "Ti avvisa se un testo ha una data diversa",
        text: "Se in un testo dell'album c'è una data che non coincide con quella dell'evento, il riquadro la segnala: «Correggi» la riscrive nello stesso formato, «Mostra» ti porta allo spread, «Va bene così» toglie l'avviso. L'avviso compare anche nel controllo prima dell'export, senza bloccarlo.",
        where: ["Correggi", "Mostra", "Va bene così"],
      },
      {
        title: "Correttore ortografico italiano",
        text: "Mentre scrivi un testo le parole sbagliate si sottolineano in rosso. Con il tasto destro scegli la correzione o aggiungi la parola al dizionario, utile per i nomi degli sposi e dei luoghi.",
        where: ["Tasto destro sulla parola", "Aggiungi al dizionario"],
      },
    ],
  },
  {
    version: "0.2.59",
    date: "2026-12-01",
    headline: "Le maniglie del ritaglio cambiano il formato, la pagina resta automatica",
    items: [
      {
        title: "Cambi il formato e le altre foto si adattano",
        text: "Fai doppio clic su una foto e trascina le maniglie: il riquadro che disegni diventa il nuovo formato della foto e le altre foto della pagina si sistemano da sole, come quando scegli una forma dal menu. La pagina non passa più alla disposizione libera, quindi non devi riallineare niente a mano.",
        where: ["Doppio clic sulla foto", "Ritaglia e sposta nello slot"],
      },
      {
        title: "Con «Riempi» si adatta la foto giusta",
        text: "Trascinando il lato alto o basso cambia l'altezza e si adatta la foto sopra o sotto; trascinando un lato cambia la larghezza e si adatta la foto accanto. Sulle pagine già libere tutto resta come prima.",
        where: ["Riempi lo spazio"],
      },
    ],
  },
  {
    version: "0.2.58",
    date: "2026-11-30",
    headline: "Due PC senza ricollegare, e più veloce in rete",
    items: [
      {
        title: "Le foto si ritrovano da sole sull'altro PC",
        text: "Se il disco condiviso ha un nome diverso sui due PC (per esempio E: su uno e Z: sull'altro), Album Flow lo capisce da solo quando apri l'album e ricollega le foto senza chiederti nulla. Se una volta lo fai a mano con «Ricollega», se lo ricorda per tutti gli album. E l'album resta «Salvato sul file»: ritrovare le foto non è una modifica.",
        where: ["Apri progetto…", "Ricollega", "Salva sul file"],
      },
      {
        title: "Album più veloce da un disco di rete",
        text: "Ogni foto si legge dalla rete una volta sola: il PC ne tiene una copia leggera e da lì prepara miniature e anteprime. La prima apertura è già più rapida, dalla seconda le immagini arrivano subito.",
      },
      {
        title: "Niente più foto «non trovate» per un intoppo della rete",
        text: "Una foto viene segnalata come mancante solo se manca davvero, dopo un secondo controllo. Se ricolleghi l'unità di rete, tornando nella finestra di Album Flow l'avviso si aggiorna da solo.",
        where: ["Ricollega"],
      },
    ],
  },
  {
    version: "0.2.57",
    date: "2026-11-27",
    headline: "Lo stesso album su due PC",
    items: [
      {
        title: "Salva l'album sul file, anche sul disco condiviso",
        text: "Apri l'album da un file .filex-album.json (per esempio sul disco condiviso dello studio) e da lì resta collegato a quel file. Con «Salva sul file» in alto, accanto a «Esporta», lo aggiorni; il pallino ti dice se è tutto salvato (verde) o se ci sono modifiche non ancora nel file (giallo). La prima volta, se l'album non è collegato, scegli tu la cartella. Le foto non entrano nel file: sui due PC il disco delle foto deve avere la stessa lettera (per esempio E:).",
        where: ["Salva sul file", "Ctrl/⌘+S", "Apri progetto…"],
      },
      {
        title: "Nessuna modifica persa tra un PC e l'altro",
        text: "Se esci dall'album con modifiche non salvate sul file, Album Flow te lo chiede. Se apri un album che l'altro PC ha salvato nel frattempo, ti avvisa e ti fa scegliere se caricarlo; e non sovrascrive mai il file se l'altro PC l'ha cambiato, senza chiedertelo. Chiudendo il programma salva da solo sul file, ma solo se nessun altro l'ha toccato.",
        where: ["Album", "Home"],
      },
      {
        title: "Barra in alto più compatta nelle finestre strette",
        text: "Sotto i 1400 pixel di larghezza Drive, Provino, Carosello, Auto Build e Salva sul file mostrano solo l'icona: il nome compare passandoci sopra con il mouse, e nessun pulsante esce più dalla finestra.",
      },
    ],
  },
  {
    version: "0.2.56",
    date: "2026-11-18",
    headline: "Salvataggio sul file più sicuro",
    items: [
      {
        title: "Salva sul file solo dove i colori restano fedeli",
        text: "Il salvataggio della correzione sul JPG ora si ferma, con un messaggio chiaro, per le foto CMYK, in scala di grigi o con un profilo colore diverso da sRGB (come Adobe RGB): su queste i colori scritti nel file non coinciderebbero con quelli che vedi. Per queste foto usa «Modifica nell'editor». In questi casi il file non viene toccato e non resta nessuna copia.",
        where: ["Ritocco colore › «Salva sul file…»"],
      },
    ],
  },
  {
    version: "0.2.55",
    date: "2026-11-18",
    headline: "Ritocco colore e abbinamento ai colori dello spread",
    items: [
      {
        title: "Ritocco colore sulla foto",
        text: "Regola luminosità, contrasto, saturazione, temperatura e tinta di una foto direttamente in Album Flow. La correzione si vede nell'album e nell'esportazione e non tocca il file: con «Reimposta» la foto torna com'era.",
        where: ["Foto selezionata › «⋯» › «Ritocco colore»"],
      },
      {
        title: "Abbina i colori alle altre foto dello spread",
        text: "«Adatta questa foto» avvicina i colori di una foto alle altre dello spread; «Uniforma lo spread» le avvicina tutte tra loro. Il risultato è una correzione leggera che puoi ritoccare con i cursori o annullare.",
        where: ["Ritocco colore › «Adatta questa foto»", "Ritocco colore › «Uniforma lo spread»"],
      },
      {
        title: "Salva la correzione sul file originale",
        text: "Quando sei soddisfatto puoi scrivere la correzione sul JPG originale, così la trovi uguale anche in una galleria online o in stampa. Chiede conferma prima di sovrascrivere, conserva una copia dell'originale e «Ripristina l'originale» la rimette com'era. Per ritocchi più profondi resta «Modifica nell'editor» (Photoshop).",
        where: ["Ritocco colore › «Salva sul file…»", "Ritocco colore › «Ripristina l'originale»"],
      },
    ],
  },
  {
    version: "0.2.54",
    date: "2026-11-18",
    headline: "Calamite più decise e testi che continuano sotto",
    items: [
      {
        title: "La calamita si sente di più",
        text: "Spostando una foto nella pagina libera, i bordi e il centro si agganciano da più lontano, e una foto accanto o sotto un'altra si ferma proprio alla distanza «spazio tra le foto» della pagina. Le linee guida sono più spesse, così vedi subito quando sei allineato. Tieni premuto Alt per muovere senza calamita.",
        where: ["Pagina libera › trascina una foto vicino alle altre", "Barra in basso › «Calamite»"],
      },
      {
        title: "Aggiungi sotto: un altro paragrafo senza ricominciare",
        text: "Con un testo selezionato puoi aggiungere sotto un altro paragrafo, un occhiello, una riga piccola, un titolo o una didascalia. Il nuovo testo ha la stessa larghezza e lo stesso colore, resta agganciato al blocco e, se in fondo alla pagina non c'è posto, il blocco sale da solo.",
        where: ["Personalizza › Testo › «Aggiungi sotto»"],
      },
    ],
  },
  {
    version: "0.2.53",
    date: "2026-11-17",
    headline: "Pagina libera più chiara, selezione ad area e lente nell'anteprima",
    items: [
      {
        title: "I comandi della pagina libera stanno fuori dal foglio",
        text: "Ritaglio, «Scegli più foto», «Selezione ad area», «Scegli tutte le foto» e «Torna al layout automatico» sono icone nella barra in basso: non coprono più il foglio, il testo si legge passando il mouse e restano al loro posto (spenti) quando non servono. Non serve più ricordare le scorciatoie da tastiera.",
        where: ["Barra in basso › icone «Ritaglia la foto scelta», «Scegli più foto», «Selezione ad area», «Scegli tutte le foto», «Torna al layout automatico»"],
      },
      {
        title: "Selezione ad area sopra le foto",
        text: "Con «Selezione ad area» acceso trascini un rettangolo anche sopra le foto, per sceglierne molte in una volta e poi spostarle, allinearle o ridimensionarle insieme.",
        where: ["Barra in basso › «Selezione ad area»"],
      },
      {
        title: "Stessa distanza tra le foto",
        text: "Spostando una foto o un gruppo, la calamita aggancia anche lo spazio uguale a quello tra due altre foto, e le quote in centimetri diventano verdi con il segno «=» quando le distanze coincidono.",
        where: ["Pagina libera › trascina una foto vicino alle altre"],
      },
      {
        title: "Il rilascio ti dice cosa farà e si annulla",
        text: "Mentre trascini una foto sul foglio, accanto al riquadro compare la frase che spiega cosa succede («Scambia le due foto», «Nuova colonna a sinistra»…). Dopo il rilascio un avviso conferma l'azione con il pulsante «Annulla».",
        where: ["Trascinamento sullo spread › frase accanto al riquadro e avviso con «Annulla»"],
      },
      {
        title: "Strisce laterali sempre in una colonna",
        text: "Le strisce di comandi ai lati del foglio restano ordinate in una sola colonna e si adattano da sole alle finestre piccole. Il pulsante per scambiare le pagine sta sotto quello del collegamento.",
        where: ["Strisce ai lati del foglio"],
      },
      {
        title: "Lente nell'anteprima per il cliente",
        text: "Nell'anteprima a schermo intero la lente in alto accende le zone sulle foto: un clic apre la foto in grande, con zoom, rotella, trascinamento e frecce per passare alla successiva. Esc chiude prima la foto e poi l'anteprima.",
        where: ["Anteprima cliente › lente «Ingrandisci le foto»"],
      },
    ],
  },
  {
    version: "0.2.52",
    date: "2026-11-10",
    headline: "Foto simili sempre sotto gli occhi",
    items: [
      {
        title: "Le foto simili si vedono tutte",
        text: "Di base la libreria mostra tutte le foto di ogni gruppo di simili, così non scegli per errore quella sbagliata. Chi preferisce le pile chiuse può spegnere «Mostra tutte le foto di ogni gruppo» nei filtri; il pulsante «×3» sulla miniatura apre e chiude il singolo gruppo.",
        where: ["Libreria › Filtri › «Mostra tutte le foto di ogni gruppo (pile aperte)»"],
      },
      {
        title: "Pulsante «Simili» per accendere e spegnere i gruppi",
        text: "Nella barra della libreria il nuovo pulsante attiva o disattiva in un clic il raggruppamento delle foto simili e dei momenti.",
        where: ["Libreria › pulsante «Simili»"],
      },
      {
        title: "Backspace nella vista grande apre il gruppo",
        text: "Guardando una foto in grande con le pile chiuse, Backspace aggiunge all'elenco tutte le altre foto simili di quel gruppo, restando sulla foto in cui eri. Un secondo Backspace le nasconde.",
        where: ["Vista grande (Spazio) › tasto Backspace"],
      },
    ],
  },
  {
    version: "0.2.51",
    date: "2026-11-06",
    headline: "Lightroom vede segno, colore ed etichette",
    items: [
      {
        title: "Segno e colore nei file, come in Lightroom",
        text: "Dal tasto destro su una o più foto puoi segnarle come selezionate o scartate e dare un colore. Vengono scritti nel file XMP accanto alla foto insieme alle stelle, e Lightroom li legge come stato e come etichetta colore. Le etichette personalizzate arrivano in Lightroom come parole chiave.",
        where: ["Libreria › tasto destro › «Segno»", "Libreria › tasto destro › «Colore»"],
      },
      {
        title: "Scrivi e rileggi da Lightroom",
        text: "Per far vedere a Lightroom ciò che c'è già nell'album usa «Scrivi nei file per Lightroom». Dopo aver lavorato in Lightroom, «Rileggi da Lightroom» riporta nell'album stelle, segno e colore cambiati. In Lightroom: Metadati › Leggi metadati dal file.",
        where: ["Libreria › filtro › «Lightroom» › «Scrivi nei file per Lightroom»", "Libreria › filtro › «Lightroom» › «Rileggi da Lightroom»"],
      },
    ],
  },
  {
    version: "0.2.50",
    date: "2026-11-03",
    headline: "Caroselli: impagini tu le foto, i modelli arrivano dopo",
    items: [
      {
        title: "Impaginazione manuale dei caroselli",
        text: "Quando crei un carosello puoi scegliere «Impaginazione manuale»: le slide partono vuote e le foto di ogni slide le metti tu, nell'ordine che preferisci (le trovi in ordine di scatto). Si dispongono da sole in ordine, con le foto intere, e puoi spostarle a mano.",
        where: ["Carosello › Nuovo › «Impaginazione manuale»", "Scheda «Foto» della slide", "«Ordina le foto»", "Pulsante «Vuota» sotto l'anteprima"],
      },
      {
        title: "Modelli in base a quante foto hai messo",
        text: "Dopo aver messo le foto in una slide, nella scheda «Modello» compaiono i modelli adatti a quel numero di foto: prima quelli del tuo stile, poi gli altri. Il modello usa le tue foto così come sono, senza aggiungerne altre né cambiarne l'ordine. Da «Foto» torni alla disposizione libera.",
        where: ["Scheda «Modello» › «Modelli per N foto»", "Scheda «Foto» › «Libera»"],
      },
    ],
  },
  {
    version: "0.2.49",
    date: "2026-11-03",
    headline: "Caroselli con foto intere e stile Minimal, tasto «Per i social» corretto",
    items: [
      {
        title: "Non ritagliare le foto nei caroselli",
        text: "Un interruttore fa sì che ogni foto si veda intera dentro il suo spazio, con il fondo della slide attorno, in qualunque stile e modello: niente ritagli e niente forme tonde o ad arco. Le inquadrature che scegli a mano restano e i panorami non cambiano.",
        where: ["Carosello › Stile › «Non ritagliare le foto»", "Nuovo carosello › «Foto intere»"],
      },
      {
        title: "Stile «Minimal»",
        text: "Un quinto stile per chi vuole solo le foto: fondo chiaro, foto sempre intere, nessun testo, nessuna forma, nessuna slide di vendita. Ci sono modelli con una, due, tre e quattro foto.",
        where: ["Carosello › Stile › «Minimal»"],
      },
      {
        title: "«Per i social» dallo spread",
        text: "Il tasto I segna la foto che hai selezionato sullo spread, non una foto rimasta selezionata in libreria. Con più foto scelte insieme la segnalazione si mette a tutte o si toglie a tutte.",
        where: ["Tasto I", "Tasto destro sulla foto › «Segna «Per i social»»"],
      },
    ],
  },
  {
    version: "0.2.48",
    date: "2026-11-03",
    headline: "Usa più foto simili, barre della foto più pulite",
    items: [
      {
        title: "Usa anche le altre foto simili",
        text: "Dalla striscia delle foto simili puoi tenere più foto dello stesso gruppo, non solo sceglierne una: il «+» su una miniatura la aggiunge allo spread accanto alla foto di partenza, «Usa tutte» le aggiunge tutte. Un clic sulla miniatura continua a sostituire la foto attuale. Ctrl/⌘ + Z annulla.",
        where: ["Segnalino «N simili» sulla foto", "«+» su una miniatura", "«Usa tutte»"],
      },
      {
        title: "Barre della foto più pulite",
        text: "Le barre «ritaglia» e «⋯» sulla foto selezionata hanno ora uno sfondo pieno e un'ombra leggera: non lasciano più capsule scure sovrapposte nei punti dove la barra era stata prima.",
        where: ["Barra sulla foto selezionata"],
      },
    ],
  },
  {
    version: "0.2.47",
    date: "2026-11-03",
    headline: "Centro pagina con la calamita, copie solo volute, foto simili sempre visibili",
    items: [
      {
        title: "Centra con la calamita",
        text: "Spostando una foto o un gruppo nelle pagine libere, il centro della pagina (e quello dello spread, con la piega) attira il centro della foto o del gruppo, anche se non ci sono altre foto con cui allinearsi. Alt = senza aggancio.",
        where: ["Calamite", "Trascina una foto o un gruppo"],
      },
      {
        title: "Copie solo quando le vuoi",
        text: "Ctrl/⌘ + trascinamento copia la foto solo se trascini davvero (non con un clic appena tremato) e mai sopra l'originale. Ctrl/⌘ + clic aggiunge o toglie una foto dalla selezione multipla, come Maiusc + clic.",
        where: ["Ctrl/⌘ + trascina una foto", "Ctrl/⌘ + clic"],
      },
      {
        title: "Le foto simili restano dentro il foglio",
        text: "La striscia con le varianti, aperta dal segnalino «N simili», sta sotto la foto o, se la foto arriva fino al bordo dello spread, dentro la foto in basso: non viene più tagliata.",
        where: ["Segnalino «N simili» sulla foto"],
      },
    ],
  },
  {
    version: "0.2.46",
    date: "2026-11-02",
    headline: "Più foto insieme nelle pagine libere, e le foto simili si scelgono guardandole",
    items: [
      {
        title: "Scegli più foto con un rettangolo",
        text: "In una pagina libera trascina sullo sfondo: le foto sfiorate dal rettangolo si scelgono insieme (con Maiusc le aggiungi a quelle già scelte, con Ctrl/⌘ + A le scegli tutte). Esc toglie la selezione.",
        where: ["Layout → Sposta le foto liberamente", "Trascina sullo sfondo della pagina", "Ctrl/⌘ + A"],
      },
      {
        title: "Sposta e ridimensiona il gruppo",
        text: "Trascinando una foto della selezione si muove tutto il gruppo, con la calamita sul riquadro che lo contiene (Alt = senza aggancio). Le quattro maniglie sugli angoli ingrandiscono o riducono tutte le foto insieme, senza deformarle. Le frecce spostano di 1 mm, con Maiusc di 10 mm.",
        where: ["Maniglie d'angolo del gruppo", "Frecce · Maiusc + frecce"],
      },
      {
        title: "Allinea e distribuisci",
        text: "Con due o più foto scelte compare la barra «N foto»: allinea a sinistra, al centro, a destra, in alto, al centro in verticale, in basso, e distribuisci con lo stesso spazio tra le foto (da tre foto in su).",
        where: ["Barra «N foto» sopra lo spread"],
      },
      {
        title: "Distanze e copie",
        text: "Mentre sposti una foto vedi la distanza in cm dalle foto vicine. Con Ctrl/⌘ + trascinamento copi la foto o il gruppo: l'originale resta, la copia nasce dove lasci, con lo stesso ritaglio e bordo. Una pagina piena (12 foto) o con il layout bloccato non riceve copie.",
        where: ["Ctrl/⌘ + trascina una foto"],
      },
      {
        title: "Foto simili: guardale e scegli",
        text: "Ogni foto che ha varianti simili mostra «N simili»: un clic apre le miniature accanto alla foto, passando il mouse la foto sullo spread cambia solo per prova e il clic la sceglie. Esc chiude le miniature; A e Maiusc+A scorrono le varianti come prima.",
        where: ["Segnalino «N simili» sulla foto"],
      },
    ],
  },
  {
    version: "0.2.45",
    date: "2026-10-29",
    headline: "Impaginare a mano non schiaccia più le foto, e il lucchetto vale davvero",
    items: [
      {
        title: "Nessuna foto schiacciata a pochi millimetri",
        text: "Quando riempi una pagina trascinando foto sul bordo o tra due foto, o ne scambi due, nessuna foto scende sotto 15 mm di lato. Se un rilascio la ridurrebbe troppo, Album Flow ridispone le foto della pagina e te lo dice (puoi annullare). Prima una foto poteva restare di pochi millimetri o sparire in stampa.",
        where: ["Trascina una foto sullo spread", "Scambia due foto"],
      },
      {
        title: "Margine e spazio si fermano dove le foto restano visibili",
        text: "Il margine e lo spazio tra le foto hanno un massimo che dipende dalla pagina e da quante foto contiene: oltre, le foto diventerebbero troppo piccole e il valore si ferma lì, con un messaggio. Diminuire funziona sempre.",
        where: ["Spazio tra le foto", "Margine attorno alle foto"],
      },
      {
        title: "Il lucchetto protegge davvero la pagina",
        text: "Con il layout bloccato «Togli dallo spread» (Canc) non toglie più foto dalla pagina: puoi sostituirle o scambiarle, e per toglierle sblocchi il layout. Quando sblocchi, le foto in «foto intera» si riallineano da sole (non negli spread segnati come finiti).",
        where: ["Layout della pagina", "Proteggi il layout", "Togli dallo spread (Canc)"],
      },
      {
        title: "Una foto bloccata non si ruota di nascosto",
        text: "La rotazione vale per il file, quindi cambiava anche gli altri spread dove la foto era bloccata. Ora, se la foto è bloccata in un qualunque spread, non si ruota e il messaggio dice dove; le altre foto selezionate si ruotano.",
        where: ["Ruota la foto di 90° a sinistra", "Ruota a destra (90°)"],
      },
      {
        title: "Avviso prima di esportare",
        text: "Il controllo prima dell'export segnala le foto che misurano meno di 15 mm sul lato corto: prima una foto minuscola non veniva vista, perché ha moltissimi dpi.",
        where: ["Esporta"],
      },
    ],
  },
  {
    version: "0.2.44",
    date: "2026-10-27",
    headline: "«Riscegli le foto» usa sempre le foto segnate, e se non bastano si riducono le slide",
    items: [
      {
        title: "«Riscegli le foto» solo sulle foto segnate",
        text: "Con «Riscegli le foto» il carosello pesca sempre e soltanto tra le foto segnate «Per i social» di adesso, anche se prima avevi scelto un elenco diverso con «Scegli le foto…». Una foto aggiunta a mano e non segnata non rientra. Se nessuna foto è segnata, usa le foto del carosello.",
        where: ["Riscegli le foto", "Tutto il carosello", "Slide N"],
      },
      {
        title: "Poche foto: si riducono le slide, non si ripetono le foto",
        text: "Se le foto segnate non bastano per tutte le slide, «Riscegli le foto» riduce il numero di slide al più alto che permette di non ripetere nessuna foto, e te lo dice (puoi annullare). Con foto in abbondanza il numero di slide resta com'è. Una slide con disposizione libera resta com'è solo se le sue foto sono tra quelle scelte.",
        where: ["Riscegli le foto", "Tutto il carosello", "Numero di slide"],
      },
    ],
  },
  {
    version: "0.2.43",
    date: "2026-10-27",
    headline: "Caroselli: le foto non segnate non rientrano più, e «Riscegli le foto» di una slide non ripete foto già usate",
    items: [
      {
        title: "Foto non segnate nei caroselli già fatti",
        text: "Un carosello creato prima poteva avere slide con foto non segnate «Per i social», e quelle restavano tra le foto del carosello e venivano riscelte ogni volta. Ora le foto del carosello sono solo quelle dell'elenco (le segnate, o quelle che scegli tu) e, se una slide mostra foto fuori elenco, in alto compare un avviso: «Sostituiscile» le cambia con foto dell'elenco senza toccare le altre slide, «Tienile» le aggiunge all'elenco. Una foto che scegli a mano da «Scegli la foto» entra nell'elenco da sola.",
        where: ["Foto del carosello", "Sostituiscile", "Tienile", "Scegli le foto…"],
      },
      {
        title: "«Riscegli le foto» di una slide: niente foto già usate",
        text: "Con «Slide N» selezionato, «Riscegli le foto» non mette mai foto già presenti in altre slide e propone sempre foto nuove. Se le foto libere non bastano per il modello (o hanno la forma sbagliata) la slide passa a un altro modello dello stesso stile con tante foto quante ce ne sono, e te lo dice. Se non ce n'è nessuna libera non cambia nulla e ti suggerisce di aggiungerne con «Scegli le foto…».",
        where: ["Aiuto automatico", "Slide N", "Riscegli le foto", "Scegli le foto…"],
      },
    ],
  },
  {
    version: "0.2.42",
    date: "2026-10-23",
    headline: "Caroselli più semplici: solo foto, solo quelle che segni per i social, e il filtro in libreria",
    items: [
      {
        title: "Caroselli «Solo foto»",
        text: "Un carosello nuovo contiene soltanto le tue foto, in layout diversi e al massimo con una parola o una frase breve: niente più «Prenota», domande frequenti, data da segnare, recensione o pagine dell'album. Se ti servono, scegli «Con slide di vendita» nella creazione guidata o «Con vendita» sotto «Stile»; oppure aggiungi una singola slide a mano dal gruppo «Vendita e contatti». I caroselli che avevi già non cambiano.",
        where: ["Tipo di carosello", "Solo foto", "Con slide di vendita", "Con vendita", "Vendita e contatti"],
      },
      {
        title: "Il carosello usa solo le foto che gli dai",
        text: "Piano, «Riscegli le foto», «Altra variante», cambio di stile, slide nuove e cambio di modello scelgono soltanto tra le «Foto del carosello»: di partenza quelle segnate «Per i social» (o quelle che scegli nella creazione guidata). Prima potevano entrare anche altre foto dell'album. Con «Scegli le foto…» aggiungi o togli foto in qualsiasi momento: una foto tolta che sta già in una slide viene sostituita da un'altra dell'elenco.",
        where: ["Foto del carosello", "Scegli le foto…", "Riscegli le foto"],
      },
      {
        title: "Le foto «Per i social» nei filtri della libreria",
        text: "Accanto a «da usare» e «usate» c'è il pulsante «N per i social»: un clic mostra solo le foto che hai segnato (tasto I). Lo trovi anche in Filtri, sezione «Segnalini», e si somma agli altri filtri.",
        where: ["N per i social", "Filtri", "Segnalini", "I"],
      },
      {
        title: "Un avviso se il carosello esce dalla selezione",
        text: "Se hai segnato delle foto «Per i social» ma il carosello ne usa anche altre, la finestra di esportazione te lo dice, con i nomi dei file: può essere una tua scelta, ma non resta una sorpresa.",
        where: ["Esporta"],
      },
    ],
  },
  {
    version: "0.2.41",
    date: "2026-10-23",
    headline: "Raffiche e foto simili raccolte in pile, momenti della giornata e varianti con il tasto A",
    items: [
      {
        title: "Pile di foto simili nella libreria",
        text: "Le raffiche e gli scatti ripetuti della stessa inquadratura stanno in una pila «×3»: in cima c'è la consigliata, scelta per stelle e poi per nitidezza ed esposizione. Con il tasto destro togli una foto dal gruppo o separi un gruppo sbagliato; con più foto selezionate le unisci come simili. Le correzioni si salvano nel file dell'album.",
        where: ["×3 sulla miniatura", "Togli dal gruppo delle simili", "Separa il gruppo (non sono simili)", "Unisci … foto come simili", "Ripristina i gruppi automatici"],
      },
      {
        title: "Cambia variante senza rifare la pagina",
        text: "Sulla foto selezionata A passa alla variante successiva dello stesso scatto e Maiusc+A alla precedente: la cornice resta la stessa. Le frecce accanto alla foto fanno lo stesso con il mouse.",
        where: ["A · Maiusc+A", "Variante simile successiva (A)", "Variante simile precedente (Maiusc+A)"],
      },
      {
        title: "Momenti della giornata",
        text: "La libreria raccoglie le foto in momenti, dalle pause tra gli scatti: un clic sull'ora di un momento ne seleziona le consigliate. La scheda «Adatte a questo spread» propone le foto dello stesso momento e con toni simili a quelle già in pagina, e F e U pescano dal momento giusto.",
        where: ["Ora del momento in libreria", "Adatte a questo spread", "F", "U"],
      },
      {
        title: "Auto Build con i momenti, e tutte le tue foto",
        text: "Auto Build non mescola due momenti nella stessa pagina. «Una sola foto per gruppo di simili» è spenta di default: entrano tutte le foto che hai scelto nel Selector. Accendila se vuoi solo la consigliata di ogni gruppo; le altre restano alternative con A.",
        where: ["Auto Build", "Una pagina non mescola due momenti", "Una sola foto per gruppo di simili"],
      },
      {
        title: "Controlli prima dell'export",
        text: "I controlli avvisano se nello stesso spread ci sono due foto quasi uguali, se una foto in bianco e nero sta accanto a foto a colori e se un momento è diviso tra due spread.",
        where: ["Controlli"],
      },
    ],
  },
  {
    version: "0.2.40",
    date: "2026-10-23",
    headline: "Ritaglio libero con le maniglie e comandi più visibili sulla foto",
    items: [
      {
        title: "Ritaglio libero con le maniglie",
        text: "Con il ritaglio aperto trascini i lati e gli angoli della cornice dove vuoi, senza seguire le proporzioni: la foto resta ferma e si taglia solo ciò che esce. Maiusc su un angolo mantiene le proporzioni, il bordo si ferma dove finisce la foto. Funziona anche con la foto raddrizzata.",
        where: ["Ritaglia e sposta nello slot", "Torna al layout automatico…"],
      },
      {
        title: "Capsula «Ritaglia» sulla foto",
        text: "Sulla foto selezionata il piccolo «⋯» è diventato una capsula scura ben visibile con «Ritaglia» e «⋯»: si legge anche sulle foto chiare. Gli altri comandi restano dietro «⋯» e nel tasto destro.",
        where: ["Ritaglia (sulla foto)", "Comandi della foto"],
      },
      {
        title: "Barre dei comandi ferme mentre ridimensioni la libreria",
        text: "Trascinando il separatore della libreria le barre a sinistra e a destra del foglio non cambiano più disposizione e mantengono i nomi di spazio, margine e bordo.",
        where: ["Spazio", "Margine", "Bordo"],
      },
    ],
  },
  {
    version: "0.2.39",
    date: "2026-10-20",
    headline: "Foto tra le pagine anche con il posizionamento libero, template sempre allineati",
    items: [
      {
        title: "Sposta le foto tra le pagine",
        text: "Le foto passano da una pagina all'altra nei due sensi anche quando una pagina è libera: trascina la foto sull'altra pagina (la pagina d'arrivo si evidenzia) o usa il tasto destro sulla foto. In una pagina libera la foto arriva dove la lasci.",
        where: ["Sposta nella pagina destra", "Sposta nella pagina sinistra", "Sposta le foto liberamente"],
      },
      {
        title: "Ritorno al layout automatico in ordine",
        text: "Dopo un template libero o una foto arrivata dall'altra pagina, «Torna al layout automatico» ripristina un layout vero, con le foto allineate in «Foto intera».",
        where: ["Layout", "Torna al layout automatico…"],
      },
      {
        title: "Template e preferiti allineati in «Foto intera»",
        text: "I tuoi template a divisioni e i layout preferiti tengono la loro forma e regolano le divisioni perché le foto restino a filo, come i layout calcolati.",
        where: ["Mescola", "Tutti i layout (B)", "Salva questo layout nei preferiti"],
      },
      {
        title: "Lucchetto e Mescola rispettano il lavoro a mano",
        text: "Con il lucchetto le foto della pagina restano ferme (puoi solo sostituirle o scambiarle). Mescola di tutto lo spread lascia com'è la pagina libera, e «Scambia le due pagine» non sposta più un layout bloccato.",
        where: ["Proteggi il layout", "Cambia disposizione a tutto lo spread", "Scambia le due pagine"],
      },
      {
        title: "Esportazione uguale allo schermo",
        text: "Una foto libera che sborda nell'altra pagina sta sopra o sotto come la vedi anche nel JPG esportato, e una foto rilasciata lì va su quella che vedi. Aggiungendo foto o cambiando divisione il ritaglio fatto a mano non cambia.",
        where: ["Porta davanti alle altre", "Porta dietro le altre", "Esporta"],
      },
    ],
  },
  {
    version: "0.2.38",
    date: "2026-10-16",
    headline: "Strisce sempre al loro posto e pinch giusto nel ritaglio",
    items: [
      {
        title: "Strisce adattate allo spazio reale",
        text: "Le strisce a sinistra e a destra del foglio passano al formato a due colonne quando non c'è abbastanza altezza, anche sugli schermi ad alta risoluzione con scala di Windows: nessun pulsante resta tagliato e le due strisce sono uguali.",
        where: ["Collega", "Scambia", "Mescola", "Layout"],
      },
      {
        title: "Pinch del touchpad nel ritaglio",
        text: "Dopo il doppio clic su una foto, allargare o chiudere due dita sul touchpad ingrandisce o riduce la foto, senza raddrizzarla. Per raddrizzare tieni premuto Ctrl o Alt e usa la rotella.",
        where: ["Doppio clic sulla foto", "Pinch sul touchpad", "Ctrl + rotella", "Alt + rotella"],
      },
    ],
  },
  {
    version: "0.2.37",
    date: "2026-10-16",
    headline: "La finestra sta dentro lo schermo del portatile",
    items: [
      {
        title: "Finestra adattata allo schermo",
        text: "Su portatili con schermo piccolo o con la scala di Windows al 125-150% la finestra non esce più dallo schermo: le strisce di destra, i pulsanti in alto e il tasto di chiusura restano visibili. La finestra si apre centrata e occupa al massimo lo spazio disponibile.",
        where: ["Strisce dei comandi", "Barra in alto"],
      },
    ],
  },
  {
    version: "0.2.36",
    date: "2026-10-16",
    headline: "Mescola rispetta i tuoi ritagli e le strisce tornano allineate",
    items: [
      {
        title: "Mescola mantiene il ritaglio",
        text: "Se hai ingrandito o spostato una foto, cambiando layout con Mescola, i layout proposti o i tasti 1-9 nella nuova cella si vede ancora la parte che avevi scelto. Dopo aver scelto il formato di una foto, Mescola propone comunque altre disposizioni.",
        where: ["Mescola", "Layout", "Ritaglia e sposta nello slot", "Forma della foto", "Tasti 1-9"],
      },
      {
        title: "Strisce allineate sugli schermi piccoli",
        text: "Spazio, Margine e Bordo stanno nella colonna senza essere tagliati, e le strisce a sinistra e a destra del foglio sono di nuovo allineate. Le strisce ripiegabili della versione precedente non ci sono più.",
        where: ["Spazio", "Margine", "Bordo"],
      },
      {
        title: "Dividi con foto libere",
        text: "Cambiando la divisione di uno spread con foto libere, nessuna foto resta fuori dalla pagina.",
        where: ["Dividi"],
      },
    ],
  },
  {
    version: "0.2.35",
    date: "2026-10-15",
    headline: "Gesti del touchpad e comandi adattivi per i notebook",
    items: [
      {
        title: "Pinch per ingrandire il foglio",
        text: "Sul touchpad allarga o chiudi due dita per ingrandire o ridurre il foglio; il doppio clic sullo sfondo lo riporta a misura di finestra.",
        where: ["Pinch sul touchpad", "Ctrl/⌘ + rotella", "Doppio clic sullo sfondo"],
      },
      {
        title: "Spazio e margine con due dita",
        text: "Tieni premuto Maiusc e fai scorrere due dita su e giù sul foglio per cambiare lo spazio tra le foto; con Alt cambi il margine. Nei campi Spazio, Margine e Bordo la strisciata ora procede a piccoli passi.",
        where: ["Maiusc + due dita", "Maiusc + Alt + due dita", "Spazio", "Margine", "Bordo"],
      },
      {
        title: "Comandi ripiegabili sui notebook",
        text: "Le strisce accanto al foglio si ripiegano con la freccia in alto per dare più spazio alle foto; sugli schermi stretti diventano compatte e la barra inferiore va a capo.",
        where: ["Freccia in alto della striscia"],
      },
      {
        title: "«Modo» spiega perché non cambia",
        text: "Se il layout è bloccato, lo spread è finito, la disposizione è libera o ci sono foto con forma scelta, un avviso dice perché le foto non si adattano e come fare.",
        where: ["Modo", "Lucchetto"],
      },
    ],
  },
  {
    version: "0.2.34",
    date: "2026-10-14",
    headline: "Esportazione più sicura e testi sotto controllo",
    items: [
      {
        title: "L'esportazione parte solo quando vuoi tu",
        text: "Le schede JPG e SVG scelgono il formato; si esporta dal pulsante «Esporta», dopo aver regolato risoluzione, qualità e spread.",
        where: ["Esporta", "Esporta N spread"],
      },
      {
        title: "Avviso prima di sostituire i file",
        text: "Se nella cartella ci sono già file con gli stessi nomi, vedi l'elenco e decidi se sostituirli. Dopo l'esportazione la cartella si apre sul file creato.",
        where: ["Esporta", "Sostituisci"],
      },
      {
        title: "Testi sempre visibili e controllati",
        text: "Ogni testo nuovo parte in rosso acceso, così non si perde su una foto scura. Prima dell'export i testi sopra una foto, trasparenti, minuscoli, fuori pagina o ancora rossi vengono segnalati e vanno confermati.",
        where: ["Esporta", "Controlli", "Ho controllato i testi"],
      },
      {
        title: "Ricerca che trova il nome incollato",
        text: "Incollando il nome lungo di una foto, con prefisso e suffisso aggiunti all'importazione, la Libreria la trova comunque.",
        where: ["Libreria", "Cerca"],
      },
      {
        title: "Anteprima cliente più da album",
        text: "Movimento di pagina, piega al centro, clic su metà sinistra o destra per sfogliare, barra di avanzamento e foto che compaiono subito.",
        where: ["Anteprima cliente"],
      },
    ],
  },
  {
    version: "0.2.33",
    date: "2026-10-12",
    headline: "56 nuove frasi nella Libreria",
    items: [
      {
        title: "56 nuove frasi di partenza",
        text: "Nella Libreria trovi nuovi gruppi di frasi da inserire in pagina: Racconto, Famiglia, Fotografia e ricordi, Momenti ed emozioni, Infanzia e crescita. Si modificano e si cancellano come le tue, e una cancellata non ricompare.",
        where: ["Personalizza", "Libreria", "Racconto", "Famiglia", "Fotografia e ricordi", "Momenti ed emozioni", "Infanzia e crescita"],
      },
    ],
  },
  {
    version: "0.2.32",
    date: "2026-10-12",
    headline: "Libreria come il Racconto, centro pagina visibile e comandi più discreti",
    items: [
      {
        title: "Le frasi della Libreria come nel Racconto",
        text: "Scegli la pagina, lascia «Automatico (come Racconto)» e la frase prende da sola carattere, misura e posizione (a metà se la pagina è libera, in basso se ci sono foto). Con un testo selezionato, l'icona con le frecce ne cambia il testo e lascia lo stile. Dopo l'inserimento resti sulla Libreria.",
        where: ["Personalizza", "Libreria", "Dove va il testo", "Automatico (come Racconto)", "Usa nel testo selezionato"],
      },
      {
        title: "Il centro della pagina si vede",
        text: "Con «Guide» e mentre trascini una foto compaiono due linee tratteggiate che si incrociano nel centro di ogni pagina, anche nelle disposizioni libere.",
        where: ["Guide", "G"],
      },
      {
        title: "Comandi della foto più discreti",
        text: "Sulla foto selezionata resta un solo «⋯», che apre i comandi fuori dalla foto. Il raddrizzamento è più piccolo: il cursore si apre da una piccola icona accanto all'angolo. Se preferisci la barra completa, scegli «Mostra sempre tutti i comandi».",
        where: ["Comandi della foto", "Mostra sempre tutti i comandi", "Cursore dell'angolo"],
      },
      {
        title: "Strisce laterali più compatte sul notebook",
        text: "Sugli schermi bassi le strisce a sinistra e a destra dello spread sono più strette e più basse, e i comandi stanno senza scorrere.",
      },
    ],
  },
  {
    version: "0.2.31",
    date: "2026-10-10",
    headline: "Foto sempre allineate, formati esatti e comandi più leggeri",
    items: [
      {
        title: "Foto sempre allineate, formati esatti",
        text: "Il formato scelto per una foto è esatto: un 1:1 è davvero quadrato, anche con bordo e in qualunque layout. Cambiando bordo, spazio tra le foto o «Allinea» le foto si riallineano da sole. In «foto intera» i separatori non si trascinano: le divisioni seguono le proporzioni delle foto.",
        where: ["Forma", "Bordo", "Spazio", "Allinea"],
      },
      {
        title: "Layout libero senza sorprese",
        text: "«Sposta le foto liberamente» non sposta più le foto; aggiungere una foto a una pagina libera non azzera le posizioni, e puoi rilasciare una foto su uno spazio vuoto. Una foto più grande del foglio si vede solo dentro il foglio.",
        where: ["Sposta le foto liberamente", "Layout della pagina"],
      },
      {
        title: "Il lucchetto protegge il layout",
        text: "Con il layout bloccato forma, sostituzioni, rilasci e cambio di divisione non lo cambiano, e un messaggio spiega perché un'azione non si può fare. I layout proposti non sono più doppioni.",
        where: ["Proteggi il layout", "Mescola"],
      },
      {
        title: "Striscia delle miniature più chiara",
        text: "Lo spread aperto ha una cornice, una freccia e il numero evidenziato; sulla sua miniatura vedi anche quale pagina (sinistra o destra) è attiva.",
        where: ["Striscia delle miniature"],
      },
      {
        title: "Comandi della foto più compatti",
        text: "Il formato si sceglie con piccole icone in scala, il raddrizzamento si adatta alla foto e sulle foto piccole i comandi diventano due colonne o un solo «⋯» che si apre fuori dalla foto.",
        where: ["Formato della foto", "Raddrizza", "Comandi della foto"],
      },
      {
        title: "Più foto rilasciate insieme",
        text: "Trascinando più foto sul bordo di una foto, le successive stanno affiancate sul lato perpendicolare: due foto sotto una foto larga formano una riga sotto di essa.",
      },
      {
        title: "90 nuovi testi per i racconti",
        text: "Nella scheda Racconto di «Personalizza» trovi nove nuovi temi con dieci testi ciascuno: Mani, Amore, Racconto, Storia, Emozioni, Ritratti di coppia, Bellezza ed essenza, Fotografia, Ricordo ed eternità.",
        where: ["Personalizza", "Racconto"],
      },
    ],
  },
  {
    version: "0.2.30",
    date: "2026-10-09",
    headline: "Presentazione di Album Flow aggiornata",
    items: [
      {
        title: "Nuovi materiali di presentazione",
        text: "La presentazione di Album Flow è stata aggiornata con nuovi materiali editoriali e una nuova copertina, così il prodotto è più facile da riconoscere e scoprire.",
        where: ["Novità", "Home"],
      },
    ],
  },
  {
    version: "0.2.29",
    date: "2026-10-09",
    headline: "Testi più chiari da inserire e da ingrandire, nuovi spread coerenti",
    items: [
      {
        title: "Si vede dove va il testo",
        text: "Con «Personalizza» aperto compare sul foglio il segnaposto «+ Il testo va qui»: indica la pagina e il punto esatto in cui verrà inserito il prossimo testo. Nel pannello scegli «Pagina sinistra» o «Pagina destra»; la pagina attiva è evidenziata.",
        where: ["Personalizza", "Testo", "Racconto", "Pagina sinistra", "Pagina destra"],
      },
      {
        title: "Ingrandisci o riduci titolo e sottotitolo insieme",
        text: "Un gruppo di testi (come titolo e riga piccola di uno stile), o più testi selezionati con Maiusc o Ctrl + clic, hanno un riquadro tratteggiato con una maniglia tonda in basso a destra: trascinala per ingrandirli o ridurli tutti in proporzione, come in Canva. Nel pannello trovi anche «Ingrandisci o riduci insieme» (−25%, −10%, +10%, +25%) e «Stile per tutti i testi» per carattere, colore e allineamento.",
        where: ["Maniglia tonda del riquadro", "Ingrandisci o riduci insieme", "Stile per tutti i testi"],
      },
      {
        title: "Il nuovo spread eredita il precedente",
        text: "Un nuovo spread parte con la stessa divisione (foglio intero, metà…) e lo stesso stile (spazio, margine, bordo, modo, sfondo) dello spread che lo precede, così non devi ripetere le impostazioni.",
        where: ["+ tra le miniature", "Aggiungi uno spread"],
      },
      {
        title: "La libreria ricorda dove eri arrivato",
        text: "Chiudendo la vista grande (Spazio) aperta dalla libreria, la libreria si porta sull'ultima foto guardata e la seleziona, senza dover scorrere di nuovo.",
        where: ["Spazio"],
      },
    ],
  },
  {
    version: "0.2.28",
    date: "2026-10-09",
    headline: "Anteprima di rilascio fedele e foto sempre allineate",
    items: [
      {
        title: "Il riquadro di rilascio mostra dove finirà la foto",
        text: "Quando trascini una foto sul centro di un'altra, il riquadro verde ora è esattamente lo spazio che la foto occuperà dopo il rilascio, già con gli altri aggiustamenti: niente più riquadro scostato che non fa capire dove va.",
      },
      {
        title: "La rotella sfoglia le miniature",
        text: "Con il puntatore sulla striscia delle miniature in basso, la rotella del mouse scorre le pagine dell'album. Sullo spread la rotella non cambia più pagina, così non si confonde con le azioni sulle foto.",
        where: ["Striscia delle miniature"],
      },
      {
        title: "Le foto restano allineate quando cambi la forma",
        text: "Se scegli una forma (2:3, 3:4…) che con il layout attuale scomporrebbe l'allineamento, la forma non viene applicata e un messaggio ti spiega come fare: cambia layout oppure sblocca il layout della pagina per posizionare la foto a piacere.",
        where: ["Forma", "Sposta le foto liberamente"],
      },
    ],
  },
  {
    version: "0.2.27",
    date: "2026-10-09",
    headline: "Comandi della foto sui quattro lati e posizionamento libero più libero",
    items: [
      {
        title: "Comandi della foto sui quattro lati",
        text: "Selezionando una foto, i comandi si dividono attorno a lei: sopra ritaglio e forma, a sinistra rotazione e bordo, a destra anteprima, editor e informazioni, sotto lucchetto e cestino. Sulle foto piccole diventano due colonne. Spariscono mentre trascini una foto, così non si sbaglia clic.",
        where: ["Barre ai lati della foto"],
      },
      {
        title: "Foto libere più grandi della pagina",
        text: "Con «Sposta le foto liberamente» puoi ingrandire una foto oltre la sua pagina, per esempio uno sfondo che passa anche sull'altra metà del foglio, e portarla dietro le altre con «Porta dietro le altre». Se poi cambi la divisione dello spread, le foto restano dove sono.",
        where: ["Sposta le foto liberamente", "Porta dietro le altre", "Dividi"],
      },
      {
        title: "Porta davanti e dietro funzionano subito",
        text: "In modalità libera, le frecce «Porta davanti alle altre» e «Porta dietro le altre» ora mostrano subito l'effetto: prima la foto selezionata restava sempre in primo piano e sembrava che non succedesse nulla.",
        where: ["Porta davanti alle altre", "Porta dietro le altre"],
      },
      {
        title: "Maniglia di ingrandimento sul bordo",
        text: "Il triangolino per ingrandire la foto nella disposizione libera ora sta proprio sull'angolo della foto, non più qualche millimetro più in là.",
      },
    ],
  },
  {
    version: "0.2.26",
    date: "2026-10-09",
    headline: "Barra della foto divisa in due, senza coprire l'immagine",
    items: [
      {
        title: "Due barre ai lati della foto",
        text: "Selezionando una foto, i comandi non stanno più in una sola barra larga al centro: a sinistra trovi ritaglio, forma, rotazione e bordo; a destra anteprima, editor, informazioni, lucchetto e cestino. Nelle celle strette la barra di destra sale sopra quella di sinistra.",
        where: ["Barra a sinistra della foto", "Barra a destra della foto"],
      },
    ],
  },
  {
    version: "0.2.25",
    date: "2026-10-09",
    headline: "Aggiungi spread con un «+» e sfoglia con la rotella",
    items: [
      {
        title: "Un «+» per aggiungere uno spread dove vuoi",
        text: "Passa il mouse tra due miniature nella striscia in basso (o dopo l'ultima): compare un «+». Un clic crea uno spread vuoto proprio in quel punto e lo apre.",
        where: ["+ tra le miniature"],
      },
      {
        title: "Sfoglia l'album con la rotella",
        text: "Con il puntatore sopra lo spread, la rotella del mouse passa allo spread precedente o successivo. Con Ctrl, ⌘, Alt o Maiusc la rotella fa ancora zoom e raddrizzamento.",
        where: ["Rotella sullo spread"],
      },
      {
        title: "Pagine con solo testo più pulite",
        text: "Se una pagina ha già il testo del template e nessuna foto, «Trascina qui le foto» non copre più il titolo: resta il bordo tratteggiato e una piccola icona nell'angolo; la scritta compare al passaggio del mouse o quando trascini una foto.",
      },
    ],
  },
  {
    version: "0.2.24",
    date: "2026-10-08",
    headline: "Più foto in Photoshop in un colpo solo e filtro «Usate»",
    items: [
      {
        title: "Aprire più foto dello spread in Photoshop",
        text: "Tieni premuto Maiusc e clicca le foto dello spread che vuoi ritoccare, poi clic destro e «Modifica N foto nell'editor»: si aprono tutte insieme. Per aprire l'intero spread usa «Modifica tutte le foto dello spread nell'editor». Salvi in Photoshop e le foto si aggiornano da sole al ritorno.",
        where: ["Maiusc + clic", "Modifica N foto nell'editor", "Modifica tutte le foto dello spread nell'editor", "Altre azioni sullo spread"],
      },
      {
        title: "Vedere solo le foto già usate",
        text: "Accanto a «N da usare» c'è ora «N usate»: un clic e la libreria mostra solo le foto che hai già messo nell'album; un secondo clic le mostra di nuovo tutte.",
        where: ["N usate", "N da usare"],
      },
      {
        title: "Riposizionare la foto con Alt",
        text: "Tieni premuto Alt e trascina una foto per spostarla dentro la sua cella senza aprire il ritaglio. Con Alt e la rotella la ingrandisci, come prima.",
        where: ["Alt + trascinamento", "Alt + rotella"],
      },
      {
        title: "Premendo Alt la pagina non si sposta più",
        text: "Prima, premendo Alt, compariva la barra dei menu di Windows e tutta la pagina scendeva di qualche pixel. Ora resta ferma.",
      },
      {
        title: "Barra della foto più compatta e spread più comodi",
        text: "Il pulsante del bordo è un'icona piccola. Duplica ed elimina non coprono più le miniature degli spread: li trovi col clic destro sulla miniatura, insieme a «Sposta all'inizio» e «Sposta in fondo».",
        where: ["Bordo (icona nella barra della foto)", "Clic destro su uno spread"],
      },
    ],
  },
  {
    version: "0.2.23",
    date: "2026-10-08",
    headline: "Bordo per singola foto e disegno libero più fluido",
    items: [
      {
        title: "Bordo solo su una foto",
        text: "Ogni foto può avere il suo bordo, con spessore e colore propri, in tutti i layout e anche nel disegno libero. Se non lo imposti vale quello dell'area; «Come l'area» la fa tornare com'era. Un album con bordi per foto non si apre con le versioni precedenti di Album Flow.",
        where: ["Bordo (barra della foto)", "Come l'area"],
      },
      {
        title: "Spostare le foto in modo libero senza ritardo",
        text: "Trascinando o ridimensionando una foto nel disegno libero il movimento è immediato e la maniglia di ridimensionamento sta sull'angolo della foto.",
      },
      {
        title: "Template libero: proporzioni e livelli",
        text: "Le foto aggiunte («+ 1:1 quadrata», «+ 3:4 verticale»…) mantengono le proporzioni scelte anche su un foglio largo. Con «Avanti di uno» e «Indietro di uno» porti una foto sopra o sotto un'altra un livello alla volta.",
        where: ["Avanti di uno", "Indietro di uno", "Porta davanti", "Porta dietro"],
      },
    ],
  },
  {
    version: "0.2.22",
    date: "2026-10-08",
    headline: "Ricollega ritrova anche le foto ri-salvate",
    items: [
      {
        title: "Foto modificate dopo l'album: ora si ritrovano",
        text: "Se una foto è stata ri-salvata dopo aver creato l'album (Lightroom, Camera Raw, Photoshop), il suo peso è cambiato e «Ricollega le foto» non la riconosceva. Ora la ritrova dal nome, purché nella cartella scelta ci sia un solo file con quel nome. Con nomi doppi non sceglie al posto tuo.",
        where: ["Ricollega le foto"],
      },
    ],
  },
  {
    version: "0.2.21",
    date: "2026-10-08",
    headline: "Photoshop salva le foto anche mentre Album Flow è aperto",
    items: [
      {
        title: "Salvataggio da Photoshop senza blocchi",
        text: "Prima Photoshop poteva non riuscire a salvare una foto mentre Album Flow ne generava le miniature o le anteprime, soprattutto con TIFF e PNG grandi. Ora Album Flow occupa la foto solo il tempo di leggerla, non per tutta l'elaborazione: modifichi, salvi e al ritorno in Album Flow la foto si aggiorna da sola.",
        where: ["Modifica nell'editor"],
      },
    ],
  },
  {
    version: "0.2.20",
    date: "2026-10-08",
    headline: "Caroselli: elimina elementi, calamite e griglia, niente frasi ripetute",
    items: [
      {
        title: "Elimina testi ed elementi dei modelli",
        text: "Nel modo «Testo/grafiche» clicca un testo, una linea, un riquadro o un ornamento e premi Canc (o «Elimina elemento»). «Rimetti eliminati» li riporta, «Riporta tutto al posto» rimette tutto come nel modello.",
        where: ["Testo/grafiche", "Elimina elemento", "Rimetti eliminati", "Riporta tutto al posto"],
      },
      {
        title: "Calamite e griglia per allineare",
        text: "Spostando o ridimensionando foto, testi e grafiche ci si aggancia a centro, margini e altri elementi, con linee guida rosa; tieni premuto Alt per muovere senza aggancio. «Griglia» mostra centro, terzi e margini, e ridimensionando una foto vedi misura e proporzioni.",
        where: ["Calamite", "Griglia", "Alt"],
      },
      {
        title: "Mai la stessa frase due volte",
        text: "Un carosello nuovo non ripete la stessa frase. Se ne scrivi una già usata, sotto il campo compare l'avviso con il numero della slide; «Evita frasi ripetute» le sostituisce con frasi nuove e il controllo prima di esportare le segnala.",
        where: ["Evita frasi ripetute", "Suggerisci", "Esporta"],
      },
    ],
  },
  {
    version: "0.2.19",
    date: "2026-10-08",
    headline: "Caroselli: sposta testi e grafiche, modelli semplici a una foto",
    items: [
      {
        title: "Un modo solo per testi e grafiche",
        text: "Sotto l'anteprima scegli «Testo/grafiche» e il trascinamento sposta solo testi, linee, riquadri, ornamenti, numero di pagina e doppie pagine del modello: le foto restano ferme e il testo non si confonde più con la foto. L'elemento scelto ha un contorno tratteggiato; un clic su un testo lo modifica, «Riporta tutto al posto» rimette tutto nel modello.",
        where: ["Inquadra", "Sposta foto", "Scambia", "Testo/grafiche", "Riporta tutto al posto"],
      },
      {
        title: "Otto modelli semplici a una foto",
        text: "In testa all'elenco «Modello»: Foto intera (a tutta slide, senza testo), Foto con margine, Bordo bianco, Cornice sottile, Foto e didascalia, Foto tonda, Foto con banda e Foto su riquadro. Si vestono dei colori dello stile e funzionano in tutti i formati.",
        where: ["Modello", "Foto intera", "Bordo bianco", "Cornice sottile", "Foto tonda"],
      },
    ],
  },
  {
    version: "0.2.18",
    date: "2026-10-08",
    headline: "Caroselli: foto libere, maniglie per ridimensionare, testi spostabili",
    items: [
      {
        title: "Ridimensiona e gira le foto con le maniglie",
        text: "Clicca una foto nell'anteprima: le maniglie ai bordi la allargano e la stringono (gli angoli mantengono le proporzioni) e il cerchio in alto la gira. Usando una maniglia la slide passa da sola alla disposizione libera, senza spostare nulla.",
        where: ["Inquadra", "Sposta", "Scambia"],
      },
      {
        title: "Disposizione libera, anche con le foto sovrapposte",
        text: "Nella scheda «Foto» scegli «Libera»: sposti le foto dove vuoi, le sovrapponi, scegli la forma (rettangolo, tonda, arco), il bordo bianco e l'ombra, e le porti «Davanti» o «Dietro». «Del modello» riporta le foto negli spazi del modello.",
        where: ["Foto", "Disposizione", "Libera", "Davanti", "Dietro", "Cambia foto…", "Raddrizza"],
      },
      {
        title: "Altre foto disponibili",
        text: "In fondo alla scheda «Foto» vedi le foto segnate «Per i social» che il carosello non usa ancora: un clic le aggiunge alla slide (o le mette nello spazio selezionato).",
        where: ["Foto", "Altre foto disponibili", "Segna come", "Per i social"],
      },
      {
        title: "Sposta i testi dove vuoi",
        text: "Trascina un testo sulla slide per metterlo dove preferisci; un semplice clic lo modifica come prima. Nella scheda «Testi», «riporta al posto» lo rimette nel modello.",
        where: ["Testi", "riporta al posto"],
      },
      {
        title: "Tredici nuovi modelli con tre o quattro foto",
        text: "Mosaico a quattro, quattro colonne, una grande e due piccole, tre e quattro polaroid, pellicola a quattro, tre ritratti con titolo, tre cerchi, collage sovrapposto, tre archi, una alta e due basse, quattro cornici e tre fotogrammi larghi: utili quando le foto sono tante e le slide poche.",
        where: ["Modello", "Slide"],
      },
    ],
  },
  {
    version: "0.2.17",
    date: "2026-10-08",
    headline: "Caroselli: sposta le foto, scrivi sulla slide, scegli quante slide",
    items: [
      {
        title: "Crea il carosello dalle foto che hai scelto",
        text: "«Nuovo carosello» mostra le foto segnate «Per i social» (o, se non ce ne sono, le migliori dell'album) e propone quante slide servono per usarle tutte. Cambi il numero con il cursore, aggiungi o togli foto con «Scegli le foto…» e solo allora crei il carosello.",
        where: ["Nuovo", "Nuovo carosello", "Scegli le foto…", "Numero di slide"],
      },
      {
        title: "Sposta le foto tra le slide",
        text: "Con l'interruttore «Sposta» sotto l'anteprima trascini una foto su un'altra foto, su uno spazio vuoto o su una slide della striscia: le due foto si scambiano. Puoi trascinarle anche dalle miniature «Foto 1», «Foto 2» a destra. «Inquadra» resta il modo per muovere e ingrandire la foto nel suo spazio, anche sotto i testi.",
        where: ["Sposta", "Inquadra", "Foto 1", "Foto 2"],
      },
      {
        title: "Scrivi direttamente sulla slide",
        text: "Clicca un testo nell'anteprima: si apre un riquadro dove scrivi, premi «Suggerisci» per una proposta nuova o «Stile» per carattere, dimensione e colore.",
        where: ["Suggerisci", "Stile", "Fine"],
      },
      {
        title: "Pannello a schede e aiuto automatico per slide",
        text: "A destra le funzioni sono divise in Modello, Foto, Testi e Aspetto, così i testi non sono più in fondo a un elenco di modelli. A sinistra «Aiuto automatico» applica «Riscegli le foto» e «Suggerisci i testi» alla slide selezionata oppure a tutto il carosello.",
        where: ["Modello", "Foto", "Testi", "Aspetto", "Aiuto automatico", "Tutto il carosello"],
      },
    ],
  },
  {
    version: "0.2.16",
    date: "2026-10-06",
    headline: "Caroselli e storie per Instagram, dal tuo album",
    items: [
      {
        title: "Un carosello Instagram con le foto già scelte",
        text: "Dall'album aperto, il pulsante «Carosello» propone subito 10 slide con le foto migliori già in pagina, in quattro stili (Editoriale, Galleria, Moda, Cinema) e 50 modelli: copertine tipografiche, foto tra due parole, collage con bordo bianco, polaroid, foto ad arco, panorama su più slide e le pagine vere del tuo album in una scena. Formati Post 4:5, quadrato e Storia 9:16, da 2 a 20 slide con il cursore «Numero di slide». Esporti un JPG per slide, numerati, più il testo del post. Dalla Home, «Nuovo carosello» parte direttamente dalle foto, senza impaginare un album.",
        where: ["Carosello", "Nuovo carosello", "Numero di slide", "Esporta"],
      },
      {
        title: "Segna le foto «Per i social»",
        text: "Tasto destro su una foto, in libreria o sullo spread, poi «Segna come» e «Per i social» (oppure il tasto I): il carosello usa quelle foto per prime, poi quelle con più stelle. Se cambi stelle o segnalini dopo aver creato il carosello, Album Flow te lo dice e «Riscegli le foto» aggiorna la scelta tenendo stile e testi.",
        where: ["Segna come", "Per i social", "I", "Riscegli le foto"],
      },
      {
        title: "Inquadra le foto e ritocca i testi",
        text: "Trascina la foto nel suo spazio e ingrandiscila con la rotella; scegli la forma (1:1, 4:5, 3:2, 16:9…) e specchia la slide. Clicca un testo nell'anteprima per cambiarne carattere, dimensione, colore, allineamento e maiuscole, oppure premi «Suggerisci» per avere titoli, parole e frasi dalla libreria editoriale dei fotolibri.",
        where: ["Inquadratura", "Forma della foto", "Specchiata", "Aa", "Suggerisci"],
      },
      {
        title: "Ogni carosello è diverso dall'altro",
        text: "Ogni carosello nuovo mette i modelli in un ordine diverso e specchia alcune slide, così quelli di settimane diverse non escono uguali. «Altra variante» rifà l'ordine tenendo foto e testi; nome, profilo, colori e font si scrivono una volta e restano per i caroselli successivi.",
        where: ["Altra variante", "Il tuo studio", "Colori", "Caratteri"],
      },
    ],
  },
  {
    version: "0.2.15",
    date: "2026-10-06",
    headline: "Raddrizza con la rotella e spostamenti più fluidi",
    items: [
      {
        title: "La rotella del mouse raddrizza la foto",
        text: "Nel ritaglio (doppio clic sulla foto), porta il puntatore sul cursore «Raddrizza», sul campo dell'angolo o sull'etichetta e gira la rotella: l'angolo cambia di 0,1° a scatto (1° tenendo premuto Maiusc), senza scrivere i numeri. Ctrl/⌘ + rotella sulla foto raddrizza ugualmente, e con lo strumento «linea» acceso basta la rotella.",
        where: ["Doppio clic sulla foto", "Raddrizza", "Rotella del mouse"],
      },
      {
        title: "Calamite a interruttore e foto libere più scorrevoli",
        text: "Nella barra in basso, accanto a «Guide», il nuovo interruttore «Calamite» attiva o spegne l'aggancio di foto libere, testi e grafiche. Sulle foto libere le calamite sono più leggere (solo i bordi e la piega), le foto possono uscire in parte dal margine e la barra delle azioni non compare più mentre le sposti.",
        where: ["Calamite", "Guide"],
      },
    ],
  },
  {
    version: "0.2.14",
    date: "2026-10-06",
    headline: "Lo spazio tra le foto per tutto l'album",
    items: [
      {
        title: "Spazio tra le foto predefinito dell'album",
        text: "Dalla finestra che si apre cliccando il formato in alto scegli lo spazio tra le foto di tutto l'album. Vale per le pagine dove non l'avevi cambiato a mano: i fogli che hai personalizzato dalla striscia «Spazio» e gli spread finiti restano come sono. I nuovi spread nascono con il nuovo spazio.",
        where: ["Formato e spazi dell'album", "Spazio tra le foto (cm)", "Spazio"],
      },
    ],
  },
  {
    version: "0.2.13",
    date: "2026-10-06",
    headline: "Il lucchetto del layout e la scheda Grafiche",
    items: [
      {
        title: "Layout libero o bloccato, pagina per pagina",
        text: "Sotto «Mescola», in ogni striscia laterale, il pulsante «Layout» rende libera la pagina (sposti e ridimensioni le foto a piacere, anche se il layout l'ha proposto il programma) oppure la protegge: una pagina bloccata non cambia con Mescola, con i layout proposti né con Auto Build. Dalla barra in basso blocchi la pagina sinistra, la destra o tutto il foglio. Tornando al layout automatico scegli se tornare a prima o tenere la disposizione nuova.",
        where: ["LAYOUT", "Sposta le foto liberamente", "Proteggi il layout", "Layout bloccato"],
      },
      {
        title: "Loghi e ornamenti in una scheda tutta loro",
        text: "In Personalizza, accanto a Libreria, la scheda «Grafiche» raccoglie le immagini da mettere sopra le foto: PNG con trasparenza, SVG, WebP o JPG. Un clic le inserisce nella pagina attiva e poi le sposti, ridimensioni e ruoti liberamente. Quelle già caricate ci sono già.",
        where: ["Personalizza", "Grafiche", "Carica grafica"],
      },
    ],
  },
  {
    version: "0.2.12",
    date: "2026-10-06",
    headline: "Testi narrativi pronti e calamite per i testi",
    items: [
      {
        title: "Racconto: testi che accompagnano le foto",
        text: "Oltre 300 testi scritti per i matrimoni, divisi per momento: aperture, preparativi, cerimonia, festa, finale. «Proponi un testo» sceglie quello adatto alla pagina, «Rigenera testo» ne propone un altro, «Proponi i testi per l'album» li mette sulle pagine libere senza ripeterne nessuno. Puoi anche sfogliare la libreria con i filtri e usare un testo a mano.",
        where: ["Personalizza", "Racconto", "Rigenera testo"],
      },
      {
        title: "Calamite e allineamenti per testi e grafiche",
        text: "Trascinando, un testo si aggancia a bordi, centro, piega, margini, foto e altri testi, con le linee guida (tieni premuto Alt per muoverlo senza calamite). Nuovi pulsanti per allinearlo alla pagina: sinistra, centro, destra, alto, metà, basso.",
        where: ["Personalizza", "Allinea alla pagina", "Alt"],
      },
      {
        title: "Testi più facili da gestire",
        text: "Un testo non esce più del tutto dalla pagina, un gruppo si ferma tutto insieme al bordo, ridimensionare un testo ruotato non lo fa più scappare e il testo incollato da altrove viene ripulito.",
      },
    ],
  },
  {
    version: "0.2.11",
    date: "2026-10-05",
    headline: "Raddrizza con una linea, testi già pronti per il matrimonio",
    items: [
      {
        title: "Raddrizza l'orizzonte con una linea",
        text: "Apri il ritaglio con un doppio clic sulla foto, premi il pulsante «linea» e trascina lungo l'orizzonte (o lungo un lato che deve essere verticale): l'angolo si calcola da solo. Puoi anche scriverlo nel campo e cambiarlo di 0,1° con ↑ ↓ (1° con Maiusc).",
        where: ["Doppio clic sulla foto", "linea", "Raddrizza"],
      },
      {
        title: "Ruota le foto di 90°",
        text: "I pulsanti ↺ ↻ nella barra della foto, e le voci nei menu a clic destro, ruotano la foto in tutto l'album: il ritaglio ruota con l'immagine e le miniature della libreria mostrano la foto ruotata.",
        where: ["↺ ↻", "Clic destro sulla foto"],
      },
      {
        title: "Spostare le foto è più sicuro",
        text: "Nessuna foto sparisce più dallo spread, nemmeno trascinata sul separatore accanto. Una foto bloccata resta ferma. Se uno spread è pieno ti avvisa. Riordinare un elenco filtrato non rimescola più il resto della libreria, e spostando una foto su un altro spread la vista resta dove eri.",
        where: ["Trascina sullo spread", "Miniature degli spread"],
      },
      {
        title: "Zoom e ritaglio più precisi",
        text: "La parte visibile della foto sta sempre dentro la cella, senza angoli vuoti e senza deformarsi, anche con la foto raddrizzata. Ingrandire di pochissimo non fa più saltare la foto.",
        where: ["Rotella sulla foto"],
      },
      {
        title: "31 modelli di testo per il matrimonio",
        text: "Capitoli (La storia, I dettagli, Le mani…), copertine, citazioni, didascalie e dediche, già composti in stile rivista: si inseriscono con tutti i loro pezzi e si modificano come vuoi. Nella Libreria trovi anche 45 frasi nuove.",
        where: ["Personalizza", "Testo", "Libreria"],
      },
    ],
  },
  {
    version: "0.2.10",
    date: "2026-10-05",
    headline: "Più sicurezza e il testo che non scappa",
    items: [
      {
        title: "L'album non sparisce più dalla Home",
        text: "Se cambiando la divisione di uno spread le foto non stanno in una pagina (il massimo è 12), il cambio viene rifiutato con un messaggio. Un album già finito in questa situazione viene riparato quando lo riapri, senza perdere le foto: restano nella libreria.",
        where: ["Divisione dello spread", "Home"],
      },
      {
        title: "Il testo si sposta senza intoppi",
        text: "Il pannello Personalizza non copre più lo spread: la pagina si sposta nello spazio libero. Afferrare e trascinare un testo non apre più il pannello a metà gesto; si apre con un clic.",
        where: ["Personalizza", "Trascina il testo"],
      },
      {
        title: "Salvataggi ed esportazioni anche su dischi exFAT",
        text: "Il progetto e le immagini si possono ora salvare su dischi formattati exFAT o FAT32 (molti dischi esterni): prima il salvataggio falliva con un errore.",
      },
    ],
  },
  {
    version: "0.2.9",
    date: "2026-10-05",
    headline: "Scegli la copertina del progetto",
    items: [
      {
        title: "Una foto come copertina nella Home",
        text: "Clic destro su una foto della libreria o di uno spread e «Imposta come copertina»: la foto compare nella lista dei Progetti della Home. Se non scegli niente resta la prima foto impaginata.",
        where: ["Clic destro sulla foto", "Imposta come copertina", "Home"],
      },
    ],
  },
  {
    version: "0.2.8",
    date: "2026-10-05",
    headline: "Provino: tutti gli spread in una vista",
    items: [
      {
        title: "Cambia l'ordine dell'album da una sola schermata",
        text: "Il Provino mostra tutti gli spread insieme, come i provini di stampa. Trascinali per riordinarli, anche più d'uno alla volta (Maiusc o Ctrl/⌘ per sceglierli). Alt + ← → sposta di un posto, doppio clic o Invio aprono lo spread. L'esportazione segue l'ordine che hai dato.",
        where: ["Provino", "tasto V"],
      },
    ],
  },
  {
    version: "0.2.7",
    date: "2026-10-05",
    headline: "Calamita e linee guida nei template liberi",
    items: [
      {
        title: "Le foto si agganciano e mostrano l'allineamento",
        text: "Spostando o ridimensionando una foto di un template libero, i suoi bordi e il suo centro si attaccano a quelli delle altre foto, ai margini dell'area e alla piega, e una linea guida mostra che sono allineati. Tieni premuto Alt per muoverla senza aggancio.",
        where: ["Trascina una foto di un template libero", "Alt = senza aggancio"],
      },
    ],
  },
  {
    version: "0.2.6",
    date: "2026-10-05",
    headline: "La cella segue la forma della foto",
    items: [
      {
        title: "Cella e forma vanno d'accordo",
        text: "Quando dai una forma a una foto, la sua cella prende quella proporzione e le altre foto si adattano; se il layout attuale non lo permette, il programma passa a uno che lo permette. Se la cella ha già quasi la forma scelta, la foto la riempie senza fasce bianche, anche con Riempi.",
        where: ["Menu Forma", "MODO"],
      },
      {
        title: "La forma segue la foto",
        text: "Spostando una foto in un altro spread o in uno nuovo, la forma resta con lei. «Ripristina ritaglio, zoom e forma» (tasto 0) la toglie.",
        where: ["Trascinamento tra gli spread", "tasto 0"],
      },
    ],
  },
  {
    version: "0.2.5",
    date: "2026-10-05",
    headline: "I layout tengono conto della forma delle foto",
    items: [
      {
        title: "Layout calcolati con la forma scelta",
        text: "Se tagli una foto orizzontale in verticale con il menu Forma, i layout proposti la trattano come verticale: Mescola, le frecce, i tasti 1-9 e il browser dei layout scelgono disposizioni adatte alla forma che hai dato.",
        where: ["Menu Forma", "Mescola", "Browser dei layout"],
      },
    ],
  },
  {
    version: "0.2.4",
    date: "2026-10-05",
    headline: "Riempi gli spazi bianchi senza cambiare la disposizione",
    items: [
      {
        title: "Modo: tieni la disposizione o ridisegnala",
        text: "Un clic su Modo (Riempi / Foto intera) cambia il modo e tiene la disposizione, riempiendo solo gli spazi bianchi. Con Alt + clic il programma ridisegna anche la disposizione migliore per il nuovo modo.",
        where: ["MODO", "Alt + clic su MODO"],
      },
    ],
  },
  {
    version: "0.2.3",
    date: "2026-10-05",
    headline: "Forma di ogni foto, zoom e raddrizzamento con la rotella",
    items: [
      {
        title: "Cambia la forma di una foto",
        text: "Una foto orizzontale può diventare quadrata, verticale o panoramica senza cambiare il layout: la foto prende la proporzione scelta dentro la sua cella. Zoom, spostamento e raddrizzamento valgono dentro quella forma; «Ripristina ritaglio e zoom» la toglie.",
        where: ["Barra della foto", "menu Forma"],
      },
      {
        title: "Zoom e raddrizzamento senza aprire il ritaglio",
        text: "Alt + rotella sulla foto la ingrandisce direttamente nel suo spazio. Ctrl/⌘ + Alt + rotella la raddrizza (con Maiusc a passi più fini) e la foto si ingrandisce da sola quanto serve per coprire lo spazio.",
        where: ["Alt + rotella", "Ctrl/⌘ + Alt + rotella"],
      },
      {
        title: "Ritaglio anche in «Foto intera»",
        text: "Non serve più passare a «Riempi» per ritagliare, ingrandire o raddrizzare: la foto modificata riempie la sua cella e le altre restano intere. Passando tra «Riempi» e «Foto intera» la disposizione resta la stessa.",
        where: ["MODO", "Doppio clic sulla foto"],
      },
      {
        title: "Anteprima del trascinamento più fedele",
        text: "In «Foto intera», trascinando una foto il riquadro mostra lo spazio che occuperà davvero, non un'enorme striscia. Dopo avere trascinato foto dalla libreria la selezione si azzera, così il trascinamento successivo porta solo la foto scelta.",
        where: ["Trascinamento delle foto"],
      },
    ],
  },
  {
    version: "0.2.2",
    date: "2026-10-03",
    headline: "Il logo torna nella Home",
    items: [
      {
        title: "Corretto: logo di Album Flow nella Home",
        text: "Nel programma installato il logo in alto nella Home non si vedeva (compariva solo una cornice vuota). Ora il logo è sempre visibile.",
        where: ["Home"],
      },
    ],
  },
  {
    version: "0.2.1",
    date: "2026-10-03",
    headline: "Anteprima intera nella libreria, finestra Novità e barra della foto sempre visibile",
    items: [
      {
        title: "Foto intera al passaggio del mouse",
        text: "Le miniature della libreria sono in un riquadro fisso e le foto verticali o i panorami restano piccoli. Fermando il mouse su una miniatura per un istante compare la foto completa, più grande, con nome e dimensioni. Sparisce quando sposti il mouse, scorri o trascini.",
        where: ["Libreria in basso", "mouse sopra la miniatura"],
      },
      {
        title: "Novità dopo ogni aggiornamento",
        text: "Dopo un aggiornamento questa finestra elenca cosa è cambiato e dove trovarlo. I pulsanti nuovi portano l'etichetta «Nuovo» finché non li apri una volta. Puoi rivederla quando vuoi dalla Home.",
        where: ["Novità (Home)", "etichetta Nuovo"],
      },
      {
        title: "Corretto: barra della foto coperta dal testo",
        text: "Con un testo sopra una foto, il doppio clic sulla foto apriva la barra (Raddrizza, anteprima, blocco) ma il testo la copriva. Ora la barra sta sempre in primo piano.",
        where: ["Doppio clic sulla foto"],
      },
    ],
  },
  {
    version: "0.2.0",
    date: "2026-10-03",
    headline: "Raddrizza le foto, componi come una rivista e metti al sicuro il progetto",
    items: [
      {
        title: "Raddrizza l'orizzonte",
        text: "Nel ritaglio puoi ruotare la foto fino a 45° con una griglia a terzi per allinearla. L'ingrandimento sale da solo per non lasciare angoli vuoti.",
        where: ["Doppio clic sulla foto", "cursore «Raddrizza»", "Alt + rotella", "tasti , e ."],
      },
      {
        title: "Personalizza: sfondi a immagine",
        text: "Sfondi di serie o caricati da te, su tutto lo spread o su una sola pagina. Puoi adattarli, ripeterli a piastrella, regolarne la visibilità e applicarli a tutto l'album.",
        where: ["Personalizza", "scheda Sfondi"],
      },
      {
        title: "Personalizza: testi in stile rivista",
        text: "Testata, titolo, occhiello, testo con capolettera, citazione, didascalia, firma. Gli stili con più parti (come «Titolo») creano più box già agganciati: si spostano insieme, e con «Sgancia» ognuno torna libero. Maiusc o Ctrl + clic per riagganciarli. Con il pannello aperto le foto restano ferme.",
        where: ["Personalizza", "scheda Testo", "Sgancia", "Aggancia insieme"],
      },
      {
        title: "Quindici font open source",
        text: "Bodoni Moda, Playfair Display, Cormorant Garamond, Jost, Pinyon Script e altri, tutti inclusi e con licenza libera: il testo esce uguale in stampa. Il colore si adatta allo sfondo della pagina perché si legga.",
        where: ["Personalizza", "scheda Testo", "Carattere"],
      },
      {
        title: "La tua libreria di frasi, stili e grafiche",
        text: "Un archivio personale valido per tutti gli album: frasi da riusare, stili di testo salvati con un nome, ornamenti e logo in PNG o SVG.",
        where: ["Personalizza", "scheda Libreria"],
      },
      {
        title: "Backup su Google Drive",
        text: "Salvi il solo progetto (mai le foto) e lo riapri da un altro computer come copia, senza toccare l'album che hai. Dalla Home puoi attivare il backup automatico quando chiudi il programma.",
        where: ["Drive", "Backup su Drive alla chiusura (Home)"],
      },
      {
        title: "Ricollega le foto",
        text: "Se apri l'album su un altro computer o sposti le cartelle, le foto non trovate vengono segnalate: scegli la nuova cartella e vengono ritrovate per percorso, nome e dimensione, senza indovinare tra nomi doppi.",
        where: ["N foto non trovate · Ricollega"],
      },
      {
        title: "Anteprima grande più comoda",
        text: "Con Spazio la foto si apre sempre intera. Rotella, + e − per ingrandire, «1:1» per i pixel reali e trascinamento per spostarti: serve solo a guardare, il foglio non cambia.",
        where: ["Spazio", "1:1"],
      },
    ],
  },
];

const parse = (version: string): number[] => version.split(/[.-]/).slice(0, 3).map((part) => Number.parseInt(part, 10) || 0);

/** Confronto tra versioni «X.Y.Z»: negativo se a < b. */
export function compareVersions(a: string, b: string): number {
  const left = parse(a);
  const right = parse(b);
  for (let index = 0; index < 3; index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/** Versione di riferimento per chi aggiorna senza che il programma ricordi quale usava: la prima uscita. */
export const BASELINE_VERSION = "0.1.0";

/** Voci da mostrare a chi passa da `lastSeen` a `current` (tutte quelle in mezzo), dalla più vecchia alla più recente. */
export function releasesToShow(lastSeen: string | null, current: string, releases: readonly WhatsNewRelease[] = WHATS_NEW): WhatsNewRelease[] {
  const from = lastSeen ?? BASELINE_VERSION;
  return releases
    .filter((release) => compareVersions(release.version, from) > 0 && compareVersions(release.version, current) <= 0)
    .sort((a, b) => compareVersions(a.version, b.version));
}

/**
 * Si mostrano le novità solo a chi ha già usato il programma: al primo avvio assoluto (nessuna versione ricordata e
 * nessun album) non c'è nulla di «nuovo» da raccontare.
 */
export function shouldShowWhatsNew(lastSeen: string | null, current: string, hasAlbums: boolean, releases: readonly WhatsNewRelease[] = WHATS_NEW): boolean {
  if (lastSeen === current) return false;
  if (lastSeen === null && !hasAlbums) return false;
  return releasesToShow(lastSeen, current, releases).length > 0;
}

export const WHATS_NEW_KEY = "filex.albumFlow.lastSeenVersion";
export const FEATURES_SEEN_KEY = "filex.albumFlow.seenFeatures";

interface KeyValueStorage { getItem(key: string): string | null; setItem(key: string, value: string): void }
const defaultStorage = (): KeyValueStorage | null => { try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; } };

export function lastSeenVersion(storage: KeyValueStorage | null = defaultStorage()): string | null {
  try { const value = storage?.getItem(WHATS_NEW_KEY); return value && /^\d+\.\d+\.\d+/.test(value) ? value : null; } catch { return null; }
}

export function rememberVersion(version: string, storage: KeyValueStorage | null = defaultStorage()): void {
  try { storage?.setItem(WHATS_NEW_KEY, version); } catch { /* si mostrerà di nuovo: nessun danno */ }
}

/** Funzioni nuove già aperte almeno una volta: finché non lo fai, il pulsante porta l'etichetta «Nuovo». */
export function seenFeatures(storage: KeyValueStorage | null = defaultStorage()): string[] {
  try { const parsed = JSON.parse(storage?.getItem(FEATURES_SEEN_KEY) ?? "[]") as unknown; return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === "string") : []; } catch { return []; }
}

export function markFeatureSeen(id: string, storage: KeyValueStorage | null = defaultStorage()): string[] {
  const next = [...new Set([...seenFeatures(storage), id])];
  try { storage?.setItem(FEATURES_SEEN_KEY, JSON.stringify(next)); } catch { /* l'etichetta resterà */ }
  return next;
}
