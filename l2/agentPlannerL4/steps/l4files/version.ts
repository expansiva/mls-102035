/// <mls fileReference="_102035_/l2/agentPlannerL4/steps/l4files/version.ts" enhancement="_blank"/>

/**
 * The conversation of a module with both definitions over a version (`/candidate <revision root>`): what
 * refuses it, what the version root receives before the first round and what leaves it when the run fails.
 * The callers set the version root first (`setModuleRoot`), so every path of the plan follows it.
 */

import { changeEffortFile, effortMasters, writeChangeEffort } from '/_102035_/l2/agentPlannerL4/helpers/plEffort.js';
import {
  candidateRootOf,
  declaredRevisionBaseId,
  loadPlRevision,
  parseRevisionRoot,
  plannerAgentPresent,
  PL_EFFORT_L1_AGENT,
  PL_EFFORT_L2_AGENT,
  releaseL4Present,
  releaseMissingRefusal,
  revisionMissingRefusal,
} from '/_102035_/l2/agentPlannerL4/helpers/plCore.js';
import { l4diffFile, runPlDiff } from '/_102035_/l2/agentPlannerL4/helpers/plDiff.js';
import {
  clearPlConversation,
  plMissingPlannersRefusal,
  plTalkAskFile,
  plTalkFile,
} from '/_102035_/l2/agentPlannerL4/steps/l4files/conversation.js';
import { untouchedOf } from '/_102035_/l2/agentPlannerL4/steps/dispatch20/agentPlDispatch.js';
import { L4_PLAN_FILES, l4PlanFileInfo, readChangeRequest } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { displayPath, fileExists, indexedFile, moduleFile, moduleFolder, readJson, readSourceText, writeJson, writeSourceText } from '/_102035_/l2/solution/fs.js';
import { readL5Project } from '/_102035_/l2/solution/lib.js';
import { planChangeEffort } from '/_102035_/l2/solution/plan/effort.js';
import { effortRedoText, type PlanEffortLists } from '/_102035_/l2/solution/plan/effortRedo.js';
import { effortListFile, effortModuleLanguage, effortTestFile, readEffortList, readEffortTest } from '/_102035_/l2/solution/plan/effortList.js';
import { blankTobePlan, readTobeBackendPlan, readTobeFrontendPlan, writeTobeBackendPlan, writeTobeFrontendPlan } from '/_102035_/l2/solution/plan/files.js';
import { BACKEND_PLAN_FILE, FRONTEND_PLAN_FILE, TOBE_BACKEND_PLAN_FILE, TOBE_FRONTEND_PLAN_FILE, type PlanChangesFile, type PlanEffortItem, type PlanFiles, type PlanTask, type PlanTobeFile } from '/_102035_/l2/solution/plan/types.js';
import type { L4Diff, L4DiffItem } from '/_102035_/l2/solution/poolPlan.js';

