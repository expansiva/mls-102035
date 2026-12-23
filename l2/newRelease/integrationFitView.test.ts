/// <mls fileReference="_102035_/l2/newRelease/integrationFitView.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test, { type TestContext } from 'node:test';
import type { NewReleaseOverlaySources } from '../solution/candidate/tobePaths.js';
import { publishedRecordOf, type IntegrationFitConsumer, type IntegrationFitModule, type IntegrationFitNeed } from '../solution/integrationFit.js';
import {
  hasRealDraft, integrationFitRowView, offerHash, readIntegrationFitView,
  INTEGRATION_FIT_UI_SCHEMA_VERSION, type IntegrationFitUiRecord,
} from './integrationFitView.js';

const project = 102047;
const event = 'entradaEstoqueRegistrada';
const consumer: IntegrationFitConsumer = {
  key: `compras.${event}`, inboundId: event, from: 'compras', event, producer: 'present', state: 'open', needs: [],
};
const receiver = 'controleEstoque';
const need: IntegrationFitNeed = { field: 'StockMovement.productId', from: '', status: 'noSource' };
const rowId = `${consumer.key}|${need.field}`;

function clickRecord(hash: string): IntegrationFitUiRecord {
  return {
    schemaVersion: INTEGRATION_FIT_UI_SCHEMA_VERSION,
    rows: { [rowId]: { producer: 'compras', event, offerHash: hash, at: '2026-12-05T00:00:00Z' } },
  };
}

test('ok wins over the canonical state, target draft and changed offer', () => {
  const row = integrationFitRowView({ ...consumer, state: 'declined' }, { ...need, status: 'ok' }, {
    receiver, offerHash: 'new', record: clickRecord('old'), busyTargets: new Set([receiver]), language: 'en',
  });
  assert.equal(row.state, 'ok');
  assert.equal('action' in row, false);
});

test('a fixed value wins over a producer draft and a changed offer after a click', () => {
  const row = integrationFitRowView(consumer, { field: need.field, from: '', status: 'fixedValue', value: 'internal' }, {
    receiver, offerHash: 'new', record: clickRecord('old'), busyTargets: new Set([receiver]), language: 'en',
  });
  assert.equal(row.state, 'fixedValue');
  assert.equal(row.value, 'internal');
  assert.equal('action' in row, false);
});

test('declined and confirmed take precedence over the target draft and changed offer', () => {
  for (const state of ['declined', 'confirmed'] as const) {
    const row = integrationFitRowView({ ...consumer, state }, need, {
      receiver, offerHash: 'new', record: clickRecord('old'), busyTargets: new Set([receiver]), language: 'en',
    });
    assert.equal(row.state, 'declined');
    assert.deepEqual(row.action, { kind: 'undo' });
  }
});

test('a draft of the module that receives blocks a pending action; a draft of the producer does not', () => {
  const facts = { receiver, offerHash: 'new', record: clickRecord('old'), language: 'en' };
  const busy = integrationFitRowView(consumer, need, { ...facts, busyTargets: new Set([receiver]) });
  assert.equal(busy.state, 'targetBusy');
  assert.equal(busy.target, receiver);
  assert.equal('action' in busy, false);
  assert.equal(integrationFitRowView(consumer, need, { ...facts, busyTargets: new Set(['compras']) }).state, 'remap');
});

test('a click record changes the action only once the offer hash changes', () => {
  const facts = { receiver, offerHash: 'new', busyTargets: new Set<string>(), language: 'en' };
  for (const record of [null, clickRecord('new')]) {
    const row = integrationFitRowView(consumer, need, { ...facts, record });
    assert.equal(row.state, 'needsAdjust');
    assert.ok('action' in row);
    assert.ok(row.action.kind === 'adjust');
    assert.equal(row.action.moduleName, receiver);
    assert.match(row.action.request, /say in whenMissing what this module does without it/);
  }
  for (const language of ['en', 'pt-BR']) {
    const row = integrationFitRowView(consumer, need, { ...facts, language, record: clickRecord('old') });
    assert.equal(row.state, 'remap');
    assert.equal(row.action.kind, 'remap');
    assert.match(row.action.request, language === 'en' ? /^Review the maps/ : /^Revise os maps/);
    for (const value of [event, consumer.from, need.field]) assert.ok(row.action.request.includes(value));
  }
});

