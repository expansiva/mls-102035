/// <mls fileReference="_102035_/l2/solution/plan/registerPlan.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { planSettingsActor, planSettingsPages } from '/_102035_/l2/solution/plan/actors.js';
import { checkFrontendPlan, planWorkJourneyIssues, type L4PlanSources } from '/_102035_/l2/solution/plan/check.js';
import { closePlan, type PlanFilesBefore } from '/_102035_/l2/solution/plan/marks.js';
import { planRegisters } from '/_102035_/l2/solution/plan/registers.js';
import type {
  PlanAction,
  PlanAnswer,
  PlanConversationEnd,
  PlanPageDraft,
  PlanPageRegister,
  PlanRegister,
  PlanTobeFile,
} from '/_102035_/l2/solution/plan/types.js';
import type { Ns5JourneyArtifact, Ns5OntologyEntityV3 } from '/_102035_/l2/solution/types.js';

const table = (entityId: string): Ns5OntologyEntityV3 => ({
  schemaVersion: '2026-09-17-ns5-ontology-v3.1', entityId, kind: 'entity', title: entityId, displayField: 'name', relationships: {},
  storage: { target: 'moduleDatabase', table: `shop_${entityId.toLowerCase()}` },
  record: { fields: {
    id: { type: 'uuid', filledBy: 'platform' }, version: { type: 'integer', filledBy: 'platform' }, name: { type: 'string', required: true },
  } },
  capabilities: { create: 'Makes one.', 'read.byId': 'Reads one.' },
}) as unknown as Ns5OntologyEntityV3;

const journey = (journeyId: string, actorRef: string, steps: [string, string, string][], group?: 'settings'): Ns5JourneyArtifact => ({
  journeyId, ...(group ? { group } : {}),
  business: { actorRef, steps: steps.map(([stepId, kind, entity]) => ({ stepId, kind, entity })) },
}) as unknown as Ns5JourneyArtifact;

const WORK = journey('selling', 'clerk', [['sell', 'act', 'Sale']]);
const KEEP = journey('keeping', 'clerk', [['keepPlan', 'crud', 'Plan'], ['keepTool', 'crud', 'Tool']], 'settings');

function sources(journeys: Ns5JourneyArtifact[] = [WORK, KEEP]): L4PlanSources {
  return {
    access: {
      moduleName: 'shop', actors: [{ actorId: 'clerk' }, { actorId: 'boss' }],
      grants: ['clerk', 'boss'].map(actorRef => ({ grantId: actorRef, actorRef, entityRefs: ['Plan', 'Tool', 'Sale'], dataScope: { mode: 'organization' }, disclosure: { mode: 'fullRecord' } })),
    },
    rules: { rules: [] }, journeys, entities: [table('Plan'), table('Tool'), table('Sale')],
    workflows: { processes: [] }, integration: { inbound: [], outbound: [], plugins: [] },
  } as unknown as L4PlanSources;
}

const section = (entity: string, title = entity): PlanPageRegister => ({ entity, title, singular: entity, explain: 'Keeps.', confirm: 'Sure?' });

const settings = (registers: PlanPageRegister[], pageId = 'settings', actor = 'clerk'): PlanPageDraft => ({
  pageId, label: 'Settings', icon: 'settings', actors: [actor], explain: { short: 'Keep.', more: 'Keep.' }, shows: [], does: [], registers,
});

const act: PlanAction = { actionId: 'sell', kind: 'do', steps: ['selling.sell'], from: ['Sale.create'], informs: [] };
const desk = (does: PlanAction[] = [act]): PlanPageDraft => ({
  pageId: 'desk', label: 'Desk', icon: 'book', actors: ['clerk'], explain: { short: 'Sell.', more: 'Sell.' }, shows: [], does,
});

const found = (...pages: PlanPageDraft[]): string[] => checkFrontendPlan({ pages, withoutScreen: [] }, sources())
  .map(item => `${item.code} ${item.where}`);

