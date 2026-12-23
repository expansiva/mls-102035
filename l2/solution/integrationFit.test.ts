/// <mls fileReference="_102035_/l2/solution/integrationFit.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  checkIntegrationFit,
  INTEGRATION_FIT_SCHEMA_VERSION,
  publishedRecordOf,
  type IntegrationFitModule,
  type IntegrationFitPrevious,
  type IntegrationFitReport,
} from '/_102035_/l2/solution/integrationFit.js';

/**
 * Fixtures: the L4 of the modules involved, read from the generated project on 05/12 and cut to the integration
 * artifact plus the entities the check reads. The `maps` of the four sibling arrivals were written by hand from
 * what the code measured (needs x offers), `""` where the producer has no such data.
 */
const MODULES = [
  'comandaRestaurante', 'compras', 'conteudo', 'controleEstoque', 'financeiro', 'mensalidadesAcademia', 'ordenServicio', 'repoHost',
] as const;
type ModuleName = typeof MODULES[number];

function load(name: ModuleName): IntegrationFitModule {
  const file = JSON.parse(readFileSync(new URL(`./fixtures/integrationFit/${name}.json`, import.meta.url), 'utf8'));
  return { integration: file.integration, entities: file.entities };
}

function world(): Record<ModuleName, IntegrationFitModule> {
  return Object.fromEntries(MODULES.map(name => [name, load(name)])) as Record<ModuleName, IntegrationFitModule>;
}

function fit(
  name: ModuleName,
  modules: Record<ModuleName, IntegrationFitModule> = world(),
  extra: { previous?: IntegrationFitPrevious[] } = {},
): IntegrationFitReport {
  const siblings: Record<string, IntegrationFitModule | null> = {};
  for (const other of MODULES) if (other !== name) siblings[other] = modules[other];
  return checkIntegrationFit({
    moduleName: name,
    module: modules[name],
    siblings,
    catalogConnectionIds: ['cm', 'platform'],
    previous: extra.previous,
  });
}

function row(report: IntegrationFitReport, key: string) {
  const found = report.asConsumer.find(item => item.key === key);
  assert.ok(found, `row ${key} not found in ${report.asConsumer.map(item => item.key).join(', ')}`);
  return found;
}

function statuses(report: IntegrationFitReport, key: string): Record<string, string> {
  return Object.fromEntries(row(report, key).needs.map(need => [need.field, need.status]));
}

function inboundOf(modules: Record<ModuleName, IntegrationFitModule>, name: ModuleName, id: string) {
  const found = modules[name].integration.inbound.find(item => item.id === id);
  assert.ok(found, `inbound ${id} not found in ${name}`);
  return found;
}

void test('the fixtures carry the hand-written maps on the four sibling arrivals', () => {
  const modules = world();
  for (const [name, id] of [
    ['controleEstoque', 'entradaEstoqueRegistrada'],
    ['financeiro', 'comandaFechada'],
    ['financeiro', 'mensalidadeGerada'],
    ['financeiro', 'ordenEntregada'],
  ] as const) {
    assert.ok((inboundOf(modules, name, id).maps || []).length > 0, `${name}.${id} has no maps`);
  }
});

void test('case 1: controleEstoque from compras: the product has no source, the rest is ok', () => {
  const report = fit('controleEstoque');
  assert.equal(report.schemaVersion, INTEGRATION_FIT_SCHEMA_VERSION);
  assert.equal(report.moduleName, 'controleEstoque');
  const found = row(report, 'compras.entradaEstoqueRegistrada');
  assert.equal(found.producer, 'present');
  assert.equal(found.inboundId, 'entradaEstoqueRegistrada');
  assert.equal(found.from, 'compras');
  assert.equal(found.event, 'entradaEstoqueRegistrada');
  assert.equal(found.state, 'open');
  assert.deepEqual(statuses(report, found.key), {
    'StockMovement.details.quantity': 'ok',
    'StockMovement.movementType': 'noSource',
    'StockMovement.occurredAt': 'ok',
    'StockMovement.productId': 'noSource',
  });
  assert.equal(found.needs.find(need => need.field === 'StockMovement.productId')?.from, '');
  assert.equal(found.needs.find(need => need.field === 'StockMovement.occurredAt')?.from, 'Recebimento.dataRecebimento');
});

