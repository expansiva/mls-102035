import test from 'node:test';
import assert from 'node:assert/strict';

const documentStub = globalThis.document as Document & Record<string, unknown>;
documentStub.createTreeWalker = (() => ({ nextNode: () => null, currentNode: null })) as never;
documentStub.createElement = ((tag: string) => ({ tagName: tag.toUpperCase(), textContent: '' })) as never;
documentStub.createComment = (() => ({})) as never;
documentStub.head = { querySelector: () => null, appendChild: () => undefined } as never;
(globalThis as unknown as { window: typeof globalThis }).window = globalThis;
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (key: string) => key === 'collabMessages_userId' ? null : JSON.stringify({ userId: 'user-1' }),
} as Storage;
if (!globalThis.customElements) (globalThis as unknown as { customElements: unknown }).customElements = { define() {}, get() {} };
if (!globalThis.HTMLElement) (globalThis as unknown as { HTMLElement: unknown }).HTMLElement = class extends EventTarget {};

const loader = require('node:module') as { _load: (request: string, ...args: unknown[]) => any };
const previousLoad = loader._load;
let indexModule: typeof import('./index.ts');
try {
  loader._load = function (request, ...args) {
    if (request === 'lit/decorators.js') return { customElement: () => () => undefined,
      property: () => () => undefined, state: () => () => undefined, query: () => () => undefined };
    return previousLoad.call(this, request, ...args);
  };
  indexModule = require('./index.ts');
} finally { loader._load = previousLoad; }

function templateText(value: any): string {
  if (value?.strings) return value.strings.reduce((text: string, part: string, index: number) => text + part + templateText(value.values[index]), '');
  return Array.isArray(value) ? value.map(templateText).join('') : typeof value === 'string' ? value : '';
}

test('selected module with an unreadable snapshot shows its read error instead of the no-module screen', async () => {
  const { createNewReleaseTranslator, loadNewReleaseMessages } = await import('../helpers/i18n.ts');
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  index.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, 'pt'));
  assert.match(templateText(index.renderEmpty()), /Nenhum módulo de nível 4 encontrado/);
  index.project = 102047;
  index.moduleName = 'tarefas';
  index.mutationError = 'Historical release is incomplete.';
  const view = templateText(index.renderEmpty());
  assert.match(view, /Não foi possível carregar este módulo/);
  assert.match(view, /Historical release is incomplete/);
  assert.doesNotMatch(view, /Nenhum módulo de nível 4 encontrado/);
});

test('active implementation keeps content readable and blocks editing until the stored record clears', async () => {
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  index.project = 102047;
  index.moduleName = 'tarefas';
  index.version = 'tobe';
  index.activeTab = 'rules';
  index.activeEditor = () => null;
  index.implementationReader = async () => ({ changeId: 'change1' });
  await index.refreshImplementationLock();
  assert.equal(index.implementationActive, true);
  assert.match(templateText(index.renderTabContent()), /release:implementation-active/);
  assert.doesNotMatch(templateText(index.renderCommonControls()), /common\.prompt/);
  assert.equal(templateText(index.renderRequest()), '');
  index.requestText = 'Novo pedido';
  assert.equal(index.canSubmitRequest(), false);
  let blocked = '';
  index.onArtifactChanged({ preventDefault() {}, detail: { path: 'rules.defs.ts', complete: (error: Error) => { blocked = error.message; } } });
  assert.equal(blocked, 'request.applicationActive');
  index.activeTab = 'review';
  assert.match(templateText(index.renderTabContent()), /tobe/);
  index.presentation = 'prompt';
  index.onImplementationState({ detail: { project: 102047, moduleName: 'tarefas', active: true } });
  assert.equal(index.presentation, 'graph');
  index.implementationReader = async () => null;
  await index.refreshImplementationLock();
  assert.equal(index.implementationActive, false);
  index.activeTab = 'rules';
  assert.match(templateText(index.renderTabContent()), /tobe/);
  assert.equal(index.canSubmitRequest(), true);
  index.implementationReader = async () => { throw new Error('read failed'); };
  await index.refreshImplementationLock();
  assert.equal(index.implementationActive, true);
  assert.equal(index.mutationError, 'read failed');
});

test('suggested request shows a localized notice without replacing text when implementation or history blocks it', async () => {
  const { createNewReleaseTranslator, loadNewReleaseMessages } = await import('../helpers/i18n.ts');
  for (const [language, expected] of [
    ['en', 'This module is applying a change'],
    ['pt', 'Este módulo está aplicando uma mudança'],
    ['es', 'Este módulo está aplicando un cambio'],
  ] as const) {
    const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
    index.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, language));
    index.requestText = 'Keep this draft';
    index.implementationActive = true;
    index.version = 'tobe';
    await index.openChangeRequest(new CustomEvent('nr-request-change', { detail: { text: 'Suggested adjustment' } }));
    assert.equal(index.requestText, 'Keep this draft');
    assert.match(templateText(index.render()), new RegExp(expected));
  }

  const historical = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  historical.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, 'pt'));
  historical.requestText = 'Keep this draft';
  historical.version = 'release:snapshot';
  await historical.openChangeRequest(new CustomEvent('nr-request-change', { detail: { text: 'Suggested adjustment' } }));
  assert.equal(historical.requestText, 'Keep this draft');
  assert.match(templateText(historical.render()), /Esta é uma versão histórica; abra a versão atual/);
});

test('Integration shows the localized I11 deferred note only for its coverage reason', async () => {
  const { createNewReleaseTranslator, loadNewReleaseMessages } = await import('../helpers/i18n.ts');
  const { NewReleaseIntegration102035 } = await import('./integration/integration.ts');
  const integration = new NewReleaseIntegration102035() as unknown as Record<string, any>;
  integration.data = { validation: { coverage: { oracle: { status: 'checked', reason: 'I11 not checked here: the sibling modules were not read' } } } };
  for (const [language, expected] of [
    ['en', 'unpublished event is checked at publication'],
    ['pt', 'evento não publicado por um módulo irmão é conferido na publicação'],
    ['es', 'evento no publicado por otro módulo se comprueba al publicar'],
  ] as const) {
    integration.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, language));
    assert.match(templateText(integration.renderFitAdjustments()), new RegExp(expected));
  }
  integration.data.validation.coverage.oracle.reason = 'Another oracle status';
  assert.equal(templateText(integration.renderFitAdjustments()), '');
});

test('Integration expands declared plugins and saves the unavailable plugin decision', async t => {
  const { createNewReleaseTranslator, loadNewReleaseMessages } = await import('../helpers/i18n.ts');
  const { NS5_INTEGRATION_SCHEMA_VERSION } = await import('../../solution/types.ts');
  const { INTEGRATION_FIT_SCHEMA_VERSION } = await import('../../solution/integrationFit.ts');
  const { NewReleaseIntegration102035 } = await import('./integration/integration.ts');
  const integration = new NewReleaseIntegration102035() as unknown as Record<string, any>;
  integration.project = 102048;
  integration.moduleName = 'billing';
  Object.defineProperty(integration, 'isConnected', { value: true });
  const value = {
    schemaVersion: NS5_INTEGRATION_SCHEMA_VERSION, moduleName: 'billing', inbound: [], outbound: [],
    plugins: [] as { pluginId: string; description: string; usedBy: string[] }[],
  };
  integration.data = {
    artifacts: {
      integration: { value },
      journeys: [{ value: { journeyId: 'checkout', business: { steps: [{ stepId: 'pay', title: 'Pay invoice' }] } } }],
      workflows: { value: { processes: [{ processId: 'billing', tasks: [{ taskId: 'charge', description: 'Charge saved card' }] }] } },
    },
    validation: { coverage: { oracle: {} } },
  };
  const usedBy = ['checkout.pay', 'billing.charge', 'checkout.unresolved'];
  integration.fit = { rows: [], report: {
    schemaVersion: INTEGRATION_FIT_SCHEMA_VERSION, moduleName: 'billing', asConsumer: [], asProducer: [],
    plugins: [{ pluginId: 'stripe', status: 'unavailable', state: 'open', usedBy },
      { pluginId: 'mail', status: 'ok', state: 'ok', usedBy: [] }],
  } };
  assert.doesNotMatch(templateText(integration.render()), /nr-integration__plugins/);
  value.plugins.push({ pluginId: 'stripe', description: 'Collect payments', usedBy },
    { pluginId: 'mail', description: 'Send confirmations', usedBy: [] });

  function button(value: any, label: string): { click: () => unknown; disabled: boolean } | undefined {
    if (Array.isArray(value)) {
      for (const child of value) {
        const result = button(child, label);
        if (result) return result;
      }
    } else if (value?.strings) {
      const { strings, values } = value;
      const event = strings.findIndex((text: string) => text.endsWith('@click='));
      const disable = strings.findIndex((text: string) => text.endsWith('?disabled='));
      if (event >= 0 && values[event + 1] === label) {
        return { click: values[event], disabled: disable >= 0 && values[disable] };
      }
      return button(values, label);
    }
  }

  for (const [language, unavailable, ok, action, effect] of [
    ['en', 'No module of the project offers it', 'Available', 'Continue without adjustment', 'is refused and returns a reason'],
    ['pt', 'Nenhum módulo do projeto oferece', 'Disponível', 'Seguir sem ajuste', 'será recusada com um motivo'],
  ] as const) {
    integration.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, language));
    const view = integration.render();
    assert.match(templateText(view), /nr-integration__plugins/);
    assert.match(templateText(view), new RegExp(unavailable));
    assert.match(templateText(view), new RegExp(ok));
    assert.doesNotMatch(templateText(view), /Collect payments|Make adjustment|Fazer ajuste|Update the mapping|Atualizar o mapeamento/);
    assert.ok(button(view, action));
    button(view, 'stripe')!.click();
    const details = integration.render();
    assert.match(templateText(details), /Collect payments/);
    assert.match(templateText(details), /Pay invoice/);
    assert.match(templateText(details), /Charge saved card/);
    assert.match(templateText(details), /checkout\.unresolved/);
    assert.match(templateText(details), new RegExp(effect));
    button(details, 'stripe')!.click();
  }

  const globals = globalThis as { mls?: unknown };
  const original = globals.mls;
  let saved: string | undefined;
  const reportPath = '102048:l4/billing/pipeline/integrationFit.json';
  globals.mls = { stor: {
    files: { [reportPath]: {} },
    getKeyToFile: (file: { project: number; level: number; folder: string; shortName: string; extension: string }) =>
      `${file.project}:l${file.level}/${file.folder}/${file.shortName}${file.extension}`,
    localStor: { setContent: async (_file: unknown, value: { content: string }) => { saved = value.content; } },
  } };
  t.after(() => { globals.mls = original; });
  integration.refreshFit = async () => { integration.fit.report = JSON.parse(saved!); };
  integration.implementationActive = true;
  const blocked = button(integration.render(), 'Seguir sem ajuste')!;
  assert.equal(blocked.disabled, true);
  await blocked.click();
  assert.equal(saved, undefined);
  integration.implementationActive = false;
  await button(integration.render(), 'Seguir sem ajuste')!.click();
  assert.equal(integration.fit.report.plugins[0].state, 'declined');
  assert.match(templateText(integration.render()), /Seguindo sem ajuste/);
  await button(integration.render(), 'Desfazer')!.click();
  assert.equal(integration.fit.report.plugins[0].state, 'open');
  assert.match(templateText(integration.render()), /Nenhum módulo do projeto oferece/);
});

test('confirmed snapshot keeps graph and text navigation but hides prompt and discard', () => {
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  index.project = 102047;
  index.moduleName = 'tarefas';
  index.version = 'release:snap-change1';
  index.activeTab = 'rules';
  index.activeEditor = () => null;
  index.implementationActive = true;
  index.data = { confirmedRound: { changeId: 'change1', revisionId: 'rev1', sourceBaseId: 'base1', confirmedAt: '', confirmedBy: '' },
    diffs: [{ path: 'rules.defs.ts', entries: [{ jsonPath: '$.rules.one', before: 'A', after: 'B' }] }] };
  assert.match(templateText(index.renderTabContent()), /release:snap-change1/);
  assert.doesNotMatch(templateText(index.renderCommonControls()), /common\.prompt/);
  assert.equal(templateText(index.renderRequest()), '');
  index.activeTab = 'review';
  const changed = templateText(index.renderDiffs());
  assert.match(changed, /common\.copy/);
  assert.doesNotMatch(changed, /tobe\.discardPath|review\.clearChanges/);
});

test('change request controls do not submit empty text and clear prior-tab feedback', async () => {
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  index.activeTab = 'journeys';
  index.savedRequest = '';
  index.requestText = '';
  assert.match(templateText(index.renderRequest()), /request\.unsaved/);
  index.savedRequest = 'Pedido anterior';
  index.requestText = '   ';
  assert.equal(index.canSubmitRequest(), false);
  index.requestText = 'Pedido anterior';
  assert.equal(index.canSubmitRequest(), false);
  index.requestText = 'Novo pedido';
  assert.equal(index.canSubmitRequest(), true);
  index.requestText = '   ';
  index.requestNeedsRetry = true;
  assert.equal(index.canSubmitRequest(), false);
  index.requestNeedsRetry = false;
  index.requestReady = true;
  index.requestText = '';
  assert.match(templateText(index.renderRequest()), /request\.ready/);
  index.requestText = 'Pedido anterior';
  assert.equal(index.canSubmitRequest(), true);

  index.requestResult = 'Arquivos gravados';
  index.requestFileStates = [{ path: 'rules.defs.ts', state: 'changed' }];
  index.requestError = 'Erro anterior';
  index.requestFeedbackTab = 'journeys';
  index.canLeaveTab = () => true;
  index.activeEditor = () => null;
  await index.activateTab('rules');
  assert.equal(index.requestResult, '');
  assert.deepEqual(index.requestFileStates, []);
  assert.equal(index.requestError, '');
  assert.equal(index.requestFeedbackTab, null);
  index.requestResult = 'Resultado tardio da jornada';
  index.requestError = 'Erro tardio da jornada';
  assert.doesNotMatch(templateText(index.renderRequest()), /tardio da jornada/);
});

