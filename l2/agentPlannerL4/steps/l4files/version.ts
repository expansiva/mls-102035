/// <mls fileReference="_102035_/l2/agentPlannerL4/steps/l4files/version.ts" enhancement="_blank"/>

/**
 * The conversation of a module with the four plan files over a version (`/candidate <revision root>`): what
 * refuses it, what the version root receives before the first round and what leaves it when the run fails.
 * The callers set the version root first (`setModuleRoot`), so every path of the plan follows it.
 */

import { readContractRules } from '/_102020_/l2/helpers/contractRules.js';
import { changeEffortFile, effortMasters, writeChangeEffort } from '/_102035_/l2/agentPlannerL4/helpers/plEffort.js';
import {
  candidateRootOf,
  declaredRevisionBaseId,
  loadPlRevision,
  parseRevisionRoot,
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
import { moduleLayerFinished, moduleLayerHalfDone } from '/_102035_/l2/solution/candidate/implementationReadiness.js';
import { L4_PLAN_FILES, l4PlanFileInfo, readChangeRequest } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { displayPath, fileExists, indexedFile, moduleFile, moduleFolder, readJson, readSourceText, writeJson, writeSourceText } from '/_102035_/l2/solution/fs.js';
import { readL5Project } from '/_102035_/l2/solution/lib.js';
import { planChangeEffort } from '/_102035_/l2/solution/plan/effort.js';
import { readTobeBackendPlan, readTobeFrontendPlan, writeTobeBackendPlan, writeTobeFrontendPlan } from '/_102035_/l2/solution/plan/files.js';
import { PLAN_MENU_ITEM, planPageItem, type PlanChangesFile, type PlanFiles, type PlanTobeFile } from '/_102035_/l2/solution/plan/types.js';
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
  const absent = L4_PLAN_FILES.map(name => l4PlanFileInfo(project, moduleName, name)).filter(info => !fileExists(info));
  if (absent.length) return `Module "${moduleName}" has no whole plan to review: ${absent.map(displayPath).join(', ')} is missing.`;
  const half = ([2, 1] as const).filter(level => moduleLayerHalfDone(project, level, moduleName))
    .map(level => `l${level}/${moduleName}/ has files and still has pipeline/agentDefsL${level}`);
  return half.length ? `A layer of "${moduleName}" is half done: ${half.join('; ')}. Finish it before reviewing a version.` : '';
}

/**
 * Before the first round, in the version root: no effort and no conversation of before, the four files of the module, the
 * `tobe_` without the notes and without the tasks already done, the `l4diff.json` of both boxes and the changes
 * the screen side receives. The module is only read.
 */
export async function preparePlVersion(moduleName: string): Promise<void> {
  // First: an earlier effort would let `/apply` take a run that dies here as reviewed.
  const effort = indexedFile(changeEffortFile(moduleName));
  if (effort && effort.status !== 'deleted') {
    const { deleteFile } = await import('/_102027_/l2/libStor.js');
    await deleteFile(effort);
  }
  const project = moduleFile(moduleName).project;
  // Read here only for a contract that cannot be read to stop the run before the paid conversation.
  await readContractRules({ project, module: moduleName });
  await clearPlConversation(moduleName);
  for (const name of L4_PLAN_FILES) {
    const source = await readSourceText(l4PlanFileInfo(project, moduleName, name));
    await writeSourceText(l4PlanFileInfo(project, moduleFolder(moduleName), name), source);
  }
  const [screens, server] = await Promise.all([readTobeFrontendPlan(moduleName), readTobeBackendPlan(moduleName)]);
  const done = {
    screens: moduleLayerFinished(project, 2, moduleName),
    server: moduleLayerFinished(project, 1, moduleName),
  };
  if (screens) await writeTobeFrontendPlan(openTasks(screens, done.screens));
  if (server) await writeTobeBackendPlan(openTasks(server, done.server));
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

/** `pool/l4/changeEffort.json` of the version, from the tasks the conversation left: what `/apply` reads. */
export async function writePlVersionEffort(
  moduleName: string,
  files: PlanFiles,
  items: L4DiffItem[],
  touched: Readonly<Record<string, string>>,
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
    touched,
    openFailed: await openFailedItems(moduleName),
  });
  const untouched = await untouchedOf(moduleName, file.perItem.flatMap(row => row.answers));
  await writeChangeEffort(moduleName, { ...file, untouched });
}

/** The items of the module's two `tobe_` with `failed`: what was open before this conversation. */
async function openFailedItems(moduleName: string): Promise<Set<string>> {
  const project = moduleFile(moduleName).project;
  const sides = await Promise.all((['tobe_frontend.json', 'tobe_backend.json'] as const)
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

/**
 * A task is done when the layer of its file is finished (a `register:` is in both); one with `failed` was not
 * done. The notes are of their conversation.
 */
function openTasks(plan: PlanTobeFile, done: boolean): PlanTobeFile {
  const tasks = plan.tasks.filter(task => !!task.failed || !done);
  return { ...plan, tasks, notes: [] };
}