test('a row the receiver cannot act on keeps the reason and has no action', () => {
  for (const [status, producer, reason] of [
    ['noSystem', 'present', 'noSystem'], ['noSource', 'missing', 'missing'],
    ['noSource', 'noEvent', 'noEvent'], ['notMapped', 'present', 'notMapped'],
  ] as const) {
    const row = integrationFitRowView({ ...consumer, producer }, { ...need, status }, {
      receiver, offerHash: 'none', busyTargets: new Set(), language: 'en',
    });
    assert.equal(row.state, 'needsAdjust');
    assert.ok('reason' in row);
    assert.equal(row.reason, reason);
    assert.equal('action' in row, false);
  }
});

test('a handled need shows how, with no action, whatever the drafts', () => {
  const row = integrationFitRowView(consumer, { ...need, status: 'handled', value: 'Someone completes it.' }, {
    receiver, offerHash: 'new', record: clickRecord('old'), busyTargets: new Set([receiver]), language: 'en',
  });
  assert.equal(row.state, 'handled');
  assert.equal(row.value, 'Someone completes it.');
  assert.equal('action' in row, false);
});

test('a name that is gone says which record it was looked for in, and asks the receiver only for its own maps', () => {
  for (const [language, expected] of [['en', /is not in the record that "compras" publishes now/], ['pt', /não está no registro que "compras" publica agora/]] as const) {
    const row = integrationFitRowView(consumer, { ...need, from: 'Old.name', status: 'staleSource', published: 'Recebimento' }, {
      receiver, offerHash: 'h', busyTargets: new Set(), language,
    });
    assert.ok(row.state === 'needsAdjust' && 'action' in row && row.action.kind === 'adjust');
    assert.equal(row.reason, 'staleSource');
    assert.equal(row.published, 'Recebimento');
    assert.equal(row.action.moduleName, receiver);
    assert.match(row.action.request, expected);
    assert.match(row.action.request, /Old\.name/);
    assert.doesNotMatch(row.action.request, /Add to the entity|a field with the data/);
  }
});

function fitModule(name: string): IntegrationFitModule {
  return JSON.parse(readFileSync(new URL(`../solution/fixtures/integrationFit/${name}.json`, import.meta.url), 'utf8'));
}

test('offer hash is a normalized SHA-256 hex digest independent of path order', async () => {
  const producer = fitModule('compras');
  const entity = producer.entities.find(item => item.entityId === 'Recebimento');
  assert.ok(entity && 'record' in entity);
  const reversed = { ...entity, record: { ...entity.record, fields: Object.fromEntries(Object.entries(entity.record.fields).reverse()) } };
  const reordered = { ...producer, entities: producer.entities.map(item => item === entity ? reversed : item) };
  const offer = publishedRecordOf(producer, event);
  assert.ok(offer);
  assert.notDeepEqual(publishedRecordOf(reordered, event)?.paths, offer.paths);
  const expected = createHash('sha256').update(JSON.stringify({ entityId: offer.entityId, paths: [...offer.paths].sort() })).digest('hex');
  assert.equal(await offerHash(producer, event), expected);
  assert.equal(await offerHash(reordered, event), expected);
  assert.equal(await offerHash(producer, 'unknown'), 'none');
  assert.equal(await offerHash(null, event), 'none');
});

type FileInfo = { project: number; level: number; folder: string; shortName: string; extension: string };

function withStorage(t: TestContext) {
  const key = (file: FileInfo) => `${file.project}:${file.level}:${file.folder}/${file.shortName}${file.extension}`;
  const files: Record<string, FileInfo & { status: string; getContent: () => Promise<string> }> = {};
  const setContent = t.mock.fn();
  const insertFile = t.mock.fn();
  const reads: FileInfo[] = [];
  const globals = globalThis as { mls?: unknown };
  const before = globals.mls;
  globals.mls = { actualProject: project, stor: { files, getKeyToFile: key, localStor: { setContent, insertFile } } };
  t.after(() => { globals.mls = before; });
  function store(path: string, value: unknown, status = 'unchanged', fileProject = project, level = 4) {
    const slash = path.lastIndexOf('/');
    const dot = path.indexOf('.', slash);
    const info = { project: fileProject, level, folder: path.slice(0, slash), shortName: path.slice(slash + 1, dot), extension: path.slice(dot) };
    const source = typeof value === 'string' ? value : info.extension === '.json' ? JSON.stringify(value) : `export const data = ${JSON.stringify(value)};`;
    files[key(info)] = { ...info, status, getContent: async () => {
      reads.push(info);
      return source;
    } };
  }
  return { store, setContent, insertFile, reads };
}

