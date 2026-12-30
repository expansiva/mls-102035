/// <mls fileReference="_102035_/l2/solution/plan/files.ts" enhancement="_blank"/>

/**
 * Reading and writing the four plan files. Every path follows `moduleFolder`, so a `/candidate` root is
 * respected. A file that exists and cannot be read is an error with its name, never an empty plan.
 * The four are written together. Writing a `tobe_` with no task and no note deletes it.
 */

import { withModuleWriter } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import {
  displayPath,
  fileExists,
  indexedFile,
  moduleFile,
  moduleFolder,
  readDefsJson,
  readSourceText,
  writeJson,
  type Ns5FileInfo,
} from '/_102035_/l2/solution/fs.js';
import { replaceImproveNotesHeld, type ImproveNoteDraft, type ImproveNotesUnit } from '/_102035_/l2/solution/improve/notes.js';
import { closePlan, planDefinitionPages } from '/_102035_/l2/solution/plan/marks.js';
import { readPlanJourneys } from '/_102035_/l2/solution/plan/sources.js';
import {
  BACKEND_PLAN_FILE,
  BACKEND_PLAN_SCHEMA_VERSION,
  FRONTEND_PLAN_FILE,
  FRONTEND_PLAN_SCHEMA_VERSION,
  TOBE_BACKEND_PLAN_FILE,
  TOBE_FRONTEND_PLAN_FILE,
  TOBE_PLAN_SCHEMA_VERSION,
  planOperationItem,
  planPageItem,
  planRegisterItem,
  planTableItem,
  type BackendPlanFile,
  type FrontendPlanFile,
  type PlanConversationEnd,
  type PlanFiles,
  type PlanNote,
  type PlanPage,
  type PlanPageDraft,
  type PlanTask,
  type PlanTobeFile,
  type TobeBackendFile,
  type TobeFrontendFile,
} from '/_102035_/l2/solution/plan/types.js';
import type { Ns5ModuleArtifact } from '/_102035_/l2/solution/types.js';

export function frontendPlanFile(moduleName: string): Ns5FileInfo {
  return planFile(moduleName, FRONTEND_PLAN_FILE);
}

export function tobeFrontendPlanFile(moduleName: string): Ns5FileInfo {
  return planFile(moduleName, TOBE_FRONTEND_PLAN_FILE);
}

export function backendPlanFile(moduleName: string): Ns5FileInfo {
  return planFile(moduleName, BACKEND_PLAN_FILE);
}

export function tobeBackendPlanFile(moduleName: string): Ns5FileInfo {
  return planFile(moduleName, TOBE_BACKEND_PLAN_FILE);
}

export async function readFrontendPlan(moduleName: string): Promise<FrontendPlanFile | null> {
  return readPlan<FrontendPlanFile>(frontendPlanFile(moduleName), FRONTEND_SHAPE);
}

export async function readTobeFrontendPlan(moduleName: string): Promise<TobeFrontendFile | null> {
  return readPlan<TobeFrontendFile>(tobeFrontendPlanFile(moduleName), TOBE_SHAPE);
}

export async function readBackendPlan(moduleName: string): Promise<BackendPlanFile | null> {
  return readPlan<BackendPlanFile>(backendPlanFile(moduleName), BACKEND_SHAPE);
}

export async function readTobeBackendPlan(moduleName: string): Promise<TobeBackendFile | null> {
  return readPlan<TobeBackendFile>(tobeBackendPlanFile(moduleName), TOBE_SHAPE);
}

export async function writeFrontendPlan(plan: FrontendPlanFile): Promise<void> {
  await writeJson(frontendPlanFile(plan.moduleName), plan);
}

export async function writeTobeFrontendPlan(plan: TobeFrontendFile): Promise<void> {
  await writeOrDeleteTobe(plan, tobeFrontendPlanFile(plan.moduleName));
}

export async function writeBackendPlan(plan: BackendPlanFile): Promise<void> {
  await writeJson(backendPlanFile(plan.moduleName), plan);
}

export async function writeTobeBackendPlan(plan: TobeBackendFile): Promise<void> {
  await writeOrDeleteTobe(plan, tobeBackendPlanFile(plan.moduleName));
}

