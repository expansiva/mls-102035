/// <mls fileReference="_102035_/l2/solution/plan/marks.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  planWhy,
  closePlan,
  planDefinitionPages,
  planMenuTask,
  planTasks,
} from '/_102035_/l2/solution/plan/marks.js';
import {
  BACKEND_PLAN_SCHEMA_VERSION,
  type PlanAnswer,
  type PlanConversationEnd,
  type PlanPage,
  type PlanRegister,
  type PlanPageDraft,
  type PlanTask,
  type PlanUnanswered,
} from '/_102035_/l2/solution/plan/types.js';
import type { Ns5JourneyArtifact } from '/_102035_/l2/solution/types.js';

const MODULE = 'townLibrary';

void test('the why joins without repeating', () => {
  assert.equal(planWhy(['changed rule:a; added field:B.c', undefined, 'changed rule:a']), 'changed rule:a; added field:B.c');
});

function draft(pageId: string, label = pageId): PlanPageDraft {
  return { pageId, label, icon: 'book', actors: ['librarian'], explain: { short: `About ${pageId}.`, more: 'More.' }, shows: [], does: [] };
}

function page(pageId: string, label = pageId): PlanPage {
  return { ...draft(pageId, label), contract: `l2/${MODULE}/web/contracts/${pageId}.defs.ts` };
}

function answer(answerId: string, does = 'Records it.'): PlanAnswer {
  return { answerId, kind: 'do', answer: 'can', basis: [], does, reads: [], writes: ['Book'] };
}

