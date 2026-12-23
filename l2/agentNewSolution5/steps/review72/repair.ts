/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/review72/repair.ts" enhancement="_blank"/>

// The findings of review72 go back to the step that wrote each part, one owner after the other, and
// review72 reads the L4 again. An owner repair that does not pass its own gate is undone.

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { getAllSteps } from '/_102027_/l2/aiAgentHelper.js';
import { NS5_AGENT_NAME, NS5_STEP_TITLES } from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import {
  drainWaitingSiblings,
  updateStatus,
  type Ns5StepBeforePrompt,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Dispatch.js';
import { compileNs5Defs } from '/_102035_/l2/agentNewSolution5/helpers/ns5Compile.js';
import {
  accessFile,
  draftFile,
  indexedFile,
  integrationFile,
  journeyFile,
  journeyIndexFile,
  moduleFile,
  ontologyEntityFile,
  ontologyIndexFile,
  readDefsJson,
  readJson,
  readSourceText,
  reconcileModuleDefs,
  rulesFile,
  workflowsFile,
  writeJson,
  writeSourceText,
  type Ns5FileInfo,
} from '/_102035_/l2/solution/fs.js';
import { ns5OntologyEntityIds, type Ns5OntologyAnyIndex } from '/_102035_/l2/solution/ontologyView.js';
import {
  createFinalizeStep,
  entityDraftFile,
  parallelEntityStep,
} from '/_102035_/l2/agentNewSolution5/steps/ontology30/agentNs5Ontology.js';
import {
  NS5_REVIEW_OWNERS,
  type Ns5ReviewDraft,
  type Ns5ReviewOwner,
  type Ns5ReviewTask,
} from '/_102035_/l2/agentNewSolution5/steps/review72/contracts.js';
import type { Ns5OntologyV3PlanDraft } from '/_102035_/l2/solution/gates/ontology30/contractsV3.js';
import type { Ns5JourneyIndexArtifact, Ns5ReviewFinding } from '/_102035_/l2/solution/types.js';

export const NS5_REVIEW_MAX_ROUNDS = 2;
/** The entity plan ids carry the ontology round: its own are 0 to 2, judge35 starts at 10. */
const ONTOLOGY_ROUND = 20;

/** Carried on the prompt of every step an owner runs for a review, its retries included. */
export interface Ns5ReviewRepairRef {
  reviewRound: number;
  reviewOwner: Ns5ReviewOwner;
}

export interface Ns5ReviewRejection {
  owner: Ns5ReviewOwner;
  finding: Ns5ReviewFinding;
  reason: string;
}

/** `pipeline/review72-repair-draft.json`: the round that runs and what could not be repaired so far. */
export interface Ns5ReviewRepairState {
  round: number;
  tasks: Ns5ReviewTask[];
  current: number;
  /** The files of the running owner as they were before it. */
  snapshot: Array<{ info: Ns5FileInfo; source: string }>;
  rejected: Ns5ReviewRejection[];
}

const stateFile = (moduleName: string) => draftFile(moduleName, 'review72-repair');

export function readNs5ReviewRepairState(moduleName: string): Promise<Ns5ReviewRepairState | null> {
  return readJson<Ns5ReviewRepairState>(stateFile(moduleName));
}

/** The first reading of a run starts from nothing: what an earlier run left is not this one's. */
export async function clearNs5ReviewRepairState(moduleName: string): Promise<void> {
  const empty: Ns5ReviewRepairState = { round: 0, tasks: [], current: 0, snapshot: [], rejected: [] };
  await writeJson(stateFile(moduleName), empty);
}

/** What finalize80 warns about: the findings of the last reading, and those whose repair was rejected. */
export async function readNs5ReviewLeftovers(moduleName: string): Promise<Ns5ReviewFinding[]> {
  const draft = await readJson<Ns5ReviewDraft>(draftFile(moduleName, 'review72'));
  const state = await readNs5ReviewRepairState(moduleName);
  const found = new Map<string, Ns5ReviewFinding>();
  for (const finding of [...(draft?.findings || []), ...(state?.rejected || []).map(item => item.finding)]) {
    const key = `${finding.kind} ${[...finding.refs].sort().join(' ')}`;
    if (!found.has(key)) found.set(key, finding);
  }
  return [...found.values()];
}

export async function startNs5ReviewRound(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  hostStep: mls.msg.AIAgentStep,
  moduleName: string,
  round: number,
  tasks: Ns5ReviewTask[],
): Promise<mls.msg.AgentIntent[]> {
  const rejected = (await readNs5ReviewRepairState(moduleName))?.rejected || [];
  return scheduleNext(context, parentStep, hostStep, moduleName, { round, tasks, current: 0, snapshot: [], rejected });
}

/** The owner at `state.current`, or review72 again when every owner of the round ran. */
async function scheduleNext(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  hostStep: mls.msg.AIAgentStep,
  moduleName: string,
  state: Ns5ReviewRepairState,
): Promise<mls.msg.AgentIntent[]> {
  const task = state.tasks[state.current];
  if (!task) {
    await writeJson(stateFile(moduleName), { ...state, snapshot: [] });
    return [addStep(context, parentStep, reviewAgainStep(moduleName, state.round))];
  }
  state.snapshot = await takeSnapshot(moduleName, task.owner);
  await writeJson(stateFile(moduleName), state);
  const ref: Ns5ReviewRepairRef = { reviewRound: state.round, reviewOwner: task.owner };
  if (task.owner !== 'ontology30') {
    return [addStep(context, parentStep, ownerStep(moduleName, ref, task.feedback))];
  }
  const plan = await readJson<Ns5OntologyV3PlanDraft>(draftFile(moduleName, 'ontology30-plan'));
  const entityIds = (plan?.entities || []).map(entity => entity.entityId).filter(entityId => entityId in task.entityFeedback);
  if (!plan || !entityIds.length) {
    state.rejected.push(...task.findings.map(finding => ({ owner: task.owner, finding, reason: 'the ontology30 plan has no such entity' })));
    state.current += 1;
    return scheduleNext(context, parentStep, hostStep, moduleName, state);
  }
  await syncEntityDrafts(moduleName, plan);
  const round = ONTOLOGY_ROUND + state.round - 1;
  const parallel = parallelEntityStep(context, hostStep, NS5_AGENT_NAME, plan, round, entityIds, task.entityFeedback);
  const finalize = createFinalizeStep(moduleName, round, [String(parallel.step.planning?.planId || '')]);
  return [parallel, addStep(context, parentStep, {
    ...finalize,
    stepTitle: `${NS5_STEP_TITLES.ontology30} · Review ${state.round}`,
    prompt: JSON.stringify({ ...parseRecord(finalize.prompt), ...ref }),
  })];
}

function ownerStep(moduleName: string, ref: Ns5ReviewRepairRef, gateFeedback: string): mls.msg.AIAgentStep {
  return agentStep(
    `${NS5_STEP_TITLES[ref.reviewOwner]} · Review ${ref.reviewRound}`,
    `${ref.reviewOwner}-review${ref.reviewRound}`,
    { planId: ref.reviewOwner, moduleName, gateFeedback, ...ref },
  );
}

function reviewAgainStep(moduleName: string, reviewRound: number): mls.msg.AIAgentStep {
  return agentStep(
    `${NS5_STEP_TITLES.review72} · ${reviewRound}`,
    `review72-review${reviewRound}`,
    { planId: 'review72', moduleName, reviewRound },
  );
}

function agentStep(stepTitle: string, planId: string, prompt: Record<string, unknown>): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle,
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: NS5_AGENT_NAME,
    prompt: JSON.stringify(prompt),
    rags: [],
    planning: { planId, dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  };
}

