import type { AlbumAgentNote } from "@photo-tools/shared-types";
import type { DesktopAgentContent } from "@photo-tools/desktop-contracts";
import { assignAssets, createChapter } from "../model/chapters";
import { applyImport, folderGroups, planImport, type ImportCandidate } from "../model/import";
import { sortAssets } from "../model/library";
import { parseAlbumProject } from "../model/portability";
import { DEFAULT_AREA_STYLE, DEFAULT_SHEET } from "../model/defaults";
import { isValidFormat, sheetFromFormat } from "../model/formats";
import { newId } from "../model/ids";
import { createEmptyProject, type Project } from "../model/project";
import { stageLabel } from "../model/store";
import type { LibraryAnalysis } from "../model/similar";
import { annotatePhotos, checkAlbum, describePageLayouts, describeSpreads, listPhotos, projectSummary, similarGroups } from "./describe";
import { setPageLayout, setPagesStyle, type PageName, type PagesStyle } from "./layouts";
import { AgentError, applyAlbumPlan, moveSpread, removeSpreads, setSpread, swapPhoto, type PlanSpread } from "./plan";
import { refOf, resolveRefs } from "./refs";
import { styleGuideText } from "../style/guide";
import { importStyleProfile, proposalText, styleProfile, styleRule, useStyleProfile } from "./style-commands";
import { proposeAlbum } from "../story/engine";
import { applyProposal } from "../story/apply";
import type { AlbumStyle } from "../style/types";
import { photoCommand } from "./photo-commands";
import { spreadCommand } from "./spread-commands";
import { textCommand } from "./text-commands";
import type { AreaTemplate } from "@photo-tools/shared-types";

/** Disegno di provini e anteprime (JPEG in base64), fatto dal renderer con canvas. */
export interface AgentImaging {
  contactSheet(project: Project, refs: string[]): Promise<string>;
  viewPhotos(project: Project, refs: string[]): Promise<string[]>;
  renderSpreads(project: Project, indexes: number[]): Promise<string>;
}

/** Ciò che l'app mette a disposizione dei comandi dell'AI. */
export interface AgentHost {
  projects(): Project[];
  active(): Project | null;
  openProject(id: string): void;
  addProject(project: Project): void;
  /** Applica una modifica al progetto aperto come passo annullabile; restituisce il progetto nuovo (null senza progetto). Gli errori dell'updater si propagano. */
  commit(updater: (project: Project) => Project): Project | null;
  analysis(): LibraryAnalysis | undefined;
  backup(project: Project, label: string): Promise<void>;
  images: AgentImaging;
  /** Lo Stile del progetto aperto (o quello personale del fotografo); fallback = il progetto ne indica uno che qui non c'è. */
  style(): { style: AlbumStyle; fallback: boolean };
  /** Archivio degli Stili del fotografo (con almeno lo Stile personale). */
  styles(): AlbumStyle[];
  /** Salva l'archivio; false se non si può (spazio pieno o bloccato). */
  saveStyles(list: readonly AlbumStyle[]): boolean;
  /** I modelli di layout salvati dal fotografo («Salva come template»). */
  templates(): AreaTemplate[];
  /** Foto di una cartella (con sottocartelle), già completate con misure e ora di scatto. Solo lettura. */
  scanFolder(path: string): Promise<ImportCandidate[]>;
  readProjectFile(path: string): Promise<string | null>;
}

const SHEET_SIZE = 25;
const text = (value: string): DesktopAgentContent[] => [{ type: "text", text: value }];
const image = (data: string): DesktopAgentContent => ({ type: "image", mimeType: "image/jpeg", data });

const asObject = (value: unknown): Record<string, unknown> => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});
const asString = (value: unknown, name: string): string => { if (typeof value !== "string" || !value.trim()) throw new AgentError(`Manca ${name}.`); return value.trim(); };
const asNumber = (value: unknown, fallback?: number): number => (typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : fallback ?? NaN);
const asStrings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
const asSpreads = (value: unknown): PlanSpread[] => (Array.isArray(value) ? (value as PlanSpread[]) : []);

