import { useRef, useState } from "react";
import { ensurePersonalStyle, exportStyleText, importStyleText, loadStyles, makeDefaultStyle, removeStyle, saveStyles, withRuleAdded, withRuleRemoved } from "../style/store";
import type { AlbumStyle, RuleSource } from "../style/types";

const SOURCE_LABEL: Record<RuleSource, string> = { told: "detta da te", measured: "dai tuoi album", learned: "dalle tue correzioni", base: "di base" };

/** «Il tuo stile» nella finestra Connetti AI: lo Stile che l'AI legge a ogni sessione, con le regole dette dal fotografo. */
export function StylePanel() {
  const [styles, setStyles] = useState<AlbumStyle[]>(() => ensurePersonalStyle(loadStyles()));
  const [selectedId, setSelectedId] = useState(() => styles[0].id);
  const [draft, setDraft] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const selected = styles.find((style) => style.id === selectedId) ?? styles[0];

  const commit = (next: AlbumStyle[], note?: string) => {
    setStyles(next);
    setMessage(saveStyles(next) ? note ?? null : "Non riesco a salvare lo Stile su questo computer.");
  };
  const update = (style: AlbumStyle) => commit(styles.map((entry) => (entry.id === style.id ? style : entry)));

  const addRule = () => {
    const next = withRuleAdded(selected, draft);
    if (next !== selected) update(next);
    setDraft("");
  };

  const importFile = async (file: File) => {
    const result = importStyleText(await file.text(), styles);
    if ("error" in result) { setMessage(result.error); return; }
    setSelectedId(result.style.id);
    commit(result.list, `Stile «${result.style.name}» importato${result.warnings.length ? ` (${result.warnings.length} valori corretti)` : ""}.`);
  };

  const exportFile = () => {
    const url = URL.createObjectURL(new Blob([exportStyleText(selected)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${selected.name.replace(/[\\/:*?"<>|]+/g, "-")}.filex-stile.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const isDefault = styles[0].id === selected.id;

  return (
    <div className="agent-connect__step style-panel">
      <h3>Il tuo stile</h3>
      <p className="muted small">L'AI legge il tuo stile a ogni sessione. Puoi anche dirle: «ricorda che…».</p>
      <div className="agent-connect__row">
        <select className="select select--sm" value={selected.id} onChange={(event) => setSelectedId(event.target.value)} aria-label="Stile">
          {styles.map((style, index) => <option key={style.id} value={style.id}>{style.name}{index === 0 ? " — predefinito" : ""}</option>)}
        </select>
        {!isDefault ? <button type="button" className="btn btn--sm" onClick={() => commit(makeDefaultStyle(styles, selected.id), `«${selected.name}» è lo Stile predefinito.`)}>Usa come predefinito</button> : null}
        <button type="button" className="btn btn--sm" onClick={() => fileInput.current?.click()}>Importa…</button>
        <button type="button" className="btn btn--sm" onClick={exportFile}>Esporta…</button>
        {styles.length > 1 && !isDefault ? <button type="button" className="btn btn--sm" onClick={() => { setSelectedId(styles[0].id); commit(removeStyle(styles, selected.id), `Stile «${selected.name}» tolto.`); }}>Togli</button> : null}
        <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void importFile(file); }} />
      </div>
      {message ? <p className="notice" role="status">{message}</p> : null}
      <ul className="style-panel__rules" aria-label="Regole dello Stile">
        {selected.rules.map((rule) => (
          <li key={rule.id}>
            <span>{rule.text}</span>
            <span className="muted small">{SOURCE_LABEL[rule.source]}</span>
            <button type="button" className="btn btn--sm btn--ghost" onClick={() => update(withRuleRemoved(selected, rule.id))} aria-label={`Togli la regola: ${rule.text}`}>Togli</button>
          </li>
        ))}
        {selected.rules.length === 0 ? <li className="muted small">Nessuna regola: aggiungine una qui sotto o dilla all'AI.</li> : null}
      </ul>
      <form className="agent-connect__row" onSubmit={(event) => { event.preventDefault(); addRule(); }}>
        <input className="input style-panel__input" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Per esempio: una sola pagina di dettagli della sala." aria-label="Nuova regola" />
        <button type="submit" className="btn btn--sm btn--primary" disabled={!draft.trim()}>Aggiungi</button>
      </form>
    </div>
  );
}
