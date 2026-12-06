/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/helpers/mechanicalNested.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { applyNrpMechanical, settleNrpScalarMarks } from '/_102035_/l2/agentNewReleasePrompt/helpers/mechanical.js';
import { planNrpEditOrders } from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import {
  NRP_TRIAGE_SYSTEM_PROMPT,
  normalizeNrpTriage,
  nrpTriageNotes,
  settleNrpTriageMarks,
  type NrpMechanicalMark,
  type NrpTriage,
} from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';
import type { NrpModuleArtifacts } from '/_102035_/l2/agentNewReleasePrompt/contracts.js';

function module(): NrpModuleArtifacts {
  return {
    entities: [{ entityId: 'Report', fields: [{ fieldId: 'summary', required: true }] }],
    journeys: [],
    rules: { rules: [{ ruleId: 'limit', description: 'A report has a limit.' }] },
    access: {
      grants: [{
        grantId: 'reportBoard',
        actorRef: 'manager',
        title: 'See the board',
        entityRefs: ['Report'],
        dataScope: { mode: 'organization', description: 'All reports.' },
        disclosure: { mode: 'aggregateOnly', description: 'Totals only.' },
      }],
    },
    workflows: { processes: [] },
    integration: { operations: [] },
  } as unknown as NrpModuleArtifacts;
}

function triage(mechanical: NrpMechanicalMark[], over: Partial<NrpTriage> = {}): NrpTriage {
  return normalizeNrpTriage({
    valid: true, reason: null, clarification: null, artifacts: ['access'], targets: ['reportBoard'],
    intent: 'Show the full record on the board.', mechanical, mechanicalOnly: false, assumptions: [], l3Notice: null, ...over,
  });
}

const SET_OBJECT: NrpMechanicalMark = { op: 'setScalar', targetId: 'reportBoard', fieldId: 'disclosure', value: 'fullRecord' };
const SET_DOTTED: NrpMechanicalMark = { op: 'setScalar', targetId: 'reportBoard', fieldId: 'disclosure.mode', value: 'fullRecord' };

void test('before: a setScalar on an object or a dotted path refuses the whole plan', () => {
  assert.throws(() => applyNrpMechanical(module(), [SET_OBJECT]), /setScalar needs exactly one reportBoard\.disclosure\./);
  assert.throws(() => applyNrpMechanical(module(), [SET_DOTTED]), /setScalar needs exactly one reportBoard\.disclosure\.mode\./);
  assert.throws(() => planNrpEditOrders(module(), triage([SET_OBJECT], { mechanicalOnly: true })), /setScalar needs exactly one/);
});

void test('(a) a dotted fieldId becomes a model edit of the owning kind', () => {
  for (const mechanicalOnly of [true, false]) {
    const value = triage([SET_DOTTED], { artifacts: ['rules'], targets: [], mechanicalOnly });
    settleNrpTriageMarks(module(), value);
    assert.deepEqual(value.mechanical, []);
    assert.deepEqual(value.artifacts, ['rules', 'access']);
    assert.deepEqual(value.targets, ['reportBoard']);
    assert.equal(value.mechanicalOnly, false);
    assert.match(nrpTriageNotes(value)[0], /reportBoard\.disclosure\.mode is not a top-level scalar property.*edit of access/);
    const orders = planNrpEditOrders(module(), value);
    assert.deepEqual(orders.map(order => [order.mode, order.kind]), [['model', 'rules'], ['model', 'access']]);
  }
});

void test('(b) a fieldId that holds an object becomes a model edit, not a refusal', () => {
  for (const mechanicalOnly of [true, false]) {
    const value = triage([SET_OBJECT], { mechanicalOnly });
    settleNrpTriageMarks(module(), value);
    assert.deepEqual(value.mechanical, []);
    assert.deepEqual(value.artifacts, ['access']);
    assert.deepEqual(value.targets, ['reportBoard']);
    assert.equal(value.mechanicalOnly, false);
    assert.equal(nrpTriageNotes(value).length, 1);
    const orders = planNrpEditOrders(module(), value);
    assert.deepEqual(orders.map(order => [order.mode, order.kind]), [['model', 'access']]);
  }
  const list = triage([{ op: 'setScalar', targetId: 'reportBoard', fieldId: 'entityRefs', value: 'x' }], { mechanicalOnly: true });
  settleNrpTriageMarks(module(), list);
  assert.deepEqual(list.mechanical, []);
});

