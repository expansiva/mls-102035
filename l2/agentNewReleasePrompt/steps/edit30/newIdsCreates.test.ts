/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/edit30/newIdsCreates.test.ts" enhancement="_blank" />

// A journey the triage lists as a new id is in `Creates` on the first journeys call, so the prompt carries the journey rules,
// the sibling shape and the occupied signatures. The three cases are the recorded first calls that had `Creates: []`.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { NrpModuleArtifacts } from '/_102035_/l2/agentNewReleasePrompt/helpers/compactIndex.js';
import { nrpJsonValueBlock } from '/_102035_/l2/agentNewReleasePrompt/helpers/jsonBlock.js';
import { applyNrpMechanical } from '/_102035_/l2/agentNewReleasePrompt/helpers/mechanical.js';
import {
  NRP_JOURNEY_RULES,
  NRP_JOURNEY_SHAPE,
  buildNrpEditHumanPrompt,
  nextNrpEditAfterRefusal,
  normalizeNrpEdit,
  nrpEditShapeReference,
  nrpFileScope,
  nrpIndexFileGaps,
  nrpShapeReference,
  type NrpEditCursor,
} from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import { NRP_ARTIFACT_KINDS, type NrpNewId, type NrpTriage } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const GOLDEN = path.join(HERE, 'fixtures/newIdsCreates/withoutNewIds.json');

interface Recorded {
  bases: Record<string, { journeyIndex: unknown; journeys: unknown[]; entityIds: string[] }>;
  cases: Record<string, { base: string; request: string; order: NrpEditCursor }>;
}

const RECORDED = JSON.parse(readFileSync(path.join(HERE, 'fixtures/newIdsCreates/cases.json'), 'utf8')) as Recorded;

function moduleOf(baseName: string): NrpModuleArtifacts {
  const base = RECORDED.bases[baseName];
  return {
    module: {}, journeyIndex: base.journeyIndex, journeys: base.journeys,
    ontologyIndex: {}, entities: base.entityIds.map(entityId => ({ entityId })),
    rules: { rules: [] }, workflows: { processes: [] }, access: { actors: [], grants: [] }, integration: {},
  } as unknown as NrpModuleArtifacts;
}

/** The first journeys call of a recorded case, built the way `buildNrpEditPrompt` builds it. */
function callOf(name: string, newIds?: NrpNewId[]): { human: string; creates: string[]; present: string[] } {
  const recorded = RECORDED.cases[name];
  const triage: NrpTriage = JSON.parse(JSON.stringify(recorded.order.triage)) as NrpTriage;
  if (newIds) {
    if (newIds.length) triage.newIds = newIds;
    else delete triage.newIds;
  }
  const edited = applyNrpMechanical(moduleOf(recorded.base), triage.mechanical);
  const scope = nrpFileScope(edited.artifacts, 'journeys', triage, edited.textMarks, []);
  const reference = nrpEditShapeReference(edited.artifacts, 'journeys', scope, [], triage.newIds);
  const occupied = edited.artifacts.journeys.map(journey => ({ id: journey.journeyId, artifact: journey }));
  const human = buildNrpEditHumanPrompt(recorded.request, triage, 'journeys', scope.files, edited.textMarks, scope.creates, [], reference, occupied);
  return { human, creates: scope.creates, present: scope.present };
}

function block(human: string, title: string): string {
  const start = human.indexOf(`${title}\n`);
  assert.ok(start >= 0, `${title} is in the prompt`);
  const end = human.indexOf('\n\n', start);
  return human.slice(start, end < 0 ? undefined : end);
}

const EXPECTED: Record<string, string[]> = {
  a276_1: ['manageTables', 'manageMenuItems'],
  b276_2: ['gerenteCadastraEditaMesas', 'gerenteCadastraEditaMenuItems'],
  c278: ['verMesasEAbrirComanda'],
};

for (const [name, ids] of Object.entries(EXPECTED)) {
  void test(`recorded case ${name}: the new journey ids are in Creates, with the journey rules, the sibling and the signatures`, () => {
    const { human, creates, present } = callOf(name);
    assert.deepEqual(creates, ids);
    assert.equal(block(human, 'Creates:'), `Creates:\n${nrpJsonValueBlock(ids)}`);
    assert.ok(present.includes('index'), 'the index is allowed');
    // The created files do not exist yet: Allowed files lists the index, and Creates lists the ids the model may `create`.
    assert.equal(block(human, 'Allowed files:'), 'Allowed files:\nindex — named by triage');
    assert.ok(human.includes(NRP_JOURNEY_RULES), 'the journey rules are in the prompt');
    assert.ok(human.includes(NRP_JOURNEY_SHAPE), 'the shape rule is in the prompt');
    assert.match(human, /Sibling openTabAndAddItems \(reference only/u);
    assert.match(human, /^garcom: act:/mu, 'the occupied signatures are in the prompt');
  });
}

const GOLDEN_CASES: Record<string, NrpNewId[]> = {
  noIds: [],
  otherOwner: [{ id: 'manageTables', kind: 'journey', owner: 'rules' }],
  notAFile: [{ id: 'name', kind: 'field', owner: 'ontology' }, { id: 'approve', kind: 'transition', owner: 'ontology' }, { id: 'requiresX', kind: 'rule', owner: 'rules' }],
  journeyKindOtherOwner: [{ id: 'manageTables', kind: 'journey', owner: 'access' }],
  existing: [{ id: 'closeTab', kind: 'journey', owner: 'journeys' }],
};

function withoutNewIds(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of Object.keys(EXPECTED)) out[name] = callOf(name, []).human;
  return out;
}

