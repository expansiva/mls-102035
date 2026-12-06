/// <mls fileReference="_102035_/l2/agentIntegrationScan/steps/scan20/scan20.ts" enhancement="_blank" />

import { getAllSteps } from '/_102027_/l2/aiAgentHelper.js';
import {
  DecisionResponseError,
  parseDecisionResponse,
  rawExcerpt,
  reconcileAnswers,
  type BatchOutcome,
} from '/_102035_/l2/agentIntegrationScan/helpers/answer.js';
import { planBatch, type ScanBatch } from '/_102035_/l2/agentIntegrationScan/helpers/batch.js';
import { costUnreadable, errorTraceLines, llmErrorCode, readStepCost, type StepCost } from '/_102035_/l2/agentIntegrationScan/helpers/cost.js';
import { ceilingCheck, parseCursor, serializeCursor, type ScanCursor } from '/_102035_/l2/agentIntegrationScan/helpers/cursor.js';
import { SCAN_AGENT_NAME } from '/_102035_/l2/agentIntegrationScan/helpers/invocation.js';
import { completed, errorText, intentBase, resultStep, type IntentBase } from '/_102035_/l2/agentIntegrationScan/helpers/intents.js';
import { DECISION_LIMITS, DECISION_SYSTEM_PROMPT } from '/_102035_/l2/agentIntegrationScan/helpers/limits.js';
import { loadScanData, pairId, type ScanData } from '/_102035_/l2/agentIntegrationScan/helpers/pairs.js';
import {
  FINAL_STEP_ID,
  batchRecord,
  batchStepId,
  buildFinalResult,
  readBatchRecords,
  type BatchRecord,
  type ScanStop,
} from '/_102035_/l2/agentIntegrationScan/helpers/result.js';

export function createScan20Step(cursor: ScanCursor): mls.msg.AIAgentStep {
  const last = Math.min(cursor.next + cursor.batchSize, cursor.end) - 1;
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    nextSteps: [],
    status: 'waiting_human_input',
    agentName: SCAN_AGENT_NAME,
    stepTitle: `Ask pairs ${pairId(cursor.next)} to ${pairId(last)} of ${cursor.total}`,
    prompt: serializeCursor(cursor),
    rags: [],
    /**
     * `wait_after_prompt`: a failed call (a 400 or 404 of the proxy, a body the engine cannot read) reaches the after hook
     * with no payload and the error in the trace, instead of failing the task with no result. Sequential, never parallel:
     * the parallel path counts a payload with `status: 'failed'` as a failed child, and every decision answer has it.
     */
    onFailure: 'wait_after_prompt',
    planning: { planId: 'scan20', dependsOn: ['entry10-done'], executionMode: 'sequential', executionHost: 'client' },
  };
}

function recordsOf(context: mls.msg.ExecutionContext): BatchRecord[] {
  return readBatchRecords(getAllSteps(context.task?.iaCompressed?.nextSteps));
}

function finish(
  base: IntentBase,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  cursor: ScanCursor,
  data: ScanData,
  stop: ScanStop,
  records: readonly BatchRecord[],
  extra: mls.msg.AgentIntent[] = [],
): mls.msg.AgentIntent[] {
  const result = buildFinalResult({ stop, cursor, data, records });
  return [
    ...extra,
    { type: 'add-step', ...base, step: resultStep(FINAL_STEP_ID, `Scan: ${stop.status}`, result) },
    completed(base, step, hookSequential, `scan20: ${stop.status}: ${stop.detail}`),
  ];
}