void test('a page with registers and no action passes: actors, settings and places come from the registers', () => {
  assert.deepEqual(found(desk(), settings([section('Plan'), section('Tool')])), []);
});

void test('every register is in one page, once, and there is no other', () => {
  // What the missing register would do has no place either.
  assert.deepEqual(found(desk(), settings([section('Plan')])), ['L4PLAN_NO_PLACE Tool.create', 'L4PLAN_SETTINGS_PAGE pages']);
  assert.deepEqual(found(desk(), settings([section('Plan'), section('Tool'), section('Plan')])), ['L4PLAN_SETTINGS_PAGE pages']);
  assert.deepEqual(found(desk(), settings([section('Plan'), section('Tool'), section('Sale')])),
    ['L4PLAN_SETTINGS_PAGE pages[settings].registers']);
  assert.ok(found({ ...desk(), registers: [section('Plan')] }, settings([section('Tool')]))
    .includes('L4PLAN_SETTINGS_PAGE pages[desk].registers'));
  assert.ok(found(desk(), { ...settings([section('Plan'), section('Tool')]), actors: ['boss'] })
    .includes('L4PLAN_PAGE_ACTORS pages[settings].actors'));
});

void test('a journey of the work with no page goes back', () => {
  assert.ok(found(settings([section('Plan'), section('Tool')])).includes('L4PLAN_WORK_JOURNEY journeys.selling'));
});

void test('a ready screen is known by its registers, so it keeps its name when a second actor comes', () => {
  const two = [KEEP, journey('bossKeeps', 'boss', [['keepSale', 'crud', 'Sale']], 'settings')];
  const actors = [{ actorId: 'boss' }, { actorId: 'clerk' }];
  const rows = planSettingsPages(two, actors, [settings([section('Plan')])]);
  assert.deepEqual(rows.map(row => [row.actorRef, row.pageId, row.tables]),
    [['boss', 'settingsBoss', ['Sale']], ['clerk', 'settings', ['Plan', 'Tool']]]);
  // Its register left the journeys: the only actor of the screen still tells whose it is.
  assert.equal(planSettingsActor(settings([section('Gone')]), two), 'clerk');
  assert.equal(planSettingsActor(desk(), two), undefined);
});

const built = (journeys?: Ns5JourneyArtifact[], ready: PlanPageDraft[] = []): PlanRegister[] =>
  planRegisters({ moduleName: 'shop', sources: sources(journeys), ready }).registers;

const can: PlanAnswer = {
  answerId: 'web.desk.sell', kind: 'do', answer: 'can', basis: [], does: '', refuses: [], reads: [], writes: ['Sale'],
};

function ending(pages: PlanPageDraft[], more: Partial<PlanConversationEnd> = {}): PlanConversationEnd {
  const registers = built(undefined, pages);
  return {
    moduleName: 'shop', screens: { frontend: 'web', pages, withoutScreen: [] }, notes: [], answers: [can], tables: [], unanswered: [],
    built: registers, registers: registers.map(row => ({ entity: row.entity, rules: [] })), ...more,
  };
}

const NOTHING: PlanFilesBefore = { frontend: null, backend: null, tobeFrontend: null, tobeBackend: null };
const PAGES = [desk(), settings([section('Plan'), section('Tool')])];
const tasks = (file: PlanTobeFile): string[] => file.tasks.map(task => `${task.do} ${task.item}`);

/** The plan of `PAGES`, done: no task open. */
function ready(end: PlanConversationEnd = ending(PAGES)): PlanFilesBefore {
  const { files } = closePlan(end, NOTHING, [WORK, KEEP]);
  return { ...files, tobeFrontend: { ...files.tobeFrontend, tasks: [] }, tobeBackend: { ...files.tobeBackend, tasks: [] } };
}

function after(end: PlanConversationEnd, before = ready(), journeys = [WORK, KEEP]) {
  const { files } = closePlan(end, before, journeys);
  return { screens: tasks(files.tobeFrontend), server: tasks(files.tobeBackend), files };
}

