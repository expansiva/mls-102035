/// <mls fileReference="_102035_/l2/solution/improve/initialCheckpoint.test.ts" enhancement="_blank"/>
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import { readCurrentL4ReleaseId } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { findNs5ImproveCheckpoint, readNs5ImproveCheckpoint, recordNs5ImproveReady } from '/_102035_/l2/solution/improve/initialCheckpoint.js';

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
