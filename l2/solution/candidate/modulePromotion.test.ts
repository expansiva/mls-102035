import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { installMlsStub } from '../../../../test/mlsStub.js';
import { L4_REVISION_SCHEMA, originalL4FileInfo, promoteL4Revision, readActiveL4Change, sealL4Revision, writeL4OutputRevision } from './moduleRevision.js';
import { tobeArtifactFileInfo } from './tobePaths.js';
import { diffModuleLayers, restoreModuleFromSeals, sealModuleLayers } from './moduleLayers.js';
import type { Ns5FileInfo } from '../fs.js';
import type { Ns5TobeArtifactPath } from './tobePaths.js';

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
  installMlsStub({ actualProject: project });
  Object.assign((globalThis as any).mls, {
    stor: { files, getKeyToFile: keyOf, addOrUpdateFile: async (info: Ns5FileInfo) => add(info),
      localStor: { setContent: async (file: Ns5FileInfo, value: { content: string }) => {
        writes++; contents.set(keyOf(file), value.content);
      } },
    },
    editor: { models: {}, getKeyModel: () => '' },
    common: { crc: { crc32: () => 0 } },
  });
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
  return { add, sources, json, contents, writes: () => writes, restore: () => { (globalThis as any).mls = previous; } };
}

const inputFor = (sources: Array<{ path: string; source: string }>) => ({
  changeId: 'change1', revisionId: 'rev2', baseId: 'base1', requestRevision: 1,
  requestHash: hash('pedido'), changedPaths: ['module.defs.ts'], sources,
});