test('prompt progress ends visual wait at 10 minutes, but keeps another prompt blocked', async () => {
  const { createNewReleaseTranslator, loadNewReleaseMessages } = await import('../helpers/i18n.ts');
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  index.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, 'pt'));
  index.project = 102047;
  index.moduleName = 'tarefas';
  index.version = 'tobe';
  index.activeTab = 'journeys';
  index.requestText = 'Alterar regra';
  index.requestBusy = true;
  index.canLeaveTab = () => true;
  index.activeEditor = () => null;
  const originalTimeout = globalThis.setTimeout;
  const originalInterval = globalThis.setInterval;
  const originalClearTimeout = globalThis.clearTimeout;
  const originalClearInterval = globalThis.clearInterval;
  let expire: (() => void) | undefined;
  let timeoutMs = 0;
  try {
    globalThis.setTimeout = ((callback: () => void, delay: number) => {
      expire = callback;
      timeoutMs = delay;
      return 91;
    }) as typeof setTimeout;
    globalThis.setInterval = (() => 92) as typeof setInterval;
    globalThis.clearTimeout = (() => undefined) as typeof clearTimeout;
    globalThis.clearInterval = (() => undefined) as typeof clearInterval;
    index.startRequestProgress({ project: 102047, moduleName: 'tarefas', version: 'tobe' });
    assert.equal(timeoutMs, 600_000);
    assert.match(templateText(index.renderRequestProgress()), /role="dialog"/);
    assert.match(templateText(index.renderRequestProgress()), /<progress max="600"/);
    await index.activateTab('rules');
    assert.equal(index.activeTab, 'journeys');
    expire?.();
    assert.equal(index.requestTimedOut, true);
    assert.match(index.requestError, /não respondeu após 10 minutos/i);
    assert.equal(templateText(index.renderRequestProgress()), '');
    assert.equal(index.requestBusy, true);
    assert.match(templateText(index.renderRequest()), /Limite de espera atingido/);
    await index.activateTab('rules');
    assert.equal(index.activeTab, 'rules');
    await index.activateTab('journeys');
    assert.match(index.requestError, /não respondeu após 10 minutos/i);
    await index.saveRequest();
    assert.equal(index.requestBusy, true);
    index.stopRequestProgress();
    assert.equal(index.requestTimedOut, false);
  } finally {
    globalThis.setTimeout = originalTimeout;
    globalThis.setInterval = originalInterval;
    globalThis.clearTimeout = originalClearTimeout;
    globalThis.clearInterval = originalClearInterval;
  }
});


test('prompt result displays assumptions separately and in the active language', async () => {
  const { createNewReleaseTranslator, loadNewReleaseMessages } = await import('../helpers/i18n.ts');
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  index.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, 'pt'));
  index.activeTab = 'journeys';
  index.requestFeedbackTab = 'journeys';
  index.requestResult = 'Jornada adicionada';
  index.requestAssumptions = ['ator: membro da equipe', 'escopo: próprio'];
  const view = templateText(index.renderRequest());
  assert.match(view, /Jornada adicionada/);
  assert.match(view, /<strong>Assumi:<\/strong><ul><li>ator: membro da equipe<\/li><li>escopo: próprio<\/li><\/ul>/);
});

test('failed prompt keeps its task card and shows the terminal log once', async () => {
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  index.activeTab = 'journeys';
  index.requestFeedbackTab = 'journeys';
  index.requestResult = 'request.failed';
  index.requestError = '';
  index.requestText = 'Correct this request';
  index.requestTask = { id: 'task/#failed', threadId: 'thread-1', messageId: 'thread-1/20261104', cost: null,
    snapshot: { PK: 'task/#failed', SK: 'metadata', owner: 'user-1', status: 'failed', last_updated: 1,
      last_update_log: 'Terminal failure detail', messageid_created: 'thread-1/20261104' } };
  const view = templateText(index.renderRequest());
  assert.match(view, /collab-messages-task-102025[\s\S]*Terminal failure detail/);
  assert.match(view, /Terminal failure detail/);
  assert.equal((view.match(/request\.failed/g) || []).length, 1);
  assert.equal(index.requestTask.snapshot.status, 'failed');
  assert.equal(index.requestText, 'Correct this request');
  let releaseStore!: () => void;
  const stored = new Promise<void>(resolve => { releaseStore = resolve; });
  const next = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  next.project = 102047;
  next.moduleName = 'tarefas';
  next.version = 'tobe';
  const saving = next.rememberRequestTask(index.requestTask.snapshot,
    { project: 102047, moduleName: 'tarefas', version: 'tobe' }, async () => { await stored; });
  assert.equal(next.requestTask, null);
  releaseStore();
  await saving;
  assert.equal(next.requestTask.snapshot.status, 'failed');
});

test('review counts new warnings and keeps previous observations in closed details', async () => {
  const { createNewReleaseTranslator, loadNewReleaseMessages } = await import('../helpers/i18n.ts');
  for (const [language, title, warnings, errors] of [
    ['en', 'Previous observations: 1', '1 warnings', '1 errors'],
    ['pt', 'Observações anteriores: 1', '1 avisos', '1 erros'],
  ]) {
    const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
    index.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, language));
    index.activeTab = 'review';
    index.version = 'tobe';
    index.data = {
      changeId: 'candidate', manifest: { changes: [], author: 'User', updatedAt: '2026-10-31T12:00:00Z' }, stalePaths: [],
      validation: { issues: [
        { severity: 'warning', artifact: 'workflows.json', path: '$.room', message: 'Previous message', baseline: true },
        { severity: 'warning', artifact: 'journeys.json', path: '$.steps', message: 'New message' },
        { severity: 'error', artifact: 'ontology.json', path: '$', message: 'Error message', baseline: true },
      ] },
    };
    const status = templateText(index.renderTobeStatus());
    assert.ok(status.includes(warnings), status);
    assert.ok(status.includes(errors), status);
    assert.ok(status.includes(`<span>${title}</span>`), status);
    const log = templateText(index.renderValidationLog());
    const [main, previous] = log.split('<details');
    assert.match(main, /New message/);
    assert.match(main, /Error message/);
    assert.doesNotMatch(main, /Previous message/);
    assert.ok(previous.includes(`<summary>${title}</summary>`));
    assert.match(previous, /workflows.json · \$\.room/);
    assert.match(previous, /Previous message/);
    assert.doesNotMatch(previous, /\bopen(?:=|\s|>)/);
    assert.doesNotMatch(previous, /is-warning/);
    index.data.validation.issues = [index.data.validation.issues[0]];
    assert.doesNotMatch(templateText(index.renderValidationLog()), /No warnings|Nenhum aviso/);
    index.data.validation.issues = [];
    assert.doesNotMatch(templateText(index.renderValidationLog()), /<details/);
  }
});

test('What changed shows the recorded prompt and full value for its exact path', async () => {
  const { createNewReleaseTranslator, loadNewReleaseMessages } = await import('../helpers/i18n.ts');
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  index.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, 'pt'));
  index.activeTab = 'review';
  index.version = 'asis';
  index.data = { diffs: [{ path: 'rules.defs.ts', entries: [{ jsonPath: '$.rules.a', before: 'texto anterior', after: 'texto novo completo' }] }] };
  index.changeOrigins = [{ source: 'prompt', at: '2026-11-02T10:00:00.000Z', request: 'Altere a regra a', taskId: 'task1', changes: [{ file: 'rules.defs.ts', jsonPath: '$.rules.a' }] }];
  const view = templateText(index.renderDiffs());
  assert.match(view, /Pedido em/);
  assert.match(view, /Altere a regra a/);
  assert.match(view, /Abrir task task1/);
  assert.match(view, /texto novo completo/);
});

test('Copy in What changed includes untruncated values and the prompt origin', async () => {
  const { createNewReleaseTranslator, loadNewReleaseMessages } = await import('../helpers/i18n.ts');
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  index.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, 'pt'));
  index.activeTab = 'review';
  index.version = 'tobe';
  index.data = { changeId: 'change', diffs: [{ path: 'rules.defs.ts', entries: [
    { jsonPath: '$.rules.a', before: 'antes', after: 'x'.repeat(250) },
  ] }] };
  index.changeOrigins = [{ source: 'prompt', at: '2026-11-02T10:00:00.000Z', request: 'Altere a regra a', taskId: 'task1',
    changes: [{ file: 'rules.defs.ts', jsonPath: '$.rules.a' }] }];
  const copied: string[] = [];
  const prior = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (value: string) => { copied.push(value); } } });
  try {
    assert.match(templateText(index.renderDiffs()), /Copiar/);
    await index.copyDiffs();
    assert.equal(copied.length, 1);
    assert.match(copied[0], /rules\.defs\.ts/);
    assert.match(copied[0], /\$\.rules\.a/);
    assert.match(copied[0], new RegExp('x'.repeat(250)));
    assert.match(copied[0], /Altere a regra a/);
    assert.match(copied[0], /task1/);
    assert.match(index.diffCopyFeedback, /Copiado/);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('denied'); } } });
    await index.copyDiffs();
    assert.match(index.diffCopyFeedback, /Não foi possível copiar/);
  } finally {
    if (prior) Object.defineProperty(navigator, 'clipboard', prior);
    else delete (navigator as { clipboard?: unknown }).clipboard;
  }
});

test('openOriginTask opens the module thread', async () => {
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  index.project = 102047;
  index.moduleName = 'comanda';
  index.t = (key: string, values?: Record<string, string>) => key + (values?.reason ? `:${values.reason}` : '');
  const opened: string[] = [];
  index.moduleThread = async (project: number, moduleName: string) => {
    assert.deepEqual([project, moduleName], [102047, 'comanda']);
    return { threadId: 'thread-comanda' };
  };
  index.openThread = (threadId: string, taskId: string) => { opened.push(`${threadId}/${taskId}`); };
  await index.openOriginTask('task-9');
  assert.deepEqual(opened, ['thread-comanda/task-9']);
  index.moduleThread = async () => { throw new Error('new-release.thread_invalid:not a token'); };
  await index.openOriginTask('task-9');
  assert.equal(index.mutationError, 'request.threadInvalid:not a token');
});

test('Improve opens before Review as its own empty panel and keeps artifact text', async () => {
  const { createNewReleaseTranslator, loadNewReleaseMessages } = await import('../helpers/i18n.ts');
  const { NewReleaseImprove102035 } = await import('./improve/improve.ts');
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  index.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, 'pt'));
  index.project = 1;
  index.moduleName = 'legacy';
  index.loading = false;
  index.data = { module: { moduleName: 'legacy' }, diffs: [], errors: [], artifacts: { all: [] } };
  index.activeEditor = () => null;
  index.improveStoreReader = async () => ({ schemaVersion: '1', moduleName: 'legacy', reports: [], suggestions: [], history: [] });
  index.improveSnapshotReader = async () => null;
  await index.activateTab('improve');
  assert.equal(index.activeTab, 'improve');
  const tabs = templateText(index.renderTabs());
  assert.match(tabs, /Melhorias/);
  assert.ok(tabs.indexOf('Melhorias') < tabs.indexOf('Revisão'));
  assert.doesNotMatch(tabs, /tab\.improve|>improve</);
  assert.equal(templateText(index.renderCommonControls()), '');
  for (const presentation of ['graph', 'text', 'prompt'] as const) {
    index.presentation = presentation;
    const view = templateText(index.render());
    assert.match(view, /new-release--widgets--improve-102035/);
    assert.doesNotMatch(view, /nr-common__text|id="nr-change-request"/);
  }
  const panel = new NewReleaseImprove102035() as unknown as Record<string, any>;
  panel.t = index.t;
  panel.project = 1;
  panel.moduleName = 'legacy';
  panel.version = 'tobe';
  assert.match(templateText(panel.render()), /Nenhuma sugestão de melhoria para este módulo/);
  assert.doesNotMatch(templateText(panel.render()), /improve\.empty/);
  panel.artifact = {
    suggestions: [{ id: 'sug-1', title: 'Keep the invoice rule', priority: 'must', reportIds: ['rep-1'], status: 'open' }],
    reports: [{ id: 'rep-1', classification: 'moduleGap', title: 'Invoice rule is missing' }],
  };
  const filled = templateText(panel.render());
  assert.match(filled, /Keep the invoice rule/);
  assert.match(filled, /Selecionar/);
  assert.match(filled, /data-id=sug-1/);
  assert.doesNotMatch(filled, /improve\.select|>sug-1</);
  const english = createNewReleaseTranslator(await loadNewReleaseMessages(102035, 'en'));
  assert.equal(english('tab.improve'), 'Improve');
  assert.equal(english('improve.priority.wont'), "Won't");
  assert.equal(english('improve.origin.automatic'), 'Automatic');
  assert.equal(english('improve.verdict.approved'), 'Approved');
  assert.equal(english('improve.history.calculated'), 'Calculated');
});

function templateValues(value: any, out: any[] = []): any[] {
  if (value && typeof value === 'object' && 'strings' in value && 'values' in value) {
    for (const item of Array.from(value.values as ArrayLike<any>)) templateValues(item, out);
    return out;
  }
  out.push(value);
  return out;
}

function improveArtifact(moduleName: string, status: string) {
  return {
    schemaVersion: '1',
    moduleName,
    reports: [],
    suggestions: [{
      id: 'sug-1', status, title: 'Keep the invoice rule', priority: 'must', reportIds: [],
      motivation: '', proposedChange: '', baseRevision: 'base',
    }],
    history: [],
  };
}

