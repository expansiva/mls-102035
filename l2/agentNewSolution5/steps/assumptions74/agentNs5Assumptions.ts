/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/assumptions74/agentNs5Assumptions.ts" enhancement="_blank"/>

// Runs beside onboarding75, after review72 and its repairs. It only adds `assumptions` to the module file
// and says which repaired items are still open. Whatever fails here skips the step: it never fails the run.

import { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { getAllSteps } from '/_102027_/l2/aiAgentHelper.js';
import { createNs5RetryStep, writeNs5StepState } from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import { ns5LogBegin, ns5LogConclude } from '/_102035_/l2/agentNewSolution5/helpers/ns5Log.js';
import { NS5_STEP_HOOKS, updateStatus } from '/_102035_/l2/agentNewSolution5/helpers/ns5Dispatch.js';
import { compileNs5Defs, formatNs5CompileFeedback } from '/_102035_/l2/agentNewSolution5/helpers/ns5Compile.js';
import {
  displayPath,
  draftFile,
  moduleFile,
  readJson,
  readPipeline,
  readSourceText,
  writeDefs,
  writeJson,
  writeSourceText,
} from '/_102035_/l2/solution/fs.js';
import { unwrapArtifactPayload } from '/_102035_/l2/solution/lib.js';
import { readNs5ReviewSources } from '/_102035_/l2/agentNewSolution5/steps/review72/agentNs5Review.js';
import type { Ns5ReviewDraft } from '/_102035_/l2/agentNewSolution5/steps/review72/contracts.js';
import {
  buildNs5AssumptionsInput,
  buildNs5AssumptionsTool,
  checkNs5Assumptions,
  isNs5ReviewSent,
  readNs5AssumptionsCall,
} from '/_102035_/l2/solution/reviewReading.js';
import type { Ns5AssumptionsDraft } from '/_102035_/l2/agentNewSolution5/steps/assumptions74/contracts.js';
import type {
  Ns5ModuleArtifact,
  Ns5PipelineState,
  Ns5ReviewFinding,
} from '/_102035_/l2/solution/types.js';

/** One retry in the step, whether the call failed or its answer did not fit the tool schema. */
const MAX_TRANSPORT_RETRIES = 1;

interface AssumptionsArgs {
  moduleName: string;
  transportAttempt: number;
  gateFeedback: string;
}

export async function beforeNs5AssumptionsPromptStep(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  args?: string,
): Promise<mls.msg.AgentIntent[]> {
  if (!context.task) throw new Error('[agentNewSolution5:assumptions74] task invalid');
  let moduleName = '';
  try {
    const parsed = resolveArgs(context, args || step.prompt);
    moduleName = parsed.moduleName;
    await requireReview72(moduleName);
    await ns5LogBegin(context, moduleName);
    const { sources } = await readNs5ReviewSources(moduleName);
    const call = await readNs5AssumptionsCall();
    const input = buildNs5AssumptionsInput(sources, await readSentItems(moduleName));
    return [promptReady(
      context,
      parentStep,
      hookSequential,
      args || String(step.prompt || ''),
      call.systemPrompt,
      parsed.gateFeedback ? `${input}\n\n## Deterministic repair required\n${parsed.gateFeedback}` : input,
      buildNs5AssumptionsTool(call.schema),
    )];
  } catch (error) {
    return approveSkipped(context, parentStep, step, hookSequential, moduleName, errorMessage(error));
  }
}

export async function afterNs5AssumptionsPromptStep(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  let moduleName = '';
  try {
    const parsed = resolveArgs(context, step.prompt);
    moduleName = parsed.moduleName;
    const mutationParent = findMutableParent(context, parentStep);
    const payload = unwrapArtifactPayload(step.interaction?.payload?.[0]);
    if (!isRecord(payload)) {
      const failure = readPromptFailure(step, 'assumptions74 returned no usable assumptions artifact.');
      if (parsed.transportAttempt < MAX_TRANSPORT_RETRIES) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('assumptions74', moduleName, 'transport', parsed.transportAttempt + 1)),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `assumptions74 transport retry ${parsed.transportAttempt + 1} scheduled: ${failure}`),
        ];
      }
      return await approveSkipped(context, parentStep, step, hookSequential, moduleName, failure);
    }

    await requireReview72(moduleName);
    const { sources, moduleArtifact } = await readNs5ReviewSources(moduleName);
    const { assumptions, stillOpen, normalizations, issues } = checkNs5Assumptions(sources, await readSentItems(moduleName), payload);
    if (issues.length) {
      const feedback = issues.join('\n');
      if (parsed.transportAttempt < MAX_TRANSPORT_RETRIES) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('assumptions74', moduleName, 'transport', parsed.transportAttempt + 1, { gateFeedback: feedback })),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `assumptions74 gate scheduled retry ${parsed.transportAttempt + 1}.`),
        ];
      }
      return await approveSkipped(context, parentStep, step, hookSequential, moduleName, feedback);
    }
    const draft: Ns5AssumptionsDraft = { response: payload, assumptions, stillOpen, normalizations };
    await writeJson(draftFile(moduleName, 'assumptions74'), draft);

    // The spread keeps what module10 and ontology30 wrote, `details` included.
    const before = await readSourceText(moduleFile(moduleName));
    const reviewed: Ns5ModuleArtifact = { ...moduleArtifact, assumptions };
    const artifactPaths = [await writeDefs(moduleFile(moduleName), `${moduleName}Module`, reviewed, 'Ns5ModuleArtifact')];
    const compile = await compileNs5Defs([moduleFile(moduleName)]);
    if (compile.status === 'errors') {
      await writeSourceText(moduleFile(moduleName), before);
      await compileNs5Defs([moduleFile(moduleName)]);
      return await approveSkipped(context, parentStep, step, hookSequential, moduleName, formatNs5CompileFeedback(compile));
    }
    const pipeline = await requirePipeline(moduleName);
    await writeNs5StepState(moduleName, 'assumptions74', {
      status: 'approved',
      updatedAt: new Date().toISOString(),
      artifactPaths,
      compile,
      ...(normalizations.length ? { normalizations } : {}),
      ...(pipeline.invocation.fast ? { autoReason: 'fast' } : {}),
    });
    await ns5LogConclude(context, moduleName, 'assumptions');
    return [
      ...doneAnchor(context, mutationParent, moduleName, artifactPaths),
      updateStatus(context, mutationParent, step, hookSequential, 'completed',
        `assumptions74 approved: ${artifactPaths.join(', ')}; assumptions: ${assumptions.length}; still open: ${stillOpen.length}`),
    ];
  } catch (error) {
    return approveSkipped(context, parentStep, step, hookSequential, moduleName, errorMessage(error));
  }
}

