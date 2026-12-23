/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/review45/review45.ts" enhancement="_blank" />

// After gate40, on a module that has `assumptions`: the findings call of review72 over the edited L4.

import { recordNrpAnswer } from '/_102035_/l2/agentNewReleasePrompt/helpers/answerLog.js';
import { loadNrpArtifacts } from '/_102035_/l2/agentNewReleasePrompt/helpers/artifacts.js';
import { createGate40Step } from '/_102035_/l2/agentNewReleasePrompt/steps/gate40/gate40.js';
import {
  createReview45Step,
  NRP_READING_TRANSPORT_RETRIES,
  nrpReadingPrompt,
  nrpReviewKinds,
  nrpReviewSources,
  nrpToAssumptions,
  parseNrpReadingPrompt,
  readNrpReviewCall,
  readNrpReviewFile,
  readNrpReviewSources,
  splitNrpFindings,
  writeNrpReviewFile,
  type NrpFound,
  type NrpReadingRetry,
  type NrpReviewFile,
} from '/_102035_/l2/agentNewReleasePrompt/steps/review45/contracts.js';
import { unwrapArtifactPayload } from '/_102035_/l2/solution/lib.js';
import { buildNs5ReviewInput, checkNs5Review, isNs5ReviewSent } from '/_102035_/l2/solution/reviewReading.js';

interface ReviewInput extends NrpReadingRetry {
  project: number;
  moduleName: string;
  request: string;
  file: NrpReviewFile;
}

export async function beforeNrpReviewStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  let input: ReviewInput | null = null;
  try {
    input = await readInput(step);
    const call = await readNrpReviewCall();
    const sources = await readNrpReviewSources(input.moduleName, input.request, input.file.payload);
    return [{
      type: 'prompt_ready',
      args: String(step.prompt || ''),
      messageId: context.message.orderAt,
      threadId: context.message.threadId,
      taskId: context.task?.PK || '',
      hookSequential,
      parentStepId: parentStep.stepId,
      systemPrompt: call.systemPrompt,
      humanPrompt: nrpReadingPrompt(buildNs5ReviewInput(sources), input.gateFeedback),
      tools: [call.tool],
      toolChoice: { type: 'function', function: { name: call.tool.function.name } },
    }];
  } catch (error) {
    return withoutReading(context, parentStep, step, hookSequential, input, error);
  }
}

/** One reading: its findings go back to the edit once, and nothing reads the findings again. */
export async function afterNrpReviewStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  let input: ReviewInput | null = null;
  try {
    input = await readInput(step);
    const { project, moduleName, request, file, transportAttempt } = input;
    const payload = unwrapArtifactPayload(step.interaction?.payload?.[0]);
    const sources = await readNrpReviewSources(moduleName, request, file.payload);
    const reading = isRecord(payload) ? checkNs5Review(sources, payload, row => ({ fromLatest: row.fromLatest === true })) : null;
    if (!reading || reading.issues.length) {
      const failure = reading ? reading.issues.join('\n') : 'The reading returned no usable answer.';
      if (transportAttempt >= NRP_READING_TRANSPORT_RETRIES) throw new Error(failure);
      const base = baseOf(context, parentStep);
      return [
        {
          type: 'add-step', ...base,
          step: createReview45Step(moduleName, request, { transportAttempt: transportAttempt + 1, gateFeedback: failure }),
        },
        {
          type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'completed', cleaner: 'input_output',
          traceMsg: `review45 transport retry ${transportAttempt + 1} scheduled: ${failure}`,
        },
      ];
    }
    await recordNrpAnswer({ project, moduleName, context, step, kind: 'review', attempt: transportAttempt + 1 });
    // The version in editing is still the one before this request: write50 has not run.
    const before = nrpReviewSources(moduleName, await loadNrpArtifacts(moduleName), request, '', '');
    const { counted, older } = splitNrpFindings(reading.findings, before, sources);
    const modelCalls = file.payload.modelCalls + transportAttempt + 1;
    const found: NrpFound = {
      read: { ...file.payload, modelCalls },
      sent: counted.filter(isNs5ReviewSent),
      unsent: counted.filter(finding => !isNs5ReviewSent(finding)),
      older,
      normalizations: reading.normalizations,
      refused: [],
      failures: [],
      reasons: [],
    };
    const note = `review45 findings: ${counted.length} of this request, ${older.length} older.`;
    const kinds = nrpReviewKinds(found.sent);
    if (!kinds.length) return await nrpToAssumptions(context, parentStep, step, hookSequential, found.read, found, note);
    await writeNrpReviewFile(project, moduleName, { payload: found.read, found });
    const base = baseOf(context, parentStep);
    return [
      {
        type: 'add-step', ...base, step: createGate40Step({
          moduleName,
          request,
          triage: file.payload.triage,
          applied: [],
          repaired: file.payload.repairRounds || [],
          modelCalls,
          stat: { phase: 'done', added: [], discarded: [] },
          review: { kinds, pending: kinds, refused: [] },
        }),
      },
      {
        type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'completed', cleaner: 'input_output',
        traceMsg: `${note} Sent back to: ${kinds.join(', ')}.`,
      },
    ];
  } catch (error) {
    return withoutReading(context, parentStep, step, hookSequential, input, error);
  }
}

async function readInput(step: mls.msg.AIAgentStep): Promise<ReviewInput> {
  const project = mls.actualProject || 0;
  const prompt = parseNrpReadingPrompt(String(step.prompt || ''), project);
  const file = await readNrpReviewFile(project, prompt.moduleName, prompt.request);
  return { project, ...prompt, file };
}

/** A reading that fails refuses nothing: the edit gate40 approved goes on to the assumptions call. */
async function withoutReading(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  input: ReviewInput | null,
  error: unknown,
): Promise<mls.msg.AgentIntent[]> {
  console.error('[agentNewReleasePrompt] review45 could not read the edit', error);
  const reason = error instanceof Error ? error.message : String(error);
  if (!input) {
    return [{
      type: 'update-status', ...baseOf(context, parentStep), stepId: step.stepId, hookSequential,
      status: 'failed', cleaner: 'input_output', traceMsg: reason,
    }];
  }
  const read = { ...input.file.payload, modelCalls: input.file.payload.modelCalls + input.transportAttempt + 1 };
  const found: NrpFound = {
    read, sent: [], unsent: [], older: [], normalizations: [], refused: [], failures: ['reading'], reasons: [reason],
  };
  return nrpToAssumptions(context, parentStep, step, hookSequential, read, found, `review45 read nothing: ${reason}`);
}

function baseOf(context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep) {
  return {
    messageId: context.message.orderAt, threadId: context.message.threadId,
    taskId: context.task?.PK || '', parentStepId: parentStep.stepId,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
