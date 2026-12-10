import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { StudioFlowStore } from "./studioflow-store.js";

test("all'avvio i lavori creati mentre Archivio Flow era chiuso (o sfuggiti al watcher) entrano nell'elenco", async () => {
  const root = await mkdtemp(join(tmpdir(), "archivio-startup-"));
  const archiveRoot = join(root, "archive");
  const dataDir = join(root, "data");
  await mkdir(join(archiveRoot, "2026", "BATTESIMI", "2026-12-13 - Ida - 13-12-2026"), { recursive: true });
  await mkdir(dataDir);
  const hierarchy = { yearLevel: 1, categoryLevel: 2, jobLevel: 3 };

  // Stato di una sessione precedente: archivio già scansionato per intero, nessun lavoro registrato.
  const store = new StudioFlowStore(dataDir);
  store.setSettings({ archiveRoot, defaultDestinazione: join(archiveRoot, "2026", "BATTESIMI"), defaultAutore: "Gennaro", cartellePredefinite: [], categoryMappings: [], archiveHierarchy: hierarchy });
  store.setMeta("settings_json_migrated", "1");
  store.setMeta("jobs_json_migrated", "1");
  const archiveId = createHash("sha256").update(resolve(archiveRoot).toLowerCase()).digest("hex").slice(0, 24);
  store.upsertArchive(archiveId, resolve(archiveRoot), hierarchy);
  store.replaceArchiveEntries(archiveId, []);
  assert.ok(store.getArchiveStatus(archiveId).lastFullScanAt);
  store.close();

  // Cartella nata ad applicazione chiusa (es. un'importazione interrotta prima della correzione).
  await mkdir(join(archiveRoot, "2026", "BATTESIMI", "2026-12-20 - Aurora - 20-12-2026", "FOTO_SD", "Gennaro"), { recursive: true });

  process.env.ARCHIVIO_FLOW_DATA_DIR = dataDir;
  process.env.ARCHIVIO_FLOW_SKIP_LEGACY_MIGRATION = "1";
  // Senza watcher: su Windows una lettura delle cartelle può generare eventi che nasconderebbero il difetto.
  process.env.ARCHIVIO_FLOW_DISABLE_ARCHIVE_WATCHER = "1";
  const archivio = await import("./index.js");
  try {
    const startedAt = Date.now();
    let names: string[] = [];
    while (Date.now() - startedAt < 10_000) {
      names = (await archivio.listJobsService()).map((job) => job.nomeLavoro);
      if (names.includes("Aurora")) break;
      await new Promise((resolveWait) => setTimeout(resolveWait, 50));
    }
    assert.ok(names.includes("Aurora"), `il lavoro Aurora deve comparire, trovati: ${names.join(", ")}`);
    assert.ok(names.includes("Ida"));
    const jobs = await archivio.listJobsService();
    assert.equal(jobs.filter((job) => job.nomeLavoro === "Aurora").length, 1, "nessun doppione dopo più letture dell'elenco");
  } finally {
    archivio.closeStudioFlowStore();
  }
});
