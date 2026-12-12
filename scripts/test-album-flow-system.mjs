import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

// Controlli statici di presenza e coerenza: confermano che i pezzi dichiarati nella documentazione esistono nel codice,
// che ogni test è raggiungibile da uno script e dalla Dev Console. Non sostituiscono le prove di comportamento
// (test:album-flow-engine, -model, -flow e -scenarios) né la prova visiva dell'editor.
const root = fileURLToPath(new URL("../", import.meta.url));
const read = (...parts) => readFileSync(join(root, ...parts), "utf8");
const src = (name) => read("apps", "album-flow", "src", name);

// ---------------------------------------------------------------- funzioni dichiarate
const app = src("App.tsx");
assert.ok(app.includes("consumePhotoSelectionHandoff"), "handoff Photo Selector assente");
assert.ok(app.includes("mergeIncomingProject"), "unione del reinvio dal Selector assente");
assert.ok(src("engine/generate.ts").includes("export function generateLayouts"), "motore dei layout dinamici assente");
assert.ok(src("engine/drop.ts").includes("export function resolveDropTarget"), "regole di rilascio (centro, bordo, area vuota) assenti");
assert.ok(src("model/autobuild.ts").includes("export function autoBuildAlbum"), "Auto Build assente");
assert.ok(src("model/chapters.ts").includes("export function createChapter"), "creazione capitoli assente");
assert.ok(src("model/templates.ts").includes("export function matchTemplates") && src("model/templates.ts").includes("export function applyTemplate"), "template dell'utente assenti");
assert.ok(src("components/TemplateEditor.tsx").includes("Libero (sovrapposte)"), "editor dei template (anche con sovrapposizioni) assente");
assert.ok(src("model/import.ts").includes("export function planImport"), "pianificazione dell'importazione (duplicati) assente");
assert.ok(src("model/library.ts").includes("export function unusedAssets"), "distinzione tra foto usate e non usate assente");
assert.ok(src("model/exif.ts").includes("readCaptureTimeFromBlob"), "ora di scatto dal file nel browser assente");
assert.ok(src("model/portability.ts").includes("filex-album-project"), "formato del file progetto assente");
assert.ok(src("render/export.ts").includes("exportSpreads"), "esportazione degli spread assente");

