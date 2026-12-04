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
import { createImproveRepairStep } from '/_102035_/l2/agentImproveSolution/helpers/retryStep.js';
import { AGENT_DIR, MODULE, fixtureSourcePrompt, installImproveHost, recordedAnswer } from '/_102035_/l2/agentImproveSolution/fixtures/nodejsImproveHost.js';
import {
  IMPROVE_SUGGESTIONS_TOOL,
  buildImproveSuggestionsTool,
  createMoscow30Step,
  readMoscowArgs,
} from '/_102035_/l2/agentImproveSolution/steps/moscow30/moscow30.js';
import {
  checkImproveSuggestions,
  normalizeQuoteText,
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

/** The step the engine would run after the first attempt was refused: the planted repair step, with an id. */
function repairStepOf(intents: mls.msg.AgentIntent[]): mls.msg.AIAgentStep {
  const steps = planted(intents);
  assert.equal(steps.length, 1);
  return { ...agentStep(steps[0]), stepId: 9 };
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
  assert.equal(ready.humanPrompt.includes('Deterministic repair'), false);
});

void test('the before hook of a repair step carries the feedback and the refused items', async () => {
  installImproveHost();
  const repair = { ...createImproveRepairStep('moscow30', {
    moduleName: MODULE, direction: DIRECTION, repairAttempt: 1, gateFeedback: 'The previous answer was refused:\n- IMPROVE_QUOTE: x', previous: '[{"title":"kept"}]', priorCalls: [],
  }, 'Suggest improvements'), stepId: 9 };
  assert.equal(repair.planning?.planId, 'moscow30-repair-1');
  const ready = (await beforePromptStep(META, taskContext(), parent(), repair, 5))[0] as mls.msg.AgentIntentPromptReady;
  assert.equal(ready.type, 'prompt_ready');
  assert.match(ready.humanPrompt, /## Deterministic repair required\nThe previous answer was refused:\n- IMPROVE_QUOTE: x/u);
  assert.match(ready.humanPrompt, /## Previous answer, first items; keep what was fine\n\[\{"title":"kept"\}\]/u);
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

void test('accepted: 4 suggestions with valid bases, a quote that differs only in case and spaces, musts only from request or essential', async () => {
  installImproveHost();
  const intents = await afterPromptStep(META, taskContext(), parent(), answered(attempt0(), recordedAnswer('accepted')), 4);
  const steps = planted(intents);
  assert.deepEqual(steps.map(step => step.planning?.planId), ['moscow30-done', 'write40'], 'the anchor, then the step that writes');
  assert.deepEqual(agentStep(steps[1]).planning?.dependsOn, ['moscow30-done']);
  assert.equal(agentStep(steps[1]).prompt, INVOCATION);
  const done = resultOf(steps[0]);
  const list = done.suggestions as ImproveSuggestion[];
  assert.equal(list.length, 4);
  assert.deepEqual(list.map(item => item.priority), ['must', 'must', 'should', 'could']);
  assert.deepEqual(list.map(item => item.basis), ['request', 'essential', 'request', 'idea']);
  for (const item of list.filter(entry => entry.priority === 'must')) assert.notEqual(item.basis, 'idea');
  assert.equal(done.repairAttempts, 0);
  assert.equal(done.userLanguage, 'pt-BR');
  assert.equal(done.direction, DIRECTION);
  // The step is cleaned afterwards, so the model lines are in the anchor.
  assert.ok((done.calls as string[]).some(line => line.startsWith('provider: collab-llm model:model-x alias:reasoning_max') && !line.includes('user:')));
  const status = lastStatus(intents);
  assert.equal(status.status, 'completed');
  assert.equal(status.stepId, 7);
  assert.equal(status.cleaner, 'input_output');
});

void test('an invented requestQuote goes to the repair with the feedback; the repair answer is accepted', async () => {
  installImproveHost();
  const first = await afterPromptStep(META, taskContext(), parent(), answered(attempt0(), recordedAnswer('invented_quote')), 4);
  assert.equal(lastStatus(first).status, 'completed');
  assert.equal(lastStatus(first).cleaner, 'input', 'the input (the whole context) goes, the refused answer stays');
  const repair = repairStepOf(first);
  assert.equal(repair.planning?.planId, 'moscow30-repair-1');
  const args = readMoscowArgs(repair.prompt, 102047);
  assert.equal(args.repairAttempt, 1);
  assert.equal(args.invocation.moduleName, MODULE);
  assert.match(args.gateFeedback, /IMPROVE_QUOTE: Item 2 \("Conferencia da nota fiscal"\) has a requestQuote that is not in the request/u);
  assert.equal(args.gateFeedback.includes('IMPROVE_TOO_MANY'), false);
  assert.equal((JSON.parse(args.previous) as unknown[]).length, 3);

  const second = await afterPromptStep(META, taskContext(), parent(), answered(repair, recordedAnswer('accepted')), 5);
  const done = resultOf(planted(second)[0]);
  assert.equal(done.repairAttempts, 1);
  assert.equal((done.suggestions as unknown[]).length, 4);
  // The model of both calls is in the anchor: the refused attempt's lines travel in the repair arguments.
  assert.equal((done.calls as string[]).filter(line => line.startsWith('provider: collab-llm model:model-x')).length, 2);
  assert.equal(args.priorCalls.filter(line => line.startsWith('provider:')).length, 1);
  assert.equal(lastStatus(second).status, 'completed');
});

void test('11 items are refused; the repair gets the feedback and, at the ceiling, a second refusal fails the step', async () => {
  installImproveHost();
  const first = await afterPromptStep(META, taskContext(), parent(), answered(attempt0(), recordedAnswer('eleven_items')), 4);
  const repair = repairStepOf(first);
  const args = readMoscowArgs(repair.prompt, 102047);
  assert.match(args.gateFeedback, /IMPROVE_TOO_MANY: The list has 11 items and at most 10 are allowed/u);
  assert.equal((JSON.parse(args.previous) as unknown[]).length, 11);

  const second = await afterPromptStep(META, taskContext(), parent(), answered(repair, recordedAnswer('eleven_items')), 5);
  assert.equal(planted(second).length, 0, 'nothing is planted at the ceiling');
  const status = lastStatus(second);
  assert.equal(status.status, 'failed');
  assert.equal(status.cleaner, 'input');
  assert.match(String(status.traceMsg), /refused after 1 repair/u);
  assert.match(String(status.traceMsg), /IMPROVE_TOO_MANY/u);
});

void test('a must with basis idea is refused', async () => {
  installImproveHost();
  const intents = await afterPromptStep(META, taskContext(), parent(), answered(attempt0(), recordedAnswer('must_idea')), 4);
  const args = readMoscowArgs(repairStepOf(intents).prompt, 102047);
  assert.match(args.gateFeedback, /IMPROVE_MUST_BASIS: Item 1 \("Painel de metas"\) is must with basis idea/u);
  assert.equal(args.gateFeedback.includes('Item 2'), false);
});

void test('basis request with an empty requestQuote is refused', async () => {
  installImproveHost();
  const intents = await afterPromptStep(META, taskContext(), parent(), answered(attempt0(), recordedAnswer('empty_quote')), 4);
  const args = readMoscowArgs(repairStepOf(intents).prompt, 102047);
  assert.match(args.gateFeedback, /IMPROVE_QUOTE: Item 1 .* has basis request but an empty requestQuote/u);
});

void test('an answer that is not a list of suggestions takes the same single repair', async () => {
  installImproveHost();
  const intents = await afterPromptStep(META, taskContext(), parent(), answered(attempt0(), recordedAnswer('not_a_list')), 4);
  const args = readMoscowArgs(repairStepOf(intents).prompt, 102047);
  assert.match(args.gateFeedback, /IMPROVE_UNREADABLE/u);
  assert.equal(args.previous, '');
  const missing = await afterPromptStep(META, taskContext(), parent(), answered(attempt0(), undefined), 4);
  assert.match(readMoscowArgs(repairStepOf(missing).prompt, 102047).gateFeedback, /IMPROVE_UNREADABLE/u);
});

void test('an empty list is a valid answer; a quote on a basis other than request is dropped, not refused', async () => {
  installImproveHost();
  const empty = await afterPromptStep(META, taskContext(), parent(), answered(attempt0(), recordedAnswer('empty_list')), 4);
  assert.deepEqual(resultOf(planted(empty)[0]).suggestions, []);
  const idea = await afterPromptStep(META, taskContext(), parent(), answered(attempt0(), recordedAnswer('quote_on_idea')), 4);
  const list = resultOf(planted(idea)[0]).suggestions as ImproveSuggestion[];
  assert.equal(list.length, 1);
  assert.equal(list[0].requestQuote, '');
});

void test('the checks alone: exactly 10 passes, a quote is compared without case and repeated spaces, and the three issues come together', () => {
  const request = fixtureSourcePrompt();
  const make = (overrides: Partial<ImproveSuggestion> = {}): ImproveSuggestion => ({
    priority: 'could', title: 't', value: { gain: 'g', who: 'w', example: 'e' }, basis: 'idea', requestQuote: '', change: 'c', ...overrides,
  });
  assert.deepEqual(checkImproveSuggestions(Array.from({ length: 10 }, () => make()), request), []);
  assert.equal(normalizeQuoteText('  A  B\n\tc '), 'a b c');
  const okQuote = make({ basis: 'request', requestQuote: request.slice(10, 70).toUpperCase().replace(/ /gu, '   ') });
  assert.deepEqual(checkImproveSuggestions([okQuote], request), []);
  const all = checkImproveSuggestions([
    ...Array.from({ length: 10 }, () => make()),
    make({ basis: 'request', requestQuote: 'not in the request at all' }),
    make({ priority: 'must', basis: 'idea' }),
  ], request);
  assert.deepEqual(all.map(issue => issue.code).sort(), ['IMPROVE_MUST_BASIS', 'IMPROVE_QUOTE', 'IMPROVE_TOO_MANY']);
  assert.equal(readImproveSuggestions({ suggestions: [{ priority: 'urgent' }] }).ok, false);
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
  assert.deepEqual(Object.keys(itemProps).sort(), ['basis', 'change', 'priority', 'requestQuote', 'title', 'value']);
  assert.deepEqual((itemProps.priority as Json).enum, ['must', 'should', 'could', 'wont']);
  assert.deepEqual((itemProps.basis as Json).enum, ['request', 'essential', 'idea']);
  assert.equal('minLength' in (itemProps.requestQuote as Json), false, 'requestQuote may be empty');
  assert.equal('maxItems' in item, false, 'the limit of 10 is the check, not a keyword the provider may refuse');
});
