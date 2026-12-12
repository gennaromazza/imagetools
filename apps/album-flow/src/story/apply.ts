import { applyAlbumPlan } from "../agent/plan";
import { resolveRefs } from "../agent/refs";
import { setItemView } from "../model/items";
import { nowIso, type Project } from "../model/project";
import type { StoryProposal } from "./types";

/** Dove sta il soggetto (scheda dell'AI) → centro orizzontale dell'inquadratura in «riempi». */
const SUBJECT_CX = { sx: 0.35, c: 0.5, dx: 0.65 } as const;

/**
 * Impagina la proposta del motore (con la copia di sicurezza e il Ctrl+Z del chiamante): pagine, protagoniste, riempi;
 * nelle pagine in «riempi» l'inquadratura va verso il soggetto; la proposta resta nel progetto per imparare dalle correzioni.
 */
export function applyProposal(project: Project, proposal: StoryProposal, replace: boolean): Project {
  const planned = applyAlbumPlan(project, {
    replace,
    spreads: proposal.spreads.map(({ left, right, full, hero, fill }) => ({ ...(left ? { left } : {}), ...(right ? { right } : {}), ...(full ? { full } : {}), ...(hero?.length ? { hero } : {}), fill })),
  });
  const ids = (refs?: string[]) => (refs?.length ? resolveRefs(planned, refs) : undefined);
  const proposed = new Set(proposal.spreads.flatMap((spread) => [...(spread.left ?? []), ...(spread.right ?? []), ...(spread.full ?? [])]).flatMap((ref) => resolveRefs(planned, [ref])));
  const subjects = new Map(planned.assets.map((asset) => [asset.id, asset.agentNote?.subject]));
  let next = planned;
  for (const spread of planned.spreads) {
    for (const area of spread.areas) {
      if (area.style.mode !== "fill") continue;
      for (const item of area.items) {
        const subject = subjects.get(item.assetId);
        if (!proposed.has(item.assetId) || !subject || subject === "c") continue;
        next = setItemView(next, item.id, { cx: SUBJECT_CX[subject] });
      }
    }
  }
  return {
    ...next,
    updatedAt: nowIso(),
    agentProposal: {
      styleId: proposal.styleId,
      createdAt: nowIso(),
      spreads: proposal.spreads.map((spread) => ({ ...(spread.left ? { left: ids(spread.left) } : {}), ...(spread.right ? { right: ids(spread.right) } : {}), ...(spread.full ? { full: ids(spread.full) } : {}) })),
    },
  };
}
