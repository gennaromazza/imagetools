import { type CSSProperties, useEffect, useRef, useState } from "react";
import type { AlbumAssetV2 } from "@photo-tools/shared-types";
import { useAssetSrc } from "../hooks/useAssetSrc";
import { useLookSrc } from "../hooks/useLookSrc";
import { sampleAround, usePhotoPixels, type PhotoPixels } from "../hooks/usePhotoPixels";
import { adjustCssFilter } from "../model/colorAdjust";
import type { ColorPart } from "../model/colorOps";
import { clippingMask, whiteBalanceFor } from "../model/colorPixels";
import { ColorEditor, type ColorClipboardInfo, type ColorEditorActions } from "./ColorEditor";
import { Histogram } from "./ColorTools";
import { Icon } from "./icons";
import { IconButton } from "./ui";

/** Lato lungo dell'anteprima nella finestra: abbastanza per giudicare il colore, leggera da ricalcolare a ogni ritocco. */
const VIEW_PIXELS = 1600;

/** Una foto dell'album nella finestra: le frecce passano da una all'altra, anche da uno spread al successivo. */
export interface ColorStop { spreadIndex: number; assetId: string }

export interface ColorDialogProps {
  /** Tutte le foto dell'album, spread per spread e nell'ordine in cui compaiono. */
  stops: readonly ColorStop[];
  spreadIndex: number;
  spreadCount: number;
  /** Le foto dello spread aperto (per le pagine e per «Tutto lo spread»). */
  spreadAssets: readonly AlbumAssetV2[];
  asset: AlbumAssetV2;
  pages: number;
  canWriteFile: (asset: AlbumAssetV2) => boolean;
  actions: ColorEditorActions;
  parts: readonly ColorPart[];
  onPartsChange: (parts: ColorPart[]) => void;
  clipboard: ColorClipboardInfo | null;
  onNavigate: (stop: ColorStop) => void;
  onClose: () => void;
  /** Ctrl/⌘+Z e Ctrl/⌘+Maiusc+Z (o Ctrl+Y) valgono anche qui: le scorciatoie dell'editor sono ferme mentre la finestra è aperta. */
  onUndo: () => void;
  onRedo: () => void;
}

const typing = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || (target.tagName === "INPUT" && (target as HTMLInputElement).type !== "checkbox" && (target as HTMLInputElement).type !== "range"));

/** Quarti di giro della foto (0-3, in senso orario). */
const quarterTurns = (asset: AlbumAssetV2) => ((Math.round((asset.rotationDegrees ?? 0) / 90) % 4) + 4) % 4;

/** Da un punto del riquadro (0-1, foto girata) al punto della foto com'è nel file. */
function unrotate(u: number, v: number, turn: number): [number, number] {
  if (turn === 1) return [v, 1 - u];
  if (turn === 2) return [1 - u, 1 - v];
  if (turn === 3) return [1 - v, u];
  return [u, v];
}

/** La maschera dei tagli su una tela della stessa forma dei pixel analizzati. */
function ClipCanvas({ pixels, high, low, style }: { pixels: PhotoPixels; high: boolean; low: boolean; style: CSSProperties }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = canvas.current;
    const context = node?.getContext("2d");
    if (!node || !context) return;
    node.width = pixels.width;
    node.height = pixels.height;
    context.putImageData(new ImageData(clippingMask(pixels.finished, { high, low }), pixels.width, pixels.height), 0, 0);
  }, [high, low, pixels]);
  return <canvas ref={canvas} className="colordlg__clip" aria-hidden style={style} />;
}

