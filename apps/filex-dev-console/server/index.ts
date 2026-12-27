import express from "express";
import cors from "cors";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { DEV_TOOLS, SUITE_TOOL, type DevTool } from "./tools.js";
import { PKG_DIR, ROOT, focusElectronWindow, getManagedPid, getPortProcess,readLog, startProcess, stopProcess, stopAllProcesses, stopPortProcess, isPortOpen, isRunning, listRunning } from "./processes.js";
import { execFileHidden } from "./hidden-exec.js";
import { registerSupportRoutes } from "./support.js";

const execFileP = execFileHidden;
const NODE = process.execPath;
const PORT = Number(process.env.FILEX_CONSOLE_PORT ?? 4390);
const HOST = "127.0.0.1";
const NPM_COMMAND = process.platform === "win32" ? "npm.cmd" : "npm";
const SUITE_RELEASE_ID = "release-suite";
const SUITE_RELEASE_BAT = join(ROOT, "release-filex-suite.bat");
const COMPONENT_PREPARE_SCRIPT = join(ROOT, "scripts", "prepare-component-release.mjs");
const COMPONENT_VALIDATE_SCRIPT = join(ROOT, "scripts", "validate-component-release.mjs");
const PROJECT_AUDIT_ID = "project-health";
const SUITE_CHANGELOG_PATH = join(ROOT, "CHANGELOG.md");

const COMPONENT_RELEASES = [
  { id: "photo-selector-app", label: "Image Select Pro", packagePath: "apps/photo-selector-app/package.json", artifactPrefix: "Image-Select-Pro", minSuiteVersion: "0.1.26" },
  { id: "image-party-frame", label: "Image Party Frame", packagePath: "apps/image-party-frame/package.json", artifactPrefix: "Image-Party-Frame", minSuiteVersion: "0.1.26" },
  { id: "batch-print-layout", label: "Print Flow", packagePath: "apps/batch-print-layout/package.json", artifactPrefix: "Batch-Print-Layout", minSuiteVersion: "0.1.26" },
  { id: "id-photo", label: "FileX ID Photo", packagePath: "apps/id-photo/package.json", artifactPrefix: "FileX-ID-Photo", minSuiteVersion: "0.1.61" },
  { id: "archivio-flow", label: "Archivio Flow", packagePath: "apps/archivio-flow/package.json", artifactPrefix: "Archivio-Flow", minSuiteVersion: "0.1.26" },
  { id: "image-converter", label: "Image Converter", packagePath: "apps/image-converter/package.json", artifactPrefix: "Image-Converter", minSuiteVersion: "0.1.26" },
  { id: "image-file-finder", label: "Trova Foto da Lista", packagePath: "apps/image-file-finder/package.json", artifactPrefix: "Trova-Foto-da-Lista", minSuiteVersion: "0.1.26" },
  { id: "album-flow", label: "Album Flow", packagePath: "apps/album-flow/package.json", artifactPrefix: "FileX-Album-Flow", minSuiteVersion: "0.1.64" },
  { id: "cache-sweep", label: "FileX Adobe Cleaner", packagePath: "apps/cache-sweep/package.json", artifactPrefix: "FileX-Adobe-Cleaner", minSuiteVersion: "0.1.28" },
  { id: "filex-send", label: "FileX Send", packagePath: "apps/filex-send/package.json", artifactPrefix: "FileX-Send", minSuiteVersion: "0.1.31" },
  { id: "backup-guard", label: "FileX Backup Guard", packagePath: "apps/backup-guard/package.json", artifactPrefix: "FileX-Backup-Guard", minSuiteVersion: "0.1.33" },
] as const;

type ComponentReleaseId = typeof COMPONENT_RELEASES[number]["id"];

interface ComponentWorkflowRun {
  id: string;
  url: string | null;
  status: string;
  conclusion: string | null;
}

const componentWorkflowRuns = new Map<ComponentReleaseId, { requestedAt: number; runId: string | null }>();

interface ReleaseQueueItem {
  id: string;
  component: ComponentReleaseId;
  version: string;
  status: "pending" | "running" | "success" | "error";
  workflow: ComponentWorkflowRun | null;
  error: string | null;
}

let releaseQueue: ReleaseQueueItem[] = [];
let releaseQueueRunning = false;

function componentReleaseById(value: string): typeof COMPONENT_RELEASES[number] | null {
  return COMPONENT_RELEASES.find((component) => component.id === value) ?? null;
}

function validComponentVersion(value: unknown): string | null {
  const version = String(value ?? "").trim();
  return /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u.test(version) ? version : null;
}

