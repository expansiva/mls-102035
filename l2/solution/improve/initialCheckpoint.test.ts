/// <mls fileReference="_102035_/l2/solution/improve/initialCheckpoint.test.ts" enhancement="_blank"/>
import { createHash } from 'node:crypto';
import { buildCandidateResult, buildCandidateSnapshot, candidateMarkResult, candidatePublish, candidateRead } from '/_102035_/l2/solution/candidate/candidateGateway.js';
import { sha256Tobe } from '/_102035_/l2/solution/candidate/tobeDiff.js';
import { finishInitialImproveDelivery } from '/_102035_/l2/solution/improve/initialDelivery.js';
import {
  bindImproveRequest, bindImproveRound, claimImproveRequestAttempt, readImproveRound, recordImproveRequestTask,
  recordImproveRoundCalculated, recordImproveRoundVerdict, recordNs5ImproveAutomaticVerdict, sealImprovePostPromptRevision,
} from '/_102035_/l2/solution/improve/round.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { writeSourceText, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import { adoptL4ReviewResult, prepareL4Change, readCurrentL4ReleaseId, readSealedL4Candidate, sealL4InitialImproveRequest, sealL4Revision, writeL4OutputRevision } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { readImproveStore, writeImproveContribution, writeImproveDecision, writeNs5ImproveSelection } from '/_102035_/l2/solution/improve/store.js';
import { advanceNs5ImproveAfterFinalize, recoverNs5ImproveExecution } from '/_102035_/l2/autoImprove.js';
import { readInitialImproveHowGate } from '/_102035_/l2/solution/improve/initialHow.js';
import { prepareNs5ImproveRequest } from '/_102035_/l2/solution/improve/initialRequest.js';
import { advanceNs5ImproveAnalysis, recoverNs5ImproveAnalysisState } from '/_102035_/l2/solution/improve/analysisCoordinator.js';
import { buildReservedImproveAnalysisCommand } from '/_102035_/l2/solution/improve/analysisCommand.js';
import { readImproveAnalysisInputs, type ImproveAnalysisInputs } from '/_102035_/l2/solution/improve/analysisInputs.js';
import { bindNs5ImproveAnalysisTask, readNs5ImproveAnalysisClaim, readNs5ImproveAnalysisTask, readNs5ImproveAnalysisCompletion, recordNs5ImproveAnalysisCompletion, reserveNs5ImproveAnalysis, type ImproveAnalysisReservation } from '/_102035_/l2/solution/improve/analysisProgress.js';
import { recoverReservedNs5ImproveAnalysis, startReservedNs5ImproveAnalysis } from '/_102035_/l2/solution/improve/analysisTransport.js';
import { bindNs5ImproveRequest, claimNs5ImproveCheckpoint, findNs5ImproveCheckpoint, readNs5ImproveCheckpoint, readNs5ImproveProgress, recordNs5ImproveReady, recordNs5ImproveReadyFromTask } from '/_102035_/l2/solution/improve/initialCheckpoint.js';
import { deriveImproveRunId, IMPROVE_RUN_SCHEMA_VERSION, improveRunFiles } from '/_102035_/l2/solution/improve/analysisRun.js';
import type { ExecutionContext, Message, TaskData } from '/_102036_/l2/shared/interfaces.js';

const project = 102035;
const moduleName = 'orders';
const finalizedAt = '2026-12-10T12:00:00.000Z';
const ref = { project, moduleName, ns5TaskPk: 'task/#20261210120000.1001' };

function installFixture() {
  const previous = (globalThis as { mls?: unknown }).mls;
  const files: Record<string, Ns5FileInfo & { status: string }> = {};
  const values = new Map<string, string>();
  const key = (info: Ns5FileInfo) => `${info.project}:${info.level}:${info.folder}:${info.shortName}${info.extension}`;
  function add(info: Ns5FileInfo, value = '') {
    const at = key(info);
    values.set(at, value);
    return files[at] = { ...info, status: 'unchanged', versionRef: '1',
      getContent: async () => values.get(at) ?? '',
      getValueInfo: async () => ({ content: values.get(at) ?? '' }),
    } as typeof files[string];
  }
  let writes = 0;
  (globalThis as { mls?: unknown }).mls = { actualProject: project, stor: {
    files, getKeyToFile: key, addOrUpdateFile: async (info: Ns5FileInfo) => add(info),
    localStor: { setContent: async (info: Ns5FileInfo, value: { content: string }) => {
      values.set(key(info), value.content);
      writes++;
      return true;
    } },
  } };
  const definitions = {
    module: { moduleName, schemaVersion: '2026-09-10-ns5-module-v2' },
    'journeys/index': { schemaVersion: 'fixture', journeys: [] },
    'ontology/index': { schemaVersion: 'fixture', entities: [] },
    rules: { schemaVersion: 'fixture' },
    workflows: { schemaVersion: 'fixture' },
    access: { schemaVersion: 'fixture' },
    integration: { schemaVersion: 'fixture' },
  };
  for (const [path, value] of Object.entries(definitions)) {
    const split = path.lastIndexOf('/');
    add({ project, level: 4, folder: split < 0 ? moduleName : `${moduleName}/${path.slice(0, split)}`,
      shortName: path.slice(split + 1), extension: '.defs.ts' }, `export const value = ${JSON.stringify(value)} as const;\n`);
  }
  function json(name: string, value: object) {
    return add({ project, level: 4, folder: `${moduleName}/pipeline`, shortName: name, extension: '.json' }, JSON.stringify(value));
  }
  json('pipeline', { moduleName, flowId: 'agentNewSolution5', status: 'complete', steps: { finalize80: { status: 'approved', updatedAt: finalizedAt } } });
  return { writes: () => writes, json, restore: () => { (globalThis as { mls?: unknown }).mls = previous; } };
}