void test('(c) a top-level scalar setScalar stays mechanical with the same result as before', () => {
  const mark: NrpMechanicalMark = { op: 'setScalar', targetId: 'reportBoard', fieldId: 'title', value: 'Board' };
  const value = triage([mark], { mechanicalOnly: true });
  const before = JSON.stringify(value);
  const notes = settleNrpScalarMarks(module(), value);
  assert.deepEqual(notes, []);
  assert.equal(JSON.stringify(value), before);
  const applied = applyNrpMechanical(module(), value.mechanical).artifacts;
  const expected = module();
  (expected.access.grants as unknown as Array<Record<string, unknown>>)[0].title = 'Board';
  assert.deepEqual(applied, expected);
  assert.deepEqual(planNrpEditOrders(module(), value).map(order => [order.mode, order.kind]), [['apply', null]]);
});

void test('a mark on a property the target does not have goes to the model; a target that names no kind still refuses', () => {
  const missingProperty: NrpMechanicalMark = { op: 'setScalar', targetId: 'reportBoard', fieldId: 'noSuchProperty', value: 'x' };
  const value = triage([missingProperty], { mechanicalOnly: true });
  assert.equal(settleNrpScalarMarks(module(), value).length, 1);
  assert.deepEqual(value.mechanical, []);
  assert.deepEqual(value.artifacts, ['access']);
  const missingTarget: NrpMechanicalMark = { op: 'setScalar', targetId: 'noSuchTarget', fieldId: 'disclosure.mode', value: 'x' };
  const refused = triage([missingTarget], { mechanicalOnly: true });
  assert.deepEqual(settleNrpScalarMarks(module(), refused), []);
  assert.deepEqual(refused.mechanical, [missingTarget]);
  assert.throws(() => applyNrpMechanical(module(), refused.mechanical), /setScalar needs exactly one/);
});

void test('(d) setOptional, setRequired and remove are unchanged, and a mixed triage keeps the mechanical part', () => {
  const optional: NrpMechanicalMark = { op: 'setOptional', targetId: 'Report', fieldId: 'summary', value: '' };
  const required: NrpMechanicalMark = { op: 'setRequired', targetId: 'Report', fieldId: 'summary', value: '' };
  const removal: NrpMechanicalMark = { op: 'remove', targetId: 'limit', fieldId: '', value: '' };
  const value = triage([optional, required, removal], { artifacts: ['ontology', 'rules'], targets: [], mechanicalOnly: true });
  const before = JSON.stringify(value);
  assert.deepEqual(settleNrpScalarMarks(module(), value), []);
  assert.equal(JSON.stringify(value), before);
  const mixed = triage([optional, SET_DOTTED], { artifacts: ['ontology'], mechanicalOnly: true });
  settleNrpTriageMarks(module(), mixed);
  assert.deepEqual(mixed.mechanical, [optional]);
  assert.deepEqual(mixed.artifacts, ['ontology', 'access']);
  assert.equal(mixed.mechanicalOnly, false);
  assert.deepEqual(planNrpEditOrders(module(), mixed).map(order => [order.mode, order.kind]), [['apply', null], ['model', 'ontology'], ['model', 'access']]);
});

void test('the triage prompt says setScalar is for a top-level scalar and an object change is a model edit', () => {
  assert.match(NRP_TRIAGE_SYSTEM_PROMPT, /setScalar only replaces a scalar property at the top of the target item/);
  assert.match(NRP_TRIAGE_SYSTEM_PROMPT, /inside an object such as disclosure, dataScope or details is an edit by the model/);
});
