/// <mls fileReference="_102035_/l2/solution/improve/commandSeal.ts" enhancement="_blank" />
import { readActiveL4Change } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { findImprovePostPromptRevision, findImproveRequestProgress } from '/_102035_/l2/solution/improve/round.js';

/**
 * Read whether the open Improve request is already sealed on the module.
 * Does not write and does not read the task. No request leaves the review as it is.
 * A missing, ambiguous or inactive seal refuses, so the review cannot read a revision without the changes.
 */
export async function readCommandImproveSeal(project: number, moduleName: string): Promise<'none' | 'ready'> {
  const change = await readActiveL4Change(project, moduleName);
  if (!change) return 'none';
  const lookup = await findImproveRequestProgress({ project, moduleName, changeId: change.changeId });
  if (lookup.status === 'missing') return 'none';
  if (lookup.status === 'ambiguous') throw new Error('review.improve_unsealed: more than one improve request is open');
  const progress = lookup.candidates[0];
  const located = await findImprovePostPromptRevision(progress.binding.ref);
  if (located.status === 'ambiguous') throw new Error('review.improve_unsealed: the improve post-prompt seal is ambiguous');
  if (located.status === 'found' && (located.activation === 'active' || located.activation === 'historical')) return 'ready';
  if (located.status === 'found' && located.activation === 'pending') {
    throw new Error('review.improve_unsealed: the improve revision is sealed and not active');
  }
  if (progress.status !== 'task') {
    throw new Error('review.improve_unsealed: the improve request has no task yet; run @@agentNewReleasePrompt first');
  }
  throw new Error('review.improve_unsealed: the improve request has no sealed revision');
}
