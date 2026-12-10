import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { buildCatalogCard, catalogCardInputFromL4, renderCatalogDefinition } from '../../newRelease/catalog/card.js';
import { catalogExport, loadCatalogCard, saveCatalogCard } from '../../newRelease/catalog/client.js';
import { adoptL4ReviewResult, L4_REVISION_SCHEMA, originalL4FileInfo, prepareL4Change, promoteL4Revision, readActiveL4Change, readActiveSealedL4Candidate, readCurrentL4ReleaseId, readL4Revision, sealL4ImprovePromptRevision, sealL4Revision, writeL4OutputRevision } from './moduleRevision.js';
import { effortMatchesCurrent } from './effortFreshness.js';
import { restoreModuleFromSeals, sealModuleLayers } from './moduleLayers.js';
import type { Ns5FileInfo } from '../fs.js';
import type { Ns5TobeArtifactPath } from './tobePaths.js';
import { tobeArtifactFileInfo } from './tobePaths.js';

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

const inputFor = (sources: Array<{ path: string; source: string }>) => ({
  changeId: 'change1', revisionId: 'rev2', baseId: 'base1', requestRevision: 1,
  requestHash: hash('pedido'), changedPaths: ['module.defs.ts'], sources,
});

function installActiveChange(fixture: ReturnType<typeof installStorFixture>, activeRevisionId = 'rev1') {
  const change = {
    schemaVersion: L4_REVISION_SCHEMA, project, moduleName, changeId: 'change1', baseId: 'base1',
    activeRevisionId, requestRevision: 1, resultRevisionId: null,
    sourcePrompt: 'original', updatedAt: '2026-10-07T00:00:00.000Z',
  };
  fixture.json('pipeline/changes', 'active', { changeId: change.changeId });
  fixture.json('pipeline/changes/change1', 'change', change);
  fixture.json('pipeline/changes/change1/requests', 'request-1', { request: 'pedido' });
  return change;
}

function copyReleaseToTobe(fixture: ReturnType<typeof installStorFixture>) {
  for (const item of fixture.sources) fixture.add(tobeArtifactFileInfo(project, moduleName, item.path, 'tobe'), item.source);
}

