/// <mls fileReference="_102035_/l2/agentImproveSolution/helpers/notebooks.ts" enhancement="_blank" />

import {
  improveNoteMarks,
  listImproveNotes,
  type ImproveListedNote,
  type ImproveNotebook,
} from '/_102035_/l2/agentImproveSolution/steps/notes25/subjects.js';
import { withModuleWriter } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { improveNotesInfo, readImproveNotes, type ImproveNotesLayer } from '/_102035_/l2/solution/improve/notes.js';
import { displayPath, indexedFile } from '/_102035_/l2/solution/fs.js';

const LAYERS: readonly ImproveNotesLayer[] = [1, 2];

/**
 * The notes of both layers as the model reads them. A notebook that exists and cannot be read throws, with its path.
 */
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
  if (seen.join() !== improveNoteMarks(notes).join()) {
    throw new Error('The layer notebooks changed after context10.');
  }
}

export interface ImproveNotebooksRemoval {
  deleted: string[];
  /** Files that no longer hold what this run read. When there is one, nothing is deleted. */
  changed: string[];
  /** Notebooks that could not be deleted. */
  failed: string[];
}

/**
 * Deletes the notebooks this run read, after its suggestions were recorded. Each file must still hold the notes of the
 * receipt. The whole note is compared, not only its id: a notebook written after a deletion numbers from 1 again.
 * A layer with no notebook is left out, so a repeat of the step finds nothing to do.
 */
export async function removeReadImproveNotebooks(
  project: number,
  moduleName: string,
  baseRevision: string,
  read: readonly ImproveListedNote[],
): Promise<ImproveNotebooksRemoval> {
  return withModuleWriter(project, moduleName, async () => {
    const removal: ImproveNotebooksRemoval = { deleted: [], changed: [], failed: [] };
    const present: ImproveNotesLayer[] = [];
    for (const layer of LAYERS) {
      const file = await readImproveNotes(project, moduleName, layer);
      if (!file) continue;
      present.push(layer);
      const now = listImproveNotes([{ layer, file }], baseRevision);
      const then = read.filter(note => note.noteId.startsWith(`L${layer}:`));
      if (JSON.stringify(now) !== JSON.stringify(then)) removal.changed.push(displayPath(improveNotesInfo(project, moduleName, layer)));
    }
    if (removal.changed.length) return removal;
    const { deleteFile } = await import('/_102027_/l2/libStor.js');
    for (const layer of present) {
      const info = improveNotesInfo(project, moduleName, layer);
      const path = displayPath(info);
      try {
        const file = indexedFile(info);
        if (!file) throw new Error('not in the index');
        await deleteFile(file);
        removal.deleted.push(path);
      } catch (error) {
        console.error(`[agentImproveSolution] the notebook ${path} was not deleted`, error);
        removal.failed.push(path);
      }
    }
    return removal;
  });
}
