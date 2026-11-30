import type { AlbumAgentNote, AlbumAssetV2 } from "@photo-tools/shared-types";
import type { Project } from "../model/project";
import { assetUsage, sortAssets } from "../model/library";
import { chapterOfAsset } from "../model/chapters";
import { preflightReport } from "../model/preflight";
import type { LibraryAnalysis } from "../model/similar";
import { refOf, resolveRefs } from "./refs";
import { spreadRevision } from "./guards";
import { listPageLayouts, pageReport, type PageName } from "./layouts";
import { checkStyle } from "../story/check";
import type { AlbumStyle } from "../style/types";

const percent = (value: number) => `${Math.round(value * 100)}%`;

/** Oltre questa quota di bianco una pagina è da rivedere. */
const WHITE_LIMIT = 0.25;

/** Le disposizioni di una pagina, una riga ciascuna, dalla meno bianca; il numero si passa a set_layout. */
export function describePageLayouts(project: Project, index: number, page: PageName): string {
  const refs = refOf(project);
  const options = listPageLayouts(project, index, page);
  const lines = options.map((option) => `${option.n}) bianco ${percent(option.white)}${option.current ? " (attuale)" : ""} | ${option.shares.map((entry) => `${refs.get(entry.assetId) ?? "?"}=${percent(entry.share)}`).join(",")}`);
  return [`#${index + 1} rev=${spreadRevision(project.spreads[index])}: ${options.length} layout per questa pagina`, ...lines].join("\n");
}

/**
 * Genera un sommario compatto del progetto.
 */
export function projectSummary(project: Project): string {
  const { sheet } = project.settings;
  const numPhotos = project.assets.length;
  const numSpreads = project.spreads.length;
  
  const chapterCounts = project.chapters.map(c => `${c.title} ${c.assetIds.length}`);
  const chaptersStr = chapterCounts.length > 0 ? `Capitoli: ${chapterCounts.join(", ")}` : "Capitoli: nessuno";
  
  const numNotes = project.assets.filter(a => a.agentNote).length;
  
  const usage = assetUsage(project);
  const numUnused = project.assets.filter(a => !usage.has(a.id)).length;
  
  return [
    `Nome: ${project.projectName}`,
    `Formato: ${sheet.widthCm}×${sheet.heightCm} cm`,
    `Foto: ${numPhotos}`,
    `Spread: ${numSpreads}`,
    chaptersStr,
    `Schede: ${numNotes}/${numPhotos}`,
    `Non usate: ${numUnused}`
  ].join("\n");
}

/**
 * Elenca le foto con dettagli essenziali (un record per riga), utile per l'agente.
 */
export function listPhotos(
  project: Project, 
  analysis: LibraryAnalysis | undefined, 
  filter?: { chapter?: string; unusedOnly?: boolean; from?: number; count?: number }
): string {
  const usage = assetUsage(project);
  const sorted = sortAssets(project.assets, "capture-time"); // l'agente legge il racconto in ordine di scatto, qualunque ordinamento abbia la libreria
  const refs = refOf(project);
  
  let filtered = sorted;
  
  if (filter?.chapter) {
    const search = filter.chapter.toLowerCase();
    filtered = filtered.filter(a => {
      const cap = chapterOfAsset(project, a.id);
      return cap && cap.title.toLowerCase().includes(search);
    });
  }
  
  if (filter?.unusedOnly) {
    filtered = filtered.filter(a => !usage.has(a.id));
  }
  
  const from = filter?.from ?? 0;
  const count = filter?.count;
  const end = count !== undefined ? from + count : undefined;
  filtered = filtered.slice(from, end);
  
  const header = "rif|ora|fotocamera|forma|stelle|capitolo|simili|usata|scheda";
  const lines = [header];
  
  // Mappa dei gruppi per trovare rapidamente l'indice
  const groupIdx = new Map<string, number>();
  if (analysis) {
    analysis.groups.forEach((g, i) => {
      groupIdx.set(g.id, i + 1);
    });
  }
  
  for (const a of filtered) {
    const ref = refs.get(a.id) ?? a.id;
    
    let ora = "";
    if (a.captureTimeMs != null) {
      const d = new Date(a.captureTimeMs);
      ora = [
        d.getHours().toString().padStart(2, "0"),
        d.getMinutes().toString().padStart(2, "0"),
        d.getSeconds().toString().padStart(2, "0")
      ].join(":");
    }
    
    const camera = analysis?.photos.get(a.id)?.cameraModel ?? "";
    const forma = a.width > a.height * 1.05 ? "O" : a.height > a.width * 1.05 ? "V" : "Q";
    const stelle = a.rating ?? 0;
    const capitolo = chapterOfAsset(project, a.id)?.title ?? "";
    
    let simili = "";
    if (analysis) {
      const g = analysis.groupOf.get(a.id);
      if (g) {
        const idx = groupIdx.get(g.id);
        if (idx) simili = `g${idx}`;
      }
    }
    
    const usata = usage.has(a.id) ? "s" : "n";
    const scheda = a.agentNote ? "s" : "n";
    
    lines.push(`${ref}|${ora}|${camera}|${forma}|${stelle}|${capitolo}|${simili}|${usata}|${scheda}`);
  }
  
  return lines.join("\n");
}

