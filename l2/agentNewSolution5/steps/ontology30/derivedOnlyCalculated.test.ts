/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/derivedOnlyCalculated.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { withNs5LifecycleForm } from '/_102035_/l2/solution/helpers/ontologyLifecycleForm.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

void test('l4_p4_263: derived is only the value calculated on read, never stored; every field says who fills it (filledBy); the l4_p4_253 sentence is gone', () => {
  const prompt = withNs5LifecycleForm(readFileSync(path.join(HERE, 'promptEntity.md'), 'utf8'));
  const added = 'A column whose value is calculated from other data when the row is read is `derived: true`; its `description` says the calculation, and it is never stored. Every field also says who fills it: `filledBy: "module"` when the module\'s own flow writes the value without her choosing it, from the session or from another record — its `description` says when — and `"person"` otherwise, including a reference to the record she picks or is working on when she acts.';
  assert.equal(prompt.split(added).length - 1, 1);
  // Right before the paragraph about columns, where the old sentence was.
  assert.ok(prompt.slice(prompt.indexOf(added) + added.length).trimStart().startsWith('A field is a **column** only when'));
  for (const old of [
    'A column the system fills — the number `sequence.next` issues, the moment the row is created or received — is',
    'The moment or the data of something that happened',
    'the id names that',
  ]) assert.equal(prompt.includes(old), false);
});
