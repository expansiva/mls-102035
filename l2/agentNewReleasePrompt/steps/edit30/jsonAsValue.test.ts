/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/edit30/jsonAsValue.test.ts" enhancement="_blank" />

/**
 * l4_p4_279 (P-A): the edit tool takes `value` and `expected` as JSON values, not as text that contains JSON.
 * No model is called: the refused operation lists of real New Release runs are rebuilt in the new form and applied.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { lintToolSchema } from '/_102025_/l2/toolSchemaLint.js';
import { NRP_REPAIR_SYSTEM_PROMPT, buildNrpRepairTool } from '/_102035_/l2/agentNewReleasePrompt/helpers/releaseGate.js';
import {
  NRP_EDIT_SCHEMA,
  NRP_EDIT_SYSTEM_PROMPT,
  NrpEditRefusal,
  buildNrpEditTool,
  normalizeNrpEdit,
  type NrpFileScope,
} from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import { unwrapNs4FlexibleWorkerPayload } from '/_102035_/l2/solution/helpers/ns4WorkerTools.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

interface OldOperation { file: string; op: string; pointer: string; expectedJson: string; valueJson: string; reason: string }

function readRefused(name: string): { reason: string; raw: { operations: OldOperation[] } } {
  return JSON.parse(readFileSync(path.join(HERE, 'fixtures/jsonAsValue', name), 'utf8')) as { reason: string; raw: { operations: OldOperation[] } };
}

function itemSchema(schema: Record<string, unknown>): { required: string[]; properties: Record<string, Record<string, unknown>> } {
  const operations = (schema.properties as Record<string, { items: unknown }>).operations;
  return operations.items as { required: string[]; properties: Record<string, Record<string, unknown>> };
}

void test('the broken form cannot be produced: the schema has value and expected as any JSON value, in both tools', () => {
  for (const tool of [buildNrpEditTool(), buildNrpRepairTool()]) {
    assert.equal(lintToolSchema(JSON.stringify(tool.function.parameters)), null);
    const parameters = tool.function.parameters as { properties: { result: Record<string, unknown> } };
    const item = itemSchema(parameters.properties.result);
    assert.deepEqual(item.required, ['file', 'op', 'pointer', 'expected', 'value', 'reason']);
    assert.equal('valueJson' in item.properties, false);
    assert.equal('expectedJson' in item.properties, false);
    for (const name of ['value', 'expected']) {
      assert.notEqual(item.properties[name].type, 'string', `${name} is not text`);
      assert.equal('type' in item.properties[name], false, `${name} takes any JSON value`);
      assert.equal('maxLength' in item.properties[name], false);
    }
  }
  const item = itemSchema(NRP_EDIT_SCHEMA);
  assert.deepEqual(Object.keys(item.properties), ['file', 'op', 'pointer', 'expected', 'value', 'reason']);
});

void test('the flexible wrapper hands value and expected through unchanged, whatever JSON they carry', () => {
  const operations = [
    { file: 'a', op: 'create', pointer: '', expected: null, value: { journeyId: 'a', business: { steps: [{ stepId: 's' }] } }, reason: 'r' },
    { file: 'b', op: 'set', pointer: '/x', expected: 'old text', value: 'new text', reason: 'r' },
    { file: 'c', op: 'set', pointer: '/x', expected: 3, value: [1, { label: 'none' }, null, true], reason: 'r' },
    { file: 'd', op: 'set', pointer: '/x', expected: null, value: false, reason: 'r' },
  ];
  const envelope = { type: 'flexible', result: { operations } };
  const asObject = unwrapNs4FlexibleWorkerPayload(envelope);
  const asText = unwrapNs4FlexibleWorkerPayload(JSON.stringify(envelope));
  const asToolCall = unwrapNs4FlexibleWorkerPayload({ toolName: 'submitNrpEdit', arguments: envelope });
  assert.deepEqual(asObject, { operations });
  assert.deepEqual(asText, { operations });
  assert.deepEqual(asToolCall, { operations });
});

void test('the system prompts speak of value and expected as JSON values and no longer of JSON text', () => {
  for (const prompt of [NRP_EDIT_SYSTEM_PROMPT, NRP_REPAIR_SYSTEM_PROMPT]) {
    assert.equal(/valueJson|expectedJson/u.test(prompt), false);
    assert.equal(/empty string/iu.test(prompt), false);
    assert.equal(/not the file/u.test(prompt), false, 'the old sentence that contradicted create is gone');
    assert.match(prompt, /operations is a list of \{file, op, pointer, expected, value, reason\}/u);
    assert.match(prompt, /Use null for expected or value when it does not apply/u);
    assert.match(prompt, /not a text that contains JSON/u);
    assert.match(prompt, /read for set and remove/u);
  }
  assert.match(NRP_EDIT_SYSTEM_PROMPT, /value is the whole new file as an object/u);
  assert.match(NRP_REPAIR_SYSTEM_PROMPT, /for create it is the whole new file as an object/u);
});

void test('an operation in the old form (valueJson / expectedJson) is refused: value and expected are missing', () => {
  const scope: NrpFileScope = { present: ['rules'], creates: [], files: [{ id: 'rules', artifact: { rules: [] } }] };
  const old = { file: 'rules', op: 'add', pointer: '/rules/-', expectedJson: '', valueJson: '{"ruleId":"r","description":"d"}', reason: 'old form' };
  assert.throws(() => normalizeNrpEdit('rules', { operations: [old] }, scope), (error: unknown) => {
    assert.ok(error instanceof NrpEditRefusal);
    assert.match(error.message, /Edit operation expected is required \(null when it does not apply\)/u);
    assert.equal(/must be JSON text/u.test(error.message), false);
    return true;
  });
  const onlyValue = { file: 'rules', op: 'add', pointer: '/rules/-', expected: null, valueJson: '{"ruleId":"r","description":"d"}', reason: 'half old' };
  assert.throws(() => normalizeNrpEdit('rules', { operations: [onlyValue] }, scope), /Edit operation value is required/u);
});

void test('case A (two journeys of one actor, one closing brace missing in the text): the new form applies and creates both journey files and the index entries', () => {
  const refused = readRefused('comanda-refused.json');
  assert.equal(refused.reason, 'Edit operation valueJson must be JSON text.');
  const [createFirst, createSecond, setIndex] = refused.raw.operations;
  assert.deepEqual([createFirst.op, createSecond.op, setIndex.op], ['create', 'create', 'set']);
  // The old text ended one `}` short in both `create` operations; the new form has no text to get wrong.
  for (const operation of [createFirst, createSecond]) {
    assert.throws(() => JSON.parse(operation.valueJson), SyntaxError);
    assert.doesNotThrow(() => JSON.parse(`${operation.valueJson}}`), 'with the missing brace the same text is the journey file');
  }
  const asValue = (operation: OldOperation) => ({
    file: operation.file,
    op: operation.op,
    pointer: operation.pointer,
    expected: operation.expectedJson === '' ? null : JSON.parse(operation.expectedJson) as unknown,
    value: JSON.parse(operation.op === 'create' ? `${operation.valueJson}}` : operation.valueJson) as unknown,
    reason: operation.reason,
  });
  const operations = refused.raw.operations.map(asValue);
  const before = JSON.parse(setIndex.expectedJson) as unknown;
  const scope: NrpFileScope = {
    present: ['index'],
    creates: ['manageTables', 'manageMenuItems'],
    files: [{ id: 'index', artifact: { schemaVersion: '2026-09-10-ns5-journey-index-v1', moduleName: 'tabs', journeys: before } }],
  };
  const edited = normalizeNrpEdit('journeys', { operations }, scope);
  assert.deepEqual(edited.files.map(file => file.id).sort(), ['index', 'manageMenuItems', 'manageTables']);
  const byId = new Map(edited.files.map(file => [file.id, file.artifact as Record<string, unknown>]));
  assert.deepEqual((byId.get('index')?.journeys as { journeyId: string }[]).map(row => row.journeyId), [
    'openTabAndAddItems', 'cancelTabItem', 'closeTab', 'manageTables', 'manageMenuItems',
  ]);
  for (const id of ['manageTables', 'manageMenuItems']) {
    const journey = byId.get(id) as { journeyId: string; business: { actorRef: string; steps: unknown[] } };
    assert.equal(journey.journeyId, id);
    assert.equal(journey.business.actorRef, 'gerente');
    assert.equal(journey.business.steps.length, 3);
  }
  // The value is the object that came: the same file the text described.
  assert.deepEqual(byId.get('manageTables'), JSON.parse(`${createFirst.valueJson}}`));
  // The old form is not an accepted format any more: the same three operations as they were refused now fail for the missing value.
  assert.throws(() => normalizeNrpEdit('journeys', { operations: refused.raw.operations }, scope), /Edit operation expected is required/u);
});

void test('case B (expected as plain text, not JSON text): the new form takes the text as a JSON string and applies when it matches the current value', () => {
  const refused = readRefused('mensalidades-refused.json');
  assert.equal(refused.reason, 'Edit operation expectedJson must be JSON text.');
  const [old] = refused.raw.operations;
  assert.equal(old.op, 'set');
  assert.equal(old.pointer, '/grants/2/disclosure/description');
  assert.throws(() => JSON.parse(old.expectedJson), SyntaxError, 'the old text had no quotes');
  const scope: NrpFileScope = {
    present: ['access'],
    creates: [],
    files: [{
      id: 'access',
      artifact: {
        schemaVersion: 'v',
        moduleName: 'gym',
        grants: [
          { grantId: 'g0', disclosure: { title: 't0', description: 'd0' } },
          { grantId: 'g1', disclosure: { title: 't1', description: 'd1' } },
          { grantId: 'gerenciaEstatisticaPayment', disclosure: { title: 'Total received', description: old.expectedJson } },
        ],
      },
    }],
  };
  // The text is the value: no quoting, no parsing.
  const operation = { file: old.file, op: old.op, pointer: old.pointer, expected: old.expectedJson, value: old.valueJson, reason: old.reason };
  const edited = normalizeNrpEdit('access', { operations: [operation] }, scope);
  const grants = (edited.files[0].artifact as { grants: { disclosure: { title: string; description: string } }[] }).grants;
  assert.equal(grants[2].disclosure.description, old.valueJson);
  assert.equal(grants[2].disclosure.title, 'Total received');
  assert.throws(() => normalizeNrpEdit('access', { operations: [{ ...operation, expected: 'another text' }] }, scope), /expected does not match the current value at \/grants\/2\/disclosure\/description/u);
});

void test('case C (RECONSTRUCTED from the error message "Edit operation valueJson must be JSON text" on a rules edit; the raw text is gone): an add on rules with an object value applies', () => {
  const scope: NrpFileScope = {
    present: ['rules'],
    creates: [],
    files: [{ id: 'rules', artifact: { schemaVersion: 'v', moduleName: 'purchases', rules: [{ ruleId: 'existing', description: 'An existing rule.' }] } }],
  };
  const operation = {
    file: 'rules',
    op: 'add',
    pointer: '/rules/-',
    expected: null,
    value: { ruleId: 'receivedNeedsOrder', description: 'A purchase can be received only when it has an approved order.' },
    reason: 'Add the rule the request asks for.',
  };
  const edited = normalizeNrpEdit('rules', { operations: [operation] }, scope);
  const rules = (edited.files[0].artifact as { rules: { ruleId: string }[] }).rules;
  assert.deepEqual(rules.map(rule => rule.ruleId), ['existing', 'receivedNeedsOrder']);
});

void test('null is how a field says it does not apply: expected is read for set and remove, value for set, add and create', () => {
  const thing = () => ({ entityId: 'Thing', schemaVersion: 'v', displayField: 'name', note: null as unknown, tags: ['a'] as unknown[] });
  const scope: NrpFileScope = { present: ['Thing'], creates: ['Fresh'], files: [{ id: 'Thing', artifact: thing() }] };
  const read = (operation: Record<string, unknown>) => normalizeNrpEdit('ontology', { operations: [{ file: 'Thing', pointer: '', reason: 'r', ...operation }] }, scope);
  const only = (result: ReturnType<typeof read>) => result.files.find(file => file.id === 'Thing')?.artifact as Record<string, unknown>;

  // set: a null expected matches a current value that is null, and replaces it.
  assert.equal(only(read({ op: 'set', pointer: '/note', expected: null, value: 'now text' })).note, 'now text');
  // set: a null expected does not match a current value that is not null.
  assert.throws(() => read({ op: 'set', pointer: '/tags', expected: null, value: [] }), /expected does not match the current value at \/tags/u);
  // set: a null value is written (a legitimate value, not "does not apply").
  assert.deepEqual(only(read({ op: 'set', pointer: '/tags/0', expected: 'a', value: null })).tags, [null]);
  // add: expected is ignored, whatever it carries.
  assert.deepEqual(only(read({ op: 'add', pointer: '/tags/-', expected: { ignored: true }, value: 'b' })).tags, ['a', 'b']);
  assert.deepEqual(only(read({ op: 'add', pointer: '/tags/-', expected: null, value: 'b' })).tags, ['a', 'b']);
  // remove: value is ignored, whatever it carries.
  assert.deepEqual(only(read({ op: 'remove', pointer: '/tags/0', expected: 'a', value: { ignored: true } })).tags, []);
  assert.deepEqual(only(read({ op: 'remove', pointer: '/tags/0', expected: 'a', value: null })).tags, []);
  // remove: expected is still checked.
  assert.throws(() => read({ op: 'remove', pointer: '/tags/0', expected: null, value: null }), /expected does not match/u);
  // create: expected is ignored; value is the whole file.
  const created = normalizeNrpEdit('ontology', {
    operations: [{ file: 'Fresh', op: 'create', pointer: '', expected: 'ignored', value: { entityId: 'Fresh', schemaVersion: 'v', displayField: 'name' }, reason: 'r' }],
  }, scope);
  assert.equal((created.files[0].artifact as { entityId: string }).entityId, 'Fresh');
});

void test('the size limit is on the JSON value, with the same message as before', () => {
  const scope: NrpFileScope = { present: ['rules'], creates: [], files: [{ id: 'rules', artifact: { rules: [] } }] };
  const big = { ruleId: 'r', description: 'x'.repeat(6000) };
  assert.throws(() => normalizeNrpEdit('rules', { operations: [{ file: 'rules', op: 'add', pointer: '/rules/-', expected: null, value: big, reason: 'r' }] }, scope), /Edit operation value is longer than 6000 characters/u);
  assert.throws(() => normalizeNrpEdit('rules', { operations: [{ file: 'rules', op: 'remove', pointer: '/rules/0', expected: big, value: null, reason: 'r' }] }, scope), /Edit operation expected is longer than 6000 characters/u);
});