async function readLatestSuiteChangelogVersion(): Promise<string | null> {
  const changelog = await readFile(SUITE_CHANGELOG_PATH, "utf8");
  const match = changelog.match(/^## \d{4}-\d{2}-\d{2} - FileX Suite (\d+\.\d+\.\d+)\s*$/mu);
  return match?.[1] ?? null;
}

function compareSuiteVersions(left: string, right: string): number {
  const leftParts = left.split(".").map(Number);
  const rightParts = right.split(".").map(Number);
  for (let index = 0; index < 3; index += 1) {
    const difference = leftParts[index] - rightParts[index];
    if (difference !== 0) return difference;
  }
  return 0;
}

function releaseBlockingChanges(statusOutput: string): string[] {
  return statusOutput
    .split(/\r?\n/u)
    .filter(Boolean)
    .map((line) => line.slice(3).trim())
    // Il pannello locale non viene incluso nell'artefatto di un tool: una sua
    // modifica non deve impedire di distribuire il codice gia' su origin/main.
    .filter((path) => !path.startsWith("apps/filex-dev-console/"));
}

function componentChangedFiles(changes: string[], packagePath: string): string[] {
  const componentRoot = packagePath.replace(/package\.json$/u, "");
  return changes.filter((path) => path === packagePath || path.startsWith(componentRoot));
}

function componentReleaseFiles(
  changes: string[],
  componentId: ComponentReleaseId,
  metadataOwners: ReadonlySet<ComponentReleaseId> = new Set(),
  includeInfrastructure = false,
): string[] {
  const component = componentReleaseById(componentId);
  if (!component) return [];
  const own = componentChangedFiles(changes, component.packagePath);
  if (metadataOwners.has(componentId)) own.push(...changes.filter((path) => path === "CHANGELOG.md" || path === "apps/filex-desktop/release-notes.json"));
  if (componentId === "filex-send") own.push(...changes.filter((path) => path === "apps/filex-cloud-functions/src/index.ts"));
  if (includeInfrastructure) own.push(...changes.filter((path) => path.startsWith("apps/filex-dev-console/") || path === ".github/workflows/windows-release.yml" || path === "scripts/prepare-component-release.mjs" || path === "scripts/validate-component-release.mjs"));
  return [...new Set(own)];
}

async function readHeadFile(path: string): Promise<string | null> {
  try {
    const { stdout } = await execFileP("git", ["show", `HEAD:${path}`], { cwd: ROOT, timeout: 5_000, maxBuffer: 2_000_000 });
    return stdout;
  } catch {
    return null;
  }
}

async function componentMetadataOwners(changes: string[]): Promise<Set<ComponentReleaseId>> {
  const owners = new Set<ComponentReleaseId>();
  const notesPath = "apps/filex-desktop/release-notes.json";
  if (changes.includes(notesPath)) {
    const [currentRaw, headRaw] = await Promise.all([readFile(join(ROOT, notesPath), "utf8"), readHeadFile(notesPath)]);
    const current = JSON.parse(currentRaw) as Record<string, unknown>;
    const head = headRaw ? JSON.parse(headRaw) as Record<string, unknown> : {};
    for (const component of COMPONENT_RELEASES) {
      if (JSON.stringify(current[component.id] ?? null) !== JSON.stringify(head[component.id] ?? null)) owners.add(component.id);
    }
  }
  if (changes.includes("CHANGELOG.md")) {
    const [current, head] = await Promise.all([readFile(SUITE_CHANGELOG_PATH, "utf8"), readHeadFile("CHANGELOG.md")]);
    for (const component of COMPONENT_RELEASES) {
      const pkg = JSON.parse(await readFile(join(ROOT, component.packagePath), "utf8")) as { version?: unknown };
      const version = validComponentVersion(pkg.version);
      if (version && changelogEntry(current, component.label, version) !== changelogEntry(head ?? "", component.label, version)) owners.add(component.id);
    }
  }
  return owners;
}

function changelogEntry(changelog: string, label: string, version: string): string | null {
  const header = new RegExp(`^## \\d{4}-\\d{2}-\\d{2} - ${escapeRegExp(label)} ${escapeRegExp(version)}$`, "mu");
  const match = header.exec(changelog);
  if (!match) return null;
  const next = changelog.indexOf("\n## ", match.index + match[0].length);
  return changelog.slice(match.index, next < 0 ? undefined : next).trim();
}

async function readComponentReleasePreparation(component: typeof COMPONENT_RELEASES[number], version: string | null) {
  if (!version) return { prepared: false, issues: ["Versione non valida."] };
  const [changelog, releaseNotesRaw] = await Promise.all([
    readFile(SUITE_CHANGELOG_PATH, "utf8"),
    readFile(join(ROOT, "apps", "filex-desktop", "release-notes.json"), "utf8"),
  ]);
  const issues: string[] = [];
  const header = new RegExp(`^## \\d{4}-\\d{2}-\\d{2} - ${escapeRegExp(component.label)} ${escapeRegExp(version)}$`, "mu");
  if (!header.test(changelog)) issues.push(`Changelog mancante per ${component.label} ${version}.`);
  const releaseNotes = JSON.parse(releaseNotesRaw) as Record<string, Record<string, unknown>>;
  const notes = releaseNotes?.[component.id]?.[version];
  if (!Array.isArray(notes) || notes.length === 0 || notes.some((item) => typeof item !== "string" || !item.trim())) issues.push(`Note catalogo mancanti per ${component.label} ${version}.`);
  return { prepared: issues.length === 0, issues };
}

function escapeRegExp(value: string): string { return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"); }

async function runComponentPreflight(component: typeof COMPONENT_RELEASES[number], version: string): Promise<string> {
  const { stdout } = await execFileP(NODE, [COMPONENT_VALIDATE_SCRIPT, component.id, version], { cwd: ROOT, timeout: 15_000 });
  return stdout.trim();
}

function parseStatusPaths(statusOutput: string): string[] {
  return statusOutput.split(/\r?\n/u).filter(Boolean).map((line) => line.slice(3).trim());
}

function componentFromPath(path: string): ComponentReleaseId | "suite" | null {
  if (path === "CHANGELOG.md" || path === "apps/filex-desktop/release-notes.json") return null;
  if (path.startsWith("apps/filex-desktop/")) return "suite";
  return COMPONENT_RELEASES.find((component) => path === component.packagePath || path.startsWith(component.packagePath.replace(/package\.json$/u, "")))?.id ?? null;
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function componentVersionAlreadyPublished(
  component: typeof COMPONENT_RELEASES[number],
  version: string | null,
): Promise<boolean> {
  if (!version) return false;
  const { stdout: componentTag } = await execFileP(
    "git",
    ["ls-remote", "--tags", "origin", `refs/tags/${component.id}-v${version}`],
    { cwd: ROOT, timeout: 15_000 },
  );
  if (componentTag.trim()) return true;

  // Le primissime release usavano tag generici vX.Y.Z. Non basta il nome del
  // tag: controlliamo l'asset, altrimenti un vecchio tag della Suite blocca un
  // tool mai pubblicato a quella stessa versione.
  try {
    const { stdout: assets } = await execFileP(
      "gh",
      ["release", "view", `v${version}`, "--repo", "gennaromazza/imagetools", "--json", "assets", "--jq", ".assets[].name"],
      { cwd: ROOT, timeout: 15_000 },
    );
    return assets.split(/\r?\n/u).some((asset) => asset.startsWith(`${component.artifactPrefix}-${version}-`));
  } catch {
    return false;
  }
}

async function readComponentWorkflowRun(componentId: ComponentReleaseId): Promise<ComponentWorkflowRun | null> {
  const requested = componentWorkflowRuns.get(componentId) ?? { requestedAt: 0, runId: null };
  if (!requested.runId) {
    const { stdout } = await execFileP(
      "gh",
      ["run", "list", "--repo", "gennaromazza/imagetools", "--workflow", "windows-release.yml", "--branch", "main", "--event", "workflow_dispatch", "--limit", "20", "--json", "databaseId,createdAt,url,status,conclusion,headSha,displayTitle"],
      { cwd: ROOT, timeout: 15_000 },
    );
    const candidates = JSON.parse(stdout) as Array<{ databaseId?: unknown; createdAt?: unknown; url?: unknown; status?: unknown; conclusion?: unknown; headSha?: unknown; displayTitle?: unknown }>;
    let found = candidates.find((candidate) => requested.requestedAt > 0 && Date.parse(String(candidate.createdAt ?? "")) >= requested.requestedAt - 10_000);
    found ??= candidates.find((candidate) => String(candidate.displayTitle ?? "").startsWith(`Release ${componentId} v`));
    if (!found) {
      for (const candidate of candidates) {
        if (!candidate.headSha) continue;
        try {
          const { stdout: files } = await execFileP("gh", ["api", `repos/gennaromazza/imagetools/commits/${candidate.headSha}`, "--jq", ".files[].filename"], { cwd: ROOT, timeout: 15_000 });
          if (files.split(/\r?\n/u).some((file) => file === componentReleaseById(componentId)?.packagePath)) { found = candidate; break; }
        } catch { /* il run storico può essere stato eliminato */ }
      }
    }
    if (!found?.databaseId) return null;
    requested.runId = String(found.databaseId);
    componentWorkflowRuns.set(componentId, requested);
    return {
      id: requested.runId,
      url: typeof found.url === "string" ? found.url : null,
      status: String(found.status ?? "queued"),
      conclusion: typeof found.conclusion === "string" ? found.conclusion : null,
    };
  }
  const { stdout } = await execFileP(
    "gh",
    ["run", "view", requested.runId, "--repo", "gennaromazza/imagetools", "--json", "databaseId,url,status,conclusion"],
    { cwd: ROOT, timeout: 15_000 },
  );
  const run = JSON.parse(stdout) as { databaseId: unknown; url?: unknown; status?: unknown; conclusion?: unknown };
  return {
    id: String(run.databaseId),
    url: typeof run.url === "string" ? run.url : null,
    status: String(run.status ?? "queued"),
    conclusion: typeof run.conclusion === "string" ? run.conclusion : null,
  };
}

function workspaceScript(workspace: string, script: string) {
  return { file: NPM_COMMAND, args: ["--workspace", workspace, "run", script] };
}

interface TestCategory {
  id: string;
  title: string;
  description: string;
}

const TEST_CATEGORIES: TestCategory[] = [
  { id: "album-flow", title: "Album Flow — Importazione, impaginazione ed editor", description: "Handoff Selector, capitoli, Auto Build, modifica degli spread, ritagli, annulla/ripeti, salvataggio, preflight e casi d'uso completi." },
  { id: "photo-selector", title: "Image Select Pro", description: "Modalità libera e progetto, prestazioni, cache, Drive, spostamenti e metadati XMP." },
  { id: "image-party-frame", title: "Image Party Frame — Affidabilità", description: "Progetti, crop, rendering, job export e completezza del pacchetto installato." },
  { id: "batch-print-layout", title: "Print Flow — Caccia bug", description: "Geometria, memoria, export progressivo no-overwrite, rollback protetto dall’identità dei file e recovery sicuro degli staging." },
  { id: "id-photo", title: "FileX ID Photo — Workflow e integrità", description: "Importazione singola, cartella e drag and drop; foto singola JPG e foglio PDF/JPG; pannello stampa nativo visibile, copie Photoshop e output verificati senza duplicati." },
  { id: "archivio-flow", title: "Archivio Flow — Caccia bug", description: "Casi avversariali su percorsi, nomi Windows, fingerprint e stati di importazione." },
  { id: "image-converter", title: "Image Converter — Caccia bug", description: "Limiti export e riconoscimento sicuro delle cartelle generate." },
  { id: "image-file-finder", title: "Trova Foto da Lista — Caccia bug", description: "Parsing di liste, percorsi, virgolette e duplicati." },
  { id: "cache-sweep", title: "FileX Adobe Cleaner — Caccia bug", description: "Confini dei percorsi e pulizia sicura delle sole cache." },
  { id: "filex-send", title: "FileX Send — Caccia bug", description: "Trasferimenti, autenticazione anonima e rilevamento rete locale." },
  { id: "backup-guard", title: "FileX Backup Guard — Caccia bug", description: "Conflitti, cancellazioni, rinomine, checksum e recupero." },
  { id: "suite", title: "FileX Suite e aggiornamenti", description: "Protezione updater, cataloghi e release indipendenti." },
  { id: "licenses", title: "Licenze FileX", description: "Copertura dei controlli licenza nei tool." },
  { id: "dev-console", title: "FileX Dev Console", description: "Affidabilità della console di sviluppo stessa: nessuna finestra di terminale aperta dai controlli di stato e avvio pulito senza fermare processi che non le appartengono." },
  { id: "support", title: "FileX Assistenza clienti", description: "Messaggi degli utenti dalla Suite: validazione, limiti di invio, lettura protetta nella Dev Console e pacchetto della Suite." },
  { id: "cloud", title: "Servizi cloud", description: "Funzioni Firebase e servizi FileX Cloud." },
  { id: "other", title: "Altri controlli", description: "Test non ancora associati a una categoria di prodotto." },
];

function testCategoryId(name: string): TestCategory["id"] {
  if (name.startsWith("test:album-flow-")) return "album-flow";
  if (name === "test:image-party-frame-overlays") return "image-party-frame";
  if (name === "test:filex-windows-icons") return "suite";
  if (name === "test:filex-suite-launcher") return "suite";
  if (name.startsWith("test:photo-selector-")) return "photo-selector";
  if (name === "test:photo-metadata-xmp") return "photo-selector";
  if (name === "test:photo-similarity") return "album-flow";
  if (name === "test:archivio-flow-preview-queue" || name === "test:archivio-flow-sd-performance" || name === "test:archivio-flow-wizard" || name === "test:archivio-flow-photo-apps" || name === "test:archivio-flow-raw-thumbnail" || name === "test:archivio-flow-selection" || name === "test:archivio-flow-import-workflow" || name === "test:archivio-flow-bug-hunt" || name === "test:archivio-flow-drive-link" || name === "test:archivio-flow-package-runtime" || name === "test:archivio-flow-photo-routing" || name === "test:photo-tool-handoff") return "archivio-flow";
  if (name === "test:image-party-frame-bug-hunt" || name === "test:image-party-frame-server" || name === "test:image-party-frame-package-runtime") return "image-party-frame";
  if (name === "test:batch-print-layout-bug-hunt" || name === "test:batch-print-layout-desktop-images") return "batch-print-layout";
  if (name === "test:id-photo" || name === "test:id-photo-working-files" || name === "test:id-photo-file-fingerprint" || name === "test:id-photo-unload-guard" || name === "test:id-photo-package-runtime" || name === "test:id-photo-background" || name === "test:id-photo-background-smoke") return "id-photo";
  if (name === "test:image-converter-bug-hunt") return "image-converter";
  if (name === "test:image-converter-raw") return "image-converter";
  if (name === "test:image-file-finder-bug-hunt") return "image-file-finder";
  if (name === "test:cache-sweep-bug-hunt") return "cache-sweep";
  if (name === "test:filex-send-bug-hunt") return "filex-send";
  if (name === "test:filex-send-upload") return "filex-send";
  if (name === "test:backup-guard-bug-hunt") return "backup-guard";
  if (name === "test:filex-updater-lock" || name === "test:filex-update-shutdown" || name === "test:filex-process-snapshot-cache" || name === "test:filex-installer-runner" || name === "test:filex-cooperative-signal" || name === "test:filex-suite-package-imports" || name === "test:filex-suite-dock-startup" || name === "test:filex-suite-license-sync" || name === "test:filex-suite-update-flow" || name === "test:filex-independent-releases" || name === "test:filex-component-release-flow") return "suite";
  if (name === "test:filex-dev-console-hidden-windows" || name === "test:filex-dev-console-launcher") return "dev-console";
  if (name === "test:filex-support" || name === "test:filex-support-emulator") return "support";
  if (name === "test:filex-license-coverage") return "licenses";
  if (name === "test:filex-installed-licenses") return "licenses";
  if (name === "test:filex-trial") return "licenses";
  if (name === "test:filex-trial-ui") return "licenses";
  if (name === "test:filex-license-emulator") return "licenses";
  if (name === "test:filex-cloud") return "cloud";
  return "other";
}

function testDescription(name: string): string {
  const descriptions: Record<string, string> = {
    "test:album-flow-engine": "Verifica il motore dinamico dei layout: alberi di divisione (inserimento accanto, scambio, specchio, forma dei preferiti), geometria di aree e spazio tra le foto, piega centrale, generazione ordinata e deterministica con la minima perdita di ritaglio, casi limite e regole di rilascio (centro, bordo, area vuota). Non prova l'interfaccia grafica.",
    "test:album-flow-agent-bridge": "Verifica il canale tra l'AI e Album Flow: pipe locale con gettone segreto, richieste non autorizzate o illeggibili, comandi che non rispondono (tempo scaduto), troppi comandi in coda, server MCP con i suoi strumenti e scrittura della configurazione di Claude Desktop senza toccare le altre voci.",
    "test:album-flow-agent": "Verifica il connettore AI dal lato dell'album: schede delle foto, piano d'impaginazione (pagine, foglio intero, protagonista, inserimento, sostituzione), ritocchi con revisione, riferimenti alle foto, elenchi compatti, controllo dell'album, provini e comandi ricevuti dall'AI. Non prova la pipe né il client AI.",
    "test:album-flow-style": "Verifica lo Stile del fotografo usato dal connettore AI: lettura e controllo dei file di Stile (anche rovinati o di versioni future), archivio, Stile del progetto, Stile di base e di Gennaro, guida per l'AI e migrazione delle vecchie note. Non prova il motore d'impaginazione.",
    "test:album-flow-narrative": "Verifica il motore del racconto del connettore AI: capitoli dalle schede, scene, doppie per capitolo, fogli fissi dello Stile, scelta senza foto simili su fogli diversi, tagli tra le doppie, foglio intero o diviso, riempi e inquadratura sul soggetto, proposta applicata con copia di sicurezza. Non prova la qualità del gusto: quella si misura con lo script di confronto su un album vero.",
    "test:album-flow-model": "Verifica le operazioni sull'album: spread (aggiungi, duplica, sposta, elimina, svuota), divisione foglio intero / metà / un terzo / due terzi, rilascio dalla libreria e dallo spread, scambio e rimozione, inquadratura e blocco, Shuffle e layout 1-9, stile collegato e copia sull'album, separatori, layout preferiti, allineamento, foto intera con ricalcolo del layout e template dell'utente (ad albero e liberi con foto sovrapposte, abbinamento foto-celle, archivio locale, cornici).",
    "test:album-flow-flow": "Verifica Auto Build (foto per pagina scelte dall'utente, capitoli, panorami e copertine, solo foto non usate, 500 foto), capitoli, libreria (ordini, filtri, stelle, tag, rimozione), importazione con duplicati, salvataggio e file danneggiati, controlli prima dell'export, invio e reinvio dal Selector, formati e album di prova.",
    "test:album-flow-scenarios": "Casi d'uso completi di un fotografo: matrimonio da 140 foto (cartelle in disordine, RAW+JPG, duplicati, capitoli, Auto Build, ritocchi a mano, preferiti, stile sull'album, foto tolte, salvataggio), foto difficili (panorami, miniature, ruotate), reportage da 320 foto, capitoli rimaneggiati, cambio formato e oltre mille operazioni casuali con controlli di coerenza. Non prova clic o trascinamenti nella finestra.",
    "test:album-flow-manual": "Verifica i gesti manuali sul layout di una pagina: riempiendo una pagina una foto alla volta con rilasci in punti casuali (sul bordo, tra due foto, al centro, anche foto già nello spread) nessuna cella scende sotto 15 mm e la pagina si ridispone da sola se serve; scambi in pagine fitte; margine e spazio tra le foto che si fermano dove le foto restano visibili (anche con pagine collegate e «Applica a tutto l'album»); il lucchetto della pagina che protegge anche da «Togli dallo spread»; lo sblocco che riallinea le foto; la rotazione rifiutata se la foto è bloccata in un altro spread; il controllo prima dell'export che avvisa di una foto schiacciata a pochi millimetri. Non prova clic o trascinamenti nella finestra: parte dai punti dello spread come fa l'interfaccia.",
    "test:album-flow-snap": "Verifica l'aggancio (calamita) e le linee guida quando si spostano o ridimensionano le foto di un template libero: bordi e centri si attaccano a quelli delle altre foto, dell'area e della piega entro la soglia, fuori soglia nulla cambia, più foto allineate danno una sola linea guida e nel ridimensionamento le proporzioni restano.",
    "test:album-flow-group": "Verifica i gesti su più foto di una pagina libera: la selezione a rettangolo prende le foto sfiorate in qualunque direzione si trascini, allinea (sinistra, centro, destra, alto, centro, basso) e distribuisci con spazi uguali lasciano le misure invariate, il ridimensionamento di gruppo scala posizioni e misure insieme dall'angolo opposto senza deformare nessuna foto e senza scendere sotto il minimo, le distanze in cm dalle foto vicine si calcolano solo tra foto che si fronteggiano (la più vicina per lato), Ctrl/⌘ + trascinamento crea la copia con inquadratura, bordo e rotazione dell'originale (nessuna copia su pagina piena o bloccata), le freccette spostano tutto il gruppo, e le foto bloccate o le pagine con il layout bloccato restano ferme.",
    "test:album-flow-gestures": "Verifica le decisioni dei gesti sullo spread: solo il tasto principale del mouse sposta le foto (il destro apre il menu), un clic su un separatore non lo sposta e preso fuori centro non salta, le frecce non rimescolano una pagina libera e in ritaglio muovono l'inquadratura senza cambiare spread, togliendo una foto dalla selezione multipla resta selezionata quella giusta, Canc vale per tutte le foto scelte, il clic sullo sfondo attiva la pagina sotto il puntatore. Copre i movimenti e le perdite di lavoro accidentali.",
    "test:album-flow-straighten": "Verifica gli strumenti per raddrizzare e ruotare le foto: la linea tracciata sull'orizzonte (o su un lato verticale) dà l'angolo giusto in qualunque verso la si tracci, parte dal raddrizzamento già applicato e si ferma ai limiti; la rotazione di 90° scambia l'aspetto della foto dappertutto, fa ruotare il centro del ritaglio con l'immagine, tiene zoom, raddrizzamento e forma, quattro giri riportano tutto com'era e non tocca le altre foto.",
    "test:album-flow-freecrop": "Verifica il ritaglio libero con le maniglie: spostando un bordo della cornice (senza vincoli di proporzione) la foto resta ferma e non si deforma, anche se è raddrizzata o in «foto intera»; la pagina diventa libera senza cambiare a vista, le altre foto non si muovono, non si può mostrare ciò che la foto non ha, e foto o pagine bloccate non si toccano.",
    "test:album-flow-assign": "Audit dell'assegnazione e dello spostamento delle foto con i bersagli di rilascio veri dell'interfaccia (centro, bordi, separatori, bordo dell'area, miniature, spazio tra le miniature): nessuna foto sparisce o si moltiplica (compresa una foto trascinata sul separatore accanto a sé), la capienza di 12 foto per area è rispettata, una foto bloccata non si sposta, non si scambia e non si sostituisce, lo spostamento tra spread porta zoom, raddrizzamento e forma, i rifiuti hanno una spiegazione, riordinare un elenco filtrato non rimescola il resto, l'anteprima del rilascio coincide col risultato e lo scambio non ridisegna gli spread che non c'entrano.",
    "test:album-flow-buttons": "Prova ogni pulsante di uno spread (Mescola, Layout, Spazio, Margine, Bordo, Modo, Allinea, Dividi, Collega, Scambia, ritaglio, forma, rotazione, bordo e blocco della foto, Specchia, Svuota, Finito, layout proposti e tasti 1-9) e le loro combinazioni su oltre 2000 passi casuali. Cerca: Mescola che non cambia nulla dopo un ritaglio o un formato scelto, ritagli a mano che si perdono quando il layout cambia, forme non mantenute, foto bloccate che si muovono, celle fuori pagina dopo «Dividi» con foto libere, e qualunque invariante rotto (foto deformate, celle sovrapposte, salvataggio infedele).",
    "test:album-flow-window": "Verifica che la finestra di Album Flow (e degli altri tool) non esca mai dallo schermo: su portatili con schermo piccolo o scala di Windows al 125-150% la finestra da 1540 × 980 del catalogo usciva a destra e in basso, tagliando le strisce dei comandi a destra, i pulsanti in alto e il tasto di chiusura. Controlla dimensioni, posizione e minimi su sei schermi tipici e su tutti i tool.",
    "test:album-flow-zoom": "Audit del rapporto tra zoom, raddrizzamento, forma e dimensione della cella su migliaia di casi casuali: la parte visibile sta sempre dentro la cella, l'immagine la copre senza angoli vuoti e senza deformarsi, ritaglio/immagine/finestra sono coerenti, ingrandire di pochissimo non fa saltare la foto (anche in «Foto intera»), la risoluzione dpi è quella vera anche raddrizzata, la misura della cella non cambia il ritaglio, il passo della rotella parte da ciò che si vede e non gonfia lo zoom salvato, e tornando a 0° la foto è dov'era.",
    "test:album-flow-story": "Verifica la libreria editoriale narrativa (oltre trecento testi per gli album di matrimonio) e il motore che sceglie il testo per la pagina: voci con metadati validi e senza luoghi comuni, filtri per categoria, lunghezza, tono e intensità, scelta in base a fase del racconto, spazio libero, posizione nell'album e intensità, mai lo stesso testo due volte né testi troppo simili di seguito, «Rigenera testo» che propone alternative diverse, citazioni d'autore solo a scelta manuale, inserimento agganciato e dentro la pagina e testi per tutto l'album soltanto sulle pagine libere, senza toccare gli spread finiti.",
    "test:album-flow-shape": "Verifica la forma per foto (quadrata, verticale, orizzontale, panoramica o libera dentro la cella): la finestra ha esattamente il rapporto scelto, resta dentro la cella, la foto non si deforma mai, vale anche in «foto intera» senza toccare le altre foto, funziona insieme a zoom, spostamento e raddrizzamento, i valori fuori limite vengono corretti, la forma viaggia con la foto quando si scambiano due foto, sopravvive a salvataggio e riapertura e un valore non valido viene rifiutato.",
    "test:album-flow-align": "Verifica che le foto restino allineate dopo ogni operazione (forma, spazio tra le foto, margine, bordo, Allinea, rilasci, scambi, spostamenti, Mescola, divisione, rotazione), che un formato 1:1 sia davvero quadrato, che il layout libero non salti né si azzeri aggiungendo foto, che il blocco del layout protegga la disposizione, che i layout proposti non siano doppioni e che una foto più grande del foglio si tagli sul bordo. Rischio coperto: foto disallineate, formati sbagliati, posizioni libere perse, blocchi aggirati.",
    "test:album-flow-render": "Verifica il posizionamento delle foto nelle celle (riempi/adatta, zoom, bordo, rotazione, dpi effettivi), la geometria degli slot e l'SVG di stampa (abbondanza, zona sicura, escaping). Non certifica la fedeltà di stampa.",
    "test:album-flow-drive": "Verifica i nomi dei backup di Album Flow su Google Drive (cartella pulita da caratteri vietati, data, spread e foto leggibili dal nome, ordine cronologico, date impossibili ignorate) e che si carichi o si scarichi solo un vero progetto di Album Flow, non un manifest del Selector o un file qualsiasi. Verifica anche il backup automatico alla chiusura: spento di serie, solo gli album modificati dopo l'ultimo salvataggio (i tre più recenti), tempo massimo rispettato, un caricamento lento o un errore non bloccano mai la chiusura e vengono ritentati. Non parla con Google: il collegamento reale e la chiusura della finestra nel pacchetto installato vanno provati a mano.",
    "test:album-flow-filelink": "Verifica il collegamento di un album al file su disco per lavorare da due PC: stato salvato o non salvato (impronta stabile dopo salvataggio e riapertura), file cambiato da un altro PC, file non raggiungibile, domande all'apertura, salvataggio alla chiusura che non sovrascrive mai il lavoro dell'altro PC, percorsi con lettera di unità, di rete (\\\\PC\\cartella) e macOS. Usa un'app desktop finta in memoria: la prova sul disco condiviso vero va fatta a mano.",
    "test:album-flow-lightroom": "Verifica il dialogo di Album Flow con Lightroom: selezionata, scartata e colore su più foto (e nessuna modifica se già così), rilettura dai file XMP di stelle, segno e colore cambiati in Lightroom solo dove servono, e rispetto della scelta «stelle solo di questo album». Rischio coperto: segni persi o sovrascritti, stelle dell'utente cancellate.",
    "test:album-flow-whatsnew": "Verifica la finestra «Novità» dopo un aggiornamento: la versione nel package.json ha la sua voce in whatsNew.ts (senza, la release non è completa), voci complete con i nomi dei pulsanti, versioni confrontate correttamente, mostrate a chi aggiorna anche saltando versioni ma non al primo avvio assoluto, e l'etichetta «Nuovo» dei pulsanti che sparisce dopo il primo uso.",
    "test:album-flow-adjust": "Verifica la correzione colore delle foto (luminosità, contrasto, saturazione, temperatura, tinta): valori nei limiti, una sola matematica per schermo, esportazione e file, filtri SVG senza doppioni, abbinamento dei colori con le altre foto dello spread (foto scura verso chiara, calda verso fredda, correzioni leggere e ripetibili), salvataggio nel file album e rifiuto dei valori fuori scala. Rischio coperto: foto che cambiano colore in modo diverso a schermo e in stampa o abbinamenti che snaturano la foto.",
    "test:album-flow-tone": "Verifica le correzioni stile Lightroom della finestra «Colore»: Luci e Ombre che lasciano nero e bianco e non invertono mai la curva, Color grading che colora ombre o luci senza cambiare la luminosità, Mixer colori che agisce solo sul colore scelto e lascia i grigi, look e correzioni fusi in una sola tabella uguale al calcolo diretto, Bianchi, Neri e Vividezza (monotoni, la vividezza rispetta i colori già saturi), curva di viraggio pulita e monotona per canale, bianco e nero con mixer e viraggio, copia e incolla delle sole parti scelte su pagina, spread, capitolo o album, istogramma, avviso di luci bruciate e ombre chiuse, contagocce del bianco che rende neutro il punto, interpolazione tetraedrica esatta sui grigi, dithering che non sposta la media ed è uguale a ogni calcolo, OKLCH che va e torna, saturazione che non cambia la tinta e colori sempre nella gamma, salvataggio nel file album e rifiuto di valori fuori scala o colori sconosciuti. Rischio coperto: foto con aloni, bande o colori sbagliati, export diverso dallo schermo, incolla che cancella parti non scelte, progetti rovinati.",
    "test:album-flow-look": "Verifica i look colore da LUT 3D (file .cube, per esempio un preset di Camera Raw convertito): lettura di titolo, griglia e DOMAIN_MIN/MAX, rifiuto di LUT 1D e file incompleti o rovinati con un messaggio chiaro, LUT identità che non cambia i pixel, riduzione delle LUT grandi senza cambiare il look, id stabile per la stessa tabella, intensità che mescola foto e look, look che entrano ed escono dal progetto con le foto che li usano, salvataggio nel file album e rifiuto di riferimenti o tabelle rovinate. Rischio coperto: look diversi da quelli preparati in Camera Raw, progetti che non si aprono su un altro PC o file album gonfiati da look non usati.",
    "test:album-flow-adjust-file": "Verifica la scrittura della correzione colore sul JPG originale (servizio del desktop con sharp): il file esce come lo calcola il modello di Album Flow, orientamento EXIF e metadati restano, la copia di sicurezza dell'originale si fa una sola volta e si ripristina identica, file non JPG, valori fuori scala e file mancanti vengono rifiutati senza lasciare residui. Rischio coperto: foto originali rovinate o corrette in modo diverso da come si vedono nell'album.",
    "test:album-flow-design": "Verifica «Personalizza»: testi in stile rivista (stili, font open source con file e licenza presenti, limiti dei valori), impaginazione del testo (a capo, giustificato, capolettera, paragrafi, parole più larghe della cornice, prova casuale: mai testo perso né righe fuori cornice), sfondi a immagine per pagina o per spread (nessun conflitto, spread finiti intatti), grafiche, SVG di esportazione con font incorporati e testo protetto, salvataggio/riapertura con rifiuto dei file non validi e archivio personale di frasi e stili (anche con dati rovinati).",
    "test:album-flow-social": "Verifica caroselli e storie per i social (anche il carosello «Da zero», con slide vuote, foto scelte da te in ordine di scatto, disposizione ordinata senza ritagli e modelli proposti solo in base a quante foto hai messo nella slide; e «Foto intere», che non ritaglia mai le foto, e lo stile Minimal, solo foto senza testi né forme: ogni foto con le proporzioni vere, tenuta da stile, variante e riscelta): ogni modello in ogni formato (4:5, quadrato, 9:16), tono e anche specchiato, con livelli validi, testo dentro la tela e foto negli spazi; ritaglio che copre sempre senza deformare; inquadratura delle foto (zoom, spostamento limitato a ciò che si vede, forma 1:1, 4:5, 3:2…, ripristino, scambio e panorama in blocco); disposizione speculare; stile dei testi (carattere, corpo, colore, allineamento, maiuscole) con gli ingombri ricalcolati e ogni campo collegato al suo testo nell'anteprima; suggerimenti dalla libreria editoriale (campi giusti, mai ripetuti, mai dati personali); SVG ben formato con testo protetto; piano automatico (foto migliori e mai scartate, segnalino «Per i social» prioritario, forma giusta per ogni spazio, riuso con poche foto, panorama e mockup solo se l'album li offre, testi diversi nelle ripetizioni); varietà (ordine dei modelli diverso a ogni seme, specchi solo dove hanno senso, nessun modello dimenticato fuori dalle trame, «Altra variante» che tiene foto e testi); «Solo foto» senza mai modelli di vendita (prenota, domande frequenti, data, recensione, pagine dell'album) in nessuno stile, formato, numero di slide o seme, con il passaggio a «Con vendita» e ritorno; foto del carosello (solo le segnate «Per i social» in piano, Riscegli, Altra variante, cambio di stile, slide nuove e cambi di modello, lista scelta a mano che resta, foto messa a mano che non si perde, «Scegli le foto» che sostituisce quelle tolte, caroselli vecchi con foto non segnate che non rientrano da sole e si sostituiscono o si tengono con un clic), «Riscegli le foto» sempre sulle sole segnate (tutto il carosello con riduzione delle slide invece di foto ripetute, e una slide sola: mai foto già usate, cambio di modello con poche foto o forma sbagliata, nessuna foto libera), avviso in esportazione per le foto non segnate e filtro «Per i social» della libreria; numero di slide da 2 a 20; cambio di stile; modifiche con oltre mille operazioni casuali; controlli prima dell'export; archivio locale che scarta i dati rovinati senza perdere gli altri; esportazione con nomi ordinati, dimensioni giuste, testo del post e interruzione. Non prova clic nella finestra né la resa dei font veri: per quello c'è la prova visiva.",
    "test:album-flow-exif": "Verifica la lettura dell'ora di scatto e dell'orientamento dal JPEG (entrambe le codifiche dei byte), il ripiego sulla data del file e la tolleranza ai file troncati o con date assurde.",
    "test:album-flow-event-date": "Verifica la data dell'evento: giorni candidati dalle foto (anteprima e matrimonio, festa oltre mezzanotte, fotocamera con l'orologio sfasato di un giorno, foto isolate, solo date dei file), data nel nome della cartella in tutti i formati senza inventarne, date nei testi (orari, numeri di pagina e quantità esclusi), template compilati nel loro formato, avviso non bloccante nel controllo prima dell'export, «Correggi» e «Va bene così», salvataggio e rifiuto di date rovinate.",
    "test:album-flow-spellcheck": "Verifica il menu del tasto destro del controllo ortografico italiano: al massimo 5 suggerimenti, «Aggiungi al dizionario», voci di modifica attive secondo il campo, nessun menu fuori dai campi di testo e lingua lasciata al sistema su macOS. Non prova la sottolineatura nella finestra Electron.",
    "test:album-flow-freshness": "Verifica che una foto modificata fuori dal programma (per esempio salvata da Photoshop) venga riletta: impronta del file nelle richieste, cache scartata, nuova immagine e viste avvisate.",
    "test:album-flow-license": "Verifica gli avvisi di licenza mostrati nell'app: nessun avviso con licenza attiva o fuori da FileX, errore con il lavoro al sicuro quando la licenza non è valida, tolleranza di pagamento con data limite e promemoria della prova gratuita solo nell'ultima settimana.",
    "test:album-flow-history": "Verifica annulla/ripeti: ordine degli stati, ramo ripetibile cancellato da una nuova modifica e limite della cronologia.",
    "test:album-flow-relink": "Verifica la risoluzione dei percorsi su Windows, macOS/Linux e UNC con il rifiuto di traversal o file fuori dalla radice, e il ricollegamento delle foto su un altro computer: stesso percorso relativo, poi nome e dimensione, mai a caso tra nomi doppi, un file non va a due foto, radice ricavata, foto richieste soltanto.",
    "test:album-flow-network": "Verifica il lavoro dallo stesso disco condiviso da più PC: il disco può chiamarsi E:, Z: o \\\\PC\\E e le foto si ritrovano da sole (corrispondenza ricavata dal file del progetto, provata su un campione prima di spostare l’album, ricordata su questo PC); una foto conta come mancante solo dopo due controlli riusciti a blocchi piccoli; le miniature delle foto pesanti si ricavano da una copia locale a 2400 px invece di rileggere ogni volta l’originale dalla rete.",
    "test:album-flow-system": "Controlli statici di presenza e coerenza: funzioni dichiarate nel codice, contratti desktop, test raggiungibili da script e Dev Console, documentazione. Non verificano clic, flussi runtime o comportamento delle anteprime.",
    "test:album-flow-handoff": "Controlla ordine completo, etichette Unicode, capitoli, passaggio Electron, file modificati, payload non validi e chiusura degli import runtime.",
    "test:album-flow-all": "Gate completo Album Flow: controlli di sistema, handoff, motore, modello, flussi, casi d'uso, rendering, EXIF, data dell'evento, controllo ortografico, cronologia, relink multipiattaforma, metadati XMP condivisi, momenti e foto simili.",
    "test:photo-similarity": "Pacchetto condiviso da Album Flow e Image Select Pro per momenti e foto simili: momenti separati dalle pause tra gli scatti con una soglia che segue il ritmo (festa veloce, ritratti lenti), raffiche dall'ora di scatto (mai tra due fotocamere diverse o tra verticale e orizzontale), foto quasi uguali dall'impronta visiva solo se scattate a poca distanza, niente catene di decine di scatti né gruppi enormi, correzioni del fotografo («non simili», «uniti a mano») che vincono sempre, file senza ora riconosciuti dal numero solo con l'impronta, impronta stabile a piccoli spostamenti e rumore ma diversa tra scene diverse, bianco e nero, nitidezza ed esposizione, scelta della foto migliore (stelle prima di tutto) e ordine delle foto adatte a uno spread. Usa immagini sintetiche: le soglie vanno ancora tarate su album veri.",
    "test:album-flow-similar-library": "Verifica momenti e foto simili nella libreria di Album Flow: pile «×N» chiuse e aperte con in cima la foto già usata o la consigliata, conteggio «da usare» (una per gruppo, nessuna alternativa di un gruppo già nell'album), intestazioni dei momenti e clic che seleziona le foto consigliate, correzioni «Separa», «Togli dal gruppo», «Unisci come simili» e «Ripristina» salvate nel file dell'album (anche dopo riapertura, rimozione di foto e nuovo invio dal Selector, con rifiuto dei file rovinati) e archivio locale delle impronte (chiave del file, dati rovinati scartati senza perdere gli altri).",
    "test:album-flow-similar-alternatives": "Verifica le varianti simili dentro una cella (tasto A / Maiusc+A e menu «Varianti simili»): ordine di scatto e giro completo, stessa cella e stesso layout, inquadratura mantenuta se la forma è la stessa e ripartita se cambia, foto bloccate ferme, varianti già usate altrove mai proposte (nessuna foto duplicata) e cento passi casuali che rispettano ogni invariante.",
    "test:album-flow-similar-suggest": "Verifica la scheda «Adatte a questo spread» e i tasti F e U con l'analisi della libreria: prima le foto dello stesso momento, una sola per raffica, mai alternative di un gruppo già usato, bianco e nero con bianco e nero, stelle a parità, limite rispettato, spread vuoto senza suggerimenti; U pesca dal momento dello spread, F riempie la pagina con un solo momento e senza doppioni della stessa raffica.",
    "test:album-flow-similar-autobuild": "Verifica Auto Build con le opzioni nuove: una sola foto per gruppo di simili (la consigliata), pagine che non mescolano due momenti solo con l'ordine per ora di scatto, comportamento identico a prima senza l'analisi, gruppi già nell'album (foto non usate e spread finiti) che non rientrano, e la foto con più stelle che prende la cella più grande senza cambiare l'ordine di lettura.",
    "test:album-flow-similar-preflight": "Verifica i nuovi avvisi prima dell'esportazione: due foto quasi uguali sullo stesso spread (con il collegamento alla foto), un momento diviso tra spread lontani (vicini va bene), bianco e nero accanto al colore sulla stessa pagina, nessun avviso su un album pulito e controlli invariati senza l'analisi.",
    "test:photo-metadata-xmp": "Pacchetto condiviso da Image Select Pro e Album Flow: lettura e scrittura XMP (stelle, etichette, colori personalizzati) senza perdere i campi di altri programmi e senza sovrascrivere file illeggibili.",
    "test:photo-selector-workflow": "Controlla il flusso principale di Image Select Pro, inclusi click consecutivi, Ctrl+A nel perimetro filtrato, rotazione singola o batch e precedenza della selezione locale sugli XMP tardivi.",
    "test:photo-selector-free-mode": "Verifica che la modalità libera resti indipendente dai progetti, riconosca la sorgente anche se cambia lettera e mantenga XMP e backup Drive separati.",
    "test:photo-selector-package-runtime": "Controlla che il main process di Image Select Pro includa nell’ASAR tutte le dipendenze locali, compresi identità sorgenti e servizi PSD.",
    "test:photo-selector-relocation": "Verifica lo spostamento sicuro dei progetti e delle relative risorse.",
    "test:photo-selector-colors": "Verifica i colori di Image Select Pro: Ctrl/Cmd+6, 7, 8, 9 e V assegnano rosso, giallo, verde, blu e viola (anche dal tastierino e con Maiusc sul layout italiano), Ctrl+0 toglie il colore, senza Ctrl il 6 non colora e un tasto tenuto premuto non ripete; il colore va alla foto col cursore se è fuori dalla selezione; il filtro colori mostra solo le foto di quel colore, anche insieme al filtro Pick. Evita colori sulla foto sbagliata e filtri che mostrano foto di altri colori.",
    "test:photo-selector-pick-toggle": "Verifica i tasti P e X di Image Select Pro: premuti su una foto già selezionata (o scartata) tolgono lo stato come in Lightroom, con più foto lo tolgono solo se ce l'hanno tutte, e U, stelle e colori non cambiano; un tasto tenuto premuto non classifica a raffica. Rischio coperto: stato bloccato che non si riesce a togliere, voti dati per sbaglio a foto consecutive.",
    "test:photo-selector-project-autosave": "Verifica il salvataggio automatico del file progetto di Image Select Pro: aggiorna selezione e stati conservando projectMode, projectId e gli altri campi, e non riscrive mai il file se non si è riusciti a leggerlo (assente, JSON rotto, file bloccato da antivirus o sync). Rischio coperto: progetto master azzerato in silenzio.",
    "test:photo-selector-xmp": "Controlla lettura e aggiornamento dei metadati XMP.",
    "test:photo-selector-psd": "Verifica importazione PSD, anteprima del composito e conversione JPEG senza sovrascrivere gli originali.",
    "test:photo-selector-performance": "Verifica code prioritarie, budget cache, orientamento EXIF, lasso con autoscroll, azioni rapide e continuità della Quick Preview.",
    "test:photo-selector-quick-zoom": "Verifica che in Quick Preview con zoom le frecce sinistra/destra cambino foto mantenendo lo zoom, che lo zoom carichi la foto a qualità piena (fino a 8000 px) e che per i RAW si usi il JPEG incorporato più grande invece di un'anteprima ridotta.",
    "test:photo-selector-diagnostics": "Verifica la diagnostica prestazioni di Image Select Pro: statistiche sui frame durante lo scroll (rotella contro barra), registro solo locale senza rete né percorsi, interruttore ed esportazione nelle impostazioni.",
    "test:photo-selector-duplicates": "Verifica il raggruppamento dei probabili duplicati per peso e dimensioni, senza falsi positivi.",
    "test:photo-selector-raw-jpg-pairing": "Verifica l’accoppiamento della stessa foto scattata in RAW + JPG in Image Select Pro: stesso nome nella stessa cartella (maiuscole ignorate) sempre unito; stesso nome in cartelle diverse («RAW/» e «JPG/») unito solo se univoco e con file scritti a meno di 60 secondi l’uno dall’altro, senza data attendibile mai unito, nessun legame inventato quando due JPG sono ugualmente vicini allo stesso RAW. Evita foto doppie in griglia e, al contrario, scatti diversi con lo stesso contatore (IMG_0001) fusi per errore.",
    "test:photo-selector-similar": "Verifica raffiche e foto quasi uguali in Image Select Pro (pacchetto condiviso con Album Flow): gruppi dall'ora di scatto EXIF e dalle impronte delle miniature, mai tra fotocamere diverse o foto girate; foto consigliata per stelle, poi nitidezza; «Tieni questa» che scarta solo le altre varianti; Separa, Togli e Unisci validi per la sessione; classificazioni che non ricalcolano i gruppi; nella schermata «Simili» a tutto schermo, il gruppo aperto che non sparisce con «Solo da decidere», il prossimo gruppo da decidere dopo «Tieni», le colonne che ingrandiscono di più le varianti, «Scarta le altre» che tiene tutti i Pick, e i segnali tecnici onesti: varianti mosse sotto il 70% di nitidezza, mai una consigliata «sicura», nessun giudizio tra colore e bianco e nero, scene piatte e foto mancanti di impronta. Evita varianti perse, scarti sulla foto sbagliata, un gruppo che scompare sotto le mani, nitidezze fasulle e rallentamenti della griglia.",
    "test:photo-selector-selection": "Verifica le regole di selezione della griglia di Image Select Pro: il lasso si ricalcola a ogni movimento (restringerlo toglie le foto), sostituisce la selezione o, con Maiusc/Ctrl, la aggiunge; Ctrl+A seleziona le foto visibili e al secondo colpo le deseleziona; dopo lasso o Ctrl+A il focus passa a una foto selezionata; le scorciatoie di classificazione colpiscono tutta la selezione se ha più foto e il focus è su una di loro, altrimenti solo la foto col focus; Maiusc+frecce estende dall'ancora come Maiusc+clic. Evita foto selezionate per errore e classificazioni sulla foto sbagliata.",
    "test:photo-selector-capture-time": "Verifica il parser delle date di scatto EXIF con subsecondi, fusi e valori corrotti.",
    "test:photo-selector-rename": "Verifica anteprima rinomina batch con data scatto, sequenze, collisioni e nomi Windows.",
    "test:photo-selector-gamepad": "Verifica i comandi da controller (pad Xbox 360 o generico) in Image Select Pro: un pulsante tenuto premuto classifica una sola volta, croce e levetta ripetono le frecce dopo un'attesa, zona morta delle levette, grilletti analogici oltre soglia, B e levetta destra attivi solo in anteprima, stelle LB/RB sempre tra 0 e 5; pulsanti riassegnati che rispondono solo al nuovo tasto, un pulsante per una sola azione, mappatura salvata ripulita da valori non validi. Evita classificazioni a raffica, spostamenti involontari e doppie azioni sullo stesso pulsante.",
    "test:archivio-flow-raw-thumbnail": "Verifica le miniature veloci della griglia della SD: miniatura EXIF dei RAW Fujifilm (RAF) e dei RAW basati su TIFF come Sony ARW, Canon CR2, Nikon NEF e DNG (circa 10 KB letti da 128 KB invece di 0,4-4 MB), scelta della miniatura e non dell'anteprima, byte order little e big endian, rifiuto di miniature mancanti, troppo grandi o non JPEG, e raddrizzamento secondo l'orientamento EXIF (le foto verticali hanno la miniatura in orizzontale) verificato per tutti gli 8 orientamenti contro la lettura del tag di sharp.",
    "test:archivio-flow-wizard": "Verifica il percorso guidato a domande e le sue funzioni di contorno: quattro tappe stabili, una domanda per schermata (Invio avanza, mai dai pulsanti), suggerimento del lavoro probabile, ricerca del lavoro esistente, cartella facoltativa con clic sui pulsanti predefiniti, riepilogo con dimensioni, tempo, spazio libero e percorsi accorciati, foto già in archivio con avviso se la scheda è già scaricata, ripresa di un'importazione interrotta, stop con conferma e messaggio rassicurante, più schede collegate senza perdere la scelta, ultime importazioni, schermata finale con durata, espulsione della scheda e apertura in Bridge, e movimento con le frecce nella griglia (tipo di file, video, suggerimento Maiusc).",
    "test:filex-dev-console-launcher": "Verifica l'avvio pulito di avvia-progetto.bat: chiude la console precedente e i tool che aveva avviato, riconoscendo la console giusta dalla sua dichiarazione (non dal solo testo del comando), e non uccide mai un altro programma, nemmeno se prende la sua porta durante l'attesa. Controlla anche che il file non usi chiusure per nome e che il browser si apra solo quando la console risponde.",
    "test:filex-dev-console-hidden-windows": "Verifica che ogni programma lanciato dalla console (gh, git, powershell, taskkill) parta senza finestra: su Windows, senza questa opzione ogni controllo di stato apriva un terminale e lo schermo si riempiva. Controlla anche che nessun file lanci programmi in modo da riaprire finestre o bloccare la console.",
    "test:archivio-flow-photo-apps": "Verifica che Archivio Flow trovi Adobe Bridge installato (versione più recente, 64 e 32 bit) e apra la cartella importata solo con programmi trovati e cartelle reali, senza mai eseguire comandi arbitrari. Lightroom Classic non è incluso perché non accetta una cartella dalla riga di comando.",
    "test:archivio-flow-sd-performance": "Verifica la griglia della scheda SD con 20.000-50.000 foto: finestra di scroll identica all'algoritmo lineare ma a costo logaritmico, righe senza doppio ordinamento, file di servizio (.xmp, .dat) fuori dalla griglia e dai conteggi, pagine provvisorie invariate riconosciute, cache miniature (voci e byte, ordine d'uso), nessuna rilettura della SD tornando indietro e scelte rapide (tutte, oggi, ultimo giorno, ultimi N scatti, solo le nuove).",
    "test:archivio-flow-preview-queue": "Verifica errori condivisi senza richieste ripetute, cancellazione delle miniature fuori vista, rimontaggi e cache distinta tra schede.",
    "test:archivio-flow-selection": "Verifica clic e Shift anche oltre le righe visibili, griglia limitata con 20.000 foto, unione e divisione gruppi e suggerimenti oltre mezzanotte.",
    "test:archivio-flow-import-workflow": "Verifica inventario progressivo e refresh con oltre 5.000 file, selezione esatta, matrimonio oltre mezzanotte e progresso isolato tra copie.",
    "test:archivio-flow-bug-hunt": "Verifica intervalli oltre mezzanotte, confini temporali, isolamento del progresso tra copie, input ostili e transizioni di importazione vietate; copia verificata con SHA-256 (corruzione a pari dimensione, disco pieno senza ritenti, errori transitori), recupero dei residui .part/.backup dopo un crash, rollback delle rinomine, apertura cartelle solo su directory reali, server HTTP limitato a localhost, sidecar .xmp copiati con la foto e con lo stesso nome base, riconoscimento delle foto già archiviate in un altro evento (anche da una scheda di backup) con conferma sul contenuto, importazione completa dopo il salto dei duplicati e controllo dello spazio libero; importazione interrotta (in preparazione, dopo le cartelle o a copia avviata) senza lavori «fantasma»: niente cartelle vuote rimaste, lavoro registrato e ripresa se qualche foto è già copiata, riuso di una cartella vuota residua; all'avvio entrano nell'elenco i lavori nati ad app chiusa.",
    "test:archivio-flow-drive-link": "Verifica il link al registro Drive e il messaggio guidato quando l’API Google è disabilitata.",
    "test:archivio-flow-package-runtime": "Verifica che il server IPC e tutti i suoi import locali siano presenti nell'ASAR di Archivio Flow.",
    "test:archivio-flow-photo-routing": "Verifica selezione persistente, limiti e compatibilità delle foto inviate dalla SD a Party Frame, Batch Layout e ID Photo.",
    "test:photo-tool-handoff": "Verifica il passaggio sicuro delle selezioni da Archivio Flow: coda FIFO, ricevuta autenticata, cardinalità, TTL, confini della radice e blocco di symlink o file modificati.",
    "test:image-party-frame-bug-hunt": "Verifica isolamento progetto, crop, import cartelle, coda FIFO da Archivio Flow, ripresa export, identità bozza/libreria, canvas responsive e pacchetti template ostili.",
    "test:image-party-frame-server": "Verifica export, job, cancellazione, coda, crop EXIF, auth, scrittura atomica, CORS e cartella output; controlla i pixel degli angoli squadrati e arrotondati, con e senza bordo.",
    "test:image-party-frame-package-runtime": "Controlla che il server PartyFrame e tutti i suoi import runtime locali siano inclusi nel pacchetto Electron.",
    "test:image-party-frame-overlays": "Verifica logo, testo, spessore e arrotondamento nell’editor, font offline, varianti indipendenti e modifica dalla libreria; carica ed elabora una foto controllando anteprime e persistenza.",
    "test:batch-print-layout-bug-hunt": "Stressa ordini a gruppi di Print Flow (orientamento, bordino, ritaglio, DPI, nomi senza collisioni, salvataggio rotto, export per gruppo con annullamento), il motore condiviso con ID Photo, la transazione atomica e la creazione sicura delle sottocartelle.",
    "test:batch-print-layout-desktop-images": "Verifica la policy desktop per JPG/RAW e l'abilitazione esplicita di HEIC, HEIF e TIFF.",
    "test:id-photo": "Verifica profili, importazione, controlli qualità non bloccanti, output e persistenza; copre sia il pannello driver sia la stampa diretta con stampante, copie e dimensioni fisiche dichiarate.",
    "test:id-photo-working-files": "Verifica che le copie per Photoshop siano atomiche, separate dagli originali e pulite solo dentro la commessa autorizzata.",
    "test:id-photo-file-fingerprint": "Calcola davvero SHA-256 e metadati degli output, verificando deduplica, file mancanti, percorsi non sicuri e timeout asincrono dell’intero batch.",
    "test:id-photo-unload-guard": "Verifica che una commessa non salvata resti aperta per impostazione predefinita, che la chiusura richieda conferma esplicita e che non si aprano dialoghi sovrapposti.",
    "test:id-photo-package-runtime": "Controlla chiusura degli import ASAR di main e preload, assenza di artefatti di sviluppo e smoke reale delle API IPC fingerprint e transazioni.",
    "test:id-photo-background": "Verifica che lo scontorno usi esclusivamente il modello BiRefNet MIT fissato, con URL, dimensione e SHA-256 controllati, e rifiuti richieste non valide prima di leggere file.",
    "test:id-photo-background-smoke": "Scarica una sola volta il modello gratuito nella cache temporanea, esegue davvero BiRefNet su un ritratto sintetico e verifica maschera e composizione generate.",
    "test:image-converter-raw": "Verifica la conversione RAW: scelta della preview incorporata a piu' alta risoluzione, avviso su anteprime troppo piccole e copia dei metadati della fotocamera (modello, obiettivo, ISO) senza orientamento/dimensioni errati. Verifica inoltre che conversioni parallele non si sovrascrivano, che un rilancio non duplichi i file e che i JPG affiancati ai RAW siano ignorati.",
    "test:image-converter-bug-hunt": "Verifica limiti numerici, riconoscimento multipiattaforma degli output e che i campi lasciati vuoti dall'interfaccia (qualita, formato, destinazione) non alterino le impostazioni del preset.",
    "test:image-file-finder-bug-hunt": "Verifica che anteprima e copia interpretino allo stesso modo virgolette, separatori, percorsi e duplicati.",
    "test:cache-sweep-bug-hunt": "Verifica che la pulizia resti confinata alle directory cache consentite.",
    "test:filex-send-bug-hunt": "Verifica trasferimenti, autenticazione, rete e notifiche di ricezione nella dock: eventi completi, concorrenza e cronologia limitata.",
    "test:filex-send-upload": "Verifica caricamento a blocchi, retry, ripresa degli offset e salvataggio multiplo nella cartella scelta.",
    "test:backup-guard-bug-hunt": "Verifica che sincronizzazione e rinomine non perdano o sovrascrivano file.",
    "test:filex-updater-lock": "Verifica che gli archivi dell'updater non restino bloccati su Windows.",
    "test:filex-update-shutdown": "Verifica chiusura cooperativa dei tool e isolamento degli installer dalla Suite.",
    "test:filex-process-snapshot-cache": "Verifica che la chiusura parallela condivida il rilevamento processi senza duplicare tasklist.exe durante un fetch lento.",
    "test:filex-installer-runner": "Verifica che la Suite avvii NSIS con /S, attenda la conclusione reale e intercetti errori di avvio o exit code.",
    "test:filex-cooperative-signal": "Verifica che una versione legacy non possa bloccare indefinitamente il comando di chiusura cooperativa prima del fallback.",
    "test:filex-suite-package-imports": "Controlla gli import runtime nel pacchetto ASAR reale e avvia il main process della Suite impacchettata.",
    "test:filex-suite-dock-startup": "Verifica avvio del launcher e posizione sopra il clic nella barra Windows, mantenuta quando cambiano larghezza, monitor e spazio disponibile.",
    "test:filex-suite-update-flow": "Verifica controllo periodico delle nuove versioni della Suite, avviso a dashboard chiusa, nessuna installazione automatica a sorpresa, tempi di chiusura dei tool coerenti con il loro arresto, nuovo tentativo del segnale cooperativo e blocco dei tool durante l'installazione.",
    "test:filex-suite-license-sync": "Verifica che dashboard e dock restino allineati sulla licenza: evento di cambio, revalidazione periodica col server, richieste concorrenti unificate e notifica di licenza che ricompare dopo un ripristino.",
    "test:filex-windows-icons": "Controlla per ogni tool del catalogo, inclusi quelli nuovi, icone ICO alle diverse scale, identità distinta in Dev e configurazione della barra Windows e dei collegamenti installer.",
    "test:filex-suite-launcher": "Verifica in Electron dock orizzontale, tooltip, ricerca espandibile, temi, preferiti, notifiche FileX Send e rimozione persistente con dati simulati.",
    "test:filex-independent-releases": "Controlla feed, manifest e release indipendenti dei componenti FileX.",
    "test:filex-component-release-flow": "Verifica preparazione atomica, note di rilascio, idempotenza e blocco delle versioni non valide.",
    "test:filex-support": "Verifica il canale «Scrivici» della Suite: il backend valida tipo, email e lunghezza, pulisce i caratteri di controllo, limita gli invii ripetuti (cinque ogni dieci minuti per rete) e salva un messaggio con numero richiesta senza chiavi o token; la Suite non scrive mai al servizio reale in sviluppo, spiega gli errori di rete e conserva il testo; l'interfaccia ha tutti gli elementi che il codice cerca; il modulo è incluso nel pacchetto; la Dev Console legge i messaggi solo dalla propria pagina (rifiuta altre origini e host diversi), tratta il testo dell'utente come dato e non come istruzione. Non invia messaggi veri né prova il servizio pubblicato.",
    "test:filex-support-emulator": "Prova il canale «Scrivici» sul vero database Firestore di prova (emulatore locale, nessun dato reale): salvataggio con numero richiesta e scadenza a un anno, messaggio collegato alla licenza solo con token e PC corretti, il token non viene mai conservato, dati non validi senza effetti, al massimo cinque messaggi per rete anche con otto invii simultanei, dieci al giorno per PC anche cambiando rete e lettura dei messaggi come la fa la Dev Console. Richiede Java 21; non invia nulla al servizio pubblicato.",
    "test:filex-license-coverage": "Verifica che i percorsi di licenza richiesti siano coperti.",
    "test:filex-trial": "Verifica prova di 30 giorni, account, firme, DPAPI Windows e migrazione fra profili, concorrenza, cache, avviso e chiusura dopo 60 secondi e annullamento dopo rinnovo.",
    "test:filex-installed-licenses": "Avvia gli installer con profili isolati: controlla import, versione, licenza reale, blocchi, migrazione dei vecchi token e validazione online obbligatoria. Richiede componenti aggiornati, rete e licenza reale attiva.",
    "test:filex-trial-ui": "Controlla in Electron primo avvio, attivazione prova, passaggio all'acquisto e consenso sul sito con servizi simulati, senza dati reali.",
    "test:filex-license-emulator": "Verifica API licenze con veri emulatori Firebase Auth/Firestore: concorrenza, email verificata, riattivazione, scadenza, rimborsi e due PC. Richiede Java 21; non usa dati reali.",
    "test:filex-cloud": "Verifica API, autorizzazioni e proxy di download a blocchi delle funzioni cloud FileX.",
  };
  return descriptions[name] ?? "Esegue il controllo dichiarato nello script npm del progetto.";
}

const app = express();
app.use(cors());
app.use(express.json());

app.get("/api/release/tools/:id/log", async (req, res) => {
  const component = componentReleaseById(req.params.id);
  if (!component) return res.status(404).json({ ok: false, error: "Tool non supportato per la release." });
  try {
    const workflow = await readComponentWorkflowRun(component.id);
    if (!workflow) return res.status(404).json({ ok: false, error: "Workflow non ancora individuato." });
    try {
      const { stdout } = await execFileP("gh", ["run", "view", workflow.id, "--repo", "gennaromazza/imagetools", "--log"], { cwd: ROOT, timeout: 30_000, maxBuffer: 2_000_000 });
      return res.json({ ok: true, workflow, log: stdout.slice(-180_000) });
    } catch (error) {
      return res.json({ ok: true, workflow, log: `Log non ancora disponibile: ${String((error as Error)?.message ?? error)}` });
    }
  } catch (error) {
    return res.status(500).json({ ok: false, error: String((error as Error)?.message ?? error) });
  }
});

app.get("/api/tools", async (_req, res) => {
  const runningList = await listRunning(DEV_TOOLS);
  res.json({
    tools: await Promise.all(
      DEV_TOOLS.map(async (tool) => {
        const running = runningList.includes(tool.id);
        const portOpen = tool.port !== null && await isPortOpen(tool.port);
        const portProcess = !running && portOpen && tool.port !== null ? await getPortProcess(tool.port) : null;
        const ready = tool.port !== null ? portOpen
          : running && (await readLog(tool.id)).includes("[FileX Suite] Finestra pronta.");
        const status = running
          ? ready ? "running" : "starting"
          : portOpen ? portProcess?.recognized ? "external" : "occupied" : "stopped";
        return {
          id: tool.id,
          displayName: tool.displayName,
          port: tool.port,
          kind: tool.kind,
          rendererUrl: tool.rendererUrl,
          workspace: tool.workspace,
          url: tool.rendererUrl,
          running,
          portOpen,
          status,
          canStart: !running && !portOpen,
          canStop: running || Boolean(portProcess?.recognized),
          processId: portProcess?.pid ?? null,
        };
      }),
    ),
  });
});

app.get("/api/tools/:id/log", async (req, res) => {
  const { id } = req.params;
  if (!DEV_TOOLS.some((t) => t.id === id) && id !== SUITE_TOOL.id) {
    res.status(404).json({ error: `Tool sconosciuto: ${id}` });
    return;
  }
  const log = await readLog(id);
  res.json({ id, log });
});

app.get("/api/logs/:id", async (req, res) => {
  const { id } = req.params;
  if (!/^[a-z0-9-]+$/.test(id)) {
    res.status(400).json({ error: "Identificativo log non valido." });
    return;
  }
  res.json({ id, log: await readLog(id) });
});

app.post("/api/tools/:id/start", async (req, res) => {
  const tool = DEV_TOOLS.find((t) => t.id === req.params.id);
  if (!tool) {
    res.status(404).json({ error: `Tool sconosciuto: ${req.params.id}` });
    return;
  }
  if (!await isRunning(tool.id) && tool.port !== null && await isPortOpen(tool.port)) {
    res.status(409).json({ ok: false, error: `La porta ${tool.port} è già occupata da un processo non gestito.` });
    return;
  }
  const result = await startProcess(tool.id, tool.displayName, workspaceScript(tool.workspace, tool.devScript), { cwd: ROOT });
  const url = tool.rendererUrl;
  res.json({ ok: result.ok, error: result.error, id: tool.id, url, kind: tool.kind });
});

app.post("/api/tools/:id/focus", async (req, res) => {
  const tool = DEV_TOOLS.find((t) => t.id === req.params.id);
  if (!tool) {
    res.status(404).json({ error: `Tool sconosciuto: ${req.params.id}` });
    return;
  }
  const rootPid = await getManagedPid(tool.id)
    ?? (tool.port !== null ? (await getPortProcess(tool.port))?.killPid ?? null : null);
  if (rootPid === null) {
    res.status(409).json({ ok: false, error: "Il tool non è in esecuzione." });
    return;
  }
  const result = await focusElectronWindow(rootPid);
  res.json({ ok: result.ok, error: result.error });
});

app.post("/api/tools/:id/stop", async (req, res) => {
  const tool = DEV_TOOLS.find((t) => t.id === req.params.id);
  if (!tool) {
    res.status(404).json({ error: `Tool sconosciuto: ${req.params.id}` });
    return;
  }
  const result = await isRunning(tool.id)
    ? await stopProcess(tool.id)
    : tool.port !== null ? await stopPortProcess(tool.port)
      : { ok: false, error: "Il launcher non è in esecuzione." };
  res.json({ ok: result.ok, error: result.error });
});

app.post("/api/tools/:id/check", async (req, res) => {
  const tool = DEV_TOOLS.find((item) => item.id === req.params.id);
  if (!tool) {
    res.status(404).json({ error: `Tool sconosciuto: ${req.params.id}` });
    return;
  }

  const logId = `check-${tool.id}`;
  const result = await startProcess(
    logId,
    `Verifica ${tool.displayName}`,
    workspaceScript(tool.workspace, tool.buildScript),
    { cwd: ROOT },
  );
  res.json({ ok: result.ok, error: result.error, id: logId, toolId: tool.id });
});

app.post("/api/tools/stop-all", async (_req, res) => {
  // Oltre ai processi registrati dalla console, includi i server Vite FileX
  // avviati da terminali esterni. Processi sconosciuti restano intatti.
  const externalPorts: number[] = [];
  for (const tool of DEV_TOOLS) {
    if (tool.port === null || await isRunning(tool.id) || !await isPortOpen(tool.port)) continue;
    if ((await getPortProcess(tool.port))?.recognized) externalPorts.push(tool.port);
  }

  const managed = await stopAllProcesses();
  const externalResults = await Promise.all(externalPorts.map((port) => stopPortProcess(port)));
  const externalStopped = externalResults.filter((result) => result.ok).length;
  const failure = externalResults.find((result) => !result.ok);
  res.json({
    ok: managed.ok && !failure,
    stopped: managed.stopped + externalStopped,
    error: managed.error ?? failure?.error,
  });
});

/** Dichiara quale processo e' questa console: lo usa avvia-progetto.bat per fermare solo la console giusta. */
app.get("/api/dev/identity", (_req, res) => {
  res.json({ app: "filex-dev-console", pid: process.pid });
});

app.post("/api/dev/shutdown", async (_req, res) => {
  const result = await stopAllProcesses();
  res.json({ ok: result.ok, stopped: result.stopped, error: result.error });
  setTimeout(() => process.exit(result.ok ? 0 : 1), 250);
});

app.post("/api/suite/start", async (_req, res) => {
  const result = await startProcess(
    SUITE_TOOL.id,
    SUITE_TOOL.displayName,
    workspaceScript(SUITE_TOOL.workspace, SUITE_TOOL.startScript),
    { cwd: ROOT },
  );
  res.json({ ok: result.ok, error: result.error, id: SUITE_TOOL.id });
});

app.post("/api/suite/stop", async (_req, res) => {
  const result = await stopProcess(SUITE_TOOL.id);
  res.json({ ok: result.ok, error: result.error });
});

app.post("/api/license/create", async (req, res) => {
  const name = String(req.body?.name ?? "").trim();
  const days = Number(req.body?.days ?? 30);
  if (!name) {
    res.status(400).json({ error: "Il nome è obbligatorio." });
    return;
  }
  if (!Number.isInteger(days) || days < 1 || days > 366) {
    res.status(400).json({ error: "I giorni devono essere un numero tra 1 e 366." });
    return;
  }
  const label = name.replace(/[^a-zA-Z0-9_-]/g, "-").replace(/-+$/g, "").slice(0, 40) || "prova";
  try {
    const { stdout, stderr } = await execFileP(
      NODE,
      ["scripts/filex-license-admin.mjs", "create-support-license", String(days), label],
      { cwd: ROOT, timeout: 120_000 },
    );
    const match = stdout.match(/FILEX-[A-F0-9-]+/);
    if (!match) throw new Error(stderr || stdout);
    res.json({ ok: true, key: match[0], name, days });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: String((error as { message?: string })?.message ?? error),
      hint: "Verifica di essere autenticati con `firebase login`.",
    });
  }
});

app.get("/api/license/status", async (_req, res) => {
  try {
    const { stdout } = await execFileP(NODE, ["scripts/filex-license-admin.mjs", "status"], {
      cwd: ROOT,
      timeout: 60_000,
    });
    res.json({ ok: true, data: stdout.trim() });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: String((error as { message?: string })?.message ?? error),
      hint: "Verifica di essere autenticati con `firebase login`.",
    });
  }
});