test('NS5 readiness preserves legacy absence and binds one receipt to the exact creation and B0', async () => {
  const host = installFixture();
  try {
    const scope = { project, moduleName };
    const evidence = { finalizedAt, baseId: await readCurrentL4ReleaseId(project, moduleName),
      oracleReportPath: `l4/${moduleName}/pipeline/finalize-report.json` };
    assert.equal(await readNs5ImproveCheckpoint(ref), null);
    assert.deepEqual(await findNs5ImproveCheckpoint(scope), { status: 'missing' });
    await assert.rejects(() => recordNs5ImproveReady(ref, evidence), /requires verified L4 finalization/);
    host.json('finalize-report', { moduleName, finalStatus: 'passed' });
    await assert.rejects(() => recordNs5ImproveReady(ref, { ...evidence, baseId: 'base-other' }), /requires verified L4 finalization/);
    assert.equal(host.writes(), 0);
    const ready = await recordNs5ImproveReady(ref, evidence);
    assert.deepEqual(ready, { schemaVersion: 1, creation: ref, evidence, status: 'ready' });
    assert.deepEqual(await readNs5ImproveCheckpoint(ref), ready);
    assert.deepEqual(await findNs5ImproveCheckpoint(scope), { status: 'found', checkpoint: ready });
    const writes = host.writes();
    assert.deepEqual(await recordNs5ImproveReady(ref, evidence), ready);
    await assert.rejects(() => recordNs5ImproveReady(ref, { ...evidence, baseId: 'base-other' }), /receipt conflicts/);
    assert.equal(host.writes(), writes);
    const other = await recordNs5ImproveReady({ ...ref, ns5TaskPk: '20261210120000.1001' }, evidence);
    const multi = await findNs5ImproveCheckpoint(scope);
    assert.equal(multi.status, 'ambiguous');
    if (multi.status === 'ambiguous') assert.deepEqual(new Set(multi.checkpoints), new Set([ready, other]));
  } finally { host.restore(); }
});

function observedTask(evidence: { oracleReportPath: string }, pk = ref.ns5TaskPk) {
  return { task: { PK: pk, status: 'done', messageid_created: 'thread-1/message-1' },
    results: [JSON.stringify({ moduleName, completedStep: 'finalize80', artifactPaths: [evidence.oracleReportPath] })] };
}

async function recordReadyForClaim(host: ReturnType<typeof installFixture>) {
  const evidence = { finalizedAt, baseId: await readCurrentL4ReleaseId(project, moduleName),
    oracleReportPath: `l4/${moduleName}/pipeline/finalize-report.json` };
  host.json('finalize-report', { moduleName, finalStatus: 'passed' });
  await recordNs5ImproveReady(ref, evidence);
  return evidence;
}

test('one NS5 creation reserves only the verified current Must and recovers the original R0', async () => {
  const host = installFixture();
  try {
    const evidence = await recordReadyForClaim(host);
    const observed = observedTask(evidence);
    const common = { moduleName, requirement: 'r', target: 'field.x', motivation: 'proof',
      proposedChange: 'Add X', priority: 'must' as const, classification: 'moduleGap' as const,
      verificationStatus: 'verified' as const, seenAt: finalizedAt,
      source: { producer: 'plannerL2', layer: 'L2', code: 'case', authorId: 'planner', evidenceRefs: ['proof:x'] },
    };
    const { artifact } = await writeImproveContribution(project, moduleName, [
      { ...common, title: 'Current', cause: 'missing.x', baseRevision: evidence.baseId },
      { ...common, title: 'Historical', cause: 'missing.y', baseRevision: 'base-old' },
    ]);
    const missingId = artifact.suggestions.find(item => item.title === 'Current')!.id;
    const before = host.writes();
    await assert.rejects(() => claimNs5ImproveCheckpoint(ref, observedTask(evidence, 'other')), /completion/);
    assert.equal(host.writes(), before);
    await recordReusedAnalysis();
    const results = await Promise.all([claimNs5ImproveCheckpoint(ref, observed), claimNs5ImproveCheckpoint(ref, observed)]);
    assert.equal(results.filter(item => item.claimed).length, 1);
    assert.deepEqual(results[0].progress.claim?.selectedIds, [missingId]);
    assert.equal(results[0].progress.requestRef, null);
    const afterClaim = host.writes();
    assert.equal((await claimNs5ImproveCheckpoint(ref, observed)).claimed, false);
    assert.equal(host.writes(), afterClaim);

    await writeImproveDecision(project, moduleName, { id: 'automatic-selected', suggestionId: missingId,
      action: 'selected', occurredAt: finalizedAt, actorId: 'ns5-automation', revisionRef: evidence.baseId, origin: 'automatic' });
    const prepared = await prepareL4Change(project, moduleName);
    const r0 = await sealL4Revision(project, moduleName, prepared.change.activeRevisionId, '- Add X\n');
    const requestRef = { project, moduleName, changeId: r0.changeId, requestRevisionId: r0.revisionId };
    const selection = { baseRevision: evidence.baseId, origin: 'automatic' as const, selectedIds: [missingId] };
    await bindImproveRequest(requestRef, selection);
    const linked = await bindNs5ImproveRequest(ref, requestRef);
    assert.deepEqual(linked.requestRef, requestRef);
    assert.deepEqual(await readNs5ImproveProgress(ref), linked);
    const afterBind = host.writes();
    assert.deepEqual(await bindNs5ImproveRequest(ref, requestRef), linked);
    assert.equal(host.writes(), afterBind);
    const next = await sealL4Revision(project, moduleName, r0.revisionId, '- Add X\n');
    const otherRef = { ...requestRef, requestRevisionId: next.revisionId };
    await bindImproveRequest(otherRef, selection);
    await assert.rejects(() => bindNs5ImproveRequest(ref, otherRef), /binding conflicts/);
    assert.deepEqual((await claimNs5ImproveCheckpoint(ref, observed)).progress.requestRef, requestRef);
  } finally { host.restore(); }
});

