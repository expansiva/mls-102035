/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/entry10/entry10.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { beforePromptImplicit, beforePromptStep } from '/_102035_/l2/agentImproveSolution/agentImproveSolution.js';
import { createContext10Step } from '/_102035_/l2/agentImproveSolution/steps/entry10/entry10.js';
import { IMPROVE_DEFAULT_DIRECTION } from '/_102035_/l2/agentImproveSolution/helpers/invocation.js';

const PROJECT = 102047;
const META = { agentName: 'agentImproveSolution' } as IAgentMeta;

function installHost(moduleNames: string[]): void {
  const files: Record<string, { status: string }> = {};
  for (const name of moduleNames) files[`${PROJECT}_4_${name}/module.defs.ts`] = { status: 'changed' };
  (globalThis as unknown as { mls: unknown }).mls = {
    actualProject: PROJECT,
    stor: {
      files,
      getKeyToFile: (info: { project: number; level: number; folder: string; shortName: string; extension: string }) =>
        `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`,
    },
  };
}

function context(): mls.msg.ExecutionContext {
  return { message: { threadId: 'thread', orderAt: 'order', content: '' }, task: { PK: 'task' }, isTest: true } as mls.msg.ExecutionContext;
}

function parent(): mls.msg.AIAgentStep {
  return {
    type: 'agent', stepId: 1, interaction: null, nextSteps: [], status: 'waiting_human_input',
    agentName: 'agentImproveSolution', stepTitle: 'Improve', prompt: '', rags: [],
    planning: { planId: 'root', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  };
}

function entryStep(prompt: string): mls.msg.AIAgentStep {
  return {
    type: 'agent', stepId: 2, interaction: null, nextSteps: [], status: 'waiting_human_input',
    agentName: 'agentImproveSolution', stepTitle: 'entry', prompt, rags: [],
    planning: { planId: 'entry10', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  };
}

void test('context10 step is sequential on the client and waits for entry10', () => {
  const step = createContext10Step('{"moduleName":"stockControl","direction":"x"}');
  assert.equal(step.planning?.planId, 'context10');
  assert.deepEqual(step.planning?.dependsOn, ['entry10-done']);
  assert.equal(step.planning?.executionHost, 'client');
});

void test('the implicit entry plants entry10 with the default direction and skips the root model', async () => {
  installHost(['stockControl']);
  const intents = await beforePromptImplicit(META, context(), '@@agentImproveSolution {"moduleName":"stockControl"}');
  const message = intents.find(item => item.type === 'add-message-ai') as mls.msg.AgentIntentAddMessageAI;
  assert.equal(message.skipRootLLM, true);
  const added = intents.find(item => item.type === 'add-step') as mls.msg.AgentIntentAddStep;
  const planted = added.step as mls.msg.AIAgentStep;
  assert.equal(planted.planning?.planId, 'entry10');
  assert.deepEqual(JSON.parse(String(planted.prompt)), { moduleName: 'stockControl', direction: IMPROVE_DEFAULT_DIRECTION });
});

void test('an invalid implicit invocation ends as a status and plants no step to run', async () => {
  installHost(['stockControl']);
  const intents = await beforePromptImplicit(META, context(), '@@agentImproveSolution {"moduleName":"stockControl","request":"x"}');
  const added = intents.find(item => item.type === 'add-step') as mls.msg.AgentIntentAddStep;
  assert.equal((added.step as mls.msg.AIResultStep).type, 'result');
  assert.equal((added.step as mls.msg.AIResultStep).planning?.planId, 'status');
});

void test('entry10 plants entry10-done and context10, closes itself last, and writes nothing', async () => {
  installHost(['stockControl']);
  const filesBefore = Object.keys((globalThis as unknown as { mls: { stor: { files: object } } }).mls.stor.files);
  const prompt = JSON.stringify({ moduleName: 'stockControl', direction: 'x' });
  const intents = await beforePromptStep(META, context(), parent(), entryStep(prompt), 1);
  const planted = intents.filter(item => item.type === 'add-step') as mls.msg.AgentIntentAddStep[];
  assert.deepEqual(
    planted.map(item => (item.step as mls.msg.AIAgentStep).planning?.planId),
    ['entry10-done', 'context10'],
  );
  assert.deepEqual(JSON.parse(String((planted[1].step as mls.msg.AIAgentStep).prompt)), { moduleName: 'stockControl', direction: 'x' });
  const last = intents[intents.length - 1] as mls.msg.AgentIntentUpdateStatus;
  assert.equal(last.type, 'update-status');
  assert.equal(last.stepId, 2);
  assert.equal(last.status, 'completed');
  assert.deepEqual(Object.keys((globalThis as unknown as { mls: { stor: { files: object } } }).mls.stor.files), filesBefore);
});

void test('entry10 fails on a missing module and on a bad prompt, planting nothing', async () => {
  installHost(['stockControl']);
  for (const prompt of ['{"moduleName":"absentModule"}', '{"direction":"x"}']) {
    const intents = await beforePromptStep(META, context(), parent(), entryStep(prompt), 1);
    assert.equal(intents.some(item => item.type === 'add-step'), false);
    const last = intents[intents.length - 1] as mls.msg.AgentIntentUpdateStatus;
    assert.equal(last.status, 'failed');
    assert.equal(last.stepId, 2);
  }
});