/** Why the plan of this version cannot be reviewed; '' when it can. Nothing is touched before this. */
export async function plL4FilesVersionRefusal(moduleName: string, candidate: string): Promise<string> {
  const revision = parseRevisionRoot(candidate);
  if (!revision) {
    return `/candidate takes the root of a sealed revision (<module>/pipeline/changes/<change>/revisions/<revision>/l4): "${candidate}" is not one, so there is no base to compare it with.`;
  }
  const missing = plMissingPlannersRefusal();
  if (missing) return missing;
  const baseId = await declaredRevisionBaseId(moduleName);
  if (baseId && !releaseL4Present(moduleName, baseId)) return releaseMissingRefusal(moduleName, baseId);
  if (!await loadPlRevision(moduleName)) return revisionMissingRefusal(moduleName, revision.changeId, revision.revisionId);
  const project = moduleFile(moduleName).project;
  const definitions = [`${FRONTEND_PLAN_FILE}.json`, `${BACKEND_PLAN_FILE}.json`] as const;
  const absent = definitions.map(name => l4PlanFileInfo(project, moduleName, name)).filter(info => !fileExists(info));
  if (absent.length) return `Module "${moduleName}" has no whole plan to review: ${absent.map(displayPath).join(', ')} is missing.`;
  // The module's own files, not the version root: the root is already selected when this runs.
  const open = await Promise.all(([
    ['l2', `${TOBE_FRONTEND_PLAN_FILE}.json`, `@@agentDefsL2 ${moduleName}`],
    ['l1', `${TOBE_BACKEND_PLAN_FILE}.json`, `@@agentDefsL1 ${moduleName} /rebuild`],
  ] as const).map(async ([level, name, command]) => {
    const info = l4PlanFileInfo(project, moduleName, name);
    if (!fileExists(info)) return '';
    const plan = await readJson<PlanTobeFile>(info);
    if (!plan || !Array.isArray(plan.tasks)) throw new Error(`${displayPath(info)} cannot be read`);
    const items = plan.tasks.filter(task => !task.failed).map(task => task.item);
    return items.length ? `${level}: ${items.join(', ')} (run ${command})` : '';
  }));
  const named = open.filter(Boolean);
  if (named.length) return `A layer of "${moduleName}" still has tasks: ${named.join('; ')}.`;
  const effortMissing = [PL_EFFORT_L2_AGENT, PL_EFFORT_L1_AGENT].filter(name => !plannerAgentPresent(name));
  if (effortMissing.length) {
    return `${effortMissing.join(' and ')} not available in this project: a version needs both effort agents.`;
  }
  try {
    await readEffortTest(moduleName);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  return '';
}

/**
 * Before the first round, in the version root: no effort and no conversation of before, the plan files that exist,
 * the `l4diff.json` of both boxes and the changes the screen side receives. The module is only read.
 * A `tobe_` that is absent is not copied: it has no task.
 */
export async function preparePlVersion(moduleName: string): Promise<void> {
  // First: an earlier effort would let `/apply` take a run that dies here as reviewed.
  const effort = indexedFile(changeEffortFile(moduleName));
  if (effort && effort.status !== 'deleted') {
    const { deleteFile } = await import('/_102027_/l2/libStor.js');
    await deleteFile(effort);
  }
  const project = moduleFile(moduleName).project;
  await clearPlConversation(moduleName);
  // A run that died may have left a list: an effort agent that writes none must not be read with it.
  await deletePlEffortLists(moduleName);
  for (const name of L4_PLAN_FILES) {
    const sourceInfo = l4PlanFileInfo(project, moduleName, name);
    const copy = l4PlanFileInfo(project, moduleFolder(moduleName), name);
    // One the module does not have must not stay from a run that died.
    if (!fileExists(sourceInfo)) await deleteIfPresent(copy);
    else await writeSourceText(copy, await readSourceText(sourceInfo));
  }
  const { items } = await runPlDiff(moduleName);
  const changes: PlanChangesFile = { round: 1, items };
  await writeJson(plTalkFile(moduleName, plTalkAskFile('l2', 1, true)), changes);
}

/** The changes of the L4 this version has, as `preparePlVersion` wrote them. */
export async function readPlVersionItems(moduleName: string): Promise<L4DiffItem[]> {
  const info = l4diffFile(moduleName, 'l1');
  const diff = await readJson<L4Diff>(info);
  if (!diff || !Array.isArray(diff.items)) throw new Error(`[l4files] cannot read ${displayPath(info)}: it has no 'items'.`);
  return diff.items;
}

/**
 * The two lists become the tasks of the version's `tobe_`: the items of the list, plus the close tasks with
 * `failed` the list does not have. `server` is a task of `tobe_backend.json`. A missing `tobe_` has no task
 * and no note. Notes of a file that is there stay.
 */
export async function joinPlEffortLists(moduleName: string): Promise<PlanEffortLists> {
  const [l2, l1, screens, server] = await Promise.all([
    readEffortList(moduleName, 'l2'),
    readEffortList(moduleName, 'l1'),
    readTobeFrontendPlan(moduleName),
    readTobeBackendPlan(moduleName),
  ]);
  const screenPlan = screens ?? blankTobePlan(moduleName);
  const serverPlan = server ?? blankTobePlan(moduleName);
  await writeTobeFrontendPlan({ ...screenPlan, tasks: tasksFromList(screenPlan.tasks, l2.items) });
  await writeTobeBackendPlan({ ...serverPlan, tasks: tasksFromList(serverPlan.tasks, l1.items) });
  return { l2, l1 };
}

/** The closing line of a version that ran the two effort agents, in the module language. */
export async function plEffortRedoText(moduleName: string, lists: PlanEffortLists): Promise<string> {
  return effortRedoText(lists, await effortModuleLanguage(moduleName));
}

/** After `changeEffort.json`. The test file is the module's; the two lists leave with the conversation. */
export async function dropPlEffortFiles(moduleName: string): Promise<void> {
  await deleteIfPresent(effortTestFile(moduleName));
  await deletePlEffortLists(moduleName);
}

async function deletePlEffortLists(moduleName: string): Promise<void> {
  await deleteIfPresent(effortListFile(moduleName, 'l2'));
  await deleteIfPresent(effortListFile(moduleName, 'l1'));
}

/** `pool/l4/changeEffort.json` of the version, from the tasks the conversation left: what `/apply` reads. */
export async function writePlVersionEffort(
  moduleName: string,
  files: PlanFiles,
  items: L4DiffItem[],
  lists?: PlanEffortLists,
): Promise<void> {
  const revision = await loadPlRevision(moduleName);
  if (!revision) throw new Error(`[l4files] ${displayPath(moduleFile(moduleName))} is of no sealed revision: the effort was not written.`);
  const request = await readChangeRequest(moduleFile(moduleName).project, moduleName);
  const file = planChangeEffort({
    moduleName,
    frontend: files.frontend.frontend,
    base: { baseId: revision.baseId, revisionId: revision.revisionId, candidateRoot: candidateRootOf(moduleName) },
    requestText: request?.text ?? '',
    masters: effortMasters(await readL5Project(), 'l5/project.json'),
    items,
    screenTasks: files.tobeFrontend.tasks,
    serverTasks: files.tobeBackend.tasks,
    openFailed: await openFailedItems(moduleName),
  });
  const untouched = await untouchedOf(moduleName, file.perItem.flatMap(row => row.answers));
  await writeChangeEffort(moduleName, { ...file, untouched, ...(lists ? { lists } : {}) });
}

/** The items of the list, plus the close tasks with `failed` the list does not have. The same for both layers. */
function tasksFromList(close: readonly PlanTask[], items: readonly PlanEffortItem[]): PlanTask[] {
  const named = new Set(items.map(item => item.item));
  const failed = new Map(close.flatMap(task => task.failed ? [[task.item, task.failed] as const] : []));
  return [
    ...items.map(item => ({ item: item.item, do: item.do, why: item.why, ...(failed.has(item.item) ? { failed: failed.get(item.item) } : {}) })),
    ...close.filter(task => !!task.failed && !named.has(task.item)),
  ];
}

async function deleteIfPresent(info: Parameters<typeof indexedFile>[0]): Promise<void> {
  const file = indexedFile(info);
  if (!file || file.status === 'deleted') return;
  const { deleteFile } = await import('/_102027_/l2/libStor.js');
  await deleteFile(file);
}

/** The items of the module's two `tobe_` with `failed`: what was open before this conversation. */
async function openFailedItems(moduleName: string): Promise<Set<string>> {
  const project = moduleFile(moduleName).project;
  const sides = await Promise.all(([`${TOBE_FRONTEND_PLAN_FILE}.json`, `${TOBE_BACKEND_PLAN_FILE}.json`] as const)
    .map(name => readJson<PlanTobeFile>(l4PlanFileInfo(project, moduleName, name))));
  return new Set(sides.flatMap(side => side?.tasks ?? []).filter(task => !!task.failed).map(task => task.item));
}

/** A run that did not end leaves no plan in the version: `/apply` refuses it as not reviewed. */
export async function dropPlVersionPlan(moduleName: string): Promise<void> {
  const project = moduleFile(moduleName).project;
  const root = moduleFolder(moduleName);
  if (!parseRevisionRoot(root)) return;
  for (const name of L4_PLAN_FILES) {
    const file = indexedFile(l4PlanFileInfo(project, root, name));
    if (!file || file.status === 'deleted') continue;
    const { deleteFile } = await import('/_102027_/l2/libStor.js');
    await deleteFile(file);
  }
}


