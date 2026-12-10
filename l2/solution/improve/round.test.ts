/// <mls fileReference="_102035_/l2/solution/improve/round.test.ts" enhancement="_blank"/>
import { finishInitialImproveDelivery } from '/_102035_/l2/solution/improve/initialDelivery.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { L4_REVISION_SCHEMA, originalL4FileInfo, prepareL4Change, readActiveL4Change, sealL4Revision, deactivateL4Change } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { readImproveStore, writeImproveContribution, writeImproveDecision } from '/_102035_/l2/solution/improve/store.js';
import { bindImproveRequest, bindImproveRound, claimImproveRequestAttempt, findImprovePostPromptRevision, findImproveRequestProgress, findImproveRoundsByRequest, readImproveRequestBinding, readImproveRequestProgress, readImproveRound, readImproveRoundBinding, readImproveRoundCalculation, recordImproveRequestTask, recordImproveRoundCalculated, recordImproveRoundStop, recordImproveRoundVerdict, sealImprovePostPromptRevision } from '/_102035_/l2/solution/improve/round.js';
import type { Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import { tobeArtifactFileInfo, type Ns5TobeArtifactPath } from '/_102035_/l2/solution/candidate/tobePaths.js';

import { writeL4OutputRevision, readSealedL4Candidate, adoptL4ReviewResult } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { buildCandidateResult, buildCandidateSnapshot, candidateMarkResult, candidatePublish, candidateRead } from '/_102035_/l2/solution/candidate/candidateGateway.js';
import { sha256Tobe } from '/_102035_/l2/solution/candidate/tobeDiff.js';

const project = 102035;
const moduleName = 'fixture';
const hash = (source: string) => `sha256:${createHash('sha256').update(source).digest('hex')}`;

function installStorFixture() {
  const previous = (globalThis as any).mls;
  const files: Record<string, any> = {};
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
  (globalThis as any).mls = {
    stor: { files, getKeyToFile: keyOf, addOrUpdateFile: async (info: Ns5FileInfo) => add(info),
      localStor: { setContent: async (file: Ns5FileInfo, value: { content: string }) => {
        writes++; contents.set(keyOf(file), value.content);
      } },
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
  const json = (folder: string, shortName: string, value: unknown) => add({ project, level: 4, folder: `${moduleName}/${folder}`, shortName, extension: '.json' }, JSON.stringify(value));
  json('pipeline/releases', 'index', { releases: [{ baseId: 'base1' }] });
  json('pipeline/releases/base1', 'manifest', {
    schemaVersion: L4_REVISION_SCHEMA, project, moduleName, baseId: 'base1',
    files: Object.fromEntries(sources.map(item => [item.path, hash(item.source)])),
    schemas: Object.fromEntries(values.map(([path, value]) => [path, (value as { schemaVersion: string }).schemaVersion])),
  });
  sources[0].source += '// saída alterada: ação\n';
  return { sources, add, json, contents, writes: () => writes, restore: () => { (globalThis as any).mls = previous; } };
}


test('binding uses the exact effective decision and survives deactivation', async () => {
  const host = installStorFixture();
  try {
    for (const { path, source } of host.sources) host.add(tobeArtifactFileInfo(project, moduleName, path, 'asis'), source);
    const prepared = await prepareL4Change(project, moduleName);
    const baseRevision = prepared.release.baseId;
    const { artifact } = await writeImproveContribution(project, moduleName, [{
      moduleName, requirement: 'r', target: 'field.x', cause: 'definition.omits.x',
      source: { producer: 'plannerL2', layer: 'L2', code: 'test', authorId: 'planner', evidenceRefs: ['evidence:x'] },
      baseRevision, seenAt: '2026-12-10T12:01:00.000Z', title: 'Gap X', motivation: 'fixture proof',
      proposedChange: 'Add X', priority: 'must', classification: 'moduleGap', verificationStatus: 'verified',
    }]);
    const suggestionId = artifact.suggestions[0].id;
    await writeImproveDecision(project, moduleName, {
      id: 'old', suggestionId, action: 'selected', revisionRef: baseRevision,
      origin: 'automatic', actorId: 'automaton', occurredAt: '2026-12-10T12:02:00.000Z',
    });
    await writeImproveDecision(project, moduleName, {
      id: 'off', suggestionId, action: 'deselected', revisionRef: baseRevision,
      origin: 'human', actorId: 'alice', occurredAt: '2026-12-10T12:03:00.000Z',
    });
    const chosen = {
      id: 'last', suggestionId, action: 'selected' as const, revisionRef: baseRevision, baseRevision,
      origin: 'human' as const, actorId: 'bob', occurredAt: '2026-12-10T12:04:00.000Z',
    };
    await writeImproveDecision(project, moduleName, chosen);
    const callerText = '- Add X\n';
    const trimmed = await sealL4Revision(project, moduleName, prepared.change.activeRevisionId, callerText.trim());
    const trimmedRef = { project, moduleName, changeId: trimmed.changeId, requestRevisionId: trimmed.revisionId };
    await assert.rejects(() => bindImproveRequest(trimmedRef, {
      baseRevision, selectedIds: [suggestionId], origin: 'human',
    }), /request mismatch/);
    assert.equal(await readImproveRequestBinding(trimmedRef), null);
    const sealed = await sealL4Revision(project, moduleName, trimmed.revisionId, callerText);
    const requestRef = { project, moduleName, changeId: sealed.changeId, requestRevisionId: sealed.revisionId };
    const options = { baseRevision, selectedIds: [suggestionId], origin: 'human' as const, requestRevisionId: sealed.revisionId };
    assert.equal(await readImproveRequestBinding(requestRef), null);
    const receipt = await bindImproveRequest(requestRef, options);
    assert.equal(receipt.request, callerText);
    assert.equal(receipt.request.endsWith('\n'), true);
    assert.equal(receipt.requestHash, sealed.requestHash);
    assert.equal(receipt.requestHash, hash(callerText));
    assert.deepEqual(receipt.selection, [chosen]);
    assert.equal('runId' in receipt.ref, false);
    const requestKey = `${project}:4:${moduleName}/pipeline/improve/requests/${requestRef.changeId}/${requestRef.requestRevisionId}:binding.json`;
    assert.equal(host.contents.has(requestKey), true);
    await assert.rejects(() => bindImproveRequest({ ...requestRef, requestRevisionId: String(sealed.requestRevision) }, options), /active change/);
    const originalReceipt = host.contents.get(requestKey)!;
    host.contents.set(requestKey, JSON.stringify({ ...receipt, request: '- different text' }));
    await assert.rejects(() => readImproveRequestBinding(requestRef), /binding/);
    host.contents.set(requestKey, originalReceipt);
    const afterReceipt = host.writes();
    await assert.rejects(() => bindImproveRequest(requestRef, { ...options, origin: 'automatic' }));
    assert.equal(host.writes(), afterReceipt);
    assert.deepEqual(await bindImproveRequest(requestRef, options), receipt);

    await writeImproveDecision(project, moduleName, {
      id: 'gap', suggestionId, action: 'deselected', revisionRef: baseRevision,
      origin: 'human', actorId: 'carol', occurredAt: '2026-12-10T12:05:00.000Z',
    });
    const earlyRound = { project, moduleName, changeId: sealed.changeId, inputRevisionId: sealed.revisionId, runId: 'test-run' };
    await assert.rejects(() => bindImproveRound(earlyRound, options), /request/);
    assert.equal(await readImproveRoundBinding(earlyRound), null);

    const rewritten = {
      id: 'rewritten', suggestionId, action: 'selected' as const, revisionRef: baseRevision, baseRevision,
      origin: 'human' as const, actorId: 'carol', occurredAt: '2026-12-10T12:06:00.000Z',
    };
    await writeImproveDecision(project, moduleName, rewritten);
    const changedSeal = await sealL4Revision(project, moduleName, sealed.revisionId, '- Add X extra');
    await assert.rejects(() => bindImproveRequest(
      { ...requestRef, requestRevisionId: changedSeal.revisionId },
      options,
    ), /request/);
    assert.equal(await readImproveRequestBinding({ ...requestRef, requestRevisionId: changedSeal.revisionId }), null);
    const changedRound = { ...earlyRound, inputRevisionId: changedSeal.revisionId };
    await assert.rejects(() => bindImproveRound(changedRound, options), /seal/);
    assert.equal(await readImproveRoundBinding(changedRound), null);

    const later = await sealL4Revision(project, moduleName, changedSeal.revisionId, callerText);
    const laterRef = { ...requestRef, requestRevisionId: later.revisionId };
    const laterReceipt = await bindImproveRequest(laterRef, options);
    assert.notEqual(laterReceipt.ref.requestRevisionId, receipt.ref.requestRevisionId);
    assert.equal(laterReceipt.request, callerText);
    assert.deepEqual(await readImproveRequestBinding(requestRef), receipt);

    const ref = { project, moduleName, changeId: later.changeId, inputRevisionId: later.revisionId, runId: 'test-run' };
    const bound = await bindImproveRound(ref, options);
    assert.deepEqual(bound.selection, [chosen]);
    assert.equal(bound.selection[0].actorId, 'bob');
    assert.equal(bound.requestRevisionId, sealed.revisionId);
    assert.equal(bound.requestHash, receipt.requestHash);
    await deactivateL4Change(project, moduleName);
    assert.equal(await readActiveL4Change(project, moduleName), null);
    const before = host.writes();
    assert.deepEqual(await readImproveRequestBinding(requestRef), receipt);
    assert.deepEqual(await bindImproveRequest(requestRef, options), receipt);
    await assert.rejects(() => claimImproveRequestAttempt(requestRef, {
      attemptId: 'stale', occurredAt: '2026-12-10T12:07:00.000Z',
    }), /active change mismatch/);
    assert.deepEqual(await readImproveRoundBinding(ref), bound);
    const key = `${project}:4:${moduleName}/pipeline/improve/rounds/${ref.changeId}/${ref.inputRevisionId}/${ref.runId}:binding.json`;
    const writesBeforeRoundLookup = host.writes();
    const locatedRound = await findImproveRoundsByRequest(requestRef);
    assert.equal(host.writes(), writesBeforeRoundLookup);
    assert.equal(locatedRound.status, 'found');
    if (locatedRound.status !== 'found') return;
    assert.deepEqual(locatedRound.binding, bound);
    assert.equal(locatedRound.binding.ref.runId, ref.runId);
    assert.equal(locatedRound.binding.ref.inputRevisionId, ref.inputRevisionId);
    assert.deepEqual(await findImproveRoundsByRequest(laterRef), { status: 'missing', candidates: [] });
    assert.deepEqual(await findImproveRoundsByRequest({ ...requestRef, project: project + 1 }), { status: 'missing', candidates: [] });
    const otherRun = { ...ref, runId: 'other-run' };
    const otherStored = { ...bound, ref: otherRun };
    host.add({
      project, level: 4,
      folder: `${moduleName}/pipeline/improve/rounds/${ref.changeId}/${ref.inputRevisionId}/${otherRun.runId}`,
      shortName: 'binding', extension: '.json',
    }, JSON.stringify(otherStored));
    const ambiguous = await findImproveRoundsByRequest(requestRef);
    assert.equal(ambiguous.status, 'ambiguous');
    if (ambiguous.status !== 'ambiguous') return;
    assert.deepEqual(ambiguous.candidates.map(item => item.ref.runId).sort(), [ref.runId, otherRun.runId].sort());
    const otherKey = `${project}:4:${moduleName}/pipeline/improve/rounds/${ref.changeId}/${ref.inputRevisionId}/${otherRun.runId}:binding.json`;
    delete (globalThis as { mls: { stor: { files: Record<string, unknown> } } }).mls.stor.files[otherKey];
    host.add({
      project, level: 4,
      folder: `${moduleName}/pipeline/improve/rounds/${ref.changeId}/not a segment`,
      shortName: 'binding', extension: '.json',
    }, '{}');
    await assert.rejects(() => findImproveRoundsByRequest(requestRef), /corrupt/);
    const badKey = `${project}:4:${moduleName}/pipeline/improve/rounds/${ref.changeId}/not a segment:binding.json`;
    delete (globalThis as { mls: { stor: { files: Record<string, unknown> } } }).mls.stor.files[badKey];
    host.contents.set(key, JSON.stringify({ ...bound, requestHash: `sha256:${'cd'.repeat(32)}` }));
    await assert.rejects(() => findImproveRoundsByRequest(requestRef), /does not match the original request/);
    host.contents.set(key, JSON.stringify(bound));
    assert.equal((await findImproveRoundsByRequest(requestRef)).status, 'found');
    assert.equal(host.writes(), writesBeforeRoundLookup);
    assert.deepEqual(await bindImproveRound(ref, options), bound);
    await assert.rejects(() => bindImproveRound(ref, { ...options, origin: 'automatic' }));
    await assert.rejects(() => bindImproveRound(ref, { ...options, requestRevisionId: later.revisionId }));
    assert.equal(host.writes(), before);
    const invalid = { ...bound, selection: [{ ...chosen, suggestionId: 'sug:other' }] };
    host.contents.set(key, JSON.stringify(invalid));
    await assert.rejects(() => readImproveRoundBinding(ref), /selection/);
    assert.equal(host.writes(), before);
  } finally { host.restore(); }
});

test('request attempt and task marks follow the sealed receipt after the active change is gone', async () => {
  const host = installStorFixture();
  try {
    for (const { path, source } of host.sources) host.add(tobeArtifactFileInfo(project, moduleName, path, 'asis'), source);
    const prepared = await prepareL4Change(project, moduleName);
    const baseRevision = prepared.release.baseId;
    const { artifact } = await writeImproveContribution(project, moduleName, [{
      moduleName, requirement: 'r', target: 'field.x', cause: 'definition.omits.x',
      source: { producer: 'plannerL2', layer: 'L2', code: 'test', authorId: 'planner', evidenceRefs: ['evidence:x'] },
      baseRevision, seenAt: '2026-12-10T12:01:00.000Z', title: 'Gap X', motivation: 'fixture proof',
      proposedChange: 'Add X', priority: 'must', classification: 'moduleGap', verificationStatus: 'verified',
    }]);
    const suggestionId = artifact.suggestions[0].id;
    const chosen = {
      id: 'last', suggestionId, action: 'selected' as const, revisionRef: baseRevision, baseRevision,
      origin: 'human' as const, actorId: 'bob', occurredAt: '2026-12-10T12:04:00.000Z',
    };
    await writeImproveDecision(project, moduleName, chosen);
    const callerText = '- Add X\n';
    const sealed = await sealL4Revision(project, moduleName, prepared.change.activeRevisionId, callerText);
    const requestRef = { project, moduleName, changeId: sealed.changeId, requestRevisionId: sealed.revisionId };
    const options = { baseRevision, selectedIds: [suggestionId], origin: 'human' as const };
    assert.equal(await readImproveRequestProgress(requestRef), null);
    const receipt = await bindImproveRequest(requestRef, options);
    const preparedProgress = await readImproveRequestProgress(requestRef);
    assert.equal(preparedProgress?.status, 'prepared');
    if (preparedProgress?.status !== 'prepared') return;
    assert.deepEqual(preparedProgress.binding, receipt);

    await assert.rejects(() => recordImproveRequestTask(requestRef, {
      attemptId: 'mark-1', taskId: 'task-1', threadId: 'thread-1', messageId: 'message-1',
    }), /attempt missing/);
    await assert.rejects(() => claimImproveRequestAttempt(requestRef, { attemptId: '', occurredAt: '2026-12-10T12:07:00.000Z' }), /attempt/);

    const mark = { attemptId: 'mark-1', occurredAt: '2026-12-10T12:07:00.000Z' };
    const [first, second] = await Promise.all([
      claimImproveRequestAttempt(requestRef, mark),
      claimImproveRequestAttempt(requestRef, mark),
    ]);
    const claims = [first, second].sort((left, right) => Number(right.claimed) - Number(left.claimed));
    assert.deepEqual(claims.map(item => item.claimed), [true, false]);
    assert.equal(claims[0].progress.status, 'attempted');
    assert.equal(claims[1].progress.status, 'attempted');
    if (claims[0].progress.status !== 'attempted' || claims[1].progress.status !== 'attempted') return;
    assert.deepEqual(claims[0].progress.attempt, mark);
    assert.deepEqual(claims[1].progress.attempt, mark);
    assert.deepEqual(claims[0].progress.binding, receipt);
    const attemptKey = `${project}:4:${moduleName}/pipeline/improve/requests/${requestRef.changeId}/${requestRef.requestRevisionId}:attempt.json`;
    const attemptBytes = host.contents.get(attemptKey);
    await deactivateL4Change(project, moduleName);
    assert.equal(await readActiveL4Change(project, moduleName), null);
    assert.equal((await readImproveRequestProgress(requestRef))?.status, 'attempted');
    const writesAfterClaim = host.writes();
    const retry = await claimImproveRequestAttempt(requestRef, mark);
    assert.equal(retry.claimed, false);
    assert.equal(retry.progress.status, 'attempted');
    assert.equal(host.writes(), writesAfterClaim);
    await assert.rejects(() => claimImproveRequestAttempt(requestRef, { ...mark, attemptId: 'mark-2' }), /conflict/);
    await assert.rejects(() => claimImproveRequestAttempt(requestRef, { ...mark, occurredAt: '2026-12-10T12:08:00.000Z' }), /conflict/);
    assert.equal(host.contents.get(attemptKey), attemptBytes);
    assert.equal(host.writes(), writesAfterClaim);

    const callback = { attemptId: 'mark-1', taskId: 'task-1', threadId: 'thread-1', messageId: 'message-1' };
    const recorded = await recordImproveRequestTask(requestRef, callback);
    assert.deepEqual(recorded, callback);
    const taskKey = `${project}:4:${moduleName}/pipeline/improve/requests/${requestRef.changeId}/${requestRef.requestRevisionId}:task.json`;
    const taskBytes = host.contents.get(taskKey);
    const writesAfterTask = host.writes();
    assert.deepEqual(await recordImproveRequestTask(requestRef, { ...callback }), callback);
    assert.equal(host.writes(), writesAfterTask);
    assert.equal(host.contents.get(taskKey), taskBytes);
    const known = await claimImproveRequestAttempt(requestRef, mark);
    assert.equal(known.claimed, false);
    assert.equal(known.progress.status, 'task');
    if (known.progress.status !== 'task') return;
    assert.deepEqual(known.progress.task, callback);
    assert.deepEqual(await readImproveRequestProgress(requestRef), known.progress);
    await assert.rejects(() => recordImproveRequestTask(requestRef, { ...callback, taskId: 'task-2' }), /conflict/);
    await assert.rejects(() => recordImproveRequestTask(requestRef, { ...callback, threadId: 'thread-2' }), /conflict/);
    await assert.rejects(() => recordImproveRequestTask(requestRef, { ...callback, messageId: 'message-2' }), /conflict/);
    await assert.rejects(() => recordImproveRequestTask(requestRef, { ...callback, attemptId: 'mark-2' }), /conflict/);
    await assert.rejects(() => recordImproveRequestTask(requestRef, { ...callback, taskId: ' ' }), /task/);
    assert.equal(host.contents.get(taskKey), taskBytes);
    assert.equal(host.contents.get(attemptKey), attemptBytes);
    const storedAttempt = JSON.parse(attemptBytes!);
    host.contents.set(attemptKey, JSON.stringify({ ...storedAttempt, ref: { ...storedAttempt.ref, changeId: 'other-change' } }));
    await assert.rejects(() => readImproveRequestProgress(requestRef), /scope/);
    host.contents.set(attemptKey, attemptBytes!);
    const storedTask = JSON.parse(taskBytes!);
    host.contents.set(taskKey, JSON.stringify({ ...storedTask, requestHash: `sha256:${'ab'.repeat(32)}` }));
    await assert.rejects(() => readImproveRequestProgress(requestRef), /task/);
    host.contents.set(taskKey, taskBytes!);
    assert.equal((await readImproveRequestProgress(requestRef))?.status, 'task');

    const scope = { project, moduleName, changeId: requestRef.changeId };
    const writesBeforeLookup = host.writes();
    const located = await findImproveRequestProgress(scope);
    assert.equal(host.writes(), writesBeforeLookup);
    assert.equal(located.status, 'found');
    if (located.status !== 'found') return;
    assert.deepEqual(located.candidates[0].binding.ref, requestRef);
    assert.equal(located.candidates[0].status, 'task');
    if (located.candidates[0].status !== 'task') return;
    assert.deepEqual(located.candidates[0].task, callback);
    assert.equal(located.candidates[0].binding.origin, 'human');
    assert.deepEqual(await findImproveRequestProgress({ project: project + 1, moduleName, changeId: requestRef.changeId }), { status: 'missing', candidates: [] });
    assert.deepEqual(await findImproveRequestProgress({ project, moduleName: 'othermod', changeId: requestRef.changeId }), { status: 'missing', candidates: [] });
    assert.deepEqual(await findImproveRequestProgress({ project, moduleName, changeId: 'otherchange' }), { status: 'missing', candidates: [] });
    await assert.rejects(() => findImproveRequestProgress({ project, moduleName, changeId: 'bad/id' }), /segment/);
    await assert.rejects(() => findImproveRequestProgress({ project: 0, moduleName, changeId: requestRef.changeId }), /project/);
    assert.equal(host.writes(), writesBeforeLookup);
    // Restore the fixture pointer to model a new client with a later active seal.
    host.json('pipeline/changes', 'active', { changeId: sealed.changeId });
    const nextSeal = await sealL4Revision(project, moduleName, sealed.revisionId, callerText);
    assert.notEqual(nextSeal.revisionId, requestRef.requestRevisionId);
    assert.equal((await readActiveL4Change(project, moduleName))?.activeRevisionId, nextSeal.revisionId);
    const writesAfterSeal = host.writes();
    assert.deepEqual(await findImproveRequestProgress(scope), located);
    assert.equal(host.writes(), writesAfterSeal);
    const secondRef = { ...requestRef, requestRevisionId: nextSeal.revisionId };
    await bindImproveRequest(secondRef, options);
    await deactivateL4Change(project, moduleName);
    assert.equal(await readActiveL4Change(project, moduleName), null);
    const both = await findImproveRequestProgress(scope);
    assert.equal(both.status, 'ambiguous');
    if (both.status !== 'ambiguous') return;
    assert.equal(both.candidates.length, 2);
    const refs = both.candidates.map(item => item.binding.ref.requestRevisionId).sort();
    assert.deepEqual(refs, [requestRef.requestRevisionId, secondRef.requestRevisionId].sort());
    assert.notEqual(both.candidates[0].binding.ref.requestRevisionId, both.candidates[1].binding.ref.requestRevisionId);
    const writesAfterReceipts = host.writes();
    host.add({
      project, level: 4,
      folder: `${moduleName}/pipeline/improve/requests/${requestRef.changeId}/orphanrev`,
      shortName: 'attempt', extension: '.json',
    }, JSON.stringify({ attemptId: 'orphan' }));
    await assert.rejects(
      () => findImproveRequestProgress(scope),
      (error: Error & { cause?: Error }) => error.message.includes('orphanrev') && error.cause instanceof Error,
    );
    const orphanKey = `${project}:4:${moduleName}/pipeline/improve/requests/${requestRef.changeId}/orphanrev:attempt.json`;
    delete (globalThis as { mls: { stor: { files: Record<string, unknown> } } }).mls.stor.files[orphanKey];
    host.contents.set(taskKey, JSON.stringify({ ...storedTask, requestHash: `sha256:${'ab'.repeat(32)}` }));
    await assert.rejects(
      () => findImproveRequestProgress(scope),
      (error: Error & { cause?: Error }) => error.message.includes(requestRef.requestRevisionId) && error.cause instanceof Error,
    );
    host.contents.set(taskKey, taskBytes!);
    assert.equal(host.writes(), writesAfterReceipts);
  } finally { host.restore(); }
});

test('missing round binding is null and a bad segment throws', async () => {
  await assert.rejects(
    () => readImproveRoundBinding({
      project: 102035,
      moduleName: 'orders',
      changeId: 'bad/id',
      inputRevisionId: 'rev1',
      runId: 'run1',
    }),
    /segment/,
  );

  const previous = (globalThis as { mls?: unknown }).mls;
  const keyOf = (info: { project: number; level: number; folder?: string; shortName: string; extension: string }) =>
    `${info.project}:${info.level}:${info.folder || ''}:${info.shortName}${info.extension}`;
  (globalThis as { mls?: unknown }).mls = { stor: { files: {}, getKeyToFile: keyOf } };
  try {
    const binding = await readImproveRoundBinding({
      project: 102035,
      moduleName: 'orders',
      changeId: 'change1',
      inputRevisionId: 'rev1',
      runId: 'run1',
    });
    assert.equal(binding, null);
    const requestBinding = await readImproveRequestBinding({
      project: 102035,
      moduleName: 'orders',
      changeId: 'change1',
      requestRevisionId: 'request1',
    });
    assert.equal(requestBinding, null);
  } finally {
    (globalThis as { mls?: unknown }).mls = previous;
  }
});

test('calculation receipt requires a ready in-scope run and does not adopt or pass the gate on the fixture', async () => {
  const host = installStorFixture();
  try {
    for (const { path, source } of host.sources) host.add(tobeArtifactFileInfo(project, moduleName, path, 'asis'), source);
    const prepared = await prepareL4Change(project, moduleName);
    const baseRevision = prepared.release.baseId;
    const { artifact } = await writeImproveContribution(project, moduleName, [{
      moduleName, requirement: 'r', target: 'field.x', cause: 'definition.omits.x',
      source: { producer: 'plannerL2', layer: 'L2', code: 'test', authorId: 'planner', evidenceRefs: ['evidence:x'] },
      baseRevision, seenAt: '2026-12-10T12:01:00.000Z', title: 'Gap X', motivation: 'fixture proof',
      proposedChange: 'Add X', priority: 'must', classification: 'moduleGap', verificationStatus: 'verified',
    }]);
    const suggestionId = artifact.suggestions[0].id;
    await writeImproveDecision(project, moduleName, {
      id: 'last', suggestionId, action: 'selected', revisionRef: baseRevision, baseRevision,
      origin: 'human', actorId: 'bob', occurredAt: '2026-12-10T12:04:00.000Z',
    });
    const callerText = '- Add X\n';
    const sealed = await sealL4Revision(project, moduleName, prepared.change.activeRevisionId, callerText);
    const requestRef = { project, moduleName, changeId: sealed.changeId, requestRevisionId: sealed.revisionId };
    const options = { baseRevision, selectedIds: [suggestionId], origin: 'human' as const, requestRevisionId: sealed.revisionId };
    await bindImproveRequest(requestRef, options);
    const later = await sealL4Revision(project, moduleName, sealed.revisionId, callerText);
    const ref = { project, moduleName, changeId: later.changeId, inputRevisionId: later.revisionId, runId: 'test-run' };
    const bound = await bindImproveRound(ref, options);
    const bare = 'ab'.repeat(32);
    const outputHex = 'e'.repeat(32);
    const run = {
      runId: ref.runId,
      status: 'ready',
      binding: {
        project, moduleName, changeId: ref.changeId, baseId: baseRevision,
        inputRevisionId: ref.inputRevisionId, requestHash: bound.requestHash,
        inputSnapshotHash: `sha256:${bare}`,
      },
      candidateResult: {
        resultId: 'result-1',
        resultHash: 'cd'.repeat(32),
        resultRevisionId: ref.inputRevisionId,
        resultSnapshotHash: bare,
        manifest: {
          runId: `result-${outputHex}`,
          taskId: 'task-1',
          status: 'completed',
          outputSnapshotHash: 'ef'.repeat(32),
          traceHash: 'aa'.repeat(32),
        },
      },
    };
    assert.equal(await readImproveRoundCalculation(ref), null);
    const before = host.writes();
    await assert.rejects(() => recordImproveRoundCalculated(ref, { ...run, status: 'pending' }), /not ready/);
    await assert.rejects(() => recordImproveRoundCalculated(ref, { ...run, runId: 'other-run' }), /not ready/);
    await assert.rejects(() => recordImproveRoundCalculated(ref, {
      ...run,
      binding: { ...run.binding, baseId: 'other-base' },
    }), /scope/);
    await assert.rejects(() => recordImproveRoundCalculated(ref, {
      ...run,
      binding: { ...run.binding, requestHash: `sha256:${'11'.repeat(32)}` },
    }), /scope/);
    await assert.rejects(() => recordImproveRoundCalculated(ref, run), /adoption/);
    assert.equal(await readImproveRoundCalculation(ref), null);
    assert.equal(host.writes(), before);
    const calcKey = `${project}:4:${moduleName}/pipeline/improve/rounds/${ref.changeId}/${ref.inputRevisionId}/${ref.runId}:calculation.json`;
    assert.equal(host.contents.has(calcKey), false);

    const planted = {
      ref, baseRevision, requestHash: bound.requestHash, outputRevisionId: `review-${outputHex}`,
      resultId: 'result-1', resultHash: 'cd'.repeat(32),
      inputSnapshotHash: `sha256:${bare}`, outputSnapshotHash: 'ef'.repeat(32),
      pipelineSnapshotHash: `sha256:${'aa'.repeat(32)}`, taskId: 'task-1',
    };
    host.contents.set(calcKey, JSON.stringify({ ...planted, outputSnapshotHash: 'zz' }));
    host.add({
      project, level: 4,
      folder: `${moduleName}/pipeline/improve/rounds/${ref.changeId}/${ref.inputRevisionId}/${ref.runId}`,
      shortName: 'calculation', extension: '.json',
    }, JSON.stringify({ ...planted, outputSnapshotHash: 'zz' }));
    await assert.rejects(() => readImproveRoundCalculation(ref), /calculation/);
    host.contents.set(calcKey, JSON.stringify(planted));
    await deactivateL4Change(project, moduleName);
    assert.equal(await readActiveL4Change(project, moduleName), null);
    const writesAfterPlant = host.writes();
    assert.deepEqual(await readImproveRoundCalculation(ref), planted);
    assert.deepEqual(await recordImproveRoundCalculated(ref, {
      ...run,
      binding: { ...run.binding, inputSnapshotHash: bare },
    }), planted);
    await assert.rejects(() => recordImproveRoundCalculated(ref, {
      ...run,
      candidateResult: { ...run.candidateResult, resultHash: '12'.repeat(32) },
    }), /conflict/);
    assert.equal(host.writes(), writesAfterPlant);
  } finally { host.restore(); }
});

test('calculation receipt requires the actual complete pipeline and adopted candidate, then replays inactive', async () => {
  const host = installStorFixture();
  try {
    for (const { path, source } of host.sources) host.add(tobeArtifactFileInfo(project, moduleName, path, 'asis'), source);
    const prepared = await prepareL4Change(project, moduleName);
    const baseId = prepared.release.baseId;
    const { artifact } = await writeImproveContribution(project, moduleName, [{
      moduleName, requirement: 'r', target: 'field.x', cause: 'definition.omits.x',
      source: { producer: 'plannerL2', layer: 'L2', code: 'test', authorId: 'planner', evidenceRefs: ['evidence:x'] },
      baseRevision: baseId, seenAt: '2026-12-10T12:01:00.000Z', title: 'Gap X', motivation: 'fixture proof',
      proposedChange: 'Add X', priority: 'must', classification: 'moduleGap', verificationStatus: 'verified',
    }]);
    const suggestionId = artifact.suggestions[0].id;
    await writeImproveDecision(project, moduleName, {
      id: 'selection-1', suggestionId, action: 'selected', revisionRef: baseId,
      origin: 'human', actorId: 'tester', occurredAt: '2026-12-10T12:02:00.000Z',
    });
    const request = '- Add X\n';
    const origin = 'human' as const;
    const early = await sealL4Revision(project, moduleName, prepared.change.activeRevisionId, request);
    const initialRef = { project, moduleName, changeId: early.changeId, requestRevisionId: early.revisionId };
    await bindImproveRequest(initialRef, { baseRevision: baseId, selectedIds: [suggestionId], origin });
    const late = await sealL4Revision(project, moduleName, early.revisionId, request);
    const ref = { project, moduleName, changeId: early.changeId, inputRevisionId:late.revisionId, runId:'review-run-1' };
    await bindImproveRound(ref, { baseRevision:baseId, selectedIds:[suggestionId], origin, requestRevisionId:early.revisionId });
    const inputSeal = await readSealedL4Candidate(project,moduleName,late.changeId,late.revisionId);
    assert.ok(inputSeal);
    assert.ok(late.requestHash);
    const inputSnapshot = await buildCandidateSnapshot({ baseId, requestRevision:late.requestRevision, request, sources:inputSeal.sources });
    const published = await candidatePublish({ project, moduleName, changeId:late.changeId, revisionId:late.revisionId,
      requestId:'publish-input', expectedRevisionId:null, snapshot:inputSnapshot });
    assert.equal(published.status,'committed');
    if (published.status !== 'committed') throw new Error('fixture input publication failed');
    const resultRunId = 'result-2b9774db38c20e91680bb38a671c1588';
    const outputRevisionId = 'review-2b9774db38c20e91680bb38a671c1588';
    const outputSources = inputSeal.sources.map((file,index)=>index===0?{...file,source:file.source+'// review output\n'}:file);
    const output = await writeL4OutputRevision(project,moduleName,{
      changeId:late.changeId,revisionId:outputRevisionId,baseId,requestRevision:late.requestRevision,
      requestHash:late.requestHash,changedPaths:['module.defs.ts'],sources:outputSources,
    });
    const outputSnapshot = await buildCandidateSnapshot({baseId,requestRevision:late.requestRevision,request,sources:outputSources});
    const revision = {changeId:late.changeId,revisionId:outputRevisionId,baseId,manifestHash:await sha256Tobe(output.files)};
    const reviewSeal = {schemaVersion:'2026-09-22-agent-review-planner-seal-v1',flowId:'agentReviewSolution',moduleName,
      revision:{...revision,manifestHash:outputSnapshot.hash}};
    const traceHash = hash(JSON.stringify(reviewSeal)).slice(7);
    const manifest = {runId:resultRunId,taskId:'task-123',status:'completed' as const,
      outputSnapshotHash:outputSnapshot.hash,artifacts:outputSnapshot.files.map(({path,sha256})=>({path,sha256})),traceHash};
    const marked = await candidateMarkResult(await buildCandidateResult({
      project,moduleName,expectedRevisionId:late.revisionId,expectedSnapshotHash:inputSnapshot.hash,
      expectedRevisionNumber:published.pointer.revisionNumber,resultId:'result-one',result:manifest,outputSnapshot,
    }));
    assert.equal(marked.status,'marked');
    if (marked.status !== 'marked') throw new Error('fixture result marking failed');
    const next = await candidatePublish({project,moduleName,changeId:late.changeId,revisionId:outputRevisionId,
      expectedRevisionId:late.revisionId,requestId:'publish-output',snapshot:outputSnapshot,permit:marked.permit});
    assert.equal(next.status,'committed');
    const candidate = await candidateRead({project,moduleName});
    assert.ok(candidate.pointer);
    assert.ok(candidate.result);
    const run = {runId:ref.runId,status:'ready',binding:{project,moduleName,changeId:late.changeId,baseId,
      inputRevisionId:late.revisionId,requestHash:late.requestHash,inputSnapshotHash:`sha256:${inputSnapshot.hash}`},
      candidateResult:{...candidate.result}};
    const pipeline = {schemaVersion:'2026-09-22-agent-review-planner-pipeline-v1',flowId:'agentReviewSolution',moduleName,
      status:'complete',revision,reviewSeal,reviewSealHash:traceHash};
    const path = `pipeline/changes/${late.changeId}/revisions/${outputRevisionId}/l4/pipeline`;
    host.json(path,'pipeline',pipeline);
    await assert.rejects(()=>recordImproveRoundCalculated(ref,run));
    assert.equal(await readImproveRoundCalculation(ref),null);
    await adoptL4ReviewResult(project,moduleName,{inputRevisionId:late.revisionId,outputRevisionId});
    host.json(path,'pipeline',{...pipeline,status:'running'});
    await assert.rejects(()=>recordImproveRoundCalculated(ref,run));
    assert.equal(await readImproveRoundCalculation(ref),null);
    host.json(path,'pipeline',pipeline);
    const calculation=await recordImproveRoundCalculated(ref,run);
    assert.equal(calculation.outputRevisionId,outputRevisionId);
    assert.equal(calculation.resultId,candidate.result.resultId);
    assert.equal(calculation.taskId,'task-123');
    assert.deepEqual(await readImproveRoundCalculation(ref),calculation);
    const beforeDecision = host.writes();
    assert.deepEqual(await finishInitialImproveDelivery(ref, true), { status: 'awaiting-verdict' });
    assert.equal(host.writes(), beforeDecision);
    await deactivateL4Change(project,moduleName);
    const writes=host.writes();
    assert.deepEqual(await recordImproveRoundCalculated(ref,run),calculation);
    assert.equal(host.writes(),writes);
    await assert.rejects(()=>recordImproveRoundCalculated(ref,{...run,candidateResult:{...run.candidateResult,resultId:'different'}}));
  } finally { host.restore(); }
});

test('verdict records an explicit partial batch and stop stays readable after deactivation', async () => {
  const host = installStorFixture();
  try {
    for (const { path, source } of host.sources) host.add(tobeArtifactFileInfo(project, moduleName, path, 'asis'), source);
    const prepared = await prepareL4Change(project, moduleName);
    const baseRevision = prepared.release.baseId;
    const contributions = ['x', 'y', 'z'].map(field => ({
      moduleName, requirement: 'r', target: `field.${field}`, cause: `definition.omits.${field}`,
      source: { producer: 'plannerL2', layer: 'L2', code: 'test', authorId: 'planner', evidenceRefs: [`evidence:${field}`] },
      baseRevision, seenAt: '2026-12-10T12:01:00.000Z', title: `Gap ${field}`, motivation: 'fixture proof',
      proposedChange: `Add ${field}`, priority: 'must' as const, classification: 'moduleGap' as const, verificationStatus: 'verified' as const,
    }));
    const { artifact } = await writeImproveContribution(project, moduleName, contributions);
    const ids = artifact.suggestions.map(suggestion => suggestion.id);
    assert.equal(ids.length, 3);
    for (const [index, suggestionId] of ids.entries()) {
      await writeImproveDecision(project, moduleName, {
        id: `selection-${index}`, suggestionId, action: 'selected', revisionRef: baseRevision,
        origin: 'human', actorId: 'tester', occurredAt: '2026-12-10T12:02:00.000Z',
      });
    }
    const callerText = '- Add x\n- Add y\n- Add z\n';
    const sealed = await sealL4Revision(project, moduleName, prepared.change.activeRevisionId, callerText);
    const requestRef = { project, moduleName, changeId: sealed.changeId, requestRevisionId: sealed.revisionId };
    const options = { baseRevision, selectedIds: ids, origin: 'human' as const, requestRevisionId: sealed.revisionId };
    await bindImproveRequest(requestRef, options);
    const claimed = await claimImproveRequestAttempt(requestRef, { attemptId: 'attempt-1', occurredAt: '2026-12-10T12:03:00.000Z' });
    assert.equal(claimed.progress.status, "attempted");

    const task = await recordImproveRequestTask(requestRef, {
      attemptId: 'attempt-1', taskId: 'task-1', threadId: 'thread-1', messageId: 'message-1',
    });
    const later = await sealL4Revision(project, moduleName, sealed.revisionId, callerText);
    const ref = { project, moduleName, changeId: later.changeId, inputRevisionId: later.revisionId, runId: 'test-run' };
    const bound = await bindImproveRound(ref, options);
    const empty = await readImproveRound(ref);
    assert.ok(empty);
    assert.equal(empty.calculation, null);
    assert.equal(empty.verdict, null);
    assert.deepEqual(empty.stops, []);
    const outputRevisionId = `review-${'e'.repeat(32)}`;
    const resultId = 'result-1';
    const verdictInput = {
      outputRevisionId, resultId, decisionId: 'decision-1', occurredAt: '2026-12-10T12:06:00.000Z',
      actorId: 'reviewer', origin: 'human' as const, approvedIds: [ids[0]], rejectedIds: [ids[1]],
    };
    const beforeVerdict = host.writes();
    await assert.rejects(() => recordImproveRoundVerdict(ref, verdictInput), /missing calculation/);
    assert.equal(host.writes(), beforeVerdict);
    const folder = `${moduleName}/pipeline/improve/rounds/${ref.changeId}/${ref.inputRevisionId}/${ref.runId}`;
    const planted = {
      ref, baseRevision, requestHash: bound.requestHash, outputRevisionId, resultId,
      resultHash: 'cd'.repeat(32), inputSnapshotHash: `sha256:${'ab'.repeat(32)}`,
      outputSnapshotHash: 'ef'.repeat(32), pipelineSnapshotHash: `sha256:${'aa'.repeat(32)}`, taskId: 'task-1',
    };
    host.add({ project, level: 4, folder, shortName: 'calculation', extension: '.json' }, JSON.stringify(planted));
    await assert.rejects(() => recordImproveRoundVerdict(ref, {
      ...verdictInput, approvedIds: ['external-id'], rejectedIds: [],
    }), /ids/);
    assert.equal(host.writes(), beforeVerdict);
    const verdict = await recordImproveRoundVerdict(ref, verdictInput);
    const beforeDelivery = host.writes();
    assert.deepEqual(await finishInitialImproveDelivery(ref, true), { status: 'refused' });
    assert.equal(host.writes(), beforeDelivery);
    assert.deepEqual(verdict.approvedIds, [ids[0]].sort());
    assert.deepEqual(verdict.rejectedIds, [ids[1]].sort());
    assert.equal(verdict.approvedIds.includes(ids[2]), false);
    assert.equal(verdict.rejectedIds.includes(ids[2]), false);
    const store = await readImproveStore(project, moduleName);
    assert.equal(store.suggestions.every(suggestion => suggestion.status !== 'implemented'), true);
    assert.equal(store.history.some(entry => entry.action === 'implemented'), false);
    const afterVerdict = host.writes();
    assert.deepEqual(await recordImproveRoundVerdict(ref, {
      ...verdictInput, approvedIds: [ids[0]], rejectedIds: [ids[1]],
    }), verdict);
    assert.equal(host.writes(), afterVerdict);
    await assert.rejects(() => recordImproveRoundVerdict(ref, {
      ...verdictInput, decisionId: 'decision-2', approvedIds: [ids[2]], rejectedIds: [ids[0]],
    }), /conflict/);
    assert.equal(host.writes(), afterVerdict);
    const requestKey = `${project}:4:${moduleName}/pipeline/improve/requests/${requestRef.changeId}/${requestRef.requestRevisionId}:binding.json`;
    const taskKey = `${project}:4:${moduleName}/pipeline/improve/requests/${requestRef.changeId}/${requestRef.requestRevisionId}:task.json`;
    const requestBytes = host.contents.get(requestKey);
    const taskBytes = host.contents.get(taskKey);
    const releaseKey = `${project}:4:${moduleName}/pipeline/releases:index.json`;
    const releaseBytes = host.contents.get(releaseKey);
    await deactivateL4Change(project, moduleName);
    const stop = await recordImproveRoundStop(ref, {
      attempt: 2, receiptId: 'receipt-2', occurredAt: '2026-12-10T12:07:00.000Z', origin: 'automatic', result: 'failed',
    });
    assert.equal(stop.attempt, 2);
    assert.equal('approvedIds' in stop, false);
    assert.equal('releaseRef' in stop, false);
    const round = await readImproveRound(ref);
    assert.ok(round);
    assert.equal(round.verdict?.decisionId, verdict.decisionId);
    assert.deepEqual(round.stops, [stop]);
    assert.equal(round.calculation?.outputRevisionId, outputRevisionId);
    assert.equal(host.contents.get(releaseKey), releaseBytes);
    assert.equal(host.contents.get(requestKey), requestBytes);
    assert.equal(host.contents.get(taskKey), taskBytes);
    assert.deepEqual(await readImproveRequestProgress(requestRef), { status: 'task', binding: claimed.progress.binding, attempt: claimed.progress.attempt, task });
    const afterStop = host.writes();
    assert.deepEqual(await recordImproveRoundStop(ref, {
      attempt: 2, receiptId: 'receipt-2', occurredAt: '2026-12-10T12:07:00.000Z', origin: 'automatic', result: 'failed',
    }), stop);
    assert.equal(host.writes(), afterStop);
    await assert.rejects(() => recordImproveRoundStop(ref, {
      attempt: 2, receiptId: 'receipt-other', occurredAt: '2026-12-10T12:07:00.000Z', origin: 'automatic', result: 'skipped',
    }), /conflict/);
    assert.equal(host.writes(), afterStop);
    const verdictKey = `${project}:4:${folder}:verdict.json`;
    host.contents.set(verdictKey, '{');
    await assert.rejects(() => readImproveRound(ref), /state=corrupt: verdict/);
    host.contents.delete(verdictKey);
    const orphanRef = { ...ref, runId: 'orphan-run' };
    host.add({
      project, level: 4,
      folder: `${moduleName}/pipeline/improve/rounds/${ref.changeId}/${ref.inputRevisionId}/orphan-run`,
      shortName: 'stop-1', extension: '.json',
    }, '{}');
    await assert.rejects(() => readImproveRound(orphanRef), /state=orphan/);
    assert.equal(await readImproveRound({ ...ref, runId: 'missing-run' }), null);
  } finally { host.restore(); }
});

test('post-prompt sealing proves the original outcome and recovers its revision without the active change', async () => {
  const host = installStorFixture();
  try {
    for (const { path, source } of host.sources) host.add(tobeArtifactFileInfo(project, moduleName, path, 'asis'), source);
    const prepared = await prepareL4Change(project, moduleName);
    const baseRevision = prepared.release.baseId;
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
    const request = '- Add X\n';
    const r0 = await sealL4Revision(project, moduleName, prepared.change.activeRevisionId, request);
    const ref = { project, moduleName, changeId: r0.changeId, requestRevisionId: r0.revisionId };
    const attemptId = 'attempt-1';
    const taskId = '20261210120300.1001';
    const threadId = 'thread-1';
    const messageId = `${threadId}/message-1`;
    await bindImproveRequest(ref, { baseRevision, selectedIds: [suggestionId], origin: 'human' });
    await claimImproveRequestAttempt(ref, { attemptId, occurredAt: '2026-12-10T12:03:00.000Z' });
    await recordImproveRequestTask(ref, { attemptId, taskId, threadId, messageId });
    assert.deepEqual(await findImprovePostPromptRevision(ref), { status: 'missing' });
    const operation = '20261210120400-20261210120300-1001';
    const payload = { written: true, files: [`l4/${moduleName}/tobe/operations/${operation}.json`], report: { written: true, request } };
    const input = {
      expectedChangeId: r0.changeId, expectedRevisionId: r0.revisionId, attemptId, expectedSelectedIds: [suggestionId],
      outcome: { task: { PK: taskId, messageid_created: messageId, status: 'done' }, results: [JSON.stringify(payload)] },
    };
    const before = host.writes();
    await assert.rejects(() => sealImprovePostPromptRevision(ref, { ...input, expectedSelectedIds: ['elsewhere'] }));
    await assert.rejects(() => sealImprovePostPromptRevision(ref, { ...input, outcome: {
      ...input.outcome, task: { ...input.outcome.task, PK: 'different' },
    } }));
    await assert.rejects(() => sealImprovePostPromptRevision(ref, { ...input, outcome: {
      ...input.outcome, results: [JSON.stringify({ ...payload, report: { written: true, request: request.trim() } })],
    } }));
    await assert.rejects(() => sealImprovePostPromptRevision(ref, input), /operation receipt/);
    assert.equal(host.writes(), before);
    host.json('tobe/operations', operation, { source: 'prompt', taskId, request, changes: [{ file: 'module.defs.ts', jsonPath: 'title' }] });
    const r1 = await sealImprovePostPromptRevision(ref, input);
    assert.notEqual(r1.revisionId, r0.revisionId);
    assert.equal(r1.requestRevision, r0.requestRevision);
    assert.equal((await readSealedL4Candidate(project, moduleName, r0.changeId, r1.revisionId))?.request, request);
    assert.deepEqual(r1.improvePrompt, { requestRevisionId: r0.revisionId, attemptId, taskId });
    assert.deepEqual(await findImprovePostPromptRevision(ref), { status: 'found', manifest: r1, activation: 'active' });
    await deactivateL4Change(project, moduleName);
    const beforeHistory = host.writes();
    assert.deepEqual(await findImprovePostPromptRevision(ref), { status: 'found', manifest: r1, activation: 'historical' });
    assert.deepEqual(await sealImprovePostPromptRevision(ref, input), r1);
    assert.equal(host.writes(), beforeHistory);
    const shadow = await writeL4OutputRevision(project, moduleName, {
      changeId: r0.changeId, revisionId: 'different-r1', baseId: baseRevision, requestRevision: r1.requestRevision,
      requestHash: r1.requestHash!, changedPaths: [], sources: host.sources,
    });
    host.json(`pipeline/changes/${r0.changeId}/revisions/${shadow.revisionId}`, 'manifest', { ...shadow, improvePrompt: r1.improvePrompt });
    assert.deepEqual(await findImprovePostPromptRevision(ref), { status: 'ambiguous', revisionIds: [shadow.revisionId, r1.revisionId].sort() });
    await assert.rejects(() => sealImprovePostPromptRevision(ref, input), /ambiguous/);
  } finally { host.restore(); }
});
