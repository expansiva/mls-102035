/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/edit30/foreignCreate.test.ts" enhancement="_blank" />

// l4_p4_434 s1b: a `create` of a file another kind of the change declares leaves the list, and the other operations are applied.
// The answer has the shape of a recorded one (entity edits and, last, the create of the new journey in the ontology call).

import assert from 'node:assert/strict';
import test from 'node:test';
import { NrpEditRefusal, normalizeNrpEdit, type NrpFileScope } from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import type { NrpArtifactKind, NrpNewId, NrpTriage } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';

const JOB = {
  entityId: 'Job',
  capabilities: { transition: 'Moves the job from open to closed.' },
  record: { fields: {
    status: { type: 'enum', values: [{ value: 'open', title: 'Open' }] },
    details: { type: 'object', fields: {} },
  } },
  lifecycleStates: [{ state: 'open', reachedBy: 'actor' }],
  transitions: [],
  rules: [],
};

const INDEX = { entities: [{ entityId: 'Job' }], relationships: [] };

const SCOPE: NrpFileScope = {
  present: ['Job', 'index'], creates: [],
  files: [{ id: 'Job', artifact: JOB }, { id: 'index', artifact: INDEX }],
};

const NEW_IDS: NrpNewId[] = [
  { id: 'giveBack', kind: 'transition', owner: 'ontology' },
  { id: 'details.returnReason', kind: 'field', owner: 'ontology' },
  { id: 'returnPart', kind: 'journey', owner: 'journeys' },
];

function triage(artifacts: NrpArtifactKind[]): Pick<NrpTriage, 'newIds' | 'artifacts'> {
  return { artifacts, newIds: NEW_IDS };
}

function op(name: string, file: string, pointer: string, value: unknown, expected: unknown = null): Record<string, unknown> {
  return { file, op: name, pointer, expected, value, reason: `${name} ${pointer || file}` };
}

const CREATE = op('create', 'returnPart', '', { journeyId: 'returnPart', title: 'Return a part', acts: [] });

const ANSWER = { operations: [
  op('add', 'Job', '/record/fields/status/values/-', { value: 'returned', title: 'Returned' }),
  op('set', 'Job', '/capabilities/transition', 'Moves the job to closed or returned.', 'Moves the job from open to closed.'),
  op('add', 'Job', '/lifecycleStates/-', { state: 'returned', reachedBy: 'actor' }),
  op('add', 'Job', '/transitions/-', { transitionId: 'giveBack', from: ['open'], to: 'returned', by: ['clerk'] }),
  op('add', 'Job', '/record/fields/details/fields/returnReason', { type: 'text', title: 'Reason' }),
  CREATE,
] };

void test('l4_p4_434: the create of a journey the journeys call makes is dropped, noted, and the entity edits are applied', () => {
  const edited = normalizeNrpEdit('ontology', ANSWER, SCOPE, { triage: triage(['ontology', 'journeys']), language: 'en' });
  assert.deepEqual(edited.files.map(file => file.id), ['Job']);
  const job = edited.files[0].artifact as typeof JOB;
  assert.equal(job.record.fields.status.values.length, 2);
  assert.equal(job.capabilities.transition, 'Moves the job to closed or returned.');
  assert.equal(job.lifecycleStates.length, 2);
  assert.equal(job.transitions.length, 1);
  assert.ok('returnReason' in job.record.fields.details.fields);
  assert.equal(edited.reasons.at(-1), 'the create of returnPart was left out of the ontology edit: journeys declares that id');
  assert.ok(!edited.reasons.includes('create returnPart'), 'the dropped operation says nothing about itself');
  const pt = normalizeNrpEdit('ontology', ANSWER, SCOPE, { triage: triage(['ontology', 'journeys']), language: 'pt-BR' });
  assert.equal(pt.reasons.at(-1), 'o create de returnPart saiu da edição de ontology: quem declara esse id é journeys');
});

void test('l4_p4_434: with the owner outside artifacts the create is refused, and the reason says whose id it is', () => {
  assert.throws(
    () => normalizeNrpEdit('ontology', ANSWER, SCOPE, { triage: triage(['ontology']) }),
    (error: unknown) => error instanceof NrpEditRefusal
      && error.message === 'Edit file returnPart is not a target. Allowed: Job, index. The triage says journeys declares returnPart, and this change does not edit journeys.',
  );
});

void test('l4_p4_434: a create of an id with no owner, or of this kind, goes as before', () => {
  const unlisted = { operations: [op('create', 'returnNote', '', { journeyId: 'returnNote' })] };
  assert.throws(
    () => normalizeNrpEdit('ontology', unlisted, SCOPE, { triage: triage(['ontology', 'journeys']) }),
    { message: 'Edit file returnNote is not a target. Allowed: Job, index.' },
  );
  const own: NrpFileScope = { present: ['index'], creates: ['returnPart'], files: [{ id: 'index', artifact: { journeys: [] } }] };
  assert.throws(
    () => normalizeNrpEdit('journeys', { operations: [op('create', 'returnPart', '', { journeyId: 'returnPart' })] }, own, {
      triage: triage(['ontology', 'journeys']),
    }),
    { message: 'Journey business must be an object.' },
    'the create stays in the call of its owner, which judges its form',
  );
});