void test('case 2: financeiro from mensalidadesAcademia: the payer has no source', () => {
  const report = fit('financeiro');
  const key = 'mensalidadesAcademia.mensalidadeGerada';
  assert.equal(row(report, key).producer, 'present');
  const need = row(report, key).needs.find(item => item.field === 'Titulo.pagadorId');
  assert.equal(need?.status, 'noSource');
  assert.equal(statuses(report, key)['Titulo.vencimento'], 'ok');
  assert.equal(statuses(report, key)['Titulo.details.valor'], 'ok');
  assert.equal(row(report, key).state, 'open');
});

void test('case 3: financeiro from ordenServicio: the payer is ok (the person of the master record), the due date has no source', () => {
  const report = fit('financeiro');
  const key = 'ordenServicio.ordenEntregada';
  assert.equal(row(report, key).producer, 'present');
  const payer = row(report, key).needs.find(item => item.field === 'Titulo.pagadorId');
  assert.equal(payer?.status, 'ok');
  assert.equal(payer?.from, 'OrdenServicio.clienteId');
  const due = row(report, key).needs.find(item => item.field === 'Titulo.vencimento');
  assert.equal(due?.status, 'noSource');
  assert.equal(row(report, key).state, 'open');
});

void test('case 4: financeiro from comandaRestaurante: payer and due date have no source', () => {
  const report = fit('financeiro');
  const key = 'comandaRestaurante.comandaFechada';
  assert.equal(row(report, key).producer, 'present');
  const found = statuses(report, key);
  assert.equal(found['Titulo.pagadorId'], 'noSource');
  assert.equal(found['Titulo.vencimento'], 'noSource');
  assert.equal(found['Titulo.details.valor'], 'ok');
});

void test('financeiro: the needs are the required, not derived, not system-filled leaves of the entities the arrival creates', () => {
  const report = fit('financeiro');
  for (const key of ['comandaRestaurante.comandaFechada', 'mensalidadesAcademia.mensalidadeGerada', 'ordenServicio.ordenEntregada']) {
    assert.deepEqual(row(report, key).needs.map(need => need.field), [
      'Titulo.details.valor',
      'Titulo.origem',
      'Titulo.pagadorId',
      'Titulo.vencimento',
    ]);
    // The arrival also creates Pagador, a role: it is the MDM record and gives no need of its own (Titulo.pagadorId points at it).
    assert.equal(row(report, key).needs.some(need => need.field.startsWith('Pagador.')), false);
  }
  assert.deepEqual(report.asConsumer.map(item => item.key), [
    'comandaRestaurante.comandaFechada',
    'mensalidadesAcademia.mensalidadeGerada',
    'ordenServicio.ordenEntregada',
  ]);
});

void test('case 5: conteudo serves a webhook of a system only repoHost declares: noSystem', () => {
  const report = fit('conteudo');
  const found = row(report, 'github.repositoryChanged');
  assert.equal(found.from, 'repoHost');
  assert.equal(found.event, 'repositoryChanged');
  assert.deepEqual(found.needs, [{ field: 'github.repositoryChanged', from: '', status: 'noSystem' }]);
  assert.equal(found.state, 'open');
  assert.deepEqual(report.asConsumer.map(item => item.key), ['github.repositoryChanged']);
});

void test('noSystem is not raised for the module that declares the system, nor for a platform catalog system', () => {
  assert.deepEqual(fit('repoHost').asConsumer, []);
  const modules = world();
  modules.conteudo.integration = {
    ...modules.conteudo.integration,
    connections: [
      ...(modules.conteudo.integration.connections || []),
      { connectionId: 'cm', operationId: 'somethingServed', direction: 'serve', usedBy: ['x'], description: 'x' },
    ],
  };
  assert.deepEqual(fit('conteudo', modules).asConsumer.map(item => item.key), ['github.repositoryChanged']);
});

void test('proof (i): without maps the same arrivals come out notMapped, with no error', () => {
  const modules = world();
  for (const [name, id] of [
    ['controleEstoque', 'entradaEstoqueRegistrada'],
    ['financeiro', 'comandaFechada'],
    ['financeiro', 'mensalidadeGerada'],
    ['financeiro', 'ordenEntregada'],
  ] as const) {
    delete inboundOf(modules, name, id).maps;
  }
  for (const name of ['controleEstoque', 'financeiro'] as const) {
    const report = fit(name, modules);
    assert.ok(report.asConsumer.length > 0);
    for (const item of report.asConsumer) {
      assert.equal(item.producer, 'present');
      assert.equal(item.state, 'open');
      assert.ok(item.needs.length > 0);
      assert.ok(item.needs.every(need => need.status === 'notMapped' && need.from === ''));
    }
  }
});

