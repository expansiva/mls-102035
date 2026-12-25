/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/workflows50/agentNs5Workflows.ts" enhancement="_blank"/>

import { withNs5WorkflowReceivesForm } from '/_102035_/l2/solution/helpers/workflowReceivesForm.js';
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
  ns5CompileEntry,
  ns5GateEntries,
  ns5InReviewRepair,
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
import { compileNs5Defs, formatNs5CompileFeedback } from '/_102035_/l2/agentNewSolution5/helpers/ns5Compile.js';
import {
  displayPath,
  draftFile,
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
  workflowsFile,
  writeDefs,
  writeJson,
  writePipeline,
} from '/_102035_/l2/solution/fs.js';
import { createStrictArtifactTool, unwrapArtifactPayload } from '/_102035_/l2/solution/lib.js';
import {
  ns5OntologyEntityIds,
  ns5OntologyEntityViews,
  type Ns5OntologyAnyIndex,
  type Ns5OntologyEntityViewItem,
} from '/_102035_/l2/solution/ontologyView.js';
import type {
  Ns5CompileRecord,
  Ns5JourneyArtifact,
  Ns5JourneyDecision,
  Ns5JourneyIndexArtifact,
  Ns5ModuleArtifact,
  Ns5OntologyAnyEntity,
  Ns5PipelineState,
  Ns5SystemDecision,
  Ns5IntegrationExternalSystem,
  Ns5WorkflowProcess,
} from '/_102035_/l2/solution/types.js';
import { readNs5SiblingSystems, readNs5Siblings } from '/_102035_/l2/solution/ns5Siblings.js';
import { promptMentionsTerm } from '/_102035_/l2/solution/gates/integration70/contracts.js';
import { ns5ConnectionArrivals, ns5ConnectionSignalHits } from '/_102035_/l2/solution/helpers/connectionCatalog.js';
import {
  buildNs5WorkflowsArtifactV3,
  collectNs5ProcessSignals,
  collectNs5TimeEventPhrases,
  collectNs5WorkflowsRefCatalog,
  normalizeNs5WorkflowsPayload,
  ns5WorkflowsNeedsLlm,
} from '/_102035_/l2/solution/gates/workflows50/contracts.js';
import {
  formatNs5WorkflowsGate,
  validateNs5Workflows,
} from '/_102035_/l2/solution/gates/workflows50/gate.js';

export function buildNs5WorkflowsTool(
  schema: Record<string, unknown>,
  createTool: (name: string, description: string, artifactSchema: Record<string, unknown>) => mls.msg.LLMTool,
): mls.msg.LLMTool {
  return createTool(
    'submitNs5Workflows',
    'Submit orchestrated processes: trigger plus human/mechanical/llm/wait/alert stages, and one inProcess decision per journey. Not the entity lifecycle.',
    schema,
  );
}

const MAX_REPAIRS = 2;
const MAX_TRANSPORT_RETRIES = 1;

interface WorkflowsArgs {
  planId: string;
  moduleName: string;
  repairAttempt: number;
  transportAttempt: number;
  gateFeedback: string;
}

export function buildNs5WorkflowsHumanPrompt(input: {
  sourcePrompt: string;
  operationBlock?: string;
  userLanguage: string;
  actorIds: string[];
  journeys: Ns5JourneyArtifact[];
  entities: Ns5OntologyEntityViewItem[];
  /** `externalSystems` the sibling modules declare in their own L4: what they deliver is an arrival a process may wait for. */
  siblingSystems?: readonly Ns5IntegrationExternalSystem[];
  gateFeedback?: string;
  previousDraft?: unknown;
}): string {
  const signals = collectNs5ProcessSignals(input.journeys, input.entities);
  const phrases = collectNs5TimeEventPhrases(input.sourcePrompt);
  const catalog = collectNs5WorkflowsRefCatalog(input.journeys, input.actorIds, input.entities);
  const connectionHits = ns5ConnectionSignalHits(input.sourcePrompt, promptMentionsTerm);
  return [
    '## Source request',
    input.sourcePrompt,
    input.operationBlock || '',
    '',
    `## userLanguage`,
    input.userLanguage,
    '',
    '## Actors',
    input.actorIds.length ? input.actorIds.map(id => `- ${id}`).join('\n') : '(none)',
    '',
    '## Journeys (business)',
    formatJourneys(input.journeys),
    '',
    '## Acts with effect create or transition',
    formatWriteActs(input.journeys),
    '',
    // ns5_49: no `## Entities with lifecycle` block — ontology30 runs AFTER this step. What a
    // mechanical or llm stage cites here is a declaration the ontology will honour.
    '## Time and event phrases from the request',
    phrases.length ? phrases.map(phrase => `- ${phrase}`).join('\n') : '(none)',
    '',
    '## Process signals (why this call ran)',
    signals.length || phrases.length || connectionHits.length
      ? JSON.stringify(signals, null, 2) + (connectionHits.length ? `\nConnection terms in the request: ${connectionHits.map(hit => hit.term).join(', ')}` : '')
      : '(none — this call should not run)',
    '',
    '## Arrivals from connections (trigger.event = <connectionId>.<operationId>)',
    ns5ConnectionArrivals(input.siblingSystems).map(item => `- ${item.ref} · ${item.description}`).join('\n') || '(none)',
    '',
    '## Valid reference ids',
    JSON.stringify({
      actorIds: catalog.actorIds,
      journeyIds: catalog.journeyIds,
      entityIds: catalog.entityIds,
      transitionRefs: catalog.transitionRefs,
      handoffs: catalog.handoffs,
    }, null, 2),
    input.gateFeedback ? `## Deterministic repair required\n${input.gateFeedback}` : '',
    input.previousDraft ? `## Current draft; keep unrelated fields\n${JSON.stringify(input.previousDraft, null, 2)}` : '',
  ].filter(Boolean).join('\n');
}

