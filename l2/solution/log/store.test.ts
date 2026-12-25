/// <mls fileReference="_102035_/l2/solution/log/store.test.ts" enhancement="_blank"/>
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import {
  addLogLines,
  closeLog,
  logPendingCount,
  moduleLogFile,
  openLog,
  readLog,
  type ModuleLogEntry,
  type OpenLogInput,
} from '/_102035_/l2/solution/log/store.js';

const project = 102035;
const moduleName = 'sample';

function installStor() {
  const previous = (globalThis as { mls?: unknown }).mls;
  const files: Record<string, unknown> = {};
  const contents = new Map<string, string>();
  const keyOf = (info: Ns5FileInfo) => `${info.project}:${info.level}:${info.folder || ''}:${info.shortName}${info.extension}`;
  const add = (info: Ns5FileInfo, content: string) => {
    const key = keyOf(info);
    contents.set(key, content);
    const file = {
      ...info,
      status: 'unchanged',
      versionRef: '1',
      getContent: async () => contents.get(key) || '',
      getValueInfo: async () => ({ content: contents.get(key) || '' }),
    };
    files[key] = file;
    return file;
  };
  (globalThis as { mls?: unknown }).mls = {
    actualProject: project,
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: Ns5FileInfo) => add(info, ''),
      localStor: {
        setContent: async (file: Ns5FileInfo, value: { content: string }) => { contents.set(keyOf(file), value.content); },
      },
    },
  };
  return {
    text: () => contents.get(keyOf(moduleLogFile(project, moduleName, 'l4'))),
    put: (content: string) => { add(moduleLogFile(project, moduleName, 'l4'), content); },
    putModule: (content: string) => {
      add({ project, level: 4, folder: moduleName, shortName: 'module', extension: '.defs.ts' }, content);
    },
    restore: () => { (globalThis as { mls?: unknown }).mls = previous; },
  };
}

function run(extra: Partial<OpenLogInput> = {}): OpenLogInput {
  return { project, moduleName, layer: 'l4', agent: 'agentA', command: '@@agentA', taskId: 't1', clear: 'all', ...extra };
}

function entry(item: string, extra: Partial<ModuleLogEntry> = {}): ModuleLogEntry {
  return { type: 'error', agent: 'agentA', item, what: `${item} is missing`, where: 'file', why: 'no answer', todo: 'again', ...extra };
}

async function ids(): Promise<string[]> {
  return ((await readLog(project, moduleName, 'l4'))?.lines ?? []).map(line => line.id).sort();
}

test('each layer has its own file in the l4 folder of the module', () => {
  assert.deepEqual((['l4', 'l2', 'l1'] as const).map(layer => moduleLogFile(project, moduleName, layer)), [
    'log', 'log_l2', 'log_l1',
  ].map(shortName => ({ project, level: 4, folder: moduleName, shortName, extension: '.json' })));
});

test('a missing log reads null; open and close leave an empty log', async () => {
  const stor = installStor();
  try {
    assert.equal(await readLog(project, moduleName, 'l4'), null);
    const opened = await openLog(run());
    assert.deepEqual(opened.running.map(item => [item.agent, item.command, item.taskId]), [['agentA', '@@agentA', 't1']]);
    const closed = await closeLog(project, moduleName, 'l4', 't1');
    assert.deepEqual([closed.running, closed.lines], [[], []]);
    assert.deepEqual(await readLog(project, moduleName, 'l4'), closed);
    assert.equal(await readLog(project, moduleName, 'l2'), null);
  } finally {
    stor.restore();
  }
});

test('writes at the same time lose no line', async () => {
  const stor = installStor();
  try {
    await openLog(run());
    await Promise.all(['one', 'two', 'three'].map(item => addLogLines(project, moduleName, 'l4', [entry(item)])));
    assert.deepEqual(await ids(), ['agentA:one', 'agentA:three', 'agentA:two']);
  } finally {
    stor.restore();
  }
});

test('redoing replaces the line and clear removes only the named items', async () => {
  const stor = installStor();
  try {
    await openLog(run());
    await addLogLines(project, moduleName, 'l4', [entry('one'), entry('two')]);
    await addLogLines(project, moduleName, 'l4', [entry('one', { why: 'other reason' })]);
    assert.deepEqual(await ids(), ['agentA:one', 'agentA:two']);
    await closeLog(project, moduleName, 'l4', 't1');
    await openLog(run({ taskId: 't2', clear: ['one'] }));
    assert.deepEqual(await ids(), ['agentA:two']);
    await closeLog(project, moduleName, 'l4', 't2');
    await openLog(run({ taskId: 't3' }));
    assert.deepEqual(await ids(), []);
  } finally {
    stor.restore();
  }
});

test('two lines of one item in the same call become one with both reasons', async () => {
  const stor = installStor();
  try {
    await addLogLines(project, moduleName, 'l4', [
      entry('one', { type: 'warning', why: 'first', blockedBy: ['a'] }),
      entry('one', { why: 'second', blockedBy: ['a', 'b'] }),
    ]);
    const [line, ...rest] = (await readLog(project, moduleName, 'l4'))!.lines;
    assert.equal(rest.length, 0);
    assert.deepEqual([line.type, line.why, line.blockedBy], ['error', 'first\nsecond', ['a', 'b']]);
  } finally {
    stor.restore();
  }
});

