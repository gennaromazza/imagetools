import { test } from "node:test";
import assert from "node:assert/strict";
import type { AlbumAssetV2 } from "@photo-tools/shared-types";
import {
  applyPathMoves, autoRelink, deriveRemaps, dominantRemap, loadPathRemaps, relinkCandidates, rememberPathRemaps, remapFromMove, remapPath, PATH_REMAPS_KEY, type PathRemap,
} from "./pathRemap";
import { makeAsset, makeProject } from "./fixtures";

const asset = (id: string, absolutePath: string): AlbumAssetV2 => {
  const base = makeAsset(0);
  const name = absolutePath.split(/[\\/]/).pop()!;
  return { ...base, id, fileName: name, path: name, absolutePath };
};

/** Disco finto: risponde solo per i file che esistono, come `statFiles`. */
const disk = (paths: string[]) => {
  const present = new Set(paths.map((path) => path.toLowerCase()));
  const calls: string[][] = [];
  const stat = async (asked: string[]) => {
    calls.push(asked);
    return asked.filter((path) => present.has(path.toLowerCase())).map((absolutePath) => ({ absolutePath, size: 1 }));
  };
  return { stat, calls };
};

const memoryStorage = () => {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); }, removeItem: (key: string) => { data.delete(key); } };
};

test("corrispondenza: cambia solo il prefisso, il resto del percorso resta uguale", () => {
  const remap: PathRemap = { from: "Z:", to: "E:" };
  assert.equal(remapPath("Z:\\2026\\Sposi\\DEFINITIVE\\A.jpg", remap), "E:\\2026\\Sposi\\DEFINITIVE\\A.jpg");
  assert.equal(remapPath("z:/2026/A.jpg", remap), "E:\\2026\\A.jpg");
  assert.equal(remapPath("Y:\\2026\\A.jpg", remap), null);
  // Il prefisso vale per cartelle intere, non per parti di nome.
  assert.equal(remapPath("Z:\\2026bis\\A.jpg", { from: "Z:\\2026", to: "E:\\2026" }), null);
  assert.equal(remapPath("\\\\STUDIO\\E\\2026\\A.jpg", { from: "\\\\STUDIO\\E", to: "E:" }), "E:\\2026\\A.jpg");
  assert.equal(remapPath("E:\\2026\\A.jpg", { from: "E:", to: "/Volumes/Archivio" }), "/Volumes/Archivio/2026/A.jpg");
});

test("corrispondenza ricavata dal file del progetto: Z: dell'altro PC è E: su questo", () => {
  const remaps = deriveRemaps("Z:\\2026\\MATRIMONI\\Sposi\\SELEZIONE\\DEFINITIVE\\A.jpg", "E:\\2026\\MATRIMONI\\Sposi\\SELEZIONE");
  assert.deepEqual(remaps[0], { from: "Z:", to: "E:" });
  // Disco condiviso visto con il nome di rete, e file in una cartella accanto a quella delle foto.
  const unc = deriveRemaps("\\\\STUDIO\\E\\2026\\Festa\\FOTO\\A.jpg", "E:\\2026\\Festa\\ELAB");
  assert.deepEqual(unc[0], { from: "\\\\STUDIO\\E", to: "E:" });
  // Stesso prefisso: nessuna corrispondenza da provare.
  assert.deepEqual(deriveRemaps("E:\\2026\\A\\x.jpg", "E:\\2026\\A"), []);
  // Nessuna cartella in comune: nessuna proposta.
  assert.deepEqual(deriveRemaps("Z:\\Foto\\x.jpg", "E:\\Altro\\Progetti"), []);
});

