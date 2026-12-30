/// <mls fileReference="_102035_/l2/agentImproveSolution/helpers/notebooks.ts" enhancement="_blank" />

import {
  improveNoteMarks,
  listImproveNotes,
  type ImproveListedNote,
  type ImproveNotebook,
  type ImprovePlanNotes,
} from '/_102035_/l2/agentImproveSolution/steps/notes25/subjects.js';
import { withModuleWriter } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { improveNotesInfo, readImproveNotes, type ImproveNotesLayer } from '/_102035_/l2/solution/improve/notes.js';
import { hasL4Plan } from '/_102035_/l2/solution/candidate/releaseArchive.js';
import { displayPath, indexedFile, writeJson } from '/_102035_/l2/solution/fs.js';
import { readTobeBackendPlan, readTobeFrontendPlan, tobeBackendPlanFile, tobeFrontendPlanFile } from '/_102035_/l2/solution/plan/files.js';
import { TOBE_BACKEND_PLAN_FILE, TOBE_FRONTEND_PLAN_FILE, type PlanTobeFile } from '/_102035_/l2/solution/plan/types.js';

const LAYERS: readonly ImproveNotesLayer[] = [1, 2];

interface TobePlan extends ImprovePlanNotes {
  path: string;
  file: PlanTobeFile;
}

/** The two `tobe_` of a module that has the four plan files; none otherwise. */
async function readTobePlans(project: number, moduleName: string): Promise<TobePlan[]> {
  if (!hasL4Plan(project, moduleName)) return [];
  const sides = [
    { side: 'PF', fileName: `${TOBE_FRONTEND_PLAN_FILE}.json`, info: tobeFrontendPlanFile(moduleName), read: readTobeFrontendPlan },
    { side: 'PB', fileName: `${TOBE_BACKEND_PLAN_FILE}.json`, info: tobeBackendPlanFile(moduleName), read: readTobeBackendPlan },
  ] as const;
  const plans: TobePlan[] = [];
  for (const { side, fileName, info, read } of sides) {
    const file = await read(moduleName);
    if (!file) throw new Error(`[improve] the plan file is missing: ${displayPath(info)}`);
    plans.push({ side, fileName, path: displayPath(info), file, notes: file.notes });
  }
  return plans;
}

/**
 * The notes of both layers and of the plan as the model reads them. A notebook or a `tobe_` that exists and cannot be
 * read throws, with its path.
 */
export async function loadImproveNotes(project: number, moduleName: string, baseRevision: string): Promise<ImproveListedNote[]> {
  const notebooks: ImproveNotebook[] = [];
  for (const layer of LAYERS) notebooks.push({ layer, file: await readImproveNotes(project, moduleName, layer) });
  return listImproveNotes(notebooks, baseRevision, await readTobePlans(project, moduleName));
}

/**
 * context10 keeps the ids of the notes it saw; the later steps must see the same ones.
 * A notebook never gives a number twice, so a rewritten note has another id. A plan does: its text is compared too.
 */
export function assertImproveNoteIds(
  contextResult: Record<string, unknown> | null,
  notes: readonly ImproveListedNote[],
): void {
  const seen = contextResult?.noteIds;
  if (!Array.isArray(seen)) throw new Error('The context10-done anchor has no noteIds.');
  if (seen.join() !== improveNoteMarks(notes).join()) {
    throw new Error('The plan notes or the layer notebooks changed after context10.');
  }
}

export interface ImproveNotebooksRemoval {
  deleted: string[];
  /** `tobe_` files whose read notes were marked `readByImprove`. */
  marked: string[];
  /** Files that no longer hold what this run read. When there is one, nothing is deleted or marked. */
  changed: string[];
  /** Notebooks that could not be deleted and `tobe_` files that could not be marked. */
  failed: string[];
}

/**
 * Deletes the notebooks this run read and marks the plan notes it read with `readByImprove`, after its suggestions were
 * recorded. The plan notes stay until the version is closed. Each file must still hold the notes of the
 * receipt. The whole note is compared, not only its id: a notebook written after a deletion numbers from 1 again.
 * A layer with no notebook and a `tobe_` with no note to read are left out, so a repeat of the step finds nothing to do.
 */
export async function removeReadImproveNotebooks(
  project: number,
  moduleName: string,
  baseRevision: string,
  read: readonly ImproveListedNote[],
): Promise<ImproveNotebooksRemoval> {
  return withModuleWriter(project, moduleName, async () => {
    const removal: ImproveNotebooksRemoval = { deleted: [], marked: [], changed: [], failed: [] };
    const present: ImproveNotesLayer[] = [];
    for (const layer of LAYERS) {
      const file = await readImproveNotes(project, moduleName, layer);
      if (!file) continue;
      present.push(layer);
      const now = listImproveNotes([{ layer, file }], baseRevision);
      const then = read.filter(note => note.noteId.startsWith(`L${layer}:`));
      if (JSON.stringify(now) !== JSON.stringify(then)) removal.changed.push(displayPath(improveNotesInfo(project, moduleName, layer)));
    }
    const plans = (await readTobePlans(project, moduleName))
      .filter(plan => listImproveNotes([], baseRevision, [plan]).length);
    for (const plan of plans) {
      const now = listImproveNotes([], baseRevision, [plan]);
      const then = read.filter(note => note.noteId.startsWith(`${plan.side}:`));
      if (JSON.stringify(now) !== JSON.stringify(then)) removal.changed.push(plan.path);
    }
    if (removal.changed.length) return removal;
    for (const { side, path, file } of plans) {
      const info = side === 'PF' ? tobeFrontendPlanFile(moduleName) : tobeBackendPlanFile(moduleName);
      const readIds = new Set(read.map(note => note.noteId));
      const notes = file.notes.map((note, index) => readIds.has(`${side}:n${index + 1}`)
        ? { ...note, readByImprove: true as const }
        : note);
      try {
        await writeJson(info, { ...file, notes });
        removal.marked.push(path);
      } catch (error) {
        console.error(`[agentImproveSolution] the notes of ${path} were not marked`, error);
        removal.failed.push(path);
      }
    }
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
