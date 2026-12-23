/// <mls fileReference="_102035_/l2/solution/plan/files.ts" enhancement="_blank"/>

/**
 * Reading and writing the four plan files. Every path follows `moduleFolder`, so a `/candidate` root is
 * respected. A file that exists and cannot be read is an error with its name, never an empty plan.
 * A `tobe_` file with no items is deleted.
 */

import {
  displayPath,
  fileExists,
  indexedFile,
  moduleFile,
  moduleFolder,
  readSourceText,
  writeJson,
  type Ns5FileInfo,
} from '/_102035_/l2/solution/fs.js';
import { applyTobeAnswer, applyTobePage, applyTobeTable, canonicalPlanJson, orderPages } from '/_102035_/l2/solution/plan/marks.js';
import {
  BACKEND_PLAN_SCHEMA_VERSION,
  FRONTEND_PLAN_SCHEMA_VERSION,
  type BackendPlanFile,
  type FrontendPlanFile,
  type PlanItemRef,
  type TobeBackendFile,
  type TobeFrontendFile,
} from '/_102035_/l2/solution/plan/types.js';

export function frontendPlanFile(moduleName: string): Ns5FileInfo {
  return planFile(moduleName, 'frontend');
}

export function tobeFrontendPlanFile(moduleName: string): Ns5FileInfo {
  return planFile(moduleName, 'tobe_frontend');
}

export function backendPlanFile(moduleName: string): Ns5FileInfo {
  return planFile(moduleName, 'backend');
}

export function tobeBackendPlanFile(moduleName: string): Ns5FileInfo {
  return planFile(moduleName, 'tobe_backend');
}

export async function readFrontendPlan(moduleName: string): Promise<FrontendPlanFile | null> {
  return readPlan<FrontendPlanFile>(frontendPlanFile(moduleName), FRONTEND_SHAPE, false);
}

export async function readTobeFrontendPlan(moduleName: string): Promise<TobeFrontendFile | null> {
  return readPlan<TobeFrontendFile>(tobeFrontendPlanFile(moduleName), FRONTEND_SHAPE, true);
}

export async function readBackendPlan(moduleName: string): Promise<BackendPlanFile | null> {
  return readPlan<BackendPlanFile>(backendPlanFile(moduleName), BACKEND_SHAPE, false);
}

export async function readTobeBackendPlan(moduleName: string): Promise<TobeBackendFile | null> {
  return readPlan<TobeBackendFile>(tobeBackendPlanFile(moduleName), BACKEND_SHAPE, true);
}

export async function writeFrontendPlan(plan: FrontendPlanFile): Promise<void> {
  await writeJson(frontendPlanFile(plan.moduleName), plan);
}

export async function writeTobeFrontendPlan(plan: TobeFrontendFile): Promise<void> {
  if (!plan.pages.length) await applyUnmarkedFrontend(plan);
  await writeTobe(tobeFrontendPlanFile(plan.moduleName), plan, plan.pages.length);
}

export async function writeBackendPlan(plan: BackendPlanFile): Promise<void> {
  await writeJson(backendPlanFile(plan.moduleName), plan);
}

