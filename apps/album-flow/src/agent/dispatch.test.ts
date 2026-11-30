import { test } from "node:test";
import assert from "node:assert/strict";
import type { DesktopAgentContent } from "@photo-tools/desktop-contracts";
import { makeProject } from "../model/fixtures";
import { weddingProject } from "../story/fixtures";
import { spreadRevision } from "./plan";
import type { ImportCandidate } from "../model/import";
import { serializeAlbumProject } from "../model/portability";
import type { Project } from "../model/project";
import { dispatchAgent, type AgentHost } from "./dispatch";
import { BASE_STYLE } from "../style/base";
import type { AlbumStyle } from "../style/types";

const NOTED_STYLE: AlbumStyle = { ...BASE_STYLE, id: "mio", name: "Il mio stile", rules: [{ id: "bn", text: "Niente bianco e nero", source: "told", date: "2026-11-30" }] };

const R = (index: number) => `DSC${String(1000 + index).padStart(5, "0")}`;
const textOf = (content: DesktopAgentContent[]) => content.map((part) => (part.type === "text" ? part.text : "[immagine]")).join("\n");

function fakeHost(projects: Project[], activeId: string | null = projects[0]?.projectId ?? null) {
  const log: string[] = [];
  let list = [...projects];
  let active = activeId;
  const styleState = { style: NOTED_STYLE, fallback: false };
  const styles = { list: [NOTED_STYLE] as AlbumStyle[] };
  const files = new Map<string, string>();
  const host: AgentHost = {
    projects: () => list,
    active: () => list.find((project) => project.projectId === active) ?? null,
    openProject: (id) => { active = id; log.push(`apri ${id}`); },
    addProject: (project) => { list = [project, ...list.filter((item) => item.projectId !== project.projectId)]; active = project.projectId; log.push(`aggiungi ${project.projectName}`); },
    commit: (updater) => {
      const current = list.find((project) => project.projectId === active);
      if (!current) return null;
      const next = updater(current);
      list = list.map((project) => (project.projectId === active ? next : project));
      log.push("commit");
      return next;
    },
    analysis: () => undefined,
    backup: async (project, label) => { log.push(`backup ${label} ${project.spreads.length}`); },
    images: {
      contactSheet: async (_project, refs) => { log.push(`provino ${refs.length}`); return "QUJD"; },
      viewPhotos: async (_project, refs) => refs.map(() => "QUJD"),
      renderSpreads: async (_project, indexes) => { log.push(`anteprima ${indexes.join(",")}`); return "QUJD"; },
    },
    style: () => styleState,
    styles: () => styles.list,
    saveStyles: (next) => { styles.list = [...next]; return true; },
    templates: () => [],
    scanFolder: async (): Promise<ImportCandidate[]> => [
      { fileName: "A001.jpg", absolutePath: "E:\\Lavoro\\A001.jpg", folder: "Lavoro", width: 6000, height: 4000, captureTimeMs: 1 },
      { fileName: "A002.jpg", absolutePath: "E:\\Lavoro\\Chiesa\\A002.jpg", folder: "Lavoro/Chiesa", width: 4000, height: 6000, captureTimeMs: 2 },
    ],
    readProjectFile: async (path) => files.get(path) ?? null,
  };
  return { host, log, current: () => host.active(), styleState, styles, files };
}

