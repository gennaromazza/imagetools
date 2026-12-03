import { type CSSProperties, useEffect, useState } from "react";
import type { AlbumAssetV2 } from "@photo-tools/shared-types";
import { useAssetSrc } from "../hooks/useAssetSrc";
import { useLookSrc } from "../hooks/useLookSrc";
import { adjustCssFilter } from "../model/colorAdjust";
import { ColorEditor, type ColorEditorActions } from "./ColorEditor";
import { Icon } from "./icons";
import { IconButton } from "./ui";

/** Lato lungo dell'anteprima nella finestra: abbastanza per giudicare il colore, leggera da ricalcolare a ogni ritocco. */
const VIEW_PIXELS = 1600;

export interface ColorDialogProps {
  /** Le foto dello spread, in ordine: le frecce passano dall'una all'altra. */
  assets: readonly AlbumAssetV2[];
  assetId: string;
  pages: number;
  canWriteFile: (asset: AlbumAssetV2) => boolean;
  actions: ColorEditorActions;
  onAssetChange: (assetId: string) => void;
  onClose: () => void;
  /** Ctrl/⌘+Z e Ctrl/⌘+Maiusc+Z (o Ctrl+Y) valgono anche qui: le scorciatoie dell'editor sono ferme mentre la finestra è aperta. */
  onUndo: () => void;
  onRedo: () => void;
}

const typing = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || (target.tagName === "INPUT" && (target as HTMLInputElement).type !== "checkbox"));

/** La foto con tutte le correzioni, intera e con la sua rotazione; `before` la mostra com'è nel file. */
function ColorView({ asset, before }: { asset: AlbumAssetV2; before: boolean }) {
  const src = useAssetSrc(asset, VIEW_PIXELS);
  const graded = useLookSrc(src, asset.colorLook, asset.colorTone);
  const turn = ((Math.round((asset.rotationDegrees ?? 0) / 90) % 4) + 4) % 4;
  const sideways = turn % 2 === 1;
  const width = Math.max(1, asset.width), height = Math.max(1, asset.height);
  // Il riquadro ha la forma della foto girata; le immagini dentro hanno la forma del file e girano attorno al centro.
  const ratio = sideways ? height / width : width / height;
  const frame = { aspectRatio: String(ratio), "--ratio": ratio } as CSSProperties;
  const image: CSSProperties = {
    width: sideways ? `${(width / height) * 100}%` : "100%",
    height: sideways ? `${(height / width) * 100}%` : "100%",
    transform: `translate(-50%, -50%) rotate(${turn * 90}deg)`,
    filter: before ? undefined : adjustCssFilter(asset.colorAdjust),
  };
  return (
    <div className="colordlg__frame" style={frame}>
      {src ? <img src={src} alt={asset.fileName} draggable={false} style={image} /> : <span className="colordlg__wait">Carico la foto…</span>}
      {src && !before && graded.src && graded.opacity > 0 ? <img src={graded.src} alt="" aria-hidden draggable={false} style={{ ...image, opacity: graded.opacity }} /> : null}
    </div>
  );
}

/**
 * Finestra «Colore»: una foto dello spread in grande e i pannelli del colore accanto (primo passo dell'editor stile Lightroom).
 * ← → passano alle altre foto dello stesso spread, \ o «Prima» (tenuto premuto) mostrano l'originale, Ctrl/⌘+Z annulla, Esc chiude.
 */
export function ColorDialog({ assets, assetId, pages, canWriteFile, actions, onAssetChange, onClose, onUndo, onRedo }: ColorDialogProps) {
  const index = Math.max(0, assets.findIndex((asset) => asset.id === assetId));
  const asset = assets[index];
  const [before, setBefore] = useState(false);
  const go = (step: number) => { if (assets.length > 1) onAssetChange(assets[(index + step + assets.length) % assets.length].id); };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onClose(); return; }
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && !event.altKey && (key === "z" || key === "y")) {
        event.preventDefault();
        event.stopPropagation();
        if (key === "y" || event.shiftKey) onRedo(); else onUndo();
        return;
      }
      if (typing(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); event.stopPropagation(); go(event.key === "ArrowLeft" ? -1 : 1); return; }
      if (event.key === "\\") { event.preventDefault(); setBefore((value) => !value); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  if (!asset) return null;
  const position = assets.length > 1 ? `Foto ${index + 1} di ${assets.length} dello spread` : "Unica foto dello spread";
  return (
    <div className="colordlg" role="dialog" aria-modal="true" aria-label={`Colore: ${asset.fileName}`}>
      <header className="colordlg__head">
        <div className="colordlg__title"><strong>Colore</strong><span className="muted small">{asset.fileName} · {position}</span></div>
        <div className="colordlg__tools">
          <IconButton icon="chevronLeft" label="Foto precedente dello spread (←)" disabled={assets.length < 2} onClick={() => go(-1)} />
          <IconButton icon="chevronRight" label="Foto successiva dello spread (→)" disabled={assets.length < 2} onClick={() => go(1)} />
          <button type="button" className={`btn btn--sm${before ? " is-active" : ""}`} aria-pressed={before} title="Tieni premuto per vedere la foto com'è nel file (o premi \ per passare da prima a dopo)"
            onPointerDown={() => setBefore(true)} onPointerUp={() => setBefore(false)} onPointerLeave={() => setBefore(false)}>Prima</button>
          <button type="button" className="btn btn--sm btn--primary" onClick={onClose} title="Chiudi (Esc): le correzioni restano">Fatto</button>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Chiudi"><Icon name="close" /></button>
        </div>
      </header>
      <div className="colordlg__body">
        <div className="colordlg__view">
          <ColorView asset={asset} before={before} />
          {before ? <span className="colordlg__badge">Prima</span> : null}
        </div>
        <aside className="colordlg__panel">
          <ColorEditor asset={asset} photosInSpread={assets.length} pages={pages} canWriteFile={canWriteFile(asset)} actions={actions} />
        </aside>
      </div>
    </div>
  );
}
