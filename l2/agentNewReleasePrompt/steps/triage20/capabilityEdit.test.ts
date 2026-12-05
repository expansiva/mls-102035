/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/triage20/capabilityEdit.test.ts" enhancement="_blank" />

/**
 * l4_p4_283: the triage index lists the capability ids of each entity, so a request that removes a capability can reach the edit.
 * No model is called: the triage is written by hand and the edit is the operation of the edit tool, applied end to end
 * (index, scope, edit prompt, normalizer, candidate, gates).
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildNrpIndex, type NrpModuleArtifacts } from '/_102035_/l2/agentNewReleasePrompt/helpers/compactIndex.js';
import { nrpJsonValueBlock } from '/_102035_/l2/agentNewReleasePrompt/helpers/jsonBlock.js';
import {
  checkNrpGates,
  classifyNrpGateIssues,
  nrpFreshIssues,
  overlayNrpEdits,
} from '/_102035_/l2/agentNewReleasePrompt/helpers/releaseGate.js';
import { buildNrpEditHumanPrompt, normalizeNrpEdit, nrpFileScope } from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import {
  NRP_ARTIFACT_KINDS,
  NRP_TRIAGE_SYSTEM_PROMPT,
  buildNrpTriageHumanPrompt,
  type NrpTriage,
} from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';
import type { Ns5OntologyAnyEntity } from '/_102035_/l2/solution/types.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** The L4 of the module as it is committed in the project that owns it, one JSON per artifact (shape of NrpModuleArtifacts). */
function financeiro(): NrpModuleArtifacts {
  return JSON.parse(readFileSync(path.join(HERE, 'fixtures/capabilityEdit/financeiro.json'), 'utf8')) as NrpModuleArtifacts;
}

const REQUEST = 'Remove the read.window capability from Extrato.';

const TRIAGE: NrpTriage = {
  valid: true,
  reason: null,
  clarification: null,
  artifacts: ['ontology'],
  targets: ['Extrato'],
  intent: 'Remove the read.window capability from the Extrato entity.',
  mechanical: [],
  mechanicalOnly: false,
  assumptions: [],
  l3Notice: null,
};

function extratoOf(artifacts: NrpModuleArtifacts): Record<string, unknown> {
  const found = artifacts.entities.find(entity => entity.entityId === 'Extrato');
  assert.ok(found, 'the module has Extrato');
  return found as unknown as Record<string, unknown>;
}

function removeReadWindow(artifacts: NrpModuleArtifacts) {
  const scope = nrpFileScope(artifacts, 'ontology', TRIAGE);
  const current = (extratoOf(artifacts).capabilities as Record<string, string>)['read.window'];
  const edited = normalizeNrpEdit('ontology', {
    operations: [{
      file: 'Extrato',
      op: 'remove',
      pointer: '/capabilities/read.window',
      expected: current,
      value: null,
      reason: 'The extract is no longer read through a window.',
    }],
  }, scope);
  return { scope, edited, current };
}

void test('the index lists the capability ids of each entity, in file order, without their text', () => {
  const index = buildNrpIndex(financeiro());
  const extrato = index.entities.find(entity => entity.entityId === 'Extrato');
  assert.deepEqual(extrato?.capabilities, ['read.window', 'read.mdmRecord', 'rebuild']);
  const text = JSON.stringify(index);
  assert.equal(text.includes('Lê o extrato'), false, 'the capability sentence stays out of the index');
  for (const entity of index.entities) {
    const source = financeiro().entities.find(item => item.entityId === entity.entityId) as unknown as { capabilities?: Record<string, string> };
    assert.deepEqual(entity.capabilities, Object.keys(source.capabilities ?? {}), entity.entityId);
  }
  const human = buildNrpTriageHumanPrompt(REQUEST, index);
  assert.match(human, /"capabilities":\["read\.window","read\.mdmRecord","rebuild"\]/u);
});

void test('an entity without capabilities keeps the key out of its entry', () => {
  const artifacts = financeiro();
  const bare = { ...extratoOf(artifacts), capabilities: {} } as unknown as Ns5OntologyAnyEntity;
  const withBare = { ...artifacts, entities: artifacts.entities.map(entity => (entity.entityId === 'Extrato' ? bare : entity)) };
  const row = buildNrpIndex(withBare).entities.find(entity => entity.entityId === 'Extrato');
  assert.ok(row);
  assert.equal('capabilities' in row, false);
  assert.deepEqual(Object.keys(row), ['entityId', 'kind', 'fields', 'transitions']);
});

void test('the triage prompt says a capability is an ontology edit with the entity as target', () => {
  assert.match(NRP_TRIAGE_SYSTEM_PROMPT, /capabilities list of an entity is edited by the ontology kind, with the entity as target/u);
  assert.match(NRP_TRIAGE_SYSTEM_PROMPT, /not a mechanical mark/u);
});

void test('a hand-written triage on Extrato opens the Extrato file, shown with its capabilities', () => {
  const artifacts = financeiro();
  const scope = nrpFileScope(artifacts, 'ontology', TRIAGE);
  assert.deepEqual(scope.present, ['Extrato']);
  assert.deepEqual(scope.creates, []);
  const human = buildNrpEditHumanPrompt(REQUEST, TRIAGE, 'ontology', scope.files, [], scope.creates);
  assert.match(human, /Allowed files:\nExtrato — /u);
  assert.ok(human.includes(`\nExtrato\n${nrpJsonValueBlock(extratoOf(artifacts))}`), 'the whole Extrato file is between the json fences');
  assert.match(human, /"read\.window":/u);
});

void test('removing read.window is accepted and applied: only that key leaves Extrato', () => {
  const artifacts = financeiro();
  const before = extratoOf(artifacts);
  const { edited, current } = removeReadWindow(artifacts);
  assert.ok(current.length > 0, 'the expected text was read from the file');
  assert.deepEqual(edited.files.map(file => file.id), ['Extrato']);
  const after = edited.files[0].artifact as Record<string, unknown>;
  const expected = JSON.parse(JSON.stringify(before)) as Record<string, unknown>;
  delete (expected.capabilities as Record<string, string>)['read.window'];
  assert.equal(JSON.stringify(after), JSON.stringify(expected), 'the rest of the file is byte for byte the same');
  assert.deepEqual(Object.keys(after.capabilities as object), ['read.mdmRecord', 'rebuild']);
  assert.equal(JSON.stringify(artifacts), JSON.stringify(financeiro()), 'the base module is not touched');
});

void test('a wrong expected text refuses the removal', () => {
  const artifacts = financeiro();
  const scope = nrpFileScope(artifacts, 'ontology', TRIAGE);
  assert.throws(() => normalizeNrpEdit('ontology', {
    operations: [{ file: 'Extrato', op: 'remove', pointer: '/capabilities/read.window', expected: 'another text', value: null, reason: 'r' }],
  }, scope), /expected does not match/u);
});

void test('the gates bring no new issue for the candidate without read.window', () => {
  const base = financeiro();
  const { edited } = removeReadWindow(base);
  const merged = overlayNrpEdits(base, [{ mode: 'model', kind: 'ontology', artifact: { files: edited.files } }]);
  assert.deepEqual(Object.keys(extratoOf(merged).capabilities as object), ['read.mdmRecord', 'rebuild']);
  const issues = classifyNrpGateIssues(
    checkNrpGates(base, NRP_ARTIFACT_KINDS, []),
    checkNrpGates(merged, NRP_ARTIFACT_KINDS, []),
  );
  assert.deepEqual(nrpFreshIssues(issues), []);
});
