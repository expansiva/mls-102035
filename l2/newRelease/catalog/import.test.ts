/// <mls fileReference="_102035_/l2/newRelease/catalog/import.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { packCatalogModule } from '/_102035_/l2/newRelease/catalog/pack.js';
import { CATALOG_IMPORT_MODULE_EXISTS, CatalogImportRefusal, importModule } from '/_102035_/l2/newRelease/catalog/import.js';

const PROJECT = 102050;

function installStor(): { files: Record<string, { folder: string; shortName: string; content: string; status: string }> } {
  const files: Record<string, any> = {};
  const keyOf = (info: { project: number; level: number; folder?: string; shortName: string; extension: string }) =>
    `${info.project}:${info.level}:${info.folder || ''}:${info.shortName}${info.extension}`;
  (globalThis as any).mls = {
    actualProject: PROJECT,
    stor: {
      files,
      getKeyToFile: keyOf,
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
        setContent: async (file: any, value: { content: string }) => {
          if (String(value.content).includes('FAIL_WRITE')) throw new Error('disk full');
          files[keyOf(file)].content = value.content;
        },
        deleteFile: async (file: any) => { delete files[keyOf(file)]; },
      },
    },
  };
  return { files };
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

test('a copy is stored with its origin and reports dependencies the project lacks', async () => {
  const { files } = installStor();
  const result = await importModule(PROJECT, zip([
    { relativePath: 'module.defs.ts', content: MODULE },
    { relativePath: 'integration.defs.ts', content: INTEGRATION },
  ]), { module: 'sample', itemId: 'item-1', version: 'v2', title: 'Sample title' });
  assert.deepEqual(result.missing, ['billing', 'stripe', 'telegram']);
  const origin = JSON.parse(files[`${PROJECT}:4:sample/pipeline/catalog:origin.json`].content);
  assert.equal(origin.item, 'item-1');
  assert.equal(origin.version, 'v2');
  assert.equal(origin.title, 'Sample title');
  assert.match(origin.date, /^\d{4}-\d{2}-\d{2}T/);
  assert.match(files[`${PROJECT}:4:sample:module.defs.ts`].content, /"moduleName": "sample"/);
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
  const { files } = installStor();
  await assert.rejects(() => importModule(PROJECT, zip([
    { relativePath: 'module.defs.ts', content: MODULE },
    { relativePath: 'notes.md', content: 'FAIL_WRITE' },
  ]), { module: 'sample', itemId: 'item-1', version: 'v1', title: 'Sample' }));
  assert.deepEqual(files, {});
});
