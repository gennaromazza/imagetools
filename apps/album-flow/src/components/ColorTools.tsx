import { useEffect, useMemo, useRef, useState } from "react";
import type { PhotoCurveChannel } from "@photo-tools/shared-types";
import type { ColorHistogram } from "../model/colorPixels";
import { CURVE_MAX_POINTS, curveTable, sanitizeCurve } from "../model/colorTone";

const percent = (part: number, total: number) => {
  if (!total || !part) return "0%";
  const value = (part / total) * 100;
  return value < 0.1 ? "<0,1%" : `${value.toFixed(1).replace(".", ",")}%`;
};

/** Un canale dell'istogramma come area chiusa, con la scala presa dal 99,5° valore così un picco solo non schiaccia tutto. */
function channelPath(bins: Uint32Array, top: number, width: number, height: number): string {
  let path = `M0 ${height}`;
  for (let i = 0; i < 256; i += 1) path += ` L${(i / 255) * width} ${height - Math.min(1, bins[i] / top) * height}`;
  return `${path} L${width} ${height} Z`;
}

/**
 * Istogramma RGB della foto finita, come in Lightroom: i due triangoli in alto accendono l'avviso delle ombre chiuse (blu) e delle
 * luci bruciate (rosso) sulla foto, e si colorano quando ci sono pixel tagliati.
 */
export function Histogram({ histogram, clipLow, clipHigh, onToggleLow, onToggleHigh }: { histogram: ColorHistogram | null; clipLow: boolean; clipHigh: boolean; onToggleLow: () => void; onToggleHigh: () => void }) {
  const width = 256, height = 72;
  const paths = useMemo(() => {
    if (!histogram) return null;
    const all = [...histogram.red.slice(1, 255), ...histogram.green.slice(1, 255), ...histogram.blue.slice(1, 255)].sort((a, b) => a - b);
    const top = Math.max(1, all[Math.floor(all.length * 0.995)] ?? 1);
    return { red: channelPath(histogram.red, top, width, height), green: channelPath(histogram.green, top, width, height), blue: channelPath(histogram.blue, top, width, height) };
  }, [histogram]);
  const lowShown = Boolean(histogram && histogram.clippedLow / Math.max(1, histogram.total) > 0.001);
  const highShown = Boolean(histogram && histogram.clippedHigh / Math.max(1, histogram.total) > 0.001);
  return (
    <div className="colorhist">
      <div className="colorhist__graph">
        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label="Istogramma della foto">
          {paths ? (
            <g style={{ mixBlendMode: "screen" }}>
              <path d={paths.red} fill="rgba(229, 72, 77, 0.75)" />
              <path d={paths.green} fill="rgba(70, 180, 80, 0.75)" />
              <path d={paths.blue} fill="rgba(59, 111, 224, 0.8)" />
            </g>
          ) : null}
        </svg>
        <button type="button" className={`colorhist__clip colorhist__clip--low${clipLow ? " is-on" : ""}${lowShown ? " is-hit" : ""}`} aria-pressed={clipLow} onClick={onToggleLow}
          title={`Ombre chiuse: ${percent(histogram?.clippedLow ?? 0, histogram?.total ?? 0)} della foto. Clic per vederle in blu sulla foto (J le mostra insieme alle luci).`} aria-label="Avviso ombre chiuse" />
        <button type="button" className={`colorhist__clip colorhist__clip--high${clipHigh ? " is-on" : ""}${highShown ? " is-hit" : ""}`} aria-pressed={clipHigh} onClick={onToggleHigh}
          title={`Luci bruciate: ${percent(histogram?.clippedHigh ?? 0, histogram?.total ?? 0)} della foto. Clic per vederle in rosso sulla foto (J le mostra insieme alle ombre).`} aria-label="Avviso luci bruciate" />
      </div>
      <p className="colorhist__legend small muted">
        <span>Ombre chiuse {percent(histogram?.clippedLow ?? 0, histogram?.total ?? 0)}</span>
        <span>Luci bruciate {percent(histogram?.clippedHigh ?? 0, histogram?.total ?? 0)}</span>
      </p>
    </div>
  );
}

const CHANNELS: Array<{ key: PhotoCurveChannel; label: string; stroke: string }> = [
  { key: "rgb", label: "RGB", stroke: "#e8e2d4" },
  { key: "red", label: "Rosso", stroke: "#e5484d" },
  { key: "green", label: "Verde", stroke: "#46b450" },
  { key: "blue", label: "Blu", stroke: "#4f86f0" },
];
const IDENTITY = [0, 0, 255, 255];
const SIZE = 256;

const pairsOf = (points: readonly number[]) => Array.from({ length: points.length / 2 }, (_, i) => [points[i * 2], points[i * 2 + 1]] as [number, number]);

/**
 * Curva di viraggio, come in Lightroom: clic sulla curva per aggiungere un punto, trascina per spostarlo, doppio clic per toglierlo.
 * I due estremi si spostano solo in alto e in basso. RGB agisce su tutti i canali, Rosso, Verde e Blu sul loro.
 */
