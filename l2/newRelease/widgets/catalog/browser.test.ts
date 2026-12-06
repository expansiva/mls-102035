import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { installMlsStub } from '../../../../../test/mlsStub.js';
import { appendPage, catalogRequest, emptyCatalogFilters, searchBody, type CatalogCard, type CatalogPage, type CatalogPost } from './browserCore.js';

type ImportModule = typeof import('../../catalog/import.js').importModule;
let importModule: ImportModule;
const CATALOG_IMPORT_MODULE_EXISTS = 'CATALOG_IMPORT_MODULE_EXISTS';
const CATALOG_IMPORT_DRAFT_SAVE_FAILED = 'CATALOG_IMPORT_DRAFT_SAVE_FAILED';
class CatalogImportRefusal extends Error {
  constructor(readonly code = CATALOG_IMPORT_MODULE_EXISTS) { super(code); }
}
const listModules = { current: async () => [] as Array<{ name: string; title: string; status: string; module: object }> };

// Load Lit's Node templates without the incomplete document from the shared L2 setup.
const documentStub = Object.getOwnPropertyDescriptor(globalThis, 'document');
const loader = require('node:module') as { _load: (request: string, ...args: unknown[]) => unknown };
const previousLoad = loader._load;
let browserModule: typeof import('./browser.js');
let serviceModule: typeof import('../../../../../mls-102020/l2/aura/services/serviceBehavior.js');
try {
  Reflect.deleteProperty(globalThis, 'document');
  loader._load = function (request, ...args) {
    if (request === '/_102029_/l2/stateLitElement.js') return { StateLitElement: class {} };
    if (request === 'lit/decorators.js') {
      const decorator = () => () => undefined;
      return { customElement: decorator, property: decorator, state: decorator };
    }
    if (request === '/_102035_/l2/newRelease/catalog/import.js') {
      return { CATALOG_IMPORT_MODULE_EXISTS, CATALOG_IMPORT_DRAFT_SAVE_FAILED, CatalogImportRefusal, importModule: (...args: Parameters<ImportModule>) => importModule(...args) };
    }
    if (request === '/_102035_/l2/solution/fs.js') {
      return {
        liveFiles: (files: Record<string, { status?: string }>) => Object.values(files).filter(file => file.status !== 'deleted'),
        fileExists: ({ project, level, folder, shortName, extension }: import('/_102035_/l2/solution/fs.js').Ns5FileInfo) =>
          Object.values(mls.stor.files).some(file => file?.status !== 'deleted' && file?.project === project
            && file.level === level && file.folder === folder && file.shortName === shortName && file.extension === extension),
      };
    }
    if (request === '/_102027_/l2/serviceBase.js') return { ServiceBase: class { requestUpdate() {} } };
    if (request === '/_102035_/l2/newRelease/helpers/l4Reader.js') return { listNs5ModuleSummaries: () => listModules.current() };
    if (request === '/_102035_/l2/newRelease/helpers/revisionSelection.js') {
      return { listReleaseChoices: async () => [], revisionsForKnob: () => ['asis'], selectedRevisionIndex: () => 1 };
    }
    if (request === '/_102035_/l2/newRelease/helpers/context.js') return { announceNewReleaseContext() {} };
    if (request === '/_102035_/l2/solution/candidate/moduleRevision.js') return { readActiveL4Change: async () => null };
    if (/^\/_\d+_\//.test(request)) return {};
    return previousLoad.call(this, request, ...args);
  };
  browserModule = require('./browser.ts');
  serviceModule = require('../../../../../mls-102020/l2/aura/services/serviceBehavior.ts');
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

test('server error preserves its code without exposing the raw message', async () => {
  await assert.rejects(() => catalogRequest(() => Promise.resolve({ ok: false, status: 403, body: { code: 'DENIED', error: 'Access denied by catalog' } }), { action: 'catalogItem' }), { code: 'DENIED' });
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
  t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body));
    if (body.action === 'catalogFacets') {
      if (body.project === 1) return Response.json({ code: 'catalog.unknown', error: 'Catalog filters are unavailable' }, { status: 503 });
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
    value => value?.strings?.[0].includes('role="alert"') && value.values[0] === 'Could not load catalog. Please try again.',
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

test('simultaneous errors render once by code in each language; empty search has a filter message', async t => {
  let failing = true;
  t.mock.method(globalThis, 'fetch', async () => failing
    ? Response.json({ code: 'catalog.not_configured', msg: 'Raw English server error' }, { status: 503 })
    : Response.json({ items: [], nextCursor: null, countries: [], categories: [], languages: [] }));
  for (const [lang, expected, empty] of [
    ['pt-BR', 'Este projeto não está ligado ao catálogo. Crie ou refaça o projeto para usar o catálogo.', 'Nenhum módulo encontrado com esses filtros.'],
    ['en-US', 'This project is not connected to the catalog. Create or recreate the project to use the catalog.', 'No modules found with these filters.'],
    ['es-MX', 'Este proyecto no está conectado al catálogo. Crea o vuelve a crear el proyecto para usar el catálogo.', 'No se encontraron módulos con estos filtros.'],
  ]) {
    const browser = new NewReleaseCatalogBrowser102035();
    browser.lang = lang;
    browser.firstUpdated();
    await setImmediate();
    const alert = browser.render().values.filter(value => value?.strings?.[0].includes('role="alert"'));
    assert.equal(alert.length, 1);
    assert.equal(alert[0].values[0], expected);
    failing = false;
    await Promise.all([browser['loadFacets'](), browser['search'](false)]);
    assert.ok(JSON.stringify(browser.render()).includes(empty));
    failing = true;
  }
});

const archive = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0xa2]);
const download = {
  encoding: 'base64',
  data: archive.toString('base64'),
  sizeBytes: archive.length,
  sha256: createHash('sha256').update(archive).digest('hex'),
  version: 2,
};

function copyBrowser(source?: string, slug = 'telegram') {
  const browser = new NewReleaseCatalogBrowser102035();
  browser.project = 102047;
  browser.lang = 'pt-BR';
  browser['detail'] = {
    item: { ...first, slug, description: 'Full details' },
    versions: [{ version: 2, createdAt: '', ...(source ? { source: { module: source } } : {}) }, { version: 1, createdAt: '' }],
    comments: [],
    starsDistribution: {},
  };
  let selected: import('./browser.js').CatalogCopySelection | undefined;
  browser.onCopyImported = async result => { selected = result; };
  return {
    browser,
    selected: () => selected,
    start() {
      const button = browser['renderCopy'](browser['detail']!);
      assert.ok(typeof button === 'object');
      button.values[0]();
    },
  };
}

test('suggests the catalog slug, downloads once, and selects the new module only after import', async t => {
  installMlsStub();
  const { browser, start } = copyBrowser();
  const service = new serviceModule.ServiceBehavior102020();
  service['_projects'] = [browser.project];
  service['_eligibleProjects'] = [browser.project];
  const modules = [{ name: 'a', title: 'Existing', status: 'unknown' as const, module: {} }];
  service['_modules'] = [...modules] as unknown as typeof service['_modules'];
  service['_moduleValue'] = 2;
  service['_openModuleBlueprint'] = async () => {};
  listModules.current = async () => modules;
  browser.onCopyImported = service['_selectCatalogCopy'];
  browser.onCopyBusy = busy => { service['_copying'] = busy; };
  start();
  assert.equal(browser['copyName'], 'telegram');

  const calls: Record<string, unknown>[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, request: RequestInit) => {
    assert.equal(url, '/exec');
    assert.equal(request.method, 'POST');
    calls.push(JSON.parse(String(request.body)));
    return Response.json(download);
  });
  const started = Promise.withResolvers<void>();
  const finish = Promise.withResolvers<void>();
  importModule = async (project, bytes, meta) => {
    assert.equal(project, 102047);
    assert.deepEqual(Buffer.from(bytes), archive);
    assert.deepEqual(meta, { module: 'telegram', itemId: 'a', version: '2', title: 'Telegram' });
    started.resolve();
    await finish.promise;
    modules.push({ name: meta.module, title: meta.title, status: 'unknown', module: {} });
    Object.assign(mls.stor.files, {
      origin: { project, level: 4, folder: `${meta.module}/pipeline/catalog`, shortName: 'origin', extension: '.json', status: 'nochange' },
    });
    return { missing: ['mail'] };
  };
  const operation = browser['copy']();
  await browser['copy']();
  await Promise.race([started.promise, operation.then(() => assert.fail(browser['copyError'] || 'Copy finished before importing'))]);
  assert.deepEqual(calls, [{ action: 'catalogCopy', project: 102047, itemId: 'a', module: 'telegram' }]);
  assert.equal(service['_isNewModule'], true);
  assert.equal(service['_copying'], true);
  finish.resolve();
  await operation;
  assert.equal(service['_module']?.name, 'telegram');
  assert.equal(service['_version'], 'asis');
  assert.equal(service['_catalogCopy']?.missing[0], 'mail');
  assert.equal(service['_statusLabel'](), 'Not generated yet');
  const card = service['_renderContextCard']();
  assert.ok(typeof card === 'object');
  const missing = card.values.find(value => value?.strings?.[0].includes('role="status"'));
  assert.equal(missing.values[0], 'Missing dependencies');
  assert.equal(missing.values[1][0].values[0], 'mail');
  assert.equal(service['_copying'], false);
});

