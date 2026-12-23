/// <mls fileReference="_102035_/l2/solution/reviewReading.ts" enhancement="_blank"/>

// The reading of a whole L4 against the request: its model calls, their inputs and the checks of their answers.
// `agentNewSolution5` runs it over a new module and `agentNewReleasePrompt` over an edited one. The prompts
// and the schemas are the files of NS5, read as data.

import { ns5LaterRequestsBlock } from '/_102035_/l2/solution/laterRequests.js';
import { createStrictArtifactTool } from '/_102035_/l2/solution/lib.js';
import { readAgentJson, readAgentText } from '/_102035_/l2/solution/fs.js';
import { ns5OntologyEntityView } from '/_102035_/l2/solution/ontologyView.js';
import type {
  Ns5AccessArtifact,
  Ns5IntegrationArtifact,
  Ns5JourneyArtifact,
  Ns5ModuleAssumption,
  Ns5ModuleLaterRequest,
  Ns5OntologyAnyEntity,
  Ns5PipelineNormalization,
  Ns5ReviewFinding,
  Ns5Rule,
  Ns5WorkflowProcess,
} from '/_102035_/l2/solution/types.js';

/** The request, the research and the whole L4 as written by the approved steps. */
export interface Ns5ReviewSources {
  moduleName: string;
  request: string;
  /** The requests accepted after it; absent on a module that never received one. */
  laterRequests?: Ns5ModuleLaterRequest[];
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

export interface Ns5AssumptionsReading {
  assumptions: Ns5ModuleAssumption[];
  /** The items sent back that the design still does not solve. */
  stillOpen: Ns5ReviewFinding[];
  normalizations: Ns5PipelineNormalization[];
}

/** What a model call is made of. */
export interface Ns5ReviewCallFiles {
  systemPrompt: string;
  schema: Record<string, unknown>;
}

/** The prompt and the schema of the findings call (review72), as their files have them. */
export async function readNs5ReviewCall(): Promise<Ns5ReviewCallFiles> {
  const [systemPrompt, schema] = await Promise.all([
    readAgentText('steps/review72', 'prompt', '.md'),
    readAgentJson<Record<string, unknown>>('schemas', 'review.schema', '.json'),
  ]);
  return { systemPrompt, schema };
}

export function buildNs5ReviewTool(schema: Record<string, unknown>): mls.msg.LLMTool {
  return createStrictArtifactTool('submitNs5Review', 'Submit what the design contradicts and leaves without a way to be done.', schema);
}

/** The prompt and the schema of the assumptions call (assumptions74), as their files have them. */
export async function readNs5AssumptionsCall(): Promise<Ns5ReviewCallFiles> {
  const [systemPrompt, schema] = await Promise.all([
    readAgentText('steps/assumptions74', 'prompt', '.md'),
    readAgentJson<Record<string, unknown>>('schemas', 'assumptions.schema', '.json'),
  ]);
  return { systemPrompt, schema };
}

export function buildNs5AssumptionsTool(schema: Record<string, unknown>): mls.msg.LLMTool {
  return createStrictArtifactTool('submitNs5Assumptions', 'Submit what the design assumes and which items sent back are still open.', schema);
}

/** A finding with a place to change and what it has to say goes back to be repaired; the others are only warnings. */
export function isNs5ReviewSent(finding: Ns5ReviewFinding): boolean {
  return finding.changeIn.length > 0 && !!finding.change;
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
  const later = ns5LaterRequestsBlock(sources.laterRequests);
  return [
    '## Source request',
    sources.request,
    ...(later ? ['', later] : []),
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

/** The input of the findings call, read again from the repaired design, and the items that were sent back, numbered from 1. */
export function buildNs5AssumptionsInput(sources: Ns5ReviewSources, sent: readonly Ns5ReviewFinding[]): string {
  return [
    buildNs5ReviewInput(sources),
    '',
    '## Items that were sent back',
    ...(sent.length ? sent.map((item, index) => `${index + 1}. ${item.text} | ${item.change}`) : ['(none)']),
  ].join('\n');
}

/** The places of a finding that do not change, each with its content: what the repair reads as what stays. */
export function ns5ReviewStaying(sources: Ns5ReviewSources, finding: Ns5ReviewFinding): string[] {
  return finding.refs.filter(ref => !finding.changeIn.includes(ref)).map(ref => {
    const target = resolveNs5ReviewRef(sources, ref);
    return `${ref} = ${'node' in target ? JSON.stringify(target.node) : '(gone)'}`;
  });
}

/** The keys an item of a list in an entity file is named by. */
const ITEM_ID_KEYS = ['id', 'fieldId', 'transitionId', 'relationshipId', 'state'] as const;

/**
 * What `segments` names inside `node`: keys of objects (a key may itself hold dots) and ids of list items.
 * `at` is the path as the file has it: a field of a group may be named without the `fields` between the two.
 */
function walk(node: unknown, segments: readonly string[]): { node: unknown; at: string[] } | undefined {
  if (!segments.length) return { node, at: [] };
  if (Array.isArray(node)) {
    for (const item of node) {
      if (typeof item === 'string') {
        if (item === segments.join('.')) return { node: item, at: [...segments] };
        continue;
      }
      const found = isRecord(item) && ITEM_ID_KEYS.some(key => item[key] === segments[0]) ? walk(item, segments.slice(1)) : undefined;
      if (found) return { node: found.node, at: [segments[0], ...found.at] };
    }
    return undefined;
  }
  if (!isRecord(node)) return undefined;
  for (let end = 1; end <= segments.length; end += 1) {
    const key = segments.slice(0, end).join('.');
    const found = Object.prototype.hasOwnProperty.call(node, key) ? walk(node[key], segments.slice(end)) : undefined;
    if (found) return { node: found.node, at: [key, ...found.at] };
  }
  const inGroup = isRecord(node.fields) ? walk(node.fields, segments) : undefined;
  return inGroup ? { node: inGroup.node, at: ['fields', ...inGroup.at] } : undefined;
}

/** The place a ref names, with the ref as the file writes it, or why it names none. */
export type Ns5ReviewRefTarget = { issue: ''; node: unknown; ref: string } | { issue: string };

export function resolveNs5ReviewRef(sources: Ns5ReviewSources, ref: string): Ns5ReviewRefTarget {
  const dot = ref.indexOf('.');
  const space = dot < 0 ? ref : ref.slice(0, dot);
  const rest = dot < 0 ? '' : ref.slice(dot + 1);
  if (!rest) return { issue: 'a ref is a heading of the input, such as `rules.<id>`' };
  const found = (node: unknown, written = ref): Ns5ReviewRefTarget => ({ issue: '', node, ref: written });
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
    if (walked) return found(walked.node, [space, entityId, ...walked.at].join('.'));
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

/**
 * The refs that name a place of the design, written as the file writes them. One that does not is dropped and
 * recorded: it never sends the call back.
 */
export function keepNs5ReviewRefs(
  sources: Ns5ReviewSources,
  value: unknown,
  path: string,
  normalizations: Ns5PipelineNormalization[],
): string[] {
  const kept: string[] = [];
  for (const entry of Array.isArray(value) ? value : []) {
    const ref = typeof entry === 'string' ? entry.trim() : '';
    const target = resolveNs5ReviewRef(sources, ref);
    if (!('node' in target)) {
      normalizations.push({ kind: 'dropReviewRef', detail: `${path} "${ref}" dropped: ${target.issue}` });
      continue;
    }
    if (target.ref !== ref) normalizations.push({ kind: 'reviewRefPath', detail: `${path} "${ref}" written as "${target.ref}".` });
    if (!kept.includes(target.ref)) kept.push(target.ref);
  }
  return kept;
}

/**
 * The answer read against the design. Only an answer with no list at all has an issue.
 * `added` reads what a caller put in the schema of a finding beyond the fields of NS5.
 */
export function checkNs5Review<Added extends object = object>(
  sources: Ns5ReviewSources,
  payload: Record<string, unknown>,
  added?: (row: Record<string, unknown>) => Added,
): { findings: (Ns5ReviewFinding & Added)[]; normalizations: Ns5PipelineNormalization[]; issues: string[] } {
  const findings: (Ns5ReviewFinding & Added)[] = [];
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
    findings.push({ ...finding, ...(added ? added(row) : {} as Added) });
  });
  return { findings, normalizations, issues: [] };
}

/** Only an answer with no list at all has an issue: what names nothing is dropped and recorded. */
export function checkNs5Assumptions(
  sources: Ns5ReviewSources,
  sent: readonly Ns5ReviewFinding[],
  payload: Record<string, unknown>,
): Ns5AssumptionsReading & { issues: string[] } {
  const assumptions: Ns5ModuleAssumption[] = [];
  const stillOpen: Ns5ReviewFinding[] = [];
  const normalizations: Ns5PipelineNormalization[] = [];
  if (!Array.isArray(payload.assumptions)) return { assumptions, stillOpen, normalizations, issues: ['assumptions must be a list'] };
  payload.assumptions.forEach((item: unknown, index) => {
    const path = `assumptions[${index}]`;
    const row = isRecord(item) ? item : {};
    const description = typeof row.text === 'string' ? row.text.trim() : '';
    if (!description) {
      normalizations.push({ kind: 'dropReviewItem', detail: `${path} dropped: it has no text.` });
      return;
    }
    const origin = row.origin === 'research' ? 'research' : 'design';
    if (row.origin !== origin) normalizations.push({ kind: 'assumptionOrigin', detail: `${path}.origin read as ${origin}.` });
    const refs = keepNs5ReviewRefs(sources, row.refs, `${path}.refs`, normalizations);
    assumptions.push({ id: `a${assumptions.length + 1}`, text: description, origin, refs });
  });
  for (const value of Array.isArray(payload.stillOpen) ? payload.stillOpen : []) {
    const finding = typeof value === 'number' ? sent[value - 1] : undefined;
    if (!finding) normalizations.push({ kind: 'dropStillOpen', detail: `stillOpen ${String(value)} is not an item that was sent back.` });
    else if (!stillOpen.includes(finding)) stillOpen.push(finding);
  }
  return { assumptions, stillOpen, normalizations, issues: [] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