test("ricollego automatico: prova la corrispondenza su un campione, poi la applica a tutte le foto che esistono", async () => {
  const photos = Array.from({ length: 30 }, (_, index) => asset(`a${index}`, `Z:\\2026\\Sposi\\DEFINITIVE\\IMG_${index}.jpg`));
  const onDisk = photos.slice(0, 29).map((photo) => photo.absolutePath!.replace("Z:", "E:"));
  const { stat, calls } = disk(onDisk);
  const result = await autoRelink(photos, new Set(photos.map((photo) => photo.id)), [{ from: "Z:", to: "E:" }], stat);
  assert.equal(result.found.size, 29);
  assert.equal(result.found.get("a0"), "E:\\2026\\Sposi\\DEFINITIVE\\IMG_0.jpg");
  assert.equal(result.found.has("a29"), false, "una foto che manca davvero resta da ricollegare a mano");
  assert.deepEqual(result.used, [{ from: "Z:", to: "E:" }]);
  assert.ok(calls[0].length <= 12, "prima un campione, non tutte le foto");
});

test("ricollego automatico: una corrispondenza che il campione smentisce non tocca nulla", async () => {
  const photos = Array.from({ length: 20 }, (_, index) => asset(`a${index}`, `Z:\\Foto\\IMG_${index}.jpg`));
  // Esiste per caso un solo file con lo stesso nome su E: (un'altra cartella che si chiama uguale).
  const { stat } = disk(["E:\\Foto\\IMG_3.jpg"]);
  const result = await autoRelink(photos, new Set(photos.map((photo) => photo.id)), [{ from: "Z:", to: "E:" }], stat);
  assert.equal(result.found.size, 0);
  assert.deepEqual(result.used, []);
});

test("ricollego automatico: più cartelle, una corrispondenza per ciascuna; le foto già trovate non si toccano", async () => {
  const photos = [
    asset("a", "Z:\\2026\\Sposi\\A.jpg"), asset("b", "Z:\\2026\\Sposi\\B.jpg"),
    asset("c", "C:\\Users\\Altro\\Desktop\\Scarti\\C.jpg"), asset("d", "C:\\Users\\Altro\\Desktop\\Scarti\\D.jpg"),
    asset("e", "E:\\Gia\\E.jpg"),
  ];
  const { stat } = disk(["E:\\2026\\Sposi\\A.jpg", "E:\\2026\\Sposi\\B.jpg", "E:\\Scarti\\C.jpg", "E:\\Scarti\\D.jpg"]);
  const result = await autoRelink(photos, new Set(["a", "b", "c", "d"]), [{ from: "Z:", to: "E:" }, { from: "C:\\Users\\Altro\\Desktop", to: "E:" }], stat);
  assert.deepEqual([...result.found.keys()].sort(), ["a", "b", "c", "d"]);
  assert.equal(result.used.length, 2);
  assert.equal(result.found.has("e"), false);
});

test("ricollego automatico: errori del disco non bloccano e non inventano nulla", async () => {
  const photos = [asset("a", "Z:\\x\\A.jpg")];
  const result = await autoRelink(photos, new Set(["a"]), [{ from: "Z:", to: "E:" }], async () => { throw new Error("rete"); });
  assert.equal(result.found.size, 0);
});

test("candidati: prima quelli già confermati su questo PC, poi quelli ricavati dal file, cartella più numerosa prima", () => {
  const photos = [asset("a", "Z:\\2026\\Sposi\\FOTO\\A.jpg"), asset("b", "Z:\\2026\\Sposi\\FOTO\\B.jpg"), asset("c", "Z:\\2026\\Sposi\\EXTRA\\C.jpg"), asset("d", "Q:\\Altro\\D.jpg")];
  const remembered = [{ from: "\\\\STUDIO\\E", to: "E:" }];
  const candidates = relinkCandidates(photos, new Set(["a", "b", "c"]), remembered, "E:\\2026\\Sposi\\Sposi.filex-album.json");
  assert.deepEqual(candidates[0], remembered[0]);
  assert.deepEqual(candidates[1], { from: "Z:", to: "E:" });
  assert.ok(!candidates.some((remap) => remap.from.startsWith("Q:")), "solo le foto mancanti contano");
  assert.deepEqual(relinkCandidates(photos, new Set(["a"]), remembered), remembered, "senza file collegato restano solo quelle ricordate");
});

