/// <mls fileReference="_102035_/l2/newRelease/widgets/improve/improve.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';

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
    property: () => () => undefined, state: () => () => undefined, query: () => () => undefined };
  return previousLoad.call(this, request, ...args);
};
let improveModule: Promise<typeof import('./improve.ts')> | undefined;
function loadImprove() {
  improveModule ??= import('./improve.ts').finally(() => { loader._load = previousLoad; });
  return improveModule;
}

function actionDisabled(value: any, found: Record<string, unknown> = {}): Record<string, unknown> {
  if (value?.strings) {
    value.strings.forEach((part: string, index: number) => {
      const match = /data-action="(select|dismiss|reopen|calculate)"[^]*\?disabled=$/.exec(part);
      if (match) found[match[1]] = value.values[index];
      actionDisabled(value.values[index], found);
    });
  } else if (Array.isArray(value)) value.forEach(item => actionDisabled(item, found));
  return found;
}

function templateText(value: any): string {
  if (value?.strings) return value.strings.reduce((text: string, part: string, index: number) => text + part + templateText(value.values[index]), '');
  return Array.isArray(value) ? value.map(templateText).join('') : typeof value === 'string' ? value : '';
}

const artifact = {
  suggestions: [{
    id: 'sug-pay',
    title: 'Keep the invoice rule',
    motivation: 'Payment path is missing',
    priority: 'must' as const,
    reportIds: ['rep-pay'],
    status: 'open',
  }],
  reports: [{
    id: 'rep-pay',
    classification: 'moduleGap' as const,
    title: 'Invoice rule is missing',
    source: [{ layer: 'l1', producer: 'plannerL1', authorId: 'planner-l1' }],
  }],
  history: [{ suggestionId: 'sug-pay', action: 'calculated', occurredAt: '2026-12-10T00:00:00Z' }],
};

async function panel(language: 'pt' | 'en') {
  const { NewReleaseImprove102035 } = await loadImprove();
  const { createNewReleaseTranslator, loadNewReleaseMessages } = await import('/_102035_/l2/newRelease/helpers/i18n.js');
  const view = new NewReleaseImprove102035();
  view.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, language));
  view.project = 1;
  view.moduleName = 'sampleModule';
  view.version = 'tobe';
  view.canEdit = true;
  view.artifact = artifact;
  return view;
}

test('empty, selected and dismissed states use localized labels and keep artifact prose', async () => {
  const pt = await panel('pt');
  pt.artifact = null;
  const empty = templateText(pt.render());
  assert.match(empty, /data-empty="true"/);
  assert.match(empty, /Nenhuma sugestão de melhoria para este módulo/);
  assert.doesNotMatch(empty, /improve\.empty/);

  pt.artifact = artifact;
  const open = templateText(pt.render());
  assert.match(open, /Keep the invoice rule/);
  assert.match(open, /Payment path is missing/);
  assert.match(open, /Imprescindível/);
  assert.match(open, /Calculada/);
  assert.match(open, /Selecionar/);
  assert.doesNotMatch(open, /improve\.priority\.must|calculable|>sug-pay</);
  assert.doesNotMatch(open, /data-field="calculable"/);

  pt.selectedIds = ['sug-pay'];
  const selected = templateText(pt.render());
  assert.match(selected, /data-state=selected/);
  assert.match(selected, /Selecionada/);

  const en = await panel('en');
  en.selectedIds = ['sug-pay'];
  const english = templateText(en.render());
  assert.match(english, /Required/);
  assert.match(english, /Calculated/);
  assert.match(english, /Selected/);
  assert.match(english, /Keep the invoice rule/);
  assert.doesNotMatch(english, /Imprescindível|Selecionada/);
});

test('an implemented suggestion shows the attended label, release and date, and no select action', async () => {
  const implemented = {
    ...artifact,
    suggestions: [{ ...artifact.suggestions[0], status: 'implemented' as const, basis: 'request' as const }],
    history: [
      ...artifact.history,
      { suggestionId: 'sug-pay', action: 'implemented', occurredAt: '2026-12-18T12:00:00Z', releaseRef: 'release:b2' },
    ],
  };
  const pt = await panel('pt');
  pt.artifact = implemented;
  const portuguese = templateText(pt.render());
  assert.match(portuguese, /data-field="attended"/);
  assert.match(portuguese, /Atendida/);
  assert.match(portuguese, /release:b2/);
  assert.match(portuguese, /2026-12-18T12:00:00Z/);
  assert.match(portuguese, /data-field="basis"/);
  assert.match(portuguese, /Pedido/);
  assert.match(portuguese, /Imprescindível/);
  assert.doesNotMatch(portuguese, /data-action="select"|Selecionar/);

  const en = await panel('en');
  en.artifact = implemented;
  const english = templateText(en.render());
  assert.match(english, /Addressed/);
  assert.match(english, /Request/);
  assert.match(english, /release:b2/);
  assert.match(english, /2026-12-18T12:00:00Z/);
  assert.doesNotMatch(english, /Atendida|Pedido|data-action="select"/);
});

