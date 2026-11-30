/**
 * Confronta la proposta del motore del racconto con un album finito dal fotografo.
 * Uso (dalla radice del repository):
 *   npx tsx tools/album-ai/confronta-motore.ts "<album finito .filex-album.json>" tools/album-ai/stile/gennaro.filex-stile.json [--controlla]
 * Con --controlla stampa solo il controllo dell'album finito sullo Stile (come check_album).
 * Legge l'album in sola lettura, usa le schede dell'AI salvate nelle sue foto (agentNote) e stampa numeri: nessun dato
 * del cliente finisce nel repository.
 */
import { readFileSync } from "node:fs";
import { parseAlbumProject } from "../../apps/album-flow/src/model/portability";
import { sanitizeStyle } from "../../apps/album-flow/src/style/sanitize";
import { proposeAlbum } from "../../apps/album-flow/src/story/engine";
import { resolveRefs } from "../../apps/album-flow/src/agent/refs";
import { checkStyle } from "../../apps/album-flow/src/story/check";

const args = process.argv.slice(2);
const checkOnly = args.includes("--controlla");
const [albumPath, stylePath] = args.filter((arg) => arg !== "--controlla");
if (!albumPath || !stylePath) {
  console.error("Uso: npx tsx tools/album-ai/confronta-motore.ts <album.filex-album.json> <stile.filex-stile.json>");
  process.exit(2);
}

const album = parseAlbumProject(readFileSync(albumPath, "utf8"));
const parsed = sanitizeStyle(JSON.parse(readFileSync(stylePath, "utf8")));
if (!parsed.ok) throw new Error(parsed.error);
const style = parsed.style;

if (checkOnly) {
  // L'album finito controllato sullo Stile, come farebbe check_album.
  const { issues, sheets } = checkStyle(album, style);
  console.log(`Problemi di Stile nell'album finito: ${issues.length}`);
  for (const issue of issues) console.log(`  - ${issue.message}`);
  console.log(`Fogli fissi: ${sheets.map((sheet) => `${sheet.state === "ok" ? "✔" : sheet.state === "missing" ? "✘" : "–"} ${sheet.title}${sheet.spread ? ` (#${sheet.spread})` : ""}`).join(" · ")}`);
  process.exit(0);
}

// Solo le foto con la scheda dell'AI (quelle aggiunte dopo, es. copie ritoccate, non ne hanno).
const annotated = { ...album, assets: album.assets.filter((asset) => asset.agentNote), spreads: [] };
const started = Date.now();
const proposal = proposeAlbum(annotated, style);
const elapsed = Date.now() - started;

const key = (ids: readonly string[]) => [...ids].sort().join(",");
const albumPages = album.spreads.flatMap((spread) => spread.areas.map((area) => area.items.map((item) => item.assetId))).filter((ids) => ids.length > 0);
const proposalPages = proposal.spreads.flatMap((spread) => (spread.full ? [spread.full] : [spread.left, spread.right]).filter((refs): refs is string[] => Boolean(refs?.length)).map((refs) => resolveRefs(annotated, refs)));
const albumPhotos = new Set(albumPages.flat());
const proposalPhotos = new Set(proposalPages.flat());
const common = [...albumPhotos].filter((id) => proposalPhotos.has(id)).length;
const proposalKeys = new Set(proposalPages.map(key));
const samePages = albumPages.filter((ids) => proposalKeys.has(key(ids))).length;

const chapterOfAsset = new Map(album.chapters.flatMap((chapter) => chapter.assetIds.map((id) => [id, chapter.title] as const)));
const albumPerChapter = new Map<string, number>();
for (const spread of album.spreads) {
  const titles = spread.areas.flatMap((area) => area.items.map((item) => chapterOfAsset.get(item.assetId) ?? "?"));
  const top = [...titles.reduce((map, title) => map.set(title, (map.get(title) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "?";
  albumPerChapter.set(top, (albumPerChapter.get(top) ?? 0) + 1);
}
const titles = new Map(style.chapters.map((chapter) => [chapter.id, chapter.title]));
const proposalPerChapter = new Map<string, number>();
for (const spread of proposal.spreads) {
  const title = titles.get(spread.chapterId) ?? spread.chapterId;
  proposalPerChapter.set(title, (proposalPerChapter.get(title) ?? 0) + 1);
}

const pct = (part: number, whole: number) => `${whole ? Math.round((part / whole) * 100) : 0}%`;
console.log(`Foto con scheda: ${annotated.assets.length}/${album.assets.length} · proposta in ${elapsed} ms`);
console.log(`Doppie: proposta ${proposal.spreads.length} · album ${album.spreads.length}`);
console.log(`Foto in comune: ${common}/${albumPhotos.size} (${pct(common, albumPhotos.size)}) · foto nella proposta ${proposalPhotos.size}`);
console.log(`Pagine identiche: ${samePages}/${albumPages.length} (${pct(samePages, albumPages.length)})`);
console.log("Doppie per capitolo (proposta / album):");
for (const title of new Set([...proposalPerChapter.keys(), ...albumPerChapter.keys()])) console.log(`  ${title}: ${proposalPerChapter.get(title) ?? 0} / ${albumPerChapter.get(title) ?? 0}`);
const sheets = proposal.spreads.filter((spread) => spread.sheetId).map((spread) => spread.sheetId);
console.log(`Fogli fissi: ${sheets.length}/${style.fixedSheets.length} (${sheets.join(", ")})`);
for (const warning of proposal.warnings) console.log(`  ! ${warning}`);
const reasons = proposal.leftOut.reduce((map, entry) => map.set(entry.reason.replace(/simile a .*/, "simile a …"), (map.get(entry.reason.replace(/simile a .*/, "simile a …")) ?? 0) + 1), new Map<string, number>());
console.log(`Lasciate fuori: ${proposal.leftOut.length} (${[...reasons].map(([reason, count]) => `${reason} ${count}`).join(", ")})`);
// Foto dell'album che la proposta ha lasciato fuori, per capire cosa sbaglia (solo i motivi, niente nomi).
const missedReasons = new Map<string, number>();
const leftOutByRef = new Map(proposal.leftOut.map((entry) => [entry.ref, entry.reason]));
const refOfId = new Map(annotated.assets.map((asset) => [asset.id, asset.fileName.replace(/\.[^.]+$/, "")]));
for (const id of albumPhotos) {
  if (proposalPhotos.has(id)) continue;
  const reason = (leftOutByRef.get(refOfId.get(id) ?? "") ?? "senza scheda").replace(/simile a .*/, "simile a …");
  missedReasons.set(reason, (missedReasons.get(reason) ?? 0) + 1);
}
console.log(`Foto dell'album non proposte: ${albumPhotos.size - common} (${[...missedReasons].map(([reason, count]) => `${reason} ${count}`).join(", ")})`);
