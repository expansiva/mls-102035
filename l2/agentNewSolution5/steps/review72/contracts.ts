/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/review72/contracts.ts" enhancement="_blank"/>

import { ns5OntologyEntityView } from '/_102035_/l2/solution/ontologyView.js';
import type {
  Ns5AccessArtifact,
  Ns5IntegrationArtifact,
  Ns5JourneyArtifact,
  Ns5PipelineNormalization,
  Ns5OntologyAnyEntity,
  Ns5ReviewFinding,
  Ns5Rule,
  Ns5WorkflowProcess,
} from '/_102035_/l2/solution/types.js';

/** The request, the research and the whole L4 as written by the approved steps. */
export interface Ns5ReviewSources {
  moduleName: string;
  request: string;
  /** The block of operation15 the request steps receive; empty when it was skipped. */
  operationBlock: string;
  userLanguage: string;
  journeys: Ns5JourneyArtifact[];
  entities: Ns5OntologyAnyEntity[];
  rules: Ns5Rule[];
  processes: Ns5WorkflowProcess[];
  access: Ns5AccessArtifact;
  integration: Ns5IntegrationArtifact;
}

export interface Ns5ReviewReading {
  findings: Ns5ReviewFinding[];
  /** What the code dropped or fixed in the answer; no item of an answer sends the call back. */
  normalizations: Ns5PipelineNormalization[];
}

/** `pipeline/review72-draft.json`: the answer as it came, and what was taken from it. */
export interface Ns5ReviewDraft extends Ns5ReviewReading {
  response: Record<string, unknown>;
}

/** The steps a finding goes back to, in the order of NS5. The first segment of a ref names the step. */
export const NS5_REVIEW_OWNERS = ['journeys20', 'workflows50', 'ontology30', 'rules40', 'access60', 'integration70'] as const;
export type Ns5ReviewOwner = typeof NS5_REVIEW_OWNERS[number];

const OWNER_OF_SPACE: Readonly<Record<string, Ns5ReviewOwner>> = {
  journeys: 'journeys20',
  workflows: 'workflows50',
  ontology: 'ontology30',
  rules: 'rules40',
  access: 'access60',
  integration: 'integration70',
};

/** One owner of a repair round and the findings it has places to change for. */
export interface Ns5ReviewTask {
  owner: Ns5ReviewOwner;
  findings: Ns5ReviewFinding[];
  /** `gateFeedback` of the owner; on ontology30 each entity reads its own. */
  feedback: string;
  /** ontology30 only: the entities to write again. */
  entityFeedback: Record<string, string>;
  /** journeys20 only: the journeys to write again; the code keeps the others. */
  journeyIds?: string[];
}

const FEEDBACK_HEADER = 'A review of the finished design found the items below. Change only what each item asks; keep everything else as it is.';

/** A finding with a place to change and what it has to say goes back to a step; the others are only warnings. */
export function isNs5ReviewSent(finding: Ns5ReviewFinding): boolean {
  return finding.changeIn.length > 0 && !!finding.change;
}

function feedbackItem(sources: Ns5ReviewSources, finding: Ns5ReviewFinding, targets: readonly string[]): string {
  const staying = finding.refs.filter(ref => !finding.changeIn.includes(ref)).map(ref => {
    const target = resolveNs5ReviewRef(sources, ref);
    return `${ref} = ${'node' in target ? JSON.stringify(target.node) : '(gone)'}`;
  });
  return [
    `- ${finding.text}`,
    ...(staying.length ? staying.map(line => `  Stays: ${line}`) : ['  Stays: the client request']),
    `  Change (${targets.join(', ')}): ${finding.change}`,
  ].join('\n');
}

/** journeys20 writes only the journeys a finding changes: the answer is partial, and the code keeps the rest. */
function journeysScope(sources: Ns5ReviewSources, journeyIds: readonly string[]): string {
  const kept = sources.journeys.map(journey => journey.journeyId).filter(id => !journeyIds.includes(id));
  return [
    `This repair is partial: answer with only these journeys, each one whole: ${journeyIds.join(', ')}.`,
    'When an item asks for something that no journey has, write a new one.',
    ...(kept.length ? [`Every other journey is kept as it is; do not send it: ${kept.join(', ')}.`] : []),
  ].join(' ');
}