export async function beforeNs5WorkflowsPromptStep(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  args?: string,
): Promise<mls.msg.AgentIntent[]> {
  if (!context.task) throw new Error('[agentNewSolution5:workflows50] task invalid');
  let moduleName = '';
  try {
    const parsed = resolveArgs(context, args || step.prompt);
    moduleName = parsed.moduleName;
    const moduleArtifact = await readModule(moduleName);
    await ns5LogBegin(context, moduleName);
    const [journeys, entities, actors] = await Promise.all([
      readJourneys(moduleName),
      readEntities(moduleName),
      readNs5Actors(moduleName),
    ]);
    const actorIds = actors.map(actor => actor.actorId).filter(Boolean);
    const sourcePrompt = await readSourcePrompt(context, moduleName, moduleArtifact);
    const operationBlock = moduleName ? await readNs5OperationBlock(moduleName) : '';
    const siblingRead = await readNs5SiblingSystems(await readNs5Siblings(moduleName));
    const siblingSystems = siblingRead.groups.flatMap(group => group.systems);
    const signals = collectNs5ProcessSignals(journeys, entities);
    const phrases = collectNs5TimeEventPhrases(sourcePrompt);
    const connectionHits = ns5ConnectionSignalHits(sourcePrompt, promptMentionsTerm);
    // A repair asks for a change: the model is called even when the signals are gone.
    if (!parsed.gateFeedback && !ns5WorkflowsNeedsLlm(signals, phrases, connectionHits)) {
      const pipeline = await requirePipeline(moduleName);
      const { artifactPath, compile } = await persistArtifacts(
        moduleName,
        [],
        idleJourneyDecisions(journeys),
        [],
        pipeline,
        true,
      );
      // Deterministic artifact, no LLM to repair it: a compile error here is a generator defect.
      const pending = siblingEntries(siblingRead.errors);
      if (compile.status === 'errors') {
        pending.push(ns5CompileEntry('workflows', artifactPath, compile.errors));
        await approveWithPending(moduleName);
      }
      await ns5LogConclude(context, moduleName, 'workflows', pending);
      return [
        ...doneAnchor(context, findMutableParent(context, parentStep), moduleName, [artifactPath]),
        updateStatus(context, parentStep, step, hookSequential, 'completed', `workflows50 approved with noProcessSignal: ${artifactPath}`),
      ];
    }
    const [prompt, schema, previous] = await Promise.all([
      readAgentText('steps/workflows50', 'prompt', '.md').then(withNs5WorkflowReceivesForm),
      readAgentJson<Record<string, unknown>>('schemas', 'workflows.schema', '.json'),
      moduleName ? readJson(draftFile(moduleName, 'workflows50')) : Promise.resolve(null),
    ]);
    const tool = buildNs5WorkflowsTool(schema, createStrictArtifactTool);
    const humanPrompt = buildNs5WorkflowsHumanPrompt({
      sourcePrompt,
      operationBlock,
      userLanguage: moduleArtifact.userLanguage,
      actorIds,
      journeys,
      entities,
      siblingSystems,
      gateFeedback: parsed.gateFeedback,
      previousDraft: previous,
    });
    return [promptReady(context, parentStep, hookSequential, args || String(step.prompt || ''), prompt, humanPrompt, tool)];
  } catch (error) {
    const message = errorMessage(error);
    await recordFailure(moduleName, message, ns5ErrorCodes(error));
    const trace = ns5InReviewRepair(step.prompt) ? message : `${message}${await ns5LogStop(context, moduleName, 'workflows', message)}`;
    return [
      ...drainWaitingSiblings(context, step, hookSequential, `stopped: ${message}`),
      updateStatus(context, parentStep, step, hookSequential, 'failed', trace),
    ];
  }
}

