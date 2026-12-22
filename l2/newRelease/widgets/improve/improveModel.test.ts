/// <mls fileReference="_102035_/l2/newRelease/widgets/improve/improveModel.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canDecideImprove,
  improveDecisionIntent,
  presentImprove,
  toggleImproveSelection,
  type ImproveArtifactInput,
} from './improveModel.js';

const artifact: ImproveArtifactInput = {
  schemaVersion: 'improve-view-1',
  moduleName: 'sampleModule',
  reports: [
    {
      id: 'gap-payment',
      classification: 'moduleGap',
      source: [{ layer: 'l1', producer: 'plannerL1', authorId: 'planner-l1' }],
      evidenceRefs: ['intent:pay'],
      title: 'Payment path missing',
    },
    {
      id: 'gap-receipt',
      classification: 'moduleGap',
      source: [{ layer: 'l2', producer: 'plannerL2', authorId: 'planner-l2' }],
      evidenceRefs: ['intent:receipt'],
      title: 'Receipt path missing',
    },
    {
      id: 'gen-runtime',
      classification: 'generatorDefect',
      source: [{ layer: 'l2', producer: 'agentMaterialize', code: 'runtime' }],
      evidenceRefs: ['log:compile'],
      title: 'Runtime compile failed',
    },
  ],
  suggestions: [
    {
      id: 'sug-pay',
      reportIds: ['gap-payment'],
      priority: 'must',
      title: 'Add payment journey',
      value: { gain: 'Payer completes checkout', who: 'payer', example: 'Card charge' },
    },
    {
      id: 'sug-receipt',
      reportIds: ['gap-receipt'],
      priority: 'should',
      title: 'Add receipt field',
      value: 'Payer sees a receipt',
    },
    {
      id: 'sug-wont',
      reportIds: ['gap-payment'],
      priority: 'wont',
      title: 'Marketplace ads',
    },
    {
      id: 'sug-runtime',
      reportIds: ['gen-runtime'],
      priority: 'must',
      title: 'Fix generator compile',
    },
  ],
  history: [
    { suggestionId: 'sug-pay', action: 'selected', occurredAt: '2026-12-01T00:00:00Z', actorId: 'user-1' },
  ],
};

test('missing optional artifact opens empty and yields no ids', () => {
  const view = presentImprove(undefined);
  assert.equal(view.empty, true);
  assert.deepEqual(view.rows, []);
  assert.deepEqual(view.selectedIds, []);
  assert.deepEqual(view.calculableIds, []);
  assert.deepEqual(presentImprove({}).selectedIds, []);
});

test('partial selection returns the exact selected ids', () => {
  const base = presentImprove(artifact, { version: 'tobe', selectedIds: [] });
  const afterPay = presentImprove(artifact, {
    version: 'tobe',
    selectedIds: toggleImproveSelection(base, 'sug-pay'),
  });
  const both = presentImprove(artifact, {
    version: 'tobe',
    selectedIds: toggleImproveSelection(afterPay, 'sug-receipt'),
  });
  assert.deepEqual(both.selectedIds, ['sug-pay', 'sug-receipt']);
  assert.deepEqual(improveDecisionIntent('selected', both.selectedIds).suggestionIds, ['sug-pay', 'sug-receipt']);
  assert.deepEqual(both.calculableIds, ['sug-pay', 'sug-receipt']);
});

test('wont priority is never calculable', () => {
  const view = presentImprove(artifact, { version: 'tobe', selectedIds: ['sug-wont', 'sug-pay'] });
  assert.equal(view.rows.find(row => row.id === 'sug-wont')?.selectable, false);
  assert.ok(!view.calculableIds.includes('sug-wont'));
  assert.deepEqual(toggleImproveSelection(view, 'sug-wont'), ['sug-pay']);
});

test('technical diagnosis is not offered as an L4 change', () => {
  const view = presentImprove(artifact, { version: 'tobe', selectedIds: ['sug-runtime', 'sug-pay'] });
  const runtime = view.rows.find(row => row.id === 'sug-runtime');
  assert.equal(runtime?.classification, 'generatorDefect');
  assert.equal(runtime?.selectable, false);
  assert.equal(runtime?.calculable, false);
  assert.ok(!view.calculableIds.includes('sug-runtime'));
  assert.deepEqual(toggleImproveSelection(view, 'sug-runtime'), ['sug-pay']);
});

