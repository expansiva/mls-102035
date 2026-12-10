/// <mls fileReference="_102035_/l2/newRelease/widgets/improve/improveCalculation.ts" enhancement="_blank"/>

/**
 * Identity captured before a future New Release handoff.
 * Selection is the stored id set only. Semantic eligibility stays with the builder.
 * This helper does not write a decision, open a candidate, or call an agent.
 */

import { readCurrentL4ReleaseId, readSealedL4Candidate, type L4CandidateManifest } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { saveChangeRequest } from '/_102035_/l2/newRelease/helpers/revisionSelection.js';
import { improveCandidateIsCurrent, improveSelectedIds, type ImproveCandidateCheck } from '/_102035_/l2/solution/improve/model.js';
import { buildImproveRequest, type BuildImproveRequestResult } from '/_102035_/l2/solution/improve/request.js';
import {
  bindImproveRequest,
  claimImproveRequestAttempt,
  findImproveRequestProgress,
  readImproveRequestBinding,
  readImproveRequestProgress,
  recordImproveRequestTask,
  sealImprovePostPromptRevision,
  type ImproveRequestLookup,
  type ImproveRequestProgress,
  type ImproveRequestRef,
  type ImproveRequestTask,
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

/** Task fields the awaited callback can see. PK and messageid_created are required. */
export interface ImproveCalculationTaskObservation {
  PK?: string;
  messageid_created?: string;
  status?: string;
}

export type ImproveCalculationRunner = (
  moduleName: string,
  request: string,
  progress: (task: ImproveCalculationTaskObservation) => void | Promise<void>,
  dependencies: { project?: number },
) => Promise<unknown>;

/** Final `{task, results}` from the runner. Results stay the producer strings; they are not rebuilt from UI text. */
export interface ImproveCalculationRunOutcome {
  task: ImproveCalculationTaskObservation;
  results: string[];
}

export type ImproveCalculationSend =
  | { ok: true; ref: ImproveRequestRef; task: ImproveRequestTask; outcome: ImproveCalculationRunOutcome }
  | { ok: false; reason: string };

export type ImproveCalculationSealed =
  | { ok: true; ref: ImproveRequestRef; task: ImproveRequestTask; outcome: ImproveCalculationRunOutcome; manifest: L4CandidateManifest }
  | { ok: false; reason: string };

function sameRequestRef(left: ImproveRequestRef, right: ImproveRequestRef): boolean {
  return left.project === right.project
    && left.moduleName === right.moduleName
    && left.changeId === right.changeId
    && left.requestRevisionId === right.requestRevisionId;
}

function taskIdentity(task: ImproveCalculationTaskObservation): { taskId: string; threadId: string; messageId: string } | null {
  const taskId = typeof task.PK === 'string' ? task.PK.trim() : '';
  const messageId = typeof task.messageid_created === 'string' ? task.messageid_created.trim() : '';
  const threadId = messageId.includes('/') ? messageId.slice(0, messageId.indexOf('/')) : '';
  if (!taskId || !threadId || !messageId) return null;
  return { taskId, threadId, messageId };
}

async function defaultImproveCalculationRunner(
  moduleName: string,
  request: string,
  progress: (task: ImproveCalculationTaskObservation) => void | Promise<void>,
  dependencies: { project?: number },
): Promise<unknown> {
  const runner = await import('/_102035_/l2/newRelease/helpers/agentCommandRunner.js');
  return runner.runNewReleaseRequest(moduleName, request, progress, { project: dependencies.project });
}

/**
 * One in-memory use of a logical claim. A copy of the same project, module, change,
 * request revision and attempt is the same authorization and is not released after failure.
 */
const consumedSendClaims = new Set<string>();

function sendClaimKey(ref: ImproveRequestRef, attemptId: string): string {
  return `${ref.project}\0${ref.moduleName}\0${ref.changeId}\0${ref.requestRevisionId}\0${attemptId}`;
}

function takeSendClaim(ref: ImproveRequestRef, attemptId: string): boolean {
  const key = sendClaimKey(ref, attemptId);
  if (consumedSendClaims.has(key)) return false;
  consumedSendClaims.add(key);
  return true;
}

/** Accept only the runner's own final payload. A missing field or a non-string result is not an outcome. */
function readRunOutcome(value: unknown): ImproveCalculationRunOutcome | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const body = value as { task?: unknown; results?: unknown };
  if (!body.task || typeof body.task !== 'object' || Array.isArray(body.task)) return null;
  if (!Array.isArray(body.results) || body.results.some(item => typeof item !== 'string')) return null;
  const task = body.task as ImproveCalculationTaskObservation;
  if (!taskIdentity(task)) return null;
  return { task, results: [...body.results] };
}

