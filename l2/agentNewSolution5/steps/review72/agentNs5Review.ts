/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/review72/agentNs5Review.ts" enhancement="_blank"/>

import { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { getAllSteps } from '/_102027_/l2/aiAgentHelper.js';
import {
  createNs5RetryStep,
  markNs5Step,
  ns5ErrorCodes,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import {
  NS5_STEP_HOOKS,
  drainWaitingSiblings,
  updateStatus,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Dispatch.js';
import { compileNs5Defs, formatNs5CompileFeedback } from '/_102035_/l2/agentNewSolution5/helpers/ns5Compile.js';
import { readNs5OperationBlock } from '/_102035_/l2/agentNewSolution5/helpers/ns5Operation.js';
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
  readAgentJson,
  readAgentText,
  readDefsJson,
  readJson,
  readPipeline,
  rulesFile,
  workflowsFile,
  writeDefs,
  writeJson,
  writePipeline,
  type Ns5FileInfo,
} from '/_102035_/l2/solution/fs.js';
import { createStrictArtifactTool, unwrapArtifactPayload } from '/_102035_/l2/solution/lib.js';
import { ns5OntologyEntityIds, type Ns5OntologyAnyIndex } from '/_102035_/l2/solution/ontologyView.js';
import { ns5RuleEntries } from '/_102035_/l2/solution/rulesView.js';
import {
  buildNs5ReviewInput,
  checkNs5Review,
  planNs5ReviewTasks,
  type Ns5ReviewDraft,
  type Ns5ReviewSources,
} from '/_102035_/l2/agentNewSolution5/steps/review72/contracts.js';
import {
  NS5_REVIEW_MAX_ROUNDS,
  clearNs5ReviewRepairState,
  concludeNs5ReviewRepairs,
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
  Ns5RulesAny,
  Ns5WorkflowsArtifact,
} from '/_102035_/l2/solution/types.js';

const MAX_REPAIRS = 1;
const MAX_TRANSPORT_RETRIES = 1;

interface ReviewArgs {
  planId: string;
  moduleName: string;
  repairAttempt: number;
  transportAttempt: number;
  gateFeedback: string;
  /** Repair rounds of the findings already run; 0 on the first reading. */
  reviewRound: number;
}

/** What the step reads from disk: what goes into the call and what the answer is written over. */
export interface Ns5ReviewRead {
  sources: Ns5ReviewSources;
  moduleArtifact: Ns5ModuleArtifact;
}

export function buildNs5ReviewTool(
  schema: Record<string, unknown>,
  createTool: (name: string, description: string, artifactSchema: Record<string, unknown>) => mls.msg.LLMTool,
): mls.msg.LLMTool {
  return createTool('submitNs5Review', 'Submit what the design assumes, contradicts and leaves without a way to be done.', schema);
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
  let reviewRound = 0;
  try {
    const parsed = resolveArgs(context, args || step.prompt);
    moduleName = parsed.moduleName;
    reviewRound = parsed.reviewRound;
    await requireIntegration70(moduleName);
    const { sources } = await readNs5ReviewSources(moduleName);
    const [prompt, schema, draft] = await Promise.all([
      readAgentText('steps/review72', 'prompt', '.md'),
      readAgentJson<Record<string, unknown>>('schemas', 'review.schema', '.json'),
      parsed.gateFeedback ? readJson<Ns5ReviewDraft>(draftFile(moduleName, 'review72')) : Promise.resolve(null),
    ]);
    return [promptReady(
      context,
      parentStep,
      hookSequential,
      args || String(step.prompt || ''),
      prompt,
      buildNs5ReviewHumanPrompt(sources, parsed.gateFeedback, draft?.response),
      buildNs5ReviewTool(schema, createStrictArtifactTool),
    )];
  } catch (error) {
    return failReading(context, parentStep, step, hookSequential, moduleName, reviewRound, error);
  }
}

export async function afterNs5ReviewPromptStep(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  let moduleName = '';
  let reviewRound = 0;
  try {
    const parsed = resolveArgs(context, step.prompt);
    moduleName = parsed.moduleName;
    reviewRound = parsed.reviewRound;
    const mutationParent = findMutableParent(context, parentStep);
    const payload = unwrapArtifactPayload(step.interaction?.payload?.[0]);
    if (!isRecord(payload) && parsed.transportAttempt < MAX_TRANSPORT_RETRIES) {
      const failure = readPromptFailure(step, 'review72 returned no usable review artifact.');
      return [
        addStep(context, mutationParent, retryStep(moduleName, 'transport', parsed.transportAttempt + 1, parsed.reviewRound)),
        updateStatus(context, mutationParent, step, hookSequential, 'completed', `review72 transport retry ${parsed.transportAttempt + 1} scheduled: ${failure}`),
      ];
    }

    await requireIntegration70(moduleName);
    if (!isRecord(payload)) {
      const failure = readPromptFailure(step, 'review72 returned no usable review artifact.');
      return approveSkipped(context, mutationParent, step, hookSequential, moduleName, parsed.reviewRound, failure);
    }

    const { sources, moduleArtifact } = await readNs5ReviewSources(moduleName);
    let pipeline = await writeStepState(await requirePipeline(moduleName), {
      status: 'running',
      updatedAt: new Date().toISOString(),
    });
    const { assumptions, findings, issues } = checkNs5Review(sources, payload);
    // A rejected answer replaces nothing an earlier reading of this run left.
    const previous = parsed.reviewRound ? await readJson<Ns5ReviewDraft>(draftFile(moduleName, 'review72')) : null;
    const draft: Ns5ReviewDraft = issues.length
      ? { response: payload, assumptions: previous?.assumptions || [], findings: previous?.findings || [] }
      : { response: payload, assumptions, findings };
    await writeJson(draftFile(moduleName, 'review72'), draft);
    if (issues.length) {
      const feedback = issues.join('\n');
      if (parsed.repairAttempt < MAX_REPAIRS) {
        return [
          addStep(context, mutationParent, retryStep(moduleName, 'repair', parsed.repairAttempt + 1, parsed.reviewRound, feedback)),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `review72 gate scheduled repair ${parsed.repairAttempt + 1}.`),
        ];
      }
      return approveSkipped(context, mutationParent, step, hookSequential, moduleName, parsed.reviewRound, feedback);
    }

    // The spread keeps what module10 and ontology30 wrote, `details` included.
    const reviewed: Ns5ModuleArtifact = { ...moduleArtifact, assumptions };
    const artifactPaths = [await writeDefs(moduleFile(moduleName), `${moduleName}Module`, reviewed, 'Ns5ModuleArtifact')];
    const compile = await compileNs5Defs([moduleFile(moduleName)]);
    // The model only writes strings into this file: a compile error here is a generator defect.
    if (compile.status === 'errors') throw new Error(formatNs5CompileFeedback(compile));
    if (!parsed.reviewRound) await clearNs5ReviewRepairState(moduleName);
    const tasks = parsed.reviewRound < NS5_REVIEW_MAX_ROUNDS ? planNs5ReviewTasks(sources, findings) : [];
    // After repair rounds the L4 has to pass the oracle of finalize80, or it goes back to what it was.
    const reverted = !tasks.length && parsed.reviewRound ? await concludeNs5ReviewRepairs(moduleName) : '';
    // While an owner repairs, the step is not approved and there is no done anchor: nothing after it starts.
    pipeline = await writeStepState(pipeline, {
      status: tasks.length ? 'running' : 'approved',
      updatedAt: new Date().toISOString(),
      artifactPaths,
      compile,
      ...(pipeline.invocation.fast ? { autoReason: 'fast' } : {}),
    });
    const counts = `assumptions: ${assumptions.length}; findings: ${findings.length}${reverted ? `; repairs undone: ${reverted}` : ''}`;
    if (tasks.length) {
      const round = parsed.reviewRound + 1;
      return [
        ...await startNs5ReviewRound(context, mutationParent, step, moduleName, round, tasks, findings),
        updateStatus(context, mutationParent, step, hookSequential, 'completed',
          `review72 ${counts}; repair round ${round}: ${tasks.map(task => task.owner).join(', ')}`),
      ];
    }
    return [
      ...doneAnchor(context, mutationParent, moduleName, artifactPaths),
      updateStatus(context, mutationParent, step, hookSequential, 'completed',
        `review72 approved: ${artifactPaths.join(', ')}; ${counts}`),
    ];
  } catch (error) {
    return failReading(context, parentStep, step, hookSequential, moduleName, reviewRound, error);
  }
}

/** A reading that fails after a repair round does not fail the run: the L4 goes back and the step ends. */
async function failReading(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  moduleName: string,
  reviewRound: number,
  error: unknown,
): Promise<mls.msg.AgentIntent[]> {
  if (reviewRound) {
    try {
      const message = errorMessage(error);
      await concludeNs5ReviewRepairs(moduleName, message);
      return await approveSkipped(context, findMutableParent(context, parentStep), step, hookSequential, moduleName, reviewRound, message);
    } catch { /* the files cannot be put back: the failure below is the truth */ }
  }
  return failStep(context, parentStep, step, hookSequential, moduleName, error);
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
  reviewRound: number,
  reason: string,
): Promise<mls.msg.AgentIntent[]> {
  if (reviewRound) await concludeNs5ReviewRepairs(moduleName);
  else {
    // Nothing was read in this run: what an earlier one left does not reach the report.
    await clearNs5ReviewRepairState(moduleName);
    const empty: Ns5ReviewDraft = { response: {}, assumptions: [], findings: [] };
    await writeJson(draftFile(moduleName, 'review72'), empty);
  }
  await writeStepState(await requirePipeline(moduleName), {
    status: 'approved',
    updatedAt: new Date().toISOString(),
    skipReason: reason,
  });
  return [
    ...doneAnchor(context, parentStep, moduleName, []),
    updateStatus(context, parentStep, step, hookSequential, 'completed', `review72 skipped: ${reason}`),
  ];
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
    repairAttempt: integer(root.repairAttempt),
    transportAttempt: integer(root.transportAttempt),
    gateFeedback: text(root.gateFeedback),
    reviewRound: integer(root.reviewRound),
  };
}