/** La foto con tutte le correzioni, intera e con la sua rotazione; `before` la mostra com'è nel file. */
function ColorView({ asset, before, pixels, clip, picking, onPick }: { asset: AlbumAssetV2; before: boolean; pixels: PhotoPixels | null; clip: { high: boolean; low: boolean }; picking: boolean; onPick: (x: number, y: number) => void }) {
  const src = useAssetSrc(asset, VIEW_PIXELS);
  const graded = useLookSrc(src, asset.colorLook, asset.colorTone);
  const turn = quarterTurns(asset);
  const sideways = turn % 2 === 1;
  const width = Math.max(1, asset.width), height = Math.max(1, asset.height);
  // Il riquadro ha la forma della foto girata; le immagini dentro hanno la forma del file e girano attorno al centro.
  const ratio = sideways ? height / width : width / height;
  const frame = { aspectRatio: String(ratio), "--ratio": ratio } as CSSProperties;
  const image: CSSProperties = {
    width: sideways ? `${(width / height) * 100}%` : "100%",
    height: sideways ? `${(height / width) * 100}%` : "100%",
    transform: `translate(-50%, -50%) rotate(${turn * 90}deg)`,
  };
  const pick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!picking) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const [x, y] = unrotate((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height, turn);
    onPick(x, y);
  };
  return (
    <div className={`colordlg__frame${picking ? " is-picking" : ""}`} style={frame} onClick={pick}>
      {src ? <img src={src} alt={asset.fileName} draggable={false} style={{ ...image, filter: before ? undefined : adjustCssFilter(asset.colorAdjust) }} /> : <span className="colordlg__wait">Carico la foto…</span>}
      {src && !before && graded.src && graded.opacity > 0 ? <img src={graded.src} alt="" aria-hidden draggable={false} style={{ ...image, opacity: graded.opacity, filter: adjustCssFilter(asset.colorAdjust) }} /> : null}
      {pixels && !before && (clip.high || clip.low) ? <ClipCanvas pixels={pixels} high={clip.high} low={clip.low} style={image} /> : null}
    </div>
  );
}

/**
 * Finestra «Colore»: una foto in grande e i pannelli del colore accanto (editor stile Lightroom). ← → passano alla foto precedente o
 * successiva dell'album, anche nello spread vicino; \ o «Prima» mostrano l'originale; J l'avviso dei tagli; W il contagocce;
 * Ctrl/⌘+Maiusc+C e V copiano e incollano il colore; Ctrl/⌘+Z annulla; Esc chiude.
 */