test('the current L4 identity is stable, read-only, and matches the base captured by preparation', async () => {
  const fixture = installStorFixture();
  try {
    for (const { path, source } of fixture.sources) {
      fixture.add(tobeArtifactFileInfo(project, moduleName, path, 'asis'), source);
    }
    const before = [...fixture.contents];
    const first = await readCurrentL4ReleaseId(project, moduleName);
    assert.match(first, /^base-[0-9a-f]{16}$/);
    assert.equal(await readCurrentL4ReleaseId(project, moduleName), first);
    assert.deepEqual([...fixture.contents], before);
    assert.equal(fixture.writes(), 0);
    assert.equal(await readActiveL4Change(project, moduleName), null);

    const { card } = buildCatalogCard({
      ...catalogCardInputFromL4(fixture.sources.map(item => ({ relativePath: item.path, content: item.source }))),
      card: { title: 'Fixture catalog card' },
    });
    await saveCatalogCard(project, moduleName, card);
    assert.equal((await loadCatalogCard(project, moduleName)).draft.title, 'Fixture catalog card');
    assert.equal(await readCurrentL4ReleaseId(project, moduleName), first);
    assert.equal(await readActiveL4Change(project, moduleName), null);
    const catalogKey = `${project}:4:${moduleName}:catalog.defs.ts`;
    assert.deepEqual([...fixture.contents].filter(([key]) => key !== catalogKey), before);

    const improveInfo = { project, level: 4, folder: moduleName, shortName: 'improve', extension: '.defs.ts' };
    const improveKey = `${project}:4:${moduleName}:improve.defs.ts`;
    const improve = 'export const improve = { history: [] } as const;\n';
    const beforeImproveRead = fixture.writes();
    fixture.add(improveInfo, improve);
    assert.equal(await readCurrentL4ReleaseId(project, moduleName), first);
    assert.equal(await readActiveL4Change(project, moduleName), null);
    assert.equal(fixture.writes(), beforeImproveRead);
    fixture.add(improveInfo, `${improve}// later metadata\n`);
    assert.equal(await readCurrentL4ReleaseId(project, moduleName), first);
    assert.equal(await readActiveL4Change(project, moduleName), null);
    assert.equal(fixture.writes(), beforeImproveRead);

    const { path, source } = fixture.sources[0]!;
    fixture.add(tobeArtifactFileInfo(project, moduleName, path, 'asis'), `${source}// current edit\n`);
    const changed = await readCurrentL4ReleaseId(project, moduleName);
    assert.notEqual(changed, first);
    const plan = `${moduleName}/tobe/plan`;
    const staleImprove = 'export const stale = true as const;\n';
    fixture.add({ ...improveInfo, folder: plan }, staleImprove);
    const prepared = await prepareL4Change(project, moduleName);
    assert.equal(prepared.release.baseId, changed);
    assert.equal(Object.hasOwn(prepared.release.files, 'improve.defs.ts'), false);
    assert.equal(fixture.contents.get(`${project}:4:${plan}:improve.defs.ts`), staleImprove);
    const sealed = await sealL4Revision(project, moduleName, prepared.change.activeRevisionId);
    assert.equal(Object.hasOwn(sealed.files, 'improve.defs.ts'), false);
    const effort = JSON.parse(readFileSync(new URL(
      '../../newRelease/widgets/fixtures/changeEffort-agendaClinica-regra-anotacao.json', import.meta.url,
    ), 'utf8'));
    effort.module = moduleName;
    effort.base = {
      baseId: sealed.baseId,
      revisionId: sealed.revisionId,
      candidateRoot: `${moduleName}/pipeline/changes/${sealed.changeId}/revisions/${sealed.revisionId}/l4`,
    };
    assert.equal(await effortMatchesCurrent(project, moduleName, effort), true);

    const latestImprove = 'export const improve = { history: [{ action: \'dismissed\' }] } as const;\n';
    fixture.add(improveInfo, latestImprove);
    await sealModuleLayers(project, moduleName, prepared.release.baseId);
    await promoteL4Revision(project, moduleName, prepared.change.changeId, sealed.revisionId);
    assert.equal(fixture.contents.get(improveKey), latestImprove);
    await restoreModuleFromSeals(project, moduleName, prepared.release.baseId);
    assert.equal(fixture.contents.get(improveKey), latestImprove);
  } finally { fixture.restore(); }
});

