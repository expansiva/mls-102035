/// <mls fileReference="_102035_/l2/newRelease/catalog/import.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';
import { crc32 } from 'node:zlib';

import { collectEditedFiles } from '/_102020_/l2/aura/helpers/draftPanelCore.js';
import { packCatalogModule } from '/_102035_/l2/newRelease/catalog/pack.js';
import { CATALOG_IMPORT_DRAFT_SAVE_FAILED, CATALOG_IMPORT_MODULE_EXISTS, CatalogImportRefusal, importModule } from '/_102035_/l2/newRelease/catalog/import.js';

const PROJECT = 102050;

function installStor() {
  const windowEvents = new EventTarget();
  Object.defineProperty(globalThis, 'window', { value: windowEvents, configurable: true });
  const files: Record<string, any> = {};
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
        return driver.save(contents);
      },
      addOrUpdateFile: async (info: any) => {
        const key = keyOf(info);
        const file = {
          ...info,
          status: 'new',
          getContent: async () => files[key]?.content || '',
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
        },
        deleteFile: async (file: any) => { delete files[keyOf(file)]; },
      },
    },
  };
  return { files, writes, driver, windowEvents };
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

test('only the new files and their origin are saved to the draft', async () => {
  const { files, writes, windowEvents } = installStor();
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
  const origin = JSON.parse(files[`${PROJECT}:4:sample/pipeline/catalog:origin.json`].content);
  assert.equal(origin.item, 'item-1');
  assert.equal(origin.version, 'v2');
  assert.equal(origin.title, 'Sample title');
  assert.match(origin.date, /^\d{4}-\d{2}-\d{2}T/);
  assert.match(files[`${PROJECT}:4:sample:module.defs.ts`].content, /"moduleName": "sample"/);
  assert.deepEqual(writes, [{
    comment: 'Copy catalog module sample',
    contents: {
      [`${PROJECT}:4:sample:module.defs.ts`]: MODULE,
      [`${PROJECT}:4:sample:integration.defs.ts`]: INTEGRATION,
      [`${PROJECT}:4:sample:empty.md`]: '',
      [`${PROJECT}:4:sample/pipeline/catalog:origin.json`]: files[`${PROJECT}:4:sample/pipeline/catalog:origin.json`].content,
    },
  }]);
  assert.deepEqual(collectEditedFiles(files, PROJECT), [files[`${PROJECT}:4:other:notes.md`]]);
  assert.deepEqual(recounted, [PROJECT]);
});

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
    const { files, writes, driver } = installStor();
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
    assert.equal(Object.keys(files).length, 3);
    assert.equal(files[`${PROJECT}:4:sample:module.defs.ts`].content, MODULE);
    assert.equal(files[`${PROJECT}:4:sample/pipeline/catalog:origin.json`].inLocalStorage, true);
    assert.equal(files[`${PROJECT}:4:sample:module.defs.ts`].inLocalStorage, true);
    assert.equal(await files[`${PROJECT}:4:sample:empty.md`].content.text(), '');
    assert.equal(files[`${PROJECT}:4:sample:empty.md`].inLocalStorage, true);
  }
});

test('local bookkeeping errors do not undo a confirmed draft copy', async t => {
  const { files, writes } = installStor();
  const logged = t.mock.method(console, 'error', () => {});
  (globalThis as any).mls.editor = {
    getKeyModel: () => 'broken-model',
    models: new Proxy({}, { get() { throw new Error('Model unavailable'); } }),
  };

  const result = await importModule(PROJECT, zip([{ relativePath: 'module.defs.ts', content: MODULE }]), {
    module: 'persistedCopy', itemId: 'item-1', version: 'v1', title: 'Sample',
  });

  assert.deepEqual(result.missing, []);
  assert.equal(writes.length, 1);
  assert.equal(files[`${PROJECT}:4:persistedCopy:module.defs.ts`].inLocalStorage, true);
  assert.equal(logged.mock.callCount(), 1);
});
