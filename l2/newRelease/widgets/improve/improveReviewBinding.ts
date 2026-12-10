/// <mls fileReference="_102035_/l2/newRelease/widgets/improve/improveReviewBinding.ts" enhancement="_blank"/>

/**
 * Canonical link from a started or resumed review run to the Improve receipt.
 * R0 comes only from the sealed improvePrompt. This helper does not publish,
 * start a run, or call an agent.
 */

import { readSealedL4Candidate } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import {
  bindImproveRound,
  findImprovePostPromptRevision,
  readImproveRequestProgress,
  readImproveRoundBinding,
  type ImproveRoundBinding,
  type ImproveRoundRef,
} from '/_102035_/l2/solution/improve/round.js';

export interface ImproveReviewRunIdentity {
  project: number;
  moduleName: string;
  changeId: string;
  inputRevisionId: string;
  runId: string;
}

export type ImproveReviewBindingResult =
  | { status: 'common' }
  | { status: 'bound'; binding: ImproveRoundBinding };

/** Bind the given run when its input revision carries an Improve seal. A manual seal returns the common case and writes nothing. */
export async function bindImproveReviewRun(identity: ImproveReviewRunIdentity): Promise<ImproveReviewBindingResult> {
  const roundRef: ImproveRoundRef = {
    project: identity.project,
    moduleName: identity.moduleName,
    changeId: identity.changeId,
    inputRevisionId: identity.inputRevisionId,
    runId: identity.runId,
  };
  const sealed = await readSealedL4Candidate(
    identity.project,
    identity.moduleName,
    identity.changeId,
    identity.inputRevisionId,
  );
  if (!sealed) throw new Error('improve review seal missing');
  const source = sealed.manifest.improvePrompt;
  if (!source) return { status: 'common' };

  const requestRef = {
    project: identity.project,
    moduleName: identity.moduleName,
    changeId: identity.changeId,
    requestRevisionId: source.requestRevisionId,
  };
  const lookup = await findImprovePostPromptRevision(requestRef);
  if (lookup.status !== 'found' || lookup.manifest.revisionId !== identity.inputRevisionId) {
    throw new Error('improve review provenance mismatch');
  }
  const progress = await readImproveRequestProgress(requestRef);
  if (progress?.status !== 'task'
    || progress.attempt.attemptId !== source.attemptId
    || progress.task.taskId !== source.taskId) {
    throw new Error('improve review request progress mismatch');
  }
  const existing = await readImproveRoundBinding(roundRef);
  if (!existing && lookup.activation !== 'active') {
    throw new Error('improve review active change mismatch');
  }
  const binding = await bindImproveRound(roundRef, {
    baseRevision: progress.binding.baseRevision,
    selectedIds: progress.binding.selectedIds,
    origin: progress.binding.origin,
    requestRevisionId: source.requestRevisionId,
  });
  return { status: 'bound', binding };
}
