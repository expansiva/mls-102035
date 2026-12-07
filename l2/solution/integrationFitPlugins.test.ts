/// <mls fileReference="_102035_/l2/solution/integrationFitPlugins.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { buildNs5FinalizeReport, NS5_FINALIZE_INTEGRATION_FIT } from '/_102035_/l2/solution/gates/finalize80/contracts.js';
import { integrationFitWarnings, withIntegrationFitWarnings } from '/_102035_/l2/solution/gates/finalize80/integrationFitWarnings.js';
import {
  checkIntegrationFit,
  type IntegrationFitModule,
  type IntegrationFitPlugin,
  type IntegrationFitReport,
} from '/_102035_/l2/solution/integrationFit.js';
import { integrationFitPreviousInput } from '/_102035_/l2/solution/integrationFitRun.js';

const MODULES = [
  'comandaRestaurante', 'compras', 'conteudo', 'controleEstoque', 'financeiro', 'mensalidadesAcademia', 'ordenServicio', 'repoHost',
] as const;
type ModuleName = typeof MODULES[number];

function load(name: ModuleName): IntegrationFitModule {
  const file = JSON.parse(readFileSync(new URL(`./fixtures/integrationFit/${name}.json`, import.meta.url), 'utf8'));
  return { integration: file.integration, entities: file.entities };
}

function fit(
  name: ModuleName,
  extra: { previousPlugins?: IntegrationFitPlugin[]; isPluginImplemented?: (pluginId: string) => boolean } = {},
): IntegrationFitReport {
  const siblings: Record<string, IntegrationFitModule | null> = {};
  for (const other of MODULES) if (other !== name) siblings[other] = load(other);
  return checkIntegrationFit({ moduleName: name, module: load(name), siblings, catalogConnectionIds: ['cm', 'platform'], ...extra });
}

void test('a module that declares no plugin keeps the report without a plugins key', () => {
  for (const name of MODULES) {
    if (name === 'financeiro') continue;
    const report = fit(name);
    assert.equal(Object.hasOwn(report, 'plugins'), false, name);
    assert.deepEqual(Object.keys(report), ['schemaVersion', 'moduleName', 'asConsumer', 'asProducer']);
  }
});

void test('an unimplemented plugin is one unavailable line with the usedBy from L4', () => {
  const report = fit('financeiro');
  assert.deepEqual(report.plugins, [{
    pluginId: 'stripe',
    usedBy: ['receberTitulo.registrarRecebimento', 'pagarTitulo.pagarComCartao'],
    status: 'unavailable',
    state: 'open',
  }]);
});

void test('an implemented plugin is ok and adds no warning', () => {
  const report = fit('financeiro', { isPluginImplemented: () => true });
  assert.deepEqual(report.plugins, [{
    pluginId: 'stripe',
    usedBy: ['receberTitulo.registrarRecebimento', 'pagarTitulo.pagarComCartao'],
    status: 'ok',
    state: 'ok',
  }]);
  assert.equal(integrationFitWarnings(report).some(issue => issue.path.startsWith('integration.plugins.')), false);
});

void test('a declined plugin stays declined and the warning goes away; undone, both come back', () => {
  const open = fit('financeiro');
  const stored: IntegrationFitPlugin = { ...open.plugins![0], state: 'declined' };
  const carried = integrationFitPreviousInput({ asConsumer: open.asConsumer, plugins: [stored] });
  assert.deepEqual(carried.previousPlugins, [stored]);

  const declined = fit('financeiro', { previousPlugins: carried.previousPlugins });
  assert.equal(declined.plugins?.[0].state, 'declined');
  assert.equal(declined.plugins?.[0].status, 'unavailable');
  assert.equal(integrationFitWarnings(declined).some(issue => issue.message.includes('stripe')), false);

  const undone = fit('financeiro', { previousPlugins: [{ ...stored, state: 'open' }] });
  assert.equal(undone.plugins?.[0].state, 'open');
  assert.equal(integrationFitWarnings(undone).some(issue => issue.message === 'stripe: unavailable.'), true);
});

void test('the finalize warning cites the plugin and does not block', () => {
  const base = buildNs5FinalizeReport('financeiro', [], [], { actors: 1, journeys: 1, entities: 1, rules: 0, processes: 0, grants: 0 });
  assert.equal(base.finalStatus, 'passed');
  const merged = withIntegrationFitWarnings(base, fit('financeiro'));
  const plugin = merged.warnings.find(issue => issue.path === 'integration.plugins.stripe');
  assert.ok(plugin);
  assert.equal(plugin.code, NS5_FINALIZE_INTEGRATION_FIT);
  assert.equal(plugin.checkId, 'I11');
  assert.equal(plugin.message, 'stripe: unavailable.');
  assert.equal(merged.finalStatus, 'passed');
  assert.deepEqual(merged.errors, []);
});
