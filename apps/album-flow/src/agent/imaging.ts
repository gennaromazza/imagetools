import type { AlbumAssetV2 } from "@photo-tools/shared-types";
import type { Project } from "../model/project";
import type { AgentImaging } from "./dispatch";
import { photoRefs } from "./refs";

/** Lato massimo delle immagini date all'AI: oltre, il client le rimpicciolisce comunque e i token si sprecano. */
export const MAX_IMAGE_SIDE = 1568;
/** Provino: 5 colonne di celle quadrate con sotto il nome e l'ora (25 foto stanno in 1440 × 1550 px). */
export const CONTACT_SHEET = { columns: 5, cell: 288, label: 22 } as const;
const VIEW_SIZE = 1024;
const SPREAD_TILE_WIDTH = 760;
const QUALITY = 0.82;

export interface GridCell { x: number; y: number; w: number; h: number }

/** Celle di una griglia in ordine di lettura; ogni riga lascia `labelH` px sotto la cella per l'etichetta. */
export function gridLayout(count: number, columns: number, cellW: number, cellH: number, labelH: number): GridCell[] {
  return Array.from({ length: count }, (_, index) => ({ x: (index % columns) * cellW, y: Math.floor(index / columns) * (cellH + labelH), w: cellW, h: cellH }));
}

const SPREAD_LABEL = 22;
const SPREAD_GUTTER = 8;

/** Misure dell'anteprima di più spread: le tessere si rimpiccioliscono finché tutto sta entro il lato massimo. */
export function spreadSheetSize(count: number, spreadAspect: number): { columns: number; rows: number; tileW: number; tileH: number; label: number; gutter: number; width: number; height: number } {
  const columns = count > 1 ? 2 : 1;
  const rows = Math.ceil(count / columns);
  const aspect = spreadAspect > 0 && Number.isFinite(spreadAspect) ? spreadAspect : 2;
  const byWidth = (MAX_IMAGE_SIDE - (columns - 1) * SPREAD_GUTTER) / columns;
  const byHeight = ((MAX_IMAGE_SIDE - rows * SPREAD_LABEL) / rows) * aspect;
  const tileW = Math.floor(Math.min(SPREAD_TILE_WIDTH, byWidth, byHeight));
  const tileH = Math.floor(tileW / aspect);
  return { columns, rows, tileW, tileH, label: SPREAD_LABEL, gutter: SPREAD_GUTTER, width: columns * tileW + (columns - 1) * SPREAD_GUTTER, height: rows * (tileH + SPREAD_LABEL) };
}

// ---------------------------------------------------------------------------
// Disegno nel renderer (canvas). Le dipendenze del browser si caricano solo qui, così la parte pura si prova in Node.
// ---------------------------------------------------------------------------

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

async function toJpegBase64(canvas: HTMLCanvasElement): Promise<string> {
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((result) => (result ? resolve(result) : reject(new Error("Codifica JPEG non riuscita."))), "image/jpeg", QUALITY));
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  canvas.width = canvas.height = 0;
  return btoa(binary);
}

/** Disegna la foto intera dentro il riquadro, con la rotazione scelta dal fotografo. */
function drawFitted(context: CanvasRenderingContext2D, image: HTMLImageElement, box: GridCell, rotation: number) {
  const quarter = rotation === 90 || rotation === 270;
  const sourceW = quarter ? image.height : image.width;
  const sourceH = quarter ? image.width : image.height;
  const scale = Math.min(box.w / sourceW, box.h / sourceH);
  const w = sourceW * scale;
  const h = sourceH * scale;
  context.save();
  context.translate(box.x + box.w / 2, box.y + box.h / 2);
  context.rotate((rotation * Math.PI) / 180);
  const drawW = quarter ? h : w;
  const drawH = quarter ? w : h;
  context.drawImage(image, -drawW / 2, -drawH / 2, drawW, drawH);
  context.restore();
}

const clock = (ms: number | undefined) => {
  if (ms === undefined) return "";
  const date = new Date(ms);
  return [date.getHours(), date.getMinutes(), date.getSeconds()].map((value) => String(value).padStart(2, "0")).join(":");
};

function assetsByRef(project: Project, refs: readonly string[]): AlbumAssetV2[] {
  const ids = photoRefs(project);
  const lower = new Map([...ids.entries()].map(([ref, id]) => [ref.toLowerCase(), id]));
  const byId = new Map(project.assets.map((asset) => [asset.id, asset]));
  return refs.map((ref) => byId.get(lower.get(ref.toLowerCase()) ?? "")).filter((asset): asset is AlbumAssetV2 => Boolean(asset));
}

