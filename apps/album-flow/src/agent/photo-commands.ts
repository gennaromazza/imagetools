import type { AlbumItem } from "@photo-tools/shared-types";
import { resetItemView, setItemBorder, setItemView, toggleItemLock, type ItemViewChange } from "../model/items";
import { rotateAssetQuarter, rotationRefusal } from "../model/library";
import type { Project } from "../model/project";
import { alternativesForItem, chooseAlternative } from "../model/similar";
import type { AgentHost } from "./dispatch";
import { AgentError, refuseProtected } from "./guards";
import { refOf, resolveRefs } from "./refs";

const PHOTO_ACTIONS = ["frame", "reset", "rotate", "border", "lock", "variants", "use_variant"] as const;

interface Placed {
  item: AlbumItem;
  spreadIndex: number;
  page: string;
  /** Altri spread in cui la stessa foto compare (errore già segnalato da check_album). */
  others: number[];
}

/** Dove sta la foto nell'album: la prima volta che compare, più gli altri spread in cui è ripetuta. */
function placed(project: Project, ref: string): Placed {
  const [assetId] = resolveRefs(project, [ref]);
  let found: Placed | null = null;
  for (const [spreadIndex, spread] of project.spreads.entries()) {
    spread.areas.forEach((area, areaIndex) => {
      for (const item of area.items) {
        if (item.assetId !== assetId) continue;
        if (!found) found = { item, spreadIndex, page: spread.split === "full" ? "intero" : areaIndex === 0 ? "sx" : "dx", others: [] };
        else if (found.spreadIndex !== spreadIndex && !found.others.includes(spreadIndex + 1)) found.others.push(spreadIndex + 1);
      }
    });
  }
  if (!found) throw new AgentError(`La foto ${ref} non è impaginata: mettila in uno spread con set_spread o swap_photo.`);
  return found;
}

const decimal = (value: number) => String(Number(value.toFixed(2)));

/** Lo stato della foto dopo l'azione, in una riga. */
function photoLine(project: Project, ref: string): string {
  const where = placed(project, ref);
  const item = where.item;
  const parts = [`zoom ${decimal(item.zoom)}`, `centro ${decimal(item.cx)},${decimal(item.cy)}`, `angolo ${decimal(item.angle ?? 0)}°`];
  if (item.borderCm !== undefined || item.borderColor) parts.push(`bordo ${item.borderCm !== undefined ? `${decimal(item.borderCm)} cm` : "dell'area"}${item.borderColor ? ` ${item.borderColor}` : ""}`);
  if (item.locked) parts.push("bloccata");
  const others = where.others.length ? ` (compare anche negli spread ${where.others.join(", ")}: cambiata solo qui)` : "";
  return `${ref} (#${where.spreadIndex + 1} ${where.page}): ${parts.join(" · ")}${others}`;
}

const optional = (value: unknown, min: number, max: number): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : undefined;

const nullable = <T>(value: unknown, read: (value: unknown) => T | undefined): T | null | undefined => (value === null ? null : read(value));

/** Comando `photo`: inquadratura, rotazione, bordo, lucchetto e varianti simili di una foto impaginata. */
export function photoCommand(host: AgentHost, args: Record<string, unknown>, commit: (updater: (project: Project) => Project) => Project): string {
  const project = host.active();
  if (!project) throw new AgentError("Apri prima un progetto con open_project.");
  const ref = typeof args.ref === "string" ? args.ref.trim() : "";
  if (!ref) throw new AgentError("Manca ref, la foto.");
  const action = String(args.action ?? "");
  if (!(PHOTO_ACTIONS as readonly string[]).includes(action)) throw new AgentError(`Azioni di photo: ${PHOTO_ACTIONS.join(", ")}.`);
  const where = placed(project, ref);
  // Il lucchetto si toglie anche su uno spread protetto: il resto no, come per gli altri comandi che cambiano uno spread.
  if (action !== "lock") refuseProtected(project.spreads[where.spreadIndex], where.spreadIndex);
  if (where.item.locked && action !== "lock" && action !== "variants") throw new AgentError(`La foto ${ref} è bloccata: sbloccala con action «lock», locked:false.`);
  const itemId = where.item.id;

  switch (action) {
    case "frame": {
      const change: ItemViewChange = { zoom: optional(args.zoom, 1, 6), cx: optional(args.cx, 0, 1), cy: optional(args.cy, 0, 1), angle: optional(args.angle, -45, 45) };
      if (Object.values(change).every((value) => value === undefined)) throw new AgentError("Indica almeno uno tra zoom, cx, cy e angle.");
      commit((current) => setItemView(current, itemId, change));
      break;
    }
    case "reset":
      commit((current) => resetItemView(current, itemId));
      break;
    case "rotate": {
      if (args.quarter !== 1 && args.quarter !== -1) throw new AgentError("Indica quarter: 1 (orario) o -1 (antiorario).");
      const quarter = args.quarter;
      // La rotazione vale per il file: tocca ogni spread in cui la foto compare.
      for (const [spreadIndex, spread] of project.spreads.entries()) {
        if (spread.areas.some((area) => area.items.some((item) => item.assetId === where.item.assetId))) refuseProtected(spread, spreadIndex);
      }
      const refusal = rotationRefusal(project, where.item.assetId);
      if (refusal) throw new AgentError(refusal);
      commit((current) => rotateAssetQuarter(current, where.item.assetId, quarter));
      break;
    }
    case "border": {
      const cm = nullable(args.cm, (value) => optional(value, 0, 1.5));
      const color = nullable(args.color, (value) => (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value.trim()) ? value.trim() : undefined));
      if (typeof args.color === "string" && color === undefined) throw new AgentError("Il colore va scritto come #rrggbb.");
      if (cm === undefined && color === undefined) throw new AgentError("Indica cm (0–1,5, null per il bordo dell'area) o color.");
      commit((current) => setItemBorder(current, itemId, { cm, color }));
      break;
    }
    case "lock": {
      if (typeof args.locked !== "boolean") throw new AgentError("Indica locked: true o false.");
      if (Boolean(where.item.locked) !== args.locked) commit((current) => toggleItemLock(current, itemId));
      break;
    }
    case "variants":
    case "use_variant": {
      const analysis = host.analysis();
      if (!analysis) throw new AgentError("Apri l'album nell'editor per vedere le varianti: le foto simili si calcolano lì.");
      const alternatives = alternativesForItem(project, analysis, itemId);
      const refs = refOf(project);
      const others = (alternatives?.ids ?? []).filter((id) => id !== where.item.assetId);
      if (action === "variants") {
        if (others.length === 0) return `${ref}: nessuna variante libera tra le foto simili.`;
        const group = analysis.groupOf.get(where.item.assetId);
        const best = group?.ranked[0];
        return `Varianti di ${ref}: ${others.map((id) => `${refs.get(id) ?? "?"}${id === best ? ` (consigliata: ${group?.reason})` : ""}`).join(", ")}`;
      }
      const variant = typeof args.variant === "string" ? args.variant.trim() : "";
      if (!variant) throw new AgentError("Manca variant, la foto da mettere al posto di questa.");
      const [variantId] = resolveRefs(project, [variant]);
      if (!others.includes(variantId)) throw new AgentError(`${variant} non è una variante libera di ${ref}: chiedile con action «variants».`);
      const next = commit((current) => chooseAlternative(current, analysis, itemId, variantId));
      return photoLine(next, variant);
    }
  }
  return photoLine(host.active() ?? project, ref);
}
