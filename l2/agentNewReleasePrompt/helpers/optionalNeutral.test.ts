/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/helpers/optionalNeutral.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { NRP_EDIT_SCHEMA } from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import { NRP_TRIAGE_SCHEMA } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';
import { optionalNeutralClassification, optionalNeutralNamesOf } from '/_102035_/l2/solution/helpers/ns4WorkerTools.js';

void test('l4_p4_247: every optional closed value of the prompt edit schemas is classified', () => {
  const listed = optionalNeutralClassification();
  for (const schema of [NRP_TRIAGE_SCHEMA, NRP_EDIT_SCHEMA]) {
    const names = optionalNeutralNamesOf(schema);
    assert.deepEqual(names.unclassified, [], 'an optional closed value is in neither list');
    for (const name of names.optional) assert.ok(listed.optional.includes(name), name);
    for (const name of names.required) assert.ok(listed.required.includes(name), name);
    for (const name of names.original) assert.ok(listed.original.includes(name), name);
  }
});
