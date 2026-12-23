/// <mls fileReference="_102035_/l2/solution/plan/check.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { isReadOnlyCapability } from '/_102035_/l2/solution/plan/capabilities.js';
import { changedPlanActions } from '/_102035_/l2/solution/plan/changed.js';
import {
  checkBackendPlan,
  checkFrontendPlan,
  planBroughtEntities,
  L4_PLAN_WARN_AFTER_ONE_RETURN,
  L4_PLAN_WARN_ONLY,
  type L4PlanIssue,
  type L4PlanSources,
} from '/_102035_/l2/solution/plan/check.js';
import type { FrontendPlanDraft, PlanAction, PlanAnswer, PlanPageDraft } from '/_102035_/l2/solution/plan/types.js';
import type { Ns5AccessActor, Ns5JourneyStep, Ns5OntologyAnyEntity, Ns5OntologyEntityV3 } from '/_102035_/l2/solution/types.js';

const MODULE = 'townLibrary';
const SCHEMA = '2026-09-17-ns5-ontology-v3.1';

const book: Ns5OntologyEntityV3 = {
  schemaVersion: SCHEMA,
  moduleName: MODULE,
  entityId: 'Book',
  kind: 'entity',
  class: 'core',
  title: 'Book',
  description: 'A copy on the shelves.',
  displayField: 'title',
  storage: { target: 'moduleDatabase', table: 'book' },
  record: {
    fields: {
      id: { type: 'uuid', required: true, derived: true, description: 'Identity.' },
      version: { type: 'integer', required: true, derived: true, description: 'Version.' },
      title: { type: 'string', required: true, description: 'Title.' },
      status: { type: 'string', required: true, filledBy: 'module', description: 'Where it is.' },
      details: {
        type: 'object',
        required: true,
        description: 'The rest.',
        fields: {
          price: { type: 'money', description: 'What it cost.' },
          timesLent: { type: 'integer', derived: true, description: 'Counted.' },
        },
      },
    },
  },
  lifecycleStates: [{ state: 'available', reachedBy: 'command' }, { state: 'withdrawn', reachedBy: 'actor' }],
  transitions: [
    { transitionId: 'withdraw', from: ['available'], to: 'withdrawn', by: ['librarian'], description: 'Takes it off the shelves.' },
    { transitionId: 'reshelve', from: ['withdrawn'], to: 'available', by: [], description: 'Owned by a process.' },
  ],
  relationships: {},
  capabilities: {
    'create': 'Adds a book.',
    'update': 'Corrects a book.',
    'delete': 'Removes a book.',
    'transition': 'Moves a book.',
    'read.byId': 'Reads one.',
    'locate.byTitle': 'Finds by title.',
    'count': 'Counts.',
  },
  rules: ['lentBookStays'],
};

const member: Ns5OntologyEntityV3 = {
  schemaVersion: SCHEMA,
  moduleName: MODULE,
  entityId: 'Member',
  kind: 'role',
  subtype: 'Person',
  roleTag: 'townLibrary.Member',
  source: '/_102034_/l4/ontology/mdm.defs.ts',
  title: 'Member',
  description: 'Who borrows.',
  displayField: 'details.identification.name',
  record: {
    fields: {
      id: { type: 'uuid', required: true, filledBy: 'platform', description: 'Identity.' },
      version: { type: 'integer', required: true, filledBy: 'platform', description: 'Version.' },
      details: {
        type: 'object',
        required: true,
        description: 'The document.',
        fields: {
          identification: {
            type: 'object',
            required: true,
            description: 'Who.',
            fields: { name: { type: 'string', required: true, description: 'Name.' } },
          },
        },
      },
    },
  },
  relationships: {},
  capabilities: { 'register.createOrAttach': 'Registers.', 'locate.users': 'Finds people.' },
  rules: [],
};

const actor = (actorId: string): Ns5AccessActor => ({ actorId, kind: 'internal', origin: 'named', title: actorId, description: actorId });
const step = (stepId: string, kind: Ns5JourneyStep['kind'], entity: string, effect?: Ns5JourneyStep['effect']): Ns5JourneyStep =>
  ({ stepId, kind, entity, title: stepId, description: stepId, ...(effect ? { effect } : {}) });

function journey(journeyId: string, steps: Ns5JourneyStep[]): L4PlanSources['journeys'][number] {
  return {
    schemaVersion: '2026-09-10-ns5-journey-v1',
    journeyId,
    business: { actorRef: 'librarian', title: journeyId, goal: journeyId, entry: { mode: 'coldStart' }, steps, outcome: { statement: '', evidence: [] } },
  };
}

