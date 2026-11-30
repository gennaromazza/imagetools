import { z } from "zod";

/**
 * Strumenti MCP di Album Flow. Le descrizioni sono brevi (ogni parola costa token all'AI a ogni richiesta) e dicono cosa
 * restituisce lo strumento. Le foto si indicano con il nome del file senza estensione (es. DSCF1234); spread e indici
 * sono numerati da 1 come in describe_spreads.
 */

const refs = z.array(z.string().min(1)).min(1);
const pageName = z.enum(["left", "right", "full"]).describe("left/right per le doppie divise, full per il foglio intero");
const page = z.array(z.string().min(1)).min(1).max(12);

const spread = z.object({
  left: page.optional().describe("Foto della pagina sinistra, in ordine di lettura"),
  right: page.optional().describe("Foto della pagina destra"),
  full: page.optional().describe("Foto su tutto il foglio (al posto di left/right)"),
  hero: z.array(z.string()).max(2).optional().describe("Protagonista: al più una per pagina, prende la cella più grande"),
}).strict();

const note = z.object({
  ref: z.string().min(1),
  moment: z.string().describe("PSO, PSA, USC, CER, COP, RIC, DET, ALT o un'altra sigla del lavoro"),
  kind: z.string().describe("D dettaglio, R ritratto, MB mezzo busto, FI figura intera, G gruppo, A ambiente"),
  expression: z.string().describe("Cosa succede e con chi"),
  strength: z.number().int().min(1).max(5),
  full: z.boolean().describe("Regge una pagina da sola"),
  role: z.string(),
  subject: z.enum(["sx", "c", "dx"]),
  notes: z.string(),
}).strict();