void test('a new register is a task of each side, and the rules of the backend side are written', () => {
  const rule = { ruleId: 'oneName', on: ['create' as const], when: 'Always.', says: 'One name.' };
  const rows = built(undefined, PAGES);
  const end = ending(PAGES, { registers: [{ entity: 'Plan', rules: [rule] }, { entity: 'Tool', rules: [] }], built: rows });
  const { files } = closePlan(end, NOTHING, [WORK, KEEP]);
  assert.deepEqual(files.backend.registers?.map(row => [row.entity, row.rules.length]), [['Plan', 1], ['Tool', 0]]);
  assert.deepEqual(tasks(files.tobeBackend).filter(item => item.includes('register:')), ['create register:Plan', 'create register:Tool']);
  assert.deepEqual(tasks(files.tobeFrontend).filter(item => item.includes('register:')), ['create register:Plan', 'create register:Tool']);
});

void test('tasks: data of a register changed', () => {
  const end = ending(PAGES);
  end.built = end.built!.map(row => row.entity === 'Plan' ? { ...row, filters: ['name'] } : row);
  assert.deepEqual([after(end).screens, after(end).server], [['change register:Plan'], ['change register:Plan']]);
});

void test('tasks: a register that entered a page', () => {
  const before = ready(ending([desk(), settings([section('Plan')])], { built: built(undefined, PAGES).slice(0, 1) }));
  const out = after(ending(PAGES), before);
  assert.deepEqual(out.screens, ['change page:settings', 'create register:Tool']);
  assert.deepEqual(out.server, ['create register:Tool']);
});

void test('tasks: a register that left, and the last one with its page', () => {
  const one = after(ending([desk(), settings([section('Plan')])], { built: built(undefined, PAGES).slice(0, 1) }));
  assert.deepEqual(one.screens, ['change page:settings', 'remove register:Tool']);
  assert.deepEqual(one.server, ['remove register:Tool']);
  const none = after(ending([desk()], { built: [], registers: [] }));
  assert.deepEqual(none.screens, ['remove page:settings', 'remove register:Plan', 'remove register:Tool']);
  assert.equal(none.files.backend.registers, undefined);
});

void test('tasks: only the texts or the order of the page', () => {
  const out = after(ending([desk(), settings([section('Tool'), section('Plan', 'Plans')])]));
  assert.deepEqual([out.screens, out.server], [['change page:settings'], []]);
});

void test('tasks: a register that changed actor, and so page', () => {
  const moved = [WORK, journey('keeping', 'clerk', [['keepPlan', 'crud', 'Plan']], 'settings'),
    journey('bossKeeps', 'boss', [['keepTool', 'crud', 'Tool']], 'settings')];
  const pages = [desk(), settings([section('Plan')]), settings([section('Tool')], 'settingsBoss', 'boss')];
  const out = after(ending(pages, { built: built(moved, pages) }), ready(), moved);
  assert.deepEqual(out.screens.sort(), ['change page:settings', 'change register:Tool', 'create page:settingsBoss']);
  assert.deepEqual(out.server, ['change register:Tool']);
});

void test('rules that did not come: the register goes without them, with `failed` on the server side', () => {
  for (const more of [{ registers: [{ entity: 'Tool', rules: [] }] },
    { registers: [{ entity: 'Tool', rules: [] }], unanswered: [{ answerId: 'register:Plan', cause: 'callFailed' as const, reason: '' }] }]) {
    const { files } = closePlan(ending(PAGES, more), NOTHING, [WORK, KEEP]);
    assert.deepEqual(files.backend.registers?.map(row => row.rules), [[], []]);
    assert.ok(files.tobeBackend.tasks.find(task => task.item === 'register:Plan')?.failed);
    assert.equal(files.tobeBackend.tasks.find(task => task.item === 'register:Tool')?.failed, undefined);
    assert.equal(files.tobeFrontend.tasks.some(task => task.failed), false);
    assert.equal(files.tobeBackend.tasks.some(task => task.item === 'operation:register:Plan'), false);
  }
});