/** The entity drafts follow the files: rules40 cites its rules on the file, after the draft was written. */
async function syncEntityDrafts(moduleName: string, plan: Ns5OntologyV3PlanDraft): Promise<void> {
  for (const { entityId } of plan.entities) {
    const entity = await readDefsJson<Record<string, unknown>>(ontologyEntityFile(moduleName, entityId));
    if (!entity) continue;
    const draft = await readJson<{ normalizations?: unknown[] }>(entityDraftFile(moduleName, entityId));
    await writeJson(entityDraftFile(moduleName, entityId), { entity, normalizations: draft?.normalizations || [] });
  }
}

/** Everything a repair of `owner` may write. */
async function ownerFiles(moduleName: string, owner: Ns5ReviewOwner): Promise<Ns5FileInfo[]> {
  const draft = draftFile(moduleName, owner);
  if (owner === 'workflows50') return [workflowsFile(moduleName), draft];
  if (owner === 'access60') return [accessFile(moduleName), draft];
  if (owner === 'integration70') return [integrationFile(moduleName), draft];
  if (owner === 'journeys20') {
    const index = await readDefsJson<Ns5JourneyIndexArtifact>(journeyIndexFile(moduleName));
    return [journeyIndexFile(moduleName), ...(index?.journeys || []).map(entry => journeyFile(moduleName, entry.journeyId)), draft];
  }
  const index = await readDefsJson<Ns5OntologyAnyIndex>(ontologyIndexFile(moduleName));
  const entityIds = index ? ns5OntologyEntityIds(index) : [];
  const entities = entityIds.map(entityId => ontologyEntityFile(moduleName, entityId));
  if (owner === 'rules40') return [rulesFile(moduleName), ...entities, draft];
  return [
    ontologyIndexFile(moduleName),
    ...entities,
    moduleFile(moduleName),
    draft,
    draftFile(moduleName, 'ontology30-plan'),
    ...entityIds.map(entityId => entityDraftFile(moduleName, entityId)),
  ];
}

