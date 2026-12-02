/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/externalReference.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { withNs5LifecycleForm } from '/_102035_/l2/solution/helpers/ontologyLifecycleForm.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

void test('l4_p4_248: the external entity prompt says its record.fields has the reference, once, right after the view item', () => {
  const prompt = withNs5LifecycleForm(readFileSync(path.join(HERE, 'promptEntity.md'), 'utf8'));
  const view = '- `record.fields` is that view. There are no table columns, no index, no `uniqueKeys`.';
  const added = '- `record.fields` always has the reference the outside system gives to the record — the value a field of this module keeps to point at it — even when no screen shows it. That reference is `type: "string"`, kept exactly as the outside system gives it.';
  assert.equal(prompt.split(added).length - 1, 1);
  const at = prompt.indexOf(view);
  assert.ok(at >= 0);
  assert.ok(prompt.slice(at + view.length).trimStart().startsWith(added));
});

void test('l4_p4_251: the external entity prompt says the fields are named as the outside system delivers them, once, after the reference item', () => {
  const prompt = withNs5LifecycleForm(readFileSync(path.join(HERE, 'promptEntity.md'), 'utf8'));
  const before = 'That reference is `type: "string"`, kept exactly as the outside system gives it.';
  const added = '- The fields of an outside record are named as the outside system delivers them, from the list of what its operations return; a field it does not deliver is not a field of the record.';
  assert.equal(prompt.split(added).length - 1, 1);
  const at = prompt.indexOf(before);
  assert.ok(at >= 0);
  assert.ok(prompt.slice(at + before.length).trimStart().startsWith(added));
});
