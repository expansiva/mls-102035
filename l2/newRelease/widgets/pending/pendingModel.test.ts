/// <mls fileReference="_102035_/l2/newRelease/widgets/pending/pendingModel.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import type { ModuleLog, ModuleLogLayer, ModuleLogLine } from '../../../solution/log/types.js';
import { pendingHeaderDecision, presentPending, type PendingLogSource } from './pendingModel.js';

const absent = { l4: absentLog(), l2: absentLog(), l1: absentLog() };

function absentLog(): PendingLogSource {
  return { status: 'absent' };
}

function log(layer: ModuleLogLayer, lines: ModuleLogLine[] = [], running: ModuleLog['running'] = []): ModuleLog {
  return { schemaVersion: '2026-12-25-log-v1', moduleName: 'estoque', layer, lines, running };
}

function line(partial: Partial<ModuleLogLine> & Pick<ModuleLogLine, 'id' | 'type' | 'what'>): ModuleLogLine {
  return {
    agent: 'agentMaterializeL1',
    item: 'register:Aluno',
    where: 'l1/estoque/aluno.ts',
    why: 'three attempts',
    todo: 'again',
    at: '2026-12-25T12:00:00.000Z',
    ...partial,
  };
}

test('a module with no log leaves the header unchanged and shows no empty sentence', () => {
  const view = presentPending({ logs: absent });
  assert.equal(view.hasLog, false);
  assert.equal(view.empty, false);
  assert.equal(view.count, 0);
  assert.deepEqual(view.rows, []);
  assert.deepEqual(view.retryGroups, []);
  assert.equal(view.generating, false);
  assert.deepEqual(view.header, { kind: 'none' });
});

test('an empty log says nothing is open and counts zero', () => {
  const view = presentPending({
    logs: { ...absent, l4: { status: 'ok', log: log('l4') } },
  });
  assert.equal(view.hasLog, true);
  assert.equal(view.empty, true);
  assert.equal(view.count, 0);
  assert.deepEqual(view.rows, []);
  assert.deepEqual(view.header, { kind: 'zero' });
});

test('one log lists its lines, leaves warnings out of the count, and groups the same command', () => {
  const view = presentPending({
    logs: {
      ...absent,
      l2: {
        status: 'ok',
        log: log('l2', [
          line({ id: 'a:warn', type: 'warning', what: 'note', todo: 'l4' }),
          line({ id: 'a:err', type: 'error', what: 'missing', command: '@@agentMaterializeL2 estoque' }),
          line({ id: 'b:err', type: 'error', what: 'also missing', agent: 'agentMaterializeL2', command: '@@agentMaterializeL2 estoque' }),
          line({ id: 'c:ask', type: 'error', what: 'ask', command: '   ' }),
          line({ id: 'd:ours', type: 'error', what: 'ours', todo: 'generator', command: '@@ignored' }),
        ]),
      },
    },
  });
  assert.equal(view.empty, false);
  assert.equal(view.count, 4);
  assert.deepEqual(view.rows.map(row => row.kind === 'line' ? row.what : row.kind), [
    'missing', 'also missing', 'ask', 'ours', 'note',
  ]);
  assert.equal(view.rows[0].kind === 'line' && view.rows[0].action, 'retry');
  assert.equal(view.rows[2].kind === 'line' && view.rows[2].action, 'askAgain');
  assert.equal(view.rows[3].kind === 'line' && view.rows[3].action, 'ourDefect');
  assert.equal(view.rows[4].kind === 'line' && view.rows[4].action, 'adjustRequest');
  assert.deepEqual(view.retryGroups, [{
    command: '@@agentMaterializeL2 estoque',
    rowIds: ['l2:a:err', 'l2:b:err'],
  }]);
});

test('three logs together put falls first, then errors, then warnings, by layer', () => {
  const view = presentPending({
    logs: {
      l1: { status: 'ok', log: log('l1', [line({ id: 'l1:e', type: 'error', what: 'server' })]) },
      l2: { status: 'ok', log: log('l2', [line({ id: 'l2:w', type: 'warning', what: 'screen note', todo: 'l4' })]) },
      l4: { status: 'ok', log: log('l4', [line({ id: 'l4:a', type: 'abend', what: 'stopped', todo: 'again' })]) },
    },
  });
  assert.equal(view.count, 2);
  assert.deepEqual(view.rows.map(row => row.kind === 'line' ? `${row.layer}:${row.type}:${row.what}` : ''), [
    'l4:abend:stopped',
    'l1:error:server',
    'l2:warning:screen note',
  ]);
});

test('a log that cannot be read is a read error with its path, never an empty module', () => {
  const view = presentPending({
    logs: {
      l4: { status: 'unreadable', path: 'l4/estoque/log.json' },
      l2: { status: 'ok', log: log('l2') },
      l1: absentLog(),
    },
  });
  assert.equal(view.hasLog, true);
  assert.equal(view.empty, false);
  assert.equal(view.count, 0);
  assert.deepEqual(view.rows, [{ kind: 'readError', id: 'read:l4', layer: 'l4', path: 'l4/estoque/log.json' }]);
  assert.deepEqual(view.header, { kind: 'unreadable' });
});

