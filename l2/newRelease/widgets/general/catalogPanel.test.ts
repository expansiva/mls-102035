/// <mls fileReference="_102035_/l2/newRelease/widgets/general/catalogPanel.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import type { CatalogCardOverride } from '/_102035_/l2/newRelease/catalog/card.js';
import type { CatalogExportRecord, CatalogProposedCard } from '/_102035_/l2/newRelease/catalog/client.js';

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
const approvedCard: CatalogProposedCard = {
  title: 'Desk visits', summary: 'Track field visits.', description: 'Coordinate recurring field visits.',
  keywords: ['fieldwork', 'scheduling'], category: 'operations', countries: ['BR', 'PT'], languages: ['pt-BR', 'en-US'],
  slug: 'field-desk', sourceLanguage: 'pt-PT', dependencies: { references: ['directory', 'accounting'] },
  l4SchemaVersion: '2026-09-10-ns5',
};
const rejectedCard = { ...approvedCard, title: 'Earlier desk visits' };
const records: CatalogExportRecord[] = [
  { requestId: 'req-a', status: 'pending', exportedAt: date, snapshot: 'zip-1', releaseId: 'snap-exported', proposed: approvedCard },
  { requestId: 'req-b', status: 'pending', exportedAt: date, snapshot: 'zip-1', releaseId: 'snap-other', proposed: rejectedCard },
  { requestId: 'req-older', status: 'superseded', exportedAt: date, snapshot: 'zip-1' },
];
const result = {
  modules: [
    { module: 'other', requests: [], item: null },
    {
      module: 'fieldDesk',
      requests: [
        { id: 'req-a', status: 'approved', version: 3, createdAt: date, proposed: { title: 'Server copy of the approved title' } },
        { id: 'req-b', status: 'rejected', reason: 'Please revise the card.', createdAt: date },
        { id: 'req-older', status: 'superseded', createdAt: date, proposed: { title: 'Legacy server card' } },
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
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? String(value) : '';
}

test('panel actions use the real version and block sharing during an implementation', () => {
  assert.deepEqual(catalogPanelActions('asis', false), { edit: true, share: true, history: true });
  assert.deepEqual(catalogPanelActions('asis', true), { edit: true, share: false, history: true });
  assert.deepEqual(catalogPanelActions('tobe', false), { edit: false, share: false, history: false });
  assert.deepEqual(catalogPanelActions('tobe', true), { edit: false, share: false, history: false });
  assert.deepEqual(catalogPanelActions('release:snap-exported', false), { edit: false, share: false, history: true });

  const view = new CatalogPanel102035();
  assert.match(templateText(view.render()), /Catalog card/);
  view.language = 'pt-BR';
  view.implementationActive = true;
  assert.match(templateText(view.render()), /Ver módulo exportado/);
  assert.match(templateText(view.render()), /Ficha do catálogo/);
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
  assert.deepEqual(asis?.requests.map(request => request.proposed), [approvedCard, rejectedCard, undefined]);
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
  const [approved, rejected, legacy] = [...markup.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(match => match[1]);
  for (const text of [
    'Approved', 'Desk visits', 'Track field visits.', 'Coordinate recurring field visits.', 'fieldwork, scheduling',
    'Operations', 'BR, PT', 'pt-BR, en-US', 'field-desk', 'pt-PT', 'directory, accounting', '2026-09-10-ns5',
  ]) assert.ok(approved?.includes(text), text);
  assert.match(rejected!, /Rejected[\s\S]*Rejection reason<\/strong> Please revise the card\.[\s\S]*Earlier desk visits/);
  assert.match(legacy!, /Replaced by a newer request/);
  assert.doesNotMatch(legacy!, /<dl>/);
  assert.doesNotMatch(markup, /Server copy of the approved title|Legacy server card/);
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

test('the card starts from the legacy draft, saves during implementation, and reloads the L4 definition', async t => {
  const view = new CatalogPanel102035();
  view.project = 102047;
  view.moduleName = 'fieldDesk';
  view.module = { title: 'Field desk', sourcePrompt: 'Tracks visits. More details.', productLanguages: ['en'] } as typeof view.module;
  Object.defineProperty(view, 'isConnected', { value: true });
  type Editor = {
    openCard(event: Event): Promise<void>;
    saveCard(): Promise<void>;
    exportCard(): Promise<void>;
    updateCard(change: CatalogCardOverride): void;
    canExport: boolean;
  };
  const editor = view as unknown as Editor;
  const legacyKey = '102047/4/fieldDesk/pipeline/catalog/card.json';
  const defsKey = '102047/4/fieldDesk/catalog.defs.ts';
  const legacy = t.mock.fn(async () => '{ "title": "Desk visits", "slug": "ignored" }');
  type File = { getContent(): Promise<string>; content?: string };
  const files: Record<string, File> = { [legacyKey]: { getContent: legacy } };
  const keyOf = (file: { project: number; level: number; folder: string; shortName: string; extension: string }) =>
    `${file.project}/${file.level}/${file.folder}/${file.shortName}${file.extension}`;
  const previous = mls.stor;
  t.after(() => { mls.stor = previous; });
  Object.assign(mls, { stor: {
    files,
    getKeyToFile: keyOf,
    addOrUpdateFile: async (info: Parameters<typeof keyOf>[0]) => {
      const file: File = { getContent: async () => file.content ?? '' };
      files[keyOf(info)] = file;
      return file;
    },
    localStor: { setContent: async (file: File, value: { content: string }) => {
      assert.equal(file, files[defsKey]);
      file.content = value.content;
    } },
  } });
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('unexpected /exec'); });
  const opened = { currentTarget: { open: true } } as unknown as Event;

  await editor.openCard(opened);
  await editor.exportCard();
  assert.match(templateText(view.render()), /General tab to export/);
  assert.equal(editor.canExport, false);
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal(files[defsKey], undefined);
  for (const title of ['', ' \t ']) {
    editor.updateCard({ title });
    for (const [language, message] of [
      ['en', 'Enter a title.'], ['pt-BR', 'Informe um título.'], ['es', 'Introduce un título.'],
    ]) {
      view.language = language;
      const markup = templateText(view.render());
      assert.ok(markup.includes(message));
      assert.match(markup, /type="button" \?disabled=true/);
    }
    await editor.saveCard();
    assert.equal(files[defsKey], undefined);
  }
  view.language = 'en';
  editor.updateCard({ title: 'Desk visits', summary: '', description: '', keywords: [], countries: [], languages: [] });
  assert.match(templateText(view.render()), /type="button" \?disabled=false/);
  await editor.saveCard();
  assert.doesNotMatch(files[defsKey].content!, /"category"/);
  assert.match(files[defsKey].content!, /"countries": \[\]/);
  assert.match(files[defsKey].content!, /"languages": \[\]/);
  assert.equal(editor.canExport, false);
  assert.match(templateText(view.render()), /type="submit"[^>]*>Send for approval/);

  view.implementationActive = true;
  editor.updateCard({ category: 'operations', summary: undefined, description: undefined, countries: undefined, languages: undefined });
  await editor.saveCard();
  assert.match(files[defsKey].content!, /^\/\/\/ <mls fileReference="_102047_\/l4\/fieldDesk\/catalog.defs.ts"/);
  assert.deepEqual(JSON.parse(files[defsKey].content!.split('export const definition = ')[1]!.replace(/;\s*$/, '')), {
    schemaVersion: '2026-12-02-l4-catalog-v1',
    moduleName: 'fieldDesk',
    title: 'Desk visits',
    summary: 'Tracks visits.',
    description: 'Tracks visits. More details.',
    keywords: [],
    category: 'operations',
    countries: ['INTL'],
    languages: ['en'],
  });
  assert.match(templateText(view.render()), /Card saved\./);
  assert.equal(editor.canExport, false);
  await editor.exportCard();
  assert.equal(fetch.mock.callCount(), 0);

  const reopened = new CatalogPanel102035();
  reopened.project = 102047;
  reopened.moduleName = 'fieldDesk';
  await (reopened as unknown as Editor).openCard(opened);
  assert.equal(legacy.mock.callCount(), 1);
  assert.deepEqual((reopened as unknown as { draft: unknown }).draft, {
    title: 'Desk visits', summary: 'Tracks visits.', description: 'Tracks visits. More details.',
    keywords: [], category: 'operations', countries: ['INTL'], languages: ['en'],
  });
  assert.equal((reopened as unknown as Editor).canExport, true);
});