test('observed NS5 completion records one receipt and replays it without recapturing the base', async () => {
  const host = installFixture();
  try {
    const evidence = { finalizedAt, baseId: await readCurrentL4ReleaseId(project, moduleName),
      oracleReportPath: `l4/${moduleName}/pipeline/finalize-report.json` };
    const observed = observedTask(evidence);
    const scope = { project, moduleName };
    const before = host.writes();
    await assert.rejects(() => recordNs5ImproveReadyFromTask(scope, {
      task: { ...observed.task, status: 'in_progress' }, results: observed.results,
    }), /completion could not be verified/);
    const otherModule = { task: observed.task, results: [JSON.stringify({
      moduleName: 'billing', completedStep: 'finalize80', artifactPaths: [evidence.oracleReportPath],
    })] };
    await assert.rejects(() => recordNs5ImproveReadyFromTask(scope, otherModule), /completion could not be verified/);
    assert.equal(host.writes(), before);
    await assert.rejects(() => recordNs5ImproveReadyFromTask(scope, observed), /requires verified L4 finalization/);
    assert.equal(host.writes(), before);
    host.json('finalize-report', { moduleName, finalStatus: 'passed' });
    const ready = await recordNs5ImproveReadyFromTask(scope, observed);
    assert.deepEqual(ready, { schemaVersion: 1, creation: ref, evidence, status: 'ready' });
    const sealed = host.writes();
    await writeSourceText({ project, level: 4, folder: moduleName, shortName: 'rules', extension: '.defs.ts' },
      `export const value = ${JSON.stringify({ schemaVersion: "moved" })} as const;\n`);
    assert.notEqual(await readCurrentL4ReleaseId(project, moduleName), evidence.baseId);
    assert.deepEqual(await recordNs5ImproveReadyFromTask(scope, observed), ready);
    assert.equal(host.writes(), sealed + 1);
  } finally { host.restore(); }
});

test('skipped NS5 creation keeps its quota closed on a later retry', async () => {
  const host = installFixture();
  try {
    const evidence = await recordReadyForClaim(host);
    const observed = observedTask(evidence);
    const before = host.writes();
    await assert.rejects(() => claimNs5ImproveCheckpoint(ref, observed), /analysis completion is required/);
    assert.equal(host.writes(), before);
    await recordReusedAnalysis();
    const skipped = await claimNs5ImproveCheckpoint(ref, observed);
    assert.equal(skipped.claimed, false);
    assert.equal(skipped.progress.claim?.status, 'skipped');
    const writes = host.writes();
    assert.deepEqual(await claimNs5ImproveCheckpoint(ref, observed), skipped);
    assert.equal(host.writes(), writes);
  } finally { host.restore(); }
});

function analysisReservation(inputs: ImproveAnalysisInputs, analysisReservationId: string, command?: string): ImproveAnalysisReservation {
  return {
    analysisReservationId,
    threadId: 'thread-1',
    userId: 'planner',
    createAt: '20261210120000.2002',
    savedAt: finalizedAt,
    command: command ?? buildReservedImproveAnalysisCommand({
      moduleName, direction: inputs.direction, analysisReservationId,
    }),
  };
}

test('NS5 analysis reservation claims once against the ready inputs and keeps the winner', async () => {
  const host = installFixture();
  try {
    const direction = 'make the module complete';
    const inputs = await readImproveAnalysisInputs(project, moduleName, direction);
    const before = host.writes();
    await assert.rejects(
      () => reserveNs5ImproveAnalysis(ref, inputs, analysisReservation(inputs, crypto.randomUUID())),
      /ready base/,
    );
    assert.equal(await readNs5ImproveAnalysisClaim(ref), null);
    assert.equal(host.writes(), before);

    await recordReadyForClaim(host);
    const fresh = await readImproveAnalysisInputs(project, moduleName, direction);
    const leftId = crypto.randomUUID();
    const rightId = crypto.randomUUID();
    const raced = await Promise.all([
      reserveNs5ImproveAnalysis(ref, fresh, analysisReservation(fresh, leftId)),
      reserveNs5ImproveAnalysis(ref, fresh, analysisReservation(fresh, rightId)),
    ]);
    assert.equal(raced.filter(item => item.claimed).length, 1);
    assert.deepEqual(raced[0].claim, raced[1].claim);
    const winnerId = raced[0].claim.reservation.analysisReservationId;
    assert.equal(winnerId === leftId || winnerId === rightId, true);

    const writes = host.writes();
    assert.deepEqual(await readNs5ImproveAnalysisClaim(ref), raced[0].claim);
    const replay = await reserveNs5ImproveAnalysis(ref, fresh, analysisReservation(fresh, crypto.randomUUID()));
    assert.equal(replay.claimed, false);
    assert.deepEqual(replay.claim.reservation, raced[0].claim.reservation);
    assert.equal(host.writes(), writes);

    const divergent = { ...fresh, fingerprint: `${fresh.fingerprint.slice(0, -1)}${fresh.fingerprint.endsWith('0') ? '1' : '0'}` };
    await assert.rejects(
      () => reserveNs5ImproveAnalysis(ref, divergent, analysisReservation(divergent, crypto.randomUUID())),
      /fingerprint conflicts/,
    );
    await assert.rejects(
      () => reserveNs5ImproveAnalysis(ref, fresh, analysisReservation(fresh, crypto.randomUUID(), '@@agentImproveSolution {"moduleName":"orders"}')),
      /command is incompatible/,
    );
    assert.equal(host.writes(), writes);
  } finally { host.restore(); }
});

