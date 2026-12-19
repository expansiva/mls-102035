/// <mls fileReference="_102035_/l2/solution/improve/calculationReceipt.ts" enhancement="_blank" />

import { readCurrentL4ReleaseId, readSealedL4Candidate } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { saveChangeRequest } from '/_102035_/l2/solution/candidate/changeRequest.js';
import { buildImproveRequest, type BuildImproveRequestResult } from '/_102035_/l2/solution/improve/request.js';
import {
  bindImproveRequest,
  claimImproveRequestAttempt,
  findImproveRequestProgress,
  readImproveRequestBinding,
  type ImproveRequestLookup,
  type ImproveRequestProgress,
  type ImproveRequestRef,
} from '/_102035_/l2/solution/improve/round.js';
import { readImproveStore } from '/_102035_/l2/solution/improve/store.js';

export interface ImproveCalculationContext {
  project: number;
  moduleName: string;
  baseRevision: string;
  selectedIds: readonly string[];
}

/**
 * Re-read the canonical artifact and base, then ask the common builder for the request text.
 * Expected ids and base come from the captured context. Eligibility stays inside the builder.
 * This adapter does not write, open a candidate, or call an agent.
 */
export async function prepareImproveCalculationRequest(
  captured: ImproveCalculationContext,
): Promise<BuildImproveRequestResult> {
  let artifact;
  try {
    artifact = await readImproveStore(captured.project, captured.moduleName);
  } catch {
    return { ok: false, reason: 'artifact is missing' };
  }
  let currentBaseRevision = '';
  try {
    currentBaseRevision = (await readCurrentL4ReleaseId(captured.project, captured.moduleName)).trim();
  } catch {
    currentBaseRevision = '';
  }
  return buildImproveRequest({
    moduleName: captured.moduleName,
    artifact,
    expectedBaseRevision: captured.baseRevision,
    currentBaseRevision,
    selectedIds: captured.selectedIds,
  });
}

export interface ImproveCalculationExpectedChange {
  changeId: string | null;
  revisionId: string | null;
}

/** Local attempt mark. The same id is reused on retry and never authorizes a second send. */
export interface ImproveCalculationAttemptMark {
  attemptId: string;
  occurredAt: string;
}

export type ImproveCalculationReceipt =
  | {
    ok: true;
    ref: ImproveRequestRef;
    request: string;
    claimed: boolean;
    /** True only for the first claim. A repeated claim stays false and must not send. */
    authorizeSend: boolean;
    progress: ImproveRequestProgress;
  }
  | { ok: false; reason: string };

function refusal(error: unknown): { ok: false; reason: string } {
  return { ok: false, reason: error instanceof Error ? error.message : 'improve request preparation failed' };
}

/**
 * Explicit new action. Resume does not call this function.
 * An open receipt on the current change, including prepared, attempted, or task, blocks a new seal.
 * Only a missing lookup allows the new seal. There is no private failure schema and no escape from an uncertain claim.
 */
async function openReceiptBlocksNewSeal(
  captured: ImproveCalculationContext,
  expected: ImproveCalculationExpectedChange,
): Promise<string | null> {
  if (expected.changeId == null) return null;
  let lookup: ImproveRequestLookup;
  try {
    lookup = await findImproveRequestProgress({
      project: captured.project,
      moduleName: captured.moduleName,
      changeId: expected.changeId,
    });
  } catch (error) {
    return error instanceof Error ? error.message : 'improve request lookup failed';
  }
  if (lookup.status === 'missing') return null;
  return 'improve request is still open';
}

/**
 * Explicit new action: re-read through the common builder, always seal that exact text with the passed expected ids,
 * bind the new request revision, and claim once. A matching active seal is not reused.
 * A false claim does not authorize a send. This helper does not call the agent or a candidate review.
 */
export async function prepareImproveCalculationReceipt(
  captured: ImproveCalculationContext,
  expected: ImproveCalculationExpectedChange,
  attempt: ImproveCalculationAttemptMark,
): Promise<ImproveCalculationReceipt> {
  const built = await prepareImproveCalculationRequest(captured);
  if (!built.ok) return built;
  if (built.request == null || built.request.trim() === '') return { ok: false, reason: 'request is empty' };
  const request = built.request;
  const blocked = await openReceiptBlocksNewSeal(captured, expected);
  if (blocked) return { ok: false, reason: blocked };

  try {
    const saved = await saveChangeRequest(
      captured.project,
      captured.moduleName,
      request,
      expected.changeId,
      expected.revisionId,
    );
    const sealed = await readSealedL4Candidate(captured.project, captured.moduleName, saved.changeId, saved.revisionId);
    if (!sealed || sealed.request !== request) return { ok: false, reason: 'sealed request bytes differ' };

    const ref: ImproveRequestRef = {
      project: captured.project,
      moduleName: captured.moduleName,
      changeId: saved.changeId,
      requestRevisionId: saved.revisionId,
    };
    const bound = await bindImproveRequest(ref, {
      baseRevision: built.baseRevision,
      selectedIds: built.selectedIds,
      origin: 'human',
    });
    const readback = await readImproveRequestBinding(ref);
    if (!readback || readback.request !== request || JSON.stringify(readback) !== JSON.stringify(bound)) {
      return { ok: false, reason: 'improve binding readback mismatch' };
    }
    const claim = await claimImproveRequestAttempt(ref, attempt);
    return {
      ok: true,
      ref,
      request,
      claimed: claim.claimed,
      authorizeSend: claim.claimed === true,
      progress: claim.progress,
    };
  } catch (error) {
    return refusal(error);
  }
}
