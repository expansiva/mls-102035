/// <mls fileReference="_102035_/l2/solution/gates/accessStat/judge.test.ts" enhancement="_blank"/>
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  NS5_ACCESS_STAT_SCHEMA,
  NS5_ACCESS_STAT_SYSTEM_PROMPT,
  buildNs5AccessStatHumanPrompt,
  buildNs5AccessStatTool,
  parseNs5AccessStatPayload,
} from '/_102035_/l2/solution/gates/accessStat/judge.js';
import type { Ns5OntologyEntityViewItem } from '/_102035_/l2/solution/ontologyView.js';
import {
  NS5_JOURNEY_SCHEMA_VERSION,
  NS5_ONTOLOGY_SCHEMA_VERSION_V31,
  type Ns5AccessGrant,
  type Ns5JourneyArtifact,
  type Ns5OntologyEntityV3,
} from '/_102035_/l2/solution/types.js';

const FORBIDDEN = new Set(['oneOf', 'allOf', 'not']);

function forbiddenKeys(value: unknown, where: string): string[] {
  if (!value || typeof value !== 'object') return [];
  const found: string[] = [];
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN.has(key)) found.push(`${where}.${key}`);
    found.push(...forbiddenKeys(child, `${where}.${key}`));
  }
  return found;
}

test('the schema uses only keys the strict converter accepts', () => {
  assert.deepEqual(forbiddenKeys(NS5_ACCESS_STAT_SCHEMA, 'schema'), []);
  assert.equal(NS5_ACCESS_STAT_SCHEMA.additionalProperties, false);
  const items = (NS5_ACCESS_STAT_SCHEMA.properties as { items: { maxItems: number } }).items;
  assert.equal(items.maxItems, 20);
});

test('the tool is named submitNs5AccessStat and carries the schema', () => {
  const tool = buildNs5AccessStatTool((name, description, schema) => ({
    name,
    description,
    parameters: schema,
  }) as unknown as mls.msg.LLMTool);
  assert.equal(tool.name, 'submitNs5AccessStat');
  assert.equal(typeof tool.description, 'string');
  assert.equal(tool.description.length > 0, true);
  assert.equal((tool as unknown as { parameters: unknown }).parameters, NS5_ACCESS_STAT_SCHEMA);
});

function grant(): Ns5AccessGrant {
  return {
    grantId: 'actorSeesPanel',
    actorRef: 'actor',
    title: 'See the panel',
    description: 'Sees the panel.',
    entityRefs: ['Panel'],
    dataScope: { mode: 'organization', description: 'The whole organization.' },
    disclosure: { mode: 'fullRecord', description: 'The full record.' },
  };
}

function journey(): Ns5JourneyArtifact {
  return {
    schemaVersion: NS5_JOURNEY_SCHEMA_VERSION,
    journeyId: 'review',
    business: {
      actorRef: 'actor',
      title: 'Review the day',
      goal: 'See how the day went.',
      entry: { mode: 'coldStart' },
      steps: [{
        stepId: 'totals',
        kind: 'inspect',
        entity: 'Panel',
        description: 'Reads the panel.',
      }],
      outcome: { statement: 'The day is reviewed.', evidence: ['The panel shows a total.'] },
    },
  };
}

function entity(): Ns5OntologyEntityViewItem {
  const source = {
    schemaVersion: NS5_ONTOLOGY_SCHEMA_VERSION_V31,
    entityId: 'Panel',
    title: 'Panel',
    description: 'A panel.',
    kind: 'entity',
    class: 'supporting',
    record: {
      fields: {
        total: { type: 'number', derived: true, description: 'The running total.' },
        name: { type: 'string', description: 'The label.' },
      },
    },
    relationships: {},
    capabilities: { 'aggregate.sum': 'Sums the covered rows.' },
    rules: [],
  } as Ns5OntologyEntityV3;
  return { entityId: 'Panel', description: 'A panel.', source } as Ns5OntologyEntityViewItem;
}

test('the human prompt names capabilities, derived fields, grant modes and steps, and is stable', () => {
  const input = {
    userLanguage: 'en',
    actors: [{ actorId: 'actor', title: 'Actor', description: 'Does the work.' }],
    grants: [grant()],
    journeys: [journey()],
    entities: [entity()],
  };
  const prompt = buildNs5AccessStatHumanPrompt(input);
  assert.equal(prompt, buildNs5AccessStatHumanPrompt(input));
  assert.match(prompt, /## userLanguage\nen/);
  assert.match(prompt, /- Panel: organization/);
  assert.match(prompt, /- totals inspect Panel: Reads the panel\./);
  assert.match(prompt, /- total: The running total\./);
  assert.match(prompt, /- aggregate\.sum: Sums the covered rows\./);
  assert.equal(prompt.includes('name: The label'), false);
});

test('parse keeps a well formed item and drops an empty list, a partial item and junk', () => {
  assert.deepEqual(parseNs5AccessStatPayload({ items: [] }), []);
  assert.deepEqual(parseNs5AccessStatPayload({
    items: [{ actorRef: 'actor', entityRef: 'Stat', stepRef: 'review.totals', title: 'Totals', description: 'Sees the total.' }],
  }), [{ actorRef: 'actor', entityRef: 'Stat', stepRef: 'review.totals', title: 'Totals', description: 'Sees the total.' }]);
  assert.deepEqual(parseNs5AccessStatPayload({
    items: [{ actorRef: 'actor', entityRef: 'Stat' }],
  }), []);
  assert.deepEqual(parseNs5AccessStatPayload('junk'), []);
  assert.deepEqual(parseNs5AccessStatPayload(null), []);
});

const MARKERS = [
  '<!-- modelType: reasoning -->',
  '<!-- reasoningEffort: high -->',
  '<!-- x-tool-strict: true -->',
];

test('the judge system prompt starts with the three markers of the access60 prompt, one per line', () => {
  const lines = NS5_ACCESS_STAT_SYSTEM_PROMPT.split('\n');
  assert.deepEqual(lines.slice(0, 3), MARKERS);
  assert.equal(lines.slice(3).some(line => line.startsWith('<!--')), false);
});

test('the access60 prompt carries the same three markers', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const access60 = readFileSync(join(here, '../../../agentNewSolution5/steps/access60/prompt.md'), 'utf8');
  const lines = access60.split('\n').map(line => line.trim());
  for (const marker of MARKERS) assert.equal(lines.includes(marker), true, marker);
});

test('the judge system prompt ends with the sentence that counts the source of a total as read by the actor (l4_p4_271, decision 63)', () => {
  const lines = NS5_ACCESS_STAT_SYSTEM_PROMPT.split('\n');
  assert.equal(
    lines[lines.length - 1],
    'The source of a total or of a derived value is also read by the actor: when a step shows a total, a count or a derived value computed from records of another entity, that entity is one this actor reads.',
  );
});
