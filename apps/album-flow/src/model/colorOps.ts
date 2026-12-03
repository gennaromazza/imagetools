import type { AlbumColorLook, PhotoColorAdjust, PhotoColorTone } from "@photo-tools/shared-types";
import { colorTransform, sameAdjust, sanitizeAdjust } from "./colorAdjust";
import { lookOf, setColorLook } from "./colorLook";
import { setColorTone } from "./colorTone";
import { averageStats, computeStats, solveMatch, type ColorStats } from "./colorMatch";
import { touch, type Project } from "./project";

/** Campioni di pixel RGBA (0-255) delle foto, uno per foto: una miniatura piccola basta per misurarne l'aspetto. */
export type ColorSamples = ReadonlyMap<string, ArrayLike<number>>;

/** Le foto dello spread, senza ripetizioni e nell'ordine in cui compaiono. */
export function spreadAssetIds(project: Project, spreadId: string): string[] {
  const spread = project.spreads.find((candidate) => candidate.id === spreadId);
  if (!spread) return [];
  return Array.from(new Set(spread.areas.flatMap((area) => area.items.map((item) => item.assetId))));
}

/** Le foto di una pagina (area) dello spread, senza ripetizioni. */
export function areaAssetIds(project: Project, spreadId: string, areaIndex: number): string[] {
  const area = project.spreads.find((candidate) => candidate.id === spreadId)?.areas[areaIndex];
  return area ? Array.from(new Set(area.items.map((item) => item.assetId))) : [];
}

/** Le parti del colore che si possono copiare e incollare, come nella finestra «Copia impostazioni» di Lightroom. */
export const COLOR_PARTS = ["look", "base", "curve", "color", "grading"] as const;
export type ColorPart = (typeof COLOR_PARTS)[number];
export const COLOR_PART_LABELS: Record<ColorPart, string> = { look: "Look", base: "Base", curve: "Curva", color: "Mixer colori e bianco e nero", grading: "Color grading" };

/** Il colore di una foto messo da parte per incollarlo altrove (anche in un altro album: il look viaggia con la sua tabella). */
export interface ColorClip {
  look?: AlbumColorLook;
  amount: number;
  adjust?: PhotoColorAdjust;
  tone?: PhotoColorTone;
}

/** Il colore di una foto, pronto da incollare. `null` se la foto non c'è. */
export function colorClipOf(project: Project, assetId: string): ColorClip | null {
  const asset = project.assets.find((candidate) => candidate.id === assetId);
  if (!asset) return null;
  return { look: lookOf(project, asset.colorLook), amount: asset.colorLook?.amount ?? 100, adjust: asset.colorAdjust, tone: asset.colorTone };
}

/** Quali campi delle correzioni tonali appartengono a ogni parte. */
const TONE_PART_FIELDS: Record<Exclude<ColorPart, "look">, ReadonlyArray<keyof PhotoColorTone>> = {
  base: ["highlights", "shadows", "whites", "blacks", "vibrance"],
  curve: ["curve"],
  color: ["mixer", "mono"],
  grading: ["grading"],
};

/**
 * Incolla su più foto le parti scelte del colore: ogni foto tiene le parti non scelte. «Base» porta anche temperatura, tinta, luminosità,
 * contrasto e saturazione. Lo stesso progetto se non cambia nulla.
 */
export function pasteColor(project: Project, assetIds: readonly string[], clip: ColorClip, parts: readonly ColorPart[]): Project {
  const chosen = new Set(parts);
  const ids = [...new Set(assetIds)].filter((id) => project.assets.some((asset) => asset.id === id));
  if (!ids.length || !chosen.size) return project;
  let next = chosen.has("look") ? setColorLook(project, ids, clip.look, clip.amount) : project;
  if (chosen.has("base")) next = setColorAdjust(next, ids, clip.adjust);
  const fields = (["base", "curve", "color", "grading"] as const).filter((part) => chosen.has(part)).flatMap((part) => TONE_PART_FIELDS[part]);
  if (fields.length) {
    for (const id of ids) {
      const current = next.assets.find((asset) => asset.id === id)?.colorTone ?? {};
      const merged: Record<string, unknown> = { ...current };
      for (const field of fields) { if (clip.tone?.[field] !== undefined) merged[field] = clip.tone[field]; else delete merged[field]; }
      next = setColorTone(next, [id], merged as PhotoColorTone);
    }
  }
  return next;
}

