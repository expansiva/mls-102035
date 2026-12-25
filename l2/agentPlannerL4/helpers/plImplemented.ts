/// <mls fileReference="_102035_/l2/agentPlannerL4/helpers/plImplemented.ts" enhancement="_blank"/>

import { replaceLogLines } from '/_102035_/l2/solution/log/store.js';
import { PL_AGENT_NAME } from '/_102035_/l2/agentPlannerL4/helpers/plCore.js';
import { PL_LOG_ITEM, plLogTexts } from '/_102035_/l2/agentPlannerL4/helpers/plLog.js';
import { getUserId } from '/_102025_/l2/collabMessagesHelper.js';
import {
  implementationCommands, readL4Implementation, withL4ImplementationWriter,
  type L4ImplementationPhase, type L4ImplementationRecord,
} from '/_102035_/l2/solution/candidate/moduleImplementation.js';
import { compactModuleApplication, diffModuleLayers } from '/_102035_/l2/solution/candidate/moduleLayers.js';
import { readActiveL4Change } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import {
  archiveAppliedVersions, archiveCreationRelease, checkCreationRelease, hasL4Plan, pendingConfirmedChanges,
  type ClosedRelease,
} from '/_102035_/l2/solution/candidate/releaseArchive.js';
import { recordClose } from '/_102035_/l2/solution/candidate/closePendencies.js';
import { completeL4Implementation } from '/_102035_/l2/solution/candidate/tobeCompletion.js';
import { implementationReadiness, type ReadinessInput, type ReadinessVerdict } from '/_102035_/l2/solution/candidate/implementationReadiness.js';
import { closeConfirmedImproveRound } from '/_102035_/l2/solution/improve/closeConfirmed.js';
import { existingModuleName } from '/_102035_/l2/agentPlannerL4/helpers/plCore.js';

export interface PlImplementedDependencies {
  /** The sender of the message that brought the command, or the owner of its task: who ran the command. */
  ownerId?: string;
  /** The user id this session keeps locally. Read only when the command carries no owner. No network lookup. */
  localUserId?: () => string | null;
  project?: number;
  now?: () => string;
  read?: typeof readL4Implementation;
  write?: typeof withL4ImplementationWriter;
  active?: typeof readActiveL4Change;
  diff?: typeof diffModuleLayers;
  compact?: typeof compactModuleApplication;
  complete?: typeof completeL4Implementation;
  /** Same Improve closure the screen runs after the change is confirmed. No linked round leaves history unchanged. */
  closeImprove?: typeof closeConfirmedImproveRound;
  /** Reads the pipeline file for a command-list 2 phase. A record without `commandList: 2` is `done` and `verified: false`. */
  readiness?: (input: ReadinessInput) => Promise<ReadinessVerdict>;
  /** Writes in the L4 log what no log tells and counts what stays pending. A layer with no defs adds nothing. */
  pendencies?: typeof recordClose;
}

function localUser(): string | null {
  try { return getUserId(); }
  catch (error) {
    console.error('[agentPlannerL4] no local user id', error);
    return null;
  }
}

function pendingIndexes(record: L4ImplementationRecord, commandCount: number): number[] {
  return Array.from({ length: commandCount }, (_, index) => index)
    .filter(index => !record.phases.some(phase => phase.name === `runAgents:${index}` && phase.status === 'done'));
}

const NO_CONFIRMER = 'refused: it was not possible to know who confirms: the command carries no owner and there is no local user id.';

function confirmer(dependencies: PlImplementedDependencies): string {
  return (dependencies.ownerId || '').trim() || ((dependencies.localUserId ?? localUser)() || '').trim();
}

