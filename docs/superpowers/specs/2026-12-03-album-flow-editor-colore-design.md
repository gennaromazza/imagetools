# Album Flow — finestra «Colore» (primo passo dell'editor stile Lightroom)

## Perché
Il fotografo spesso in Album Flow fa solo il colore (look da preset + ritocchi). Oggi il Ritocco colore è un popover dentro la barra della foto:
nascosto, piccolo, e affolla la barra sugli schermi piccoli. L'obiettivo di lungo periodo è un editor stile Lightroom, costruito per gradi.

## Obiettivi
- Pulsante **«Colore»** in fondo alla colonna sinistra (dopo «Scambia le due pagine»), sempre visibile. Apre la foto selezionata;
  se nessuna foto è selezionata, la prima dello spread.
- Finestra a tutto schermo: foto grande a sinistra, pannelli a destra come Lightroom: **Base**, **Color grading**, **Mixer colori**, **Look**, poi
  Abbina allo spread, Applica a, File originale. Frecce ← → (e pulsanti) per passare alle altre foto dello stesso spread; tieni premuto «Prima» per l'originale.
- **«Applica a:» Pagina sinistra · Pagina destra · Tutto lo spread** (le pagine solo se lo spread è diviso). Copia look e intensità; con
  «anche le regolazioni» copia anche Base, Color grading e Mixer.
- Nuove correzioni: **Luci**, **Ombre** (Base), **Color grading** (tonalità + saturazione per ombre, mezzitoni, luci; luminosità preservata),
  **Mixer colori** (tonalità, saturazione, luminanza per 8 colori: rossi, arancioni, gialli, verdi, acqua, blu, viola, magenta).
- Il pulsante del colore esce dalla barra sopra la foto.

## Non obiettivi
Maschere per zona, curve, nitidezza; scrittura sul file delle nuove correzioni (con Luci/Ombre/Grading/Mixer attivi «Salva sul file» si spegne,
come già con il look); nessun cambio al processo desktop.

## Approcci considerati
- A (scelto dall'utente): finestra su una foto alla volta, con applica a pagine/spread. Libera la barra della foto.
- Finestra sullo spread intero: scartata, non risolve lo spazio.
- Pannello laterale fisso: scartato, ruba spazio sugli schermi piccoli.

## Come (scelte tecniche)
- Nuovo campo opzionale `AlbumAssetV2.colorTone?: PhotoColorTone` (luci, ombre, grading, mixer). `PhotoColorAdjust` resta lineare e invariato:
  abbinamento allo spread e scrittura sul file non cambiano.
- Le correzioni non lineari e il look si fondono in **una LUT 3D 33³ calcolata per foto** (look mescolato all'intensità → tono). Stessa resa a schermo
  (tela → immagine sovrapposta) e nell'esportazione (data URL incorporata). I cursori lineari restano il filtro SVG sopra, come oggi.
- Ordine: look → luci/ombre → color grading → mixer colori → cursori lineari.
- Validazione nel lettore del file album; fuzz e invarianti aggiornati.
