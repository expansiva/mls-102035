/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/review72/agentNs5Review.ts" enhancement="_blank"/>

import { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { getAllSteps } from '/_102027_/l2/aiAgentHelper.js';
import {
  createNs5RetryStep,
  markNs5Step,
  ns5ErrorCodes,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import {
  ns5LogBegin,
  ns5LogConclude,
  ns5LogStop,
  type Ns5LogEntry,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Log.js';
import {
  NS5_STEP_HOOKS,
  drainWaitingSiblings,
  updateStatus,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Dispatch.js';
import { readNs5OperationBlock } from '/_102035_/l2/solution/operationBlock.js';
import {
  accessFile,
  displayPath,
  draftFile,
  integrationFile,
  journeyFile,
  journeyIndexFile,
  moduleFile,
  ontologyEntityFile,
  ontologyIndexFile,
  readDefsJson,
  readJson,
  readPipeline,
  rulesFile,
  workflowsFile,
  writeJson,
  writePipeline,
  type Ns5FileInfo,
} from '/_102035_/l2/solution/fs.js';
import { unwrapArtifactPayload } from '/_102035_/l2/solution/lib.js';
import { ns5OntologyEntityIds, type Ns5OntologyAnyIndex } from '/_102035_/l2/solution/ontologyView.js';
import { ns5RuleEntries } from '/_102035_/l2/solution/rulesView.js';
import {
  ns5ReviewHeldFindings,
  planNs5ReviewTasks,
  type Ns5ReviewDraft,
} from '/_102035_/l2/agentNewSolution5/steps/review72/contracts.js';
import {
  buildNs5ReviewInput,
  buildNs5ReviewTool,
  checkNs5Review,
  readNs5ReviewCall,
  type Ns5ReviewSources,
} from '/_102035_/l2/solution/reviewReading.js';
import {
  clearNs5ReviewRepairState,
  ns5ReviewDoneAnchor,
  readNs5ReviewOracleFindings,
  startNs5ReviewRound,
} from '/_102035_/l2/agentNewSolution5/steps/review72/repair.js';
import type {
  Ns5AccessArtifact,
  Ns5IntegrationArtifact,
  Ns5JourneyArtifact,
  Ns5JourneyIndexArtifact,
  Ns5ModuleArtifact,
  Ns5OntologyAnyEntity,
  Ns5PipelineState,
  Ns5PipelineStepState,
  Ns5ReviewFinding,
  Ns5RulesAny,
  Ns5WorkflowsArtifact,
} from '/_102035_/l2/solution/types.js';

/** One retry in the step, whether the call failed or its answer did not fit the tool schema. */
const MAX_TRANSPORT_RETRIES = 1;

interface ReviewArgs {
  planId: string;
  moduleName: string;
  transportAttempt: number;
  gateFeedback: string;
}

/** What the step reads from disk: what goes into the call and what the answer is written over. */
export interface Ns5ReviewRead {
  sources: Ns5ReviewSources;
  moduleArtifact: Ns5ModuleArtifact;
}

export function buildNs5ReviewHumanPrompt(sources: Ns5ReviewSources, gateFeedback?: string, previous?: Record<string, unknown>): string {
  const input = buildNs5ReviewInput(sources);
  if (!gateFeedback) return input;
  return [
    input,
    '',
    '## Deterministic repair required',
    gateFeedback,
    ...(previous ? ['', '## Current draft; keep unrelated items', JSON.stringify(previous)] : []),
  ].join('\n');
}

export async function beforeNs5ReviewPromptStep(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  args?: string,
): Promise<mls.msg.AgentIntent[]> {
  if (!context.task) throw new Error('[agentNewSolution5:review72] task invalid');
  let moduleName = '';
  try {
    const parsed = resolveArgs(context, args || step.prompt);
    moduleName = parsed.moduleName;
    await requireIntegration70(moduleName);
    await ns5LogBegin(context, moduleName);
    const { sources } = await readNs5ReviewSources(moduleName);
    const [call, draft] = await Promise.all([
      readNs5ReviewCall(),
      parsed.gateFeedback ? readJson<Ns5ReviewDraft>(draftFile(moduleName, 'review72')) : Promise.resolve(null),
    ]);
    return [promptReady(
      context,
      parentStep,
      hookSequential,
      args || String(step.prompt || ''),
      call.systemPrompt,
      buildNs5ReviewHumanPrompt(sources, parsed.gateFeedback, draft?.response),
      buildNs5ReviewTool(call.schema),
    )];
  } catch (error) {
    return failStep(context, parentStep, step, hookSequential, moduleName, error);
  }
}

/** One call: its findings go back to their owners once. Nothing of this hook fails the run. */
export async function afterNs5ReviewPromptStep(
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
      const failure = readPromptFailure(step, 'review72 returned no usable review artifact.');
      if (parsed.transportAttempt < MAX_TRANSPORT_RETRIES) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('review72', moduleName, 'transport', parsed.transportAttempt + 1)),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `review72 transport retry ${parsed.transportAttempt + 1} scheduled: ${failure}`),
        ];
      }
      return await skipReading(context, mutationParent, step, hookSequential, moduleName, failure);
    }

    await requireIntegration70(moduleName);
    const { sources } = await readNs5ReviewSources(moduleName);
    const pipeline = await writeStepState(await requirePipeline(moduleName), {
      status: 'running',
      updatedAt: new Date().toISOString(),
    });
    const { findings, normalizations, issues } = checkNs5Review(sources, payload);
    const draft: Ns5ReviewDraft = { response: payload, findings, normalizations };
    await writeJson(draftFile(moduleName, 'review72'), draft);
    if (issues.length) {
      const feedback = issues.join('\n');
      if (parsed.transportAttempt < MAX_TRANSPORT_RETRIES) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('review72', moduleName, 'transport', parsed.transportAttempt + 1, { gateFeedback: feedback })),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `review72 gate scheduled retry ${parsed.transportAttempt + 1}.`),
        ];
      }
      return await skipReading(context, mutationParent, step, hookSequential, moduleName, feedback);
    }

    await clearNs5ReviewRepairState(moduleName);
    const { findings: checked, failure } = await checkedFindings(moduleName);
    const all = [...findings, ...checked];
    const held = ns5ReviewHeldFindings(sources, all);
    if (checked.length || held.length) {
      await writeJson(draftFile(moduleName, 'review72'), { ...draft, findings: all, ...(held.length ? { held } : {}) });
    }
    const tasks = planNs5ReviewTasks(sources, all);
    // While an owner repairs, the step is not approved and there is no done anchor: nothing after it starts.
    await writeStepState(pipeline, {
      status: tasks.length ? 'running' : 'approved',
      updatedAt: new Date().toISOString(),
      ...(normalizations.length ? { normalizations } : {}),
      ...(failure ? { checksSkipped: failure } : {}),
      ...(pipeline.invocation.fast ? { autoReason: 'fast' } : {}),
    });
    await ns5LogConclude(context, moduleName, 'review', failure ? [notReviewed(moduleName, `The final checks did not run: ${failure}`)] : []);
    const counts = `findings: ${findings.length}${checked.length ? `; checks: ${checked.length}` : ''}${failure ? `; checks not run: ${failure}` : ''}`;
    if (tasks.length) {
      return [
        ...await startNs5ReviewRound(context, mutationParent, step, moduleName, tasks),
        updateStatus(context, mutationParent, step, hookSequential, 'completed',
          `review72 ${counts}; repairs: ${tasks.map(task => task.owner).join(', ')}`),
      ];
    }
    return [
      ...ns5ReviewDoneAnchor(context, mutationParent, moduleName),
      updateStatus(context, mutationParent, step, hookSequential, 'completed', `review72 approved; ${counts}`),
    ];
  } catch (error) {
    try {
      return await approveSkipped(context, findMutableParent(context, parentStep), step, hookSequential, moduleName, errorMessage(error));
    } catch {
      return failStep(context, parentStep, step, hookSequential, moduleName, error);
    }
  }
}