function canvasOf(width: number, height: number): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = Math.min(MAX_IMAGE_SIDE, Math.round(width));
  canvas.height = Math.min(MAX_IMAGE_SIDE, Math.round(height));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas non disponibile.");
  return { canvas, context };
}

export function createAgentImaging(): AgentImaging {
  return {
    async contactSheet(project, refs) {
      const { assetToDataUrl } = await import("../hooks/useAssetSrc");
      const { columns, cell, label } = CONTACT_SHEET;
      const assets = assetsByRef(project, refs);
      const cells = gridLayout(assets.length, columns, cell, cell, label);
      const rows = Math.ceil(assets.length / columns);
      const { canvas, context } = canvasOf(columns * cell, rows * (cell + label));
      context.fillStyle = "#1f2421";
      context.fillRect(0, 0, canvas.width, canvas.height);
      const names = new Map([...photoRefs(project).entries()].map(([ref, id]) => [id, ref]));
      for (const [index, asset] of assets.entries()) {
        const box = cells[index];
        const url = await assetToDataUrl(asset, 360);
        const image = url ? await loadImage(url) : null;
        if (image) drawFitted(context, image, { x: box.x + 3, y: box.y + 3, w: box.w - 6, h: box.h - 6 }, asset.rotationDegrees ?? 0);
        context.fillStyle = "#f2ece5";
        context.font = "15px -apple-system, 'Segoe UI', sans-serif";
        context.textBaseline = "top";
        context.fillText(`${names.get(asset.id) ?? asset.fileName}  ${clock(asset.captureTimeMs)}${asset.rating ? `  ${"★".repeat(asset.rating)}` : ""}`, box.x + 4, box.y + box.h + 2, box.w - 8);
      }
      return toJpegBase64(canvas);
    },

    async viewPhotos(project, refs) {
      const { assetToDataUrl } = await import("../hooks/useAssetSrc");
      const result: string[] = [];
      for (const asset of assetsByRef(project, refs).slice(0, 6)) {
        const url = await assetToDataUrl(asset, VIEW_SIZE);
        const image = url ? await loadImage(url) : null;
        if (!image) continue;
        const quarter = asset.rotationDegrees === 90 || asset.rotationDegrees === 270;
        const scale = Math.min(1, VIEW_SIZE / Math.max(image.width, image.height));
        const w = (quarter ? image.height : image.width) * scale;
        const h = (quarter ? image.width : image.height) * scale;
        const { canvas, context } = canvasOf(w, h);
        drawFitted(context, image, { x: 0, y: 0, w: canvas.width, h: canvas.height }, asset.rotationDegrees ?? 0);
        result.push(await toJpegBase64(canvas));
      }
      return result;
    },

    async renderSpreads(project, indexes) {
      const { designForExport, embedSpreadAssets, spreadPixelSize } = await import("../render/export");
      const { renderSpreadSvg } = await import("../render/spread-svg");
      const size = spreadPixelSize(project, 72);
      const { columns, tileW, tileH, label, gutter, width, height } = spreadSheetSize(indexes.length, size.width / size.height);
      const cells = gridLayout(indexes.length, columns, tileW, tileH, label);
      const { canvas, context } = canvasOf(width, height);
      context.fillStyle = "#1f2421";
      context.fillRect(0, 0, canvas.width, canvas.height);
      for (const [position, index] of indexes.entries()) {
        const spread = project.spreads[index];
        if (!spread) continue;
        const assets = await embedSpreadAssets(project, spread, 900);
        const svg = renderSpreadSvg(project, spread, assets, { forPrint: true, design: await designForExport(spread) }, index);
        const image = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
        const box = cells[position];
        const x = box.x + (position % columns) * gutter;
        if (image) { context.fillStyle = "#ffffff"; context.fillRect(x, box.y, tileW, tileH); context.drawImage(image, x, box.y, tileW, tileH); }
        context.fillStyle = "#f2ece5";
        context.font = "15px -apple-system, 'Segoe UI', sans-serif";
        context.textBaseline = "top";
        context.fillText(`#${index + 1}`, x + 4, box.y + tileH + 3);
      }
      return toJpegBase64(canvas);
    },
  };
}
