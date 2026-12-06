/// <mls fileReference="_102035_/l2/agentIntegrationScan/steps/entry10/entry10.test.ts" enhancement="_blank" />

// No model is called here: the entry checks the invocation and the two data files and plants the first batch.

import assert from 'node:assert/strict';
import test from 'node:test';
import { META, context, installScanHost, rootStep } from '/_102035_/l2/agentIntegrationScan/fixtures/nodejsScanHost.js';
import { beforePromptStep } from '/_102035_/l2/agentIntegrationScan/agentIntegrationScan.js';
import { parseCursor } from '/_102035_/l2/agentIntegrationScan/helpers/cursor.js';

function entry(prompt: string): mls.msg.AIAgentStep {
  return {
    type: 'agent', stepId: 3, interaction: null, nextSteps: [], status: 'waiting_human_input',
    agentName: 'agentIntegrationScan', stepTitle: 'Prepare scan root', prompt, rags: [],
    planning: { planId: 'entry10', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  };
}

function last(intents: mls.msg.AgentIntent[]): mls.msg.AgentIntentUpdateStatus {
  const item = intents[intents.length - 1];
  assert.equal(item.type, 'update-status');
  return item as mls.msg.AgentIntentUpdateStatus;
}

void test('the entry writes the plan in an anchor, plants the first batch with its cursor and completes', async () => {
  installScanHost();
  const intents = await beforePromptStep(META, context(), rootStep(), entry('{"mode":"scan","batchSize":100,"from":250,"spentUsd":0.1,"ceilingUsd":0.5}'), 1);
  const steps = intents.filter(item => item.type === 'add-step').map(item => (item as mls.msg.AgentIntentAddStep).step);
  assert.equal(steps.length, 2);
  const anchor = steps[0] as mls.msg.AIResultStep;
  assert.equal(anchor.planning?.planId, 'entry10-done');
  assert.deepEqual(JSON.parse(anchor.result), {
    mode: 'scan', ceilingUsd: 0.5, batchSize: 100,
    pairs: { total: 3994, start: 250, end: 3994 }, needs: 22, runsInRange: 22,
    options: ['sim', 'n\u00e3o', 'talvez'], spentBeforeUsd: 0.1, nextStep: 'scan20',
  });
  const first = steps[1] as mls.msg.AIAgentStep;
  assert.equal(first.planning?.planId, 'scan20');
  assert.deepEqual(first.planning?.dependsOn, ['entry10-done']);
  const cursor = parseCursor(first.prompt ?? '');
  assert.equal(cursor.next, 250);
  assert.equal(cursor.batchNo, 1);
  assert.equal(cursor.spentBeforeUsd, 0.1);
  assert.equal(last(intents).status, 'completed');
});

void test('the entry fails, saying why, on a bad call, a pair outside the file, or a data file that is missing', async () => {
  installScanHost();
  for (const [prompt, why] of [
    ['{"mode":"scan","ceilingUsd":2}', /cannot be raised above 1/u],
    ['{"mode":"scan","from":3994}', /outside the 3994 pairs/u],
    ['{"mode":"other"}', /mode must be/u],
  ] as const) {
    const intents = await beforePromptStep(META, context(), rootStep(), entry(prompt), 1);
    assert.equal(intents.length, 1);
    assert.equal(last(intents).status, 'failed');
    assert.match(last(intents).traceMsg ?? '', why);
  }
  installScanHost(['necessidades']);
  const missing = await beforePromptStep(META, context(), rootStep(), entry('{"mode":"probe"}'), 1);
  assert.equal(last(missing).status, 'failed');
  assert.match(last(missing).traceMsg ?? '', /file not found/u);
  installScanHost(['pares']);
  const noPairs = await beforePromptStep(META, context(), rootStep(), entry('{"mode":"probe"}'), 1);
  assert.equal(last(noPairs).status, 'failed');
});