/** What a `tobe_` that is absent says: no task and no note. */
export function blankTobePlan(moduleName: string): PlanTobeFile {
  return { schemaVersion: TOBE_PLAN_SCHEMA_VERSION, moduleName, tasks: [], notes: [] };
}

/** `l2` is the screen plan, `l1` the server plan. */
export type TobePlanSide = 'l2' | 'l1';

const PLAN_NOTE_PRODUCER = 'agentPlannerL4';

/**
 * Moves the notes of one `tobe_` into that layer's notebook, then writes `keep` plus the tasks that have
 * `failed`, with no notes. Nothing left deletes the file. `keep` may name a task the file did not have.
 * A note that cannot be saved goes to the console and the finish goes on. No file and an empty `keep`, or a
 * module with neither definition, does nothing. Always the module's own files, whatever `setModuleRoot` says. Takes `withModuleWriter`. The lock is not reentrant.
 */
export async function finishTobePlan(moduleName: string, side: TobePlanSide, keep: readonly PlanTask[]): Promise<void> {
  const project = moduleFile(moduleName).project;
  await withModuleWriter(project, moduleName, () => finishTobePlanHeld(moduleName, side, keep));
}

/** The write of `finishTobePlan`, for a caller that already holds `withModuleWriter`. Rereads the `tobe_` under that lock. */
export async function finishTobePlanHeld(moduleName: string, side: TobePlanSide, keep: readonly PlanTask[]): Promise<void> {
  const own = (shortName: string): Ns5FileInfo => ({ ...planFile(moduleName, shortName), folder: moduleName });
  if (!fileExists(own(FRONTEND_PLAN_FILE)) && !fileExists(own(BACKEND_PLAN_FILE))) return;
  const info = own(side === 'l2' ? TOBE_FRONTEND_PLAN_FILE : TOBE_BACKEND_PLAN_FILE);
  const current = await readPlan<PlanTobeFile>(info, TOBE_SHAPE);
  if (!current && !keep.length) return;
  const notes = current?.notes ?? [];
  if (notes.length) await savePlanNotes(moduleFile(moduleName).project, moduleName, side, info, notes);
  const kept = new Set(keep.map(task => task.item));
  const failed = (current?.tasks ?? []).filter(task => task.failed && !kept.has(task.item));
  await writeOrDeleteTobe({
    schemaVersion: TOBE_PLAN_SCHEMA_VERSION,
    moduleName,
    tasks: [...keep, ...failed],
    notes: [],
  }, info);
}

/**
 * The end of a good conversation: the tasks from the definition of before, then the two `tobe_` and then the
 * two definitions. Everything is read before anything is written. Running it again gives the same four.
 * The texts code writes in the tasks are in the `userLanguage` of the module (English when it says none).
 * What the plan must satisfy is checked by the caller.
 */
export async function writeClosedPlan(
  end: PlanConversationEnd,
  removed: Readonly<Record<string, string>> = {},
): Promise<PlanFiles> {
  const { moduleName } = end;
  const [frontend, backend, tobeFrontend, tobeBackend, journeys, module] = await Promise.all([
    readFrontendPlan(moduleName),
    readBackendPlan(moduleName),
    readTobeFrontendPlan(moduleName),
    readTobeBackendPlan(moduleName),
    readPlanJourneys(moduleName),
    readDefsJson<Ns5ModuleArtifact>(moduleFile(moduleName)),
  ]);
  const before = { frontend, backend, tobeFrontend, tobeBackend };
  const { files, interim } = closePlan(end, before, journeys, module?.userLanguage ?? '', removed);
  await writeTobeFrontendPlan(interim.tobeFrontend);
  await writeTobeBackendPlan(interim.tobeBackend);
  await writeFrontendPlan(files.frontend);
  await writeBackendPlan(files.backend);
  if (interim.tobeFrontend !== files.tobeFrontend) await writeTobeFrontendPlan(files.tobeFrontend);
  if (interim.tobeBackend !== files.tobeBackend) await writeTobeBackendPlan(files.tobeBackend);
  return files;
}

