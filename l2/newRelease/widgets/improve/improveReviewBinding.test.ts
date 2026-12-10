/// <mls fileReference="_102035_/l2/newRelease/widgets/improve/improveReviewBinding.test.ts" enhancement="_blank"/>

import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  L4_REVISION_SCHEMA,
  adoptL4ReviewResult,
  originalL4FileInfo,
  prepareL4Change,
  readActiveL4Change,
  readSealedL4Candidate,
  sealL4Revision,
  writeL4OutputRevision,
} from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { tobeArtifactFileInfo, type Ns5TobeArtifactPath } from '/_102035_/l2/solution/candidate/tobePaths.js';
import type { Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import { readImproveStore, writeImproveContribution, writeImproveDecision } from '/_102035_/l2/solution/improve/store.js';
import {
  bindImproveRequest,
  claimImproveRequestAttempt,
  readImproveRoundBinding,
  recordImproveRequestTask,
  sealImprovePostPromptRevision,
} from '/_102035_/l2/solution/improve/round.js';
import { bindImproveReviewRun } from './improveReviewBinding.ts';

const project = 102035;
const moduleName = 'orders';
const hash = (source: string) => `sha256:${createHash('sha256').update(source).digest('hex')}`;
const runId = 'run-review-1';

function installStorFixture() {
  const previous = (globalThis as { mls?: unknown }).mls;
  const files: Record<string, unknown> = {};
  const contents = new Map<string, string>();
  let writes = 0;
  const keyOf = (info: Ns5FileInfo) => `${info.project}:${info.level}:${info.folder || ''}:${info.shortName}${info.extension}`;
  const add = (info: Ns5FileInfo, content = '') => {
    const key = keyOf(info);
    contents.set(key, content);
    return files[key] = {
      ...info, status: 'unchanged', versionRef: '1',
      getContent: async () => contents.get(key) || '',
      getValueInfo: async () => ({ content: contents.get(key) || '' }),
    };
  };
  (globalThis as { mls?: unknown }).mls = {
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: Ns5FileInfo) => add(info),
      localStor: {
        setContent: async (file: Ns5FileInfo, value: { content: string }) => {
          writes += 1;
          contents.set(keyOf(file), value.content);
        },
      },
    },
    editor: { models: {}, getKeyModel: () => '' },
  };
  const values: Array<[Ns5TobeArtifactPath, object]> = [
    ['module.defs.ts', { schemaVersion: '2026-09-10-ns5-module-v2', moduleName }],
    ['journeys/index.defs.ts', { schemaVersion: 'fixture', journeys: [] }],
    ['ontology/index.defs.ts', { schemaVersion: 'fixture', entities: [] }],
    ['rules.defs.ts', { schemaVersion: 'fixture' }],
    ['workflows.defs.ts', { schemaVersion: 'fixture' }],
    ['access.defs.ts', { schemaVersion: 'fixture' }],
    ['integration.defs.ts', { schemaVersion: 'fixture' }],
  ];
  const sources = values.map(([path, value]) => ({ path, source: `export const fixture = ${JSON.stringify(value)} as const;\n` }));
  for (const item of sources) add(originalL4FileInfo(project, moduleName, 'base1', item.path), item.source);
  const json = (folder: string, shortName: string, value: unknown) => add(
    { project, level: 4, folder: `${moduleName}/${folder}`, shortName, extension: '.json' },
    JSON.stringify(value),
  );
  json('pipeline/releases', 'index', { releases: [{ baseId: 'base1' }] });
  json('pipeline/releases/base1', 'manifest', {
    schemaVersion: L4_REVISION_SCHEMA, project, moduleName, baseId: 'base1',
    files: Object.fromEntries(sources.map(item => [item.path, hash(item.source)])),
    schemas: Object.fromEntries(values.map(([path, value]) => [path, (value as { schemaVersion: string }).schemaVersion])),
  });
  return {
    sources,
    json,
    contents,
    writes: () => writes,
    restore: () => { (globalThis as { mls?: unknown }).mls = previous; },
  };
}

async function seedSelection(baseRevision: string) {
  const { artifact } = await writeImproveContribution(project, moduleName, [{
    moduleName, requirement: 'r', target: 'field.x', cause: 'definition.omits.x',
    source: { producer: 'plannerL2', layer: 'L2', code: 'test', authorId: 'planner', evidenceRefs: ['evidence:x'] },
    baseRevision, seenAt: '2026-12-10T12:01:00.000Z', title: 'Gap X', motivation: 'fixture proof',
    proposedChange: 'Add X', priority: 'must', classification: 'moduleGap', verificationStatus: 'verified',
  }]);
  const suggestionId = artifact.suggestions[0].id;
  await writeImproveDecision(project, moduleName, {
    id: 'selected-x', suggestionId, action: 'selected', revisionRef: baseRevision,
    origin: 'human', actorId: 'selector', occurredAt: '2026-12-10T12:02:00.000Z',
  });
  return suggestionId;
}

