/// <mls fileReference="_102035_/l2/agentImproveSolution/helpers/notebooks.ts" enhancement="_blank" />

import { listImproveNotes, type ImproveListedNote, type ImproveNotebook } from '/_102035_/l2/agentImproveSolution/steps/notes25/subjects.js';
import { readImproveNotes, type ImproveNotesLayer } from '/_102035_/l2/solution/improve/notes.js';

const LAYERS: readonly ImproveNotesLayer[] = [1, 2];

/** The notes of both layers as the model reads them. A notebook that exists and cannot be read throws, with its path. */
export async function loadImproveNotes(project: number, moduleName: string, baseRevision: string): Promise<ImproveListedNote[]> {
  const notebooks: ImproveNotebook[] = [];
  for (const layer of LAYERS) notebooks.push({ layer, file: await readImproveNotes(project, moduleName, layer) });
  return listImproveNotes(notebooks, baseRevision);
}

/**
 * context10 keeps the ids of the notes it saw; the later steps must see the same ones.
 * A notebook never gives a number twice, so a rewritten note has another id.
 */
export function assertImproveNoteIds(
  contextResult: Record<string, unknown> | null,
  notes: readonly ImproveListedNote[],
): void {
  const seen = contextResult?.noteIds;
  if (!Array.isArray(seen)) throw new Error('The context10-done anchor has no noteIds.');
  if (seen.join() !== notes.map(note => note.noteId).join()) {
    throw new Error('The layer notebooks changed after context10.');
  }
}
