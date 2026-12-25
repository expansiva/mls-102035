/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/review72/repair.ts" enhancement="_blank"/>

// The findings of review72 go back to the step that wrote each part, one owner after the other, in one
// round, and nothing reads the L4 again. An owner repair that does not pass its own gate is undone. What
// a new journey or process asks of the entities and of the access joins the same round, and so does a rule
// an entity cites and the catalog lacks. After the round the whole L4 goes back to what it was when the
// oracle of finalize80 no longer passes it.

import { ns5LogAdd, type Ns5LogEntry } from '/_102035_/l2/agentNewSolution5/helpers/ns5Log.js';
import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { getAllSteps } from '/_102027_/l2/aiAgentHelper.js';
import { NS5_AGENT_NAME, NS5_STEP_TITLES, markNs5Step } from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import {
  drainWaitingSiblings,
  updateStatus,
  type Ns5StepBeforePrompt,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Dispatch.js';
import { compileNs5Defs } from '/_102035_/l2/agentNewSolution5/helpers/ns5Compile.js';
import { readNs5OracleSources } from '/_102035_/l2/agentNewSolution5/helpers/ns5OracleSources.js';
import {
  accessFile,
  displayPath,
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
  readPipeline,
  readSourceText,
  reconcileModuleDefs,
  rulesFile,
  workflowsFile,
  writeJson,
  writePipeline,
  writeSourceText,
  type Ns5FileInfo,
} from '/_102035_/l2/solution/fs.js';
import { ns5OntologyEdges, ns5OntologyEntityIds, type Ns5OntologyAnyIndex } from '/_102035_/l2/solution/ontologyView.js';
import {
  ns5ResolveEntityWriter,
  ns5WriterPlanOfOntology,
  ns5WriterViewOfEntity,
  ns5WrittenOutsideJourneys,
} from '/_102035_/l2/solution/entityWriter.js';
import { ns5RootedJourneys, runNs5Oracle } from '/_102035_/l2/solution/gates/finalize80/gate.js';
import { collectNs5JourneyEntityIds } from '/_102035_/l2/solution/gates/workflows50/contracts.js';
import { formatNs5AccessGate, validateNs5Access } from '/_102035_/l2/solution/gates/access60/gate.js';
import { checkJourneyEntityGrants, ENTITY_WITHOUT_GRANT } from '/_102035_/l2/solution/gates/accessEntity/contracts.js';
import type { Ns5OracleIssue, Ns5OracleSources } from '/_102035_/l2/solution/gates/finalize80/contracts.js';
import {
  checkNs5OntologyEntityFiles,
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
import { isNs5ReviewSent } from '/_102035_/l2/solution/reviewReading.js';
import type { Ns5OntologyV3PlanDraft } from '/_102035_/l2/solution/gates/ontology30/contractsV3.js';
import type { Ns5JourneyIndexArtifact, Ns5ReviewFinding } from '/_102035_/l2/solution/types.js';

/** The one repair round. Plan ids carry it. */
const REVIEW_ROUND = 1;
/** The entity plan ids carry the ontology round: its own are 0 to 2, judge35 starts at 10. */
const ONTOLOGY_ROUND = 20;
const DEPENDENT_HEADER = 'The repairs of this round made the checks below fail. Change only what they ask; keep everything else as it is.';
/** l4_p4_429: what rules40 reads of a rule the catalog lacks. */
const MISSING_RULE_HEADER = 'The ontology cites a rule that the catalog does not have. Write it with exactly this `ruleId`, and keep every other rule as it is.';

/** Carried on the prompt of every step an owner runs for a review, its retries included. */
export interface Ns5ReviewRepairRef {
  reviewRound: number;
  reviewOwner: Ns5ReviewOwner;
  /** journeys20 only: the journeys it writes again. */
  reviewJourneys?: string[];
}

export interface Ns5ReviewRejection {
  owner: Ns5ReviewOwner;
  finding: Ns5ReviewFinding;
  reason: string;
}

/** What the existing gates say of the entities and of the access, one line for each error. */
export interface Ns5ReviewDependents {
  entities: Record<string, string[]>;
  access: string[];
  /** The rules the catalog lacks: by ruleId, the entities and transitions that cite it. */
  rules: Record<string, string>;
}

/** The L4 before the round, which passed every gate, and what was already said of it. */
export interface Ns5ReviewKept {
  snapshot: Ns5ReviewRepairState['snapshot'];
  oracle: string[];
  dependents: Ns5ReviewDependents;
}

/** `pipeline/review72-repair-draft.json`: the round that runs and what could not be repaired so far. */
export interface Ns5ReviewRepairState {
  round: number;
  tasks: Ns5ReviewTask[];
  current: number;
  /** The files of the running owner as they were before it. */
  snapshot: Array<{ info: Ns5FileInfo; source: string }>;
  rejected: Ns5ReviewRejection[];
  kept?: Ns5ReviewKept;
  /** Why every repair was undone, when the oracle refused the L4 after the round. */
  reverted?: string;
}

const stateFile = (moduleName: string) => draftFile(moduleName, 'review72-repair');

export function readNs5ReviewRepairState(moduleName: string): Promise<Ns5ReviewRepairState | null> {
  return readJson<Ns5ReviewRepairState>(stateFile(moduleName));
}

/** The reading of a run starts from nothing: what an earlier run left is not this one's. */
export async function clearNs5ReviewRepairState(moduleName: string): Promise<void> {
  const empty: Ns5ReviewRepairState = { round: 0, tasks: [], current: 0, snapshot: [], rejected: [] };
  await writeJson(stateFile(moduleName), empty);
}

/**
 * What finalize80 warns about: the findings that went to no step, those that ask to change a journey with
 * `group`, those whose repair was rejected, those assumptions74 found still open, and every one when the
 * repairs were undone.
 */
export async function readNs5ReviewLeftovers(moduleName: string): Promise<Ns5ReviewFinding[]> {
  const draft = await readJson<Ns5ReviewDraft>(draftFile(moduleName, 'review72'));
  const state = await readNs5ReviewRepairState(moduleName);
  const open = await readJson<{ stillOpen?: Ns5ReviewFinding[] }>(draftFile(moduleName, 'assumptions74'));
  const found = new Map<string, Ns5ReviewFinding>();
  for (const finding of [
    ...(draft?.findings || []).filter(item => state?.reverted || !isNs5ReviewSent(item)),
    ...(draft?.held || []),
    ...(state?.rejected || []).map(item => item.finding),
    ...(open?.stillOpen || []),
  ]) {
    const key = JSON.stringify([finding.kind, finding.text, finding.refs]);
    if (!found.has(key)) found.set(key, finding);
  }
  return [...found.values()];
}

export async function startNs5ReviewRound(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  hostStep: mls.msg.AIAgentStep,
  moduleName: string,
  tasks: Ns5ReviewTask[],
): Promise<mls.msg.AgentIntent[]> {
  const kept = await keepL4(context, moduleName);
  return scheduleNext(context, parentStep, hostStep, moduleName,
    { round: REVIEW_ROUND, tasks, current: 0, snapshot: [], rejected: [], kept });
}

/**
 * After the round: the kept set comes back whole when the oracle of finalize80 says something it did not
 * say before. Returns why, or ''.
 */
export async function concludeNs5ReviewRepairs(moduleName: string): Promise<string> {
  const state = await readNs5ReviewRepairState(moduleName);
  const kept = state?.kept;
  if (!state || !kept) return '';
  let reason = '';
  try {
    reason = (await oracleErrors(moduleName)).filter(line => !kept.oracle.includes(line)).join('; ');
  } catch (error) {
    reason = errorMessage(error);
  }
  if (!reason) return '';
  await restoreSnapshot(moduleName, kept.snapshot);
  await writeJson(stateFile(moduleName), { ...state, snapshot: [], rejected: [], reverted: reason });
  return reason;
}

/** What starts assumptions74 and onboarding75. */
export function ns5ReviewDoneAnchor(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  moduleName: string,
): mls.msg.AgentIntentAddStep[] {
  if (getAllSteps(context.task?.iaCompressed?.nextSteps).some(item => item.planning?.planId === 'review72-done')) return [];
  return [addStep(context, parentStep, {
    type: 'result',
    stepId: 0,
    interaction: null,
    stepTitle: 'Review done',
    status: 'completed',
    nextSteps: [],
    result: JSON.stringify({ moduleName, completedStep: 'review72', nextStep: 'onboarding75' }),
    planning: { planId: 'review72-done', dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
  } as mls.msg.AIResultStep)];
}

/** The round is over: the L4 passes the oracle or goes back, review72 is approved, and nothing reads it again. */
async function closeNs5Review(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  moduleName: string,
): Promise<mls.msg.AgentIntent[]> {
  let skipReason = '';
  try {
    const reverted = await concludeNs5ReviewRepairs(moduleName);
    if (reverted) await ns5LogAdd(moduleName, 'review', [undone(moduleName, 'round', reverted)]);
  } catch (error) {
    skipReason = `the repairs could not be checked or undone: ${errorMessage(error)}`;
    await ns5LogAdd(moduleName, 'review', [undone(moduleName, 'round', skipReason)]);
  }
  const pipeline = await readPipeline(moduleName);
  if (pipeline) {
    await writePipeline(markNs5Step(pipeline, 'review72', {
      ...pipeline.steps.review72,
      status: 'approved',
      updatedAt: new Date().toISOString(),
      ...(skipReason ? { skipReason } : {}),
    }));
  }
  return ns5ReviewDoneAnchor(context, parentStep, moduleName);
}

function undone(moduleName: string, owner: string, why: string): Ns5LogEntry {
  return { item: `review:${owner}`, type: 'error', what: 'undone', name: owner, where: `l4/${moduleName}/`, why, todo: 'l4' };
}

async function keepL4(context: mls.msg.ExecutionContext, moduleName: string): Promise<Ns5ReviewKept> {
  const all = (await Promise.all(NS5_REVIEW_OWNERS.map(owner => ownerFiles(moduleName, owner)))).flat();
  const files = new Map(all.filter(info => info.extension === '.defs.ts').map(info => [displayPath(info), info]));
  return {
    snapshot: await takeSnapshot([...files.values()]),
    // What cannot be read here is nothing said before: the checks after the rounds then report all of it.
    oracle: await oracleErrors(moduleName).catch(() => []),
    dependents: await checkDependents(context, moduleName).catch(() => ({ entities: {}, access: [], rules: {} })),
  };
}

const oracleLine = (issue: Ns5OracleIssue): string => `${issue.code} ${issue.path}: ${issue.message}`;

async function oracleErrors(moduleName: string): Promise<string[]> {
  return runNs5Oracle(await readNs5OracleSources(moduleName)).errors.map(oracleLine);
}

/**
 * l4_p4_425 s2: what finalize80 would refuse now, as findings of the repair round of the reading, each at
 * the place that can change it. A check with no owner here stays an error of finalize80. The roles nobody
 * writes come along (l4_p4_433): they are findings only, no check refuses them.
 */
export async function readNs5ReviewOracleFindings(moduleName: string): Promise<Ns5ReviewFinding[]> {
  const sources = await readNs5OracleSources(moduleName);
  const found: Ns5ReviewFinding[] = [];
  const said = new Set<string>();
  const errors = runNs5Oracle(sources).errors;
  const rules = missingRules(sources, errors);
  for (const issue of errors) {
    const actorId = issue.checkId === 'I3' ? /^access\.actors\.(.+)$/.exec(issue.path)?.[1] : undefined;
    const ruleId = missingRuleId(issue);
    // An actor with no journey and no grant, or a rule cited in two places, is one finding.
    const once = actorId ? `actor ${actorId}` : ruleId ? `rule ${ruleId}` : '';
    if (once && said.has(once)) continue;
    if (once) said.add(once);
    const changeIn = actorId ? actorPlaces(sources, actorId) : placesOfIssue(sources, issue);
    if (!changeIn.length) continue;
    found.push({
      kind: issue.checkId === 'I3' ? 'gap' : 'contradiction',
      text: `A check of the finished design fails: ${issue.code} ${issue.path}.`,
      refs: changeIn,
      changeIn,
      change: actorId ? actorChange(sources, actorId)
        : ruleId ? `${MISSING_RULE_HEADER}\n${rules[ruleId]}` : changeOfIssue(sources, issue),
    });
  }
  return [...found, ...unwrittenRoles(sources, errors)];
}

/**
 * l4_p4_433: a role of the module that no act, no attach and nothing outside the journeys writes, so the
 * list a person chooses from stays empty. I10 does not see a role that keeps no field of the module; the one
 * it does see is already a finding.
 */
function unwrittenRoles(sources: Ns5OracleSources, errors: readonly Ns5OracleIssue[]): Ns5ReviewFinding[] {
  const plan = ns5WriterPlanOfOntology(sources.entities, sources.ontologyIndex);
  const journeys = ns5RootedJourneys(sources.journeys);
  const outside = ns5WrittenOutsideJourneys(sources);
  return sources.entities
    .filter(entity => entity.kind === 'role'
      && ns5ResolveEntityWriter(ns5WriterViewOfEntity(entity), plan, journeys, outside).kind === 'none'
      && !errors.some(issue => issue.checkId === 'I10' && issue.path === `ontology.${entity.entityId}.writer`))
    .map(({ entityId }) => {
      const changeIn = citingJourneys(sources, entityId);
      return {
        kind: 'gap',
        text: `No act makes anyone a \`${entityId}\`, so there is nobody to choose.`,
        refs: [`ontology.${entityId}`, ...changeIn],
        changeIn,
        change: 'Say who registers one and how: when it is a person who already signs in to the organization, registering is choosing that person among its users.',
      };
    });
}

/**
 * The business journeys that cite the entity, as refs; a new one when none does. A journey with `group`
 * never goes back to journeys20, so asking it would leave the entity unwritten.
 */
function citingJourneys(sources: Ns5OracleSources, entityId: string): string[] {
  const citing = sources.journeys
    .filter(journey => !journey.group && collectNs5JourneyEntityIds([journey]).includes(entityId))
    .map(journey => `journeys.${journey.journeyId}`);
  return citing.length ? citing : ['journeys'];
}

const missingRuleId = (issue: Ns5OracleIssue): string =>
  issue.checkId === 'I4' ? /^Unknown rule (.+)\.$/.exec(issue.message)?.[1] || '' : '';

/** l4_p4_429: the I4 errors by ruleId, one line for each entity, with the transitions that cite the rule. */
function missingRules(sources: Ns5OracleSources, errors: readonly Ns5OracleIssue[]): Record<string, string> {
  const rules = new Map<string, Map<string, string[]>>();
  for (const issue of errors) {
    const ruleId = missingRuleId(issue);
    const at = /^ontology\.([A-Za-z0-9]+)(?:\.transitions\[(\d+)\])?/.exec(issue.path);
    if (!ruleId || !at) continue;
    const [, entityId, index] = at;
    const entities = rules.get(ruleId) || new Map<string, string[]>();
    rules.set(ruleId, entities);
    const cited = entities.get(entityId) || [];
    entities.set(entityId, cited);
    const transition = index === undefined ? undefined
      : sources.entities.find(entity => entity.entityId === entityId)?.transitions[Number(index)];
    if (transition) cited.push(`transition ${transition.transitionId}: ${transition.description}`);
  }
  return Object.fromEntries([...rules].map(([ruleId, entities]) => [ruleId, [...entities]
    .map(([entityId, cited]) => [`- ruleId \`${ruleId}\`, entity ${entityId}`, ...cited].join(', '))
    .join('\n')]));
}

const hasJourney = (sources: Ns5OracleSources, actorId: string): boolean =>
  sources.journeys.some(journey => journey.business.actorRef === actorId);

const hasGrant = (sources: Ns5OracleSources, actorId: string): boolean =>
  sources.access.grants.some(grant => grant.actorRef === actorId);

function actorPlaces(sources: Ns5OracleSources, actorId: string): string[] {
  return [...(hasJourney(sources, actorId) ? [] : ['journeys']), ...(hasGrant(sources, actorId) ? [] : ['access'])];
}

function actorChange(sources: Ns5OracleSources, actorId: string): string {
  return [
    ...(hasJourney(sources, actorId) ? [] : [`Actor ${actorId} has no journey.`]),
    ...(hasGrant(sources, actorId) ? [] : [`Actor ${actorId} has no grant.`]),
  ].join(' ');
}

const writerOf = (sources: Ns5OracleSources, entityId: string) =>
  sources.entities.find(item => item.entityId === entityId)?.writer;

/** What the places have to say. The gate asks an entity nobody writes to declare `writer`, which is frozen. */
function changeOfIssue(sources: Ns5OracleSources, issue: Ns5OracleIssue): string {
  if (issue.checkId !== 'I10') return issue.message;
  const entityId = entityOfIssue(sources, issue.path);
  const writer = writerOf(sources, entityId);
  if (writer === 'crud' || writer === 'inbound') return issue.message;
  return `No act writes \`${entityId}\`, so what it keeps is never recorded. Say where the person records it: in the act that writes it together with another record, listing it in \`affects\`, or in a journey of its own that registers, corrects and takes it out of use.`;
}

/** The refs where an error of the oracle is corrected; none for a check the round does not take. */
function placesOfIssue(sources: Ns5OracleSources, issue: Ns5OracleIssue): string[] {
  const { checkId, path } = issue;
  const entity = () => {
    const entityId = entityOfIssue(sources, path);
    return entityId ? [`ontology.${entityId}`] : [];
  };
  switch (checkId) {
    case 'I1':
      return [fileRefOfIssue(sources, path)].filter(Boolean);
    case 'I2':
    case 'I9':
      return entity();
    case 'I3':
      // A grant that is missing.
      return ['access'];
    case 'I4':
      // A rule the catalog lacks: rules40 writes it.
      return missingRuleId(issue) ? ['rules'] : [];
    case 'I5':
      return path.startsWith('access.') ? [fileRefOfIssue(sources, path)] : entity();
    case 'I10': {
      // Who writes is a business choice the plan froze, so the entity cannot solve it. A catalog that no
      // internal actor keeps lacks a grant; an arrival that is missing is the integration; else an act is.
      const entityId = entityOfIssue(sources, path);
      const writer = writerOf(sources, entityId);
      if (writer === 'crud') return ['access'];
      if (writer === 'inbound') return ['integration'];
      return citingJourneys(sources, entityId);
    }
    case 'I12':
      return [fileRefOfIssue(sources, path)].filter(Boolean);
    default:
      return [];
  }
}

/** The part of the file an oracle path points at, as a ref of the reading names it. */
function fileRefOfIssue(sources: Ns5OracleSources, path: string): string {
  const journey = /^journeys(?:\/index)?\.([A-Za-z0-9]+)(?:\.steps\[(\d+)\])?/.exec(path);
  if (journey) {
    const step = journey[2] === undefined ? undefined
      : sources.journeys.find(item => item.journeyId === journey[1])?.business.steps[Number(journey[2])];
    return step ? `journeys.${journey[1]}.${step.stepId}` : `journeys.${journey[1]}`;
  }
  const process = /^workflows\.processes\[(\d+)\]/.exec(path);
  if (process) {
    const processId = sources.workflows.processes[Number(process[1])]?.processId;
    return processId ? `workflows.${processId}` : 'workflows';
  }
  const grant = /^access\.grants\[(\d+)\]/.exec(path);
  if (grant) {
    const grantId = sources.access.grants[Number(grant[1])]?.grantId;
    return grantId ? `access.${grantId}` : 'access';
  }
  const row = /^integration\.(inbound|outbound)\[(\d+)\]/.exec(path);
  if (row) {
    const id = sources.integration[row[1] === 'inbound' ? 'inbound' : 'outbound'][Number(row[2])]?.id;
    return id ? `integration.${id}` : 'integration';
  }
  const entity = /^ontology\.([A-Za-z0-9]+)/.exec(path);
  if (entity) return `ontology.${entity[1]}`;
  return ['workflows', 'access', 'integration'].find(space => path.startsWith(`${space}.`)) || '';
}

/** The entity a journey, a process stage or a trigger named by an oracle path is about; '' when none. */
function entityOfIssue(sources: Ns5OracleSources, path: string): string {
  const step = /^journeys\.([^.]+)\.steps\[(\d+)\]/.exec(path);
  const task = /^workflows\.processes\[(\d+)\]\.(?:tasks\[(\d+)\]|trigger)/.exec(path);
  let ref = /^(?:ontology|entities)\.([A-Za-z0-9]+)/.exec(path)?.[1] || '';
  if (step) ref = sources.journeys.find(journey => journey.journeyId === step[1])?.business.steps[Number(step[2])]?.entity || '';
  if (task) {
    const process = sources.workflows.processes[Number(task[1])];
    ref = (task[2] === undefined ? process?.trigger.event : process?.tasks[Number(task[2])]?.entityRef) || '';
  }
  const entityId = ref.split('.')[0];
  return sources.entities.some(entity => entity.entityId === entityId) ? entityId : '';
}

/**
 * The gates that exist, over the L4 as it is: the entity gate and what I1 and I2 of the oracle say of
 * an entity (a transition a journey cites and the entity does not have), the two checks of access60, and
 * the rules I4 of the oracle does not find in the catalog.
 */
async function checkDependents(context: mls.msg.ExecutionContext, moduleName: string): Promise<Ns5ReviewDependents> {
  const sources = await readNs5OracleSources(moduleName);
  const entities = await checkNs5OntologyEntityFiles(context, moduleName);
  const errors = runNs5Oracle(sources).errors;
  for (const issue of errors) {
    if (issue.checkId !== 'I1' && issue.checkId !== 'I2') continue;
    const entityId = entityOfIssue(sources, issue.path);
    if (entityId) (entities[entityId] ||= []).push(oracleLine(issue));
  }
  const relationships = ns5OntologyEdges(sources.ontologyIndex);
  const gate = validateNs5Access(sources.access.grants, {
    moduleName,
    actors: sources.access.actors,
    entities: sources.entities,
    relationships,
    journeys: sources.journeys,
  });
  return {
    entities,
    access: [
      ...(gate.ok ? [] : gate.issues.filter(issue => issue.severity === 'error').map(issue => formatNs5AccessGate([issue]))),
      ...checkJourneyEntityGrants(sources.journeys, sources.access.grants, relationships, sources.access.actors)
        .map(issue => `${ENTITY_WITHOUT_GRANT} ${issue.path}: ${issue.message}`),
    ],
    rules: missingRules(sources, errors),
  };
}

/** What fails now and did not before the rounds joins this round, for the owners still to run. */
async function joinDependents(
  context: mls.msg.ExecutionContext,
  moduleName: string,
  state: Ns5ReviewRepairState,
): Promise<string> {
  const before = state.kept?.dependents;
  if (!before) return '';
  let now: Ns5ReviewDependents;
  try {
    now = await checkDependents(context, moduleName);
  } catch (error) {
    // The oracle after the rounds still protects the run.
    return ` | dependent checks failed: ${errorMessage(error)}`;
  }
  const taskOf = (owner: Ns5ReviewOwner): Ns5ReviewTask => {
    const waiting = state.tasks.slice(state.current + 1).find(task => task.owner === owner);
    if (waiting) return waiting;
    const task: Ns5ReviewTask = { owner, findings: [], feedback: '', entityFeedback: {} };
    const rank = NS5_REVIEW_OWNERS.indexOf(owner);
    const at = state.tasks.findIndex((item, index) => index > state.current && NS5_REVIEW_OWNERS.indexOf(item.owner) > rank);
    state.tasks.splice(at < 0 ? state.tasks.length : at, 0, task);
    return task;
  };
  const added = (text: string, lines: readonly string[], header = DEPENDENT_HEADER) =>
    [text, text.split('\n').includes(header) ? '' : header, ...lines.filter(line => !text.includes(line))].filter(Boolean).join('\n');
  const joined: string[] = [];
  // After ontology30 its entities are not asked again, so nothing goes back to the owner that just ran.
  const afterEntities = state.tasks[state.current].owner === 'ontology30';
  for (const [entityId, lines] of afterEntities ? [] : Object.entries(now.entities)) {
    const fresh = lines.filter(line => !before.entities[entityId]?.includes(line));
    if (!fresh.length) continue;
    const task = taskOf('ontology30');
    task.entityFeedback[entityId] = added(task.entityFeedback[entityId] || '', fresh);
    joined.push(`ontology30 ${entityId}`);
  }
  const rules = Object.entries(now.rules).filter(([ruleId]) => !before.rules[ruleId]).map(([, line]) => line);
  if (rules.length) {
    const task = taskOf('rules40');
    task.feedback = added(task.feedback, rules, MISSING_RULE_HEADER);
    joined.push('rules40');
  }
  const access = now.access.filter(line => !before.access.includes(line));
  if (access.length) {
    const task = taskOf('access60');
    task.feedback = added(task.feedback, access);
    joined.push('access60');
  }
  return joined.length ? ` | joined the round: ${joined.join(', ')}` : '';
}

/** The owner at `state.current`, or the end of the review when every owner ran. */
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
    return closeNs5Review(context, parentStep, moduleName);
  }
  state.snapshot = await takeSnapshot(await ownerFiles(moduleName, task.owner));
  await writeJson(stateFile(moduleName), state);
  const ref: Ns5ReviewRepairRef = {
    reviewRound: state.round,
    reviewOwner: task.owner,
    ...(task.journeyIds ? { reviewJourneys: task.journeyIds } : {}),
  };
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
  const round = ONTOLOGY_ROUND;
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
    // A column that takes the name `status` is renamed where these cite it (l4_p4_445).
    accessFile(moduleName),
    integrationFile(moduleName),
    draftFile(moduleName, 'access60'),
    draftFile(moduleName, 'integration70'),
    draft,
    draftFile(moduleName, 'ontology30-plan'),
    ...entityIds.map(entityId => entityDraftFile(moduleName, entityId)),
  ];
}

