/// <mls fileReference="_102035_/l2/newRelease/catalog/import.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { crc32 } from 'node:zlib';

import { collectEditedFiles } from '/_102020_/l2/aura/helpers/draftPanelCore.js';
import { buildCatalogCard, catalogCardInputFromL4, renderCatalogDefinition } from '/_102035_/l2/newRelease/catalog/card.js';
import { loadCatalogCard } from '/_102035_/l2/newRelease/catalog/client.js';
import { packCatalogModule } from '/_102035_/l2/newRelease/catalog/pack.js';
import { CATALOG_IMPORT_DRAFT_SAVE_FAILED, CATALOG_IMPORT_MODULE_EXISTS, CatalogImportRefusal, importModule } from '/_102035_/l2/newRelease/catalog/import.js';
import { unpackCatalogModule } from '/_102035_/l2/newRelease/catalog/unpack.js';
import { integrationFile, journeyFile, moduleFile, ontologyEntityFile, ontologyIndexFile, readDefsJson, readOntologyEntityAny, readSourceText } from '/_102035_/l2/solution/fs.js';
import { isNs5OntologyV3Entity, ns5OntologyEntityIds, ns5OntologyEntityViews, type Ns5OntologyAnyIndex } from '/_102035_/l2/solution/ontologyView.js';
import { readNs5SiblingSystems } from '/_102035_/l2/solution/ns5Siblings.js';
import { isNs5IntegrationSchemaVersion, type Ns5IntegrationArtifact, type Ns5JourneyArtifact } from '/_102035_/l2/solution/types.js';

const PROJECT = 102050;
const SAMPLE_PROJECT = 102047;
// Frozen byte-for-byte from project 102047, l4/{telegram,agendaClinica}, at 4d088fa5d946d68edd36de190fff5aaf740e60f2.
const SAMPLE_L4 = new URL('./fixtures/', import.meta.url);

function installStor() {
  const windowEvents = new EventTarget();
  Object.defineProperty(globalThis, 'window', { value: windowEvents, configurable: true });
  const files: Record<string, any> = {};
  const remote: Record<string, string | Blob | null> = {};
  const writes: Array<{ comment: string | null; contents: Record<string, string | Blob | null> }> = [];
  const driver = { save: async (_contents: typeof writes[number]['contents']): Promise<mls.stor.ISetContentsResult[]> => [{ project: PROJECT, result: true }] };
  const keyOf = (info: { project: number; level: number; folder?: string; shortName: string; extension: string }) =>
    `${info.project}:${info.level}:${info.folder || ''}:${info.shortName}${info.extension}`;
  (globalThis as any).mls = {
    actualProject: PROJECT,
    common: { crc: { crc32 } },
    stor: {
      files,
      getKeyToFile: keyOf,
      setContents: async (entries: mls.stor.IFileInfo[], comment: string | null) => {
        const contents: typeof writes[number]['contents'] = {};
        for (const file of entries) {
          assert.equal(file.inLocalStorage, false);
          assert.notEqual(file, files[keyOf(file)]);
          const local = files[keyOf(file)].content;
          assert.equal(await file.getContent(), local instanceof Blob ? await local.text() : local);
          contents[keyOf(file)] = (await file.getValueInfo!()).content;
        }
        writes.push({ comment, contents });
        const results = await driver.save(contents);
        if (results.length === 1 && results[0].project === PROJECT && results[0].result) Object.assign(remote, contents);
        return results;
      },
      addOrUpdateFile: async (info: any) => {
        const key = keyOf(info);
        const file = {
          ...info,
          status: 'new',
          getContent: async () => file.inLocalStorage ? file.content : remote[key],
        getValueInfo: async () => ({ content: file.inLocalStorage ? file.content : remote[key] }),
        };
        files[key] = file;
        return file;
      },
      localStor: {
        setContent: async (file: any, value: mls.stor.IFileInfoValue) => {
          if (String(value.content).includes('FAIL_WRITE')) throw new Error('disk full');
          file.inLocalStorage = Boolean(value.content);
          if (value.content) files[keyOf(file)].content = value.content;
          else delete files[keyOf(file)].content;
          return true;
        },
        deleteFile: async (file: any) => { delete files[keyOf(file)]; },
      },
    },
  };
  return { files, remote, writes, driver, windowEvents };
}

function zip(files: Array<{ relativePath: string; content: string }>): Uint8Array {
  return packCatalogModule({
    projectId: 102099,
    moduleName: 'sample',
    files,
    generationChangeOpen: false,
  }).bytes;
}

const MODULE = 'export const sampleModule = { "moduleName": "sample", "title": "Sample", "description": "A sample." };\n';
const INTEGRATION = [
  'export const sampleIntegration = {',
  '  "connections": [{ "connectionId": "telegram" }],',
  '  "plugins": [{ "pluginId": "stripe" }],',
  '  "externalSystems": [{ "id": "billing" }]',
  '};',
].join('\n');

