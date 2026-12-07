/// <mls fileReference="_102035_/l2/solution/integrationFitFixedValues.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { setModuleRoot, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import { type IntegrationFitModule } from '/_102035_/l2/solution/integrationFit.js';
import {
  fixedValuesByConsumes,
  readArrivalFixedValues,
  readIntegrationFitFixedValues,
} from '/_102035_/l2/solution/integrationFitFixedValues.js';
import { runIntegrationFit } from '/_102035_/l2/solution/integrationFitRun.js';
import type { Ns5OntologyAnyEntity } from '/_102035_/l2/solution/types.js';

const PROJECT = 102035;
const BUYER = 'buyer';
const OTHER = 'other';
const SELLER = 'seller';
const CONSUMES = `${SELLER}.published`;
const FILLED = 'Item.filled';
const OPEN = 'Item.open';

function entity(moduleName: string): Ns5OntologyAnyEntity {
  return {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1',
    moduleName,
    entityId: 'Item',
    kind: 'entity',
    class: 'event',
    title: 'Item',
    description: '',
    displayField: 'kept',
    record: {
      fields: {
        kept: { type: 'string', required: true },
        filled: { type: 'string', required: true },
        open: { type: 'string', required: true },
      },
    },
    relationships: {},
    capabilities: {},
    rules: [],
    storage: { target: 'moduleDatabase', table: 'Item' },
  } as Ns5OntologyAnyEntity;
}

function moduleOf(moduleName: string): IntegrationFitModule {
  const outbound = moduleName === SELLER;
  return {
    integration: {
      schemaVersion: '2026-11-20-ns5-integration-v5',
      moduleName,
      inbound: outbound ? [] : [{
        id: 'arrival',
        kind: 'event',
        from: SELLER,
        event: 'published',
        description: '',
        entityRefs: [],
        entityEffects: [{ entityId: 'Item', effects: ['create'] }],
        maps: [
          { field: 'Item.kept', from: 'Record.name' },
          { field: FILLED, from: '' },
          { field: OPEN, from: '' },
        ],
      }],
      outbound: outbound ? [{
        id: 'out',
        kind: 'event',
        event: 'published',
        on: 'Record.create',
        description: '',
        entityRefs: ['Record'],
      }] : [],
    },
    entities: outbound
      ? [{ ...entity(SELLER), entityId: 'Record', record: { fields: { name: { type: 'string', required: true } } } } as Ns5OntologyAnyEntity]
      : [entity(moduleName)],
  } as IntegrationFitModule;
}

const defs = (name: string, value: unknown) => `export const ${name} = ${JSON.stringify(value)} as const;\n`;

function installDisk(json: Array<{ info: Ns5FileInfo; content: string }>, modules: readonly string[]) {
  const previous = (globalThis as { mls?: unknown }).mls;
  const files: Record<string, unknown> = {};
  const keyOf = (info: Ns5FileInfo) => `${info.project}:${info.level}:${info.folder || ''}:${info.shortName}${info.extension}`;
  const add = (info: Ns5FileInfo, content: string) => {
    const key = keyOf(info);
    files[key] = {
      ...info, status: 'unchanged', versionRef: '1',
      getContent: async () => content,
      getValueInfo: async () => ({ content }),
    };
  };
  (globalThis as { mls?: unknown }).mls = { actualProject: PROJECT, stor: { files, getKeyToFile: keyOf } };
  for (const name of modules) {
    const module = moduleOf(name);
    add({ project: PROJECT, level: 4, folder: name, shortName: 'integration', extension: '.defs.ts' }, defs('integration', module.integration));
    add(
      { project: PROJECT, level: 4, folder: `${name}/ontology`, shortName: 'index', extension: '.defs.ts' },
      defs('index', { schemaVersion: 'fixture', entities: module.entities.map(item => item.entityId) }),
    );
    for (const item of module.entities) {
      add({ project: PROJECT, level: 4, folder: `${name}/ontology`, shortName: item.entityId, extension: '.defs.ts' }, defs('entity', item));
    }
  }
  for (const item of json) add(item.info, item.content);
  return {
    restore: () => {
      for (const name of modules) setModuleRoot(name, null);
      (globalThis as { mls?: unknown }).mls = previous;
    },
  };
}

function reportFile(moduleName: string): Ns5FileInfo {
  return { project: PROJECT, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'report', extension: '.json' };
}

async function logged(run: () => Promise<void>): Promise<string[]> {
  const original = console.error;
  const lines: string[] = [];
  console.error = (...args: unknown[]) => { lines.push(args.map(String).join(' ')); };
  try {
    await run();
    return lines;
  } finally {
    console.error = original;
  }
}