async function takeSnapshot(files: readonly Ns5FileInfo[]): Promise<Ns5ReviewRepairState['snapshot']> {
  const snapshot: Ns5ReviewRepairState['snapshot'] = [];
  for (const info of files) {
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
  const { reviewRound, reviewOwner, reviewJourneys } = parseRecord(prompt);
  const owner = NS5_REVIEW_OWNERS.find(item => item === reviewOwner);
  if (!owner || typeof reviewRound !== 'number') return undefined;
  return {
    reviewRound,
    reviewOwner: owner,
    ...(Array.isArray(reviewJourneys) ? { reviewJourneys: reviewJourneys.filter((id): id is string => typeof id === 'string') } : {}),
  };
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
    const message = errorMessage(error);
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
    await ns5LogAdd(moduleName, 'review', [undone(moduleName, task.owner, reason)]);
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
  const joined = ['journeys20', 'workflows50', 'ontology30'].includes(task.owner) ? await joinDependents(context, moduleName, state) : '';
  state.current += 1;
  return [
    ...await scheduleNext(context, findMutableParent(context, parentStep), step, moduleName, state),
    ...intents.map(intent => joined && own.includes(intent as mls.msg.AgentIntentUpdateStatus)
      ? { ...intent, traceMsg: `${(intent as mls.msg.AgentIntentUpdateStatus).traceMsg || ''}${joined}` }
      : intent),
  ];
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

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function parseRecord(value: unknown): Record<string, unknown> {
  let parsed = value;
  if (typeof value === 'string') {
    try { parsed = JSON.parse(value); } catch { return {}; }
  }
  return !!parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
}
