/// <mls fileReference="_102035_/l2/solution/improve/round.test.ts" enhancement="_blank"/>
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { L4_REVISION_SCHEMA, originalL4FileInfo, prepareL4Change, readActiveL4Change, sealL4Revision, deactivateL4Change } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { writeImproveContribution, writeImproveDecision } from '/_102035_/l2/solution/improve/store.js';
import { bindImproveRound, readImproveRoundBinding } from '/_102035_/l2/solution/improve/round.js';
import type { Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import { tobeArtifactFileInfo, type Ns5TobeArtifactPath } from '/_102035_/l2/solution/candidate/tobePaths.js';

const project = 102035;
const moduleName = 'fixture';
const hash = (source: string) => `sha256:${createHash('sha256').update(source).digest('hex')}`;

function installStorFixture() {
  const previous = (globalThis as any).mls;
  const files: Record<string, any> = {};
  const contents = new Map<string, string>();
  let writes = 0;
  const keyOf = (info: Ns5FileInfo) => `${info.project}:${info.level}:${info.folder || ''}:${info.shortName}${info.extension}`;
  const add = (info: Ns5FileInfo, content = '') => {
    const key = keyOf(info);
    contents.set(key, content);
    return files[key] = {
      ...info, status: 'unchanged', versionRef: '1',
      getContent: async () => contents.get(key) || '',
      getValueInfo: async () => ({ content: contents.get(key) || '' }),
    };
  };
  (globalThis as any).mls = {
    stor: { files, getKeyToFile: keyOf, addOrUpdateFile: async (info: Ns5FileInfo) => add(info),
      localStor: { setContent: async (file: Ns5FileInfo, value: { content: string }) => {
        writes++; contents.set(keyOf(file), value.content);
      } },
    },
    editor: { models: {}, getKeyModel: () => '' },
  };
  const values: Array<[Ns5TobeArtifactPath, object]> = [
    ['module.defs.ts', { schemaVersion: '2026-09-10-ns5-module-v2', moduleName }],
    ['journeys/index.defs.ts', { schemaVersion: 'fixture', journeys: [] }],
    ['ontology/index.defs.ts', { schemaVersion: 'fixture', entities: [] }],
    ['rules.defs.ts', { schemaVersion: 'fixture' }],
    ['workflows.defs.ts', { schemaVersion: 'fixture' }],
    ['access.defs.ts', { schemaVersion: 'fixture' }],
    ['integration.defs.ts', { schemaVersion: 'fixture' }],
  ];
  const sources = values.map(([path, value]) => ({ path, source: `export const fixture = ${JSON.stringify(value)} as const;\n` }));
  for (const item of sources) add(originalL4FileInfo(project, moduleName, 'base1', item.path), item.source);
  const json = (folder: string, shortName: string, value: unknown) => add({ project, level: 4, folder: `${moduleName}/${folder}`, shortName, extension: '.json' }, JSON.stringify(value));
  json('pipeline/releases', 'index', { releases: [{ baseId: 'base1' }] });
  json('pipeline/releases/base1', 'manifest', {
    schemaVersion: L4_REVISION_SCHEMA, project, moduleName, baseId: 'base1',
    files: Object.fromEntries(sources.map(item => [item.path, hash(item.source)])),
    schemas: Object.fromEntries(values.map(([path, value]) => [path, (value as { schemaVersion: string }).schemaVersion])),
  });
  sources[0].source += '// saída alterada: ação\n';
  return { sources, add, json, contents, writes: () => writes, restore: () => { (globalThis as any).mls = previous; } };
}


test('binding uses the exact effective decision and survives deactivation', async () => {
  const host = installStorFixture();
  try {
    for (const { path, source } of host.sources) host.add(tobeArtifactFileInfo(project, moduleName, path, 'asis'), source);
    const prepared = await prepareL4Change(project, moduleName);
    const baseRevision = prepared.release.baseId;
    const { artifact } = await writeImproveContribution(project, moduleName, [{
      moduleName, requirement: 'r', target: 'field.x', cause: 'definition.omits.x',
      source: { producer: 'plannerL2', layer: 'L2', code: 'test', authorId: 'planner', evidenceRefs: ['evidence:x'] },
      baseRevision, seenAt: '2026-12-10T12:01:00.000Z', title: 'Gap X', motivation: 'fixture proof',
      proposedChange: 'Add X', priority: 'must', classification: 'moduleGap', verificationStatus: 'verified',
    }]);
    const suggestionId = artifact.suggestions[0].id;
    await writeImproveDecision(project, moduleName, {
      id: 'old', suggestionId, action: 'selected', revisionRef: baseRevision,
      origin: 'automatic', actorId: 'automaton', occurredAt: '2026-12-10T12:02:00.000Z',
    });
    await writeImproveDecision(project, moduleName, {
      id: 'off', suggestionId, action: 'deselected', revisionRef: baseRevision,
      origin: 'human', actorId: 'alice', occurredAt: '2026-12-10T12:03:00.000Z',
    });
    const chosen = {
      id: 'last', suggestionId, action: 'selected' as const, revisionRef: baseRevision, baseRevision,
      origin: 'human' as const, actorId: 'bob', occurredAt: '2026-12-10T12:04:00.000Z',
    };
    await writeImproveDecision(project, moduleName, chosen);
    const sealed = await sealL4Revision(project, moduleName, prepared.change.activeRevisionId, '- Add X\n');
    const ref = { project,moduleName,changeId:sealed.changeId,inputRevisionId:sealed.revisionId,runId:'test-run' };
    const options = { baseRevision, selectedIds: [suggestionId], origin: 'human' as const };
    assert.equal(await readImproveRoundBinding(ref), null);
    const bound = await bindImproveRound(ref, options);
    assert.deepEqual(bound.selection, [chosen]);
    assert.equal(bound.requestHash, sealed.requestHash);
    await deactivateL4Change(project, moduleName);
    assert.equal(await readActiveL4Change(project, moduleName), null);
    const before = host.writes();
    assert.deepEqual(await readImproveRoundBinding(ref), bound);
    assert.deepEqual(await bindImproveRound(ref,options), bound);
    await assert.rejects(() => bindImproveRound(ref,{ ...options, origin: 'automatic' }));
    assert.equal(host.writes(), before);
    const key = `${project}:4:${moduleName}/pipeline/improve/rounds/${ref.changeId}/${ref.inputRevisionId}/${ref.runId}:binding.json`;
    const invalid = { ...bound, selection: [{ ...chosen, suggestionId: 'sug:other' }] };
    host.contents.set(key, JSON.stringify(invalid));
    await assert.rejects(() => readImproveRoundBinding(ref), /selection/);
    assert.equal(host.writes(), before);
  } finally { host.restore(); }
});

test('missing round binding is null and a bad segment throws', async () => {
  await assert.rejects(
    () => readImproveRoundBinding({
      project: 102035,
      moduleName: 'orders',
      changeId: 'bad/id',
      inputRevisionId: 'rev1',
      runId: 'run1',
    }),
    /segment/,
  );

  const previous = (globalThis as { mls?: unknown }).mls;
  const keyOf = (info: { project: number; level: number; folder?: string; shortName: string; extension: string }) =>
    `${info.project}:${info.level}:${info.folder || ''}:${info.shortName}${info.extension}`;
  (globalThis as { mls?: unknown }).mls = { stor: { files: {}, getKeyToFile: keyOf } };
  try {
    const binding = await readImproveRoundBinding({
      project: 102035,
      moduleName: 'orders',
      changeId: 'change1',
      inputRevisionId: 'rev1',
      runId: 'run1',
    });
    assert.equal(binding, null);
  } finally {
    (globalThis as { mls?: unknown }).mls = previous;
  }
});
