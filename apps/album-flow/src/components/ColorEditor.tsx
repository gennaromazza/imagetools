import { type ReactNode, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { AlbumAssetV2, AlbumColorLook, PhotoColorAdjust, PhotoColorBand, PhotoColorTone, PhotoToneRange } from "@photo-tools/shared-types";
import { ColorLooksContext } from "../hooks/useLookSrc";
import { useLookLibrary } from "../hooks/useLookLibrary";
import { ADJUST_LABELS, ADJUST_LIMIT, isNeutralAdjust, withAdjustValue, type AdjustKey } from "../model/colorAdjust";
import { COLOR_PART_LABELS, COLOR_PARTS, type ColorPart } from "../model/colorOps";
import { COLOR_BANDS, COLOR_BAND_LABELS, isNeutralTone, sanitizeTone, TONE_LIMIT, TONE_RANGE_LABELS, TONE_RANGES } from "../model/colorTone";
import { CurveEditor } from "./ColorTools";
import { Icon } from "./icons";

/** Dove applicare il colore della foto: una pagina dello spread (per indice), lo spread, il capitolo, l'album o le foto scelte in libreria. */
export type ColorCopyScope = { kind: "spread" } | { kind: "page"; index: number } | { kind: "chapter" } | { kind: "album" } | { kind: "selection" };

/** Quante foto riceverebbero il colore per ogni destinazione oltre allo spread (la foto stessa esclusa). */
export interface ColorScopes { chapter: { name: string; count: number } | null; album: number; selection: number }

/** Il colore messo da parte con «Copia impostazioni»: da quale foto e quali parti. */
export interface ColorClipboardInfo { from: string; parts: readonly ColorPart[] }

export interface ColorEditorActions {
  /** Cambia i cursori lineari della foto (si fondono in un solo passo annullabile). */
  adjust: (assetId: string, adjust: PhotoColorAdjust | undefined) => void;
  /** Cambia Luci/Ombre, Color grading e Mixer della foto (si fondono in un solo passo annullabile). */
  tone: (assetId: string, tone: PhotoColorTone | undefined) => void;
  /** Applica (o toglie) un look da LUT alla foto, con la sua intensità (il cursore si fonde in un solo passo annullabile). */
  look: (assetId: string, look: AlbumColorLook | undefined, amount: number) => void;
  /** Applica le parti scelte del colore della foto a una destinazione. Restituisce la frase da mostrare. */
  copyTo: (assetId: string, scope: ColorCopyScope, parts: readonly ColorPart[]) => string;
  /** Mette da parte le parti scelte del colore della foto (Ctrl/⌘+Maiusc+C). */
  copyClip: (assetId: string, parts: readonly ColorPart[]) => string;
  /** Incolla sulla foto il colore messo da parte (Ctrl/⌘+Maiusc+V). */
  pasteClip: (assetIds: readonly string[]) => string;
  /** Quante foto ci sono nel capitolo, nell'album e nella selezione della libreria. */
  scopes: (assetId: string) => ColorScopes;
  /** Avvicina i colori: la foto alle altre dello spread, oppure tutto lo spread. Restituisce la frase da mostrare. */
  match: (assetId: string, scope: "others" | "spread") => Promise<string>;
  /** Scrive la correzione sul file originale (solo dopo la conferma). Restituisce l'esito. */
  save: (assetId: string) => Promise<{ ok: boolean; message: string }>;
  restore: (assetId: string) => Promise<{ ok: boolean; message: string }>;
  hasBackup: (assetId: string) => Promise<boolean>;
}

interface ColorEditorProps {
  asset: AlbumAssetV2;
  /** Quante foto diverse ci sono nello spread: con una sola non c'è nulla con cui abbinare o su cui copiare. */
  photosInSpread: number;
  /** Quante pagine (aree) ha lo spread: con due compaiono «Pagina sinistra» e «Pagina destra». */
  pages: number;
  /** L'app desktop può scrivere sul file (percorso noto e JPG). */
  canWriteFile: boolean;
  actions: ColorEditorActions;
  /** Le parti da copiare o applicare (ricordate fra una sessione e l'altra). */
  parts: readonly ColorPart[];
  onPartsChange: (parts: ColorPart[]) => void;
  clipboard: ColorClipboardInfo | null;
  /** Contagocce del bilanciamento del bianco: attivo e come accenderlo o spegnerlo. */
  picking: boolean;
  onPick: () => void;
}

/** I cursori del pannello Base, nell'ordine di Lightroom: bilanciamento del bianco, poi tono, poi presenza. */
type ToneBaseKey = "highlights" | "shadows" | "whites" | "blacks" | "vibrance";
type BaseKey = { kind: "adjust"; key: AdjustKey } | { kind: "tone"; key: ToneBaseKey; label: string; low: string; high: string };
const WHITE_BALANCE: BaseKey[] = [{ kind: "adjust", key: "temperature" }, { kind: "adjust", key: "tint" }];
const TONE_KEYS: BaseKey[] = [
  { kind: "adjust", key: "brightness" },
  { kind: "adjust", key: "contrast" },
  { kind: "tone", key: "highlights", label: "Luci", low: "luci recuperate", high: "luci più chiare" },
  { kind: "tone", key: "shadows", label: "Ombre", low: "ombre più chiuse", high: "ombre aperte" },
  { kind: "tone", key: "whites", label: "Bianchi", low: "bianco più spento", high: "bianchi più brillanti" },
  { kind: "tone", key: "blacks", label: "Neri", low: "neri più profondi", high: "neri più aperti" },
];
const PRESENCE_KEYS: BaseKey[] = [
  { kind: "tone", key: "vibrance", label: "Vividezza", low: "colori spenti più tenui", high: "colori spenti più vivi, la pelle quasi uguale" },
  { kind: "adjust", key: "saturation" },
];
const TONE_BASE_FIELDS: ToneBaseKey[] = ["highlights", "shadows", "whites", "blacks", "vibrance"];

const MIX_KEYS = [
  { key: "hue", label: "Tonalità", low: "verso il colore prima", high: "verso il colore dopo" },
  { key: "saturation", label: "Saturazione", low: "più spento", high: "più vivo" },
  { key: "luminance", label: "Luminanza", low: "più scuro", high: "più chiaro" },
] as const;

function Slider({ label, value, min, max, step = 0.5, hint, onChange, reset = 0, track, format }: { label: string; value: number; min: number; max: number; step?: number; hint: string; onChange: (value: number) => void; reset?: number; track?: string; format?: (value: number) => string }) {
  return (
    <label className="design__field coloredit__slider" title={`${hint} Doppio clic per azzerare.`}>
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label} style={track ? { background: track } : undefined} className={track ? "coloredit__track" : undefined}
        onChange={(event) => onChange(Number(event.target.value))} onDoubleClick={() => onChange(reset)} />
      <output>{format ? format(value) : value > 0 ? `+${value}` : value}</output>
    </label>
  );
}