/** A retry inside a later reading keeps its round, and a plan id of its own. */
function retryStep(
  moduleName: string,
  kind: 'repair' | 'transport',
  attempt: number,
  reviewRound: number,
  gateFeedback?: string,
): mls.msg.AIAgentStep {
  const step = createNs5RetryStep('review72', moduleName, kind, attempt, {
    ...(gateFeedback ? { gateFeedback } : {}),
    ...(reviewRound ? { reviewRound } : {}),
  });
  return reviewRound ? { ...step, planning: { ...step.planning!, planId: `${step.planning!.planId}-review${reviewRound}` } } : step;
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

function doneAnchor(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  moduleName: string,
  artifactPaths: string[],
): mls.msg.AgentIntentAddStep[] {
  if (getAllSteps(context.task?.iaCompressed?.nextSteps).some(item => item.planning?.planId === 'review72-done')) return [];
  return [addStep(context, parentStep, {
    type: 'result',
    stepId: 0,
    interaction: null,
    stepTitle: 'Review done',
    status: 'completed',
    nextSteps: [],
    result: JSON.stringify({ moduleName, artifactPaths, completedStep: 'review72', nextStep: 'onboarding75' }),
    planning: { planId: 'review72-done', dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
  } as mls.msg.AIResultStep)];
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
