/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/edit30/campoQueSobra.test.ts" enhancement="_blank" />

/**
 * l4_p4_301: `normalizeNrpEdit` refuses, with the path, a key the type of the object does not declare (the `states` of the process of the
 * registration run, the `from` of the trigger of the repository run) and a field `type` outside the union (`json`), and writes
 * `required: false` as no key. The scope is the one of l4_p4_296: only what the edit wrote; a defect the base already had is not the answer's,
 * and the repair of the gate (`wholeFile`) sees the whole file.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { NrpEditRefusal, normalizeNrpEdit, type NrpFileScope } from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import type { NrpArtifactKind } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';
import { extractNs4ClassicJsonObject } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';

type Json = Record<string, any>;
const HERE = dirname(fileURLToPath(import.meta.url));
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const CASES = JSON.parse(readFileSync(join(HERE, 'fixtures/campoQueSobra/cases.json'), 'utf8')) as { trigger: { base: Json; operation: Json; expected: string }; entity: { base: Json } };
// The workflows file of the registration run (l4_p4_293), as the candidate holds it: its process carries `states`.
const STATES = JSON.parse(extractNs4ClassicJsonObject(readFileSync(join(HERE, 'fixtures/campoQueSobra/inscricaoEventoWorkflows.defs.ts.txt'), 'utf8'))) as Json;

function scopeOf(id: string, base: Json): NrpFileScope {
  return { present: [id], creates: [], files: [{ id, artifact: base }] };
}

const edit = (kind: NrpArtifactKind, id: string, base: Json, operation: Json, wholeFile = false) =>
  normalizeNrpEdit(kind, { operations: [{ file: id, reason: 'r', expected: null, ...operation }] }, scopeOf(id, base), { wholeFile });

function refusalOf(run: () => unknown): NrpEditRefusal {
  try { run(); } catch (error) {
    assert.ok(error instanceof NrpEditRefusal, String(error));
    return error;
  }
  throw new assert.AssertionError({ message: 'the answer was accepted' });
}

void test('the `states` the model wrote in the process of the registration run is refused with the path', () => {
  const base = clone(STATES);
  const states = base.processes[0].states;
  assert.ok(Array.isArray(states) && states.length === 3, 'the fixture is the file of the run');
  delete base.processes[0].states;
  const refusal = refusalOf(() => edit('workflows', 'workflows', base, { op: 'add', pointer: '/processes/0/states', value: states }));
  assert.ok(refusal.message.startsWith('workflows.processes[0].states is not a field of Ns5WorkflowProcess. Allowed: processId, title,'), refusal.message);
  assert.equal(refusal.message.split('\n').length, 1);
});

void test('the `from` the repair put on the trigger of the repository run is refused with the path', () => {
  const { base, operation, expected } = CASES.trigger;
  const refusal = refusalOf(() => edit('workflows', 'workflows', base, operation));
  assert.ok(refusal.message.startsWith(`${expected}. Allowed: kind, schedule, event, actorRef.`), refusal.message);
  const fixed = edit('workflows', 'workflows', base, { ...operation, value: { kind: 'event', event: 'repoHost.repositoryChanged' } });
  assert.deepEqual(fixed.files[0].artifact.processes[0].trigger, { kind: 'event', event: 'repoHost.repositoryChanged' });
});

void test('a key that was already in the file is not the answer\'s; the repair of the gate sees the whole file', () => {
  const operation = { op: 'set', pointer: '/processes/0/title', expected: STATES.processes[0].title, value: 'Promote the first waitlisted registration' };
  assert.equal(edit('workflows', 'workflows', STATES, operation).files.length, 1, 'the edit step takes the file as it is on disk');
  const whole = refusalOf(() => edit('workflows', 'workflows', STATES, operation, true));
  assert.ok(whole.message.startsWith('workflows.processes[0].states is not a field of Ns5WorkflowProcess'), whole.message);
});

void test('a field `type: "json"` in an edit is refused with the path; a type of the union is accepted', () => {
  const field = { type: 'json', required: true, title: 'Catalog item', description: 'The whole item.' };
  const operation = { op: 'add', pointer: '/record/fields/details/fields/catalogItem', value: field };
  const refusal = refusalOf(() => edit('ontology', 'Tool', CASES.entity.base, operation));
  assert.equal(refusal.message.split('\n')[0].split(' Allowed: ')[0], 'ontology.Tool.record.fields.details.fields.catalogItem.type "json" is not a field type.');
  const accepted = edit('ontology', 'Tool', CASES.entity.base, { ...operation, value: { ...field, type: 'object' } });
  assert.equal(accepted.files[0].artifact.record.fields.details.fields.catalogItem.type, 'object');
});

void test('`required: false` in an edit comes out as no key, without a refusal', () => {
  const added = edit('ontology', 'Tool', CASES.entity.base, {
    op: 'add', pointer: '/record/fields/details/fields/summary', value: { type: 'string', required: false, title: 'Summary' },
  }).files[0].artifact.record.fields.details.fields;
  assert.deepEqual(added.summary, { type: 'string', title: 'Summary' });
  const turnedOff = edit('ontology', 'Tool', CASES.entity.base, {
    op: 'set', pointer: '/record/fields/details/fields/name/required', expected: true, value: false,
  }).files[0].artifact.record.fields.details.fields;
  assert.deepEqual(turnedOff.name, { type: 'string', title: 'Name' }, 'the field that was required is optional now: no key');
  // It is the field of the edit that is normalized: `legacy` already said `required: false` in the base and the edit does not touch it.
  assert.deepEqual(added.legacy, { type: 'string', required: false, title: 'Legacy' });
  const wholeFile = edit('ontology', 'Tool', CASES.entity.base, {
    op: 'add', pointer: '/record/fields/details/fields/summary', value: { type: 'string', required: false },
  }, true).files[0].artifact.record.fields.details.fields;
  assert.equal('required' in wholeFile.summary, false);
});

void test('an edit that only says `required: false` where the field already has no `required` leaves the file as it is', () => {
  const base = clone(CASES.entity.base);
  base.record.fields.details.fields.legacy = { type: 'string', title: 'Legacy' };
  const result = edit('ontology', 'Tool', base, { op: 'add', pointer: '/record/fields/details/fields/legacy/required', value: false });
  assert.deepEqual(result.files, []);
});