test('only the new files are saved to the draft and remain indexed locally after reload', async () => {
  const { files, remote, writes, windowEvents } = installStor();
  const recounted: number[] = [];
  windowEvents.addEventListener('collabDraftRecount', event => recounted.push((event as CustomEvent<{ project: number }>).detail.project));
  files[`${PROJECT}:4:other:notes.md`] = {
    project: PROJECT, level: 4, folder: 'other', shortName: 'notes', extension: '.md', status: 'new', content: 'pending', inLocalStorage: true,
  };
  const result = await importModule(PROJECT, zip([
    { relativePath: 'module.defs.ts', content: MODULE },
    { relativePath: 'integration.defs.ts', content: INTEGRATION },
    { relativePath: 'empty.md', content: '' },
  ]), { module: 'sample', itemId: 'item-1', version: 'v2', title: 'Sample title' });
  assert.deepEqual(result.missing, ['billing', 'stripe', 'telegram']);
  const originFile = files[`${PROJECT}:4:sample/pipeline/catalog:origin.json`];
  const originText = await originFile.getContent();
  const origin = JSON.parse(originText);
  assert.equal(origin.item, 'item-1');
  assert.equal(origin.version, 'v2');
  assert.equal(origin.title, 'Sample title');
  assert.match(origin.date, /^\d{4}-\d{2}-\d{2}T/);
  assert.match(await files[`${PROJECT}:4:sample:module.defs.ts`].getContent(), /"moduleName": "sample"/);
  assert.deepEqual(writes, [{
    comment: 'Copy catalog module sample',
    contents: {
      [`${PROJECT}:4:sample:module.defs.ts`]: MODULE,
      [`${PROJECT}:4:sample:integration.defs.ts`]: INTEGRATION,
      [`${PROJECT}:4:sample:empty.md`]: '',
      [`${PROJECT}:4:sample/pipeline/catalog:origin.json`]: originText,
    },
  }]);
  assert.deepEqual(collectEditedFiles(files, PROJECT), [files[`${PROJECT}:4:other:notes.md`]]);
  assert.deepEqual(remote, writes[0].contents);
  // The fresh index only sees locally persisted records for a module still in draft.
  const reloaded = Object.fromEntries(Object.entries(files).filter(([, file]) => Object.hasOwn(file, 'content')));
  for (const [key, content] of Object.entries(remote)) {
    assert.equal(reloaded[key]?.inLocalStorage, true, key);
    const local = await reloaded[key].getContent();
    assert.equal(local instanceof Blob ? await local.text() : local, content, key);
  }
  assert.deepEqual(recounted, [PROJECT]);
});

test('the package copies the catalog definition to the renamed module and the card can be read', async () => {
  const { files } = installStor();
  const card = buildCatalogCard({
    ...catalogCardInputFromL4([{ relativePath: 'module.defs.ts', content: MODULE }]),
    card: { category: 'operations', keywords: ['copy'], languages: ['en'] },
  }).card;
  await importModule(PROJECT, zip([
    { relativePath: 'module.defs.ts', content: MODULE },
    { relativePath: 'catalog.defs.ts', content: renderCatalogDefinition(102099, 'sample', card) },
  ]), { module: 'sampleCopy', itemId: 'item-1', version: 'v1', title: 'Sample' });
  const restored = await files[`${PROJECT}:4:sampleCopy:catalog.defs.ts`].getContent();
  assert.match(restored, /_102050_\/l4\/sampleCopy\/catalog.defs.ts/);
  assert.match(restored, /"moduleName": "sampleCopy"/);
  assert.deepEqual(await loadCatalogCard(PROJECT, 'sampleCopy'), {
    draft: { title: 'Sample', description: 'A sample.', summary: 'A sample.', category: 'operations',
      keywords: ['copy'], countries: ['INTL'], languages: ['en'] },
    savedCategory: 'operations',
  });
});

