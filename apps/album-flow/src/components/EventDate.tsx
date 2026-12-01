import { useMemo, useState } from "react";
import type { AlbumAssetV2 } from "@photo-tools/shared-types";
import { useAssetSrc } from "../hooks/useAssetSrc";
import { useNewFeature } from "../hooks/useNewFeature";
import { findDates, formatEventDay, type DateMismatch, type DayCandidate, type EventDateClues, type IsoDay } from "../model/eventDate";
import type { Project } from "../model/project";
import { Modal } from "./ui";

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const clock = (ms: number | null) => (ms === null ? "" : new Date(ms).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }));

/** Riquadro «Data dell'evento» in cima alla scheda Testo: data scelta, «Cambia» e le date dei testi che non tornano. */
export function EventDateBox({ project, mismatches, onOpen, onFix, onShow, onIgnore }: {
  project: Project;
  mismatches: readonly DateMismatch[];
  onOpen: () => void;
  onFix: (mismatch: DateMismatch) => void;
  onShow: (mismatch: DateMismatch) => void;
  onIgnore: (mismatch: DateMismatch) => void;
}) {
  const datedTexts = useMemo(() => !project.eventDate && project.spreads.some((spread) => (spread.overlays ?? []).some((overlay) => overlay.kind === "text" && findDates(overlay.text).length > 0)), [project.eventDate, project.spreads]);
  const feature = useNewFeature("data-evento");
  return (
    <div className="design__section event-date" aria-label="Data dell'evento" onClick={feature.markSeen}>
      <h4>Data dell'evento{feature.isNew ? <span className="design__new"> · novità</span> : null}</h4>
      <div className="event-date__row">
        {project.eventDate
          ? <strong className="event-date__day">{capitalize(formatEventDay(project.eventDate))}</strong>
          : <span className="small muted">Da scegliere fra i giorni delle foto: poi i template con data la scrivono da soli.</span>}
        <button type="button" className="btn btn--sm" onClick={onOpen}>{project.eventDate ? "Cambia" : "Scegli la data"}</button>
      </div>
      {datedTexts ? <p className="small event-date__hint">Nei testi dell'album ci sono date: scegli la data dell'evento per controllarle.</p> : null}
      {mismatches.length > 0 ? (
        <ul className="event-date__issues" aria-label="Date da controllare">
          {mismatches.map((mismatch) => (
            <li key={mismatch.key} className="event-date__issue">
              <span className="small">Spread {mismatch.spreadIndex + 1}: «{mismatch.raw}» invece di «{mismatch.replacement}»</span>
              <span className="event-date__actions">
                <button type="button" className="btn btn--sm btn--primary" onClick={() => onFix(mismatch)} title={`Scrive «${mismatch.replacement}» al posto di «${mismatch.raw}»`}>Correggi</button>
                <button type="button" className="btn btn--sm" onClick={() => onShow(mismatch)}>Mostra</button>
                <button type="button" className="btn btn--sm btn--ghost" onClick={() => onIgnore(mismatch)} title="La data è voluta: l'avviso non torna più">Va bene così</button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function SampleThumb({ asset }: { asset: AlbumAssetV2 | undefined }) {
  const src = useAssetSrc(asset, 160);
  return <span className="event-date__thumb">{src ? <img src={src} alt="" draggable={false} /> : null}</span>;
}

function describe(candidate: DayCandidate): string {
  const parts: string[] = [];
  if (candidate.photos > 0) parts.push(`${candidate.photos} foto · ${clock(candidate.firstMs)}–${clock(candidate.lastMs)}`);
  else parts.push("nessuna foto, solo il nome della cartella");
  if (candidate.fromFolder && candidate.photos > 0) parts.push("come la cartella");
  if (candidate.fromFiles) parts.push("dalle date dei file (indizio debole)");
  if (candidate.clockShift) parts.push(`orologio della ${candidate.clockShift.camera} ${candidate.clockShift.days < 0 ? "indietro" : "avanti"} di un giorno?`);
  return parts.join(" · ");
}

/** «Quale giorno è l'evento?»: i giorni trovati nelle foto e nella cartella, con qualche foto d'esempio; la scelta è del fotografo. */
export function EventDateDialog({ project, clues, inserting, onChoose, onClose }: {
  project: Project;
  clues: EventDateClues;
  /** Il dialogo si è aperto inserendo un template con data. */
  inserting: boolean;
  onChoose: (day: IsoDay) => void;
  onClose: () => void;
}) {
  const assets = useMemo(() => new Map(project.assets.map((asset) => [asset.id, asset])), [project.assets]);
  const initial = project.eventDate ?? clues.suggested;
  const [choice, setChoice] = useState<IsoDay | "other" | null>(initial && clues.candidates.some((candidate) => candidate.day === initial) ? initial : initial ? "other" : clues.candidates[0]?.day ?? "other");
  const [other, setOther] = useState<string>(initial ?? "");
  const day = choice === "other" ? (/^\d{4}-\d{2}-\d{2}$/.test(other) && Number(other.slice(0, 4)) >= 1900 && Number(other.slice(0, 4)) <= 2100 ? other : null) : choice;
  return (
    <Modal
      title="Quale giorno è l'evento?"
      wide
      subtitle={clues.candidates.length > 1 ? "Le foto hanno più date (un'anteprima, la prova trucco, un orologio sbagliato): scegli quella da scrivere nell'album." : "Album Flow la scrive nei template con data e controlla le date dei testi."}
      onClose={onClose}
      footer={(
        <>
          <button type="button" className="btn" onClick={onClose}>Annulla</button>
          <button type="button" className="btn btn--primary" disabled={!day} onClick={() => day && onChoose(day)}>{inserting ? "Usa questa data e inserisci" : "Usa questa data"}</button>
        </>
      )}
    >
      <div className="event-date__choices" role="radiogroup" aria-label="Giorni trovati">
        {clues.candidates.map((candidate) => (
          <label key={candidate.day} className={`event-date__choice${choice === candidate.day ? " is-on" : ""}`}>
            <input type="radio" name="event-day" checked={choice === candidate.day} onChange={() => setChoice(candidate.day)} />
            <span className="event-date__text">
              <strong>{capitalize(formatEventDay(candidate.day))}</strong>
              <span className="small muted">{describe(candidate)}</span>
            </span>
            <span className="event-date__thumbs">{candidate.sampleAssetIds.map((id) => <SampleThumb key={id} asset={assets.get(id)} />)}</span>
          </label>
        ))}
        {clues.candidates.length === 0 ? <p className="small muted">Le foto non hanno date di scatto: scrivi tu il giorno.</p> : null}
        <label className={`event-date__choice${choice === "other" ? " is-on" : ""}`}>
          <input type="radio" name="event-day" checked={choice === "other"} onChange={() => setChoice("other")} />
          <span className="event-date__text"><strong>Un'altra data…</strong></span>
          <input type="date" className="input event-date__other" value={other} aria-label="Altra data dell'evento" onChange={(event) => { setOther(event.target.value); setChoice("other"); }} />
        </label>
      </div>
    </Modal>
  );
}
