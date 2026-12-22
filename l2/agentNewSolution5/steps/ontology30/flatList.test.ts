/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/flatList.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { financeiroEntityPagador } from '/_102035_/l2/agentNewSolution5/steps/judge35/fixtures/financeiro/ontology/Pagador.defs.js';
import { financeiroEntityRecebimento } from '/_102035_/l2/agentNewSolution5/steps/judge35/fixtures/financeiro/ontology/Recebimento.defs.js';
import { financeiroEntityStripePaymentIntent } from '/_102035_/l2/agentNewSolution5/steps/judge35/fixtures/financeiro/ontology/StripePaymentIntent.defs.js';
import { flattenNs5Entity, joinNs5FlatEntity, selectNs5OntologyOnly } from '/_102035_/l2/solution/helpers/ontologyFlatList.js';

type Json = Record<string, unknown>;

function asList(fields: unknown): Json[] {
  if (Array.isArray(fields)) return fields as Json[];
  if (!fields || typeof fields !== 'object') return [];
  return Object.entries(fields as Record<string, Json>).map(([id, value]) => {
    const { fields: nested, ...rest } = value;
    return { id, ...rest, ...(nested !== undefined ? { fields: asList(nested) } : {}) };
  });
}

function canon(nodes: Json[]): Json[] {
  return nodes.map(node => {
    const { fields, ...rest } = node;
    const ordered: Json = {};
    for (const key of Object.keys(rest).sort()) ordered[key] = rest[key];
    const kids = Array.isArray(fields) ? fields as Json[] : undefined;
    return { ...ordered, ...(kids && kids.length ? { fields: canon(kids) } : {}) };
  });
}

function roundTrip(entity: Json, options: { kind: string; moduleName: string; subtype?: string; roleBranches?: string[] }) {
  const flat = flattenNs5Entity(entity);
  return joinNs5FlatEntity(flat, options);
}

void test('a role, a table and an external entity round-trip the flat list', () => {
  const role = financeiroEntityPagador as unknown as Json;
  const roleDetails = ((role.record as Json).fields as Json).details as Json;
  const roleBranches = Object.keys((roleDetails.fields as Json) ?? {});
  const roleJoined = roundTrip(role, {
    kind: 'role',
    moduleName: 'financeiro',
    subtype: String(role.subtype || ''),
    roleBranches,
  });
  assert.equal(roleJoined.ok, true, roleJoined.ids.join(','));
  assert.deepEqual(canon((roleJoined.result!.record as Json).fields as Json[]), canon(asList((role.record as Json).fields)));

  const table = financeiroEntityRecebimento as unknown as Json;
  const tableJoined = roundTrip(table, { kind: 'entity', moduleName: 'financeiro' });
  assert.equal(tableJoined.ok, true, tableJoined.ids.join(','));
  assert.deepEqual(canon((tableJoined.result!.record as Json).fields as Json[]), canon(asList((table.record as Json).fields)));

  // A table with nothing in `details` gets no group from the join: the normalizer adds it with empty `fields`.
  const columnsOnly = structuredClone(table);
  delete ((columnsOnly.record as Json).fields as Json).details;
  const columnsJoined = roundTrip(columnsOnly, { kind: 'entity', moduleName: 'financeiro' });
  assert.equal(((columnsJoined.result!.record as Json).fields as Json[]).some(field => field.id === 'details'), false);

  const external = financeiroEntityStripePaymentIntent as unknown as Json;
  const externalJoined = roundTrip(external, { kind: 'external', moduleName: 'financeiro' });
  assert.equal(externalJoined.ok, true);
  const ids = ((externalJoined.result!.record as Json).fields as Json[]).map(field => field.id);
  assert.equal(ids.includes('details'), false);
});

void test('selectNs5OntologyOnly keeps one block', () => {
  const text = 'before\n<!-- only: plan -->\nplan\n<!-- /only -->\n<!-- only: entity -->\nentity\n<!-- /only -->\nafter\n';
  assert.equal(selectNs5OntologyOnly(text, 'plan'), 'before\nplan\nafter\n');
  assert.equal(selectNs5OntologyOnly(text, 'entity'), 'before\nentity\nafter\n');
  assert.equal(selectNs5OntologyOnly('plain', 'plan'), 'plain');
});