test('a suggestion without basis shows the priority and no basis label', async () => {
  const view = await panel('pt');
  const markup = templateText(view.render());
  assert.match(markup, /Imprescindível/);
  assert.match(markup, /Selecionar/);
  assert.doesNotMatch(markup, /data-field="basis"|data-field="attended"|Pedido|Essencial|Ideia|Atendida/);
});

test('select emits the exact ids and does not change the row before the parent confirms', async () => {
  const { IMPROVE_INTENT_EVENT } = await loadImprove();
  const view = await panel('pt');
  const events: CustomEvent[] = [];
  view.addEventListener(IMPROVE_INTENT_EVENT, event => events.push(event as CustomEvent));
  (view as unknown as { onToggle(id: string): void }).onToggle('sug-pay');
  assert.equal(events.length, 1);
  assert.deepEqual(events[0].detail, { action: 'selected', suggestionIds: ['sug-pay'] });
  const pending = templateText(view.render());
  assert.match(pending, /data-state=open/);
  assert.match(pending, /Selecionar/);
  assert.doesNotMatch(pending, /data-state=selected/);
});

test('a suggestion without reports shows reason and change once and supports select, dismiss and reopen', async () => {
  const { IMPROVE_INTENT_EVENT } = await loadImprove();
  const view = await panel('en');
  view.artifact = { suggestions: [{ id: 'idea', title: 'Add a view', reportIds: [], motivation: 'People need it', proposedChange: 'Show a summary', priority: 'should' }] };
  const open = templateText(view.render());
  assert.match(open, /Reason: People need it/);
  assert.match(open, /Proposed change: Show a summary/);
  assert.equal((open.match(/People need it/g) || []).length, 1);
  assert.match(open, /data-action="select"/);
  assert.match(open, /data-action="dismiss"/);
  assert.doesNotMatch(open, /data-field="origin"|data-field="evidence"|data-field="history"|data-field="value"/);
  const events: CustomEvent[] = [];
  view.addEventListener(IMPROVE_INTENT_EVENT, event => events.push(event as CustomEvent));
  (view as unknown as { onToggle(id: string): void }).onToggle('idea');
  (view as unknown as { onDismiss(id: string): void }).onDismiss('idea');
  assert.deepEqual(events.map(event => event.detail), [
    { action: 'selected', suggestionIds: ['idea'] },
    { action: 'dismissed', suggestionIds: ['idea'] },
  ]);
  view.dismissedIds = ['idea'];
  assert.match(templateText(view.render()), /data-action="reopen"/);
  (view as unknown as { onReopen(id: string): void }).onReopen('idea');
  assert.deepEqual(events[2].detail, { action: 'reopened', suggestionIds: ['idea'] });
});

test('reported gaps retain actions, while unclassified reports, defects, wont and implemented rows have none', async () => {
  const view = await panel('pt');
  const gap = templateText(view.render());
  assert.match(gap, /data-action="select"/);
  assert.match(gap, /data-action="dismiss"/);
  for (const [priority, status, classification] of [
    ['should', 'open', 'unclassified'],
    ['should', 'open', 'generatorDefect'],
    ['wont', 'open', 'moduleGap'],
    ['should', 'implemented', 'moduleGap'],
  ] as const) {
    view.artifact = {
      reports: [{ id: 'rep', classification }],
      suggestions: [{ id: 's', reportIds: ['rep'], priority, status, motivation: 'Motivo concreto', proposedChange: 'Mudança concreta' }],
    };
    const markup = templateText(view.render());
    assert.match(markup, /Motivo concreto/);
    assert.match(markup, /Mudança concreta/);
    assert.doesNotMatch(markup, /data-action="select"|data-action="dismiss"/);
  }
});