test('catalog export records the latest matching confirmed snapshot and the uploaded package hash', async t => {
  const fixture = installStorFixture();
  try {
    const snapId = 'snap-fixture';
    const baseKey = `${project}:4:${moduleName}/pipeline/releases/base1:manifest.json`;
    const base = JSON.parse(fixture.contents.get(baseKey) || '{}');
    for (const { path } of fixture.sources) {
      const releaseFile = originalL4FileInfo(project, moduleName, 'base1', path);
      const source = fixture.contents.get(`${project}:4:${releaseFile.folder}:${releaseFile.shortName}${releaseFile.extension}`)!;
      fixture.add(tobeArtifactFileInfo(project, moduleName, path, 'asis'), source);
      fixture.add(originalL4FileInfo(project, moduleName, snapId, path), source);
    }
    fixture.json('pipeline/releases', 'index', { releases: [{ baseId: 'base1' }, { baseId: snapId }] });
    fixture.json(`pipeline/releases/${snapId}`, 'manifest', {
      ...base, baseId: snapId, confirmedRound: { changeId: 'change1', revisionId: 'rev1' },
    });
    const fallback = await readCurrentL4ReleaseId(project, moduleName);
    assert.match(fallback, /^base-[0-9a-f]{16}$/);

    fixture.json('pipeline/changes/change1', 'confirmation', { revisionId: 'rev1' });
    const card = buildCatalogCard({
      ...catalogCardInputFromL4(fixture.sources.map(item => ({ relativePath: item.path, content: item.source }))),
      card: { category: 'operations' },
    }).card;
    fixture.add({ project, level: 4, folder: moduleName, shortName: 'catalog', extension: '.defs.ts' },
      renderCatalogDefinition(project, moduleName, card));
    const before = [...fixture.contents];
    assert.equal(await readCurrentL4ReleaseId(project, moduleName), snapId);
    assert.deepEqual([...fixture.contents], before);
    assert.equal(fixture.writes(), 0);

    const parts: string[] = [];
    t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
      assert.equal(url, '/exec');
      const body = JSON.parse(String(init.body));
      if (body.action === 'setContentsPart') {
        parts[body.index] = body.data;
        return Response.json({ msg: 'ok' });
      }
      assert.equal(body.action, 'catalogExport');
      return Response.json({ id: 'req-1', status: 'pending' }, { status: 201 });
    });
    const line = await catalogExport(project, moduleName);
    assert.equal(line.releaseId, snapId);
    assert.ok(parts.length > 0);
    assert.equal(line.snapshot, createHash('sha256').update(Buffer.from(parts.join(''), 'base64')).digest('hex'));
    const exportKey = `${project}:4:${moduleName}/pipeline/catalog:exports.json`;
    assert.deepEqual(JSON.parse(fixture.contents.get(exportKey) || '[]'), [line]);
    assert.deepEqual([...fixture.contents].filter(([key]) => key !== exportKey), before);
    const writesAfterExport = fixture.writes();

    const { path, source } = fixture.sources[0]!;
    fixture.add(tobeArtifactFileInfo(project, moduleName, path, 'asis'), source);
    assert.match(await readCurrentL4ReleaseId(project, moduleName), /^base-[0-9a-f]{16}$/);
    assert.equal(fixture.writes(), writesAfterExport);
  } finally { fixture.restore(); }
});

test('metadata can be saved during an accepted implementation while export stays locked', async t => {
  const fixture = installStorFixture();
  try {
    installActiveChange(fixture);
    fixture.json('pipeline/changes/change1', 'implementation', { status: 'accepted' });
    const card = buildCatalogCard({
      ...catalogCardInputFromL4(fixture.sources.map(item => ({ relativePath: item.path, content: item.source }))),
      card: { title: 'New title during implementation', category: 'operations' },
    }).card;
    const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('unexpected /exec'); });
    await saveCatalogCard(project, moduleName, card);
    assert.equal((await loadCatalogCard(project, moduleName)).draft.title, card.title);
    await assert.rejects(catalogExport(project, moduleName), { code: 'CATALOG_GENERATION_CHANGE_OPEN' });
    assert.equal(fetch.mock.callCount(), 0);
  } finally { fixture.restore(); }
});

test('a journey file outside the index is refused and does not seal', async () => {
  const fixture = installStorFixture();
  try {
    const active = installActiveChange(fixture);
    copyReleaseToTobe(fixture);
    fixture.add(tobeArtifactFileInfo(project, moduleName, 'journeys/newJourney.defs.ts', 'tobe'), 'export const newJourney = {};');
    await assert.rejects(sealL4Revision(project, moduleName, active.activeRevisionId), /new-release\.candidate_index_mismatch:journeys\/newJourney\.defs\.ts/);
    assert.deepEqual(await readActiveL4Change(project, moduleName), active);
  } finally { fixture.restore(); }
});

