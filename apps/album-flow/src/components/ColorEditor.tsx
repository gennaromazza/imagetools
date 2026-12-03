import { useContext, useEffect, useMemo, useRef, useState } from "react";
import type { AlbumAssetV2, AlbumColorLook, PhotoColorAdjust } from "@photo-tools/shared-types";
import { ColorLooksContext } from "../hooks/useLookSrc";
import { useLookLibrary } from "../hooks/useLookLibrary";
import { ADJUST_KEYS, ADJUST_LABELS, ADJUST_LIMIT, isNeutralAdjust, withAdjustValue } from "../model/colorAdjust";
import { Icon } from "./icons";

export interface ColorEditorActions {
  /** Cambia la correzione della foto (i cursori si fondono in un solo passo annullabile). */
  adjust: (assetId: string, adjust: PhotoColorAdjust | undefined) => void;
  /** Applica (o toglie) un look da LUT alla foto, con la sua intensità (il cursore si fonde in un solo passo annullabile). */
  look: (assetId: string, look: AlbumColorLook | undefined, amount: number) => void;
  /** Lo stesso look, con la stessa intensità, a tutte le foto dello spread. Restituisce la frase da mostrare. */
  lookToSpread: (assetId: string, look: AlbumColorLook | undefined, amount: number) => string;
  /** Avvicina i colori: la foto alle altre dello spread, oppure tutto lo spread. Restituisce la frase da mostrare. */
  match: (assetId: string, scope: "others" | "spread") => Promise<string>;
  /** Scrive la correzione sul file originale (solo dopo la conferma). Restituisce l'esito. */
  save: (assetId: string) => Promise<{ ok: boolean; message: string }>;
  restore: (assetId: string) => Promise<{ ok: boolean; message: string }>;
  hasBackup: (assetId: string) => Promise<boolean>;
}

interface ColorEditorProps {
  asset: AlbumAssetV2;
  /** Quante foto diverse ci sono nello spread: con una sola non c'è nulla con cui abbinare. */
  photosInSpread: number;
  /** L'app desktop può scrivere sul file (percorso noto e JPG). */
  canWriteFile: boolean;
  actions: ColorEditorActions;
}

/**
 * «Ritocco colore»: luminosità, contrasto, saturazione, temperatura e tinta di una foto, con l'abbinamento ai colori delle altre foto
 * dello spread. Le correzioni non toccano il file: si vedono nell'album e nell'esportazione. Solo con una conferma esplicita si
 * scrivono sul JPG originale (di cui resta una copia di sicurezza, ripristinabile da qui).
 */
