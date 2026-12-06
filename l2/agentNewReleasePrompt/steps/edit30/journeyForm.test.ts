/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/edit30/journeyForm.test.ts" enhancement="_blank" />

// l4_p4_309 s5: a journeys edit shows the shape rule, one sibling and the step and index-row forms when the triage
// did not announce a new journey, and again after a refusal of the new file's shape.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { NrpModuleArtifacts } from '/_102035_/l2/agentNewReleasePrompt/helpers/compactIndex.js';
import { nrpJourneyFileShapes } from '/_102035_/l2/agentNewReleasePrompt/helpers/newObjectShapes.js';
import { applyNrpMechanical } from '/_102035_/l2/agentNewReleasePrompt/helpers/mechanical.js';
import {
  NRP_JOURNEY_SHAPE,
  buildNrpEditHumanPrompt,
  nextNrpEditAfterRefusal,
  normalizeNrpEdit,
  nrpEditShapeReference,
  nrpFileScope,
  type NrpEditCursor,
} from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import type { NrpTriage } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RECORDED = JSON.parse(readFileSync(path.join(HERE, 'fixtures/newIdsCreates/cases.json'), 'utf8')) as {
  bases: Record<string, { journeyIndex: unknown; journeys: unknown[]; entityIds: string[] }>;
};
const TRIAGE_308 = JSON.parse(readFileSync(path.join(HERE, 'fixtures/journeyForm/triage308.json'), 'utf8')) as NrpTriage;

function moduleOf(baseName: string): NrpModuleArtifacts {
  const base = RECORDED.bases[baseName];
  return {
    module: {}, journeyIndex: base.journeyIndex, journeys: base.journeys,
    ontologyIndex: {}, entities: base.entityIds.map(entityId => ({ entityId })),
    rules: { rules: [] }, workflows: { processes: [] }, access: { actors: [], grants: [] }, integration: {},
  } as unknown as NrpModuleArtifacts;
}

function promptOf(artifacts: NrpModuleArtifacts, triage: NrpTriage, editErrors: string[] = []): string {
  const edited = applyNrpMechanical(artifacts, triage.mechanical);
  const scope = nrpFileScope(edited.artifacts, 'journeys', triage, edited.textMarks, []);
  const reference = nrpEditShapeReference(edited.artifacts, 'journeys', scope, editErrors, triage.newIds);
  const occupied = edited.artifacts.journeys.map(journey => ({ id: journey.journeyId, artifact: journey }));
  return buildNrpEditHumanPrompt('Add the journey.', triage, 'journeys', scope.files, edited.textMarks, scope.creates, editErrors, reference, occupied);
}

void test('the recorded 308 triage (no targets, no newIds) puts the sibling and the journey shapes in the prompt', () => {
  assert.deepEqual(TRIAGE_308.artifacts, ['journeys']);
  assert.deepEqual(TRIAGE_308.targets, []);
  assert.equal(TRIAGE_308.newIds, undefined);
  const human = promptOf(moduleOf('post276'), TRIAGE_308);
  assert.match(human, /Sibling openTabAndAddItems \(reference only/u);
  assert.ok(human.includes(NRP_JOURNEY_SHAPE));
  assert.ok(human.includes(nrpJourneyFileShapes()));
});

void test('a module with no journey shows the shape rule and the forms, and no sibling', () => {
  const artifacts = moduleOf('post276');
  artifacts.journeys = [];
  artifacts.journeyIndex = { ...artifacts.journeyIndex, journeys: [] };
  const human = promptOf(artifacts, TRIAGE_308);
  assert.equal(human.includes('Sibling '), false);
  assert.ok(human.includes(NRP_JOURNEY_SHAPE));
  assert.ok(human.includes(nrpJourneyFileShapes()));
});

void test('after "A new journey file needs …" the retry prompt carries the sibling', () => {
  const artifacts = moduleOf('post276');
  const edited = applyNrpMechanical(artifacts, []);
  const triage: NrpTriage = { ...TRIAGE_308, targets: ['openTabAndAddItems'] };
  const scoped = nrpFileScope(edited.artifacts, 'journeys', triage, [], []);
  const index = { id: 'index', artifact: edited.artifacts.journeyIndex };
  const scope = { ...scoped, files: [...scoped.files, index], present: [...scoped.present, 'index'] };
  assert.equal(scope.creates.length, 0);
  assert.ok(scope.files.some(file => file.id === 'openTabAndAddItems'));
  const reference = nrpEditShapeReference(edited.artifacts, 'journeys', scope, [], triage.newIds);
  const occupied = edited.artifacts.journeys.map(journey => ({ id: journey.journeyId, artifact: journey }));
  const first = buildNrpEditHumanPrompt('Add the journey.', triage, 'journeys', scope.files, [], scope.creates, [], reference, occupied);
  assert.equal(first.includes('Sibling '), false, 'a targeted journey does not get the sibling before a shape refusal');
  const file = {
    schemaVersion: '2026-09-10-ns5-journey-v1',
    journeyId: 'primeirosPassos',
    business: { title: 'Primeiros passos' },
  };
  const operation = (op: string, fileId: string, pointer: string, value: unknown) => (
    { file: fileId, op, pointer, expected: null, value, reason: 'r' }
  );
  let message = '';
  try {
    normalizeNrpEdit('journeys', { operations: [
      operation('add', 'index', '/journeys/-', { journeyId: 'primeirosPassos', actorRef: 'companyAdmin', title: 'Primeiros passos' }),
      operation('create', 'primeirosPassos', '', file),
    ] }, scope);
  } catch (error) {
    message = error instanceof Error ? error.message : String(error);
  }
  assert.match(message, /A new journey file needs /u);
  const cursor: NrpEditCursor = { mode: 'model', kind: 'journeys', triage, rest: [], applied: [] };
  const retry = nextNrpEditAfterRefusal(cursor, message);
  assert.ok(retry);
  const retryScope = nrpFileScope(edited.artifacts, 'journeys', triage, [], retry.pendingCreates || []);
  const retryReference = nrpEditShapeReference(edited.artifacts, 'journeys', retryScope, retry.editErrors || [], triage.newIds);
  const human = buildNrpEditHumanPrompt(
    'Add the journey.', triage, 'journeys', retryScope.files, [], retryScope.creates, retry.editErrors || [], retryReference, occupied,
  );
  assert.match(human, /Sibling openTabAndAddItems \(reference only/u);
  assert.ok(human.includes(nrpJourneyFileShapes()));
});