test('Improve read keeps a stale module out, shows a present read error, and freezes an empty snapshot', async () => {
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  index.project = 7;
  index.moduleName = 'alpha';
  index.version = 'tobe';
  index.activeTab = 'improve';
  index.t = (key: string) => key;
  index.data = { revisionId: 'live-rev', module: { moduleName: 'alpha' }, diffs: [], errors: [], artifacts: { all: [] } };
  let releaseAlpha: (value: ReturnType<typeof improveArtifact>) => void = () => undefined;
  const alpha = new Promise<ReturnType<typeof improveArtifact>>(resolve => { releaseAlpha = resolve; });
  index.improveStoreReader = (project: number, moduleName: string) => {
    assert.equal(project, 7);
    return moduleName === 'alpha' ? alpha : Promise.resolve(improveArtifact('beta', 'dismissed'));
  };
  index.improveSnapshotReader = async () => { throw new Error('current view must not read a snapshot'); };
  const first = index.refreshImprove();
  index.moduleName = 'beta';
  await index.refreshImprove();
  releaseAlpha(improveArtifact('alpha', 'selected'));
  await first;
  assert.equal(index.improveArtifact.moduleName, 'beta');
  assert.equal(index.improveFrozen, null);
  const liveValues = templateValues(index.renderTabContent());
  assert.ok(liveValues.some((value: any) => Array.isArray(value) && value.length === 1 && value[0] === 'sug-1'));
  assert.ok(liveValues.some((value: any) => Array.isArray(value) && value.length === 0));

  index.improveArtifact = improveArtifact('beta', 'selected');
  index.improveStoreReader = async () => { throw new Error('[improve] stored artifact is unreadable'); };
  await index.refreshImprove();
  assert.match(index.improveReadError, /unreadable/);
  assert.equal(index.improveArtifact, null);
  assert.equal(index.improveLoading, false);
  assert.match(templateText(index.renderTabContent()), /unreadable/);
  assert.doesNotMatch(templateText(index.renderTabContent()), /new-release--widgets--improve-102035/);

  index.improveArtifact = null;
  index.improveBoundKey = '';
  await index.refreshImprove();
  assert.equal(index.improveArtifact, null);
  assert.match(templateText(index.renderTabContent()), /unreadable/);
  assert.doesNotMatch(templateText(index.renderTabContent()), /new-release--widgets--improve-102035/);

  const seen: string[] = [];
  index.moduleName = 'alpha';
  index.version = 'release:old';
  index.data = {
    revisionId: 'other-rev',
    confirmedRound: { changeId: 'c', revisionId: 'round-rev', sourceBaseId: 'b', confirmedAt: '', confirmedBy: '' },
    module: { moduleName: 'alpha' }, diffs: [], errors: [], artifacts: { all: [] },
  };
  index.improveStoreReader = async () => improveArtifact('alpha', 'selected');
  index.improveSnapshotReader = async (_project: number, _moduleName: string, revisionRef: string) => {
    seen.push(revisionRef);
    return null;
  };
  let storeReads = 0;
  index.improveStoreReader = async () => { storeReads += 1; return improveArtifact('alpha', 'selected'); };
  await index.refreshImprove();
  assert.equal(storeReads, 0);
  assert.deepEqual(seen, ['round-rev']);
  assert.equal(index.improveArtifact, null);
  assert.equal(index.improveHistoryNote, 'absent');
  assert.match(templateText(index.renderTabContent()), /improve\.history\.absent/);
  assert.doesNotMatch(templateText(index.renderTabContent()), /new-release--widgets--improve-102035/);

  index.data = { ...index.data, confirmedRound: undefined, revisionId: 'plain-rev' };
  index.improveSnapshotReader = async (_project: number, _moduleName: string, revisionRef: string) => {
    seen.push(revisionRef);
    return {
      outcome: {
        origin: 'automatic', result: 'rejected', approvedIds: ['sug-1'], rejectedIds: ['sug-2'], baseRevision: 'base',
      },
      decisions: [{ suggestionId: 'sug-1', origin: 'human', result: 'selected' }],
    };
  };
  await index.refreshImprove();
  assert.deepEqual(seen, ['round-rev', 'plain-rev']);
  assert.deepEqual(index.improveFrozen, [
    { suggestionId: 'sug-1', origin: 'human', verdict: 'approved', result: 'rejected' },
    { suggestionId: 'sug-2', origin: 'automatic', verdict: 'rejected', result: 'rejected' },
  ]);
  assert.equal(index.improveHistoryNote, 'legacy');
  assert.equal(index.improveArtifact, null);
  assert.equal(index.improveLegacy.outcome.result, 'rejected');
  assert.deepEqual(index.improveLegacy.decisions.map((item: { suggestionId: string }) => item.suggestionId), ['sug-1']);
  assert.equal(storeReads, 0);
  const legacyView = templateText(index.renderTabContent());
  assert.match(legacyView, /improve\.history\.legacy/);
  assert.match(legacyView, /sug-1/);
  assert.match(legacyView, /sug-2/);
  assert.match(legacyView, /improve\.verdict\.approved/);
  assert.match(legacyView, /improve\.verdict\.rejected/);
  assert.match(legacyView, /improve\.origin\.human/);
  assert.match(legacyView, /improve\.history\.selected/);
  assert.doesNotMatch(legacyView, /improve\.priority/);
  assert.doesNotMatch(legacyView, /could/);
  assert.doesNotMatch(legacyView, /proposed/);
  assert.doesNotMatch(legacyView, /Keep the invoice rule/);
  assert.doesNotMatch(legacyView, /new-release--widgets--improve-102035/);
});

test('Improve historical view uses the frozen artifact and ignores a later current store', async () => {
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  index.project = 7;
  index.moduleName = 'alpha';
  index.version = 'release:a';
  index.activeTab = 'improve';
  index.t = (key: string) => key;
  index.data = { revisionId: 'rev-a', module: { moduleName: 'alpha' }, diffs: [], errors: [], artifacts: { all: [] } };
  const captured = improveArtifact('alpha', 'proposed');
  captured.suggestions[0].title = 'Frozen invoice rule';
  captured.suggestions[0].motivation = 'Captured prose';
  const current = improveArtifact('alpha', 'proposed');
  current.suggestions[0].title = 'Mutated current title';
  current.suggestions.push({ ...current.suggestions[0], id: 'sug-new', title: 'Brand new item' });
  let storeReads = 0;
  index.improveStoreReader = async () => { storeReads += 1; return current; };
  index.improveSnapshotReader = async () => ({
    moduleName: 'alpha',
    revisionRef: 'rev-a',
    artifact: captured,
    outcome: { origin: 'human', result: 'approved', approvedIds: ['sug-1'], rejectedIds: [], baseRevision: 'base' },
    decisions: [{ suggestionId: 'sug-1', origin: 'human', result: 'selected' }],
  });
  await index.refreshImprove();
  assert.equal(storeReads, 0);
  assert.equal(index.improveArtifact.suggestions[0].title, 'Frozen invoice rule');
  assert.equal(index.improveArtifact.suggestions.length, 1);
  const shown = templateValues(index.renderTabContent());
  assert.ok(shown.includes(captured));
  assert.ok(!shown.includes(current));
  assert.equal(index.improveFrozen[0].verdict, 'approved');

  let releaseStale: (value: unknown) => void = () => undefined;
  index.improveSnapshotReader = () => new Promise(resolve => { releaseStale = resolve; });
  const stale = index.refreshImprove();
  index.moduleName = 'beta';
  index.data = { ...index.data, revisionId: 'rev-b' };
  index.improveSnapshotReader = async () => null;
  await index.refreshImprove();
  releaseStale({
    artifact: improveArtifact('alpha', 'proposed'),
    outcome: { origin: 'automatic', result: 'approved', approvedIds: ['sug-1'], rejectedIds: [], baseRevision: 'base' },
    decisions: [],
  });
  await stale;
  assert.equal(index.moduleName, 'beta');
  assert.equal(index.improveHistoryNote, 'absent');
  assert.equal(index.improveArtifact, null);
  assert.match(templateText(index.renderTabContent()), /improve\.history\.absent/);
});

test('Improve hides an implemented selection, shows loading, and drops the previous panel on error', async () => {
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  index.project = 7;
  index.moduleName = 'alpha';
  index.version = 'tobe';
  index.activeTab = 'improve';
  index.t = (key: string) => key;
  const artifact = improveArtifact('alpha', 'implemented');
  artifact.history = [
    { id: 'h1', suggestionId: 'sug-1', action: 'selected', occurredAt: '1', actorId: 'a' },
    { id: 'h2', suggestionId: 'sug-1', action: 'implemented', occurredAt: '2', actorId: 'a', implementationReceipt: 'done' },
  ];
  let releaseRead: (value: typeof artifact) => void = () => undefined;
  index.improveStoreReader = () => new Promise(resolve => { releaseRead = resolve; });
  const pending = index.refreshImprove();
  assert.equal(index.improveLoading, true);
  assert.match(templateText(index.renderTabContent()), /state\.loading/);
  assert.doesNotMatch(templateText(index.renderTabContent()), /new-release--widgets--improve-102035/);
  releaseRead(artifact);
  await pending;
  const values = templateValues(index.renderTabContent());
  assert.ok(values.some((value: any) => Array.isArray(value) && value.length === 0));
  assert.equal(values.filter((value: any) => Array.isArray(value) && value.includes('sug-1')).length, 0);

  index.improveStoreReader = async () => { throw new Error('snapshot failed after a good read'); };
  await index.refreshImprove();
  assert.match(index.improveReadError, /snapshot failed/);
  assert.equal(index.improveArtifact, null);
  assert.doesNotMatch(templateText(index.renderTabContent()), /new-release--widgets--improve-102035/);
});

function decisionReady(index: Record<string, any>, artifact: ReturnType<typeof improveArtifact>) {
  index.project = 7;
  index.moduleName = 'alpha';
  index.version = 'tobe';
  index.activeTab = 'improve';
  index.implementationActive = false;
  index.improveReadError = '';
  index.improveLoading = false;
  index.improveWriting = false;
  index.improveArtifact = artifact;
  index.t = (key: string) => key;
  index.improveActorReader = () => 'person-1';
  index.improveClock = () => '2026-12-10T12:00:00.000Z';
  index.improveEntryId = () => 'dec-1';
  index.improveReleaseReader = async () => 'base-real';
}

function intentEvent(detail: { action: string; suggestionIds: string[] }, moduleName = 'alpha') {
  const event = new CustomEvent('nr-improve-intent', { detail });
  Object.defineProperty(event, 'target', { value: { project: 7, moduleName, version: 'tobe' } });
  return event;
}

test('Improve writes one selection delta, then a deselect, without dismissing', async () => {
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  const artifact = improveArtifact('alpha', 'proposed');
  artifact.suggestions.push({ ...artifact.suggestions[0], id: 'sug-2', title: 'Second' });
  artifact.history = [{ id: 'h1', suggestionId: 'sug-1', action: 'selected', occurredAt: '1', actorId: 'person-1', revisionRef: 'base-real', origin: 'human' }];
  decisionReady(index, artifact);
  const writes: any[] = [];
  index.improveDecisionWriter = async (_project: number, _module: string, entry: any) => {
    writes.push(entry);
    return { applied: true };
  };
  index.improveStoreReader = async () => ({
    ...artifact,
    history: [...artifact.history, writes[0]],
  });
  index.onImproveIntent(intentEvent({ action: 'selected', suggestionIds: ['sug-1', 'sug-2'] }));
  await index.improveDecisionFlight;
  assert.equal(writes.length, 1);
  assert.equal(writes[0].action, 'selected');
  assert.equal(writes[0].suggestionId, 'sug-2');
  assert.equal(writes[0].origin, 'human');
  assert.equal(writes[0].actorId, 'person-1');
  assert.equal(writes[0].revisionRef, 'base-real');
  assert.equal(writes[0].id, 'dec-1');
  assert.deepEqual(index.improveArtifact.history.map((item: any) => item.action), ['selected', 'selected']);
  assert.equal(index.improveWriteError, '');

  const selected = index.improveArtifact;
  index.improveEntryId = () => 'dec-2';
  index.improveDecisionWriter = async (_project: number, _module: string, entry: any) => {
    writes.push(entry);
    return { applied: true };
  };
  index.improveStoreReader = async () => ({ ...selected, history: [...selected.history, writes.at(-1)] });
  index.onImproveIntent(intentEvent({ action: 'selected', suggestionIds: ['sug-2'] }));
  await index.improveDecisionFlight;
  assert.equal(writes[1].action, 'deselected');
  assert.equal(writes[1].suggestionId, 'sug-1');
  assert.ok(writes.every((entry: any) => entry.action !== 'dismissed'));
  assert.equal(index.improveArtifact.suggestions.find((item: any) => item.id === 'sug-1').status, 'proposed');
});

test('Improve dismisses and reopens the exact id after readback', async () => {
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  const artifact = improveArtifact('alpha', 'proposed');
  artifact.suggestions[0].status = 'proposed';
  decisionReady(index, artifact);
  const writes: any[] = [];
  let stored = artifact;
  index.improveDecisionWriter = async (_project: number, _module: string, entry: any) => {
    writes.push(entry);
    stored = {
      ...stored,
      suggestions: stored.suggestions.map((item: any) => item.id === entry.suggestionId ? { ...item, status: entry.action === 'dismissed' ? 'dismissed' : 'reopened' } : item),
      history: [...stored.history, entry],
    };
    return { applied: true };
  };
  index.improveStoreReader = async () => stored;
  const nested = new CustomEvent('nr-improve-intent', { detail: { action: 'dismissed', suggestionIds: ['sug-1'] } });
  Object.defineProperty(nested, 'target', { value: { parentElement: { project: 7, moduleName: 'alpha', version: 'tobe' } } });
  index.onImproveIntent(nested);
  await index.improveDecisionFlight;
  assert.equal(writes[0].suggestionId, 'sug-1');
  assert.equal(writes[0].action, 'dismissed');
  assert.equal(index.improveArtifact.suggestions[0].status, 'dismissed');
  index.improveEntryId = () => 'dec-open';
  index.onImproveIntent(intentEvent({ action: 'reopened', suggestionIds: ['sug-1'] }));
  await index.improveDecisionFlight;
  assert.equal(writes[1].action, 'reopened');
  assert.equal(writes[1].suggestionId, 'sug-1');
  assert.equal(index.improveArtifact.suggestions[0].status, 'reopened');
});

test('Improve refuses a decision without a base or an actor and does not write', async () => {
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  const artifact = improveArtifact('alpha', 'proposed');
  decisionReady(index, artifact);
  let writes = 0;
  index.improveDecisionWriter = async () => { writes += 1; return { applied: true }; };
  index.improveReleaseReader = async () => '';
  index.onImproveIntent(intentEvent({ action: 'dismissed', suggestionIds: ['sug-1'] }));
  await index.improveDecisionFlight;
  assert.equal(writes, 0);
  assert.match(index.improveWriteError, /improve\.error\.base/);
  assert.equal(index.improveArtifact, artifact);

  index.improveWriteError = '';
  index.improveReleaseReader = async () => { throw new Error('base unresolved'); };
  index.onImproveIntent(intentEvent({ action: 'dismissed', suggestionIds: ['sug-1'] }));
  await index.improveDecisionFlight;
  assert.equal(writes, 0);
  assert.match(index.improveWriteError, /base unresolved/);

  index.improveReleaseReader = async () => 'base-real';
  index.improveActorReader = () => '  ';
  index.onImproveIntent(intentEvent({ action: 'dismissed', suggestionIds: ['sug-1'] }));
  await index.improveDecisionFlight;
  assert.equal(writes, 0);
  assert.match(index.improveWriteError, /improve\.error\.actor/);
});

