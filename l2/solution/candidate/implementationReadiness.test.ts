import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeChangeEffort } from '/_102035_/l2/solution/gates/changeEffort/gate.js';
import { L4_IMPLEMENTATION_SCHEMA, type L4ImplementationPhase, type L4ImplementationRecord } from '/_102035_/l2/solution/candidate/moduleImplementation.js';
import type { L4SealedCandidateSnapshot } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import type { Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import type { EffortAnswer, L4DiffItem } from '/_102035_/l2/solution/poolPlan.js';
import { effortCommandsOfL2Master, implementationReadiness, type ReadinessDeps, type ReadinessVerdict } from '/_102035_/l2/solution/candidate/implementationReadiness.js';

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

test('p4_375 s3a stage newRelease done, repeat of another change, and a different diff', async () => {
  const reduced = [{ changeId: item.changeId, kind: item.kind, op: item.op, entity: item.entity, source: item.source }];
  const diff = { revision: { changeId, revisionId, baseId: 'base1', manifestHash: 'h' }, items: [{ ...item, before: 1, after: 2 }] };
  const stage = { newRelease: { state: 'done', diff: reduced } };
  const files = {
    [`1:${moduleName}/pipeline/agentDefsL1/stage4.json`]: stage,
    [`4:${moduleName}/pool/l1/web/l4diff.json`]: diff,
    [`1:${moduleName}/pipeline/agentDefsL1/stages.json`]: { module: moduleName, stages: [{ n: 1, finishedAt: fresh }] },
  };
  assert.deepEqual(await implementationReadiness({ project, moduleName, record: record(), index: 1 }, deps(files)), { state: 'done', verified: true });
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 1 }, deps(unfinished(1, 'agentDefsL1'))),
    { state: 'repeat', reason: 'newRelease.state is missing' },
  );
  // A pass that died in the middle: the new stage row exists, but `newRelease.state` is still `repeat` (it is written `done` only at the end of the pass).
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 1 }, deps({ ...files, [`1:${moduleName}/pipeline/agentDefsL1/stage4.json`]: { newRelease: { state: 'repeat', diff: reduced } } })),
    { state: 'repeat', reason: 'repeat' },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 1 }, deps({ [`1:${moduleName}/pipeline/agentDefsL1/stage4.json`]: { newRelease: { state: 'failed' } } })),
    { state: 'failed', reason: 'failed' },
  );
  const other = { ...diff, revision: { ...diff.revision, changeId: 'change-other' } };
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 1 }, deps({ ...files, [`4:${moduleName}/pool/l1/web/l4diff.json`]: other })),
    { state: 'repeat', reason: 'the recorded diff is of another change' },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 1 }, deps({
      ...files,
      [`1:${moduleName}/pipeline/agentDefsL1/stage4.json`]: { newRelease: { state: 'done', diff: [{ ...reduced[0], source: 'l4/fixture/other.defs.ts' }] } },
    })),
    { state: 'repeat', reason: 'the recorded diff is not the one of this change' },
  );
});

test('p4_375 s3a stage 5 and 6 done, repeat and failed', async () => {
  const stages = { module: moduleName, stages: [{ n: 5, finishedAt: '2026-12-19T00:00:00.000Z', files: [] }, { n: 6, finishedAt: '2026-12-19T00:00:00.000Z', files: [] }] };
  const key = `1:${moduleName}/pipeline/agentDefsL1/stages.json`;
  assert.deepEqual(await implementationReadiness({ project, moduleName, record: record(), index: 2 }, deps({ [key]: stages })), { state: 'done', verified: true });
  assert.deepEqual(await implementationReadiness({ project, moduleName, record: record(), index: 3 }, deps({ [key]: stages })), { state: 'done', verified: true });
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 2 }, deps({ [key]: { module: moduleName, stages: [{ n: 5, stale: true, finishedAt: fresh }] } })),
    { state: 'repeat', reason: 'stage 5 is not complete' },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 3 }, deps({ [key]: { module: 'other', stages: [{ n: 6 }] } })),
    { state: 'failed', reason: 'stages.json module does not match' },
  );
});