/** `/implemented` of a module with a plan and no open change. Without `/confirm` it only says. */
async function closeWithoutChange(project: number, moduleName: string, confirm: boolean, dependencies: PlImplementedDependencies): Promise<string> {
  const command = `@@agentPlannerL4 ${moduleName} /implemented /confirm`;
  const pending = await pendingConfirmedChanges(project, moduleName);
  if (pending.length) {
    if (!confirm) return `pending: the applied version of "${moduleName}" was not closed. To close it: ${command}`;
    const closeImprove = dependencies.closeImprove ?? closeConfirmedImproveRound;
    for (const change of pending) await closeImprove(project, moduleName, change.changeId, change.revisionId);
    const release = await archiveAppliedVersions(project, moduleName);
    let logNotWritten = '';
    try {
      await logNotClosed(project, moduleName, '');
    } catch (error) {
      console.error('[agentPlannerL4] the version was closed; the log was not written', error);
      logNotWritten = error instanceof Error ? error.message : String(error);
    }
    return `implemented: ${JSON.stringify({ moduleName, completed: true, release, ...(logNotWritten ? { logNotWritten } : {}) })}`;
  }
  const check = await checkCreationRelease(project, moduleName);
  const failed = check.failed.length ? ` With a failure, they stay in tobe_: ${check.failed.join(', ')}.` : '';
  if (!check.open) return `refused: l4.implemented_nothing_to_close: the tobe_ of "${moduleName}" has nothing to close.${failed}`;
  if (check.missing.length) return `refused: l4.implemented_not_finished: ${check.missing.join('; ')}. Nothing was written.${failed}`;
  const stillOpen = check.pending ? ` With ${check.pending} pending: ${check.lines.map(line => line.item).join(', ')}.` : '';
  if (!confirm) return `pending: the creation of "${moduleName}" can be closed.${failed}${stillOpen}\nTo close it: ${command}`;
  const by = confirmer(dependencies);
  if (!by) return NO_CONFIRMER;
  const release = await archiveCreationRelease(project, moduleName, by, (dependencies.now ?? (() => new Date().toISOString()))());
  const left = release.stayed.length ? ` Files left in pipeline/: ${release.stayed.join(', ')}.` : '';
  return `implemented: ${JSON.stringify({ moduleName, origin: 'creation', confirmedBy: by, completed: true, pending: release.pending, lines: release.lines, release })}${failed}${left}`;
}

/**
 * `/implemented`: what the New Release screen does when the agents of an applied change have finished, with no screen.
 * Without `/confirm` it only lists the commands still pending. With `/confirm` it records each pending command as a phase
 * done. On command list 2 the pipeline file has to say the phase is done; otherwise the command is refused and nothing is
 * written. An older record stays a declaration by the operator. It then compacts the application and completes the change,
 * in the order the screen does. It runs no agent: the operator runs the commands first. A module with the four plan
 * files then has the version closed in `releases/`; with no open change, this command closes its creation.
 */
