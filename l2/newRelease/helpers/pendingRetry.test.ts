/// <mls fileReference="_102035_/l2/newRelease/helpers/pendingRetry.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { pendingRetryPayload } from './pendingRetry.js';
import type { TaskData } from '/_102036_/l2/shared/interfaces.js';

const moduleName = 'estoque';

test('a chain command for the module on screen is the payload to send', () => {
  const accepted = [
    ['agentPlannerL4', 'estoque'],
    ['agentDefsL2', 'estoque'],
    ['agentDefsL1', 'estoque /rebuild'],
    ['agentDefsL1', 'estoque /redoAffected'],
    ['agentDefsL1', 'estoque /stage'],
    ['agentMaterializeL2', 'estoque'],
    ['agentMaterializeL1', 'estoque'],
    ['agentMaterializeL1', '{"scope":"estoque"}'],
    ['agentNewReleaseL2', 'estoque'],
  ] as const;
  for (const [agent, payload] of accepted) {
    assert.equal(pendingRetryPayload(`@@${agent} ${payload}`, agent, moduleName), payload);
  }
});

test('an agent outside the chain has no payload', () => {
  assert.equal(pendingRetryPayload('@@agentNewReleaseL1 estoque', 'agentNewReleaseL1', moduleName), null);
  assert.equal(pendingRetryPayload('@@agentNewReleaseL1 estoque /compare', 'agentNewReleaseL1', moduleName), null);
  assert.equal(pendingRetryPayload('npx tsx smoke estoque', 'cli', moduleName), null);
  assert.equal(pendingRetryPayload('@@agentAddLanguage estoque', 'agentAddLanguage', moduleName), null);
  assert.equal(pendingRetryPayload('@@agentPlannerL4 estoque', 'agentDefsL2', moduleName), null);
});

test('a command for another module is refused', () => {
  assert.equal(pendingRetryPayload('@@agentPlannerL4 outro', 'agentPlannerL4', moduleName), null);
  assert.equal(pendingRetryPayload('@@agentDefsL1 outro /rebuild', 'agentDefsL1', moduleName), null);
  assert.equal(pendingRetryPayload('@@agentDefsL1 outro /stage', 'agentDefsL1', moduleName), null);
  assert.equal(pendingRetryPayload('@@agentMaterializeL1 {"scope":"outro"}', 'agentMaterializeL1', moduleName), null);
});

test('an extra suffix, a confirmation or a shell is refused', () => {
  assert.equal(pendingRetryPayload('@@agentPlannerL4 estoque /adopt', 'agentPlannerL4', moduleName), null);
  assert.equal(pendingRetryPayload('@@agentPlannerL4 estoque /confirm', 'agentPlannerL4', moduleName), null);
  assert.equal(pendingRetryPayload('@@agentDefsL1 estoque /run', 'agentDefsL1', moduleName), null);
  assert.equal(pendingRetryPayload('@@agentDefsL1 estoque /rebuild extra', 'agentDefsL1', moduleName), null);
  assert.equal(pendingRetryPayload('@@agentDefsL1 estoque /stage newRelease', 'agentDefsL1', moduleName), null);
  assert.equal(pendingRetryPayload('@@agentDefsL1 estoque /stage 5', 'agentDefsL1', moduleName), null);
  assert.equal(pendingRetryPayload('@@agentDefsL1 estoque /stage 6', 'agentDefsL1', moduleName), null);
  assert.equal(pendingRetryPayload('@@agentDefsL1 estoque /stage 7', 'agentDefsL1', moduleName), null);
  assert.equal(pendingRetryPayload('@@agentDefsL1 estoque /stage extra', 'agentDefsL1', moduleName), null);
  assert.equal(pendingRetryPayload('@@agentDefsL2 estoque && echo', 'agentDefsL2', moduleName), null);
  assert.equal(pendingRetryPayload('@@agentDefsL2 estoque; ls', 'agentDefsL2', moduleName), null);
  assert.equal(pendingRetryPayload('@@agentMaterializeL1 {"report":true,"scope":"estoque"}', 'agentMaterializeL1', moduleName), null);
  assert.equal(pendingRetryPayload('@@agentMaterializeL1 {"scope":"estoque","extra":1}', 'agentMaterializeL1', moduleName), null);
  assert.equal(pendingRetryPayload('@@agentMaterializeL1 {"scope":"estoque","report":true}', 'agentMaterializeL1', moduleName), null);
  assert.equal(pendingRetryPayload('@@agentMaterializeL1 {"report":false,"scope":"estoque"}', 'agentMaterializeL1', moduleName), null);
  assert.equal(pendingRetryPayload('@@agentMaterializeL1 {"scope": "estoque"}', 'agentMaterializeL1', moduleName), null);
});

const task = (status: TaskData['status']): TaskData => ({
  PK: 'task/#one', SK: 'metadata', title: '', owner: 'user', team: null,
  status, last_updated: 0, last_update_log: null, messageid_created: 'thread/canonical',
});

test('the runner sends a chain command only when the caller already resolved the room', async () => {
  const { runNewReleaseCommand } = await import('/_102035_/l2/newRelease/helpers/agentCommandRunner.js');
  let executed = 0;
  await assert.rejects(runNewReleaseCommand('agentPlannerL4', 'estoque', () => {}, {
    userId: () => 'user',
    moduleThread: async () => { assert.fail('the chain must not look up a room from the payload'); },
    execute: async () => { executed += 1; },
  }), /new-release\.chain_room_required/);
  assert.equal(executed, 0);

  const outcome = await runNewReleaseCommand('agentMaterializeL1', '{"scope":"estoque"}', () => {}, {
    userId: () => 'user',
    thread: async () => ({ threadId: 'room-estoque' }),
    moduleThread: async () => { assert.fail('a resolved room is not looked up again'); },
    context: (threadId, senderId, content) => ({
      isTest: true, task: undefined, message: { threadId, senderId, content, createAt: '', orderAt: '' },
    }),
    execute: async (agent, context) => {
      executed += 1;
      assert.equal(agent, 'agentMaterializeL1');
      assert.equal(context.message.threadId, 'room-estoque');
      assert.equal(context.message.content, '@@agentMaterializeL1 {"scope":"estoque"}');
      context.task = task('done');
    },
  });
  assert.equal(executed, 1);
  assert.equal(outcome.task.status, 'done');
});

test('a prompt command still resolves the room from its payload', async () => {
  const { runNewReleaseCommand } = await import('/_102035_/l2/newRelease/helpers/agentCommandRunner.js');
  const outcome = await runNewReleaseCommand('agentNewReleasePrompt', JSON.stringify({ moduleName: 'estoque', request: 'marcar' }), () => {}, {
    userId: () => 'user',
    moduleThread: async (project, name) => {
      assert.equal(name, 'estoque');
      assert.equal(project, 7);
      return { threadId: 'room-prompt' };
    },
    project: 7,
    context: (threadId, senderId, content) => ({
      isTest: true, task: undefined, message: { threadId, senderId, content, createAt: '', orderAt: '' },
    }),
    execute: async (agent, context) => {
      assert.equal(agent, 'agentNewReleasePrompt');
      assert.equal(context.message.threadId, 'room-prompt');
      context.task = task('done');
    },
  });
  assert.equal(outcome.task.status, 'done');
});
