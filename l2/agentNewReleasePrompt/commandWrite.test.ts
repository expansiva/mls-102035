/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/commandWrite.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { readActiveL4Change } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { prepareImproveCommandRequest } from '/_102035_/l2/solution/improve/commandRequest.js';
import { reviewInvocationForModule } from '/_102035_/l2/agentReviewSolution/helpers/reviewByModule.js';
import { beforeNrpWriteStep, improveRefFromTask, persistNrpWithChange, type NrpWritePayload } from '/_102035_/l2/agentNewReleasePrompt/steps/write50/write50.js';
import { beforePromptImplicit, createAgent } from '/_102035_/l2/agentNewReleasePrompt/agentNewReleasePrompt.js';
import { readSourceText } from '/_102035_/l2/solution/fs.js';
import { extractNs4ClassicJsonObject } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';
import { findImprovePostPromptRevision, recordImproveRequestTask } from '/_102035_/l2/solution/improve/round.js';
import { writeImproveContribution } from '/_102035_/l2/solution/improve/store.js';
import { finalizedAt, installFixture, moduleName, project, recordReadyForClaim } from '/_102035_/l2/solution/testing/ns5ImproveFixture.js';

async function defsValue(folder: string, shortName: string): Promise<unknown> {
  const text = await readSourceText({ project, level: 4, folder, shortName, extension: '.defs.ts' });
  return JSON.parse(extractNs4ClassicJsonObject(text));
}

test('l4_p4_508: a command improve write seals the active revision before review, with no task read', async () => {
  const host = installFixture();
  const originalFetch = globalThis.fetch;
  let network = false;
  globalThis.fetch = (() => {
    network = true;
    throw new Error('network blocked');
  }) as typeof fetch;
  try {
    const ready = await recordReadyForClaim(host);
    const { artifact } = await writeImproveContribution(project, moduleName, [{
      moduleName, requirement: 'r', target: 'field.x', motivation: 'proof', proposedChange: 'Add X',
      priority: 'must', classification: 'moduleGap', verificationStatus: 'verified', seenAt: finalizedAt,
      title: 'Verified X', cause: 'missing.x', baseRevision: ready.baseId,
      source: { producer: 'plannerL2', layer: 'L2', code: 'case', authorId: 'planner', evidenceRefs: ['proof:x'] },
    }]);
    const suggestionId = artifact.suggestions[0].id;
    const prepared = await prepareImproveCommandRequest({ project, moduleName, ids: [suggestionId], actorId: 'operator' });
    assert.equal(prepared.ok, true);
    if (!prepared.ok) throw new Error(prepared.reason);
    const taskId = 'prompt-task';
    await recordImproveRequestTask(prepared.ref, {
      attemptId: prepared.attemptId, taskId, messageId: 'thread-1/message-1', threadId: 'thread-1',
    });
    const plan = `${moduleName}/tobe/plan`;
    const rules = await defsValue(plan, 'rules') as Record<string, unknown>;
    const payload = {
      moduleName, project, request: prepared.request,
      triage: { valid: true, reason: null, clarification: null, artifacts: ['rules'], targets: [], intent: 'Apply the suggestion.', mechanical: [], mechanicalOnly: false, assumptions: [] },
      artifacts: {
        module: await defsValue(plan, 'module'),
        journeyIndex: await defsValue(`${plan}/journeys`, 'index'),
        journeys: [],
        ontologyIndex: await defsValue(`${plan}/ontology`, 'index'),
        entities: [],
        rules: { ...rules, note: 'command' },
        workflows: await defsValue(plan, 'workflows'),
        access: await defsValue(plan, 'access'),
        integration: await defsValue(plan, 'integration'),
      },
      applied: [], issues: [], allowWrite: true, modelCalls: 1,
    } as unknown as NrpWritePayload;
    const written = await persistNrpWithChange(payload, taskId, {
      changeId: prepared.ref.changeId,
      requestRevisionId: prepared.ref.requestRevisionId,
      attemptId: prepared.attemptId,
    });
    await reviewInvocationForModule(project, moduleName, 'operator@example.test');
    assert.equal(network, false);
    assert.equal(written.reason, null);
    assert.equal(written.changeId, prepared.ref.changeId);
    assert.ok(written.revisionId);
    const late = await findImprovePostPromptRevision(prepared.ref);
    assert.equal(late.status, 'found');
    if (late.status !== 'found') throw new Error(late.status);
    assert.equal(late.activation, 'active');
    assert.equal(late.manifest.improvePrompt?.requestRevisionId, prepared.ref.requestRevisionId);
    assert.equal(late.manifest.improvePrompt?.attemptId, prepared.attemptId);
    assert.equal(late.manifest.improvePrompt?.taskId, taskId);
  } finally {
    globalThis.fetch = originalFetch;
    host.restore();
  }
});

