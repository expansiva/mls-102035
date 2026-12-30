/// <mls fileReference="_102035_/l2/newRelease/widgets/review/changeEffortModel.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { readReviewArtifact, reviewArtifactFile } from '../../helpers/backendReader.js';
import type { ChangeEffortFile } from '/_102035_/l2/solution/poolPlan.js';
import { mergeChangeEffort } from '/_102035_/l2/solution/gates/changeEffort/gate.js';
import { buildChangeEffortView } from './changeEffortModel.js';

function fixture(): ChangeEffortFile {
  return JSON.parse(readFileSync(new URL('../fixtures/changeEffort-agendaClinica-regra-anotacao.json', import.meta.url), 'utf8'));
}

test('golden fixture preserves the item, two master answers and merged effort', () => {
  const value = fixture();
  const view = buildChangeEffortView({ status: 'ok', path: '', value });
  assert.equal(view.kind, 'ready');
  assert.equal(view.status, 'simple');
  assert.equal(view.items.length, 1);
  assert.deepEqual(view.items[0].item, {
    id: value.request.items[0].changeId, kind: 'rule', op: 'changed', entity: 'Consulta',
  });
  assert.equal(view.items[0].answers.length, 2);
  assert.deepEqual(view.items[0].answers, value.perItem[0].answers);
  assert.deepEqual(view.merged, value.merged);
  assert.deepEqual(view.untouched, value.untouched);
  assert.equal('lists' in view, false);
});

test('both full effort lists resolve page titles and L4 reasons without changing legacy items', () => {
  const value = fixture();
  const change = value.request.items[0];
  const why = `${change.op} ${change.changeId}`;
  value.lists = {
    l2: { side: 'l2', all: true, items: [
      { item: 'page:appointments', do: 'change', why },
      { item: 'menu', do: 'change', why },
    ], estimate: { usd: 0.7, minutes: 13 } },
    l1: { side: 'l1', all: true, items: [{ item: 'server', do: 'change', why }], estimate: { usd: 0.15, minutes: 11 } },
  };
  const view = buildChangeEffortView({ status: 'ok', path: '', value }, { appointments: 'Appointments' });
  assert.equal(view.kind, 'ready');
  assert.deepEqual(view.lists?.l2.items, [
    { item: 'page:appointments', do: 'change', why, name: 'Appointments', reasons: [view.items[0].item] },
    { item: 'menu', do: 'change', why, name: 'menu', reasons: [view.items[0].item] },
  ]);
  assert.deepEqual(view.lists?.l1, {
    side: 'l1', all: true, items: [{ item: 'server', do: 'change', why, name: 'server', reasons: [view.items[0].item] }],
    estimate: { usd: 0.15, minutes: 11 },
  });
  assert.equal(view.lists?.l2.side, 'l2');
  assert.deepEqual(view.items[0].answers, value.perItem[0].answers);
});

test('partial lists retain removal, fallback page ID and test-file exclusions', () => {
  const value = fixture();
  const change = value.request.items[0];
  const why = `${change.op} ${change.changeId}`;
  value.lists = {
    l2: { side: 'l2', all: false, items: [
      { item: 'page:old', do: 'remove', why },
      { item: 'register:Patient', do: 'create', why },
    ], testFile: { path: 'l4/agenda/effortTest.json', left: ['page:later'] } },
    l1: { side: 'l1', all: false, items: [{ item: 'page:old', do: 'change', why }],
      testFile: { path: 'l4/agenda/effortTest.json', left: ['operation:web.old.update'] } },
  };
  const view = buildChangeEffortView({ status: 'ok', path: '', value });
  assert.equal(view.kind, 'ready');
  assert.deepEqual(view.lists?.l2.items.map(({ item, do: action, why: reason, name }) => ({ item, action, reason, name })), [
    { item: 'page:old', action: 'remove', reason: why, name: 'old' },
    { item: 'register:Patient', action: 'create', reason: why, name: 'register:Patient' },
  ]);
  assert.equal(view.lists?.l1.side, 'l1');
  assert.equal(view.lists?.l1.items[0].why, why);
  assert.deepEqual(view.lists?.l1.testFile?.left, ['operation:web.old.update']);
  assert.deepEqual(view.lists?.l2.items[0].reasons, [view.items[0].item]);
});

test('blocked effort exposes only the validated abend reason', () => {
  const value = fixture();
  const answer = value.perItem[0].answers[0];
  answer.status = 'abend';
  answer.abend = { reason: 'unsupported change' };
  Object.assign(answer.abend, { internal: 'not part of the contract' });
  value.merged = mergeChangeEffort(value.perItem);
  value.status = 'blocked';
  const view = buildChangeEffortView({ status: 'ok', path: '', value });
  assert.equal(view.kind, 'ready');
  assert.equal(view.status, 'blocked');
  assert.deepEqual(view.items[0].answers[0].abend, { reason: 'unsupported change' });
});

test('missing and invalid reads stay distinct and invalid structure is rejected by the gate', () => {
  assert.equal(buildChangeEffortView({ status: 'missing', path: '' }).kind, 'missing');
  for (const read of [
    { status: 'invalid' as const, path: '' },
    { status: 'ok' as const, path: '', value: '{' },
    { status: 'ok' as const, path: '', value: { ...fixture(), merged: {} } },
  ]) {
    const view = buildChangeEffortView(read);
    assert.equal(view.kind, 'invalid');
    assert.equal(view.errorCode, 'review.effort.invalid');
    assert.deepEqual(view.items, []);
  }
});

test('reader uses Studio files at normal and candidate roots and preserves existing artifacts', async () => {
  const savedMls = globalThis.mls;
  const files: Record<string, unknown> = {};
  const getKeyToFile = (file: ReturnType<typeof reviewArtifactFile>) => JSON.stringify(file);
  globalThis.mls = { stor: { files, getKeyToFile } } as unknown as typeof mls;
  try {
    for (const root of [undefined, 'agendaClinica/tobe/changes/change1/revisions/rev1/candidate']) {
      for (const name of ['changeEffort', 'backend', 'effort'] as const) {
        const file = reviewArtifactFile(102047, 'agendaClinica', name, root);
        const folder = `${root || 'agendaClinica'}/pool/${name === 'changeEffort' ? 'l4' : 'l2/web'}`;
        assert.deepEqual(file, { project: 102047, level: 4, folder, shortName: name, extension: '.json' });
        const key = getKeyToFile(file);
        const path = `l4/${folder}/${name}.json`;
        assert.deepEqual(await readReviewArtifact(102047, 'agendaClinica', name, root), { status: 'missing', path });
        const value = name === 'changeEffort' ? fixture() : { artifact: name };
        files[key] = { getContent: async () => JSON.stringify(value) };
        assert.deepEqual(await readReviewArtifact(102047, 'agendaClinica', name, root), { status: 'ok', path, value });
        files[key] = { getContent: async () => '{' };
        assert.deepEqual(await readReviewArtifact(102047, 'agendaClinica', name, root), { status: 'invalid', path });
        files[key] = { getContent: async () => { throw new Error('Studio unavailable'); } };
        assert.deepEqual(await readReviewArtifact(102047, 'agendaClinica', name, root), { status: 'invalid', path });
        files[key] = { status: 'deleted' };
        assert.deepEqual(await readReviewArtifact(102047, 'agendaClinica', name, root), { status: 'missing', path });
      }
    }
  } finally {
    globalThis.mls = savedMls;
  }
});
