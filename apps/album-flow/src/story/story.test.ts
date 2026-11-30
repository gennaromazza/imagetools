import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sanitizeStyle } from "../style/sanitize";
import type { AlbumStyle } from "../style/types";
import { refAt, weddingProject } from "./fixtures";
import { relationOf, storyPhotos } from "./photos";
import { allocateSpreads, capScenes, fitRhythm, scenesOf } from "./budget";
import type { StoryPhoto } from "./types";

const GENNARO_FILE = new URL("../../../../tools/album-ai/stile/gennaro.filex-stile.json", import.meta.url);
export function gennaro(): AlbumStyle {
  const result = sanitizeStyle(JSON.parse(readFileSync(GENNARO_FILE, "utf8")));
  assert.ok(result.ok);
  return (result as { style: AlbumStyle }).style;
}

// ---------------------------------------------------------------------------
// Foto del racconto
// ---------------------------------------------------------------------------

test("foto: le foto senza scheda sono segnalate", () => {
  const project = weddingProject();
  for (const index of [0, 5, 9]) project.assets[index] = { ...project.assets[index], agentNote: undefined };
  const { photos, missing } = storyPhotos(project, gennaro());
  assert.equal(missing.length, 3);
  assert.equal(photos.length, project.assets.length - 3);
});

test("foto: i momenti ambigui vanno nel capitolo più vicino nel tempo", () => {
  const project = weddingProject();
  const { photos } = storyPhotos(project, gennaro());
  const chapterOf = (hhmm: string) => photos.find((photo) => photo.ref === refAt(project, hhmm))?.chapterId;
  assert.equal(chapterOf("12:02"), "casa-sposa", "uscita di casa");
  assert.equal(chapterOf("13:35"), "chiesa", "uscita dalla chiesa");
  assert.equal(chapterOf("20:10"), "ristorante", "dettaglio senza capitolo");
  assert.equal(chapterOf("09:00"), "casa-sposo");
  assert.equal(photos.some((photo) => photo.chapterId === "apertura"), false);
});

test("foto: parenti, obbligatorie e punteggio dallo Stile", () => {
  assert.equal(relationOf("lo sposo con la madre e il padre"), "madre+padre");
  assert.equal(relationOf("sposi ridono"), "");
  const project = weddingProject();
  const { photos } = storyPhotos(project, gennaro());
  const withMother = photos.find((photo) => photo.ref === refAt(project, "09:40"))!;
  assert.equal(withMother.mandatory, true);
  assert.equal(withMother.relation, "madre");
  const dance = photos.find((photo) => photo.role === "ballo" && photo.strength === 4 && photo.full);
  const plain = photos.find((photo) => photo.role === "ballo" && photo.strength === 4 && !photo.full)!;
  assert.equal(plain.score, 4 + 0.6);
  if (dance) assert.equal(dance.score, 4 + 0.5 + 0.6);
  assert.equal(photos.find((photo) => photo.role === "spontanea")!.relation, "");
});

test("foto: un capitolo senza foto «sicure» prende il tempo tra i capitoli vicini", () => {
  const style = gennaro();
  style.chapters = style.chapters.map((chapter) => (chapter.id === "chiesa" ? { ...chapter, moments: ["CER", "USC", "RIC"] } : chapter));
  const project = weddingProject();
  const { photos } = storyPhotos(project, style);
  const chapterOf = (hhmm: string) => photos.find((photo) => photo.ref === refAt(project, hhmm))?.chapterId;
  assert.equal(chapterOf("13:50"), "chiesa", "rinfresco sul sagrato");
  assert.equal(chapterOf("20:20"), "ristorante", "arrivo in sala");
  assert.equal(chapterOf("23:00"), "ristorante", "torta");
});

// ---------------------------------------------------------------------------
// Scene, tetto per scena, doppie per capitolo, ritmo
// ---------------------------------------------------------------------------

let counter = 0;
export function photo(overrides: Partial<StoryPhoto> = {}): StoryPhoto {
  counter += 1;
  return { assetId: `p${counter}`, ref: `P${counter}`, time: 0, orientation: "o", aspect: 1.5, moment: "PSO", kind: "R", role: "ritratto", expression: "", notes: "", strength: 3, full: false, subject: "c", mono: false, score: 3, relation: "", mandatory: false, chapterId: "a", ...overrides };
}
const MIN = 60_000;

test("budget: una pausa più lunga di 2 minuti apre una scena nuova", () => {
  const photos = [photo({ time: 0 }), photo({ time: 60_000 }), photo({ time: 60_000 + 3 * MIN }), photo({ time: 60_000 + 3 * MIN + 10_000 })];
  assert.deepEqual(scenesOf(photos, 120).map((scene) => scene.length), [2, 2]);
});

test("budget: per scena al più base + foto al minuto, le migliori", () => {
  const style = gennaro();
  const scene = Array.from({ length: 20 }, (_, index) => photo({ time: index * 30_000, score: index % 7 }));
  const kept = capScenes(scene, style, 1);
  assert.equal(kept.length, Math.round(style.scenes.basePhotos + style.scenes.photosPerMinute * 9.5));
  assert.ok(kept.every((entry, index) => index === 0 || entry.time >= kept[index - 1].time), "in ordine di tempo");
  const dropped = scene.filter((entry) => !kept.includes(entry));
  assert.ok(Math.max(...dropped.map((entry) => entry.score)) <= Math.min(...kept.map((entry) => entry.score)));
  assert.equal(capScenes(scene, style, 2).length, 20);
});

test("budget: doppie per capitolo nei limiti, le doppie in più dove ci sono foto forti", () => {
  const style = gennaro();
  style.chapters = [
    { id: "apertura", title: "Apertura", moments: [], spreads: { min: 1, max: 1 } },
    { id: "a", title: "A", moments: ["PSO"], spreads: { min: 2, max: 4 }, photosPerSpread: 4 },
    { id: "b", title: "B", moments: ["PSA"], spreads: { min: 2, max: 4 }, photosPerSpread: 4 },
  ];
  const perChapter = {
    a: [...Array.from({ length: 20 }, () => photo({ strength: 4 })), ...Array.from({ length: 10 }, () => photo({ strength: 3 }))],
    b: Array.from({ length: 6 }, () => photo({ strength: 3, chapterId: "b" })),
  };
  assert.deepEqual(allocateSpreads(style, perChapter, {}, 6, 8), { a: 5, b: 2 });
  assert.deepEqual(allocateSpreads(style, { a: [], b: [] }, {}, 6, 8), { a: 2, b: 2 });
});

test("budget: il ritmo si riduce se le foto non bastano, le doppie leggere restano", () => {
  assert.deepEqual(fitRhythm([5, 6, 2, 4], 12), [3, 3, 2, 4]);
  assert.deepEqual(fitRhythm([3, 3], 2), [3, 3]);
  assert.deepEqual(fitRhythm([5, 4], 20), [5, 4]);
});
