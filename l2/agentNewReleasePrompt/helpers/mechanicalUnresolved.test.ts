/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/helpers/mechanicalUnresolved.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { applyNrpMechanical, settleNrpScalarMarks } from '/_102035_/l2/agentNewReleasePrompt/helpers/mechanical.js';
import { planNrpEditOrders } from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import {
  normalizeNrpTriage,
  nrpTriageNotes,
  settleNrpTriageMarks,
  type NrpMechanicalMark,
  type NrpTriage,
} from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';
import type { NrpModuleArtifacts } from '/_102035_/l2/agentNewReleasePrompt/contracts.js';

// l4_p4_274b: the controleEstoque module as the 289b request found it (L4 of 06/12/2026, frozen).
// StockMovement.movementType is a v3 field: a key of record.fields, with no id key, and it carries filledBy: system.
const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'controleEstoque289.txt');

function stock(): NrpModuleArtifacts {
  return JSON.parse(readFileSync(FIXTURE, 'utf8')) as NrpModuleArtifacts;
}

function triage(mechanical: NrpMechanicalMark[], over: Partial<NrpTriage> = {}): NrpTriage {
  return normalizeNrpTriage({
    valid: true, reason: null, clarification: null, artifacts: ['ontology'], targets: ['StockMovement'],
    intent: 'The person fills movementType: drop filledBy system.', mechanical, mechanicalOnly: true,
    assumptions: [], l3Notice: null, ...over,
  });
}

const DROP_FILLED_BY: NrpMechanicalMark = { op: 'setScalar', targetId: 'movementType', fieldId: 'filledBy', value: '' };

void test('the fixture is the module the 289b request found', () => {
  const field = (stock().entities[1] as unknown as { record: { fields: Record<string, { filledBy?: string }> } }).record.fields.movementType;
  assert.equal(field.filledBy, 'system');
});

void test('before: the recorded mark finds no node and refuses the whole plan', () => {
  assert.throws(() => applyNrpMechanical(stock(), [DROP_FILLED_BY]), /setScalar needs exactly one movementType\.filledBy\./);
  assert.throws(() => planNrpEditOrders(stock(), triage([DROP_FILLED_BY])), /setScalar needs exactly one movementType\.filledBy\./);
});

void test('(1) the recorded 289b mark (a v3 field key, no id key) goes to the ontology edit with a note, without an error', () => {
  const value = triage([DROP_FILLED_BY], { artifacts: ['ontology'], targets: [] });
  settleNrpTriageMarks(stock(), value);
  assert.deepEqual(value.mechanical, []);
  assert.deepEqual(value.artifacts, ['ontology']);
  assert.deepEqual(value.targets, ['movementType']);
  assert.equal(value.mechanicalOnly, false);
  assert.match(nrpTriageNotes(value)[0], /movementType\.filledBy is not a top-level scalar property.*edit of ontology/);
  assert.deepEqual(planNrpEditOrders(stock(), value).map(order => [order.mode, order.kind]), [['model', 'ontology']]);
});

void test('the mark joins the ontology edit when the triage listed another kind only', () => {
  const value = triage([DROP_FILLED_BY], { artifacts: ['journeys'], targets: [] });
  settleNrpTriageMarks(stock(), value);
  assert.deepEqual(value.artifacts, ['journeys', 'ontology']);
  assert.deepEqual(planNrpEditOrders(stock(), value).map(order => [order.mode, order.kind]), [['model', 'journeys'], ['model', 'ontology']]);
});

void test('a mark that finds no node and whose target does not name one kind keeps refusing, with the explicit error', () => {
  const unknown: NrpMechanicalMark = { op: 'setScalar', targetId: 'noSuchField', fieldId: 'filledBy', value: '' };
  const value = triage([unknown]);
  assert.deepEqual(settleNrpScalarMarks(stock(), value), []);
  assert.deepEqual(value.mechanical, [unknown]);
  assert.throws(() => applyNrpMechanical(stock(), value.mechanical), /setScalar needs exactly one noSuchField\.filledBy\./);
  assert.throws(() => planNrpEditOrders(stock(), value), /Mechanical target noSuchField must name one artifact kind\./);
  // Two kinds own the id `limit`: a field of an entity (ontology) and a rule.
  const two = stock();
  (two.entities[0] as unknown as { record: { fields: Record<string, unknown> } }).record.fields.limit = { type: 'integer' };
  (two.rules as unknown as { rules: Record<string, unknown> }).rules.limit = { description: 'A limit.' };
  const shared: NrpMechanicalMark = { op: 'setScalar', targetId: 'limit', fieldId: 'filledBy', value: '' };
  const both = triage([shared]);
  assert.deepEqual(settleNrpScalarMarks(two, both), []);
  assert.deepEqual(both.mechanical, [shared]);
  assert.throws(() => applyNrpMechanical(two, both.mechanical), /setScalar needs exactly one limit\.filledBy\./);
  assert.throws(() => planNrpEditOrders(two, both), /Mechanical target limit must name one artifact kind\./);
});

void test('(2) the marks that already work stay mechanical on the same module, with the same result', () => {
  const marks: NrpMechanicalMark[] = [
    { op: 'setScalar', targetId: 'StockMovement', fieldId: 'title', value: 'Movement' },
    { op: 'setOptional', targetId: 'StockMovement', fieldId: 'movementType', value: '' },
    { op: 'setRequired', targetId: 'StockMovement', fieldId: 'movementType', value: '' },
    { op: 'remove', targetId: 'StockMovement', fieldId: 'occurredAt', value: '' },
    { op: 'remove', targetId: 'atenderAvisoEstoqueMinimo', fieldId: '', value: '' },
  ];
  const value = triage(marks, { artifacts: ['ontology', 'journeys'], targets: [] });
  const before = JSON.stringify(value);
  assert.deepEqual(settleNrpScalarMarks(stock(), value), []);
  assert.equal(JSON.stringify(value), before);
  const applied = applyNrpMechanical(stock(), value.mechanical).artifacts;
  const entity = applied.entities[1] as unknown as { title: string; record: { fields: Record<string, unknown> } };
  assert.equal(entity.title, 'Movement');
  assert.equal('occurredAt' in entity.record.fields, false);
  assert.equal(applied.journeys.some(journey => (journey as unknown as { journeyId: string }).journeyId === 'atenderAvisoEstoqueMinimo'), false);
  assert.deepEqual(planNrpEditOrders(stock(), value).map(order => [order.mode, order.kind]), [['apply', null]]);
});
