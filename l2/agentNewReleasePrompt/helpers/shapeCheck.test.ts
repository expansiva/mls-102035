/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/helpers/shapeCheck.test.ts" enhancement="_blank" />

/**
 * l4_p4_296: the form check names, with the path, every field whose absence, `null` or wrong type makes a gate throw a TypeError,
 * and nothing else. Each table row is one field: a well formed file without it, or with it null, gives exactly the line of the row.
 * The L4 files here are the smallest ones the check accepts; the proof over real modules is in the report of the spec.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { nrpShapeIssues } from '/_102035_/l2/agentNewReleasePrompt/helpers/shapeCheck.js';
import type { NrpArtifactKind } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';
import { NS5_ONTOLOGY_SCHEMA_VERSION_V3 } from '/_102035_/l2/solution/types.js';

type Json = Record<string, unknown>;
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const ACCESS: Json = {
  actors: [{ actorId: 'member' }],
  grants: [{
    grantId: 'seeAll', actorRef: 'member', title: 'T', description: 'D', entityRefs: ['Item'],
    dataScope: { mode: 'organization', description: 'D' },
    disclosure: { mode: 'fieldsOnly', description: 'D', allowedFields: ['Item.name'], deniedFields: ['Item.secret'] },
  }],
};
const WORKFLOWS: Json = {
  journeyDecisions: [{ journeyId: 'j' }],
  processes: [{
    processId: 'p', title: 'T', description: 'D', trigger: { kind: 'event', event: 'Item.close' },
    tasks: [{ taskId: 't', kind: 'mechanical', entityRef: 'Item', effect: 'create', next: [], description: 'D', entityEffects: [{ entityId: 'Item', effects: ['create'] }] }],
    functions: [{ functionId: 'f' }],
  }],
};
const INTEGRATION: Json = {
  inbound: [{ id: 'arrived', kind: 'event', from: 'organization', description: 'D', entityRefs: [], entityEffects: [{ entityId: 'Item', effects: ['create'] }] }],
  outbound: [{ id: 'sent', kind: 'event', to: 'any', event: 'sent', on: 'Item.create', description: 'D', entityRefs: ['Item'] }],
  plugins: [{ pluginId: 'stripe', description: 'D', usedBy: ['j.s'] }],
  connections: [
    { connectionId: 'sys', operationId: 'read', direction: 'call', usedBy: ['j.s'], entityRefs: ['Item'], effect: 'read' },
    { connectionId: 'sys', operationId: 'ping', direction: 'serve', entityEffects: [{ entityId: 'Item', effects: ['update'] }] },
  ],
  externalSystems: [{ id: 'sys', title: 'S', description: 'D', settings: [{ id: 's', title: 'T', description: 'D', secret: false }], operations: [{ operationId: 'read', direction: 'call', description: 'D' }] }],
};
const JOURNEY: Json = {
  journeyId: 'j',
  business: {
    actorRef: 'member', title: 'T', goal: 'G', entry: { mode: 'coldStart' },
    steps: [{ stepId: 's', kind: 'act', entity: 'Item', title: 'T', description: 'D', affects: ['Other'] }],
    outcome: { statement: 'S', evidence: ['E'] },
  },
};
const ENTITY: Json = {
  schemaVersion: NS5_ONTOLOGY_SCHEMA_VERSION_V3, entityId: 'Item', rules: ['ruleA'], lifecycleStates: [{ state: 'open' }],
  record: { fields: { name: { type: 'string' }, details: { type: 'object', fields: { note: { type: 'text' } } } } },
};
const ONTOLOGY_INDEX: Json = { schemaVersion: NS5_ONTOLOGY_SCHEMA_VERSION_V3, entities: [{ entityId: 'Item', kind: 'entity' }], relationships: [{ relationshipId: 'r' }] };
const JOURNEY_INDEX: Json = { journeys: [{ journeyId: 'j', actorRef: 'member', title: 'T' }] };

interface Row {
  kind: NrpArtifactKind;
  id: string;
  file: Json;
  /** Dotted path of the field to take away; a number is a list position. */
  at: string;
  /** The line the missing field gives. */
  line: string;
}

function take(file: Json, at: string, how: 'remove' | 'null'): Json {
  const copy = clone(file);
  const tokens = at.split('.');
  const last = tokens.pop() as string;
  let node: any = copy;
  for (const token of tokens) node = node[token];
  if (how === 'remove') delete node[last];
  else node[last] = null;
  return copy;
}

