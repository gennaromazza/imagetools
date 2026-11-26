import type { Project } from "../model/project";

export class AgentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AgentError";
  }
}

// Estrae il nome senza estensione
function getBaseName(fileName: string): string {
  const lastDot = fileName.lastIndexOf(".");
  return lastDot === -1 ? fileName : fileName.substring(0, lastDot);
}

// Crea mappa nome rif -> assetId
export function photoRefs(project: Project): Map<string, string> {
  const map = new Map<string, string>();
  const lowerMap = new Set<string>();
  
  for (const asset of project.assets) {
    const base = getBaseName(asset.fileName);
    let ref = base;
    let lowerRef = ref.toLowerCase();
    let counter = 1;
    
    while (lowerMap.has(lowerRef)) {
      counter++;
      ref = `${base}~${counter}`;
      lowerRef = ref.toLowerCase();
    }
    
    map.set(ref, asset.id);
    lowerMap.add(lowerRef);
  }
  
  return map;
}

// Inversa: assetId -> nome rif
export function refOf(project: Project): Map<string, string> {
  const refs = photoRefs(project);
  const inverse = new Map<string, string>();
  for (const [ref, assetId] of refs.entries()) {
    inverse.set(assetId, ref);
  }
  return inverse;
}

// Risolve riferimenti multipli (case-insensitive) in assetId
export function resolveRefs(project: Project, refs: string[]): string[] {
  const pRefs = photoRefs(project);
  const lowerToId = new Map<string, string>();
  for (const [ref, assetId] of pRefs.entries()) {
    lowerToId.set(ref.toLowerCase(), assetId);
  }
  
  const unknown: string[] = [];
  const ids: string[] = [];
  
  for (const r of refs) {
    const id = lowerToId.get(r.toLowerCase());
    if (id !== undefined) {
      ids.push(id);
    } else {
      unknown.push(r);
    }
  }
  
  if (unknown.length > 0) {
    throw new AgentError(`Foto sconosciute: ${unknown.join(", ")}.`);
  }
  
  return ids;
}
