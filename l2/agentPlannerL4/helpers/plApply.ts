/// <mls fileReference="_102035_/l2/agentPlannerL4/helpers/plApply.ts" enhancement="_blank"/>

import { getUserId } from '/_102025_/l2/collabMessagesHelper.js';
import { applyL4Revision } from '/_102035_/l2/solution/candidate/moduleApply.js';
import { l4PlanFileInfo } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { logAppliedRegisters } from '/_102035_/l2/agentPlannerL4/helpers/plAppliedLog.js';
import { existingModuleName } from '/_102035_/l2/agentPlannerL4/helpers/plCore.js';
import { approveImproveRoundForApply } from '/_102035_/l2/solution/improve/commandVerdict.js';
import { fileExists, moduleFile, readDefsJson, readSourceText } from '/_102035_/l2/solution/fs.js';
import { planServerRedo } from '/_102035_/l2/solution/plan/marks.js';
import type { PlanTask } from '/_102035_/l2/solution/plan/types.js';
import type { Ns5ModuleArtifact } from '/_102035_/l2/solution/types.js';

export interface PlApplyDependencies {
  /** The sender of the message that brought the command, or the owner of its task: who ran the command. */
  ownerId?: string;
  /** The user id this session keeps locally. Read only when the command carries no owner. No network lookup. */
  localUserId?: () => string | null;
  apply?: typeof applyL4Revision;
  approveImprove?: typeof approveImproveRoundForApply;
  project?: number;
}

function localUser(): string | null {
  try { return getUserId(); }
  catch (error) {
    console.error('[agentPlannerL4] no local user id', error);
    return null;
  }
}

/**
 * `/apply`: the "Apply" button of the New Release screen without the screen. Answers `applied: {…}` or `refused: <why>`.
 * Who accepts is who ran the command: the owner the command came with, else the local user id; never looked up on the network.
 */
export async function plApplyText(moduleToken: string, dependencies: PlApplyDependencies = {}): Promise<string> {
  const moduleName = existingModuleName(moduleToken);
  if (!moduleName) return `refused: module "${moduleToken}" does not exist in l4/.`;
  const acceptedBy = (dependencies.ownerId || '').trim() || ((dependencies.localUserId ?? localUser)() || '').trim();
  if (!acceptedBy) return 'refused: it was not possible to know who accepts: the command carries no owner and there is no local user id.';
  const project = dependencies.project ?? Number(mls.actualProject || 0);
  try {
    await (dependencies.approveImprove ?? approveImproveRoundForApply)(project, moduleName, acceptedBy);
    const result = await (dependencies.apply ?? applyL4Revision)(project, moduleName, acceptedBy);
    // The version is applied: a log that cannot be written is said with it, not as a refusal.
    let logNotWritten = '';
    try {
      await logAppliedRegisters(moduleName);
    } catch (error) {
      console.error('[agentPlannerL4] applied; the log was not written', error);
      logNotWritten = error instanceof Error ? error.message : String(error);
    }
    const redo = await versionServerRedo(moduleName, result.changeId, result.revisionId);
    const applied = `applied: ${JSON.stringify({ moduleName, ...result, ...(logNotWritten ? { logNotWritten } : {}) })}`;
    return redo ? `${applied} ${redo}.` : applied;
  } catch (error) {
    console.error('[agentPlannerL4] apply refused', error);
    return `refused: ${error instanceof Error ? error.message : String(error)}`;
  }
}

/** The version's `tobe_backend`, after it was applied. Missing or unreadable: no notice, and `/apply` still applied. */
async function versionServerRedo(moduleName: string, changeId: string, revisionId: string): Promise<string> {
  const project = Number(mls.actualProject || 0);
  const info = l4PlanFileInfo(project, `${moduleName}/pipeline/changes/${changeId}/revisions/${revisionId}/l4`, 'tobe_backend.json');
  let tasks: PlanTask[] = [];
  try {
    if (!fileExists(info)) return '';
    const value = JSON.parse(await readSourceText(info)) as { tasks?: PlanTask[] };
    tasks = Array.isArray(value.tasks) ? value.tasks : [];
  } catch (error) {
    console.error('[agentPlannerL4] the server redo notice was not read', error);
    return '';
  }
  let language = '';
  try {
    language = (await readDefsJson<Ns5ModuleArtifact>(moduleFile(moduleName)))?.userLanguage ?? '';
  } catch (error) {
    console.error('[agentPlannerL4] the module language was not read; the server notice goes in English', error);
  }
  return planServerRedo(tasks, language);
}