registerSupportRoutes(app, PORT);

app.get("/api/tests", async (_req, res) => {
  try {
    const pkg = JSON.parse(await readFile(join(ROOT, "package.json"), "utf8"));
    const tests = Object.entries(pkg.scripts ?? {})
      .filter(([name]) => name.startsWith("test:"))
      .map(([name, value]) => ({ name, command: value, description: testDescription(name) }));
    const categories = TEST_CATEGORIES
      .map((category) => ({
        ...category,
        tests: tests.filter((test) => testCategoryId(test.name) === category.id),
      }))
      .filter((category) => category.tests.length > 0);
    res.json({ ok: true, categories });
  } catch (error) {
    res.status(500).json({ ok: false, error: String((error as { message?: string })?.message ?? error) });
  }
});

app.post("/api/tests/run", async (req, res) => {
  const scripts = Array.isArray(req.body?.scripts) ? req.body.scripts.map(String) : [];
  if (scripts.length === 0) {
    res.status(400).json({ error: "Nessun test selezionato." });
    return;
  }
  if (scripts.length > 1) {
    res.status(400).json({ error: "Avvia un test alla volta per ottenere un log affidabile." });
    return;
  }
  try {
    const pkg = JSON.parse(await readFile(join(ROOT, "package.json"), "utf8"));
    if (!(scripts[0] in (pkg.scripts ?? {})) || !scripts[0].startsWith("test:")) {
      res.status(400).json({ error: "Test non consentito." });
      return;
    }
  } catch {
    res.status(500).json({ error: "Impossibile verificare i test disponibili." });
    return;
  }
  const id = `tests-${Date.now()}`;
  const result = await startProcess(id, "Test", { file: NPM_COMMAND, args: ["run", scripts[0]] }, { cwd: ROOT });
  res.json({ ok: result.ok, error: result.error, id });
});

