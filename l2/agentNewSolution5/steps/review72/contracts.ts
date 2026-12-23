/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/review72/contracts.ts" enhancement="_blank"/>

import { ns5OntologyEntityView } from '/_102035_/l2/solution/ontologyView.js';
import type {
  Ns5AccessArtifact,
  Ns5IntegrationArtifact,
  Ns5JourneyArtifact,
  Ns5ModuleAssumption,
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
  assumptions: Ns5ModuleAssumption[];
  findings: Ns5ReviewFinding[];
}

/** `pipeline/review72-draft.json`: the answer as it came, and what was taken from it (empty when it was rejected). */
export interface Ns5ReviewDraft extends Ns5ReviewReading {
  response: Record<string, unknown>;
}

/** `stays` of a finding when no place of the design is right as it is. */
export const NS5_REVIEW_STAYS_REQUEST = 'request';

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

/** `segments` walks `node`: keys of objects (a key may itself hold dots) and ids of list items. */
function walks(node: unknown, segments: readonly string[]): boolean {
  if (!segments.length) return true;
  if (Array.isArray(node)) {
    return node.some(item => {
      if (typeof item === 'string') return item === segments.join('.');
      return isRecord(item) && ITEM_ID_KEYS.some(key => item[key] === segments[0]) && walks(item, segments.slice(1));
    });
  }
  if (!isRecord(node)) return false;
  return segments.some((_, index) => {
    const key = segments.slice(0, index + 1).join('.');
    return Object.prototype.hasOwnProperty.call(node, key) && walks(node[key], segments.slice(index + 1));
  });
}

/** Why `ref` names nothing in the design; empty when it does. */
export function ns5ReviewRefIssue(sources: Ns5ReviewSources, ref: string): string {
  const dot = ref.indexOf('.');
  const space = dot < 0 ? ref : ref.slice(0, dot);
  const rest = dot < 0 ? '' : ref.slice(dot + 1);
  if (!rest) return 'a ref is a heading of the input, such as `rules.<id>`';
  if (space === 'journeys') {
    const [journeyId, ...tail] = rest.split('.');
    const journey = sources.journeys.find(item => item.journeyId === journeyId);
    if (!journey) return `there is no journey ${journeyId}`;
    const stepId = tail.join('.');
    return !stepId || journey.business.steps.some(step => step.stepId === stepId)
      ? '' : `journey ${journeyId} has no step ${stepId}`;
  }
  if (space === 'ontology') {
    const [entityId, ...path] = rest.split('.');
    const entity = sources.entities.find(item => item.entityId === entityId);
    if (!entity) return `there is no entity ${entityId}`;
    return !path.length || ns5OntologyEntityView(entity).fieldRefs.includes(rest) || walks(entity, path)
      ? '' : `entity ${entityId} has no ${path.join('.')}`;
  }
  if (space === 'rules') return sources.rules.some(rule => rule.ruleId === rest) ? '' : `there is no rule ${rest}`;
  if (space === 'workflows') return sources.processes.some(process => process.processId === rest) ? '' : `there is no process ${rest}`;
  if (space === 'access') return sources.access.grants.some(grant => grant.grantId === rest) ? '' : `there is no grant ${rest}`;
  if (space === 'integration') return integrationParts(sources.integration).some(part => part.id === rest) ? '' : `there is no integration row ${rest}`;
  return 'a ref starts with journeys, ontology, rules, workflows, access or integration';
}

/** The answer read against the design. With any issue, nothing of it is taken. */
export function checkNs5Review(
  sources: Ns5ReviewSources,
  payload: Record<string, unknown>,
): Ns5ReviewReading & { issues: string[] } {
  const issues: string[] = [];
  const list = (key: 'assumptions' | 'findings'): unknown[] => {
    const value = payload[key];
    if (Array.isArray(value)) return value;
    issues.push(`${key} must be a list`);
    return [];
  };
  const textOf = (item: Record<string, unknown>, key: string, path: string): string => {
    const value = item[key];
    const trimmed = typeof value === 'string' ? value.trim() : '';
    if (!trimmed) issues.push(`${path}.${key} must be a non-empty text`);
    return trimmed;
  };
  const refsOf = (item: Record<string, unknown>, path: string): string[] => {
    const value = item.refs;
    if (!Array.isArray(value) || !value.length) {
      issues.push(`${path}.refs must have at least one place of the design`);
      return [];
    }
    return value.map((entry, index) => {
      const ref = typeof entry === 'string' ? entry.trim() : '';
      const reason = ns5ReviewRefIssue(sources, ref);
      if (reason) issues.push(`${path}.refs[${index}] "${ref}": ${reason}`);
      return ref;
    });
  };

  const assumptions = list('assumptions').map((item, index): Ns5ModuleAssumption => {
    const path = `assumptions[${index}]`;
    const row = isRecord(item) ? item : {};
    const origin = row.origin === 'research' ? 'research' : 'design';
    if (row.origin !== origin) issues.push(`${path}.origin must be research or design`);
    return { id: `a${index + 1}`, text: textOf(row, 'text', path), origin, refs: refsOf(row, path) };
  });
  const findings = list('findings').map((item, index): Ns5ReviewFinding => {
    const path = `findings[${index}]`;
    const row = isRecord(item) ? item : {};
    const kind = row.kind === 'gap' ? 'gap' : 'contradiction';
    if (row.kind !== kind) issues.push(`${path}.kind must be contradiction or gap`);
    const finding: Ns5ReviewFinding = {
      kind,
      text: textOf(row, 'text', path),
      refs: refsOf(row, path),
      stays: textOf(row, 'stays', path),
      change: textOf(row, 'change', path),
    };
    if (finding.stays && finding.stays !== NS5_REVIEW_STAYS_REQUEST) {
      if (kind === 'gap') issues.push(`${path}.stays of a gap is ${NS5_REVIEW_STAYS_REQUEST}`);
      else if (!finding.refs.includes(finding.stays)) issues.push(`${path}.stays "${finding.stays}" must be one of its refs, or ${NS5_REVIEW_STAYS_REQUEST}`);
    }
    return finding;
  });
  return issues.length ? { assumptions: [], findings: [], issues } : { assumptions, findings, issues };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
