import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeChangeEffort } from '/_102035_/l2/solution/gates/changeEffort/gate.js';
import { L4_IMPLEMENTATION_SCHEMA, type L4ImplementationPhase, type L4ImplementationRecord } from '/_102035_/l2/solution/candidate/moduleImplementation.js';
import type { L4SealedCandidateSnapshot } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import type { Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import type { EffortAnswer, L4DiffItem } from '/_102035_/l2/solution/poolPlan.js';
import { effortCommandsOfL2Master, implementationReadiness, moduleLayerFinished, moduleLayerHalfDone, type ReadinessDeps, type ReadinessVerdict } from '/_102035_/l2/solution/candidate/implementationReadiness.js';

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

const sealedOk = {
  manifest: { files: { 'rules.defs.ts': 'sha256:aaa' } },
  request: '',
  sources: [],
} as unknown as L4SealedCandidateSnapshot;

test('p4_375 s3a defsL2 done, repeat, failed and stale identity', async () => {
  const folder = `2:${moduleName}/pipeline/agentDefsL2`;
  const approved = { status: 'complete', updatedAt: fresh, steps: { finalize80: { status: 'approved' } } };
  const sources = { sources: [{ path: `l4/${moduleName}/rules.defs.ts`, sha256: 'sha256:aaa' }, { path: `l4/${moduleName}/pool/l2/web/menu.json`, sha256: 'other' }] };
  const ready = deps({ [`${folder}/pipeline.json`]: approved, [`${folder}/input.json`]: sources }, sealedOk);
  assert.deepEqual(await implementationReadiness({ project, moduleName, record: record(), index: 0 }, ready), { state: 'done', verified: true });
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 0 }, deps({ [`${folder}/pipeline.json`]: { status: 'inProgress', updatedAt: fresh } })),
    { state: 'repeat', reason: 'inProgress' },
  );
  const failed = await implementationReadiness({ project, moduleName, record: record(), index: 0 }, deps({ [`${folder}/pipeline.json`]: { status: 'failed', diagnostic: 'defs broke', updatedAt: fresh } }));
  assert.equal(failed.state, 'failed');
  assert.equal(failed.state === 'failed' && failed.reason, 'defs broke');
  const stale = await implementationReadiness({ project, moduleName, record: record(), index: 0 }, deps({
    [`${folder}/pipeline.json`]: approved,
    [`${folder}/input.json`]: { sources: [{ path: `l4/${moduleName}/rules.defs.ts`, sha256: 'sha256:bbb' }] },
  }, sealedOk));
  assert.equal(stale.state, 'failed');
  assert.equal(stale.state === 'failed' && stale.reason, `l4_stale_defs: l4/${moduleName}/rules.defs.ts`);
  const missing = await implementationReadiness({ project, moduleName, record: record(), index: 0 }, deps({
    [`${folder}/pipeline.json`]: approved,
    [`${folder}/input.json`]: { sources: [{ path: `l4/${moduleName}/pool/l2/web/menu.json`, sha256: 'other' }] },
  }, sealedOk));
  assert.equal(missing.state, 'failed');
  assert.equal(missing.state === 'failed' && missing.reason, 'l4_stale_defs: rules.defs.ts');
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 0 }, deps({ [`${folder}/pipeline.json`]: approved, [`${folder}/input.json`]: sources })),
    { state: 'failed', reason: 'implementation.revision_missing' },
  );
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
  const still = { state: 'repeat' as const, reason: `l1/${moduleName}/pipeline/ is still there` };
  assert.deepEqual(await judge({ [`1:${moduleName}/pipeline/agentDefsL1/run.json`]: { state: 'running' } }, [], false), still);
  assert.deepEqual(await judge({ [`1:${moduleName}/pipeline/listed/run.json`]: {} }, [], false, 1), still);
  const listed = record({ layers: { l2: 'all', l1: 'listed' } });
  assert.deepEqual(await implementationReadiness(
    { project, moduleName, record: listed, index: 1 },
    { ...deps({ [`1:${moduleName}/pipeline/note.json`]: {} }), readLog: async () => null, moduleGaps: async () => [] },
  ), still);
  assert.deepEqual(await judge({}, [], true), {
    state: 'repeat',
    reason: `l1 of ${moduleName}: agentDefsL1 (task t1) is generating or stopped; run @@agentDefsL1 ${moduleName} /rebuild`,
  });
  assert.deepEqual(await judge({}, null, false), { state: 'failed', reason: `l1/${moduleName}/ has no defs` });
  assert.deepEqual(await judge({}, [], false), { state: 'done', verified: false });
  // Code still to be written is of the next phase: it is not counted here.
  assert.deepEqual(await judge({}, gaps, false), { state: 'done', verified: false });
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