test('Improve keeps a failed write or readback from looking successful and retries the same id', async () => {
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  const artifact = improveArtifact('alpha', 'proposed');
  decisionReady(index, artifact);
  const seen: string[] = [];
  index.improveDecisionWriter = async (_project: number, _module: string, entry: any) => {
    seen.push(entry.id);
    throw new Error('store refused the write');
  };
  index.improveStoreReader = async () => { throw new Error('readback failed'); };
  index.onImproveIntent(intentEvent({ action: 'dismissed', suggestionIds: ['sug-1'] }));
  await index.improveDecisionFlight;
  assert.equal(index.improveArtifact, artifact);
  assert.match(index.improveWriteError, /store refused/);
  assert.equal(index.improveWriting, false);
  assert.match(templateText(index.renderTabContent()), /store refused/);

  let stored = artifact;
  index.improveDecisionWriter = async (_project: number, _module: string, entry: any) => {
    seen.push(entry.id);
    stored = { ...artifact, history: [...artifact.history, entry], suggestions: artifact.suggestions.map((item: any) => ({ ...item, status: 'dismissed' })) };
    return { applied: false, reason: 'history dec-1 is already recorded' };
  };
  index.improveStoreReader = async () => stored;
  index.onImproveIntent(intentEvent({ action: 'dismissed', suggestionIds: ['sug-1'] }));
  await index.improveDecisionFlight;
  assert.deepEqual(seen, ['dec-1', 'dec-1']);
  assert.equal(index.improveWriteError, '');
  assert.equal(index.improveArtifact.history[0].id, 'dec-1');
  assert.equal(index.improveArtifact.suggestions[0].status, 'dismissed');

  decisionReady(index, artifact);
  index.improveDecisionWriter = async () => ({ applied: true });
  index.improveStoreReader = async () => { throw new Error('readback failed'); };
  index.onImproveIntent(intentEvent({ action: 'dismissed', suggestionIds: ['sug-1'] }));
  await index.improveDecisionFlight;
  assert.equal(index.improveArtifact, artifact);
  assert.match(index.improveWriteError, /readback failed/);
  assert.match(templateText(index.renderTabContent()), /readback failed/);
  assert.equal(index.improveArtifact.suggestions[0].status, 'proposed');
});

test('Improve ignores a decision that resolves after the module changed and while writing', async () => {
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  const artifact = improveArtifact('alpha', 'proposed');
  decisionReady(index, artifact);
  let releaseWrite: (value: { applied: boolean }) => void = () => undefined;
  index.improveDecisionWriter = () => new Promise(resolve => { releaseWrite = resolve; });
  index.improveStoreReader = async () => { throw new Error('stale read must not run'); };
  index.onImproveIntent(intentEvent({ action: 'dismissed', suggestionIds: ['sug-1'] }));
  assert.equal(index.improveWriting, true);
  const view = templateText(index.renderTabContent());
  assert.match(view, /new-release--widgets--improve-102035/);
  assert.doesNotMatch(view, /state\.loading/);
  index.moduleName = 'beta';
  releaseWrite({ applied: true });
  await index.improveDecisionFlight;
  assert.equal(index.improveArtifact, artifact);
  assert.equal(index.improveWriteError, '');
  assert.equal(index.improveWriting, false);

  index.moduleName = 'alpha';
  index.improveWriting = true;
  let calls = 0;
  index.improveDecisionWriter = async () => { calls += 1; return { applied: true }; };
  index.onImproveIntent(intentEvent({ action: 'dismissed', suggestionIds: ['sug-1'] }));
  await index.improveDecisionFlight;
  assert.equal(calls, 0);
  index.improveWriting = false;
  index.improveReadError = 'unreadable';
  index.onImproveIntent(intentEvent({ action: 'dismissed', suggestionIds: ['sug-1'] }));
  await index.improveDecisionFlight;
  assert.equal(calls, 0);
  index.improveReadError = '';
  index.implementationActive = true;
  index.onImproveIntent(intentEvent({ action: 'dismissed', suggestionIds: ['sug-1'] }));
  await index.improveDecisionFlight;
  assert.equal(calls, 0);
});

test('Improve rejects a successful write whose readback lacks the same decision', async () => {
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  const artifact = improveArtifact('alpha', 'proposed');
  decisionReady(index, artifact);
  const seen: string[] = [];
  index.improveDecisionWriter = async (_project: number, _module: string, entry: any) => {
    seen.push(entry.id);
    return { applied: true };
  };
  index.improveStoreReader = async () => artifact;
  index.onImproveIntent(intentEvent({ action: 'dismissed', suggestionIds: ['sug-1'] }));
  await index.improveDecisionFlight;
  assert.equal(index.improveArtifact, artifact);
  assert.match(index.improveWriteError, /improve\.error\.readback/);
  assert.equal(index.improveDecisionDraft?.id, 'dec-1');

  const divergent = {
    ...artifact,
    history: [{ id: 'dec-1', suggestionId: 'sug-1', action: 'selected', occurredAt: 'other', actorId: 'person-1', revisionRef: 'base-real', origin: 'human' }],
  };
  index.improveStoreReader = async () => divergent;
  index.onImproveIntent(intentEvent({ action: 'dismissed', suggestionIds: ['sug-1'] }));
  await index.improveDecisionFlight;
  assert.deepEqual(seen, ['dec-1', 'dec-1']);
  assert.equal(index.improveArtifact, artifact);
  assert.match(index.improveWriteError, /improve\.error\.readback/);
  assert.equal(index.improveDecisionDraft?.id, 'dec-1');

  index.improveDecisionWriter = async () => { throw new Error('store refused the write'); };
  index.improveStoreReader = async () => divergent;
  index.onImproveIntent(intentEvent({ action: 'dismissed', suggestionIds: ['sug-1'] }));
  await index.improveDecisionFlight;
  assert.equal(index.improveArtifact, artifact);
  assert.match(index.improveWriteError, /store refused/);
  assert.equal(index.improveDecisionDraft?.id, 'dec-1');
});

test('Improve does not reuse a decision draft after the module changes before refresh', async () => {
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  const artifact = improveArtifact('alpha', 'proposed');
  decisionReady(index, artifact);
  let ids: string[] = [];
  let minted = 0;
  index.improveEntryId = () => ++minted === 1 ? 'dec-alpha' : 'dec-beta';
  index.improveDecisionWriter = async () => { throw new Error('store refused the write'); };
  index.improveStoreReader = async () => { throw new Error('readback failed'); };
  index.onImproveIntent(intentEvent({ action: 'dismissed', suggestionIds: ['sug-1'] }));
  await index.improveDecisionFlight;
  assert.equal(index.improveDecisionDraft?.id, 'dec-alpha');

  const beta = improveArtifact('beta', 'proposed');
  index.moduleName = 'beta';
  index.improveArtifact = beta;
  index.improveDecisionWriter = async (_project: number, _module: string, entry: any) => {
    ids.push(entry.id);
    throw new Error('store refused the write');
  };
  index.onImproveIntent(intentEvent({ action: 'dismissed', suggestionIds: ['sug-1'] }, 'beta'));
  await index.improveDecisionFlight;
  assert.deepEqual(ids, ['dec-beta']);
  assert.equal(index.improveDecisionDraft?.key.includes('beta'), true);
  assert.equal(index.improveDecisionDraft?.id, 'dec-beta');

  index.moduleName = 'alpha';
  index.improveArtifact = improveArtifact('beta', 'proposed');
  let writes = 0;
  index.improveDecisionWriter = async () => { writes += 1; return { applied: true }; };
  index.onImproveIntent(intentEvent({ action: 'dismissed', suggestionIds: ['sug-1'] }));
  await index.improveDecisionFlight;
  assert.equal(writes, 0);
  assert.match(index.improveWriteError, /improve\.error\.artifactModule/);
});

test('Improve shows its own decision errors in pt-BR', async () => {
  const { createNewReleaseTranslator, loadNewReleaseMessages } = await import('../helpers/i18n.ts');
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  decisionReady(index, improveArtifact('alpha', 'proposed'));
  index.t = createNewReleaseTranslator(await loadNewReleaseMessages(7, 'pt-BR'));
  index.improveActorReader = () => '';
  let writes = 0;
  index.improveDecisionWriter = async () => { writes += 1; return { applied: true }; };
  index.onImproveIntent(intentEvent({ action: 'dismissed', suggestionIds: ['sug-1'] }));
  await index.improveDecisionFlight;
  assert.equal(writes, 0);
  assert.equal(index.improveWriteError, 'Um ator real é necessário antes de uma decisão de melhoria');
  assert.match(templateText(index.renderTabContent()), /Um ator real/);
});

test('Improve actions stay inactive while a decision is writing', async () => {
  const { NewReleaseImprove102035 } = await import('./improve/improve.ts');
  const panel = new NewReleaseImprove102035() as unknown as Record<string, any>;
  panel.t = (key: string) => key;
  panel.version = 'tobe';
  panel.canEdit = true;
  panel.writing = true;
  panel.artifact = {
    suggestions: [{ id: 'sug-1', title: 'Keep the invoice rule', priority: 'must', reportIds: ['rep-1'], status: 'proposed' }],
    reports: [{ id: 'rep-1', classification: 'moduleGap', title: 'Invoice rule is missing' }],
  };
  panel.selectedIds = [];
  panel.dismissedIds = [];
  assert.match(templateText(panel.render()), /data-writing=true/);
  let fired = 0;
  panel.addEventListener('nr-improve-intent', () => { fired += 1; });
  panel.onToggle('sug-1');
  panel.onDismiss('sug-1');
  assert.equal(fired, 0);
});

test('Improve decisions use the real store and the current base, and a frozen revision ignores later text', async () => {
  const project = 102035;
  const moduleName = 'orders';
  const previous = (globalThis as { mls?: unknown }).mls;
  const files: Record<string, {
    project: number; level: number; folder: string; shortName: string; extension: string;
    status: string; versionRef: string;
    getContent: () => Promise<string>;
    getValueInfo: () => Promise<{ content: string }>;
  }> = {};
  const contents = new Map<string, string>();
  const keyOf = (info: { project: number; level: number; folder?: string; shortName: string; extension: string }) =>
    `${info.project}:${info.level}:${info.folder || ''}:${info.shortName}${info.extension}`;
  const add = (info: { project: number; level: number; folder?: string; shortName: string; extension: string }, content: string) => {
    const key = keyOf(info);
    contents.set(key, content);
    files[key] = {
      project: info.project, level: info.level, folder: info.folder || '', shortName: info.shortName, extension: info.extension,
      status: 'unchanged', versionRef: '1',
      getContent: async () => contents.get(key) || '',
      getValueInfo: async () => ({ content: contents.get(key) || '' }),
    };
    return files[key];
  };
  (globalThis as { mls?: unknown }).mls = {
    actualProject: project,
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: { project: number; level: number; folder?: string; shortName: string; extension: string }) =>
        add(info, contents.get(keyOf(info)) || ''),
      localStor: {
        setContent: async (file: { project: number; level: number; folder?: string; shortName: string; extension: string }, value: { content: string }) => {
          contents.set(keyOf(file), value.content);
          return true;
        },
      },
    },
  };
  try {
    const { tobeArtifactFileInfo } = await import('/_102035_/l2/solution/candidate/tobePaths.js');
    const { readActiveL4Change, readCurrentL4ReleaseId } = await import('/_102035_/l2/solution/candidate/moduleRevision.js');
    const {
      captureImproveRevisionSnapshot,
      readImproveStore,
      writeImproveContribution,
    } = await import('/_102035_/l2/solution/improve/store.js');
    const { improveCandidateIsCurrent, improveSelectedIds } = await import('/_102035_/l2/solution/improve/model.js');
    const values: Array<[string, object]> = [
      ['module.defs.ts', { schemaVersion: '2026-09-10-ns5-module-v2', moduleName }],
      ['journeys/index.defs.ts', { schemaVersion: 'fixture', journeys: [] }],
      ['ontology/index.defs.ts', { schemaVersion: 'fixture', entities: [] }],
      ['rules.defs.ts', { schemaVersion: 'fixture' }],
      ['workflows.defs.ts', { schemaVersion: 'fixture' }],
      ['access.defs.ts', { schemaVersion: 'fixture' }],
      ['integration.defs.ts', { schemaVersion: 'fixture' }],
    ];
    for (const [path, value] of values) {
      add(tobeArtifactFileInfo(project, moduleName, path as never, 'asis'), `export const fixture = ${JSON.stringify(value)} as const;\n`);
    }
    const base = await readCurrentL4ReleaseId(project, moduleName);
    assert.match(base, /^base-[0-9a-f]{16}$/);
    assert.equal(await readActiveL4Change(project, moduleName), null);

    const written = await writeImproveContribution(project, moduleName, [{
      moduleName,
      seenAt: '2026-12-10T03:00:00.000Z',
      baseRevision: base,
      requirement: 'req.ship.window',
      target: 'field.deliveryDate',
      cause: 'definition.omits.ship.window',
      source: { producer: 'plannerL1', layer: 'L1', code: 'definition.omits.ship.window', authorId: 'plannerL1', evidenceRefs: ['evidence:window'] },
      title: 'Gap before the decision',
      motivation: 'definition omits the window',
      priority: 'must',
      proposedChange: 'declare the window',
      verificationStatus: 'verified',
      classification: 'moduleGap',
    }]);
    const suggestionId = written.artifact.suggestions[0]?.id;
    assert.ok(suggestionId);
    assert.equal(await readCurrentL4ReleaseId(project, moduleName), base);
    assert.equal(await readActiveL4Change(project, moduleName), null);

    const openShell = () => {
      const shell = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
      shell.project = project;
      shell.moduleName = moduleName;
      shell.version = 'tobe';
      shell.activeTab = 'improve';
      shell.implementationActive = false;
      shell.t = (key: string) => key;
      return shell;
    };
    const decide = async (shell: Record<string, any>, detail: { action: string; suggestionIds: string[] }) => {
      const event = new CustomEvent('nr-improve-intent', { detail });
      Object.defineProperty(event, 'target', { value: { project, moduleName, version: 'tobe' } });
      shell.onImproveIntent(event);
      await shell.improveDecisionFlight;
      assert.equal(shell.improveWriteError, '');
      const stored = await readImproveStore(project, moduleName);
      const entry = stored.history.find(item => item.id === shell.improveDecisionDraft?.id)
        || stored.history.find(item => item.action === (detail.action === 'selected' && detail.suggestionIds.length === 0 ? 'deselected' : detail.action) && item.suggestionId === suggestionId);
      assert.ok(entry);
      assert.equal(entry.suggestionId, suggestionId);
      assert.equal(entry.revisionRef, base);
      assert.equal(entry.actorId, shell.improveActorReader());
      assert.equal(shell.improveArtifact.history.some((item: { id: string }) => item.id === entry.id), true);
      return entry;
    };

    const shell = openShell();
    await shell.refreshImprove();
    assert.equal(shell.improveArtifact.suggestions[0].id, suggestionId);
    const selected = await decide(shell, { action: 'selected', suggestionIds: [suggestionId] });
    const candidateBase = base;
    const candidateSelectedIds = improveSelectedIds(await readImproveStore(project, moduleName));
    assert.deepEqual(candidateSelectedIds, [suggestionId]);
    const deselected = await decide(shell, { action: 'selected', suggestionIds: [] });
    const selectionRefused = improveCandidateIsCurrent({
      candidateBaseRevision: candidateBase,
      currentBaseRevision: await readCurrentL4ReleaseId(project, moduleName),
      candidateSelectedIds,
      currentSelectedIds: improveSelectedIds(await readImproveStore(project, moduleName)),
    });
    assert.equal(selectionRefused.ok, false);
    assert.match(selectionRefused.reason ?? '', /selected set/);
    const dismissed = await decide(shell, { action: 'dismissed', suggestionIds: [suggestionId] });
    const reopened = await decide(shell, { action: 'reopened', suggestionIds: [suggestionId] });
    assert.deepEqual(
      [selected, deselected, dismissed, reopened].map(entry => entry?.action),
      ['selected', 'deselected', 'dismissed', 'reopened'],
    );
    assert.equal(new Set([selected, deselected, dismissed, reopened].map(entry => entry?.id)).size, 4);
    assert.equal(await readActiveL4Change(project, moduleName), null);
    assert.equal(Object.values(files).some(file => String(file.folder).includes('pipeline/changes')), false);

    const reloaded = openShell();
    await reloaded.refreshImprove();
    assert.equal(reloaded.improveArtifact.history.length, 4);
    assert.equal(reloaded.improveArtifact.history.some((item: { id: string }) => item.id === selected?.id), true);

    const beforeMetadata = await readImproveStore(project, moduleName);
    const metadataCandidateIds = improveSelectedIds(beforeMetadata);
    await writeImproveContribution(project, moduleName, [{
      moduleName,
      seenAt: '2026-12-10T04:00:00.000Z',
      baseRevision: base,
      requirement: 'req.ship.window',
      target: 'field.deliveryDate',
      cause: 'definition.omits.ship.window',
      source: { producer: 'plannerL1', layer: 'L1', code: 'definition.omits.ship.window', authorId: 'plannerL1', evidenceRefs: ['evidence:window'] },
      title: 'Gap after metadata',
      motivation: 'definition omits the window',
      priority: 'must',
      proposedChange: 'declare the window',
      verificationStatus: 'verified',
      classification: 'moduleGap',
    }]);
    const afterMetadata = await readImproveStore(project, moduleName);
    assert.equal(afterMetadata.suggestions[0]?.title, 'Gap after metadata');
    const metadataBase = await readCurrentL4ReleaseId(project, moduleName);
    assert.equal(metadataBase, base);
    const metadataHolds = improveCandidateIsCurrent({
      candidateBaseRevision: candidateBase,
      currentBaseRevision: metadataBase,
      candidateSelectedIds: metadataCandidateIds,
      currentSelectedIds: improveSelectedIds(afterMetadata),
    });
    assert.equal(metadataHolds.ok, true);
    const heldIds = improveSelectedIds(afterMetadata);

    const rules = tobeArtifactFileInfo(project, moduleName, 'rules.defs.ts', 'asis');
    contents.set(keyOf(rules), `${contents.get(keyOf(rules))}export const changed = true;\n`);
    const changedBase = await readCurrentL4ReleaseId(project, moduleName);
    assert.notEqual(changedBase, base);
    const baseRefused = improveCandidateIsCurrent({
      candidateBaseRevision: candidateBase,
      currentBaseRevision: changedBase,
      candidateSelectedIds: heldIds,
      currentSelectedIds: improveSelectedIds(await readImproveStore(project, moduleName)),
    });
    assert.equal(baseRefused.ok, false);
    assert.match(baseRefused.reason ?? '', /base/);
    contents.set(keyOf(rules), contents.get(keyOf(rules))!.replace('export const changed = true;\n', ''));
    assert.equal(await readCurrentL4ReleaseId(project, moduleName), base);

    const captured = await captureImproveRevisionSnapshot(project, moduleName, 'revA', {
      origin: 'human', result: 'skipped', approvedIds: [], rejectedIds: [], baseRevision: base,
    });
    const frozenTitle = captured.snapshot.artifact?.suggestions[0]?.title;
    assert.equal(frozenTitle, 'Gap after metadata');
    await writeImproveContribution(project, moduleName, [{
      moduleName,
      seenAt: '2026-12-10T05:00:00.000Z',
      baseRevision: base,
      requirement: 'req.ship.window',
      target: 'field.deliveryDate',
      cause: 'definition.omits.ship.window',
      source: { producer: 'plannerL2', layer: 'L2', code: 'definition.omits.ship.window', authorId: 'plannerL2', evidenceRefs: ['evidence:later'] },
      title: 'Gap rewritten in the current artifact',
      motivation: 'later wording',
      priority: 'must',
      proposedChange: 'declare the window later',
      verificationStatus: 'verified',
      classification: 'moduleGap',
    }]);
    const current = await readImproveStore(project, moduleName);
    assert.equal(current.suggestions[0]?.title, 'Gap rewritten in the current artifact');
    assert.ok(current.suggestions.length >= 1);

    const historical = openShell();
    historical.version = `release:${base}`;
    historical.data = { confirmedRound: { revisionId: 'revA' } };
    let currentReads = 0;
    const realStore = historical.improveStoreReader;
    historical.improveStoreReader = async (...args: unknown[]) => {
      currentReads += 1;
      return realStore(...args);
    };
    await historical.refreshImprove();
    assert.equal(currentReads, 0);
    assert.equal(historical.improveArtifact.suggestions[0].title, frozenTitle);
    assert.equal(historical.improveHistoryNote, '');
    assert.equal(await readActiveL4Change(project, moduleName), null);
  } finally {
    (globalThis as { mls?: unknown }).mls = previous;
  }
});

