/// <mls fileReference="_102035_/l2/solution/improve/commandVerdict.ts" enhancement="_blank" />

import { readActiveL4Change } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import {
  findImproveRequestProgress, findImproveRoundsByRequest, readImproveRound, recordImproveRoundVerdict,
  type ImproveRoundRef,
} from '/_102035_/l2/solution/improve/round.js';

/**
 * The command form of the screen's "Approve and apply" click.
 * No Improve round on the active revision leaves `/apply` unchanged.
 */
export async function approveImproveRoundForApply(
  project: number,
  moduleName: string,
  actorId: string,
  deps?: { now?: () => string; decisionId?: () => string },
): Promise<'none' | 'approved' | 'already'> {
  const change = await readActiveL4Change(project, moduleName);
  if (!change?.activeRevisionId) return 'none';
  const requests = await findImproveRequestProgress({ project, moduleName, changeId: change.changeId });
  if (requests.status === 'missing') return 'none';
  const matches: ImproveRoundRef[] = [];
  for (const progress of requests.candidates) {
    const rounds = await findImproveRoundsByRequest(progress.binding.ref);
    if (rounds.status === 'missing') continue;
    const bindings = rounds.status === 'found' ? [rounds.binding] : rounds.candidates;
    for (const binding of bindings) {
      const round = await readImproveRound(binding.ref);
      if (!round) throw new Error('apply.improve_unreadable: improve round is unreadable');
      if (round.calculation?.outputRevisionId === change.activeRevisionId) matches.push(binding.ref);
    }
  }
  if (matches.length === 0) return 'none';
  if (matches.length > 1) throw new Error('apply.improve_ambiguous: more than one improve round matches the active revision');
  const ref = matches[0];
  const round = await readImproveRound(ref);
  const calculation = round?.calculation;
  if (!round || !calculation || calculation.outputRevisionId !== change.activeRevisionId) return 'none';
  if (round.verdict && round.verdict.rejectedIds.length) {
    throw new Error('apply.improve_rejected: the round verdict rejects its suggestions');
  }
  if (round.verdict && round.verdict.approvedIds.length) return 'already';
  await recordImproveRoundVerdict(ref, {
    outputRevisionId: calculation.outputRevisionId,
    resultId: calculation.resultId,
    decisionId: deps?.decisionId?.() ?? ('human-' + crypto.randomUUID()),
    occurredAt: deps?.now?.() ?? new Date().toISOString(),
    actorId,
    origin: 'human',
    approvedIds: round.binding.selectedIds,
    rejectedIds: [],
  });
  return 'approved';
}
