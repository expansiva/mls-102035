/// <mls fileReference="_102035_/l2/newRelease/widgets/general/catalogPanel.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import type { CatalogExportRecord } from '/_102035_/l2/newRelease/catalog/client.js';

const documentStub = globalThis.document as Document;
documentStub.createTreeWalker = (() => ({ nextNode: () => null })) as never;
documentStub.createElement = ((tag: string) => ({ tagName: tag.toUpperCase() })) as never;
documentStub.createComment = (() => ({})) as never;
documentStub.head = { querySelector: () => null, appendChild: () => undefined } as never;
(globalThis as unknown as { window: typeof globalThis }).window = globalThis;
(globalThis as unknown as { customElements: object }).customElements ??= { define() {}, get() {} };
(globalThis as unknown as { HTMLElement: object }).HTMLElement ??= class extends EventTarget {};

const loader = require('node:module') as { _load: (name: string, ...args: unknown[]) => unknown };
const previousLoad = loader._load;
let panel: typeof import('./catalogPanel.ts');
try {
  loader._load = function (name, ...args) {
    if (name === 'lit/decorators.js') return {
      customElement: () => () => undefined,
      property: () => () => undefined,
      state: () => () => undefined,
    };
    return previousLoad.call(this, name, ...args);
  };
  panel = require('./catalogPanel.ts');
} finally {
  loader._load = previousLoad;
}

const { catalogExportHistory, catalogPanelActions, CatalogPanel102035 } = panel;
const date = '2026-12-01T12:00:00.000Z';
const records: CatalogExportRecord[] = [
  { requestId: 'req-a', status: 'pending', exportedAt: date, snapshot: 'zip-1', releaseId: 'snap-exported' },
  { requestId: 'req-b', status: 'pending', exportedAt: date, snapshot: 'zip-1', releaseId: 'snap-other' },
  { requestId: 'req-older', status: 'superseded', exportedAt: date, snapshot: 'zip-1' },
];
const result = {
  modules: [
    { module: 'other', requests: [], item: null },
    {
      module: 'fieldDesk',
      requests: [
        { id: 'req-a', status: 'approved', version: 3, createdAt: date },
        { id: 'req-b', status: 'rejected', reason: 'Please revise the card.', createdAt: date },
      ],
      item: {
        id: 'item-id',
        status: 'approved',
        copiesCount: 5,
        versions: [{ version: 3, createdAt: date }],
        starsDistribution: { '5': 2 },
        comments: [{ userName: 'Rui', text: 'Helpful module.', createdAt: date }],
        openReports: [{ reason: 'wrong_content', createdAt: date }],
      },
    },
  ],
};