export function ColorEditor({ asset, photosInSpread, canWriteFile, actions }: ColorEditorProps) {
  const adjust = asset.colorAdjust;
  const neutral = isNeutralAdjust(adjust);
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

  const loadCube = async (file: File | undefined) => {
    if (!file) return;
    const result = await library.importCube(file);
    if (result.look) actions.look(asset.id, result.look, asset.colorLook?.lookId === result.look.id ? lookAmount : 100);
    setNote(result.message);
  };
  const [busy, setBusy] = useState<null | "others" | "spread" | "save" | "restore">(null);
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState("");
  const [backup, setBackup] = useState(false);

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

  return (
    <div className="coloredit" role="group" aria-label="Ritocco colore">
      <div className="coloredit__head">
        <strong>Ritocco colore</strong>
        <button type="button" className="btn btn--sm" disabled={neutral || busy !== null} onClick={() => actions.adjust(asset.id, undefined)} title="Toglie la correzione: la foto torna com'è nel file">Reimposta</button>
      </div>
      {ADJUST_KEYS.map((key) => {
        const value = adjust?.[key] ?? 0;
        const label = ADJUST_LABELS[key];
        return (
          <label key={key} className="design__field" title={`${label.label}: a sinistra ${label.low}, a destra ${label.high}. Doppio clic per azzerare.`}>
            <span>{label.label}</span>
            <input type="range" min={-ADJUST_LIMIT} max={ADJUST_LIMIT} step={0.5} value={value} aria-label={label.label}
              onChange={(event) => actions.adjust(asset.id, withAdjustValue(adjust, key, Number(event.target.value)))}
              onDoubleClick={() => actions.adjust(asset.id, withAdjustValue(adjust, key, 0))} />
            <output>{value > 0 ? `+${value}` : value}</output>
          </label>
        );
      })}

      <div className="coloredit__group">
        <span className="coloredit__title">Look (LUT 3D)</span>
        <div className="coloredit__row">
          <select className="select select--sm coloredit__select" aria-label="Look della foto" value={currentLook?.id ?? ""} disabled={busy !== null}
            onChange={(event) => actions.look(asset.id, allLooks.find((look) => look.id === event.target.value), lookAmount)}
            title="Il look si applica prima dei cursori: luminosità, contrasto e gli altri lo ritoccano">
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
            <label className="design__field" title="Quanto del look si mescola alla foto: 0 = foto com'è, 100 = look pieno. Doppio clic per tornare a 100.">
              <span>Intensità</span>
              <input type="range" min={0} max={100} step={1} value={lookAmount} aria-label="Intensità del look"
                onChange={(event) => actions.look(asset.id, currentLook, Number(event.target.value))}
                onDoubleClick={() => actions.look(asset.id, currentLook, 100)} />
              <output>{lookAmount}%</output>
            </label>
            <div className="coloredit__row">
              <button type="button" className="btn btn--sm" disabled={photosInSpread < 2 || busy !== null} onClick={() => setNote(actions.lookToSpread(asset.id, currentLook, lookAmount))}
                title="Mette questo look, con la stessa intensità, a tutte le foto dello spread">
                <Icon name="wand" size={14} /> Applica a tutto lo spread
              </button>
              {inLibrary ? (
                <button type="button" className="btn btn--sm" disabled={busy !== null} onClick={() => { library.forget(currentLook.id); setNote(`«${currentLook.name}» tolto dai tuoi look. Le foto che lo usano lo conservano.`); }}
                  title="Toglie il look dall'elenco dei tuoi look; le foto degli album che lo usano lo conservano">
                  Togli dai miei look
                </button>
              ) : null}
            </div>
          </>
        ) : allLooks.length === 0 ? <p className="small muted">Carica un file .cube per avere qui i tuoi look, con l'intensità regolabile.</p> : null}
      </div>

      <div className="coloredit__group">
        <span className="coloredit__title">Abbina ai colori dello spread</span>
        <div className="coloredit__row">
          <button type="button" className="btn btn--sm" disabled={photosInSpread < 2 || busy !== null} onClick={() => void run("others", () => actions.match(asset.id, "others"))}
            title="Cerca i cursori che avvicinano questa foto all'aspetto delle altre foto dello spread (luminosità, contrasto, dominante e colori). Resta una correzione normale: puoi ritoccarla.">
            <Icon name="wand" size={14} /> {busy === "others" ? "Calcolo…" : "Adatta questa foto"}
          </button>
          <button type="button" className="btn btn--sm" disabled={photosInSpread < 2 || busy !== null} onClick={() => void run("spread", () => actions.match(asset.id, "spread"))}
            title="Avvicina tutte le foto dello spread al loro aspetto medio. Sostituisce le correzioni già fatte su queste foto.">
            <Icon name="wand" size={14} /> {busy === "spread" ? "Calcolo…" : "Uniforma lo spread"}
          </button>
        </div>
        {photosInSpread < 2 ? <p className="small muted">Servono almeno due foto nello spread.</p> : null}
      </div>

      <div className="coloredit__group">
        <span className="coloredit__title">File originale</span>
        {asset.colorLook ? (
          <p className="small muted">Con un look la correzione resta nell'album e nell'esportazione: per ora «Salva sul file» scrive solo i cursori, quindi è disattivato finché c'è un look.</p>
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
      </div>
      {note ? <p className="small coloredit__note" role="status">{note}</p> : null}
    </div>
  );
}