test('l4_p4_508: a command improve that writes nothing does not seal', async () => {
  const host = installFixture();
  try {
    const ready = await recordReadyForClaim(host);
    const { artifact } = await writeImproveContribution(project, moduleName, [{
      moduleName, requirement: 'r', target: 'field.x', motivation: 'proof', proposedChange: 'Add X',
      priority: 'must', classification: 'moduleGap', verificationStatus: 'verified', seenAt: finalizedAt,
      title: 'Verified X', cause: 'missing.x', baseRevision: ready.baseId,
      source: { producer: 'plannerL2', layer: 'L2', code: 'case', authorId: 'planner', evidenceRefs: ['proof:x'] },
    }]);
    const prepared = await prepareImproveCommandRequest({
      project, moduleName, ids: [artifact.suggestions[0].id], actorId: 'operator',
    });
    assert.equal(prepared.ok, true);
    if (!prepared.ok) throw new Error(prepared.reason);
    await recordImproveRequestTask(prepared.ref, {
      attemptId: prepared.attemptId, taskId: 'prompt-task', messageId: 'thread-1/message-1', threadId: 'thread-1',
    });
    const plan = `${moduleName}/tobe/plan`;
    const activeBefore = JSON.stringify(await readActiveL4Change(project, moduleName));
    const payload = {
      moduleName, project, request: prepared.request,
      triage: { valid: true, reason: null, clarification: null, artifacts: [], targets: [], intent: 'Apply.', mechanical: [], mechanicalOnly: false, assumptions: [] },
      artifacts: {
        module: await defsValue(plan, 'module'),
        journeyIndex: await defsValue(`${plan}/journeys`, 'index'),
        journeys: [],
        ontologyIndex: await defsValue(`${plan}/ontology`, 'index'),
        entities: [],
        rules: await defsValue(plan, 'rules'),
        workflows: await defsValue(plan, 'workflows'),
        access: await defsValue(plan, 'access'),
        integration: await defsValue(plan, 'integration'),
      },
      applied: [], issues: [], allowWrite: true, modelCalls: 1,
    } as unknown as NrpWritePayload;
    const written = await persistNrpWithChange(payload, 'prompt-task', {
      changeId: prepared.ref.changeId,
      requestRevisionId: prepared.ref.requestRevisionId,
      attemptId: prepared.attemptId,
    });
    assert.deepEqual(written.files, []);
    assert.equal(written.changeId, undefined);
    assert.equal(written.revisionId, undefined);
    const late = await findImprovePostPromptRevision(prepared.ref);
    assert.equal(late.status, 'missing');
    const activeAfter = JSON.stringify(await readActiveL4Change(project, moduleName));
    assert.equal(activeAfter, activeBefore);
  } finally {
    host.restore();
  }
});

test('l4_p4_508: invalid improveRef in task memory fails with a message and writes nothing', async () => {
  const host = installFixture();
  try {
    const step = {
      stepId: 2, prompt: '{}', planning: { planId: 'write50' },
    } as mls.msg.AIAgentStep;
    const parent = { stepId: 1 } as mls.msg.AIAgentStep;
    const context = {
      message: { threadId: 'thread-1', orderAt: 'order', content: '' },
      task: { PK: 'task/#prompt-task', iaCompressed: { longMemory: { improveRef: '{"changeId":""}' } } },
      isTest: true,
    } as mls.msg.ExecutionContext;
    const failed = await beforeNrpWriteStep(context, parent, step, 1);
    const status = failed[0] as mls.msg.AgentIntentUpdateStatus;
    assert.equal(status.status, 'failed');
    assert.match(status.traceMsg || '', /improveRef in task memory is invalid/);
    assert.equal(improveRefFromTask({ task: { iaCompressed: { longMemory: {} } } } as mls.msg.ExecutionContext), undefined);
  } finally {
    host.restore();
  }
});

test('l4_p4_508: task memory keeps improveRef only when the command resolved one', async () => {
  const previous = (globalThis as { mls?: unknown }).mls;
  (globalThis as { mls: { actualProject: number } }).mls = { actualProject: project };
  try {
    const context = {
      message: { threadId: 'thread-1', orderAt: 'order', content: '', senderId: 'operator' },
      task: undefined, isTest: true,
    } as mls.msg.ExecutionContext;
    const agent = createAgent();
    const free = await beforePromptImplicit(agent, context, JSON.stringify({ moduleName, request: 'Make one field optional.' }));
    const freeMemory = (free[0] as mls.msg.AgentIntentAddMessageAI).request.longTermMemory;
    assert.equal(freeMemory.improveRef, undefined);
    const ref = { changeId: 'change-1', requestRevisionId: 'rev-1', attemptId: 'attempt-1' };
    const command = await beforePromptImplicit(agent, context, JSON.stringify({
      moduleName, request: 'Apply the chosen suggestion.\n', improveRef: ref,
    }));
    const memory = (command[0] as mls.msg.AgentIntentAddMessageAI).request.longTermMemory;
    assert.deepEqual(JSON.parse(memory.improveRef), ref);
  } finally {
    (globalThis as { mls?: unknown }).mls = previous;
  }
});
