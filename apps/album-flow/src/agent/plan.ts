import type { AlbumSpread, AlbumArea } from "@photo-tools/shared-types";
import type { Project } from "../model/project";
import { nowIso, createArea } from "../model/project";
import { replaceItemAsset } from "../model/items";
import { buildArea, pageRect } from "../model/autobuild";
import { newId } from "../model/ids";
import { AgentError, resolveRefs, refOf } from "./refs";

export { AgentError };

export interface PlanSpread { left?: string[]; right?: string[]; full?: string[]; hero?: string[] }
export interface AlbumPlan { spreads: PlanSpread[]; replace?: boolean; at?: number }

/** Le pagine impaginate dall'AI riempiono lo spazio: con «Foto intera» resterebbe molto bianco ai lati. */
const AGENT_FIT = "fill" as const;

// Genera uno spread dal plan
export function buildSpread(project: Project, plan: PlanSpread): AlbumSpread {
  const { full, left, right, hero } = plan;
  
  if (!full?.length && !left?.length && !right?.length) {
    throw new AgentError("Spread vuoto.");
  }
  if (full && (left || right)) {
    throw new AgentError("Incompatibile full con left/right.");
  }

  const heroes = hero || [];
  const allRefs = full ? full : [...(left || []), ...(right || [])];
  const lowerAll = allRefs.map(r => r.toLowerCase());
  
  for (const h of heroes) {
    if (!lowerAll.includes(h.toLowerCase())) {
      throw new AgentError(`La protagonista ${h} non è in questo spread.`);
    }
  }

  const getAssets = (refs: string[]) => resolveRefs(project, refs).map(id => project.assets.find(a => a.id === id)!);
  
  const getHero = (refs: string[]) => {
    const lowerRefs = refs.map(r => r.toLowerCase());
    const pageHeroes = heroes.filter(h => lowerRefs.includes(h.toLowerCase()));
    if (pageHeroes.length > 1) throw new AgentError("Troppe protagoniste in una pagina.");
    return pageHeroes.length ? resolveRefs(project, [pageHeroes[0]])[0] : undefined;
  };

  const split = full ? "full" : "half";
  const areas: AlbumArea[] = [];
  const rect = pageRect(project, split);
  
  if (full) {
    areas.push(buildArea(project, getAssets(full), rect, { 
      heroAssetId: getHero(full), 
      heroLargest: true, 
      fitMode: AGENT_FIT
    }));
  } else {
    for (const refs of [left, right]) {
      if (refs?.length) {
        areas.push(buildArea(project, getAssets(refs), rect, { 
          heroAssetId: getHero(refs), 
          heroLargest: true, 
          fitMode: AGENT_FIT
        }));
      } else {
        areas.push(createArea(project.settings.defaultStyle));
      }
    }
  }

  return { id: newId("spread"), split, linked: false, areas };
}

// Applica il piano al progetto (valida prima)
export function applyAlbumPlan(project: Project, plan: AlbumPlan): Project {
  if (!plan.spreads || plan.spreads.length === 0) {
    throw new AgentError("Piano vuoto.");
  }
  
  const planRefs = new Set<string>();
  const repeatedRefs = new Set<string>();
  const orderedRefs: string[] = [];

  for (const s of plan.spreads) {
    const refs = [...(s.full || []), ...(s.left || []), ...(s.right || [])];
    for (const r of refs) {
      const lower = r.toLowerCase();
      if (planRefs.has(lower)) repeatedRefs.add(r);
      else orderedRefs.push(r);
      planRefs.add(lower);
    }
  }
  if (repeatedRefs.size > 0) {
    throw new AgentError(`Foto ripetuta nel piano: ${[...repeatedRefs].join(", ")}`);
  }

  const planIds = resolveRefs(project, orderedRefs);
  
  // Con «replace» restano gli spread protetti; le loro foto non si possono riusare.
  const kept = plan.replace ? project.spreads.filter(isProtectedSpread) : project.spreads;
  {
    const existingIds = new Set<string>();
    for (const spread of kept) {
      for (const area of spread.areas) {
        for (const item of area.items) {
          existingIds.add(item.assetId);
        }
      }
    }
    const alreadyUsed = planIds.filter(id => existingIds.has(id));
    if (alreadyUsed.length > 0) {
      const refMap = refOf(project);
      const usedRefs = alreadyUsed.map(id => refMap.get(id) || id);
      throw new AgentError(`Foto già impaginate in altri spread: ${usedRefs.join(", ")}`);
    }
  }

  const newSpreads = plan.spreads.map(s => buildSpread(project, s));
  let spreads = [...project.spreads];
  
  if (plan.replace) {
    // Gli spread protetti tornano nella loro posizione; quelli nuovi riempiono gli altri posti, il resto in coda.
    const queue = [...newSpreads];
    spreads = [];
    const protectedAt = project.spreads.map((spread, index) => ({ spread, index })).filter((entry) => isProtectedSpread(entry.spread));
    let k = 0;
    for (let position = 0; queue.length > 0 || k < protectedAt.length; position += 1) {
      if (k < protectedAt.length && (protectedAt[k].index === position || queue.length === 0)) spreads.push(protectedAt[k++].spread);
      else spreads.push(queue.shift()!);
    }
  } else {
    let at = plan.at ?? spreads.length;
    if (at < 0) at = 0;
    if (at > spreads.length) at = spreads.length;
    spreads.splice(at, 0, ...newSpreads);
  }

  return {
    ...project,
    spreads,
    stage: project.stage === "pending" ? "editing" : project.stage,
    updatedAt: nowIso()
  };
}

