/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/research20/research20.test.ts" enhancement="_blank" />

// No model is called here. The answer of the model is recorded by hand in `fixtures/answers/research.json`.

import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { afterPromptStep, beforePromptStep } from '/_102035_/l2/agentImproveSolution/agentImproveSolution.js';
import { AGENT_DIR, MODULE, fixtureSourcePrompt, installImproveHost, recordedAnswer } from '/_102035_/l2/agentImproveSolution/fixtures/nodejsImproveHost.js';
import { createResearch20Step, type ImproveResearchResult } from '/_102035_/l2/agentImproveSolution/steps/research20/research20.js';

const META = { agentName: 'agentImproveSolution' } as IAgentMeta;
const INVOCATION = JSON.stringify({ moduleName: MODULE, direction: 'closer to the market leaders' });

function context(): mls.msg.ExecutionContext {
  return { message: { threadId: 'thread', orderAt: 'order', content: '' }, task: { PK: 'task' }, isTest: true } as mls.msg.ExecutionContext;
}

function parent(): mls.msg.AIAgentStep {
  return {
    type: 'agent', stepId: 1, interaction: null, nextSteps: [], status: 'in_progress',
    agentName: 'agentImproveSolution', stepTitle: 'Improve', prompt: '', rags: [],
    planning: { planId: 'root', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  };
}

function step(prompt = INVOCATION): mls.msg.AIAgentStep { return { ...createResearch20Step(prompt), stepId: 6 }; }

function answered(answer: unknown, trace: string[]): mls.msg.AIAgentStep {
  return { ...step(), interaction: { input: [], cost: 0, trace, payload: [answer as mls.msg.AIPayload] } };
}

const PROVIDER = 'provider: collab-llm model:model-x alias:reasoning_max user:\'u1\' inputTokens:100 outputTokens:50 cost:$0.0100 llmTime: 3s';

function planted(intents: mls.msg.AgentIntent[]): mls.msg.AIPayload[] {
  return (intents.filter(item => item.type === 'add-step') as mls.msg.AgentIntentAddStep[]).map(item => item.step);
}

function lastStatus(intents: mls.msg.AgentIntent[]): mls.msg.AgentIntentUpdateStatus {
  const last = intents[intents.length - 1];
  assert.equal(last.type, 'update-status');
  return last as mls.msg.AgentIntentUpdateStatus;
}

void test('the before hook sends the request and the direction, no tool, with the web search marker in the prompt', async () => {
  installImproveHost();
  const intents = await beforePromptStep(META, context(), parent(), step(), 3);
  assert.equal(intents.length, 1);
  const ready = intents[0] as mls.msg.AgentIntentPromptReady;
  assert.equal(ready.type, 'prompt_ready');
  assert.equal(ready.args, INVOCATION);
  assert.equal(ready.tools, undefined);
  assert.equal(ready.toolChoice, undefined);
  assert.equal(ready.systemPrompt, readFileSync(join(AGENT_DIR, 'steps/research20/prompt.md'), 'utf8'));
  assert.match(String(ready.systemPrompt), /<!-- x-web-search: true -->/u);
  assert.equal(ready.humanPrompt, `## Request\n${fixtureSourcePrompt()}\n\n## Direction\ncloser to the market leaders`);
});

void test('l4_p4_417: research20 reads the later requests right after the original one', async () => {
  const files = installImproveHost();
  const module = Object.values(files).find(file => file.folder === MODULE && file.shortName === 'module' && file.extension === '.defs.ts');
  assert.ok(module);
  const later = { changeId: 'change1', at: '2026-01-02T03:04:05.000Z', text: 'One more thing.' };
  module.content = module.content.replace('"sourcePrompt":', () => `"laterRequests": [${JSON.stringify(later)}],\n  "sourcePrompt":`);
  const intents = await beforePromptStep(META, context(), parent(), step(), 3);
  assert.equal((intents[0] as mls.msg.AgentIntentPromptReady).humanPrompt, [
    '## Request', fixtureSourcePrompt(), '',
    '## Later requests',
    'Each later request was accepted after the ones above it. Where they differ, the latest wins.',
    '', later.at, later.text, '',
    '## Direction', 'closer to the market leaders',
  ].join('\n'));
});

void test('the before hook fails, asking nothing of the model, when the module is not there', async () => {
  installImproveHost();
  const intents = await beforePromptStep(META, context(), parent(), step(JSON.stringify({ moduleName: 'absentModule' })), 3);
  assert.equal(intents.some(item => item.type === 'prompt_ready'), false);
  assert.equal(lastStatus(intents).status, 'failed');
});

void test('the answer is kept in the anchor with what the trace says about the web and the model, and moscow30 is planted', async () => {
  installImproveHost();
  const trace = ['starting provider: collab-llm model: reasoning_max user:\'u1\'', 'x-web-search: requested', PROVIDER, 'x-tool-strict: not used - agent did not opt in'];
  const intents = await afterPromptStep(META, context(), parent(), answered(recordedAnswer('research'), trace), 3);
  const steps = planted(intents);
  assert.equal(steps.length, 2);

  const anchor = steps[0] as mls.msg.AIResultStep;
  assert.equal(anchor.planning?.planId, 'research20-done');
  assert.equal(anchor.status, 'completed');
  const result = JSON.parse(anchor.result) as ImproveResearchResult;
  assert.equal(result.moduleName, MODULE);
  assert.match(result.research, /^Market systems for purchasing keep a record/u);
  assert.deepEqual(result.web, { requested: true, usedReportedByModel: true });
  assert.deepEqual(result.calls, [
    'x-web-search: requested',
    'provider: collab-llm model:model-x alias:reasoning_max inputTokens:100 outputTokens:50 cost:$0.0100 llmTime: 3s',
    'x-tool-strict: not used - agent did not opt in',
  ]);

  const next = steps[1] as mls.msg.AIAgentStep;
  assert.equal(next.type, 'agent');
  assert.equal(next.planning?.planId, 'moscow30');
  assert.deepEqual(next.planning?.dependsOn, ['research20-done']);
  assert.equal(next.prompt, INVOCATION, 'the invocation goes on unchanged');

  const status = lastStatus(intents);
  assert.equal(status.status, 'completed');
  assert.equal(status.stepId, 6);
  assert.equal(status.cleaner, 'input_output');
  assert.match(String(status.traceMsg), /web requested yes, used by the model's own report yes/u);
});

void test('with no web line in the trace and no statement of the model, the anchor says not requested and not stated', async () => {
  installImproveHost();
  const answer = { ...(recordedAnswer('research') as Record<string, unknown>) };
  delete answer.webUsed;
  const intents = await afterPromptStep(META, context(), parent(), answered(answer, [PROVIDER]), 3);
  const result = JSON.parse((planted(intents)[0] as mls.msg.AIResultStep).result) as ImproveResearchResult;
  assert.deepEqual(result.web, { requested: false, usedReportedByModel: null });
  assert.match(String(lastStatus(intents).traceMsg), /web requested no, used by the model's own report not stated/u);
});

void test('an answer with no notes fails the step and plants nothing', async () => {
  installImproveHost();
  for (const answer of [{ type: 'flexible', result: '   ' }, { type: 'flexible', result: { notes: 'x' } }, undefined]) {
    const intents = await afterPromptStep(META, context(), parent(), answered(answer, []), 3);
    assert.equal(planted(intents).length, 0);
    const status = lastStatus(intents);
    assert.equal(status.status, 'failed');
    assert.match(String(status.traceMsg), /research20 returned no notes/u);
  }
});
