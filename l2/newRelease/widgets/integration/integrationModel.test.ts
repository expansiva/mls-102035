/// <mls fileReference="_102035_/l2/newRelease/widgets/integration/integrationModel.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import type { Ns5IntegrationArtifact, Ns5IntegrationConnection } from '../../../solution/types.js';
import { INTEGRATION_FIT_SCHEMA_VERSION, type IntegrationFitReport } from '../../../solution/integrationFit.js';
import { INTEGRATION_FIT_UI_SCHEMA_VERSION, type IntegrationFitRowView, type IntegrationFitUiRecord } from '../../integrationFitView.js';
import { createNewReleaseTranslator, loadNewReleaseMessages } from '../../helpers/i18n.js';
import { comprasIntegration } from '../fixtures/compras-integration.defs.js';
import {
  INTEGRATION_ITEM_LABELS,
  groupIntegrationAdjustments,
  integrationArtifactFromView,
  integrationFitNeedsAttention,
  integrationOracleIssues,
  normalizeIntegration,
  patchIntegrationItem,
  patchServeConnectionEntityEffects,
  patchExternalSystem,
  patchExternalSetting,
  patchExternalOperation,
  requestDirection,
  requestExportName,
  recordIntegrationFitClick,
  saveIntegrationFitDecision,
  saveIntegrationFitPluginDecision,
} from './integrationModel.js';

const pendingField = {
  id: 'orders.paid|Invoice.payer', key: 'orders.paid', inboundId: 'paymentReceived', producer: 'orders',
  event: 'paid', field: 'Invoice.payer', from: '', offerHash: 'a'.repeat(64), state: 'needsAdjust',
  action: { kind: 'adjust', moduleName: 'orders', request: 'Publish the payer.' },
} satisfies IntegrationFitRowView;

test('shows unresolved fields grouped by event and flags needsAdjust and remap', () => {
  const resolved = { ...pendingField, state: 'ok' } as const;
  const busy = { ...pendingField, id: 'orders.paid|Invoice.due', field: 'Invoice.due', state: 'targetBusy', target: 'orders' } as const;
  const declined = { ...pendingField, state: 'declined', action: { kind: 'undo' } } as const;
  const remap = { ...pendingField, key: 'orders.sent', state: 'remap', action: { kind: 'remap', request: 'Remap.' } } as const;
  assert.deepEqual(groupIntegrationAdjustments([resolved, pendingField, busy, remap]), [[pendingField, busy], [remap]]);
  assert.equal(integrationFitNeedsAttention([resolved, busy, declined]), false);
  assert.equal(integrationFitNeedsAttention([pendingField]), true);
  assert.equal(integrationFitNeedsAttention([remap]), true);
});

test('groups fixed values with their event and flags only the remaining adjustments', () => {
  const { action: _action, ...field } = pendingField;
  const resolved = { ...field, state: 'ok' } as const;
  const fixed = { ...field, id: 'orders.paid|Invoice.origin', field: 'Invoice.origin', state: 'fixedValue', value: 'order' } as const;
  assert.deepEqual(groupIntegrationAdjustments([resolved, fixed]), [[fixed]]);
  assert.equal(integrationFitNeedsAttention([resolved, fixed]), false);
  assert.deepEqual(groupIntegrationAdjustments([fixed, pendingField]), [[fixed, pendingField]]);
  assert.equal(integrationFitNeedsAttention([fixed, pendingField]), true);
});

type FitFile = { project: number; level: number; folder: string; shortName: string; extension: string };

function mockFitStorage(t: TestContext) {
  const contents = new Map<string, string>();
  const key = (file: FitFile) => `${file.project}:l${file.level}/${file.folder}/${file.shortName}${file.extension}`;
  const files: Record<string, FitFile & {
    status: string;
    getValueInfo: () => Promise<{ content: string | undefined }>;
  }> = {};
  const globals = globalThis as { mls?: unknown };
  const original = globals.mls;
  globals.mls = { actualProject: 102047, stor: {
    files, getKeyToFile: key,
    addOrUpdateFile: async (file: FitFile) => files[key(file)] = {
      ...file, status: 'new', getValueInfo: async () => ({ content: contents.get(key(file)) }),
    },
    localStor: {
      setContent: async (file: FitFile, value: { content: string }) => contents.set(key(file), value.content),
    },
  } };
  t.after(() => { globals.mls = original; });
  return contents;
}