test('p4_81 s2 seals a new journey as added when the index names it', async () => {
  const fixture = installStorFixture();
  try {
    const active = installActiveChange(fixture);
    copyReleaseToTobe(fixture);
    const index = { schemaVersion: 'fixture', journeys: [{ journeyId: 'newJourney', actorRef: 'actor', title: 'Nova' }] };
    const journey = { schemaVersion: 'fixture', journeyId: 'newJourney' };
    fixture.add(tobeArtifactFileInfo(project, moduleName, 'journeys/index.defs.ts', 'tobe'), `export const fixture = ${JSON.stringify(index)} as const;\n`);
    fixture.add(tobeArtifactFileInfo(project, moduleName, 'journeys/newJourney.defs.ts', 'tobe'), `export const fixture = ${JSON.stringify(journey)} as const;\n`);
    const sealed = await sealL4Revision(project, moduleName, active.activeRevisionId);
    assert.equal(sealed.fileStates?.['journeys/newJourney.defs.ts'], 'added');
    assert.equal(sealed.fileStates?.['journeys/index.defs.ts'], 'changed');
    assert.ok(sealed.changedPaths.includes('journeys/newJourney.defs.ts'));
    assert.equal(sealed.files['journeys/newJourney.defs.ts'], hash(`export const fixture = ${JSON.stringify(journey)} as const;\n`));
    assert.deepEqual(await readL4Revision(project, moduleName, active.changeId, sealed.revisionId), sealed);
  } finally { fixture.restore(); }
});

test('p4_81 s2 seals a removed journey and refuses a path outside the contract', async () => {
  const fixture = installStorFixture();
  try {
    const active = installActiveChange(fixture);
    const journey = { schemaVersion: 'fixture', journeyId: 'oldJourney' };
    const journeySource = `export const fixture = ${JSON.stringify(journey)} as const;\n`;
    const index = { schemaVersion: 'fixture', journeys: [{ journeyId: 'oldJourney', actorRef: 'actor', title: 'Antiga' }] };
    const indexSource = `export const fixture = ${JSON.stringify(index)} as const;\n`;
    fixture.add(originalL4FileInfo(project, moduleName, 'base1', 'journeys/oldJourney.defs.ts'), journeySource);
    fixture.add(originalL4FileInfo(project, moduleName, 'base1', 'journeys/index.defs.ts'), indexSource);
    const manifestKey = `${project}:4:${moduleName}/pipeline/releases/base1:manifest.json`;
    const previous = JSON.parse(fixture.contents.get(manifestKey) || '{}');
    previous.files['journeys/index.defs.ts'] = hash(indexSource);
    previous.files['journeys/oldJourney.defs.ts'] = hash(journeySource);
    previous.schemas['journeys/oldJourney.defs.ts'] = 'fixture';
    fixture.add({ project, level: 4, folder: `${moduleName}/pipeline/releases/base1`, shortName: 'manifest', extension: '.json' }, JSON.stringify(previous));
    copyReleaseToTobe(fixture);
    const empty = { schemaVersion: 'fixture', journeys: [] };
    fixture.add(tobeArtifactFileInfo(project, moduleName, 'journeys/index.defs.ts', 'tobe'), `export const fixture = ${JSON.stringify(empty)} as const;\n`);
    const sealed = await sealL4Revision(project, moduleName, active.activeRevisionId);
    assert.equal(sealed.fileStates?.['journeys/oldJourney.defs.ts'], 'removed');
    assert.equal(sealed.files['journeys/oldJourney.defs.ts'], undefined);
    fixture.add({ project, level: 4, folder: `${moduleName}/tobe/plan`, shortName: 'notes', extension: '.defs.ts' }, 'export const fixture = {} as const;\n');
    await assert.rejects(sealL4Revision(project, moduleName, sealed.revisionId), /new-release\.candidate_path_refused:notes\.defs\.ts/);
  } finally { fixture.restore(); }
});