/**
 * The screens of round `round` of the conversation, as the screen side left them in its `round-<n>.json`, with
 * the `contract` and the `maintenance` code puts. Without that file it is an error with its path: the
 * definition on disk is never read instead.
 */
export async function readPlanScreens(moduleName: string, round: number): Promise<{ frontend: string; pages: PlanPage[] }> {
  const info: Ns5FileInfo = {
    project: moduleFile(moduleName).project,
    level: 4,
    folder: `${moduleFolder(moduleName)}/pool/l2/frontend20`,
    shortName: `round-${round}`,
    extension: '.json',
  };
  if (!fileExists(info)) throw unreadable(info, 'it is missing');
  const value = await readJson(info);
  const plan = isObject(value) && isObject(value.plan) ? value.plan : null;
  if (!plan || typeof plan.frontend !== 'string' || !plan.frontend || !Array.isArray(plan.pages)) {
    throw unreadable(info, `it has no 'plan' with 'frontend' and 'pages'`);
  }
  const broken = (plan.pages as unknown[]).some(page => !isObject(page) || typeof page.pageId !== 'string' || !page.pageId
    || !Array.isArray(page.shows) || !Array.isArray(page.does)
    || page.does.some(action => !isObject(action) || !Array.isArray(action.informs)));
  if (broken) throw unreadable(info, `'plan.pages' has a page without 'pageId', 'shows', 'does' or the 'informs' of an action`);
  const journeys = await readPlanJourneys(moduleName);
  return {
    frontend: plan.frontend,
    pages: planDefinitionPages(moduleName, plan.frontend, plan.pages as PlanPageDraft[], journeys),
  };
}

/**
 * Why the module cannot be planned from scratch; '' when it can: there is no definition, or every item of it
 * still has its `create` task. A new plan over something done would give what it does not repeat as removed.
 */
export async function planFromScratchRefusal(moduleName: string): Promise<string> {
  const [frontend, backend, tobeFrontend, tobeBackend] = await Promise.all([
    readFrontendPlan(moduleName),
    readBackendPlan(moduleName),
    readTobeFrontendPlan(moduleName),
    readTobeBackendPlan(moduleName),
  ]);
  const items = [
    ...(frontend?.pages ?? []).map(page => planPageItem(page.pageId)),
    ...(backend?.operations ?? []).map(row => planOperationItem(row.operationId)),
    ...(backend?.tables ?? []).map(row => planTableItem(row.entity)),
    ...(backend?.registers ?? []).map(row => planRegisterItem(row.entity)),
  ];
  const creating = new Set([...tobeFrontend?.tasks ?? [], ...tobeBackend?.tasks ?? []]
    .filter(task => task.do === 'create').map(task => task.item));
  const done = items.filter(item => !creating.has(item));
  if (!done.length) return '';
  const named = done.length > 5 ? `${done.slice(0, 5).join(', ')} and ${done.length - 5} more` : done.join(', ');
  const screens = done.some(item => item.startsWith(planPageItem('')));
  const file = displayPath(screens ? frontendPlanFile(moduleName) : backendPlanFile(moduleName));
  return `${file} has ready ${screens ? 'screens' : 'items'}, done or being changed (no open 'create' task): ${named}.`;
}

/**
 * Whether a module goes through the four files: it has any of them, or it has no menu in the pool.
 * A module with a pool menu and none of the four keeps the previous path.
 */
export function usesL4Files(moduleName: string): boolean {
  const own = [
    frontendPlanFile(moduleName),
    tobeFrontendPlanFile(moduleName),
    backendPlanFile(moduleName),
    tobeBackendPlanFile(moduleName),
  ];
  if (own.some(fileExists)) return true;
  return !fileExists({ ...moduleFile(moduleName), folder: `${moduleFolder(moduleName)}/pool/l2/web`, shortName: 'menu', extension: '.json' });
}

interface PlanShape {
  schemaVersion: string;
  strings: readonly string[];
  /** List name to the key that identifies its items; '' when nothing depends on one. */
  lists: Readonly<Record<string, string>>;
}