export function ColorDialog({ stops, spreadIndex, spreadCount, spreadAssets, asset, pages, canWriteFile, actions, parts, onPartsChange, clipboard, onNavigate, onClose, onUndo, onRedo }: ColorDialogProps) {
  const position = stops.findIndex((stop) => stop.spreadIndex === spreadIndex && stop.assetId === asset.id);
  const [before, setBefore] = useState(false);
  const [clip, setClip] = useState({ high: false, low: false });
  const [picking, setPicking] = useState(false);
  const [pickNote, setPickNote] = useState("");
  const src = useAssetSrc(asset, VIEW_PIXELS);
  const pixels = usePhotoPixels(src, asset.colorLook, asset.colorTone, asset.colorAdjust);
  const go = (step: number) => { const next = stops[position + step]; if (position >= 0 && next) onNavigate(next); };
  useEffect(() => { setPicking(false); setPickNote(""); }, [asset.id]);

  const pickAt = (x: number, y: number) => {
    setPicking(false);
    if (!pixels) { setPickNote("La foto si sta ancora caricando: riprova fra un attimo."); return; }
    const next = whiteBalanceFor(sampleAround(pixels, x, y), asset.colorAdjust);
    if (!next) { setPickNote("Quel punto è troppo scuro, troppo chiaro o troppo colorato: scegli un grigio o un bianco non bruciato."); return; }
    actions.adjust(asset.id, next);
    setPickNote(`Bianco regolato: Temperatura ${next.temperature ?? 0}, Tinta ${next.tint ?? 0}.`);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault(); event.stopPropagation();
        if (picking) setPicking(false); else onClose();
        return;
      }
      const key = event.key.toLowerCase();
      const mod = event.ctrlKey || event.metaKey;
      if (mod && !event.altKey && (key === "z" || key === "y")) {
        event.preventDefault(); event.stopPropagation();
        if (key === "y" || event.shiftKey) onRedo(); else onUndo();
        return;
      }
      if (mod && event.shiftKey && !event.altKey && (key === "c" || key === "v")) {
        event.preventDefault(); event.stopPropagation();
        setPickNote(key === "c" ? actions.copyClip(asset.id, parts) : actions.pasteClip([asset.id]));
        return;
      }
      if (typing(event.target) || mod || event.altKey) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        // Sui cursori le frecce spostano il valore: le foto si cambiano solo fuori dai cursori.
        if (event.target instanceof HTMLInputElement && event.target.type === "range") return;
        event.preventDefault(); event.stopPropagation(); go(event.key === "ArrowLeft" ? -1 : 1); return;
      }
      if (event.key === "\\") { event.preventDefault(); setBefore((value) => !value); return; }
      if (key === "j") { event.preventDefault(); setClip((value) => (value.high || value.low ? { high: false, low: false } : { high: true, low: true })); return; }
      if (key === "w") { event.preventDefault(); setPicking((value) => !value); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  const inSpread = spreadAssets.findIndex((candidate) => candidate.id === asset.id);
  const where = `${spreadAssets.length > 1 ? `Foto ${inSpread + 1} di ${spreadAssets.length}` : "Unica foto"} · spread ${spreadIndex + 1} di ${spreadCount}`;
  return (
    <div className="colordlg" role="dialog" aria-modal="true" aria-label={`Colore: ${asset.fileName}`}>
      <header className="colordlg__head">
        <div className="colordlg__title"><strong>Colore</strong><span className="muted small">{asset.fileName} · {where}</span></div>
        <div className="colordlg__tools">
          <IconButton icon="chevronLeft" label="Foto precedente (←), anche nello spread prima" disabled={position <= 0} onClick={() => go(-1)} />
          <IconButton icon="chevronRight" label="Foto successiva (→), anche nello spread dopo" disabled={position < 0 || position >= stops.length - 1} onClick={() => go(1)} />
          <button type="button" className={`btn btn--sm${before ? " is-active" : ""}`} aria-pressed={before} title="Tieni premuto per vedere la foto com'è nel file (o premi \ per passare da prima a dopo)"
            onPointerDown={() => setBefore(true)} onPointerUp={() => setBefore(false)} onPointerLeave={() => setBefore(false)}>Prima</button>
          <button type="button" className="btn btn--sm btn--primary" onClick={onClose} title="Chiudi (Esc): le correzioni restano">Fatto</button>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Chiudi"><Icon name="close" /></button>
        </div>
      </header>
      <div className="colordlg__body">
        <div className="colordlg__view">
          <ColorView asset={asset} before={before} pixels={pixels} clip={clip} picking={picking} onPick={pickAt} />
          {before ? <span className="colordlg__badge">Prima</span> : null}
          {picking ? <span className="colordlg__badge colordlg__badge--pick">Clicca un grigio o un bianco · Esc per annullare</span> : null}
        </div>
        <aside className="colordlg__panel">
          <Histogram histogram={pixels?.histogram ?? null} clipLow={clip.low} clipHigh={clip.high}
            onToggleLow={() => setClip((value) => ({ ...value, low: !value.low }))} onToggleHigh={() => setClip((value) => ({ ...value, high: !value.high }))} />
          {pickNote ? <p className="small coloredit__note" role="status">{pickNote}</p> : null}
          <ColorEditor asset={asset} photosInSpread={spreadAssets.length} pages={pages} canWriteFile={canWriteFile(asset)} actions={actions}
            parts={parts} onPartsChange={onPartsChange} clipboard={clipboard} picking={picking} onPick={() => setPicking((value) => !value)} />
        </aside>
      </div>
    </div>
  );
}
