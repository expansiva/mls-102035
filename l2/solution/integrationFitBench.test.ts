import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { installMlsStub } from '../../../test/mlsStub.js';
import type { Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import { ns4ClassicDefsSource } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';
import { refreshCanonicalIntegrationFit } from '/_102035_/l2/solution/integrationFitRun.js';
import { canonicalIntegrationFitText, IntegrationFitPreviousUnreadable } from '/_102035_/l2/solution/integrationFitBench.js';

const project = 102035;
const buyer = 'buyerMod';
const seller = 'sellerMod';

test('l4_p4_340: the bench text matches the bytes refreshCanonicalIntegrationFit writes', async () => {
  const previous = (globalThis as { mls?: unknown }).mls;
  const files: Record<string, unknown> = {};
  const contents = new Map<string, string>();
  const keyOf = (info: Ns5FileInfo) => `${info.project}:${info.level}:${info.folder || ''}:${info.shortName}${info.extension}`;
  const add = (info: Ns5FileInfo, content: string) => {
    contents.set(keyOf(info), content);
    files[keyOf(info)] = {
      ...info,
      status: 'unchanged',
      getContent: async () => contents.get(keyOf(info)) || '',
      getValueInfo: async () => ({ content: contents.get(keyOf(info)) || '' }),
    };
  };
  installMlsStub({ actualProject: project });
  Object.assign((globalThis as { mls: object }).mls, {
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: Ns5FileInfo) => add(info, ''),
      localStor: { setContent: async (file: Ns5FileInfo, value: { content: string }) => { contents.set(keyOf(file), value.content); } },
    },
  });
  const root = mkdtempSync(join(tmpdir(), 'fit-bench-'));
  const l4Root = join(root, 'l4');
  const l1Root = join(root, 'l1');
  const put = (moduleName: string, folder: string, shortName: string, value: unknown) => {
    const info = { project, level: 4, folder: folder ? `${moduleName}/${folder}` : moduleName, shortName, extension: '.defs.ts' };
    const source = ns4ClassicDefsSource(info, shortName, value);
    add(info, source);
    const file = join(l4Root, info.folder, `${shortName}.defs.ts`);
    mkdirSync(join(l4Root, info.folder), { recursive: true });
    writeFileSync(file, source);
  };
  const entity = (owner: string, entityId: string, fieldId: string) => ({
    schemaVersion: '2026-09-17-ns5-ontology-v3.1',
    moduleName: owner,
    entityId,
    kind: 'entity',
    class: 'event',
    title: entityId,
    description: '',
    displayField: fieldId,
    record: { fields: { [fieldId]: { type: 'string', required: true } } },
    relationships: {},
    capabilities: {},
    rules: [],
    storage: { target: 'moduleDatabase', table: entityId },
  });
  put(buyer, '', 'integration', {
    schemaVersion: '2026-11-20-ns5-integration-v5',
    moduleName: buyer,
    inbound: [{
      id: 'arrived',
      kind: 'event',
      from: seller,
      event: 'published',
      description: '',
      entityRefs: [],
      entityEffects: [{ entityId: 'Item', effects: ['create'] }],
      maps: [{ field: 'Item.name', from: 'Record.name' }],
    }],
    outbound: [],
  });
  put(buyer, 'ontology', 'index', { schemaVersion: 'fixture', entities: ['Item'] });
  put(buyer, 'ontology', 'Item', entity(buyer, 'Item', 'name'));
  put(seller, '', 'integration', {
    schemaVersion: '2026-11-20-ns5-integration-v5',
    moduleName: seller,
    inbound: [],
    outbound: [{ id: 'out', kind: 'event', event: 'published', on: 'Record.create', description: '', entityRefs: ['Record'] }],
  });
  put(seller, 'ontology', 'index', { schemaVersion: 'fixture', entities: ['Record'] });
  put(seller, 'ontology', 'Record', entity(seller, 'Record', 'name'));
  const registry = {
    project,
    level: 4,
    folder: 'organization',
    shortName: 'registry',
    extension: '.defs.ts',
  };
  const registrySource = ns4ClassicDefsSource(registry, 'registry', {
    schemaVersion: 'fixture',
    modules: [
      { moduleName: buyer, roles: [], entities: [], events: [] },
      { moduleName: seller, roles: [], entities: [], events: [] },
    ],
  });
  add(registry, registrySource);
  add({ project, level: 4, folder: `${buyer}/pipeline`, shortName: 'integrationFit', extension: '.json' }, '');
  mkdirSync(join(l4Root, 'organization'), { recursive: true });
  writeFileSync(join(l4Root, 'organization', 'registry.defs.ts'), registrySource);
  try {
    await refreshCanonicalIntegrationFit(project, buyer);
    const written = contents.get(`${project}:4:${buyer}/pipeline:integrationFit.json`);
    const planned = canonicalIntegrationFitText({ l4Root, l1Root }, buyer);
    assert.ok(written);
    assert.equal(planned, written);
    assert.equal(JSON.parse(planned!).asConsumer.length, 1);
  } finally {
    (globalThis as { mls?: unknown }).mls = previous;
  }
});

test('l4_p4_340: a report written before that does not open is never planned for writing', () => {
  const root = mkdtempSync(join(tmpdir(), 'fit-bench-bad-'));
  const l4Root = join(root, 'l4');
  const l1Root = join(root, 'l1');
  const info = { project, level: 4, folder: buyer, shortName: 'integration', extension: '.defs.ts' };
  mkdirSync(join(l4Root, buyer, 'pipeline'), { recursive: true });
  writeFileSync(join(l4Root, buyer, 'integration.defs.ts'), ns4ClassicDefsSource(info, 'integration', {
    schemaVersion: '2026-11-20-ns5-integration-v5',
    moduleName: buyer,
    inbound: [],
    outbound: [],
  }));
  mkdirSync(join(l4Root, 'organization'), { recursive: true });
  writeFileSync(join(l4Root, buyer, 'pipeline', 'integrationFit.json'), '{ "asConsumer": [');
  assert.throws(
    () => canonicalIntegrationFitText({ l4Root, l1Root }, buyer),
    (error: unknown) => error instanceof IntegrationFitPreviousUnreadable && error.moduleName === buyer && error.reason.length > 0,
  );
});
