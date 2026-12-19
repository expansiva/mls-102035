/// <mls fileReference="_102035_/l2/solution/improve/commandRound.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { readActiveL4Change } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { adoptWithImproveRound } from '/_102035_/l2/solution/improve/commandRound.js';
import { readImproveRound } from '/_102035_/l2/solution/improve/round.js';
import {
  installFixture, moduleName, prepareNs5ImproveFixtureQuota, prepareNs5ImproveFixtureReview, project,
} from '/_102035_/l2/solution/testing/ns5ImproveFixture.js';

void test('l4_p4_374: a round without an improve seal does not bind or record a calculation', async () => {
  const host = installFixture();
  try {
    await assert.rejects(() => adoptWithImproveRound(project, moduleName), /l4\.adopt_no_active_change/);
    let bound = false;
    let recorded = false;
    const adopted = await adoptWithImproveRound(project, moduleName, {
      active: async () => ({ changeId: 'c1', baseId: 'b1', activeRevisionId: 'rev-in', resultRevisionId: null } as never),
      candidate: async () => ({ status: 'read', pointer: { changeId: 'c1' }, result: { resultRevisionId: 'rev-in', resultSnapshotHash: 'abc', manifest: { runId: 'run-common' } } } as never),
      readSealed: async () => ({ manifest: { requestHash: 'sha256:' + 'a'.repeat(64) }, request: 'free text' } as never),
      bind: async () => { bound = true; throw new Error('should not bind'); },
      record: async () => { recorded = true; throw new Error('should not record'); },
      adoptOutput: async () => ({ changeId: 'c1', inputRevisionId: 'rev-in', outputRevisionId: 'review-out', outputSnapshotHash: 'h', alreadyAdopted: false }),
    });
    assert.equal(adopted.outputRevisionId, 'review-out');
    assert.equal(bound, false);
    assert.equal(recorded, false);
  } finally { host.restore(); }
});

void test('l4_p4_374: /adopt binds and calculates an improve round, and the second call keeps the same receipts', async () => {
  const host = installFixture();
  try {
    const { baseId, observed } = await prepareNs5ImproveFixtureQuota(host);
    const prepared = await prepareNs5ImproveFixtureReview(baseId, observed.task.owner);
    const result = prepared.candidate.result;
    assert.ok(result);
    const runId = result.manifest.runId;
    const ref = { project, moduleName, changeId: prepared.late.changeId, inputRevisionId: prepared.late.revisionId, runId };
    const first = await adoptWithImproveRound(project, moduleName);
    assert.equal(first.alreadyAdopted, false);
    assert.equal(first.outputRevisionId, prepared.outputRevisionId);
    const round = await readImproveRound(ref);
    assert.equal(round?.binding.ref.runId, runId);
    assert.equal(round?.calculation?.outputRevisionId, first.outputRevisionId);
    const second = await adoptWithImproveRound(project, moduleName);
    assert.equal(second.alreadyAdopted, true);
    assert.equal(second.outputRevisionId, first.outputRevisionId);
    const again = await readImproveRound(ref);
    assert.deepEqual(again?.binding, round?.binding);
    assert.deepEqual(again?.calculation, round?.calculation);
  } finally { host.restore(); }
});

void test('l4_p4_374: a refused improve bind adopts nothing', async () => {
  const host = installFixture();
  try {
    const { baseId, observed } = await prepareNs5ImproveFixtureQuota(host);
    const prepared = await prepareNs5ImproveFixtureReview(baseId, observed.task.owner);
    await assert.rejects(
      () => adoptWithImproveRound(project, moduleName, {
        bind: async () => { throw new Error('improve review active change mismatch'); },
      }),
      /adopt\.improve_unbound: improve review active change mismatch/,
    );
    const change = await readActiveL4Change(project, moduleName);
    assert.equal(change?.activeRevisionId, prepared.late.revisionId);
    assert.equal(change?.resultRevisionId ?? null, null);
  } finally { host.restore(); }
});

void test('l4_p4_374: a refused calculation leaves the adoption, and the next /adopt writes the receipt', async () => {
  const host = installFixture();
  try {
    const { baseId, observed } = await prepareNs5ImproveFixtureQuota(host);
    const prepared = await prepareNs5ImproveFixtureReview(baseId, observed.task.owner);
    const result = prepared.candidate.result;
    assert.ok(result);
    const ref = {
      project, moduleName, changeId: prepared.late.changeId, inputRevisionId: prepared.late.revisionId, runId: result.manifest.runId,
    };
    await assert.rejects(
      () => adoptWithImproveRound(project, moduleName, {
        record: async () => { throw new Error('improve round calculation gate incomplete'); },
      }),
      /adopt\.improve_calculation: improve round calculation gate incomplete/,
    );
    const change = await readActiveL4Change(project, moduleName);
    assert.equal(change?.activeRevisionId, prepared.outputRevisionId);
    assert.equal((await readImproveRound(ref))?.calculation ?? null, null);
    const second = await adoptWithImproveRound(project, moduleName);
    assert.equal(second.alreadyAdopted, true);
    assert.equal((await readImproveRound(ref))?.calculation?.outputRevisionId, prepared.outputRevisionId);
  } finally { host.restore(); }
});