test('records the click before any producer adjustment and keeps other fields in the selected project', async t => {
  const contents = mockFitStorage(t);
  await recordIntegrationFitClick(102048, 'billing', pendingField);
  const anotherField = { ...pendingField, id: 'orders.paid|Invoice.due', field: 'Invoice.due', offerHash: 'none' };
  await recordIntegrationFitClick(102048, 'billing', anotherField);
  const path = '102048:l4/billing/pipeline/integrationFitUi.json';
  assert.deepEqual([...contents.keys()], [path]);
  const record: IntegrationFitUiRecord = JSON.parse(contents.get(path)!);
  assert.equal(record.schemaVersion, INTEGRATION_FIT_UI_SCHEMA_VERSION);
  assert.deepEqual(Object.keys(record.rows), [pendingField.id, anotherField.id]);
  const click = record.rows[pendingField.id];
  assert.deepEqual(click, { producer: 'orders', event: 'paid', offerHash: pendingField.offerHash, at: new Date(click.at).toISOString() });
  assert.equal(record.rows[anotherField.id].offerHash, 'none');
});

test('continues without adjustment and undoes it for every field of the event in the full canonical report', async t => {
  const contents = mockFitStorage(t);
  const event = {
    key: pendingField.key, inboundId: pendingField.inboundId, from: 'orders', event: 'paid',
    producer: 'present', state: 'open', needs: [
      { field: 'Invoice.payer', from: '', status: 'noSource' },
      { field: 'Invoice.due', from: '', status: 'noSource' },
    ],
  } as const;
  const report: IntegrationFitReport = {
    schemaVersion: INTEGRATION_FIT_SCHEMA_VERSION, moduleName: 'billing',
    asConsumer: [
      { ...event, needs: [...event.needs] },
      { ...event, key: 'orders.other', state: 'confirmed', needs: [...event.needs] },
    ],
    asProducer: [{ outboundId: 'settled', consumers: [] }],
    plugins: [{ pluginId: 'stripe', usedBy: ['checkout.pay'], status: 'unavailable', state: 'declined' }],
  };
  const path = '102048:l4/billing/pipeline/integrationFit.json';
  await saveIntegrationFitDecision(102048, report, event.key, 'declined');
  assert.deepEqual([...contents.keys()], [path]);
  const declined: IntegrationFitReport = JSON.parse(contents.get(path)!);
  assert.deepEqual(declined, {
    ...report, asConsumer: [{ ...report.asConsumer[0], state: 'declined' }, report.asConsumer[1]],
  });
  await saveIntegrationFitDecision(102048, declined, event.key, 'open');
  assert.deepEqual(JSON.parse(contents.get(path)!), report);
});

test('changes only the unavailable plugin decision in the canonical report and updates attention', async t => {
  const contents = mockFitStorage(t);
  const report: IntegrationFitReport = {
    schemaVersion: INTEGRATION_FIT_SCHEMA_VERSION, moduleName: 'billing',
    asConsumer: [{ key: 'stripe', inboundId: 'paymentReceived', from: 'orders', event: 'paid',
      producer: 'present', state: 'declined', needs: [] }],
    asProducer: [{ outboundId: 'settled', consumers: [] }],
    plugins: [
      { pluginId: 'stripe', usedBy: ['checkout.pay'], status: 'unavailable', state: 'open' },
      { pluginId: 'mail', usedBy: ['checkout.notify'], status: 'ok', state: 'ok' },
    ],
  };
  const path = '102048:l4/billing/pipeline/integrationFit.json';
  assert.equal(integrationFitNeedsAttention([], report.plugins), true);
  await saveIntegrationFitPluginDecision(102048, report, 'mail', 'declined');
  await saveIntegrationFitPluginDecision(102048, report, 'missing', 'declined');
  assert.equal(contents.size, 0);

  await saveIntegrationFitPluginDecision(102048, report, 'stripe', 'declined');
  assert.deepEqual([...contents.keys()], [path]);
  const declined: IntegrationFitReport = JSON.parse(contents.get(path)!);
  assert.deepEqual(declined, {
    ...report, plugins: [{ ...report.plugins![0], state: 'declined' }, report.plugins![1]],
  });
  assert.equal(integrationFitNeedsAttention([], declined.plugins), false);
  assert.equal(integrationFitNeedsAttention([pendingField], declined.plugins), true);

  await saveIntegrationFitPluginDecision(102048, declined, 'stripe', 'open');
  const reopened: IntegrationFitReport = JSON.parse(contents.get(path)!);
  assert.deepEqual(reopened, report);
  assert.equal(integrationFitNeedsAttention([], reopened.plugins), true);
});

