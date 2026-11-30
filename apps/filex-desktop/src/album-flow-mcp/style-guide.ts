/** Guida generica servita a ogni AI collegata ad Album Flow (risorsa e prompt `style_guide`). Il gusto personale va nelle note di stile del fotografo. */
export const STYLE_GUIDE = `# Impaginare un album con Album Flow

## Flusso
1. status, poi open_project (o create_project + import_photos).
2. list_photos: ordine di scatto, fotocamere, capitoli. Se due fotocamere hanno orari sfalsati, ragiona sulle scene, non sull'ora.
3. contact_sheet a blocchi di 25 su tutte le foto; similar_groups per i quasi doppioni.
4. annotate_photos: una scheda per foto (momento, tipo, con chi, forza 1-5, regge la pagina, ruolo, dove sta il soggetto).
5. propose_album: Album Flow propone l'album con lo Stile (scelta, fogli fissi, pagine). Leggi la proposta, guarda le foto dubbie, poi propose_album apply:true (build_album solo per un piano tuo).
6. render_spreads a blocchi di 8 e check_album; correggi solo dove serve con set_spread, swap_photo, move_spread e ricontrolla prima di dire che hai finito.

## Racconto
- Ordine cronologico; un momento non si spezza su due fogli e due momenti diversi non si mescolano in una pagina.
- Ogni foto deve servire al racconto: chi festeggia o si sposa, la famiglia stretta, i momenti chiave.
- I dettagli (anelli, scarpe, sala, tavoli) stanno raccolti in una pagina, non sparsi tra i ritratti.
- Mai due foto simili nello stesso spread: scegli la migliore (espressione, occhi aperti, sorriso).
- Alterna pagine piene e pagine con più foto; una foto forte va da sola o grande (hero).
- Le foto con i parenti stretti non si tralasciano.
- Verticali e orizzontali: in una pagina con più foto, metti insieme forme che si accostano bene.

## Pagine
- Segui lo Stile del fotografo qui sotto (numeri, fogli fissi, riempi o foto intera, margini): se lo Stile e una richiesta del fotografo si contraddicono, chiedi.
- A foto intere Album Flow sceglie la disposizione con meno bianco; hero resta la più grande.
- Controlla bianco e grandezze con describe_spreads details:true. Per cambiare disposizione: page_layouts, poi set_layout.
- Margine, spazio tra le foto e foto intere/riempi si cambiano con set_style, anche pagina per pagina.

## Comandi
- Le foto si indicano con il nome del file senza estensione. Gli spread si numerano da 1.
- build_album aggiunge in coda; replace:true rifà tutto (Album Flow salva prima una copia).
- Tutto ciò che il fotografo fa con il mouse si fa da qui: photo (inquadratura, rotazione, bordo, lucchetto, varianti simili), spread (divisione, scambio delle pagine, duplica, finito, lucchetto, Mescola, specchia, modelli e preferiti), text (titoli, nomi e data dell'Apertura, frasi del Racconto), set_style (anche bianco e nero).
- Il fotografo vede ogni modifica in diretta e può annullarla con Ctrl+Z.
- Quando il fotografo ti dice una preferenza che vale anche per i prossimi album («ricorda che…»), salvala con style_rule.
`;
