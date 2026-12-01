/// <mls fileReference="_102035_/l2/newRelease/widgets/general/originPanel.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import type { Ns5FileInfo } from '/_102035_/l2/solution/fs.js';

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
let panel: typeof import('./originPanel.ts');
let index: typeof import('../index.ts');
let general: typeof import('./general.ts');
try {
  loader._load = function (name, ...args) {
    if (name === 'lit/decorators.js') return {
      customElement: () => () => undefined,
      property: () => () => undefined,
      state: () => () => undefined,
      query: () => () => undefined,
    };
    return previousLoad.call(this, name, ...args);
  };
  panel = require('./originPanel.ts');
  index = require('../index.ts');
  general = require('./general.ts');
} finally {
  loader._load = previousLoad;
}

function templateText(value: unknown): string {
  if (Array.isArray(value)) return value.map(templateText).join('');
  if (value && typeof value === 'object' && 'values' in value) {
    const template = value as { strings?: string[]; values: unknown[] };
    return template.strings?.reduce((text, part, index) => text + part + templateText(template.values[index]), '') ?? templateText(template.values[1]);
  }
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? String(value) : '';
}

const project = 102047;
const itemId = '11a24cc4-71f4-4cde-a8b6-4d1086ce586e';
const targetId = '6f2e0ddb-33b1-4c0e-bd96-8531492f37f2';
const date = '2026-12-01T12:00:00Z';
const origin = { item: itemId, version: '2', title: 'Field Desk', date };
const card = {
  item: { id: itemId, title: 'Field Desk', summary: 'Plan visits.', description: '', starsCount: 3, starsAverage: 4 },
  versions: [{ version: 3 }, { version: 2 }],
  comments: [{ id: targetId, userName: 'Rui', text: 'Helpful module.', createdAt: date }],
  copiedByOrganization: true,
  myStars: null,
};

async function fixture(t: TestContext, withOrigin = true) {
  const previous = mls.stor;
  t.after(() => { mls.stor = previous; });
  Object.assign(mls, { stor: {
    files: withOrigin ? { '102047/4/fieldDesk/pipeline/catalog/origin.json': { getContent: async () => JSON.stringify(origin) } } : {},
    getKeyToFile: (file: Ns5FileInfo) => `${file.project}/${file.level}/${file.folder}/${file.shortName}${file.extension}`,
  } });
  const view = new panel.OriginPanel102035();
  view.project = project;
  view.moduleName = 'fieldDesk';
  const actions = view as unknown as {
    loadOrigin(): Promise<void>;
    openCard(): Promise<void>;
    rate(stars: number): Promise<void>;
    comment: string;
    postComment(event: Event): Promise<void>;
    startReport(type: 'item' | 'comment', targetId: string): void;
    reason: string;
    reportText: string;
    postReport(event: Event): Promise<void>;
  };
  await actions.loadOrigin();
  return { view, actions, text: () => templateText(view.render()) };
}

test('a module without origin has no panel or catalog request', async t => {
  const fetch = t.mock.method(globalThis, 'fetch');
  const { text } = await fixture(t, false);
  assert.equal(text(), '');
  assert.equal(fetch.mock.callCount(), 0);
});

test('General includes feedback for the current release, the pending change and a confirmed snapshot', () => {
  const view = new general.NewReleaseGeneral102035();
  Object.assign(view, {
    currentModule: () => ({ title: 'Field Desk' }),
    renderLanguagePanel: () => '',
    renderIdentity: () => '',
    renderDetails: () => '',
    renderPrompt: () => '',
  });
  for (const version of ['asis', 'tobe', 'release:snap-copied'] as const) {
    view.version = version;
    assert.match(templateText(view.render()), /<new-release--origin-panel-102035/);
  }
  view.originOutsideRevision = true;
  assert.doesNotMatch(templateText(view.render()), /<new-release--origin-panel-102035/);
});

test('an older snapshot mounts feedback outside its disabled revision fieldset', () => {
  const view = new index.NewReleaseIndex102035();
  view.version = 'release:base-copied';
  Object.assign(view, {
    loading: false,
    data: { module: { title: 'Field Desk' }, errors: [] },
    renderTabs: () => '',
    renderRequest: () => '',
    renderTobeStatus: () => '',
    renderCommonControls: () => '',
    renderDiffs: () => '',
    renderValidationLog: () => '',
  });
  assert.match(templateText(view.render()), /<fieldset class="nr-index__revision-content" \?disabled=true>[\s\S]*\.originOutsideRevision=true[\s\S]*<\/fieldset>\s*<new-release--origin-panel-102035/);
});