/**
 * l4_p4_425 s2: a check that cannot run leaves the errors to finalize80. It never stops the reading; why it
 * did not run goes to the step state, which finalize80 copies into a warning.
 */
async function checkedFindings(moduleName: string): Promise<{ findings: Ns5ReviewFinding[]; failure: string }> {
  try {
    return { findings: await readNs5ReviewOracleFindings(moduleName), failure: '' };
  } catch (error) {
    return { findings: [], failure: errorMessage(error) };
  }
}

/** No reading to act on: what the checks of finalize80 refuse still goes back to its owners. */
async function skipReading(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  moduleName: string,
  reason: string,
): Promise<mls.msg.AgentIntent[]> {
  const { findings: checked, failure } = await checkedFindings(moduleName);
  const sources = checked.length ? (await readNs5ReviewSources(moduleName)).sources : undefined;
  const tasks = sources ? planNs5ReviewTasks(sources, checked) : [];
  const held = sources ? ns5ReviewHeldFindings(sources, checked) : [];
  if (!tasks.length) return approveSkipped(context, parentStep, step, hookSequential, moduleName, reason, failure, held);
  await ns5LogConclude(context, moduleName, 'review', [notReviewed(moduleName)]);
  await clearNs5ReviewRepairState(moduleName);
  const draft: Ns5ReviewDraft = { response: {}, findings: checked, normalizations: [], ...(held.length ? { held } : {}) };
  await writeJson(draftFile(moduleName, 'review72'), draft);
  await writeStepState(await requirePipeline(moduleName), {
    status: 'running',
    updatedAt: new Date().toISOString(),
    skipReason: reason,
  });
  return [
    ...await startNs5ReviewRound(context, parentStep, step, moduleName, tasks),
    updateStatus(context, parentStep, step, hookSequential, 'completed',
      `review72 skipped: ${reason}; repairs: ${tasks.map(task => task.owner).join(', ')}`),
  ];
}

