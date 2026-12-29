/// <mls fileReference="_102035_/l2/solution/plan/touched.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import type { L4PlanSources } from '/_102035_/l2/solution/plan/check.js';
import { planActionFields, planAnswerCites, planPageCites, planTableCites, planTouchedBy, planWhy, type PlanCites } from '/_102035_/l2/solution/plan/touched.js';
import type { PlanAction, PlanAnswer, PlanPageDraft } from '/_102035_/l2/solution/plan/types.js';
import type { L4DiffItem, L4DiffKind } from '/_102035_/l2/solution/poolPlan.js';

const SOURCES = {
  entities: [
    { schemaVersion: '2026-09-15-ns5-ontology-v3', entityId: 'Loan', rules: ['oneLoan'], transitions: [] },
    { schemaVersion: '2026-09-15-ns5-ontology-v3', entityId: 'Book', rules: [], transitions: [{ transitionId: 'retire', ruleRefs: ['notLent'] }] },
  ],
} as unknown as L4PlanSources;

const PAGE: PlanPageDraft = {
  pageId: 'loans', label: 'Loans', explain: { short: 'The loans.', more: 'How.' }, icon: 'book', actors: ['librarian'],
  shows: [{ entity: 'Loan', fields: ['Loan.dueDate'] }],
  does: [{
    actionId: 'lend', kind: 'do', from: ['Loan.create'], steps: ['lendBook.pick'],
    informs: [{ field: 'Member.id', required: true }], order: ['Copy.code'],
  }],
};

function change(kind: L4DiffKind, id: string, extra: Partial<L4DiffItem> = {}): L4DiffItem {
  return { changeId: `${kind}:${id}`, kind, op: 'changed', entity: '', source: '', before: { description: 'a' }, after: { description: 'b' }, ...extra };
}

function reached(changes: L4DiffItem[], page = PAGE, rules: readonly string[] = []): string[] {
  return planTouchedBy(planPageCites(page, rules), changes, SOURCES);
}

