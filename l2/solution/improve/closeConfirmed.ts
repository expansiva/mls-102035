/// <mls fileReference="_102035_/l2/solution/improve/closeConfirmed.ts" enhancement="_blank"/>

import {
  findImproveRequestProgress, findImproveRoundsByRequest, readImproveRound, type ImproveRoundRef,
} from '/_102035_/l2/solution/improve/round.js';
import { completeImproveRound } from '/_102035_/l2/solution/improve/store.js';

/**
 * Receipts of this change only. A round counts when its stored calculation names the confirmed revision.
 * No match keeps the legacy confirmation. Several matches, or a receipt that cannot be read, fail closed.
 */
export async function confirmedImproveRoundRef(project: number, moduleName: string, changeId: string, revisionId: string): Promise<ImproveRoundRef | null> {
  const requests = await findImproveRequestProgress({ project, moduleName, changeId });
  if (requests.status === 'missing') return null;
  const matches: ImproveRoundRef[] = [];
  for (const progress of requests.candidates) {
    const rounds = await findImproveRoundsByRequest(progress.binding.ref);
    if (rounds.status === 'missing') continue;
    const bindings = rounds.status === 'found' ? [rounds.binding] : rounds.candidates;
    for (const binding of bindings) {
      const round = await readImproveRound(binding.ref);
      if (!round) throw new Error('improve closure round is unreadable');
      if (round.calculation?.outputRevisionId === revisionId) matches.push(binding.ref);
    }
  }
  if (matches.length === 0) return null;
  if (matches.length > 1) throw new Error('improve closure is ambiguous');
  return matches[0];
}

/** Photo and history for the one confirmed Improve round. No round leaves the legacy confirmation unchanged. */
export async function closeConfirmedImproveRound(project: number, moduleName: string, changeId: string, revisionId: string): Promise<void> {
  const ref = await confirmedImproveRoundRef(project, moduleName, changeId, revisionId);
  if (ref) await completeImproveRound(ref);
}