/** Un pannello richiudibile, come quelli di Lightroom. */
function Panel({ title, children, open = true, active, onReset }: { title: string; children: ReactNode; open?: boolean; active?: boolean; onReset?: () => void }) {
  return (
    <details className="coloredit__panel" open={open}>
      <summary>
        <span className="coloredit__title">{title}{active ? <span className="coloredit__dot" aria-label="(modificato)" /> : null}</span>
        {onReset ? <button type="button" className="coloredit__reset" disabled={!active} onClick={(event) => { event.preventDefault(); onReset(); }} title={`Azzera ${title}`}>Azzera</button> : null}
      </summary>
      <div className="coloredit__body">{children}</div>
    </details>
  );
}

const HUE_TRACK = "linear-gradient(90deg, #e5484d, #f2d13a 17%, #46b450 33%, #2fc4c4 50%, #3b6fe0 67%, #d63fb0 83%, #e5484d)";

/**
 * Pannelli del colore di una foto, stile Lightroom: Look (LUT), Base (temperatura, tinta, luminosità, contrasto, luci, ombre, saturazione),
 * Color grading, Mixer colori; poi copia su pagine o spread, abbinamento allo spread e scrittura sul file.
 * Le correzioni non toccano il file: si vedono nell'album e nell'esportazione. Solo con una conferma esplicita i cursori lineari si
 * scrivono sul JPG originale (di cui resta una copia di sicurezza, ripristinabile da qui).
 */
