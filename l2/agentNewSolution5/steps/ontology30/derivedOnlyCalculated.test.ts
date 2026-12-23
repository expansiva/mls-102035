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
  const added = 'A column whose value is calculated from other data when the row is read is `derived: true`; its `description` says the calculation, and it is never stored. Every field also says who fills it: `filledBy: "module"` when the module\'s own flow writes the value and the user never sends it — its `description` says when — and `"person"` otherwise.';
  assert.equal(prompt.split(added).length - 1, 1);
  // Followed by where a system value comes from (l4_p4_414) and by the value an act changes (l4_p4_419), then the paragraph about columns, where the old sentence was.
  const source = 'A value the system fills says in its `description` where it comes from: the session, the moment of the act, another record, or a calculation. If nothing in the module or in the platform gives that value, the person informs it or the field does not exist.';
  const rest = prompt.slice(prompt.indexOf(added) + added.length).trimStart();
  assert.ok(rest.startsWith(source));
  const act = 'A value that changes because of an act of a person, such as taking a record out of use and bringing it back, is `"person"`, even when she does not type it.';
  const afterSource = rest.slice(source.length).trimStart();
  assert.ok(afterSource.startsWith(act));
  // l4_p4_420 ends the paragraph with who picks a reference, and adds one on being in use before the columns.
  const picked = 'A reference to a record that a person picks, or that she is working on when she acts, is `"person"`; it is `"module"` only when it comes from the session or from another record without her choosing. A value that a capability gives, such as a number in sequence, needs that capability in `capabilities`.';
  const inUse = 'Whether a record is in use is one `boolean` field. A calculated value with a list of values says which one applies in every case, including for a record out of use.';
  // l4_p4_421 ends it with who did something.
  const who = 'Who did something (opened, closed, canceled) points at the person\'s `role` when the plan has one. When it has none, it is a `string` filled by the module with the name of the person in the session; never a `record` to something the plan does not declare.';
  // l4_p4_427 adds the lower bound of a value, in its own paragraph.
  const bound = 'An amount, a price, a quantity or a discount that makes no sense below zero has `min: 0`. What is counted in whole units is `integer`, with `min: 1` when zero makes no sense; when a fraction is accepted, the `description` says so.';
  assert.ok(afterSource.slice(act.length).startsWith(` ${picked} ${who}\n\n${bound}\n\n${inUse}\n\nA field is a **column** only when`));
  for (const old of [
    'A column the system fills — the number `sequence.next` issues, the moment the row is created or received — is',
    'The moment or the data of something that happened',
    'the id names that',
  ]) assert.equal(prompt.includes(old), false);
});