test('NS5 analysis binds the real task once and recovers it without any write', async () => {
  const host = installFixture();
  try {
    await recordReadyForClaim(host);
    const inputs = await readImproveAnalysisInputs(project, moduleName, 'make the module complete');
    const id = crypto.randomUUID();
    const reservation = analysisReservation(inputs, id);
    await reserveNs5ImproveAnalysis(ref, inputs, reservation);
    assert.equal(await readNs5ImproveAnalysisTask(ref), null);
    const observed = { PK: 'task/#20261210123000.1001', messageid_created: reservation.threadId + '/20261210123000.1000' };
    await assert.rejects(() => bindNs5ImproveAnalysisTask(ref, crypto.randomUUID(), observed), /original reservation/);
    const before = host.writes();
    const expected = { taskPk: observed.PK, messageId: observed.messageid_created };
    const results = await Promise.all([
      bindNs5ImproveAnalysisTask(ref, id, observed), bindNs5ImproveAnalysisTask(ref, id, observed),
    ]);
    assert.deepEqual(results, [expected, expected]);
    // The first file seeds storage, then writeJson sets its content. The replay makes no storage calls.
    assert.equal(host.writes(), before + 2);
    assert.deepEqual(await readNs5ImproveAnalysisTask({ ...ref }), expected);
    await assert.rejects(() => bindNs5ImproveAnalysisTask(ref, id, { ...observed, PK: 'other' }), /receipt conflicts/);
    await assert.rejects(() => bindNs5ImproveAnalysisTask(ref, id, { ...observed, messageid_created: 'other/message' }), /identity is invalid/);
    assert.equal(host.writes(), before + 2);
  } finally { host.restore(); }
});

const analysisUserId = 'planner';
const analysisThreadId = 'thread-1';
const analysisCreateAt = '20261210120000.2002';
const analysisOrderAt = '20261210120001.3003';
const analysisTaskPk = 'task/#20261210123000.1001';

function analysisTask(messageId: string): TaskData {
  return {
    PK: analysisTaskPk,
    SK: 'metadata',
    title: 'NS5 analysis',
    owner: analysisUserId,
    team: null,
    status: 'in progress',
    last_updated: 0,
    last_update_log: null,
    messageid_created: messageId,
  };
}