/** Every file here was written by an approved step: one that cannot be read is a failure, not a skip. */
export async function readNs5ReviewSources(moduleName: string): Promise<Ns5ReviewRead> {
  const pipeline = await requirePipeline(moduleName);
  const moduleArtifact = await readRequired<Ns5ModuleArtifact>(moduleFile(moduleName));
  const journeyIndex = await readRequired<Ns5JourneyIndexArtifact>(journeyIndexFile(moduleName));
  const journeys: Ns5JourneyArtifact[] = [];
  for (const entry of journeyIndex.journeys) {
    journeys.push(await readRequired<Ns5JourneyArtifact>(journeyFile(moduleName, entry.journeyId)));
  }
  const ontologyIndex = await readRequired<Ns5OntologyAnyIndex>(ontologyIndexFile(moduleName));
  const entities: Ns5OntologyAnyEntity[] = [];
  for (const entityId of ns5OntologyEntityIds(ontologyIndex)) {
    entities.push(await readRequired<Ns5OntologyAnyEntity>(ontologyEntityFile(moduleName, entityId)));
  }
  const rules = await readRequired<Ns5RulesAny>(rulesFile(moduleName));
  const workflows = await readRequired<Ns5WorkflowsArtifact>(workflowsFile(moduleName));
  return {
    moduleArtifact,
    sources: {
      moduleName,
      request: moduleArtifact.sourcePrompt || pipeline.sourcePrompt,
      ...(moduleArtifact.laterRequests ? { laterRequests: moduleArtifact.laterRequests } : {}),
      operationBlock: await readNs5OperationBlock(moduleName),
      userLanguage: moduleArtifact.userLanguage,
      journeys,
      entities,
      rules: ns5RuleEntries(rules),
      processes: workflows.processes,
      access: await readRequired<Ns5AccessArtifact>(accessFile(moduleName)),
      integration: await readRequired<Ns5IntegrationArtifact>(integrationFile(moduleName)),
    },
  };
}

