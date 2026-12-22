/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/improveEntry.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { parseNrpInvocation, serializeNrpInvocation } from '/_102035_/l2/agentNewReleasePrompt/helpers/invocation.js';
import { beforeNrpEntryStep } from '/_102035_/l2/agentNewReleasePrompt/steps/entry10/entry10.js';

const project = 102047;
const moduleName = 'tarefas';

void test('improve together with request is refused', () => {
  assert.throws(
    () => parseNrpInvocation({ moduleName, request: 'free text', improve: ['sug-1'] }, project),
    /Unexpected field: request/,
  );
});

void test('empty improve or more than 50 ids is refused', () => {
  assert.throws(() => parseNrpInvocation({ moduleName, improve: [] }, project), /at least one id/);
  assert.throws(() => parseNrpInvocation({ moduleName, improve: [' '] }, project), /non-empty/);
  assert.throws(
    () => parseNrpInvocation({ moduleName, improve: Array.from({ length: 51 }, (_, index) => `id-${index}`) }, project),
    /at most 50/,
  );
});

void test('improve takes the text "must" and no other text', () => {
  const parsed = parseNrpInvocation(`@@agentNewReleasePrompt {"moduleName":"${moduleName}","improve":"must"}`, project);
  assert.equal(parsed.improve, 'must');
  assert.throws(() => serializeNrpInvocation(parsed), /resolved before the steps/);
  assert.throws(() => parseNrpInvocation({ moduleName, improve: 'should' }, project), /"must" or a list of ids/);
  assert.throws(() => parseNrpInvocation({ moduleName, improve: 'must', request: 'free text' }, project), /Unexpected field: request/);
});

void test('improveRef without request is refused', () => {
  assert.throws(
    () => parseNrpInvocation({
      moduleName,
      improveRef: { changeId: 'change-1', requestRevisionId: 'rev-1', attemptId: 'attempt-1' },
    }, project),
    /improveRef requires request/,
  );
});

void test('a free-text request parses and serializes as before', () => {
  const body = { moduleName, request: 'Make priority optional.' };
  const serialized = serializeNrpInvocation({ project, ...body });
  assert.equal(serialized, JSON.stringify(body));
  const parsed = parseNrpInvocation(`@@agentNewReleasePrompt ${serialized}`, project);
  assert.equal(serializeNrpInvocation(parsed), serialized);
  assert.equal(parsed.improve, undefined);
  assert.equal(parsed.improveRef, undefined);
  const withAttempt = { ...body, requestAttemptId: 'attempt-1' };
  assert.equal(
    serializeNrpInvocation({ project, ...withAttempt }),
    JSON.stringify(withAttempt),
  );
});

void test('entry10 records the improve task once, and skips it without improveRef', async () => {
  const previous = (globalThis as { mls?: unknown }).mls;
  (globalThis as { mls: { actualProject: number } }).mls = { actualProject: project };
  const calls: Array<{ taskId: string; attemptId: string }> = [];
  const recordTask = async (_ref: unknown, input: { taskId: string; attemptId: string }) => {
    calls.push({ taskId: input.taskId, attemptId: input.attemptId });
    return input as never;
  };
  const step = {
    stepId: 3, prompt: '', planning: { planId: 'entry10' },
  } as mls.msg.AIAgentStep;
  const parent = { stepId: 1 } as mls.msg.AIAgentStep;
  const context = {
    message: { threadId: 'thread-1', orderAt: 'order', content: '', senderId: 'person' },
    task: { PK: 'task/#mark-1', messageid_created: 'thread-1/order' },
    isTest: true,
  } as mls.msg.ExecutionContext;
  const dependencies = {
    assertEditable: async () => {},
    recordTask,
    ensureRoot: async () => ({ copied: 0, root: `${moduleName}/tobe/plan` }),
  };
  try {
    const withRef = {
      moduleName,
      request: 'Apply the chosen suggestion.\n',
      improveRef: { changeId: 'change-1', requestRevisionId: 'rev-1', attemptId: 'attempt-1' },
    };
    step.prompt = serializeNrpInvocation({ project, ...withRef });
    const done = await beforeNrpEntryStep(context, parent, step, 1, dependencies);
    assert.equal(done.some(item => item.type === 'update-status' && (item as mls.msg.AgentIntentUpdateStatus).status === 'completed'), true);
    assert.deepEqual(calls, [{ taskId: 'mark-1', attemptId: 'attempt-1' }]);

    step.prompt = serializeNrpInvocation({ project, moduleName, request: 'free text' });
    await beforeNrpEntryStep(context, parent, step, 1, dependencies);
    assert.equal(calls.length, 1);

    step.prompt = serializeNrpInvocation({ project, ...withRef });
    const missing = { ...context, task: { PK: 'task/#mark-1' } } as mls.msg.ExecutionContext;
    const failed = await beforeNrpEntryStep(missing, parent, step, 1, dependencies);
    const status = failed[0] as mls.msg.AgentIntentUpdateStatus;
    assert.equal(status.status, 'failed');
    assert.match(status.traceMsg || '', /improve\.task_identity_missing/);
    assert.equal(calls.length, 1);
  } finally {
    (globalThis as { mls?: unknown }).mls = previous;
  }
});