const ROWS: Row[] = [
  { kind: 'access', id: 'access', file: ACCESS, at: 'actors', line: 'access.actors is required (list)' },
  { kind: 'access', id: 'access', file: ACCESS, at: 'grants.0.title', line: 'access.grants[0].title is required (text)' },
  { kind: 'access', id: 'access', file: ACCESS, at: 'grants.0.description', line: 'access.grants[0].description is required (text)' },
  { kind: 'access', id: 'access', file: ACCESS, at: 'grants.0.entityRefs', line: 'access.grants[0].entityRefs is required (list of entity ids)' },
  { kind: 'access', id: 'access', file: ACCESS, at: 'grants.0.dataScope', line: 'access.grants[0].dataScope is required (object)' },
  { kind: 'access', id: 'access', file: ACCESS, at: 'grants.0.dataScope.description', line: 'access.grants[0].dataScope.description is required (text)' },
  { kind: 'access', id: 'access', file: ACCESS, at: 'grants.0.disclosure', line: 'access.grants[0].disclosure is required (object)' },
  { kind: 'access', id: 'access', file: ACCESS, at: 'grants.0.disclosure.description', line: 'access.grants[0].disclosure.description is required (text)' },
  { kind: 'workflows', id: 'workflows', file: WORKFLOWS, at: 'processes.0.title', line: 'workflows.processes[0].title is required (text)' },
  { kind: 'workflows', id: 'workflows', file: WORKFLOWS, at: 'processes.0.description', line: 'workflows.processes[0].description is required (text)' },
  { kind: 'workflows', id: 'workflows', file: WORKFLOWS, at: 'processes.0.trigger', line: 'workflows.processes[0].trigger is required (object)' },
  { kind: 'workflows', id: 'workflows', file: WORKFLOWS, at: 'processes.0.tasks', line: 'workflows.processes[0].tasks is required (list)' },
  { kind: 'workflows', id: 'workflows', file: WORKFLOWS, at: 'processes.0.tasks.0.next', line: 'workflows.processes[0].tasks[0].next is required (list)' },
  { kind: 'workflows', id: 'workflows', file: WORKFLOWS, at: 'processes.0.tasks.0.description', line: 'workflows.processes[0].tasks[0].description is required (text)' },
  { kind: 'workflows', id: 'workflows', file: WORKFLOWS, at: 'processes.0.tasks.0.entityEffects.0.effects', line: 'workflows.processes[0].tasks[0].entityEffects[0].effects is required (list)' },
  { kind: 'integration', id: 'integration', file: INTEGRATION, at: 'plugins', line: 'integration.plugins is required (list)' },
  { kind: 'integration', id: 'integration', file: INTEGRATION, at: 'outbound.0.description', line: 'integration.outbound[0].description is required (text)' },
  { kind: 'integration', id: 'integration', file: INTEGRATION, at: 'outbound.0.entityRefs', line: 'integration.outbound[0].entityRefs is required (list of entity ids)' },
  { kind: 'integration', id: 'integration', file: INTEGRATION, at: 'inbound.0.description', line: 'integration.inbound[0].description is required (text)' },
  { kind: 'integration', id: 'integration', file: INTEGRATION, at: 'inbound.0.entityRefs', line: 'integration.inbound[0].entityRefs is required (list of entity ids)' },
  { kind: 'integration', id: 'integration', file: INTEGRATION, at: 'inbound.0.entityEffects.0.effects', line: 'integration.inbound[0].entityEffects[0].effects is required (list)' },
  { kind: 'integration', id: 'integration', file: INTEGRATION, at: 'plugins.0.description', line: 'integration.plugins[0].description is required (text)' },
  { kind: 'integration', id: 'integration', file: INTEGRATION, at: 'plugins.0.usedBy', line: 'integration.plugins[0].usedBy is required (list of text)' },
  { kind: 'integration', id: 'integration', file: INTEGRATION, at: 'connections.0.usedBy', line: 'integration.connections[0].usedBy is required (list of text)' },
  { kind: 'integration', id: 'integration', file: INTEGRATION, at: 'connections.1.entityEffects.0.effects', line: 'integration.connections[1].entityEffects[0].effects is required (list)' },
  { kind: 'integration', id: 'integration', file: INTEGRATION, at: 'externalSystems.0.settings', line: 'integration.externalSystems[0].settings is required (list)' },
  { kind: 'integration', id: 'integration', file: INTEGRATION, at: 'externalSystems.0.operations', line: 'integration.externalSystems[0].operations is required (list)' },
  { kind: 'journeys', id: 'j', file: JOURNEY, at: 'business', line: 'journeys.j.business is required (object)' },
  { kind: 'journeys', id: 'j', file: JOURNEY, at: 'business.title', line: 'journeys.j.business.title is required (text)' },
  { kind: 'journeys', id: 'j', file: JOURNEY, at: 'business.goal', line: 'journeys.j.business.goal is required (text)' },
  { kind: 'journeys', id: 'j', file: JOURNEY, at: 'business.entry', line: 'journeys.j.business.entry is required (object)' },
  { kind: 'journeys', id: 'j', file: JOURNEY, at: 'business.steps', line: 'journeys.j.business.steps is required (list)' },
  { kind: 'journeys', id: 'j', file: JOURNEY, at: 'business.outcome', line: 'journeys.j.business.outcome is required (object)' },
  { kind: 'journeys', id: 'j', file: JOURNEY, at: 'business.outcome.statement', line: 'journeys.j.business.outcome.statement is required (text)' },
  { kind: 'journeys', id: 'j', file: JOURNEY, at: 'business.outcome.evidence', line: 'journeys.j.business.outcome.evidence is required (list of text)' },
  { kind: 'journeys', id: 'j', file: JOURNEY, at: 'business.steps.0.title', line: 'journeys.j.business.steps[0].title is required (text)' },
  { kind: 'journeys', id: 'j', file: JOURNEY, at: 'business.steps.0.description', line: 'journeys.j.business.steps[0].description is required (text)' },
  { kind: 'ontology', id: 'Item', file: ENTITY, at: 'record', line: 'ontology.Item.record is required (object)' },
  { kind: 'ontology', id: 'Item', file: ENTITY, at: 'record.fields', line: 'ontology.Item.record.fields is required (object)' },
  { kind: 'ontology', id: 'Item', file: ENTITY, at: 'rules', line: 'ontology.Item.rules is required (list of text)' },
  { kind: 'ontology', id: 'index', file: ONTOLOGY_INDEX, at: 'entities', line: 'ontology.index.entities is required (list)' },
  { kind: 'ontology', id: 'index', file: ONTOLOGY_INDEX, at: 'relationships', line: 'ontology.index.relationships is required (list)' },
];

