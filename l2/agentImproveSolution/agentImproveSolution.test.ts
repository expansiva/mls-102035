/// <mls fileReference="_102035_/l2/agentImproveSolution/agentImproveSolution.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { afterPromptStep, beforePromptStep, createAgent } from '/_102035_/l2/agentImproveSolution/agentImproveSolution.js';

interface FlowStep {
  id: string; dependsOn: string[]; dependsOnNotes?: string[]; dependsOnPractices?: string[];
  doneAnchor: string; kind: string; modelAlias: string | null;
}

const FLOW = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'docs/flow.json'), 'utf8')) as {
  flowId: string; modes: { ideas: string[]; notes: string[]; practices: string[] }; executableSteps: FlowStep[];
};

void test('flow.json names the agent and the steps of each mode, each waiting for the previous anchor', () => {
  assert.equal(FLOW.flowId, createAgent().agentName);
  assert.deepEqual(FLOW.executableSteps.map(step => step.id), ['entry10', 'context10', 'research20', 'moscow30', 'notes25', 'practices27', 'write40']);
  assert.deepEqual(FLOW.modes, {
    ideas: ['entry10', 'context10', 'research20', 'moscow30', 'write40'],
    notes: ['entry10', 'context10', 'notes25', 'write40'],
    practices: ['entry10', 'context10', 'practices27', 'write40'],
  });
  const byId = new Map(FLOW.executableSteps.map(step => [step.id, step]));
  for (const [mode, ids] of Object.entries(FLOW.modes)) {
    ids.forEach((id, index) => {
      const step = byId.get(id);
      assert.ok(step, id);
      const dependsOn = mode === 'notes' ? step.dependsOnNotes ?? step.dependsOn
        : mode === 'practices' ? step.dependsOnPractices ?? step.dependsOn
          : step.dependsOn;
      assert.deepEqual(dependsOn, index === 0 ? [] : [`${ids[index - 1]}-done`], `${mode} ${id}`);
    });
  }
  for (const step of FLOW.executableSteps) {
    assert.equal(step.doneAnchor, `${step.id}-done`);
    const model = step.id === 'research20' || step.id === 'moscow30' || step.id === 'notes25' || step.id === 'practices27';
    assert.equal(step.kind, model ? 'model' : 'deterministic');
    assert.equal(step.modelAlias, model ? 'reasoning_max' : null);
  }
});

void test('every step in flow.json is handled, and an unknown step fails', async () => {
  (globalThis as unknown as { mls: unknown }).mls = { actualProject: 102047, stor: { files: {}, getKeyToFile: () => '' } };
  const ctx = { message: { threadId: 'thread', orderAt: 'order', content: '' }, task: { PK: 'task' }, isTest: true } as mls.msg.ExecutionContext;
  const meta = { agentName: 'agentImproveSolution' } as IAgentMeta;
  const parent = { stepId: 1 } as mls.msg.AIAgentStep;
  const stepOf = (planId: string): mls.msg.AIAgentStep => ({
    type: 'agent', stepId: 2, interaction: null, nextSteps: [], status: 'waiting_human_input',
    agentName: 'agentImproveSolution', stepTitle: planId, prompt: '{"moduleName":"absentModule"}', rags: [],
    planning: { planId, dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  });
  for (const flowStep of FLOW.executableSteps) {
    const intents = await beforePromptStep(meta, ctx, parent, stepOf(flowStep.id), 1);
    const last = intents[intents.length - 1] as mls.msg.AgentIntentUpdateStatus;
    assert.doesNotMatch(String(last.traceMsg), /is not enabled/u, flowStep.id);
  }
  const unknown = await beforePromptStep(meta, ctx, parent, stepOf('nothing50'), 1);
  assert.match(String((unknown[0] as mls.msg.AgentIntentUpdateStatus).traceMsg), /is not enabled/u);
  // Only the model steps have an after hook: research20, moscow30 and notes25. write40 works in its before hook.
  assert.deepEqual(await afterPromptStep(meta, ctx, parent, stepOf('context10'), 1), []);
  assert.deepEqual(await afterPromptStep(meta, ctx, parent, stepOf('write40'), 1), []);
  assert.deepEqual(await afterPromptStep(meta, ctx, parent, stepOf('nothing50'), 1), []);
  assert.deepEqual(await afterPromptStep(meta, ctx, parent, stepOf('moscow30-repair-1'), 1), [], 'there is no repair step');
});
