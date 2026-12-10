/// <mls fileReference="_102035_/l2/solution/improve/initialCheckpoint.test.ts" enhancement="_blank"/>
import assert from 'node:assert/strict';
import test from 'node:test';
import { writeSourceText, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import { prepareL4Change, readCurrentL4ReleaseId, sealL4Revision } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { bindImproveRequest } from '/_102035_/l2/solution/improve/round.js';
import { writeImproveContribution, writeImproveDecision } from '/_102035_/l2/solution/improve/store.js';
import { buildReservedImproveAnalysisCommand } from '/_102035_/l2/solution/improve/analysisCommand.js';
import { readImproveAnalysisInputs, type ImproveAnalysisInputs } from '/_102035_/l2/solution/improve/analysisInputs.js';
import { bindNs5ImproveAnalysisTask, readNs5ImproveAnalysisClaim, readNs5ImproveAnalysisTask, reserveNs5ImproveAnalysis, type ImproveAnalysisReservation } from '/_102035_/l2/solution/improve/analysisProgress.js';
import { bindNs5ImproveRequest, claimNs5ImproveCheckpoint, findNs5ImproveCheckpoint, readNs5ImproveCheckpoint, readNs5ImproveProgress, recordNs5ImproveReady, recordNs5ImproveReadyFromTask } from '/_102035_/l2/solution/improve/initialCheckpoint.js';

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