/** The findings review72 sent to their owners, in the order both prompts number them. */
async function readSentItems(moduleName: string): Promise<Ns5ReviewFinding[]> {
  const draft = await readJson<Ns5ReviewDraft>(draftFile(moduleName, 'review72'));
  return (draft?.findings || []).filter(isNs5ReviewSent);
}

/** The step is done either way; a state that cannot be written stays in the trace. */
async function approveSkipped(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  moduleName: string,
  reason: string,
): Promise<mls.msg.AgentIntent[]> {
  const parent = findMutableParent(context, parentStep);
  let trace = `assumptions74 skipped: ${reason}`;
  try {
    const empty: Ns5AssumptionsDraft = { response: {}, assumptions: [], stillOpen: [], normalizations: [] };
    await writeJson(draftFile(moduleName, 'assumptions74'), empty);
    await writeNs5StepState(moduleName, 'assumptions74', {
      status: 'approved',
      updatedAt: new Date().toISOString(),
      skipReason: reason,
    });
    await ns5LogConclude(context, moduleName, 'assumptions', [{
      item: 'assumptions', type: 'error', what: 'missing', where: displayPath(moduleFile(moduleName)),
      why: 'The assumptions of the design could not be written.', todo: 'l4',
    }]);
  } catch (error) {
    trace = `${trace} (pipeline write failed: ${errorMessage(error)})`;
  }
  return [
    ...doneAnchor(context, parent, moduleName, []),
    updateStatus(context, parent, step, hookSequential, 'completed', trace),
  ];
}