async function takeSnapshot(moduleName: string, owner: Ns5ReviewOwner): Promise<Ns5ReviewRepairState['snapshot']> {
  const snapshot: Ns5ReviewRepairState['snapshot'] = [];
  for (const info of await ownerFiles(moduleName, owner)) {
    const file = indexedFile(info);
    if (!file || file.status === 'deleted') continue;
    snapshot.push({ info, source: await readSourceText(info) });
  }
  return snapshot;
}

/** The files as they were; a journey or an entity the repair added leaves with it. */
async function restoreSnapshot(moduleName: string, snapshot: Ns5ReviewRepairState['snapshot']): Promise<void> {
  for (const { info, source } of snapshot) await writeSourceText(info, source);
  const defs = snapshot.map(item => item.info).filter(info => info.extension === '.defs.ts');
  for (const kind of ['journeys', 'ontology'] as const) {
    const kept = defs.filter(info => info.folder.endsWith(`/${kind}`)).map(info => info.shortName);
    if (kept.length) await reconcileModuleDefs(moduleName, kind, kept);
  }
  // The Studio models follow the restored text.
  await compileNs5Defs(defs);
}

export function ns5ReviewRepairRef(prompt: unknown): Ns5ReviewRepairRef | undefined {
  const { reviewRound, reviewOwner } = parseRecord(prompt);
  const owner = NS5_REVIEW_OWNERS.find(item => item === reviewOwner);
  return owner && typeof reviewRound === 'number' ? { reviewRound, reviewOwner: owner } : undefined;
}

/**
 * Runs the hook of a step. A step that is not a review repair answers as it is. In a review repair the
 * retries of the owner keep the findings, a failed owner is undone instead of failing the run, and the
 * step that ends the owner schedules the next one.
 */
export async function runNs5ReviewOwnerHook(
  hook: Ns5StepBeforePrompt,
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  args?: string,
): Promise<mls.msg.AgentIntent[]> {
  const ref = ns5ReviewRepairRef(step.prompt);
  if (!ref) return hook(agent, context, parentStep, step, hookSequential, args);
  try {
    const intents = await hook(agent, context, parentStep, step, hookSequential, args);
    return await settleOwner(context, parentStep, step, ref, intents);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return [
      ...drainWaitingSiblings(context, step, hookSequential, `stopped: ${message}`),
      updateStatus(context, parentStep, step, hookSequential, 'failed', message),
    ];
  }
}