/** Each finding goes to the owners of `changeIn`; its other refs go along as what stays. */
export function planNs5ReviewTasks(sources: Ns5ReviewSources, findings: readonly Ns5ReviewFinding[]): Ns5ReviewTask[] {
  const tasks = new Map<Ns5ReviewOwner, { findings: Ns5ReviewFinding[]; items: string[]; entities: Map<string, string[]>; journeys: Set<string> }>();
  for (const finding of findings.filter(isNs5ReviewSent)) {
    for (const owner of NS5_REVIEW_OWNERS) {
      const mine = finding.changeIn.filter(ref => OWNER_OF_SPACE[ref.split('.')[0]] === owner);
      if (!mine.length) continue;
      const task = tasks.get(owner) || { findings: [], items: [], entities: new Map<string, string[]>(), journeys: new Set<string>() };
      tasks.set(owner, task);
      task.findings.push(finding);
      if (owner === 'journeys20') for (const ref of mine) task.journeys.add(ref.split('.')[1]);
      if (owner !== 'ontology30') {
        task.items.push(feedbackItem(sources, finding, mine));
        continue;
      }
      for (const entityId of new Set(mine.map(ref => ref.split('.')[1]))) {
        const own = mine.filter(ref => ref.split('.')[1] === entityId);
        task.entities.set(entityId, [...(task.entities.get(entityId) || []), feedbackItem(sources, finding, own)]);
      }
    }
  }
  const text = (items: readonly string[]) => [FEEDBACK_HEADER, ...items].join('\n');
  return NS5_REVIEW_OWNERS.filter(owner => tasks.has(owner)).map(owner => {
    const task = tasks.get(owner)!;
    const journeyIds = [...task.journeys];
    return {
      owner,
      findings: task.findings,
      feedback: task.items.length
        ? text(journeyIds.length ? [journeysScope(sources, journeyIds), ...task.items] : task.items)
        : '',
      entityFeedback: Object.fromEntries([...task.entities].map(([entityId, items]) => [entityId, text(items)])),
      ...(journeyIds.length ? { journeyIds } : {}),
    };
  });
}

interface ReviewPart {
  id: string;
  value: unknown;
}

/** The rows of the integration that have an identity, by the id `integration.<id>` names. */
function integrationParts(integration: Ns5IntegrationArtifact): ReviewPart[] {
  return [
    ...integration.inbound.map(item => ({ id: item.id, value: item })),
    ...integration.outbound.map(item => ({ id: item.id, value: item })),
    ...integration.plugins.map(item => ({ id: item.pluginId, value: item })),
    ...(integration.connections || []).map(item => ({ id: `${item.connectionId}.${item.operationId}`, value: item })),
    ...(integration.externalSystems || []).map(item => ({ id: item.id, value: item })),
  ];
}

/** Each block is headed by the ref that names it, so the answer cites what it read. */
export function buildNs5ReviewInput(sources: Ns5ReviewSources): string {
  const block = (ref: string, value: unknown) => `### ${ref}\n${JSON.stringify(value)}`;
  const section = (title: string, blocks: string[]) => ['', `## ${title}`, ...(blocks.length ? blocks : ['(none)'])];
  return [
    '## Source request',
    sources.request,
    ...(sources.operationBlock ? ['', sources.operationBlock] : []),
    '',
    '## userLanguage',
    sources.userLanguage,
    ...section('Journeys', sources.journeys.map(journey => block(`journeys.${journey.journeyId}`, journey.business))),
    ...section('Ontology', sources.entities.map(entity => {
      const { schemaVersion, moduleName, ...body } = entity;
      return block(`ontology.${entity.entityId}`, body);
    })),
    ...section('Rules', sources.rules.map(rule => `### rules.${rule.ruleId}\n${rule.description}`)),
    ...section('Processes', sources.processes.map(process => block(`workflows.${process.processId}`, process))),
    ...section('Access', [
      `actors: ${JSON.stringify(sources.access.actors)}`,
      ...sources.access.grants.map(grant => block(`access.${grant.grantId}`, grant)),
    ]),
    ...section('Integration', integrationParts(sources.integration).map(part => block(`integration.${part.id}`, part.value))),
  ].join('\n');
}

/** The keys an item of a list in an entity file is named by. */
const ITEM_ID_KEYS = ['id', 'fieldId', 'transitionId', 'relationshipId', 'state'] as const;

/** What `segments` names inside `node`: keys of objects (a key may itself hold dots) and ids of list items. */
function walk(node: unknown, segments: readonly string[]): { node: unknown } | undefined {
  if (!segments.length) return { node };
  if (Array.isArray(node)) {
    for (const item of node) {
      if (typeof item === 'string') {
        if (item === segments.join('.')) return { node: item };
        continue;
      }
      const found = isRecord(item) && ITEM_ID_KEYS.some(key => item[key] === segments[0]) ? walk(item, segments.slice(1)) : undefined;
      if (found) return found;
    }
    return undefined;
  }
  if (!isRecord(node)) return undefined;
  for (let end = 1; end <= segments.length; end += 1) {
    const key = segments.slice(0, end).join('.');
    const found = Object.prototype.hasOwnProperty.call(node, key) ? walk(node[key], segments.slice(end)) : undefined;
    if (found) return found;
  }
  return undefined;
}

/** The place a ref names, or why it names none. */
export type Ns5ReviewRefTarget = { issue: ''; node: unknown } | { issue: string };

