import type { AlbumSpread } from "@photo-tools/shared-types";
import type { Project } from "../model/project";
import { AgentError } from "./refs";

export { AgentError };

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

export function spreadAt(project: Project, index: number): AlbumSpread {
  if (!Number.isInteger(index) || index < 0 || index >= project.spreads.length) throw new AgentError(`Lo spread ${Number.isInteger(index) ? index + 1 : "?"} non esiste: l'album ne ha ${project.spreads.length}.`);
  return project.spreads[index];
}

export function checkRevision(spread: AlbumSpread, revision: string): void {
  if (spreadRevision(spread) !== revision) throw new AgentError("Lo spread è cambiato: rileggi con describe_spreads.");
}

export function refuseProtected(spread: AlbumSpread, index: number): void {
  if (isProtectedSpread(spread)) throw new AgentError(`Lo spread ${index + 1} è segnato come finito o ha una pagina bloccata: il fotografo deve sbloccarlo in Album Flow prima di cambiarlo.`);
}