test('adjustment opens the target context and waits for its request field, preserving existing text', async t => {
  const modules = ['consumer', 'producer'].map(name => ({ name, title: name, status: 'unknown', module: {} }));
  t.mock.method(listModules, 'current', async () => modules);
  let onMutation: () => void;
  const previousObserver = Object.getOwnPropertyDescriptor(globalThis, 'MutationObserver');
  Object.defineProperty(globalThis, 'MutationObserver', {
    configurable: true,
    value: class {
      constructor(callback: () => void) { onMutation = callback; }
      observe() {}
      disconnect() {}
    },
  });
  t.after(() => {
    if (previousObserver) Object.defineProperty(globalThis, 'MutationObserver', previousObserver);
    else Reflect.deleteProperty(globalThis, 'MutationObserver');
  });
  const field = { value: '', disabled: false, closest: () => null };
  let ready = false;
  let destinationTab = '';
  const requests: string[] = [];
  const root = {
    isConnected: true,
    project: 102047,
    moduleName: 'consumer',
    version: 'asis',
    requestBusy: false,
    data: { module: {} } as { module: object } | null,
    updateComplete: Promise.resolve(true),
    querySelector: (selector: string) => ready ? selector === '#nr-change-request' ? field : {} : null,
    dispatchEvent(event: CustomEvent) {
      if (event.type === 'nr-navigate') destinationTab = event.detail.tab;
      if (event.type === 'nr-request-change') requests.push(event.detail.text);
    },
  };
  Object.defineProperty(document, 'querySelector', { configurable: true, value: () => root });
  t.after(() => Reflect.deleteProperty(document, 'querySelector'));

  for (const [existingText, initiallyReady, oldDomReady, disabled, busy] of [
    ['', false, false, false, false],
    ['My unsaved request', false, false, false, false],
    ['  ', false, false, false, false],
    ['', true, false, false, false],
    ['', false, true, false, false],
    ['', true, false, true, false],
    ['', true, false, false, true],
  ] as const) {
    root.moduleName = 'consumer';
    field.value = existingText;
    field.disabled = disabled;
    root.requestBusy = busy;
    ready = (initiallyReady || oldDomReady) && !busy;
    destinationTab = '';
    requests.length = 0;
    const service = new serviceModule.ServiceBehavior102020();
    service['_projects'] = [root.project];
    service['_eligibleProjects'] = [root.project];
    service['_modules'] = modules as unknown as typeof service['_modules'];
    service['_loading'] = false;
    service['_announceContext'] = () => {
      root.moduleName = service['_module']!.name;
      root.data = initiallyReady ? { module: {} } : null;
    };
    service['_openModuleBlueprint'] = async () => assert.fail('Remounting would discard request drafts');

    await service['_onOpenModuleRequest'](new CustomEvent('nr-open-module-request', {
      detail: { moduleName: 'producer', text: 'Suggested adjustment' },
    }));
    assert.equal(root.moduleName, 'producer');
    assert.equal(destinationTab, 'general');
    if (!initiallyReady) {
      assert.deepEqual(requests, []);
      root.data = { module: {} };
      ready = true;
      onMutation!();
    }

    assert.deepEqual(requests, existingText || disabled || busy ? [] : ['Suggested adjustment']);
    assert.equal(field.value, existingText);
    assert.equal(service['_unsavedModuleRequest'], existingText && !disabled && !busy ? 'producer' : null);
    assert.equal(service['_busyModuleRequest'], disabled || busy ? 'producer' : null);
    if (disabled || busy) {
      service['getMessageKey'] = () => 'en';
      assert.match(JSON.stringify(service.render()), /New Release is busy in this module/);
    }
  }
});

