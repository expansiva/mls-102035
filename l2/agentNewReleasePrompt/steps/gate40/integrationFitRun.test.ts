/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/gate40/integrationFitRun.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { nrpGateAction, nrpIntegrationFit } from '/_102035_/l2/agentNewReleasePrompt/helpers/releaseGate.js';
import { setModuleRoot, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import { NS5_FINALIZE_INTEGRATION_FIT } from '/_102035_/l2/solution/gates/finalize80/contracts.js';
import { checkIntegrationFit, type IntegrationFitModule, type IntegrationFitReport } from '/_102035_/l2/solution/integrationFit.js';
import { readIntegrationFitSiblings, runIntegrationFit } from '/_102035_/l2/solution/integrationFitRun.js';
import type { Ns5SiblingModule } from '/_102035_/l2/solution/ns5Siblings.js';

const MODULES = [
  'comandaRestaurante', 'compras', 'conteudo', 'controleEstoque', 'financeiro', 'mensalidadesAcademia', 'ordenServicio', 'repoHost',
] as const;
type ModuleName = typeof MODULES[number];
const PROJECT = 102035;

function fixture(name: ModuleName): IntegrationFitModule {
  const file = JSON.parse(readFileSync(new URL(`../../../solution/fixtures/integrationFit/${name}.json`, import.meta.url), 'utf8'));
  return { integration: file.integration, entities: file.entities };
}

function registry(except: ModuleName): Ns5SiblingModule[] {
  return MODULES.filter(name => name !== except).map(moduleName => ({ moduleName, roles: [], entities: [], events: [] }));
}

const defs = (name: string, value: unknown) => `export const ${name} = ${JSON.stringify(value)} as const;\n`;

/** The L4 of the modules on a fake Studio index: integration, the ontology index (older form: ids) and one file per entity. */
function installDisk(modules: Partial<Record<ModuleName, IntegrationFitModule>>, json: Array<{ info: Ns5FileInfo; value: unknown }> = []) {
  const previous = (globalThis as any).mls;
  const files: Record<string, any> = {};
  const contents = new Map<string, string>();
  const keyOf = (info: Ns5FileInfo) => `${info.project}:${info.level}:${info.folder || ''}:${info.shortName}${info.extension}`;
  const add = (info: Ns5FileInfo, content: string) => {
    const key = keyOf(info);
    contents.set(key, content);
    files[key] = {
      ...info, status: 'unchanged', versionRef: '1',
      getContent: async () => contents.get(key) || '',
      getValueInfo: async () => ({ content: contents.get(key) || '' }),
    };
  };
  (globalThis as any).mls = { actualProject: PROJECT, stor: { files, getKeyToFile: keyOf } };
  for (const [name, module] of Object.entries(modules) as Array<[ModuleName, IntegrationFitModule]>) {
    add({ project: PROJECT, level: 4, folder: name, shortName: 'integration', extension: '.defs.ts' }, defs('integration', module.integration));
    add(
      { project: PROJECT, level: 4, folder: `${name}/ontology`, shortName: 'index', extension: '.defs.ts' },
      defs('index', { schemaVersion: 'fixture', entities: module.entities.map(entity => entity.entityId) }),
    );
    for (const entity of module.entities) {
      add({ project: PROJECT, level: 4, folder: `${name}/ontology`, shortName: entity.entityId, extension: '.defs.ts' }, defs('entity', entity));
    }
  }
  for (const item of json) add(item.info, JSON.stringify(item.value));
  return { restore: () => { for (const name of MODULES) setModuleRoot(name, null); (globalThis as any).mls = previous; } };
}

function world(): Record<ModuleName, IntegrationFitModule> {
  return Object.fromEntries(MODULES.map(name => [name, fixture(name)])) as Record<ModuleName, IntegrationFitModule>;
}

function pureFit(name: ModuleName, modules: Record<ModuleName, IntegrationFitModule>, previous?: IntegrationFitReport['asConsumer']): IntegrationFitReport {
  const siblings: Record<string, IntegrationFitModule | null> = {};
  for (const other of MODULES) if (other !== name) siblings[other] = modules[other];
  return checkIntegrationFit({ moduleName: name, module: modules[name], siblings, catalogConnectionIds: ['cm', 'platform'], previous });
}

void test('the siblings are read from the L4 on the index; a sibling with no L4 is null', async () => {
  const modules = world();
  const disk = installDisk({ compras: modules.compras, financeiro: modules.financeiro });
  try {
    const read = await readIntegrationFitSiblings([
      { moduleName: 'compras', roles: [], entities: [], events: [] },
      { moduleName: 'financeiro', roles: [], entities: [], events: [] },
      { moduleName: 'comandaRestaurante', roles: [], entities: [], events: [] },
    ]);
    assert.deepEqual(Object.keys(read).sort(), ['comandaRestaurante', 'compras', 'financeiro']);
    assert.equal(read.comandaRestaurante, null);
    assert.deepEqual(read.compras, modules.compras);
    assert.deepEqual(read.financeiro?.integration, modules.financeiro.integration);
  } finally { disk.restore(); }
});

void test('the run gives the same fit as the pure check over the same L4, and reports no previous file', async () => {
  const modules = world();
  const disk = installDisk(modules);
  try {
    for (const name of ['controleEstoque', 'financeiro', 'conteudo'] as const) {
      const run = await runIntegrationFit({ moduleName: name, module: modules[name], siblings: registry(name), previousFiles: [] });
      assert.ok(run);
      assert.equal(run.previous, null);
      assert.equal(JSON.stringify(run.fit), JSON.stringify(pureFit(name, modules)));
    }
  } finally { disk.restore(); }
});

void test('the previous file keeps confirmed by key, read from the first file that exists', async () => {
  const modules = world();
  const first = pureFit('financeiro', modules);
  const stored = { ...first, asConsumer: first.asConsumer.map(item => ({ ...item, state: 'confirmed' as const })) };
  const other: Ns5FileInfo = { project: PROJECT, level: 4, folder: 'financeiro/tobe/plan/pipeline', shortName: 'integrationFit', extension: '.json' };
  const canonical: Ns5FileInfo = { project: PROJECT, level: 4, folder: 'financeiro/pipeline', shortName: 'integrationFit', extension: '.json' };
  const disk = installDisk(modules, [{ info: canonical, value: stored }]);
  try {
    const run = await runIntegrationFit({ moduleName: 'financeiro', module: modules.financeiro, siblings: registry('financeiro'), previousFiles: [other, canonical] });
    assert.ok(run?.previous);
    assert.deepEqual(run.fit.asConsumer.map(item => item.state), ['confirmed', 'confirmed', 'confirmed']);
    const stale = await runIntegrationFit({ moduleName: 'financeiro', module: modules.financeiro, siblings: registry('financeiro'), previousFiles: [other] });
    assert.equal(stale?.previous, null);
    assert.deepEqual(stale?.fit.asConsumer.map(item => item.state), ['open', 'open', 'open']);
  } finally { disk.restore(); }
});

void test('a failure to read is logged and the run returns null; it never throws', async () => {
  const modules = world();
  const disk = installDisk(modules);
  const originalError = console.error;
  const logged: unknown[][] = [];
  console.error = (...args: unknown[]) => { logged.push(args); };
  try {
    const broken = { ...modules.financeiro, integration: null } as unknown as IntegrationFitModule;
    const run = await runIntegrationFit({ moduleName: 'financeiro', module: broken, siblings: registry('financeiro'), previousFiles: [] });
    assert.equal(run, null);
    assert.ok(logged.some(args => String(args[0]).includes('could not be run')));
  } finally {
    console.error = originalError;
    disk.restore();
  }
});

void test('gate: a New Release of the producer gives compras the field, and the consumer turns ok in a recompute', async () => {
  const modules = world();
  // The consumer already points at the field it expects the producer to publish.
  for (const inbound of modules.controleEstoque.integration.inbound) {
    for (const map of inbound.maps || []) if (map.field === 'StockMovement.productId') map.from = 'Recebimento.produtoId';
  }
  const disk = installDisk(modules);
  try {
    const siblings = registry('compras');
    const before = await runIntegrationFit({ moduleName: 'compras', module: modules.compras, siblings, previousFiles: [] });
    assert.ok(before);
    assert.equal(before.fit.asProducer[0].consumers[0].unmet.includes('StockMovement.productId'), true);

    const candidate = structuredClone(modules.compras);
    const receipt = candidate.entities.find(entity => entity.entityId === 'Recebimento');
    assert.ok(receipt && 'record' in receipt);
    (receipt.record.fields as Record<string, unknown>).produtoId = { type: 'record', to: ['Produto'], required: true, title: 'Product' };
    const after = await runIntegrationFit({ moduleName: 'compras', module: candidate, siblings, previousFiles: [] });
    assert.ok(after);
    assert.deepEqual(after.fit.asProducer[0].consumers, [{
      moduleName: 'controleEstoque',
      inboundId: 'entradaEstoqueRegistrada',
      unmet: ['StockMovement.movementType'],
    }]);
    const gate = nrpIntegrationFit(after);
    assert.equal(gate.write, true);
    assert.deepEqual(gate.warnings, [], 'compras has no arrival from a sibling: nothing of its own to warn');

    // What the consumer's next fit says against the candidate of the producer (its own file is not written here).
    const consumer = checkIntegrationFit({
      moduleName: 'controleEstoque',
      module: modules.controleEstoque,
      siblings: { compras: candidate },
    });
    const productId = consumer.asConsumer[0].needs.find(need => need.field === 'StockMovement.productId');
    assert.equal(productId?.status, 'ok');
  } finally { disk.restore(); }
});

void test('gate: the warnings of the candidate are not errors; the gate action stays write and the repair never sees them', async () => {
  const modules = world();
  const disk = installDisk(modules);
  try {
    const run = await runIntegrationFit({ moduleName: 'financeiro', module: modules.financeiro, siblings: registry('financeiro'), previousFiles: [] });
    assert.ok(run);
    const gate = nrpIntegrationFit(run);
    assert.ok(gate.warnings.length > 0);
    assert.ok(gate.warnings.every(issue => issue.code === NS5_FINALIZE_INTEGRATION_FIT));
    // The gate list is the errors alone: it is empty here, so the action is write, and a warning has no way into it.
    assert.deepEqual(nrpGateAction([], ['integration'], []), { action: 'write', kind: null, reason: '' });
    assert.equal(gate.write, true);
    assert.equal(JSON.stringify(gate.fit), JSON.stringify(pureFit('financeiro', modules)));
  } finally { disk.restore(); }
});

void test('gate: a module with no sibling relation writes no fit and has no warning', async () => {
  const modules = world();
  const disk = installDisk({ comandaRestaurante: modules.comandaRestaurante });
  try {
    const run = await runIntegrationFit({ moduleName: 'comandaRestaurante', module: modules.comandaRestaurante, siblings: [], previousFiles: [] });
    assert.ok(run);
    assert.deepEqual(run.fit.asConsumer, []);
    assert.ok(run.fit.asProducer.length > 0 && run.fit.asProducer.every(row => row.consumers.length === 0));
    const gate = nrpIntegrationFit(run);
    assert.deepEqual(gate.warnings, []);
    assert.equal(gate.write, false);
  } finally { disk.restore(); }
});