test('a live run stays generating and does not count; an ended run becomes a fall and shares the retry group', () => {
  const running = [
    { agent: 'agentPlannerL4', command: '@@agentPlannerL4 estoque', taskId: 'task-live', startedAt: '2026-12-25T11:00:00.000Z' },
    { agent: 'agentDefsL2', command: '@@agentDefsL2 estoque', taskId: 'task-dead', startedAt: '2026-12-25T10:00:00.000Z' },
  ];
  const view = presentPending({
    logs: { ...absent, l4: { status: 'ok', log: log('l4', [
      line({ id: 'same', type: 'error', what: 'gap', command: '@@agentDefsL2 estoque' }),
    ], running) } },
    tasks: { 'task-live': 'running', 'task-dead': 'ended' },
  });
  assert.equal(view.generating, true);
  assert.equal(view.empty, false);
  assert.equal(view.count, 2);
  assert.deepEqual(view.header, { kind: 'generating' });
  assert.equal(view.rows[0].kind, 'running');
  assert.equal(view.rows[0].kind === 'running' && view.rows[0].unverified, false);
  assert.equal(view.rows[1].kind, 'orphan');
  assert.equal(view.rows[1].kind === 'orphan' && view.rows[1].taskId, 'task-dead');
  assert.equal(view.rows[2].kind, 'line');
  assert.deepEqual(view.retryGroups, [{
    command: '@@agentDefsL2 estoque',
    rowIds: ['running:l4:agentDefsL2:task-dead', 'l4:same'],
  }]);
});

test('a run whose task cannot be read stays generating and says it was not checked', () => {
  const view = presentPending({
    logs: {
      ...absent,
      l1: {
        status: 'ok',
        log: log('l1', [], [{
          agent: 'agentMaterializeL1',
          command: '',
          taskId: 'task-dark',
          startedAt: '2026-12-25T09:00:00.000Z',
        }]),
      },
    },
  });
  assert.equal(view.generating, true);
  assert.equal(view.count, 0);
  assert.equal(view.empty, false);
  assert.deepEqual(view.rows, [{
    kind: 'running',
    id: 'running:l1:agentMaterializeL1:task-dark',
    layer: 'l1',
    agent: 'agentMaterializeL1',
    taskId: 'task-dark',
    startedAt: '2026-12-25T09:00:00.000Z',
    command: '',
    unverified: true,
  }]);
  assert.deepEqual(view.retryGroups, []);
});

test('an ended run with an empty command asks again and has no retry group', () => {
  const view = presentPending({
    logs: {
      ...absent,
      l2: {
        status: 'ok',
        log: log('l2', [], [{
          agent: 'agentMaterializeL2',
          command: '  ',
          taskId: 'task-dead',
          startedAt: '2026-12-25T08:00:00.000Z',
        }]),
      },
    },
    tasks: { 'task-dead': 'ended' },
  });
  assert.equal(view.count, 1);
  assert.equal(view.rows[0].kind === 'orphan' && view.rows[0].action, 'askAgain');
  assert.deepEqual(view.retryGroups, []);
  assert.deepEqual(view.header, { kind: 'one' });
});

test('the header is unreadable, then generating, then the count, and absent logs have none', () => {
  const readError = { kind: 'readError' as const, id: 'read:l4', layer: 'l4' as const, path: 'l4/estoque/log.json' };
  const running = {
    kind: 'running' as const,
    id: 'running:l1:agentMaterializeL1:task-dark',
    layer: 'l1' as const,
    agent: 'agentMaterializeL1',
    taskId: 'task-dark',
    startedAt: '2026-12-25T09:00:00.000Z',
    command: '',
    unverified: true,
  };
  const absentView = { hasLog: false, generating: true, count: 4, rows: [readError, running] };
  assert.deepEqual(pendingHeaderDecision(absentView), { kind: 'none' });
  assert.deepEqual(pendingHeaderDecision({ hasLog: true, generating: true, count: 3, rows: [readError, running] }), { kind: 'unreadable' });
  assert.deepEqual(pendingHeaderDecision({ hasLog: true, generating: true, count: 3, rows: [running] }), { kind: 'generating' });
  assert.deepEqual(pendingHeaderDecision({ hasLog: true, generating: false, count: 0, rows: [] }), { kind: 'zero' });
  assert.deepEqual(pendingHeaderDecision({ hasLog: true, generating: false, count: 1, rows: [] }), { kind: 'one' });
  assert.deepEqual(pendingHeaderDecision({ hasLog: true, generating: false, count: 4, rows: [] }), { kind: 'many', count: 4 });

  const mixed = presentPending({
    logs: {
      l4: { status: 'unreadable', path: 'l4/estoque/log.json' },
      l2: absentLog(),
      l1: {
        status: 'ok',
        log: log('l1', [line({ id: 'gap', type: 'error', what: 'server' })], [{
          agent: 'agentMaterializeL1',
          command: '@@agentMaterializeL1 estoque',
          taskId: 'task-live',
          startedAt: '2026-12-25T11:00:00.000Z',
        }]),
      },
    },
    tasks: { 'task-live': 'running' },
  });
  assert.equal(mixed.count, 1);
  assert.equal(mixed.generating, true);
  assert.deepEqual(mixed.header, { kind: 'unreadable' });

  const several = presentPending({
    logs: {
      ...absent,
      l4: { status: 'ok', log: log('l4', [
        line({ id: 'a', type: 'error', what: 'one' }),
        line({ id: 'b', type: 'abend', what: 'two' }),
      ]) },
    },
  });
  assert.deepEqual(several.header, { kind: 'many', count: 2 });
});
