import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeChangeEffort } from '/_102035_/l2/solution/gates/changeEffort/gate.js';
import { L4_IMPLEMENTATION_SCHEMA, type L4ImplementationPhase, type L4ImplementationRecord } from '/_102035_/l2/solution/candidate/moduleImplementation.js';
import type { L4SealedCandidateSnapshot } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import type { Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import type { EffortAnswer, L4DiffItem } from '/_102035_/l2/solution/poolPlan.js';
import { effortCommandsOfL2Master, implementationReadiness, type ReadinessDeps } from '/_102035_/l2/solution/candidate/implementationReadiness.js';

const project = 102035;
const moduleName = 'fixture';
const changeId = 'change1';
const revisionId = 'rev1';
const fresh = '2026-12-19T00:00:00.000Z';
const old = '2026-12-18T00:00:00.000Z';
const addLanguage = '@@agentAddLanguage {"scope":"fixture"}';

const item: L4DiffItem = { changeId: 'rule:sample', kind: 'rule', op: 'changed', entity: 'Thing', source: 'l4/fixture/rules.defs.ts' };

function phase(name: string, status: L4ImplementationPhase['status'], agent: string): L4ImplementationPhase {
  return { name, attempt: 1, agent, command: '', taskId: '', threadId: '', messageId: '', status, startedAt: '2026-12-19T00:00:00.000Z' };
}

function record(extra: Partial<L4ImplementationRecord> = {}): L4ImplementationRecord {
  return {
    schemaVersion: L4_IMPLEMENTATION_SCHEMA,
    changeId, revisionId, acceptedBy: 'reviewer', acceptedAt: fresh,
    hashes: {},
    merged: {
      create: [],
      regenerateDefs: [{ project: '102020', kind: 'page', id: 'page1', path: 'l2/fixture/web/contracts/page1.defs.ts' }],
      remove: [], materialize: [],
      runAgents: [{ agent: 'agentAddLanguage', command: addLanguage }],
      abend: [],
    },
    commandList: 2,
    phases: [],
    ...extra,
  };
}

function keyOf(info: Ns5FileInfo): string {
  return `${info.level}:${info.folder}/${info.shortName}${info.extension}`;
}

function deps(files: Record<string, unknown>, sealed?: L4SealedCandidateSnapshot | null): ReadinessDeps {
  return {
    readJson: async info => (keyOf(info) in files ? files[keyOf(info)]! : null),
    readSealed: async () => sealed ?? null,
    // The index of the fixture holds what `files` holds.
    hasFiles: (_project, level, folder) => Object.keys(files).some(key => key.startsWith(`${level}:${folder}/`)),
    moduleGaps: async () => [],
  };
}

/** A file in the folder of an agent that is not the receipt the phase reads: the run did not finish. */
function unfinished(level: 1 | 2, agent: string): Record<string, unknown> {
  return { [`${level}:${moduleName}/pipeline/${agent}/trace.json`]: {} };
}

function effort(rows: Array<{ kind: 'l1' | 'l2'; command: string }>) {
  const answers: EffortAnswer[] = rows.map(row => ({
    master: { project: row.kind === 'l2' ? '102020' : '102021', kind: row.kind, device: 'web' },
    item: item.changeId, status: 'computed', create: [], regenerateDefs: [], materialize: [], remove: [],
    runAgents: [{ agent: 'agentAddLanguage', command: row.command }],
    contract: 'keep',
  }));
  const perItem = [{ item: item.changeId, answers }];
  return {
    schemaVersion: '2026-10-25-p4-change-effort-v2',
    module: moduleName,
    base: { baseId: 'base1', revisionId, candidateRoot: 'tobe/plan' },
    request: { text: 'sample', items: [item] },
    masters: [
      { project: '102020', kind: 'l2', device: 'web' },
      { project: '102021', kind: 'l1', device: 'web' },
    ],
    perItem,
    merged: mergeChangeEffort(perItem),
    untouched: { count: 0, sealHash: 'fixture' },
    status: 'simple',
  };
}

function effortKey(): string {
  return `4:${moduleName}/pipeline/changes/${changeId}/revisions/${revisionId}/l4/pool/l4/changeEffort.json`;
}

test('l4_p4_502 s2 defs of both layers: no task is done and verified; a task without failed repeats by name', async () => {
  const previous = (globalThis as { mls?: unknown }).mls;
  const quiet = { readLog: async () => null, moduleGaps: async () => [] as never[] };
  const done = { state: 'done' as const, verified: true };
  const task = { item: 'page:one', do: 'change', why: 'w' };
  const hold = (shortName: string): void => {
    const file = { project, level: 4, folder: moduleName, shortName, extension: '.json', status: 'unchanged' };
    (globalThis as { mls?: unknown }).mls = { stor: { files: { a: file }, getKeyToFile: () => 'a' } };
  };
  try {
    for (const [index, shortName, level] of [[0, 'tobe_frontend_web', 2], [1, 'tobe_backend', 1]] as const) {
      (globalThis as { mls?: unknown }).mls = { stor: { files: {}, getKeyToFile: () => 'absent' } };
      assert.deepEqual(
        await implementationReadiness({ project, moduleName, record: record(), index }, { ...quiet, readJson: async () => null }),
        done, `absent ${level}`,
      );
      hold(shortName);
      const read = (value: unknown) => implementationReadiness(
        { project, moduleName, record: record(), index }, { ...quiet, readJson: async () => value },
      );
      assert.deepEqual(await read({ tasks: [task], notes: [] }), { state: 'repeat', reason: `l${level}/${moduleName}: page:one` });
      assert.deepEqual(await read({ tasks: [{ ...task, failed: 'no' }], notes: [] }), done);
      await assert.rejects(read({ notes: [] }), new RegExp(`l4/${moduleName}/${shortName}\\.json cannot be read`, 'u'));
    }
  } finally {
    (globalThis as { mls?: unknown }).mls = previous;
  }
});

test('l4_p4_497 s4 /rebuild and /listed: any pipeline file repeats, and without one layer 1 answers', async () => {
  const gaps = [{ item: 'operation:createThing', name: 'createThing', path: 'a.ts', reason: 'no .ts' }];
  const judge = (files: Record<string, unknown>, answer: typeof gaps | null, running: boolean, index = 1) => implementationReadiness(
    { project, moduleName, record: record(index === 1 ? {} : { layers: { l2: 'all', l1: 'listed' } }), index },
    {
      ...deps(files),
      readLog: async () => (running ? { lines: [], running: [{ agent: 'agentDefsL1', taskId: 't1', command: `@@agentDefsL1 ${moduleName} /rebuild` }] } as never : null),
      moduleGaps: async () => answer,
    },
  );
  const done = { state: 'done' as const, verified: true };
  assert.deepEqual(await judge({ [`1:${moduleName}/pipeline/agentDefsL1/run.json`]: { state: 'running' } }, [], false), done);
  assert.deepEqual(await judge({ [`1:${moduleName}/pipeline/listed/run.json`]: {} }, [], false, 1), done);
  const listed = record({ layers: { l2: 'all', l1: 'listed' } });
  assert.deepEqual(await implementationReadiness(
    { project, moduleName, record: listed, index: 1 },
    { ...deps({ [`1:${moduleName}/pipeline/note.json`]: {} }), readLog: async () => null, moduleGaps: async () => [] },
  ), done);
  assert.deepEqual(await judge({}, [], true), {
    state: 'repeat',
    reason: `l1 of ${moduleName}: agentDefsL1 (task t1) is generating or stopped; run @@agentDefsL1 ${moduleName} /rebuild`,
  });
  assert.deepEqual(await judge({}, null, false), { state: 'failed', reason: `l1/${moduleName}/ has no defs` });
  assert.deepEqual(await judge({}, [], false), done);
  // The `.ts` the layer still lacks is what the next phase writes: the defs verdict does not count it.
  assert.deepEqual(await judge({}, gaps, false), done);
});

const materializers = [{ index: 2, level: 1 as const }, { index: 3, level: 2 as const }];

test('p4_462 s1 materialization: a run folder repeats; without it the layer answers', async () => {
  const gaps = [{ item: 'operation:createThing', name: 'createThing', path: 'a.ts', reason: 'no .ts' }, { item: 'operation:Thing.create', name: 'Thing.create', path: 'b.ts', reason: 'only refuses' }];
  for (const { index, level } of materializers) {
    const agent = `agentMaterializeL${level}`;
    const asked: unknown[] = [];
    const judge = (files: Record<string, unknown>, answer: typeof gaps | null) => implementationReadiness(
      { project, moduleName, record: record(), index },
      { ...deps(files), readLog: async () => null, moduleGaps: async (...of) => { asked.push(of); return answer; } },
    );
    assert.deepEqual(await judge(unfinished(level, agent), []), { state: 'repeat', reason: `l${level}/${moduleName}/pipeline/${agent}/ is still there: it is generating or it stopped; run ${level === 1 ? `@@agentMaterializeL1 ${JSON.stringify({ scope: moduleName })}` : `@@agentMaterializeL2 ${moduleName}`}` });
    assert.deepEqual(asked, []);
    assert.deepEqual(await judge({}, []), { state: 'done', verified: false, pendencies: { pending: 0, lines: [] } });
    assert.deepEqual(asked, [[project, level, moduleName]]);
    const missing = await judge({}, gaps);
    assert.ok(missing.state === 'done' && missing.pendencies);
    assert.equal(missing.pendencies.pending, 2);
    assert.deepEqual(await judge({}, null), { state: 'failed', reason: `l${level}/${moduleName}/ has no defs` });
    await assert.rejects(implementationReadiness(
      { project, moduleName, record: record(), index },
      { ...deps({}), readLog: async () => null, moduleGaps: async () => { throw new Error('index unreadable'); } },
    ), new RegExp(`l${level}/${moduleName}/: index unreadable`, 'u'));
  }
});

test('p4_462 s1 the default question goes to the owner of each layer', async () => {
  const previous = (globalThis as { mls?: unknown }).mls;
  (globalThis as { mls?: unknown }).mls = { stor: { files: {}, getKeyToFile: () => 'absent' } };
  try {
    for (const { index, level } of materializers) {
      assert.deepEqual(await implementationReadiness({ project, moduleName, record: record(), index }, { readJson: async () => null }),
        { state: 'failed', reason: `l${level}/${moduleName}/ has no defs` });
    }
  } finally {
    (globalThis as { mls?: unknown }).mls = previous;
  }
});

test('p4_375 s3a agentAddLanguage reads the l2 master and waits for materialize', async () => {
  const current = record({ phases: [phase('runAgents:3', 'done', 'agentMaterializeL2')] });
  const files = { [effortKey()]: effort([{ kind: 'l2', command: addLanguage }, { kind: 'l1', command: '@@agentAddLanguage {"scope":"other"}' }]) };
  assert.deepEqual(await implementationReadiness({ project, moduleName, record: current, index: 4 }, deps(files)), { state: 'done', verified: false });
  assert.deepEqual(await effortCommandsOfL2Master(project, moduleName, current, deps(files)), [addLanguage]);
  const onlyL1 = { [effortKey()]: effort([{ kind: 'l1', command: addLanguage }]) };
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: current, index: 4 }, deps(onlyL1)),
    { state: 'failed', reason: 'review.implementation.error.missingCommand' },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 4 }, deps(files)),
    { state: 'repeat', reason: 'agentMaterializeL2 is not done yet' },
  );
  const noL2 = record({ layers: { l2: 'none', l1: 'all' }, phases: [] });
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: noL2, index: 2 }, deps(files)),
    { state: 'done', verified: false },
  );
});