test('rejects a name that cannot be imported and an existing local L4 folder before /exec', async t => {
  installMlsStub({ files: { nested: { project: 102047, level: 4, folder: 'telegramOriginal/folder' } } });
  const { browser, start } = copyBrowser('telegramOriginal');
  const post = t.mock.method(globalThis, 'fetch', async () => Response.json(download));
  start();
  assert.equal(browser['copyName'], 'telegramOriginal');
  await browser['copy']();
  assert.match(browser['copyError'], /já existe.*Nenhuma cópia/);
  browser['copyName'] = 'legal-on-server';
  await browser['copy']();
  assert.match(browser['copyError'], /letra minúscula/);
  assert.equal(post.mock.callCount(), 0);
});

test('leaves the suggested name blank when the catalog slug cannot be imported', async t => {
  installMlsStub();
  const { browser, start } = copyBrowser(undefined, 'telegram-public');
  const post = t.mock.method(globalThis, 'fetch', async () => Response.json(download));
  start();
  assert.equal(browser['copyName'], '');
  await browser['copy']();
  assert.match(browser['copyError'], /letra minúscula/);
  assert.equal(post.mock.callCount(), 0);
});

test('sends an explicit numeric version and explains API refusals before attempting import', async t => {
  installMlsStub();
  const { browser, start, selected } = copyBrowser();
  start();
  browser['copyVersion'] = 2;
  importModule = async () => { assert.fail('A refused download must not be imported'); };
  let reply: Response;
  t.mock.method(globalThis, 'fetch', async (_url: string, request: RequestInit) => {
    assert.equal(JSON.parse(String(request.body)).version, 2);
    return reply;
  });
  for (const [status, code, msg, expected] of [
    [409, 'catalog.module_exists', 'Already exists', /Escolha outro nome.*Nenhuma cópia/],
    [413, 'catalog.package_too_large', 'The package exceeds 10 MB', /excede 10 MB/],
    [502, 'catalog.package_unavailable', 'Expired link', /indisponível.*Expired link/],
    [503, 'catalog.credential_rejected', '', /projeto não conseguiu acessar/],
    [503, 'catalog.not_configured', '', /indisponível para este projeto/],
    [503, 'catalog.transport_unavailable', '', /conectar ao catálogo/],
    [403, 'catalog.denied', 'Access denied', /Access denied/],
  ] as const) {
    reply = Response.json({ code, msg }, { status });
    await browser['copy']();
    assert.match(browser['copyError'], expected);
    assert.doesNotMatch(browser['copyError'], /já pode ter contado/);
  }
  assert.equal(selected(), undefined);
});