test('a dismissed row offers Reopen and emits reopened for that id only', async () => {
  const view = await panel('pt');
  view.artifact = {
    ...artifact,
    suggestions: [{ ...artifact.suggestions[0], status: 'dismissed' }],
  };
  const before = templateText(view.render());
  assert.match(before, /data-state=dismissed/);
  assert.match(before, /Dispensada/);
  assert.match(before, /Reabrir/);
  assert.doesNotMatch(before, /data-action=select|data-action="dismiss"/);

  const { IMPROVE_INTENT_EVENT } = await loadImprove();
  const events: CustomEvent[] = [];
  view.addEventListener(IMPROVE_INTENT_EVENT, event => events.push(event as CustomEvent));
  (view as unknown as { onReopen(id: string): void }).onReopen('sug-pay');
  assert.deepEqual(events.map(event => event.detail), [{ action: 'reopened', suggestionIds: ['sug-pay'] }]);
  const pending = templateText(view.render());
  assert.match(pending, /data-state=dismissed/);
  assert.match(pending, /Reabrir/);
});

test('readonly blocks dismiss and reopen the same way as select; asis stays clickable without emitting', async () => {
  const { IMPROVE_INTENT_EVENT } = await loadImprove();
  const readonly = await panel('pt');
  readonly.canEdit = false;
  readonly.version = 'tobe';
  const openActions = actionDisabled(readonly.render());
  assert.equal(openActions.select, true);
  assert.equal(openActions.dismiss, true);
  assert.equal(openActions.reopen, undefined);

  readonly.artifact = {
    ...artifact,
    suggestions: [{ ...artifact.suggestions[0], status: 'dismissed' }],
  };
  const dismissedActions = actionDisabled(readonly.render());
  assert.equal(dismissedActions.reopen, true);
  assert.equal(dismissedActions.dismiss, undefined);

  const events: CustomEvent[] = [];
  readonly.addEventListener(IMPROVE_INTENT_EVENT, event => events.push(event as CustomEvent));
  (readonly as unknown as { onDismiss(id: string): void }).onDismiss('sug-pay');
  (readonly as unknown as { onReopen(id: string): void }).onReopen('sug-pay');
  assert.deepEqual(events, []);

  const asis = await panel('pt');
  asis.version = 'asis';
  const asisActions = actionDisabled(asis.render());
  assert.equal(asisActions.select, false);
  assert.equal(asisActions.dismiss, false);
  asis.writing = true;
  assert.equal(actionDisabled(asis.render()).dismiss, true);
  asis.writing = false;
  asis.addEventListener(IMPROVE_INTENT_EVENT, event => events.push(event as CustomEvent));
  (asis as unknown as { onDismiss(id: string): void }).onDismiss('sug-pay');
  assert.deepEqual(events, []);
});

test('a historical snapshot is read-only and translates origin and verdict without rewriting the result', async () => {
  const view = await panel('en');
  view.version = 'release:b1';
  view.frozenDecisions = [{
    suggestionId: 'sug-pay',
    origin: 'automatic',
    verdict: 'approved',
    result: 'gain recorded in English',
  }];
  const markup = templateText(view.render());
  assert.match(markup, /data-readonly=true/);
  assert.match(markup, /data-state=historical/);
  assert.match(markup, /Automatic/);
  assert.match(markup, /Approved/);
  assert.match(markup, /gain recorded in English/);
  assert.match(markup, /Keep the invoice rule/);
  assert.doesNotMatch(markup, /<button|data-action=/);
});