test('p4_379 a record whose acceptedAt is not a date fails before a phase is read', async () => {
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record({ acceptedAt: 'not-a-date' }), index: 2 }, deps({})),
    { state: 'failed', reason: 'stale: acceptedAt' },
  );
});

test('p4_375 s3a old and initial records are declared done', async () => {
  const old = record({ commandList: undefined });
  assert.deepEqual(await implementationReadiness({ project, moduleName, record: old, index: 0 }, deps({})), { state: 'done', verified: false });
  const initial = record({
    initial: { plan: { project, moduleName, hashes: {}, l4Hashes: {}, pipelines: { l1: 'a', l2: 'b' }, fresh: true }, replan: false, promotedAt: '2026-12-19T00:00:00.000Z' },
  });
  assert.deepEqual(await implementationReadiness({ project, moduleName, record: initial, index: 0 }, deps({})), { state: 'done', verified: false });
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 9 }, deps({})),
    { state: 'failed', reason: 'implementation.invalid_phase' },
  );
});

test('l4_p4_502 s2 a defs folder does not decide; a deleted tobe_ is no task', async () => {
  const previous = (globalThis as { mls?: unknown }).mls;
  const file = { project, level: 4, folder: moduleName, shortName: 'tobe_frontend_web', extension: '.json', status: 'unchanged' as string };
  (globalThis as { mls?: unknown }).mls = { stor: { files: { a: file }, getKeyToFile: () => 'a' } };
  const quiet = { readLog: async () => null, moduleGaps: async () => [] };
  try {
    const judge = () => implementationReadiness(
      { project, moduleName, record: record(), index: 0 },
      { ...quiet, readJson: async () => ({ tasks: [{ item: 'page:one', do: 'change', why: 'w' }], notes: [] }) },
    );
    assert.deepEqual(await judge(), { state: 'repeat', reason: `l2/${moduleName}: page:one` });
    file.status = 'deleted';
    assert.deepEqual(await judge(), { state: 'done', verified: true });
  } finally {
    (globalThis as { mls?: unknown }).mls = previous;
  }
});