async function sealImproveR1(host: ReturnType<typeof installStorFixture>) {
  const prepared = await prepareL4Change(project, moduleName);
  const baseRevision = prepared.release.baseId;
  const suggestionId = await seedSelection(baseRevision);
  const request = '- Add X\n';
  const r0 = await sealL4Revision(project, moduleName, prepared.change.activeRevisionId, request);
  const requestRef = { project, moduleName, changeId: r0.changeId, requestRevisionId: r0.revisionId };
  const attemptId = 'attempt-1';
  const taskId = '20261210120300.1001';
  const threadId = 'thread-1';
  const messageId = `${threadId}/message-1`;
  await bindImproveRequest(requestRef, { baseRevision, selectedIds: [suggestionId], origin: 'human' });
  await claimImproveRequestAttempt(requestRef, { attemptId, occurredAt: '2026-12-10T12:03:00.000Z' });
  await recordImproveRequestTask(requestRef, { attemptId, taskId, threadId, messageId });
  const operation = '20261210120400-20261210120300-1001';
  host.json('tobe/operations', operation, {
    source: 'prompt', taskId, request, changes: [{ file: 'module.defs.ts', jsonPath: 'title' }],
  });
  const outcome = {
    task: { PK: taskId, messageid_created: messageId, status: 'done' },
    results: [JSON.stringify({
      written: true,
      files: [`l4/${moduleName}/tobe/operations/${operation}.json`],
      report: { written: true, request },
    })],
  };
  const r1 = await sealImprovePostPromptRevision(requestRef, {
    expectedChangeId: r0.changeId,
    expectedRevisionId: r0.revisionId,
    attemptId,
    expectedSelectedIds: [suggestionId],
    outcome,
  });
  return { baseRevision, suggestionId, request, requestRef, r0, r1, attemptId, taskId };
}

test('a manual sealed revision without Improve writes no round binding', async () => {
  const host = installStorFixture();
  try {
    for (const item of host.sources) {
      const info = tobeArtifactFileInfo(project, moduleName, item.path, 'asis');
      await (globalThis as { mls: { stor: { addOrUpdateFile: (info: Ns5FileInfo) => Promise<unknown> } } }).mls.stor.addOrUpdateFile(info);
      host.contents.set(`${project}:4:${info.folder}:${info.shortName}${info.extension}`, item.source);
    }
    const prepared = await prepareL4Change(project, moduleName);
    const sealed = await sealL4Revision(project, moduleName, prepared.change.activeRevisionId, 'manual request\n');
    const before = host.writes();
    const result = await bindImproveReviewRun({
      project, moduleName, changeId: sealed.changeId, inputRevisionId: sealed.revisionId, runId,
    });
    assert.deepEqual(result, { status: 'common' });
    assert.equal(host.writes(), before);
    assert.equal(await readImproveRoundBinding({
      project, moduleName, changeId: sealed.changeId, inputRevisionId: sealed.revisionId, runId,
    }), null);
  } finally { host.restore(); }
});

test('binds the real run from the sealed R0 and replays after R2 adoption', async () => {
  const host = installStorFixture();
  try {
    for (const item of host.sources) {
      const info = tobeArtifactFileInfo(project, moduleName, item.path, 'asis');
      await (globalThis as { mls: { stor: { addOrUpdateFile: (info: Ns5FileInfo) => Promise<unknown> } } }).mls.stor.addOrUpdateFile(info);
      host.contents.set(`${project}:4:${info.folder}:${info.shortName}${info.extension}`, item.source);
    }
    const sealed = await sealImproveR1(host);
    const identity = {
      project, moduleName, changeId: sealed.r1.changeId, inputRevisionId: sealed.r1.revisionId, runId,
    };
    const linked = await bindImproveReviewRun(identity);
    assert.equal(linked.status, 'bound');
    if (linked.status !== 'bound') return;
    assert.equal(linked.binding.ref.runId, runId);
    assert.equal(linked.binding.ref.inputRevisionId, sealed.r1.revisionId);
    assert.equal(linked.binding.requestRevisionId, sealed.r0.revisionId);
    assert.deepEqual(linked.binding.selectedIds, [sealed.suggestionId]);
    assert.equal(linked.binding.origin, 'human');
    assert.equal(linked.binding.baseRevision, sealed.baseRevision);
    const stored = await readImproveStore(project, moduleName);
    assert.equal(stored.history.filter(entry => entry.action === 'selected').length, 1);
    const beforeReplay = host.writes();
    assert.deepEqual(await bindImproveReviewRun(identity), linked);
    assert.equal(host.writes(), beforeReplay);

    const snapshot = await readSealedL4Candidate(project, moduleName, sealed.r1.changeId, sealed.r1.revisionId);
    if (!snapshot || !sealed.r1.requestHash) throw new Error('fixture seal missing');
    const outputRevisionId = `review-${'ab'.repeat(16)}`;
    await writeL4OutputRevision(project, moduleName, {
      changeId: sealed.r1.changeId,
      revisionId: outputRevisionId,
      baseId: sealed.baseRevision,
      requestRevision: sealed.r1.requestRevision,
      requestHash: sealed.r1.requestHash,
      changedPaths: [],
      sources: snapshot.sources,
    });
    await adoptL4ReviewResult(project, moduleName, {
      inputRevisionId: sealed.r1.revisionId,
      outputRevisionId,
    });
    const active = await readActiveL4Change(project, moduleName);
    assert.equal(active?.activeRevisionId, outputRevisionId);
    assert.deepEqual(await bindImproveReviewRun(identity), linked);
    assert.equal((await readImproveRoundBinding(identity))?.requestRevisionId, sealed.r0.revisionId);
  } finally { host.restore(); }
});