const dock = src("components/LibraryDock.tsx");
assert.ok(dock.includes("thumb--used") || src("components/LibraryDock.tsx").includes("uses"), "libreria con stato d'uso assente");
assert.ok(dock.includes("data-asset-id"), "miniature della libreria non identificabili");
assert.ok(dock.includes("onKeyDown"), "navigazione da tastiera nella libreria assente");
assert.ok(src("components/SpreadView.tsx").includes("draggable"), "trascinamento delle foto nello spread assente");
assert.ok(src("components/SpreadView.tsx").includes("DividerHandle"), "separatori trascinabili assenti");
assert.match(src("components/SpreadView.tsx"), /draft\?\.kind === "frame"[^`]*is-resizing/, "durante lo spostamento libero le transizioni vanno spente (is-resizing): altrimenti la foto insegue il mouse e la maniglia resta indietro");
const workspace = src("components/Workspace.tsx");
assert.ok(workspace.includes("ArrowLeft") && workspace.includes("\"?\""), "scorciatoie da tastiera assenti");
assert.ok(workspace.includes("writeRatingToXmp"), "scrittura delle stelle nel file XMP assente");
assert.ok(src("components/Filmstrip.tsx").includes("spread"), "striscia degli spread assente");
assert.ok(src("components/ClientPreview.tsx").length > 100, "anteprima cliente assente");
assert.ok(src("components/Home.tsx").includes("board"), "Home a colonne assente");
assert.ok(src("components/NewAlbumDialog.tsx").includes("Formati comuni"), "finestra Nuovo album con i formati assente");
assert.ok(src("render/spread-svg.ts").includes("data-safe-area"), "zona sicura nel rendering assente");
// Caroselli e storie per i social: motore, finestra e ingressi. Lo schema del progetto non deve conoscerli (archivio locale).
assert.ok(src("social/plan.ts").includes("export function planCarousel"), "piano automatico dei caroselli assente");
assert.ok(src("social/render.ts").includes("export function renderSlideSvg"), "disegno delle slide per i social assente");
assert.ok(src("social/export-core.ts").includes("export async function exportCarouselWith"), "esportazione dei caroselli assente");
assert.ok(src("components/SocialStudio.tsx").includes("Carosello per i social"), "finestra dei caroselli assente");
assert.ok(workspace.includes("SocialStudio") && workspace.includes("startInSocial"), "ingresso «Carosello» nel Workspace assente");
assert.ok(src("components/Home.tsx").includes("Nuovo carosello"), "ingresso «Nuovo carosello» nella Home assente");
assert.ok(!/carousel|carosell/i.test(read("packages", "shared-types", "src", "album-flow-v2.ts")), "i caroselli non devono entrare nello schema v2 senza una decisione dell'utente");
// Inquadratura, stile dei testi, suggerimenti e varietà dei caroselli: motore e interfaccia.
assert.ok(src("social/framing.ts").includes("export function normalizeFraming") && src("social/usePreviewInteraction.ts").includes("photoAt") && src("social/hit.ts").includes("export function photoAt"), "inquadratura delle foto nei caroselli assente");
assert.ok(src("social/suggest.ts").includes("export function suggestText") && src("components/SocialTextFields.tsx").includes("Suggerisci"), "suggerimenti dei testi nei caroselli assenti");
assert.ok(src("components/SocialStudio.tsx").includes("Altra variante") && src("social/plan.ts").includes("export function freshSeed"), "varietà dei caroselli (altra variante, seme) assente");
assert.ok(src("components/SocialFraming.tsx").includes("Inquadratura") && src("components/SocialTextFields.tsx").includes("Carattere"), "pannelli di inquadratura e stile dei testi assenti");
// Pagina del sito sui caroselli Instagram: esiste, è coerente e non rimanda a file mancanti.
const carouselPagePath = join(root, "website", "strumenti", "album-flow", "caroselli-instagram");
assert.ok(existsSync(join(carouselPagePath, "index.html")), "pagina del sito sui caroselli assente");
const carouselPage = readFileSync(join(carouselPagePath, "index.html"), "utf8");
assert.ok(carouselPage.includes('rel="canonical" href="https://filexsuite.com/strumenti/album-flow/caroselli-instagram/"'), "canonical della pagina caroselli errato");
assert.ok(carouselPage.includes("Album Flow") && carouselPage.includes("Image Select Pro") && carouselPage.includes("FileX All Access"), "la pagina deve dire che è parte di Album Flow, da dove arrivano le foto e che è inclusa in All Access");
assert.ok(carouselPage.includes("Ancora da completare") && carouselPage.includes("Pubblicazione diretta"), "la pagina deve dichiarare i limiti attuali");
for (const block of carouselPage.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(block[1]);
for (const reference of carouselPage.matchAll(/(?:src|href)="((?:\.\.\/)+(?:assets|strumenti|guide|supporto|privacy|termini)[^"#]*)"/g)) {
  const target = join(carouselPagePath, reference[1]);
  assert.ok(existsSync(target) || existsSync(join(target, "index.html")), `la pagina caroselli rimanda a un file che non c'è: ${reference[1]}`);
}
for (const sitemap of ["sitemap.xml", "sitemap-filex-suite.xml"]) {
  assert.ok(readFileSync(join(root, "website", sitemap), "utf8").includes("/strumenti/album-flow/caroselli-instagram/"), `la pagina caroselli manca in ${sitemap}`);
}
assert.ok(readFileSync(join(root, "website", "strumenti", "album-flow", "index.html"), "utf8").includes("caroselli-instagram/index.html"), "la pagina di Album Flow deve rimandare a quella dei caroselli");
// Pagina del sito sulle pagine libere: esiste, è coerente, dichiara i limiti e non rimanda a file mancanti.
const freePagePath = join(root, "website", "strumenti", "album-flow", "pagine-libere");
assert.ok(existsSync(join(freePagePath, "index.html")), "pagina del sito sulle pagine libere assente");
const freePage = readFileSync(join(freePagePath, "index.html"), "utf8");
assert.ok(freePage.includes('rel="canonical" href="https://filexsuite.com/strumenti/album-flow/pagine-libere/"'), "canonical della pagina sulle pagine libere errato");
assert.ok(freePage.includes("Album Flow") && freePage.includes("FileX All Access") && freePage.includes("Specifiche tecniche") && freePage.includes("12 foto"), "la pagina sulle pagine libere deve nominare Album Flow, All Access, le specifiche e il limite delle 12 foto");
for (const block of freePage.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(block[1]);
for (const reference of freePage.matchAll(/(?:src|href)="((?:\.\.\/)+(?:assets|strumenti|guide|supporto|privacy|termini)[^"#]*)"/g)) {
  const target = join(freePagePath, reference[1]);
  assert.ok(existsSync(target) || existsSync(join(target, "index.html")), `la pagina sulle pagine libere rimanda a un file che non c'è: ${reference[1]}`);
}
for (const sitemap of ["sitemap.xml", "sitemap-filex-suite.xml"]) {
  assert.ok(readFileSync(join(root, "website", sitemap), "utf8").includes("/strumenti/album-flow/pagine-libere/"), `la pagina sulle pagine libere manca in ${sitemap}`);
}
assert.ok(readFileSync(join(root, "website", "strumenti", "album-flow", "index.html"), "utf8").includes("pagine-libere/index.html"), "la pagina di Album Flow deve rimandare a quella sulle pagine libere");
// Pagina del sito sul lavoro da due PC: esiste, è coerente, spiega che con lettere di unità diverse le foto si ritrovano
// da sole (dalla 0.2.58 non serve più la stessa lettera) e non rimanda a file mancanti.
const twoPcPath = join(root, "website", "strumenti", "album-flow", "due-pc");
assert.ok(existsSync(join(twoPcPath, "index.html")), "pagina del sito sul lavoro da due PC assente");
const twoPc = readFileSync(join(twoPcPath, "index.html"), "utf8");
assert.ok(twoPc.includes('rel="canonical" href="https://filexsuite.com/strumenti/album-flow/due-pc/"'), "canonical della pagina sui due PC errato");
assert.ok(twoPc.includes("Salva sul file") && twoPc.includes("FileX All Access") && twoPc.includes("Specifiche tecniche") && twoPc.includes("Lettere diverse sui due PC") && !twoPc.includes("stessa lettera"), "la pagina sui due PC deve nominare «Salva sul file», All Access, le specifiche e spiegare che con lettere di unità diverse le foto si ritrovano da sole");
for (const block of twoPc.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(block[1]);
for (const reference of twoPc.matchAll(/(?:src|href)="((?:\.\.\/)+(?:assets|strumenti|guide|supporto|privacy|termini|pagine-libere|caroselli-instagram)[^"#]*)"/g)) {
  const target = join(twoPcPath, reference[1]);
  assert.ok(existsSync(target) || existsSync(join(target, "index.html")), `la pagina sui due PC rimanda a un file che non c'è: ${reference[1]}`);
}
for (const sitemap of ["sitemap.xml", "sitemap-filex-suite.xml"]) {
  assert.ok(readFileSync(join(root, "website", sitemap), "utf8").includes("/strumenti/album-flow/due-pc/"), `la pagina sui due PC manca in ${sitemap}`);
}
assert.ok(readFileSync(join(root, "website", "strumenti", "album-flow", "index.html"), "utf8").includes("due-pc/index.html"), "la pagina di Album Flow deve rimandare a quella sui due PC");
// Pagina del sito su ortografia e data dell'evento: esiste, è coerente, nomina i pulsanti veri e non rimanda a file mancanti.
const textDatesPath = join(root, "website", "strumenti", "album-flow", "testi-e-date");
assert.ok(existsSync(join(textDatesPath, "index.html")), "pagina del sito su testi e date assente");
const textDates = readFileSync(join(textDatesPath, "index.html"), "utf8");
assert.ok(textDates.includes('rel="canonical" href="https://filexsuite.com/strumenti/album-flow/testi-e-date/"'), "canonical della pagina su testi e date errato");
for (const label of ["Data dell'evento", "Quale giorno è l'evento?", "Un'altra data…", "Correggi", "Mostra", "Va bene così", "Aggiungi al dizionario", "FileX All Access", "Specifiche tecniche"]) {
  assert.ok(textDates.includes(label), `la pagina su testi e date deve nominare «${label}»`);
  if (!["FileX All Access", "Specifiche tecniche", "Aggiungi al dizionario"].includes(label)) assert.ok(src("components/EventDate.tsx").includes(label), `«${label}» citato dal sito non esiste più in EventDate.tsx`);
}
for (const block of textDates.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(block[1]);
for (const reference of textDates.matchAll(/(?:src|href)="((?:\.\.\/)+[^"#]*)"/g)) {
  const target = join(textDatesPath, reference[1]);
  assert.ok(existsSync(target) || existsSync(join(target, "index.html")), `la pagina su testi e date rimanda a un file che non c'è: ${reference[1]}`);
}
for (const sitemap of ["sitemap.xml", "sitemap-filex-suite.xml"]) {
  assert.ok(readFileSync(join(root, "website", sitemap), "utf8").includes("/strumenti/album-flow/testi-e-date/"), `la pagina su testi e date manca in ${sitemap}`);
}
assert.ok(readFileSync(join(root, "website", "strumenti", "album-flow", "index.html"), "utf8").includes("testi-e-date/index.html"), "la pagina di Album Flow deve rimandare a quella su testi e date");
// Pagina del sito sul connettore AI: esiste, è coerente, nomina i pulsanti veri e non rimanda a file mancanti.
const agentPagePath = join(root, "website", "strumenti", "album-flow", "connettore-ai");
assert.ok(existsSync(join(agentPagePath, "index.html")), "pagina del sito sul connettore AI assente");
const agentPage = readFileSync(join(agentPagePath, "index.html"), "utf8");
assert.ok(agentPage.includes('rel="canonical" href="https://filexsuite.com/strumenti/album-flow/connettore-ai/"'), "canonical della pagina sul connettore AI errato");
for (const label of ["Connetti AI", "Il tuo stile", "FileX All Access", "Specifiche tecniche"]) {
  assert.ok(agentPage.includes(label), `la pagina sul connettore AI deve nominare «${label}»`);
  if (label !== "FileX All Access" && label !== "Specifiche tecniche") assert.ok(src("components/AgentConnectDialog.tsx").includes(label) || src("components/StylePanel.tsx").includes(label) || src("components/Home.tsx").includes(label), `«${label}» citato dal sito non esiste più nell'app`);
}
for (const block of agentPage.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(block[1]);
for (const reference of agentPage.matchAll(/(?:src|href)="((?:\.\.\/)+[^"#]*)"/g)) {
  const target = join(agentPagePath, reference[1]);
  assert.ok(existsSync(target) || existsSync(join(target, "index.html")), `la pagina sul connettore AI rimanda a un file che non c'è: ${reference[1]}`);
}
for (const sitemap of ["sitemap.xml", "sitemap-filex-suite.xml"]) {
  assert.ok(readFileSync(join(root, "website", sitemap), "utf8").includes("/strumenti/album-flow/connettore-ai/"), `la pagina sul connettore AI manca in ${sitemap}`);
}
assert.ok(readFileSync(join(root, "website", "strumenti", "album-flow", "index.html"), "utf8").includes("connettore-ai/index.html"), "la pagina di Album Flow deve rimandare a quella sul connettore AI");
// Pagina del sito sui look da LUT: esiste, è coerente, nomina i pulsanti veri e non rimanda a file mancanti.
const lookPath = join(root, "website", "strumenti", "album-flow", "look-lut");
assert.ok(existsSync(join(lookPath, "index.html")), "pagina del sito sui look da LUT assente");
const lookPage = readFileSync(join(lookPath, "index.html"), "utf8");
assert.ok(lookPage.includes('rel="canonical" href="https://filexsuite.com/strumenti/album-flow/look-lut/"'), "canonical della pagina sui look da LUT errato");
for (const label of ["Carica .cube…", "Nessun look", "Intensità", "Tutto lo spread", "Togli dai miei look", "FileX All Access", "Specifiche tecniche"]) {
  assert.ok(lookPage.includes(label), `la pagina sui look da LUT deve nominare «${label}»`);
  if (!["FileX All Access", "Specifiche tecniche"].includes(label)) assert.ok(src("components/ColorEditor.tsx").includes(label), `«${label}» citato dal sito non esiste più in ColorEditor.tsx`);
}
for (const block of lookPage.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(block[1]);
for (const reference of lookPage.matchAll(/(?:src|href)="((?:\.\.\/)+[^"#]*)"/g)) {
  const target = join(lookPath, reference[1]);
  assert.ok(existsSync(target) || existsSync(join(target, "index.html")), `la pagina sui look da LUT rimanda a un file che non c'è: ${reference[1]}`);
}
for (const sitemap of ["sitemap.xml", "sitemap-filex-suite.xml"]) {
  assert.ok(readFileSync(join(root, "website", sitemap), "utf8").includes("/strumenti/album-flow/look-lut/"), `la pagina sui look da LUT manca in ${sitemap}`);
}
assert.ok(readFileSync(join(root, "website", "strumenti", "album-flow", "index.html"), "utf8").includes("look-lut/index.html"), "la pagina di Album Flow deve rimandare a quella sui look da LUT");
// Pagina del sito sull'editor del colore: esiste, è coerente, nomina i pulsanti veri e non rimanda a file mancanti.
const colorEditorPath = join(root, "website", "strumenti", "album-flow", "editor-colore");
assert.ok(existsSync(join(colorEditorPath, "index.html")), "pagina del sito sull'editor del colore assente");
const colorEditorPage = readFileSync(join(colorEditorPath, "index.html"), "utf8");
assert.ok(colorEditorPage.includes('rel="canonical" href="https://filexsuite.com/strumenti/album-flow/editor-colore/"'), "canonical della pagina sull'editor del colore errato");
const colorSources = ["components/ColorEditor.tsx", "components/ColorTools.tsx", "components/ColorDialog.tsx"].map((file) => src(file)).join("\n");
for (const label of ["Copia impostazioni", "Incolla", "Tutto il capitolo", "Tutto l'album", "Tutto lo spread", "Bianco e nero", "Contagocce", "Vividezza", "Bianchi", "Neri", "Curva", "Ombre chiuse", "Luci bruciate", "Prima", "FileX All Access", "Specifiche tecniche"]) {
  assert.ok(colorEditorPage.includes(label), `la pagina sull'editor del colore deve nominare «${label}»`);
  if (!["FileX All Access", "Specifiche tecniche"].includes(label)) assert.ok(colorSources.includes(label), `«${label}» citato dal sito non esiste più nella finestra Colore`);
}
for (const block of colorEditorPage.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(block[1]);
for (const reference of colorEditorPage.matchAll(/(?:src|href)="((?:\.\.\/)+[^"#]*)"/g)) {
  const target = join(colorEditorPath, reference[1]);
  assert.ok(existsSync(target) || existsSync(join(target, "index.html")), `la pagina sull'editor del colore rimanda a un file che non c'è: ${reference[1]}`);
}
for (const sitemap of ["sitemap.xml", "sitemap-filex-suite.xml"]) {
  assert.ok(readFileSync(join(root, "website", sitemap), "utf8").includes("/strumenti/album-flow/editor-colore/"), `la pagina sull'editor del colore manca in ${sitemap}`);
}
assert.ok(readFileSync(join(root, "website", "strumenti", "album-flow", "index.html"), "utf8").includes("editor-colore/index.html"), "la pagina di Album Flow deve rimandare a quella sull'editor del colore");
// Gesti sulle pagine libere e varianti simili: i pezzi dell'interfaccia esistono e sono collegati.
assert.ok(src("engine/arrange.ts").includes("export function gapMeasures") && src("model/freeGroup.ts").includes("export function duplicateFrames") && src("components/AlignBar.tsx").includes("Distribuisci"), "gesti di gruppo delle pagine libere assenti");
assert.ok(src("components/AlternativesStrip.tsx").includes("onPreview") && src("components/SpreadView.tsx").includes("AlternativesStrip"), "striscia delle varianti simili sullo spread assente");
// Le lettere mostrate nel menu «Segna come» (K, P, M, I) devono essere davvero i tasti che segnano la foto, in libreria, sullo spread e
// nel visualizzatore, e non devono coincidere con altre scorciatoie (es. S = misure delle foto).
const tagLetters = [...src("components/LibraryDock.tsx").matchAll(/(?:cover|panorama|main|social): "([A-Z])"/g)].map((match) => match[1].toLowerCase());
assert.deepEqual(tagLetters.sort(), ["i", "k", "m", "p"], "lettere dei segnalini non attese");
for (const letter of tagLetters) {
  assert.ok(workspace.includes(`key === "${letter}"`), `il tasto ${letter.toUpperCase()} non segna le foto in Workspace`);
  assert.ok(src("components/PhotoViewer.tsx").includes('"kpmi"') , "il visualizzatore non conosce tutti i tasti dei segnalini");
}
assert.ok(!tagLetters.includes("s") && workspace.includes('key === "s") actions.toggleSizes()'), "S è riservato alle misure delle foto");

// Momenti e foto simili: logica nel pacchetto condiviso con il Selector, modello di Album Flow, interfaccia e scorciatoie.
const similarityPackage = read("packages", "photo-similarity", "src", "index.ts");
for (const name of ["findMoments", "findSimilarGroups", "computeFingerprint", "rankGroup", "rankForSpread"]) assert.ok(similarityPackage.includes(name), `il pacchetto condiviso photo-similarity non esporta ${name}`);
assert.ok(JSON.parse(read("apps", "album-flow", "package.json")).dependencies["@photo-tools/photo-similarity"], "Album Flow deve usare il pacchetto condiviso photo-similarity, non una copia");
const similar = src("model/similar.ts");
for (const name of ["analyzeLibrary", "stackEntries", "todoAssets", "momentPicks", "cycleAlternative", "suggestForSpread", "similarityIssues"]) assert.ok(similar.includes(`export function ${name}`), `model/similar.ts: ${name} assente`);
assert.ok(src("model/similarityOverrides.ts").includes("export function joinPhotos") && src("model/portability.ts").includes("similarity.apart"), "correzioni dei gruppi di simili (salvate e validate nel file dell'album) assenti");
assert.ok(workspace.includes('key === "a"') && workspace.includes("cycleAlternative"), "il tasto A (varianti simili nella cella) non è collegato");
assert.ok(!tagLetters.includes("a"), "A è riservato alle varianti simili");
assert.ok(dock.includes("SUGGESTED_TAB") && dock.includes("dock__moment") && dock.includes("thumb__stack"), "libreria senza scheda «Adatte a questo spread», intestazioni dei momenti o pile di simili");
assert.ok(src("components/Stage.tsx").includes("AlternativesPicker") && src("components/SpreadView.tsx").includes("cell__alts"), "varianti simili assenti dalla barra della foto o dalle celle");
assert.ok(src("components/AutoBuildDialog.tsx").includes("onePerGroup") && src("components/AutoBuildDialog.tsx").includes("followMoments"), "opzioni di Auto Build per foto simili e momenti assenti");

// ---------------------------------------------------------------- stile FileX
const css = src("styles.css");
for (const token of ["--bg: #1f2421", "--bg-panel: #2b312d", "--accent: #b89a63", "--text: #f2ece5", "--radius-md: 18px"]) {
  assert.ok(css.includes(token), `token grafico FileX mancante: ${token}`);
}

// ---------------------------------------------------------------- servizi condivisi con il desktop
const contractTs = read("packages", "desktop-contracts", "src", "index.ts");
const contractDts = read("packages", "desktop-contracts", "src", "index.d.ts");
assert.ok(contractTs.includes("revealInFolder") && contractDts.includes("revealInFolder"), "revealInFolder mancante nel contratto (index.ts e index.d.ts devono restare allineati)");
assert.ok(read("apps", "filex-desktop", "src", "preload.ts").includes("filex:reveal-in-folder"), "canale revealInFolder assente nel preload");
assert.ok(read("apps", "filex-desktop", "src", "main.ts").includes("filex:reveal-in-folder"), "gestore revealInFolder assente nel main process");
const metadata = read("packages", "photo-metadata", "src", "xmp-sidecar.ts");
assert.ok(metadata.includes("upsertXmpRating") && metadata.includes("readXmpRating"), "stelle XMP condivise assenti");
assert.ok(read("apps", "photo-selector-app", "src", "services", "xmp-sidecar.ts").includes("@photo-tools/photo-metadata"), "il Selector deve usare il pacchetto condiviso, non una copia");

// ---------------------------------------------------------------- l'utente ha detto che il PDF non serve
const pkg = JSON.parse(read("apps", "album-flow", "package.json"));
const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
assert.ok(!deps.some((name) => /pdf/i.test(name)), "Album Flow non deve dipendere da librerie PDF (non richieste)");

// ---------------------------------------------------------------- ogni test è raggiungibile da uno script e dalla Dev Console
const rootPackage = JSON.parse(read("package.json"));
const scripts = rootPackage.scripts;
const albumScripts = Object.keys(scripts).filter((name) => name.startsWith("test:album-flow-") && name !== "test:album-flow-all");
const consoleServer = read("apps", "filex-dev-console", "server", "index.ts");
const sharedScripts = ["test:photo-metadata-xmp", "test:photo-similarity"];
for (const name of [...albumScripts, "test:album-flow-all", ...sharedScripts]) {
  assert.ok(consoleServer.includes(`"${name}":`), `descrizione Dev Console mancante per ${name}`);
}
assert.ok(consoleServer.includes('name.startsWith("test:album-flow-")'), "categoria Album Flow non associata ai test");
assert.ok(consoleServer.includes('if (name === "test:photo-similarity") return "album-flow";'), "il test del pacchetto photo-similarity deve stare nella categoria Album Flow della Dev Console");
const all = scripts["test:album-flow-all"];
for (const name of [...albumScripts, ...sharedScripts]) {
  if (name === "test:album-flow-system") continue;
  assert.ok(all.includes(`npm run ${name}`), `${name} non rientra in test:album-flow-all`);
}
assert.ok(all.includes("npm run test:album-flow-system"), "il controllo di sistema non rientra in test:album-flow-all");

const referenced = new Set();
for (const name of [...albumScripts, ...sharedScripts]) {
  for (const match of String(scripts[name]).matchAll(/([\w./-]+\.(?:test\.ts|mjs))/g)) {
    referenced.add(match[1]);
    assert.ok(existsSync(join(root, match[1])), `lo script ${name} punta a un file inesistente: ${match[1]}`);
  }
}
function walk(directory) {
  return readdirSync(directory).flatMap((entry) => {
    const full = join(directory, entry);
    return statSync(full).isDirectory() ? (entry === "node_modules" ? [] : walk(full)) : [full];
  });
}
const tests = walk(join(root, "apps", "album-flow", "src")).filter((file) => file.endsWith(".test.ts")).map((file) => relative(root, file).split("\\").join("/"));
assert.ok(tests.length >= 8, "ci si aspettano almeno otto file di test per Album Flow");
for (const file of tests) assert.ok(referenced.has(file), `test non raggiungibile da nessuno script (e quindi dalla Dev Console): ${file}`);
const sharedTests = walk(join(root, "packages", "photo-similarity", "src")).filter((file) => file.endsWith(".test.ts")).map((file) => relative(root, file).split("\\").join("/"));
for (const file of sharedTests) assert.ok(referenced.has(file), `test del pacchetto photo-similarity non raggiungibile da test:photo-similarity: ${file}`);

// ------------------------------------------------- percorsi dei file statici
// Nel pacchetto Electron la pagina si carica da file: un percorso assoluto come "/logo.png" punta alla radice del disco e
// l'immagine non si vede (in sviluppo invece funziona). I file di `public/` vanno citati con `import.meta.env.BASE_URL`.
for (const file of walk(join(root, "apps", "album-flow", "src")).filter((candidate) => /\.(tsx?|css)$/.test(candidate) && !candidate.endsWith(".test.ts"))) {
  const source = readFileSync(file, "utf8");
  const absolute = source.match(/(?:src|href)=["']\/[A-Za-z0-9_.-]+\.(?:png|svg|jpe?g|ico|webp)["']|url\(\s*["']?\/[A-Za-z0-9_.-]+\.(?:png|svg|jpe?g|ico|webp)/);
  assert.equal(absolute, null, `${relative(root, file)}: percorso assoluto a un file statico (${absolute?.[0]}); usa import.meta.env.BASE_URL`);
}

// ---------------------------------------------------------------- documentazione
const docs = join(root, "docs", "album-flow");
for (const file of ["AF-000-OPEN-DECISIONS.md", "TASK-AF-000-CURRENT-STATE-AUDIT.md", "AF-000-TEST-SYSTEM.md", "AF-001-UX-SPEC.md", "AF-002-ENGINE-V2-SPEC.md"]) {
  assert.ok(existsSync(join(docs, file)), `documentazione Album Flow mancante: ${file}`);
}
assert.ok(existsSync(join(root, "apps", "album-flow", "AGENTS.md")), "AGENTS.md di Album Flow mancante");
assert.ok(existsSync(join(root, "website", "strumenti", "album-flow", "index.html")), "pagina del sito di Album Flow mancante");

console.log(`Album Flow system checks: OK (${tests.length} file di test raggiungibili, ${albumScripts.length} script con descrizione nella Dev Console)`);
