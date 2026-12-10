/// <mls fileReference="_102035_/l2/newRelease/widgets/improve/improveCalculation.ts" enhancement="_blank"/>

/**
 * Identity captured before a future New Release handoff.
 * Selection is the stored id set only. Semantic eligibility stays with the builder.
 * This helper does not write a decision, open a candidate, or call an agent.
 */

import { readActiveL4Change, readCurrentL4ReleaseId, readSealedL4Candidate } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { saveChangeRequest } from '/_102035_/l2/newRelease/helpers/revisionSelection.js';
import { improveCandidateIsCurrent, improveSelectedIds, type ImproveCandidateCheck } from '/_102035_/l2/solution/improve/model.js';
import { buildImproveRequest, type BuildImproveRequestResult } from '/_102035_/l2/solution/improve/request.js';
import {
  bindImproveRequest,
  claimImproveRequestAttempt,
  readImproveRequestBinding,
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

export type ImproveCalculationCapture =
  | { ok: true; context: ImproveCalculationContext }
  | { ok: false; reason: 'empty-selection' | 'missing-base' | 'inconsistent-read' };

interface LoadedIdentity {
  baseRevision: string;
  selectedIds: string[];
}

async function loadIdentity(
  project: number,
  moduleName: string,
): Promise<{ ok: true; identity: LoadedIdentity } | { ok: false; reason: 'missing-base' | 'inconsistent-read' }> {
  let artifact;
  try {
    artifact = await readImproveStore(project, moduleName);
  } catch {
    return { ok: false, reason: 'inconsistent-read' };
  }
  if (artifact.moduleName !== moduleName) return { ok: false, reason: 'inconsistent-read' };
  const selectedIds = improveSelectedIds(artifact);
  const known = new Set(artifact.suggestions.map(item => item.id));
  if (selectedIds.some(id => !known.has(id))) return { ok: false, reason: 'inconsistent-read' };
  let baseRevision = '';
  try {
    baseRevision = (await readCurrentL4ReleaseId(project, moduleName)).trim();
  } catch {
    return { ok: false, reason: 'missing-base' };
  }
  if (!baseRevision) return { ok: false, reason: 'missing-base' };
  return { ok: true, identity: { baseRevision, selectedIds } };
}

/** Read the current base and the selected suggestion ids. Refuses an empty set, a missing base, or a store that does not match the module. */
export async function readImproveCalculationContext(project: number, moduleName: string): Promise<ImproveCalculationCapture> {
  const loaded = await loadIdentity(project, moduleName);
  if (!loaded.ok) return loaded;
  if (loaded.identity.selectedIds.length === 0) return { ok: false, reason: 'empty-selection' };
  return {
    ok: true,
    context: {
      project,
      moduleName,
      baseRevision: loaded.identity.baseRevision,
      selectedIds: loaded.identity.selectedIds,
    },
  };
}

/**
 * Re-read the same module immediately before a handoff.
 * A metadata-only edit stays current. Another module, another base, or another selected set does not.
 */
export async function revalidateImproveCalculationContext(
  captured: ImproveCalculationContext,
  delivery: { project: number; moduleName: string } = { project: captured.project, moduleName: captured.moduleName },
): Promise<ImproveCandidateCheck> {
  if (delivery.project !== captured.project || delivery.moduleName !== captured.moduleName) {
    return { ok: false, reason: 'the calculation context belongs to another module' };
  }
  const loaded = await loadIdentity(delivery.project, delivery.moduleName);
  if (!loaded.ok) {
    return {
      ok: false,
      reason: loaded.reason === 'missing-base'
        ? 'the candidate base revision differs from the current base'
        : 'the stored improve artifact is inconsistent',
    };
  }
  return improveCandidateIsCurrent({
    candidateBaseRevision: captured.baseRevision,
    currentBaseRevision: loaded.identity.baseRevision,
    candidateSelectedIds: captured.selectedIds,
    currentSelectedIds: loaded.identity.selectedIds,
  });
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
 * Re-read through the common builder, seal that exact text, bind the real request revision, and claim once.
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

  try {
    const active = await readActiveL4Change(captured.project, captured.moduleName);
    const reuse = !!active
      && expected.changeId !== null
      && expected.revisionId !== null
      && active.changeId === expected.changeId
      && active.activeRevisionId === expected.revisionId;
    const saved = reuse
      ? { changeId: active.changeId, revisionId: active.activeRevisionId as string }
      : await saveChangeRequest(captured.project, captured.moduleName, request, expected.changeId, expected.revisionId);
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