export async function plImplementedText(moduleToken: string, confirm: boolean, dependencies: PlImplementedDependencies = {}): Promise<string> {
  const moduleName = existingModuleName(moduleToken);
  if (!moduleName) return `refused: module "${moduleToken}" does not exist in l4/.`;
  const project = dependencies.project ?? Number(mls.actualProject || 0);
  const now = dependencies.now ?? (() => new Date().toISOString());
  try {
    const record = await (dependencies.read ?? readL4Implementation)(project, moduleName);
    if (!record) {
      // A module with a plan and no open change closes here: an applied version left behind, or the creation.
      if (!hasL4Plan(project, moduleName) || await (dependencies.active ?? readActiveL4Change)(project, moduleName)) {
        return 'refused: l4.implemented_no_applied_change';
      }
      return await closeWithoutChange(project, moduleName, confirm, dependencies);
    }
    const commands = implementationCommands(record, project, moduleName);
    if (!commands.length) return 'refused: l4.implemented_nothing_pending';
    const unresolved = record.phases.find(phase => phase.status === 'failed' || phase.status === 'running');
    if (unresolved) return `refused: l4.implemented_phase_unresolved: ${unresolved.name} is ${unresolved.status}`;
    const pending = pendingIndexes(record, commands.length);
    if (!confirm) {
      return `pending: ${JSON.stringify({ moduleName, changeId: record.changeId, commands: pending.map(index => ({ index, agent: commands[index].agent, command: commands[index].command })) })}\n`
        + `Run them, then: @@agentPlannerL4 ${moduleName} /implemented /confirm`;
    }
    const by = confirmer(dependencies);
    if (!by) return NO_CONFIRMER;
    const change = await (dependencies.active ?? readActiveL4Change)(project, moduleName);
    if (!change || change.changeId !== record.changeId) return 'refused: l4.implemented_no_applied_change';
    const readiness = dependencies.readiness ?? implementationReadiness;
    const verdicts: Array<Extract<ReadinessVerdict, { state: 'done' }>> = [];
    for (const index of pending) {
      const verdict = await readiness({ project, moduleName, record, index });
      if (verdict.state !== 'done') {
        const item = commands[index];
        return `refused: l4.implemented_not_ready: runAgents:${index} ${item.agent} ${item.command} is ${verdict.state}: ${verdict.reason}`;
      }
      verdicts.push(verdict);
    }
    const changedDefs = record.initial ? undefined
      : (await (dependencies.diff ?? diffModuleLayers)(project, moduleName, change.baseId)).map(({ path, status, level }) => ({ path, status, level }));
    // Before the phases: a log that cannot be read or written refuses with nothing recorded.
    const { pending: open, lines } = await (dependencies.pendencies ?? recordClose)(project, moduleName, [2, 1]);
    await (dependencies.write ?? withL4ImplementationWriter)(project, moduleName, async (_current, save) => {
      for (const [offset, index] of pending.entries()) {
        const time = now();
        const verdict = verdicts[offset];
        const phase: L4ImplementationPhase = {
          name: `runAgents:${index}`, agent: commands[index].agent, command: commands[index].command, attempt: 1,
          taskId: '', threadId: '', messageId: '', status: 'done', startedAt: time, endedAt: time,
          report: verdict.verified
            ? 'verified by the pipeline file'
            : `recorded by command (${by}): the operator declared this command run`,
          ...(changedDefs ? { changedDefs } : {}),
        };
        await save(phase);
      }
    });
    await (dependencies.compact ?? compactModuleApplication)(project, moduleName, record.changeId, record.revisionId);
    await (dependencies.complete ?? completeL4Implementation)(project, moduleName, record.changeId, record.revisionId, by);
    const planned = hasL4Plan(project, moduleName);
    let release: ClosedRelease | null = null;
    let releaseNotClosed = '';
    try {
      await (dependencies.closeImprove ?? closeConfirmedImproveRound)(project, moduleName, record.changeId, record.revisionId);
      if (planned) release = await archiveAppliedVersions(project, moduleName);
    } catch (error) {
      if (!planned) throw error;
      console.error('[agentPlannerL4] the change is completed; the version was not closed', error);
      releaseNotClosed = `${error instanceof Error ? error.message : String(error)}. Nothing more was cleaned; run @@agentPlannerL4 ${moduleName} /implemented /confirm again`;
    }
    let logNotWritten = '';
    if (planned) {
      try {
        await logNotClosed(project, moduleName, releaseNotClosed);
      } catch (error) {
        console.error('[agentPlannerL4] the change is completed; the log was not written', error);
        logNotWritten = error instanceof Error ? error.message : String(error);
      }
    }
    // Information, not a refusal: a phase with no receipt may be an agent that cleaned its folder or one that never ran.
    const withoutReceipt = verdicts.filter(verdict => !verdict.verified).length;
    return `implemented: ${JSON.stringify({ moduleName, changeId: record.changeId, revisionId: record.revisionId, confirmedBy: by, recorded: pending, completed: true,
      ...(changedDefs ? { changedDefs: changedDefs.length } : {}), phasesWithoutReceipt: withoutReceipt, pending: open, lines,
      ...(release ? { release } : {}), ...(releaseNotClosed ? { releaseNotClosed } : {}), ...(logNotWritten ? { logNotWritten } : {}) })}`;
  } catch (error) {
    console.error('[agentPlannerL4] implemented refused', error);
    return `refused: ${error instanceof Error ? error.message : String(error)}`;
  }
}

/** The line that says the version was left open; it leaves when a later `/implemented` closes it. */
async function logNotClosed(project: number, moduleName: string, why: string): Promise<void> {
  const item = `${PL_LOG_ITEM}:release`;
  const lines = why ? [{
    type: 'warning' as const, agent: PL_AGENT_NAME, item, what: (await plLogTexts(moduleName)).notClosed,
    where: `l4/${moduleName}`, why, todo: 'again' as const,
  }] : [];
  await replaceLogLines(project, moduleName, 'l4', PL_AGENT_NAME, item, lines);
}