test('p4_379 a phase file written before acceptedAt is stale, and a later file keeps the verdict', async () => {
  const written = (file: string) => `stale: ${file} written ${old} before the application ${fresh}; the phase did not run or failed before writing`;

  const defsFolder = `2:${moduleName}/pipeline/agentDefsL2`;
  const defsApproved = { status: 'complete', steps: { finalize80: { status: 'approved' } } };
  const defsSources = { sources: [{ path: `l4/${moduleName}/rules.defs.ts`, sha256: 'sha256:aaa' }, { path: `l4/${moduleName}/pool/l2/web/menu.json`, sha256: 'other' }] };
  const defsFiles = (updatedAt: string, createdAt: string) => ({
    [`${defsFolder}/pipeline.json`]: { ...defsApproved, updatedAt, createdAt },
    [`${defsFolder}/input.json`]: defsSources,
  });
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 0 }, deps(defsFiles(old, fresh), sealedOk)),
    { state: 'failed', reason: written('pipeline.json') },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 0 }, deps(defsFiles(fresh, old), sealedOk)),
    { state: 'done', verified: true },
  );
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

test('p4_448 an agent folder that is gone is done and not verified; with any file the receipt decides', async () => {
  const written = (file: string) => `stale: ${file} written ${old} before the application ${fresh}; the phase did not run or failed before writing`;
  const phases: Array<{ index: number; level: 1 | 2; agent: string; incomplete: ReadinessVerdict; stale: Record<string, unknown>; file: string }> = [
    { index: 0, level: 2, agent: 'agentDefsL2', incomplete: { state: 'repeat', reason: 'agentDefsL2 pipeline is missing' },
      stale: { [`2:${moduleName}/pipeline/agentDefsL2/pipeline.json`]: { updatedAt: old } }, file: 'pipeline.json' },
  ];
  for (const phaseCase of phases) {
    const { index, level, agent } = phaseCase;
    const judge = (files: Record<string, unknown>) => implementationReadiness({ project, moduleName, record: record(), index }, deps(files));
    // Another agent's folder does not count, and neither does the folder of a module or of a level beside this one.
    const elsewhere = { [`${level}:${moduleName}/pipeline/${agent}Other/trace.json`]: {}, [`${level === 1 ? 2 : 1}:${moduleName}/pipeline/${agent}/trace.json`]: {} };
    assert.deepEqual(await judge({}), { state: 'done', verified: false }, `absent ${index}`);
    assert.deepEqual(await judge(elsewhere), { state: 'done', verified: false }, `elsewhere ${index}`);
    assert.deepEqual(await judge(unfinished(level, agent)), phaseCase.incomplete, `incomplete ${index}`);
    assert.deepEqual(await judge(phaseCase.stale), { state: 'failed', reason: written(phaseCase.file) }, `stale ${index}`);
  }
});

test('l4_p4_497 s4 a layer folder is only pipeline/agentDefs', () => {
  const previous = (globalThis as { mls?: unknown }).mls;
  const product = { project, level: 1, folder: moduleName, shortName: 'a', extension: '.ts', status: 'unchanged' };
  const other = { project, level: 1, folder: `${moduleName}/pipeline/redoAffected`, shortName: 'run', extension: '.json', status: 'unchanged' };
  const defs = { project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'pipeline', extension: '.json', status: 'unchanged' };
  const files: Record<string, unknown> = { product, other };
  (globalThis as { mls?: unknown }).mls = { stor: { files } };
  try {
    assert.equal(moduleLayerFinished(project, 1, moduleName), true);
    assert.equal(moduleLayerHalfDone(project, 1, moduleName), false);
    files.defs = defs;
    assert.equal(moduleLayerFinished(project, 1, moduleName), false);
    assert.equal(moduleLayerHalfDone(project, 1, moduleName), true);
  } finally {
    (globalThis as { mls?: unknown }).mls = previous;
  }
});

test('p4_448 the default reading of the index: a live file anywhere under the folder, not a deleted one', async () => {
  const previous = (globalThis as { mls?: unknown }).mls;
  const file = { project, level: 2, folder: `${moduleName}/pipeline/agentDefsL2/pages`, shortName: 'a', extension: '.json', status: 'unchanged' };
  (globalThis as { mls?: unknown }).mls = { stor: { files: { a: file } } };
  try {
    const judge = () => implementationReadiness({ project, moduleName, record: record(), index: 0 }, { readJson: async () => null });
    assert.deepEqual(await judge(), { state: 'repeat', reason: 'agentDefsL2 pipeline is missing' });
    file.status = 'deleted';
    assert.deepEqual(await judge(), { state: 'done', verified: false });
  } finally {
    (globalThis as { mls?: unknown }).mls = previous;
  }
});
