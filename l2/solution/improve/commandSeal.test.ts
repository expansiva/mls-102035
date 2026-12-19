/// <mls fileReference="_102035_/l2/solution/improve/commandSeal.test.ts" enhancement="_blank" />
import assert from 'node:assert/strict';
import test from 'node:test';
import type { TaskData } from '/_102036_/l2/shared/interfaces.js';
import { writeSourceText } from '/_102035_/l2/solution/fs.js';
import { readActiveL4Change } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { claimImproveRequestAttempt, findImprovePostPromptRevision, recordImproveRequestTask } from '/_102035_/l2/solution/improve/round.js';
import { prepareNs5ImproveRequest } from '/_102035_/l2/solution/improve/initialRequest.js';
import {
  finalizedAt, installFixture, moduleName, prepareNs5ImproveFixtureQuota, project,
} from '/_102035_/l2/solution/testing/ns5ImproveFixture.js';
import { sealOpenImproveRequest } from '/_102035_/l2/solution/improve/commandSeal.js';

const attemptId = 'attempt-1';
const taskId = 'prompt-task';
const threadId = 'thread-1';
const messageId = threadId + '/message-1';

function task(status: TaskData['status'], request: string): TaskData {
  const written = JSON.stringify({
    written: true,
    files: [`l4/${moduleName}/tobe/operations/prompt-operation.json`],
    report: { written: true, request },
  });
  return {
    PK: taskId, SK: 'metadata', title: '', owner: 'owner', team: null, status,
    last_updated: 0, last_update_log: null, messageid_created: messageId,
    iaCompressed: { longMemory: {}, queueBackEnd: [], queueFrontEnd: [], nextSteps: [{
      type: 'result', stepId: 1, stepTitle: 'written', interaction: null, nextSteps: [],
      status: 'completed', planning: { planId: 'write50', dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
      result: written,
    }] },
  };
}

async function openRequest(status: 'attempted' | 'task') {
  const host = installFixture();
  const { observed } = await prepareNs5ImproveFixtureQuota(host);
  const progress = await prepareNs5ImproveRequest({ project, moduleName, ns5TaskPk: observed.task.PK }, observed.task.owner);
  const ref = progress.binding.ref;
  await claimImproveRequestAttempt(ref, { attemptId, occurredAt: finalizedAt });
  if (status === 'task') {
    await recordImproveRequestTask(ref, { attemptId, taskId, messageId, threadId });
    await writeSourceText(
      { project, level: 4, folder: `${moduleName}/tobe/operations`, shortName: 'prompt-operation', extension: '.json' },
      JSON.stringify({ source: 'prompt', taskId, request: progress.binding.request, changes: [{ file: 'module.defs.ts' }] }),
    );
  }
  return { host, request: progress.binding.request, ref };
}

void test('a change with no improve request seals nothing', async () => {
  const host = installFixture();
  try {
    await writeSourceText(
      { project, level: 4, folder: `${moduleName}/pipeline/changes`, shortName: 'active', extension: '.json' },
      JSON.stringify({ changeId: 'change1' }),
    );
    await writeSourceText(
      { project, level: 4, folder: `${moduleName}/pipeline/changes/change1`, shortName: 'change', extension: '.json' },
      JSON.stringify({
        project, moduleName, changeId: 'change1', baseId: 'base1', activeRevisionId: 'rev1',
        requestRevision: 1, resultRevisionId: null, updatedAt: finalizedAt,
      }),
    );
    const before = host.writes();
    assert.equal(await sealOpenImproveRequest(project, moduleName), 'none');
    assert.equal(host.writes(), before);
    assert.equal((await readActiveL4Change(project, moduleName))?.activeRevisionId, 'rev1');
  } finally { host.restore(); }
});

void test('an improve request that has no task yet refuses before the review', async () => {
  const { host } = await openRequest('attempted');
  try {
    await assert.rejects(
      () => sealOpenImproveRequest(project, moduleName),
      /review\.improve_unsealed: the improve request has no task yet/,
    );
  } finally { host.restore(); }
});

void test('an improve request whose task is not done refuses', async () => {
  const { host, request } = await openRequest('task');
  try {
    await assert.rejects(
      () => sealOpenImproveRequest(project, moduleName, { readTask: async () => task('in progress', request) }),
      /review\.improve_unsealed: the improve request task is in progress/,
    );
  } finally { host.restore(); }
});

void test('a done improve request seals the post-prompt revision, and a second call reports it', async () => {
  const { host, request, ref } = await openRequest('task');
  try {
    const readTask = async () => task('done', request);
    assert.equal(await sealOpenImproveRequest(project, moduleName, { readTask }), 'sealed');
    const located = await findImprovePostPromptRevision(ref);
    assert.equal(located.status, 'found');
    if (located.status === 'found') assert.equal(located.activation, 'active');
    assert.equal(await sealOpenImproveRequest(project, moduleName, { readTask }), 'already');
  } finally { host.restore(); }
});
