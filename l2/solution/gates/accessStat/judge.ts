/// <mls fileReference="_102035_/l2/solution/gates/accessStat/judge.ts" enhancement="_blank"/>

import {
  isNs5OntologyV3Entity,
  type Ns5OntologyEntityViewItem,
} from '/_102035_/l2/solution/ontologyView.js';
import type {
  Ns5AccessGrant,
  Ns5JourneyArtifact,
  Ns5OntologyEntityV3,
  Ns5OntologyFieldsV3,
} from '/_102035_/l2/solution/types.js';
import type { Ns5AccessStatItem } from '/_102035_/l2/solution/gates/accessStat/contracts.js';

const TITLE_RULE = 'what the actor sees, in a few words';
const DESCRIPTION_RULE = 'the access the grant gives (totals and counts of <entity> for <what the step shows>), without mentioning coverage or what is missing';

/** Strict object schema. `oneOf`, `allOf` and `not` are refused by the provider strict converter. */
export const NS5_ACCESS_STAT_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['items'],
  properties: {
    items: {
      type: 'array',
      maxItems: 20,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['actorRef', 'entityRef', 'stepRef', 'title', 'description'],
        properties: {
          actorRef: { type: 'string', minLength: 1 },
          entityRef: { type: 'string', minLength: 1 },
          stepRef: { type: 'string', minLength: 1 },
          title: { type: 'string', minLength: 1, description: `The title: ${TITLE_RULE}.` },
          description: { type: 'string', minLength: 1, description: `The description: ${DESCRIPTION_RULE}.` },
        },
      },
    },
  },
};

export function buildNs5AccessStatTool(
  createTool: (name: string, description: string, artifactSchema: Record<string, unknown>) => mls.msg.LLMTool,
): mls.msg.LLMTool {
  return createTool(
    'submitNs5AccessStat',
    'Submit each statistic an actor sees of an entity that no grant of that actor covers.',
    NS5_ACCESS_STAT_SCHEMA,
  );
}

/** The markers are the same three the access60 prompt carries, so the judge call uses the same model alias and strict tool. */
export const NS5_ACCESS_STAT_SYSTEM_PROMPT = [
  '<!-- modelType: reasoning -->',
  '<!-- reasoningEffort: high -->',
  '<!-- x-tool-strict: true -->',
  'Does the journey of this actor show a total, a count or a statistic of an entity that no grant of this actor covers?',
  'An empty items list is the normal answer.',
  'stepRef is journeyId.stepId of the step of this actor that shows the statistic.',
  'entityRef is the entity whose statistic appears and that this actor does not cover.',
  'Write title and description in the userLanguage.',
  `title = ${TITLE_RULE}; description = ${DESCRIPTION_RULE}.`,
  'Do not choose a scope or a disclosure mode, and do not judge write permission.',
  'Use only the journeys and the capabilities as evidence. Invent nothing.',
  'The source of a total or of a derived value is also read by the actor: when a step shows a total, a count or a derived value computed from records of another entity, that entity is one this actor reads.',
].join('\n');

export interface Ns5AccessStatHumanInput {
  userLanguage: string;
  actors: ReadonlyArray<{ actorId: string; title: string; description: string }>;
  grants: readonly Ns5AccessGrant[];
  journeys: readonly Ns5JourneyArtifact[];
  entities: readonly Ns5OntologyEntityViewItem[];
}

export function buildNs5AccessStatHumanPrompt(input: Ns5AccessStatHumanInput): string {
  return [
    '## userLanguage',
    input.userLanguage,
    '',
    '## Actors',
    formatActors(input.actors, input.grants),
    '',
    '## Journeys of each actor',
    formatJourneys(input.actors, input.journeys),
    '',
    '## Entities',
    formatEntities(input.entities),
  ].join('\n');
}

export function parseNs5AccessStatPayload(value: unknown): Ns5AccessStatItem[] {
  if (!value || typeof value !== 'object') return [];
  const items = (value as { items?: unknown }).items;
  if (!Array.isArray(items)) return [];
  const parsed: Ns5AccessStatItem[] = [];
  for (const raw of items) {
    const item = readItem(raw);
    if (item) parsed.push(item);
  }
  return parsed;
}

