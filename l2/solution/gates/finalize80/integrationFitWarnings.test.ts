/// <mls fileReference="_102035_/l2/solution/gates/finalize80/integrationFitWarnings.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  buildNs5FinalizeReport,
  NS5_FINALIZE_INTEGRATION_FIT,
  NS5_ORACLE_CHECK_IDS,
  type Ns5FinalizeReport,
} from '/_102035_/l2/solution/gates/finalize80/contracts.js';
import { runNs5Oracle } from '/_102035_/l2/solution/gates/finalize80/gate.js';
import {
  integrationFitWarnings,
  shouldWriteIntegrationFit,
  withIntegrationFitWarnings,
} from '/_102035_/l2/solution/gates/finalize80/integrationFitWarnings.js';
import {
  checkIntegrationFit,
  type IntegrationFitModule,
  type IntegrationFitReport,
} from '/_102035_/l2/solution/integrationFit.js';
import { loadNs5OracleSources } from '/_102035_/l2/solution/testing/ns5RealFixtures.test.js';

const MODULES = [
  'comandaRestaurante', 'compras', 'conteudo', 'controleEstoque', 'financeiro', 'mensalidadesAcademia', 'ordenServicio', 'repoHost',
] as const;
type ModuleName = typeof MODULES[number];

function load(name: ModuleName): IntegrationFitModule {
  const file = JSON.parse(readFileSync(new URL(`../../fixtures/integrationFit/${name}.json`, import.meta.url), 'utf8'));
  return { integration: file.integration, entities: file.entities };
}

function fit(name: ModuleName): IntegrationFitReport {
  const siblings: Record<string, IntegrationFitModule | null> = {};
  for (const other of MODULES) if (other !== name) siblings[other] = load(other);
  return checkIntegrationFit({ moduleName: name, module: load(name), siblings, catalogConnectionIds: ['cm', 'platform'] });
}

/** A passed oracle report of a real module: the base the fit warnings are added to. */
function oracleReport(): { sources: ReturnType<typeof loadNs5OracleSources>; report: Ns5FinalizeReport } {
  const sources = loadNs5OracleSources('comandaRestaurante5');
  return { sources, report: runNs5Oracle(sources) };
}

void test('golden: a module with no sibling arrival keeps the oracle report byte for byte, and writes no fit', () => {
  const { sources, report } = oracleReport();
  assert.equal(report.finalStatus, 'passed');
  const own = checkIntegrationFit({
    moduleName: sources.module.moduleName,
    module: { integration: sources.integration, entities: sources.entities.map(entity => entity.source) },
    siblings: {},
    catalogConnectionIds: ['cm', 'platform'],
  });
  assert.deepEqual(own.asConsumer, []);
  assert.deepEqual(integrationFitWarnings(own), []);
  const merged = withIntegrationFitWarnings(report, own);
  assert.equal(merged, report);
  assert.equal(JSON.stringify(merged), JSON.stringify(report));
  assert.equal(shouldWriteIntegrationFit(own, null), false);
});

void test('golden: a producer with no consumer in the organization writes no fit either', () => {
  assert.equal(shouldWriteIntegrationFit(fit('comandaRestaurante'), null), true, 'financeiro consumes it');
  const lone = checkIntegrationFit({ moduleName: 'comandaRestaurante', module: load('comandaRestaurante'), siblings: {} });
  assert.deepEqual(lone.asConsumer, []);
  assert.ok(lone.asProducer.length > 0 && lone.asProducer.every(row => row.consumers.length === 0));
  assert.equal(shouldWriteIntegrationFit(lone, null), false);
  assert.equal(shouldWriteIntegrationFit(lone, []), true, 'a file written before is rewritten, so a stale pending does not stay');
});