void test('touched.ts stays a pure file', () => {
  const source = readFileSync(new URL('./touched.ts', import.meta.url), 'utf8');
  assert.equal(/from 'node:|solution\/fs\.js|\bmls\./.test(source.replace(/\/\*[\s\S]*?\*\//g, '')), false);
});

void test('a new rule reaches who cites an entity that cites it, on the entity or on a transition', () => {
  assert.deepEqual(reached([change('rule', 'oneLoan', { op: 'added', before: undefined })]), ['added rule:oneLoan']);
  assert.deepEqual(planTouchedBy(planTableCites({ entity: 'Book' }), [change('rule', 'notLent', { op: 'added', before: undefined })], SOURCES), ['added rule:notLent']);
  assert.deepEqual(planTouchedBy(planTableCites({ entity: 'Book' }), [change('rule', 'notLent')], SOURCES), []);
});

void test('the text of a rule alone reaches who cites the rule, not the entity', () => {
  assert.deepEqual(reached([change('rule', 'oneLoan')]), []);
  assert.deepEqual(reached([change('rule', 'oneLoan')], PAGE, ['oneLoan']), ['changed rule:oneLoan']);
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

void test('a grant not cited reaches the entities it had and the ones it has now, and no table', () => {
  const moved = change('grant', 'deskWork', { before: { actorRef: 'librarian', entityRefs: ['Loan'] }, after: { actorRef: 'librarian', entityRefs: ['Book'] } });
  for (const entity of ['Loan', 'Book']) {
    assert.deepEqual(planTouchedBy({ entities: [entity], places: [] }, [moved], SOURCES), ['changed grant:deskWork']);
    assert.deepEqual(planTouchedBy(planTableCites({ entity }), [moved], SOURCES), []);
  }
  assert.deepEqual(planTouchedBy({ entities: ['Fine'], places: [] }, [moved], SOURCES), []);
});

void test('a cited journey step, and not another of the same journey', () => {
  assert.deepEqual(reached([change('step', 'lendBook/pick'), change('step', 'lendBook/pay', { entity: 'Loan' })]), ['changed step:lendBook/pick']);
  assert.deepEqual(reached([change('journey', 'lendBook')]), ['changed journey:lendBook']);
});

void test('what a page informs and orders by are the fields it cites, and a field inside one it shows', () => {
  assert.deepEqual(reached([change('field', 'Member.id', { entity: 'Member' })]), ['changed field:Member.id']);
  assert.deepEqual(reached([change('field', 'Copy.code', { entity: 'Copy' })]), ['changed field:Copy.code']);
  assert.deepEqual(reached([change('field', 'Member.code', { entity: 'Member' })]), []);
  assert.deepEqual(reached([change('field', 'Loan.dueDate.day', { entity: 'Loan' })]), ['changed field:Loan.dueDate.day']);
});

void test('an entity nobody cites reaches nothing', () => {
  assert.deepEqual(reached([change('entity', 'Fine', { entity: 'Fine' }), change('field', 'Fine.value', { entity: 'Fine' })]), []);
});

void test('a connection operation is a place, and an answer is reached by the from of its action', () => {
  const calls = { ...PAGE, does: [{ ...PAGE.does[0], from: ['payments.charge'] }] };
  assert.deepEqual(reached([change('connection', 'payments.charge')], calls), ['changed connection:payments.charge']);
  const answer: PlanAnswer = {
    answerId: 'web.loans.lend', kind: 'do', answer: 'can', basis: ['workflows.remind.send', 'ontology.Book.title'],
    does: 'It.', reads: [], writes: [],
  };
  const changes = [change('process', 'remind'), change('field', 'Book.title', { entity: 'Book' }), change('entity', 'Loan', { entity: 'Loan' })];
  assert.deepEqual(planTouchedBy(planAnswerCites(answer), changes, SOURCES), ['changed process:remind', 'changed field:Book.title']);
  assert.equal(planTouchedBy(planAnswerCites(answer, ['Loan.create']), changes, SOURCES).length, 3);
});

void test('the why joins without repeating', () => {
  assert.equal(planWhy(['changed rule:a; added field:B.c', undefined, 'changed rule:a']), 'changed rule:a; added field:B.c');
});

// A tool library of two screens, two actors, an event and a table. `shelf` is used by both actors.
// Every list below is the whole of who the change reaches.
const CLUB = {
  entities: [
    { schemaVersion: '2026-09-15-ns5-ontology-v3', entityId: 'Tool', rules: [], transitions: [{ transitionId: 'retire', ruleRefs: ['notOut'] }] },
    { schemaVersion: '2026-09-15-ns5-ontology-v3', entityId: 'Lending', rules: [], transitions: [] },
  ],
} as unknown as L4PlanSources;

function clubAnswer(answerId: string, reads: string[], writes: string[], basis: string[] = []): PlanAnswer {
  return { answerId, kind: 'do', answer: 'can', basis, does: 'It.', reads, writes };
}

function clubScreen(pageId: string, shows: string[], from: string[]): PlanPageDraft {
  return {
    ...PAGE, pageId, shows: shows.map(entity => ({ entity, fields: [`${entity}.code`] })),
    does: from.map((ref, at) => ({ actionId: `a${at}`, kind: 'do' as const, from: [ref], steps: [], informs: [] })),
  };
}

const CLUB_ITEMS = (): [string, PlanCites][] => [
  ['page:lendings', { ...planPageCites(clubScreen('lendings', ['Lending', 'Tool'], ['Lending.create'])), actors: ['keeper'] }],
  ['page:shelf', { ...planPageCites(clubScreen('shelf', ['Tool'], ['Tool.locate.byText', 'Tool.transition'])), actors: ['member', 'keeper'] }],
  ['web.lendings.lend', planAnswerCites(clubAnswer('web.lendings.lend', ['Tool.code'], ['Lending.code']), ['Lending.create'], ['keeper'])],
  ['web.shelf.look', planAnswerCites(clubAnswer('web.shelf.look', ['Tool.code'], []), ['Tool.locate.byText'], ['member'])],
  ['web.shelf.retire', planAnswerCites(clubAnswer('web.shelf.retire', [], ['Tool.status'], ['ontology.Tool.transitions.retire']), ['Tool.transition'], ['keeper'])],
  ['event.lendingLate', planAnswerCites(clubAnswer('event.lendingLate', ['Lending.code', 'Tool.code'], []))],
  ['table:Tool', planTableCites({ entity: 'Tool' })],
];

function club(...changes: L4DiffItem[]): string[] {
  return CLUB_ITEMS().flatMap(([item, cites]) => planTouchedBy(cites, changes, CLUB).length ? [item] : []);
}

const EVERY = ['page:lendings', 'page:shelf', 'web.lendings.lend', 'web.shelf.look', 'web.shelf.retire', 'event.lendingLate', 'table:Tool'];

function grant(id: string, before: object, after: object): L4DiffItem {
  return change('grant', id, { before, after });
}

const KEEPER = { actorRef: 'keeper', entityRefs: ['Lending', 'Tool'] };
const MEMBER = { actorRef: 'member', entityRefs: ['Tool'] };

const CAPABILITIES = {
  uniqueKey: 'One code each.', 'locate.byText': 'Finds by text.', 'read.byId': 'Reads one.', update: 'Changes it.',
};

function tool(after: Record<string, string>, extra: object = {}): L4DiffItem {
  return change('entity', 'Tool', {
    entity: 'Tool', before: { entityId: 'Tool', capabilities: CAPABILITIES }, after: { entityId: 'Tool', capabilities: after, ...extra },
  });
}

void test('1: a grant that takes a field out reaches what its actor does, and who has no actor', () => {
  const less = grant('memberShelf', { ...MEMBER, disclosure: ['Tool.code', 'Tool.price'] }, { ...MEMBER, disclosure: ['Tool.code'] });
  assert.deepEqual(club(less), ['page:shelf', 'web.shelf.look', 'event.lendingLate']);
});

void test('2: a grant that adds a field reaches the same way', () => {
  const more = grant('deskWork', { ...KEEPER, disclosure: [] }, { ...KEEPER, disclosure: ['Tool.price'] });
  assert.deepEqual(club(more), ['page:lendings', 'page:shelf', 'web.lendings.lend', 'web.shelf.retire', 'event.lendingLate']);
});

void test('3: a changed rule reaches only who cites it by place', () => {
  assert.deepEqual(club(change('rule', 'notOut')), []);
  assert.deepEqual(planTouchedBy(
    { entities: ['Tool'], places: ['rules.notOut'] },
    [change('rule', 'notOut')],
    CLUB,
  ), ['changed rule:notOut']);
  assert.deepEqual(planTouchedBy(
    planPageCites(PAGE),
    [change('rule', 'oneLoan', { op: 'added', before: undefined })],
    SOURCES,
    false,
  ), []);
});

void test('4: a field reaches a page only by the fields it names; an item that names none stays on the entity', () => {
  assert.deepEqual(club(change('field', 'Tool.code', { entity: 'Tool' })), EVERY);
  assert.deepEqual(club(change('field', 'Tool.price', { entity: 'Tool' })), [
    'web.lendings.lend', 'web.shelf.look', 'web.shelf.retire', 'event.lendingLate', 'table:Tool',
  ]);
});

void test('5: a changed transition reaches every one that cites the entity', () => {
  assert.deepEqual(club(change('transition', 'retire', { entity: 'Tool' })), EVERY);
});

void test('6: the phrase of uniqueKey, that nobody cites, reaches by the entity', () => {
  assert.deepEqual(club(tool({ ...CAPABILITIES, uniqueKey: 'One code in each branch.' })), EVERY);
});

void test('7: a capability added or removed reaches by the entity', () => {
  assert.deepEqual(club(tool({ ...CAPABILITIES, 'locate.byName': 'Finds by name.' })), EVERY);
  const { 'read.byId': _gone, ...rest } = CAPABILITIES;
  assert.deepEqual(club(tool(rest)), EVERY);
});

void test('8: a grant that changes of actor reaches both', () => {
  assert.deepEqual(club(grant('memberShelf', MEMBER, { ...MEMBER, actorRef: 'keeper' })), EVERY.slice(0, -1));
});

void test('9: a screen of two actors is reached by the grant of each one', () => {
  const added = change('grant', 'memberAll', { op: 'added', before: undefined, after: { ...KEEPER, actorRef: 'member' } });
  assert.deepEqual(club(added), ['page:shelf', 'web.shelf.look', 'event.lendingLate']);
  const gone = change('grant', 'keeperTools', { op: 'removed', before: { actorRef: 'keeper', entityRefs: ['Tool'] }, after: undefined });
  assert.deepEqual(club(gone), ['page:lendings', 'page:shelf', 'web.lendings.lend', 'web.shelf.retire', 'event.lendingLate']);
});

void test('the phrase of a reading alone reaches who cites it, by the from or by the basis', () => {
  const phrase = tool({ ...CAPABILITIES, 'locate.byText': 'Finds by text and code.' });
  assert.deepEqual(club(phrase), ['page:shelf', 'web.shelf.look']);
  const bare = clubAnswer('event.seen', ['Tool.code'], [], ['ontology.Tool.capabilities.locate.byText']);
  assert.deepEqual(planTouchedBy(planAnswerCites(bare), [phrase], CLUB), ['changed entity:Tool']);
  // The other planner gives the `from` of an action with no screen as a place, as it is written.
  assert.deepEqual(planTouchedBy({ entities: ['Tool'], places: ['Tool.locate.byText'] }, [phrase], CLUB), ['changed entity:Tool']);
});

void test('anything changed with the phrase of a reading keeps the reach by the entity', () => {
  const phrase = 'Finds by text and code.';
  assert.deepEqual(club(tool({ ...CAPABILITIES, 'locate.byText': phrase, update: 'Changes all of it.' })), EVERY);
  assert.deepEqual(club(tool({ ...CAPABILITIES, 'locate.byText': phrase }, { retentionDays: 30 })), EVERY);
  const phraseOnly = tool({ ...CAPABILITIES, 'locate.byText': phrase });
  assert.deepEqual(club(phraseOnly, change('field', 'Tool.code', { entity: 'Tool' })), EVERY);
});

void test('an entity whose only change is the rules list reaches as the rules that entered and left', () => {
  const entered = change('entity', 'Loan', {
    entity: 'Loan',
    before: { entityId: 'Loan', rules: ['oneLoan'] },
    after: { entityId: 'Loan', rules: ['oneLoan', 'fresh'] },
  });
  const withFresh = {
    entities: [
      { schemaVersion: '2026-09-15-ns5-ontology-v3', entityId: 'Loan', rules: ['oneLoan', 'fresh'], transitions: [] },
      { schemaVersion: '2026-09-15-ns5-ontology-v3', entityId: 'Book', rules: [], transitions: [{ transitionId: 'retire', ruleRefs: ['notLent'] }] },
    ],
  } as unknown as L4PlanSources;
  assert.deepEqual(planTouchedBy(planPageCites(PAGE), [entered], withFresh), ['added rule:fresh']);
  assert.deepEqual(planTouchedBy(planPageCites(PAGE), [entered], withFresh, false), []);
  const left = change('entity', 'Loan', {
    entity: 'Loan',
    before: { entityId: 'Loan', rules: ['oneLoan'] },
    after: { entityId: 'Loan', rules: [] },
  });
  assert.deepEqual(reached([left]), []);
  assert.deepEqual(reached([left], PAGE, ['oneLoan']), ['removed rule:oneLoan']);
});

void test('with no actors on the item, a grant reaches as before: by the entity alone', () => {
  assert.deepEqual(planTouchedBy(planAnswerCites(clubAnswer('web.x.y', ['Tool.code'], [])), [grant('deskWork', KEEPER, MEMBER)], CLUB),
    ['changed grant:deskWork']);
});

void test('a grant with no actorRef before or now reaches by the entity, the table too', () => {
  const nobody = grant('unnamed', { entityRefs: ['Tool'] }, { entityRefs: ['Tool'], disclosure: ['Tool.price'] });
  assert.deepEqual(club(nobody), EVERY);
});

void test('a screen that names no field is still reached by the entity of a changed field', () => {
  const page = planPageCites({ pageId: 'board', shows: [{ entity: 'Loan', fields: [] }], does: [] } as unknown as PlanPageDraft);
  assert.equal(page.fields, undefined);
});

const LOOK: PlanPageDraft = {
  ...PAGE,
  shows: [{ entity: 'Loan', fields: ['Loan.dueDate'] }, { entity: 'Book', fields: ['Book.title'] }],
  does: [{
    actionId: 'look', kind: 'see', from: ['Loan.read'], steps: [],
    informs: [{ field: 'Loan.code', required: false }, { field: null, what: 'a period', required: false }],
    order: ['Loan.dueDate'],
  }],
};

const lookFields = (): string[] => planActionFields(LOOK, LOOK.does[0], from => from.startsWith('Loan.') ? ['Loan'] : []);

function answerOf(writes: string[], reads: string[] = [], basis: string[] = []): PlanAnswer {
  return { answerId: 'web.loans.look', kind: 'see', answer: 'can', basis, does: 'It.', reads, writes };
}

function fieldOf(entityPath: string): L4DiffItem {
  return change('field', entityPath, { entity: entityPath.split('.')[0] });
}

void test('the fields an action asks, orders and, on a see, shows, once', () => {
  assert.deepEqual(lookFields(), ['Loan.code', 'Loan.dueDate']);
  const doing = { ...LOOK.does[0], kind: 'do' as const };
  assert.deepEqual(planActionFields(LOOK, doing, () => ['Loan', 'Book']), ['Loan.code', 'Loan.dueDate']);
});

void test('a field the action shows, asks, orders or cites reaches it; another of the same entity does not', () => {
  const cited = planAnswerCites(
    answerOf(['Copy'], ['Book'], ['ontology.Loan.member', 'ontology.Loan.capabilities.open', 'ontology.Loan.transitions.close', 'workflows.remind.send']),
    ['Loan.read'],
    undefined,
    lookFields(),
  );
  assert.deepEqual(cited.fields, ['Loan.code', 'Loan.dueDate', 'Loan.member', 'Copy']);
  const hit = (path: string): boolean => planTouchedBy(cited, [fieldOf(path)], SOURCES).length === 1;
  assert.equal(hit('Loan.dueDate'), true);
  assert.equal(hit('Loan.code'), true);
  assert.equal(hit('Loan.member'), true);
  assert.equal(hit('Loan.member.name'), true);
  assert.equal(hit('Loan.fine'), false);
  assert.equal(hit('Copy.note'), true);
  assert.equal(hit('Book.title'), false);
});

void test('a do that shows nothing is reached by the entity it writes', () => {
  const doing: PlanAction = { ...LOOK.does[0], kind: 'do', informs: [], order: [] };
  const cited = planAnswerCites(answerOf(['Loan'], ['Book']), ['Loan.create'], undefined, planActionFields(LOOK, doing, () => ['Loan']));
  assert.deepEqual(cited.fields, ['Loan']);
  assert.deepEqual(planTouchedBy(cited, [fieldOf('Loan.fine')], SOURCES), ['changed field:Loan.fine']);
  assert.deepEqual(planTouchedBy(cited, [fieldOf('Book.title')], SOURCES), []);
});

void test('an empty field list still reaches by the entity, and no fourth argument is the result of today', () => {
  const bare = answerOf([], ['Book']);
  const empty = planAnswerCites(bare, ['Loan.read'], undefined, []);
  assert.equal(empty.fields, undefined);
  assert.deepEqual(planTouchedBy(empty, [fieldOf('Book.title')], SOURCES), ['changed field:Book.title']);
  const answer = answerOf([], ['Book'], ['ontology.Book.title']);
  const today = planAnswerCites(answer, ['Loan.read']);
  assert.equal(today.fields, undefined);
  assert.deepEqual(Object.keys(today), ['entities', 'places']);
  assert.deepEqual(today, planAnswerCites(answer, ['Loan.read']));
  assert.deepEqual(planTouchedBy(today, [fieldOf('Book.fine')], SOURCES), ['changed field:Book.fine']);
});

