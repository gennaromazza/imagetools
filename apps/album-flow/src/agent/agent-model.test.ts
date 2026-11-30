import { test } from "node:test";
import assert from "node:assert/strict";
import type { AlbumAgentNote } from "@photo-tools/shared-types";
import { makeProject } from "../model/fixtures";
import { parseAlbumProject, projectProblem, serializeAlbumProject } from "../model/portability";

const NOTE: AlbumAgentNote = { moment: "CER", kind: "MB", expression: "sposa con il padre", strength: 4, full: false, role: "ingresso", subject: "c", notes: "simile a DSC01002" };

test("agentNote sopravvive a export e import", () => {
  const project = makeProject(3);
  project.assets[1] = { ...project.assets[1], agentNote: NOTE };
  const back = parseAlbumProject(serializeAlbumProject(project));
  assert.deepEqual(back.assets[1].agentNote, NOTE);
  assert.equal(back.assets[0].agentNote, undefined);
});

test("agentNote non valido rifiutato", () => {
  const project = makeProject(2);
  project.assets[0] = { ...project.assets[0], agentNote: { ...NOTE, strength: 9 as AlbumAgentNote["strength"] } };
  assert.notEqual(projectProblem(project), null);
  project.assets[0] = { ...project.assets[0], agentNote: { ...NOTE, subject: "alto" as AlbumAgentNote["subject"] } };
  assert.notEqual(projectProblem(project), null);
});