export async function afterNs5WorkflowsPromptStep(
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
    const where = displayPath(workflowsFile(moduleName));
    const pending: Ns5LogEntry[] = [];
    let unreadable = false;
    if (!isRecord(payload)) {
      const failure = readPromptFailure(step, 'workflows50 returned no usable workflows artifact.');
      if (parsed.transportAttempt < MAX_TRANSPORT_RETRIES) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('workflows50', moduleName, 'transport', parsed.transportAttempt + 1)),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `workflows50 transport retry ${parsed.transportAttempt + 1} scheduled: ${failure}`),
        ];
      }
      if (repair) throw new Error(failure);
      // l4_p4_463: the last readable draft, or no process; the run goes on.
      unreadable = true;
      const draft = await readJson(draftFile(moduleName, 'workflows50'));
      payload = isRecord(draft) ? draft : { processes: [], journeyDecisions: [] };
      pending.push({ item: 'workflows', type: 'error', what: isRecord(draft) ? 'problem' : 'missing', where, why: `No readable answer in ${MAX_TRANSPORT_RETRIES + 1} attempts.`, todo: 'l4' });
    }

    const journeyIds = (await readJourneys(moduleName)).map(journey => journey.journeyId);
    const { processes, journeyDecisions, systemDecisions, normalizations } = normalizeNs5WorkflowsPayload(payload, { journeyIds });
    const moduleArtifact = await readModule(moduleName);
    const [journeys, entities, actors] = await Promise.all([
      readJourneys(moduleName),
      readEntities(moduleName),
      readNs5Actors(moduleName),
    ]);
    pending.push(...siblingEntries((await readNs5SiblingSystems(await readNs5Siblings(moduleName))).errors));
    let pipeline = await requirePipeline(moduleName);
    pipeline = await writeStepState(pipeline, {
      status: 'running',
      updatedAt: new Date().toISOString(),
    });
    const draftPath = await writeJson(draftFile(moduleName, 'workflows50'), {
      processes,
      journeyDecisions,
      ...(systemDecisions.length ? { systemDecisions } : {}),
      ...(normalizations.length ? { normalizations } : {}),
    });
    const gate = validateNs5Workflows(processes, {
      moduleName,
      actorIds: actors.map(actor => actor.actorId),
      journeys,
      entities,
      journeyDecisions,
    });
    if (!gate.ok) {
      const feedback = formatNs5WorkflowsGate(gate.issues);
      if (!unreadable && parsed.repairAttempt < MAX_REPAIRS) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('workflows50', moduleName, 'repair', parsed.repairAttempt + 1, { gateFeedback: feedback })),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `workflows50 gate scheduled repair ${parsed.repairAttempt + 1}.`),
        ];
      }
      if (repair) {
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
      pending.push(...ns5GateEntries('workflows', gate.issues, where, path => {
        const index = /^processes\[(\d+)\]/.exec(path)?.[1];
        return index === undefined ? '' : processes[Number(index)]?.processId || index;
      }));
    }

    const { artifactPath, compile } = await persistArtifacts(
      moduleName,
      processes,
      journeyDecisions,
      systemDecisions,
      pipeline,
      false,
      normalizations,
    );
    if (compile.status === 'errors') {
      const feedback = formatNs5CompileFeedback(compile);
      if (!unreadable && parsed.repairAttempt < MAX_REPAIRS) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('workflows50', moduleName, 'repair', parsed.repairAttempt + 1, { gateFeedback: feedback })),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `workflows50 compile scheduled repair ${parsed.repairAttempt + 1}.`),
        ];
      }
      if (repair) throw new Error(feedback);
      pending.push(ns5CompileEntry('workflows', where, compile.errors));
      await approveWithPending(moduleName);
    }
    await ns5LogConclude(context, moduleName, 'workflows', pending);
    return [
      ...doneAnchor(context, mutationParent, moduleName, [artifactPath]),
      updateStatus(context, mutationParent, step, hookSequential, 'completed', `workflows50 approved: ${artifactPath}`),
    ];
  } catch (error) {
    const message = errorMessage(error);
    await recordFailure(moduleName, message, ns5ErrorCodes(error));
    const trace = ns5InReviewRepair(step.prompt) ? message : `${message}${await ns5LogStop(context, moduleName, 'workflows', message)}`;
    return [
      ...drainWaitingSiblings(context, step, hookSequential, `stopped: ${message}`),
      updateStatus(context, parentStep, step, hookSequential, 'failed', trace),
    ];
  }
}