test('frozen version decisions win over current selection', () => {
  const current = presentImprove(artifact, { version: 'tobe', selectedIds: ['sug-pay', 'sug-receipt'] });
  assert.deepEqual(current.selectedIds, ['sug-pay', 'sug-receipt']);
  const historical = presentImprove(artifact, {
    version: 'release:b1',
    selectedIds: ['sug-pay', 'sug-receipt'],
    frozenDecisions: [
      { suggestionId: 'sug-pay', origin: 'automatic', verdict: 'approved', result: 'applied' },
      { suggestionId: 'sug-receipt', origin: 'human', verdict: 'rejected', result: 'dismissed' },
    ],
  });
  assert.equal(canDecideImprove({ version: 'release:b1' }), false);
  assert.equal(historical.canDecide, false);
  assert.deepEqual(historical.selectedIds, ['sug-pay']);
  assert.deepEqual(historical.calculableIds, []);
  const pay = historical.rows.find(row => row.id === 'sug-pay');
  const receipt = historical.rows.find(row => row.id === 'sug-receipt');
  assert.equal(pay?.snapshotOrigin, 'automatic');
  assert.equal(pay?.snapshotVerdict, 'approved');
  assert.equal(pay?.snapshotResult, 'applied');
  assert.equal(receipt?.snapshotVerdict, 'rejected');
  assert.equal(receipt?.dismissed, true);
  assert.equal(pay?.origin.includes('plannerL1'), true);
  assert.deepEqual(pay?.evidence, ['intent:pay']);
  assert.equal(pay?.history[0]?.action, 'selected');
});

test('empty historical snapshot does not show the current selection', () => {
  const current = presentImprove(artifact, { version: 'tobe', selectedIds: ['sug-pay', 'sug-receipt'] });
  assert.deepEqual(current.selectedIds, ['sug-pay', 'sug-receipt']);
  const emptySnapshot = presentImprove(artifact, {
    version: 'release:b0',
    selectedIds: ['sug-pay', 'sug-receipt'],
    frozenDecisions: [],
  });
  assert.deepEqual(emptySnapshot.selectedIds, []);
  assert.deepEqual(emptySnapshot.calculableIds, []);
  assert.equal(emptySnapshot.rows.every(row => !row.selected && !row.dismissed), true);
  const withoutCapture = presentImprove(artifact, {
    version: 'release:b0',
    selectedIds: ['sug-pay', 'sug-receipt'],
  });
  assert.deepEqual(withoutCapture.selectedIds, []);
  assert.equal(withoutCapture.rows.every(row => !row.selected), true);
});

test('explicit selectedIds can clear a persisted selected status', () => {
  const persisted = {
    ...artifact,
    suggestions: artifact.suggestions.map(suggestion => suggestion.id === 'sug-pay'
      ? { ...suggestion, status: 'selected' }
      : suggestion),
  };
  const fromStatus = presentImprove(persisted, { version: 'tobe' });
  assert.deepEqual(fromStatus.selectedIds, ['sug-pay']);
  const cleared = presentImprove(persisted, { version: 'tobe', selectedIds: [] });
  assert.deepEqual(cleared.selectedIds, []);
  assert.equal(cleared.rows.find(row => row.id === 'sug-pay')?.selected, false);
  const kept = presentImprove(persisted, { version: 'tobe', selectedIds: ['sug-pay'] });
  assert.deepEqual(kept.selectedIds, ['sug-pay']);
});

