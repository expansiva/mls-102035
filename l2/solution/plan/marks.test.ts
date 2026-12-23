/// <mls fileReference="_102035_/l2/solution/plan/marks.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  applyTobeAnswer,
  applyTobePage,
  effectiveBackend,
  effectiveFrontend,
  markBackend,
  markFrontend,
} from '/_102035_/l2/solution/plan/marks.js';
import {
  BACKEND_PLAN_SCHEMA_VERSION,
  FRONTEND_PLAN_SCHEMA_VERSION,
  type BackendPlanFile,
  type FrontendPlanFile,
  type PlanAnswer,
  type PlanPage,
  type PlanPageDraft,
} from '/_102035_/l2/solution/plan/types.js';

const MODULE = 'townLibrary';

function draft(pageId: string, label = pageId): PlanPageDraft {
  return { pageId, label, description: `About ${pageId}.`, icon: 'book', actors: ['librarian'], shows: [], does: [], help: [] };
}

function page(pageId: string, label = pageId): PlanPage {
  return { ...draft(pageId, label), contract: `l2/${MODULE}/web/contracts/${pageId}.defs.ts` };
}

function answer(answerId: string, does = 'Records it.'): PlanAnswer {
  return { answerId, kind: 'do', answer: 'can', basis: [], does, refuses: [], reads: [], writes: ['Book'] };
}

function readyFrontend(pages: PlanPage[]): FrontendPlanFile {
  return { schemaVersion: FRONTEND_PLAN_SCHEMA_VERSION, moduleName: MODULE, frontend: 'web', pages, withoutScreen: [] };
}

function readyBackend(answers: PlanAnswer[], tables: string[]): BackendPlanFile {
  return { schemaVersion: BACKEND_PLAN_SCHEMA_VERSION, moduleName: MODULE, answers, tables: tables.map(entity => ({ entity })) };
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
  assert.equal(tobe.schemaVersion, FRONTEND_PLAN_SCHEMA_VERSION);
  assert.deepEqual(tobe.withoutScreen, [{ from: 'Book.delete', why: 'A lent book stays on record.' }]);
});

void test('contract and mark come from code, whatever the draft brought', () => {
  const written = { ...draft('loans'), contract: 'somewhere/else.ts', mark: 'remove', blocked: 'x' };
  const tobe = markFrontend(MODULE, 'web', { pages: [written], withoutScreen: [] }, null);
  assert.deepEqual(tobe.pages, [{ ...page('loans'), mark: 'new' }]);
});

void test('key order is not a change, list order is', () => {
  const ready = readyFrontend([{ ...page('loans'), actors: ['librarian', 'reader'] }]);
  const same = { help: [], does: [], shows: [], actors: ['librarian', 'reader'], icon: 'book', description: 'About loans.', label: 'loans', pageId: 'loans' };
  assert.deepEqual(markFrontend(MODULE, 'web', { pages: [same], withoutScreen: [] }, ready).pages, []);
  const swapped = { ...same, actors: ['reader', 'librarian'] };
  assert.equal(markFrontend(MODULE, 'web', { pages: [swapped], withoutScreen: [] }, ready).pages[0].mark, 'change');
});

void test('a page whose help alone changed is a change', () => {
  const ready = readyFrontend([page('loans')]);
  const told = { ...draft('loans'), help: ['gettingStartedLoans'] };
  assert.deepEqual(markFrontend(MODULE, 'web', { pages: [told], withoutScreen: [] }, ready).pages, [{ ...page('loans'), help: told.help, mark: 'change' }]);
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