/** Sends one batch: only `{ state, questions }` as the user message, the marker in the system, no tool. */
export async function beforeScanStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const base = intentBase(context, parentStep);
  let cursor: ScanCursor | undefined;
  let data: ScanData | undefined;
  try {
    cursor = parseCursor(String(step.prompt || ''));
    data = await loadScanData();
    const batch = planBatch(cursor, data);
    if (!batch) {
      return finish(base, step, hookSequential, cursor, data, { status: 'complete', detail: 'No pair is left.' }, recordsOf(context));
    }
    // The hard guard: whatever planted this step, the ceiling is checked again right before the send.
    const gate = ceilingCheck(cursor);
    if (gate.stop) {
      const stop: ScanStop = { status: 'ceiling', detail: ceilingDetail(gate.why, gate.spentUsd, gate.ceilingUsd, gate.lastBatchUsd) };
      return finish(base, step, hookSequential, cursor, data, stop, recordsOf(context));
    }
    if (batch.questions.length > DECISION_LIMITS.maxQuestions) {
      throw new Error(`Batch ${batch.batchNo} has ${batch.questions.length} questions; the limit is ${DECISION_LIMITS.maxQuestions}.`);
    }
    return [{
      type: 'prompt_ready', ...base, hookSequential, args: String(step.prompt || ''),
      systemPrompt: DECISION_SYSTEM_PROMPT,
      humanPrompt: batch.humanPrompt,
    }];
  } catch (error) {
    console.error('[agentIntegrationScan] scan20 failed before the model', error);
    return internalError(context, base, step, hookSequential, cursor, data, error);
  }
}

function ceilingDetail(why: 'spent' | 'projected', spent: number, ceiling: number, last: number): string {
  return why === 'spent'
    ? `The accumulated cost ${spent} USD reached the ceiling ${ceiling} USD; the next batch was not sent.`
    : `The accumulated cost ${spent} USD plus the last batch (${last} USD) would pass the ceiling ${ceiling} USD; the next batch was not sent.`;
}

/** The cursor after the call: the cost is kept whatever the answer was, since it was spent. */
function withCall(cursor: ScanCursor, batch: ScanBatch, cost: StepCost): ScanCursor {
  return { ...cursor, calls: [...cursor.calls, [batch.batchNo, batch.from, batch.to, cost.inputTokens, cost.outputTokens, cost.usd]] };
}

function partialDetail(batch: ScanBatch, outcome: BatchOutcome): string {
  const reasons = new Map<string, number>();
  for (const answer of outcome.unanswered) reasons.set(answer.error ?? 'unknown', (reasons.get(answer.error ?? 'unknown') ?? 0) + 1);
  const why = [...reasons.entries()].map(([reason, count]) => `${reason} x${count}`).join(', ');
  return `Batch ${batch.batchNo} came back partial: ${outcome.unanswered.length} of ${batch.questions.length} questions have no answer (${why || 'no reason given'}). The run stopped; the next batch was not sent.`;
}