test("page_layouts, set_layout, set_style e describe con dettagli", async () => {
  const { host } = fakeHost([makeProject(10)]);
  await dispatchAgent(host, "build_album", { spreads: [{ left: [R(0), R(2), R(3), R(9)], right: [R(1)] }] });
  const listed = textOf(await dispatchAgent(host, "page_layouts", { index: 1, page: "left" }));
  assert.match(listed, /^#1 rev=\S+: \d+ layout/);
  const revision = /rev=([^:\s]+)/.exec(listed)![1];
  const other = listed.split("\n").slice(1).find((line) => !line.includes("(attuale)"))!;
  const applied = textOf(await dispatchAgent(host, "set_layout", { index: 1, page: "left", layout: Number.parseInt(other, 10), revision }));
  assert.match(applied, /sx \(bianco \d+%\): DSC01000=\d+%/);
  assert.match(textOf(await dispatchAgent(host, "set_style", { marginCm: 0, fill: false })), /Stile cambiato in 1 spread/);
  assert.equal(host.active()!.spreads[0].areas[0].style.paddingCm, 0);
  assert.match(textOf(await dispatchAgent(host, "describe_spreads", { details: true })), /dx \(bianco \d+%\)/);
  assert.doesNotMatch(textOf(await dispatchAgent(host, "describe_spreads", {})), /bianco/);
  // La verticale da sola nella pagina destra lascia molto bianco: il controllo lo dice.
  assert.match(textOf(await dispatchAgent(host, "check_album", {})), /molto bianco.*#1 dx/);
  await assert.rejects(() => dispatchAgent(host, "page_layouts", { index: 1, page: "centro" }), /Indica page/);
});

test("comando di impaginazione senza progetto aperto", async () => {
  const { host } = fakeHost([makeProject(3)], null);
  await assert.rejects(() => dispatchAgent(host, "build_album", { spreads: [{ left: [R(0)] }] }), /Apri prima un progetto con open_project/);
});

test("open_project: più progetti con lo stesso nome, errore con i candidati", async () => {
  const a = { ...makeProject(1), projectName: "Giusy 18 anni" };
  const b = { ...makeProject(1), projectName: "Giusy matrimonio sorella" };
  const { host } = fakeHost([a, b], null);
  await assert.rejects(() => dispatchAgent(host, "open_project", { name: "giusy" }), (error: Error) => error.message.includes("Giusy 18 anni") && error.message.includes("Giusy matrimonio sorella"));
  const opened = await dispatchAgent(host, "open_project", { name: "18 anni" });
  assert.match(textOf(opened), /Giusy 18 anni/);
  assert.equal(host.active()?.projectId, a.projectId);
});

test("open_project: nessun risultato, elenca i progetti", async () => {
  const { host } = fakeHost([{ ...makeProject(1), projectName: "Rossi" }], null);
  await assert.rejects(() => dispatchAgent(host, "open_project", { name: "Bianchi" }), /Rossi/);
});

test("open_project da file .filex-album.json", async () => {
  const fromDisk = { ...makeProject(2), projectName: "Dal disco" };
  const { host } = fakeHost([], null);
  host.readProjectFile = async () => serializeAlbumProject(fromDisk);
  const opened = await dispatchAgent(host, "open_project", { name: "E:\\Album\\dal-disco.filex-album.json" });
  assert.match(textOf(opened), /Dal disco/);
  assert.equal(host.active()?.projectName, "Dal disco");
});

test("build_album con replace: copia di sicurezza prima del commit", async () => {
  const { host, log } = fakeHost([makeProject(6)]);
  await dispatchAgent(host, "build_album", { spreads: [{ left: [R(0)] }] });
  const result = await dispatchAgent(host, "build_album", { replace: true, spreads: [{ full: [R(1)] }, { left: [R(2)], right: [R(3)] }] });
  const backupAt = log.indexOf("backup prima-di-ricostruire 1");
  assert.ok(backupAt >= 0 && backupAt < log.lastIndexOf("commit"));
  assert.match(textOf(result), /#1 rev=\S+ \| intero: DSC01001/);
  assert.match(textOf(result), /#2 rev=\S+ \| sx: DSC01002 \| dx: DSC01003/);
});

test("indici da 1: insert, move, set e remove", async () => {
  const { host, log, current } = fakeHost([makeProject(8)]);
  await dispatchAgent(host, "build_album", { spreads: [{ left: [R(0)] }, { left: [R(1)] }] });
  await dispatchAgent(host, "insert_spread", { at: 1, spreads: [{ left: [R(5)] }] });
  assert.deepEqual(current()!.spreads.map((spread) => spread.areas[0].items[0].assetId), ["a5", "a0", "a1"]);
  const revisionOf = async (n: number) => new RegExp(`#${n} rev=(\\S+)`).exec(textOf(await dispatchAgent(host, "describe_spreads", {})))![1];
  await dispatchAgent(host, "move_spread", { from: 1, to: 3, revision: await revisionOf(1) });
  assert.deepEqual(current()!.spreads.map((spread) => spread.areas[0].items[0].assetId), ["a0", "a1", "a5"]);
  const described = textOf(await dispatchAgent(host, "describe_spreads", {}));
  const revision = /#2 rev=(\S+)/.exec(described)![1];
  await dispatchAgent(host, "set_spread", { index: 2, revision, spread: { full: [R(1), R(7)] } });
  assert.equal(current()!.spreads[1].split, "full");
  await assert.rejects(() => dispatchAgent(host, "remove_spread", { spreads: [{ index: 9, revision: "x" }] }), /Lo spread 9 non esiste/);
  assert.ok(!log.some((line) => line.startsWith("backup prima-di-togliere")));
  await dispatchAgent(host, "remove_spread", { spreads: [{ index: 3, revision: await revisionOf(3) }] });
  assert.equal(current()!.spreads.length, 2);
  assert.ok(log.some((line) => line.startsWith("backup prima-di-togliere")));
});

test("import_photos: tutte le sottocartelle o solo la cartella principale", async () => {
  const { host, current } = fakeHost([makeProject(0)]);
  const all = await dispatchAgent(host, "import_photos", { path: "E:\\Lavoro", chapter: "Cerimonia" });
  assert.match(textOf(all), /2 foto importate/);
  assert.equal(current()!.chapters[0].title, "Cerimonia");
  assert.equal(current()!.chapters[0].assetIds.length, 2);
  const { host: other, current: otherCurrent } = fakeHost([makeProject(0)]);
  await dispatchAgent(other, "import_photos", { path: "E:\\Lavoro", subfolders: false });
  assert.equal(otherCurrent()!.assets.length, 1);
});

test("set_chapters: crea, assegna e ordina", async () => {
  const { host, current } = fakeHost([makeProject(4)]);
  await dispatchAgent(host, "set_chapters", { chapters: [{ title: "Ricevimento", refs: [R(2), R(3)] }, { title: "Cerimonia", refs: [R(0)] }] });
  assert.deepEqual(current()!.chapters.map((chapter) => chapter.title), ["Ricevimento", "Cerimonia"]);
  await dispatchAgent(host, "set_chapters", { chapters: [{ title: "cerimonia", refs: [R(1)] }, { title: "Ricevimento" }] });
  assert.deepEqual(current()!.chapters.map((chapter) => chapter.title), ["Cerimonia", "Ricevimento"]);
  assert.deepEqual(current()!.chapters[0].assetIds.sort(), ["a0", "a1"]);
});

test("contact_sheet: 25 foto in ordine di scatto, immagine JPEG", async () => {
  const { host, log } = fakeHost([makeProject(40)]);
  const result = await dispatchAgent(host, "contact_sheet", { from: 25 });
  assert.ok(log.includes("provino 15"));
  assert.ok(result.some((part) => part.type === "image" && part.mimeType === "image/jpeg"));
  assert.match(textOf(result), /DSC01025 … DSC01039/);
});

test("render_spreads da 1, note di stile e comando sconosciuto", async () => {
  const { host, log } = fakeHost([makeProject(6)]);
  await dispatchAgent(host, "build_album", { spreads: [{ left: [R(0)] }, { left: [R(1)] }, { left: [R(2)] }] });
  await dispatchAgent(host, "render_spreads", { from: 2, count: 8 });
  assert.ok(log.includes("anteprima 1,2"));
  assert.match(textOf(await dispatchAgent(host, "get_style_notes", {})), /bianco e nero/);
  await assert.rejects(() => dispatchAgent(host, "cancella_tutto", {}), /Comando sconosciuto/);
});

test("create_project: formato della pagina e stile delle foto", async () => {
  const { host, current } = fakeHost([], null);
  await dispatchAgent(host, "create_project", { name: "Rossi", pageWidthCm: 40, pageHeightCm: 30, fill: true, paddingCm: 0, gapCm: 0.1 });
  const project = current()!;
  assert.equal(project.settings.sheet.widthCm, 40);
  assert.equal(project.settings.sheet.heightCm, 30);
  assert.equal(project.settings.defaultStyle.mode, "fill");
  assert.equal(project.settings.defaultStyle.paddingCm, 0);
  assert.equal(project.settings.defaultStyle.gapCm, 0.1);
  await assert.rejects(() => dispatchAgent(host, "create_project", { name: "Strano", pageWidthCm: 400, pageHeightCm: 30 }), /formato/i);
});

test("open_project da file con lo stesso album già presente: si apre una copia, l'originale resta", async () => {
  const local = { ...makeProject(3), projectName: "Rossi" };
  const { host } = fakeHost([local], null);
  host.readProjectFile = async () => serializeAlbumProject({ ...local, spreads: [] });
  const opened = await dispatchAgent(host, "open_project", { name: "E:\rossi.filex-album.json" });
  assert.match(textOf(opened), /copia/);
  assert.equal(host.projects().length, 2);
  assert.ok(host.projects().some((project) => project.projectId === local.projectId && project.projectName === "Rossi"));
  assert.notEqual(host.active()?.projectId, local.projectId);
  assert.match(host.active()!.projectName, /Rossi \(da file\)/);
});

test("status: dice quale Stile usa il progetto, e se manca su questo PC", async () => {
  const { host, styleState, current } = fakeHost([makeProject(3)]);
  assert.match(textOf(await dispatchAgent(host, "status", {})), /Stile: Il mio stile/);
  styleState.style = BASE_STYLE;
  styleState.fallback = true;
  host.commit((project) => ({ ...project, styleId: "di-un-altro-pc" }));
  assert.equal(current()!.styleId, "di-un-altro-pc");
  assert.match(textOf(await dispatchAgent(host, "status", {})), /Stile: Matrimonio \(base\) — lo Stile del progetto non c'è su questo PC/);
});

// ---------------------------------------------------------------------------
// Comandi dello Stile
// ---------------------------------------------------------------------------

test("style_profile: la guida dello Stile e gli Stili disponibili", async () => {
  const { host } = fakeHost([makeProject(3)]);
  const out = textOf(await dispatchAgent(host, "style_profile", {}));
  assert.match(out, /# Stile del fotografo: Il mio stile/);
  assert.match(out, /Niente bianco e nero/);
  assert.match(out, /mio · Il mio stile · matrimonio \(in uso\)/);
});

test("use_style_profile: il progetto aperto usa lo Stile scelto; id sconosciuto rifiutato", async () => {
  const { host, current, styles } = fakeHost([makeProject(3)]);
  styles.list = [NOTED_STYLE, { ...BASE_STYLE, id: "secondo", name: "Secondo" }];
  assert.match(textOf(await dispatchAgent(host, "use_style_profile", { id: "secondo" })), /Secondo/);
  assert.equal(current()!.styleId, "secondo");
  await assert.rejects(() => dispatchAgent(host, "use_style_profile", { id: "nessuno" }), /Stile non trovato/);
  assert.equal(current()!.styleId, "secondo");
});

test("style_rule: aggiunge e toglie regole dello Stile attivo", async () => {
  const { host, styles } = fakeHost([makeProject(3)]);
  const added = textOf(await dispatchAgent(host, "style_rule", { add: "Il brindisi con i sorrisi più belli." }));
  assert.match(added, /Il brindisi con i sorrisi più belli\./);
  const rule = styles.list[0].rules.find((entry) => entry.text === "Il brindisi con i sorrisi più belli.");
  assert.equal(rule?.source, "told");
  assert.match(rule?.date ?? "", /^\d{4}-\d{2}-\d{2}$/);
  await dispatchAgent(host, "style_rule", { remove: "bn" });
  assert.equal(styles.list[0].rules.some((entry) => entry.id === "bn"), false);
  await assert.rejects(() => dispatchAgent(host, "style_rule", {}), /add o remove/);
  await assert.rejects(() => dispatchAgent(host, "style_rule", { remove: "non-esiste" }), /Regola non trovata/);
});

test("import_style_profile: legge il file, salva lo Stile e dice gli avvisi; file rovinato rifiutato", async () => {
  const { host, styles, files } = fakeHost([makeProject(3)]);
  files.set("D:\stili\altro.filex-stile.json", JSON.stringify({ ...BASE_STYLE, id: "altro", name: "Altro fotografo", pages: { ...BASE_STYLE.pages, gapCm: 9 } }));
  files.set("D:\stili\rotto.filex-stile.json", "{rotto");
  const out = textOf(await dispatchAgent(host, "import_style_profile", { path: "D:\stili\altro.filex-stile.json" }));
  assert.match(out, /Altro fotografo/);
  assert.match(out, /Spazio tra le foto/);
  assert.deepEqual(styles.list.map((style) => style.id), ["mio", "altro"]);
  await assert.rejects(() => dispatchAgent(host, "import_style_profile", { path: "D:\stili\rotto.filex-stile.json" }), /non è uno Stile/);
  await assert.rejects(() => dispatchAgent(host, "import_style_profile", { path: "D:\stili\manca.filex-stile.json" }), /Non riesco a leggere/);
  assert.deepEqual(styles.list.map((style) => style.id), ["mio", "altro"]);
});

// ---------------------------------------------------------------------------
// propose_album
// ---------------------------------------------------------------------------

test("propose_album: senza schede rifiuta; con le schede propone senza toccare l'album", async () => {
  const { host } = fakeHost([makeProject(6)]);
  await assert.rejects(() => dispatchAgent(host, "propose_album", {}), /Mancano le schede di 6 foto/);
  const wedding = fakeHost([weddingProject()]);
  const out = textOf(await dispatchAgent(wedding.host, "propose_album", {}));
  const lines = out.split("\n").filter((line) => line.startsWith("#"));
  assert.ok(lines.length >= 5, out);
  assert.match(lines[0], /^#1 Apertura \| sx: — \| dx: \S+/);
  assert.match(out, /Lasciate fuori: \d+/);
  assert.match(out, /apply:true/);
  assert.equal(wedding.current()!.spreads.length, 0);
});

test("propose_album apply: impagina; con replace fa prima la copia di sicurezza", async () => {
  const wedding = fakeHost([weddingProject()]);
  await dispatchAgent(wedding.host, "propose_album", { apply: true });
  const first = wedding.current()!.spreads.length;
  assert.ok(first >= 5);
  assert.ok(wedding.current()!.agentProposal);
  await dispatchAgent(wedding.host, "propose_album", { apply: true, replace: true });
  assert.ok(wedding.log.some((line) => line.startsWith("backup prima-di-ricostruire")));
  assert.equal(wedding.current()!.spreads.length, first);
});

test("check_album: controlla anche lo Stile, con i fogli fissi spuntati", async () => {
  const wedding = fakeHost([weddingProject()]);
  await dispatchAgent(wedding.host, "propose_album", { apply: true });
  const report = textOf(await dispatchAgent(wedding.host, "check_album", {}));
  assert.match(report, /Stile «Il mio stile»:/);
  assert.match(report, /Fogli fissi: .*✔ Firme e gruppi all'altare \(#\d+\)/);
  const project = wedding.current()!;
  const signatures = new Set(project.assets.filter((asset) => asset.agentNote?.role === "firme").map((asset) => asset.id));
  const index = project.spreads.findIndex((spread) => spread.areas.some((area) => area.items.some((item) => signatures.has(item.assetId))));
  await dispatchAgent(wedding.host, "remove_spread", { spreads: [{ index: index + 1, revision: spreadRevision(project.spreads[index]) }] });
  assert.match(textOf(await dispatchAgent(wedding.host, "check_album", {})), /✘ Firme e gruppi all'altare/);
});

test("check_album: senza schede lo Stile non si controlla e lo dice", async () => {
  const { host } = fakeHost([makeProject(6)]);
  await dispatchAgent(host, "build_album", { spreads: [{ left: [R(0), R(1)], right: [R(2)] }] });
  assert.match(textOf(await dispatchAgent(host, "check_album", {})), /Stile: servono le schede \(annotate_photos\) per controllarlo/);
});

const itemOf = (project: Project, assetIndex: number) => project.spreads.flatMap((spread) => spread.areas.flatMap((area) => area.items)).find((item) => item.assetId === project.assets[assetIndex].id)!;

test("photo: inquadratura, ritorno all'automatica, bordo e lucchetto", async () => {
  const { host, current } = fakeHost([makeProject(6)]);
  await dispatchAgent(host, "build_album", { spreads: [{ left: [R(0), R(1)], right: [R(2)] }] });
  const framed = textOf(await dispatchAgent(host, "photo", { ref: R(0), action: "frame", zoom: 2, cx: 0.4 }));
  assert.ok(framed.startsWith(`${R(0)} (#1 sx): zoom 2 `), framed);
  assert.equal(itemOf(current()!, 0).zoom, 2);
  await dispatchAgent(host, "photo", { ref: R(0), action: "frame", zoom: 40 });
  assert.equal(itemOf(current()!, 0).zoom, 6, "zoom riportato nei limiti");
  await dispatchAgent(host, "photo", { ref: R(0), action: "reset" });
  assert.equal(itemOf(current()!, 0).zoom, 1);
  assert.match(textOf(await dispatchAgent(host, "photo", { ref: R(1), action: "border", cm: 0.5, color: "#000000" })), /bordo 0[.,]5 cm #000000/);
  assert.equal(itemOf(current()!, 1).borderCm, 0.5);
  assert.match(textOf(await dispatchAgent(host, "photo", { ref: R(1), action: "lock", locked: true })), /bloccata/);
  await assert.rejects(() => dispatchAgent(host, "photo", { ref: R(1), action: "frame", zoom: 2 }), /bloccata/);
  await assert.rejects(() => dispatchAgent(host, "photo", { ref: R(1), action: "rotate", quarter: 1 }), /sbloccala/);
  await dispatchAgent(host, "photo", { ref: R(1), action: "lock", locked: false });
  assert.equal(itemOf(current()!, 1).locked, false);
});

test("photo: rotazione, foto non impaginata, azione sconosciuta e spread finito", async () => {
  const { host, current } = fakeHost([makeProject(6)]);
  await dispatchAgent(host, "build_album", { spreads: [{ left: [R(0)], right: [R(2)] }] });
  const before = current()!.assets[0].rotationDegrees ?? 0;
  await dispatchAgent(host, "photo", { ref: R(0), action: "rotate", quarter: 1 });
  assert.equal(current()!.assets[0].rotationDegrees, (before + 90) % 360);
  await assert.rejects(() => dispatchAgent(host, "photo", { ref: R(4), action: "frame", zoom: 2 }), new RegExp(`La foto ${R(4)} non è impaginata`));
  await assert.rejects(() => dispatchAgent(host, "photo", { ref: R(0), action: "vola" }), /Azioni di photo: frame, reset, rotate, border, lock, variants, use_variant/);
  await assert.rejects(() => dispatchAgent(host, "photo", { ref: "NONC'E", action: "reset" }), /Foto sconosciute/);
  host.commit((project) => ({ ...project, spreads: project.spreads.map((spread) => ({ ...spread, done: true })) }));
  await assert.rejects(() => dispatchAgent(host, "photo", { ref: R(0), action: "frame", zoom: 2 }), /finito o ha una pagina bloccata/);
});

test("photo: varianti tra le foto simili; senza analisi chiede l'editor", async () => {
  const { host, current } = fakeHost([makeProject(6)]);
  await dispatchAgent(host, "build_album", { spreads: [{ left: [R(0)], right: [R(2)] }] });
  await assert.rejects(() => dispatchAgent(host, "photo", { ref: R(0), action: "variants" }), /Apri l'album nell'editor per vedere le varianti/);
  const ids = current()!.assets.map((asset) => asset.id);
  const group = { id: "g1", photoIds: [ids[0], ids[3], ids[4]], ranked: [ids[3], ids[0], ids[4]], reason: "più nitida" };
  host.analysis = () => ({ moments: [], momentOf: new Map(), momentById: new Map(), groups: [group], groupOf: new Map(group.photoIds.map((id) => [id, group])), photos: new Map() }) as unknown as ReturnType<AgentHost["analysis"]>;
  const variants = textOf(await dispatchAgent(host, "photo", { ref: R(0), action: "variants" }));
  assert.match(variants, new RegExp(`${R(3)}.*${R(4)}`, "s"));
  await dispatchAgent(host, "photo", { ref: R(0), action: "use_variant", variant: R(3) });
  assert.equal(current()!.spreads[0].areas[0].items[0].assetId, ids[3]);
  await assert.rejects(() => dispatchAgent(host, "photo", { ref: R(3), action: "use_variant", variant: R(5) }), /non è una variante/);
});

const rev = (project: Project, index: number) => spreadRevision(project.spreads[index]);

test("spread: divisione, scambio delle pagine, duplica e specchia", async () => {
  const { host, current } = fakeHost([makeProject(8)]);
  await dispatchAgent(host, "build_album", { spreads: [{ left: [R(0), R(1)], right: [R(2)] }] });
  const full = textOf(await dispatchAgent(host, "spread", { index: 1, revision: rev(current()!, 0), action: "split", mode: "full" }));
  assert.equal(current()!.spreads[0].split, "full");
  assert.match(full, /^#1 rev=\S+ \| intero/);
  await assert.rejects(() => dispatchAgent(host, "spread", { index: 1, revision: rev(current()!, 0), action: "mirror", page: "left", axis: "horizontal" }), /foglio intero: usa page «full»/);
  await dispatchAgent(host, "spread", { index: 1, revision: rev(current()!, 0), action: "split", mode: "half" });
  const leftBefore = current()!.spreads[0].areas[0].items.map((item) => item.assetId);
  const rightBefore = current()!.spreads[0].areas[1].items.map((item) => item.assetId);
  await dispatchAgent(host, "spread", { index: 1, revision: rev(current()!, 0), action: "swap_pages" });
  assert.deepEqual(current()!.spreads[0].areas[0].items.map((item) => item.assetId), rightBefore);
  assert.deepEqual(current()!.spreads[0].areas[1].items.map((item) => item.assetId), leftBefore);
  await dispatchAgent(host, "spread", { index: 1, revision: rev(current()!, 0), action: "duplicate" });
  assert.equal(current()!.spreads.length, 2);
  const layoutBefore = JSON.stringify(current()!.spreads[0].areas[1].layout);
  await dispatchAgent(host, "spread", { index: 1, revision: rev(current()!, 0), action: "mirror", page: "right", axis: "horizontal" });
  assert.notEqual(JSON.stringify(current()!.spreads[0].areas[1].layout), layoutBefore);
  await assert.rejects(() => dispatchAgent(host, "spread", { index: 1, revision: "vecchia", action: "duplicate" }), /Lo spread è cambiato: rileggi con describe_spreads/);
  await assert.rejects(() => dispatchAgent(host, "spread", { index: 1, revision: rev(current()!, 0), action: "salta" }), /Azioni di spread: split, swap_pages/);
});

test("spread: finito e lucchetto proteggono; Mescola rifiutata", async () => {
  const { host, current } = fakeHost([makeProject(8)]);
  await dispatchAgent(host, "build_album", { spreads: [{ left: [R(0), R(1), R(3)], right: [R(2)] }] });
  const seed = current()!.spreads[0].areas[0].seed;
  await dispatchAgent(host, "spread", { index: 1, revision: rev(current()!, 0), action: "shuffle", page: "left" });
  assert.notEqual(current()!.spreads[0].areas[0].seed, seed, "Mescola cambia il layout");
  await dispatchAgent(host, "spread", { index: 1, action: "done", done: true });
  assert.equal(current()!.spreads[0].done, true);
  await assert.rejects(() => dispatchAgent(host, "spread", { index: 1, revision: rev(current()!, 0), action: "shuffle", page: "left" }), /finito o ha una pagina bloccata/);
  await dispatchAgent(host, "spread", { index: 1, action: "done", done: false });
  await dispatchAgent(host, "spread", { index: 1, action: "lock", scope: "all", locked: true });
  assert.ok(current()!.spreads[0].areas.every((area) => area.locked));
  await assert.rejects(() => dispatchAgent(host, "spread", { index: 1, revision: rev(current()!, 0), action: "split", mode: "full" }), /finito o ha una pagina bloccata/);
  await dispatchAgent(host, "spread", { index: 1, action: "done", done: true });
  assert.equal(current()!.spreads[0].done, true, "done funziona anche con le pagine bloccate");
});

test("spread: preferiti e modelli del fotografo", async () => {
  const { host, current } = fakeHost([makeProject(8)]);
  await dispatchAgent(host, "build_album", { spreads: [{ left: [R(0), R(1)], right: [R(2)] }, { left: [R(3), R(4)], right: [R(5)] }] });
  await dispatchAgent(host, "spread", { index: 1, revision: rev(current()!, 0), action: "save_favorite", page: "left", name: "Coppia" });
  const listed = textOf(await dispatchAgent(host, "spread", { index: 2, action: "templates", page: "left" }));
  const id = /(\S+) · Coppia/.exec(listed)?.[1];
  assert.ok(id, listed);
  await dispatchAgent(host, "spread", { index: 2, revision: rev(current()!, 1), action: "apply_template", page: "left", id });
  assert.equal(JSON.stringify(current()!.spreads[1].areas[0].layout).replace(/"itemId":"[^"]+"/g, ""), JSON.stringify(current()!.spreads[0].areas[0].layout).replace(/"itemId":"[^"]+"/g, ""));
  await assert.rejects(() => dispatchAgent(host, "spread", { index: 2, revision: rev(current()!, 1), action: "apply_template", page: "left", id: "nessuno" }), /Modello nessuno non trovato/);
});

const textsOf = (project: Project, index: number) => (project.spreads[index].overlays ?? []).filter((overlay) => overlay.kind === "text");

test("text: stili, aggiungi, modifica, togli; describe_spreads li mostra", async () => {
  const { host, current } = fakeHost([makeProject(6)]);
  await dispatchAgent(host, "build_album", { spreads: [{ right: [R(0)] }, { left: [R(1)], right: [R(2)] }] });
  const presets = textOf(await dispatchAgent(host, "text", { action: "presets" }));
  assert.match(presets, /headline · Titolo · /);
  assert.match(presets, /Copertine e titoli/);
  const added = textOf(await dispatchAgent(host, "text", { action: "add", index: 1, revision: rev(current()!, 0), page: "left", text: "Anna e Luca", y: 0.4 }));
  const [overlay] = textsOf(current()!, 0);
  assert.equal(overlay.kind === "text" && overlay.text, "Anna e Luca");
  assert.ok(overlay.x + overlay.w / 2 < 0.5, "sulla pagina sinistra");
  assert.match(added, new RegExp(`testi: ${overlay.id} «Anna e Luca»`));
  assert.match(textOf(await dispatchAgent(host, "describe_spreads", { details: true })), /testi: tx\S* «Anna e Luca»/);
  await dispatchAgent(host, "text", { action: "edit", index: 1, revision: rev(current()!, 0), id: overlay.id, text: "Anna & Luca · 12 giugno 2026" });
  assert.equal((textsOf(current()!, 0)[0] as { text: string }).text, "Anna & Luca · 12 giugno 2026");
  await assert.rejects(() => dispatchAgent(host, "text", { action: "edit", index: 1, revision: "vecchia", id: overlay.id, text: "x" }), /Lo spread è cambiato/);
  await dispatchAgent(host, "text", { action: "remove", index: 1, revision: rev(current()!, 0), id: overlay.id });
  assert.equal(textsOf(current()!, 0).length, 0);
  await assert.rejects(() => dispatchAgent(host, "text", { action: "remove", index: 1, revision: rev(current()!, 0), id: "tx_nessuno" }), /Il testo tx_nessuno non è nello spread 1/);
  await assert.rejects(() => dispatchAgent(host, "text", { action: "add", index: 1, revision: rev(current()!, 0), page: "left", text: "" }), /Manca il testo/);
});

test("text: pagina sbagliata, frase del Racconto e azione sconosciuta", async () => {
  const { host, current } = fakeHost([makeProject(6)]);
  await dispatchAgent(host, "build_album", { spreads: [{ left: [R(0)], right: [R(1)] }, { full: [R(2), R(3)] }] });
  await assert.rejects(() => dispatchAgent(host, "text", { action: "add", index: 2, revision: rev(current()!, 1), page: "left", text: "Ciao" }), /foglio intero: usa page «full»/);
  await dispatchAgent(host, "text", { action: "phrase", index: 1, revision: rev(current()!, 0), page: "right" });
  assert.ok(textsOf(current()!, 0).length >= 1, "la frase è inserita");
  await assert.rejects(() => dispatchAgent(host, "text", { action: "canta" }), /Azioni di text: presets, add, edit, remove, phrase/);
});

test("set_style mono: bianco e nero su una pagina", async () => {
  const { host, current } = fakeHost([makeProject(6)]);
  await dispatchAgent(host, "build_album", { spreads: [{ left: [R(0)], right: [R(1)] }] });
  assert.match(textOf(await dispatchAgent(host, "set_style", { from: 1, page: "right", mono: true })), /Stile cambiato in 1 spread/);
  assert.equal(current()!.spreads[0].areas[1].style.mono, true);
  assert.equal(current()!.spreads[0].areas[0].style.mono, false);
});