export function ColorEditor({ asset, photosInSpread, pages, canWriteFile, actions, parts, onPartsChange, clipboard, picking, onPick }: ColorEditorProps) {
  const adjust = asset.colorAdjust;
  const tone = asset.colorTone;
  const neutral = isNeutralAdjust(adjust);
  const toneNeutral = isNeutralTone(tone);
  const projectLooks = useContext(ColorLooksContext);
  const library = useLookLibrary();
  const fileInput = useRef<HTMLInputElement>(null);
  /** I tuoi look più quelli che il progetto ha portato con sé (per esempio da un altro computer). */
  const allLooks = useMemo(() => {
    const byId = new Map(library.looks.map((look) => [look.id, look]));
    for (const look of projectLooks.values()) if (!byId.has(look.id)) byId.set(look.id, look);
    return [...byId.values()];
  }, [library.looks, projectLooks]);
  const currentLook = asset.colorLook ? allLooks.find((look) => look.id === asset.colorLook?.lookId) : undefined;
  const lookAmount = asset.colorLook?.amount ?? 100;
  const inLibrary = currentLook ? library.looks.some((look) => look.id === currentLook.id) : false;

  const [range, setRange] = useState<PhotoToneRange>("shadows");
  const [band, setBand] = useState<PhotoColorBand>("orange");
  const [busy, setBusy] = useState<null | "others" | "spread" | "save" | "restore">(null);
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState("");
  const [backup, setBackup] = useState(false);

  const loadCube = async (file: File | undefined) => {
    if (!file) return;
    const result = await library.importCube(file);
    if (result.look) actions.look(asset.id, result.look, asset.colorLook?.lookId === result.look.id ? lookAmount : 100);
    setNote(result.message);
  };

  // Un'altra foto: si riparte da capo. Il segno di copia di sicurezza si rilegge anche dopo un salvataggio.
  useEffect(() => { setConfirming(false); setNote(""); }, [asset.id]);
  useEffect(() => {
    let alive = true;
    if (canWriteFile) void actions.hasBackup(asset.id).then((value) => { if (alive) setBackup(value); });
    else setBackup(false);
    return () => { alive = false; };
  }, [actions, asset.id, canWriteFile, busy]);

  const run = async (kind: "others" | "spread", job: () => Promise<string>) => {
    setBusy(kind);
    setNote("");
    try { setNote(await job()); } finally { setBusy(null); }
  };
  const save = async () => {
    setBusy("save");
    const result = await actions.save(asset.id);
    setBusy(null);
    setConfirming(false);
    setNote(result.message);
  };
  const restore = async () => {
    setBusy("restore");
    const result = await actions.restore(asset.id);
    setBusy(null);
    setNote(result.message);
  };

  const setTone = (change: (current: PhotoColorTone) => PhotoColorTone) => actions.tone(asset.id, sanitizeTone(change(tone ?? {})));
  const grade = tone?.grading?.[range];
  const mix = tone?.mixer?.[band];
  const gradeActive = Boolean(tone?.grading);
  const mono = tone?.mono;
  const mixerActive = mono ? Boolean(mono.mix) : Boolean(tone?.mixer);
  const baseActive = !neutral || TONE_BASE_FIELDS.some((key) => tone?.[key]) || Boolean(mono);
  const curveActive = Boolean(tone?.curve);
  const writable = !asset.colorLook && toneNeutral;
  const scopes = actions.scopes(asset.id);
  const partsLabel = parts.map((part) => COLOR_PART_LABELS[part]).join(", ");
  const apply = (scope: ColorCopyScope) => setNote(actions.copyTo(asset.id, scope, parts));
  const renderBase = (entry: BaseKey) => {
    if (entry.kind === "adjust") {
      const label = ADJUST_LABELS[entry.key];
      return <Slider key={entry.key} label={label.label} value={adjust?.[entry.key] ?? 0} min={-ADJUST_LIMIT} max={ADJUST_LIMIT} hint={`${label.label}: a sinistra ${label.low}, a destra ${label.high}.`}
        onChange={(value) => actions.adjust(asset.id, withAdjustValue(adjust, entry.key, value))} />;
    }
    return <Slider key={entry.key} label={entry.label} value={tone?.[entry.key] ?? 0} min={-TONE_LIMIT} max={TONE_LIMIT} hint={`${entry.label}: a sinistra ${entry.low}, a destra ${entry.high}.`}
      onChange={(value) => setTone((current) => ({ ...current, [entry.key]: value }))} />;
  };

  return (
    <div className="coloredit" role="group" aria-label="Colore della foto">
      <Panel title="Look" active={Boolean(currentLook)} onReset={() => actions.look(asset.id, undefined, 100)}>
        <div className="coloredit__row">
          <select className="select select--sm coloredit__select" aria-label="Look della foto" value={currentLook?.id ?? ""} disabled={busy !== null}
            onChange={(event) => actions.look(asset.id, allLooks.find((look) => look.id === event.target.value), lookAmount)}
            title="Il look si applica per primo: gli altri pannelli lo ritoccano">
            <option value="">Nessun look</option>
            {allLooks.map((look) => <option key={look.id} value={look.id}>{look.name}{library.looks.some((candidate) => candidate.id === look.id) ? "" : " (da questo album)"}</option>)}
          </select>
          <button type="button" className="btn btn--sm" disabled={busy !== null} onClick={() => fileInput.current?.click()}
            title="Carica un file .cube: per esempio il tuo preset di Camera Raw convertito in LUT 3D. Resta fra i tuoi look per tutti gli album.">
            <Icon name="plus" size={14} /> Carica .cube…
          </button>
          <input ref={fileInput} type="file" accept=".cube" hidden onChange={(event) => { void loadCube(event.target.files?.[0]); event.target.value = ""; }} />
        </div>
        {currentLook ? (
          <>
            <Slider label="Intensità" value={lookAmount} min={0} max={100} step={1} reset={100} hint="Quanto del look si mescola alla foto: 0 = foto com'è, 100 = look pieno." format={(value) => `${value}%`}
              onChange={(value) => actions.look(asset.id, currentLook, value)} />
            {inLibrary ? (
              <div className="coloredit__row">
                <button type="button" className="btn btn--sm btn--ghost" disabled={busy !== null} onClick={() => { library.forget(currentLook.id); setNote(`«${currentLook.name}» tolto dai tuoi look. Le foto che lo usano lo conservano.`); }}
                  title="Toglie il look dall'elenco dei tuoi look; le foto degli album che lo usano lo conservano">
                  Togli dai miei look
                </button>
              </div>
            ) : null}
          </>
        ) : allLooks.length === 0 ? <p className="small muted">Carica un file .cube per avere qui i tuoi look, con l'intensità regolabile.</p> : null}
      </Panel>

      <Panel title="Base" active={baseActive} onReset={() => { actions.adjust(asset.id, undefined); setTone((current) => ({ ...current, highlights: 0, shadows: 0, whites: 0, blacks: 0, vibrance: 0, mono: undefined })); }}>
        <div className="choice-row coloredit__tabs" role="radiogroup" aria-label="Trattamento">
          <button type="button" role="radio" aria-checked={!mono} className={`choice choice--text${!mono ? " is-active" : ""}`} onClick={() => setTone((current) => ({ ...current, mono: undefined }))}>Colore</button>
          <button type="button" role="radio" aria-checked={Boolean(mono)} className={`choice choice--text${mono ? " is-active" : ""}`} onClick={() => setTone((current) => ({ ...current, mono: current.mono ?? {} }))}
            title="Bianco e nero di questa foto: nel Mixer decidi quanto è chiaro ogni colore, con il Color grading puoi virarla">Bianco e nero</button>
        </div>
        <div className="coloredit__row coloredit__wb">
          <span className="small muted">Bilanciamento del bianco</span>
          <button type="button" className={`btn btn--sm${picking ? " is-active" : ""}`} aria-pressed={picking} onClick={onPick}
            title="Contagocce (W): clicca sulla foto un punto che dovrebbe essere grigio o bianco, Temperatura e Tinta si regolano da sole">
            <Icon name="eyedropper" size={14} /> {picking ? "Clicca sulla foto…" : "Contagocce"}
          </button>
        </div>
        {WHITE_BALANCE.map(renderBase)}
        <p className="coloredit__sub small muted">Tono</p>
        {TONE_KEYS.map(renderBase)}
        <p className="coloredit__sub small muted">Presenza</p>
        {PRESENCE_KEYS.map(renderBase)}
      </Panel>

      <Panel title="Curva" open={curveActive} active={curveActive} onReset={() => setTone((current) => ({ ...current, curve: undefined }))}>
        <CurveEditor curves={tone?.curve} onChange={(channel, points) => setTone((current) => ({ ...current, curve: { ...current.curve, [channel]: points } }))} />
      </Panel>

      <Panel title="Color grading" open={gradeActive} active={gradeActive} onReset={() => setTone((current) => ({ ...current, grading: undefined }))}>
        <div className="choice-row coloredit__tabs" role="tablist" aria-label="Intervallo tonale">
          {TONE_RANGES.map((candidate) => (
            <button key={candidate} type="button" role="tab" aria-selected={range === candidate} className={`choice choice--text${range === candidate ? " is-active" : ""}`} onClick={() => setRange(candidate)}>
              {TONE_RANGE_LABELS[candidate]}{tone?.grading?.[candidate] ? <span className="coloredit__dot" aria-label="(modificato)" /> : null}
            </button>
          ))}
        </div>
        <Slider label="Tonalità" value={grade?.hue ?? 0} min={0} max={359} step={1} hint="Il colore da dare a questa parte della foto." track={HUE_TRACK} format={(value) => `${value}°`}
          onChange={(value) => setTone((current) => ({ ...current, grading: { ...current.grading, [range]: { hue: value, saturation: current.grading?.[range]?.saturation || 25 } } }))} />
        <Slider label="Saturazione" value={grade?.saturation ?? 0} min={0} max={TONE_LIMIT} step={1} hint="Quanto colore: 0 = nessun effetto." format={(value) => String(value)}
          onChange={(value) => setTone((current) => ({ ...current, grading: { ...current.grading, [range]: { hue: current.grading?.[range]?.hue ?? 0, saturation: value } } }))} />
        <p className="small muted">La luminosità della foto non cambia: si colora solo {range === "shadows" ? "il buio" : range === "highlights" ? "il chiaro" : "la parte di mezzo"}.</p>
      </Panel>

      {mono ? (
        <Panel title="Mixer bianco e nero" open active={mixerActive} onReset={() => setTone((current) => ({ ...current, mono: {} }))}>
          {COLOR_BANDS.map((candidate) => (
            <Slider key={candidate} label={COLOR_BAND_LABELS[candidate].label} value={mono.mix?.[candidate] ?? 0} min={-TONE_LIMIT} max={TONE_LIMIT} track={`linear-gradient(90deg, #1b1b1b, ${COLOR_BAND_LABELS[candidate].swatch} 50%, #f2f2f2)`}
              hint={`Quanto diventano chiari nel bianco e nero i ${COLOR_BAND_LABELS[candidate].label.toLowerCase()}: a sinistra più scuri, a destra più chiari.`}
              onChange={(value) => setTone((current) => ({ ...current, mono: { mix: { ...current.mono?.mix, [candidate]: value } } }))} />
          ))}
          <p className="small muted">Per un cielo drammatico abbassa Blu e Acqua; per la pelle più luminosa alza Arancioni e Rossi.</p>
        </Panel>
      ) : (
      <Panel title="Mixer colori" open={mixerActive} active={mixerActive} onReset={() => setTone((current) => ({ ...current, mixer: undefined }))}>
        <div className="coloredit__bands" role="tablist" aria-label="Colore da regolare">
          {COLOR_BANDS.map((candidate) => (
            <button key={candidate} type="button" role="tab" aria-selected={band === candidate} aria-label={COLOR_BAND_LABELS[candidate].label} title={COLOR_BAND_LABELS[candidate].label}
              className={`coloredit__band${band === candidate ? " is-active" : ""}${tone?.mixer?.[candidate] ? " is-set" : ""}`} style={{ background: COLOR_BAND_LABELS[candidate].swatch }} onClick={() => setBand(candidate)} />
          ))}
        </div>
        <p className="small coloredit__bandname">{COLOR_BAND_LABELS[band].label}</p>
        {MIX_KEYS.map((entry) => (
          <Slider key={entry.key} label={entry.label} value={mix?.[entry.key] ?? 0} min={-TONE_LIMIT} max={TONE_LIMIT} hint={`${entry.label} dei ${COLOR_BAND_LABELS[band].label.toLowerCase()}: a sinistra ${entry.low}, a destra ${entry.high}.`}
            onChange={(value) => setTone((current) => ({ ...current, mixer: { ...current.mixer, [band]: { ...current.mixer?.[band], [entry.key]: value } } }))} />
        ))}
      </Panel>
      )}

      <Panel title="Copia e applica">
        <p className="coloredit__sub small muted">Cosa</p>
        <div className="coloredit__parts" role="group" aria-label="Parti del colore da copiare">
          {COLOR_PARTS.map((part) => (
            <label key={part} className="coloredit__check">
              <input type="checkbox" checked={parts.includes(part)} onChange={(event) => onPartsChange(COLOR_PARTS.filter((candidate) => (candidate === part ? event.target.checked : parts.includes(candidate))))} /> {COLOR_PART_LABELS[part]}
            </label>
          ))}
        </div>
        <div className="coloredit__row">
          <button type="button" className="btn btn--sm" disabled={!parts.length} onClick={() => setNote(actions.copyClip(asset.id, parts))} title="Copia impostazioni (Ctrl/⌘+Maiusc+C): mette da parte le parti scelte del colore di questa foto">
            <Icon name="copy" size={14} /> Copia impostazioni
          </button>
          <button type="button" className="btn btn--sm" disabled={!clipboard} onClick={() => setNote(actions.pasteClip([asset.id]))}
            title={clipboard ? `Incolla (Ctrl/⌘+Maiusc+V): ${clipboard.parts.map((part) => COLOR_PART_LABELS[part]).join(", ")} da ${clipboard.from}` : "Prima copia le impostazioni da una foto"}>
            Incolla
          </button>
        </div>
        {clipboard ? <p className="small muted">Copiato da {clipboard.from}: {clipboard.parts.map((part) => COLOR_PART_LABELS[part]).join(", ")}.</p> : null}
        <p className="coloredit__sub small muted">Applica {partsLabel ? `(${partsLabel.toLowerCase()})` : ""} a</p>
        <div className="coloredit__row coloredit__scopes">
          {pages === 2 ? (
            <>
              <button type="button" className="btn btn--sm" disabled={photosInSpread < 2 || !parts.length} onClick={() => apply({ kind: "page", index: 0 })} title="Le parti scelte del colore di questa foto sulle foto della pagina sinistra">Pagina sinistra</button>
              <button type="button" className="btn btn--sm" disabled={photosInSpread < 2 || !parts.length} onClick={() => apply({ kind: "page", index: 1 })} title="Le parti scelte del colore di questa foto sulle foto della pagina destra">Pagina destra</button>
            </>
          ) : null}
          <button type="button" className="btn btn--sm" disabled={photosInSpread < 2 || !parts.length} onClick={() => apply({ kind: "spread" })} title="Le parti scelte del colore di questa foto su tutte le foto dello spread"><Icon name="wand" size={14} /> Tutto lo spread</button>
          <button type="button" className="btn btn--sm" disabled={!scopes.chapter || scopes.chapter.count < 1 || !parts.length} onClick={() => apply({ kind: "chapter" })}
            title={scopes.chapter ? `Le parti scelte su tutte le foto del capitolo «${scopes.chapter.name}» che sono nell'album (${scopes.chapter.count})` : "Questa foto non è in un capitolo"}>
            Tutto il capitolo{scopes.chapter ? ` (${scopes.chapter.count})` : ""}
          </button>
          <button type="button" className="btn btn--sm" disabled={scopes.album < 1 || !parts.length} onClick={() => apply({ kind: "album" })} title={`Le parti scelte su tutte le foto dell'album (${scopes.album})`}>Tutto l'album ({scopes.album})</button>
          {scopes.selection > 0 ? (
            <button type="button" className="btn btn--sm" disabled={!parts.length} onClick={() => apply({ kind: "selection" })} title={`Le parti scelte sulle foto selezionate nella libreria (${scopes.selection})`}>Foto selezionate ({scopes.selection})</button>
          ) : null}
        </div>
        {!parts.length ? <p className="small muted">Scegli almeno una parte da copiare.</p> : null}
      </Panel>

      <Panel title="Abbina ai colori dello spread" open={false}>
        <div className="coloredit__row">
          <button type="button" className="btn btn--sm" disabled={photosInSpread < 2 || busy !== null} onClick={() => void run("others", () => actions.match(asset.id, "others"))}
            title="Cerca i cursori che avvicinano questa foto all'aspetto delle altre foto dello spread (luminosità, contrasto, dominante e colori). Resta una correzione normale: puoi ritoccarla.">
            <Icon name="wand" size={14} /> {busy === "others" ? "Calcolo…" : "Adatta questa foto"}
          </button>
          <button type="button" className="btn btn--sm" disabled={photosInSpread < 2 || busy !== null} onClick={() => void run("spread", () => actions.match(asset.id, "spread"))}
            title="Avvicina tutte le foto dello spread al loro aspetto medio. Sostituisce i cursori Base già regolati su queste foto.">
            <Icon name="wand" size={14} /> {busy === "spread" ? "Calcolo…" : "Uniforma lo spread"}
          </button>
        </div>
        {photosInSpread < 2 ? <p className="small muted">Servono almeno due foto nello spread.</p> : null}
      </Panel>

      <Panel title="File originale" open={false}>
        {!writable ? (
          <p className="small muted">Look, Luci, Ombre, Color grading e Mixer restano nell'album e nell'esportazione: «Salva sul file» per ora scrive solo temperatura, tinta, luminosità, contrasto e saturazione, quindi è spento finché ci sono.</p>
        ) : !canWriteFile ? (
          <p className="small muted">Le correzioni si vedono nell'album e nell'esportazione. Per scriverle sul file serve l'app desktop e una foto JPG.</p>
        ) : confirming ? (
          <div className="coloredit__confirm" role="alertdialog" aria-label="Conferma: sovrascrivi la foto">
            <p className="small"><strong>Sovrascrivere {asset.fileName}?</strong> Le correzioni vengono scritte nel file sul disco e valgono anche fuori da Album Flow (gallerie online, stampa). Una copia dell'originale resta al sicuro nel programma e si può ripristinare da qui.</p>
            <div className="coloredit__row">
              <button type="button" className="btn btn--sm btn--primary" disabled={busy !== null} onClick={() => void save()}>{busy === "save" ? "Scrivo…" : "Sì, sovrascrivi il file"}</button>
              <button type="button" className="btn btn--sm" disabled={busy !== null} onClick={() => setConfirming(false)}>Annulla</button>
            </div>
          </div>
        ) : (
          <div className="coloredit__row">
            <button type="button" className="btn btn--sm" disabled={neutral || busy !== null} onClick={() => setConfirming(true)} title={neutral ? "Prima fai una correzione" : "Scrive le correzioni nel file JPG, dopo la tua conferma"}>
              <Icon name="check" size={14} /> Salva sul file…
            </button>
            {backup ? <button type="button" className="btn btn--sm" disabled={busy !== null} onClick={() => void restore()} title="Rimette il file com'era prima della prima correzione scritta da Album Flow">{busy === "restore" ? "Ripristino…" : "Ripristina l'originale"}</button> : null}
          </div>
        )}
        <p className="small muted">Per ritocchi più profondi resta «Modifica nell'editor» (Photoshop): al ritorno la foto si aggiorna da sola.</p>
      </Panel>
      {note ? <p className="small coloredit__note" role="status">{note}</p> : null}
    </div>
  );
}
