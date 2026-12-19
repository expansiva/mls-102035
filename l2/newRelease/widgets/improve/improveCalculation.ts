/// <mls fileReference="_102035_/l2/newRelease/widgets/improve/improveCalculation.ts" enhancement="_blank"/>

/**
 * Identity captured before a future New Release handoff.
 * Selection is the stored id set only. Semantic eligibility stays with the builder.
 * This helper does not write a decision, open a candidate, or call an agent.
 */

import { readCurrentL4ReleaseId, type L4CandidateManifest } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { improveCandidateIsCurrent, improveSelectedIds, type ImproveCandidateCheck } from '/_102035_/l2/solution/improve/model.js';
import {
  readImproveRequestProgress,
  recordImproveRequestTask,
  sealImprovePostPromptRevision,
  type ImproveRequestRef,
  type ImproveRequestTask,
} from '/_102035_/l2/solution/improve/round.js';
import { readImproveStore } from '/_102035_/l2/solution/improve/store.js';
import type { ImproveCalculationContext, ImproveCalculationReceipt } from '/_102035_/l2/solution/improve/calculationReceipt.js';

export {
  prepareImproveCalculationReceipt,
  prepareImproveCalculationRequest,
} from '/_102035_/l2/solution/improve/calculationReceipt.js';
export type {
  ImproveCalculationAttemptMark,
  ImproveCalculationContext,
  ImproveCalculationExpectedChange,
  ImproveCalculationReceipt,
} from '/_102035_/l2/solution/improve/calculationReceipt.js';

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

function refusal(error: unknown): { ok: false; reason: string } {
  return { ok: false, reason: error instanceof Error ? error.message : 'improve request preparation failed' };
}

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
