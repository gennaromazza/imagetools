import { normalizePathKey } from "../model/import";

/**
 * Quali foto non esistono più sul disco. In rete una risposta lenta o un errore non vogliono dire «foto sparita»:
 * si chiede a blocchi piccoli e una foto conta come mancante solo se due controlli riusciti non la trovano.
 */

const CHUNK = 48;
const RETRY_DELAY_MS = 800;

type Stat = (paths: string[]) => Promise<ReadonlyArray<{ absolutePath: string }>>;

interface Options {
  wait?: (ms: number) => Promise<void>;
  /** Falso se il controllo non serve più (album chiuso o percorsi cambiati). */
  alive?: () => boolean;
}

const sleep = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

/** Percorsi non trovati da un giro di controlli; quelli dei blocchi finiti in errore non contano. */
async function notFound(paths: string[], stat: Stat, alive: () => boolean): Promise<Set<string> | null> {
  const absent = new Set<string>();
  for (let start = 0; start < paths.length; start += CHUNK) {
    if (!alive()) return null;
    const chunk = paths.slice(start, start + CHUNK);
    try {
      const present = new Set((await stat(chunk)).map((hit) => normalizePathKey(hit.absolutePath)));
      for (const path of chunk) if (!present.has(normalizePathKey(path))) absent.add(path);
    } catch { /* nessuna certezza su questo blocco */ }
  }
  return absent;
}

/** Id delle foto mancanti, o null se il controllo è stato interrotto. */
export async function findMissing(entries: ReadonlyArray<{ id: string; path: string }>, stat: Stat, options: Options = {}): Promise<Set<string> | null> {
  const alive = options.alive ?? (() => true);
  const first = await notFound(entries.map((entry) => entry.path), stat, alive);
  if (!first) return null;
  if (first.size === 0) return new Set();
  await (options.wait ?? sleep)(RETRY_DELAY_MS);
  if (!alive()) return null;
  const second = await notFound([...first], stat, alive);
  if (!second) return null;
  return new Set(entries.filter((entry) => second.has(entry.path)).map((entry) => entry.id));
}