export const TOOL_DEFINITIONS = {
  status: { description: "Stato di Album Flow: progetto aperto, numero di foto, spread, capitoli e schede.", inputSchema: {} },
  list_projects: { description: "Elenco dei progetti di Album Flow (nome, foto, spread, fase).", inputSchema: {} },
  open_project: { description: "Apre un progetto per nome (anche parziale) o da un file .filex-album.json.", inputSchema: { name: z.string().min(1) } },
  create_project: { description: "Crea un progetto vuoto e lo apre. Facoltativi: misura della pagina (la doppia è larga il doppio) e stile delle foto.", inputSchema: { name: z.string().min(1), pageWidthCm: z.number().min(5).max(100).optional(), pageHeightCm: z.number().min(5).max(100).optional(), fill: z.boolean().optional().describe("true = le foto riempiono la cella (ritaglio), false = foto intere"), paddingCm: z.number().min(0).max(5).optional(), gapCm: z.number().min(0).max(3).optional() } },
  list_folder: { description: "Conta le foto di una cartella e delle sottocartelle (solo lettura).", inputSchema: { path: z.string().min(1) } },
  import_photos: { description: "Importa nel progetto aperto le foto di una cartella; salta i doppioni. Facoltativo: capitolo di destinazione.", inputSchema: { path: z.string().min(1), chapter: z.string().optional(), subfolders: z.boolean().optional() } },
  set_chapters: { description: "Crea, rinomina e ordina i capitoli e vi assegna foto. L'ordine dell'elenco è l'ordine dei capitoli.", inputSchema: { chapters: z.array(z.object({ title: z.string().min(1), refs: z.array(z.string()).optional() }).strict()).min(1) } },
  list_photos: { description: "Una riga per foto in ordine di scatto: rif|ora|fotocamera|forma|stelle|capitolo|simili|usata|scheda.", inputSchema: { chapter: z.string().optional(), unusedOnly: z.boolean().optional(), from: z.number().int().min(0).optional(), count: z.number().int().min(1).optional() } },
  contact_sheet: { description: "Provino JPEG di 25 foto numerate con il nome e l'ora, in ordine di scatto (from/count) o per nome (refs).", inputSchema: { refs: z.array(z.string()).max(25).optional(), from: z.number().int().min(0).optional(), count: z.number().int().min(1).max(25).optional() } },
  view_photos: { description: "Fino a 6 foto più grandi, per decidere tra foto simili o controllare un dettaglio.", inputSchema: { refs: z.array(z.string().min(1)).min(1).max(6) } },
  similar_groups: { description: "Gruppi di foto simili trovati da Album Flow; * = consigliata, + = già nell'album.", inputSchema: {} },
  annotate_photos: { description: "Salva nel progetto le schede delle foto (anche molte insieme): restano per i ritocchi.", inputSchema: { notes: z.array(note).min(1) } },
  build_album: { description: "Impagina: un elenco di spread con le foto di ogni pagina. Aggiunge in coda; replace:true sostituisce tutto (con copia di sicurezza).", inputSchema: { spreads: z.array(spread).min(1), replace: z.boolean().optional() } },
  insert_spread: { description: "Inserisce spread prima della posizione at (1 = all'inizio).", inputSchema: { at: z.number().int().min(1), spreads: z.array(spread).min(1) } },
  set_spread: { description: "Rifà uno spread. Serve la revisione letta con describe_spreads: se nel frattempo è cambiato, rileggi. Gli spread finiti o bloccati non si toccano.", inputSchema: { index: z.number().int().min(1), revision: z.string().min(1), spread } },
  move_spread: { description: "Sposta uno spread dalla posizione from alla posizione to. Serve la revisione dello spread letta con describe_spreads.", inputSchema: { from: z.number().int().min(1), to: z.number().int().min(1), revision: z.string().min(1) } },
  remove_spread: { description: "Toglie spread dall'album (le foto restano in libreria; copia di sicurezza prima). Per ognuno numero e revisione letta con describe_spreads.", inputSchema: { spreads: z.array(z.object({ index: z.number().int().min(1), revision: z.string().min(1) }).strict()).min(1) } },
  swap_photo: { description: "Sostituisce nell'album la foto out con la foto in, nella stessa cella.", inputSchema: { out: z.string().min(1), in: z.string().min(1) } },
  describe_spreads: { description: "Una riga per spread: numero, revisione e foto di ogni pagina; details:true aggiunge il bianco della pagina e la quota di ogni foto.", inputSchema: { from: z.number().int().min(1).optional(), count: z.number().int().min(1).optional(), details: z.boolean().optional() } },
  page_layouts: { description: "Le disposizioni possibili di una pagina (stesse foto), dalla meno bianca: numero, bianco e quota di ogni foto.", inputSchema: { index: z.number().int().min(1), page: pageName } },
  set_layout: { description: "Applica a una pagina la disposizione numero layout di page_layouts. Serve la revisione dello spread.", inputSchema: { index: z.number().int().min(1), page: pageName, layout: z.number().int().min(1), revision: z.string().min(1) } },
  set_style: { description: "Margine, spazio tra le foto e foto intere/riempi su uno spread (from), un intervallo (from-to) o tutto l'album (senza from/to/page: vale anche per le pagine nuove). Non tocca spread finiti o bloccati.", inputSchema: { from: z.number().int().min(1).optional(), to: z.number().int().min(1).optional(), page: pageName.optional(), fill: z.boolean().optional().describe("true = riempi la cella ritagliando, false = foto intere"), marginCm: z.number().min(0).max(10).optional(), gapCm: z.number().min(0).max(3).optional(), mono: z.boolean().optional().describe("bianco e nero") } },
  photo: {
    description: "Una foto impaginata: frame (zoom 1-6, cx/cy 0-1 centro, angle ±45), reset, rotate (quarter 1|-1, vale in tutto l'album), border (cm 0-1.5 o null, color #rrggbb), lock, variants (foto simili libere), use_variant. Restituisce lo stato della foto.",
    inputSchema: {
      ref: z.string().min(1),
      action: z.enum(["frame", "reset", "rotate", "border", "lock", "variants", "use_variant"]),
      zoom: z.number().optional(), cx: z.number().optional(), cy: z.number().optional(), angle: z.number().optional(),
      quarter: z.union([z.literal(1), z.literal(-1)]).optional(),
      cm: z.number().nullable().optional(), color: z.string().nullable().optional(),
      locked: z.boolean().optional(),
      variant: z.string().optional(),
    },
  },
  spread: {
    description: "Uno spread: split (mode full|half|third|two-thirds), swap_pages, duplicate, done, lock (scope left|right|all), shuffle, mirror (axis horizontal|vertical), templates (preferiti e modelli del fotografo), apply_template (id), save_favorite. Serve revision, tranne done, lock e templates. Restituisce la riga di describe_spreads.",
    inputSchema: {
      index: z.number().int().min(1),
      action: z.enum(["split", "swap_pages", "duplicate", "done", "lock", "shuffle", "mirror", "templates", "apply_template", "save_favorite"]),
      revision: z.string().optional(), page: pageName.optional(),
      mode: z.enum(["full", "half", "third", "two-thirds"]).optional(),
      done: z.boolean().optional(), scope: z.enum(["left", "right", "all"]).optional(), locked: z.boolean().optional(),
      direction: z.union([z.literal(1), z.literal(-1)]).optional(), axis: z.enum(["horizontal", "vertical"]).optional(),
      id: z.string().optional(), name: z.string().max(60).optional(),
    },
  },
  text: {
    description: "Testi: presets (stili), add (text, page, preset, y 0-1), edit (id, text o preset), remove (id), phrase (frase del Racconto adatta alla pagina). Gli id dei testi sono in describe_spreads details. Niente versi di canzoni.",
    inputSchema: {
      action: z.enum(["presets", "add", "edit", "remove", "phrase"]),
      index: z.number().int().min(1).optional(), revision: z.string().optional(), page: pageName.optional(),
      text: z.string().max(2000).optional(), preset: z.string().optional(), y: z.number().optional(), id: z.string().optional(),
    },
  },
  render_spreads: { description: "Anteprima JPEG degli spread disegnati da Album Flow (fino a 8 per immagine), per controllarsi.", inputSchema: { from: z.number().int().min(1), count: z.number().int().min(1).max(8).optional() } },
  check_album: { description: "Problemi dell'album: tecnici (foto ripetute o non usate, simili, risoluzione, bianco) e rispetto allo Stile (fogli fissi spuntati, numeri, chi è grande, persone e dettagli mescolati, riempi, ordine).", inputSchema: {} },
  propose_album: { description: "Album Flow propone l'album dalle schede e dallo Stile: una riga per doppia con il perché; apply:true lo impagina (replace:true sostituisce tutto, con copia di sicurezza).", inputSchema: { apply: z.boolean().optional(), replace: z.boolean().optional() } },
  style_profile: { description: "Lo Stile del fotografo usato dal progetto (numeri, fogli fissi, regole) e gli Stili disponibili.", inputSchema: {} },
  use_style_profile: { description: "Il progetto aperto usa lo Stile indicato (id da style_profile).", inputSchema: { id: z.string().min(1) } },
  style_rule: { description: "Insegna allo Stile in uso una regola detta dal fotografo (add) o ne toglie una (remove: id); restituisce le regole.", inputSchema: { add: z.string().min(1).max(1000).optional(), remove: z.string().min(1).optional() } },
  import_style_profile: { description: "Importa uno Stile da un file .filex-stile.json; replace:true sostituisce quello con lo stesso id.", inputSchema: { path: z.string().min(1), replace: z.boolean().optional() } },
} as const;

export type ToolName = keyof typeof TOOL_DEFINITIONS;
export const TOOL_NAMES = Object.keys(TOOL_DEFINITIONS) as ToolName[];