test('p4_81 s3 seals an existing journey id as changed', async () => {
  const fixture = installStorFixture();
  try {
    const active = installActiveChange(fixture);
    const journey = { schemaVersion: 'fixture', journeyId: 'oldJourney' };
    const journeySource = `export const fixture = ${JSON.stringify(journey)} as const;\n`;
    const index = { schemaVersion: 'fixture', journeys: [{ journeyId: 'oldJourney', actorRef: 'actor', title: 'Antiga' }] };
    const indexSource = `export const fixture = ${JSON.stringify(index)} as const;\n`;
    fixture.add(originalL4FileInfo(project, moduleName, 'base1', 'journeys/oldJourney.defs.ts'), journeySource);
    fixture.add(originalL4FileInfo(project, moduleName, 'base1', 'journeys/index.defs.ts'), indexSource);
    const manifestKey = `${project}:4:${moduleName}/pipeline/releases/base1:manifest.json`;
    const previous = JSON.parse(fixture.contents.get(manifestKey) || '{}');
    previous.files['journeys/index.defs.ts'] = hash(indexSource);
    previous.files['journeys/oldJourney.defs.ts'] = hash(journeySource);
    previous.schemas['journeys/oldJourney.defs.ts'] = 'fixture';
    fixture.add({ project, level: 4, folder: `${moduleName}/pipeline/releases/base1`, shortName: 'manifest', extension: '.json' }, JSON.stringify(previous));
    copyReleaseToTobe(fixture);
    const edited = { ...journey, title: 'Alterada' };
    fixture.add(tobeArtifactFileInfo(project, moduleName, 'journeys/index.defs.ts', 'tobe'), indexSource);
    fixture.add(tobeArtifactFileInfo(project, moduleName, 'journeys/oldJourney.defs.ts', 'tobe'), `export const fixture = ${JSON.stringify(edited)} as const;\n`);
    const sealed = await sealL4Revision(project, moduleName, active.activeRevisionId);
    assert.equal(sealed.fileStates?.['journeys/oldJourney.defs.ts'], 'changed');
    assert.ok(sealed.changedPaths.includes('journeys/oldJourney.defs.ts'));
  } finally { fixture.restore(); }
});

test('p4_81 s2 refuses an index whose journey id does not match the file', async () => {
  const fixture = installStorFixture();
  try {
    const active = installActiveChange(fixture);
    copyReleaseToTobe(fixture);
    const index = { schemaVersion: 'fixture', journeys: [{ journeyId: 'newJourney', actorRef: 'actor', title: 'Nova' }] };
    fixture.add(tobeArtifactFileInfo(project, moduleName, 'journeys/index.defs.ts', 'tobe'), `export const fixture = ${JSON.stringify(index)} as const;\n`);
    fixture.add(tobeArtifactFileInfo(project, moduleName, 'journeys/newJourney.defs.ts', 'tobe'), 'export const fixture = { "schemaVersion": "fixture", "journeyId": "other" } as const;\n');
    await assert.rejects(sealL4Revision(project, moduleName, active.activeRevisionId), /new-release\.candidate_index_mismatch:journeys\/newJourney\.defs\.ts/);
  } finally { fixture.restore(); }
});

test('mr_25 s1 adopts output hashes and active sealed revision, then repeats without writes', async () => {
  const fixture = installStorFixture();
  try {
    const change = installActiveChange(fixture);
    fixture.json('tobe/plan', 'tobe', { explicitEdits: 'preserved' });
    const before = new Map(fixture.contents);
    const output = await writeL4OutputRevision(project, moduleName, inputFor(fixture.sources));
    const input = { inputRevisionId: 'rev1', outputRevisionId: 'rev2' };
    const adopted = await adoptL4ReviewResult(project, moduleName, input);
    assert.deepEqual(adopted, { ...change, activeRevisionId: 'rev2', resultRevisionId: 'rev2', updatedAt: adopted.updatedAt });
    assert.deepEqual(await readActiveL4Change(project, moduleName), adopted);
    const mirrorHashes = Object.fromEntries(fixture.sources.map(({ path }) => {
      const source = fixture.contents.get(`${project}:4:${moduleName}/tobe/plan${path.includes('/') ? '/' + path.slice(0, path.lastIndexOf('/')) : ''}:${path.slice(path.lastIndexOf('/') + 1)}`);
      assert.ok(source);
      return [path, hash(source)];
    }));
    assert.deepEqual(mirrorHashes, output.files);
    assert.deepEqual((await readActiveSealedL4Candidate(project, moduleName))?.manifest, output);
    assert.equal(fixture.contents.get(`${project}:4:${moduleName}/tobe/plan:tobe.json`), before.get(`${project}:4:${moduleName}/tobe/plan:tobe.json`));
    const writes = fixture.writes();
    const contents = new Map(fixture.contents);
    assert.deepEqual(await adoptL4ReviewResult(project, moduleName, input), adopted);
    assert.equal(fixture.writes(), writes);
    assert.deepEqual(fixture.contents, contents);
  } finally { fixture.restore(); }
});

