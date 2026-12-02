/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/helpers/optionalNeutral.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { NRP_EDIT_SCHEMA } from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import { NRP_TRIAGE_SCHEMA } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';
import { createNs4FlexibleWorkerTool, optionalClosedWithoutNeutral } from '/_102035_/l2/solution/helpers/ns4WorkerTools.js';

const SENTENCE = 'An optional property with a "none" value takes "none" when nothing in the request asks for another value.';

void test('l4_p4_246: the tools of the prompt edit carry the neutral on every optional closed value', () => {
  for (const schema of [NRP_TRIAGE_SCHEMA, NRP_EDIT_SCHEMA]) {
    const tool = createNs4FlexibleWorkerTool('submit', 'Submit the artifact.', schema);
    assert.equal(tool.function.description.endsWith(SENTENCE), true);
    const parameters = tool.function.parameters as { properties: { result: Record<string, unknown> }; $defs?: Record<string, unknown> };
    const artifact = structuredClone(parameters.properties.result);
    if (parameters.$defs) artifact.$defs = structuredClone(parameters.$defs);
    assert.deepEqual(optionalClosedWithoutNeutral(artifact), []);
  }
});
