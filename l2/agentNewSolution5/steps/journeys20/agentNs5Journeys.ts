/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/journeys20/agentNs5Journeys.ts" enhancement="_blank"/>

import { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { getAllSteps } from '/_102027_/l2/aiAgentHelper.js';
import { readNs5Actors } from '/_102035_/l2/agentNewSolution5/helpers/ns5Actors.js';
import { readNs5OperationBlock } from '/_102035_/l2/solution/operationBlock.js';
import {
  createNs5RetryStep,
  markNs5Step,
  ns5CheckFailure,
  ns5CodesField,
  ns5ErrorCodes,
  ns5IssueCodes,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import {
  NS5_STEP_HOOKS,
  drainWaitingSiblings,
  updateStatus,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Dispatch.js';
import {
  ns5CompileEntry,
  ns5GateEntries,
  ns5InReviewRepair,
  ns5LogBegin,
  ns5LogConclude,
  ns5LogStop,
  type Ns5LogEntry,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Log.js';
import { compileNs5Defs, formatNs5CompileFeedback } from '/_102035_/l2/agentNewSolution5/helpers/ns5Compile.js';
import { composeNs5SystemPrompt, readNs5BaseRecordSkill, readNs5MdmSkill } from '/_102035_/l2/agentNewSolution5/helpers/ns5Skills.js';
import {
  displayPath,
  draftFile,
  journeyFile,
  journeyIndexFile,
  moduleFile,
  readAgentJson,
  readAgentText,
  readDefsJson,
  readJson,
  readPipeline,
  reconcileModuleDefs,
  writeDefs,
  writeJson,
  writePipeline,
} from '/_102035_/l2/solution/fs.js';
import { createStrictArtifactTool, unwrapArtifactPayload } from '/_102035_/l2/solution/lib.js';
import type {
  Ns5CompileRecord,
  Ns5JourneyArtifact,
  Ns5JourneyIndexArtifact,
  Ns5ModuleActor,
  Ns5ModuleArtifact,
  Ns5PipelineState,
  Ns5SystemDecision,
} from '/_102035_/l2/solution/types.js';
import {
  buildNs5JourneyIndex,
  countNs5DecideSteps,
  ns5JourneyFromDraft,
  normalizeNs5JourneysPayload,
  type Ns5BaseRecordName,
  type Ns5JourneyDraft,
} from '/_102035_/l2/solution/gates/journeys20/contracts.js';
import {
  applyNs5InferredActorDrop,
  formatNs5JourneyGate,
  validateNs5Journeys,
} from '/_102035_/l2/solution/gates/journeys20/gate.js';

export function buildNs5JourneysTool(
  schema: Record<string, unknown>,
  createTool: (name: string, description: string, artifactSchema: Record<string, unknown>) => mls.msg.LLMTool,
): mls.msg.LLMTool {
  return createTool(
    'submitNs5Journeys',
    'Submit every business journey: actor, entry, steps with affects, decide, outcome.',
    schema,
  );
}

const MAX_REPAIRS = 2;
const MAX_TRANSPORT_RETRIES = 1;

interface JourneysArgs {
  planId: string;
  moduleName: string;
  repairAttempt: number;
  transportAttempt: number;
  gateFeedback: string;
}

export function buildNs5JourneysHumanPrompt(input: {
  sourcePrompt: string;
  operationBlock?: string;
  userLanguage: string;
  actors: Ns5ModuleActor[];
  gateFeedback?: string;
  previousDraft?: unknown;
}): string {
  const actorLines = input.actors.map(actor =>
    `- ${actor.actorId} (${actor.kind}, ${actor.origin}): ${actor.title} — ${actor.description}`,
  );
  return [
    '## Source request',
    input.sourcePrompt,
    input.operationBlock || '',
    '',
    `## userLanguage`,
    input.userLanguage,
    '',
    '## Actors',
    actorLines.length ? actorLines.join('\n') : '(none)',
    input.gateFeedback ? `## Deterministic repair required\n${input.gateFeedback}` : '',
    input.previousDraft ? `## Current draft; keep unrelated fields\n${JSON.stringify(input.previousDraft, null, 2)}` : '',
  ].filter(Boolean).join('\n');
}

export async function beforeNs5JourneysPromptStep(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  args?: string,
): Promise<mls.msg.AgentIntent[]> {
  if (!context.task) throw new Error('[agentNewSolution5:journeys20] task invalid');
  let moduleName = '';
  try {
    const parsed = resolveArgs(context, args || step.prompt);
    moduleName = parsed.moduleName;
    const moduleArtifact = await readModule(moduleName);
    await ns5LogBegin(context, moduleName);
    const actors = await readNs5Actors(moduleName);
    const sourcePrompt = await readSourcePrompt(context, moduleName, moduleArtifact);
    const operationBlock = await readNs5OperationBlock(moduleName);
    const [mdm, baseRecord, prompt, schema, previous] = await Promise.all([
      readNs5MdmSkill(),
      readNs5BaseRecordSkill(),
      readAgentText('steps/journeys20', 'prompt', '.md'),
      readAgentJson<Record<string, unknown>>('schemas', 'journey.schema', '.json'),
      moduleName ? readJson(draftFile(moduleName, 'journeys20')) : Promise.resolve(null),
    ]);
    const tool = buildNs5JourneysTool(schema, createStrictArtifactTool);
    const humanPrompt = buildNs5JourneysHumanPrompt({
      sourcePrompt,
      operationBlock,
      userLanguage: moduleArtifact.userLanguage,
      actors,
      gateFeedback: parsed.gateFeedback,
      previousDraft: await partialDraft(moduleName, step.prompt, previous),
    });
    return [promptReady(context, parentStep, hookSequential, args || String(step.prompt || ''), composeNs5SystemPrompt([mdm, baseRecord], prompt), humanPrompt, tool)];
  } catch (error) {
    const message = errorMessage(error);
    await recordFailure(moduleName, message, ns5ErrorCodes(error));
    const trace = ns5InReviewRepair(step.prompt) ? message : `${message}${await ns5LogStop(context, moduleName, 'journeys', message)}`;
    return [
      ...drainWaitingSiblings(context, step, hookSequential, `stopped: ${message}`),
      updateStatus(context, parentStep, step, hookSequential, 'failed', trace),
    ];
  }
}

export async function afterNs5JourneysPromptStep(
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
    let payload: unknown = unwrapArtifactPayload(step.interaction?.payload?.[0]);
    const repair = ns5InReviewRepair(step.prompt);
    const where = displayPath(journeyIndexFile(moduleName));
    const pending: Ns5LogEntry[] = [];
    let unreadable = false;
    if (!isRecord(payload)) {
      const failure = readPromptFailure(step, 'journeys20 returned no usable journeys artifact.');
      if (parsed.transportAttempt < MAX_TRANSPORT_RETRIES) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('journeys20', moduleName, 'transport', parsed.transportAttempt + 1)),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `journeys20 transport retry ${parsed.transportAttempt + 1} scheduled: ${failure}`),
        ];
      }
      // l4_p4_463: the last readable draft; without one there is no L4 to go on with.
      const draft = repair ? null : await readJson<{ journeys?: unknown[] }>(draftFile(moduleName, 'journeys20'));
      if (!draft?.journeys?.length) throw new Error(failure);
      unreadable = true;
      payload = draft;
      pending.push({ item: 'journeys', type: 'error', what: 'problem', where, why: `No readable answer in ${MAX_TRANSPORT_RETRIES + 1} attempts.`, todo: 'l4' });
    }

    const moduleArtifact = await readModule(moduleName);
    const actors = await readNs5Actors(moduleName);
    const answered = normalizeNs5JourneysPayload(payload as Record<string, unknown>);
    let pipeline = await requirePipeline(moduleName);
    const grouped = await groupedJourneyLines(pipeline);
    let journeys = await withKeptJourneys(moduleName, step.prompt, answered.journeys, grouped);
    const { normalizations, baseRecords } = answered;
    pipeline = await writeStepState(pipeline, {
      status: 'running',
      updatedAt: new Date().toISOString(),
    });
    const draftPath = await writeJson(draftFile(moduleName, 'journeys20'), { journeys, normalizations, baseRecords });
    const gate = validateNs5Journeys(journeys, { actors, moduleName, baseRecords });
    if (!gate.ok) {
      const feedback = formatNs5JourneyGate(gate.issues);
      if (!unreadable && parsed.repairAttempt < MAX_REPAIRS) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('journeys20', moduleName, 'repair', parsed.repairAttempt + 1, { gateFeedback: feedback })),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `journeys20 gate scheduled repair ${parsed.repairAttempt + 1}.`),
        ];
      }
      // A journey with no usable id, or a second one with the same id, has no file of its own.
      const ids = new Set<string>();
      const written = journeys.filter(journey => /^[a-z][A-Za-z0-9]*$/.test(journey.journeyId)
        && !ids.has(journey.journeyId) && !!ids.add(journey.journeyId));
      if (repair || !written.length) {
        const codes = ns5IssueCodes(gate.issues);
        await writeStepState(pipeline, {
          status: 'failed',
          updatedAt: new Date().toISOString(),
          error: feedback,
          ...ns5CodesField(codes),
          artifactPaths: [draftPath],
        });
        throw ns5CheckFailure(feedback, codes);
      }
      pending.push(...ns5GateEntries('journeys', gate.issues, where, path => {
        const index = /^journeys\[(\d+)\]/.exec(path)?.[1];
        return index === undefined ? '' : journeys[Number(index)]?.journeyId || index;
      }));
      journeys = written;
    }

    const dropped = applyNs5InferredActorDrop(journeys, actors);
    let { artifactPaths, compile } = await persistArtifacts(moduleName, dropped, grouped, pipeline, normalizations, baseRecords);
    if (compile.status === 'errors') {
      const feedback = formatNs5CompileFeedback(compile);
      if (!unreadable && parsed.repairAttempt < MAX_REPAIRS) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('journeys20', moduleName, 'repair', parsed.repairAttempt + 1, { gateFeedback: feedback })),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `journeys20 compile scheduled repair ${parsed.repairAttempt + 1}.`),
        ];
      }
      if (repair) throw new Error(feedback);
      pending.push(ns5CompileEntry('journeys', where, compile.errors));
      ({ artifactPaths } = await persistArtifacts(moduleName, dropped, grouped, pipeline, normalizations, baseRecords, true));
    }
    await ns5LogConclude(context, moduleName, 'journeys', pending);
    // Nested repair from judge35 must not emit a second journeys20-done: planIds are unique in the task.
    const intents: mls.msg.AgentIntent[] = [];
    if (!hasPlanId(context, 'journeys20-done')) {
      intents.push(doneAnchor(context, mutationParent, moduleName, artifactPaths));
    }
    intents.push(updateStatus(context, mutationParent, step, hookSequential, 'completed', `journeys20 approved: ${artifactPaths.join(', ')}`));
    return intents;
  } catch (error) {
    const message = errorMessage(error);
    await recordFailure(moduleName, message, ns5ErrorCodes(error));
    const trace = ns5InReviewRepair(step.prompt) ? message : `${message}${await ns5LogStop(context, moduleName, 'journeys', message)}`;
    return [
      ...drainWaitingSiblings(context, step, hookSequential, `stopped: ${message}`),
      updateStatus(context, parentStep, step, hookSequential, 'failed', trace),
    ];
  }
}