for (const [source, title, integrationVersion] of [
  ['telegram', 'Telegram', '2026-11-20-ns5-integration-v5'],
  ['agendaClinica', 'Agenda clínica', '2026-09-12-ns5-integration-v2'],
]) {
  test(`the catalog round-trips the real ${source} L4 through the NS5 readers`, async () => {
    const { remote } = installStor();
    const moduleName = `${source}Copy`;
    const folder = new URL(`${source}/`, SAMPLE_L4);
    const original = globSync('**/*.defs.ts.txt', { cwd: fileURLToPath(folder) })
      .map(file => ({ relativePath: file.slice(0, -'.txt'.length), content: readFileSync(new URL(file, folder), 'utf8') }));
    const { bytes } = packCatalogModule({ projectId: SAMPLE_PROJECT, moduleName: source, files: original, generationChangeOpen: false });
    const unpacked = unpackCatalogModule({ bytes, projectId: PROJECT, moduleName }).files;
    assert.deepEqual(
      unpacked.map(file => file.path).sort(),
      original.map(file => `l4/${moduleName}/${file.relativePath}`).sort(),
    );
    await importModule(PROJECT, bytes, { module: moduleName, itemId: 'item-1', version: 'v1', title });
    for (const { path, content } of unpacked) {
      const key = `${PROJECT}:4:${path.slice(3, path.lastIndexOf('/'))}:${path.slice(path.lastIndexOf('/') + 1)}`;
      assert.equal(remote[key], content, path);
    }

    const cardInput = catalogCardInputFromL4([
      { relativePath: 'module.defs.ts', content: await readSourceText(moduleFile(moduleName)) },
      { relativePath: 'integration.defs.ts', content: await readSourceText(integrationFile(moduleName)) },
    ]);
    assert.equal(cardInput.moduleName, moduleName);
    assert.equal(cardInput.title, title);
    assert.ok(cardInput.description);

    const index = await readDefsJson<Ns5OntologyAnyIndex>(ontologyIndexFile(moduleName));
    assert.ok(index);
    const ids = ns5OntologyEntityIds(index);
    assert.ok(ids.length);
    const entities = await Promise.all(ids.map(async id => {
      const entity = await readOntologyEntityAny(ontologyEntityFile(moduleName, id));
      assert.ok(entity, id);
      return entity;
    }));
    assert.deepEqual(ns5OntologyEntityViews(entities).map(entity => entity.entityId), ids);

    const integration = await readDefsJson<Ns5IntegrationArtifact>(integrationFile(moduleName));
    assert.ok(integration);
    assert.equal(integration.moduleName, moduleName);
    assert.equal(integration.schemaVersion, integrationVersion);
    assert.ok(isNs5IntegrationSchemaVersion(integration.schemaVersion));
    assert.deepEqual(await readNs5SiblingSystems([{ moduleName, roles: [], entities: [], events: [] }]), {
      groups: [{ moduleName, systems: integration.externalSystems ?? [] }],
      errors: [],
    });

    if (source === 'telegram') {
      const bot = entities.find(entity => entity.entityId === 'TelegramBot');
      assert.ok(bot && isNs5OntologyV3Entity(bot));
      assert.equal(bot.record.fields.details?.fields?.accessKey?.display, 'onRequest');
      assert.equal(Object.hasOwn(bot, 'businessHash'), false);
      assert.equal(Object.hasOwn(integration, 'businessHash'), false);
      assert.ok(integration.connections?.some(connection => connection.connectionId === 'telegram'));
    } else {
      const journey = await readDefsJson<Ns5JourneyArtifact & { businessHash?: string }>(journeyFile(moduleName, 'agendarConsulta'));
      const legacySource = original.find(file => file.relativePath === 'journeys/agendarConsulta.defs.ts')?.content;
      const legacyHash = legacySource?.match(/"businessHash": "(sha256:[a-f0-9]{64})"/u)?.[1];
      assert.ok(legacyHash);
      assert.equal(journey?.businessHash, legacyHash);
      assert.ok(integration.outbound.some(item => item.id === 'confirmarConsulta'));
    }
  });
}

test('a dependency already declared in the project is not missing', async () => {
  const { files } = installStor();
  const key = `${PROJECT}:4:billing:integration.defs.ts`;
  files[key] = {
    project: PROJECT, level: 4, folder: 'billing', shortName: 'integration', extension: '.defs.ts', status: 'unchanged',
    content: 'export const billingIntegration = { "plugins": [{ "pluginId": "stripe" }] };',
    getContent: async () => files[key].content,
  };
  files[`${PROJECT}:4:billing:module.defs.ts`] = {
    project: PROJECT, level: 4, folder: 'billing', shortName: 'module', extension: '.defs.ts', status: 'unchanged',
    content: '',
    getContent: async () => '',
  };
  const result = await importModule(PROJECT, zip([
    { relativePath: 'module.defs.ts', content: MODULE },
    { relativePath: 'integration.defs.ts', content: INTEGRATION },
  ]), { module: 'sample', itemId: 'item-1', version: 'v1', title: 'Sample' });
  assert.deepEqual(result.missing, ['telegram']);
});