void test('marks.ts stays a pure file', () => {
  const source = readFileSync(new URL('./marks.ts', import.meta.url), 'utf8');
  assert.equal(/from 'node:|solution\/fs\.js|\bmls\./.test(source.replace(/\/\*[\s\S]*?\*\//g, '')), false);
});

const LOANS = 'changed rule:oneLoan';

/* The tasks: one test for each row of the table of l4_p4_444. */

type Texts = Record<string, string>;
const task = (item: string, what: PlanTask['do'], why: string, failed?: string): PlanTask =>
  ({ item, do: what, why, ...(failed ? { failed } : {}) });

function tasks(before: Texts, after: Texts, open: PlanTask[] = [], more: Omit<Parameters<typeof planTasks>[0], 'before' | 'after' | 'open'> = {}): PlanTask[] {
  return planTasks({ before: new Map(Object.entries(before)), after: new Map(Object.entries(after)), open, ...more });
}

const A = 'page:loans';

void test('row 1: new in the definition, no open task: create', () => {
  assert.deepEqual(tasks({}, { [A]: '1' }), [task(A, 'create', 'new in the plan')]);
});

void test('row 2: changed in the definition, with a create open: stays create', () => {
  const open = [task(A, 'create', 'new in the plan', 'it did not compile')];
  assert.deepEqual(tasks({ [A]: '1' }, { [A]: '2' }, open), [task(A, 'create', 'new in the plan')]);
  assert.deepEqual(tasks({ [A]: '1' }, { [A]: '1' }, open), open);
});

void test('row 3: changed in the definition, with no task or a change: change, with the reason', () => {
  assert.deepEqual(tasks({ [A]: '1' }, { [A]: '2' }), [task(A, 'change', 'changed in the plan')]);
  assert.deepEqual(tasks({ [A]: '1' }, { [A]: '1' }), []);
  const open = [task(A, 'change', LOANS, 'it did not compile')];
  assert.deepEqual(tasks({ [A]: '1' }, { [A]: '2' }, open), [task(A, 'change', `${LOANS}; changed in the plan`)]);
});

void test('row 4: it left and its create was open: the task goes away, it was never done', () => {
  assert.deepEqual(tasks({ [A]: '1' }, {}, [task(A, 'create', 'new in the plan')]), []);
  // The same for one that never entered the definition, such as a cannot.
  assert.deepEqual(tasks({}, {}, [task(A, 'create', 'new in the plan', 'no field')]), []);
});

void test('row 5: it left with no task or a change: remove, with the reason', () => {
  assert.deepEqual(tasks({ [A]: '1' }, {}), [task(A, 'remove', 'left the plan')]);
  assert.deepEqual(tasks({ [A]: '1' }, {}, [task(A, 'change', LOANS, 'broke')]), [task(A, 'remove', 'left the plan')]);
});

void test('row 6: it came back while its remove was open: change', () => {
  const open = [task(A, 'remove', 'left the plan')];
  assert.deepEqual(tasks({}, { [A]: '1' }, open), [task(A, 'change', 'back in the plan')]);
  assert.deepEqual(tasks({}, {}, open, { failed: { [A]: 'no field' } }), [task(A, 'change', 'back in the plan', 'no field')]);
});

void test('row 7: equal: whatever is open stays', () => {
  for (const open of [task(A, 'create', 'new in the plan'), task(A, 'change', LOANS, 'broke')]) {
    assert.deepEqual(tasks({ [A]: '1' }, { [A]: '1' }, [open]), [open]);
  }
  const removing = task(A, 'remove', 'left the plan', 'broke');
  assert.deepEqual(tasks({}, {}, [removing]), [removing]);
  assert.deepEqual(tasks({ [A]: '1' }, { [A]: '1' }), []);
});

void test('a failure of now is in the task; an item judged now loses the earlier one', () => {
  assert.deepEqual(tasks({}, { [A]: '1' }, [], { failed: { [A]: 'one only' } }), [task(A, 'create', 'new in the plan', 'one only')]);
  assert.deepEqual(tasks({ [A]: '1' }, { [A]: '1' }, [], { failed: { [A]: 'no field' } }),
    [task(A, 'change', 'not closed by the conversation', 'no field')]);
  const open = [task(A, 'create', 'new in the plan', 'one only')];
  assert.deepEqual(tasks({ [A]: '1' }, { [A]: '1' }, open, { judged: new Set([A]) }), [task(A, 'create', 'new in the plan')]);
});

void test('the menu is one task, for order, label, icon or explanation of pages already there', () => {
  const before = [page('loans'), page('books')];
  const menu = [task('menu', 'change', 'changed in the plan')];
  assert.equal(planMenuTask(before, before, []), undefined);
  assert.deepEqual(planMenuTask(before, [page('books'), page('loans')], []), menu[0]);
  assert.deepEqual(planMenuTask(before, [page('loans', 'Lending'), page('books')], []), menu[0]);
  assert.deepEqual(planMenuTask(before, [{ ...page('loans'), icon: 'clock' }, page('books')], []), menu[0]);
  assert.deepEqual(planMenuTask(before, [{ ...page('loans'), explain: { short: 'x', more: 'y' } }, page('books')], []), menu[0]);
  // A page that enters or leaves brings or takes its own entry.
  assert.equal(planMenuTask(before, [page('members'), page('books')], []), undefined);
  assert.equal(planMenuTask(before, [page('books', 'Catalog'), page('loans')], [task('page:books', 'create', 'x'), task('page:loans', 'create', 'x')]), undefined);
  assert.deepEqual(planMenuTask(before, before, menu), menu[0]);
  assert.deepEqual(planMenuTask([], [], menu), menu[0]);
});

/* The texts code writes: in the language of the module. */

/** One of each: a page new, changed, gone and back, one that was never closed, and the menu. */
function everyWhy(userLanguage: string): string[] {
  const open = [task('page:gone', 'change', 'x'), task('page:back', 'remove', 'x')];
  const tasks = planTasks({
    before: new Map([['page:changed', '1'], ['page:gone', '1'], ['page:open', '1']]),
    after: new Map([['page:new', '1'], ['page:changed', '2'], ['page:back', '1'], ['page:open', '1']]),
    open,
    failed: { 'page:open': 'broke' },
    userLanguage,
  });
  const menu = planMenuTask([page('loans'), page('books')], [page('books'), page('loans')], [], userLanguage)!;
  return [...tasks, menu].map(row => `${row.item}: ${row.why}`);
}

/** An action nobody answered, and a `cannot` and a `canIf` with no text. */
function everyFailed(userLanguage: string): (string | undefined)[] {
  const ids = ['web.loans.lend', 'event.lent', 'event.late', 'event.back'];
  const act = { actionId: 'lend', kind: 'do' as const, steps: ['lending.lend'], from: ['Loan.create'], informs: [] };
  const end: PlanConversationEnd = {
    moduleName: MODULE,
    screens: { frontend: 'web', pages: [{ ...draft('loans'), does: [act] }], withoutScreen: [] },
    notes: [],
    answers: [
      { ...answer(ids[2]), answer: 'cannot', missing: { what: '', where: 'l4', nearest: '', whyNot: '' } },
      { ...answer(ids[3]), answer: 'canIf', condition: { owner: 'screen', text: '' } },
    ],
    tables: [],
    unanswered: [{ answerId: ids[1], cause: 'noAnswer', reason: '' }],
  };
  const none = { frontend: null, backend: null, tobeFrontend: null, tobeBackend: null };
  const { tasks } = closePlan(end, none, [], userLanguage).files.tobeBackend;
  return ids.map(id => tasks.find(row => row.item === `operation:${id}`)?.failed);
}

void test('a module in Portuguese has the texts of code in Portuguese', () => {
  for (const language of ['pt', 'pt-BR', 'pt-PT']) {
    assert.deepEqual(everyWhy(language), [
      'page:new: novo no plano', 'page:changed: mudou no plano', 'page:back: voltou ao plano', 'page:open: a conversa não fechou',
      'page:gone: saiu do plano', 'menu: mudou no plano',
    ], language);
    assert.deepEqual(everyFailed(language), [
      'não veio resposta para esta ação', 'não veio resposta para esta ação', 'nenhum motivo foi informado', 'nenhum motivo foi informado',
    ], language);
  }
});

void test('a module in any other language has them in English', () => {
  for (const language of ['en', 'es', 'fr-FR', '']) {
    assert.deepEqual(everyWhy(language), [
      'page:new: new in the plan', 'page:changed: changed in the plan', 'page:back: back in the plan',
      'page:open: not closed by the conversation', 'page:gone: left the plan', 'menu: changed in the plan',
    ], language);
    assert.deepEqual(everyFailed(language), [
      'no answer came for this action', 'no answer came for this action', 'no reason was given', 'no reason was given',
    ], language);
  }
});

/** The `failed` of one action the backend side left as `row` says. */
function failedOf(userLanguage: string, row: Omit<PlanUnanswered, 'answerId' | 'reason'>): string | undefined {
  const end: PlanConversationEnd = {
    moduleName: MODULE, screens: { frontend: 'web', pages: [], withoutScreen: [] }, notes: [], answers: [], tables: [],
    unanswered: [{ answerId: 'event.lent', reason: 'the technical detail', ...row }],
  };
  const none = { frontend: null, backend: null, tobeFrontend: null, tobeBackend: null };
  return closePlan(end, none, [], userLanguage).files.tobeBackend.tasks[0].failed;
}

const codes = ['L4PLAN_UNKNOWN_FIELD', 'L4PLAN_FIELD_DENIED'];
const CAUSES: [Omit<PlanUnanswered, 'answerId' | 'reason'>, string, string][] = [
  [{ cause: 'callFailed' }, 'the call to the model failed', 'a chamada ao modelo falhou'],
  [{ cause: 'noAnswer' }, 'no answer came for this action', 'não veio resposta para esta ação'],
  [{ cause: 'repeated' }, 'this action was answered more than once', 'esta ação foi respondida mais de uma vez'],
  [{ cause: 'refused' }, 'the answer was refused in every attempt', 'a resposta foi recusada em todas as tentativas'],
  [{ cause: 'refused', codes },
    'the answer was refused in every attempt (L4PLAN_UNKNOWN_FIELD, L4PLAN_FIELD_DENIED)',
    'a resposta foi recusada em todas as tentativas (L4PLAN_UNKNOWN_FIELD, L4PLAN_FIELD_DENIED)'],
];

for (const [row, english, portuguese] of CAUSES) {
  void test(`an action left as ${row.cause}${row.codes ? ' with codes' : ''} says so, without the technical detail`, () => {
    assert.equal(failedOf('en', row), english);
    assert.equal(failedOf('pt-BR', row), portuguese);
  });
}

void test('the language is looked for whole, then by its first part; with no texts it is English', () => {
  const row = { cause: 'callFailed' } as const;
  for (const language of ['pt', 'pt-br', ' PT-BR ', 'pt-PT']) assert.equal(failedOf(language, row), 'a chamada ao modelo falhou', language);
  for (const language of ['es-ES', 'fr', 'ptx', '']) assert.equal(failedOf(language, row), 'the call to the model failed', language);
});

void test('a row with no cause, as a round file may bring it, reads as noAnswer', () => {
  assert.equal(failedOf('en', {} as never), 'no answer came for this action');
});

void test('a tobe_ written in English, read again in a module in Portuguese, is not different', () => {
  const open = [
    task('page:books', 'create', 'new in the plan', 'it did not compile'),
    task('page:loans', 'change', 'changed in the plan'),
    task('page:fines', 'remove', 'left the plan'),
  ];
  const same = new Map([['page:books', '1'], ['page:loans', '1']]);
  assert.deepEqual(planTasks({ before: same, after: same, open, userLanguage: 'pt-BR' }), open);
  // Changing again does not add the same reason in the other language.
  const after = new Map([['page:books', '1'], ['page:loans', '2']]);
  assert.deepEqual(planTasks({ before: same, after, open, userLanguage: 'pt-BR' }), open);
  const menu = [task('menu', 'change', 'changed in the plan')];
  assert.deepEqual(planMenuTask([], [], menu, 'pt-BR'), menu[0]);
});

void test('a table two actors keep is marked in the two screens, and each mark is only of its actor', () => {
  const journey = (actorRef: string, entities: string[]): Ns5JourneyArtifact => ({
    journeyId: `settings_${actorRef}`, group: 'settings', tables: entities.map(entity => ({ entity, maintenance: 'CRUD' as const })),
    business: { actorRef, steps: [{ stepId: 'see' }] },
  }) as unknown as Ns5JourneyArtifact;
  const screen = (actorRef: string): PlanPageDraft => ({
    ...draft(`settings_${actorRef}`),
    shows: ['Book', 'Shelf'].map(entity => ({ entity, fields: [] })),
    does: [{ actionId: 'list', kind: 'see', steps: [`settings_${actorRef}.see`], from: [], informs: [] }],
  });
  const pages = planDefinitionPages(MODULE, 'web', [screen('librarian'), screen('clerk')],
    [journey('librarian', ['Book', 'Shelf']), journey('clerk', ['Book'])]);
  assert.deepEqual(pages.map(item => item.shows.map(row => row.maintenance)), [['CRUD', 'CRUD'], ['CRUD', undefined]]);
});

void test('l4_p4_464 s6: a register whose rules did not come keeps the ones it had; a new one goes without', () => {
  const rule = { ruleId: 'one', on: ['create' as const], when: 'w', says: 's' };
  const register = (entity: string): PlanRegister => ({
    entity, kind: 'crud', pageId: 'settings', step: `settingsX.keep${entity}`, store: { in: 'module', table: entity },
    display: 'name', fields: [], readOnly: [], inUse: null, unique: [], matchBy: [], pointedAtBy: [], search: [],
    filters: [], order: ['name'], rules: [], operations: [],
  });
  const end: PlanConversationEnd = {
    moduleName: MODULE, screens: { frontend: 'web', pages: [], withoutScreen: [] }, notes: [], answers: [], tables: [],
    unanswered: [
      { answerId: 'register:Old', cause: 'noAnswer', reason: '' }, { answerId: 'register:New', cause: 'noAnswer', reason: '' },
    ],
    built: [register('Old'), register('New')],
  };
  const backend = {
    schemaVersion: BACKEND_PLAN_SCHEMA_VERSION, moduleName: MODULE, operations: [], tables: [],
    registers: [{ ...register('Old'), rules: [rule] }],
  };
  const { files } = closePlan(end, { frontend: null, backend, tobeFrontend: null, tobeBackend: null }, [], 'en');
  assert.deepEqual(files.backend.registers?.map(row => [row.entity, row.rules]), [['Old', [rule]], ['New', []]]);
  assert.deepEqual(files.tobeBackend.tasks.filter(task => task.failed).map(task => task.item).sort(),
    ['register:New', 'register:Old']);
});

void test('l4_p4_497 s2: an equal definition is not a task, and a text change says only that it changed', () => {
  const op = 'operation:web.loans.lend';
  const table = 'table:Loan';
  const same = { [op]: 'a', [table]: 'b' };
  assert.deepEqual(tasks(same, same), []);
  assert.deepEqual(tasks(same, { ...same, [op]: 'c' }), [task(op, 'change', 'changed in the plan')]);
});

void test('l4_p4_497 s2: an open page task on the backend leaves, and is not a remove', () => {
  const held = [task('page:loans', 'change', 'one screen'), task('server', 'change', 'the whole server')];
  const end: PlanConversationEnd = {
    moduleName: MODULE, screens: { frontend: 'web', pages: [], withoutScreen: [] }, notes: [],
    answers: [], tables: [], unanswered: [],
  };
  const { files } = closePlan(end, {
    frontend: null, backend: null, tobeFrontend: null,
    tobeBackend: { schemaVersion: 1, moduleName: MODULE, tasks: held, notes: [] },
  }, []);
  assert.deepEqual(files.tobeBackend.tasks, []);
});