/**
 * A review repair (`reviewJourneys` on the prompt) writes only the journeys its findings change: the call
 * gets those, and the new ones of its own refused answer; undefined outside such a repair.
 */
function reviewJourneysOf(prompt: unknown): ReadonlySet<string> | undefined {
  const value = parseRecord(prompt).reviewJourneys;
  // `[]` is a repair that only adds journeys: every one on disk stays.
  return Array.isArray(value) ? new Set(value.filter((id): id is string => typeof id === 'string')) : undefined;
}

async function journeyIdsOnDisk(moduleName: string): Promise<string[]> {
  const index = await readDefsJson<Ns5JourneyIndexArtifact>(journeyIndexFile(moduleName));
  return (index?.journeys || []).map(entry => entry.journeyId);
}

async function partialDraft(moduleName: string, prompt: unknown, previous: unknown): Promise<unknown> {
  const cited = reviewJourneysOf(prompt);
  if (!cited) return previous;
  const onDisk = new Set(await journeyIdsOnDisk(moduleName));
  const drafted = isRecord(previous) && Array.isArray(previous.journeys) ? previous.journeys as Ns5JourneyDraft[] : [];
  return { journeys: drafted.filter(journey => cited.has(journey.journeyId) || !onDisk.has(journey.journeyId)) };
}

