/// <mls fileReference="_102035_/l2/agentPlannerL4/helpers/plApply.ts" enhancement="_blank"/>

import { getUserId } from '/_102025_/l2/collabMessagesHelper.js';
import { applyL4Revision } from '/_102035_/l2/solution/candidate/moduleApply.js';
import { logAppliedRegisters } from '/_102035_/l2/agentPlannerL4/helpers/plAppliedLog.js';
import { existingModuleName } from '/_102035_/l2/agentPlannerL4/helpers/plCore.js';
import { approveImproveRoundForApply } from '/_102035_/l2/solution/improve/commandVerdict.js';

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
    return `applied: ${JSON.stringify({ moduleName, ...result, ...(logNotWritten ? { logNotWritten } : {}) })}`;
  } catch (error) {
    console.error('[agentPlannerL4] apply refused', error);
    return `refused: ${error instanceof Error ? error.message : String(error)}`;
  }
}
