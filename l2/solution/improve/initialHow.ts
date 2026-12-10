/// <mls fileReference="_102035_/l2/solution/improve/initialHow.ts" enhancement="_blank" />
import { readActiveL4Change, readCurrentL4ReleaseId, readSealedL4Candidate } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { readNs5ImproveAnalysisCompletion } from './analysisProgress.js';
import { findNs5ImproveCheckpoint, readNs5ImproveProgress } from './initialCheckpoint.js';
import { findImproveRoundsByRequest, readImproveRound, type ImproveRoundRef } from './round.js';

export type InitialImproveHowGate =
  | { status: 'legacy' }
  | { status: 'skipped'; baseId: string }
  | { status: 'evolved'; roundRef: ImproveRoundRef; revisionId: string };

/** Reads durable L4 evidence only. Never dispatches or takes a writer. */
export async function readInitialImproveHowGate(project: number, moduleName: string): Promise<InitialImproveHowGate> {
  const lookup = await findNs5ImproveCheckpoint({ project, moduleName });
  if (lookup.status === 'missing') return { status: 'legacy' };
  if (lookup.status === 'ambiguous') throw new Error('l4.initial_improve_ambiguous_creation');
  const ref = lookup.checkpoint.creation;
  const baseId = lookup.checkpoint.evidence.baseId;
  const [analysis, progress] = await Promise.all([readNs5ImproveAnalysisCompletion(ref), readNs5ImproveProgress(ref)]);
  if (!analysis || !progress?.claim) throw new Error('l4.initial_improve_pending');
  if (progress.claim.status === 'skipped') {
    if (await readCurrentL4ReleaseId(project, moduleName) !== baseId) throw new Error('l4.initial_improve_base_conflict');
    return { status: 'skipped', baseId };
  }
  if (!progress.requestRef) throw new Error('l4.initial_improve_pending');
  const rounds = await findImproveRoundsByRequest(progress.requestRef);
  if (rounds.status !== 'found') throw new Error('l4.initial_improve_review_unproved');
  const roundRef = rounds.binding.ref;
  const round = await readImproveRound(roundRef);
  const calculation = round?.calculation;
  const verdict = round?.verdict;
  if (!round || !calculation || !verdict || verdict.origin !== 'automatic'
    || verdict.rejectedIds.length !== 0 || verdict.approvedIds.length !== progress.claim.selectedIds.length
    || progress.claim.selectedIds.some(id => !verdict.approvedIds.includes(id))) {
    throw new Error('l4.initial_improve_verdict_unproved');
  }
  const active = await readActiveL4Change(project, moduleName);
  const revisionId = calculation.outputRevisionId;
  if (active?.changeId !== roundRef.changeId || active.activeRevisionId !== revisionId || active.resultRevisionId !== revisionId
    || active.promotedRevisionId !== revisionId || !active.promotedAt || !Number.isFinite(Date.parse(active.promotedAt))) {
    throw new Error('l4.initial_improve_promotion_unproved');
  }
  const seal = await readSealedL4Candidate(project, moduleName, active.changeId, revisionId);
  if (!seal || seal.manifest.baseId !== baseId) throw new Error('l4.initial_improve_promotion_unproved');
  return { status: 'evolved', roundRef, revisionId };
}