const asPage = (value: unknown): PageName => {
  if (value === "left" || value === "right" || value === "full") return value;
  throw new AgentError("Indica page: «left», «right» o «full».");
};
const optionalNumber = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) ? value : undefined);

function requireActive(host: AgentHost): Project {
  const project = host.active();
  if (!project) throw new AgentError("Apri prima un progetto con open_project (o creane uno con create_project).");
  return project;
}

/** Applica una modifica e restituisce il progetto nuovo: senza progetto aperto è un errore. */
function change(host: AgentHost, updater: (project: Project) => Project): Project {
  requireActive(host);
  const next = host.commit(updater);
  if (!next) throw new AgentError("Apri prima un progetto con open_project.");
  return next;
}

const projectLine = (project: Project) => `${project.projectName} | ${project.assets.length} foto | ${project.spreads.length} spread | ${stageLabel(project.stage)}`;

async function openProject(host: AgentHost, name: string): Promise<DesktopAgentContent[]> {
  if (/\.filex-album\.json$/i.test(name)) {
    const raw = await host.readProjectFile(name);
    if (raw === null) throw new AgentError(`Non riesco a leggere il file ${name}.`);
    const parsed = parseAlbumProject(raw);
    // Un album che esiste già non si sostituisce mai: si apre una copia accanto (come il ripristino da Drive).
    const exists = host.projects().some((project) => project.projectId === parsed.projectId);
    const now = new Date().toISOString();
    const project = exists ? { ...parsed, projectId: newId("album"), projectName: `${parsed.projectName} (da file)`, createdAt: now, updatedAt: now } : parsed;
    host.addProject(project);
    return text(`${exists ? "L'album era già in Album Flow: ho aperto una copia, l'originale resta com'è. " : ""}Aperto dal file: ${projectLine(project)}`);
  }
  const all = host.projects();
  const wanted = name.toLocaleLowerCase();
  const exact = all.filter((project) => project.projectName.toLocaleLowerCase() === wanted);
  const matches = exact.length ? exact : all.filter((project) => project.projectName.toLocaleLowerCase().includes(wanted));
  if (matches.length === 0) throw new AgentError(`Nessun progetto si chiama «${name}». Progetti: ${all.map((project) => project.projectName).join("; ") || "nessuno"}.`);
  if (matches.length > 1) throw new AgentError(`Più progetti corrispondono a «${name}»: ${matches.map((project) => project.projectName).join("; ")}. Usa il nome completo.`);
  host.openProject(matches[0].projectId);
  return text(`Aperto: ${projectLine(matches[0])}\n${projectSummary(matches[0])}`);
}

function chapterNamed(project: Project, title: string): { project: Project; chapterId: string } {
  const existing = project.chapters.find((chapter) => chapter.title.toLocaleLowerCase() === title.toLocaleLowerCase());
  if (existing) return { project, chapterId: existing.id };
  const created = createChapter(project, title);
  return { project: created, chapterId: created.chapters[created.chapters.length - 1].id };
}

async function importPhotos(host: AgentHost, args: Record<string, unknown>): Promise<DesktopAgentContent[]> {
  requireActive(host);
  const path = asString(args.path, "il percorso della cartella");
  let candidates = await host.scanFolder(path);
  if (args.subfolders === false) candidates = candidates.filter((candidate) => !(candidate.folder ?? "").includes("/"));
  if (candidates.length === 0) throw new AgentError(`Nessuna foto trovata in ${path}.`);
  const chapter = typeof args.chapter === "string" && args.chapter.trim() ? args.chapter.trim() : null;
  let added = 0;
  let skipped = 0;
  const next = change(host, (project) => {
    const target = chapter ? chapterNamed(project, chapter) : { project, chapterId: null };
    const result = applyImport(target.project, planImport(target.project, candidates), { chapterId: target.chapterId, duplicates: "skip" });
    added = result.addedAssetIds.length;
    skipped = result.skipped;
    return result.project;
  });
  return text(`${added} foto importate${chapter ? ` nel capitolo «${chapter}»` : ""}${skipped ? `, ${skipped} già presenti saltate` : ""}. Totale: ${next.assets.length} foto.`);
}

