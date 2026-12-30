/// <mls fileReference="_102035_/l2/solution/plan/effortList.ts" enhancement="_blank"/>

/**
 * What the two effort agents share. The list itself is built inside each agent.
 * Reads the four plan files and the L4 changes at the version root (`moduleFolder`),
 * the module's `l4/<m>/tobe/effortTest.json` (never the version root), and `pool/<side>/effortList.json`.
 */

import {
  displayPath,
  fileExists,
  moduleFile,
  moduleFolder,
  normalizeModuleName,
  readDefsJson,
  readJson,
  readSourceText,
  writeJson,
  type Ns5FileInfo,
} from '/_102035_/l2/solution/fs.js';
import { asEffortList } from '/_102035_/l2/solution/gates/changeEffort/gate.js';
import { planTexts } from '/_102035_/l2/solution/plan/marks.js';
import {
  readBackendPlan,
  readFrontendPlan,
  blankTobePlan,
  readTobeBackendPlan,
  readTobeFrontendPlan,
} from '/_102035_/l2/solution/plan/files.js';
import {
  type BackendPlanFile,
  type FrontendPlanFile,
  type PlanEffortList,
  type PlanEffortTestFile,
  type TobeBackendFile,
  type TobeFrontendFile,
} from '/_102035_/l2/solution/plan/types.js';
import type { L4Diff, L4DiffItem } from '/_102035_/l2/solution/poolPlan.js';
import type { Ns5ModuleArtifact } from '/_102035_/l2/solution/types.js';

export interface PlanEffortVersion {
  frontend: FrontendPlanFile | null;
  backend: BackendPlanFile | null;
  tobeFrontend: TobeFrontendFile | null;
  tobeBackend: TobeBackendFile | null;
  changes: L4DiffItem[];
}

/** `pool/<box>/web/l4diff.json`. Both boxes are written alike; the version reads `l1`. */
export function l4diffFile(moduleName: string, box: 'l1' | 'l2'): Ns5FileInfo {
  const base = moduleFile(moduleName);
  return { project: base.project, level: 4, folder: `${base.folder}/pool/${box}/web`, shortName: 'l4diff', extension: '.json' };
}

/** `l4/<m>/tobe/effortTest.json` on the module, even when the version root is redirected. */
export function effortTestFile(moduleName: string): Ns5FileInfo {
  const base = moduleFile(moduleName);
  return {
    project: base.project,
    level: 4,
    folder: `${normalizeModuleName(moduleName)}/tobe`,
    shortName: 'effortTest',
    extension: '.json',
  };
}

export function effortListFile(moduleName: string, side: 'l2' | 'l1'): Ns5FileInfo {
  const base = moduleFile(moduleName);
  return { project: base.project, level: 4, folder: `${base.folder}/pool/${side}`, shortName: 'effortList', extension: '.json' };
}

/** Every change, `<op> <changeId>`, separated by `; `. */
export function effortWhy(changes: readonly L4DiffItem[]): string {
  return changes.map(item => `${item.op} ${item.changeId}`).join('; ');
}

/** The plan files and the L4 changes at the version root. A `tobe_` that is absent beside its definition has no task. */
export async function readEffortVersion(moduleName: string): Promise<PlanEffortVersion> {
  const [frontend, backend, tobeFrontend, tobeBackend, changes] = await Promise.all([
    readFrontendPlan(moduleName),
    readBackendPlan(moduleName),
    readTobeFrontendPlan(moduleName),
    readTobeBackendPlan(moduleName),
    readVersionChanges(moduleName),
  ]);
  return {
    frontend,
    backend,
    tobeFrontend: tobeFrontend ?? (frontend ? blankTobePlan(moduleName) : null),
    tobeBackend: tobeBackend ?? (backend ? blankTobePlan(moduleName) : null),
    changes,
  };
}

/** Absent file is `null`. Unreadable, or a missing `l2` or `l1`, throws in the module language and names which. */
export async function readEffortTest(moduleName: string): Promise<PlanEffortTestFile | null> {
  const info = effortTestFile(moduleName);
  if (!fileExists(info)) return null;
  const texts = planTexts(await effortModuleLanguage(moduleName));
  let value: unknown;
  try {
    value = JSON.parse(await readSourceText(info)) as unknown;
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    throw new Error(texts.effortTestCannotRead.replace('{path}', displayPath(info)).replace('{why}', why));
  }
  if (!isRecord(value)) {
    throw new Error(texts.effortTestCannotRead.replace('{path}', displayPath(info)).replace('{why}', 'it is not a JSON object'));
  }
  for (const key of ['l2', 'l1'] as const) {
    if (!(key in value)) throw new Error(texts.effortTestMissingKey.replace('{key}', key));
    const list = value[key];
    if (!Array.isArray(list) || list.some(row => typeof row !== 'string')) {
      throw new Error(texts.effortTestCannotRead.replace('{path}', displayPath(info)).replace('{why}', `'${key}' is not a list of strings`));
    }
  }
  return { l2: value.l2 as string[], l1: value.l1 as string[] };
}

export async function readEffortList(moduleName: string, side: 'l2' | 'l1'): Promise<PlanEffortList> {
  const info = effortListFile(moduleName, side);
  const value = await readJson<unknown>(info);
  if (!fileExists(info) || value === null) throw unreadable(info, 'it is missing or is not JSON');
  try {
    return asEffortList(value, side);
  } catch (error) {
    throw unreadable(info, error instanceof Error ? error.message : String(error));
  }
}

export async function writeEffortList(moduleName: string, list: PlanEffortList): Promise<void> {
  asEffortList(list, list.side);
  await writeJson(effortListFile(moduleName, list.side), list);
}

async function readVersionChanges(moduleName: string): Promise<L4DiffItem[]> {
  const info = l4diffFile(moduleName, 'l1');
  if (!fileExists(info)) throw unreadable(info, 'it is missing');
  const diff = await readJson<L4Diff>(info);
  if (!diff || !Array.isArray(diff.items)) throw unreadable(info, "it has no 'items'");
  for (const item of diff.items) {
    if (!isRecord(item) || typeof item.op !== 'string' || typeof item.changeId !== 'string') {
      throw unreadable(info, "an item has no 'op' and 'changeId'");
    }
  }
  return diff.items;
}

export async function effortModuleLanguage(moduleName: string): Promise<string> {
  const base = moduleFile(moduleName);
  const info: Ns5FileInfo = {
    project: base.project,
    level: 4,
    folder: normalizeModuleName(moduleName),
    shortName: 'module',
    extension: '.defs.ts',
  };
  const module = await readDefsJson<Ns5ModuleArtifact>(info);
  return module?.userLanguage ?? '';
}

function unreadable(info: Ns5FileInfo, why: string): Error {
  return new Error(`[l4Plan] cannot read ${displayPath(info)}: ${why}.`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