/**
 * The index lines of the journeys with `group`. A later step wrote them, so a repair that runs once
 * journeys20 is approved (judge35, review72, their retries) leaves them out of the call and keeps their
 * files and lines. Before that there is none to keep: what an earlier run left goes with its journeys.
 */
async function groupedJourneyLines(pipeline: Ns5PipelineState): Promise<Ns5JourneyIndexArtifact['journeys']> {
  if (pipeline.steps.journeys20?.status !== 'approved') return [];
  const { moduleName } = pipeline;
  const index = await readDefsJson<Ns5JourneyIndexArtifact>(journeyIndexFile(moduleName));
  const lines: Ns5JourneyIndexArtifact['journeys'] = [];
  for (const entry of index?.journeys || []) {
    const artifact = await readDefsJson<Ns5JourneyArtifact>(journeyFile(moduleName, entry.journeyId));
    if (artifact?.group) lines.push(entry);
  }
  return lines;
}

/**
 * The journeys the repair did not cite stay as they are on disk; a cited one the answer leaves out stays too.
 * A grouped journey is never one of them: an answer under its id is not written.
 */
async function withKeptJourneys(
  moduleName: string,
  prompt: unknown,
  answered: Ns5JourneyDraft[],
  grouped: Ns5JourneyIndexArtifact['journeys'],
): Promise<Ns5JourneyDraft[]> {
  const groupedIds = new Set(grouped.map(entry => entry.journeyId));
  const own = answered.filter(journey => !groupedIds.has(journey.journeyId));
  const cited = reviewJourneysOf(prompt);
  if (!cited) return own;
  const kept: Ns5JourneyDraft[] = [];
  const onDisk = (await journeyIdsOnDisk(moduleName)).filter(journeyId => !groupedIds.has(journeyId));
  for (const journeyId of onDisk) {
    const rewritten = cited.has(journeyId) ? own.find(journey => journey.journeyId === journeyId) : undefined;
    if (rewritten) {
      kept.push(rewritten);
      continue;
    }
    const artifact = await readDefsJson<Ns5JourneyArtifact>(journeyFile(moduleName, journeyId));
    if (!artifact) throw new Error(`journeys20 cannot read the journey ${journeyId}.`);
    kept.push({ journeyId, business: artifact.business });
  }
  return [...kept, ...own.filter(journey => !onDisk.includes(journey.journeyId))];
}

