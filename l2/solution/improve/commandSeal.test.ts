/// <mls fileReference="_102035_/l2/solution/improve/commandSeal.test.ts" enhancement="_blank" />
import assert from 'node:assert/strict';
import test from 'node:test';
import { writeSourceText } from '/_102035_/l2/solution/fs.js';
import { readActiveL4Change, sealL4Revision } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { claimImproveRequestAttempt, findImprovePostPromptRevision, recordImproveRequestTask, sealImprovePromptFromModule } from '/_102035_/l2/solution/improve/round.js';
import { prepareNs5ImproveRequest } from '/_102035_/l2/solution/improve/initialRequest.js';
import {
  finalizedAt, installFixture, moduleName, prepareNs5ImproveFixtureQuota, project,
} from '/_102035_/l2/solution/testing/ns5ImproveFixture.js';
import { readCommandImproveSeal } from '/_102035_/l2/solution/improve/commandSeal.js';

const attemptId = 'attempt-1';
const taskId = 'prompt-task';
const threadId = 'thread-1';
const messageId = threadId + '/message-1';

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

void test('l4_p4_508: an operation receipt from another task stays out of the command seal', async () => {
  const { host, ref } = await openRequest('task');
  try {
    await writeSourceText(
      { project, level: 4, folder: `${moduleName}/tobe/operations`, shortName: 'older-operation', extension: '.json' },
      JSON.stringify({ source: 'prompt', taskId: 'other-task', request: 'older request', changes: [{ file: 'module.defs.ts' }] }),
    );
    const manifest = await sealImprovePromptFromModule(ref, attemptId);
    assert.equal(manifest.changeId, ref.changeId);
    const located = await findImprovePostPromptRevision(ref);
    assert.equal(located.status, 'found');
    if (located.status === 'found') assert.equal(located.activation, 'active');
  } finally { host.restore(); }
});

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
    assert.equal(await readCommandImproveSeal(project, moduleName), 'none');
    assert.equal(host.writes(), before);
    assert.equal((await readActiveL4Change(project, moduleName))?.activeRevisionId, 'rev1');
  } finally { host.restore(); }
});

void test('an improve request that has no task yet refuses before the review', async () => {
  const { host } = await openRequest('attempted');
  try {
    await assert.rejects(
      () => readCommandImproveSeal(project, moduleName),
      /review\.improve_unsealed: the improve request has no task yet/,
    );
  } finally { host.restore(); }
});

void test('an improve request with a task and no sealed revision refuses and writes nothing', async () => {
  const { host } = await openRequest('task');
  try {
    const before = host.writes();
    await assert.rejects(
      () => readCommandImproveSeal(project, moduleName),
      /review\.improve_unsealed: the improve request has no sealed revision/,
    );
    assert.equal(host.writes(), before);
  } finally { host.restore(); }
});

void test('a sealed improve revision is ready to read, and a second read still writes nothing', async () => {
  const { host, ref } = await openRequest('task');
  try {
    const manifest = await sealImprovePromptFromModule(ref, attemptId);
    assert.equal(manifest.changeId, ref.changeId);
    const located = await findImprovePostPromptRevision(ref);
    assert.equal(located.status, 'found');
    if (located.status === 'found') assert.equal(located.activation, 'active');
    const before = host.writes();
    assert.equal(await readCommandImproveSeal(project, moduleName), 'ready');
    assert.equal(await readCommandImproveSeal(project, moduleName), 'ready');
    assert.equal(host.writes(), before);
  } finally { host.restore(); }
});

async function setActiveRevision(changeId: string, activeRevisionId: string): Promise<void> {
  const change = await readActiveL4Change(project, moduleName);
  assert.ok(change);
  await writeSourceText(
    { project, level: 4, folder: `${moduleName}/pipeline/changes/${changeId}`, shortName: 'change', extension: '.json' },
    JSON.stringify({ ...change, activeRevisionId }),
  );
}

void test('l4_p4_508: a sealed improve revision that is not active refuses, and one already followed is ready', async () => {
  const { host, ref } = await openRequest('task');
  try {
    const sealed = await sealImprovePromptFromModule(ref, attemptId);
    await setActiveRevision(ref.changeId, ref.requestRevisionId);
    const before = host.writes();
    await assert.rejects(
      () => readCommandImproveSeal(project, moduleName),
      /review\.improve_unsealed: the improve revision is sealed and not active/,
    );
    assert.equal(host.writes(), before);
    await setActiveRevision(ref.changeId, sealed.revisionId);
    const next = await sealL4Revision(project, moduleName, sealed.revisionId);
    assert.notEqual(next.revisionId, sealed.revisionId);
    assert.equal(await readCommandImproveSeal(project, moduleName), 'ready');
  } finally { host.restore(); }
});