test('mr_14 s4: seal, promote, regenerate and restore exact hashes with real deletion', async () => {
  const fixture = installStorFixture();
  try {
    await ready(fixture);
    const l2 = { project, level: 2, folder: 'fixture/web/shared', shortName: 'model', extension: '.defs.ts' };
    const l1 = { project, level: 1, folder: 'fixture/domain', shortName: 'model', extension: '.defs.ts' };
    fixture.add(l2, 'export const model = "original L2";');
    fixture.add(l1, 'export const model = "original L1";');
    const seal = await sealModuleLayers(project, moduleName, 'base1');
    const release = [...fixture.contents].filter(([key]) => key.includes('/pipeline/releases/'));
    await promoteL4Revision(project, moduleName, 'change1', 'rev2');
    fixture.add(l2, 'export const model = "regenerated L2";');
    fixture.add(l1).status = 'deleted';
    const added = fixture.add({ ...l1, shortName: 'added' }, 'export const added = true;');
    const materialization = fixture.add({ ...l1, folder: 'fixture/materialization', shortName: 'keep' }, 'keep materialization');
    const ordinary = fixture.add({ ...l1, shortName: 'keep', extension: '.ts' }, 'keep implementation');
    assert.deepEqual((await diffModuleLayers(project, moduleName, 'base1')).map(file => file.status).sort(), ['added', 'changed', 'removed']);
    await restoreModuleFromSeals(project, moduleName, 'base1');
    assert.deepEqual(await diffModuleLayers(project, moduleName, 'base1'), []);
    for (const file of seal.files) {
      const slash = file.path.lastIndexOf('/');
      assert.equal(hash(fixture.contents.get(`${project}:${file.level}:fixture/${file.path.slice(0, slash)}:${file.path.slice(slash + 1)}`)!), file.sha256);
    }
    for (const [key, content] of release.filter(([key]) => key.includes('/base1/l4'))) {
      assert.equal(hash(fixture.contents.get(key.replace('/pipeline/releases/base1/l4', ''))!), hash(content));
    }
    assert.equal(added.status, 'deleted');
    assert.equal(materialization.status, 'unchanged');
    assert.equal(ordinary.status, 'unchanged');
    assert.deepEqual([...fixture.contents].filter(([key]) => key.includes('/pipeline/releases/') && !key.endsWith(':plan.json')), release);
  } finally { fixture.restore(); }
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


async function ready(fixture: ReturnType<typeof installStorFixture>) {
  installActiveChange(fixture, 'rev2');
  await writeL4OutputRevision(project, moduleName, inputFor(fixture.sources));
  fixture.add({ project, level: 4, folder: 'fixture/pipeline/changes/change1/revisions/rev2/l4/pool/nested',
    shortName: 'receipt', extension: '.json' }, '{"text":"ação"}\n');
}

for (const level of [2, 4]) {
  test(`mr_14 s4: rejects corrupted restored L${level} bytes`, async () => {
    const fixture = installStorFixture();
    try {
      await ready(fixture);
      fixture.add({ project, level: 2, folder: 'fixture/web/shared', shortName: 'model', extension: '.defs.ts' }, 'original');
      await sealModuleLayers(project, moduleName, 'base1');
      await promoteL4Revision(project, moduleName, 'change1', 'rev2');
      const stor = (globalThis as any).mls.stor;
      const write = stor.localStor.setContent;
      stor.localStor.setContent = async (file: Ns5FileInfo, value: { content: string }) => {
        await write(file, file.level === level ? { content: value.content + ' ' } : value);
      };
      await assert.rejects(restoreModuleFromSeals(project, moduleName, 'base1'),
        level === 2 ? /module-restoration.layers_mismatch/ : /module-restoration.l4_mismatch/);
    } finally { fixture.restore(); }
  });
}

test('mr_14 s3: promotes exact defs and pool bytes without touching the release', async () => {
  const fixture = installStorFixture();
  try {
    await ready(fixture);
    await sealModuleLayers(project, moduleName, 'base1');
    const release = [...fixture.contents].filter(([key]) => key.includes('/pipeline/releases/'));
    await promoteL4Revision(project, moduleName, 'change1', 'rev2');
    for (const { path, source } of fixture.sources) {
      const slash = path.lastIndexOf('/');
      assert.equal(hash(fixture.contents.get(`${project}:4:fixture${slash < 0 ? '' : '/' + path.slice(0, slash)}:${path.slice(slash + 1)}`)!), hash(source));
    }
    assert.equal(fixture.contents.get(`${project}:4:fixture/pool/nested:receipt.json`), '{"text":"ação"}\n');
    assert.deepEqual([...fixture.contents].filter(([key]) => key.includes('/pipeline/releases/') && !key.endsWith(':plan.json')), release);
    const change = await readActiveL4Change(project, moduleName);
    assert.equal(change?.promotedRevisionId, 'rev2');
    assert.ok(change?.promotedAt);
  } finally { fixture.restore(); }
});

test('mr_14 s3: refuses promotion without the layers seal before writing', async () => {
  const fixture = installStorFixture();
  try {
    await ready(fixture);
    const before = new Map(fixture.contents);
    await assert.rejects(promoteL4Revision(project, moduleName, 'change1', 'rev2'), /module-promotion.layers_unsealed/);
    assert.deepEqual(fixture.contents, before);
  } finally { fixture.restore(); }
});

test('mr_14 s3: refuses a revision changed by one byte before writing', async () => {
  const fixture = installStorFixture();
  try {
    await ready(fixture);
    await sealModuleLayers(project, moduleName, 'base1');
    const key = `${project}:4:fixture/pipeline/changes/change1/revisions/rev2/l4:rules.defs.ts`;
    fixture.contents.set(key, fixture.contents.get(key)! + ' ');
    const before = new Map(fixture.contents);
    await assert.rejects(promoteL4Revision(project, moduleName, 'change1', 'rev2'), /module-promotion.revision_mismatch/);
    assert.deepEqual(fixture.contents, before);
  } finally { fixture.restore(); }
});

test('mr_14 s3: refuses a revision that is no longer active', async () => {
  const fixture = installStorFixture();
  try {
    await ready(fixture);
    await sealModuleLayers(project, moduleName, 'base1');
    installActiveChange(fixture, 'rev3');
    const before = new Map(fixture.contents);
    await assert.rejects(promoteL4Revision(project, moduleName, 'change1', 'rev2'), /module-promotion.revision_mismatch/);
    assert.deepEqual(fixture.contents, before);
  } finally { fixture.restore(); }
});

test('p4_81 s4: promote writes the new journey and deletes the removed one', async () => {
  const fixture = installStorFixture();
  try {
    const active = installActiveChange(fixture);
    const oldJourney = { schemaVersion: 'fixture', journeyId: 'oldJourney' };
    const oldSource = `export const fixture = ${JSON.stringify(oldJourney)} as const;\n`;
    const oldIndex = { schemaVersion: 'fixture', journeys: [{ journeyId: 'oldJourney', actorRef: 'actor', title: 'Antiga' }] };
    const oldIndexSource = `export const fixture = ${JSON.stringify(oldIndex)} as const;\n`;
    fixture.add(originalL4FileInfo(project, moduleName, 'base1', 'journeys/oldJourney.defs.ts'), oldSource);
    fixture.add(originalL4FileInfo(project, moduleName, 'base1', 'journeys/index.defs.ts'), oldIndexSource);
    const asisOld = { project, level: 4, folder: `${moduleName}/journeys`, shortName: 'oldJourney', extension: '.defs.ts' };
    fixture.add(asisOld, oldSource);
    const manifestKey = `${project}:4:${moduleName}/pipeline/releases/base1:manifest.json`;
    const previous = JSON.parse(fixture.contents.get(manifestKey) || '{}');
    previous.files['journeys/index.defs.ts'] = hash(oldIndexSource);
    previous.files['journeys/oldJourney.defs.ts'] = hash(oldSource);
    previous.schemas['journeys/oldJourney.defs.ts'] = 'fixture';
    fixture.add({ project, level: 4, folder: `${moduleName}/pipeline/releases/base1`, shortName: 'manifest', extension: '.json' }, JSON.stringify(previous));
    for (const item of fixture.sources) fixture.add(tobeArtifactFileInfo(project, moduleName, item.path, 'tobe'), item.source);
    const nextIndex = { schemaVersion: 'fixture', journeys: [{ journeyId: 'newJourney', actorRef: 'actor', title: 'Nova' }] };
    const nextJourney = { schemaVersion: 'fixture', journeyId: 'newJourney' };
    const nextJourneySource = `export const fixture = ${JSON.stringify(nextJourney)} as const;\n`;
    fixture.add(tobeArtifactFileInfo(project, moduleName, 'journeys/index.defs.ts', 'tobe'), `export const fixture = ${JSON.stringify(nextIndex)} as const;\n`);
    fixture.add(tobeArtifactFileInfo(project, moduleName, 'journeys/newJourney.defs.ts', 'tobe'), nextJourneySource);
    const sealed = await sealL4Revision(project, moduleName, active.activeRevisionId);
    await sealModuleLayers(project, moduleName, 'base1');
    (globalThis as any).mls.stor.localStor.deleteFile = async (file: Ns5FileInfo) => {
      const key = `${file.project}:${file.level}:${file.folder || ''}:${file.shortName}${file.extension}`;
      fixture.contents.delete(key);
      delete (globalThis as any).mls.stor.files[key];
    };
    await promoteL4Revision(project, moduleName, 'change1', sealed.revisionId);
    assert.equal(fixture.contents.get(`${project}:4:${moduleName}/journeys:newJourney.defs.ts`), nextJourneySource);
    assert.equal(fixture.contents.has(`${project}:4:${moduleName}/journeys:oldJourney.defs.ts`), false);
    assert.equal((await readActiveL4Change(project, moduleName))?.promotedRevisionId, sealed.revisionId);
  } finally { fixture.restore(); }
});

test('mr_14 s3: stops on destination corruption without recording promotion', async () => {
  const fixture = installStorFixture();
  try {
    await ready(fixture);
    await sealModuleLayers(project, moduleName, 'base1');
    const stor = (globalThis as any).mls.stor;
    const write = stor.localStor.setContent;
    stor.localStor.setContent = async (file: Ns5FileInfo, value: { content: string }) => {
      await write(file, file.folder === moduleName ? { content: value.content + ' ' } : value);
    };
    await assert.rejects(promoteL4Revision(project, moduleName, 'change1', 'rev2'), /module-promotion.revision_mismatch/);
    assert.equal((await readActiveL4Change(project, moduleName))?.promotedRevisionId, undefined);
    assert.equal(fixture.contents.has(`${project}:4:fixture/pool/nested:receipt.json`), false);
  } finally { fixture.restore(); }
});

const SELLER = 'sellerMod';
const ARRIVAL = 'arrival';
const KEPT = 'Item.kept';
const FILLED = 'Item.filled';
const OPEN = 'Item.open';
const OFFER = 'Record.name';
const fitKey = `${project}:4:${moduleName}/pipeline:integrationFit.json`;

function defs(value: unknown) {
  return `export const fixture = ${JSON.stringify(value)} as const;\n`;
}

function arrivalEntity(owner: string, entityId: string, fieldIds: readonly string[]) {
  const fields: Record<string, { type: 'string'; required: true }> = {};
  for (const id of fieldIds) fields[id] = { type: 'string', required: true };
  return {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1',
    moduleName: owner,
    entityId,
    kind: 'entity',
    class: 'event',
    title: entityId,
    description: '',
    displayField: fieldIds[0],
    record: { fields },
    relationships: {},
    capabilities: {},
    rules: [],
    storage: { target: 'moduleDatabase', table: entityId },
  };
}

function armArrival(fixture: ReturnType<typeof installStorFixture>, maps: Array<{ field: string; from: string }>) {
  const set = (path: Ns5TobeArtifactPath, value: unknown) => {
    const source = defs(value);
    const found = fixture.sources.find(item => item.path === path);
    if (found) found.source = source;
    else fixture.sources.push({ path, source });
  };
  set('integration.defs.ts', {
    schemaVersion: '2026-11-20-ns5-integration-v5',
    moduleName,
    inbound: [{
      id: ARRIVAL,
      kind: 'event',
      from: SELLER,
      event: 'published',
      description: '',
      entityRefs: [],
      entityEffects: [{ entityId: 'Item', effects: ['create'] }],
      maps,
    }],
    outbound: [],
  });
  set('ontology/index.defs.ts', { schemaVersion: 'fixture', entities: ['Item'] });
  set('ontology/Item.defs.ts', arrivalEntity(moduleName, 'Item', ['kept', 'filled', 'open']));
}

function installSeller(fixture: ReturnType<typeof installStorFixture>) {
  const put = (folder: string, shortName: string, value: unknown) => fixture.add(
    { project, level: 4, folder, shortName, extension: '.defs.ts' },
    defs(value),
  );
  put(SELLER, 'integration', {
    schemaVersion: '2026-11-20-ns5-integration-v5',
    moduleName: SELLER,
    inbound: [],
    outbound: [{ id: 'out', kind: 'event', event: 'published', on: 'Record.create', description: '', entityRefs: ['Record'] }],
  });
  put(`${SELLER}/ontology`, 'index', { schemaVersion: 'fixture', entities: ['Record'] });
  put(`${SELLER}/ontology`, 'Record', arrivalEntity(SELLER, 'Record', ['name']));
  put('organization', 'registry', {
    schemaVersion: 'fixture',
    modules: [
      { moduleName, roles: [], entities: [], events: [] },
      { moduleName: SELLER, roles: [], entities: [], events: [] },
    ],
  });
}

const SAME_MAPS = [
  { field: KEPT, from: OFFER },
  { field: FILLED, from: '' },
];

test('l4_p4_340: promotion rewrites the canonical fit from the promoted arrival', async () => {
  const fixture = installStorFixture();
  try {
    armArrival(fixture, SAME_MAPS);
    await ready(fixture);
    await sealModuleLayers(project, moduleName, 'base1');
    installSeller(fixture);
    const promoted = await promoteL4Revision(project, moduleName, 'change1', 'rev2');
    assert.equal(promoted.promotedRevisionId, 'rev2');
    const report = JSON.parse(fixture.contents.get(fitKey)!);
    assert.equal(report.moduleName, moduleName);
    assert.equal(report.asConsumer.length, 1);
    assert.equal(report.asConsumer[0].key, `${SELLER}.published`);
    assert.equal(report.asConsumer[0].state, 'open');
    assert.deepEqual(
      report.asConsumer[0].needs.map((need: { field: string; status: string }) => `${need.field}:${need.status}`).sort(),
      [`${FILLED}:noSource`, `${KEPT}:ok`, `${OPEN}:notMapped`],
    );
  } finally { fixture.restore(); }
});

test('l4_p4_340: a declined row with the same pending needs stays declined', async () => {
  const fixture = installStorFixture();
  try {
    armArrival(fixture, SAME_MAPS);
    await ready(fixture);
    await sealModuleLayers(project, moduleName, 'base1');
    installSeller(fixture);
    fixture.json('pipeline', 'integrationFit', {
      schemaVersion: '2026-12-05-integration-fit-v1',
      moduleName,
      asConsumer: [{
        key: `${SELLER}.published`,
        state: 'declined',
        needs: [
          { field: KEPT, status: 'ok' },
          { field: FILLED, status: 'noSource' },
          { field: OPEN, status: 'notMapped' },
        ],
      }],
    });
    await promoteL4Revision(project, moduleName, 'change1', 'rev2');
    const report = JSON.parse(fixture.contents.get(fitKey)!);
    assert.equal(report.asConsumer[0].state, 'declined');
  } finally { fixture.restore(); }
});

test('l4_p4_340: a declined row returns to open when the pending needs change', async () => {
  const fixture = installStorFixture();
  try {
    armArrival(fixture, SAME_MAPS);
    await ready(fixture);
    await sealModuleLayers(project, moduleName, 'base1');
    installSeller(fixture);
    fixture.json('pipeline', 'integrationFit', {
      schemaVersion: '2026-12-05-integration-fit-v1',
      moduleName,
      asConsumer: [{
        key: `${SELLER}.published`,
        state: 'declined',
        needs: [{ field: OPEN, status: 'notMapped' }],
      }],
    });
    await promoteL4Revision(project, moduleName, 'change1', 'rev2');
    const report = JSON.parse(fixture.contents.get(fitKey)!);
    assert.equal(report.asConsumer[0].state, 'open');
  } finally { fixture.restore(); }
});

test('l4_p4_340: a module with no sibling relation and no previous file writes nothing', async () => {
  const fixture = installStorFixture();
  try {
    await ready(fixture);
    await sealModuleLayers(project, moduleName, 'base1');
    await promoteL4Revision(project, moduleName, 'change1', 'rev2');
    assert.equal(fixture.contents.has(fitKey), false);
  } finally { fixture.restore(); }
});

test('l4_p4_340: a fit that throws still finishes the promotion and logs the module', async () => {
  const fixture = installStorFixture();
  const seen: unknown[][] = [];
  const prior = console.error;
  console.error = (...args: unknown[]) => { seen.push(args); };
  try {
    await ready(fixture);
    await sealModuleLayers(project, moduleName, 'base1');
    const registry = fixture.add(
      { project, level: 4, folder: 'organization', shortName: 'registry', extension: '.defs.ts' },
      defs({ schemaVersion: 'fixture', modules: [] }),
    );
    delete registry.getValueInfo;
    registry.getContent = async () => { throw new Error('registry unreadable'); };
    const promoted = await promoteL4Revision(project, moduleName, 'change1', 'rev2');
    assert.equal(promoted.promotedRevisionId, 'rev2');
    assert.equal(fixture.contents.has(fitKey), false);
    assert.ok(seen.some(args => args.map(part => part instanceof Error ? part.message : String(part)).join(' ').includes(moduleName)
      && args.map(part => part instanceof Error ? part.message : String(part)).join(' ').includes('registry unreadable')));
  } finally {
    console.error = prior;
    fixture.restore();
  }
});