async function persistArtifacts(
  moduleName: string,
  dropped: {
    journeys: Ns5JourneyDraft[];
    actors: Ns5ModuleActor[];
    systemDecisions: Ns5SystemDecision[];
    droppedActorIds: string[];
  },
  grouped: Ns5JourneyIndexArtifact['journeys'],
  pipeline: Ns5PipelineState,
  normalizations: { kind: string; detail: string; journeyId?: string; stepId?: string }[] = [],
  baseRecords: Ns5BaseRecordName[] = [],
  acceptErrors = false,
): Promise<{ artifactPaths: string[]; compile: Ns5CompileRecord }> {
  const artifacts: Ns5JourneyArtifact[] = [];
  for (const draft of dropped.journeys) artifacts.push(ns5JourneyFromDraft(draft));
  const artifactPaths: string[] = [];
  for (const artifact of artifacts) {
    artifactPaths.push(
      await writeDefs(journeyFile(moduleName, artifact.journeyId), `${artifact.journeyId}Journey`, artifact, 'Ns5JourneyArtifact'),
    );
  }
  const index = buildNs5JourneyIndex(moduleName, artifacts, dropped.systemDecisions);
  index.journeys.push(...grouped);
  artifactPaths.push(
    await writeDefs(journeyIndexFile(moduleName), `${moduleName}JourneyIndex`, index, 'Ns5JourneyIndexArtifact'),
  );
  // p4_20: the compiler is the last gate; errors go back to this step's repair, never approved.
  const compile = await compileNs5Defs([
    ...artifacts.map(artifact => journeyFile(moduleName, artifact.journeyId)),
    journeyIndexFile(moduleName),
  ]);
  if (compile.status === 'errors' && !acceptErrors) {
    await writeStepState(pipeline, { status: 'running', updatedAt: new Date().toISOString(), artifactPaths, compile });
    return { artifactPaths, compile };
  }
  const removedOrphans = await reconcileModuleDefs(
    moduleName,
    'journeys',
    index.journeys.map(entry => entry.journeyId),
  );
  await writeJson(draftFile(moduleName, 'journeys20'), {
    journeys: artifacts,
    systemDecisions: dropped.systemDecisions,
    droppedActors: dropped.droppedActorIds,
    removedOrphans,
    baseRecords,
    ...(normalizations.length ? { normalizations } : {}),
  });
  await writeStepState(pipeline, {
    status: 'approved',
    updatedAt: new Date().toISOString(),
    artifactPaths,
    decideStepCount: countNs5DecideSteps(dropped.journeys),
    droppedActors: dropped.droppedActorIds,
    compile,
    ...(normalizations.length ? { normalizations } : {}),
    ...(pipeline.invocation.fast ? { autoReason: 'fast' } : {}),
  });
  return { artifactPaths, compile };
}