test('lost NS5 analysis response keeps the claim and recovers the original message without a second execute', async () => {
  const host = installFixture();
  try {
    await recordReadyForClaim(host);
    const inputs = await readImproveAnalysisInputs(project, moduleName, 'make the module complete');
    const taskId = analysisTaskPk.replace(/^task(?:\/#?|#)/u, '');
    const messageId = `${analysisThreadId}/${analysisOrderAt}`;
    const observed = analysisTask(messageId);
    let executions = 0;
    let accepted: Message | undefined;
    let opened: ExecutionContext | undefined;
    let afterCalls = 0;
    let messageCalls = 0;
    const userId = () => analysisUserId;
    const moduleThread = async () => ({ threadId: analysisThreadId });
    const context = (threadId: string, senderId: string, prompt: string): ExecutionContext => {
      opened = {
        message: { threadId, senderId, content: prompt, createAt: analysisCreateAt, orderAt: '' },
        task: undefined,
        isTest: true,
      };
      return opened;
    };
    const execute = async () => {
      executions++;
      const current = opened;
      if (!current) throw new Error('missing context');
      accepted = { ...current.message, orderAt: analysisOrderAt, taskId: observed.PK };
      throw new Error('lost response');
    };
    const task = async (user: string, id: string, linkedMessageId: string) => {
      assert.equal(user, analysisUserId);
      assert.equal(id, taskId);
      assert.equal(linkedMessageId, messageId);
      return observed;
    };
    const message = async (user: string, threadId: string, id: string) => {
      messageCalls++;
      assert.equal(user, analysisUserId);
      assert.equal(threadId, analysisThreadId);
      assert.equal(id, messageId);
      if (!accepted) throw new Error('missing accepted message');
      return accepted;
    };
    const lost = { userId, moduleThread, context, execute, task, message, reservationId: () => crypto.randomUUID(), now: () => finalizedAt };
    await assert.rejects(
      () => startReservedNs5ImproveAnalysis(ref, inputs, {
        ...lost,
        messagesAfter: async (user, threadId, cursor) => {
          afterCalls++;
          assert.equal(user, analysisUserId);
          assert.equal(threadId, analysisThreadId);
          assert.equal(cursor, analysisCreateAt.slice(0, 14));
          return [];
        },
      }),
      /lost response/,
    );
    assert.equal(executions, 1);
    assert.equal(afterCalls, 1);
    const claim = await readNs5ImproveAnalysisClaim(ref);
    assert.ok(claim);
    assert.ok(opened);
    assert.equal(claim.reservation.command, opened.message.content);
    assert.equal(claim.reservation.createAt, opened.message.createAt);
    assert.match(opened.message.content, /[0-9a-f-]{36}/u);
    assert.equal(await readNs5ImproveAnalysisTask(ref), null);
    const stillPending = await recoverReservedNs5ImproveAnalysis(ref, {
      ...lost,
      messagesAfter: async () => [],
    });
    assert.equal(stillPending.status, 'pending');
    if (stillPending.status === 'pending') assert.equal(stillPending.claim.reservation.createAt, opened.message.createAt);
    assert.equal(executions, 1);

    const saved = accepted;
    if (!saved) throw new Error('missing accepted message');
    const sameUuid = (orderAt: string): Message => ({ ...saved, orderAt });
    await assert.rejects(
      () => recoverReservedNs5ImproveAnalysis(ref, {
        ...lost,
        messagesAfter: async () => [sameUuid('20261210120001.4004'), sameUuid('20261210120001.4005')],
      }),
      /ambiguous/,
    );
    assert.equal(executions, 1);
    assert.equal(messageCalls, 0);
    assert.equal(await readNs5ImproveAnalysisTask(ref), null);

    const wrongAuthor: Message = { ...saved, senderId: 'other-author', orderAt: '20261210120001.1111' };
    const withoutUuid: Message = { ...saved, content: 'room text without a reservation', orderAt: '20261210120001.2222' };
    const recovered = await recoverReservedNs5ImproveAnalysis(ref, {
      ...lost,
      messagesAfter: async (user, threadId, cursor) => {
        afterCalls++;
        assert.equal(user, analysisUserId);
        assert.equal(threadId, analysisThreadId);
        assert.equal(cursor, analysisCreateAt.slice(0, 14));
        return [wrongAuthor, withoutUuid, saved];
      },
    });
    assert.equal(recovered.status, 'observed');
    if (recovered.status === 'observed') {
      assert.equal(recovered.task.status, 'in progress');
      assert.equal(recovered.task.PK, observed.PK);
      assert.equal(recovered.task.messageid_created, messageId);
    }
    assert.equal(messageCalls, 1);
    assert.deepEqual(await readNs5ImproveAnalysisTask(ref), { taskPk: observed.PK, messageId });
    assert.notEqual(saved.orderAt, saved.createAt);
    assert.equal(executions, 1);

    const replay = await startReservedNs5ImproveAnalysis(ref, inputs, {
      ...lost,
      messagesAfter: async () => { throw new Error('replay must read the bound task'); },
      message: async () => { throw new Error('replay must read the bound task'); },
      execute: async () => { executions++; },
    });
    assert.equal(replay.status, 'observed');
    if (replay.status === 'observed') assert.equal(replay.task.status, 'in progress');
    assert.equal(executions, 1);
    assert.deepEqual(replay, recovered);
  } finally { host.restore(); }
});

test('NS5 analysis refuses two canonical matches before any bind and does not execute', async () => {
  const host = installFixture();
  try {
    await recordReadyForClaim(host);
    const inputs = await readImproveAnalysisInputs(project, moduleName, 'make the module complete');
    const id = crypto.randomUUID();
    const reservation = analysisReservation(inputs, id);
    await reserveNs5ImproveAnalysis(ref, inputs, reservation);
    let executions = 0;
    const listed = (orderAt: string): Message => ({
      threadId: reservation.threadId,
      orderAt,
      createAt: analysisCreateAt,
      senderId: reservation.userId,
      content: reservation.command,
      taskId: analysisTaskPk,
    });
    await assert.rejects(
      () => startReservedNs5ImproveAnalysis(ref, inputs, {
        userId: () => analysisUserId,
        execute: async () => { executions++; },
        messagesAfter: async (user, threadId, cursor) => {
          assert.equal(user, analysisUserId);
          assert.equal(threadId, reservation.threadId);
          assert.equal(cursor, reservation.createAt.slice(0, 14));
          return [listed('20261210120001.5005'), listed('20261210120001.5006')];
        },
        message: async () => { throw new Error('ambiguous list must not load one message'); },
        task: async () => { throw new Error('ambiguous list must not load a task'); },
      }),
      /ambiguous/,
    );
    assert.equal(executions, 0);
    assert.equal(await readNs5ImproveAnalysisTask(ref), null);
    const pending = await recoverReservedNs5ImproveAnalysis(ref, {
      userId: () => analysisUserId,
      messagesAfter: async () => [],
    });
    assert.equal(pending.status, 'pending');
    assert.equal(executions, 0);
  } finally { host.restore(); }
});


async function analysisOutcome(inputs: ImproveAnalysisInputs, analysisReservationId?: string) {
  const messageId = analysisThreadId + '/' + analysisOrderAt;
  const runIdentity = {
    taskPk: analysisTaskPk,
    messageId,
    ...(analysisReservationId ? { analysisReservationId } : {}),
  };
  const runId = deriveImproveRunId(runIdentity.taskPk, undefined);
  const files = improveRunFiles(project, moduleName, runId);
  await writeSourceText(files.json, JSON.stringify({
    schemaVersion: IMPROVE_RUN_SCHEMA_VERSION, runId, moduleName, direction: inputs.direction,
    suggestions: [], analysisInputs: inputs, runIdentity,
    consolidation: { baseRevision: inputs.baseRevision, seenAt: analysisOrderAt },
  }));
  await writeSourceText(files.request, '');
  const task: TaskData = {
    ...analysisTask(messageId), status: 'done',
    iaCompressed: { longMemory: {}, queueBackEnd: [], queueFrontEnd: [], nextSteps: [{
      type: 'result', stepId: 1, stepTitle: 'Analysis stored', interaction: null, nextSteps: [],
      status: 'completed', planning: { planId: 'write40-done', dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
      result: JSON.stringify({ completedStep: 'write40', moduleName, runId, analysisInputs: inputs, runIdentity }),
    }] },
  };
  return { inputs, runIdentity, task };
}

async function recordReusedAnalysis() {
  const inputs = await readImproveAnalysisInputs(project, moduleName, 'make the module complete');
  const { task, runIdentity } = await analysisOutcome(inputs);
  return recordNs5ImproveAnalysisCompletion(ref, { source: 'reused', inputs, runIdentity }, task);
}

test('NS5 raw analysis does not open the quota until the linked task proves the write40 anchor', async () => {
  const host = installFixture();
  try {
    const ready = await recordReadyForClaim(host);
    const inputs = await readImproveAnalysisInputs(project, moduleName, 'make the module complete');
    const id = crypto.randomUUID();
    await reserveNs5ImproveAnalysis(ref, inputs, analysisReservation(inputs, id));
    const { task, runIdentity } = await analysisOutcome(inputs, id);
    await bindNs5ImproveAnalysisTask(ref, id, task);
    const expected = { source: 'executed' as const, inputs, runIdentity };
    const before = host.writes();
    await assert.rejects(() => claimNs5ImproveCheckpoint(ref, observedTask(ready)), /analysis completion is required/);
    await assert.rejects(() => recordNs5ImproveAnalysisCompletion(ref, expected, { ...task, iaCompressed: undefined }), /single write40-done/);
    assert.equal(await readNs5ImproveAnalysisCompletion(ref), null);
    assert.equal(host.writes(), before);
    const completed = await recordNs5ImproveAnalysisCompletion(ref, expected, task);
    assert.equal(completed.receipt.runIdentity.taskPk, task.PK);
    assert.deepEqual(await readNs5ImproveAnalysisCompletion({ ...ref }), completed);
    const after = host.writes();
    assert.deepEqual(await recordNs5ImproveAnalysisCompletion(ref, expected, task), completed);
    await assert.rejects(() => recordNs5ImproveAnalysisCompletion(ref, { ...expected, source: 'reused' }, task), /conflicts/);
    assert.equal(host.writes(), after);
    assert.equal((await claimNs5ImproveCheckpoint(ref, observedTask(ready))).progress.claim?.status, 'skipped');
  } finally { host.restore(); }
});


test('NS5 advance reuses a completed analysis with the same B0 and input fingerprint', async () => {
  const host = installFixture();
  try {
    await recordReadyForClaim(host);
    const inputs = await readImproveAnalysisInputs(project, moduleName, 'make the module complete');
    const { task, runIdentity } = await analysisOutcome(inputs);
    let fetches = 0;
    const dependencies = {
      userId: () => analysisUserId,
      task: async (userId: string, taskId: string, messageId: string) => {
        fetches++;
        assert.equal(userId, analysisUserId);
        assert.equal(taskId, runIdentity.taskPk.replace(/^task\/#/u, ''));
        assert.equal(messageId, runIdentity.messageId);
        return task;
      },
      execute: async () => { assert.fail('known analysis must not be sent again'); },
    };
    const recovered = await recoverNs5ImproveAnalysisState(ref, dependencies);
    assert.deepEqual(recovered, { status: 'pending', claim: null, task: null });
    const result = await advanceNs5ImproveAnalysis(ref, dependencies);
    assert.equal(result.status, 'completed');
    if (result.status !== 'completed') assert.fail('analysis proof missing');
    assert.equal(result.completion.source, 'reused');
    assert.deepEqual(result.completion.receipt.runIdentity, runIdentity);
    assert.equal(await readNs5ImproveAnalysisClaim(ref), null);
    const writes = host.writes();
    assert.deepEqual(await advanceNs5ImproveAnalysis({ ...ref }, dependencies), result);
    assert.deepEqual(await recoverNs5ImproveAnalysisState({ ...ref }, dependencies), result);
    assert.equal(host.writes(), writes);
    assert.equal(fetches, 1);
  } finally { host.restore(); }
});

test('NS5 advance reserves and drives the first analysis exactly once', async () => {
  const host = installFixture();
  try {
    const ready = await recordReadyForClaim(host);
    const input = await readImproveAnalysisInputs(project, moduleName, 'make the module complete');
    let task: TaskData | undefined;
    let executions = 0;
    const dependencies = {
      userId: () => analysisUserId,
      moduleThread: async () => ({ threadId: analysisThreadId }),
      context: (threadId: string, senderId: string, content: string): ExecutionContext => ({
        message: { threadId, senderId, content, createAt: analysisCreateAt, orderAt: '' },
        task: undefined, isTest: true,
      }),
      execute: async (name: string, context: ExecutionContext) => {
        executions++;
        assert.equal(name, 'agentImproveSolution');
        const claim = await readNs5ImproveAnalysisClaim(ref);
        assert.ok(claim, 'storage precedes execute');
        assert.equal(claim.reservation.command, context.message.content);
        const output = await analysisOutcome(input, claim.reservation.analysisReservationId);
        task = output.task;
        context.task = task;
      },
      task: async () => {
        if (!task) throw new Error('server task missing');
        return task;
      },
    };
    const started = await advanceNs5ImproveAnalysis(ref, dependencies);
    assert.equal(started.status, 'completed');
    if (started.status !== 'completed') assert.fail('analysis proof missing');
    assert.equal(started.completion.source, 'executed');
    const skipped = await claimNs5ImproveCheckpoint(ref, observedTask(ready));
    assert.equal(skipped.progress.claim?.status, 'skipped');
    assert.deepEqual(await advanceNs5ImproveAnalysis({ ...ref }, dependencies), started);
    assert.equal(executions, 1);
  } finally { host.restore(); }
});


test('automatic R0 retains the verified selection and exact bytes through lost linkage', async () => {
  const host = installFixture();
  try {
    const ready = await recordReadyForClaim(host);
    const { artifact } = await writeImproveContribution(project, moduleName, [{
      moduleName, requirement: 'r', target: 'field.x', motivation: 'proof', proposedChange: 'Add X',
      priority: 'must', classification: 'moduleGap', verificationStatus: 'verified', seenAt: finalizedAt,
      title: 'Current', cause: 'missing.x', baseRevision: ready.baseId,
      source: { producer: 'plannerL2', layer: 'L2', code: 'case', authorId: 'planner', evidenceRefs: ['proof:x'] },
    }]);
    await recordReusedAnalysis();
    const checkpoint = await claimNs5ImproveCheckpoint(ref, observedTask(ready));
    assert.deepEqual(checkpoint.progress.claim?.selectedIds, [artifact.suggestions[0].id]);
    await writeNs5ImproveSelection(ref, analysisUserId);
    const source = { ns5TaskPk: ref.ns5TaskPk, baseId: ready.baseId };
    const { change } = await prepareL4Change(project, moduleName, null, source);
    const request = '- Add X\n';
    const before = await sealL4InitialImproveRequest(project, moduleName, change.changeId, source, request);
    assert.equal((await readNs5ImproveProgress(ref))?.requestRef, null);
    await assert.rejects(
      () => prepareL4Change(project, moduleName, null, { ...source, ns5TaskPk: 'other' }), /belongs to another request/,
    );
    await assert.rejects(
      () => sealL4InitialImproveRequest(project, moduleName, change.changeId, source, request.trim()), /conflicts/,
    );
    const linked = await prepareNs5ImproveRequest(ref, analysisUserId);
    assert.equal(linked.status, 'prepared');
    assert.equal(linked.binding.request, request);
    assert.equal(linked.binding.ref.requestRevisionId, before.revisionId);
    assert.equal(linked.binding.origin, 'automatic');
    assert.equal(linked.binding.selection[0].actorId, analysisUserId);
    assert.deepEqual((await readSealedL4Candidate(project, moduleName, change.changeId, before.revisionId))?.manifest.initialImproveRequest, source);
    const writes = host.writes();
    assert.deepEqual(await prepareNs5ImproveRequest({ ...ref }, analysisUserId), linked);
    assert.equal(host.writes(), writes);
  } finally { host.restore(); }
});


test('Studio observes a pending NS5 checkpoint and How only opens after proven skip', async () => {
  const host = installFixture();
  try {
    assert.deepEqual(await readInitialImproveHowGate(project, moduleName), { status: 'legacy' });
    assert.deepEqual(await recoverNs5ImproveExecution(ref), { status: 'missing', ref });
    const ready = await recordReadyForClaim(host);
    const pending = await recoverNs5ImproveExecution(ref);
    assert.deepEqual(pending, { status: 'pending', phase: 'analysis', ref });
    await assert.rejects(() => readInitialImproveHowGate(project, moduleName), /initial_improve_pending/);
    await recordReusedAnalysis();
    assert.deepEqual(await recoverNs5ImproveExecution(ref), { status: 'pending', phase: 'quota', ref });
    await assert.rejects(() => readInitialImproveHowGate(project, moduleName), /initial_improve_pending/);
    const skipped = await advanceNs5ImproveAfterFinalize({ project, moduleName }, observedTask(ready));
    assert.deepEqual(skipped, { status: 'skipped', ref, baseId: ready.baseId });
    assert.deepEqual(await readInitialImproveHowGate(project, moduleName), { status: 'skipped', baseId: ready.baseId });
    const before = host.writes();
    assert.deepEqual(await recoverNs5ImproveExecution(ref), skipped);
    assert.equal(host.writes(), before);
  } finally { host.restore(); }
});


for (const manual of [false, true]) test(`NS5 automatic verdict checks the bound calculation (manual conflict=${manual})`, async () => {
  const host = installFixture();
  try {
    const ready = await recordReadyForClaim(host);
    const baseId = ready.baseId;
    const { artifact } = await writeImproveContribution(project, moduleName, [{
      moduleName, requirement: 'r', target: 'field.x', motivation: 'proof', proposedChange: 'Add X',
      priority: 'must', classification: 'moduleGap', verificationStatus: 'verified', seenAt: finalizedAt,
      title: 'Verified X', cause: 'missing.x', baseRevision: baseId,
      source: { producer: 'plannerL2', layer: 'L2', code: 'case', authorId: 'planner', evidenceRefs: ['proof:x'] },
    }]);
    const suggestionId = artifact.suggestions[0].id;
    const completion = observedTask(ready);
    const observed = { ...completion, task: { ...completion.task, owner: 'owner-of-ns5' } };
    await recordReusedAnalysis();
    await claimNs5ImproveCheckpoint(ref, completion);
    const claim = await claimNs5ImproveCheckpoint(ref, observed);
    assert.equal(claim.claimed, false);
    assert.equal(claim.progress.claim?.ns5ActorId, observed.task.owner);
    await assert.rejects(() => claimNs5ImproveCheckpoint(ref, { ...observed, task:{...observed.task, owner:'other'} }), /actor conflicts/);
    const prepared = await prepareNs5ImproveRequest(ref, observed.task.owner);
    const { request, ref: requestRef, selectedIds } = prepared.binding;
    const attemptId = 'attempt-1';
    const taskId = 'prompt-task';
    const threadId = 'thread-1';
    const messageId = threadId + '/message-1';
    const setupJson = (folder: string, shortName: string, value: unknown) =>
      writeSourceText({ project, level:4, folder: moduleName + '/' + folder, shortName, extension:'.json' }, JSON.stringify(value));
    const hash = (source: string) => 'sha256:' + createHash('sha256').update(source).digest('hex');
    await claimImproveRequestAttempt(requestRef, { attemptId, occurredAt: finalizedAt });
    await recordImproveRequestTask(requestRef, { attemptId, taskId, messageId, threadId });
    await setupJson('tobe/operations', 'prompt-operation', { source:'prompt', taskId, request, changes:[{ file:'module.defs.ts' }] });
    const late = await sealImprovePostPromptRevision(requestRef, {
      expectedChangeId:requestRef.changeId, expectedRevisionId:requestRef.requestRevisionId, attemptId, expectedSelectedIds:selectedIds,
      outcome:{ task:{ PK:taskId, messageid_created:messageId, status:'done' }, results:[JSON.stringify({
        written:true, files:['l4/' + moduleName + '/tobe/operations/prompt-operation.json'], report:{ written:true, request },
      })] },
    });
    const roundRef = { project, moduleName, changeId:late.changeId, inputRevisionId:late.revisionId, runId:'auto-review' };
    await bindImproveRound(roundRef, { origin:'automatic', baseRevision:baseId, selectedIds, requestRevisionId:requestRef.requestRevisionId });
    const inputSeal = await readSealedL4Candidate(project,moduleName,late.changeId,late.revisionId);
    assert.ok(inputSeal);
    assert.ok(late.requestHash);
    const inputSnapshot = await buildCandidateSnapshot({ baseId,requestRevision:late.requestRevision,request,sources:inputSeal.sources });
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
    const run = {runId:roundRef.runId,status:'ready',binding:{project,moduleName,changeId:late.changeId,baseId,
      inputRevisionId:late.revisionId,requestHash:late.requestHash,inputSnapshotHash:`sha256:${inputSnapshot.hash}`},
      candidateResult:{...candidate.result}};
    const pipeline = {schemaVersion:'2026-09-22-agent-review-planner-pipeline-v1',flowId:'agentReviewSolution',moduleName,
      status:'complete',revision,reviewSeal,reviewSealHash:traceHash};
    const path = `pipeline/changes/${late.changeId}/revisions/${outputRevisionId}/l4/pipeline`;
    await setupJson(path,'pipeline',pipeline);
    await assert.rejects(()=>recordImproveRoundCalculated(roundRef,run));
    assert.equal((await readImproveRound(roundRef))?.calculation, null);
    await assert.rejects(() => recordNs5ImproveAutomaticVerdict(ref, roundRef), /calculation/);
    assert.equal((await readImproveRound(roundRef))?.verdict, null);
    await adoptL4ReviewResult(project,moduleName,{inputRevisionId:late.revisionId,outputRevisionId});
    await setupJson(path,'pipeline',{...pipeline,status:'running'});
    await assert.rejects(()=>recordImproveRoundCalculated(roundRef,run));
    assert.equal((await readImproveRound(roundRef))?.calculation, null);
    await setupJson(path,'pipeline',pipeline);

    const calculation = await recordImproveRoundCalculated(roundRef, run);
    await assert.rejects(() => recordNs5ImproveAutomaticVerdict(ref, { ...roundRef, runId:'other' }), /calculation|identity/);
    await setupJson(path,'pipeline',{...pipeline,status:'running'});
    await assert.rejects(() => recordNs5ImproveAutomaticVerdict(ref, roundRef), /gate incomplete/);
    await setupJson(path,'pipeline',pipeline);
    const original = inputSeal.sources.find(file => file.path === 'module.defs.ts');
    assert.ok(original);
    const asis = { project, level: 4, folder: moduleName, shortName: 'module', extension: '.defs.ts' };
    await writeSourceText(asis, original.source + '// base changed\n');
    await assert.rejects(() => recordNs5ImproveAutomaticVerdict(ref, roundRef), /current base/);
    await writeSourceText(asis, original.source);
    const selectionTime = Date.parse(prepared.binding.selection[0].occurredAt);
    const changed = await writeImproveDecision(project,moduleName,{ id:'changed-lot', suggestionId, action:'deselected',
      actorId:'reviewer', origin:'human', occurredAt:new Date(selectionTime + 1000).toISOString(), revisionRef:baseId });
    assert.equal(changed.applied, true);
    const beforeConflict = host.writes();
    await assert.rejects(() => recordNs5ImproveAutomaticVerdict(ref, roundRef), /selected lot changed/);
    assert.equal(host.writes(), beforeConflict);
    await writeImproveDecision(project,moduleName,{ id:'restored-lot', suggestionId, action:'selected',
      actorId:'reviewer', origin:'human', occurredAt:new Date(selectionTime + 2000).toISOString(), revisionRef:baseId });
    if (manual) {
      const existing = await recordImproveRoundVerdict(roundRef, {
        outputRevisionId, resultId:calculation.resultId, decisionId:'manual', actorId:'reviewer', origin:'human',
        occurredAt:finalizedAt, approvedIds:selectedIds, rejectedIds:[],
      });
      const before = host.writes();
      await assert.rejects(() => recordNs5ImproveAutomaticVerdict(ref, roundRef), /verdict conflict/);
      assert.deepEqual((await readImproveRound(roundRef))?.verdict, existing);
      assert.deepEqual(await finishInitialImproveDelivery(roundRef, true), { status:'refused' });
      assert.equal(host.writes(), before);
      return;
    }
    const winners = await Promise.all([recordNs5ImproveAutomaticVerdict(ref, roundRef), recordNs5ImproveAutomaticVerdict(ref, roundRef)]);
    const verdict = winners[0];
    assert.deepEqual(winners[1], verdict);
    assert.equal(verdict.actorId, observed.task.owner);
    assert.equal(verdict.origin, 'automatic');
    assert.deepEqual(verdict.approvedIds, selectedIds);
    assert.deepEqual(verdict.rejectedIds, []);
    const writes = host.writes();
    assert.deepEqual(await finishInitialImproveDelivery(roundRef, false), { status:'pending' });
    assert.deepEqual(await recordNs5ImproveAutomaticVerdict(ref, roundRef), verdict);
    assert.equal(host.writes(), writes);
    await assert.rejects(() => readInitialImproveHowGate(project,moduleName), /promotion_unproved/);
    assert.deepEqual(await finishInitialImproveDelivery(roundRef, true), { status: 'evolved', revisionId: outputRevisionId });
    assert.deepEqual(await readInitialImproveHowGate(project,moduleName), { status:'evolved', roundRef, revisionId:outputRevisionId });
    const store = await readImproveStore(project, moduleName);
    assert.equal(store.history.some(entry => entry.action === 'implemented'), false);
    const afterPromotion = host.writes();
    assert.deepEqual(await recordNs5ImproveAutomaticVerdict(ref, roundRef), verdict);
    assert.deepEqual(await finishInitialImproveDelivery(roundRef, true), { status: 'evolved', revisionId: outputRevisionId });
    assert.equal(host.writes(), afterPromotion);
  } finally { host.restore(); }
});