/**
 * Descrive la composizione di uno o più spread testualmente.
 */
export function describeSpreads(project: Project, from = 0, count?: number, details = false): string {
  if (project.spreads.length === 0) return "Nessuno spread.";
  
  const end = count === undefined ? project.spreads.length : from + count;
  const spreads = project.spreads.slice(from, end);
  if (spreads.length === 0) return "Nessuno spread.";
  
  const refs = refOf(project);
  const lines: string[] = [];
  
  for (let i = 0; i < spreads.length; i++) {
    const s = spreads[i];
    const idx = from + i + 1;
    const rev = spreadRevision(s);
    
    // Con `details`: quanto bianco resta nella pagina e quale quota occupa ogni foto, per controllare senza anteprima.
    const page = (areaIndex: number, name: string) => {
      const items = s.areas[areaIndex]?.items ?? [];
      if (!details || items.length === 0) return `${name}: ${items.map(item => refs.get(item.assetId) ?? "?").join(",") || "-"}`;
      const report = pageReport(project, s, areaIndex);
      return `${name} (bianco ${percent(report.white)}): ${report.shares.map(entry => `${refs.get(entry.assetId) ?? "?"}=${percent(entry.share)}`).join(",")}`;
    };
    const pages = s.split === "full" ? [page(0, "intero")] : [page(0, "sx"), page(1, "dx")];
    // Con `details` anche i testi (id e inizio), per modificarli o toglierli con il comando text.
    const texts = details ? (s.overlays ?? []).flatMap((overlay) => (overlay.kind === "text" ? [`${overlay.id} «${overlay.text.replace(/\s+/g, " ").slice(0, 40)}»`] : [])) : [];
    if (texts.length) pages.push(`testi: ${texts.join(", ")}`);
    lines.push(`#${idx} rev=${rev} | ${pages.join(" | ")}`);
  }
  
  return lines.join("\n");
}

/**
 * Applica le schede dell'agente alle foto.
 */
export function annotatePhotos(project: Project, notes: Array<{ ref: string } & AlbumAgentNote>): Project {
  const refsList = notes.map(n => n.ref);
  const assetIds = resolveRefs(project, refsList); // lancia eccezione se ci sono reference mancanti
  
  const map = new Map<string, AlbumAgentNote>();
  for (let i = 0; i < assetIds.length; i++) {
    const { ref, ...agentNote } = notes[i];
    map.set(assetIds[i], agentNote as AlbumAgentNote);
  }
  
  const assets = project.assets.map(a => {
    if (map.has(a.id)) {
      return { ...a, agentNote: map.get(a.id) };
    }
    return a;
  });
  
  return { ...project, assets, updatedAt: new Date().toISOString() };
}

/**
 * Genera la descrizione testuale dei gruppi di foto simili.
 */
export function similarGroups(project: Project, analysis: LibraryAnalysis): string {
  const lines: string[] = [];
  const refs = refOf(project);
  const usage = assetUsage(project);
  
  analysis.groups.forEach((g, i) => {
    if (g.photoIds.length >= 2) {
      const displayKind = g.kind === "burst" ? "raffica" : g.kind === "similar" ? "simili" : g.kind === "manual" ? "a mano" : g.kind;
      
      const photoRefs = g.photoIds.map(id => {
        let r = refs.get(id) ?? id;
        if (id === g.ranked[0]) r += "*";
        if (usage.has(id)) r += "+";
        return r;
      });
      
      lines.push(`g${i + 1} (${displayKind}): ${photoRefs.join(",")}`);
    }
  });
  
  if (lines.length === 0) return "Nessun gruppo di foto simili.";
  return lines.join("\n");
}

/**
 * Effettua controlli sulla qualità e integrità dell'album.
 */
export function checkAlbum(project: Project, analysis: LibraryAnalysis | undefined, style?: AlbumStyle): string {
  const technical = technicalProblems(project, analysis);
  if (!style) return technical.length ? technical.join("\n") : "Nessun problema";
  const section = styleSection(project, style, analysis);
  if (technical.length === 0 && !section.problems) return `Nessun problema\n${section.text}`;
  return [...technical, section.text].join("\n");
}

const MAX_STYLE_LINES = 40;