/**
 * Send only a first claim whose progress is still `attempted` for that ref.
 * The logical claim is reserved synchronously before the first await, then progress is read again before the runner.
 * The awaited callback records PK, thread and message on the captured ref before the next poll.
 * Success returns that runner's `{task, results}` only when the final task is the one the callback recorded.
 * A missing or malformed outcome, or a final task that diverges from the record, is an error.
 * The claim stays consumed, so none of those cases executes again.
 */
export async function sendImproveCalculationRequest(
  receipt: ImproveCalculationReceipt,
  options: {
    run?: ImproveCalculationRunner;
    onDisplayed?: (task: ImproveCalculationTaskObservation) => void | Promise<void>;
  } = {},
): Promise<ImproveCalculationSend> {
  if (!receipt.ok) return receipt;
  if (receipt.claimed !== true || receipt.authorizeSend !== true) {
    return { ok: false, reason: 'improve request claim does not authorize a send' };
  }
  if (receipt.progress.status !== 'attempted') {
    return { ok: false, reason: 'improve request is not awaiting a task' };
  }
  const ref = receipt.ref;
  const attemptId = receipt.progress.attempt.attemptId;
  if (!sameRequestRef(receipt.progress.binding.ref, ref) || receipt.progress.binding.request !== receipt.request) {
    return { ok: false, reason: 'improve request receipt does not match the captured ref' };
  }
  if (!takeSendClaim(ref, attemptId)) {
    return { ok: false, reason: 'improve request claim was already used' };
  }
  const run = options.run ?? defaultImproveCalculationRunner;
  try {
    const current = await readImproveRequestProgress(ref);
    if (!current || current.status !== 'attempted' || current.attempt.attemptId !== attemptId
      || !sameRequestRef(current.binding.ref, ref) || current.binding.request !== receipt.request) {
      return {
        ok: false,
        reason: current?.status === 'task'
          ? 'improve request task is already known'
          : 'improve request is not awaiting a task',
      };
    }
    const returned = await run(ref.moduleName, receipt.request, async (task) => {
      const identity = taskIdentity(task);
      if (!identity) throw new Error('improve request task identity missing');
      const recorded = await recordImproveRequestTask(ref, { attemptId, ...identity });
      if (recorded.taskId !== identity.taskId || recorded.threadId !== identity.threadId || recorded.messageId !== identity.messageId) {
        throw new Error('improve request task conflict');
      }
      if (options.onDisplayed) await options.onDisplayed(task);
    }, { project: ref.project });
    const progress = await readImproveRequestProgress(ref);
    if (!progress || progress.status !== 'task' || !sameRequestRef(progress.binding.ref, ref) || progress.attempt.attemptId !== attemptId) {
      return { ok: false, reason: 'improve request task was not recorded' };
    }
    const outcome = readRunOutcome(returned);
    if (!outcome) return { ok: false, reason: 'improve request outcome is missing' };
    const finalIdentity = taskIdentity(outcome.task);
    if (!finalIdentity
      || finalIdentity.taskId !== progress.task.taskId
      || finalIdentity.threadId !== progress.task.threadId
      || finalIdentity.messageId !== progress.task.messageId) {
      return { ok: false, reason: 'improve request outcome task diverges' };
    }
    return { ok: true, ref, task: progress.task, outcome };
  } catch (error) {
    return refusal(error);
  }
}

/**
 * Send once through the existing claim, then seal R1 only when that send succeeded.
 * The seal receives the captured ref, attempt, selected ids and the runner outcome.
 * A seal error leaves the claim consumed and does not send again.
 */
export async function sendAndSealImproveCalculationRequest(
  receipt: ImproveCalculationReceipt,
  options: {
    run?: ImproveCalculationRunner;
    onDisplayed?: (task: ImproveCalculationTaskObservation) => void | Promise<void>;
  } = {},
): Promise<ImproveCalculationSealed> {
  if (!receipt.ok) return receipt;
  if (receipt.progress.status !== 'attempted') return { ok: false, reason: 'improve request is not awaiting a task' };
  const sent = await sendImproveCalculationRequest(receipt, options);
  if (!sent.ok) return sent;
  try {
    const manifest = await sealImprovePostPromptRevision(receipt.ref, {
      expectedChangeId: receipt.ref.changeId,
      expectedRevisionId: receipt.ref.requestRevisionId,
      attemptId: receipt.progress.attempt.attemptId,
      expectedSelectedIds: receipt.progress.binding.selectedIds,
      outcome: sent.outcome,
    });
    return { ok: true, ref: sent.ref, task: sent.task, outcome: sent.outcome, manifest };
  } catch (error) {
    return refusal(error);
  }
}
