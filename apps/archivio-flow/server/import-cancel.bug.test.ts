import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";

/** Il ciclo di eventi avanza finché la condizione non è vera (o scade il tempo). */
async function waitFor(condition: () => boolean | Promise<boolean>, timeoutMs = 20_000): Promise<void> {
  const startedAt = Date.now();
  while (!(await condition())) {
    if (Date.now() - startedAt > timeoutMs) throw new Error("Condizione non raggiunta in tempo");
    await new Promise((resolve) => setImmediate(resolve));
  }
}

test("import annullato: un nuovo lavoro non resta mai «fantasma» (cartella senza lavoro registrato)", async () => {
  const root = await mkdtemp(join(tmpdir(), "archivio-cancel-"));
  const sdPath = join(root, "sd");
  const archiveRoot = join(root, "archive");
  await mkdir(join(sdPath, "DCIM"), { recursive: true });
  await mkdir(archiveRoot);
  process.env.ARCHIVIO_FLOW_DATA_DIR = join(root, "data");
  process.env.ARCHIVIO_FLOW_SKIP_LEGACY_MIGRATION = "1";
  const archivio = await import("./index.js");
  try {
    archivio.saveSettings({ archiveRoot, defaultDestinazione: archiveRoot, defaultAutore: "Gennaro", cartellePredefinite: [], categoryMappings: [], archiveHierarchy: { yearLevel: null, categoryLevel: null, jobLevel: 1 } });
    const files: string[] = [];
    const payload = Buffer.alloc(64 * 1024, 7);
    for (let index = 0; index < 400; index += 1) {
      const file = join(sdPath, "DCIM", `IMG_${String(index).padStart(4, "0")}.JPG`);
      payload.writeUInt32LE(index, 0);
      await writeFile(file, payload);
      files.push(file);
    }
    const request = { sdPath, nomeLavoro: "Aurora", dataLavoro: "2026-12-20", autore: "Gennaro", destinazione: archiveRoot, sottoCartella: "Anteprima", rinominaFile: false, generaJpg: false };

    // 1. «Interrompi» premuto mentre l'importazione si prepara: nessuna cartella deve nascere.
    const early = archivio.importService({ ...request, selectedFilePaths: files.slice(0, 5) });
    await archivio.cancelImportService();
    await assert.rejects(early, /annullata/);
    assert.deepEqual(await readdir(archiveRoot), [], "annullando durante la preparazione non deve restare alcuna cartella");

    // 2. «Interrompi» arrivato dopo la creazione delle cartelle ma prima di copiare: le cartelle vuote si tolgono.
    const afterFolders = archivio.importService({ ...request, selectedFilePaths: files });
    await waitFor(async () => (await readdir(archiveRoot)).length > 0);
    // Durante il controllo della scheda lo schermo deve mostrare che il lavoro procede, non «0 file».
    await waitFor(async () => (await archivio.getImportProgressService()).currentPhaseLabel.startsWith("Controllo la scheda"));
    await archivio.cancelImportService();
    await assert.rejects(afterFolders, /annullata/);
    const leftovers = await readdir(archiveRoot);
    const jobsAfterEmptyCancel = await archivio.listJobsService();
    if (leftovers.length > 0) {
      // Se qualche foto era già stata copiata, il lavoro deve essere registrato e ritrovabile.
      assert.ok(jobsAfterEmptyCancel.some((job) => job.nomeLavoro === "Aurora"), "una cartella rimasta deve avere il suo lavoro nell'elenco");
    }

    // 3. Interruzione a copia avviata: le foto restano e il lavoro va cercato e ripreso come «lavoro esistente».
    const midCopy = archivio.importService({ ...request, selectedFilePaths: files });
    await waitFor(async () => (await archivio.getImportProgressService()).copiedFiles >= 3);
    await archivio.cancelImportService();
    await assert.rejects(midCopy, /annullata/);
    const [folderName] = await readdir(archiveRoot);
    assert.ok(folderName, "le foto copiate prima dell'interruzione restano in archivio");
    const jobs = await archivio.listJobsService();
    const aurora = jobs.find((job) => job.nomeLavoro === "Aurora");
    assert.ok(aurora, "il lavoro interrotto deve comparire nell'elenco dei lavori esistenti");
    assert.equal(aurora.percorsoCartella, join(archiveRoot, folderName));
    assert.equal(jobs.filter((job) => job.percorsoCartella === aurora.percorsoCartella).length, 1, "nessun doppione dello stesso lavoro");

    // La ripresa sullo stesso lavoro completa la copia senza duplicare le foto già copiate.
    const resumed = await archivio.importService({ ...request, existingJobId: aurora.id, selectedFilePaths: files });
    assert.equal(resumed.job.id, aurora.id);
    assert.equal(resumed.incomplete, false);
    const copied = (await readdir(join(archiveRoot, folderName, "FOTO_SD", "Gennaro", "Anteprima"))).filter((name) => name.endsWith(".JPG"));
    assert.equal(copied.length, files.length);
    assert.equal((await archivio.listJobsService()).filter((job) => job.percorsoCartella === aurora.percorsoCartella).length, 1);
  } finally {
    // Il modulo server resta aperto per il test successivo: si chiude in after().
  }
});

test.after(async () => {
  const archivio = await import("./index.js");
  archivio.closeStudioFlowStore();
});

test("nuovo lavoro su una cartella rimasta vuota da un tentativo precedente: si riusa invece di bloccare con «Cartella già esistente»", async () => {
  const root = await mkdtemp(join(tmpdir(), "archivio-leftover-"));
  const sdPath = join(root, "sd");
  const archiveRoot = join(root, "archive");
  await mkdir(sdPath);
  await mkdir(archiveRoot);
  // Stesso modulo (e stessa banca dati) del test precedente: cambia solo la radice archivio.
  const archivio = await import("./index.js");
  {
    archivio.saveSettings({ archiveRoot, defaultDestinazione: archiveRoot, defaultAutore: "Gennaro", cartellePredefinite: [], categoryMappings: [], archiveHierarchy: { yearLevel: null, categoryLevel: null, jobLevel: 1 } });
    await writeFile(join(sdPath, "a.jpg"), "a");
    const request = { sdPath, nomeLavoro: "Luca", dataLavoro: "2026-12-21", autore: "Gennaro", destinazione: archiveRoot, sottoCartella: "", rinominaFile: false, generaJpg: false };
    const first = await archivio.importService(request);
    const folder = first.job.percorsoCartella;
    // Simula il residuo di un vecchio tentativo: solo cartelle vuote, nessun lavoro registrato con quel percorso.
    await archivio.deleteJobService(first.job.id);
    const { rm } = await import("node:fs/promises");
    await rm(folder, { recursive: true, force: true });
    await mkdir(join(folder, "FOTO_SD", "Gennaro"), { recursive: true });
    await mkdir(join(folder, "BASSA_QUALITA"), { recursive: true });

    const retried = await archivio.importService(request);
    assert.equal(retried.copiedFiles, 1);
    assert.equal(retried.job.percorsoCartella, folder);
    assert.equal((await archivio.listJobsService()).filter((job) => job.percorsoCartella === folder).length, 1);

    // Una cartella che contiene già file resta protetta.
    await assert.rejects(archivio.importService(request), /già esistente|esiste già/);
    assert.ok(existsSync(join(folder, "FOTO_SD", "Gennaro", "a.jpg")));
  }
});