/** La sezione «Stile» di check_album: problemi rispetto allo Stile e fogli fissi spuntati. */
function styleSection(project: Project, style: AlbumStyle, analysis: LibraryAnalysis | undefined): { text: string; problems: boolean } {
  if (!project.assets.some((asset) => asset.agentNote)) return { text: "Stile: servono le schede (annotate_photos) per controllarlo.", problems: true };
  const { issues, sheets } = checkStyle(project, style, analysis);
  const lines = issues.slice(0, MAX_STYLE_LINES).map((issue) => `- ${issue.message}`);
  if (issues.length > MAX_STYLE_LINES) lines.push(`… e altri ${issues.length - MAX_STYLE_LINES}`);
  const marks = sheets.map((sheet) => (sheet.state === "ok" ? `✔ ${sheet.title} (#${sheet.spread})` : sheet.state === "missing" ? `✘ ${sheet.title}` : `– ${sheet.title} (non applicabile)`));
  return {
    text: [`Stile «${style.name}»:`, ...(lines.length ? lines : ["- nessun problema"]), ...(marks.length ? [`Fogli fissi: ${marks.join(" · ")}`] : [])].join("\n"),
    problems: issues.length > 0 || sheets.some((sheet) => sheet.state === "missing"),
  };
}

function technicalProblems(project: Project, analysis: LibraryAnalysis | undefined): string[] {
  const problems: string[] = [];
  const refs = refOf(project);
  const usage = assetUsage(project);
  
  // 1. Preflight ignorando i messaggi di duplicazione integrati
  const report = preflightReport(project, analysis);
  for (const issue of report.issues) {
    if ((issue.level === "error" || issue.level === "warning") && !issue.message.includes("più di una volta")) {
      // I messaggi del controllo citano già lo spread («Spread 3: …»).
      problems.push(issue.message);
    }
  }
  
  // 2. Foto usate in molteplici spread
  const multipleUsage: string[] = [];
  for (const [id, uses] of usage.entries()) {
    const spreadIndices = Array.from(new Set(uses.map(u => u.spreadIndex))).sort((a,b) => a - b);
    if (uses.length >= 2) {
      const ref = refs.get(id) ?? id;
      const s = spreadIndices.map(i => `#${i + 1}`).join(", ");
      multipleUsage.push(`${ref} (${s})`);
    }
  }
  if (multipleUsage.length > 0) {
    problems.push(`Foto in più spread: ${multipleUsage.join("; ")}`);
  }
  
  // 3. Foto non usate (segnala al massimo le prime 60)
  if (project.spreads.length > 0) {
    const unused = project.assets.filter(a => !usage.has(a.id));
    if (unused.length > 0) {
      const unusedRefs = unused.map(a => refs.get(a.id) ?? a.id);
      const displayed = unusedRefs.slice(0, 60);
      let msg = `Foto non usate (${unused.length}): ${displayed.join(", ")}`;
      if (unused.length > 60) msg += ", …";
      problems.push(msg);
    }
  }
  
  // 4. Foto simili collocate all'interno dello stesso spread
  if (analysis) {
    for (let i = 0; i < project.spreads.length; i++) {
      const spread = project.spreads[i];
      const assetIds = spread.areas.flatMap(area => area.items.map(item => item.assetId));
      
      const groupOccurrences = new Map<string, string[]>();
      for (const id of assetIds) {
        const group = analysis.groupOf.get(id);
        if (group) {
          const arr = groupOccurrences.get(group.id) ?? [];
          arr.push(id);
          groupOccurrences.set(group.id, arr);
        }
      }
      
      for (const arr of groupOccurrences.values()) {
        if (arr.length >= 2) {
          const arrRefs = arr.map(id => refs.get(id) ?? id).join(", ");
          problems.push(`#${i + 1}: simili insieme ${arrRefs}`);
        }
      }
    }
  }
  
  // 5. Inversione dell'ordine cronologico dei capitoli
  let maxChapterIdx = -1;
  let maxChapterTitle = "";
  for (let i = 0; i < project.spreads.length; i++) {
    const spread = project.spreads[i];
    let firstAssetId: string | undefined = undefined;
    
    for (const area of spread.areas) {
      if (area.items.length > 0) {
        firstAssetId = area.items[0].assetId;
        break;
      }
    }
    
    if (firstAssetId) {
      const chapter = chapterOfAsset(project, firstAssetId);
      if (chapter) {
        const cIdx = project.chapters.findIndex(c => c.id === chapter.id);
        if (cIdx !== -1) {
          if (cIdx < maxChapterIdx) {
            problems.push(`#${i + 1}: capitolo «${chapter.title}» dopo «${maxChapterTitle}»`);
          } else if (cIdx > maxChapterIdx) {
            maxChapterIdx = cIdx;
            maxChapterTitle = chapter.title;
          }
        }
      }
    }
  }
  
  // 6. Pagine con molto bianco
  const emptyPages: string[] = [];
  project.spreads.forEach((spread, index) => {
    spread.areas.forEach((area, areaIndex) => {
      if (area.items.length === 0) return;
      const { white } = pageReport(project, spread, areaIndex);
      if (white > WHITE_LIMIT) emptyPages.push(`#${index + 1} ${spread.split === "full" ? "intero" : areaIndex === 0 ? "sx" : "dx"} ${percent(white)}`);
    });
  });
  if (emptyPages.length > 0) problems.push(`Pagine con molto bianco (prova page_layouts o cambia le foto della pagina): ${emptyPages.join("; ")}`);

  return problems;
}