test('translates the adjustment actions and states in both supported languages', async () => {
  for (const [locale, actions, fixedValue] of [
    ['en', ['Make adjustment', 'Update the mapping here', 'Continue without adjustment', 'Undo'], 'Fixed value: order'],
    ['pt-BR', ['Fazer ajuste', 'Atualizar o mapeamento aqui', 'Seguir sem ajuste', 'Desfazer'], 'Valor fixo: order'],
  ] as const) {
    const t = createNewReleaseTranslator(await loadNewReleaseMessages(102048, locale));
    assert.deepEqual(['adjust', 'remap', 'declined', 'open'].map(action => t(`integration.fit.action.${action}`)), actions);
    assert.match(t('integration.fit.targetBusy', { target: 'orders' }), /orders/);
    assert.match(t('integration.fit.remap', { target: 'orders' }), /orders/);
    assert.equal(t('integration.fit.fixedValue', { value: 'order' }), fixedValue);
  }
});

test('keeps entityEffects when normalizing an arrival', () => {
  const view = normalizeIntegration({
    schemaVersion: '2026-11-20-ns5-integration-v5',
    moduleName: 'localModule',
    inbound: [{
      id: 'itemArrived', kind: 'event', from: 'organization', description: 'An item arrived.',
      entityEffects: [{ entityId: 'Item', effects: ['create', 'update'] }],
    }],
    outbound: [],
    plugins: [],
    connections: [
      { connectionId: 'remote', operationId: 'notify', direction: 'call', usedBy: ['review.pick'], description: 'A notice.', entityRefs: [], entityEffects: [] },
      { connectionId: 'remote', operationId: 'itemArrived', direction: 'serve', usedBy: ['A notice arrived.'], description: 'An item arrived.', entityEffects: [{ entityId: 'Item', effects: ['list'] }] },
    ],
  });
  assert.deepEqual(view.inbound[0].entityEffects, [{ entityId: 'Item', effects: ['create', 'update'] }]);
  assert.deepEqual(view.connections[0].entityEffects, []);
  assert.deepEqual(view.connections[1].entityEffects, [{ entityId: 'Item', effects: ['list'] }]);
});

test('projects inbound maps and outbound carries without changing the source artifact', () => {
  const artifact: Ns5IntegrationArtifact = {
    schemaVersion: '2026-11-20-ns5-integration-v5', moduleName: 'billing', plugins: [],
    inbound: [{ id: 'paid', kind: 'event', from: 'orders', description: 'Paid', entityRefs: [],
      maps: [
        { field: 'Invoice.orderId', from: 'Order.id' },
        { field: 'Invoice.origin', from: '', whenMissing: { source: 'fixed', how: 'Use the default origin.' } },
      ] }],
    outbound: [{ id: 'settled', kind: 'event', to: 'orders', description: 'Settled', entityRefs: [],
      carries: ['Invoice.id', 'Invoice.status'] }],
  };
  const original = structuredClone(artifact);
  const view = normalizeIntegration(artifact);
  assert.deepEqual(view.inbound[0].maps, artifact.inbound[0].maps);
  assert.deepEqual(view.outbound[0].carries, artifact.outbound[0].carries);
  assert.strictEqual(view.raw, artifact);
  assert.strictEqual(integrationArtifactFromView(view), artifact);
  const changed = patchIntegrationItem(artifact, 'inbound', 0, { description: 'Received payment' });
  assert.deepEqual(changed.inbound[0], { ...original.inbound[0], description: 'Received payment' });
  assert.deepEqual(changed.outbound[0].carries, original.outbound[0].carries);
  assert.deepEqual(artifact, original);
});

test('keeps maps and carries absent in older integration artifacts', () => {
  const artifact: Ns5IntegrationArtifact = {
    schemaVersion: '2026-11-19-ns5-integration-v4', moduleName: 'legacy', plugins: [],
    inbound: [{ id: 'received', kind: 'event', description: 'Received', entityRefs: [] }],
    outbound: [{ id: 'sent', kind: 'event', description: 'Sent', entityRefs: [] }],
  };
  const view = normalizeIntegration(artifact);
  assert.equal(Object.hasOwn(view.inbound[0], 'maps'), false);
  assert.equal(Object.hasOwn(view.outbound[0], 'carries'), false);
  const changed = patchIntegrationItem(artifact, 'outbound', 0, { description: 'Published' });
  assert.equal(Object.hasOwn(changed.inbound[0], 'maps'), false);
  assert.equal(Object.hasOwn(changed.outbound[0], 'carries'), false);
  assert.strictEqual(integrationArtifactFromView(view), artifact);
});