async function requireReview72(moduleName: string): Promise<void> {
  if (!moduleName) throw new Error('assumptions74 needs a moduleName.');
  const pipeline = await requirePipeline(moduleName);
  if (pipeline.steps.review72?.status !== 'approved') {
    throw new Error(`review72 must be approved before assumptions74 (${moduleName}).`);
  }
}

function resolveArgs(context: mls.msg.ExecutionContext, value: unknown): AssumptionsArgs {
  const root = parseRecord(value);
  return {
    moduleName: text(root.moduleName) || memoryString(context, 'moduleName'),
    transportAttempt: integer(root.transportAttempt),
    gateFeedback: text(root.gateFeedback),
  };
}

function doneAnchor(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  moduleName: string,
  artifactPaths: string[],
): mls.msg.AgentIntentAddStep[] {
  if (getAllSteps(context.task?.iaCompressed?.nextSteps).some(item => item.planning?.planId === 'assumptions74-done')) return [];
  return [addStep(context, parentStep, {
    type: 'result',
    stepId: 0,
    interaction: null,
    stepTitle: 'Assumptions done',
    status: 'completed',
    nextSteps: [],
    result: JSON.stringify({ moduleName, artifactPaths, completedStep: 'assumptions74', nextStep: 'finalize80' }),
    planning: { planId: 'assumptions74-done', dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
  } as mls.msg.AIResultStep)];
}

async function requirePipeline(moduleName: string): Promise<Ns5PipelineState> {
  const pipeline = await readPipeline(moduleName);
  if (!pipeline) throw new Error(`pipeline.json is missing for ${moduleName}.`);
  return pipeline;
}

function promptReady(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  hookSequential: number,
  args: string,
  systemPrompt: string,
  humanPrompt: string,
  tool: mls.msg.LLMTool,
): mls.msg.AgentIntentPromptReady {
  return {
    type: 'prompt_ready',
    args,
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    hookSequential,
    parentStepId: parentStep.stepId,
    systemPrompt,
    humanPrompt,
    tools: [tool],
    toolChoice: { type: 'function', function: { name: tool.function.name } },
  };
}

function addStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIPayload,
): mls.msg.AgentIntentAddStep {
  return {
    type: 'add-step',
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    parentStepId: parentStep.stepId,
    step,
  };
}

function findMutableParent(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
): mls.msg.AIAgentStep {
  const all = getAllSteps(context.task?.iaCompressed?.nextSteps);
  const current = all.find(item => item.stepId === parentStep.stepId);
  if (isOpenAgent(current)) return current;
  const owner = all.find(candidate => isOpenAgent(candidate)
    && (candidate.nextSteps?.some(child => child.stepId === parentStep.stepId)
      || candidate.interaction?.payload?.some(child => child.stepId === parentStep.stepId)));
  if (isOpenAgent(owner)) return owner;
  const root = context.task?.iaCompressed?.nextSteps?.[0];
  return root?.type === 'agent' ? root : parentStep;
}

function isOpenAgent(step: mls.msg.AIPayload | undefined): step is mls.msg.AIAgentStep {
  return step?.type === 'agent' && step.status !== 'completed' && step.status !== 'failed';
}

function readPromptFailure(step: mls.msg.AIAgentStep, fallback: string): string {
  const payload = step.interaction?.payload?.[0];
  const recordValue = isRecord(payload) ? payload : parseRecord(payload);
  if (typeof recordValue.result === 'string' && recordValue.result.trim()) return recordValue.result.trim();
  return fallback;
}

function parseRecord(value: unknown): Record<string, unknown> {
  const parsed = parseMaybeJson(value);
  return isRecord(parsed) ? parsed : {};
}

function parseMaybeJson(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const clean = value.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(clean); } catch { return value; }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function integer(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : 0;
}

function memoryString(context: mls.msg.ExecutionContext, key: string): string {
  const value = context.task?.iaCompressed?.longMemory?.[key];
  return typeof value === 'string' ? value.trim() : '';
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

NS5_STEP_HOOKS.assumptions74 = {
  beforePromptStep: beforeNs5AssumptionsPromptStep,
  afterPromptStep: afterNs5AssumptionsPromptStep,
};
