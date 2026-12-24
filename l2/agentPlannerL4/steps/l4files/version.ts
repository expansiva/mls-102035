/// <mls fileReference="_102035_/l2/agentPlannerL4/steps/l4files/version.ts" enhancement="_blank"/>

/**
 * The conversation of a module with the four plan files over a version (`/candidate <revision root>`): what
 * refuses it, what the version root receives before the first round and what leaves it when the run fails.
 * The callers set the version root first (`setModuleRoot`), so every path of the plan follows it.
 */

import {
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
import { moduleLayerFinished } from '/_102035_/l2/solution/candidate/implementationReadiness.js';
import { L4_PLAN_FILES, l4PlanFileInfo } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { displayPath, fileExists, indexedFile, moduleFile, moduleFolder, readJson, readSourceText, writeJson, writeSourceText } from '/_102035_/l2/solution/fs.js';
import { readTobeBackendPlan, readTobeFrontendPlan, writeTobeBackendPlan, writeTobeFrontendPlan } from '/_102035_/l2/solution/plan/files.js';
import { PLAN_MENU_ITEM, planPageItem, type PlanChangesFile, type PlanTobeFile } from '/_102035_/l2/solution/plan/types.js';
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
  return absent.length ? `Module "${moduleName}" has no whole plan to review: ${absent.map(displayPath).join(', ')} is missing.` : '';
}

/**
 * Before the first round, in the version root: no earlier conversation, the four files of the module, the
 * `tobe_` without the notes and without the tasks already done, the `l4diff.json` of both boxes and the changes
 * the screen side receives. The module is only read.
 */
export async function preparePlVersion(moduleName: string): Promise<void> {
  await clearPlConversation(moduleName);
  const project = moduleFile(moduleName).project;
  for (const name of L4_PLAN_FILES) {
    const source = await readSourceText(l4PlanFileInfo(project, moduleName, name));
    await writeSourceText(l4PlanFileInfo(project, moduleFolder(moduleName), name), source);
  }
  const [screens, server] = await Promise.all([readTobeFrontendPlan(moduleName), readTobeBackendPlan(moduleName)]);
  const done = {
    screens: moduleLayerFinished(project, 2, moduleName),
    server: moduleLayerFinished(project, 1, moduleName),
  };
  if (screens) await writeTobeFrontendPlan(openTasks(screens, done));
  if (server) await writeTobeBackendPlan(openTasks(server, done));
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

/** A task is done when its layer is finished; one with `failed` was not done. The notes are of their conversation. */
function openTasks(plan: PlanTobeFile, done: { screens: boolean; server: boolean }): PlanTobeFile {
  const tasks = plan.tasks.filter(task => {
    const screen = task.item === PLAN_MENU_ITEM || task.item.startsWith(planPageItem(''));
    return !!task.failed || !(screen ? done.screens : done.server);
  });
  return { ...plan, tasks, notes: [] };
}