function setChapters(project: Project, entries: Array<{ title: string; refs: string[] }>): Project {
  let next = project;
  const order: string[] = [];
  for (const entry of entries) {
    const found = chapterNamed(next, entry.title);
    // Un capitolo che esiste già (anche con maiuscole diverse) tiene il titolo dato dal fotografo.
    next = found.project;
    if (entry.refs.length) next = assignAssets(next, resolveRefs(next, entry.refs), found.chapterId);
    order.push(found.chapterId);
  }
  const listed = order.map((id) => next.chapters.find((chapter) => chapter.id === id)!).filter(Boolean);
  const others = next.chapters.filter((chapter) => !order.includes(chapter.id));
  return { ...next, chapters: [...listed, ...others], updatedAt: new Date().toISOString() };
}

/** Esegue un comando dell'AI. Gli errori (AgentError) vanno riportati all'AI così come sono. */
export async function dispatchAgent(host: AgentHost, tool: string, rawArgs: Record<string, unknown>): Promise<DesktopAgentContent[]> {
  const args = asObject(rawArgs);
  switch (tool) {
    case "status": {
      const project = host.active();
      if (!project) return text(`Nessun progetto aperto. Progetti: ${host.projects().length}.`);
      const { style, fallback } = host.style();
      const missing = fallback && project.styleId ? " — lo Stile del progetto non c'è su questo PC" : "";
      return text(`${projectSummary(project)}
Stile: ${style.name}${missing}`);
    }
    case "list_projects":
      return text(host.projects().map(projectLine).join("\n") || "Nessun progetto.");
    case "open_project":
      return openProject(host, asString(args.name, "il nome del progetto"));
    case "create_project": {
      const width = asNumber(args.pageWidthCm);
      const height = asNumber(args.pageHeightCm);
      const format = Number.isFinite(width) || Number.isFinite(height) ? { widthCm: Number(args.pageWidthCm), heightCm: Number(args.pageHeightCm) } : null;
      if (format && !isValidFormat(format)) throw new AgentError("Formato della pagina non valido: larghezza e altezza tra 5 e 100 cm.");
      const style = {
        ...DEFAULT_AREA_STYLE,
        ...(typeof args.fill === "boolean" ? { mode: args.fill ? "fill" as const : "fit" as const } : {}),
        ...(typeof args.paddingCm === "number" && args.paddingCm >= 0 && args.paddingCm <= 5 ? { paddingCm: args.paddingCm } : {}),
        ...(typeof args.gapCm === "number" && args.gapCm >= 0 && args.gapCm <= 3 ? { gapCm: args.gapCm } : {}),
      };
      const project = createEmptyProject(asString(args.name, "il nome del progetto"), format ? sheetFromFormat(format) : DEFAULT_SHEET, style);
      host.addProject(project);
      return text(`Creato e aperto: ${project.projectName}. Importa le foto con import_photos.`);
    }
    case "list_folder": {
      const candidates = await host.scanFolder(asString(args.path, "il percorso della cartella"));
      const groups = folderGroups(candidates);
      return text(candidates.length ? [`${candidates.length} foto`, ...groups.map((group) => `${group.folder}: ${group.count}`)].join("\n") : "Nessuna foto in questa cartella.");
    }
    case "import_photos":
      return importPhotos(host, args);
    case "set_chapters": {
      const entries = (Array.isArray(args.chapters) ? args.chapters : []).map((entry) => ({ title: asString(asObject(entry).title, "il titolo del capitolo"), refs: asStrings(asObject(entry).refs) }));
      if (entries.length === 0) throw new AgentError("Manca l'elenco dei capitoli.");
      const next = change(host, (project) => setChapters(project, entries));
      return text(next.chapters.map((chapter) => `${chapter.title}: ${chapter.assetIds.length} foto`).join("\n"));
    }
    case "list_photos":
      return text(listPhotos(requireActive(host), host.analysis(), { chapter: typeof args.chapter === "string" ? args.chapter : undefined, unusedOnly: args.unusedOnly === true, from: asNumber(args.from, 0), count: Number.isFinite(asNumber(args.count)) ? asNumber(args.count) : undefined }));
    case "contact_sheet": {
      const project = requireActive(host);
      const named = asStrings(args.refs);
      let refs: string[];
      if (named.length) { resolveRefs(project, named); refs = named.slice(0, SHEET_SIZE); }
      else {
        const from = Math.max(0, asNumber(args.from, 0));
        const count = Math.min(SHEET_SIZE, Math.max(1, asNumber(args.count, SHEET_SIZE)));
        const names = refOf(project);
        refs = sortAssets(project.assets, "capture-time").slice(from, from + count).map((asset) => names.get(asset.id)!);
      }
      if (refs.length === 0) throw new AgentError("Nessuna foto in questo intervallo.");
      return [{ type: "text", text: `Provino: ${refs[0]} … ${refs[refs.length - 1]} (${refs.length} foto)` }, image(await host.images.contactSheet(project, refs))];
    }
    case "view_photos": {
      const project = requireActive(host);
      const refs = asStrings(args.refs).slice(0, 6);
      resolveRefs(project, refs);
      const images = await host.images.viewPhotos(project, refs);
      return [{ type: "text", text: refs.join(", ") }, ...images.map(image)];
    }
    case "similar_groups": {
      const analysis = host.analysis();
      return text(analysis ? similarGroups(requireActive(host), analysis) : "L'analisi delle foto simili è ancora in corso: riprova tra poco.");
    }
    case "annotate_photos": {
      const notes = (Array.isArray(args.notes) ? args.notes : []) as Array<{ ref: string } & AlbumAgentNote>;
      if (notes.length === 0) throw new AgentError("Manca l'elenco delle schede.");
      const next = change(host, (project) => annotatePhotos(project, notes));
      return text(`Schede salvate: ${notes.length}. Foto con scheda: ${next.assets.filter((asset) => asset.agentNote).length}/${next.assets.length}.`);
    }
    case "build_album":
    case "insert_spread": {
      const project = requireActive(host);
      const spreads = asSpreads(args.spreads);
      const replace = tool === "build_album" && args.replace === true;
      const at = tool === "insert_spread" ? asNumber(args.at, 1) - 1 : replace ? 0 : project.spreads.length;
      if (replace && project.spreads.length) await host.backup(project, "prima-di-ricostruire");
      const next = change(host, (current) => applyAlbumPlan(current, { spreads, replace, at }));
      return text(`${spreads.length} spread impaginati.\n${describeSpreads(next, Math.max(0, at), spreads.length)}`);
    }
    case "set_spread": {
      const index = asNumber(args.index) - 1;
      const next = change(host, (project) => setSpread(project, index, asString(args.revision, "la revisione"), asObject(args.spread) as PlanSpread));
      return text(describeSpreads(next, index, 1, true));
    }
    case "page_layouts":
      return text(describePageLayouts(requireActive(host), asNumber(args.index) - 1, asPage(args.page)));
    case "set_layout": {
      const index = asNumber(args.index) - 1;
      const next = change(host, (project) => setPageLayout(project, index, asString(args.revision, "la revisione"), asPage(args.page), asNumber(args.layout)));
      return text(describeSpreads(next, index, 1, true));
    }
    case "set_style": {
      const wanted: PagesStyle = {
        from: optionalNumber(args.from),
        to: optionalNumber(args.to),
        page: args.page === undefined ? undefined : asPage(args.page),
        fill: typeof args.fill === "boolean" ? args.fill : undefined,
        marginCm: optionalNumber(args.marginCm),
        gapCm: optionalNumber(args.gapCm),
        mono: typeof args.mono === "boolean" ? args.mono : undefined,
      };
      let changed = 0;
      let skipped: number[] = [];
      change(host, (project) => {
        const result = setPagesStyle(project, wanted);
        changed = result.changed;
        skipped = result.skipped;
        return result.project;
      });
      return text(`Stile cambiato in ${changed} spread.${skipped.length ? ` Saltati perché finiti o bloccati: ${skipped.join(", ")}.` : ""}`);
    }
    case "move_spread": {
      const next = change(host, (project) => moveSpread(project, asNumber(args.from) - 1, asNumber(args.to) - 1, asString(args.revision, "la revisione dello spread da spostare")));
      return text(describeSpreads(next));
    }
    case "remove_spread": {
      const project = requireActive(host);
      const entries = (Array.isArray(args.spreads) ? args.spreads : []).map((entry) => ({ index: asNumber(asObject(entry).index) - 1, revision: String(asObject(entry).revision ?? "") }));
      if (entries.length === 0) throw new AgentError("Manca l'elenco degli spread da togliere.");
      // Prima si controlla (indici, revisioni, protezioni), poi la copia di sicurezza: un errore non consuma copie.
      removeSpreads(project, entries);
      await host.backup(project, "prima-di-togliere");
      const next = change(host, (current) => removeSpreads(current, entries));
      return text(`Spread tolti: ${new Set(entries.map((entry) => entry.index)).size}. Ora ${next.spreads.length} spread.`);
    }
    case "swap_photo": {
      const next = change(host, (project) => swapPhoto(project, asString(args.out, "la foto da togliere"), asString(args.in, "la foto da mettere")));
      return text(describeSpreads(next));
    }
    case "photo":
      return text(photoCommand(host, args, (updater) => change(host, updater)));
    case "spread":
      return text(spreadCommand(host, args, (updater) => change(host, updater)));
    case "text":
      return text(textCommand(host, args, (updater) => change(host, updater)));
    case "describe_spreads": {
      const from = Math.max(1, asNumber(args.from, 1));
      return text(describeSpreads(requireActive(host), from - 1, Number.isFinite(asNumber(args.count)) ? asNumber(args.count) : undefined, args.details === true));
    }
    case "render_spreads": {
      const project = requireActive(host);
      const from = Math.max(1, asNumber(args.from, 1)) - 1;
      const count = Math.min(8, Math.max(1, asNumber(args.count, 8)));
      const indexes = Array.from({ length: count }, (_, offset) => from + offset).filter((index) => index < project.spreads.length);
      if (indexes.length === 0) throw new AgentError(`L'album ha ${project.spreads.length} spread.`);
      return [{ type: "text", text: `Spread ${indexes[0] + 1}–${indexes[indexes.length - 1] + 1} di ${project.spreads.length}` }, image(await host.images.renderSpreads(project, indexes))];
    }
    case "check_album":
      return text(checkAlbum(requireActive(host), host.analysis(), host.style().style));
    case "get_style_notes":
      return text(styleGuideText(host.style().style));
    case "style_profile":
      return text(styleProfile(host));
    case "use_style_profile":
      return text(useStyleProfile(host, asString(args.id, "l'id dello Stile")));
    case "style_rule":
      return text(styleRule(host, typeof args.add === "string" ? args.add.trim() : "", typeof args.remove === "string" ? args.remove.trim() : ""));
    case "propose_album": {
      const project = requireActive(host);
      const { style } = host.style();
      const proposal = proposeAlbum(project, style, host.analysis());
      if (args.apply !== true) return text(proposalText(proposal, style));
      const replace = args.replace === true;
      if (replace && project.spreads.length) await host.backup(project, "prima-di-ricostruire");
      const next = change(host, (current) => applyProposal(current, proposal, replace));
      return text(`Impaginata: ${proposal.spreads.length} doppie (l'album ne ha ${next.spreads.length}). Controlla con render_spreads.\n${proposalText(proposal, style)}`);
    }
    case "import_style_profile":
      return text(await importStyleProfile(host, asString(args.path, "il percorso del file"), args.replace === true));
    default:
      throw new AgentError(`Comando sconosciuto: ${tool}.`);
  }
}