test('p4_375 s3a materialize L1 done, repeat and partial', async () => {
  const key = `1:${moduleName}/pipeline/agentMaterializeL1/report.json`;
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 4 }, deps({ [key]: { project, moduleName, status: 'complete', createdAt: fresh } })),
    { state: 'done', verified: true },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 4 }, deps(unfinished(1, 'agentMaterializeL1'))),
    { state: 'repeat', reason: 'agentMaterializeL1 report is missing' },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 4 }, deps({ [key]: { project, moduleName, status: 'partial', open: [{ unitId: 'a' }], smoke: { code: 'SMOKE_PENDING' }, createdAt: fresh } })),
    { state: 'failed', reason: 'partial: 1 open unit(s): SMOKE_PENDING' },
  );
});

test('p4_375 s3a materialize L2 done, repeat and notApproved', async () => {
  const folder = `2:${moduleName}/pipeline/agentMaterializeL2`;
  assert.deepEqual(await implementationReadiness({ project, moduleName, record: record(), index: 5 }, deps({
    [`${folder}/pipeline.json`]: { status: 'complete', updatedAt: fresh },
    [`${folder}/finalize70.json`]: { notApproved: [], problems: [] },
  })), { state: 'done', verified: true });
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 5 }, deps({ [`${folder}/pipeline.json`]: { status: 'inProgress', updatedAt: fresh } })),
    { state: 'repeat', reason: 'agentMaterializeL2 is not complete' },
  );
  const refused = await implementationReadiness({ project, moduleName, record: record(), index: 5 }, deps({
    [`${folder}/pipeline.json`]: { status: 'complete', updatedAt: fresh },
    [`${folder}/finalize70.json`]: { notApproved: ['page1'], problems: [] },
  }));
  assert.equal(refused.state, 'failed');
  assert.equal(refused.state === 'failed' && refused.reason.startsWith('not_approved:'), true);
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 5 }, deps({ [`${folder}/pipeline.json`]: { status: 'failed', diagnostic: 'materialize broke', updatedAt: fresh } })),
    { state: 'failed', reason: 'materialize broke' },
  );
});

test('p4_375 s3a agentAddLanguage reads the l2 master and waits for materialize', async () => {
  const current = record({ phases: [phase('runAgents:5', 'done', 'agentMaterializeL2')] });
  const files = { [effortKey()]: effort([{ kind: 'l2', command: addLanguage }, { kind: 'l1', command: '@@agentAddLanguage {"scope":"other"}' }]) };
  assert.deepEqual(await implementationReadiness({ project, moduleName, record: current, index: 8 }, deps(files)), { state: 'done', verified: false });
  assert.deepEqual(await effortCommandsOfL2Master(project, moduleName, current, deps(files)), [addLanguage]);
  const onlyL1 = { [effortKey()]: effort([{ kind: 'l1', command: addLanguage }]) };
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: current, index: 8 }, deps(onlyL1)),
    { state: 'failed', reason: 'review.implementation.error.missingCommand' },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 8 }, deps(files)),
    { state: 'repeat', reason: 'agentMaterializeL2 is not done yet' },
  );
});

test('p4_377 s2 phase 5 accepts a partial whose only cause is smoke, and refuses an open unit or a block', async () => {
  const key = `1:${moduleName}/pipeline/agentMaterializeL1/report.json`;
  const partial = (code: string, open: unknown[]) => ({ project, moduleName, status: 'partial', open, smoke: { code }, createdAt: fresh });
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 4 }, deps({ [key]: partial('SMOKE_STALE', []) })),
    { state: 'done', verified: true },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 4 }, deps({ [key]: partial('SMOKE_PENDING', []) })),
    { state: 'done', verified: true },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 4 }, deps({ [key]: partial('SMOKE_PENDING', [{ unitId: 'a' }]) })),
    { state: 'failed', reason: 'partial: 1 open unit(s): SMOKE_PENDING' },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 4 }, deps({ [key]: partial('SMOKE_BLOCKED', []) })),
    { state: 'failed', reason: 'partial: 0 open unit(s): SMOKE_BLOCKED' },
  );
  // A route that the report lists as absent is another cause: the smoke is not the only one.
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 4 }, deps({ [key]: { ...partial('SMOKE_STALE', []), coverage: { routes: { absent: ['a.b'] }, usecases: { absent: [] } } } })),
    { state: 'failed', reason: 'partial: 0 open unit(s): SMOKE_STALE' },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 4 }, deps({ [key]: { ...partial('SMOKE_STALE', []), defProblems: ['x'] } })),
    { state: 'failed', reason: 'partial: 0 open unit(s): SMOKE_STALE' },
  );
});