export function resolveNs5ReviewRef(sources: Ns5ReviewSources, ref: string): Ns5ReviewRefTarget {
  const dot = ref.indexOf('.');
  const space = dot < 0 ? ref : ref.slice(0, dot);
  const rest = dot < 0 ? '' : ref.slice(dot + 1);
  if (!rest) return { issue: 'a ref is a heading of the input, such as `rules.<id>`' };
  const found = (node: unknown): Ns5ReviewRefTarget => ({ issue: '', node });
  if (space === 'journeys') {
    const [journeyId, ...tail] = rest.split('.');
    const journey = sources.journeys.find(item => item.journeyId === journeyId);
    if (!journey) return { issue: `there is no journey ${journeyId}` };
    const stepId = tail.join('.');
    if (!stepId) return found(journey.business);
    const step = journey.business.steps.find(item => item.stepId === stepId);
    return step ? found(step) : { issue: `journey ${journeyId} has no step ${stepId}` };
  }
  if (space === 'ontology') {
    const [entityId, ...path] = rest.split('.');
    const entity = sources.entities.find(item => item.entityId === entityId);
    if (!entity) return { issue: `there is no entity ${entityId}` };
    const walked = walk(entity, path);
    if (walked) return found(walked.node);
    // A field may be named without the `record.fields` above it, as journeys and grants name it.
    return ns5OntologyEntityView(entity).fieldRefs.includes(rest)
      ? found(entity)
      : { issue: `entity ${entityId} has no ${path.join('.')}` };
  }
  if (space === 'rules') {
    const rule = sources.rules.find(item => item.ruleId === rest);
    return rule ? found(rule.description) : { issue: `there is no rule ${rest}` };
  }
  if (space === 'workflows') {
    const process = sources.processes.find(item => item.processId === rest);
    return process ? found(process) : { issue: `there is no process ${rest}` };
  }
  if (space === 'access') {
    const grant = sources.access.grants.find(item => item.grantId === rest);
    return grant ? found(grant) : { issue: `there is no grant ${rest}` };
  }
  if (space === 'integration') {
    const part = integrationParts(sources.integration).find(item => item.id === rest);
    return part ? found(part.value) : { issue: `there is no integration row ${rest}` };
  }
  return { issue: 'a ref starts with journeys, ontology, rules, workflows, access or integration' };
}

/** Why `ref` names nothing in the design; empty when it does. */
export function ns5ReviewRefIssue(sources: Ns5ReviewSources, ref: string): string {
  return resolveNs5ReviewRef(sources, ref).issue;
}

/** The refs that name a place of the design. One that does not is dropped and recorded: it never sends the call back. */
export function keepNs5ReviewRefs(
  sources: Ns5ReviewSources,
  value: unknown,
  path: string,
  normalizations: Ns5PipelineNormalization[],
): string[] {
  const kept: string[] = [];
  for (const entry of Array.isArray(value) ? value : []) {
    const ref = typeof entry === 'string' ? entry.trim() : '';
    const reason = ns5ReviewRefIssue(sources, ref);
    if (reason) normalizations.push({ kind: 'dropReviewRef', detail: `${path} "${ref}" dropped: ${reason}` });
    else if (!kept.includes(ref)) kept.push(ref);
  }
  return kept;
}

/** The answer read against the design. Only an answer with no list at all has an issue. */
export function checkNs5Review(
  sources: Ns5ReviewSources,
  payload: Record<string, unknown>,
): Ns5ReviewReading & { issues: string[] } {
  const findings: Ns5ReviewFinding[] = [];
  const normalizations: Ns5PipelineNormalization[] = [];
  if (!Array.isArray(payload.findings)) return { findings, normalizations, issues: ['findings must be a list'] };
  payload.findings.forEach((item: unknown, index) => {
    const path = `findings[${index}]`;
    const row = isRecord(item) ? item : {};
    const description = typeof row.text === 'string' ? row.text.trim() : '';
    if (!description) {
      normalizations.push({ kind: 'dropReviewItem', detail: `${path} dropped: it has no text.` });
      return;
    }
    const kind = row.kind === 'gap' ? 'gap' : 'contradiction';
    if (row.kind !== kind) normalizations.push({ kind: 'reviewKind', detail: `${path}.kind read as ${kind}.` });
    const refs = keepNs5ReviewRefs(sources, row.refs, `${path}.refs`, normalizations);
    const changeIn = keepNs5ReviewRefs(sources, row.changeIn, `${path}.changeIn`, normalizations);
    for (const ref of changeIn) if (!refs.includes(ref)) refs.push(ref);
    const finding: Ns5ReviewFinding = {
      kind,
      text: description,
      refs,
      changeIn,
      change: typeof row.change === 'string' ? row.change.trim() : '',
    };
    if (!isNs5ReviewSent(finding)) {
      normalizations.push({ kind: 'reviewNotSent', detail: `${path} has no place to change or no change: it is only a warning.` });
    }
    findings.push(finding);
  });
  return { findings, normalizations, issues: [] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