void test('one warning per need that is not ok, never an error, and the status does not change', () => {
  const { report } = oracleReport();
  for (const name of ['controleEstoque', 'financeiro', 'conteudo'] as const) {
    const own = fit(name);
    const pending = own.asConsumer.flatMap(row => row.needs.filter(need => need.status !== 'ok').map(need => `${row.key} ${need.field}: ${need.status}.`));
    assert.ok(pending.length > 0, name);
    const extra = integrationFitWarnings(own);
    const arrivals = extra.filter(issue => issue.path.startsWith('integration.inbound.'));
    assert.deepEqual(arrivals.map(issue => issue.message), pending);
    assert.ok(arrivals.every(issue => issue.code === NS5_FINALIZE_INTEGRATION_FIT && issue.checkId === 'I11'));
    assert.ok(extra.every(issue => issue.code === NS5_FINALIZE_INTEGRATION_FIT && issue.checkId === 'I11'));

    const merged = withIntegrationFitWarnings(report, own);
    assert.equal(merged.finalStatus, report.finalStatus);
    assert.deepEqual(merged.errors, report.errors);
    assert.deepEqual(merged.warnings, [...report.warnings, ...extra]);
    assert.deepEqual(merged.counts, report.counts);
    assert.deepEqual(merged.checks.map(check => check.checkId), [...NS5_ORACLE_CHECK_IDS]);
    assert.equal(merged.checks.find(check => check.checkId === 'I11')?.status, 'warned');
    for (const check of merged.checks) {
      if (check.checkId === 'I11') continue;
      assert.deepEqual(check, report.checks.find(item => item.checkId === check.checkId));
    }
  }
});

void test('the expected warnings of the measured cases', () => {
  const messages = (name: ModuleName) => integrationFitWarnings(fit(name)).map(issue => issue.message);
  assert.ok(messages('controleEstoque').includes('compras.entradaEstoqueRegistrada StockMovement.productId: noSource.'));
  assert.ok(messages('financeiro').includes('mensalidadesAcademia.mensalidadeGerada Titulo.pagadorId: noSource.'));
  assert.ok(messages('financeiro').includes('ordenServicio.ordenEntregada Titulo.vencimento: noSource.'));
  assert.equal(messages('financeiro').includes('ordenServicio.ordenEntregada Titulo.pagadorId: noSource.'), false);
  assert.ok(messages('financeiro').includes('comandaRestaurante.comandaFechada Titulo.pagadorId: noSource.'));
  assert.ok(messages('financeiro').includes('comandaRestaurante.comandaFechada Titulo.vencimento: noSource.'));
  assert.deepEqual(messages('conteudo'), ['github.repositoryChanged github.repositoryChanged: noSystem.']);
});

void test('a failed report stays failed with the same errors; only warnings are added', () => {
  const failed = buildNs5FinalizeReport(
    'financeiro',
    [{ checkId: 'I3', code: 'NS5_FINALIZE_I3', path: 'access', message: 'no grant' }],
    [],
    { actors: 1, journeys: 1, entities: 1, rules: 0, processes: 0, grants: 0 },
  );
  const merged = withIntegrationFitWarnings(failed, fit('financeiro'));
  assert.equal(merged.finalStatus, 'failed');
  assert.deepEqual(merged.errors, failed.errors);
  assert.ok(merged.warnings.length > 0);
  assert.equal(merged.checks.find(check => check.checkId === 'I3')?.status, 'failed');
});

void test('a fit with every need ok adds no warning and returns the same report', () => {
  const { report } = oracleReport();
  const clean: IntegrationFitReport = {
    ...fit('conteudo'),
    asConsumer: [{
      key: 'x.y', inboundId: 'y', from: 'x', event: 'y', producer: 'present',
      needs: [{ field: 'E.a', from: 'F.a', status: 'ok' }], state: 'ok',
    }],
  };
  assert.deepEqual(integrationFitWarnings(clean), []);
  assert.equal(withIntegrationFitWarnings(report, clean), report);
  assert.equal(shouldWriteIntegrationFit(clean, null), true);
});

void test('l4_p4_415: a handled need warns nothing; a name that is gone says the name and the record published', () => {
  const report: IntegrationFitReport = {
    ...fit('conteudo'),
    asConsumer: [{
      key: 'x.y', inboundId: 'y', from: 'x', event: 'y', producer: 'present', state: 'open',
      needs: [
        { field: 'A.b', from: '', status: 'handled', value: 'Someone completes it.' },
        { field: 'A.c', from: 'Old.name', status: 'staleSource', published: 'New' },
      ],
    }],
  };
  assert.deepEqual(integrationFitWarnings(report).map(issue => issue.message), [
    'x.y A.c: staleSource. maps names Old.name, which is not in the record New that x publishes.',
  ]);
});