test('divergent or absent provenance and an inactive R1 block the first binding', async () => {
  const host = installStorFixture();
  try {
    for (const item of host.sources) {
      const info = tobeArtifactFileInfo(project, moduleName, item.path, 'asis');
      await (globalThis as { mls: { stor: { addOrUpdateFile: (info: Ns5FileInfo) => Promise<unknown> } } }).mls.stor.addOrUpdateFile(info);
      host.contents.set(`${project}:4:${info.folder}:${info.shortName}${info.extension}`, item.source);
    }
    const sealed = await sealImproveR1(host);
    const identity = {
      project, moduleName, changeId: sealed.r1.changeId, inputRevisionId: sealed.r1.revisionId, runId,
    };
    const manifestKey = `${project}:4:${moduleName}/pipeline/changes/${sealed.r1.changeId}/revisions/${sealed.r1.revisionId}:manifest.json`;
    const original = host.contents.get(manifestKey);
    if (!original) throw new Error('fixture manifest missing');
    const manifest = JSON.parse(original) as { improvePrompt?: { requestRevisionId: string } };
    host.contents.set(manifestKey, JSON.stringify({
      ...manifest,
      improvePrompt: { ...manifest.improvePrompt, requestRevisionId: 'other-request' },
    }));
    await assert.rejects(() => bindImproveReviewRun(identity), /provenance|seal|match/);
    assert.equal(await readImproveRoundBinding(identity), null);
    host.contents.set(manifestKey, JSON.stringify({ ...manifest, improvePrompt: { requestRevisionId: ' ', attemptId: 'a', taskId: 't' } }));
    await assert.rejects(() => bindImproveReviewRun(identity), /seal/);
    assert.equal(await readImproveRoundBinding(identity), null);
    host.contents.set(manifestKey, original);

    const taskKey = `${project}:4:${moduleName}/pipeline/improve/requests/${sealed.requestRef.changeId}/${sealed.requestRef.requestRevisionId}:task.json`;
    const taskBytes = host.contents.get(taskKey);
    host.contents.delete(taskKey);
    delete (globalThis as { mls: { stor: { files: Record<string, unknown> } } }).mls.stor.files[taskKey];
    await assert.rejects(() => bindImproveReviewRun(identity), /provenance|progress|match/);
    assert.equal(await readImproveRoundBinding(identity), null);
    if (taskBytes) {
      await (globalThis as { mls: { stor: { addOrUpdateFile: (info: Ns5FileInfo) => Promise<unknown> } } }).mls.stor.addOrUpdateFile({
        project, level: 4,
        folder: `${moduleName}/pipeline/improve/requests/${sealed.requestRef.changeId}/${sealed.requestRef.requestRevisionId}`,
        shortName: 'task', extension: '.json',
      });
      host.contents.set(taskKey, taskBytes);
    }

    const changeKey = `${project}:4:${moduleName}/pipeline/changes/${sealed.r1.changeId}:change.json`;
    const changeBytes = host.contents.get(changeKey);
    if (!changeBytes) throw new Error('fixture change missing');
    const change = JSON.parse(changeBytes) as { activeRevisionId: string };
    host.contents.set(changeKey, JSON.stringify({ ...change, activeRevisionId: sealed.r0.revisionId }));
    await assert.rejects(() => bindImproveReviewRun(identity), /active change/);
    assert.equal(await readImproveRoundBinding(identity), null);
    host.contents.set(changeKey, changeBytes);
  } finally { host.restore(); }
});
