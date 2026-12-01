/// <mls fileReference="_102035_/l2/newRelease/catalog/unpack.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { encodeStoredZip } from '/_102035_/l2/agentExportSolution/helpers/storedZip.js';
import { packCatalogModule } from '/_102035_/l2/newRelease/catalog/pack.js';
import {
  CATALOG_UNPACK_INVALID_NAME,
  CATALOG_UNPACK_INVALID_ZIP,
  CATALOG_UNPACK_MARKER_LEFT,
  CATALOG_UNPACK_PATH_OUTSIDE,
  CatalogUnpackRefusal,
  unpackCatalogModule,
} from '/_102035_/l2/newRelease/catalog/unpack.js';

const ORIGIN = 102099;
const DESTINATION = 102050;

function moduleFile(body: string): string {
  return `/// <mls fileReference="_${ORIGIN}_/l4/sample/module.defs.ts" enhancement="_blank"/>\n${body}`;
}

const BODY = [
  'export const sampleModule = {',
  '  "moduleName": "sample",',
  '  "id": "sample",',
  '  "connectionId": "sample",',
  '  "table": "sample_samplebot",',
  '  "event": "sample.messageArrived",',
  '  "sample.checkBot": "kept key",',
  '  "sampleChatId": "field",',
  '  "note": "Sample stays in prose",',
  '};',
  'export type SampleModuleType = typeof sampleModule;',
  'export default sampleModule;',
].join('\n');