test('mr_25 s1 rejects a stale input without changing storage', async () => {
  const fixture = installStorFixture();
  try {
    installActiveChange(fixture, 'rev3');
    await writeL4OutputRevision(project, moduleName, inputFor(fixture.sources));
    const contents = new Map(fixture.contents);
    const writes = fixture.writes();
    await assert.rejects(adoptL4ReviewResult(project, moduleName, { inputRevisionId: 'rev1', outputRevisionId: 'rev2' }), /l4.result_stale/);
    assert.equal(fixture.writes(), writes);
    assert.deepEqual(fixture.contents, contents);
  } finally { fixture.restore(); }
});

test('mr_25 s1 rejects an unreadable output without changing storage', async () => {
  const fixture = installStorFixture();
  try {
    installActiveChange(fixture);
    const contents = new Map(fixture.contents);
    const writes = fixture.writes();
    await assert.rejects(adoptL4ReviewResult(project, moduleName, { inputRevisionId: 'rev1', outputRevisionId: 'rev2' }), /l4.result_unreadable/);
    assert.equal(fixture.writes(), writes);
    assert.deepEqual(fixture.contents, contents);
  } finally { fixture.restore(); }
});

test('mr_23 s1 persists the complete valid release with text hashes', async () => {
  const fixture = installStorFixture();
  try {
    const input = inputFor(fixture.sources);
    const result = await writeL4OutputRevision(project, moduleName, input);
    assert.deepEqual(await readL4Revision(project, moduleName, input.changeId, input.revisionId), result);
    assert.deepEqual(result.files, Object.fromEntries(fixture.sources.map(item => [item.path, hash(item.source)])));
    assert.equal(Object.keys(result.files).length, 7);
    assert.equal(result.requestHash, input.requestHash);
    assert.deepEqual(result.changedPaths, input.changedPaths);
  } finally { fixture.restore(); }
});

test('mr_23 s1 repeating identical sources returns the same manifest without writes', async () => {
  const fixture = installStorFixture();
  try {
    const input = inputFor(fixture.sources);
    const result = await writeL4OutputRevision(project, moduleName, input);
    const writes = fixture.writes();
    assert.deepEqual(await writeL4OutputRevision(project, moduleName, input), result);
    assert.equal(fixture.writes(), writes);
  } finally { fixture.restore(); }
});

test('mr_23 s1 conflicting source preserves the immutable revision', async () => {
  const fixture = installStorFixture();
  try {
    const input = inputFor(fixture.sources);
    const result = await writeL4OutputRevision(project, moduleName, input);
    const writes = fixture.writes();
    const sources = input.sources.map((item, index) => ({ ...item, source: item.source + (index === 0 ? '// conflict' : '') }));
    await assert.rejects(writeL4OutputRevision(project, moduleName, { ...input, sources }), /l4.output_revision_conflict/);
    assert.equal(fixture.writes(), writes);
    assert.deepEqual(await readL4Revision(project, moduleName, input.changeId, input.revisionId), result);
  } finally { fixture.restore(); }
});

test('mr_23 s1 rejects missing or duplicate release paths without writes', async () => {
  const fixture = installStorFixture();
  try {
    const input = inputFor(fixture.sources);
    for (const sources of [input.sources.slice(1), [...input.sources.slice(1), input.sources[1]]]) {
      await assert.rejects(writeL4OutputRevision(project, moduleName, { ...input, sources }), /l4.output_revision_paths/);
    }
    assert.equal(fixture.writes(), 0);
  } finally { fixture.restore(); }
});