void test('arrivalValues become values by consumes and by field', () => {
  assert.deepEqual(fixedValuesByConsumes({
    arrivalValues: [
      { consumes: CONSUMES, field: FILLED, value: 'set' },
      { consumes: CONSUMES, field: OPEN, value: 'later' },
      { consumes: 'nope', field: 1, value: 'skip' },
    ],
  }), { [CONSUMES]: { [FILLED]: 'set', [OPEN]: 'later' } });
  assert.equal(fixedValuesByConsumes({ outcome: 'complete' }), null);
  assert.equal(fixedValuesByConsumes({ arrivalValues: 'no' }), null);
  assert.deepEqual(fixedValuesByConsumes({ arrivalValues: [] }), {});
});

void test('a missing report or a missing key is empty and silent; an unreadable report or a non-list is empty and logged', async () => {
  const absent = installDisk([], [BUYER]);
  try {
    const lines = await logged(async () => {
      assert.deepEqual(await readArrivalFixedValues(BUYER), {});
      assert.deepEqual(await readArrivalFixedValues('absent'), {});
    });
    assert.deepEqual(lines, []);
  } finally {
    absent.restore();
  }

  const noKey = installDisk([
    { info: reportFile(BUYER), content: JSON.stringify({ outcome: 'complete' }) },
  ], [BUYER]);
  try {
    const lines = await logged(async () => {
      assert.deepEqual(await readArrivalFixedValues(BUYER), {});
    });
    assert.deepEqual(lines, []);
  } finally {
    noKey.restore();
  }

  const broken = installDisk([{ info: reportFile(BUYER), content: '{' }], [BUYER]);
  try {
    const lines = await logged(async () => {
      assert.deepEqual(await readArrivalFixedValues(BUYER), {});
    });
    assert.ok(lines.some(line => line.includes('could not be read')));
  } finally {
    broken.restore();
  }

  const notAList = installDisk([
    { info: reportFile(BUYER), content: JSON.stringify({ arrivalValues: 'no' }) },
  ], [BUYER]);
  try {
    const lines = await logged(async () => {
      assert.deepEqual(await readArrivalFixedValues(BUYER), {});
    });
    assert.ok(lines.some(line => line.includes('not a list')));
  } finally {
    notAList.restore();
  }
});

void test('the run reads the module and the siblings and passes the values, without mixing two consumers', async () => {
  const disk = installDisk([
    { info: reportFile(BUYER), content: JSON.stringify({ arrivalValues: [{ consumes: CONSUMES, field: FILLED, value: 'from-buyer' }] }) },
    { info: reportFile(OTHER), content: JSON.stringify({ arrivalValues: [{ consumes: CONSUMES, field: OPEN, value: 'from-other' }] }) },
  ], [BUYER, OTHER, SELLER]);
  try {
    const buyerRun = await runIntegrationFit({
      moduleName: BUYER,
      module: moduleOf(BUYER),
      siblings: [{ moduleName: SELLER, roles: [], entities: [], events: [] }],
      previousFiles: [],
    });
    assert.ok(buyerRun);
    const filled = buyerRun.fit.asConsumer[0]?.needs.find(need => need.field === FILLED);
    assert.equal(filled?.status, 'fixedValue');
    assert.equal(filled?.value, 'from-buyer');
    const open = buyerRun.fit.asConsumer[0]?.needs.find(need => need.field === OPEN);
    assert.equal(open?.status, 'noSource');

    const sellerRun = await runIntegrationFit({
      moduleName: SELLER,
      module: moduleOf(SELLER),
      siblings: [
        { moduleName: BUYER, roles: [], entities: [], events: [] },
        { moduleName: OTHER, roles: [], entities: [], events: [] },
      ],
      previousFiles: [],
    });
    assert.ok(sellerRun);
    const byName = Object.fromEntries(sellerRun.fit.asProducer[0].consumers.map(item => [item.moduleName, item.unmet]));
    assert.deepEqual(byName[BUYER], [OPEN]);
    assert.deepEqual(byName[OTHER], [FILLED]);
  } finally {
    disk.restore();
  }
});

void test('readIntegrationFitFixedValues keeps only modules that resolved a value', async () => {
  const disk = installDisk([
    { info: reportFile(BUYER), content: JSON.stringify({ arrivalValues: [{ consumes: CONSUMES, field: FILLED, value: 'set' }] }) },
  ], [BUYER, SELLER]);
  try {
    const lines = await logged(async () => {
      assert.deepEqual(await readIntegrationFitFixedValues([BUYER, SELLER]), {
        [BUYER]: { [CONSUMES]: { [FILLED]: 'set' } },
      });
    });
    assert.deepEqual(lines, []);
  } finally {
    disk.restore();
  }
});
