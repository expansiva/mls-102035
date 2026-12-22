/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/moscow30/moscow30.test.ts" enhancement="_blank" />

// No model is called here. The answers of the model are recorded by hand in `fixtures/answers`.

import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { afterPromptStep, beforePromptStep } from '/_102035_/l2/agentImproveSolution/agentImproveSolution.js';
import { loadImproveArtifacts } from '/_102035_/l2/agentImproveSolution/helpers/artifacts.js';
import { buildImproveContext } from '/_102035_/l2/agentImproveSolution/helpers/context.js';
import { AGENT_DIR, MODULE, installImproveHost, recordedAnswer } from '/_102035_/l2/agentImproveSolution/fixtures/nodejsImproveHost.js';
import {
  IMPROVE_SUGGESTIONS_TOOL,
  buildImproveSuggestionsTool,
  createMoscow30Step,
} from '/_102035_/l2/agentImproveSolution/steps/moscow30/moscow30.js';
import {
  readImproveSuggestions,
  type ImproveSuggestion,
} from '/_102035_/l2/agentImproveSolution/steps/moscow30/gate.js';

const META = { agentName: 'agentImproveSolution' } as IAgentMeta;
const DIRECTION = 'make the module complete';
const INVOCATION = JSON.stringify({ moduleName: MODULE, direction: DIRECTION });
const TRACE = [
  'starting provider: collab-llm model: reasoning_max user:\'u1\'',
  'x-tool-strict: active - tool arguments schema-validated via collab-llm',
  'provider: collab-llm model:model-x alias:reasoning_max user:\'u1\' inputTokens:100 outputTokens:50 cost:$0.0100 llmTime: 3s',
];