test('patches the existing v5 serve by both IDs and preserves sibling connections', () => {
  const serve: Ns5IntegrationConnection = {connectionId: 'mail', operationId: 'receive', direction: 'serve', usedBy: ['Arrival'],
    description: 'Receive', entityEffects: [{entityId: 'Message', effects: ['read']}]};
  const connections: Ns5IntegrationConnection[] = [serve, {...serve, operationId: 'receiveReply'}, {...serve, connectionId: 'chat'},
    {connectionId: 'mail', operationId: 'send', direction: 'call', usedBy: [], description: 'Send'},
    {connectionId: 'mail', operationId: 'receiveLegacy', direction: 'serve', usedBy: [],
      description: 'Legacy arrival', entityRefs: ['Message'], effect: 'read'}];
  const artifact = {
    schemaVersion: '2026-11-20-ns5-integration-v5', moduleName: 'messages', inbound: [], outbound: [], plugins: [],
    connections,
  } satisfies Ns5IntegrationArtifact;
  const snapshot = structuredClone(artifact);
  const changed = patchServeConnectionEntityEffects(artifact, 'mail', 'receive', [
    {entityId: 'Message', effects: ['read', 'update']},
    {entityId: 'Receipt', effects: ['create']},
  ]);
  assert.deepEqual(changed.connections?.[0], {...serve, entityEffects: [
    {entityId: 'Message', effects: ['read', 'update']},
    {entityId: 'Receipt', effects: ['create']},
  ]});
  assert.equal(changed.connections?.length, connections.length);
  connections.slice(1).forEach((sibling, index) => assert.strictEqual(changed.connections?.[index + 1], sibling));
  assert.deepEqual(artifact, snapshot);

  for (const operationId of ['send', 'receiveLegacy', 'missing']) {
    assert.strictEqual(patchServeConnectionEntityEffects(artifact, 'mail', operationId, []), artifact);
  }
});

test('normalizes v1 integration plugin entity refs without presenting them as v2 usedBy', () => {
  const view = normalizeIntegration({
    schemaVersion: '2026-09-10-ns5-integration-v1', moduleName: 'legacy', inbound: [], outbound: [],
    plugins: [{ pluginId: 'stripe', description: 'Pay', entityRefs: ['Receipt'] }],
  });
  assert.equal(view.schema, 'v1');
  assert.deepEqual(view.plugins[0].usedBy, []);
  assert.deepEqual(view.plugins[0].legacyEntityRefs, ['Receipt']);
});

test('classifies sent and received sibling requests', () => {
  const base = { schemaVersion: '2026-09-12-ns5-integration-request-v1' as const, eventId: 'paid', entityRefs: [], description: 'D', status: 'requested' as const };
  assert.equal(requestDirection({ targetModule: 'billing', path: 'a', value: { ...base, requestedBy: 'orders' } }, 'orders'), 'sent');
  assert.equal(requestDirection({ targetModule: 'billing', path: 'a', value: { ...base, requestedBy: 'orders' } }, 'billing'), 'received');
  assert.equal(requestDirection({ targetModule: 'organization', path: 'a', value: { ...base, requestedBy: 'orders', to: 'future' } }, 'future'), 'received');
  assert.equal(requestExportName('orders', 'paymentDone'), 'ordersPaymentDoneRequest');
});

test('selects integration, I11 and I12 issues only', () => {
  const issues = integrationOracleIssues([
    { artifact: 'integration.defs.ts', path: '$', severity: 'error', code: 'X', message: 'x', source: 'gate' },
    { artifact: 'module', path: '$', severity: 'warning', code: 'NS5_FINALIZE_I11_INBOUND_PENDING_IN_SIBLING', message: 'i11', source: 'oracle' },
    { artifact: 'module', path: '$', severity: 'error', code: 'NS5_FINALIZE_I12', message: 'i12', source: 'oracle' },
    { artifact: 'rules.defs.ts', path: '$', severity: 'error', code: 'I4', message: 'i4', source: 'oracle' },
  ]);
  assert.equal(issues.length, 3);
});

test('reads integration-v3 as the current v2 shape', () => {
  const view = normalizeIntegration({
    schemaVersion: '2026-11-17-ns5-integration-v3', moduleName: 'orders', inbound: [], outbound: [], plugins: [],
  });
  assert.equal(view.schema, 'v2');
});

