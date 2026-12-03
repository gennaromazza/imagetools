import { type ReactNode, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { AlbumAssetV2, AlbumColorLook, PhotoColorAdjust, PhotoColorBand, PhotoColorTone, PhotoToneRange } from "@photo-tools/shared-types";
import { ColorLooksContext } from "../hooks/useLookSrc";
import { useLookLibrary } from "../hooks/useLookLibrary";
import { ADJUST_LABELS, ADJUST_LIMIT, isNeutralAdjust, withAdjustValue, type AdjustKey } from "../model/colorAdjust";
import { COLOR_BANDS, COLOR_BAND_LABELS, isNeutralTone, sanitizeTone, TONE_LIMIT, TONE_RANGE_LABELS, TONE_RANGES } from "../model/colorTone";
import { Icon } from "./icons";

/** Dove copiare la correzione della foto: una pagina dello spread (per indice) o tutto lo spread. */
export type ColorCopyScope = { kind: "spread" } | { kind: "page"; index: number };

export interface ColorEditorActions {
  /** Cambia i cursori lineari della foto (si fondono in un solo passo annullabile). */
  adjust: (assetId: string, adjust: PhotoColorAdjust | undefined) => void;
  /** Cambia Luci/Ombre, Color grading e Mixer della foto (si fondono in un solo passo annullabile). */
  tone: (assetId: string, tone: PhotoColorTone | undefined) => void;
  /** Applica (o toglie) un look da LUT alla foto, con la sua intensità (il cursore si fonde in un solo passo annullabile). */
  look: (assetId: string, look: AlbumColorLook | undefined, amount: number) => void;
  /** Copia il colore della foto su una pagina o tutto lo spread: il look sempre, con `everything` anche le regolazioni. Restituisce la frase da mostrare. */
  copyTo: (assetId: string, scope: ColorCopyScope, everything: boolean) => string;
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
}

/** I cursori del pannello Base, nell'ordine di Lightroom: bilanciamento del bianco, poi tono, poi presenza. */
type BaseKey = { kind: "adjust"; key: AdjustKey } | { kind: "tone"; key: "highlights" | "shadows"; label: string; low: string; high: string };
const BASE_KEYS: BaseKey[] = [
  { kind: "adjust", key: "temperature" },
  { kind: "adjust", key: "tint" },
  { kind: "adjust", key: "brightness" },
  { kind: "adjust", key: "contrast" },
  { kind: "tone", key: "highlights", label: "Luci", low: "luci recuperate", high: "luci più chiare" },
  { kind: "tone", key: "shadows", label: "Ombre", low: "ombre più chiuse", high: "ombre aperte" },
  { kind: "adjust", key: "saturation" },
];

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
export function ColorEditor({ asset, photosInSpread, pages, canWriteFile, actions }: ColorEditorProps) {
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
  const [everything, setEverything] = useState(false);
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
  const mixerActive = Boolean(tone?.mixer);
  const baseActive = !neutral || Boolean(tone?.highlights || tone?.shadows);
  const writable = !asset.colorLook && toneNeutral;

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

      <Panel title="Base" active={baseActive} onReset={() => { actions.adjust(asset.id, undefined); setTone((current) => ({ ...current, highlights: 0, shadows: 0 })); }}>
        {BASE_KEYS.map((entry) => {
          if (entry.kind === "adjust") {
            const label = ADJUST_LABELS[entry.key];
            return <Slider key={entry.key} label={label.label} value={adjust?.[entry.key] ?? 0} min={-ADJUST_LIMIT} max={ADJUST_LIMIT} hint={`${label.label}: a sinistra ${label.low}, a destra ${label.high}.`}
              onChange={(value) => actions.adjust(asset.id, withAdjustValue(adjust, entry.key, value))} />;
          }
          return <Slider key={entry.key} label={entry.label} value={tone?.[entry.key] ?? 0} min={-TONE_LIMIT} max={TONE_LIMIT} hint={`${entry.label}: a sinistra ${entry.low}, a destra ${entry.high}.`}
            onChange={(value) => setTone((current) => ({ ...current, [entry.key]: value }))} />;
        })}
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

      <Panel title="Applica a">
        <div className="coloredit__row">
          {pages === 2 ? (
            <>
              <button type="button" className="btn btn--sm" disabled={photosInSpread < 2} onClick={() => setNote(actions.copyTo(asset.id, { kind: "page", index: 0 }, everything))} title="Copia il colore di questa foto sulle foto della pagina sinistra">Pagina sinistra</button>
              <button type="button" className="btn btn--sm" disabled={photosInSpread < 2} onClick={() => setNote(actions.copyTo(asset.id, { kind: "page", index: 1 }, everything))} title="Copia il colore di questa foto sulle foto della pagina destra">Pagina destra</button>
            </>
          ) : null}
          <button type="button" className="btn btn--sm" disabled={photosInSpread < 2} onClick={() => setNote(actions.copyTo(asset.id, { kind: "spread" }, everything))} title="Copia il colore di questa foto su tutte le foto dello spread"><Icon name="wand" size={14} /> Tutto lo spread</button>
        </div>
        <label className="coloredit__check" title="Spento: si copia solo il look con la sua intensità (ogni foto tiene la sua esposizione). Acceso: anche Base, Color grading e Mixer.">
          <input type="checkbox" checked={everything} onChange={(event) => setEverything(event.target.checked)} /> anche le regolazioni (Base, Color grading, Mixer)
        </label>
        {photosInSpread < 2 ? <p className="small muted">Nello spread c'è solo questa foto.</p> : null}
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