const FRONTEND_SHAPE: PlanShape = {
  schemaVersion: FRONTEND_PLAN_SCHEMA_VERSION,
  strings: ['moduleName', 'frontend'],
  lists: { pages: 'pageId', withoutScreen: '' },
};

const BACKEND_SHAPE: PlanShape = {
  schemaVersion: BACKEND_PLAN_SCHEMA_VERSION,
  strings: ['moduleName'],
  lists: { operations: 'operationId', tables: 'entity' },
};

const TOBE_SHAPE: PlanShape = {
  schemaVersion: TOBE_PLAN_SCHEMA_VERSION,
  strings: ['moduleName'],
  lists: { tasks: 'item', notes: '' },
};

function planFile(moduleName: string, shortName: string): Ns5FileInfo {
  return { ...moduleFile(moduleName), shortName, extension: '.json' };
}

/** A `tobe_` with no task and no note is not a list: it goes away. One that was never there stays absent. */
async function writeOrDeleteTobe(plan: TobeFrontendFile, info: Ns5FileInfo): Promise<void> {
  if (plan.tasks.length || plan.notes.length) {
    await writeJson(info, plan);
    return;
  }
  const file = indexedFile(info);
  if (!file || file.status === 'deleted') return;
  const { deleteFile } = await import('/_102027_/l2/libStor.js');
  await deleteFile(file);
}

/** Notes go to the layer notebook before the `tobe_` changes. A malformed one is told in the console and does not hold the file. */
async function savePlanNotes(
  project: number,
  moduleName: string,
  side: TobePlanSide,
  info: Ns5FileInfo,
  notes: readonly PlanNote[],
): Promise<void> {
  const units = new Map<string, ImproveNoteDraft[]>();
  for (const note of notes) {
    const where = note.item?.trim() || info.shortName;
    units.set(where, [...units.get(where) ?? [], note]);
  }
  const result = await replaceImproveNotesHeld(project, moduleName, side === 'l2' ? 2 : 1, {
    producer: PLAN_NOTE_PRODUCER,
    units: [...units].map(([where, drafts]): ImproveNotesUnit => ({ where, notes: drafts })),
  });
  if (result.refused.length) console.error(`[l4Plan] notes of ${displayPath(info)} were not saved`, result.refused);
}

async function readPlan<T>(info: Ns5FileInfo, shape: PlanShape): Promise<T | null> {
  if (!fileExists(info)) return null;
  const value = await readJson(info);
  const problem = shapeProblem(value, shape);
  if (problem) throw unreadable(info, problem);
  return value as T;
}

async function readJson(info: Ns5FileInfo): Promise<unknown> {
  const source = await readSourceText(info);
  try {
    return JSON.parse(source) as unknown;
  } catch (error) {
    throw unreadable(info, error instanceof Error ? error.message : String(error));
  }
}

/** Only what reading, comparing and the tasks depend on; what the items say is for the check. */
function shapeProblem(value: unknown, shape: PlanShape): string {
  if (!isObject(value)) return 'it is not a JSON object';
  if (value.schemaVersion !== shape.schemaVersion) return `schemaVersion must be '${shape.schemaVersion}'`;
  for (const key of shape.strings) {
    if (typeof value[key] !== 'string' || !value[key]) return `'${key}' is missing`;
  }
  for (const [name, idKey] of Object.entries(shape.lists)) {
    const list = value[name];
    if (!Array.isArray(list)) return `'${name}' is not a list`;
    for (const item of list as unknown[]) {
      if (!isObject(item)) return `'${name}' has an item that is not an object`;
      if (!idKey) continue;
      if (typeof item[idKey] !== 'string' || !item[idKey]) return `'${name}' has an item without '${idKey}'`;
      if (name === 'tasks' && item.do !== 'create' && item.do !== 'change' && item.do !== 'remove') {
        return `'${name}' item '${String(item[idKey])}' has no valid 'do'`;
      }
    }
  }
  return '';
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function unreadable(info: Ns5FileInfo, why: string): Error {
  return new Error(`[l4Plan] cannot read ${displayPath(info)}: ${why}.`);
}
