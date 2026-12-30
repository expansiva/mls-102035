/// <mls fileReference="_102035_/l2/newRelease/qaPreviewModel.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import type { L4ImplementationRecord } from '../solution/candidate/moduleImplementation.js';
import {
  QA_IMPLEMENTATION_FIXTURES,
  QA_CHANGE_EFFORT_FIXTURES,
  QA_EFFORT_CASES,
  qaFrameLabels,
  isQaChangeEffortFixture,
  buildNewReleaseQaChangeEffort,
  buildNewReleaseQaEffortCase,
  buildNewReleaseQaAppliedRecord,
  type QaEffortCaseData,
  type QaEffortCase,
  isQaImplementationFixture,
  buildNewReleaseQaFixture,
  buildNewReleaseQaMenuFixture,
  canAnnounceQaReady,
  isQaProtectedRequest,
  newReleaseQaScenarios,
  parseNewReleaseQaParams,
  qaScenarioRequiresReview,
} from './qaPreviewModel.js';
import { validateChangeEffort } from '../solution/gates/changeEffort/gate.js';
import { implementationCommands } from '../solution/candidate/moduleImplementation.js';
import { buildReviewView, implementationProgress, parseReviewMenu } from './widgets/review/reviewModel.js';
import { buildChangeEffortView } from './widgets/review/changeEffortModel.js';

test('QA query validates and normalizes the complete public context', () => {
  const parsed = parseNewReleaseQaParams('?project=102047&module=agendaClinica&tab=review&version=release:r-1&lang=en-US&theme=dark&fixture=ready&toolbar=hidden');
  assert.equal(parsed.ok, true);
  if (parsed.ok) assert.deepEqual(parsed.value, {
    project: 102047, moduleName: 'agendaClinica', tab: 'review', version: 'release:r-1', language: 'en-US',
    theme: 'dark', fixture: 'ready', toolbar: 'hidden', runAll: false,
  });
  const defaults = parseNewReleaseQaParams('');
  assert.equal(defaults.ok && defaults.value.moduleName, 'agendaClinica');
});

test('every invalid explicit QA parameter is rejected without fallback', () => {
  for (const query of [
    'project=no', 'module=../agenda', 'tab=no', 'version=release:', 'lang=fr', 'theme=blue',
    'fixture=unknown', 'toolbar=no', 'run=one',
  ]) {
    assert.equal(parseNewReleaseQaParams(query).ok, false, query);
  }
});

test('controlled effort URL is isolated and never changes the legacy matrix', () => {
  for (const caseId of QA_EFFORT_CASES) {
    const parsed = parseNewReleaseQaParams(`project=102035&module=controleEstoque&tab=review&fixture=effort-simple&effortCase=${caseId}`);
    assert.equal(parsed.ok, true, caseId);
    if (parsed.ok) assert.equal(parsed.value.effortCase, caseId);
  }
  assert.equal(parseNewReleaseQaParams('project=102035&module=controleEstoque&tab=review&fixture=implementation-success&effortCase=all').ok, true);
  for (const query of [
    'project=102047&module=controleEstoque&tab=review&fixture=effort-simple&effortCase=all',
    'project=102035&module=controleEstoque&tab=review&fixture=effort-simple&effortCase=unknown',
    'project=102035&module=controleEstoque&tab=general&fixture=effort-simple&effortCase=all',
    'project=102035&module=controleEstoque&tab=review&fixture=ready&effortCase=all',
    'project=102035&module=controleEstoque&tab=review&fixture=effort-simple&version=asis&effortCase=all',
    'project=102035&module=controleEstoque&tab=review&fixture=effort-simple&effortCase=all&run=all',
  ]) assert.equal(parseNewReleaseQaParams(query).ok, false, query);
  const legacy = parseNewReleaseQaParams('project=102035&module=controleEstoque&tab=review&fixture=effort-simple');
  assert.equal(legacy.ok && legacy.value.effortCase, undefined);
  assert.equal(newReleaseQaScenarios().length, 252);
});

test('QA frame text follows the selected language', () => {
  assert.equal(qaFrameLabels('pt-BR').hide, 'Ocultar');
  assert.match(qaFrameLabels('pt-BR').readonly, /somente para consulta/);
  assert.doesNotMatch(qaFrameLabels('pt-BR').readonly, /Read-only|disabled/);
  assert.equal(qaFrameLabels('en-US').hide, 'Hide');
  assert.match(qaFrameLabels('en-US').readonly, /Read-only QA preview/);
});