test('only an automatic selection names the automatic round and its date, without technical provenance', async () => {
  const view = await panel('en');
  for (const [origin, expected] of [
    ['automatic', /Selected in the automatic round on 2026-12-22T10:00:00Z/],
    ['human', /Selected/],
    [undefined, /Selected/],
  ] as const) {
    view.artifact = {
      ...artifact,
      reports: [{ ...artifact.reports[0], evidenceRefs: ['solution/private/evidence.json'] }],
      history: [{ suggestionId: 'sug-pay', action: 'selected', origin, occurredAt: '2026-12-22T10:00:00Z' }],
    };
    const markup = templateText(view.render());
    assert.match(markup, expected);
    if (origin !== 'automatic') assert.doesNotMatch(markup, /automatic round/);
    assert.doesNotMatch(markup, /plannerL1|planner-l1|solution\/private|data-field="origin"|data-field="evidence"/);
  }
  view.artifact = {
    ...artifact,
    history: [{ suggestionId: 'sug-pay', occurredAt: '2026-12-22T10:00:00Z' }],
  };
  assert.doesNotMatch(templateText(view.render()), /data-field="history"|<p[^>]*><\/p>/);
  view.artifact = {
    ...artifact,
    history: [{ suggestionId: 'sug-pay', action: 'selected', origin: 'automatic', occurredAt: '2026-12-22T10:00:00Z' }],
  };
  assert.match(templateText(view.render()), /data-field="history">Selected in the automatic round on 2026-12-22T10:00:00Z/);
  view.artifact = { suggestions: [{ id: 'idea', title: 'Idea', reportIds: [], priority: 'must' }] };
  const withoutReport = templateText(view.render());
  assert.doesNotMatch(withoutReport, /data-field="origin"|data-field="evidence"|data-field="history"|<p[^>]*><\/p>/);
});

test('active implementation explains why decision controls are disabled', async () => {
  const view = await panel('en');
  view.implementationActive = true;
  view.canCalculate = true;
  view.selectedIds = ['sug-pay'];
  const markup = templateText(view.render());
  assert.match(markup, /Decisions are paused while this change is being applied/);
  assert.deepEqual(actionDisabled(view.render()), { select: true, dismiss: true, calculate: true });
});

test('calculate is localized, emits exact selected ids from asis, and stays silent when blocked or historical', async () => {
  const { IMPROVE_CALCULATE_EVENT } = await loadImprove();
  const pt = await panel('pt');
  pt.version = 'asis';
  pt.canCalculate = true;
  pt.selectedIds = ['sug-pay'];
  const portuguese = templateText(pt.render());
  assert.match(portuguese, /data-action="calculate"/);
  assert.match(portuguese, /Calcular melhorias/);
  assert.equal(actionDisabled(pt.render()).calculate, false);

  const events: CustomEvent[] = [];
  pt.addEventListener(IMPROVE_CALCULATE_EVENT, event => events.push(event as CustomEvent));
  (pt as unknown as { onCalculate(): void }).onCalculate();
  assert.equal(events.length, 1);
  assert.equal(events[0].bubbles, true);
  assert.equal(events[0].composed, true);
  assert.deepEqual(events[0].detail, {
    project: 1,
    moduleName: 'sampleModule',
    version: 'asis',
    selectedIds: ['sug-pay'],
  });
  assert.match(templateText(pt.render()), /Selecionar|Selecionada/);

  const en = await panel('en');
  en.canCalculate = true;
  en.calculating = true;
  en.selectedIds = ['sug-pay'];
  const english = templateText(en.render());
  assert.match(english, /Calculating improvements/);
  assert.equal(actionDisabled(en.render()).calculate, true);
  en.addEventListener(IMPROVE_CALCULATE_EVENT, event => events.push(event as CustomEvent));
  (en as unknown as { onCalculate(): void }).onCalculate();

  const blocked = await panel('pt');
  blocked.version = 'tobe';
  blocked.selectedIds = ['sug-pay'];
  blocked.addEventListener(IMPROVE_CALCULATE_EVENT, event => events.push(event as CustomEvent));
  const emit = () => (blocked as unknown as { onCalculate(): void }).onCalculate();
  emit();
  blocked.canCalculate = true;
  blocked.canEdit = false;
  emit();
  blocked.canEdit = true;
  blocked.writing = true;
  emit();
  blocked.writing = false;
  blocked.implementationActive = true;
  emit();
  blocked.implementationActive = false;
  blocked.calculating = true;
  assert.match(templateText(blocked.render()), /Calculando melhorias/);
  emit();
  blocked.calculating = false;
  blocked.selectedIds = [];
  assert.equal(actionDisabled(blocked.render()).calculate, true);
  emit();
  assert.equal(events.length, 1);

  const historical = await panel('pt');
  historical.version = 'release:b1';
  historical.canCalculate = true;
  historical.selectedIds = ['sug-pay'];
  historical.frozenDecisions = [];
  const frozen = templateText(historical.render());
  assert.doesNotMatch(frozen, /data-action="calculate"|Calcular melhorias/);
  historical.addEventListener(IMPROVE_CALCULATE_EVENT, event => events.push(event as CustomEvent));
  (historical as unknown as { onCalculate(): void }).onCalculate();
  assert.equal(events.length, 1);
});