test('Improve reloads the receipt for the current change without sending or using the active revision', async () => {
  const { createNewReleaseTranslator, loadNewReleaseMessages } = await import('../helpers/i18n.ts');
  const calls: Array<{ project: number; moduleName: string; changeId: string; requestRevisionId?: string }> = [];
  const binding = (requestRevisionId: string) => ({
    ref: { project: 7, moduleName: 'alpha', changeId: 'chg-1', requestRevisionId },
    baseRevision: 'base',
    selectedIds: ['sug-1'],
    origin: 'human' as const,
    requestHash: 'sha256:' + 'ab'.repeat(32),
    request: 'keep\n',
    selection: [],
  });
  const taskProgress = {
    status: 'task' as const,
    binding: binding('R0'),
    attempt: { attemptId: 'attempt-1', occurredAt: '2026-12-10T12:00:00.000Z' },
    task: { attemptId: 'attempt-1', taskId: 'task-r0', threadId: 'thread-1', messageId: 'message-1' },
  };
  const open = () => {
    const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
    index.project = 7;
    index.moduleName = 'alpha';
    index.version = 'tobe';
    index.activeTab = 'improve';
    index.t = (key: string, values?: Record<string, string>) => values?.taskId ? `${key} ${values.taskId}` : key;
    index.improveStoreReader = async () => improveArtifact('alpha', 'proposed');
    index.data = {
      changeId: 'chg-1', revisionId: 'R1',
      module: { moduleName: 'alpha' }, diffs: [], errors: [], artifacts: { all: [] },
    };
    index.improveRequestFinder = async (scope: { project: number; moduleName: string; changeId: string; requestRevisionId?: string }) => {
      calls.push(scope);
      assert.equal(scope.requestRevisionId, undefined);
      assert.equal(scope.changeId, index.data.changeId);
      assert.notEqual(scope.changeId, index.data.revisionId);
      return { status: 'found', candidates: [taskProgress] };
    };
    return index;
  };

  const first = open();
  await first.refreshImprove();
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], { project: 7, moduleName: 'alpha', changeId: 'chg-1' });
  assert.equal(first.improveRequestResume.progress.binding.ref.requestRevisionId, 'R0');
  assert.equal(first.improveRequestResume.progress.task.taskId, 'task-r0');
  assert.match(templateText(first.renderTabContent()), /improve\.request\.task task-r0/);
  assert.doesNotMatch(templateText(first.renderTabContent()), /R1/);

  const reloaded = open();
  assert.equal(reloaded.improveRequestResume, null);
  await reloaded.refreshImprove();
  assert.equal(calls.length, 2);
  assert.equal(reloaded.improveRequestResume.progress.binding.ref.requestRevisionId, 'R0');
  assert.equal(reloaded.improveRequestResume.progress.task.taskId, 'task-r0');

  let releaseLate: (value: unknown) => void = () => undefined;
  reloaded.improveRequestFinder = (scope: { changeId: string }) => new Promise(resolve => {
    calls.push(scope as never);
    if (scope.changeId === 'chg-1') releaseLate = resolve;
    else resolve({ status: 'missing', candidates: [] });
  });
  const late = reloaded.refreshImprove();
  reloaded.data = { ...reloaded.data, changeId: 'chg-2', revisionId: 'R9' };
  await reloaded.refreshImprove();
  releaseLate({ status: 'found', candidates: [taskProgress] });
  await late;
  assert.equal(reloaded.improveRequestResume.lookup, 'missing');
  assert.equal(reloaded.improveRequestResume.progress, null);
  assert.match(templateText(reloaded.renderTabContent()), /improve\.request\.missing/);
  assert.doesNotMatch(templateText(reloaded.renderTabContent()), /task-r0/);

  reloaded.data = { ...reloaded.data, changeId: 'chg-1', revisionId: 'R1' };
  reloaded.improveRequestFinder = async () => ({
    status: 'found',
    candidates: [{ status: 'attempted', binding: binding('R0'), attempt: taskProgress.attempt }],
  });
  await reloaded.refreshImprove();
  assert.equal(reloaded.improveRequestResume.progress.status, 'attempted');
  assert.equal(reloaded.improveRequestResume.progress.binding.ref.requestRevisionId, 'R0');
  assert.match(templateText(reloaded.renderTabContent()), /improve\.request\.uncertain/);
  assert.doesNotMatch(templateText(reloaded.renderTabContent()), /task-r0/);

  reloaded.improveRequestFinder = async () => ({
    status: 'ambiguous',
    candidates: [taskProgress, { ...taskProgress, task: { ...taskProgress.task, taskId: 'task-other' } }],
  });
  await reloaded.refreshImprove();
  assert.equal(reloaded.improveRequestResume.lookup, 'ambiguous');
  assert.equal(reloaded.improveRequestResume.progress, null);
  const ambiguous = templateText(reloaded.renderTabContent());
  assert.match(ambiguous, /improve\.request\.ambiguous/);
  assert.doesNotMatch(ambiguous, /task-r0/);
  assert.doesNotMatch(ambiguous, /task-other/);

  reloaded.improveRequestFinder = async () => { throw new Error('receipt store exploded'); };
  await reloaded.refreshImprove();
  assert.equal(reloaded.improveRequestResume.lookup, 'error');
  assert.equal(reloaded.improveRequestResume.progress, null);
  assert.match(templateText(reloaded.renderTabContent()), /improve\.request\.error/);
  assert.doesNotMatch(templateText(reloaded.renderTabContent()), /exploded/);
  assert.doesNotMatch(templateText(reloaded.renderTabContent()), /task-r0/);

  const portuguese = open();
  portuguese.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, 'pt-BR'));
  portuguese.improveRequestFinder = async () => ({ status: 'missing', candidates: [] });
  await portuguese.refreshImprove();
  assert.match(templateText(portuguese.renderTabContent()), /Nenhum cálculo foi iniciado para esta mudança/);

  let receiptReads = 0;
  const historical = open();
  historical.version = 'release:old';
  historical.data = {
    changeId: 'chg-1', revisionId: 'R1',
    confirmedRound: { changeId: 'chg-1', revisionId: 'round-rev', sourceBaseId: 'b', confirmedAt: '', confirmedBy: '' },
    module: { moduleName: 'alpha' }, diffs: [], errors: [], artifacts: { all: [] },
  };
  historical.improveSnapshotReader = async () => null;
  historical.improveRequestFinder = async () => { receiptReads += 1; return { status: 'found', candidates: [taskProgress] }; };
  await historical.refreshImprove();
  assert.equal(receiptReads, 0);
  assert.equal(historical.improveRequestResume, null);
  assert.doesNotMatch(templateText(historical.renderTabContent()), /improve\.request/);

  const broken = open();
  const callsBeforeFailure = calls.length;
  broken.improveStoreReader = async () => { throw new Error('artifact unreadable'); };
  broken.improveRequestFinder = async () => { calls.push({ project: 7, moduleName: 'alpha', changeId: 'chg-1' }); return { status: 'found', candidates: [taskProgress] }; };
  await broken.refreshImprove();
  assert.equal(calls.length, callsBeforeFailure);
  assert.equal(broken.improveRequestResume, null);
  assert.match(templateText(broken.renderTabContent()), /artifact unreadable/);
  assert.doesNotMatch(templateText(broken.renderTabContent()), /task-r0/);
  assert.doesNotMatch(templateText(broken.renderTabContent()), /improve\.request/);
});

test('review shows its empty state only once', () => {
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  index.activeTab = 'review';
  index.version = 'tobe';
  index.data = { module: { moduleName: 'sample' }, diffs: [], errors: [] };
  index.t = (key: string) => key;
  index.renderTabs = () => '';
  index.renderTobeStatus = () => '';
  index.renderCommonControls = () => '';
  index.renderTabContent = () => '';
  const view = templateText(index.render());
  assert.doesNotMatch(view, /nr-index__changes-summary/);
});

function calculationShell() {
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  const artifact = improveArtifact('alpha', 'selected');
  artifact.history = [{ id: 'h1', suggestionId: 'sug-1', action: 'selected', occurredAt: '1', actorId: 'a', revisionRef: 'base', origin: 'human' }];
  index.project = 7;
  index.moduleName = 'alpha';
  index.version = 'tobe';
  index.activeTab = 'improve';
  index.t = (key: string) => key;
  index.implementationActive = false;
  index.improveReadError = '';
  index.improveLoading = false;
  index.improveWriting = false;
  index.requestBusy = false;
  index.changing = false;
  index.improveArtifact = artifact;
  index.improveRequestResume = { lookup: 'missing', progress: null };
  index.improveClock = () => '2026-12-10T12:00:00.000Z';
  index.improveCalculationAttemptId = () => 'calc-1';
  index.improveLoadedBaseRevision = 'base-real';
  index.implementationReader = async () => false;
  index.reloads = 0;
  index.loadModule = async () => { index.reloads += 1; };
  index.querySelector = () => null;
  index.improveCalculationContextReader = async () => ({ ok: false, reason: 'empty-selection' });
  index.improveCalculationRevalidator = async () => ({ ok: true });
  index.improveCalculationReceiptPreparer = async () => { throw new Error('preparer should not run'); };
  index.improveCalculationSender = async () => { throw new Error('sender should not run'); };
  index.improveActiveChangeReader = async () => null;
  return index;
}

function calculateEvent(selectedIds: string[] = ['sug-1'], moduleName = 'alpha') {
  const event = new CustomEvent('nr-improve-calculate', {
    detail: { project: 7, moduleName, version: 'tobe', selectedIds },
  });
  Object.defineProperty(event, 'target', { value: { project: 7, moduleName, version: 'tobe' } });
  return event;
}