void test('a field with no row in maps is notMapped, while the other rows keep their status', () => {
  const modules = world();
  const inbound = inboundOf(modules, 'controleEstoque', 'entradaEstoqueRegistrada');
  inbound.maps = (inbound.maps || []).filter(item => item.field !== 'StockMovement.occurredAt');
  assert.equal(statuses(fit('controleEstoque', modules), 'compras.entradaEstoqueRegistrada')['StockMovement.occurredAt'], 'notMapped');
  assert.equal(statuses(fit('controleEstoque', modules), 'compras.entradaEstoqueRegistrada')['StockMovement.details.quantity'], 'ok');
});

void test('proof (ii): a module with no arrival from a sibling has asConsumer []', () => {
  const report = fit('comandaRestaurante');
  assert.deepEqual(report.asConsumer, []);
  assert.deepEqual(report.asProducer.map(item => item.outboundId), ['comandaFechada', 'itemCancelado']);
});

void test('as producer: the consumers of each event, with the fields still unmet against the current offer', () => {
  const report = fit('comandaRestaurante');
  const closed = report.asProducer.find(item => item.outboundId === 'comandaFechada');
  assert.deepEqual(closed?.consumers, [{
    moduleName: 'financeiro',
    inboundId: 'comandaFechada',
    unmet: [
      'Titulo.origem',
      'Titulo.pagadorId',
      'Titulo.vencimento',
    ],
  }]);
  assert.deepEqual(report.asProducer.find(item => item.outboundId === 'itemCancelado')?.consumers, []);
  const orders = fit('ordenServicio').asProducer.find(item => item.outboundId === 'ordenEntregada');
  assert.deepEqual(orders?.consumers.map(item => [item.moduleName, item.unmet.includes('Titulo.pagadorId'), item.unmet.includes('Titulo.vencimento')]), [
    ['financeiro', false, true],
  ]);
});

void test('proof (iii): the producer that gains the missing field turns the consumer ok and clears its unmet', () => {
  const modules = world();
  // The consumer points at the field it expects the producer to publish; it does not exist yet.
  const inbound = inboundOf(modules, 'controleEstoque', 'entradaEstoqueRegistrada');
  for (const map of inbound.maps || []) if (map.field === 'StockMovement.productId') map.from = 'Recebimento.produtoId';
  const before = fit('controleEstoque', modules);
  assert.equal(statuses(before, 'compras.entradaEstoqueRegistrada')['StockMovement.productId'], 'staleSource');
  assert.equal(fit('compras', modules).asProducer[0].consumers[0].unmet.includes('StockMovement.productId'), true);

  const receipt = modules.compras.entities.find(entity => entity.entityId === 'Recebimento');
  assert.ok(receipt && 'record' in receipt);
  const fields = receipt.record.fields as Record<string, unknown>;
  fields.produtoId = { type: 'record', to: ['Produto'], required: true, title: 'Product' };

  const after = fit('controleEstoque', modules);
  assert.equal(statuses(after, 'compras.entradaEstoqueRegistrada')['StockMovement.productId'], 'ok');
  // movementType still has no source: the state stays open until that is answered too.
  assert.equal(row(after, 'compras.entradaEstoqueRegistrada').state, 'open');
  const producer = fit('compras', modules);
  assert.deepEqual(producer.asProducer, [{
    outboundId: 'entradaEstoqueRegistrada',
    consumers: [{ moduleName: 'controleEstoque', inboundId: 'entradaEstoqueRegistrada', unmet: ['StockMovement.movementType'] }],
  }]);
});

void test('proof (iii), second half: a consumer that wrote "" stays noSource when the producer gains the field', () => {
  const modules = world();
  const receipt = modules.compras.entities.find(entity => entity.entityId === 'Recebimento');
  assert.ok(receipt && 'record' in receipt);
  (receipt.record.fields as Record<string, unknown>).produtoId = { type: 'record', to: ['Produto'], required: true };
  assert.equal(statuses(fit('controleEstoque', modules), 'compras.entradaEstoqueRegistrada')['StockMovement.productId'], 'noSource');
});

void test('state is ok when every need is ok', () => {
  const modules = world();
  const inbound = inboundOf(modules, 'controleEstoque', 'entradaEstoqueRegistrada');
  inbound.maps = [
    { field: 'StockMovement.productId', from: 'Recebimento.pedidoId' },
    { field: 'StockMovement.movementType', from: 'Recebimento.tipoRecebimento' },
    { field: 'StockMovement.occurredAt', from: 'Recebimento.dataRecebimento' },
    { field: 'StockMovement.details.quantity', from: 'Recebimento.details.quantidadeRecebida' },
  ];
  const found = row(fit('controleEstoque', modules), 'compras.entradaEstoqueRegistrada');
  assert.ok(found.needs.every(need => need.status === 'ok'));
  assert.equal(found.state, 'ok');
});