test("applico gli spostamenti: percorsi e cartella dell'album, senza cambiare nient'altro", () => {
  const base = makeProject(3);
  const project = { ...base, sourceFolderPath: "Z:\\2026\\Sposi", assets: base.assets.map((item, index) => ({ ...item, absolutePath: `Z:\\2026\\Sposi\\${index}.jpg` })) };
  const next = applyPathMoves(project, new Map([[project.assets[0].id, "E:\\2026\\Sposi\\0.jpg"]]), [{ from: "Z:", to: "E:" }]);
  assert.equal(next.assets[0].absolutePath, "E:\\2026\\Sposi\\0.jpg");
  assert.equal(next.assets[1], project.assets[1]);
  assert.equal(next.sourceFolderPath, "E:\\2026\\Sposi");
  assert.equal(next.updatedAt, project.updatedAt, "un cambio di lettera non è una modifica dell'album");
  assert.equal(applyPathMoves(project, new Map(), []), project);
});

test("imparo dal ricollegamento a mano: la parte comune finale decide la corrispondenza", () => {
  assert.deepEqual(remapFromMove("Z:\\2026\\Sposi\\A.jpg", "E:\\2026\\Sposi\\A.jpg"), { from: "Z:", to: "E:" });
  assert.deepEqual(remapFromMove("\\\\STUDIO\\E\\2026\\A.jpg", "E:\\2026\\A.jpg"), { from: "\\\\STUDIO\\E", to: "E:" });
  assert.equal(remapFromMove("Z:\\Vecchia\\A.jpg", "E:\\Nuova\\A.jpg"), null, "solo il nome in comune: troppo poco");
  assert.equal(remapFromMove("E:\\x\\A.jpg", "E:\\x\\A.jpg"), null);
  const moves = [
    ["Z:\\a\\1.jpg", "E:\\a\\1.jpg"], ["Z:\\a\\2.jpg", "E:\\a\\2.jpg"], ["Z:\\b\\3.jpg", "E:\\b\\3.jpg"], ["Z:\\Vecchia\\4.jpg", "E:\\Nuova\\4.jpg"],
  ] as const;
  assert.deepEqual(dominantRemap(moves.map(([from, to]) => ({ from, to }))), { from: "Z:", to: "E:" });
  assert.equal(dominantRemap([{ from: "Z:\\a\\1.jpg", to: "E:\\a\\1.jpg" }, { from: "Y:\\b\\2.jpg", to: "F:\\b\\2.jpg" }, { from: "X:\\c\\3.jpg", to: "G:\\c\\3.jpg" }]), null, "nessuna maggioranza");
});

test("le corrispondenze si ricordano su questo PC: le più recenti prima, senza doppioni né contraddizioni", () => {
  const storage = memoryStorage();
  assert.deepEqual(loadPathRemaps(storage), []);
  rememberPathRemaps([{ from: "Z:", to: "E:" }], storage);
  rememberPathRemaps([{ from: "\\\\STUDIO\\E", to: "E:" }], storage);
  rememberPathRemaps([{ from: "z:", to: "e:" }], storage);
  assert.deepEqual(loadPathRemaps(storage), [{ from: "z:", to: "e:" }, { from: "\\\\STUDIO\\E", to: "E:" }]);
  // Stessa origine verso un'altra destinazione: vale l'ultima.
  rememberPathRemaps([{ from: "Z:", to: "F:" }], storage);
  assert.deepEqual(loadPathRemaps(storage)[0], { from: "Z:", to: "F:" });
  assert.equal(loadPathRemaps(storage).filter((remap) => remap.from.toLowerCase() === "z:").length, 1);
  storage.setItem(PATH_REMAPS_KEY, "{rotto");
  assert.deepEqual(loadPathRemaps(storage), []);
});
