/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/gate40/repairByPosition.test.ts" enhancement="_blank" />

// A gate error that names a journey by its place in the catalog (`journeys[5]...`) must let the repair edit that journey's file.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { NrpModuleArtifacts } from '/_102035_/l2/agentNewReleasePrompt/helpers/compactIndex.js';
import { nrpJsonValueBlock } from '/_102035_/l2/agentNewReleasePrompt/helpers/jsonBlock.js';
import {
  nrpCitedFileIds,
  nrpKindCatalog,
  nrpPositionalFileId,
  overlayNrpEdits,
  nrpRepairPromptFiles,
  type NrpGateIssue,
} from '/_102035_/l2/agentNewReleasePrompt/helpers/releaseGate.js';
import { repairHumanPrompt, type NrpGateCursor } from '/_102035_/l2/agentNewReleasePrompt/steps/gate40/gate40.js';

const HERE = dirname(fileURLToPath(import.meta.url));

/** The module the recorded run started from (five journeys) and the cursor of its first repair round: the sixth journey has a `decide` step with no entity. */
const RECORDED = JSON.parse(readFileSync(join(HERE, 'fixtures/journeyByPosition.json'), 'utf8')) as {
  base: NrpModuleArtifacts;
  cursor: NrpGateCursor;
};

const NEW_JOURNEY = 'verMesasEAbrirComanda';

function allowedLine(human: string): string {
  const line = human.split('\n').find(text => text.startsWith('Allowed files: '));
  assert.ok(line, 'the prompt has an Allowed files line');
  return line;
}

void test('the recorded case: the repair may edit the new journey, and its file is in the prompt', () => {
  const human = repairHumanPrompt(RECORDED.cursor, RECORDED.base, []);
  assert.match(human, /NS5_JOURNEY_STEP_ENTITY file: verMesasEAbrirComanda pointer: \/business\/steps\/1\/entity/u);
  assert.equal(allowedLine(human), `Allowed files: index, ${NEW_JOURNEY}`);
  const merged = overlayNrpEdits(RECORDED.base, RECORDED.cursor.applied);
  const journey = merged.journeys.find(file => file.journeyId === NEW_JOURNEY);
  assert.ok(journey, 'the merged module has the new journey');
  assert.equal(merged.journeys.indexOf(journey), 5, 'the new journey is the sixth');
  assert.ok(human.includes(`\n${NEW_JOURNEY}\n${nrpJsonValueBlock(journey)}`), 'the journey file is shown between the json fences');
});

void test('a position names the Nth file of the catalog, not counting the index', () => {
  const ids = ['index', 'a', 'b', 'c'];
  assert.equal(nrpPositionalFileId('journeys[0].steps[1].kind', ids), 'a');
  assert.equal(nrpPositionalFileId('journeys[2]', ids), 'c');
  assert.equal(nrpPositionalFileId('entities[1].fields', ids), 'b');
  assert.equal(nrpPositionalFileId('ontology.a.fields[0]', ids), null);
  assert.equal(nrpPositionalFileId('journeys', ids), null);
  assert.equal(nrpPositionalFileId('/journeys[0]', ids), null);
});

void test('a position outside the catalog cites no file', () => {
  const issue: NrpGateIssue = { kind: 'journeys', code: 'NS5_JOURNEY_STEP_ENTITY', path: 'journeys[9].business.steps[0].entity', message: 'Every step names the business record it operates on.' };
  const catalog = nrpKindCatalog(overlayNrpEdits(RECORDED.base, RECORDED.cursor.applied), 'journeys');
  assert.equal(catalog.length, 7, 'index and six journeys');
  assert.deepEqual(nrpCitedFileIds([issue], 'journeys', catalog.map(file => file.id)), []);
  assert.deepEqual(nrpRepairPromptFiles('journeys', [issue], catalog).map(file => file.id), ['index']);
  const inside = { ...issue, path: 'journeys[5].business.steps[0].entity' };
  assert.deepEqual(nrpCitedFileIds([inside], 'journeys', catalog.map(file => file.id)), [NEW_JOURNEY]);
});

void test('an id in the message and a position in the path name each file once', () => {
  const ids = ['index', 'a', 'b', 'c'];
  const byPosition: NrpGateIssue = { kind: 'journeys', code: 'X', path: 'journeys[0].steps[0]', message: 'Step is wrong.' };
  const byMessage: NrpGateIssue = { kind: 'journeys', code: 'X', path: 'journeys', message: 'Journeys a, c are twins.' };
  assert.deepEqual(nrpCitedFileIds([byPosition, byMessage], 'journeys', ids), ['a', 'c']);
});