test('rejects malformed base64, wrong byte length, checksum, or version before import', async t => {
  installMlsStub();
  const { browser, start, selected } = copyBrowser();
  start();
  browser['copyVersion'] = 2;
  let reply: unknown;
  t.mock.method(globalThis, 'fetch', async () => Response.json(reply));
  const attempted = t.mock.fn<ImportModule>(async () => ({ missing: [] }));
  importModule = attempted;
  for (const fields of [
    { encoding: 'binary' }, { data: '????????' }, { sizeBytes: 4 }, { sha256: '0'.repeat(64) },
    { version: '2' }, { version: 1 },
  ]) {
    reply = { ...download, ...fields };
    await browser['copy']();
    assert.match(browser['copyError'], /pacote baixado é inválido/);
  }
  assert.equal(attempted.mock.callCount(), 0);
  assert.equal(selected(), undefined);
});

test('a local import failure warns that the download may already have counted a copy', async t => {
  installMlsStub();
  const { browser, start, selected } = copyBrowser();
  start();
  t.mock.method(globalThis, 'fetch', async () => Response.json(download));
  importModule = async () => { throw new Error('Storage failure'); };
  await browser['copy']();
  assert.match(browser['copyError'], /importar.*já pode ter contado/);
  assert.equal(selected(), undefined);

  importModule = async () => { throw new CatalogImportRefusal(); };
  await browser['copy']();
  assert.match(browser['copyError'], /ocupado.*já pode ter contado/);
  assert.equal(selected(), undefined);
});

test('a draft write failure shows the browser recovery warning without selecting the module', async t => {
  installMlsStub();
  const { browser, start, selected } = copyBrowser();
  start();
  t.mock.method(globalThis, 'fetch', async () => Response.json(download));
  importModule = async () => { throw new CatalogImportRefusal(CATALOG_IMPORT_DRAFT_SAVE_FAILED); };
  await browser['copy']();
  assert.match(browser['copyError'], /somente neste navegador.*rascunho.*já pode ter contado/);
  assert.equal(browser['copyImported'], false);
  assert.equal(selected(), undefined);
});