void test('a work operation that only creates a record of a register takes its `create`', () => {
  const create: PlanAction = { actionId: 'addPlan', kind: 'do', steps: ['selling.sell'], from: ['Plan.create'], informs: [] };
  const pages = [desk([create]), PAGES[1]];
  const answer = (writes: string[]): PlanAnswer => ({ ...can, answerId: 'web.desk.addPlan', writes });
  const only = closePlan(ending(pages, { answers: [answer(['Plan', 'Plan.name'])] }), NOTHING, [WORK, KEEP]);
  assert.deepEqual(only.files.backend.operations[0].register, { entity: 'Plan', operation: 'create' });
  const more = closePlan(ending(pages, { answers: [answer(['Plan', 'Sale'])] }), NOTHING, [WORK, KEEP]);
  assert.equal('register' in more.files.backend.operations[0], false);
});

void test('an action that cites the step of a register goes back: that screen is written by code', () => {
  const cites: PlanAction = { actionId: 'keep', kind: 'see', steps: ['keeping.keepPlan'], from: ['Plan.read'], informs: [] };
  for (const pages of [
    [desk(), { ...settings([section('Plan'), section('Tool')]), does: [cites] }],
    [desk([act, cites]), settings([section('Plan'), section('Tool')])],
  ]) {
    const issues = checkFrontendPlan({ pages, withoutScreen: [] }, sources());
    const said = issues.filter(item => item.code === 'L4PLAN_SETTINGS_PAGE');
    assert.equal(said.length, 1, JSON.stringify(issues));
    assert.match(said[0].where, /does\[keep\]/);
    assert.match(said[0].message, /keeping\.keepPlan is the step of a register: its screen is written by code/);
  }
});

const kept = (journeyId: string, steps: [string, string, string, string?][]): Ns5JourneyArtifact => ({
  journeyId,
  business: { actorRef: 'clerk', steps: steps.map(([stepId, kind, entity, effect]) => ({ stepId, kind, entity, ...(effect ? { effect } : {}) })) },
}) as unknown as Ns5JourneyArtifact;

const asked = (...journeys: Ns5JourneyArtifact[]): string[] =>
  planWorkJourneyIssues([desk()], [WORK, KEEP, ...journeys]).map(item => item.where);

void test('work that only keeps registers asks for no screen of its own', () => {
  assert.deepEqual(asked(kept('planning', [['find', 'locate', 'Plan'], ['add', 'act', 'Plan', 'create']])), []);
  assert.deepEqual(asked(kept('fixing', [['fix', 'act', 'Tool', 'update']])), []);
});

void test('work that only consults a register, or does more than keeping it, still asks for its screen', () => {
  assert.deepEqual(asked(kept('looking', [['find', 'locate', 'Plan'], ['see', 'inspect', 'Plan']])), ['journeys.looking']);
  assert.deepEqual(asked(kept('selling2', [['add', 'act', 'Plan', 'create'], ['sell', 'act', 'Sale', 'create']])),
    ['journeys.selling2']);
});

void test('the mark goes only when the register takes everything the action asks', () => {
  const answer: PlanAnswer = { ...can, answerId: 'web.desk.addPlan', writes: ['Plan'] };
  for (const [informs, marked] of [
    [[{ field: 'Plan.name', required: true }], true],
    [[{ field: 'Plan.name.first', required: true }], true],
    [[{ field: 'Plan.name', required: true }, { field: 'Plan.consent', required: true }], false],
    [[{ field: null, what: 'a note', required: false }], false],
  ] as const) {
    const create: PlanAction = {
      actionId: 'addPlan', kind: 'do', steps: ['selling.sell'], from: ['Plan.create'], informs: informs.map(row => ({ ...row })),
    };
    const { files } = closePlan(ending([desk([create]), PAGES[1]], { answers: [answer] }), NOTHING, [WORK, KEEP]);
    assert.equal('register' in files.backend.operations[0], marked, JSON.stringify(informs));
  }
});