test('a round trip with the same name keeps the origin files and writes the destination project', () => {
  const files = [
    { relativePath: 'module.defs.ts', content: moduleFile(BODY) },
    { relativePath: 'ontology/SampleBot.defs.ts', content: 'export const sampleEntitySampleBot = {};\nexport type SampleEntitySampleBotType = typeof sampleEntitySampleBot;\nexport default sampleEntitySampleBot;\n' },
    { relativePath: 'pipeline/catalog/card.json', content: '{"slug":"no"}\n' },
    { relativePath: 'pool/l2/web/menu.json', content: 'pool\n' },
    { relativePath: 'tobe/plan/draft.defs.ts', content: 'draft\n' },
  ];
  const packed = packCatalogModule({
    projectId: ORIGIN,
    moduleName: 'sample',
    files,
    generationChangeOpen: false,
  });
  const unpacked = unpackCatalogModule({
    bytes: packed.bytes,
    projectId: DESTINATION,
    moduleName: 'sample',
  });
  const expected = files
    .filter(file => !/^(pipeline|pool|tobe)\//u.test(file.relativePath))
    .map(file => ({
      path: `l4/sample/${file.relativePath}`,
      content: file.content.replaceAll(`_${ORIGIN}_/l4/`, `_${DESTINATION}_/l4/`),
    }));
  assert.deepEqual(unpacked.files, expected);
});

test('a round trip keeps a reference to another project and rewrites the origin', () => {
  const content = [
    moduleFile(BODY),
    '"platformOntology": "/_102034_/l4/ontology/mdm.defs.ts"',
  ].join('\n');
  const files = [{ relativePath: 'ontology/index.defs.ts', content }];
  const packed = packCatalogModule({
    projectId: ORIGIN,
    moduleName: 'sample',
    files,
    generationChangeOpen: false,
  });
  const unpacked = unpackCatalogModule({
    bytes: packed.bytes,
    projectId: DESTINATION,
    moduleName: 'sample',
  });
  assert.equal(unpacked.files.length, 1);
  assert.equal(unpacked.files[0].path, 'l4/sample/ontology/index.defs.ts');
  assert.equal(unpacked.files[0].content.includes(`_${DESTINATION}_/l4/sample/`), true);
  assert.equal(unpacked.files[0].content.includes('/_102034_/l4/ontology/mdm.defs.ts'), true);
  assert.equal(unpacked.files[0].content.includes('_{project}_'), false);
  assert.equal(unpacked.files[0].content.includes(`_${ORIGIN}_/l4/`), false);
});

test('a new name rewrites only the positions where the module name is a key', () => {
  const packed = packCatalogModule({
    projectId: ORIGIN,
    moduleName: 'sample',
    files: [
      { relativePath: 'module.defs.ts', content: moduleFile(BODY) },
      { relativePath: 'ontology/SampleBot.defs.ts', content: 'entity file name stays\n' },
    ],
    generationChangeOpen: false,
  });
  const unpacked = unpackCatalogModule({
    bytes: packed.bytes,
    projectId: DESTINATION,
    moduleName: 'sampleDesk',
  });
  const text = unpacked.files.map(file => `${file.path}\n${file.content}`).join('\n');
  assert.equal(unpacked.files.every(file => file.path.startsWith('l4/sampleDesk/')), true);
  assert.equal(text.includes('l4/sampleDesk/module.defs.ts'), true);
  assert.equal(text.includes('l4/sampleDesk/ontology/SampleBot.defs.ts'), true);
  assert.equal(text.includes(`_${DESTINATION}_/l4/sampleDesk/`), true);
  assert.equal(text.includes('export const sampleDeskModule'), true);
  assert.equal(text.includes('export type SampleDeskModuleType = typeof sampleDeskModule'), true);
  assert.equal(text.includes('export default sampleDeskModule'), true);
  assert.equal(text.includes('"moduleName": "sampleDesk"'), true);
  assert.equal(text.includes('"table": "sampleDesk_samplebot"'), true);
  assert.equal(text.includes('"event": "sampleDesk.messageArrived"'), true);
  assert.equal(text.includes('"sampleDesk.checkBot"'), true);
  assert.equal(text.includes('"id": "sample"'), true);
  assert.equal(text.includes('"connectionId": "sample"'), true);
  assert.equal(text.includes('"sampleChatId"'), true);
  assert.equal(text.includes('Sample stays in prose'), true);
  assert.equal(text.includes('SampleBot.defs.ts'), true);
  assert.equal(text.includes('export const sampleModule'), false);
  assert.equal(text.includes('_{project}_'), false);
});

test('a connection operation keeps its name when the module is renamed', () => {
  const integration = [
    'export const sampleIntegration = {',
    '  "moduleName": "sample",',
    '  "connections": [{ "connectionId": "sample", "operationId": "messageArrived", "direction": "serve" }],',
    '};',
    'export type SampleIntegrationType = typeof sampleIntegration;',
    'export default sampleIntegration;',
  ].join('\n');
  const workflows = [
    'export const sampleWorkflows = {',
    '  "moduleName": "sample",',
    '  "trigger": { "event": "sample.messageArrived" },',
    '  "receives": "sample.messageArrived",',
    '};',
    'export type SampleWorkflowsType = typeof sampleWorkflows;',
    'export default sampleWorkflows;',
  ].join('\n');
  const ontology = [
    'export const sampleOntologyIndex = {',
    '  "moduleName": "sample",',
    '  "sample.checkBot": "capability",',
    '};',
    'export type SampleOntologyIndexType = typeof sampleOntologyIndex;',
    'export default sampleOntologyIndex;',
  ].join('\n');
  const packed = packCatalogModule({
    projectId: ORIGIN,
    moduleName: 'sample',
    files: [
      { relativePath: 'integration.defs.ts', content: moduleFile(integration).replace('module.defs.ts', 'integration.defs.ts') },
      { relativePath: 'workflows.defs.ts', content: moduleFile(workflows).replace('module.defs.ts', 'workflows.defs.ts') },
      { relativePath: 'ontology/index.defs.ts', content: moduleFile(ontology).replace('module.defs.ts', 'ontology/index.defs.ts') },
    ],
    generationChangeOpen: false,
  });
  const unpacked = unpackCatalogModule({
    bytes: packed.bytes,
    projectId: DESTINATION,
    moduleName: 'sampleDesk',
  });
  const text = unpacked.files.map(file => file.content).join('\n');
  assert.equal(text.includes('"event": "sample.messageArrived"'), true);
  assert.equal(text.includes('"receives": "sample.messageArrived"'), true);
  assert.equal(text.includes('"connectionId": "sample"'), true);
  assert.equal(text.includes('"operationId": "messageArrived"'), true);
  assert.equal(text.includes('"sampleDesk.checkBot"'), true);
  assert.equal(text.includes('"moduleName": "sampleDesk"'), true);
  assert.equal(text.includes('"sampleDesk.messageArrived"'), false);
  assert.equal(text.includes('"sample.checkBot"'), false);
});

test('an invalid zip, a path outside the module, a leftover marker and an invalid name are refused', () => {
  assert.throws(
    () => unpackCatalogModule({ bytes: new Uint8Array([1, 2, 3, 4]), projectId: DESTINATION, moduleName: 'sample' }),
    (error: unknown) => error instanceof CatalogUnpackRefusal && error.code === CATALOG_UNPACK_INVALID_ZIP,
  );
  const outside = encodeStoredZip([{ path: 'notes/readme.txt', content: 'no' }]);
  assert.throws(
    () => unpackCatalogModule({ bytes: outside, projectId: DESTINATION, moduleName: 'sample' }),
    (error: unknown) => error instanceof CatalogUnpackRefusal && error.code === CATALOG_UNPACK_PATH_OUTSIDE,
  );
  const marker = encodeStoredZip([{ path: 'l4/sample/module.defs.ts', content: 'seen _{project}_ twice' }]);
  assert.throws(
    () => unpackCatalogModule({ bytes: marker, projectId: DESTINATION, moduleName: 'sample' }),
    (error: unknown) => error instanceof CatalogUnpackRefusal && error.code === CATALOG_UNPACK_MARKER_LEFT,
  );
  const packed = packCatalogModule({
    projectId: ORIGIN,
    moduleName: 'sample',
    files: [{ relativePath: 'module.defs.ts', content: 'export {}\n' }],
    generationChangeOpen: false,
  });
  assert.throws(
    () => unpackCatalogModule({ bytes: packed.bytes, projectId: DESTINATION, moduleName: 'Sample' }),
    (error: unknown) => error instanceof CatalogUnpackRefusal && error.code === CATALOG_UNPACK_INVALID_NAME,
  );
});
