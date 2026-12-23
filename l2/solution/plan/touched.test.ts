/// <mls fileReference="_102035_/l2/solution/plan/touched.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import type { L4PlanSources } from '/_102035_/l2/solution/plan/check.js';
import { planAnswerCites, planPageCites, planTableCites, planTouchedBy, planWhy } from '/_102035_/l2/solution/plan/touched.js';
import type { PlanAnswer, PlanPageDraft } from '/_102035_/l2/solution/plan/types.js';
import type { L4DiffItem, L4DiffKind } from '/_102035_/l2/solution/poolPlan.js';

const SOURCES = {
  entities: [
    { schemaVersion: '2026-09-15-ns5-ontology-v3', entityId: 'Loan', rules: ['oneLoan'], transitions: [] },
    { schemaVersion: '2026-09-15-ns5-ontology-v3', entityId: 'Book', rules: [], transitions: [{ transitionId: 'retire', ruleRefs: ['notLent'] }] },
  ],
} as unknown as L4PlanSources;

const PAGE: PlanPageDraft = {
  pageId: 'loans', label: 'Loans', icon: 'book', actors: ['librarian'], explain: { short: 'The loans.', more: 'More.' },
  shows: [{ entity: 'Loan', fields: ['Loan.dueDate'] }],
  does: [{
    actionId: 'lend', kind: 'do', from: ['Loan.create'], steps: ['lendBook.pick'],
    informs: [{ field: 'Member.id', required: true }],
  }],
};

function change(kind: L4DiffKind, id: string, extra: Partial<L4DiffItem> = {}): L4DiffItem {
  return { changeId: `${kind}:${id}`, kind, op: 'changed', entity: '', source: '', before: { description: 'a' }, after: { description: 'b' }, ...extra };
}

function reached(changes: L4DiffItem[], page = PAGE): string[] {
  return planTouchedBy(planPageCites(page), changes, SOURCES);
}

void test('touched.ts stays a pure file', () => {
  const source = readFileSync(new URL('./touched.ts', import.meta.url), 'utf8');
  assert.equal(/from 'node:|solution\/fs\.js|\bmls\./.test(source.replace(/\/\*[\s\S]*?\*\//g, '')), false);
});

void test('a new rule reaches who cites an entity that cites it, on the entity or on a transition', () => {
  assert.deepEqual(reached([change('rule', 'oneLoan', { op: 'added', before: undefined })]), ['added rule:oneLoan']);
  assert.deepEqual(planTouchedBy(planTableCites({ entity: 'Book' }), [change('rule', 'notLent')], SOURCES), ['changed rule:notLent']);
});

void test('the text of a rule alone reaches, without the entity changing', () => {
  assert.deepEqual(reached([change('rule', 'oneLoan')]), ['changed rule:oneLoan']);
  assert.deepEqual(reached([change('rule', 'notLent')]), []);
});

void test('title and icon alone reach nothing, at any depth; description does', () => {
  const label = change('field', 'Loan.dueDate', {
    entity: 'Loan',
    before: { title: 'a', description: 'x', values: [{ value: 'v', title: 'a', icon: 'a' }] },
    after: { description: 'x', title: 'b', values: [{ value: 'v', title: 'b', icon: 'b' }] },
  });
  assert.deepEqual(reached([label, change('artifact', 'Loan', { entity: 'Loan' })]), []);
  assert.deepEqual(reached([change('field', 'Loan.dueDate', { entity: 'Loan' })]), ['changed field:Loan.dueDate']);
});

void test('a grant not cited reaches the entities it had and the ones it has now', () => {
  const moved = change('grant', 'deskWork', { before: { entityRefs: ['Loan'] }, after: { entityRefs: ['Book'] } });
  for (const entity of ['Loan', 'Book']) {
    assert.deepEqual(planTouchedBy(planTableCites({ entity }), [moved], SOURCES), ['changed grant:deskWork']);
  }
  assert.deepEqual(planTouchedBy(planTableCites({ entity: 'Fine' }), [moved], SOURCES), []);
});

void test('a cited journey step, and not another of the same journey', () => {
  assert.deepEqual(reached([change('step', 'lendBook/pick'), change('step', 'lendBook/pay', { entity: 'Loan' })]), ['changed step:lendBook/pick']);
  assert.deepEqual(reached([change('journey', 'lendBook')]), ['changed journey:lendBook']);
});

void test('a page that still carries help is reached by the text of its journey', () => {
  const old = { ...PAGE, help: ['gettingStartedLoans'] };
  assert.deepEqual(reached([change('step', 'gettingStartedLoans/explain')], old), ['changed step:gettingStartedLoans/explain']);
});

void test('an entity nobody cites reaches nothing', () => {
  assert.deepEqual(reached([change('entity', 'Fine', { entity: 'Fine' }), change('field', 'Fine.value', { entity: 'Fine' })]), []);
});

void test('a connection operation is a place, and an answer is reached by the from of its action', () => {
  const calls = { ...PAGE, does: [{ ...PAGE.does[0], from: ['payments.charge'] }] };
  assert.deepEqual(reached([change('connection', 'payments.charge')], calls), ['changed connection:payments.charge']);
  const answer: PlanAnswer = {
    answerId: 'web.loans.lend', kind: 'do', answer: 'can', basis: ['workflows.remind.send', 'ontology.Book.title'],
    does: 'It.', refuses: [], reads: [], writes: [],
  };
  const changes = [change('process', 'remind'), change('field', 'Book.title', { entity: 'Book' }), change('entity', 'Loan', { entity: 'Loan' })];
  assert.deepEqual(planTouchedBy(planAnswerCites(answer), changes, SOURCES), ['changed process:remind', 'changed field:Book.title']);
  assert.equal(planTouchedBy(planAnswerCites(answer, ['Loan.create']), changes, SOURCES).length, 3);
});

void test('the why joins without repeating', () => {
  assert.equal(planWhy(['changed rule:a; added field:B.c', undefined, 'changed rule:a']), 'changed rule:a; added field:B.c');
});