async function persistArtifacts(
  moduleName: string,
  processes: Ns5WorkflowProcess[],
  journeyDecisions: Ns5JourneyDecision[],
  systemDecisions: Ns5SystemDecision[],
  pipeline: Ns5PipelineState,
  noProcessSignal: boolean,
  normalizations: { kind: string; detail: string; taskId?: string }[] = [],
): Promise<{ artifactPath: string; compile: Ns5CompileRecord }> {
  const artifact = buildNs5WorkflowsArtifactV3(moduleName, processes, journeyDecisions, systemDecisions);
  const artifactPath = await writeDefs(workflowsFile(moduleName), `${moduleName}Workflows`, artifact, 'Ns5WorkflowsArtifact');
  await writeJson(draftFile(moduleName, 'workflows50'), {
    ...artifact,
    ...(normalizations.length ? { normalizations } : {}),
  });
  // p4_20: the compiler is the last gate; errors go back to this step's repair, never approved.
  const compile = await compileNs5Defs([workflowsFile(moduleName)]);
  await writeStepState(pipeline, {
    status: compile.status === 'errors' ? 'running' : 'approved',
    updatedAt: new Date().toISOString(),
    artifactPaths: [artifactPath],
    compile,
    ...(noProcessSignal ? { noProcessSignal: true } : {}),
    ...(normalizations.length ? { normalizations } : {}),
    ...(pipeline.invocation.fast ? { autoReason: 'fast' } : {}),
  });
  return { artifactPath, compile };
}

function idleJourneyDecisions(journeys: readonly Ns5JourneyArtifact[]): Ns5JourneyDecision[] {
  return journeys.filter(journey => journey.journeyId).map(journey => ({
    journeyId: journey.journeyId,
    inProcess: false,
  }));
}

async function readModule(moduleName: string): Promise<Ns5ModuleArtifact> {
  if (!moduleName) throw new Error('workflows50 needs a moduleName.');
  const artifact = await readDefsJson<Ns5ModuleArtifact>(moduleFile(moduleName));
  if (!artifact) throw new Error(`module.defs.ts is missing for ${moduleName}; module10 must run first.`);
  const pipeline = await readPipeline(moduleName);
  // ns5_49: workflows50 now runs on the journeys alone; the ontology comes after it.
  if (pipeline?.steps.journeys20?.status !== 'approved') {
    throw new Error(`journeys20 must be approved before workflows50 (${moduleName}).`);
  }
  return artifact;
}

async function readJourneys(moduleName: string): Promise<Ns5JourneyArtifact[]> {
  const index = await readDefsJson<Ns5JourneyIndexArtifact>(journeyIndexFile(moduleName));
  if (!index) throw new Error(`journeys/index.defs.ts is missing for ${moduleName}; journeys20 must run first.`);
  const journeys: Ns5JourneyArtifact[] = [];
  for (const entry of index.journeys) {
    const artifact = await readDefsJson<Ns5JourneyArtifact>(journeyFile(moduleName, entry.journeyId));
    if (artifact) journeys.push(artifact);
  }
  return journeys;
}

/**
 * ns5_49: in the flow v2 order there is no ontology yet, so a missing index is the normal case and
 * returns `[]` — not a throw. A module recorded under flow v1 still has one, and it is still read
 * whole: an entity file named by the index and missing on disk stays an error.
 */
async function readEntities(moduleName: string): Promise<Ns5OntologyEntityViewItem[]> {
  const index = await readDefsJson<Ns5OntologyAnyIndex>(ontologyIndexFile(moduleName));
  if (!index) return [];
  const entities: Ns5OntologyAnyEntity[] = [];
  for (const entityId of ns5OntologyEntityIds(index)) {
    const artifact = await readDefsJson<Ns5OntologyAnyEntity>(ontologyEntityFile(moduleName, entityId));
    if (!artifact) throw new Error(`ontology/${entityId}.defs.ts is missing for ${moduleName}.`);
    entities.push(artifact);
  }
  return ns5OntologyEntityViews(entities);
}

