import { useEffect, useState } from "react";
import type { DesktopAgentClientSetup, DesktopAgentStatus } from "@photo-tools/desktop-contracts";
import { getDesktop } from "../desktop/api";
import { agentStyleNotes, saveAgentEnabledSetting, saveAgentStyleNotes } from "../agent/useAgentBridge";
import { Modal, Segmented, Switch } from "./ui";

type Client = "claude-desktop" | "claude-code" | "other";

const EXAMPLES = [
  "Apri il lavoro «Rossi Bianchi» e impagina tutto l'album nel mio stile.",
  "Crea il lavoro «18 Giusy», importa la cartella E:\\2026\\FESTE\\GIUSY\\SELEZIONE e impaginalo.",
  "Rifai lo spread 7: metti l'ingresso in sala con i primi balli.",
  "Controlla l'album e dimmi cosa non va prima della stampa.",
];

/** Stato del connettore letto dal processo principale, aggiornato ogni 2 s mentre serve. */
export function useAgentStatus(active: boolean): DesktopAgentStatus | null {
  const [status, setStatus] = useState<DesktopAgentStatus | null>(null);
  useEffect(() => {
    const api = getDesktop();
    if (!active || !api?.getAgentStatus) return undefined;
    let alive = true;
    const read = () => { void api.getAgentStatus!().then((next) => { if (alive) setStatus(next); }).catch(() => undefined); };
    read();
    const timer = window.setInterval(read, 2000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [active]);
  return status;
}

/** Il connettore esiste solo nell'app desktop. */
export const agentAvailable = (): boolean => Boolean(getDesktop()?.setAgentEnabled);

function CopyBlock({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => { void navigator.clipboard?.writeText(text).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1800); }).catch(() => undefined); };
  return (
    <div className="agent-connect__copy">
      <pre className="agent-connect__code">{text}</pre>
      <button type="button" className="btn btn--sm" onClick={copy}>{copied ? "Copiato" : "Copia"}</button>
    </div>
  );
}

export function AgentConnectDialog({ onClose }: { onClose: () => void }) {
  const api = getDesktop();
  const status = useAgentStatus(true);
  const [setup, setSetup] = useState<DesktopAgentClientSetup | null>(null);
  const [client, setClient] = useState<Client>("claude-desktop");
  const [message, setMessage] = useState<string | null>(null);
  const [notes, setNotes] = useState(() => agentStyleNotes());
  const enabled = status?.enabled ?? false;

  useEffect(() => { void api?.getAgentClientSetup?.().then(setSetup).catch(() => undefined); }, [api]);

  const toggle = async (on: boolean) => {
    saveAgentEnabledSetting(on);
    await api?.setAgentEnabled?.(on).catch(() => undefined);
    setMessage(on ? "Connettore acceso: ora collega la tua AI." : "Connettore spento: l'AI non può più modificare gli album.");
  };

  const configureClaudeDesktop = async () => {
    const result: { ok: boolean; message: string; backupPath?: string } | undefined = await api?.configureClaudeDesktop?.().catch((error: unknown) => ({ ok: false, message: error instanceof Error ? error.message : "Configurazione non riuscita." }));
    if (result) setMessage(result.ok ? `${result.message}${result.backupPath ? " (copia della configurazione di prima salvata)" : ""}` : result.message);
  };

  const state = !enabled ? "Spento" : status?.clientConnected ? "AI collegata" : "In attesa dell'AI…";

  return (
    <Modal title="Connetti la tua AI" subtitle="La tua intelligenza artificiale apre, impagina e ritocca gli album direttamente in Album Flow." onClose={onClose} wide>
      <div className="agent-connect">
        <div className="agent-connect__row">
          <Switch checked={enabled} onChange={(on) => void toggle(on)} label="Connettore AI — sperimentale" />
          <span className={`agent-dot${enabled ? (status?.clientConnected ? " agent-dot--on" : " agent-dot--wait") : ""}`} aria-hidden="true" />
          <span className="muted small">{state}{status?.lastAction ? ` · ultima azione: ${status.lastAction.replaceAll("_", " ")}` : ""}</span>
        </div>
        {message ? <p className="notice" role="status">{message}</p> : null}

        <Segmented<Client> label="Quale AI usi" value={client} onChange={setClient} options={[{ value: "claude-desktop", label: "Claude Desktop" }, { value: "claude-code", label: "Claude Code" }, { value: "other", label: "Altro client MCP" }]} />
        {client === "claude-desktop" ? (
          <div className="agent-connect__step">
            <p>Album Flow aggiunge la voce «album-flow» alla configurazione di Claude Desktop (le altre voci restano com'erano e viene salvata una copia del file). Poi chiudi del tutto Claude Desktop e riaprilo.</p>
            <button type="button" className="btn btn--primary" disabled={!setup?.claudeDesktopConfigPath} onClick={() => void configureClaudeDesktop()}>Collega Claude Desktop</button>
          </div>
        ) : null}
        {client === "claude-code" && setup ? (
          <div className="agent-connect__step">
            <p>Esegui una volta questo comando in un terminale, poi riavvia Claude Code.</p>
            <CopyBlock text={setup.claudeCodeCommand} />
          </div>
        ) : null}
        {client === "other" && setup ? (
          <div className="agent-connect__step">
            <p>Aggiungi questo server MCP (trasporto stdio) alla configurazione del tuo client.</p>
            <CopyBlock text={setup.jsonSnippet} />
          </div>
        ) : null}

        <div className="agent-connect__step">
          <h3>Prova</h3>
          <p>Scrivi alla tua AI: <em>«Album Flow, sei collegato?»</em>. Quando risponde, qui compare «AI collegata».</p>
          <ul className="agent-connect__examples">{EXAMPLES.map((example) => <li key={example}>{example}</li>)}</ul>
        </div>

        <label className="field">
          <span className="field__label">Le mie note di stile</span>
          <textarea className="agent-connect__notes" rows={5} value={notes} placeholder="Per esempio: una sola pagina di dettagli; niente foto di soli invitati; il brindisi con il sorriso più bello." onChange={(event) => { setNotes(event.target.value); saveAgentStyleNotes(event.target.value); }} />
          <span className="field__hint">L'AI le legge insieme alla guida di Album Flow prima di impaginare.</span>
        </label>

        <p className="muted small">Privacy e costi: per scegliere e impaginare, l'AI riceve provini e anteprime delle foto e le invia al suo fornitore. Ogni immagine consuma token del tuo abbonamento o del tuo credito. Le foto originali non vengono mai modificate e ogni modifica all'album si annulla con Ctrl+Z.</p>
      </div>
    </Modal>
  );
}
