import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { appendPage, catalogRequest, emptyCatalogFilters, searchBody, type CatalogCard, type CatalogPage, type CatalogPost } from './browserCore.js';

// Load Lit's Node templates without the incomplete document from the shared L2 setup.
const documentStub = Object.getOwnPropertyDescriptor(globalThis, 'document');
const loader = require('node:module') as { _load: (request: string, ...args: unknown[]) => unknown };
const previousLoad = loader._load;
let browserModule: typeof import('./browser.js');
try {
  Reflect.deleteProperty(globalThis, 'document');
  loader._load = function (request, ...args) {
    if (request === '/_102029_/l2/stateLitElement.js') return { StateLitElement: class {} };
    if (request === 'lit/decorators.js') {
      const decorator = () => () => undefined;
      return { customElement: decorator, property: decorator, state: decorator };
    }
    return previousLoad.call(this, request, ...args);
  };
  browserModule = require('./browser.ts');
} finally {
  loader._load = previousLoad;
  if (documentStub) Object.defineProperty(globalThis, 'document', documentStub);
}
const { NewReleaseCatalogBrowser102035 } = browserModule;

const first: CatalogCard = { id: 'a', title: 'Telegram', summary: 'Messages', category: 'communication', starsAverage: 4.5, starsCount: 2, copiesCount: 3 };
const second: CatalogCard = { ...first, id: 'b', title: 'Calendar' };

test('facets, empty search, filtered search, next page and item use simulated /exec', async () => {
  const calls: Record<string, unknown>[] = [];
  const post: CatalogPost = async body => {
    calls.push(body);
    if (body.action === 'catalogFacets') return { ok: true, status: 200, body: { countries: [{ code: 'BR', count: 2 }], categories: [{ code: 'communication', count: 1 }], languages: [{ code: 'pt', count: 1 }] } };
    if (body.action === 'catalogSearch') return { ok: true, status: 200, body: body.cursor ? { items: [first, second], semantic: true, nextCursor: null, sort: 'stars' } : body.q ? { items: [first], semantic: true, nextCursor: 'page2', sort: 'stars' } : { items: [], semantic: false, nextCursor: null, sort: 'relevance' } };
    return { ok: true, status: 200, body: { item: { ...first, description: 'Full details' }, versions: [{ version: 1, createdAt: '2026-12-01' }], comments: [{ id: 'c', userName: 'Ana', text: 'Works', createdAt: '2026-12-01' }], starsDistribution: { '5': 2 } } };
  };
  const facets = await catalogRequest<{ countries: Array<{ code: string }> }>(post, { action: 'catalogFacets', project: 1 });
  assert.equal(facets.countries[0]?.code, 'BR');
  const empty = await catalogRequest<{ items: CatalogCard[] }>(post, searchBody(1, emptyCatalogFilters, 'pt', null));
  assert.deepEqual(empty.items, []);
  const filters = { ...emptyCatalogFilters, q: 'telegram', country: 'BR', includeOtherCountries: true, category: 'communication', language: 'pt', sort: 'stars' as const };
  const page1 = await catalogRequest<CatalogPage>(post, searchBody(1, filters, 'pt', null));
  const page2 = await catalogRequest<CatalogPage>(post, searchBody(1, filters, 'pt', page1.nextCursor));
  assert.deepEqual(appendPage(page1.items, page2).map(item => item.id), ['a', 'b']);
  assert.equal(calls[2]?.includeOtherCountries, true);
  assert.equal(calls[3]?.cursor, 'page2');
  const detail = await catalogRequest<{ item: { description: string }; versions: unknown[]; comments: unknown[] }>(post, { action: 'catalogItem', project: 1, itemId: 'a', lang: 'pt' });
  assert.equal(detail.item.description, 'Full details');
  assert.equal(detail.versions.length, 1);
  assert.equal(detail.comments.length, 1);
});

test('server error remains visible to caller', async () => {
  await assert.rejects(() => catalogRequest(() => Promise.resolve({ ok: false, status: 403, body: { code: 'DENIED', error: 'Access denied by catalog' } }), { action: 'catalogItem' }), /Access denied by catalog/);
});

test('changed filters restart cursor', () => {
  assert.equal(searchBody(1, { ...emptyCatalogFilters, q: 'new' }, 'en', null).cursor, undefined);
  assert.equal(searchBody(1, emptyCatalogFilters, 'en', 'next').cursor, 'next');
});

test('regional Studio locales select the interface and the search and item request languages', async t => {
  const calls: Record<string, unknown>[] = [];
  t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body));
    calls.push(body);
    if (body.action === 'catalogItem') {
      return Response.json({ item: first, versions: [], starsDistribution: {}, comments: [] });
    }
    return Response.json({ items: [], nextCursor: null });
  });

  for (const [lang, expected, label] of [
    ['pt-BR', 'pt', 'Pesquisar módulos'],
    ['en-US', 'en', 'Search modules'],
    ['es-MX', 'es', 'Buscar módulos'],
    ['fr-FR', 'en', 'Search modules'],
  ]) {
    const browser = new NewReleaseCatalogBrowser102035();
    browser.lang = lang;
    browser.firstUpdated();
    browser.updated(new Map());
    assert.equal(browser.render().values[0], label);
    assert.equal(calls.at(-1)?.action, 'catalogSearch');
    assert.equal(calls.at(-1)?.lang, expected);

    browser.itemId = first.id;
    browser.updated(new Map([['itemId', '']]));
    assert.equal(calls.at(-1)?.action, 'catalogItem');
    assert.equal(calls.at(-1)?.lang, expected);
  }
  await setImmediate();
});

test('a facet failure stays visible when search restarts and after it succeeds', async t => {
  const facetError = 'Catalog filters are unavailable';
  t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body));
    if (body.action === 'catalogFacets') {
      if (body.project === 1) return Response.json({ error: facetError }, { status: 503 });
      return Response.json({ countries: [], categories: [], languages: [] });
    }
    return Response.json({ items: [first], nextCursor: null });
  });

  const browser = new NewReleaseCatalogBrowser102035();
  browser.project = 1;
  browser.firstUpdated();
  browser.updated(new Map());
  await setImmediate();
  const facetAlertVisible = () => browser.render().values.some(
    value => value?.strings?.[0].includes('role="alert"') && value.values[0] === facetError,
  );
  assert.equal(facetAlertVisible(), true);

  const search = browser['search'](false);
  assert.equal(facetAlertVisible(), true);
  await search;
  assert.equal(facetAlertVisible(), true);

  browser.project = 2;
  browser.updated(new Map([['project', 1]]));
  await setImmediate();
  assert.equal(facetAlertVisible(), false);
});