function sources(entities: Ns5OntologyAnyEntity[] = [book, member]): L4PlanSources {
  return {
    access: {
      schemaVersion: '2026-09-12-ns5-access-v3',
      moduleName: MODULE,
      actors: [actor('librarian'), actor('reader')],
      grants: [
        {
          grantId: 'librarianKeeps', actorRef: 'librarian', title: 'Keeps', description: 'Keeps.', entityRefs: ['Book', 'Member'],
          dataScope: { mode: 'organization', description: 'All.' }, disclosure: { mode: 'fullRecord', description: 'All.' },
        },
        {
          grantId: 'readerConsults', actorRef: 'reader', title: 'Consults', description: 'Consults.', entityRefs: ['Book'],
          dataScope: { mode: 'public', description: 'All.' },
          disclosure: { mode: 'fieldsOnly', allowedFields: ['Book.title', 'Book.status'], deniedFields: ['Book.details.price'], description: 'Shelf.' },
        },
      ],
    },
    rules: { schemaVersion: '2026-09-16-ns5-rules-v2', moduleName: MODULE, rules: { lentBookStays: 'A lent book stays.' } },
    journeys: [
      journey('keepBooks', [
        step('find', 'locate', 'Book'),
        step('add', 'act', 'Book', 'create'),
        step('withdraw', 'act', 'Book', 'transition'),
        step('enrol', 'act', 'Member', 'create'),
      ]),
      journey('gettingStartedBooks', [step('learn', 'explain', 'Book'), step('first', 'act', 'Book', 'create')]),
    ],
    entities,
    workflows: {
      schemaVersion: '2026-09-17-ns5-workflows-v3',
      moduleName: MODULE,
      processes: [{
        processId: 'returns', title: 'Returns', description: 'Returns.', trigger: { kind: 'scheduled', schedule: 'daily' },
        tasks: [{ taskId: 'remind', kind: 'mechanical', entityRef: 'Book', effect: 'update', next: [], description: 'Remind.' }],
      }],
      journeyDecisions: [],
    },
    integration: {
      schemaVersion: '2026-11-20-ns5-integration-v5',
      moduleName: MODULE,
      inbound: [{ id: 'donationArrived', kind: 'event', description: 'A donation.', entityRefs: ['Book'] }],
      outbound: [{ id: 'bookAdded', kind: 'event', description: 'A new book.', entityRefs: ['Book'] }],
      plugins: [],
      connections: [
        { connectionId: 'mail', operationId: 'receive', direction: 'serve', usedBy: [], description: 'Mail in.' },
        { connectionId: 'mail', operationId: 'send', direction: 'call', usedBy: [], description: 'Mail out.' },
      ],
    },
  };
}

function act(actionId: string, kind: PlanAction['kind'], actors: string[], from: string, steps: string[] = [], fields: string[] = []): PlanAction {
  return {
    actionId, kind, act: actionId, actors, from: [from], steps,
    informs: fields.map(field => ({ what: field, field, required: true })),
    expects: 'The list shows it.',
  };
}

function good(): FrontendPlanDraft {
  const books: PlanPageDraft = {
    pageId: 'books', label: 'Books', description: 'The shelves.', icon: 'book', actors: ['librarian', 'reader'],
    help: ['gettingStartedBooks'],
    shows: [{ what: 'The books', entity: 'Book', fields: ['Book.title', 'Book.status'] }],
    does: [
      {
        ...act('seeBooks', 'see', ['librarian', 'reader'], 'Book.locate.byTitle', ['keepBooks.find']),
        informs: [{ what: 'Part of the title', field: null, required: false }],
      },
      act('addBook', 'do', ['librarian'], 'Book.create', ['keepBooks.add'], ['Book.title']),
      act('fixBook', 'do', ['librarian'], 'Book.update', [], ['Book.id', 'Book.details.price']),
      act('withdrawBook', 'do', ['librarian'], 'Book.withdraw', ['keepBooks.withdraw'], ['Book.id']),
    ],
  };
  const members: PlanPageDraft = {
    pageId: 'members', label: 'Members', description: 'Who borrows.', icon: 'users', actors: ['librarian'], help: [],
    shows: [{ what: 'The members', entity: 'Member', fields: ['Member.details.identification.name'] }],
    does: [
      act('seeMembers', 'see', ['librarian'], 'Member.locate.users'),
      act('enrol', 'do', ['librarian'], 'Member.register.createOrAttach', ['keepBooks.enrol'], ['Member.details.identification.name']),
    ],
  };
  return { pages: [books, members], withoutScreen: [{ from: 'Book.delete', why: 'A lent book stays on record.' }] };
}

function broken(change: (plan: FrontendPlanDraft) => void): L4PlanIssue[] {
  const plan = good();
  change(plan);
  return checkFrontendPlan(plan, sources());
}

const codes = (issues: L4PlanIssue[]): string[] => issues.map(item => item.code);
const actionOf = (plan: FrontendPlanDraft, actionId: string): PlanAction =>
  plan.pages.flatMap(page => page.does).find(item => item.actionId === actionId)!;

