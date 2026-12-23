/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/integration70/pathCompletion.test.ts" enhancement="_blank"/>

/**
 * l4_p4_427: a short path that can only mean one field is completed by code before the gate. No model is called: the
 * fixture is a recorded answer of integration70 with the fields and links of its records.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { buildNs5IntegrationTool } from '/_102035_/l2/agentNewSolution5/steps/integration70/agentNs5Integration.js';
import {
  completeNs5IntegrationPaths,
  normalizeNs5IntegrationPayload,
  type Ns5IntegrationFormNormalization,
} from '/_102035_/l2/solution/gates/integration70/contracts.js';
import { validateNs5Integration } from '/_102035_/l2/solution/gates/integration70/gate.js';
import { integrationMapsGateContext } from '/_102035_/l2/solution/integrationMapsGuide.js';
import { createStrictArtifactTool } from '/_102035_/l2/solution/lib.js';
import type { Ns5IntegrationItem, Ns5OntologyAnyEntity } from '/_102035_/l2/solution/types.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = JSON.parse(readFileSync(path.join(HERE, 'fixtures/shortPaths-r5.json'), 'utf8')) as {
  entities: Ns5OntologyAnyEntity[];
  outbound: unknown[];
};

const TAB = {
  schemaVersion: '2026-09-17-ns5-ontology-v3.1', entityId: 'Tab', kind: 'entity',
  relationships: { table: { via: 'Tab.tableId', cardinality: 'N:1' } },
  record: { fields: {
    id: { type: 'uuid' },
    tableId: { type: 'record' },
    details: { type: 'object', fields: {
      discount: { type: 'object', fields: { value: { type: 'number' } } },
      tip: { type: 'object', fields: { value: { type: 'number' } } },
      paidBy: { type: 'string' },
    } },
  } },
} as unknown as Ns5OntologyAnyEntity;

function gateOf(outbound: Ns5IntegrationItem[], entities: Ns5OntologyAnyEntity[], inbound: Ns5IntegrationItem[] = []) {
  return validateNs5Integration(inbound, outbound, [], {
    actors: [],
    entities: entities.map(entity => ({ entityId: entity.entityId })),
    registryModuleNames: [],
    sourcePrompt: '',
    maps: integrationMapsGateContext(entities, {}),
  }, [], []).issues.filter(issue => issue.code === 'NS5_INTEGRATION_CARRIES');
}

const row = (carries: string[]): Ns5IntegrationItem =>
  ({ id: 'tabClosed', kind: 'event', to: 'any', event: 'tabClosed', on: 'Tab.create', carries, entityRefs: ['Tab'], description: 'x' });

void test('l4_p4_427: a single leaf and a N:1 link are completed, a right path stays, a repeated leaf returns with the list', () => {
  const normalizations: Ns5IntegrationFormNormalization[] = [];
  const written = row(['Tab.id', 'Tab.paidBy', 'Tab.table', 'Tab.details.discount.value', 'Tab.value', 'Tab.details.paidBy']);
  const { outbound } = completeNs5IntegrationPaths([], [written], [TAB], normalizations);
  assert.deepEqual(outbound[0].carries, ['Tab.id', 'Tab.details.paidBy', 'Tab.tableId', 'Tab.details.discount.value', 'Tab.value']);
  assert.deepEqual(normalizations.map(item => item.detail), ['carries Tab.paidBy → Tab.details.paidBy', 'carries Tab.table → Tab.tableId']);
  const issues = gateOf(outbound, [TAB]);
  assert.equal(issues.length, 1);
  assert.match(issues[0].message, /^carries Tab\.value is not a path of Tab, the record of on\. Paths of Tab: Tab\.id, /);
  assert.ok(issues[0].message.includes('Tab.details.discount.value, '));
  assert.ok(issues[0].message.endsWith('Correct each path; do not take out a value the event should bring.'));
});

void test('l4_p4_427: the field of a maps row is completed the same way', () => {
  const inbound: Ns5IntegrationItem[] = [{
    id: 'tabPaid', kind: 'event', from: 'other', description: 'x', entityRefs: ['Tab'],
    maps: [{ field: 'Tab.paidBy', from: 'Bill.method' }],
  }];
  const out = completeNs5IntegrationPaths(inbound, [], [TAB], []);
  assert.deepEqual(out.inbound[0].maps, [{ field: 'Tab.details.paidBy', from: 'Bill.method' }]);
});

void test('l4_p4_427: the first recorded answer keeps the final total and the payment; what does not exist returns', () => {
  const normalizations: Ns5IntegrationFormNormalization[] = [];
  const read = normalizeNs5IntegrationPayload({ outbound: FIXTURE.outbound }, []);
  const { outbound } = completeNs5IntegrationPaths([], read.outbound, FIXTURE.entities, normalizations);
  assert.ok(outbound[0].carries?.includes('Comanda.details.totalFinal'));
  assert.ok(outbound[0].carries?.includes('Comanda.details.formaPagamento'));
  assert.ok(outbound[0].carries?.includes('Comanda.mesaId'));
  assert.equal(normalizations.length, 11);
  assert.deepEqual(gateOf(outbound, FIXTURE.entities).map(issue => issue.message.split(' is not a path')[0]), [
    'carries Comanda.total',
    'carries ItemComanda.dataCancelamento',
    'carries ItemComanda.usuarioCancelamento',
  ]);
});

void test('l4_p4_427: the tool defines carries with the sentence of the prompt', () => {
  const schema = JSON.parse(readFileSync(path.join(HERE, '../../schemas/integration.schema.json'), 'utf8'));
  const tool = JSON.stringify(buildNs5IntegrationTool(schema, createStrictArtifactTool));
  const sentence = schema.$defs.outboundItem.properties.carries.description as string;
  assert.match(sentence, /^The facts the act produced, as `<Entity>\.<path>`: .* so an id alone tells it nothing\.$/);
  assert.ok(tool.includes(JSON.stringify(sentence).slice(1, -1)));
  assert.ok(readFileSync(path.join(HERE, 'prompt.md'), 'utf8').includes(sentence));
});