test('fixtures map to deterministic states without mutation capabilities', () => {
  assert.equal(buildNewReleaseQaFixture('empty', 'agendaClinica').module, null);
  assert.equal(buildNewReleaseQaFixture('error', 'agendaClinica').errors.length, 1);
  assert.equal(buildNewReleaseQaFixture('pending', 'agendaClinica').resultCurrent, false);
  assert.equal(buildNewReleaseQaFixture('ready', 'agendaClinica').resultCurrent, true);
  assert.equal(isQaProtectedRequest('/msg'), true);
  assert.equal(isQaProtectedRequest('/exec/candidate'), true);
  assert.equal(isQaProtectedRequest('/exec/agent'), true);
  assert.equal(isQaProtectedRequest('/agents/agentReviewSolution'), true);
  assert.equal(isQaProtectedRequest('/_102035_/l2/newRelease/i18n/en-US.json'), false);
});

test('automatic matrix is non-empty and covers all required dimensions', () => {
  const scenarios = newReleaseQaScenarios();
  assert.equal(scenarios.length, 252);
  assert.deepEqual(new Set(scenarios.map(item => item.width)), new Set([390, 800, 1280]));
  assert.deepEqual(new Set(scenarios.map(item => item.tab)), new Set(['general', 'review']));
  assert.deepEqual(new Set(scenarios.map(item => item.language)), new Set(['pt-BR', 'en-US']));
  assert.deepEqual(new Set(scenarios.map(item => item.theme)), new Set(['light', 'dark']));
});

test('mr_27: effort fixtures cover every review presentation and preserve the verified golden input', () => {
  const golden = JSON.parse(readFileSync(new URL('./widgets/fixtures/changeEffort-agendaClinica-regra-anotacao.json', import.meta.url), 'utf8'));
  const before = structuredClone(golden);
  for (const fixture of QA_CHANGE_EFFORT_FIXTURES) {
    assert.equal(isQaChangeEffortFixture(fixture), true);
    assert.equal(parseNewReleaseQaParams(`fixture=${fixture}&tab=review`).ok, true);
    const scenarios = newReleaseQaScenarios().filter(item => item.fixture === fixture);
    assert.equal(scenarios.length, 12);
    assert.equal(new Set(scenarios.map(item => `${item.width}/${item.language}/${item.theme}`)).size, 12);
    assert.ok(scenarios.every(item => qaScenarioRequiresReview(item)));
    assert.equal(buildNewReleaseQaFixture(fixture, 'agendaClinica').resultCurrent, true);
    const content = buildNewReleaseQaChangeEffort(fixture, golden);
    if (fixture === 'effort-invalid') {
      assert.throws(() => JSON.parse(content));
      assert.equal(buildChangeEffortView({ status: 'invalid', path: 'qa' }).kind, 'invalid');
      continue;
    }
    const view = buildChangeEffortView({ status: 'ok', path: 'qa', value: JSON.parse(content) });
    assert.equal(view.kind, 'ready');
    assert.equal(view.status, fixture === 'effort-simple' ? 'simple' : 'blocked');
    assert.equal(view.items.length, 1);
    assert.equal(view.items[0].answers.length, 2);
    assert.equal(view.items[0].answers[0].materialize[0].id, 'agenda_diaria');
    if (fixture === 'effort-simple') assert.deepEqual(JSON.parse(content), golden);
    else {
      assert.match(view.items[0].answers[1].abend!.reason, /102021/);
      assert.equal(view.merged!.abend.length, 1);
    }
  }
  assert.deepEqual(golden, before);
  assert.equal(isQaChangeEffortFixture('ready'), false);
  assert.throws(() => buildNewReleaseQaChangeEffort('effort-simple', {}), /qa.changeEffortFixtureInvalid/);
});

