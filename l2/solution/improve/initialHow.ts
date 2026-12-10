/// <mls fileReference="_102035_/l2/solution/improve/initialHow.ts" enhancement="_blank" />
import { readActiveL4Change, readCurrentL4ReleaseId, readSealedL4Candidate } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { readNs5ImproveAnalysisCompletion } from './analysisProgress.js';
import { findNs5ImproveCheckpoint, readNs5ImproveCheckpoint, readNs5ImproveProducerState, readNs5ImproveProgress } from './initialCheckpoint.js';
import { findImproveRoundsByRequest, readImproveRound, type ImproveRoundRef } from './round.js';

export type InitialImproveHowGate =
  | { status: 'legacy' }
  | { status: 'skipped'; baseId: string }
  | { status: 'evolved'; roundRef: ImproveRoundRef; revisionId: string };

export type InitialImproveApproval =
  | { status: 'pending' }
  | { status: 'refused' }
  | { status: 'approved'; revisionId: string; baseId: string };

export async function readInitialImproveApproval(ref: ImproveRoundRef): Promise<InitialImproveApproval> {
  const round = await readImproveRound(ref);
  const verdict = round?.verdict;
  const calculation = round?.calculation;
  if (!round || !calculation || !verdict) return { status: 'pending' };
  if (round.binding.origin !== 'automatic' || verdict.origin !== 'automatic'
    || verdict.rejectedIds.length !== 0 || verdict.approvedIds.length !== round.binding.selectedIds.length
    || round.binding.selectedIds.some(id => !verdict.approvedIds.includes(id))) return { status: 'refused' };
  return { status: 'approved', revisionId: calculation.outputRevisionId, baseId: calculation.baseRevision };
}

/** Reads durable L4 evidence only. Never dispatches or takes a writer. */
export async function readInitialImproveHowGate(project: number, moduleName: string): Promise<InitialImproveHowGate> {
  const producer = await readNs5ImproveProducerState({ project, moduleName });
  let checkpoint;
  if (producer) {
    if (!producer.evidence) throw new Error('l4.initial_improve_pending');
    checkpoint = await readNs5ImproveCheckpoint(producer.creation);
    if (!checkpoint) throw new Error('l4.initial_improve_pending');
    if (checkpoint.evidence.baseId !== producer.evidence.baseId
      || checkpoint.evidence.finalizedAt !== producer.evidence.finalizedAt) throw new Error('l4.initial_improve_base_conflict');
  } else {
    const lookup = await findNs5ImproveCheckpoint({ project, moduleName });
    if (lookup.status === 'missing') return { status: 'legacy' };
    if (lookup.status === 'ambiguous') throw new Error('l4.initial_improve_ambiguous_creation');
    checkpoint = lookup.checkpoint;
  }
  const ref = checkpoint.creation;
  const baseId = checkpoint.evidence.baseId;
  const [analysis, progress] = await Promise.all([readNs5ImproveAnalysisCompletion(ref), readNs5ImproveProgress(ref)]);
  if (!analysis || !progress?.claim) throw new Error('l4.initial_improve_pending');
  if (progress.claim.status === 'skipped') {
    if (await readCurrentL4ReleaseId(project, moduleName) !== baseId) throw new Error('l4.initial_improve_base_conflict');
    return { status: 'skipped', baseId };
  }
  if (!progress.requestRef) throw new Error('l4.initial_improve_pending');
  const rounds = await findImproveRoundsByRequest(progress.requestRef);
  if (rounds.status !== 'found') throw new Error('l4.initial_improve_review_unproved');
  if (rounds.binding.selectedIds.length !== progress.claim.selectedIds.length
    || progress.claim.selectedIds.some(id => !rounds.binding.selectedIds.includes(id))) {
    throw new Error('l4.initial_improve_review_unproved');
  }
  const roundRef = rounds.binding.ref;
  const approval = await readInitialImproveApproval(roundRef);
  if (approval.status !== 'approved' || approval.baseId !== baseId) throw new Error('l4.initial_improve_verdict_unproved');
  const active = await readActiveL4Change(project, moduleName);
  const revisionId = approval.revisionId;
  if (active?.changeId !== roundRef.changeId || active.activeRevisionId !== revisionId || active.resultRevisionId !== revisionId
    || active.promotedRevisionId !== revisionId || !active.promotedAt || !Number.isFinite(Date.parse(active.promotedAt))) {
    throw new Error('l4.initial_improve_promotion_unproved');
  }
  const seal = await readSealedL4Candidate(project, moduleName, active.changeId, revisionId);
  if (!seal || seal.manifest.baseId !== baseId) throw new Error('l4.initial_improve_promotion_unproved');
  return { status: 'evolved', roundRef, revisionId };
}