test('Improve calculation enables one send from the click and keeps a failed claim from running', async () => {
  const { createNewReleaseTranslator, loadNewReleaseMessages } = await import('../helpers/i18n.ts');
  const index = calculationShell();
  assert.equal(index.improveCalculateAllowed(), true);
  index.version = 'asis';
  assert.equal(index.improveCalculateAllowed(), false);
  index.version = 'tobe';
  index.improveWriting = true;
  assert.equal(index.improveCalculateAllowed(), false);
  index.improveWriting = false;
  index.requestBusy = true;
  assert.equal(index.improveCalculateAllowed(), false);
  index.requestBusy = false;
  index.implementationActive = true;
  assert.equal(index.improveCalculateAllowed(), false);
  index.implementationActive = false;
  for (const lookup of ['ambiguous', 'error']) {
    index.improveRequestResume = { lookup, progress: null };
    assert.equal(index.improveCalculateAllowed(), false);
  }
  index.improveRequestResume = { lookup: 'found', progress: { status: 'task' } };
  assert.equal(index.improveCalculateAllowed(), false);
  index.improveArtifact = improveArtifact('alpha', 'open');
  index.improveRequestResume = { lookup: 'missing', progress: null };
  assert.equal(index.improveCalculateAllowed(), false);
  index.improveArtifact = calculationShell().improveArtifact;
  assert.equal(index.improveCalculateAllowed(), true);
  index.improveLoadedBaseRevision = '  ';
  assert.equal(index.improveCalculateAllowed(), false);
  index.improveLoadedBaseRevision = 'base-real';
  assert.equal(index.improveCalculateAllowed(), true);
  const enabled = templateValues(index.renderTabContent());
  assert.equal(enabled.includes(true), true);

  let prepares = 0;
  index.improveCalculationReceiptPreparer = async () => { prepares += 1; return { ok: false, reason: 'no' }; };
  await index.onImproveCalculate(calculateEvent(['other']));
  assert.equal(prepares, 0);
  assert.equal(index.improveCalculateError, 'improve.calculate.context');

  const seen: Array<{ changeId: string | null; revisionId: string | null; attemptId: string }> = [];
  let runs = 0;
  const runner = async () => { runs += 1; return { task: { PK: 'task-1', messageid_created: 'thread/message' }, results: ['ok'] }; };
  index.improveCalculateError = '';
  index.t = (key: string, params?: { taskId?: string }) => params?.taskId ? `${key}:${params.taskId}` : key;
  index.improveCalculationRunner = runner;
  index.improveCalculationContextReader = async () => ({
    ok: true,
    context: { project: 7, moduleName: 'alpha', baseRevision: 'base-real', selectedIds: ['sug-1'] },
  });
  index.improveActiveChangeReader = async () => ({ changeId: 'chg-real', activeRevisionId: 'rev-real' });
  const receipt = {
    ok: true,
    claimed: true,
    authorizeSend: true,
    ref: { project: 7, moduleName: 'alpha', changeId: 'chg-real', requestRevisionId: 'rev-real' },
    request: 'calculate',
    progress: { status: 'attempted', attempt: { attemptId: 'calc-1' } },
  };
  index.improveCalculationReceiptPreparer = async (context: { baseRevision: string }, expected: { changeId: string | null; revisionId: string | null }, attempt: { attemptId: string }) => {
    prepares += 1;
    assert.equal(context.baseRevision, 'base-real');
    seen.push({ ...expected, attemptId: attempt.attemptId });
    return receipt;
  };
  let displayed: ((task: { PK: string }) => void) | undefined;
  index.improveCalculationSender = async (_receipt: unknown, options: { run?: () => Promise<unknown>; onDisplayed?: (task: { PK: string }) => void }) => {
    assert.equal(options.run, runner);
    await options.run?.();
    displayed = options.onDisplayed;
    await options.onDisplayed?.({ PK: 'task-1' });
    assert.equal(index.improveCalculating, true);
    assert.match(templateText(index.renderTabContent()), /improve\.calculate\.running/);
    assert.match(templateText(index.renderTabContent()), /improve\.request\.task:task-1/);
    return { ok: true, ref: receipt.ref };
  };
  await index.onImproveCalculate(calculateEvent());
  assert.deepEqual(seen, [{ changeId: 'chg-real', revisionId: 'rev-real', attemptId: 'calc-1' }]);
  assert.equal(runs, 1);
  assert.equal(index.reloads >= 1, true);
  assert.equal(index.activeTab, 'review');
  assert.equal(index.improveCalculating, false);

  const switched = calculationShell();
  switched.improveCalculationRunner = runner;
  switched.improveCalculationContextReader = index.improveCalculationContextReader;
  switched.improveCalculationRevalidator = async () => ({ ok: true });
  switched.improveActiveChangeReader = index.improveActiveChangeReader;
  switched.improveCalculationReceiptPreparer = async () => receipt;
  switched.improveCalculationSender = async (_receipt: unknown, options: { run?: () => Promise<unknown>; onDisplayed?: (task: { PK: string }) => void }) => {
    runs += 1;
    switched.moduleName = 'beta';
    await options.onDisplayed?.({ PK: 'task-1' });
    return { ok: true, ref: receipt.ref };
  };
  const runsBeforeSwitch = runs;
  await switched.onImproveCalculate(calculateEvent());
  assert.equal(runs, runsBeforeSwitch + 1);
  assert.equal(switched.moduleName, 'beta');
  assert.equal(switched.activeTab, 'improve');
  assert.equal(switched.improveCalculateError, '');
  assert.equal(switched.improveCalculateTaskId, '');
  assert.doesNotMatch(templateText(switched.renderTabContent()), /task-1/);
  void displayed;

  const refused = calculationShell();
  let sends = 0;
  refused.improveCalculationContextReader = index.improveCalculationContextReader;
  refused.improveActiveChangeReader = async () => ({ changeId: 'chg-real', activeRevisionId: 'rev-real' });
  refused.improveCalculationReceiptPreparer = async () => ({ ...receipt, claimed: false, authorizeSend: false });
  refused.improveCalculationSender = async () => { sends += 1; return { ok: true }; };
  await refused.onImproveCalculate(calculateEvent());
  assert.equal(sends, 0);
  assert.equal(refused.improveCalculateError, 'improve.calculate.unchanged');
  assert.equal(refused.reloads, 1);
  assert.match(templateText(refused.renderTabContent()), /improve\.calculate\.unchanged/);
  assert.doesNotMatch(templateText(refused.renderTabContent()), /raw/);

  const failed = calculationShell();
  failed.improveCalculationContextReader = index.improveCalculationContextReader;
  failed.improveActiveChangeReader = async () => ({ changeId: 'chg-real', activeRevisionId: 'rev-real' });
  failed.improveCalculationReceiptPreparer = async () => receipt;
  failed.improveCalculationSender = async () => ({ ok: false, reason: 'raw-code-xyz' });
  failed.loadModule = async () => {
    failed.reloads += 1;
    failed.improveCalculateError = '';
  };
  await failed.onImproveCalculate(calculateEvent());
  assert.equal(failed.improveCalculateError, 'improve.calculate.failed');
  assert.equal(failed.reloads, 1);
  assert.doesNotMatch(templateText(failed.renderTabContent()), /raw-code-xyz/);
  const portuguese = createNewReleaseTranslator(await loadNewReleaseMessages(102035, 'pt-BR'));
  const english = createNewReleaseTranslator(await loadNewReleaseMessages(102035, 'en'));
  assert.equal(portuguese('improve.calculate.failed'), 'Não foi possível enviar o cálculo de melhorias.');
  assert.equal(english('improve.calculate.running'), 'Sending the improvement calculation.');
  assert.notEqual(portuguese('improve.calculate.context'), 'improve.calculate.context');
});

test('Improve calculation compares the base shown on the tab and continues an explicit Atual click after the existing edit transition', async () => {
  const index = calculationShell();
  let prepares = 0;
  let sends = 0;
  index.improveCalculationContextReader = async () => ({
    ok: true,
    context: { project: 7, moduleName: 'alpha', baseRevision: 'base-b1', selectedIds: ['sug-1'] },
  });
  index.improveCalculationReceiptPreparer = async () => { prepares += 1; return { ok: false, reason: 'no' }; };
  index.improveCalculationSender = async () => { sends += 1; return { ok: false, reason: 'no' }; };
  index.improveLoadedBaseRevision = 'base-b0';
  await index.onImproveCalculate(calculateEvent());
  assert.equal(prepares, 0);
  assert.equal(sends, 0);
  assert.equal(index.improveCalculateError, 'improve.calculate.context');
  assert.equal(index.reloads, 1);

  const metadata = calculationShell();
  const seen: string[] = [];
  metadata.improveCalculationContextReader = async () => ({
    ok: true,
    context: { project: 7, moduleName: 'alpha', baseRevision: 'base-real', selectedIds: ['sug-1'] },
  });
  metadata.improveActiveChangeReader = async () => ({ changeId: 'chg-real', activeRevisionId: 'rev-real' });
  metadata.improveCalculationReceiptPreparer = async (context: { baseRevision: string }) => {
    prepares += 1;
    seen.push(context.baseRevision);
    return { ok: false, reason: 'stop-before-send' };
  };
  await metadata.onImproveCalculate(calculateEvent());
  assert.deepEqual(seen, ['base-real']);
  assert.equal(sends, 0);

  const asis = calculationShell();
  asis.version = 'asis';
  assert.equal(asis.improveCalculateAllowed(), false);
  asis.improveActiveCandidate = true;
  assert.equal(asis.improveCalculateAllowed(), true);
  const transitions: Array<Record<string, unknown>> = [];
  const previousDispatch = window.dispatchEvent;
  window.dispatchEvent = ((event: Event) => {
    if (event.type === 'nr-tobe-updated') transitions.push((event as CustomEvent<Record<string, unknown>>).detail);
    return true;
  }) as typeof window.dispatchEvent;
  asis.improveCalculationContextReader = async () => ({
    ok: true,
    context: { project: 7, moduleName: 'alpha', baseRevision: 'base-real', selectedIds: ['sug-1'] },
  });
  asis.improveCalculationReceiptPreparer = async () => { prepares += 1; throw new Error('prepare before transition'); };
  const asisEvent = new CustomEvent('nr-improve-calculate', {
    detail: { project: 7, moduleName: 'alpha', version: 'asis', selectedIds: ['sug-1'] },
  });
  Object.defineProperty(asisEvent, 'target', { value: { project: 7, moduleName: 'alpha', version: 'asis' } });
  await asis.onImproveCalculate(asisEvent);
  window.dispatchEvent = previousDispatch;
  assert.deepEqual(transitions, [{ project: 7, moduleName: 'alpha' }]);
  assert.equal(asis.improveCalculating, true);
  assert.equal(asis.pendingImproveCalculation.displayedBase, 'base-real');
  assert.equal(asis.pendingImproveCalculation.selectedIds[0], 'sug-1');
  asis.clearImproveTransitionTimer();

  const moved = calculationShell();
  moved.version = 'asis';
  moved.improveActiveCandidate = true;
  moved.pendingImproveCalculation = asis.pendingImproveCalculation;
  moved.improveCalculating = true;
  moved.improveCalculateTaskId = 'task-origin';
  moved.improveCalculationCancelKey = 'improve.calculate.context';
  moved.improveCalculateError = 'improve.calculate.context';
  moved.improveStoreReader = async () => moved.improveArtifact;
  moved.improveReleaseReader = async () => 'base-beta';
  moved.improveRequestFinder = async () => ({ status: 'missing', candidates: [] });
  moved.onContextChange(new CustomEvent('nr-context', { detail: { project: 7, moduleName: 'beta', version: 'tobe' } }));
  assert.equal(moved.pendingImproveCalculation, null);
  assert.equal(moved.improveCalculating, false);
  assert.equal(moved.improveCalculateTaskId, '');
  assert.equal(moved.improveCalculationCancelKey, '');
  assert.equal(moved.improveCalculateError, '');
  await moved.refreshImprove();
  assert.equal(moved.pendingImproveCalculation, null);
  assert.equal(moved.improveCalculateError, '');
  assert.equal(prepares, 1);

  const refused = calculationShell();
  refused.version = 'asis';
  refused.improveActiveCandidate = true;
  refused.pendingImproveCalculation = {
    project: 7, moduleName: 'alpha', displayedBase: 'base-real', selectedIds: ['sug-1'],
    attempt: { attemptId: 'calc-1', occurredAt: '2026-12-10T12:00:00.000Z' },
  };
  refused.onContextChange(new CustomEvent('nr-context', { detail: { project: 7, moduleName: 'alpha', version: 'asis' } }));
  assert.equal(refused.pendingImproveCalculation, null);
  assert.equal(refused.improveCalculateError, 'improve.calculate.context');

  const historical = calculationShell();
  historical.version = 'release:old';
  historical.improveActiveCandidate = true;
  assert.equal(historical.improveCalculateAllowed(), false);

  const continued = calculationShell();
  continued.version = 'tobe';
  continued.activeTab = 'improve';
  continued.data = { changeId: 'chg-kept', revisionId: 'rev-kept', module: { moduleName: 'alpha' }, diffs: [], errors: [], artifacts: { all: [] } };
  continued.improveArtifact = calculationShell().improveArtifact;
  continued.improveStoreReader = async () => continued.improveArtifact;
  continued.improveReleaseReader = async () => 'base-real';
  continued.improveRequestFinder = async () => ({ status: 'missing', candidates: [] });
  continued.improveActiveChangeReader = async () => ({ changeId: 'chg-kept', activeRevisionId: 'rev-kept' });
  continued.improveCalculationContextReader = async () => ({
    ok: true,
    context: { project: 7, moduleName: 'alpha', baseRevision: 'base-real', selectedIds: ['sug-1'] },
  });
  const expected: Array<{ changeId: string | null; revisionId: string | null }> = [];
  continued.improveCalculationReceiptPreparer = async (_context: unknown, ids: { changeId: string | null; revisionId: string | null }) => {
    prepares += 1;
    expected.push(ids);
    return {
      ok: true, claimed: true, authorizeSend: true,
      ref: { project: 7, moduleName: 'alpha', changeId: 'chg-kept', requestRevisionId: 'rev-kept' },
      request: 'calculate',
      progress: { status: 'attempted', attempt: { attemptId: 'calc-1' } },
    };
  };
  continued.improveCalculationSender = async () => { sends += 1; return { ok: true, ref: { changeId: 'chg-kept' } }; };
  continued.pendingImproveCalculation = {
    project: 7, moduleName: 'alpha', displayedBase: 'base-real', selectedIds: ['sug-1'],
    attempt: { attemptId: 'calc-1', occurredAt: '2026-12-10T12:00:00.000Z' },
  };
  await continued.refreshImprove();
  assert.deepEqual(expected, [{ changeId: 'chg-kept', revisionId: 'rev-kept' }]);
  assert.equal(sends, 1);
  assert.equal(continued.pendingImproveCalculation, null);
  assert.equal(continued.activeTab, 'review');
  assert.equal(continued.improveLoadedBaseRevision, 'base-real');

  window.dispatchEvent = (() => true) as typeof window.dispatchEvent;
  const stuck = calculationShell();
  stuck.version = 'asis';
  stuck.improveActiveCandidate = true;
  stuck.improveAsisTransitionTimeoutMs = 20;
  stuck.improveCalculationReceiptPreparer = async () => { prepares += 1; throw new Error('prepare after timeout'); };
  stuck.improveCalculationSender = async () => { sends += 1; throw new Error('send after timeout'); };
  const stuckEvent = new CustomEvent('nr-improve-calculate', {
    detail: { project: 7, moduleName: 'alpha', version: 'asis', selectedIds: ['sug-1'] },
  });
  Object.defineProperty(stuckEvent, 'target', { value: { project: 7, moduleName: 'alpha', version: 'asis' } });
  const preparesBeforeTimeout = prepares;
  const sendsBeforeTimeout = sends;
  await stuck.onImproveCalculate(stuckEvent);
  assert.equal(stuck.improveCalculating, true);
  await new Promise(resolve => setTimeout(resolve, 40));
  assert.equal(stuck.pendingImproveCalculation, null);
  assert.equal(stuck.improveCalculating, false);
  assert.equal(stuck.improveCalculateError, 'improve.calculate.failed');
  assert.equal(prepares, preparesBeforeTimeout);
  assert.equal(sends, sendsBeforeTimeout);
  assert.match(templateText(stuck.renderTabContent()), /improve\.calculate\.failed/);

  const away = calculationShell();
  away.version = 'asis';
  away.improveActiveCandidate = true;
  away.improveAsisTransitionTimeoutMs = 20;
  away.improveCalculationReceiptPreparer = stuck.improveCalculationReceiptPreparer;
  away.improveCalculationSender = stuck.improveCalculationSender;
  const awayEvent = new CustomEvent('nr-improve-calculate', {
    detail: { project: 7, moduleName: 'alpha', version: 'asis', selectedIds: ['sug-1'] },
  });
  Object.defineProperty(awayEvent, 'target', { value: { project: 7, moduleName: 'alpha', version: 'asis' } });
  await away.onImproveCalculate(awayEvent);
  away.moduleName = 'beta';
  await new Promise(resolve => setTimeout(resolve, 40));
  assert.equal(away.pendingImproveCalculation, null);
  assert.equal(away.improveCalculating, false);
  assert.equal(away.improveCalculateError, '');
  assert.doesNotMatch(templateText(away.renderTabContent()), /improve\.calculate\.failed/);
  assert.equal(prepares, preparesBeforeTimeout);
  assert.equal(sends, sendsBeforeTimeout);

  const announced = calculationShell();
  announced.version = 'asis';
  announced.improveActiveCandidate = true;
  announced.improveAsisTransitionTimeoutMs = 40;
  announced.data = { changeId: 'chg-kept', revisionId: 'rev-kept', module: { moduleName: 'alpha' }, diffs: [], errors: [], artifacts: { all: [] } };
  announced.improveArtifact = calculationShell().improveArtifact;
  announced.improveStoreReader = async () => announced.improveArtifact;
  announced.improveReleaseReader = async () => 'base-real';
  announced.improveRequestFinder = async () => ({ status: 'missing', candidates: [] });
  announced.improveActiveChangeReader = async () => ({ changeId: 'chg-kept', activeRevisionId: 'rev-kept' });
  announced.improveCalculationContextReader = async () => ({
    ok: true,
    context: { project: 7, moduleName: 'alpha', baseRevision: 'base-real', selectedIds: ['sug-1'] },
  });
  announced.improveCalculationReceiptPreparer = async () => {
    prepares += 1;
    return {
      ok: true, claimed: true, authorizeSend: true,
      ref: { project: 7, moduleName: 'alpha', changeId: 'chg-kept', requestRevisionId: 'rev-kept' },
      request: 'calculate',
      progress: { status: 'attempted', attempt: { attemptId: 'calc-1' } },
    };
  };
  announced.improveCalculationSender = async () => { sends += 1; return { ok: true, ref: { changeId: 'chg-kept' } }; };
  const announcedEvent = new CustomEvent('nr-improve-calculate', {
    detail: { project: 7, moduleName: 'alpha', version: 'asis', selectedIds: ['sug-1'] },
  });
  Object.defineProperty(announcedEvent, 'target', { value: { project: 7, moduleName: 'alpha', version: 'asis' } });
  await announced.onImproveCalculate(announcedEvent);
  announced.version = 'tobe';
  await announced.refreshImprove();
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(announced.improveCalculateError, '');
  assert.equal(announced.pendingImproveCalculation, null);
  assert.equal(announced.improveCalculating, false);
  assert.equal(sends, sendsBeforeTimeout + 1);

  const detached = calculationShell();
  detached.version = 'asis';
  detached.improveActiveCandidate = true;
  detached.improveAsisTransitionTimeoutMs = 20;
  const detachedEvent = new CustomEvent('nr-improve-calculate', {
    detail: { project: 7, moduleName: 'alpha', version: 'asis', selectedIds: ['sug-1'] },
  });
  Object.defineProperty(detachedEvent, 'target', { value: { project: 7, moduleName: 'alpha', version: 'asis' } });
  await detached.onImproveCalculate(detachedEvent);
  window.removeEventListener = () => undefined;
  detached.removeEventListener = () => undefined;
  detached.languageObserver = { disconnect() {} };
  detached.disconnectedCallback();
  await new Promise(resolve => setTimeout(resolve, 40));
  assert.equal(detached.improveCalculateError, '');
  assert.equal(prepares, preparesBeforeTimeout + 1);
  assert.equal(sends, sendsBeforeTimeout + 1);
  window.dispatchEvent = previousDispatch;
});

