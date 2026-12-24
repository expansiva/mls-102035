/// <mls fileReference="_102035_/l2/newRelease/widgets/integration/integration.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import type { Ns5IntegrationItem } from '../../../solution/types.js';
import type { IntegrationFitRowView } from '../../integrationFitView.js';
import { createNewReleaseTranslator, loadNewReleaseMessages } from '../../helpers/i18n.js';

const documentStub = globalThis.document as Document & Record<string, unknown>;
documentStub.createTreeWalker = (() => ({ nextNode: () => null, currentNode: null })) as never;
documentStub.createElement = ((tag: string) => ({ tagName: tag.toUpperCase(), textContent: '' })) as never;
documentStub.createComment = (() => ({})) as never;
documentStub.head = { querySelector: () => null, appendChild: () => undefined } as never;
(globalThis as unknown as { window: typeof globalThis }).window = globalThis;
if (!globalThis.customElements) (globalThis as unknown as { customElements: unknown }).customElements = { define() {}, get() {} };
if (!globalThis.HTMLElement) (globalThis as unknown as { HTMLElement: unknown }).HTMLElement = class extends EventTarget {};

const require = createRequire(import.meta.url);
const loader = require('node:module') as { _load: (request: string, ...args: unknown[]) => any };
const previousLoad = loader._load;
loader._load = function (request, ...args) {
  if (request === 'lit/decorators.js') return { customElement: () => () => undefined,
    property: () => () => undefined, state: () => () => undefined };
  return previousLoad.call(this, request, ...args);
};
const widget = import('./integration.ts').finally(() => { loader._load = previousLoad; });

function templateText(value: any): string {
  if (value?.strings) return value.strings.reduce((text: string, part: string, index: number) => text + part + templateText(value.values[index]), '');
  return Array.isArray(value) ? value.map(templateText).join('') : typeof value === 'string' ? value : '';
}

test('integration detail shows origin, missing actions and event fields in all languages', async () => {
  const { NewReleaseIntegration102035 } = await widget;
  const inbound = { id: 'received', kind: 'event', description: '', entityRefs: [], maps: [
    { field: 'Invoice.id', from: 'Order.id' },
    { field: 'Invoice.kind', from: '', whenMissing: { source: 'fixed', how: 'Always retail' } },
    { field: 'Invoice.total', from: '', whenMissing: { source: 'computed', how: 'Sum lines' } },
    { field: 'Invoice.owner', from: '', whenMissing: { source: 'person', how: 'Clerk fills it' } },
    { field: 'Invoice.note', from: '', whenMissing: { source: 'none', how: 'Starts empty' } },
  ] } satisfies Ns5IntegrationItem;
  const outbound = { id: 'published', kind: 'event', description: '', entityRefs: [], carries: ['Invoice.id', 'Invoice.total'] } satisfies Ns5IntegrationItem;
  for (const [language, labels] of [
    ['en', ['From', 'Fixed value', 'Calculated', 'Completed by a person', 'Starts without it']],
    ['pt', ['De', 'Valor fixo', 'Calculado', 'Preenchido por uma pessoa', 'Começa sem ele']],
    ['es', ['De', 'Valor fijo', 'Calculado', 'Completado por una persona', 'Comienza sin él']],
  ] as const) {
    const view = new NewReleaseIntegration102035();
    view.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, language));
    const detail = templateText(view['renderItemDetail'](inbound, 'inbound'));
    for (const text of [...labels, 'Invoice.id', 'Order.id', 'Always retail', 'Sum lines', 'Clerk fills it', 'Starts empty']) assert.ok(detail.includes(text), `${language}: ${text}`);
    assert.ok(!detail.includes('[object Object]'));
    assert.ok(templateText(view['renderItemDetail'](outbound, 'outbound')).includes('Invoice.total'));
    const old = { id: 'old', kind: 'event', description: '', entityRefs: [] } satisfies Ns5IntegrationItem;
    assert.ok(!templateText(view['renderItemDetail'](old, 'inbound')).includes('[object Object]'));
  }
});

test('fit detail labels handled and stale source without missing keys', async () => {
  const { NewReleaseIntegration102035 } = await widget;
  const view = new NewReleaseIntegration102035();
  view.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, 'en'));
  const base = { id: 'event|field', key: 'event', inboundId: 'received', producer: 'orders', event: 'paid', field: 'Invoice.id', from: '' };
  const handled = templateText(view['renderFitRow']({ ...base, state: 'handled', value: 'clerk' } as IntegrationFitRowView));
  const stale = templateText(view['renderFitRow']({ ...base, state: 'staleSource', from: 'Order.old' } as IntegrationFitRowView));
  assert.ok(handled.includes('Handled by this module: clerk'));
  assert.ok(stale.includes('Source no longer exists'));
  assert.ok(!stale.includes('Source no longer exists: orders'));
  assert.ok(stale.includes('Order.old'));
  assert.ok(!stale.includes('integration.fit.staleSource'));
});