function readItem(raw: unknown): Ns5AccessStatItem | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const row = raw as Record<string, unknown>;
  const actorRef = text(row.actorRef);
  const entityRef = text(row.entityRef);
  const stepRef = text(row.stepRef);
  const title = text(row.title);
  const description = text(row.description);
  if (!actorRef || !entityRef || !stepRef || !title || !description) return undefined;
  return { actorRef, entityRef, stepRef, title, description };
}

function text(value: unknown): string {
  return typeof value === 'string' && value.length > 0 ? value : '';
}

function formatActors(
  actors: Ns5AccessStatHumanInput['actors'],
  grants: readonly Ns5AccessGrant[],
): string {
  if (!actors.length) return '(none)';
  return actors.map(actor => {
    const covered = grants
      .filter(grant => grant.actorRef === actor.actorId)
      .flatMap(grant => grant.entityRefs.map(entityRef => `- ${entityRef}: ${grant.dataScope.mode}`));
    return [
      `- ${actor.actorId}: ${actor.title} — ${actor.description}`,
      'Covered entities:',
      ...(covered.length ? covered : ['- (none)']),
    ].join('\n');
  }).join('\n');
}

function formatJourneys(
  actors: Ns5AccessStatHumanInput['actors'],
  journeys: readonly Ns5JourneyArtifact[],
): string {
  if (!journeys.length) return '(none)';
  const seen = new Set<string>();
  const order = [
    ...actors.map(actor => actor.actorId),
    ...journeys.map(journey => journey.business.actorRef),
  ].filter(actorRef => {
    if (seen.has(actorRef)) return false;
    seen.add(actorRef);
    return true;
  });
  const blocks = order.map(actorRef => {
    const own = journeys.filter(journey => journey.business.actorRef === actorRef);
    if (!own.length) return '';
    return own.map(formatJourney).join('\n\n');
  }).filter(Boolean);
  return blocks.join('\n\n') || '(none)';
}

function formatJourney(journey: Ns5JourneyArtifact): string {
  const evidence = journey.business.outcome?.evidence ?? [];
  return [
    `### ${journey.journeyId} (${journey.business.actorRef})`,
    journey.business.title,
    journey.business.goal,
    ...journey.business.steps.map(step => `- ${step.stepId} ${step.kind} ${step.entity}: ${step.description}`),
    ...(evidence.length ? ['Evidence:', ...evidence.map(line => `- ${line}`)] : []),
  ].join('\n');
}

function formatEntities(entities: readonly Ns5OntologyEntityViewItem[]): string {
  if (!entities.length) return '(none)';
  return entities.map(view => {
    const source = isNs5OntologyV3Entity(view.source) ? view.source : undefined;
    const derived = source ? derivedLines(source) : [];
    const capabilities = source ? capabilityLines(source) : [];
    return [
      `### ${view.entityId}`,
      view.description,
      'Derived:',
      ...(derived.length ? derived : ['- (none)']),
      'Capabilities:',
      ...(capabilities.length ? capabilities : ['- (none)']),
    ].join('\n');
  }).join('\n\n');
}

function derivedLines(entity: Ns5OntologyEntityV3): string[] {
  const lines: string[] = [];
  const walk = (fields: Ns5OntologyFieldsV3 | undefined, parent: string): void => {
    for (const [id, field] of Object.entries(fields ?? {})) {
      const path = parent ? `${parent}.${id}` : id;
      if (field.derived) lines.push(`- ${path}: ${field.description ?? ''}`);
      if (field.fields) walk(field.fields, path);
    }
  };
  walk(entity.record.fields, '');
  return lines;
}

function capabilityLines(entity: Ns5OntologyEntityV3): string[] {
  return Object.entries(entity.capabilities).flatMap(([name, phrase]) =>
    typeof phrase === 'string' ? [`- ${name}: ${phrase}`] : [],
  );
}