async function settleOwner(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  ref: Ns5ReviewRepairRef,
  intents: mls.msg.AgentIntent[],
): Promise<mls.msg.AgentIntent[]> {
  const own = intents.filter((intent): intent is mls.msg.AgentIntentUpdateStatus =>
    intent.type === 'update-status' && intent.stepId === step.stepId);
  // A prompt on its way to the model.
  if (!own.length) return intents;
  const moduleName = String(parseRecord(step.prompt).moduleName || '');
  const state = await readNs5ReviewRepairState(moduleName);
  const task = state?.tasks[state.current];
  if (!state || !task || task.owner !== ref.reviewOwner) return intents;
  const failed = own.find(intent => intent.status === 'failed');
  if (!failed && intents.some(isAgentStepIntent)) {
    return intents.map(intent => isAgentStepIntent(intent) ? carryReview(intent, ref, task.feedback) : intent);
  }
  if (failed) {
    await restoreSnapshot(moduleName, state.snapshot);
    const reason = failed.traceMsg || 'the owner failed';
    state.rejected.push(...task.findings.map(finding => ({ owner: task.owner, finding, reason })));
    state.current += 1;
    const next = await scheduleNext(context, findMutableParent(context, parentStep), step, moduleName, state);
    // Whatever else the owner asked for belongs to a failed run: the sibling drain included.
    return [...next, {
      ...failed,
      status: 'completed',
      traceMsg: `review72: ${task.owner} repair rejected, previous files restored: ${reason}`,
    }];
  }
  state.rejected = state.rejected.filter(item => item.owner !== task.owner
    || !task.findings.some(finding => finding.refs.some(place => item.finding.refs.includes(place))));
  state.current += 1;
  return [...await scheduleNext(context, findMutableParent(context, parentStep), step, moduleName, state), ...intents];
}

function isAgentStepIntent(intent: mls.msg.AgentIntent): intent is mls.msg.AgentIntentAddStep {
  return intent.type === 'add-step' && intent.step.type === 'agent';
}

/** A retry of the owner: the same findings, plus what its gate said; a plan id of this round. */
function carryReview(intent: mls.msg.AgentIntentAddStep, ref: Ns5ReviewRepairRef, feedback: string): mls.msg.AgentIntentAddStep {
  const retry = intent.step as mls.msg.AIAgentStep;
  const prompt = parseRecord(retry.prompt);
  const gateFeedback = [feedback, typeof prompt.gateFeedback === 'string' ? prompt.gateFeedback : ''].filter(Boolean).join('\n\n');
  return {
    ...intent,
    step: {
      ...retry,
      stepTitle: `${retry.stepTitle} · Review ${ref.reviewRound}`,
      prompt: JSON.stringify({ ...prompt, ...ref, gateFeedback }),
      planning: { ...retry.planning!, planId: `${retry.planning!.planId}-review${ref.reviewRound}` },
    },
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
  const open = (step: mls.msg.AIPayload | undefined): step is mls.msg.AIAgentStep =>
    step?.type === 'agent' && step.status !== 'completed' && step.status !== 'failed';
  const current = all.find(item => item.stepId === parentStep.stepId);
  if (open(current)) return current;
  const owner = all.find(candidate => open(candidate)
    && (candidate.nextSteps?.some(child => child.stepId === parentStep.stepId)
      || candidate.interaction?.payload?.some(child => child.stepId === parentStep.stepId)));
  if (open(owner)) return owner;
  const root = context.task?.iaCompressed?.nextSteps?.[0];
  return root?.type === 'agent' ? root : parentStep;
}

function parseRecord(value: unknown): Record<string, unknown> {
  let parsed = value;
  if (typeof value === 'string') {
    try { parsed = JSON.parse(value); } catch { return {}; }
  }
  return !!parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
}