export async function writeTobeBackendPlan(plan: TobeBackendFile): Promise<void> {
  await writeTobe(tobeBackendPlanFile(plan.moduleName), plan, plan.answers.length + plan.tables.length);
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

/**
 * The item was materialized: `new` and `change` enter the ready file, `remove` leaves it, and it goes out of
 * the `tobe_`. The ready file is written first, so a failure in between leaves the item pending, not lost.
 */
export async function movePlanItemToReady(moduleName: string, ref: PlanItemRef): Promise<void> {
  if (ref.list === 'pages') {
    const tobe = await readTobeFrontendPlan(moduleName);
    const item = tobe?.pages.find(page => page.pageId === ref.id);
    if (!tobe || !item) throw notPending(tobeFrontendPlanFile(moduleName), ref);
    const ready = await readFrontendPlan(moduleName);
    await writeFrontendPlan({
      schemaVersion: FRONTEND_PLAN_SCHEMA_VERSION,
      moduleName: tobe.moduleName,
      frontend: tobe.frontend,
      pages: orderPages(applyTobePage(ready?.pages ?? [], item), tobe.order),
      withoutScreen: tobe.withoutScreen,
      ...notesOf(tobe.notes ?? ready?.notes),
    });
    await writeTobeFrontendPlan({ ...tobe, pages: tobe.pages.filter(page => page !== item) });
    return;
  }
  const tobe = await readTobeBackendPlan(moduleName);
  if (!tobe) throw notPending(tobeBackendPlanFile(moduleName), ref);
  const ready: BackendPlanFile = await readBackendPlan(moduleName)
    ?? { schemaVersion: BACKEND_PLAN_SCHEMA_VERSION, moduleName: tobe.moduleName, answers: [], tables: [] };
  if (ref.list === 'answers') {
    const item = tobe.answers.find(row => row.answerId === ref.id);
    if (!item) throw notPending(tobeBackendPlanFile(moduleName), ref);
    await writeBackendPlan({ ...ready, answers: applyTobeAnswer(ready.answers, item) });
    await writeTobeBackendPlan({ ...tobe, answers: tobe.answers.filter(row => row !== item) });
    return;
  }
  const item = tobe.tables.find(row => row.entity === ref.id);
  if (!item) throw notPending(tobeBackendPlanFile(moduleName), ref);
  await writeBackendPlan({ ...ready, tables: applyTobeTable(ready.tables, item) });
  await writeTobeBackendPlan({ ...tobe, tables: tobe.tables.filter(row => row !== item) });
}

/** The generation of the item failed: it stays in the `tobe_`, with the reason. */
export async function blockPlanItem(moduleName: string, ref: PlanItemRef, reason: string): Promise<void> {
  const blocked = reason.trim();
  if (!blocked) throw new Error(`[l4Plan] a blocked item needs a reason: ${ref.list} '${ref.id}'.`);
  if (ref.list === 'pages') {
    const tobe = await readTobeFrontendPlan(moduleName);
    const item = tobe?.pages.find(page => page.pageId === ref.id);
    if (!tobe || !item) throw notPending(tobeFrontendPlanFile(moduleName), ref);
    item.blocked = blocked;
    await writeTobeFrontendPlan(tobe);
    return;
  }
  const tobe = await readTobeBackendPlan(moduleName);
  const item = ref.list === 'answers'
    ? tobe?.answers.find(row => row.answerId === ref.id)
    : tobe?.tables.find(row => row.entity === ref.id);
  if (!tobe || !item) throw notPending(tobeBackendPlanFile(moduleName), ref);
  item.blocked = blocked;
  await writeTobeBackendPlan(tobe);
}

/**
 * With no screen to generate, what is left of the plan (the menu order, `withoutScreen` and `notes`) goes straight to
 * the ready file. With no ready file either, the plan would be lost: that is an error.
 */
async function applyUnmarkedFrontend(plan: TobeFrontendFile): Promise<void> {
  const ready = await readFrontendPlan(plan.moduleName);
  if (!ready) {
    throw new Error(`[l4Plan] the plan of ${plan.moduleName} has no screen and there is no ${displayPath(frontendPlanFile(plan.moduleName))}: nothing would be left of it.`);
  }
  const next: FrontendPlanFile = { ...ready, pages: orderPages(ready.pages, plan.order), withoutScreen: plan.withoutScreen, ...notesOf(plan.notes) };
  if (canonicalPlanJson(next) !== canonicalPlanJson(ready)) await writeFrontendPlan(next);
}

/** No `notes` key when there is none. */
function notesOf(notes: FrontendPlanFile['notes']): Pick<FrontendPlanFile, 'notes'> {
  return notes ? { notes } : {};
}

interface PlanShape {
  schemaVersion: string;
  strings: readonly string[];
  /** List name to the key that identifies its items; '' when the items have no mark. */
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
  lists: { answers: 'answerId', tables: 'entity' },
};

function planFile(moduleName: string, shortName: string): Ns5FileInfo {
  return { ...moduleFile(moduleName), shortName, extension: '.json' };
}

async function readPlan<T>(info: Ns5FileInfo, shape: PlanShape, pending: boolean): Promise<T | null> {
  if (!fileExists(info)) return null;
  const source = await readSourceText(info);
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch (error) {
    throw unreadable(info, error instanceof Error ? error.message : String(error));
  }
  const problem = shapeProblem(value, shape, pending);
  if (problem) throw unreadable(info, problem);
  return value as T;
}

/** Only what reading and moving an item depend on; what the items say is for the check. */
function shapeProblem(value: unknown, shape: PlanShape, pending: boolean): string {
  if (!isObject(value)) return 'it is not a JSON object';
  if (value.schemaVersion !== shape.schemaVersion) return `schemaVersion must be '${shape.schemaVersion}'`;
  if (pending && value.order !== undefined && !(Array.isArray(value.order) && value.order.every(id => typeof id === 'string'))) {
    return `'order' is not a list of pageId`;
  }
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
      if (pending && item.mark !== 'new' && item.mark !== 'change' && item.mark !== 'remove') {
        return `'${name}' item '${String(item[idKey])}' has no valid mark`;
      }
    }
  }
  return '';
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

async function writeTobe(info: Ns5FileInfo, plan: TobeFrontendFile | TobeBackendFile, items: number): Promise<void> {
  if (items > 0) {
    await writeJson(info, plan);
    return;
  }
  const file = indexedFile(info);
  if (!file || file.status === 'deleted') return;
  const { deleteFile } = await import('/_102027_/l2/libStor.js');
  await deleteFile(file);
}

function unreadable(info: Ns5FileInfo, why: string): Error {
  return new Error(`[l4Plan] cannot read ${displayPath(info)}: ${why}.`);
}

function notPending(info: Ns5FileInfo, ref: PlanItemRef): Error {
  return new Error(`[l4Plan] ${ref.list} '${ref.id}' is not pending in ${displayPath(info)}.`);
}