function taskContext(research = 'Notes: systems of this kind keep receipts.'): mls.msg.ExecutionContext {
  const anchor = {
    type: 'result', stepId: 5, status: 'completed', interaction: null, nextSteps: [], stepTitle: 'Research done',
    result: JSON.stringify({ moduleName: MODULE, research, web: { requested: true, usedReportedByModel: true }, calls: [] }),
    planning: { planId: 'research20-done', dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
  };
  return {
    message: { threadId: 'thread', orderAt: 'order', content: '' },
    task: { PK: 'task', iaCompressed: { nextSteps: [{ type: 'agent', stepId: 1, status: 'in_progress', interaction: null, nextSteps: [anchor] }] } },
    isTest: true,
  } as unknown as mls.msg.ExecutionContext;
}

function parent(): mls.msg.AIAgentStep {
  return {
    type: 'agent', stepId: 1, interaction: null, nextSteps: [], status: 'in_progress',
    agentName: 'agentImproveSolution', stepTitle: 'Improve', prompt: '', rags: [],
    planning: { planId: 'root', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  };
}

function answered(step: mls.msg.AIAgentStep, answer: unknown): mls.msg.AIAgentStep {
  return { ...step, stepId: 7, interaction: { input: [], cost: 0, trace: TRACE, payload: [answer as mls.msg.AIPayload] } };
}

function attempt0(): mls.msg.AIAgentStep { return { ...createMoscow30Step(INVOCATION), stepId: 7 }; }

function planted(intents: mls.msg.AgentIntent[]): mls.msg.AIPayload[] {
  return (intents.filter(item => item.type === 'add-step') as mls.msg.AgentIntentAddStep[]).map(item => item.step);
}

function lastStatus(intents: mls.msg.AgentIntent[]): mls.msg.AgentIntentUpdateStatus {
  const last = intents[intents.length - 1];
  assert.equal(last.type, 'update-status');
  return last as mls.msg.AgentIntentUpdateStatus;
}

function resultOf(step: mls.msg.AIPayload): Record<string, unknown> {
  assert.equal(step.type, 'result');
  return JSON.parse((step as mls.msg.AIResultStep).result) as Record<string, unknown>;
}

function agentStep(step: mls.msg.AIPayload): mls.msg.AIAgentStep {
  assert.equal(step.type, 'agent');
  return step as mls.msg.AIAgentStep;
}

void test('the before hook asks for the suggestions with the context, the direction and the research text', async () => {
  installImproveHost();
  const ctx = taskContext('Notes: systems of this kind keep receipts.');
  const intents = await beforePromptStep(META, ctx, parent(), attempt0(), 4);
  assert.equal(intents.length, 1);
  const ready = intents[0] as mls.msg.AgentIntentPromptReady;
  assert.equal(ready.type, 'prompt_ready');
  assert.equal(ready.args, INVOCATION);
  assert.equal(ready.hookSequential, 4);
  assert.equal(ready.systemPrompt, readFileSync(join(AGENT_DIR, 'steps/moscow30/prompt.md'), 'utf8'));
  assert.equal(ready.tools?.length, 1);
  assert.equal(ready.tools?.[0].function.name, IMPROVE_SUGGESTIONS_TOOL);
  assert.deepEqual(ready.toolChoice, { type: 'function', function: { name: IMPROVE_SUGGESTIONS_TOOL } });

  const built = buildImproveContext(await loadImproveArtifacts(MODULE), { direction: DIRECTION });
  assert.ok(ready.humanPrompt.includes(built.text), 'the whole context goes in');
  assert.ok(ready.humanPrompt.includes('Notes: systems of this kind keep receipts.'));
  assert.ok(ready.humanPrompt.includes(`## Direction\n${DIRECTION}`));
});

void test('the before hook fails, asking nothing of the model, when the research anchor is missing', async () => {
  installImproveHost();
  const ctx = { message: { threadId: 'thread', orderAt: 'order', content: '' }, task: { PK: 'task', iaCompressed: { nextSteps: [] } }, isTest: true } as unknown as mls.msg.ExecutionContext;
  const intents = await beforePromptStep(META, ctx, parent(), attempt0(), 4);
  assert.equal(intents.some(item => item.type === 'prompt_ready'), false);
  const status = lastStatus(intents);
  assert.equal(status.status, 'failed');
  assert.match(String(status.traceMsg), /needs the research20-done anchor/u);
});

void test('the before hook fails, asking nothing of the model, when the module is not there', async () => {
  installImproveHost();
  const step = { ...createMoscow30Step(JSON.stringify({ moduleName: 'absentModule' })), stepId: 7 };
  const intents = await beforePromptStep(META, taskContext(), parent(), step, 1);
  assert.equal(intents.some(item => item.type === 'prompt_ready'), false);
  assert.equal(lastStatus(intents).status, 'failed');
});

void test('accepted: the recorded list is kept as it came, write40 is planted, the step is cleaned', async () => {
  installImproveHost();
  const intents = await afterPromptStep(META, taskContext(), parent(), answered(attempt0(), recordedAnswer('accepted')), 4);
  const steps = planted(intents);
  assert.deepEqual(steps.map(step => step.planning?.planId), ['moscow30-done', 'write40'], 'the anchor, then the step that writes');
  assert.deepEqual(agentStep(steps[1]).planning?.dependsOn, ['moscow30-done']);
  assert.equal(agentStep(steps[1]).prompt, INVOCATION);
  const done = resultOf(steps[0]);
  const list = done.suggestions as ImproveSuggestion[];
  const recorded = (recordedAnswer('accepted') as { result: { suggestions: ImproveSuggestion[] } }).result.suggestions;
  assert.deepEqual(list, recorded, 'nothing is judged, dropped or cleared');
  assert.equal(list.length, 4);
  assert.deepEqual(list.map(item => item.priority), ['must', 'must', 'should', 'could']);
  assert.deepEqual(list.map(item => item.basis), ['request', 'essential', 'request', 'idea']);
  assert.equal('repairAttempts' in done, false);
  assert.equal(done.userLanguage, 'pt-BR');
  assert.equal(done.direction, DIRECTION);
  // The step is cleaned afterwards, so the model lines are in the anchor.
  assert.ok((done.calls as string[]).some(line => line.startsWith('provider: collab-llm model:model-x alias:reasoning_max') && !line.includes('user:')));
  const status = lastStatus(intents);
  assert.equal(status.status, 'completed');
  assert.equal(status.stepId, 7);
  assert.equal(status.cleaner, 'input_output');
});

void test('nothing is checked in code: a quote that is not in the request and a must on an idea pass the reader as they came', async () => {
  installImproveHost();
  const base = (recordedAnswer('accepted') as { result: { suggestions: ImproveSuggestion[] } }).result.suggestions[0];
  const odd = { ...base, priority: 'must', basis: 'idea', requestQuote: 'text that is nowhere in the request' };
  const intents = await afterPromptStep(META, taskContext(), parent(), answered(attempt0(), { type: 'flexible', result: { suggestions: [odd] } }), 4);
  const list = resultOf(planted(intents)[0]).suggestions as ImproveSuggestion[];
  assert.equal(list[0].priority, 'must');
  assert.equal(list[0].requestQuote, 'text that is nowhere in the request', 'the quote is only a field: not compared, not cleared');
});

void test('an answer that is not a list of suggestions fails the step with a plain message and plants nothing: no repair', async () => {
  installImproveHost();
  for (const answer of [recordedAnswer('not_a_list'), undefined, { type: 'flexible', result: { suggestions: [{ priority: 'urgent' }] } }]) {
    const intents = await afterPromptStep(META, taskContext(), parent(), answered(attempt0(), answer), 4);
    assert.equal(planted(intents).length, 0, 'no repair step, no write40');
    assert.equal(intents.length, 1);
    const status = lastStatus(intents);
    assert.equal(status.status, 'failed');
    assert.equal(status.stepId, 7);
    assert.match(String(status.traceMsg), /^moscow30: /u);
  }
  assert.equal(readImproveSuggestions({ suggestions: [{ priority: 'urgent' }] }).ok, false);
});

void test('the gate accepts a lowerCamel key and refuses an empty key, a key that is not lowerCamel, and a key repeated in the round', () => {
  const item = {
    priority: 'could', title: 'Anexo', basis: 'idea', requestQuote: '', change: 'Campo anexo.',
    value: { gain: 'Menos.', who: 'Comprador', example: 'Uma cotacao.' },
  };
  const read = readImproveSuggestions({ suggestions: [{ ...item, key: 'requestAttachment' }, { ...item, key: 'openedBy', title: 'Quem' }] });
  assert.equal(read.ok, true);
  if (read.ok) assert.deepEqual(read.suggestions.map(entry => entry.key), ['requestAttachment', 'openedBy']);
  for (const key of ['', '  ', 'RequestAttachment', 'request-attachment', '1request', 'request_attachment']) {
    const refused = readImproveSuggestions({ suggestions: [{ ...item, key }] });
    assert.equal(refused.ok, false, key);
    if (!refused.ok) assert.match(refused.message, /lowerCamel/u);
  }
  const repeated = readImproveSuggestions({ suggestions: [{ ...item, key: 'openedBy' }, { ...item, key: 'openedBy' }] });
  assert.equal(repeated.ok, false);
  if (!repeated.ok) assert.match(repeated.message, /repeated/u);
});

void test('an empty list is a valid answer', async () => {
  installImproveHost();
  const empty = await afterPromptStep(META, taskContext(), parent(), answered(attempt0(), recordedAnswer('empty_list')), 4);
  assert.deepEqual(resultOf(planted(empty)[0]).suggestions, []);
  assert.equal(lastStatus(empty).status, 'completed');
});

void test('prompt and schema give the same definition of must, and the prompt no longer describes a journey summary', async () => {
  const prompt = readFileSync(join(AGENT_DIR, 'steps/moscow30/prompt.md'), 'utf8');
  const schema = readFileSync(join(AGENT_DIR, 'schemas/suggestions.schema.json'), 'utf8');
  const definition = 'something the person asked for in the request does not work, or comes out wrong, without the change';
  for (const text of [prompt, schema]) {
    assert.ok(text.includes(definition));
    assert.doesNotMatch(text, /request` or `essential|request or essential|kind:entity:effect/u);
  }
});

// --- the tool schema, as the providers read it -------------------------------------------------------------------------------

type Json = Record<string, unknown>;
const isJson = (value: unknown): value is Json => value !== null && typeof value === 'object' && !Array.isArray(value);

function walk(value: unknown, visit: (node: Json, where: string) => void, where = '$'): void {
  if (Array.isArray(value)) { value.forEach((item, index) => walk(item, visit, `${where}[${index}]`)); return; }
  if (!isJson(value)) return;
  visit(value, where);
  for (const [key, child] of Object.entries(value)) walk(child, visit, `${where}.${key}`);
}

interface ValidationModule {
  validateToolCallArguments(envelope: Json | null, tools: unknown[]): { valid: boolean; errors: string[] };
}

interface StrictModule {
  toStrictToolParameters(schema: Json): Json | null;
  toAnthropicStrictToolParameters(schema: Json): Json | null;
  strictIncompatibilityReason(schema: Json): string | null;
}

void test('the assembled tool schema passes the strict converter of collab-llm, with every field required', async () => {
  installImproveHost();
  const tool = await buildImproveSuggestionsTool();
  assert.equal(tool.function.name, IMPROVE_SUGGESTIONS_TOOL);
  const parameters = tool.function.parameters as unknown as Json;
  const strict = await import(new URL('../../../../../../collab-workspace/collab-llm/src/helpers/strictToolSchema.ts', import.meta.url).href) as StrictModule;

  assert.equal(strict.strictIncompatibilityReason(parameters), null);
  assert.ok(strict.toStrictToolParameters(parameters), 'the OpenAI/Azure strict form exists');
  assert.ok(strict.toAnthropicStrictToolParameters(parameters), 'the Anthropic strict form exists');

  // The converter turns an optional property into a nullable one without complaint, so "all required" is checked here.
  const seen = { objects: 0, enums: 0 };
  walk(parameters, (node, where) => {
    for (const banned of ['oneOf', 'allOf', 'not']) assert.equal(banned in node, false, `${where} uses ${banned}`);
    assert.notEqual(node.additionalProperties, true, where);
    if (isJson(node.properties)) {
      seen.objects += 1;
      assert.equal(node.additionalProperties, false, `${where} is closed`);
      assert.deepEqual([...(node.required as string[])].sort(), Object.keys(node.properties).sort(), `${where} lists every property as required`);
    }
    if ('enum' in node) {
      seen.enums += 1;
      assert.equal(node.type, 'string', `${where} declares its type`);
    }
    assert.equal('$id' in node, false, `${where} carries no $id`);
  });
  assert.ok(seen.objects >= 4, 'envelope, result, item and value');
  assert.equal(seen.enums, 2, 'priority and basis');

  const item = (((parameters.properties as Json).result as Json).properties as Json).suggestions as Json;
  const itemProps = ((item.items as Json).properties as Json);
  assert.deepEqual(Object.keys(itemProps).sort(), ['basis', 'change', 'key', 'priority', 'requestQuote', 'title', 'value']);
  assert.equal((itemProps.key as Json).pattern, '^[a-z][a-zA-Z0-9]*$');
  assert.deepEqual((itemProps.priority as Json).enum, ['must', 'should', 'could', 'wont']);
  assert.deepEqual((itemProps.basis as Json).enum, ['request', 'essential', 'idea']);
  assert.equal('minLength' in (itemProps.requestQuote as Json), false, 'requestQuote may be empty');
  assert.equal(item.maxItems, 10, 'the limit of 10 is only the maxItems of the schema');

  // The probe of maxItems: both strict forms keep it intact, on the list and nowhere else.
  const listOf = (form: Json | null): Json => (((form?.properties as Json).result as Json).properties as Json).suggestions as Json;
  assert.equal(listOf(strict.toStrictToolParameters(parameters)).maxItems, 10, 'OpenAI/Azure strict form keeps maxItems');
  assert.equal(listOf(strict.toAnthropicStrictToolParameters(parameters)).maxItems, 10, 'Anthropic strict form keeps maxItems');
  let maxItemsCount = 0;
  walk(parameters, node => { if ('maxItems' in node) maxItemsCount += 1; });
  assert.equal(maxItemsCount, 1);
});

void test('the schema refuses 11 items as the proxy validates it (ajv of collab-llm) and accepts the recorded list and 10 items', async () => {
  installImproveHost();
  const tool = await buildImproveSuggestionsTool();
  const proxy = await import(new URL('../../../../../../collab-workspace/collab-llm/src/helpers/toolArgsValidation.ts', import.meta.url).href) as ValidationModule;
  const check = (result: unknown) => proxy.validateToolCallArguments(
    { choices: [{ message: { tool_calls: [{ function: { name: IMPROVE_SUGGESTIONS_TOOL, arguments: JSON.stringify({ type: 'flexible', result }) } }] } }] },
    [tool],
  );
  const listOf = (name: string): ImproveSuggestion[] => (recordedAnswer(name) as { result: { suggestions: ImproveSuggestion[] } }).result.suggestions;

  assert.deepEqual(check({ suggestions: listOf('accepted') }), { valid: true, errors: [] });
  assert.deepEqual(check({ suggestions: [] }), { valid: true, errors: [] });
  const eleven = listOf('eleven_items');
  assert.equal(eleven.length, 11);
  assert.equal(check({ suggestions: eleven.slice(0, 10) }).valid, true, 'exactly 10 passes');
  const refused = check({ suggestions: eleven });
  assert.equal(refused.valid, false);
  assert.match(refused.errors.join('\n'), /more than 10 items/u);
  // requestQuote is required, as a string.
  const { requestQuote: _dropped, ...withoutQuote } = listOf('accepted')[1];
  assert.equal(check({ suggestions: [withoutQuote] }).valid, false);
  assert.equal(check({ suggestions: [{ ...listOf('accepted')[1], requestQuote: null }] }).valid, false);
});