void test('the smallest well formed file of each kind has no line', () => {
  assert.deepEqual(nrpShapeIssues('access', 'access', ACCESS), []);
  assert.deepEqual(nrpShapeIssues('workflows', 'workflows', WORKFLOWS), []);
  assert.deepEqual(nrpShapeIssues('integration', 'integration', INTEGRATION), []);
  assert.deepEqual(nrpShapeIssues('journeys', 'j', JOURNEY), []);
  assert.deepEqual(nrpShapeIssues('journeys', 'index', JOURNEY_INDEX), []);
  assert.deepEqual(nrpShapeIssues('ontology', 'Item', ENTITY), []);
  assert.deepEqual(nrpShapeIssues('ontology', 'index', ONTOLOGY_INDEX), []);
});

void test('a field a gate reads without a guard is named when it is absent', () => {
  for (const row of ROWS) {
    assert.deepEqual(nrpShapeIssues(row.kind, row.id, take(row.file, row.at, 'remove')), [row.line], row.line);
  }
});

void test('null reads "must be", and a wrong type is named too', () => {
  const mustBe = (line: string) => line.replace(' is required (', ' must be ').replace(/\)$/, '').replace(' must be object', ' must be an object')
    .replace(' must be list of entity ids', ' must be a list of entity ids').replace(' must be list of text', ' must be a list of text').replace(' must be list', ' must be a list');
  for (const row of ROWS) {
    const lines = nrpShapeIssues(row.kind, row.id, take(row.file, row.at, 'null'));
    assert.ok(lines.includes(mustBe(row.line)), `${row.at}: ${lines.join(' | ')}`);
  }
  const grants = clone(ACCESS) as { grants: Array<Record<string, unknown>> };
  grants.grants[0].entityRefs = 'Item';
  assert.deepEqual(nrpShapeIssues('access', 'access', grants), ['access.grants[0].entityRefs must be a list of entity ids']);
  const journey = clone(JOURNEY) as { business: { outcome: { evidence: unknown[] } } };
  journey.business.outcome.evidence = ['ok', 42];
  assert.deepEqual(nrpShapeIssues('journeys', 'j', journey), ['journeys.j.business.outcome.evidence[1] must be text']);
});