app.get("/api/tests/:id/status", async (req, res) => {
  const { id } = req.params;
  if (!/^tests-\d+$/u.test(id)) {
    res.status(400).json({ error: "Identificativo test non valido." });
    return;
  }
  res.json({ id, running: await isRunning(id) });
});

app.post("/api/project-health/run", async (_req, res) => {
  const result = await startProcess(
    PROJECT_AUDIT_ID,
    "Audit qualità progetto",
    { file: NODE, args: ["scripts/audit-project-health.mjs"] },
    { cwd: ROOT },
  );
  res.json({ ...result, id: PROJECT_AUDIT_ID });
});

app.get("/api/project-health/status", async (_req, res) => {
  res.json({ running: await isRunning(PROJECT_AUDIT_ID) });
});

app.get("/api/processes", async (_req, res) => {
  const running = await listRunning(DEV_TOOLS);
  res.json({ running });
});

app.get("/api/release/suite/status", async (_req, res) => {
  try {
    const pkg = JSON.parse(await readFile(join(ROOT, "apps", "filex-desktop", "package.json"), "utf8")) as { version?: string };
    const currentVersion = String(pkg.version ?? "0.0.0");
    const [{ stdout: branch }, { stdout: changes }, currentTag, publishedTag, changelogVersion] = await Promise.all([
      execFileP("git", ["branch", "--show-current"], { cwd: ROOT, timeout: 5_000 }),
      execFileP("git", ["status", "--short"], { cwd: ROOT, timeout: 5_000 }),
      execFileP("git", ["tag", "--list", `suite-v${currentVersion}`], { cwd: ROOT, timeout: 5_000 }),
      execFileP("git", ["tag", "--merged", "HEAD", "--list", "suite-v*", "--sort=-version:refname"], { cwd: ROOT, timeout: 5_000 }),
      readLatestSuiteChangelogVersion(),
    ]);
    const effectiveChanges = releaseBlockingChanges(changes);
    const currentVersionAlreadyPublished = currentTag.stdout.trim() === `suite-v${currentVersion}`;
    const latestPublishedTag = publishedTag.stdout.trim().split(/\r?\n/u).find(Boolean) ?? null;
    const latestPublishedVersion = latestPublishedTag?.replace(/^suite-v/u, "") ?? null;
    const suggestedVersion = changelogVersion && (
      !latestPublishedVersion || compareSuiteVersions(changelogVersion, latestPublishedVersion) > 0
    ) ? changelogVersion : null;
    res.json({
      ok: true,
      currentVersion,
      latestPublishedVersion,
      currentVersionAlreadyPublished,
      changelogVersion,
      // Il changelog e' la fonte di verita: non inventiamo una patch se non
      // esiste ancora una voce FileX Suite piu nuova dell'ultima pubblicata.
      suggestedVersion,
      branch: branch.trim(),
      clean: effectiveChanges.length === 0,
      changedFiles: effectiveChanges.length,
      changesSummary: effectiveChanges.join("\n") || "Nessuna modifica in attesa.",
      running: await isRunning(SUITE_RELEASE_ID),
    });
  } catch (error) {
    res.status(500).json({ ok: false, error: String((error as Error)?.message ?? error) });
  }
});

