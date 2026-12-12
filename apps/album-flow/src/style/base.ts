import { STYLE_FORMAT, STYLE_VERSION, type AlbumStyle, type Term } from "./types";

/** Vocabolario delle schede per il matrimonio: le parole che l'AI usa e che i fogli fissi riconoscono. */
export const WEDDING_VOCABULARY: AlbumStyle["vocabulary"] = {
  moments: [
    { code: "PSO", label: "preparazione sposo" },
    { code: "PSA", label: "preparazione sposa" },
    { code: "USC", label: "uscita (di casa o dalla chiesa)" },
    { code: "CER", label: "cerimonia" },
    { code: "COP", label: "ritratti di coppia" },
    { code: "RIC", label: "ricevimento" },
    { code: "DET", label: "dettagli" },
    { code: "ALT", label: "altro" },
  ],
  kinds: [
    { code: "D", label: "dettaglio" },
    { code: "R", label: "ritratto" },
    { code: "MB", label: "mezzo busto" },
    { code: "FI", label: "figura intera" },
    { code: "G", label: "gruppo" },
    { code: "A", label: "ambiente" },
  ],
  roles: ([
    ["dettaglio", "dettaglio (oggetti, non indossati)"],
    ["vestizione", "si prepara o si veste"],
    ["ritratto", "ritratto"],
    ["con-parenti", "sposi con genitori, fratelli, testimoni"],
    ["parenti", "parenti senza gli sposi"],
    ["gruppo-posa", "gruppo in posa"],
    ["spontanea", "foto spontanea"],
    ["invitati", "invitati"],
    ["bouquet-suocera", "la suocera consegna il bouquet"],
    ["ingresso", "ingresso in chiesa"],
    ["rito", "rito"],
    ["dettaglio-chiesa", "dettaglio della chiesa"],
    ["chiesa-intera", "chiesa intera dal fondo"],
    ["firme", "firme"],
    ["gruppi-altare", "sposi all'altare dopo le firme"],
    ["uscita-chiesa", "uscita dalla chiesa"],
    ["rinfresco", "rinfresco sul sagrato"],
    ["coppia", "ritratti della coppia"],
    ["ricevimento", "arrivo al ricevimento"],
    ["ballo", "ballo"],
    ["torta", "torta"],
    ["brindisi", "brindisi"],
    ["festa", "festa"],
  ] as const).map(([code, label]): Term => ({ code, label })),
};

/**
 * Lo Stile da cui parte chi compra il connettore: numeri larghi, pochi fogli fissi comuni a quasi tutti i fotografi,
 * nessuna regola personale. Si adatta con i suoi album finiti e con le sue correzioni.
 */
export const BASE_STYLE: AlbumStyle = {
  format: STYLE_FORMAT,
  version: STYLE_VERSION,
  id: "base-matrimonio",
  name: "Matrimonio (base)",
  event: "matrimonio",
  updatedAt: "2026-11-30T00:00:00.000Z",
  sheet: { widthCm: 40, heightCm: 30 },
  size: { spreads: { min: 40, target: 45, max: 55 }, photosPerSpread: { min: 3.5, target: 4.5, max: 5.5 }, selectionShare: { min: 0.35, target: 0.45, max: 0.55 } },
  rhythm: { photosPerSpread: [5, 6, 2, 4, 7, 3, 5, 2, 6], lightMaxPhotos: 2, lightInARow: 1 },
  chapters: [
    { id: "apertura", title: "Apertura", moments: [], spreads: { min: 1, max: 1 }, note: "testo a sinistra, una foto forte a destra" },
    { id: "casa-sposo", title: "Casa sposo", moments: ["PSO"], spreads: { min: 5, max: 9 } },
    { id: "casa-sposa", title: "Casa sposa", moments: ["PSA", "USC"], spreads: { min: 8, max: 16 } },
    { id: "chiesa", title: "Chiesa", moments: ["CER", "USC", "RIC"], spreads: { min: 8, max: 12 } },
    { id: "esterni", title: "Esterni", moments: ["COP"], spreads: { min: 6, max: 12 }, photosPerSpread: 3 },
    { id: "ristorante", title: "Ristorante", moments: ["RIC"], spreads: { min: 6, max: 10 } },
  ],
  scenes: { pauseSeconds: 120, basePhotos: 4, photosPerMinute: 0.7, maxGrowth: 0.5 },
  similar: { neverApart: true, coupleVariants: 1 },
  pages: { singlePhoto: "fill", multiPhoto: "fit", fullSheetShare: { min: 0.1, max: 0.3 }, fullSheetPhotos: { min: 2, max: 12 }, marginCm: 0, gapCm: 0.2, maxSingleVertical: 2, mono: "delivered-only", preferredShapes: [] },
  scoring: { minStrength: 3, roleBonus: { "con-parenti": 0.5, ballo: 0.3 } },
  fixedSheets: [
    { id: "casa-sposo-dettagli", title: "Dettagli e ritratto dello sposo", chapter: "casa-sposo", anchor: { at: "start" }, left: { roles: ["dettaglio"], min: 2, max: 6, varyKinds: true }, right: { roles: ["vestizione", "ritratto"], max: 2 } },
    { id: "casa-sposa-dettagli", title: "Dettagli e ritratto della sposa", chapter: "casa-sposa", anchor: { at: "start" }, left: { roles: ["dettaglio"], min: 2, max: 6, varyKinds: true }, right: { roles: ["vestizione", "ritratto"], max: 2 } },
    { id: "chiesa-firme", title: "Firme e gruppi all'altare", chapter: "chiesa", anchor: { after: "rito" }, left: { roles: ["firme"], max: 6 }, right: { roles: ["gruppo-posa", "con-parenti"], kinds: ["G"], max: 4 } },
  ],
  vocabulary: WEDDING_VOCABULARY,
  rules: [
    { id: "base-racconto", text: "Ogni foto racconta gli sposi o la loro famiglia; le foto di soli invitati solo se servono al racconto.", source: "base", date: "2026-11-30" },
    { id: "base-dettagli", text: "I dettagli stanno raccolti in una pagina, non sparsi tra i ritratti.", source: "base", date: "2026-11-30" },
    { id: "base-simili", text: "Mai due foto quasi uguali nello stesso spread: si sceglie la migliore.", source: "base", date: "2026-11-30" },
  ],
};