test('p4_377 s2 phase 7 reads smoke.json and phase 8 requires a complete report', async () => {
  const smoke = `1:${moduleName}/pipeline/agentMaterializeL1/smoke.json`;
  const report = `1:${moduleName}/pipeline/agentMaterializeL1/report.json`;
  const block = [{ kind: 'difference', key: 'home' }];
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 6 }, deps({ [smoke]: { blocks: [], createdAt: fresh } })),
    { state: 'done', verified: true },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 6 }, deps({ [smoke]: { blocks: block, createdAt: fresh } })),
    { state: 'failed', reason: `smoke: ${JSON.stringify(block)}` },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 6 }, deps(unfinished(1, 'agentMaterializeL1'))),
    { state: 'failed', reason: 'smoke: missing' },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 7 }, deps({ [report]: { project, moduleName, status: 'complete', createdAt: fresh } })),
    { state: 'done', verified: true },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 7 }, deps({ [report]: { project, moduleName, status: 'partial', open: [], smoke: { code: 'SMOKE_BLOCKED' }, createdAt: fresh } })),
    { state: 'failed', reason: 'partial: 0 open unit(s): SMOKE_BLOCKED' },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 7 }, deps({ [report]: { project, moduleName, status: 'partial', open: [], smoke: { code: 'SMOKE_STALE' }, createdAt: fresh } })),
    { state: 'failed', reason: 'partial: 0 open unit(s): SMOKE_STALE' },
  );
});