/**
 * Copia il colore di una foto su altre: sempre il look con la sua intensità (o la sua assenza);
 * con `everything` anche tutte le altre parti. Lo stesso progetto se non cambia nulla.
 */
export function copyColorCorrection(project: Project, fromId: string, toIds: readonly string[], everything: boolean): Project {
  const clip = colorClipOf(project, fromId);
  if (!clip) return project;
  return pasteColor(project, toIds.filter((id) => id !== fromId), clip, everything ? COLOR_PARTS : ["look"]);
}

/** Le foto di tutto l'album (quelle negli spread), senza ripetizioni e in ordine. */
export function albumAssetIds(project: Project): string[] {
  return Array.from(new Set(project.spreads.flatMap((spread) => spread.areas.flatMap((area) => area.items.map((item) => item.assetId)))));
}

/** Le foto del capitolo di una foto che sono nell'album. Vuoto se la foto non ha capitolo. */
export function chapterAssetIds(project: Project, assetId: string): string[] {
  const chapter = project.chapters.find((candidate) => candidate.assetIds.includes(assetId));
  if (!chapter) return [];
  const inChapter = new Set(chapter.assetIds);
  return albumAssetIds(project).filter((id) => inChapter.has(id));
}

/** Imposta (o toglie, con `undefined`) la correzione colore di una o più foto. Lo stesso progetto se non cambia nulla. */
export function setColorAdjust(project: Project, assetIds: readonly string[], adjust: PhotoColorAdjust | undefined): Project {
  const next = sanitizeAdjust(adjust);
  const ids = new Set(assetIds);
  if (!project.assets.some((asset) => ids.has(asset.id) && !sameAdjust(asset.colorAdjust, next))) return project;
  return touch({
    ...project,
    assets: project.assets.map((asset) => {
      if (!ids.has(asset.id) || sameAdjust(asset.colorAdjust, next)) return asset;
      const { colorAdjust: _old, ...rest } = asset;
      return next ? { ...rest, colorAdjust: next } : rest;
    }),
  });
}

/** La stessa foto senza correzione, senza toccare l'ora di modifica: dopo la scrittura sul file la correzione è già dentro il file. */
export function withoutColorAdjust(project: Project, assetId: string): Project {
  if (!project.assets.some((asset) => asset.id === assetId && asset.colorAdjust)) return project;
  return { ...project, assets: project.assets.map((asset) => { if (asset.id !== assetId) return asset; const { colorAdjust: _gone, ...rest } = asset; return rest; }) };
}

const looksOf = (project: Project, ids: readonly string[], samples: ColorSamples): Array<ColorStats | null> => ids.map((id) => {
  const sample = samples.get(id);
  const asset = project.assets.find((candidate) => candidate.id === id);
  return sample && asset ? computeStats(sample, colorTransform(asset.colorAdjust)) : null;
});

/**
 * Avvicina una foto all'aspetto delle altre dello spread (così come si vedono adesso, con le loro correzioni).
 * Senza campioni o senza altre foto non cambia nulla.
 */
export function matchToOthers(project: Project, spreadId: string, assetId: string, samples: ColorSamples): Project {
  const sample = samples.get(assetId);
  if (!sample) return project;
  const others = spreadAssetIds(project, spreadId).filter((id) => id !== assetId);
  const target = averageStats(looksOf(project, others, samples));
  if (!target) return project;
  return setColorAdjust(project, [assetId], solveMatch(sample, target));
}

/**
 * Uniforma le foto dello spread: ognuna, partendo dal file com'è, si avvicina all'aspetto medio di tutte. Le correzioni fatte prima
 * a mano vengono sostituite. Servono almeno due foto con campione.
 */
export function matchSpread(project: Project, spreadId: string, samples: ColorSamples): Project {
  const ids = spreadAssetIds(project, spreadId).filter((id) => samples.has(id));
  if (ids.length < 2) return project;
  const target = averageStats(ids.map((id) => computeStats(samples.get(id)!)));
  if (!target) return project;
  let next = project;
  for (const id of ids) next = setColorAdjust(next, [id], solveMatch(samples.get(id)!, target));
  return next;
}