test('Integration saves an old module whose maps have an empty from and no whenMissing', async () => {
  const { NS5_INTEGRATION_SCHEMA_VERSION } = await import('../../solution/types.ts');
  const { NEW_RELEASE_CHANGED_EVENT } = await import('../editContract.ts');
  const { NewReleaseIntegration102035 } = await import('./integration/integration.ts');
  const integration = new NewReleaseIntegration102035() as unknown as Record<string, any>;
  integration.project = 102048;
  integration.moduleName = 'billing';
  integration.version = 'tobe';
  const maps = [{ field: 'Record.note', from: '' }];
  const value = {
    schemaVersion: NS5_INTEGRATION_SCHEMA_VERSION, moduleName: 'billing', outbound: [], plugins: [],
    inbound: [{ id: 'closed', kind: 'event', from: 'sales', entityEffects: [{ entityId: 'Record', effects: ['create'] }], maps, description: 'Old.', entityRefs: [] }],
  };
  integration.data = { artifacts: { integration: { value }, entities: [], journeys: [], workflows: {}, access: {} }, diffs: [] };
  integration.data.artifacts.entities = [{ value: {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1', moduleName: 'billing', entityId: 'Record', kind: 'table', title: 'Record', description: '',
    displayField: 'note', record: { fields: { note: { type: 'string', required: true, title: 'Note' } } }, relationships: {}, capabilities: {}, rules: [],
  } }];
  let saved: any = null;
  integration.addEventListener(NEW_RELEASE_CHANGED_EVENT, (event: CustomEvent) => {
    event.preventDefault();
    saved = event.detail.value;
    event.detail.complete();
  });
  integration.beginEdit();
  integration.updateItem('inbound', 0, { description: 'Changed on the screen.' });
  await integration.saveEdit();
  assert.equal(integration.editMessage, '');
  assert.equal(saved.inbound[0].description, 'Changed on the screen.');
  assert.deepEqual(saved.inbound[0].maps, maps);
});

test('Integration shows a handled need with its text and offers no action on it', async () => {
  const { createNewReleaseTranslator, loadNewReleaseMessages } = await import('../helpers/i18n.ts');
  const { NewReleaseIntegration102035 } = await import('./integration/integration.ts');
  const { integrationFitNeedsAttention } = await import('./integration/integrationModel.ts');
  const integration = new NewReleaseIntegration102035() as unknown as Record<string, any>;
  integration.data = { validation: { coverage: { oracle: { status: 'checked' } } } };
  const rows = [{
    id: 'sales.closed|Record.payer', key: 'sales.closed', inboundId: 'closed', producer: 'sales', event: 'closed',
    field: 'Record.payer', from: '', offerHash: 'h', state: 'handled', value: 'Someone completes it.',
  }];
  integration.fit = { rows, report: { asConsumer: [], asProducer: [] } };
  for (const [language, expected] of [
    ['en', 'Handled by this module: Someone completes it.'],
    ['pt', 'Resolvido por este módulo: Someone completes it.'],
    ['es', 'Resuelto por este módulo: Someone completes it.'],
  ] as const) {
    integration.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, language));
    const view = templateText(integration.renderFitAdjustments());
    assert.ok(view.includes(expected), view);
    assert.ok(view.includes('Record.payer'));
    assert.doesNotMatch(view, /<button|integration\.fit\./);
  }
  assert.equal(integrationFitNeedsAttention(rows as never), false);
});

function pendingLog(moduleName: string, layer: 'l4' | 'l2' | 'l1', taskId: string) {
  return {
    schemaVersion: '2026-12-25-log-v1',
    moduleName,
    layer,
    running: [{ agent: 'planner', command: 'again', taskId, startedAt: '2026-12-25T11:00:00.000Z' }],
    lines: [],
  };
}

function pendingHost() {
  const index = new indexModule.NewReleaseIndex102035() as unknown as Record<string, any>;
  index.project = 102047;
  index.moduleName = 'tarefas';
  index.version = 'asis';
  index.pendingUserId = () => 'user-1';
  index.pendingLogReader = async (_project: number, _moduleName: string, layer: string) => layer === 'l4' ? pendingLog('tarefas', 'l4', 'task-1') : null;
  return index;
}

test('pending accepts a cache in progress only after the server says the task ended', async () => {
  const index = pendingHost();
  let updates = 0;
  index.pendingTaskReader = async () => ({ PK: 'task/#task-1', status: 'in progress', messageid_created: 'thread/msg-1' });
  index.pendingTaskUpdater = async (input: { userId: string; taskId: string; messageId: string }) => {
    updates += 1;
    assert.equal(input.userId, 'user-1');
    assert.equal(input.taskId, 'task-1');
    assert.equal(input.messageId, 'thread/msg-1');
    return { success: true, response: { task: { PK: 'task/#task-1', status: 'done', messageid_created: 'thread/msg-1' } } };
  };
  await index.refreshPending();
  assert.equal(updates, 1);
  assert.equal(index.pendingView.rows[0].kind, 'orphan');
  assert.equal(index.pendingView.count, 1);

  updates = 0;
  index.pendingTaskReader = async () => ({ PK: 'task/#task-1', status: 'done', messageid_created: 'thread/msg-1' });
  await index.refreshPending();
  assert.equal(updates, 0);
  assert.equal(index.pendingView.rows[0].kind, 'orphan');
});

test('pending marks the run unknown when the server check fails or there is no identity', async () => {
  const index = pendingHost();
  index.pendingTaskReader = async () => ({ PK: 'task/#task-1', status: 'in progress', messageid_created: 'thread/msg-1' });
  index.pendingTaskUpdater = async () => { throw new Error('offline'); };
  await index.refreshPending();
  assert.equal(index.pendingView.rows[0].kind, 'running');
  assert.equal(index.pendingView.rows[0].unverified, true);

  let updates = 0;
  index.pendingUserId = () => '';
  index.pendingTaskUpdater = async () => { updates += 1; return { success: false }; };
  await index.refreshPending();
  assert.equal(updates, 0);
  assert.equal(index.pendingView.rows[0].unverified, true);

  index.pendingUserId = () => 'user-1';
  index.pendingTaskReader = async () => ({ PK: 'task/#task-1', status: 'in progress', messageid_created: '  ' });
  await index.refreshPending();
  assert.equal(updates, 0);
  assert.equal(index.pendingView.rows[0].unverified, true);
});

test('pending clears the previous module before its read returns', async () => {
  const index = pendingHost();
  index.pendingView = { hasLog: true, count: 4, empty: false, rows: [{ kind: 'line', what: 'old' }], retryGroups: [], generating: false };
  let releaseOld: (value: null) => void = () => undefined;
  index.pendingLogReader = (_project: number, moduleName: string, layer: string) => new Promise(resolve => {
    if (moduleName === 'tarefas' && layer === 'l4') releaseOld = resolve;
    else resolve(null);
  });
  index.pendingTaskReader = async () => null;
  const flight = index.refreshPending();
  index.onContextChange(new CustomEvent('nr-context', { detail: { project: 102047, moduleName: 'outro', version: 'asis' } }));
  assert.equal(index.pendingView, null);
  assert.equal(index.moduleName, 'outro');
  releaseOld(null);
  await flight;
  assert.equal(index.pendingView, null);
});

test('pending shows the log file path when the file cannot be read and stays quiet without logs', async () => {
  const { displayPath } = await import('../../solution/fs.ts');
  const { moduleLogFile } = await import('../../solution/log/store.ts');
  const index = pendingHost();
  index.pendingLogReader = async () => { throw new Error('not a path: ignore this text'); };
  await index.refreshPending();
  assert.equal(index.pendingView.hasLog, true);
  const paths = index.pendingView.rows.map((row: { path: string }) => row.path);
  assert.deepEqual(paths, ['l4', 'l2', 'l1'].map(layer => displayPath(moduleLogFile(102047, 'tarefas', layer as 'l4'))));
  assert.equal(paths.some((path: string) => path.includes('ignore this text')), false);

  index.pendingLogReader = async () => null;
  await index.refreshPending();
  assert.equal(index.pendingView.hasLog, false);
  assert.equal(index.pendingView.count, 0);
  assert.deepEqual(index.pendingView.rows, []);
});