test('controlled effort cases preserve the source lists and produce valid review data', () => {
  const golden = JSON.parse(readFileSync(new URL('./widgets/fixtures/changeEffort-agendaClinica-regra-anotacao.json', import.meta.url), 'utf8'));
  const cases = JSON.parse(readFileSync(new URL('./fixtures/qaEffortLists.json', import.meta.url), 'utf8')) as Record<QaEffortCase, QaEffortCaseData>;
  const beforeGolden = structuredClone(golden);
  const beforeCases = structuredClone(cases);
  const expected: Record<QaEffortCase, [number, number]> = {
    all: [3, 1], one: [1, 1], excluded: [1, 0], created: [6, 1], removed: [5, 1], 'no-server': [1, 0],
  };
  for (const caseId of QA_EFFORT_CASES) {
    const built = buildNewReleaseQaEffortCase(caseId, golden, cases);
    const menu = parseReviewMenu(built.menu);
    assert.equal(menu.ok, true, `${caseId}: menu`);
    if (menu.ok) {
      const titles = [...menu.menu.tree, ...menu.menu.removed].map(page => [page.id, page.label]);
      assert.deepEqual(Object.fromEntries(titles), built.pageTitles);
    }
    const raw = JSON.parse(built.changeEffort);
    const checked = validateChangeEffort(raw);
    assert.equal(checked.ok, true, caseId);
    if (!checked.ok) continue;
    assert.equal(checked.file.module, cases[caseId].moduleName);
    assert.deepEqual(checked.file.lists?.l2.items, cases[caseId].lists.l2.items);
    assert.deepEqual(checked.file.lists?.l1.items, cases[caseId].lists.l1.items);
    assert.deepEqual([checked.file.lists?.l2.items.length, checked.file.lists?.l1.items.length], expected[caseId]);
    assert.equal(cases[caseId].estimateSource, 'synthetic');
    const view = buildChangeEffortView({ status: 'ok', path: 'qa', value: raw }, built.pageTitles);
    assert.equal(view.kind, 'ready');
    if (view.kind !== 'ready' || !view.lists) continue;
    for (const row of view.lists.l2.items) {
      assert.ok(row.reasons.length > 0, `${caseId}: ${row.item} lost its reason`);
      if (row.item.startsWith('page:')) assert.notEqual(row.name, row.item.slice('page:'.length));
    }
    for (const row of view.lists.l1.items) assert.ok(row.reasons.length > 0, `${caseId}: ${row.item} lost its reason`);
  }
  assert.equal(cases.created.lists.l2.items.some(row => row.item === 'page:closedContracts' && row.do === 'create'), true);
  assert.equal(cases.removed.lists.l2.items.some(row => row.item === 'page:contractOverview' && row.do === 'remove'), true);
  assert.deepEqual(cases['no-server'].lists.l1.items, []);
  assert.deepEqual(golden, beforeGolden);
  assert.deepEqual(cases, beforeCases);
});

test('controlled applied record follows accepted L2/L1 command order without task execution', () => {
  const golden = JSON.parse(readFileSync(new URL('./widgets/fixtures/changeEffort-agendaClinica-regra-anotacao.json', import.meta.url), 'utf8'));
  const cases = JSON.parse(readFileSync(new URL('./fixtures/qaEffortLists.json', import.meta.url), 'utf8')) as Record<QaEffortCase, QaEffortCaseData>;
  const template = (JSON.parse(readFileSync(new URL('./fixtures/implementation.json', import.meta.url), 'utf8')) as
    Record<string, { record: L4ImplementationRecord }>)['implementation-success'].record;
  const before = structuredClone(template);
  const expected: Partial<Record<QaEffortCase, string[]>> = {
    all: [
      '@@agentDefsL2 controleEstoque', '@@agentDefsL1 controleEstoque /rebuild',
      '@@agentMaterializeL1 {"scope":"controleEstoque"}', '@@agentMaterializeL2 controleEstoque',
    ],
    one: [
      '@@agentDefsL2 controleEstoque', '@@agentDefsL1 controleEstoque /listed',
      '@@agentMaterializeL1 {"scope":"controleEstoque"}', '@@agentMaterializeL2 controleEstoque',
    ],
    'no-server': ['@@agentDefsL2 controleEstoque', '@@agentMaterializeL2 controleEstoque'],
  };
  for (const caseId of ['all', 'one', 'no-server'] as const) {
    const built = buildNewReleaseQaEffortCase(caseId, golden, cases);
    const record = buildNewReleaseQaAppliedRecord(template, built.changeEffort, 102035, built.moduleName);
    assert.equal(record.commandList, 2);
    assert.deepEqual(record.phases.map(phase => phase.command), expected[caseId]);
    assert.deepEqual(implementationCommands(record, 102035, built.moduleName).map(ref => ref.command), expected[caseId]);
    assert.deepEqual(record.phases.map(phase => phase.name), expected[caseId]!.map((_, index) => `runAgents:${index}`));
    assert.equal(record.phases.every(phase => phase.status === 'done' && !phase.taskId), true);
    assert.equal(implementationProgress(record, record.changeId, 102035, built.moduleName).every(phase => phase.status === 'concluido'), true);
  }
  assert.deepEqual(template, before);
});

