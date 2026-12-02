/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/derivedOnlyCalculated.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { withNs5LifecycleForm } from '/_102035_/l2/solution/helpers/ontologyLifecycleForm.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

void test('l4_p4_253: derived is only the value calculated on read; the moment of an event is an ordinary optional field with a rule that names the operation; the old sentence is gone', () => {
  const prompt = withNs5LifecycleForm(readFileSync(path.join(HERE, 'promptEntity.md'), 'utf8'));
  const added = 'A column whose value is calculated when the row is read, from other data, is `derived: true`, and its `description` says the calculation; so is the number `sequence.next` issues. The moment or the data of something that happened — when a bot was paused, when it was checked, the last message of a conversation, when a row was written — is an ordinary field, `required: false` when not every row has it, that no action asks of a person. A rule of the module says when the system fills it: its id goes in the `rules` of the entity, and in the `ruleRefs` of the transition that writes it; when an arrival or a process writes it, the id names that operation. The rules step writes the text and keeps the id.';
  assert.equal(prompt.split(added).length - 1, 1);
  // Right before the paragraph about columns, where the old sentence was.
  assert.ok(prompt.slice(prompt.indexOf(added) + added.length).trimStart().startsWith('A field is a **column** only when'));
  const old = 'A column the system fills — the number `sequence.next` issues, the moment the row is created or received — is';
  assert.equal(prompt.includes(old), false);
});
