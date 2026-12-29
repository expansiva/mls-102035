/// <mls fileReference="_102035_/l2/solution/plan/marks.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  applyTobeAnswer,
  applyTobePage,
  closePlan,
  effectiveBackend,
  effectiveFrontend,
  markBackend,
  markFrontend,
  planDefinitionPages,
  isUnusedRuleTask, planL4ChangeTasks, planServerRedo,
  planMenuTask,
  planTasks,
  rulesOfScreen,
} from '/_102035_/l2/solution/plan/marks.js';
import type { L4DiffItem } from '/_102035_/l2/solution/poolPlan.js';
import {
  FRONTEND_PLAN_SCHEMA_VERSION,
  type BackendPlanDraft,
  type FrontendPlanFile,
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

function draft(pageId: string, label = pageId): PlanPageDraft {
  return { pageId, label, icon: 'book', actors: ['librarian'], explain: { short: `About ${pageId}.`, more: 'More.' }, shows: [], does: [] };
}

function page(pageId: string, label = pageId): PlanPage {
  return { ...draft(pageId, label), contract: `l2/${MODULE}/web/contracts/${pageId}.defs.ts` };
}

function answer(answerId: string, does = 'Records it.'): PlanAnswer {
  return { answerId, kind: 'do', answer: 'can', basis: [], does, reads: [], writes: ['Book'] };
}

function readyFrontend(pages: PlanPage[]): FrontendPlanFile {
  return { schemaVersion: FRONTEND_PLAN_SCHEMA_VERSION, moduleName: MODULE, frontend: 'web', pages, withoutScreen: [] };
}

function readyBackend(answers: PlanAnswer[], tables: string[]): BackendPlanDraft {
  return { answers, tables: tables.map(entity => ({ entity })) };
}

void test('marks.ts stays a pure file', () => {
  const source = readFileSync(new URL('./marks.ts', import.meta.url), 'utf8');
  assert.equal(/from 'node:|solution\/fs\.js|\bmls\./.test(source.replace(/\/\*[\s\S]*?\*\//g, '')), false);
});

void test('the four marks: absent is new, different is change, gone is remove, equal does not enter', () => {
  const ready = readyFrontend([page('loans'), page('books'), page('fines')]);
  const tobe = markFrontend(MODULE, 'web', {
    pages: [draft('loans'), draft('books', 'Catalog'), draft('members')],
    withoutScreen: [{ from: 'Book.delete', why: 'A lent book stays on record.' }],
  }, ready, { fines: 'Fines ended.' });

  assert.deepEqual(tobe.pages, [
    { ...page('books', 'Catalog'), mark: 'change' },
    { ...page('members'), mark: 'new' },
    { pageId: 'fines', mark: 'remove', why: 'Fines ended.' },
  ]);
  assert.deepEqual(tobe.withoutScreen, [{ from: 'Book.delete', why: 'A lent book stays on record.' }]);
});

void test('contract and mark come from code, whatever the draft brought', () => {
  const written = { ...draft('loans'), contract: 'somewhere/else.ts', mark: 'remove', blocked: 'x' };
  const tobe = markFrontend(MODULE, 'web', { pages: [written], withoutScreen: [] }, null);
  assert.deepEqual(tobe.pages, [{ ...page('loans'), mark: 'new' }]);
});

void test('key order is not a change, list order is', () => {
  const ready = readyFrontend([{ ...page('loans'), actors: ['librarian', 'reader'] }]);
  const same = { does: [], shows: [], actors: ['librarian', 'reader'], icon: 'book', explain: { more: 'More.', short: 'About loans.' }, label: 'loans', pageId: 'loans' };
  assert.deepEqual(markFrontend(MODULE, 'web', { pages: [same], withoutScreen: [] }, ready).pages, []);
  const swapped = { ...same, actors: ['reader', 'librarian'] };
  assert.equal(markFrontend(MODULE, 'web', { pages: [swapped], withoutScreen: [] }, ready).pages[0].mark, 'change');
});

void test('a removal without a reason and a repeated id are refused', () => {
  const ready = readyFrontend([page('loans')]);
  assert.throws(() => markFrontend(MODULE, 'web', { pages: [], withoutScreen: [] }, ready), /'loans'.*no reason/);
  assert.throws(() => markFrontend(MODULE, 'web', { pages: [draft('loans'), draft('loans')], withoutScreen: [] }, ready), /'loans' appears twice/);
});

void test('the backend marks answers and tables the same way, with no contract', () => {
  const ready = readyBackend([answer('web.loans.lend'), answer('web.loans.giveBack'), answer('event.bookLent')], ['Loan', 'Fine']);
  const tobe = markBackend(MODULE, {
    answers: [answer('web.loans.lend'), answer('web.loans.giveBack', 'Closes the loan.'), answer('web.books.add')],
    tables: [{ entity: 'Loan' }, { entity: 'Book' }],
  }, ready, { answers: { 'event.bookLent': 'No event any more.' }, tables: { Fine: 'Fines ended.' } });

  assert.deepEqual(tobe.answers, [
    { ...answer('web.loans.giveBack', 'Closes the loan.'), mark: 'change' },
    { ...answer('web.books.add'), mark: 'new' },
    { answerId: 'event.bookLent', mark: 'remove', why: 'No event any more.' },
  ]);
  assert.deepEqual(tobe.tables, [{ entity: 'Book', mark: 'new' }, { entity: 'Fine', mark: 'remove', why: 'Fines ended.' }]);
});

void test('an offer is part of the answer, and an answer without offers is whole', () => {
  const plain = answer('web.books.find');
  const offered: PlanAnswer = { ...plain, offers: [{ text: 'Search by the start of the title.', basis: ['ontology.Book.title'] }] };
  const ready = readyBackend([plain], []);
  assert.deepEqual(markBackend(MODULE, { answers: [offered], tables: [] }, ready).answers, [{ ...offered, mark: 'change' }]);
  assert.deepEqual(markBackend(MODULE, { answers: [plain], tables: [] }, ready).answers, []);
});

void test('applying a pending item: change keeps its place, new goes last, remove takes out', () => {
  const ready = [page('loans'), page('books')];
  assert.deepEqual(applyTobePage(ready, { ...page('loans', 'Lending'), mark: 'change', blocked: 'failed' }), [page('loans', 'Lending'), page('books')]);
  assert.deepEqual(applyTobePage(ready, { ...page('members'), mark: 'new' }), [...ready, page('members')]);
  assert.deepEqual(applyTobePage(ready, { pageId: 'loans', mark: 'remove', why: 'Gone.' }), [page('books')]);
  assert.deepEqual(applyTobeAnswer([], { answerId: 'web.loans.lend', mark: 'remove', why: 'Gone.' }), []);
});

void test('the effective plan is the ready file with everything pending on it', () => {
  const ready = readyFrontend([page('loans'), page('books')]);
  const plan = { pages: [draft('loans'), draft('members')], withoutScreen: [{ from: 'Loan.delete', why: 'Kept.' }] };
  const tobe = markFrontend(MODULE, 'web', plan, ready, { books: 'Gone.' });
  assert.deepEqual(effectiveFrontend(ready, tobe), { pages: [page('loans'), page('members')], withoutScreen: plan.withoutScreen });
  assert.deepEqual(effectiveFrontend(ready, null).pages, ready.pages);

  const backend = readyBackend([answer('web.loans.lend')], ['Loan']);
  assert.deepEqual(effectiveBackend(backend, null), { answers: backend.answers, tables: backend.tables });
});

const LOANS = 'changed rule:oneLoan';

void test('a reached ready item is a change with why, its text changed or not; a pending one stays new', () => {
  const ready = readyFrontend([page('loans'), page('books')]);
  const tobe = markFrontend(MODULE, 'web', { pages: [draft('loans'), draft('books', 'Catalog'), draft('members')], withoutScreen: [] }, ready, {}, { loans: LOANS, members: LOANS });
  assert.deepEqual(tobe.pages, [
    { ...page('loans'), mark: 'change', why: LOANS },
    { ...page('books', 'Catalog'), mark: 'change' },
    { ...page('members'), mark: 'new' },
  ]);
});

void test('blocked is kept by an equal pending item and lost by one that changed or was reached', () => {
  const ready = readyFrontend([page('books'), page('fines')]);
  const plan = { pages: [draft('loans'), draft('books', 'Catalog')], withoutScreen: [] };
  const removed = { fines: 'Fines ended.' };
  const first = markFrontend(MODULE, 'web', plan, ready, removed);
  const stuck = { ...first, pages: first.pages.map(item => ({ ...item, blocked: 'failed' })) };
  assert.deepEqual(markFrontend(MODULE, 'web', plan, ready, removed, {}, stuck), stuck);
  const again = markFrontend(MODULE, 'web', { ...plan, pages: [draft('loans', 'Lending'), draft('books', 'Catalog')] }, ready, removed, { books: LOANS }, stuck);
  assert.deepEqual(again.pages, [
    { ...page('loans', 'Lending'), mark: 'new' },
    { ...page('books', 'Catalog'), mark: 'change', why: LOANS },
    { pageId: 'fines', mark: 'remove', why: 'Fines ended.', blocked: 'failed' },
  ]);
});

void test('a page reached in round 1 stays marked when round 2 changes another; reasons join', () => {
  const ready = readyFrontend([page('loans'), page('books')]);
  const first = markFrontend(MODULE, 'web', { pages: [draft('loans'), draft('books')], withoutScreen: [] }, ready, {}, { loans: LOANS });
  const plan = { pages: [draft('loans'), draft('books', 'Catalog')], withoutScreen: [] };
  const second = markFrontend(MODULE, 'web', plan, ready, {}, {}, first);
  assert.deepEqual(second.pages, [{ ...page('loans'), mark: 'change', why: LOANS }, { ...page('books', 'Catalog'), mark: 'change' }]);
  const third = markFrontend(MODULE, 'web', plan, ready, {}, { loans: `${LOANS}; added field:Loan.note` }, second);
  assert.equal((third.pages[0] as { why?: string }).why, `${LOANS}; added field:Loan.note`);
});

void test('a reached answer and table stay marked in the next round', () => {
  const ready = readyBackend([answer('web.loans.lend'), answer('web.loans.giveBack')], ['Loan', 'Book']);
  const plan = { answers: ready.answers, tables: ready.tables };
  const first = markBackend(MODULE, plan, ready, {}, { answers: { 'web.loans.lend': LOANS }, tables: { Loan: LOANS } });
  const second = markBackend(MODULE, { ...plan, answers: [ready.answers[0], answer('web.loans.giveBack', 'Closes.')] }, ready, {}, {}, first);
  assert.deepEqual(second.answers, [
    { ...answer('web.loans.lend'), mark: 'change', why: LOANS },
    { ...answer('web.loans.giveBack', 'Closes.'), mark: 'change' },
  ]);
  assert.deepEqual(second.tables, [{ entity: 'Loan', mark: 'change', why: LOANS }]);
});

void test('a change without why that is equal to ready again leaves', () => {
  const ready = readyFrontend([page('loans')]);
  const first = markFrontend(MODULE, 'web', { pages: [draft('loans', 'Lending')], withoutScreen: [] }, ready);
  assert.deepEqual(markFrontend(MODULE, 'web', { pages: [draft('loans')], withoutScreen: [] }, ready, {}, {}, first).pages, []);
});

void test('why does not enter the ready item', () => {
  assert.deepEqual(applyTobePage([page('loans')], { ...page('loans'), mark: 'change', why: LOANS }), [page('loans')]);
  assert.deepEqual(applyTobeAnswer([], { ...answer('web.loans.lend'), mark: 'change', why: LOANS }), [answer('web.loans.lend')]);
});

/* The tasks: one test for each row of the table of l4_p4_444. */

type Texts = Record<string, string>;
const task = (item: string, what: PlanTask['do'], why: string, failed?: string): PlanTask =>
  ({ item, do: what, why, ...(failed ? { failed } : {}) });

function tasks(before: Texts, after: Texts, open: PlanTask[] = [], more: Omit<Parameters<typeof planTasks>[0], 'before' | 'after' | 'open'> = {}): PlanTask[] {
  return planTasks({ before: new Map(Object.entries(before)), after: new Map(Object.entries(after)), open, ...more });
}

const A = 'page:loans';
const REACHED = { [A]: LOANS };

void test('row 1: new in the definition, no open task: create', () => {
  assert.deepEqual(tasks({}, { [A]: '1' }), [task(A, 'create', 'new in the plan')]);
});

void test('row 2: changed, or its L4 changed, with a create open: stays create', () => {
  const open = [task(A, 'create', 'new in the plan', 'it did not compile')];
  assert.deepEqual(tasks({ [A]: '1' }, { [A]: '2' }, open), [task(A, 'create', 'new in the plan')]);
  assert.deepEqual(tasks({ [A]: '1' }, { [A]: '1' }, open, { touched: REACHED }), [task(A, 'create', 'new in the plan')]);
});

void test('row 3: changed, or its L4 changed, with no task or a change: change, with the reason', () => {
  assert.deepEqual(tasks({ [A]: '1' }, { [A]: '2' }), [task(A, 'change', 'changed in the plan')]);
  assert.deepEqual(tasks({ [A]: '1' }, { [A]: '1' }, [], { touched: REACHED }), [task(A, 'change', LOANS)]);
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
  const { tasks } = closePlan(end, none, [], {}, userLanguage).files.tobeBackend;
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
  return closePlan(end, none, [], {}, userLanguage).files.tobeBackend.tasks[0].failed;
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
  const backend = { ...readyBackend([], []), registers: [{ ...register('Old'), rules: [rule] }] };
  const { files } = closePlan(end, { frontend: null, backend, tobeFrontend: null, tobeBackend: null }, [], {}, 'en');
  assert.deepEqual(files.backend.registers?.map(row => [row.entity, row.rules]), [['Old', [rule]], ['New', []]]);
  assert.deepEqual(files.tobeBackend.tasks.filter(task => task.failed).map(task => task.item).sort(),
    ['register:New', 'register:Old']);
});

void test('l4_p4_490 s2: a rule or a field does not task an operation or a table whose answer is the same', () => {
  const op = 'operation:web.loans.lend';
  const table = 'table:Loan';
  const same = { [op]: 'a', [table]: 'b' };
  assert.deepEqual(tasks(same, same, [], { touched: { [op]: 'changed rule:one', [table]: 'changed field:Loan.note' } }), []);
  assert.deepEqual(tasks(same, same, [], { touched: { [op]: 'changed entity:Loan' } }), [task(op, 'change', 'changed entity:Loan')]);
  assert.deepEqual(tasks(same, { ...same, [op]: 'c' }, [], { touched: { [op]: 'changed rule:one' } }), [task(op, 'change', 'changed rule:one')]);
});

void test('l4_p4_490 s2: the rules of a screen', () => {
  const before = [{ operationId: 'web.loans.lend', basis: ['rules.old'] }];
  const after = [{ answerId: 'web.loans.lend', basis: ['rules.old', 'rules.fresh'] }];
  const empty = { loans: [] as string[] };
  assert.deepEqual(rulesOfScreen('loans', 'web', empty, before, []), []);
  assert.deepEqual(rulesOfScreen('loans', 'web', {}, before, []), ['old']);
  assert.deepEqual(rulesOfScreen('loans', 'web', empty, before, after), ['fresh']);
  assert.deepEqual(rulesOfScreen('loans', 'web', {}, before, after).sort(), ['fresh', 'old']);
});

void test('l4_p4_490 s2: a rule or a field of the L4 is its own task and an open one stays', () => {
  const rule = (op: L4DiffItem['op'], id = 'one'): L4DiffItem =>
    ({ changeId: `rule:${id}`, kind: 'rule', op, entity: '', source: '', before: 'old text', after: 'new text' });
  const field = (op: L4DiffItem['op']): L4DiffItem =>
    ({ changeId: 'field:Loan.note', kind: 'field', op, entity: 'Loan', source: '', before: { title: 'a' }, after: { title: 'a', description: 'b' } });
  const icon: L4DiffItem = { changeId: 'field:Loan.icon', kind: 'field', op: 'changed', entity: 'Loan', source: '', before: { icon: 'a' }, after: { icon: 'b' } };
  const open = [task('rule:one', 'create', 'added rule:one'), task('field:Loan.kept', 'change', 'changed field:Loan.kept')];
  const tasks = planL4ChangeTasks([rule('changed'), rule('added', 'fresh'), field('added'), icon], open, new Set(['one']));
  assert.deepEqual(tasks, [
    task('rule:one', 'create', 'changed rule:one'),
    task('rule:fresh', 'create', 'added rule:fresh; new rule that no screen or operation uses'),
    task('field:Loan.note', 'create', 'added field:Loan.note'),
    task('field:Loan.kept', 'change', 'changed field:Loan.kept'),
  ]);
  assert.equal(planL4ChangeTasks([rule('added', 'fresh')], [], new Set(['fresh']), 'pt')[0].why,
    'added rule:fresh');
  assert.equal(planL4ChangeTasks([rule('removed')], [task('rule:one', 'create', 'added rule:one')], new Set())[0].do, 'remove');
});

void test('l4_p4_490: a new rule that nothing uses says the entities that cite it', () => {
  const rule: L4DiffItem = { changeId: 'rule:fresh', kind: 'rule', op: 'added', entity: '', source: '' };
  const [said] = planL4ChangeTasks([rule], [], new Set(), 'pt', { fresh: ['Tool', 'Loan'] });
  assert.equal(said.why, 'added rule:fresh; regra nova que nenhuma tela nem operação usa; citada por Tool, Loan');
  assert.equal(isUnusedRuleTask(said), true);
  const [changed] = planL4ChangeTasks([{ ...rule, op: 'changed', before: 'a', after: 'b' }], [], new Set(), 'pt', { fresh: ['Tool'] });
  assert.equal(changed.why, 'changed rule:fresh');
  assert.equal(isUnusedRuleTask(changed), false);
});

void test('l4_p4_492 s1: a new rule missing from round 1 says the review left it out', () => {
  const rule = (id: string): L4DiffItem => ({ changeId: `rule:${id}`, kind: 'rule', op: 'added', entity: '', source: '' });
  const named = new Set(['other']);
  const [both] = planL4ChangeTasks([rule('fresh')], [], new Set(), 'en', { fresh: ['Tool'] }, named);
  assert.equal(both.why, 'added rule:fresh; new rule that no screen or operation uses; the screen review did not account for this rule; cited by Tool');
  assert.equal(isUnusedRuleTask(both), true);
  const [cited] = planL4ChangeTasks([rule('fresh')], [], new Set(['fresh']), 'pt', {}, named);
  assert.equal(cited.why, 'added rule:fresh; a revisão das telas não respondeu por esta regra');
  const [unused] = planL4ChangeTasks([rule('fresh')], [], new Set(), 'en', {}, new Set(['fresh']));
  assert.equal(unused.why, 'added rule:fresh; new rule that no screen or operation uses');
  const [held] = planL4ChangeTasks([rule('fresh')], [], new Set(['fresh']), 'en', {}, new Set(['fresh']));
  assert.equal(held.why, 'added rule:fresh');
  assert.equal(isUnusedRuleTask(held), false);
});

void test('l4_p4_492 s3: a created or removed operation, table or register says the server is redone', () => {
  const task = (item: string, what: 'create' | 'change' | 'remove') => ({ item, do: what, why: 'because' });
  const tasks = [
    task('operation:web.rentals.close', 'create'),
    task('table:Rental', 'remove'),
    task('register:Rental', 'change'),
    task('rule:fresh', 'create'),
    task('page:rentals', 'create'),
    task('operation:web.rentals.close', 'create'),
  ];
  assert.equal(planServerRedo(tasks), 'the whole server will be redone: create operation:web.rentals.close, remove table:Rental');
  assert.equal(planServerRedo(tasks, 'pt-BR'), 'o servidor será refeito inteiro: create operation:web.rentals.close, remove table:Rental');
  assert.equal(planServerRedo([task('operation:web.rentals.list', 'change'), task('register:Rental', 'change')]), '');
  assert.equal(planServerRedo([]), '');
});