// l4_p4_280 s2, re-recorded in l4_p4_309 s5: with no new journey id and no target file, the prompt now carries the shape rule, the sibling and the step and index-row forms. The file locks that text.

void test('l4_p4_309: the announced journey (newIds, the path of caso 04 of 298) keeps the prompt byte for byte', () => {
  const golden = readFileSync(path.join(HERE, 'fixtures/journeyForm/c278-announced.txt'), 'utf8');
  assert.equal(callOf('c278').human, golden);
});

void test('without a new id of a journey the first journeys prompts are byte for byte what they were', () => {
  const golden = JSON.parse(readFileSync(GOLDEN, 'utf8')) as Record<string, string>;
  const actual = withoutNewIds();
  assert.deepEqual(Object.keys(actual), Object.keys(golden));
  for (const name of Object.keys(golden)) {
    assert.equal(actual[name], golden[name], name);
    assert.deepEqual(callOf(name, []).creates, []);
  }
});

void test('a new id that is not a journey owned by journeys, or whose file exists, does not enter Creates and leaves the prompt as it was', () => {
  const golden = JSON.parse(readFileSync(GOLDEN, 'utf8')) as Record<string, string>;
  for (const [label, ids] of Object.entries(GOLDEN_CASES)) {
    for (const name of Object.keys(EXPECTED)) {
      const call = callOf(name, ids);
      assert.deepEqual(call.creates, [], `${name} ${label}`);
      // The "New ids" line shows what the triage listed; the rest of the prompt is the one without ids.
      const stripped = call.human.replace(/New ids \(use exactly these ids[^\n]*\n(?:[^\n]+\n)+\n/u, '');
      assert.equal(stripped, golden[name], `${name} ${label}`);
    }
  }
});

void test('the new journey ids come first, then the ids the existing rules add, and nothing is listed twice', () => {
  const ids: NrpNewId[] = [
    { id: 'manageTables', kind: 'journey', owner: 'journeys' },
    { id: 'name', kind: 'field', owner: 'ontology' },
    { id: 'manageTables', kind: 'journey', owner: 'journeys' },
    { id: 'closeTab', kind: 'journey', owner: 'journeys' },
  ];
  assert.deepEqual(callOf('a276_1', ids).creates, ['manageTables']);
  const recorded = RECORDED.cases.c278;
  const triage = { ...recorded.order.triage, newIds: [{ id: 'second', kind: 'journey', owner: 'journeys' } as NrpNewId] } as NrpTriage;
  const edited = applyNrpMechanical(moduleOf('post276'), []);
  const scope = nrpFileScope(edited.artifacts, 'journeys', triage, [], ['fromRetry', 'second']);
  assert.deepEqual(scope.creates, ['second', 'fromRetry']);
});

void test('the ontology gets no new file from a new id: the vocabulary has no entity kind', () => {
  const edited = applyNrpMechanical(moduleOf('post276'), []);
  const triage = { ...RECORDED.cases.c278.order.triage, targets: [], newIds: [
    { id: 'Extra', kind: 'field', owner: 'ontology' }, { id: 'Extra2', kind: 'journey', owner: 'ontology' },
  ] } as NrpTriage;
  const withIds = nrpFileScope(edited.artifacts, 'ontology', triage, [], []);
  const without = nrpFileScope(edited.artifacts, 'ontology', { ...triage, newIds: undefined } as NrpTriage, [], []);
  assert.deepEqual(withIds.creates, []);
  assert.deepEqual(withIds, without);
});

void test('the create of a listed new journey is accepted, and the retry after a refused index-only edit is the one it was', () => {
  const edited = applyNrpMechanical(moduleOf('post276'), []);
  const order = RECORDED.cases.c278.order;
  const scope = nrpFileScope(edited.artifacts, 'journeys', order.triage, [], []);
  assert.deepEqual(scope.creates, ['verMesasEAbrirComanda']);
  const sibling = edited.artifacts.journeys[0];
  const file = { ...JSON.parse(JSON.stringify(sibling)) as Record<string, unknown>, journeyId: 'verMesasEAbrirComanda' };
  const row = { journeyId: 'verMesasEAbrirComanda', actorRef: 'garcom', title: 'x' };
  const operation = (op: string, fileId: string, pointer: string, value: unknown): Record<string, unknown> => (
    { file: fileId, op, pointer, expected: null, value, reason: 'r' }
  );
  const both = normalizeNrpEdit('journeys', { operations: [
    operation('add', 'index', '/journeys/-', row), operation('create', 'verMesasEAbrirComanda', '', file),
  ] }, scope);
  assert.deepEqual(both.files.map(item => item.id).sort(), ['index', 'verMesasEAbrirComanda']);
  assert.equal(nrpIndexFileGaps('journeys', scope, both.files).messages.length, 0);
  // The model that only adds to the index is refused as before, and the retry lists the id in pendingCreates.
  const indexOnly = normalizeNrpEdit('journeys', { operations: [operation('add', 'index', '/journeys/-', row)] }, scope);
  const gaps = nrpIndexFileGaps('journeys', scope, indexOnly.files);
  assert.deepEqual(gaps.messages, ['Index lists verMesasEAbrirComanda but the file was not created.']);
  assert.deepEqual(gaps.createIds, ['verMesasEAbrirComanda']);
  const cursor: NrpEditCursor = { ...order, rest: [], applied: [] };
  const retry = nextNrpEditAfterRefusal(cursor, gaps.messages.join('\n'), gaps.createIds);
  assert.deepEqual(retry?.pendingCreates, ['verMesasEAbrirComanda']);
  assert.equal(retry?.attempts, 1);
  assert.equal(nextNrpEditAfterRefusal(retry as NrpEditCursor, 'again', ['x']), null);
});

/** An invented module: a repair shop with one entity and one journey. */
const SHOP = {
  module: { userLanguage: 'en' },
  journeyIndex: { journeys: [{ journeyId: 'openJob' }] },
  journeys: [{ journeyId: 'openJob', business: { steps: [{ stepId: 'fillJob' }] } }],
  ontologyIndex: { entities: [{ entityId: 'Job' }], relationships: [] },
  entities: [{ entityId: 'Job', record: { fields: { status: { type: 'enum' } } } }],
  rules: { rules: [] }, workflows: { processes: [] }, access: { actors: [], grants: [] }, integration: {},
} as unknown as NrpModuleArtifacts;

function shopCreates(targets: string[], newIds: NrpNewId[] | undefined): { ontology: string[]; journeys: string[] } {
  const triage = {
    artifacts: ['ontology', 'journeys'], targets, mechanical: [], ...(newIds ? { newIds } : {}),
  } as unknown as NrpTriage;
  return {
    ontology: nrpFileScope(SHOP, 'ontology', triage, [], []).creates,
    journeys: nrpFileScope(SHOP, 'journeys', triage, [], []).creates,
  };
}

void test('l4_p4_434: a new journey the targets cite is created by journeys and not by the ontology', () => {
  const creates = shopCreates(['Job', 'returnPart'], [{ id: 'returnPart', kind: 'journey', owner: 'journeys' }]);
  assert.deepEqual(creates, { ontology: [], journeys: ['returnPart'] });
});

void test('l4_p4_434: a new field and a new transition the targets cite are no file of any kind', () => {
  const creates = shopCreates(['Job', 'details.returnReason', 'giveBack'], [
    { id: 'details.returnReason', kind: 'field', owner: 'ontology' },
    { id: 'giveBack', kind: 'transition', owner: 'ontology' },
  ]);
  assert.deepEqual(creates, { ontology: [], journeys: [] });
});

void test('l4_p4_434: an unknown target outside newIds, or a triage without newIds, is created as before', () => {
  assert.deepEqual(
    shopCreates(['Part', 'giveBack'], [{ id: 'giveBack', kind: 'transition', owner: 'ontology' }]),
    { ontology: ['Part'], journeys: ['Part'] },
  );
  assert.deepEqual(shopCreates(['Job', 'Part', 'giveBack'], undefined), { ontology: ['Part', 'giveBack'], journeys: ['Part', 'giveBack'] });
});

void test('l4_p4_434: the ontology request says what required means and where a field only a transition asks for goes, and only it', () => {
  const sentence = '`required: true` on a field means that no record can be created without it. A field that only a transition asks for goes in its `payload` and is not `required`; the `description` of the transition says that it has to be given.';
  const triage = { artifacts: ['ontology'], targets: ['Job'], mechanical: [] } as unknown as NrpTriage;
  const asked = NRP_ARTIFACT_KINDS.filter(kind => buildNrpEditHumanPrompt('Add a way to give a job back.', triage, kind, [], [], []).includes(sentence));
  assert.deepEqual(asked, ['ontology']);
});
