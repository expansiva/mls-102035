/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/onboarding75/agentNs5Onboarding.ts" enhancement="_blank"/>

import { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { getAllSteps } from '/_102027_/l2/aiAgentHelper.js';
import {
  createNs5RetryStep,
  ns5ErrorCodes,
  writeNs5StepState,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import {
  NS5_STEP_HOOKS,
  drainWaitingSiblings,
  updateStatus,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Dispatch.js';
import { compileNs5Defs, formatNs5CompileFeedback } from '/_102035_/l2/agentNewSolution5/helpers/ns5Compile.js';
import {
  assembleOnboarding,
  buildOnboardingInput,
  buildOnboardingList,
  buildOnboardingSchema,
  onboardingCoverageIssues,
  type Ns5OnboardingBuilt,
  type Ns5OnboardingEntity,
  type Ns5OnboardingLeftOut,
  type Ns5OnboardingList,
  type Ns5OnboardingModule,
  type Ns5OnboardingText,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Onboarding.js';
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
import {
  isNs5OntologyV3Entity,
  ns5OntologyEdges,
  ns5OntologyEntityIds,
  type Ns5OntologyAnyIndex,
  type Ns5OntologyEdgeView,
} from '/_102035_/l2/solution/ontologyView.js';
import { ns5RuleEntries } from '/_102035_/l2/solution/rulesView.js';
import { checkJourneyEntityGrants, ENTITY_WITHOUT_GRANT } from '/_102035_/l2/solution/gates/accessEntity/contracts.js';
import { formatNs5JourneyGate, validateNs5Journeys } from '/_102035_/l2/solution/gates/journeys20/gate.js';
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
const ABOUT_JOURNEY = 'aboutModule';
const RECORD_JOURNEY_PREFIX = 'gettingStarted';

interface OnboardingArgs {
  planId: string;
  moduleName: string;
  repairAttempt: number;
  transportAttempt: number;
  gateFeedback: string;
}

/** What the step reads from the finished L4: the input of the list, and what the two checks read. */
export interface Ns5OnboardingSources {
  module: Ns5OnboardingModule;
  journeys: Ns5JourneyArtifact[];
  journeyIndex: Ns5JourneyIndexArtifact;
  access: Ns5AccessArtifact;
  edges: Ns5OntologyEdgeView[];
}

export function buildNs5OnboardingTool(
  schema: Record<string, unknown>,
  createTool: (name: string, description: string, artifactSchema: Record<string, unknown>) => mls.msg.LLMTool,
): mls.msg.LLMTool {
  return createTool('submitNs5Onboarding', 'Submit the onboarding text of this finished module.', schema);
}

export function buildNs5OnboardingHumanPrompt(module: Ns5OnboardingModule, list: Ns5OnboardingList, gateFeedback?: string): string {
  const input = buildOnboardingInput(module, list);
  return gateFeedback ? `${input}\n\n## Deterministic repair required\n${gateFeedback}` : input;
}

/** Where the answer departs from the schema that was sent. The assembly reads an answer only when this is empty. */
export function ns5OnboardingShapeIssues(value: unknown, schema: Record<string, unknown>, path = 'answer'): string[] {
  if (Array.isArray(schema.anyOf)) {
    // The alternatives of a record differ by `entityId`: the issues are those of the one the answer names.
    const alternatives = schema.anyOf as Array<{ properties: { entityId: { enum: string[] } } }>;
    const entityId = isRecord(value) ? value.entityId : undefined;
    const named = alternatives.find(item => item.properties.entityId.enum.some(id => id === entityId));
    if (named) return ns5OnboardingShapeIssues(value, named, path);
    return [`${path}.entityId must be one of ${alternatives.flatMap(item => item.properties.entityId.enum).join(', ')}`];
  }
  if (schema.type === 'string') return typeof value === 'string' ? [] : [`${path} must be a string`];
  if (schema.type === 'array') {
    if (!Array.isArray(value)) return [`${path} must be a list`];
    const items = schema.items as Record<string, unknown>;
    return value.flatMap((item, index) => ns5OnboardingShapeIssues(item, items, `${path}[${index}]`));
  }
  if (!isRecord(value)) return [`${path} must be an object`];
  const properties = schema.properties as Record<string, Record<string, unknown>>;
  return (schema.required as string[]).flatMap(key => ns5OnboardingShapeIssues(value[key], properties[key], `${path}.${key}`));
}

/**
 * The answer against the schema sent, then each record once between `records` and `leftOut`, then the
 * journeys20 gate and the access check over every journey of the module, business and new ones. No issue
 * means `built` can be written.
 */
export function checkNs5Onboarding(
  sources: Ns5OnboardingSources,
  list: Ns5OnboardingList,
  payload: Record<string, unknown>,
): { built?: Ns5OnboardingBuilt; leftOut: Ns5OnboardingLeftOut[]; issues: string[] } {
  const shape = ns5OnboardingShapeIssues(payload, buildOnboardingSchema(sources.module, list));
  if (shape.length) return { leftOut: [], issues: shape };
  const answer = payload as unknown as Ns5OnboardingText;
  const leftOut = answer.gettingStarted?.leftOut || [];
  const coverage = onboardingCoverageIssues(list, answer);
  if (coverage.length) return { leftOut, issues: coverage };
  const built = assembleOnboarding(sources.module, list, answer);
  const journeys = [...sources.journeys, ...built.journeys];
  const gate = validateNs5Journeys(journeys, { actors: sources.access.actors, moduleName: sources.module.moduleName });
  const issues: string[] = [];
  // The gate paths count journeys; the model only knows them by id.
  if (!gate.ok) {
    issues.push(formatNs5JourneyGate(gate.issues)
      .replace(/journeys\[(\d+)\]/g, (match, index) => `journeys.${journeys[Number(index)]?.journeyId || match}`));
  }
  for (const issue of checkJourneyEntityGrants(journeys, sources.access.grants, sources.edges, sources.access.actors)) {
    issues.push(`${ENTITY_WITHOUT_GRANT} ${issue.path}: ${issue.message}`);
  }
  return { built, leftOut, issues };
}

export async function beforeNs5OnboardingPromptStep(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  args?: string,
): Promise<mls.msg.AgentIntent[]> {
  if (!context.task) throw new Error('[agentNewSolution5:onboarding75] task invalid');
  let moduleName = '';
  try {
    const parsed = resolveArgs(context, args || step.prompt);
    moduleName = parsed.moduleName;
    await requireReview72(moduleName);
    const sources = await readNs5OnboardingSources(moduleName);
    const list = buildOnboardingList(sources.module);
    const existing = sources.journeyIndex.journeys
      .map(entry => entry.journeyId)
      .filter(id => id === ABOUT_JOURNEY || id.startsWith(RECORD_JOURNEY_PREFIX));
    if (existing.length) {
      const reason = `the module already has the onboarding journeys ${existing.join(', ')}`;
      return approveSkipped(context, findMutableParent(context, parentStep), step, hookSequential, moduleName, reason);
    }
    const prompt = await readAgentText('steps/onboarding75', 'prompt', '.md');
    const tool = buildNs5OnboardingTool(buildOnboardingSchema(sources.module, list), createStrictArtifactTool);
    return [promptReady(
      context,
      parentStep,
      hookSequential,
      args || String(step.prompt || ''),
      prompt,
      buildNs5OnboardingHumanPrompt(sources.module, list, parsed.gateFeedback),
      tool,
    )];
  } catch (error) {
    return failStep(context, parentStep, step, hookSequential, moduleName, error);
  }
}

export async function afterNs5OnboardingPromptStep(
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
    if (!isRecord(payload) && parsed.transportAttempt < MAX_TRANSPORT_RETRIES) {
      const failure = readPromptFailure(step, 'onboarding75 returned no usable onboarding artifact.');
      return [
        addStep(context, mutationParent, createNs5RetryStep('onboarding75', moduleName, 'transport', parsed.transportAttempt + 1)),
        updateStatus(context, mutationParent, step, hookSequential, 'completed', `onboarding75 transport retry ${parsed.transportAttempt + 1} scheduled: ${failure}`),
      ];
    }

    await requireReview72(moduleName);
    const sources = await readNs5OnboardingSources(moduleName);
    const list = buildOnboardingList(sources.module);
    if (!isRecord(payload)) {
      const failure = readPromptFailure(step, 'onboarding75 returned no usable onboarding artifact.');
      return approveSkipped(context, mutationParent, step, hookSequential, moduleName, failure);
    }

    let pipeline = await writeStepState(await requirePipeline(moduleName), {
      status: 'running',
      updatedAt: new Date().toISOString(),
    });
    const { built, leftOut, issues } = checkNs5Onboarding(sources, list, payload);
    await writeJson(draftFile(moduleName, 'onboarding75'), {
      response: payload,
      leftOut,
      journeys: built?.journeys || [],
    });
    if (!built || issues.length) {
      const feedback = issues.join('\n');
      if (parsed.repairAttempt < MAX_REPAIRS) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('onboarding75', moduleName, 'repair', parsed.repairAttempt + 1, { gateFeedback: feedback })),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `onboarding75 gate scheduled repair ${parsed.repairAttempt + 1}.`),
        ];
      }
      return approveSkipped(context, mutationParent, step, hookSequential, moduleName, feedback);
    }

    const artifactPaths: string[] = [];
    for (const journey of built.journeys) {
      artifactPaths.push(
        await writeDefs(journeyFile(moduleName, journey.journeyId), `${journey.journeyId}Journey`, journey, 'Ns5JourneyArtifact'),
      );
    }
    const index: Ns5JourneyIndexArtifact = {
      ...sources.journeyIndex,
      journeys: [...sources.journeyIndex.journeys, ...built.indexEntries],
    };
    artifactPaths.push(await writeDefs(journeyIndexFile(moduleName), `${moduleName}JourneyIndex`, index, 'Ns5JourneyIndexArtifact'));
    const compile = await compileNs5Defs([
      ...built.journeys.map(journey => journeyFile(moduleName, journey.journeyId)),
      journeyIndexFile(moduleName),
    ]);
    // The model only writes strings into these files: a compile error here is a generator defect.
    if (compile.status === 'errors') throw new Error(formatNs5CompileFeedback(compile));
    pipeline = await writeStepState(pipeline, {
      status: 'approved',
      updatedAt: new Date().toISOString(),
      artifactPaths,
      compile,
      ...(pipeline.invocation.fast ? { autoReason: 'fast' } : {}),
    });
    return [
      doneAnchor(context, mutationParent, moduleName, artifactPaths),
      updateStatus(context, mutationParent, step, hookSequential, 'completed', `onboarding75 approved: ${artifactPaths.join(', ')}${leftOutNote(leftOut)}`),
    ];
  } catch (error) {
    return failStep(context, parentStep, step, hookSequential, moduleName, error);
  }
}

