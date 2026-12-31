/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/editFormat.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { buildNrpEditTool, NrpEditRefusal, normalizeNrpEdit, type NrpFileScope } from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';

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

void test('l4_p4_510: the edit format goes to the LLM without maxItems, and 41 operations are still refused', async () => {
  for (const text of await strictForms(buildNrpEditTool())) assert.equal(text.includes('"maxItems"'), false, text);
  const operations = Array.from({ length: 41 }, () => ({}));
  assert.throws(
    () => normalizeNrpEdit('rules', { operations }, { files: [] } as unknown as NrpFileScope),
    (error: unknown) => error instanceof NrpEditRefusal && /more than 40 operations/u.test(error.message),
  );
});