/** Reads the answer of the batch, records it, and either plants the next batch or ends the run with the reason. */
export async function afterScanStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const base = intentBase(context, parentStep);
  let cursor: ScanCursor | undefined;
  let data: ScanData | undefined;
  try {
    cursor = parseCursor(String(step.prompt || ''));
    data = await loadScanData();
    const batch = planBatch(cursor, data);
    if (!batch) throw new Error('The cursor has no batch to read the answer of.');
    const cost = readStepCost(step.interaction);
    const called = withCall(cursor, batch, cost);
    const records = recordsOf(context);

    const payload = step.interaction?.payload?.[0];
    if (step.status === 'waiting_after_prompt_with_error' || payload === undefined || payload === null) {
      const lines = errorTraceLines(step.interaction?.trace);
      const code = llmErrorCode(lines);
      const stop: ScanStop = {
        status: 'provider_error',
        detail: `The model call of batch ${batch.batchNo} failed${code ? ` (${code})` : ''}; nothing was read.`,
        ...(code ? { errorCode: code } : {}),
        raw: lines.length ? lines : ['The step has no payload and no error line in its trace.'],
      };
      return finish(base, step, hookSequential, called, data, stop, records);
    }

    let outcome: BatchOutcome;
    let partial: boolean;
    try {
      const parsed = parseDecisionResponse(payload);
      outcome = reconcileAnswers(parsed, batch);
      partial = parsed.partial;
    } catch (error) {
      if (!(error instanceof DecisionResponseError)) throw error;
      const stop: ScanStop = { status: 'invalid_response', detail: `Batch ${batch.batchNo}: ${error.message} (${error.code})`, raw: error.raw };
      return finish(base, step, hookSequential, called, data, stop, records);
    }

    const record = batchRecord(batch, outcome);
    const advanced: ScanCursor = {
      ...called, next: batch.to, batchNo: batch.batchNo + 1, refused: cursor.refused + outcome.refused.length,
    };
    const allRecords = [...records.filter(item => item.batch !== record.batch), record];
    const anchor: mls.msg.AgentIntent = {
      type: 'add-step', ...base, step: resultStep(batchStepId(batch.batchNo), `Batch ${batch.batchNo} done`, record),
    };

    if (partial || outcome.unanswered.length > 0) {
      const stop: ScanStop = {
        status: 'partial',
        detail: partialDetail(batch, outcome),
        partial: {
          batch: batch.batchNo,
          answered: [...outcome.answered, ...outcome.refused].map(answer => answer.id),
          unanswered: outcome.unanswered.map(answer => answer.id),
        },
      };
      return finish(base, step, hookSequential, advanced, data, stop, allRecords, [anchor]);
    }
    if (cursor.mode === 'scan' && costUnreadable(cost)) {
      const stop: ScanStop = {
        status: 'cost_unreadable',
        detail: `Batch ${batch.batchNo} gave neither tokens nor a charge in the step, so the ceiling cannot be checked; the next batch was not sent.`,
        raw: cost.lines,
      };
      return finish(base, step, hookSequential, advanced, data, stop, allRecords, [anchor]);
    }
    if (cursor.mode === 'probe') {
      const stop: ScanStop = {
        status: 'probe_done',
        detail: `One question answered. Cost read from the step: ${costUnreadable(cost) ? 'not found' : `${cost.usd} USD, ${cost.inputTokens ?? 'unknown'} input tokens`}.`,
        probe: { parsed: true, rawAnswer: rawExcerpt(payload), callLines: cost.lines },
      };
      return finish(base, step, hookSequential, advanced, data, stop, allRecords, [anchor]);
    }
    if (advanced.next >= advanced.end) {
      const stop: ScanStop = { status: 'complete', detail: `All ${advanced.end - advanced.start} pairs of the run were asked.` };
      return finish(base, step, hookSequential, advanced, data, stop, allRecords, [anchor]);
    }
    const gate = ceilingCheck(advanced);
    if (gate.stop) {
      const stop: ScanStop = { status: 'ceiling', detail: ceilingDetail(gate.why, gate.spentUsd, gate.ceilingUsd, gate.lastBatchUsd) };
      return finish(base, step, hookSequential, advanced, data, stop, allRecords, [anchor]);
    }
    return [
      anchor,
      { type: 'add-step', ...base, step: createScan20Step(advanced) },
      completed(base, step, hookSequential, `scan20: batch ${batch.batchNo} done, ${outcome.answered.length} answered, ${outcome.refused.length} refused; ${advanced.end - advanced.next} pairs left.`),
    ];
  } catch (error) {
    console.error('[agentIntegrationScan] scan20 failed after the model', error);
    return internalError(context, base, step, hookSequential, cursor, data, error);
  }
}

/** A failure of this code, not of the model. It ends the run with its own status and message, and the task still holds the batches done. */
function internalError(
  context: mls.msg.ExecutionContext,
  base: IntentBase,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  cursor: ScanCursor | undefined,
  data: ScanData | undefined,
  error: unknown,
): mls.msg.AgentIntent[] {
  const stop: ScanStop = { status: 'internal_error', detail: errorText(error) };
  if (!cursor || !data) {
    return [
      { type: 'add-step', ...base, step: resultStep(FINAL_STEP_ID, 'Scan: internal_error', { schema: 'integration-scan/1', status: stop.status, stop }) },
      completed(base, step, hookSequential, `scan20: internal_error: ${stop.detail}`),
    ];
  }
  return finish(base, step, hookSequential, cursor, data, stop, recordsOf(context));
}
