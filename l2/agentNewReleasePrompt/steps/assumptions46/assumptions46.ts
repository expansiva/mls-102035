/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/assumptions46/assumptions46.ts" enhancement="_blank" />

// The last call of the reading, between review45 (and its repairs) and write50: the call of assumptions74 over the
// version that will be written. It gives the module its assumptions and says which repaired findings are still open.

import { recordNrpAnswer } from '/_102035_/l2/agentNewReleasePrompt/helpers/answerLog.js';
import {
  createAssumptions46Step,
  NRP_READING_TRANSPORT_RETRIES,
  nrpReadingPrompt,
  nrpReviewOutcome,
  parseNrpReadingPrompt,
  readNrpReviewFile,
  readNrpReviewSources,
  type NrpFound,
  type NrpReadingRetry,
  type NrpReviewOutcome,
} from '/_102035_/l2/agentNewReleasePrompt/steps/review45/contracts.js';
import { createWrite50Step, type NrpWritePayload } from '/_102035_/l2/agentNewReleasePrompt/steps/write50/write50.js';
import { unwrapArtifactPayload } from '/_102035_/l2/solution/lib.js';
import {
  buildNs5AssumptionsInput,
  buildNs5AssumptionsTool,
  checkNs5Assumptions,
  readNs5AssumptionsCall,
} from '/_102035_/l2/solution/reviewReading.js';

interface AssumptionsInput extends NrpReadingRetry {
  project: number;
  moduleName: string;
  request: string;
  payload: NrpWritePayload;
  found: NrpFound;
}

export async function beforeNrpAssumptionsStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  let input: AssumptionsInput | null = null;
  try {
    input = await readInput(step);
    const call = await readNs5AssumptionsCall();
    const tool = buildNs5AssumptionsTool(call.schema);
    const sources = await readNrpReviewSources(input.moduleName, input.request, input.payload);
    return [{
      type: 'prompt_ready',
      args: String(step.prompt || ''),
      messageId: context.message.orderAt,
      threadId: context.message.threadId,
      taskId: context.task?.PK || '',
      hookSequential,
      parentStepId: parentStep.stepId,
      systemPrompt: call.systemPrompt,
      humanPrompt: nrpReadingPrompt(buildNs5AssumptionsInput(sources, input.found.sent), input.gateFeedback),
      tools: [tool],
      toolChoice: { type: 'function', function: { name: tool.function.name } },
    }];
  } catch (error) {
    return withoutAssumptions(context, parentStep, step, hookSequential, input, error);
  }
}

export async function afterNrpAssumptionsStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  let input: AssumptionsInput | null = null;
  try {
    input = await readInput(step);
    const { project, moduleName, request, found, transportAttempt } = input;
    const payload = unwrapArtifactPayload(step.interaction?.payload?.[0]);
    const sources = await readNrpReviewSources(moduleName, request, input.payload);
    const reading = isRecord(payload) ? checkNs5Assumptions(sources, found.sent, payload) : null;
    if (!reading || reading.issues.length) {
      const failure = reading ? reading.issues.join('\n') : 'The assumptions call returned no usable answer.';
      if (transportAttempt >= NRP_READING_TRANSPORT_RETRIES) throw new Error(failure);
      const base = baseOf(context, parentStep);
      return [
        {
          type: 'add-step', ...base,
          step: createAssumptions46Step(moduleName, request, { transportAttempt: transportAttempt + 1, gateFeedback: failure }),
        },
        {
          type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'completed', cleaner: 'input_output',
          traceMsg: `assumptions46 transport retry ${transportAttempt + 1} scheduled: ${failure}`,
        },
      ];
    }
    await recordNrpAnswer({ project, moduleName, context, step, kind: 'assumptions', attempt: transportAttempt + 1 });
    const outcome = nrpReviewOutcome(found, reading);
    return write(context, parentStep, step, hookSequential, input, outcome,
      `assumptions46 read ${reading.assumptions.length} assumptions; warnings: ${outcome.warnings.length}.`);
  } catch (error) {
    return withoutAssumptions(context, parentStep, step, hookSequential, input, error);
  }
}

async function readInput(step: mls.msg.AIAgentStep): Promise<AssumptionsInput> {
  const project = mls.actualProject || 0;
  const prompt = parseNrpReadingPrompt(String(step.prompt || ''), project);
  const { payload, found } = await readNrpReviewFile(project, prompt.moduleName, prompt.request);
  if (!found) throw new Error(`The reading of ${prompt.moduleName} has not run for this request.`);
  return { project, ...prompt, payload, found };
}

/** A call that fails refuses nothing: the version is written and the module keeps its assumptions. */
function withoutAssumptions(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  input: AssumptionsInput | null,
  error: unknown,
): mls.msg.AgentIntent[] {
  console.error('[agentNewReleasePrompt] assumptions46 could not read the assumptions', error);
  const reason = error instanceof Error ? error.message : String(error);
  if (!input) {
    return [{
      type: 'update-status', ...baseOf(context, parentStep), stepId: step.stepId, hookSequential,
      status: 'failed', cleaner: 'input_output', traceMsg: reason,
    }];
  }
  return write(context, parentStep, step, hookSequential, input, nrpReviewOutcome(input.found, { reason }),
    `assumptions46 read nothing: ${reason}`);
}

function write(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  input: AssumptionsInput,
  review: NrpReviewOutcome,
  note: string,
): mls.msg.AgentIntent[] {
  const base = baseOf(context, parentStep);
  const modelCalls = input.payload.modelCalls + input.transportAttempt + 1;
  return [
    { type: 'add-step', ...base, step: createWrite50Step({ ...input.payload, modelCalls, review }) },
    { type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'completed', cleaner: 'input_output', traceMsg: note },
  ];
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