test('a run of another agent that stopped halfway becomes an abend line, in the language of the module', async () => {
  for (const [source, what] of [
    ['', 'A run stopped before it finished.'],
    ['export const sampleModule = {\n  "userLanguage": "pt-BR"\n} as const;\n', 'Uma execução parou antes de terminar.'],
  ]) {
    const stor = installStor();
    try {
      if (source) stor.putModule(source);
      await openLog(run());
      await addLogLines(project, moduleName, 'l4', [entry('one')]);
      const log = await openLog(run({ agent: 'agentB', taskId: 't2' }));
      assert.deepEqual(log.running.map(item => item.taskId), ['t2']);
      assert.deepEqual(log.lines.map(line => [line.id, line.type, line.command]).sort(),
        [['agentA:one', 'error', undefined], ['agentA:run', 'abend', '@@agentA']]);
      assert.equal(log.lines.find(line => line.type === 'abend')?.what, what);
      const closed = await closeLog(project, moduleName, 'l4', 't2');
      assert.equal(logPendingCount([closed, null]), 2);
    } finally {
      stor.restore();
    }
  }
});

test('the agent that stopped starts again: no abend with any clear, and the recorded one leaves', async () => {
  for (const clear of ['all', ['two']] as const) {
    const stor = installStor();
    try {
      await openLog(run());
      await addLogLines(project, moduleName, 'l4', [entry('one')]);
      const again = await openLog(run({ taskId: 't2', clear: clear === 'all' ? 'all' : [...clear] }));
      assert.deepEqual(again.running.map(item => item.taskId), ['t2']);
      assert.deepEqual(again.lines.map(line => line.id), clear === 'all' ? [] : ['agentA:one']);

      // Another agent found it stopped and recorded the abend; the next run of the agent takes it out.
      await openLog(run({ agent: 'agentB', taskId: 't3' }));
      assert.ok((await ids()).includes('agentA:run'));
      await openLog(run({ taskId: 't4', clear: ['two'] }));
      assert.ok(!(await ids()).includes('agentA:run'));
    } finally {
      stor.restore();
    }
  }
});

test('an agent does not touch the lines of another; who deletes the layer names them', async () => {
  const stor = installStor();
  try {
    await openLog(run());
    await addLogLines(project, moduleName, 'l4', [entry('one'), entry('note', { type: 'warning' })]);
    await closeLog(project, moduleName, 'l4', 't1');
    await openLog(run({ agent: 'agentB', taskId: 't2' }));
    await addLogLines(project, moduleName, 'l4', [entry('one', { agent: 'agentB' })]);
    assert.deepEqual(await ids(), ['agentA:note', 'agentA:one', 'agentB:one']);
    assert.equal(logPendingCount([await readLog(project, moduleName, 'l4')]), 2);
    const log = await openLog(run({ agent: 'agentC', taskId: 't3', otherAgents: ['agentA', 'agentB'] }));
    assert.deepEqual([log.lines, log.running.map(item => item.agent)], [[], ['agentC']]);
  } finally {
    stor.restore();
  }
});

test('an unreadable log, another version or another module throws and is not rewritten', async () => {
  const stor = installStor();
  try {
    const cases: Array<[string, RegExp]> = [
      ['{', /unreadable: l4\/sample\/log\.json/],
      [JSON.stringify({ schemaVersion: 'other' }), /schemaVersion does not match: l4\/sample\/log\.json/],
      [JSON.stringify({ schemaVersion: '2026-12-25-log-v1', moduleName: 'other' }), /moduleName does not match/],
      [JSON.stringify({ schemaVersion: '2026-12-25-log-v1', moduleName, layer: 'l4' }), /partial/],
    ];
    for (const [content, expected] of cases) {
      stor.put(content);
      await assert.rejects(readLog(project, moduleName, 'l4'), expected);
      await assert.rejects(openLog(run()), expected);
      await assert.rejects(addLogLines(project, moduleName, 'l4', [entry('one')]), expected);
      await assert.rejects(closeLog(project, moduleName, 'l4', 't1'), expected);
      assert.equal(stor.text(), content);
    }
  } finally {
    stor.restore();
  }
});

test('a run that opened with an empty command leaves an abend line that offers none', async () => {
  const stor = installStor();
  try {
    await openLog(run({ command: '' }));
    const log = await openLog(run({ agent: 'agentB', taskId: 't2' }));
    const abend = log.lines.find(line => line.type === 'abend');
    assert.equal(abend?.todo, 'again');
    assert.equal(abend && 'command' in abend, false);
  } finally {
    stor.restore();
  }
});

test('a blank log file reads as absent, is said, and the next write replaces it', async () => {
  const stor = installStor();
  const warn = console.warn;
  const said: string[] = [];
  console.warn = (message: unknown) => { said.push(String(message)); };
  try {
    for (const content of ['', '  \n']) {
      stor.put(content);
      assert.equal(await readLog(project, moduleName, 'l4'), null, JSON.stringify(content));
      const log = await openLog(run());
      assert.deepEqual([log.lines, log.running.map(item => item.taskId)], [[], ['t1']]);
    }
    assert.ok(said.some(line => /blank, read as absent: l4\/sample\/log\.json/.test(line)), said.join('\n'));
  } finally {
    console.warn = warn;
    stor.restore();
  }
});