void test('an item that is not an object, in a list the gates walk, is named by its position', () => {
  assert.deepEqual(nrpShapeIssues('workflows', 'workflows', { processes: [null], journeyDecisions: [null] }), [
    'workflows.journeyDecisions[0] must be an object',
    'workflows.processes[0] must be an object',
  ]);
  assert.deepEqual(nrpShapeIssues('integration', 'integration', { inbound: ['x'], outbound: [null], plugins: [], connections: [null] }), [
    'integration.inbound[0] must be an object',
    'integration.outbound[0] must be an object',
    'integration.connections[0] must be an object',
  ]);
  assert.deepEqual(nrpShapeIssues('journeys', 'j', { business: { ...(JOURNEY.business as Json), steps: [null] } }), ['journeys.j.business.steps[0] must be an object']);
});

void test('what the gates read without failing is not a defect of form', () => {
  // An empty text, a missing kind or id, an empty list, a text where the gate only compares: the gates report each as an issue with a code.
  const access = clone(ACCESS) as { grants: Array<Record<string, any>> };
  access.grants[0].title = '';
  delete access.grants[0].grantId;
  delete access.grants[0].actorRef;
  access.grants[0].entityRefs = [];
  delete access.grants[0].dataScope.mode;
  assert.deepEqual(nrpShapeIssues('access', 'access', access), []);
  const workflows = clone(WORKFLOWS) as { processes: Array<Record<string, any>> };
  delete workflows.processes[0].processId;
  workflows.processes[0].tasks = [];
  workflows.processes[0].trigger = {};
  delete workflows.processes[0].functions;
  assert.deepEqual(nrpShapeIssues('workflows', 'workflows', workflows), []);
  const integration = clone(INTEGRATION) as { outbound: Array<Record<string, any>>; connections: Array<Record<string, any>>; inbound: Array<Record<string, any>> };
  for (const key of ['id', 'kind', 'to', 'event', 'on']) delete integration.outbound[0][key];
  delete integration.connections[1].usedBy;
  integration.inbound[0].entityEffects = 'x';
  delete integration.connections;
  assert.deepEqual(nrpShapeIssues('integration', 'integration', integration), []);
  const journey = clone(JOURNEY) as { business: { steps: Array<Record<string, any>> } };
  delete journey.business.steps[0].stepId;
  delete journey.business.steps[0].kind;
  delete journey.business.steps[0].entity;
  assert.deepEqual(nrpShapeIssues('journeys', 'j', journey), []);
  assert.deepEqual(nrpShapeIssues('journeys', 'index', { journeys: [{}, 'x'] }), []);
  assert.deepEqual(nrpShapeIssues('rules', 'rules', { schemaVersion: 'x', rules: [] }), []);
  assert.deepEqual(nrpShapeIssues('ontology', 'Item', { entityId: 'Item', schemaVersion: 'old' }), [], 'an entity that is not of the form v3 is not looked at');
});

void test('the walk of the fields names a field that is null, at any depth', () => {
  const entity = clone(ENTITY) as { record: { fields: Record<string, any> } };
  entity.record.fields.details.fields.note = null;
  assert.deepEqual(nrpShapeIssues('ontology', 'Item', entity), ['ontology.Item.record.fields.details.fields.note must be an object']);
});

/**
 * l4_p4_301: the second half of the form check, a key no type declares. One row for each type the check walks: the path of the object, the
 * interface, and the check that an invented key is refused and every key the type declares is not.
 */
interface KeyRow {
  kind: NrpArtifactKind;
  id: string;
  file: Json;
  /** Dotted path of the object; a number is a list position. */
  at: string;
  /** The line prefix: the path of the object as the check writes it. */
  path: string;
  type: string;
}

const KEY_ROWS: KeyRow[] = [
  { kind: 'workflows', id: 'workflows', file: WORKFLOWS, at: 'processes.0', path: 'workflows.processes[0]', type: 'Ns5WorkflowProcess' },
  { kind: 'workflows', id: 'workflows', file: WORKFLOWS, at: 'processes.0.trigger', path: 'workflows.processes[0].trigger', type: 'Ns5WorkflowTrigger' },
  { kind: 'workflows', id: 'workflows', file: WORKFLOWS, at: 'processes.0.tasks.0', path: 'workflows.processes[0].tasks[0]', type: 'Ns5WorkflowTask' },
  { kind: 'workflows', id: 'workflows', file: WORKFLOWS, at: 'processes.0.functions.0', path: 'workflows.processes[0].functions[0]', type: 'Ns5WorkflowFunction' },
  { kind: 'integration', id: 'integration', file: INTEGRATION, at: 'inbound.0', path: 'integration.inbound[0]', type: 'Ns5IntegrationItem' },
  { kind: 'integration', id: 'integration', file: INTEGRATION, at: 'outbound.0', path: 'integration.outbound[0]', type: 'Ns5IntegrationItem' },
  { kind: 'integration', id: 'integration', file: INTEGRATION, at: 'connections.0', path: 'integration.connections[0]', type: 'Ns5IntegrationConnection' },
  { kind: 'access', id: 'access', file: ACCESS, at: 'grants.0', path: 'access.grants[0]', type: 'Ns5AccessGrant' },
  { kind: 'journeys', id: 'j', file: JOURNEY, at: 'business.steps.0', path: 'journeys.j.business.steps[0]', type: 'Ns5JourneyStep' },
  { kind: 'ontology', id: 'Item', file: ENTITY, at: 'record.fields.name', path: 'ontology.Item.record.fields.name', type: 'Ns5OntologyFieldV3' },
  { kind: 'ontology', id: 'Item', file: ENTITY, at: 'record.fields.details.fields.note', path: 'ontology.Item.record.fields.details.fields.note', type: 'Ns5OntologyFieldV3' },
];