/** The step spent its retries: it is approved, and what is missing is in the log. */
async function approveWithPending(moduleName: string): Promise<void> {
  const pipeline = await requirePipeline(moduleName);
  const state = pipeline.steps.workflows50;
  if (state) await writeStepState(pipeline, { ...state, status: 'approved', updatedAt: new Date().toISOString() });
}

/** Another module's file that cannot be read is not this module's failure. */
function siblingEntries(errors: ReadonlyArray<{ path: string; message: string }>): Ns5LogEntry[] {
  return errors.map(error => ({
    item: `workflows:sibling:${error.path.split('/')[1]}`, type: 'warning', what: 'sibling', name: error.path.split('/')[1],
    where: error.path, why: error.message, todo: 'l4',
  }));
}

async function requirePipeline(moduleName: string): Promise<Ns5PipelineState> {
  const pipeline = await readPipeline(moduleName);
  if (!pipeline) throw new Error(`pipeline.json is missing for ${moduleName}.`);
  return pipeline;
}

async function writeStepState(
  pipeline: Ns5PipelineState,
  next: Ns5PipelineState['steps']['workflows50'] & { status: 'running' | 'approved' | 'failed'; updatedAt: string },
): Promise<Ns5PipelineState> {
  const updated = markNs5Step(pipeline, 'workflows50', next);
  await writePipeline(updated);
  return updated;
}

async function recordFailure(moduleName: string, error: string, codes: readonly string[] = []): Promise<void> {
  if (!moduleName) return;
  try {
    const pipeline = await readPipeline(moduleName);
    if (!pipeline) return;
    await writePipeline(markNs5Step(pipeline, 'workflows50', {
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

function resolveArgs(context: mls.msg.ExecutionContext, value: unknown): WorkflowsArgs {
  const root = parseRecord(value);
  const moduleName = text(root.moduleName) || memoryString(context, 'moduleName');
  return {
    planId: text(root.planId) || 'workflows50',
    moduleName,
    repairAttempt: integer(root.repairAttempt),
    transportAttempt: integer(root.transportAttempt),
    gateFeedback: text(root.gateFeedback),
  };
}

function formatJourneys(journeys: Ns5JourneyArtifact[]): string {
  if (!journeys.length) return '(none)';
  return journeys.map(journey => [
    `### ${journey.journeyId} (${journey.business.actorRef})`,
    journey.business.title,
    journey.business.goal,
    ...journey.business.steps.map(step => {
      const handoff = step.kind === 'handoff' && step.handoffTo ? ` handoffTo=${step.handoffTo}` : '';
      const effect = step.kind === 'act' && step.effect ? ` effect=${step.effect}` : '';
      const transition = step.transitionRef ? ` transitionRef=${step.transitionRef}` : '';
      return `- ${step.stepId} ${step.kind} ${step.entity}${effect}${transition}${handoff}: ${step.description}`;
    }),
  ].join('\n')).join('\n\n');
}

function formatWriteActs(journeys: Ns5JourneyArtifact[]): string {
  const lines: string[] = [];
  for (const journey of journeys) {
    for (const step of journey.business.steps) {
      if (step.kind !== 'act') continue;
      if (step.effect !== 'create' && step.effect !== 'transition') continue;
      const transition = step.transitionRef ? ` transitionRef=${step.transitionRef}` : '';
      lines.push(`- ${journey.journeyId}.${step.stepId} effect=${step.effect} entity=${step.entity}${transition}`);
    }
  }
  return lines.length ? lines.join('\n') : '(none)';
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
  // A repair scheduled by review72 runs the step again, and plan ids are unique in the task.
  if (hasPlanId(context, 'workflows50-done')) return [];
  return [addStep(context, parentStep, {
    type: 'result',
    stepId: 0,
    interaction: null,
    stepTitle: 'Workflows done',
    status: 'completed',
    nextSteps: [],
    result: JSON.stringify({ moduleName, artifactPaths, completedStep: 'workflows50', nextStep: 'ontology30' }),
    planning: { planId: 'workflows50-done', dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
  } as mls.msg.AIResultStep)];
}

function hasPlanId(context: mls.msg.ExecutionContext, planId: string): boolean {
  return getAllSteps(context.task?.iaCompressed?.nextSteps).some(step => step.planning?.planId === planId);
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

NS5_STEP_HOOKS.workflows50 = {
  beforePromptStep: beforeNs5WorkflowsPromptStep,
  afterPromptStep: afterNs5WorkflowsPromptStep,
};
