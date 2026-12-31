/// <mls fileReference="_102035_/l2/solution/testing/strictFormats.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { readImproveSuggestions } from '/_102035_/l2/agentImproveSolution/steps/moscow30/gate.js';
import { buildNs5AccessStatTool, parseNs5AccessStatPayload } from '/_102035_/l2/solution/gates/accessStat/judge.js';
import { createStrictArtifactTool } from '/_102035_/l2/solution/lib.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const L2 = path.resolve(HERE, '../..');

type Json = Record<string, unknown>;

interface StrictModule {
  toStrictToolParameters(schema: Json): Json | null;
  toAnthropicStrictToolParameters(schema: Json): Json | null;
}

const LOOKAHEAD = /\(\?=|\(\?!|\(\?</u;

function readSchema(relative: string): Json {
  return JSON.parse(readFileSync(path.join(L2, relative), 'utf8')) as Json;
}

function parametersOf(tool: mls.msg.LLMTool): Json {
  return tool.function.parameters as unknown as Json;
}

void test('the judge, ideas and review formats, as they go to the LLM, carry no maxItems and no lookahead', async () => {
  const tools: Array<[string, Json]> = [
    ['accessStat', parametersOf(buildNs5AccessStatTool(createStrictArtifactTool))],
    ['suggestions', parametersOf(createStrictArtifactTool('submitImproveSuggestions', 'suggestions', readSchema('agentImproveSolution/schemas/suggestions.schema.json')))],
    ['review20', parametersOf(createStrictArtifactTool('submitReview20', 'review', readSchema('agentReviewSolution/schemas/review20.schema.json')))],
  ];
  const strict = await import(new URL('../../../../../collab-workspace/collab-llm/src/helpers/strictToolSchema.ts', import.meta.url).href) as StrictModule;
  for (const [name, parameters] of tools) {
    const openAi = strict.toStrictToolParameters(parameters);
    const anthropic = strict.toAnthropicStrictToolParameters(parameters);
    assert.ok(openAi, `${name} OpenAI strict form`);
    assert.ok(anthropic, `${name} Anthropic strict form`);
    for (const [label, form] of [['parameters', parameters], ['openai', openAi], ['anthropic', anthropic]] as const) {
      const text = JSON.stringify(form);
      assert.equal(text.includes('"maxItems"'), false, `${name} ${label} maxItems`);
      assert.equal(LOOKAHEAD.test(text), false, `${name} ${label} lookahead`);
    }
  }
});

void test('21 access items and 11 suggestions are kept', () => {
  const items = Array.from({ length: 21 }, (_, index) => ({
    actorRef: `actor${index}`,
    entityRef: 'Order',
    stepRef: 'journey.step',
    title: `title ${index}`,
    description: `description ${index}`,
  }));
  assert.equal(parseNs5AccessStatPayload({ items }).length, 21);

  const suggestions = Array.from({ length: 11 }, (_, index) => ({
    key: `theme${index}`,
    priority: 'could',
    title: `title ${index}`,
    value: { gain: 'gain', who: 'who', example: 'example' },
    basis: 'idea',
    requestQuote: '',
    change: 'change',
  }));
  const read = readImproveSuggestions({ suggestions });
  assert.equal(read.ok, true);
  if (read.ok) assert.equal(read.suggestions.length, 11);

});