test('p4_81 output revision records an added journey against the immutable release', async () => {
  const fixture = installStorFixture();
  try {
    const index = { schemaVersion: 'fixture', journeys: [{ journeyId: 'newJourney', actorRef: 'actor', title: 'Nova' }] };
    const sources = fixture.sources.map(item => item.path === 'journeys/index.defs.ts'
      ? { ...item, source: `export const fixture = ${JSON.stringify(index)} as const;\n` } : item);
    sources.push({ path: 'journeys/newJourney.defs.ts', source: 'export const fixture = { "schemaVersion": "fixture", "journeyId": "newJourney" } as const;\n' });
    const input = inputFor(sources);
    const output = await writeL4OutputRevision(project, moduleName, input);
    assert.equal(output.fileStates?.['journeys/newJourney.defs.ts'], 'added');
    assert.equal(output.fileStates?.['journeys/index.defs.ts'], 'changed');
    assert.ok(output.changedPaths.includes('journeys/newJourney.defs.ts'));
    assert.deepEqual(await readL4Revision(project, moduleName, input.changeId, input.revisionId), output);
  } finally { fixture.restore(); }
});

test('p4_81 output revision records a removed journey against the immutable release', async () => {
  const fixture = installStorFixture();
  try {
    const path = 'journeys/oldJourney.defs.ts';
    const source = 'export const fixture = { "schemaVersion": "fixture", "journeyId": "oldJourney" } as const;\n';
    const index = { schemaVersion: 'fixture', journeys: [{ journeyId: 'oldJourney', actorRef: 'actor', title: 'Antiga' }] };
    const indexSource = `export const fixture = ${JSON.stringify(index)} as const;\n`;
    fixture.add(originalL4FileInfo(project, moduleName, 'base1', path), source);
    fixture.add(originalL4FileInfo(project, moduleName, 'base1', 'journeys/index.defs.ts'), indexSource);
    const manifestInfo = { project, level: 4, folder: `${moduleName}/pipeline/releases/base1`, shortName: 'manifest', extension: '.json' };
    const manifestKey = `${project}:4:${moduleName}/pipeline/releases/base1:manifest.json`;
    const manifest = JSON.parse(fixture.contents.get(manifestKey) || '{}');
    manifest.files[path] = hash(source);
    manifest.files['journeys/index.defs.ts'] = hash(indexSource);
    manifest.schemas[path] = 'fixture';
    fixture.add(manifestInfo, JSON.stringify(manifest));
    const input = inputFor(fixture.sources);
    const output = await writeL4OutputRevision(project, moduleName, input);
    assert.equal(output.fileStates?.[path], 'removed');
    assert.equal(output.files[path], undefined);
    assert.deepEqual(await readL4Revision(project, moduleName, input.changeId, input.revisionId), output);
  } finally { fixture.restore(); }
});