export function CurveEditor({ curves, onChange }: { curves: Partial<Record<PhotoCurveChannel, number[]>> | undefined; onChange: (channel: PhotoCurveChannel, points: number[] | undefined) => void }) {
  const [channel, setChannel] = useState<PhotoCurveChannel>("rgb");
  const stored = curves?.[channel] ?? IDENTITY;
  /** Durante il trascinamento i punti sono locali: la curva salvata li pulisce e potrebbe cambiarne il numero. */
  const [drag, setDrag] = useState<{ index: number; points: Array<[number, number]> } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const points = drag ? drag.points : pairsOf(stored);
  const stroke = CHANNELS.find((entry) => entry.key === channel)?.stroke ?? "#e8e2d4";
  useEffect(() => { setDrag(null); }, [channel]);

  const line = useMemo(() => {
    const table = curveTable(points.flat());
    let path = "";
    for (let i = 0; i <= 64; i += 1) {
      const x = (i / 64) * 255;
      path += `${i ? " L" : "M"}${x} ${SIZE - 1 - table[Math.round(x)] * 255}`;
    }
    return path;
  }, [points]);

  const toCurve = (event: { clientX: number; clientY: number }): [number, number] => {
    const rect = svg.current?.getBoundingClientRect();
    if (!rect) return [0, 0];
    // Il riquadro mostra da -4 a SIZE+3: un margine per afferrare i punti agli estremi.
    const x = ((event.clientX - rect.left) / rect.width) * (SIZE + 7) - 4;
    const y = 255 - (((event.clientY - rect.top) / rect.height) * (SIZE + 7) - 4);
    return [Math.round(Math.min(Math.max(x, 0), 255)), Math.round(Math.min(Math.max(y, 0), 255))];
  };
  const commit = (next: Array<[number, number]>) => onChange(channel, sanitizeCurve(next.flat()));
  const moveTo = (index: number, list: Array<[number, number]>, [x, y]: [number, number]): Array<[number, number]> => {
    const next = list.map((pair) => [...pair] as [number, number]);
    const last = next.length - 1;
    const fixedX = index === 0 ? 0 : index === last ? 255 : Math.min(Math.max(x, next[index - 1][0] + 1), next[index + 1][0] - 1);
    next[index] = [fixedX, y];
    return next;
  };

  const onPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    const at = toCurve(event);
    const list = pairsOf(stored);
    // Il punto più vicino (entro 10 unità) si afferra; altrimenti se ne aggiunge uno sulla curva, dove si è cliccato.
    let index = list.findIndex(([x, y]) => Math.hypot(x - at[0], y - at[1]) <= 10);
    let next = list;
    if (index < 0) {
      if (list.length >= CURVE_MAX_POINTS) return;
      const after = list.findIndex(([x]) => x > at[0]);
      if (after <= 0 || list.some(([x]) => x === at[0])) return;
      // Il punto nuovo nasce sulla curva, dove si è cliccato: la foto non cambia finché non lo si sposta.
      const onCurve: [number, number] = [at[0], Math.round(curveTable(list.flat())[at[0]] * 255)];
      next = [...list.slice(0, after), onCurve, ...list.slice(after)];
      index = after;
      at[1] = onCurve[1];
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    const moved = moveTo(index, next, at);
    setDrag({ index, points: moved });
    commit(moved);
  };
  const onPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!drag) return;
    const moved = moveTo(drag.index, drag.points, toCurve(event));
    setDrag({ index: drag.index, points: moved });
    commit(moved);
  };
  const onPointerUp = () => setDrag(null);
  const onDoubleClick = (event: React.MouseEvent<SVGSVGElement>) => {
    const at = toCurve(event);
    const list = pairsOf(stored);
    const index = list.findIndex(([x, y]) => Math.hypot(x - at[0], y - at[1]) <= 10);
    if (index > 0 && index < list.length - 1) commit(list.filter((_, i) => i !== index));
  };

  return (
    <div className="colorcurve">
      <div className="choice-row coloredit__tabs" role="tablist" aria-label="Canale della curva">
        {CHANNELS.map((entry) => (
          <button key={entry.key} type="button" role="tab" aria-selected={channel === entry.key} className={`choice choice--text${channel === entry.key ? " is-active" : ""}`} onClick={() => setChannel(entry.key)}>
            {entry.label}{curves?.[entry.key] ? <span className="coloredit__dot" aria-label="(modificato)" /> : null}
          </button>
        ))}
      </div>
      <svg ref={svg} className="colorcurve__box" viewBox={`-4 -4 ${SIZE + 7} ${SIZE + 7}`} role="img" aria-label={`Curva ${CHANNELS.find((entry) => entry.key === channel)?.label}: clic per aggiungere un punto, trascina per spostarlo, doppio clic per toglierlo`}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onDoubleClick={onDoubleClick}>
        <rect x={0} y={0} width={SIZE - 1} height={SIZE - 1} className="colorcurve__bg" />
        {[64, 128, 192].map((v) => <g key={v}><line x1={v} y1={0} x2={v} y2={255} className="colorcurve__grid" /><line x1={0} y1={v} x2={255} y2={v} className="colorcurve__grid" /></g>)}
        <line x1={0} y1={255} x2={255} y2={0} className="colorcurve__diag" />
        <path d={line} fill="none" stroke={stroke} strokeWidth={2} />
        {points.map(([x, y], i) => <circle key={i} cx={x} cy={255 - y} r={drag?.index === i ? 6 : 4.5} className="colorcurve__point" style={{ stroke }} />)}
      </svg>
      <div className="coloredit__row colorcurve__foot">
        <span className="small muted">Clic per un punto, doppio clic per toglierlo.</span>
        <button type="button" className="coloredit__reset" disabled={!curves?.[channel]} onClick={() => onChange(channel, undefined)}>Azzera canale</button>
      </div>
    </div>
  );
}