function validSuiteVersion(value: unknown): string | null {
  const version = String(value ?? "").trim();
  return /^\d+\.\d+\.\d+$/u.test(version) ? version : null;
}

app.post("/api/release/suite/preflight", async (req, res) => {
  const version = validSuiteVersion(req.body?.version);
  if (!version) {
    res.status(400).json({ ok: false, error: "Versione non valida. Usa il formato X.Y.Z." });
    return;
  }
  const result = await startProcess(
    SUITE_RELEASE_ID,
    `Preflight FileX Suite ${version}`,
    { file: SUITE_RELEASE_BAT, args: [version, "--preflight"] },
    { cwd: ROOT },
  );
  res.json({ ...result, id: SUITE_RELEASE_ID });
});

app.post("/api/release/suite/publish", async (req, res) => {
  const version = validSuiteVersion(req.body?.version);
  if (!version) {
    res.status(400).json({ ok: false, error: "Versione non valida. Usa il formato X.Y.Z." });
    return;
  }
  if (req.body?.confirmed !== true) {
    res.status(400).json({ ok: false, error: "Conferma la pubblicazione dalla dashboard prima di procedere." });
    return;
  }
  const result = await startProcess(
    SUITE_RELEASE_ID,
    `Release FileX Suite ${version}`,
    { file: SUITE_RELEASE_BAT, args: [version, "--publish", `PUBBLICA-suite-v${version}`] },
    { cwd: ROOT },
  );
  res.json({ ...result, id: SUITE_RELEASE_ID });
});