void test('a path that is not in the published record is staleSource, even when it is in another entity of the producer', () => {
  const modules = world();
  const inbound = inboundOf(modules, 'controleEstoque', 'entradaEstoqueRegistrada');
  for (const map of inbound.maps || []) if (map.field === 'StockMovement.productId') map.from = 'Produto.id';
  const found = row(fit('controleEstoque', modules), 'compras.entradaEstoqueRegistrada');
  assert.equal(found.needs.find(need => need.field === 'StockMovement.productId')?.status, 'staleSource');
});

void test('producer missing or without the event: needs are judged against an empty offer', () => {
  const modules = world();
  const siblings: Record<string, IntegrationFitModule | null> = { compras: null };
  const missing = checkIntegrationFit({ moduleName: 'controleEstoque', module: modules.controleEstoque, siblings });
  assert.equal(missing.asConsumer[0].producer, 'missing');
  assert.ok(missing.asConsumer[0].needs.every(need => need.status === 'noSource'));

  modules.compras.integration = { ...modules.compras.integration, outbound: [] };
  const noEvent = checkIntegrationFit({ moduleName: 'controleEstoque', module: modules.controleEstoque, siblings: { compras: modules.compras } });
  assert.equal(noEvent.asConsumer[0].producer, 'noEvent');
  assert.ok(noEvent.asConsumer[0].needs.every(need => need.status === 'noSource'));

  const notSibling = checkIntegrationFit({ moduleName: 'controleEstoque', module: modules.controleEstoque, siblings: {} });
  assert.deepEqual(notSibling.asConsumer, []);
});

void test('state: confirmed and declined are kept by key while the set of pending needs is the same, and go back to open when it changes', () => {
  const first = fit('financeiro');
  const stored = first.asConsumer.map(item => ({
    key: item.key,
    needs: item.needs,
    state: item.key.startsWith('comandaRestaurante') ? 'confirmed' as const : 'declined' as const,
  }));
  const kept = fit('financeiro', world(), { previous: stored });
  assert.deepEqual(kept.asConsumer.map(item => [item.key, item.state]), [
    ['comandaRestaurante.comandaFechada', 'confirmed'],
    ['mensalidadesAcademia.mensalidadeGerada', 'declined'],
    ['ordenServicio.ordenEntregada', 'declined'],
  ]);

  const changed = world();
  const inbound = inboundOf(changed, 'financeiro', 'comandaFechada');
  for (const map of inbound.maps || []) if (map.field === 'Titulo.details.valor') map.from = '';
  const again = fit('financeiro', changed, { previous: stored });
  assert.equal(row(again, 'comandaRestaurante.comandaFechada').state, 'open');
  assert.equal(row(again, 'mensalidadesAcademia.mensalidadeGerada').state, 'declined');
});

void test('state: a confirmed row whose needs are all ok is ok', () => {
  const modules = world();
  const inbound = inboundOf(modules, 'controleEstoque', 'entradaEstoqueRegistrada');
  inbound.maps = (inbound.maps || []).map(item => (item.from ? item : { ...item, from: 'Recebimento.pedidoId' }));
  const report = fit('controleEstoque', modules, {
    previous: [{ key: 'compras.entradaEstoqueRegistrada', state: 'confirmed', needs: [{ field: 'StockMovement.productId', status: 'noSource' }] }],
  });
  assert.equal(report.asConsumer[0].state, 'ok');
});

void test('deterministic: the same input gives the same JSON, whatever the order of siblings and of rows', () => {
  const a = JSON.stringify(fit('financeiro'));
  assert.equal(JSON.stringify(fit('financeiro')), a);

  const modules = world();
  const reversed = { ...modules.financeiro.integration, inbound: [...modules.financeiro.integration.inbound].reverse() };
  modules.financeiro = { ...modules.financeiro, integration: reversed, entities: [...modules.financeiro.entities].reverse() };
  const siblings: Record<string, IntegrationFitModule | null> = {};
  for (const name of [...MODULES].reverse()) if (name !== 'financeiro') siblings[name] = modules[name];
  const b = JSON.stringify(checkIntegrationFit({ moduleName: 'financeiro', module: modules.financeiro, siblings, catalogConnectionIds: ['cm', 'platform'] }));
  assert.equal(b, a);

  const parsed = JSON.parse(a) as IntegrationFitReport;
  assert.deepEqual(parsed.asConsumer.map(item => item.key), [...parsed.asConsumer.map(item => item.key)].sort());
  for (const item of parsed.asConsumer) {
    const fields = item.needs.map(need => need.field);
    assert.deepEqual(fields, [...fields].sort());
  }
  assert.doesNotMatch(a, /\d{4}-\d{2}-\d{2}T/);
});