test('draft detection requires an unpromoted active change and real content differences or manifest changes', async t => {
  const { store, setContent, insertFile } = withStorage(t);
  const pointer = 'compras/pipeline/changes/active.json';
  const change = 'compras/pipeline/changes/first/change.json';
  const manifest = 'compras/tobe/plan/tobe.json';
  store(pointer, { changeId: '' });
  store(manifest, { changes: [{}] });
  assert.equal(await hasRealDraft(project, 'compras'), false);

  store(pointer, { changeId: 'first' });
  store(change, { project, moduleName: 'compras', changeId: 'first', promotedRevisionId: 'first' });
  assert.equal(await hasRealDraft(project, 'compras'), false);

  store(change, { project, moduleName: 'compras', changeId: 'first', resultCurrent: false });
  assert.equal(await hasRealDraft(project, 'compras'), true);
  store(manifest, { changes: [] });
  store('compras/ontology/Recebimento.defs.ts', 'same');
  store('compras/tobe/plan/ontology/Recebimento.defs.ts', 'same');
  store('compras/tobe/plan/pipeline/report.json', { skipped: true });
  store('compras/tobe/plan/ontology/Deleted.defs.ts', 'deleted', 'deleted');
  assert.equal(await hasRealDraft(project, 'compras'), false);

  store('compras/tobe/plan/ontology/Recebimento.defs.ts', 'different');
  assert.equal(await hasRealDraft(project, 'compras'), true);
  store('compras/tobe/plan/ontology/Recebimento.defs.ts', 'same');
  store('compras/tobe/plan/ontology/New.defs.ts', 'new file');
  assert.equal(await hasRealDraft(project, 'compras'), true);
  assert.equal(setContent.mock.callCount(), 0);
  assert.equal(insertFile.mock.callCount(), 0);
});

