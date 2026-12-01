# Album Flow — controllo ortografico italiano e data dell'evento

Data: 2026-12-01 · Stato: proposta in attesa di approvazione

## Perché

- **Ortografia.** Nei testi delle pagine, nei caroselli e nei dialoghi gli errori di battitura finiscono stampati nell'album o pubblicati sui social.
- **Data.** Nella prima pagina si sceglie spesso un template di testo che contiene una data. I template portano date d'esempio fisse («26 settembre 2026», «26.09.2026», «Matrimonio · Primavera 2026», «Con amore · 2026»): si rischia di sbagliare la data o di lasciare quella del template. Le foto dicono quasi sempre qual è il giorno giusto, ma non sempre uno solo: un'anteprima o un servizio pre-evento ha una data diversa, quindi il programma deve **mostrare le date trovate e far scegliere quella decisiva**.

## Obiettivi

1. Parole sbagliate sottolineate in italiano in ogni campo di scrittura di Album Flow, con suggerimenti e «Aggiungi al dizionario» dal tasto destro, su Windows e macOS.
2. Una «Data dell'evento» del progetto, scelta fra i giorni trovati nelle foto (e nel nome della cartella), che compila i template con data nel loro formato.
3. Un avviso non bloccante quando un testo dell'album contiene una data diversa da quella dell'evento, con correzione a un clic.

**Non obiettivi:** grammatica e stile; altre lingue oltre l'italiano; correzione automatica senza clic; controllo ortografico negli altri tool della Suite (si può estendere dopo).

**Anti-obiettivi:** un avviso che blocca l'esportazione; un avviso che ritorna dopo che il fotografo ha detto «va bene così»; sostituire da solo una data scritta dal fotografo.

## Approcci considerati

### Ortografia
- **Scelto — correttore integrato di Electron.** I campi sono tutti `textarea`/`input` nativi: Chromium li sottolinea da solo. Basta impostare la lingua e costruire il menu del tasto destro nel processo principale. Nessun nuovo canale IPC, nessuna modifica a `@photo-tools/desktop-contracts`.
- Scartato — nspell + Hunspell it_IT: il dizionario italiano in nspell è lento e pesa molta memoria; una `textarea` non può sottolineare singole parole (servirebbe un livello sovrapposto per ogni campo); il dizionario è GPL e andrebbe incluso nel pacchetto.

### Data
- **Scelto — A. «Data dell'evento» del progetto** che compila i template e controlla i testi.
- Scartato — B. solo controllo dei testi: non compila nulla, la data va riscritta a mano.
- Scartato — C. riquadro data solo sul testo selezionato: la data vale per un testo, non per l'album.

## Design — ortografia

- `apps/filex-desktop/src/main.ts`, in `createMainWindow`, solo quando il tool è `album-flow`:
  - `session.defaultSession.setSpellCheckerLanguages(["it-IT"])` su Windows/Linux (su macOS è il correttore di sistema e la lingua la riconosce lui; la chiamata lì non ha effetto e va saltata).
  - `webContents.on("context-menu")`: se `params.isEditable`, menu italiano costruito da una funzione pura in un modulo nuovo `edit-context-menu.ts`: fino a 5 suggerimenti (`replaceMisspelling`), «Aggiungi al dizionario» (`session.addWordToSpellCheckerDictionary`), separatore, Annulla, Ripeti, Taglia, Copia, Incolla, Seleziona tutto. Senza parola sbagliata solo le voci di modifica. Fuori dai campi non compare nulla (i menu propri di Album Flow restano quelli).
  - Il modulo nuovo va nella whitelist `files` di `electron-builder.config.mjs` e nel test di chiusura delle dipendenze (regola AGENTS.md).
- In Album Flow `spellCheck={false}` sui campi dove il controllo è rumore: numeri (DPI, abbondanza, angolo, misure), ricerca, colori esadecimali, percorsi.
- **Limite noto, da verificare:** su Windows Electron scarica il dizionario Hunspell dai server Google al primo uso e lo tiene in cache; un PC mai collegato a internet non ha il controllo finché non si collega. Se la prova mostra che serve, si valuta di includere il dizionario nel pacchetto (`setSpellCheckerDictionaryDownloadURL`).

## Design — data dell'evento