function templateText(value: unknown): string {
  if (Array.isArray(value)) return value.map(templateText).join('');
  if (value && typeof value === 'object' && 'strings' in value && 'values' in value) {
    const template = value as { strings: string[]; values: unknown[] };
    return template.strings.reduce((text, part, index) => text + part + templateText(template.values[index]), '');
  }
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

test('panel actions use the real version and block sharing during an implementation', () => {
  assert.deepEqual(catalogPanelActions('asis', false), { share: true, history: true });
  assert.deepEqual(catalogPanelActions('asis', true), { share: false, history: true });
  assert.deepEqual(catalogPanelActions('tobe', false), { share: false, history: false });
  assert.deepEqual(catalogPanelActions('tobe', true), { share: false, history: false });
  assert.deepEqual(catalogPanelActions('release:snap-exported', false), { share: false, history: true });

  const view = new CatalogPanel102035();
  assert.match(templateText(view.render()), /Export module to share/);
  view.language = 'pt-BR';
  view.implementationActive = true;
  assert.match(templateText(view.render()), /Ver módulo exportado/);
  assert.doesNotMatch(templateText(view.render()), /Exportar módulo para compartilhar/);
  view.version = 'tobe';
  assert.equal(templateText(view.render()), '');
  view.language = 'es';
  view.version = 'release:snap-exported';
  assert.match(templateText(view.render()), /Ver módulo exportado/);
  assert.doesNotMatch(templateText(view.render()), /Exportar módulo para compartir/);
});

test('catalogExported combines server history with local release ids and renders the catalog activity', async t => {
  const requests: unknown[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(url, '/exec');
    assert.equal(options.method, 'POST');
    assert.equal(options.credentials, 'same-origin');
    requests.push(JSON.parse(String(options.body)));
    return Response.json(result);
  });
  const asis = await catalogExportHistory(102047, 'fieldDesk', 'asis', records);
  assert.equal(asis?.snapshot, null);
  assert.deepEqual(asis?.requests.map(request => request.status), ['approved', 'rejected', 'superseded']);
  assert.equal(await catalogExportHistory(102047, 'fieldDesk', 'tobe', records), null);
  const exported = await catalogExportHistory(102047, 'fieldDesk', 'release:snap-exported', records);
  const unexported = await catalogExportHistory(102047, 'fieldDesk', 'release:snap-never', records);
  assert.deepEqual(exported?.snapshot, [{ date, status: 'approved', version: 3 }]);
  assert.deepEqual(unexported?.snapshot, []);
  assert.deepEqual(requests, Array.from({ length: 3 }, () => ({ action: 'catalogExported', project: 102047, module: 'fieldDesk' })));

  const view = new CatalogPanel102035();
  view.version = 'release:snap-exported';
  Object.assign(view, { history: exported });
  const markup = templateText(view.render());
  for (const text of ['exported as version 3', 'Please revise the card.', 'Copies', '5', '5★ (2)', 'Helpful module.', 'Incorrect content']) {
    assert.ok(markup.includes(text), text);
  }
  assert.doesNotMatch(markup, /req-a|item-id|snap-exported|zip-1/);
  Object.assign(view, { history: unexported });
  assert.match(templateText(view.render()), /This snapshot has not been exported/);
});

test('server refusals retain their reason and malformed responses do not look like empty history', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ statusCode: 403, msg: 'Access denied.' }));
  await assert.rejects(catalogExportHistory(102047, 'fieldDesk', 'asis', []), { message: 'Access denied.' });
  fetch.mock.mockImplementation(async () => Response.json({}));
  await assert.rejects(catalogExportHistory(102047, 'fieldDesk', 'asis', []), { code: 'catalog.invalid_body' });
});

test('the card reads and saves the module pipeline override and blocks an incomplete submission', async t => {
  const view = new CatalogPanel102035();
  view.project = 102047;
  view.moduleName = 'fieldDesk';
  Object.assign(view, { module: { title: 'Field desk', productLanguages: ['en'] } });
  Object.defineProperty(view, 'isConnected', { value: true });
  const editor = view as unknown as {
    openCard(event: Event): Promise<void>;
    saveCard(send: boolean): Promise<void>;
    updateCard(change: { category: 'operations' }): void;
  };
  const cardKey = '102047/4/fieldDesk/pipeline/catalog/card.json';
  let card = '{ "title": "Desk visits" }';
  const indexedCard = { getContent: async () => card };
  const previous = mls.stor;
  t.after(() => { mls.stor = previous; });
  Object.assign(mls, { stor: {
    files: { [cardKey]: indexedCard },
    getKeyToFile: (file: { project: number; level: number; folder: string; shortName: string; extension: string }) =>
      `${file.project}/${file.level}/${file.folder}/${file.shortName}${file.extension}`,
    localStor: { setContent: async (file: unknown, value: { content: string }) => {
      assert.equal(file, indexedCard);
      card = value.content;
    } },
  } });
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('unexpected /exec'); });

  await editor.openCard({ currentTarget: { open: true } } as unknown as Event);
  await editor.saveCard(true);
  assert.match(templateText(view.render()), /Choose a category\./);
  assert.equal(fetch.mock.callCount(), 0);
  assert.deepEqual(JSON.parse(card), { title: 'Desk visits' });

  editor.updateCard({ category: 'operations' });
  await editor.saveCard(false);
  assert.deepEqual(JSON.parse(card), { title: 'Desk visits', category: 'operations' });
  assert.match(templateText(view.render()), /Card saved\./);
});
