/// <mls fileReference="_102035_/l2/solution/improve/commandVerdict.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { adoptL4ReviewResult } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { approveImproveRoundForApply } from '/_102035_/l2/solution/improve/commandVerdict.js';
import { readImproveRound, recordImproveRoundVerdict } from '/_102035_/l2/solution/improve/round.js';
import {
  createCalculatedNs5ImproveFixture, installFixture, moduleName, prepareNs5ImproveFixtureQuota,
  prepareNs5ImproveFixtureReview, project,
} from '/_102035_/l2/solution/testing/ns5ImproveFixture.js';

void test('l4_p4_374: no improve request leaves the apply verdict as none', async () => {
  const host = installFixture();
  try {
    assert.equal(await approveImproveRoundForApply(project, moduleName, 'owner-1'), 'none');
  } finally { host.restore(); }
});

void test('l4_p4_374: a calculated round is approved once, with the selected ids and the command actor', async () => {
  const fixture = await createCalculatedNs5ImproveFixture();
  try {
    const before = await readImproveRound(fixture.roundRef);
    assert.ok(before?.calculation);
    assert.equal(before.verdict, null);
    const first = await approveImproveRoundForApply(project, moduleName, 'owner-1', {
      now: () => '2026-12-19T12:00:00.000Z', decisionId: () => 'human-decision-1',
    });
    assert.equal(first, 'approved');
    const round = await readImproveRound(fixture.roundRef);
    assert.equal(round?.verdict?.origin, 'human');
    assert.equal(round?.verdict?.actorId, 'owner-1');
    assert.deepEqual(round?.verdict?.approvedIds, before.binding.selectedIds);
    assert.deepEqual(round?.verdict?.rejectedIds, []);
    assert.equal(await approveImproveRoundForApply(project, moduleName, 'owner-1'), 'already');
    const again = await readImproveRound(fixture.roundRef);
    assert.equal(again?.verdict?.decisionId, 'human-decision-1');
  } finally { fixture.restore(); }
});

void test('l4_p4_374: a rejected verdict refuses before a new approval', async () => {
  const fixture = await createCalculatedNs5ImproveFixture();
  try {
    const round = await readImproveRound(fixture.roundRef);
    const calculation = round?.calculation;
    assert.ok(round && calculation);
    await recordImproveRoundVerdict(fixture.roundRef, {
      outputRevisionId: calculation.outputRevisionId,
      resultId: calculation.resultId,
      decisionId: 'human-reject-1',
      occurredAt: '2026-12-19T12:00:00.000Z',
      actorId: 'screen',
      origin: 'human',
      approvedIds: [],
      rejectedIds: round.binding.selectedIds,
    });
    await assert.rejects(
      () => approveImproveRoundForApply(project, moduleName, 'owner-1'),
      /apply\.improve_rejected: the round verdict rejects its suggestions/,
    );
  } finally { fixture.restore(); }
});

void test('l4_p4_374: a round without a calculation on the active revision stays none', async () => {
  const host = installFixture();
  try {
    const { baseId, observed } = await prepareNs5ImproveFixtureQuota(host);
    const { roundRef, late, outputRevisionId } = await prepareNs5ImproveFixtureReview(baseId, observed.task.owner);
    await adoptL4ReviewResult(project, moduleName, { inputRevisionId: late.revisionId, outputRevisionId });
    const round = await readImproveRound(roundRef);
    assert.equal(round?.calculation, null);
    assert.equal(await approveImproveRoundForApply(project, moduleName, 'owner-1'), 'none');
  } finally { host.restore(); }
});