const answerIds = [
  'web.books.seeBooks', 'web.books.addBook', 'web.books.fixBook', 'web.books.withdrawBook',
  'web.members.seeMembers', 'web.members.enrol',
  'event.bookAdded', 'arrival.donationArrived', 'arrival.mail.receive', 'process.returns.remind',
];

function answer(answerId: string, basis: string[] = ['ontology.Book.capabilities.create']): PlanAnswer {
  return { answerId, kind: 'do', answer: 'can', basis, does: 'Does it.', refuses: [], reads: [], writes: [] };
}

function backend(answers: PlanAnswer[]): L4PlanIssue[] {
  return checkBackendPlan({ frontend: 'web', pages: good().pages, answers }, sources());
}

void test('check.ts reads no file', () => {
  const source = readFileSync(new URL('./check.ts', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.equal(/from 'node:|solution\/fs\.js|plan\/files\.js|\bmls\./.test(source), false);
});

void test('a plan that fits the L4 has no issue, and the check changes nothing', () => {
  const plan = good();
  assert.deepEqual(checkFrontendPlan(plan, sources()), []);
  assert.deepEqual(plan, good());
  assert.deepEqual(backend(answerIds.map(id => answer(id))), []);
});

void test('1: what is cited exists in the L4, and the message says what would', () => {
  const from = broken(plan => { actionOf(plan, 'seeBooks').from = ['Book.locate.byColor']; });
  assert.deepEqual(codes(from), ['L4PLAN_UNKNOWN_FROM', 'L4PLAN_SHOWS_WITHOUT_SEE']);
  assert.match(from[0].message, /'Book\.locate\.byColor'.*Book\.locate\.byTitle/);
  assert.equal(from[0].where, 'pages[books].does[seeBooks]');

  const field = broken(plan => { plan.pages[0].shows[0].fields.push('Book.colour'); });
  assert.deepEqual(codes(field), ['L4PLAN_UNKNOWN_FIELD']);
  assert.match(field[0].message, /Book\.title/);

  assert.deepEqual(codes(broken(plan => { actionOf(plan, 'fixBook').steps = ['keepBooks.paint']; })), ['L4PLAN_UNKNOWN_STEP']);
  assert.deepEqual(codes(broken(plan => { plan.pages[1].actors.push('visitor'); })), ['L4PLAN_UNKNOWN_ACTOR']);
  assert.deepEqual(codes(broken(plan => { plan.pages[1].shows.push({ what: 'x', entity: 'Shelf', fields: [] }); })), ['L4PLAN_UNKNOWN_ENTITY']);
  assert.deepEqual(codes(broken(plan => { plan.withoutScreen.push({ from: 'Book.burn', why: 'No.' }); })), ['L4PLAN_UNKNOWN_FROM']);

  const generic = broken(plan => { actionOf(plan, 'withdrawBook').from = ['Book.transition']; });
  assert.deepEqual(codes(generic), ['L4PLAN_UNKNOWN_FROM', 'L4PLAN_NO_PLACE']);
  assert.match(generic[0].message, /Book\.withdraw/);
});

void test('1: basis of an answer and of an offer', () => {
  const valid = [
    'ontology.Book', 'ontology.Book.details.price', 'ontology.Book.capabilities.locate.byTitle', 'ontology.Book.transitions.withdraw',
    'journeys.keepBooks.add', 'rules.lentBookStays', 'access.librarianKeeps', 'workflows.returns.remind',
    'integration.outbound.bookAdded', 'integration.inbound.donationArrived', 'integration.connections.mail.receive',
  ];
  const offered = (id: string): PlanAnswer => ({ ...answer(id), offers: [{ text: 'Search by the start of the title.', basis: ['ontology.Book.title'] }] });
  assert.deepEqual(backend(answerIds.map((id, index) => index ? offered(id) : answer(id, valid))), []);

  const wrong = backend(answerIds.map((id, index) => answer(id, index ? undefined : ['rules.noNoise'])));
  assert.deepEqual(codes(wrong), ['L4PLAN_UNKNOWN_BASIS']);
  assert.match(wrong[0].message, /rules\.lentBookStays/);

  for (const basis of ['ontology.Book.capabilities.sortByColour', 'platform.locate.byName']) {
    const issues = backend(answerIds.map((id, index) => index ? answer(id) : { ...answer(id), offers: [{ text: 'Sort.', basis: [basis] }] }));
    assert.deepEqual(codes(issues), ['L4PLAN_UNKNOWN_BASIS'], basis);
    assert.equal(issues[0].where, 'answers[web.books.seeBooks].offers');
  }
});

void test('a do action cites exactly one writing capability or transition', () => {
  const two = broken(plan => { actionOf(plan, 'addBook').from = ['Book.create', 'Book.update']; });
  assert.deepEqual(codes(two), ['L4PLAN_DO_FROM']);
  assert.deepEqual(codes(broken(plan => { actionOf(plan, 'fixBook').from = []; })), ['L4PLAN_DO_FROM', 'L4PLAN_NO_PLACE']);
  const reading = broken(plan => { actionOf(plan, 'fixBook').from = ['Book.count']; });
  assert.deepEqual(codes(reading), ['L4PLAN_DO_FROM', 'L4PLAN_NO_PLACE']);
  assert.match(reading[0].message, /Book\.update/);
});

void test('a repeated id is named', () => {
  assert.deepEqual(codes(broken(plan => { plan.pages[1].does.push(actionOf(plan, 'seeMembers')); })), ['L4PLAN_DUPLICATE_ID']);
  assert.deepEqual(codes(broken(plan => { plan.pages.push({ ...plan.pages[1], does: [...plan.pages[1].does] }); })), ['L4PLAN_DUPLICATE_ID']);
});

void test('2: access to the entities of the actions', () => {
  const issues = broken(plan => {
    const enrol = actionOf(plan, 'enrol');
    enrol.actors = ['librarian', 'reader'];
    enrol.informs = [];
  });
  assert.deepEqual(codes(issues), ['L4PLAN_ENTITY_NO_ACCESS']);
  assert.match(issues[0].message, /'reader' has no access to 'Member'.*librarian/);
});

void test('2: no field shown or informed is denied to who uses it', () => {
  const shown = broken(plan => { plan.pages[0].shows[0].fields.push('Book.details.price'); });
  assert.deepEqual(codes(shown), ['L4PLAN_FIELD_DENIED']);
  assert.match(shown[0].message, /'Book\.details\.price' to 'reader'.*Book\.title/);

  // The whole branch carries the denied field with it.
  assert.deepEqual(codes(broken(plan => { plan.pages[0].shows[0].fields.push('Book.details'); })), ['L4PLAN_FIELD_DENIED']);

  const informed = broken(plan => { actionOf(plan, 'seeBooks').informs = [{ what: 'Price', field: 'Book.details.price', required: false }]; });
  assert.deepEqual(codes(informed), ['L4PLAN_FIELD_DENIED']);
});

void test('2: an actor who only has aggregates is stopped by what is denied, not by the mode', () => {
  const l4 = sources();
  l4.access.grants[1].disclosure = { mode: 'aggregateOnly', deniedFields: ['Book.details.price'], description: 'Totals.' };
  assert.deepEqual(checkFrontendPlan(good(), l4), []);
  const plan = good();
  plan.pages[0].shows[0].fields.push('Book.details.price');
  assert.deepEqual(codes(checkFrontendPlan(plan, l4)), ['L4PLAN_FIELD_DENIED']);
});

void test('3: what the system calculates or fills is not informed', () => {
  for (const field of ['Book.status', 'Book.details.timesLent', 'Book.version']) {
    const issues = broken(plan => { actionOf(plan, 'fixBook').informs.push({ what: field, field, required: false }); });
    assert.deepEqual(codes(issues), ['L4PLAN_INFORM_NOT_PERSON'], field);
    assert.match(issues[0].message, /Book\.title/);
  }
  const platform = broken(plan => { actionOf(plan, 'enrol').informs.push({ what: 'v', field: 'Member.version', required: false }); });
  assert.deepEqual(codes(platform), ['L4PLAN_INFORM_NOT_PERSON']);
});

void test('3: a see action is searched by what the system filled, still only with what its actor sees', () => {
  const fields = ['Book.status', 'Book.details.timesLent', 'Book.version'];
  const informing = (actors: string[], field: string) => (plan: FrontendPlanDraft): void => {
    plan.pages[0].does.push(act('findBooks', 'see', actors, 'Book.locate.byTitle', [], [field]));
  };
  for (const field of fields) assert.deepEqual(broken(informing(['librarian'], field)), [], field);
  assert.deepEqual(broken(plan => { actionOf(plan, 'seeMembers').informs = [{ what: 'v', field: 'Member.version', required: false }]; }), []);
  assert.deepEqual(codes(broken(informing(['reader'], 'Book.details.price'))), ['L4PLAN_FIELD_DENIED']);
  assert.deepEqual(codes(broken(informing(['librarian'], 'Book.colour'))), ['L4PLAN_UNKNOWN_FIELD']);
});

void test('4: the by of the transition includes the actor of the action', () => {
  const issues = broken(plan => {
    const withdraw = actionOf(plan, 'withdrawBook');
    withdraw.actors = ['librarian', 'reader'];
    withdraw.informs = [];
  });
  assert.deepEqual(codes(issues), ['L4PLAN_TRANSITION_ACTOR']);
  assert.match(issues[0].message, /'reader'.*librarian/);

  // A transition owned by a process is nobody's act.
  assert.deepEqual(codes(broken(plan => { actionOf(plan, 'withdrawBook').from = ['Book.reshelve']; })), ['L4PLAN_TRANSITION_ACTOR', 'L4PLAN_NO_PLACE']);
});

void test('5: a writing capability, a transition with by and a business act step need a place or a reason', () => {
  const placesOf = (issues: L4PlanIssue[]): string[] => issues.filter(item => item.code === 'L4PLAN_NO_PLACE').map(item => item.where);

  assert.deepEqual(placesOf(broken(plan => { plan.withoutScreen = []; })), ['Book.delete']);
  assert.deepEqual(placesOf(broken(plan => { plan.withoutScreen[0].why = '  '; })), ['Book.delete']);
  assert.deepEqual(
    placesOf(broken(plan => { plan.pages[0].does = plan.pages[0].does.filter(item => item.actionId !== 'withdrawBook'); })),
    ['Book.withdraw', 'keepBooks.withdraw'],
  );
  assert.deepEqual(placesOf(broken(plan => { actionOf(plan, 'addBook').steps = []; })), ['keepBooks.add']);
  assert.deepEqual(broken(plan => {
    actionOf(plan, 'addBook').steps = [];
    plan.withoutScreen.push({ from: 'keepBooks.add', why: 'Arrives by donation.' });
  }), []);

  // A capability the list does not know needs a place: it does not vanish.
  const known = { ...book, capabilities: { ...book.capabilities, 'townLibrary.printLabel': 'Prints a label.' } };
  assert.deepEqual(placesOf(checkFrontendPlan(good(), sources([known, member]))), ['Book.townLibrary.printLabel']);
  assert.equal(L4_PLAN_WARN_AFTER_ONE_RETURN.has('L4PLAN_NO_PLACE'), true);
});

void test('5: the list of what only reads', () => {
  const reading = ['read.byId', 'locate.users', 'aggregate.byMonth', 'count', 'listByForeignKey', 'listLinks', 'uniqueKey',
    'transaction', 'sequence.next', 'audit', 'statusHistory.read', 'rebuild', 'config.kv', 'accessRequest.read'];
  for (const id of reading) assert.equal(isReadOnlyCapability(id), true, id);
  for (const id of ['create', 'edit.moduleNamespace', 'accessRequest.resolve', 'townLibrary.printLabel', 'counting']) {
    assert.equal(isReadOnlyCapability(id), false, id);
  }
});

void test('6: of the five kinds of process task, only mechanical, llm and alert ask for an answer', () => {
  const l4 = sources();
  l4.workflows.processes[0].tasks = (['mechanical', 'llm', 'alert', 'human', 'wait'] as const)
    .map(kind => ({ taskId: `${kind}Step`, kind, next: [], description: kind }));
  const others = answerIds.filter(id => !id.startsWith('process.'));
  const run = (ids: string[]): L4PlanIssue[] =>
    checkBackendPlan({ frontend: 'web', pages: good().pages, answers: ids.map(id => answer(id)) }, l4);
  const asked = ['process.returns.mechanicalStep', 'process.returns.llmStep', 'process.returns.alertStep'];

  assert.deepEqual(run(others).map(item => [item.code, item.where]), asked.map(id => ['L4PLAN_UNANSWERED', `answers[${id}]`]));
  assert.deepEqual(run([...others, ...asked]), []);
  for (const id of ['process.returns.humanStep', 'process.returns.waitStep']) {
    assert.deepEqual(codes(run([...others, ...asked, id])), ['L4PLAN_ANSWER_SURPLUS'], id);
  }
});

void test('6: a process function asks for an answer, unless it receives a connection operation', () => {
  const l4 = sources();
  l4.workflows.processes[0].functions = [
    { functionId: 'sendReminders', description: 'Writes to who is late.' },
    { functionId: 'takeReply', receives: 'mail.receive', description: 'Reads the reply that arrives.' },
  ];
  const run = (ids: string[]): L4PlanIssue[] =>
    checkBackendPlan({ frontend: 'web', pages: good().pages, answers: ids.map(id => answer(id)) }, l4);

  assert.deepEqual(run(answerIds).map(item => [item.code, item.where]), [['L4PLAN_UNANSWERED', 'answers[process.returns.sendReminders]']]);
  assert.deepEqual(run([...answerIds, 'process.returns.sendReminders']), []);
  assert.deepEqual(codes(run([...answerIds, 'process.returns.sendReminders', 'process.returns.takeReply'])), ['L4PLAN_ANSWER_SURPLUS']);
});

void test('6: every action, event, arrival and process task has one answer, and no answer is left over', () => {
  for (const missing of answerIds) {
    const issues = backend(answerIds.filter(id => id !== missing).map(id => answer(id)));
    assert.deepEqual(issues.map(item => [item.code, item.where]), [['L4PLAN_UNANSWERED', `answers[${missing}]`]], missing);
  }
  // A `call` connection is not an arrival: answering it is one answer too many.
  const extra = backend([...answerIds, 'arrival.mail.send'].map(id => answer(id)));
  assert.deepEqual(codes(extra), ['L4PLAN_ANSWER_SURPLUS']);
  assert.match(extra[0].message, /arrival\.mail\.receive/);
  assert.deepEqual(codes(backend([...answerIds, 'web.books.addBook'].map(id => answer(id)))), ['L4PLAN_ANSWER_SURPLUS']);
});

void test('7: what a page shows is brought by a see action of that page', () => {
  const none = broken(plan => { plan.pages[1].does = plan.pages[1].does.filter(item => item.actionId !== 'seeMembers'); });
  assert.deepEqual(codes(none), ['L4PLAN_SHOWS_WITHOUT_SEE']);
  assert.equal(none[0].where, 'pages[members].shows');
  assert.match(none[0].message, /'Member'.*Member\.locate\.users/);

  // A see of another entity, or a see in another page, does not bring it.
  const other = broken(plan => { plan.pages[1].shows.push({ what: 'Books lent', entity: 'Book', fields: ['Book.title'] }); });
  assert.deepEqual(codes(other), ['L4PLAN_SHOWS_WITHOUT_SEE']);
});

const supplier: Ns5OntologyEntityV3 = {
  schemaVersion: SCHEMA,
  moduleName: MODULE,
  entityId: 'Supplier',
  kind: 'external',
  connectionId: 'vendor',
  title: 'Supplier',
  description: 'Who sells the books, in another system.',
  displayField: 'name',
  record: { fields: { name: { type: 'string', required: true, description: 'Name.' } } },
  relationships: {},
  capabilities: {},
  rules: [],
};

/** The library with a supplier that lives in another system. */
function outside(): L4PlanSources {
  const l4 = sources([book, member, supplier]);
  const call = { connectionId: 'vendor', direction: 'call' as const, description: 'x', entityRefs: ['Supplier'] };
  return {
    ...l4,
    access: {
      ...l4.access,
      grants: [...l4.access.grants, {
        grantId: 'librarianBuys', actorRef: 'librarian', title: 'Buys', description: 'Buys.', entityRefs: ['Supplier'],
        dataScope: { mode: 'organization', description: 'All.' }, disclosure: { mode: 'fullRecord', description: 'All.' },
      }],
    },
    journeys: [...l4.journeys, journey('buyBooks', [step('pick', 'locate', 'Supplier'), step('order', 'act', 'Supplier', 'create')])],
    integration: {
      ...l4.integration,
      connections: [
        { ...call, operationId: 'listSuppliers', usedBy: ['buyBooks.pick'], effect: 'list' },
        { ...call, operationId: 'placeOrder', usedBy: ['buyBooks.order'], effect: 'create', entityRefs: ['Supplier', 'Loan'] },
      ],
    },
  };
}

function buying(): FrontendPlanDraft {
  const plan = good();
  plan.pages.push({
    pageId: 'orders', label: 'Orders', description: 'What to buy.', icon: 'truck', actors: ['librarian'], help: [],
    shows: [{ what: 'The suppliers', entity: 'Supplier', fields: ['Supplier.name'] }],
    does: [
      act('seeSuppliers', 'see', ['librarian'], 'vendor.listSuppliers'),
      act('order', 'do', ['librarian'], 'vendor.placeOrder'),
    ],
  });
  return plan;
}

const buyingCheck = (change: (plan: FrontendPlanDraft) => void): L4PlanIssue[] => {
  const plan = buying();
  change(plan);
  return checkFrontendPlan(plan, outside());
};

void test('an entity outside the module is read and written by the operation of its connection', () => {
  // The page shows it (check 7), and the two journey steps of `usedBy` have their place.
  assert.deepEqual(checkFrontendPlan(buying(), outside()), []);

  const noRead = buyingCheck(plan => { plan.pages[2].does.shift(); });
  assert.deepEqual(codes(noRead), ['L4PLAN_SHOWS_WITHOUT_SEE']);
  assert.match(noRead[0].message, /vendor\.listSuppliers/);

  const noOrder = buyingCheck(plan => { plan.pages[2].does.pop(); });
  assert.deepEqual(noOrder.map(item => `${item.code} ${item.where}`), ['L4PLAN_NO_PLACE buyBooks.order']);

  const doReads = buyingCheck(plan => { plan.pages[2].does[1].from = ['vendor.listSuppliers']; });
  assert.ok(codes(doReads).includes('L4PLAN_DO_FROM'));
  assert.match(doReads[0].message, /vendor\.placeOrder/);

  const seeWrites = buyingCheck(plan => { plan.pages[2].does[0].from = ['vendor.placeOrder']; });
  assert.deepEqual(codes(seeWrites), ['L4PLAN_UNKNOWN_FROM']);
  assert.match(seeWrites[0].message, /lists or reads/);

  const denied = buyingCheck(plan => {
    plan.pages[2].actors = ['reader'];
    plan.pages[2].shows = [];
    for (const action of plan.pages[2].does) action.actors = ['reader'];
  });
  assert.deepEqual(codes(denied), ['L4PLAN_ENTITY_NO_ACCESS', 'L4PLAN_ENTITY_NO_ACCESS']);
});

void test('pageId and actionId are lowerCamel: they become an answerId and a file name', () => {
  const issues = broken(plan => {
    plan.pages[1].pageId = 'Members.list';
    actionOf(plan, 'enrol').actionId = 'enrol-member';
  });
  assert.deepEqual(codes(issues), ['L4PLAN_ID_FORMAT', 'L4PLAN_ID_FORMAT']);
  assert.match(issues[0].message, /pageId 'Members\.list'.*\^\[a-z\]\[A-Za-z0-9\]\*\$/);
  assert.match(issues[1].message, /actionId 'enrol-member'/);
});

/** A loan points to a copy, the copy to its shelf; the shelf does not point back with a key of its own. */
function linked(): L4PlanSources {
  const table = (entityId: string, relationships: Ns5OntologyEntityV3['relationships']): Ns5OntologyEntityV3 => ({
    ...book, entityId, title: entityId, lifecycleStates: [], transitions: [], rules: [],
    capabilities: { 'read.byId': 'Reads one.' }, relationships,
  });
  const link = (to: string, via: string, cardinality: 'N:1' | '1:N' | '1:1', direction?: 'to') =>
    ({ relationshipId: `${to}Link`, to, via, mode: 'fk' as const, cardinality, title: to, ...(direction ? { direction } : {}) });
  const l4 = sources([
    book,
    member,
    table('Loan', { copy: link('Copy', 'Loan.copyId', 'N:1'), receipt: link('Receipt', 'Loan.receiptId', '1:1', 'to') }),
    table('Copy', { shelf: link('Shelf', 'Copy.shelfId', 'N:1'), loans: link('Loan', 'Loan.copyId', '1:N'), owner: link('Person', 'Copy.ownerId', 'N:1') }),
    table('Shelf', { copies: link('Copy', 'Copy.shelfId', '1:N', 'to') }),
    table('Receipt', { loan: link('Loan', 'Loan.receiptId', '1:1') }),
  ]);
  l4.integration.connections = [{
    connectionId: 'catalog', operationId: 'lookup', direction: 'call', effect: 'read', entityRefs: ['Loan'], usedBy: [], description: 'Looks up.',
  }];
  return l4;
}

const lending = (shows: string[], from: string[], kind: PlanAction['kind'] = 'see'): PlanPageDraft => ({
  pageId: 'desk', label: 'Desk', description: 'The counter.', icon: 'book', actors: ['librarian'], help: ['gettingStartedBooks'],
  shows: shows.map(entity => ({ what: entity, entity, fields: [`${entity}.title`] })),
  does: from.map((ref, index) => act(`act${index}`, kind, ['librarian'], ref)),
});

const unread = (page: PlanPageDraft): L4PlanIssue[] =>
  checkFrontendPlan({ pages: [page], withoutScreen: [] }, linked()).filter(item => item.code === 'L4PLAN_SHOWS_WITHOUT_SEE');

void test('a from brings its entities and the ones their records point to, one hop, told by the via', () => {
  const brought = planBroughtEntities(linked());
  assert.deepEqual(brought('Loan.read.byId'), ['Loan', 'Copy', 'Receipt']);
  assert.deepEqual(brought('Copy.read.byId'), ['Copy', 'Shelf']);
  assert.deepEqual(brought('Shelf.read.byId'), ['Shelf']);
  assert.deepEqual(brought('Receipt.read.byId'), ['Receipt']);
  assert.deepEqual(brought('catalog.lookup'), ['Loan', 'Copy', 'Receipt']);
  assert.deepEqual(brought('Loan.fly'), []);
});

void test('a shown record that a read one points to needs no action of its own; further or the other way, it does', () => {
  assert.deepEqual(unread(lending(['Loan', 'Copy'], ['Loan.read.byId'])), []);
  assert.deepEqual(unread(lending(['Copy'], ['catalog.lookup'])), []);

  const twoHops = unread(lending(['Shelf'], ['Loan.read.byId']));
  assert.equal(twoHops.length, 1);
  assert.match(twoHops[0].message, /a 'see' action that reads 'Shelf', or one that reads a record that points to it/);
  assert.match(twoHops[0].message, /Records that point to it: Copy \(by Copy\.shelfId\)\./);
  assert.match(twoHops[0].message, /Reading ones: Copy\.read\.byId, Shelf\.read\.byId\./);

  // The key is on the loan: reading the copy does not bring its loans.
  assert.equal(unread(lending(['Loan'], ['Copy.read.byId'])).length, 1);
  assert.equal(unread(lending(['Copy'], ['Shelf.read.byId'])).length, 1);
  // Only reading brings.
  assert.equal(unread(lending(['Copy'], ['Loan.read.byId'], 'do')).length, 1);
});

void test('what a page shows of a pointed record changes the action that reads who points to it', () => {
  const changed = (before: PlanPageDraft, entity: string): string[] => {
    const after = { ...before, shows: before.shows.map(row => row.entity === entity ? { ...row, fields: [...row.fields, `${entity}.id`] } : row) };
    return changedPlanActions([before], [after], 'web', planBroughtEntities(linked()));
  };
  const page = lending(['Loan', 'Copy', 'Shelf'], ['Loan.read.byId', 'Shelf.read.byId', 'catalog.lookup']);
  assert.deepEqual(changed(page, 'Copy'), ['web.desk.act0', 'web.desk.act2']);
  assert.deepEqual(changed(page, 'Shelf'), ['web.desk.act1']);
});

const helpIssues = (change: (plan: FrontendPlanDraft) => void): L4PlanIssue[] =>
  broken(change).filter(item => item.code.includes('HELP'));
const pageOf = (plan: FrontendPlanDraft, pageId: string): PlanPageDraft => plan.pages.find(page => page.pageId === pageId)!;

void test('each onboarding journey is in the help of one page its actor uses', () => {
  const missing = helpIssues(plan => { pageOf(plan, 'books').help = []; });
  assert.deepEqual(codes(missing), ['L4PLAN_HELP_MISSING']);
  assert.equal(missing[0].where, 'help[gettingStartedBooks]');
  assert.match(missing[0].message, /Pages of 'librarian': books, members\./);
  // A page written before the plan had the key shows no help.
  assert.deepEqual(codes(helpIssues(plan => { delete (pageOf(plan, 'books') as Partial<PlanPageDraft>).help; })), ['L4PLAN_HELP_MISSING']);

  assert.deepEqual(helpIssues(plan => {
    pageOf(plan, 'books').help = [];
    pageOf(plan, 'members').help = ['gettingStartedBooks'];
  }), []);

  const twice = helpIssues(plan => { pageOf(plan, 'members').help = ['gettingStartedBooks']; });
  assert.deepEqual(codes(twice), ['L4PLAN_HELP_REPEATED']);
  assert.match(twice[0].message, /help` of books, members/);
  assert.deepEqual(codes(helpIssues(plan => { pageOf(plan, 'books').help.push('gettingStartedBooks'); })), ['L4PLAN_HELP_REPEATED']);
});

void test('help on a page the actor does not use, or naming something else, goes back with what is valid', () => {
  const readerOnly = helpIssues(plan => {
    pageOf(plan, 'books').help = [];
    pageOf(plan, 'members').actors = ['reader'];
    pageOf(plan, 'members').help = ['gettingStartedBooks'];
  });
  assert.deepEqual(codes(readerOnly), ['L4PLAN_HELP_ACTOR']);
  assert.match(readerOnly[0].message, /who does not use page 'members'\. Pages of 'librarian': books\. Move it/);

  const l4 = sources();
  l4.journeys = [...l4.journeys, journey('aboutModule', [step('learn', 'explain', 'Book')])];
  const plan = good();
  pageOf(plan, 'members').help = ['aboutModule', 'keepBooks'];
  const other = checkFrontendPlan(plan, l4);
  assert.deepEqual(codes(other), ['L4PLAN_UNKNOWN_HELP', 'L4PLAN_UNKNOWN_HELP']);
  assert.match(other[0].message, /help 'aboutModule' .*Valid help: gettingStartedBooks\./);
  assert.equal(L4_PLAN_WARN_AFTER_ONE_RETURN.has('L4PLAN_UNKNOWN_HELP'), false);
  for (const code of ['L4PLAN_HELP_MISSING', 'L4PLAN_HELP_REPEATED', 'L4PLAN_HELP_ACTOR'] as const) {
    assert.equal(L4_PLAN_WARN_AFTER_ONE_RETURN.has(code), true, code);
    assert.equal(L4_PLAN_WARN_ONLY.has(code), false, code);
  }
});

void test('an actor with no page is only a warning, and a module with no onboarding asks for no help', () => {
  const nobody = helpIssues(plan => {
    for (const page of plan.pages) {
      page.actors = ['reader'];
      page.help = [];
    }
  });
  assert.deepEqual(codes(nobody), ['L4PLAN_HELP_NO_SCREEN']);
  assert.equal(L4_PLAN_WARN_ONLY.has(nobody[0].code), true);
  assert.equal(L4_PLAN_WARN_AFTER_ONE_RETURN.has(nobody[0].code), true);

  const l4 = sources();
  l4.journeys = l4.journeys.filter(row => row.journeyId !== 'gettingStartedBooks');
  const plan = good();
  pageOf(plan, 'books').help = [];
  assert.deepEqual(checkFrontendPlan(plan, l4), []);
});