test('pending logs the module and the original error when the task cache, the task check, a log, or a retry fails', async () => {
  const index = pendingHost();
  const original = console.error;
  const diagnostics: unknown[][] = [];
  console.error = (...args) => { diagnostics.push(args); };
  const cacheError = new Error('cache down');
  const remoteError = new Error('status down');
  const logError = new Error('log down');
  const retryError = new Error('retry down');
  const secret = { messageid_created: 'thread/secret', command: '@@agentPlannerL4 tarefas', userId: 'user-1', room: 'room-secret' };
  try {
    let updates = 0;
    index.pendingTaskReader = async () => { throw cacheError; };
    index.pendingTaskUpdater = async () => { updates += 1; return { success: true, response: { task: { PK: 'task/#task-1', status: 'done' } } }; };
    await index.refreshPending();
    assert.equal(updates, 0);
    assert.equal(index.pendingView.rows[0].kind, 'running');
    assert.equal(index.pendingView.rows[0].unverified, true);

    index.pendingTaskReader = async () => ({ PK: 'task/#task-1', status: 'in progress', messageid_created: secret.messageid_created });
    index.pendingTaskUpdater = async () => { throw remoteError; };
    await index.refreshPending();
    assert.equal(index.pendingView.rows[0].unverified, true);

    index.pendingLogReader = async () => { throw logError; };
    index.pendingTaskReader = async () => { throw new Error('should not read a task when every log failed'); };
    await index.refreshPending();
    assert.equal(index.pendingView.hasLog, true);
    assert.equal(index.pendingView.rows.every((row: { kind: string }) => row.kind === 'readError'), true);

    index.pendingView = pendingRetryView();
    index.pendingLogReader = async () => null;
    let sends = 0;
    index.moduleThread = async () => ({ threadId: secret.room });
    index.pendingRetryRunner = async () => { sends += 1; throw retryError; };
    await index.sendPendingRetry(PENDING_RETRY);
    assert.equal(sends, 1);
    assert.equal(index.pendingRetryFailed, true);
    assert.equal(index.pendingRetryBusy, false);
  } finally {
    console.error = original;
  }

  const labels = diagnostics.map(entry => entry[0]);
  assert.deepEqual(labels, [
    '[newRelease] pending task cache could not be read',
    '[newRelease] pending task status could not be checked',
    '[newRelease] pending log could not be read',
    '[newRelease] pending log could not be read',
    '[newRelease] pending log could not be read',
    '[newRelease] pending retry failed',
  ]);
  const detail = (entry: unknown[]) => JSON.parse(String(entry[1])) as { moduleName: string; layer?: string; error: { name: string; message: string; stack: string } };
  const errorDetail = (error: Error) => ({ name: error.name, message: error.message, stack: error.stack });
  assert.equal(typeof diagnostics[0][1], 'string');
  assert.deepEqual(detail(diagnostics[0]), { moduleName: 'tarefas', error: errorDetail(cacheError) });
  assert.deepEqual(detail(diagnostics[1]), { moduleName: 'tarefas', error: errorDetail(remoteError) });
  assert.deepEqual(diagnostics.slice(2, 5).map(detail), ['l4', 'l2', 'l1'].map(layer => ({ moduleName: 'tarefas', layer, error: errorDetail(logError) })));
  assert.deepEqual(detail(diagnostics[5]), { moduleName: 'tarefas', error: errorDetail(retryError) });
  const recorded = JSON.stringify(diagnostics);
  assert.equal(recorded.includes(secret.messageid_created), false);
  assert.equal(recorded.includes(secret.command), false);
  assert.equal(recorded.includes(secret.userId), false);
  assert.equal(recorded.includes(secret.room), false);
  assert.equal(recorded.includes('task/#'), false);
});

const PENDING_RETRY = { command: '@@agentPlannerL4 tarefas', agent: 'agentPlannerL4', rowId: 'l4:line-1' };

function pendingRetryView(generating = false) {
  return {
    hasLog: true,
    count: 1,
    empty: false,
    generating,
    retryGroups: [{ command: PENDING_RETRY.command, rowIds: ['l4:line-1'] }],
    rows: [{
      kind: 'line', id: 'l4:line-1', layer: 'l4', type: 'error', action: 'retry',
      command: PENDING_RETRY.command, agent: 'agentPlannerL4', what: 'faltou', where: 'aqui', why: 'caiu',
    }],
  };
}

test('pending retry sends a valid command once, ignores a second click, and rereads the logs when the task ends', async () => {
  const index = pendingHost();
  index.pendingView = pendingRetryView();
  let release: (value: { task: { status: string; PK: string }; results: string[] }) => void = () => undefined;
  let sends = 0;
  index.moduleThread = async () => ({ threadId: 'room-1' });
  index.pendingRetryRunner = async (agent: string, payload: string, _progress: unknown, deps: { thread: () => Promise<{ threadId: string }>; project: number }) => {
    sends += 1;
    assert.equal(agent, 'agentPlannerL4');
    assert.equal(payload, 'tarefas');
    assert.equal(deps.project, 102047);
    assert.equal((await deps.thread()).threadId, 'room-1');
    return new Promise(resolve => { release = resolve; });
  };
  let reads = 0;
  index.pendingLogReader = async () => { reads += 1; return null; };
  const first = index.sendPendingRetry(PENDING_RETRY);
  const second = index.sendPendingRetry(PENDING_RETRY);
  assert.equal(index.pendingRetryBusy, true);
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(sends, 1);
  release({ task: { status: 'done', PK: 'task/#retry-1' }, results: [] });
  await first;
  await second;
  assert.equal(sends, 1);
  assert.equal(reads, 3);
  assert.equal(index.pendingRetryFailed, false);
  assert.equal(index.pendingRetryBusy, false);
});

test('pending retry does not send while generating, on a historical release, or with a command the chain rejects', async () => {
  const index = pendingHost();
  let sends = 0;
  index.moduleThread = async () => ({ threadId: 'room-1' });
  index.pendingRetryRunner = async () => { sends += 1; return { task: { status: 'done', PK: 'task/#x' }, results: [] }; };
  index.pendingView = pendingRetryView(true);
  await index.sendPendingRetry(PENDING_RETRY);
  index.pendingView = pendingRetryView(false);
  index.version = 'release:abc';
  await index.sendPendingRetry(PENDING_RETRY);
  index.version = 'asis';
  await index.sendPendingRetry({ command: '@@agentPlannerL4 outro', agent: 'agentPlannerL4', rowId: 'l4:line-1' });
  await index.sendPendingRetry({ command: '@@agentAddLanguage tarefas', agent: 'agentAddLanguage', rowId: 'l4:line-1' });
  index.implementationActive = true;
  await index.sendPendingRetry(PENDING_RETRY);
  index.implementationActive = false;
  index.requestBusy = true;
  await index.sendPendingRetry(PENDING_RETRY);
  assert.equal(sends, 0);
});

test('pending retry drops the send when the module changes while the room is resolving', async () => {
  const index = pendingHost();
  index.pendingView = pendingRetryView();
  const kept = index.pendingView;
  let sends = 0;
  index.moduleThread = async () => {
    index.moduleName = 'outro';
    index.pendingRetryToken += 1;
    index.pendingRetryBusy = false;
    index.pendingRetryFailed = false;
    return { threadId: 'room-old' };
  };
  index.pendingRetryRunner = async () => { sends += 1; return { task: { status: 'done', PK: 'task/#x' }, results: [] }; };
  await index.sendPendingRetry(PENDING_RETRY);
  assert.equal(sends, 0);
  assert.equal(index.pendingView, kept);
  assert.equal(index.moduleName, 'outro');
  assert.equal(index.pendingRetryFailed, false);
});

test('a retry group puts the button on the first valid row when the first row agent is outside the chain', async () => {
  const { NewReleasePending102035 } = await import('./pending/pending.ts');
  const pending = new NewReleasePending102035() as unknown as Record<string, any>;
  pending.moduleName = 'tarefas';
  pending.t = (key: string) => key;
  const command = '@@agentPlannerL4 tarefas';
  pending.view = {
    hasLog: true,
    count: 2,
    empty: false,
    generating: false,
    retryGroups: [{ command, rowIds: ['l4:bad', 'l2:good'] }],
    rows: [
      { kind: 'line', id: 'l4:bad', layer: 'l4', type: 'error', action: 'retry', command, agent: 'cli', what: 'ruim', where: 'a', why: 'b' },
      { kind: 'line', id: 'l2:good', layer: 'l2', type: 'error', action: 'retry', command, agent: 'agentPlannerL4', what: 'bom', where: 'c', why: 'd' },
    ],
  };
  const view = templateText(pending.render());
  assert.match(view, /data-id=l4:bad[\s\S]*data-action="sameButton"[\s\S]*data-id=l2:good[\s\S]*data-action="retry"[\s\S]*data-row-id=l2:good/);
  assert.equal((view.match(/data-action="retry"/g) || []).length, 1);
  assert.equal(view.includes('data-row-id=l4:bad'), false);
});

test('rows of one command: one button, the others say it covers them; a command refused in all is our defect', async () => {
  const { NewReleasePending102035 } = await import('./pending/pending.ts');
  const { presentPending } = await import('./pending/pendingModel.ts');
  const render = (lines: Array<{ id: string; agent: string; todo: 'again' | 'generator'; command?: string }>) => {
    const pending = new NewReleasePending102035() as unknown as Record<string, any>;
    pending.moduleName = 'tarefas';
    pending.t = (key: string) => key;
    pending.view = presentPending({ logs: {
      l4: { status: 'absent' }, l2: { status: 'absent' },
      l1: { status: 'ok', log: { schemaVersion: '2026-12-25-log-v1', moduleName: 'tarefas', layer: 'l1', running: [], lines: lines.map(line => (
        { ...line, type: 'error' as const, item: line.id, what: line.id, where: 'a', why: 'b', at: '2026-12-25T12:00:00.000Z' })) } },
    } });
    return templateText(pending.render());
  };
  const actions = (view: string) => [...view.matchAll(/data-action="?([A-Za-z]+)/g)].map(match => match[1]);
  const command = '@@agentMaterializeL1 tarefas';
  const three = (run: string) => ['a', 'b', 'c'].map(id => ({ id, agent: 'agentMaterializeL1', todo: 'again' as const, command: run }));
  assert.deepEqual(actions(render(three(command))), ['retry', 'sameButton', 'sameButton']);
  // Refused by the list in every row: still a defect of ours.
  assert.deepEqual(actions(render(three(`${command} --force`))), ['ourDefect', 'ourDefect', 'ourDefect']);
  assert.deepEqual(actions(render([{ id: 'a', agent: 'agentMaterializeL1', todo: 'generator' }, ...three(command)])),
    ['ourDefect', 'retry', 'sameButton', 'sameButton']);
});

test('the sentence of a covered row is in the three languages, with no "above"', async () => {
  const { createNewReleaseTranslator, loadNewReleaseMessages } = await import('../helpers/i18n.ts');
  const said: Record<string, string> = {};
  for (const language of ['en', 'pt', 'es'] as const) {
    said[language] = createNewReleaseTranslator(await loadNewReleaseMessages(102035, language))('pending.action.sameButton');
  }
  assert.deepEqual(said, {
    en: '"Try again" also redoes this part.',
    pt: 'O "Tentar de novo" também refaz esta parte.',
    es: '"Intentar de nuevo" también rehace esta parte.',
  });
});

test('pending header follows the model: unreadable, generating, zero, one, many, and absence in en, pt, and es', async () => {
  const { createNewReleaseTranslator, loadNewReleaseMessages } = await import('../helpers/i18n.ts');
  const { presentPending } = await import('./pending/pendingModel.ts');
  const index = pendingHost();
  let sends = 0;
  index.pendingRetryRunner = async () => { sends += 1; return { task: { status: 'done', PK: 'task/#x' }, results: [] }; };
  const absent = { status: 'absent' as const };
  const emptyLog = (layer: 'l4' | 'l2' | 'l1') => ({
    status: 'ok' as const,
    log: { schemaVersion: '2026-12-25-log-v1' as const, moduleName: 'estoque', layer, lines: [], running: [] },
  });
  const errorLine = (id: string) => ({
    id, type: 'error' as const, agent: 'agentPlannerL4', item: 'module', what: 'falta', where: 'a', why: 'b', todo: 'l4' as const, at: '2026-12-25T12:00:00.000Z',
  });
  const running = [{ agent: 'agentPlannerL4', command: '@@agentPlannerL4 estoque', taskId: 'task-1', startedAt: '2026-12-25T12:00:00.000Z' }];
  const views = {
    unreadable: presentPending({ logs: { l4: { status: 'unreadable', path: 'l4/estoque/log.json' }, l2: absent, l1: absent } }),
    generating: presentPending({ logs: { l4: { status: 'ok', log: { ...emptyLog('l4').log, running } }, l2: absent, l1: absent } }),
    generatingWithPending: presentPending({
      logs: { l4: { status: 'ok', log: { ...emptyLog('l4').log, running, lines: [errorLine('e1')] } }, l2: absent, l1: absent },
    }),
    zero: presentPending({ logs: { l4: emptyLog('l4'), l2: absent, l1: absent } }),
    one: presentPending({ logs: { l4: { status: 'ok', log: { ...emptyLog('l4').log, lines: [errorLine('e1')] } }, l2: absent, l1: absent } }),
    many: presentPending({ logs: { l4: { status: 'ok', log: { ...emptyLog('l4').log, lines: [errorLine('e1'), errorLine('e2')] } }, l2: absent, l1: absent } }),
    absent: presentPending({ logs: { l4: absent, l2: absent, l1: absent } }),
  };
  assert.equal(views.unreadable.header.kind, 'unreadable');
  assert.equal(views.generating.header.kind, 'generating');
  assert.equal(views.generating.count, 0);
  assert.equal(views.generatingWithPending.header.kind, 'generating');
  assert.equal(views.generatingWithPending.count > 0, true);
  assert.deepEqual(views.zero.header, { kind: 'zero' });
  assert.deepEqual(views.one.header, { kind: 'one' });
  assert.deepEqual(views.many.header, { kind: 'many', count: 2 });
  assert.deepEqual(views.absent.header, { kind: 'none' });
  const copy = {
    en: { unreadable: 'The log could not be read.', generating: 'Generating now', zero: 'Nothing pending', one: '1 pending item', many: '2 pending items' },
    pt: { unreadable: 'Não foi possível ler o log.', generating: 'Gerando agora', zero: 'Nenhuma pendência', one: '1 pendência', many: '2 pendências' },
    es: { unreadable: 'No se pudo leer el registro.', generating: 'Generando ahora', zero: 'Sin pendientes', one: '1 pendiente', many: '2 pendientes' },
  } as const;
  for (const language of ['en', 'pt', 'es'] as const) {
    index.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, language));
    for (const situation of ['unreadable', 'generating', 'generatingWithPending', 'zero', 'one', 'many'] as const) {
      index.pendingView = views[situation];
      const summary = templateText(index.render()).match(/nr-index__pending-summary" role="status">(.*?)<\/p>/)?.[1];
      const label = situation === 'generatingWithPending' ? 'generating' : situation;
      assert.equal(summary, copy[language][label], `${language} ${situation}`);
      assert.equal(summary?.includes('Pronto') || summary?.includes('Ready') || summary?.includes('Listo'), false);
    }
    index.pendingView = views.absent;
    assert.equal(templateText(index.render()).includes('nr-index__pending-summary'), false);
  }
  assert.equal(sends, 0);
});