test('ready fixture authorities produce two genuinely distinct review trees', () => {
  const menu = buildNewReleaseQaMenuFixture('agendaClinica');
  const initial = buildReviewView({
    pendingCount: 0, readStatus: 'ready', raw: menu, selectedActor: '', selectedId: '', selectedScope: 'future',
  });
  const professional = buildReviewView({
    pendingCount: 0, readStatus: 'ready', raw: menu, selectedActor: 'actor:professional', selectedId: '', selectedScope: 'future',
  });
  const scheduler = buildReviewView({
    pendingCount: 0, readStatus: 'ready', raw: menu, selectedActor: 'actor:scheduler', selectedId: '', selectedScope: 'future',
  });
  assert.deepEqual(professional.actors.map(actor => actor.key), ['actor:professional', 'actor:scheduler']);
  assert.equal(initial.selectedActor, 'actor:professional');
  assert.equal(initial.tree[0].children.length > 0, true);
  assert.deepEqual(professional.tree.map(node => node.id), ['qa-hub']);
  assert.deepEqual(professional.tree[0].children.map(node => node.id), ['qa-list']);
  assert.deepEqual(scheduler.tree.map(node => node.id), ['qa-home']);
  const count = (nodes: typeof professional.tree): number => nodes.reduce((total, node) => total + 1 + count(node.children), 0);
  assert.equal(count(professional.tree) > count(scheduler.tree), true);
});

test('review DOM is required only for fixture states that mount the review widget', () => {
  assert.equal(qaScenarioRequiresReview({ tab: 'review', fixture: 'empty' }), false);
  assert.equal(qaScenarioRequiresReview({ tab: 'review', fixture: 'loading' }), false);
  assert.equal(qaScenarioRequiresReview({ tab: 'review', fixture: 'error' }), true);
  assert.equal(qaScenarioRequiresReview({ tab: 'review', fixture: 'pending' }), true);
  assert.equal(qaScenarioRequiresReview({ tab: 'review', fixture: 'ready' }), true);
  assert.equal(qaScenarioRequiresReview({ tab: 'general', fixture: 'ready' }), false);
});

test('ready is emitted only after component, translation, theme and data resolve', () => {
  assert.equal(canAnnounceQaReady({ component: true, translation: true, theme: true, data: false }), false);
  assert.equal(canAnnounceQaReady({ component: true, translation: true, theme: true, data: true }), true);
});

test('mr_12: all eight implementation states are included in every review presentation', () => {
  for (const fixture of QA_IMPLEMENTATION_FIXTURES) {
    assert.equal(isQaImplementationFixture(fixture), true);
    assert.equal(parseNewReleaseQaParams(`fixture=${fixture}&tab=review`).ok, true);
    const scenarios = newReleaseQaScenarios().filter(item => item.fixture === fixture);
    assert.equal(scenarios.length, 12);
    assert.ok(scenarios.every(item => qaScenarioRequiresReview(item)));
    assert.equal(buildNewReleaseQaFixture(fixture, 'qa').resultCurrent, true);
  }
  assert.equal(isQaImplementationFixture('ready'), false);
});

test('mr_12: rehearsal JSON renders the accepted phase, retry limit and stale response', () => {
  const snapshots = JSON.parse(readFileSync(new URL('./fixtures/implementation.json', import.meta.url), 'utf8')) as Record<string,
    { record: L4ImplementationRecord; changeEffort: string }>;
  const view = (name: string) => implementationProgress(snapshots[`implementation-${name}`].record, 'qa-implementation-change');
  for (const fixture of QA_IMPLEMENTATION_FIXTURES) {
    const snapshot = snapshots[fixture];
    const effort = buildChangeEffortView({ status: 'ok', path: 'qa', value: JSON.parse(snapshot.changeEffort) });
    assert.equal(effort.kind, 'ready', fixture);
    assert.equal(effort.status, 'simple', fixture);
    assert.deepEqual(effort.merged, snapshot.record.merged, fixture);
  }
  assert.deepEqual(view('waiting').map(phase => phase.status), ['aguardando']);
  assert.deepEqual(view('running').map(phase => phase.status), ['executando']);
  assert.equal(view('retry')[0].podeTentarDeNovo, true);
  assert.equal(view('failed')[0].podeTentarDeNovo, false);
  assert.equal(view('failed')[0].attempt, 2);
  assert.equal(view('failed')[0].previousAttempts?.length, 1);
  assert.deepEqual(view('success').map(phase => phase.status), ['concluido']);
  assert.deepEqual(view('success')[0].changedDefs, []);
  assert.deepEqual(view('stale').map(phase => phase.status), []);
  assert.deepEqual(view('materialize').map(phase => phase.status), Array(4).fill('aguardando'));
  assert.deepEqual(view('materialize-agent').map(phase => phase.status), Array(5).fill('aguardando'));
  const golden = JSON.parse(readFileSync(new URL('../solution/fixtures/changeEffort/agendaClinica-regra-anotacao/changeEffort.json', import.meta.url), 'utf8'));
  assert.deepEqual(snapshots['implementation-materialize'].record.merged.materialize, golden.merged.materialize);
  assert.deepEqual(snapshots['implementation-materialize-agent'].record.merged.materialize, golden.merged.materialize);
});