test('reads v4 as current while preserving legacy lists and the complete artifact', () => {
  const artifact = {
    schemaVersion: '2026-11-19-ns5-integration-v4', moduleName: 'orders',
    inbound: [{ id: 'received', kind: 'event', from: 'billing', description: 'Received', entityRefs: ['Order'] }],
    outbound: [{ id: 'sent', kind: 'event', to: 'billing', description: 'Sent', entityRefs: ['Order'] }],
    plugins: [{ pluginId: 'stripe', description: 'Payment', usedBy: ['checkout.pay'] }],
    connections: [{ connectionId: 'stripe', operationId: 'charge', direction: 'call', usedBy: ['checkout.pay'], description: 'Charge' }],
    externalSystems: [{ id: 'stripe', title: 'Stripe', description: 'Payments', settings: [], operations: [] }],
  } satisfies Ns5IntegrationArtifact;
  const view = normalizeIntegration(artifact);
  assert.equal(view.schema, 'v2');
  assert.equal(view.inbound[0].id, 'received');
  assert.equal(view.outbound[0].id, 'sent');
  assert.equal(view.plugins[0].pluginId, 'stripe');
  assert.deepEqual(view.connections, artifact.connections);
  assert.deepEqual(view.externalSystems, artifact.externalSystems);
  assert.strictEqual(view.raw, artifact);
  assert.strictEqual(integrationArtifactFromView(view), artifact);
});

test('normalizes nested v4 systems and connections while retaining raw input', () => {
  const raw = {schemaVersion: '2026-11-19-ns5-integration-v4',
    connections: [{connectionId: 'mail', operationId: 'send', direction: 'call', usedBy: ['flow.send'], description: 'Send'}],
    externalSystems: [{id: 'mail', title: 'Mail', description: 'Email',
      settings: [{id: 'key', title: 'API key', description: 'Credential', secret: true}],
      operations: [{operationId: 'send', direction: 'call', description: 'Send mail'}]}]};
  const view = normalizeIntegration(raw);
  assert.deepEqual(view.connections, raw.connections);
  assert.deepEqual(view.externalSystems, raw.externalSystems);
  assert.strictEqual(view.raw, raw);
  for (const version of ['integration-v1', 'integration-v2', 'integration-v3']) {
    const legacy = normalizeIntegration({schemaVersion: version});
    assert.deepEqual(legacy.connections, []);
    assert.deepEqual(legacy.externalSystems, []);
  }
});

test('system, setting and operation patches preserve identities, sibling lists and source', () => {
  const original: Ns5IntegrationArtifact = {
    schemaVersion: '2026-11-19-ns5-integration-v4', moduleName: 'orders', inbound: [], outbound: [], plugins: [],
    connections: [
      {connectionId: 'mail', operationId: 'send', direction: 'call', usedBy: [], description: 'Send'},
      {connectionId: 'mail', operationId: 'receive', direction: 'serve', usedBy: ['flow.receive'], description: 'Receive'},
      {connectionId: 'other', operationId: 'send', direction: 'call', usedBy: [], description: 'Other send'},
    ],
    externalSystems: [
      {id: 'mail', title: 'Mail', description: 'Email',
        settings: [{id: 'key', title: 'Key', description: 'Old', secret: true}, {id: 'url', title: 'URL', description: 'Host', secret: false}],
        operations: [{operationId: 'send', direction: 'call', description: 'Old'}, {operationId: 'receive', direction: 'serve', description: 'Arrival'}]},
      {id: 'other', title: 'Other', description: 'Other system', settings: [], operations: []},
    ],
  };
  const snapshot = structuredClone(original);
  const system = patchExternalSystem(original, 'mail', {title: 'Mailer', ...{id: 'renamed', settings: []}});
  const setting = patchExternalSetting(system, 'mail', 'key', {secret: false, description: 'New', ...{id: 'renamed'}});
  assert.deepEqual(system.connections, snapshot.connections);
  assert.deepEqual(setting.connections, snapshot.connections);
  const operation = patchExternalOperation(setting, 'mail', 'send', {direction: 'serve', description: 'New', ...{operationId: 'renamed'}});
  assert.deepEqual(operation.externalSystems?.[0], {
    ...snapshot.externalSystems?.[0], title: 'Mailer',
    settings: [{id: 'key', title: 'Key', description: 'New', secret: false}, snapshot.externalSystems?.[0].settings[1]],
    operations: [{operationId: 'send', direction: 'serve', description: 'New'}, snapshot.externalSystems?.[0].operations[1]],
  });
  assert.deepEqual(operation.externalSystems?.[1], snapshot.externalSystems?.[1]);
  assert.deepEqual(operation.connections, [
    {...snapshot.connections?.[0], direction: 'serve'},
    snapshot.connections?.[1], snapshot.connections?.[2],
  ]);
  assert.deepEqual(original, snapshot);
});