test('the original card displays and updates the organization rating, preserving it on a 4xx', async t => {
  const { view, actions, text } = await fixture(t);
  view.language = 'pt-BR';
  assert.match(text(), /Copiado de Field Desk, versão 2/);
  assert.doesNotMatch(text(), new RegExp(itemId));
  const calls: unknown[] = [];
  let myStars: number | null = null;
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(url, '/exec');
    assert.equal(options.method, 'POST');
    assert.equal(options.credentials, 'same-origin');
    const body = JSON.parse(String(options.body));
    calls.push(body);
    if (body.action === 'catalogItem') return Response.json({ ...card, myStars });
    if (body.stars === 1) return Response.json({ msg: 'Only organizations that copied can rate.' }, { status: 403 });
    myStars = body.stars;
    return Response.json({ starsCount: 4, starsAverage: 4.25 });
  });
  await actions.openCard();
  assert.match(text(), /Sua organização ainda não avaliou este módulo/);
  await actions.rate(3);
  assert.match(text(), /aria-label=Avaliar com 3 de 5 aria-pressed=true/);
  await actions.rate(5);
  assert.match(text(), /Avaliação da sua organização · 5\/5/);
  await actions.openCard();
  await actions.openCard();
  await actions.rate(1);
  assert.match(text(), /aria-label=Avaliar com 5 de 5 aria-pressed=true/);
  assert.match(text(), /role="alert">Only organizations that copied can rate\./);
  assert.deepEqual(calls, [
    { project, action: 'catalogItem', itemId, lang: 'pt' },
    { project, action: 'catalogStar', itemId, stars: 3 },
    { project, action: 'catalogStar', itemId, stars: 5 },
    { project, action: 'catalogItem', itemId, lang: 'pt' },
    { project, action: 'catalogStar', itemId, stars: 1 },
  ]);
});

test('a comment and both kinds of report send the exact catalog IDs', async t => {
  const { view, actions, text } = await fixture(t);
  view.language = 'es-ES';
  const calls: unknown[] = [];
  let sent = false;
  t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body));
    calls.push(body);
    if (body.action === 'catalogComment') {
      sent = true;
      return Response.json({ id: 'new-comment' }, { status: 201 });
    }
    if (body.action === 'catalogReport') return Response.json({ id: 'new-report' }, { status: 201 });
    return Response.json({ ...card, myStars: 4, comments: sent
      ? [{ id: 'new-comment', userName: 'Ana', text: 'Muy útil.', createdAt: date }, ...card.comments]
      : card.comments });
  });
  const submit = () => new Event('submit', { cancelable: true });
  await actions.openCard();
  assert.match(text(), /Valoración de tu organización · 4\/5/);
  actions.comment = ' Muy útil. ';
  await actions.postComment(submit());
  assert.match(text(), /Comentario publicado/);
  assert.match(text(), /Muy útil\./);
  actions.startReport('item', itemId);
  actions.reason = 'wrong_content';
  await actions.postReport(submit());
  actions.startReport('comment', targetId);
  actions.reason = 'spam';
  actions.reportText = 'Repetido';
  await actions.postReport(submit());
  assert.match(text(), /Denuncia enviada/);
  assert.deepEqual(calls, [
    { project, action: 'catalogItem', itemId, lang: 'es' },
    { project, action: 'catalogComment', itemId, text: 'Muy útil.', language: 'es' },
    { project, action: 'catalogItem', itemId, lang: 'es' },
    { project, action: 'catalogReport', targetType: 'item', targetId: itemId, reason: 'wrong_content' },
    { project, action: 'catalogReport', targetType: 'comment', targetId, reason: 'spam', text: 'Repetido' },
  ]);
});

test('a failed card request shows the server reason and falls back to English', async t => {
  const { view, actions, text } = await fixture(t);
  view.language = 'fr-CA';
  t.mock.method(globalThis, 'fetch', async () => Response.json({ error: `item ${itemId} not found` }, { status: 404 }));
  await actions.openCard();
  assert.match(text(), /Open original catalog card/);
  assert.match(text(), /role="alert">item not found/);
  assert.doesNotMatch(text(), new RegExp(itemId));
});

test('a failed card request removes the ID next to punctuation', async t => {
  const { actions, text } = await fixture(t);
  t.mock.method(globalThis, 'fetch', async () => Response.json({ error: `Item (id=${itemId}) not found. Check the catalog.` }, { status: 404 }));
  await actions.openCard();
  assert.match(text(), /role="alert">Item \(id=\) not found\. Check the catalog\./);
  assert.doesNotMatch(text(), new RegExp(itemId));
});