test('an implemented suggestion stays listed, is not selectable, and carries the latest release and date', () => {
  const view = presentImprove({
    reports: artifact.reports,
    suggestions: [{
      id: 'sug-done',
      reportIds: ['gap-payment'],
      priority: 'must',
      title: 'Add payment journey',
      status: 'implemented',
    }],
    history: [
      { suggestionId: 'sug-done', action: 'implemented', occurredAt: '2026-11-01T00:00:00Z', releaseRef: 'rel-old' },
      { suggestionId: 'sug-done', action: 'selected', occurredAt: '2026-12-02T00:00:00Z', releaseRef: 'rel-ignore' },
      { suggestionId: 'sug-done', action: 'implemented', occurredAt: '2026-12-01T00:00:00Z', releaseRef: 'rel-new' },
    ],
  }, { version: 'tobe', canEdit: true, selectedIds: ['sug-done'] });
  assert.equal(view.rows.length, 1);
  const row = view.rows[0];
  assert.equal(row.id, 'sug-done');
  assert.equal(row.status, 'implemented');
  assert.equal(row.selectable, false);
  assert.equal(row.calculable, false);
  assert.equal(row.selected, false);
  assert.equal(row.implemented?.releaseRef, 'rel-new');
  assert.equal(row.implemented?.occurredAt, '2026-12-01T00:00:00Z');
  assert.deepEqual(view.selectedIds, []);
  assert.deepEqual(view.calculableIds, []);
  assert.deepEqual(toggleImproveSelection(view, 'sug-done'), []);
});

test('a stated basis is projected beside the suggestion', () => {
  const view = presentImprove({
    reports: artifact.reports,
    suggestions: [{
      id: 'sug-base',
      reportIds: ['gap-payment'],
      priority: 'should',
      title: 'State the basis',
      basis: 'essential',
    }],
  });
  assert.equal(view.rows.find(row => row.id === 'sug-base')?.basis, 'essential');
});

test('a suggestion without basis projects no basis, even when the text names one', () => {
  const view = presentImprove({
    reports: artifact.reports,
    suggestions: [{
      id: 'sug-plain',
      reportIds: ['gap-payment'],
      priority: 'should',
      title: 'request essential idea',
      motivation: 'This reads like a request',
    }],
  });
  assert.equal(view.rows.find(row => row.id === 'sug-plain')?.basis, undefined);
});

test('reportless suggestions remain decidable and keep their separate text', () => {
  const view = presentImprove({ suggestions: [
    { id: 'new', reportIds: [], priority: 'should', motivation: 'Why', proposedChange: 'What', value: 'Gain' },
    { id: 'chosen', reportIds: [], status: 'selected', motivation: 'Existing reason' },
    { id: 'missing', reportIds: ['missing'], priority: 'must' },
    { id: 'done', reportIds: [], status: 'implemented' },
    { id: 'wont', reportIds: [], priority: 'wont' },
  ] }, { version: 'tobe' });
  assert.equal(view.rows[0].selectable, true);
  assert.equal(view.rows[0].value, 'Gain');
  assert.equal(view.rows[0].motivation, 'Why');
  assert.equal(view.rows[0].proposedChange, 'What');
  assert.deepEqual(view.selectedIds, ['chosen']);
  assert.deepEqual(toggleImproveSelection(view, 'new'), ['new', 'chosen']);
  assert.deepEqual(view.rows.slice(2).map(row => row.selectable), [false, false, false]);
});

test('selected history preserves automatic, human and absent origin without implying implementation', () => {
  const view = presentImprove({
    suggestions: [
      { id: 'automatic', reportIds: [], status: 'selected' },
      { id: 'human', reportIds: [], status: 'selected' },
      { id: 'legacy', reportIds: [], status: 'selected' },
    ],
    history: [
      { suggestionId: 'automatic', action: 'selected', origin: 'automatic', occurredAt: '2026-12-22T10:00:00Z' },
      { suggestionId: 'human', action: 'selected', origin: 'human', occurredAt: '2026-12-22T11:00:00Z' },
      { suggestionId: 'legacy', action: 'selected', occurredAt: '2026-12-22T12:00:00Z' },
    ],
  });
  assert.deepEqual(view.rows.map(row => row.history[0]?.origin), ['automatic', 'human', undefined]);
  assert.deepEqual(view.rows.map(row => row.selected), [true, true, true]);
  assert.equal(view.rows.every(row => row.implemented === undefined && row.status !== 'implemented'), true);
});