### Dati
- `AlbumProjectV2.eventDate?: string` (`YYYY-MM-DD`, giorno locale). Assente = non ancora scelta.
- `AlbumProjectV2.eventDateIgnored?: string[]`: chiavi «testo + data trovata» per cui il fotografo ha scelto «Va bene così».
- `AlbumAssetV2.cameraModel?: string`: salvato all'importazione (lo restituisce già `readCaptureTimes`). I progetti esistenti ne sono privi: funziona tutto, manca solo l'indizio «orologio sfasato».
- Campi opzionali: i progetti vecchi si aprono come prima; la portabilità (`portability.ts`) li conserva.

### Indizi (modulo puro `src/model/eventDate.ts`)
1. **Giorni di scatto** dall'EXIF (`captureTimeMs`, ora locale). Gli scatti fra 00:00 e 04:59 contano per il giorno prima se quel giorno ha scatti (le feste finiscono dopo mezzanotte). Per ogni giorno: numero di foto, prima e ultima ora, fotocamere, 3 foto d'esempio.
2. **Orologio sfasato:** se una fotocamera ha scatti solo su un giorno adiacente (±1) a quello in cui scattano le altre, e in quegli orari, il giorno viene segnato «probabilmente orologio della X-T3 indietro di un giorno» e conteggiato nel giorno principale.
3. **Nome della cartella** (ultimi tre livelli di `sourceFolderPath`): `2026-11-04`, `2026_11_04`, `20261104`, `04-11-2026`, `04.11.2026`, `04_11_2026`, `4 novembre 2026`, `4 nov 2026`. Solo date esistenti con anno 1990–2100.
4. **Date dei file** (`createdAt`): indizio debole, usato solo per le foto senza EXIF.

**Suggerimento:** il giorno della cartella se coincide con un giorno di scatto, altrimenti il giorno con più foto. I candidati sono sempre tutti visibili.

### Interfaccia
- **Riquadro «Data dell'evento»** nel pannello dei testi, sopra i template: mostra la data scelta («Sabato 26 settembre 2026») oppure «Da scegliere»; pulsante «Cambia».
- **Scelta della data** (si apre da «Cambia», oppure la prima volta che si inserisce un template con data se le date trovate sono più di una):

  ```
  Quale giorno è l'evento?
  ● Sabato 26 settembre 2026   412 foto · 14:02–01:30 · come la cartella   [▫▫▫]
  ○ Giovedì 10 settembre 2026   38 foto · 17:10–18:40 · anteprima?          [▫▫▫]
  ○ Venerdì 25 settembre 2026   61 foto · orologio X-T3 indietro di un giorno?
  ○ Un'altra data…  [__/__/____]
                                                     [Annulla]  [Usa questa data]
  ```
  Con un solo giorno chiaro la data viene usata subito e resta modificabile da «Cambia».
- **Template con data:** all'inserimento le date d'esempio vengono sostituite con quella dell'evento nello stesso formato: «26 settembre 2026», «26.09.2026», «2026», «Primavera 2026» (stagione meteorologica: marzo–maggio primavera, ecc.). Gli orari («16.30») non vengono toccati.
- **Controllo dei testi:** si cercano le date in tutti i testi delle pagine (stessi formati, più `26/09/2026` e l'anno da solo). Se una data è diversa da quella dell'evento compare, nel riquadro e nel dialogo di esportazione, un avviso non bloccante: «Pagina 1: "26 settembre 2025" — l'evento è il 26 settembre 2026 (412 foto, cartella)» con «Correggi» (sostituisce mantenendo il formato), «Mostra» (va al testo), «Va bene così». Se la data dell'evento non è scelta e i testi contengono date, il riquadro invita a sceglierla.
- Testi dei caroselli social: fuori dal controllo date in questa versione (hanno spesso date diverse, es. «ieri»); il controllo ortografico invece li copre.

## Test e verifica

- Test unitari: indizi e suggerimento (anteprima, oltre mezzanotte, orologio sfasato, cartella in tutti i formati, nessun EXIF), riconoscimento e sostituzione delle date nei testi (inclusi orari da non toccare), template compilati, menu del tasto destro (funzione pura).
- Ogni test nuovo ha il suo script `test:*` alla radice, è in `test:album-flow-all` ed è registrato nella categoria Album Flow della Dev Console con descrizione.
- `npx tsc --noEmit -p apps/album-flow/tsconfig.json`, typecheck della Dev Console, `npm run test:album-flow-all`.
- Prova nell'anteprima: scelta della data con un progetto di prova; ortografia nell'app Electron in sviluppo (`dev:album-flow`).

## Lasciato a chi costruisce

Testi esatti dei pulsanti oltre a quelli indicati, aspetto grafico del riquadro nello stile FileX, soglie fini (quante foto rendono un giorno «candidato»: proposta ≥ 5 foto o ≥ 2%).