test('an existing module is refused and nothing is written', async () => {
  const { files } = installStor();
  files[`${PROJECT}:4:sample:module.defs.ts`] = {
    project: PROJECT, level: 4, folder: 'sample', shortName: 'module', extension: '.defs.ts', status: 'unchanged', content: 'kept',
  };
  await assert.rejects(
    () => importModule(PROJECT, zip([{ relativePath: 'module.defs.ts', content: MODULE }]), {
      module: 'sample', itemId: 'item-1', version: 'v1', title: 'Sample',
    }),
    (error: unknown) => error instanceof CatalogImportRefusal && error.code === CATALOG_IMPORT_MODULE_EXISTS,
  );
  assert.equal(Object.keys(files).length, 1);
  assert.equal(files[`${PROJECT}:4:sample:module.defs.ts`].content, 'kept');
});

test('a failure while writing leaves nothing from the import', async () => {
  const { files, writes } = installStor();
  await assert.rejects(() => importModule(PROJECT, zip([
    { relativePath: 'module.defs.ts', content: MODULE },
    { relativePath: 'notes.md', content: 'FAIL_WRITE' },
  ]), { module: 'sample', itemId: 'item-1', version: 'v1', title: 'Sample' }));
  assert.deepEqual(files, {});
  assert.deepEqual(writes, []);
});

test('a refused, unconfirmed, or interrupted draft write leaves the complete copy in the browser', async t => {
  t.mock.method(console, 'error', () => {});
  for (const results of [
    [{ project: PROJECT, result: false }],
    [{ project: 0, result: true }],
    [{ project: PROJECT, result: true }, { project: 0, result: false }],
    [],
    undefined,
  ]) {
    const { files, remote, writes, driver } = installStor();
    driver.save = async () => {
      if (!results) throw new Error('Connection lost after the first batch');
      return results;
    };
    await assert.rejects(
      () => importModule(PROJECT, zip([
        { relativePath: 'module.defs.ts', content: MODULE },
        { relativePath: 'empty.md', content: '' },
      ]), {
        module: 'sample', itemId: 'item-1', version: 'v1', title: 'Sample',
      }),
      (error: unknown) => error instanceof CatalogImportRefusal && error.code === CATALOG_IMPORT_DRAFT_SAVE_FAILED,
    );
    assert.equal(writes.length, 1);
    assert.deepEqual(remote, {});
    assert.equal(Object.keys(files).length, 3);
    assert.equal(files[`${PROJECT}:4:sample:module.defs.ts`].content, MODULE);
    assert.equal(files[`${PROJECT}:4:sample/pipeline/catalog:origin.json`].inLocalStorage, true);
    assert.equal(files[`${PROJECT}:4:sample:module.defs.ts`].inLocalStorage, true);
    assert.equal(await files[`${PROJECT}:4:sample:empty.md`].content.text(), '');
    assert.equal(files[`${PROJECT}:4:sample:empty.md`].inLocalStorage, true);
  }
});

test('local bookkeeping errors do not undo a confirmed draft copy', async t => {
  const { files, remote, writes } = installStor();
  const logged = t.mock.method(console, 'error', () => {});
  const moduleKey = `${PROJECT}:4:persistedCopy:module.defs.ts`;
  const originKey = `${PROJECT}:4:persistedCopy/pipeline/catalog:origin.json`;
  (globalThis as any).mls.editor = {
    getKeyModel: () => 'broken-model',
    models: new Proxy({}, { get() { throw new Error('Model unavailable'); } }),
  };

  const result = await importModule(PROJECT, zip([{ relativePath: 'module.defs.ts', content: MODULE }]), {
    module: 'persistedCopy', itemId: 'item-1', version: 'v1', title: 'Sample',
  });

  assert.deepEqual(result.missing, []);
  assert.equal(writes.length, 1);
  assert.equal(files[moduleKey].inLocalStorage, true);
  assert.equal(files[moduleKey].content, remote[moduleKey]);
  assert.equal(files[originKey].inLocalStorage, true);
  assert.equal(await files[originKey].getContent(), remote[originKey]);
  assert.equal(logged.mock.callCount(), 1);
});

test('a local edit made during the remote save is kept', async t => {
  t.mock.method(console, 'warn', () => {});
  const { files, remote, driver } = installStor();
  const moduleKey = `${PROJECT}:4:sample:module.defs.ts`;
  driver.save = async () => {
    files[moduleKey].content = 'Concurrent local edit';
    (globalThis as any).mls.editor = {
      getKeyModel: () => moduleKey,
      models: { [moduleKey]: { defs: { model: { getValue: () => files[moduleKey].content } } } },
    };
    return [{ project: PROJECT, result: true }];
  };
  await importModule(PROJECT, zip([{ relativePath: 'module.defs.ts', content: MODULE }]), {
    module: 'sample', itemId: 'item-1', version: 'v1', title: 'Sample',
  });
  assert.equal(remote[moduleKey], MODULE);
  assert.equal(await files[moduleKey].getContent(), 'Concurrent local edit');
  assert.deepEqual(collectEditedFiles(files, PROJECT), [files[moduleKey]]);
});