/** Every file here was written by an approved step: one that cannot be read is a failure, not a skip. */
export async function readNs5OnboardingSources(moduleName: string): Promise<Ns5OnboardingSources> {
  const pipeline = await requirePipeline(moduleName);
  const moduleArtifact = await readRequired<Ns5ModuleArtifact>(moduleFile(moduleName));
  const journeyIndex = await readRequired<Ns5JourneyIndexArtifact>(journeyIndexFile(moduleName));
  const journeys: Ns5JourneyArtifact[] = [];
  for (const entry of journeyIndex.journeys) {
    journeys.push(await readRequired<Ns5JourneyArtifact>(journeyFile(moduleName, entry.journeyId)));
  }
  const ontologyIndex = await readRequired<Ns5OntologyAnyIndex>(ontologyIndexFile(moduleName));
  const entityOrder = ns5OntologyEntityIds(ontologyIndex);
  const entities: Ns5OnboardingEntity[] = [];
  for (const entityId of entityOrder) {
    entities.push(onboardingEntity(await readRequired<Ns5OntologyAnyEntity>(ontologyEntityFile(moduleName, entityId))));
  }
  const rules = await readRequired<Ns5RulesAny>(rulesFile(moduleName));
  const workflows = await readRequired<Ns5WorkflowsArtifact>(workflowsFile(moduleName));
  const access = await readRequired<Ns5AccessArtifact>(accessFile(moduleName));
  const integration = await readRequired<Ns5IntegrationArtifact>(integrationFile(moduleName));
  // Empty or missing when operation15 was skipped.
  const operation = await readJson<{ part1?: string; part2?: string }>(draftFile(moduleName, 'operation15'));
  const edges = ns5OntologyEdges(ontologyIndex);
  return {
    module: {
      moduleName,
      request: moduleArtifact.sourcePrompt || pipeline.sourcePrompt,
      userLanguage: moduleArtifact.userLanguage,
      operationPart1: operation?.part1 || '',
      operationPart2: operation?.part2 || '',
      actors: access.actors,
      grants: access.grants,
      journeys: journeys.map(journey => ({
        journeyId: journey.journeyId,
        title: journey.business.title,
        goal: journey.business.goal,
        actorRef: journey.business.actorRef,
        steps: journey.business.steps,
        outcome: journey.business.outcome,
      })),
      entities,
      entityOrder,
      relationships: edges.map(edge => ({ from: edge.fromEntity, to: edge.toEntity, type: edge.type, required: edge.required })),
      externalSystems: integration.externalSystems || [],
      rules: ns5RuleEntries(rules).map(rule => ({ id: rule.ruleId, text: rule.description })),
      processes: workflows.processes,
    },
    journeys,
    journeyIndex,
    access,
    edges,
  };
}