test('s4c-r1a repairs an improve pointer after change.json fails and replays without a second manifest', async () => {
  const fixture = installStorFixture();
  try {
    const active = installActiveChange(fixture);
    copyReleaseToTobe(fixture);
    fixture.json('pipeline/changes/change1/requests', 'request-1', { request: 'pedido\n' });
    const r0 = await sealL4Revision(project, moduleName, active.activeRevisionId);
    assert.equal(r0.requestRevision, active.requestRevision);
    assert.equal(r0.improvePrompt, undefined);
    const requestKey = `${project}:4:${moduleName}/pipeline/changes/${active.changeId}/requests:request-${active.requestRevision}.json`;
    const requestBytes = fixture.contents.get(requestKey);
    const changeKey = `${project}:4:${moduleName}/pipeline/changes/${active.changeId}:change.json`;
    const preservedChange = fixture.contents.get(changeKey);
    const source = { requestRevisionId: r0.revisionId, attemptId: 'attempt-1', taskId: '20261210200000.1001' };
    const manifests = () => [...fixture.contents.keys()].filter(key => key.includes('/revisions/') && key.endsWith(':manifest.json'));
    assert.equal(manifests().length, 1);

    const stor = (globalThis as any).mls.stor;
    const originalSet = stor.localStor.setContent;
    let failChange = true;
    stor.localStor.setContent = async (file: Ns5FileInfo, value: { content: string }) => {
      if (failChange && String(stor.getKeyToFile(file)).endsWith(':change.json')) throw new Error('change write failed');
      return originalSet(file, value);
    };
    await assert.rejects(sealL4ImprovePromptRevision(project, moduleName, async () => ({
      expectedChangeId: active.changeId, expectedRevisionId: r0.revisionId, source,
    })), /change write failed/);
    assert.equal(fixture.contents.get(changeKey), preservedChange);
    const written = manifests();
    assert.equal(written.length, 2);
    const recoveredKey = written.find(key => !key.endsWith(`/${r0.revisionId}:manifest.json`))!;
    const recovered = JSON.parse(fixture.contents.get(recoveredKey)!);
    assert.deepEqual(recovered.improvePrompt, source);
    assert.equal(recovered.requestRevision, r0.requestRevision);
    assert.equal(fixture.contents.get(requestKey), requestBytes);

    failChange = false;
    const repaired = await sealL4ImprovePromptRevision(project, moduleName, async () => ({
      expectedChangeId: active.changeId, expectedRevisionId: r0.revisionId, source, existingRevisionId: recovered.revisionId,
    }));
    assert.equal(manifests().length, 2);
    assert.equal(repaired.revisionId, recovered.revisionId);
    assert.deepEqual(repaired.improvePrompt, source);
    assert.equal(repaired.requestRevision, r0.requestRevision);
    assert.equal((await readActiveL4Change(project, moduleName))?.activeRevisionId, recovered.revisionId);
    assert.equal(fixture.contents.get(requestKey), requestBytes);

    const writes = fixture.writes();
    const contents = new Map(fixture.contents);
    const replay = await sealL4ImprovePromptRevision(project, moduleName, async () => ({
      expectedChangeId: active.changeId, expectedRevisionId: r0.revisionId, source, existingRevisionId: recovered.revisionId,
    }));
    assert.deepEqual(replay, repaired);
    assert.equal(fixture.writes(), writes);
    assert.deepEqual(fixture.contents, contents);

    const manual = await sealL4Revision(project, moduleName, recovered.revisionId, 'pedido seguinte');
    assert.equal(manual.requestRevision, r0.requestRevision + 1);
    assert.equal(manual.improvePrompt, undefined);
    const nextRequest = fixture.contents.get(`${project}:4:${moduleName}/pipeline/changes/${active.changeId}/requests:request-${manual.requestRevision}.json`);
    assert.equal(JSON.parse(nextRequest || '{}').request, 'pedido seguinte');

    const writesAfterManual = fixture.writes();
    const historical = await sealL4ImprovePromptRevision(project, moduleName, async () => ({
      expectedChangeId: active.changeId, expectedRevisionId: r0.revisionId, source, existingRevisionId: recovered.revisionId,
    }));
    assert.deepEqual(historical, repaired);
    assert.equal(fixture.writes(), writesAfterManual);
    assert.equal((await readActiveL4Change(project, moduleName))?.activeRevisionId, manual.revisionId);

    const legacy = await readL4Revision(project, moduleName, active.changeId, r0.revisionId);
    assert.equal(legacy?.improvePrompt, undefined);
    assert.equal(legacy?.revisionId, r0.revisionId);
    const legacyRaw = fixture.contents.get(`${project}:4:${moduleName}/pipeline/changes/${active.changeId}/revisions/${r0.revisionId}:manifest.json`)!;
    const malformed = JSON.parse(legacyRaw);
    malformed.improvePrompt = { requestRevisionId: 'x', attemptId: 'a', taskId: ' ' };
    fixture.contents.set(`${project}:4:${moduleName}/pipeline/changes/${active.changeId}/revisions/${r0.revisionId}:manifest.json`, JSON.stringify(malformed));
    assert.equal(await readL4Revision(project, moduleName, active.changeId, r0.revisionId), null);
    fixture.contents.set(`${project}:4:${moduleName}/pipeline/changes/${active.changeId}/revisions/${r0.revisionId}:manifest.json`, legacyRaw);
    assert.equal((await readL4Revision(project, moduleName, active.changeId, r0.revisionId))?.revisionId, r0.revisionId);
  } finally { fixture.restore(); }
});
