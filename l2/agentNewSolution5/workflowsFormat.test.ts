/// <mls fileReference="_102035_/l2/agentNewSolution5/workflowsFormat.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { buildNs5WorkflowsTool } from '/_102035_/l2/agentNewSolution5/steps/workflows50/agentNs5Workflows.js';
import { createStrictArtifactTool } from '/_102035_/l2/solution/lib.js';

type Json = Record<string, unknown>;

interface StrictModule {
  toStrictToolParameters(schema: Json): Json | null;
  toAnthropicStrictToolParameters(schema: Json): Json | null;
}

async function strictForms(tool: mls.msg.LLMTool): Promise<string[]> {
  const strict = await import(new URL('../../../../collab-workspace/collab-llm/src/helpers/strictToolSchema.ts', import.meta.url).href) as StrictModule;
  const parameters = tool.function.parameters as unknown as Json;
  const forms = [parameters, strict.toStrictToolParameters(parameters), strict.toAnthropicStrictToolParameters(parameters)];
  forms.forEach(form => assert.ok(form, 'strict form'));
  return forms.map(form => JSON.stringify(form));
}

void test('l4_p4_510: the processes format goes to the LLM without maxItems and without lookahead', async () => {
  const schema = JSON.parse(readFileSync(new URL('./schemas/workflows.schema.json', import.meta.url), 'utf8')) as Json;
  for (const text of await strictForms(buildNs5WorkflowsTool(schema, createStrictArtifactTool))) {
    assert.equal(text.includes('"maxItems"'), false, text);
    assert.equal(/\(\?=|\(\?!|\(\?</u.test(text), false, text);
  }
});