app.post("/api/release/suite/stop", async (_req, res) => {
  res.json(await stopProcess(SUITE_RELEASE_ID));
});

app.get("/api/release/tools", async (_req, res) => {
  try {
    const [{ stdout: branch }, { stdout: changes }, tools] = await Promise.all([
      execFileP("git", ["branch", "--show-current"], { cwd: ROOT, timeout: 5_000 }),
      execFileP("git", ["status", "--short"], { cwd: ROOT, timeout: 5_000 }),
      Promise.all(COMPONENT_RELEASES.map(async (component) => {
        const pkg = JSON.parse(await readFile(join(ROOT, component.packagePath), "utf8")) as { version?: unknown };
        const version = validComponentVersion(pkg.version);
        const workflow = await readComponentWorkflowRun(component.id).catch(() => null);
        const preparation = await readComponentReleasePreparation(component, version);
        return {
          ...component,
          version,
          versionAlreadyPublished: await componentVersionAlreadyPublished(component, version),
          releasePrepared: preparation.prepared,
          releaseIssues: preparation.issues,
          workflow,
        };
      })),
    ]);
    const blockingChanges = releaseBlockingChanges(changes);
    const metadataOwners = await componentMetadataOwners(blockingChanges);
    const toolsWithChanges = tools.map((tool) => ({
      ...tool,
      changedFiles: componentReleaseFiles(blockingChanges, tool.id, metadataOwners),
    }));
    res.json({
      ok: true,
      branch: branch.trim(),
      clean: changes.trim().length === 0,
      changedFiles: changes.trim() ? changes.trim().split(/\r?\n/u).length : 0,
      releaseAllowed: blockingChanges.length === 0,
      blockingChanges,
      tools: toolsWithChanges,
    });
  } catch (error) {
    res.status(500).json({ ok: false, error: String((error as Error)?.message ?? error) });
  }
});