async function approveSkipped(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  moduleName: string,
  reason: string,
  checksSkipped = '',
  held: Ns5ReviewFinding[] = [],
): Promise<mls.msg.AgentIntent[]> {
  // Nothing was taken from this reading: what an earlier run left does not reach the report.
  await clearNs5ReviewRepairState(moduleName);
  const empty: Ns5ReviewDraft = { response: {}, findings: [], normalizations: [], ...(held.length ? { held } : {}) };
  await writeJson(draftFile(moduleName, 'review72'), empty);
  await writeStepState(await requirePipeline(moduleName), {
    status: 'approved',
    updatedAt: new Date().toISOString(),
    skipReason: reason,
    ...(checksSkipped ? { checksSkipped } : {}),
  });
  await ns5LogConclude(context, moduleName, 'review', [notReviewed(moduleName)]);
  return [
    ...ns5ReviewDoneAnchor(context, parentStep, moduleName),
    updateStatus(context, parentStep, step, hookSequential, 'completed', `review72 skipped: ${reason}`),
  ];
}

/** The review only reads: without it nothing is known to be missing. */
function notReviewed(moduleName: string, why = 'The reading of the design could not be used.'): Ns5LogEntry {
  return { item: 'review', type: 'warning', what: 'unchecked', where: `l4/${moduleName}/`, why, todo: 'l4' };
}

async function failStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  moduleName: string,
  error: unknown,
): Promise<mls.msg.AgentIntent[]> {
  const message = errorMessage(error);
  let trace = message;
  try {
    await recordFailure(moduleName, message, ns5ErrorCodes(error));
  } catch (writeError) {
    trace = `${message} (pipeline write failed: ${errorMessage(writeError)})`;
  }
  trace += await ns5LogStop(context, moduleName, 'review', message);
  return [
    ...drainWaitingSiblings(context, step, hookSequential, `stopped: ${message}`),
    updateStatus(context, parentStep, step, hookSequential, 'failed', trace),
  ];
}

async function requireIntegration70(moduleName: string): Promise<void> {
  if (!moduleName) throw new Error('review72 needs a moduleName.');
  const pipeline = await requirePipeline(moduleName);
  if (pipeline.steps.integration70?.status !== 'approved') {
    throw new Error(`integration70 must be approved before review72 (${moduleName}).`);
  }
}

async function requirePipeline(moduleName: string): Promise<Ns5PipelineState> {
  const pipeline = await readPipeline(moduleName);
  if (!pipeline) throw new Error(`pipeline.json is missing for ${moduleName}.`);
  return pipeline;
}

async function readRequired<T>(file: Ns5FileInfo): Promise<T> {
  const value = await readDefsJson<T>(file);
  if (!value) throw new Error(`review72 cannot read ${displayPath(file)}.`);
  return value;
}

async function writeStepState(
  pipeline: Ns5PipelineState,
  next: Ns5PipelineStepState,
): Promise<Ns5PipelineState> {
  const updated = markNs5Step(pipeline, 'review72', next);
  await writePipeline(updated);
  return updated;
}

async function recordFailure(moduleName: string, error: string, codes: readonly string[] = []): Promise<void> {
  if (!moduleName) return;
  const pipeline = await readPipeline(moduleName);
  if (!pipeline) return;
  await writeStepState(pipeline, {
    status: 'failed',
    updatedAt: new Date().toISOString(),
    error,
    ...(codes.length ? { codes: [...codes] } : {}),
  });
}

function resolveArgs(context: mls.msg.ExecutionContext, value: unknown): ReviewArgs {
  const root = parseRecord(value);
  const moduleName = text(root.moduleName) || memoryString(context, 'moduleName');
  return {
    planId: text(root.planId) || 'review72',
    moduleName,
    transportAttempt: integer(root.transportAttempt),
    gateFeedback: text(root.gateFeedback),
  };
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

NS5_STEP_HOOKS.review72 = {
  beforePromptStep: beforeNs5ReviewPromptStep,
  afterPromptStep: afterNs5ReviewPromptStep,
};