// Hash FNV-1a corto
export function spreadRevision(spread: AlbumSpread): string {
  const str = JSON.stringify(spread);
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** Spread segnato come finito o con una pagina bloccata: l'AI non lo cambia (come Auto Build). */
export const isProtectedSpread = (spread: AlbumSpread): boolean => Boolean(spread.done) || spread.areas.some((area) => area.locked);

function spreadAt(project: Project, index: number): AlbumSpread {
  if (!Number.isInteger(index) || index < 0 || index >= project.spreads.length) throw new AgentError(`Lo spread ${Number.isInteger(index) ? index + 1 : "?"} non esiste: l'album ne ha ${project.spreads.length}.`);
  return project.spreads[index];
}

function checkRevision(spread: AlbumSpread, revision: string): void {
  if (spreadRevision(spread) !== revision) throw new AgentError("Lo spread è cambiato: rileggi con describe_spreads.");
}

function refuseProtected(spread: AlbumSpread, index: number): void {
  if (isProtectedSpread(spread)) throw new AgentError(`Lo spread ${index + 1} è segnato come finito o ha una pagina bloccata: il fotografo deve sbloccarlo in Album Flow prima di cambiarlo.`);
}

// Riscrive un singolo spread
export function setSpread(project: Project, index: number, revision: string, spread: PlanSpread): Project {
  const current = spreadAt(project, index);
  checkRevision(current, revision);
  refuseProtected(current, index);
  
  const refs = [...(spread.full || []), ...(spread.left || []), ...(spread.right || [])];
  
  const planRefs = new Set<string>();
  const repeatedRefs = new Set<string>();
  for (const r of refs) {
    const lower = r.toLowerCase();
    if (planRefs.has(lower)) repeatedRefs.add(r);
    planRefs.add(lower);
  }
  if (repeatedRefs.size > 0) {
    throw new AgentError(`Foto ripetuta nel piano: ${[...repeatedRefs].join(", ")}`);
  }

  const ids = resolveRefs(project, refs);
  const existingIds = new Set<string>();
  
  for (let i = 0; i < project.spreads.length; i++) {
    if (i === index) continue;
    for (const area of project.spreads[i].areas) {
      for (const item of area.items) {
        existingIds.add(item.assetId);
      }
    }
  }
  
  const alreadyUsed = ids.filter(id => existingIds.has(id));
  if (alreadyUsed.length > 0) {
    const refMap = refOf(project);
    const usedRefs = alreadyUsed.map(id => refMap.get(id) || id);
    throw new AgentError(`Foto già impaginate in altri spread: ${usedRefs.join(", ")}`);
  }

  const newSpread = buildSpread(project, spread);
  const spreads = [...project.spreads];
  spreads[index] = newSpread;

  return { ...project, spreads, updatedAt: nowIso() };
}

// Sposta uno spread
export function moveSpread(project: Project, from: number, to: number, revision: string): Project {
  checkRevision(spreadAt(project, from), revision);
  spreadAt(project, to);
  const spreads = [...project.spreads];
  const [moved] = spreads.splice(from, 1);
  spreads.splice(to, 0, moved);
  return { ...project, spreads, updatedAt: nowIso() };
}

// Rimuove gli spread indicati
export function removeSpreads(project: Project, entries: Array<{ index: number; revision: string }>): Project {
  for (const { index, revision } of entries) {
    const spread = spreadAt(project, index);
    checkRevision(spread, revision);
    refuseProtected(spread, index);
  }
  const toRemove = new Set(entries.map((entry) => entry.index));
  const spreads = project.spreads.filter((_, i) => !toRemove.has(i));
  return { ...project, spreads, updatedAt: nowIso() };
}

// Scambia la foto di un item mantenendone la struttura (o resettando parzialmente)
export function swapPhoto(project: Project, outRef: string, inRef: string): Project {
  const [outId, inId] = resolveRefs(project, [outRef, inRef]);
  const items = project.spreads.flatMap((spread) => spread.areas.flatMap((area) => area.items));
  const target = items.find((item) => item.assetId === outId);
  if (!target) throw new AgentError(`La foto ${outRef} non è impaginata.`);
  if (items.some((item) => item.assetId === inId)) throw new AgentError(`La foto ${inRef} è già impaginata.`);
  const targetIndex = project.spreads.findIndex((spread) => spread.areas.some((area) => area.items.some((item) => item.id === target.id)));
  refuseProtected(project.spreads[targetIndex], targetIndex);
  if (target.locked) throw new AgentError(`La foto ${outRef} è bloccata: sbloccala in Album Flow per sostituirla.`);
  // Stessa operazione del rilascio sulla cella: posizione mantenuta, inquadratura e layout riallineati.
  return { ...replaceItemAsset(project, target.id, inId), updatedAt: nowIso() };
}