app.post("/api/git/commit-push", async (req, res) => {
  try {
    const { stdout: branch } = await execFileP("git", ["branch", "--show-current"], { cwd: ROOT, timeout: 5_000 });
    if (branch.trim() !== "main") throw new Error("Il commit automatico è consentito solo dal branch main.");
    const { stdout: status } = await execFileP("git", ["status", "--short"], { cwd: ROOT, timeout: 5_000 });
    const allPaths = parseStatusPaths(status);
    const blockingPaths = releaseBlockingChanges(status);
    if (blockingPaths.length === 0) return res.json({ ok: true, committed: false, message: "Nessuna modifica di release da committare." });
    const { stdout: preExistingStage } = await execFileP("git", ["diff", "--cached", "--name-only"], { cwd: ROOT, timeout: 5_000 });
    if (preExistingStage.trim()) throw new Error("Ci sono già file in stage creati fuori dalla Dev Console. Committali o rimuovili dallo stage prima di continuare, così non verranno mescolati.");
    const metadataOwners = await componentMetadataOwners(allPaths);
    const requested: string[] = Array.isArray(req.body?.components) ? req.body.components.map((value: unknown) => String(value)) : [];
    const selected: Array<ComponentReleaseId | "suite"> = requested.length > 0
      ? requested.filter((value): value is ComponentReleaseId | "suite" => value === "suite" || Boolean(componentReleaseById(value)))
      : [...new Set([
        ...blockingPaths.map(componentFromPath).filter((value): value is ComponentReleaseId | "suite" => value !== null),
        ...metadataOwners,
      ])];
    const includeChangelog = req.body?.includeChangelog !== false;
    const paths = allPaths.filter((path) => {
      if (includeChangelog && path === "CHANGELOG.md") return selected.includes("suite") || selected.some((componentId) => componentId !== "suite" && metadataOwners.has(componentId));
      if (selected.includes("suite") && path.startsWith("apps/filex-desktop/")) return true;
      return selected.some((componentId) => componentId !== "suite" && componentReleaseFiles([path], componentId, metadataOwners, true).length > 0);
    });
    if (paths.length === 0) throw new Error("Nessun file autorizzato per i componenti selezionati.");
    await execFileP("git", ["fetch", "origin", "main"], { cwd: ROOT, timeout: 30_000 });
    const { stdout: divergence } = await execFileP("git", ["rev-list", "--left-right", "--count", "origin/main...HEAD"], { cwd: ROOT, timeout: 5_000 });
    const [behind, ahead] = divergence.trim().split(/\s+/u).map(Number);
    if (behind > 0) throw new Error("Il branch locale è indietro rispetto a origin/main. Sincronizzalo prima del commit automatico.");
    await execFileP("git", ["add", "--", ...paths], { cwd: ROOT, timeout: 10_000 });
    const { stdout: staged } = await execFileP("git", ["diff", "--cached", "--name-only"], { cwd: ROOT, timeout: 5_000 });
    if (!staged.trim()) throw new Error("Nessun file è stato messo in stage.");
    let defaultMessage = "release: prepare component changes";
    if (selected.length === 1 && selected[0] !== "suite") {
      const component = componentReleaseById(selected[0]);
      const pkg = component ? JSON.parse(await readFile(join(ROOT, component.packagePath), "utf8")) as { version?: unknown } : null;
      if (component && validComponentVersion(pkg?.version)) defaultMessage = `release: ${component.id} v${pkg!.version}`;
    }
    const rawMessage = typeof req.body?.message === "string" ? req.body.message : defaultMessage;
    const message = rawMessage.replace(/[\r\n]+/gu, " ").trim().slice(0, 120) || "release: prepare component changes";
    await execFileP("git", ["commit", "-m", message], { cwd: ROOT, timeout: 30_000 });
    await execFileP("git", ["push", "origin", "main"], { cwd: ROOT, timeout: 120_000 });
    res.json({ ok: true, committed: true, pushed: true, message, paths: staged.trim().split(/\r?\n/u), aheadBefore: ahead });
  } catch (error) {
    res.status(400).json({ ok: false, error: String((error as Error)?.message ?? error) });
  }
});