test('p4_379 a phase file written before acceptedAt is stale, and a later file keeps the verdict', async () => {
  const reportKey = `1:${moduleName}/pipeline/agentMaterializeL1/report.json`;
  const smokeKey = `1:${moduleName}/pipeline/agentMaterializeL1/smoke.json`;
  const stagesKey = `1:${moduleName}/pipeline/agentDefsL1/stages.json`;
  const written = (file: string) => `stale: ${file} written ${old} before the application ${fresh}; the phase did not run or failed before writing`;
  const report = (status: string, createdAt: string) => ({ project, moduleName, status, open: [], smoke: { code: 'SMOKE_STALE' }, createdAt });
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 4 }, deps({ [reportKey]: report('complete', old) })),
    { state: 'failed', reason: written('report.json') },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 7 }, deps({ [reportKey]: report('complete', old) })),
    { state: 'failed', reason: written('report.json') },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 4 }, deps({ [reportKey]: report('partial', old) })),
    { state: 'failed', reason: written('report.json') },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 4 }, deps({ [reportKey]: report('partial', fresh) })),
    { state: 'done', verified: true },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 6 }, deps({ [smokeKey]: { blocks: [], createdAt: old } })),
    { state: 'failed', reason: written('smoke.json') },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 4 }, deps({ [reportKey]: { project, moduleName, status: 'complete' } })),
    { state: 'failed', reason: 'stale: report.json has no date' },
  );

  const reduced = [{ changeId: item.changeId, kind: item.kind, op: item.op, entity: item.entity, source: item.source }];
  const releaseFiles = (finishedAt: unknown) => ({
    [`1:${moduleName}/pipeline/agentDefsL1/stage4.json`]: { newRelease: { state: 'done', diff: reduced } },
    [`4:${moduleName}/pool/l1/web/l4diff.json`]: { revision: { changeId, revisionId }, items: [item] },
    [stagesKey]: {
      module: moduleName,
      stages: finishedAt === undefined ? [{ n: 4, finishedAt: fresh }] : [{ n: 1, finishedAt }],
    },
  });
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 1 }, deps(releaseFiles(old))),
    { state: 'failed', reason: written('stages.json') },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 1 }, deps(releaseFiles(fresh))),
    { state: 'done', verified: true },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 1 }, deps(releaseFiles(undefined))),
    { state: 'failed', reason: 'stale: stages.json has no date' },
  );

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
  const l2Folder = `2:${moduleName}/pipeline/agentMaterializeL2`;
  const l2Files = (updatedAt: string, createdAt: string) => ({
    [`${l2Folder}/pipeline.json`]: { status: 'complete', updatedAt, createdAt },
    [`${l2Folder}/finalize70.json`]: { notApproved: [], problems: [] },
  });
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 5 }, deps(l2Files(old, fresh))),
    { state: 'failed', reason: written('pipeline.json') },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 5 }, deps(l2Files(fresh, old))),
    { state: 'done', verified: true },
  );

  const stages = (n: number, finishedAt: string) => ({ module: moduleName, stages: [{ n, finishedAt, files: [] }] });
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 2 }, deps({ [stagesKey]: stages(5, old) })),
    { state: 'failed', reason: written('stages.json') },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record(), index: 3 }, deps({ [stagesKey]: stages(6, old) })),
    { state: 'failed', reason: written('stages.json') },
  );
  assert.deepEqual(
    await implementationReadiness({ project, moduleName, record: record({ acceptedAt: 'not-a-date' }), index: 4 }, deps({ [reportKey]: report('complete', fresh) })),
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
  const l1 = `1:${moduleName}/pipeline/agentDefsL1`;
  const report = `1:${moduleName}/pipeline/agentMaterializeL1/report.json`;
  const reduced = [{ changeId: item.changeId, kind: item.kind, op: item.op, entity: item.entity, source: item.source }];
  const release = {
    [`${l1}/stage4.json`]: { newRelease: { state: 'done', diff: reduced } },
    [`4:${moduleName}/pool/l1/web/l4diff.json`]: { revision: { changeId, revisionId }, items: [item] },
    [`${l1}/stages.json`]: { module: moduleName, stages: [{ n: 1, finishedAt: old }] },
  };
  const stages = (n: number, finishedAt: string) => ({ [`${l1}/stages.json`]: { module: moduleName, stages: [{ n, finishedAt }] } });
  const reportFile = (createdAt: string, status = 'complete') => ({ [report]: { project, moduleName, status, createdAt } });
  const phases: Array<{ index: number; level: 1 | 2; agent: string; incomplete: ReadinessVerdict; stale: Record<string, unknown>; file: string }> = [
    { index: 0, level: 2, agent: 'agentDefsL2', incomplete: { state: 'repeat', reason: 'agentDefsL2 pipeline is missing' },
      stale: { [`2:${moduleName}/pipeline/agentDefsL2/pipeline.json`]: { updatedAt: old } }, file: 'pipeline.json' },
    { index: 1, level: 1, agent: 'agentDefsL1', incomplete: { state: 'repeat', reason: 'newRelease.state is missing' }, stale: release, file: 'stages.json' },
    { index: 2, level: 1, agent: 'agentDefsL1', incomplete: { state: 'repeat', reason: 'stages.json is missing' }, stale: stages(5, old), file: 'stages.json' },
    { index: 3, level: 1, agent: 'agentDefsL1', incomplete: { state: 'repeat', reason: 'stages.json is missing' }, stale: stages(6, old), file: 'stages.json' },
    { index: 4, level: 1, agent: 'agentMaterializeL1', incomplete: { state: 'repeat', reason: 'agentMaterializeL1 report is missing' }, stale: reportFile(old), file: 'report.json' },
    { index: 5, level: 2, agent: 'agentMaterializeL2', incomplete: { state: 'repeat', reason: 'agentMaterializeL2 is not complete' },
      stale: { [`2:${moduleName}/pipeline/agentMaterializeL2/pipeline.json`]: { updatedAt: old } }, file: 'pipeline.json' },
    { index: 6, level: 1, agent: 'agentMaterializeL1', incomplete: { state: 'failed', reason: 'smoke: missing' },
      stale: { [`1:${moduleName}/pipeline/agentMaterializeL1/smoke.json`]: { blocks: [], createdAt: old } }, file: 'smoke.json' },
    { index: 7, level: 1, agent: 'agentMaterializeL1', incomplete: { state: 'repeat', reason: 'agentMaterializeL1 is not complete' },
      stale: reportFile(old), file: 'report.json' },
  ];
  for (const phaseCase of phases) {
    const { index, level, agent } = phaseCase;
    const judge = (files: Record<string, unknown>) => implementationReadiness({ project, moduleName, record: record(), index }, deps(files));
    // Another agent's folder does not count, and neither does the folder of a module or of a level beside this one.
    const elsewhere = { [`${level}:${moduleName}/pipeline/${agent}Other/trace.json`]: {}, [`${level === 1 ? 2 : 1}:${moduleName}/pipeline/${agent}/trace.json`]: {} };
    assert.deepEqual(await judge({}), { state: 'done', verified: false }, `absent ${index}`);
    assert.deepEqual(await judge(elsewhere), { state: 'done', verified: false }, `elsewhere ${index}`);
    const partial = index === 7 ? { ...unfinished(level, agent), ...reportFile(fresh, 'inProgress') } : unfinished(level, agent);
    assert.deepEqual(await judge(partial), phaseCase.incomplete, `incomplete ${index}`);
    assert.deepEqual(await judge(phaseCase.stale), { state: 'failed', reason: written(phaseCase.file) }, `stale ${index}`);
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