test('the reader combines the visible consumer, promoted producer, click record and read-only draft evidence', async t => {
  const { store, setContent, insertFile } = withStorage(t);
  const producer = fitModule('compras');
  const opened = fitModule('controleEstoque');
  store('organization/registry.defs.ts', { modules: [{ moduleName: 'compras', roles: [] }] });
  store('compras/integration.defs.ts', producer.integration);
  store('compras/ontology/index.defs.ts', { entities: producer.entities.map(entity => entity.entityId) });
  for (const entity of producer.entities) store(`compras/ontology/${entity.entityId}.defs.ts`, entity);
  const sources: Pick<NewReleaseOverlaySources, 'integration' | 'entities'> = {
    integration: { path: 'integration.defs.ts', source: 'tobe', value: opened.integration },
    entities: opened.entities.map(value => ({ path: `ontology/${value.entityId}.defs.ts`, source: 'tobe', value })),
  };
  const input = { project, moduleName: 'controleEstoque', sources };
  const read = () => readIntegrationFitView(input);
  const viewState = async () => (await read())?.rows.find(row => row.id === rowId)?.state;
  const initial = await read();
  assert.ok(initial);
  assert.equal(initial.rows.find(row => row.id === rowId)?.state, 'needsAdjust');
  store('controleEstoque/pipeline/integrationFitUi.json', clickRecord('old'));
  assert.equal(await viewState(), 'remap');
  store('controleEstoque/pipeline/changes/active.json', { changeId: 'first' });
  store('controleEstoque/pipeline/changes/first/change.json', { project, moduleName: 'controleEstoque', changeId: 'first' });
  store('controleEstoque/tobe/plan/tobe.json', { changes: [{}] });
  assert.equal(await viewState(), 'targetBusy');
  store('controleEstoque/pipeline/integrationFit.json', {
    ...initial.report, asConsumer: initial.report.asConsumer.map(row => ({ ...row, state: 'declined' })),
  });
  assert.equal(await viewState(), 'declined');
  store('controleEstoque/pipeline/integrationFit.json', initial.report);
  store('controleEstoque/pipeline/changes/active.json', { changeId: '' });
  assert.equal(await viewState(), 'remap');
  assert.equal(setContent.mock.callCount(), 0);
  assert.equal(insertFile.mock.callCount(), 0);
  const source = readFileSync(new URL('./integrationFitView.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /\b(?:writeJson|prepareL4Change|readNs5Overlay)\b/);
});

test('the view reports unavailable plugins and preserves a canonical decline when reread', async t => {
  const { store } = withStorage(t);
  const { integration } = fitModule('controleEstoque');
  const plugin = { pluginId: 'stripe', description: 'Handles payments.', usedBy: ['checkout.pay'] };
  const sources: Pick<NewReleaseOverlaySources, 'integration' | 'entities'> = {
    integration: { path: 'integration.defs.ts', source: 'asis', value: { ...integration, plugins: [plugin] } },
    entities: [],
  };
  const read = () => readIntegrationFitView({ project, moduleName: 'controleEstoque', sources });
  const initial = await read();
  assert.ok(initial);
  const row = { pluginId: plugin.pluginId, usedBy: plugin.usedBy, status: 'unavailable', state: 'open' };
  assert.deepEqual(initial.report.plugins, [row]);

  const declined = { ...row, state: 'declined' };
  store('controleEstoque/pipeline/integrationFit.json', { ...initial.report, plugins: [declined] });
  assert.deepEqual((await read())?.report.plugins, [declined]);

  sources.integration.value = { ...integration, plugins: [] };
  const withoutPlugin = await read();
  assert.ok(withoutPlugin);
  assert.equal(withoutPlugin.report.plugins, undefined);
});

test('the selected project supplies the registry, promoted L4, canonical state, click record and draft', async t => {
  const { store, reads } = withStorage(t);
  const selected = project + 1;
  const producer = fitModule('compras');
  const opened = fitModule('controleEstoque');
  const sources: Pick<NewReleaseOverlaySources, 'integration' | 'entities'> = {
    integration: { path: 'integration.defs.ts', source: 'asis', value: opened.integration },
    entities: opened.entities.map(value => ({ path: `ontology/${value.entityId}.defs.ts`, source: 'asis', value })),
  };
  const registry = { modules: [{ moduleName: 'compras', roles: [] }] };
  const uiPath = 'controleEstoque/pipeline/integrationFitUi.json';
  const reportPath = 'controleEstoque/pipeline/integrationFit.json';
  const l1ReportPath = 'controleEstoque/pipeline/agentDefsL1/report.json';
  for (const fileProject of [project, selected]) {
    store('organization/registry.defs.ts', registry, 'unchanged', fileProject);
    store('compras/integration.defs.ts', producer.integration, 'unchanged', fileProject);
    store('compras/ontology/index.defs.ts', { entities: producer.entities.map(entity => entity.entityId) }, 'unchanged', fileProject);
    for (const entity of producer.entities) store(`compras/ontology/${entity.entityId}.defs.ts`, entity, 'unchanged', fileProject);
  }
  store(uiPath, clickRecord('old'));
  store('controleEstoque/pipeline/changes/active.json', { changeId: 'first' });
  store('controleEstoque/pipeline/changes/first/change.json', { project, moduleName: 'controleEstoque', changeId: 'first' });
  store('controleEstoque/tobe/plan/tobe.json', { changes: [{}] });
  const input = { moduleName: 'controleEstoque', sources };
  const activeView = await readIntegrationFitView({ ...input, project });
  assert.ok(activeView);
  assert.equal(activeView.rows.find(row => row.id === rowId)?.state, 'targetBusy');
  const declinedReport = {
    ...activeView.report, asConsumer: activeView.report.asConsumer.map(row => ({ ...row, state: 'declined' })),
  };
  store(reportPath, declinedReport);
  store(l1ReportPath, {
    arrivalValues: [{ consumes: consumer.key, field: need.field, value: 'other project' }],
  }, 'unchanged', project, 1);

  const readSelected = async () => {
    reads.length = 0;
    const view = await readIntegrationFitView({ ...input, project: selected });
    assert.ok(view);
    assert.deepEqual([...new Set(reads.map(file => file.project))], [selected]);
    assert.equal(mls.actualProject, project);
    const row = view.rows.find(row => row.id === rowId);
    assert.ok(row);
    return row;
  };
  const initial = await readSelected();
  assert.equal(initial.state, 'needsAdjust');
  assert.equal(initial.offerHash, await offerHash(producer, event));
  assert.notEqual(initial.offerHash, 'none');
  store(uiPath, clickRecord('old'), 'unchanged', selected);
  assert.equal((await readSelected()).state, 'remap');
  store('controleEstoque/pipeline/changes/active.json', { changeId: 'second' }, 'unchanged', selected);
  store('controleEstoque/pipeline/changes/second/change.json', { project: selected, moduleName: 'controleEstoque', changeId: 'second' }, 'unchanged', selected);
  store('controleEstoque/tobe/plan/tobe.json', { changes: [{}] }, 'unchanged', selected);
  assert.equal((await readSelected()).state, 'targetBusy');
  store(reportPath, declinedReport, 'unchanged', selected);
  assert.equal((await readSelected()).state, 'declined');

  store(l1ReportPath, {
    arrivalValues: [{ consumes: consumer.key, field: need.field, value: 'selected project' }],
  }, 'unchanged', selected, 1);
  const fixed = await readSelected();
  assert.equal(fixed.state, 'fixedValue');
  assert.equal(fixed.value, 'selected project');
  assert.equal('action' in fixed, false);
});