function onboardingEntity(entity: Ns5OntologyAnyEntity): Ns5OnboardingEntity {
  const { entityId, title, description, kind, writer } = entity;
  const common = { entityId, title, description, kind, writer };
  if (!isNs5OntologyV3Entity(entity)) return { ...common, fields: entity.fields };
  return {
    ...common,
    ...(entity.kind === 'entity' ? { initialData: entity.initialData } : {}),
    ...(entity.kind === 'external' ? { connectionId: entity.connectionId } : {}),
    capabilities: Object.keys(entity.capabilities ?? {}),
    record: { fields: entity.record.fields },
  };
}

/** The records the model did not take as initial are named in the trace; the reasons stay in the draft. */
function leftOutNote(leftOut: readonly Ns5OnboardingLeftOut[]): string {
  return leftOut.length ? `; not initial records: ${leftOut.map(item => item.entityId).join(', ')}` : '';
}

async function approveSkipped(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  moduleName: string,
  reason: string,
): Promise<mls.msg.AgentIntent[]> {
  await writeStepState(await requirePipeline(moduleName), {
    status: 'approved',
    updatedAt: new Date().toISOString(),
    skipReason: reason,
  });
  return [
    doneAnchor(context, parentStep, moduleName, []),
    updateStatus(context, parentStep, step, hookSequential, 'completed', `onboarding75 skipped: ${reason}`),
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

async function requireReview72(moduleName: string): Promise<void> {
  if (!moduleName) throw new Error('onboarding75 needs a moduleName.');
  const pipeline = await requirePipeline(moduleName);
  if (pipeline.steps.review72?.status !== 'approved') {
    throw new Error(`review72 must be approved before onboarding75 (${moduleName}).`);
  }
}

async function requirePipeline(moduleName: string): Promise<Ns5PipelineState> {
  const pipeline = await readPipeline(moduleName);
  if (!pipeline) throw new Error(`pipeline.json is missing for ${moduleName}.`);
  return pipeline;
}

async function readRequired<T>(file: Ns5FileInfo): Promise<T> {
  const value = await readDefsJson<T>(file);
  if (!value) throw new Error(`onboarding75 cannot read ${displayPath(file)}.`);
  return value;
}

/** assumptions74 runs beside this step: the write goes over what is on disk. */
async function writeStepState(
  pipeline: Ns5PipelineState,
  next: Ns5PipelineStepState,
): Promise<Ns5PipelineState> {
  return writeNs5StepState(pipeline.moduleName, 'onboarding75', next);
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

function resolveArgs(context: mls.msg.ExecutionContext, value: unknown): OnboardingArgs {
  const root = parseRecord(value);
  const moduleName = text(root.moduleName) || memoryString(context, 'moduleName');
  return {
    planId: text(root.planId) || 'onboarding75',
    moduleName,
    repairAttempt: integer(root.repairAttempt),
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

function doneAnchor(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  moduleName: string,
  artifactPaths: string[],
): mls.msg.AgentIntentAddStep {
  return addStep(context, parentStep, {
    type: 'result',
    stepId: 0,
    interaction: null,
    stepTitle: 'Onboarding done',
    status: 'completed',
    nextSteps: [],
    result: JSON.stringify({ moduleName, artifactPaths, completedStep: 'onboarding75', nextStep: 'finalize80' }),
    planning: { planId: 'onboarding75-done', dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
  } as mls.msg.AIResultStep);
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

NS5_STEP_HOOKS.onboarding75 = {
  beforePromptStep: beforeNs5OnboardingPromptStep,
  afterPromptStep: afterNs5OnboardingPromptStep,
};