test('only recognized current versions expose their raw artifact', () => {
  for (const version of ['2026-09-12-ns5-integration-v2', '2026-11-17-ns5-integration-v3', '2026-11-19-ns5-integration-v4', '2026-11-20-ns5-integration-v5']) {
    const artifact = { schemaVersion: version, moduleName: 'orders', inbound: [], outbound: [], plugins: [] };
    assert.strictEqual(integrationArtifactFromView(normalizeIntegration(artifact)), artifact);
  }
  for (const version of ['2026-09-10-ns5-integration-v1', 'unrecognized']) {
    const artifact = { schemaVersion: version, moduleName: 'orders', inbound: [], outbound: [], plugins: [] };
    assert.equal(integrationArtifactFromView(normalizeIntegration(artifact)), null);
  }
});

test('reads the frozen compras v2 outbound events', () => {
  const view = normalizeIntegration(comprasIntegration);
  assert.equal(view.schema, 'v2');
  assert.equal(view.outbound.length, 1);
  assert.equal(view.outbound[0].to, 'controleEstoque');
  assert.match(view.outbound[0].on || '', /^GoodsReceipt\./u);
});


test('editing an existing integration preserves identities, sibling items and artifact metadata', () => {
  const artifact = structuredClone(comprasIntegration);
  const original = structuredClone(artifact);
  const changed = patchIntegrationItem(artifact, 'outbound', 0, {description: 'New description', to: 'any'});
  assert.equal(changed.outbound[0].description, 'New description');
  assert.equal(changed.outbound[0].to, 'any');
  assert.deepEqual(changed.outbound[0], {...original.outbound[0], description: 'New description', to: 'any'});
  assert.deepEqual(changed.inbound, original.inbound);
  assert.deepEqual(changed.plugins, original.plugins);
  assert.equal(changed.schemaVersion, original.schemaVersion);
  assert.equal(changed.moduleName, original.moduleName);
  assert.deepEqual(artifact, original);
});

test('identity fields remain protected even from an untyped caller, including an absent event', () => {
  const artifact = structuredClone(comprasIntegration);
  delete artifact.outbound[0].event;
  const changed = patchIntegrationItem(artifact, 'outbound', 0, {description: 'Changed', ...{id: 'renamed', event: 'renamedEvent'}});
  assert.equal(changed.outbound[0].id, artifact.outbound[0].id);
  assert.equal(Object.hasOwn(changed.outbound[0], 'event'), false);
  assert.equal(changed.outbound.length, artifact.outbound.length);
});


test('every integration field label is translated in English and Portuguese', async () => {
  assert.equal(INTEGRATION_ITEM_LABELS.entityRefs, 'integration.entities');
  assert.equal(INTEGRATION_ITEM_LABELS.transitionRef, 'integration.transition');
  assert.equal(INTEGRATION_ITEM_LABELS.description, 'integration.itemDescription');
  for (const language of ['en', 'pt']) {
    const [messages] = await loadNewReleaseMessages(102035, language);
    for (const key of Object.values(INTEGRATION_ITEM_LABELS)) assert.ok(messages[key]?.trim(), `${language}: ${key}`);
  }
});

test('inbound entity selection preserves identities, writes and other integration values', () => {
  const artifact = structuredClone(comprasIntegration);
  artifact.inbound = [{id: 'received', event: 'receivedEvent', kind: 'event', from: 'orders',
    effect: 'create', writes: ['Receipt'], description: 'Arrival', entityRefs: ['LegacyEntity']}];
  const original = structuredClone(artifact);
  const changed = patchIntegrationItem(artifact, 'inbound', 0, {entityRefs: ['Receipt', 'LegacyEntity']});
  assert.deepEqual(changed.inbound[0], {...original.inbound[0], entityRefs: ['Receipt', 'LegacyEntity']});
  assert.deepEqual(changed.outbound, original.outbound);
  assert.deepEqual(changed.plugins, original.plugins);
  assert.deepEqual(artifact, original);
});