void test('the fit does not change its input', () => {
  const modules = world();
  const before = JSON.stringify(modules);
  fit('financeiro', modules);
  fit('compras', modules);
  fit('conteudo', modules);
  assert.equal(JSON.stringify(modules), before);
});

void test('a row with carries publishes those fields, and the ones under a carried group; without it, the whole record', () => {
  const modules = world();
  const outbound = modules.comandaRestaurante.integration.outbound.find(item => item.event === 'comandaFechada');
  assert.ok(outbound);
  const whole = publishedRecordOf(modules.comandaRestaurante, 'comandaFechada');
  assert.ok(whole);
  const [first] = whole.paths.filter(path => !path.includes('.details'));
  const group = whole.paths.filter(path => path === 'Tab.details' || path.startsWith('Tab.details.'));
  assert.ok(first && group.length > 1);
  outbound.carries = [first, 'Tab.details', 'Tab.noSuchField'];
  assert.deepEqual(publishedRecordOf(modules.comandaRestaurante, 'comandaFechada')?.paths, whole.paths.filter(path => path === first || group.includes(path)));
  outbound.carries = [first];
  assert.deepEqual(publishedRecordOf(modules.comandaRestaurante, 'comandaFechada')?.paths, [first]);
  assert.equal(statuses(fit('financeiro', modules), 'comandaRestaurante.comandaFechada')['Titulo.details.valor'] === 'ok', false, 'what is not carried is not offered');
});

/** The arrival of the comanda with `whenMissing` on the payer, nothing on the due date and a name the producer no longer has. */
function threeStates(): IntegrationFitReport {
  const modules = world();
  const inbound = inboundOf(modules, 'financeiro', 'comandaFechada');
  inbound.maps = [
    { field: 'Titulo.pagadorId', from: '', whenMissing: { source: 'person', how: 'The cashier picks the payer.' } },
    { field: 'Titulo.vencimento', from: '' },
    { field: 'Titulo.details.valor', from: 'Comanda.details.total' },
  ];
  return fit('financeiro', modules);
}

void test('l4_p4_415: an empty from with whenMissing is handled and shows how; without it, noSource; a name that is gone, staleSource', () => {
  const report = threeStates();
  const needs = Object.fromEntries(row(report, 'comandaRestaurante.comandaFechada').needs.map(need => [need.field, need]));
  assert.deepEqual(needs['Titulo.pagadorId'], { field: 'Titulo.pagadorId', from: '', status: 'handled', value: 'The cashier picks the payer.' });
  assert.deepEqual(needs['Titulo.vencimento'], { field: 'Titulo.vencimento', from: '', status: 'noSource' });
  assert.deepEqual(needs['Titulo.details.valor'], { field: 'Titulo.details.valor', from: 'Comanda.details.total', status: 'staleSource', published: 'Tab' });
  assert.equal(needs['Titulo.origem'].status, 'notMapped');
  assert.equal(row(report, 'comandaRestaurante.comandaFechada').state, 'open');
});

void test('l4_p4_415: handled is met for the arrival state and for the producer', () => {
  const modules = world();
  const inbound = inboundOf(modules, 'financeiro', 'comandaFechada');
  const answered = { source: 'none' as const, how: 'It begins without it.' };
  inbound.maps = ['Titulo.details.valor', 'Titulo.origem', 'Titulo.pagadorId', 'Titulo.vencimento']
    .map(field => ({ field, from: '', whenMissing: answered }));
  assert.equal(row(fit('financeiro', modules), 'comandaRestaurante.comandaFechada').state, 'ok');
  const consumers = fit('comandaRestaurante', modules).asProducer.find(item => item.outboundId === 'comandaFechada')?.consumers;
  assert.deepEqual(consumers?.find(item => item.moduleName === 'financeiro')?.unmet, []);
});

void test('l4_p4_415: the report asks no module for a field', () => {
  for (const report of [threeStates(), fit('controleEstoque'), fit('financeiro')]) {
    assert.doesNotMatch(JSON.stringify(report), /suggestion|alterModule|Add to the entity/);
  }
});