function objectAt(file: Json, at: string): Json {
  let node: any = file;
  for (const token of at.split('.')) node = node[token];
  return node as Json;
}

const keyLines = (lines: string[]) => lines.filter(line => line.includes(' is not a field of '));

void test('a key that the type of the object does not declare is refused with the path and the type', () => {
  for (const row of KEY_ROWS) {
    const file = clone(row.file);
    objectAt(file, row.at).inventedKey = 'x';
    const lines = nrpShapeIssues(row.kind, row.id, file);
    assert.equal(lines.length, 1, `${row.path}: ${lines.join(' | ')}`);
    assert.ok(lines[0].startsWith(`${row.path}.inventedKey is not a field of ${row.type}. Allowed: `), lines[0]);
  }
});

void test('every key the type declares is accepted (the list comes from the line of the refusal)', () => {
  for (const row of KEY_ROWS) {
    const probe = clone(row.file);
    objectAt(probe, row.at).inventedKey = 'x';
    const allowed = nrpShapeIssues(row.kind, row.id, probe)[0].split(' Allowed: ')[1].replace(/\.$/, '').split(', ');
    assert.ok(allowed.length >= 3, row.type);
    const file = clone(row.file);
    const object = objectAt(file, row.at);
    for (const key of allowed) if (!(key in object)) object[key] = null;
    assert.deepEqual(keyLines(nrpShapeIssues(row.kind, row.id, file)), [], row.path);
  }
  assert.deepEqual(keyLines(nrpShapeIssues('workflows', 'workflows', clone(WORKFLOWS))), [], 'the trigger of a process has no `from`, it names the event only');
});

void test('the trigger `from` of the repository run is refused, and a step of a journey keeps the tolerated `actorRef`', () => {
  const workflows = clone(WORKFLOWS) as { processes: Array<{ trigger: Json }> };
  workflows.processes[0].trigger = { kind: 'event', event: 'repoHost.repositoryChanged', from: 'repoHost' };
  assert.ok(nrpShapeIssues('workflows', 'workflows', workflows)[0].startsWith('workflows.processes[0].trigger.from is not a field of Ns5WorkflowTrigger'));
  const journey = clone(JOURNEY) as { business: { steps: Json[] } };
  journey.business.steps[0].actorRef = 'member';
  assert.deepEqual(nrpShapeIssues('journeys', 'j', journey), []);
});

void test('indexedIn on a field is accepted', () => {
  const file = clone(ENTITY);
  objectAt(file, 'record.fields.name').indexedIn = 'mdm_tag:Contact.{type}';
  assert.deepEqual(nrpShapeIssues('ontology', 'Item', file), []);
});

void test('a field `type` outside the union is refused with the path, at any depth; every type of the union is accepted', () => {
  const entity = clone(ENTITY) as { record: { fields: Record<string, any> } };
  entity.record.fields.details.fields.note.type = 'json';
  assert.deepEqual(nrpShapeIssues('ontology', 'Item', entity), [
    'ontology.Item.record.fields.details.fields.note.type "json" is not a field type. Allowed: string, text, integer, number, money, boolean, date, timestamp, uuid, enum, object, record.',
  ]);
  for (const type of ['string', 'text', 'integer', 'number', 'money', 'boolean', 'date', 'timestamp', 'uuid', 'enum', 'object', 'record']) {
    const file = clone(ENTITY) as { record: { fields: Record<string, any> } };
    file.record.fields.name.type = type;
    assert.deepEqual(nrpShapeIssues('ontology', 'Item', file), [], type);
  }
});