app.post("/api/release/tools/:id/prepare", async (req, res) => {
  const component = componentReleaseById(req.params.id);
  if (!component) {
    res.status(404).json({ ok: false, error: "Tool non supportato per la release." });
    return;
  }
  try {
    const { stdout: branch } = await execFileP("git", ["branch", "--show-current"], { cwd: ROOT, timeout: 5_000 });
    if (branch.trim() !== "main") throw new Error("La preparazione automatica è consentita solo dal branch main.");
    const pkg = JSON.parse(await readFile(join(ROOT, component.packagePath), "utf8")) as { version?: unknown };
    const currentVersion = validComponentVersion(pkg.version);
    if (!currentVersion) throw new Error(`Versione non valida in ${component.packagePath}.`);
    const currentPublished = await componentVersionAlreadyPublished(component, currentVersion);
    const requestedVersion = validComponentVersion(req.body?.version);
    const targetVersion = currentPublished ? requestedVersion : currentVersion;
    if (!targetVersion) throw new Error("Versione non valida. Usa il formato X.Y.Z.");
    const { stdout } = await execFileP(NODE, [COMPONENT_PREPARE_SCRIPT, component.id, component.packagePath, component.label, targetVersion, String(req.body?.note ?? "")], { cwd: ROOT, timeout: 15_000 });
    await runComponentPreflight(component, targetVersion);
    res.json({ ok: true, component: component.id, version: targetVersion, message: stdout.trim() });
  } catch (error) {
    res.status(400).json({ ok: false, error: String((error as Error)?.message ?? error) });
  }
});

app.get("/api/release/tools/queue", (_req, res) => {
  res.json({ running: releaseQueueRunning, items: releaseQueue });
});

app.post("/api/release/tools/queue", async (req, res) => {
  try {
    const requested = Array.isArray(req.body?.components) ? req.body.components.map((value: unknown) => String(value)) : [];
    const components = [...new Set<string>(requested)].map((id: string) => componentReleaseById(id)).filter((component): component is typeof COMPONENT_RELEASES[number] => component !== null);
    if (components.length === 0) throw new Error("Seleziona almeno un tool da mettere in coda.");
    const { stdout: branch } = await execFileP("git", ["branch", "--show-current"], { cwd: ROOT, timeout: 5_000 });
    if (branch.trim() !== "main") throw new Error("La coda release richiede il branch main.");
    await execFileP("git", ["fetch", "origin", "main"], { cwd: ROOT, timeout: 30_000 });
    const [{ stdout: head }, { stdout: remoteHead }] = await Promise.all([
      execFileP("git", ["rev-parse", "HEAD"], { cwd: ROOT, timeout: 5_000 }),
      execFileP("git", ["rev-parse", "origin/main"], { cwd: ROOT, timeout: 5_000 }),
    ]);
    if (head.trim() !== remoteHead.trim()) throw new Error("Il commit locale non coincide con origin/main. Esegui prima Commit + Push.");
    const { stdout: changes } = await execFileP("git", ["status", "--short"], { cwd: ROOT, timeout: 5_000 });
    const changedPaths = parseStatusPaths(changes);
    const metadataOwners = await componentMetadataOwners(changedPaths);
    const newItems: ReleaseQueueItem[] = [];
    for (const component of components) {
      const pkg = JSON.parse(await readFile(join(ROOT, component.packagePath), "utf8")) as { version?: unknown };
      const version = validComponentVersion(pkg.version);
      if (!version) throw new Error(`Versione non valida per ${component.label}.`);
      if (componentReleaseFiles(changedPaths, component.id, metadataOwners).length > 0) throw new Error(`Esegui prima Commit + Push per ${component.label}.`);
      if (await componentVersionAlreadyPublished(component, version)) throw new Error(`${component.label} ${version} è già pubblicato.`);
      await runComponentPreflight(component, version);
      if (releaseQueue.some((item) => item.component === component.id && ["pending", "running"].includes(item.status))) continue;
      newItems.push({ id: `${component.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, component: component.id, version, status: "pending", workflow: null, error: null });
    }
    releaseQueue.push(...newItems);
    void processReleaseQueue();
    res.json({ ok: true, items: releaseQueue });
  } catch (error) {
    res.status(400).json({ ok: false, error: String((error as Error)?.message ?? error) });
  }
});

async function processReleaseQueue(): Promise<void> {
  if (releaseQueueRunning) return;
  releaseQueueRunning = true;
  try {
    for (const item of releaseQueue.filter((candidate) => candidate.status === "pending")) {
      item.status = "running";
      const component = componentReleaseById(item.component)!;
      const requestedAt = Date.now();
      componentWorkflowRuns.set(component.id, { requestedAt, runId: null });
      try {
        await execFileP("gh", ["workflow", "run", "windows-release.yml", "--repo", "gennaromazza/imagetools", "--ref", "main", "-f", `component=${component.id}`, "-f", "channel=stable", "-f", `version=${item.version}`, "-f", `min_suite_version=${component.minSuiteVersion}`], { cwd: ROOT, timeout: 30_000 });
        let workflow: ComponentWorkflowRun | null = null;
        for (let attempt = 0; attempt < 720; attempt += 1) {
          await sleep(5_000);
          workflow = await readComponentWorkflowRun(component.id);
          if (workflow && workflow.status === "completed") break;
        }
        item.workflow = workflow;
        if (!workflow || workflow.status !== "completed" || workflow.conclusion !== "success") throw new Error(workflow?.conclusion ? `Workflow concluso con esito ${workflow.conclusion}.` : "Workflow non rilevato entro il tempo limite.");
        item.status = "success";
      } catch (error) {
        item.status = "error";
        item.error = String((error as Error)?.message ?? error);
        break;
      }
    }
  } finally {
    releaseQueueRunning = false;
  }
}

app.post("/api/release/tools/:id/publish", async (req, res) => {
  const component = componentReleaseById(req.params.id);
  if (!component) {
    res.status(404).json({ ok: false, error: "Tool non supportato per la release." });
    return;
  }
  if (req.body?.confirmed !== true) {
    res.status(400).json({ ok: false, error: "Conferma la pubblicazione dalla dashboard prima di procedere." });
    return;
  }

  try {
    const [{ stdout: branch }, { stdout: changes }, pkg] = await Promise.all([
      execFileP("git", ["branch", "--show-current"], { cwd: ROOT, timeout: 5_000 }),
      execFileP("git", ["status", "--short"], { cwd: ROOT, timeout: 5_000 }),
      readFile(join(ROOT, component.packagePath), "utf8").then((raw) => JSON.parse(raw) as { version?: unknown }),
    ]);
    const version = validComponentVersion(pkg.version);
    if (!version) throw new Error(`Versione non valida in ${component.packagePath}.`);
    if (branch.trim() !== "main") throw new Error("La release di un tool e' consentita solo dal branch main.");
    const changedPaths = parseStatusPaths(changes);
    const metadataOwners = await componentMetadataOwners(changedPaths);
    if (componentReleaseFiles(changedPaths, component.id, metadataOwners).length) {
      throw new Error("Ci sono modifiche di questo tool: effettua prima Commit + Push.");
    }

    await execFileP("git", ["fetch", "origin", "main"], { cwd: ROOT, timeout: 30_000 });
    const [{ stdout: head }, { stdout: remoteHead }] = await Promise.all([
      execFileP("git", ["rev-parse", "HEAD"], { cwd: ROOT, timeout: 5_000 }),
      execFileP("git", ["rev-parse", "origin/main"], { cwd: ROOT, timeout: 5_000 }),
    ]);
    if (head.trim() !== remoteHead.trim()) throw new Error("Il commit locale non coincide con origin/main. Esegui prima Commit + Push.");
    await runComponentPreflight(component, version);

    if (await componentVersionAlreadyPublished(component, version)) {
      throw new Error(`Esiste gia' una release del tool alla versione ${version}. Incrementa la versione prima di pubblicare.`);
    }

    componentWorkflowRuns.set(component.id, { requestedAt: Date.now(), runId: null });
    await execFileP(
      "gh",
      [
        "workflow", "run", "windows-release.yml", "--repo", "gennaromazza/imagetools", "--ref", "main",
        "-f", `component=${component.id}`,
        "-f", "channel=stable",
        "-f", `version=${version}`,
        "-f", `min_suite_version=${component.minSuiteVersion}`,
      ],
      { cwd: ROOT, timeout: 30_000 },
    );
    res.json({ ok: true, component: component.id, version, message: "Workflow GitHub avviato: attendi l'aggiornamento dello stato." });
  } catch (error) {
    res.status(400).json({ ok: false, error: String((error as Error)?.message ?? error) });
  }
});

app.post("/api/release/tools/:id/stop", async (req, res) => {
  const component = componentReleaseById(req.params.id);
  const requested = component ? componentWorkflowRuns.get(component.id) : null;
  if (!component || !requested?.runId) {
    res.status(400).json({ ok: false, error: "Nessun workflow GitHub del tool individuato da arrestare." });
    return;
  }
  try {
    await execFileP("gh", ["run", "cancel", requested.runId, "--repo", "gennaromazza/imagetools"], { cwd: ROOT, timeout: 30_000 });
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ ok: false, error: String((error as Error)?.message ?? error) });
  }
});

app.use(express.static(join(PKG_DIR, "public"), {
  setHeaders: (response) => response.setHeader("Cache-Control", "no-store"),
}));

const server = app.listen(PORT, HOST, () => {
  console.log(`\n  FILEX DEV CONSOLE`);
  console.log(`  Dashboard: http://${HOST}:${PORT}`);
  console.log(`  Root repo : ${ROOT}\n`);
});

// Riavvio della sola console: i tool gestiti restano attivi (il registro è su
// file). Il nuovo processo parte solo dopo che la porta è stata liberata.
app.post("/api/dev/restart", (_req, res) => {
  res.json({ ok: true });
  setTimeout(() => {
    server.close(() => {
      spawn(process.execPath, [...process.execArgv, ...process.argv.slice(1)], {
        cwd: PKG_DIR,
        detached: true,
        stdio: "ignore",
        windowsHide: true,
      }).unref();
      process.exit(0);
    });
    server.closeAllConnections();
  }, 250);
});