async function readModule(moduleName: string): Promise<Ns5ModuleArtifact> {
  if (!moduleName) throw new Error('journeys20 needs a moduleName.');
  const artifact = await readDefsJson<Ns5ModuleArtifact>(moduleFile(moduleName));
  if (!artifact) throw new Error(`module.defs.ts is missing for ${moduleName}; module10 must run first.`);
  const pipeline = await readPipeline(moduleName);
  if (pipeline?.steps.module10?.status !== 'approved') {
    throw new Error(`module10 must be approved before journeys20 (${moduleName}).`);
  }
  return artifact;
}

async function requirePipeline(moduleName: string): Promise<Ns5PipelineState> {
  const pipeline = await readPipeline(moduleName);
  if (!pipeline) throw new Error(`pipeline.json is missing for ${moduleName}.`);
  return pipeline;
}

async function writeStepState(
  pipeline: Ns5PipelineState,
  next: Ns5PipelineState['steps']['journeys20'] & { status: 'running' | 'approved' | 'failed'; updatedAt: string },
): Promise<Ns5PipelineState> {
  const updated = markNs5Step(pipeline, 'journeys20', next);
  await writePipeline(updated);
  return updated;
}

async function recordFailure(moduleName: string, error: string, codes: readonly string[] = []): Promise<void> {
  if (!moduleName) return;
  try {
    const pipeline = await readPipeline(moduleName);
    if (!pipeline) return;
    await writePipeline(markNs5Step(pipeline, 'journeys20', {
      status: 'failed',
      updatedAt: new Date().toISOString(),
      error,
      ...ns5CodesField(codes),
    }));
  } catch { /* task trace remains the fallback */ }
}

async function readSourcePrompt(
  context: mls.msg.ExecutionContext,
  moduleName: string,
  moduleArtifact: Ns5ModuleArtifact,
): Promise<string> {
  if (moduleName) {
    const pipeline = await readPipeline(moduleName);
    if (pipeline?.sourcePrompt) return pipeline.sourcePrompt;
  }
  return moduleArtifact.sourcePrompt || memoryString(context, 'sourcePrompt');
}

function resolveArgs(context: mls.msg.ExecutionContext, value: unknown): JourneysArgs {
  const root = parseRecord(value);
  const moduleName = text(root.moduleName) || memoryString(context, 'moduleName');
  return {
    planId: text(root.planId) || 'journeys20',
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
    stepTitle: 'Journeys done',
    status: 'completed',
    nextSteps: [],
    result: JSON.stringify({ moduleName, artifactPaths, completedStep: 'journeys20', nextStep: 'workflows50' }),
    planning: { planId: 'journeys20-done', dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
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

function hasPlanId(context: mls.msg.ExecutionContext, planId: string): boolean {
  return getAllSteps(context.task?.iaCompressed?.nextSteps).some(step => step.planning?.planId === planId);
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

NS5_STEP_HOOKS.journeys20 = {
  beforePromptStep: beforeNs5JourneysPromptStep,
  afterPromptStep: afterNs5JourneysPromptStep,
};
