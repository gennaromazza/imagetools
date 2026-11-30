import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sanitizeStyle } from "../style/sanitize";
import type { AlbumStyle } from "../style/types";
import { refAt, weddingProject } from "./fixtures";
import { relationOf, storyPhotos } from "./photos";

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
