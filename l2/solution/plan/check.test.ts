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

type Journey = L4PlanSources['journeys'][number];

function journey(journeyId: string, steps: Ns5JourneyStep[], actorRef = 'librarian', extra: Partial<Journey> = {}): Journey {
  return {
    schemaVersion: '2026-09-10-ns5-journey-v1',
    journeyId,
    ...extra,
    business: { actorRef, title: journeyId, goal: journeyId, entry: { mode: 'coldStart' }, steps, outcome: { statement: '', evidence: [] } },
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
        step('fix', 'act', 'Book', 'update'),
        step('seeMembers', 'locate', 'Member'),
      ]),
      journey('browseBooks', [step('look', 'locate', 'Book')], 'reader'),
      journey('aboutModule', [step('learn', 'explain', 'Book')], 'librarian', { group: 'about' }),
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

function act(actionId: string, kind: PlanAction['kind'], from: string, steps: string[] = [], fields: string[] = []): PlanAction {
  return { actionId, kind, from: [from], steps, informs: fields.map(field => ({ field, required: true })) };
}

const explain = { short: 'What it is for.', more: 'How it is used.' };

function good(): FrontendPlanDraft {
  const books: PlanPageDraft = {
    pageId: 'books', label: 'Books', explain, icon: 'book', actors: ['librarian', 'reader'],
    shows: [{ entity: 'Book', fields: ['Book.title', 'Book.status'] }],
    does: [
      {
        ...act('seeBooks', 'see', 'Book.locate.byTitle', ['keepBooks.find', 'browseBooks.look']),
        informs: [{ what: 'Part of the title', field: null, required: false }],
      },
      act('addBook', 'do', 'Book.create', ['keepBooks.add'], ['Book.title']),
      act('fixBook', 'do', 'Book.update', ['keepBooks.fix'], ['Book.id', 'Book.details.price']),
      act('withdrawBook', 'do', 'Book.withdraw', ['keepBooks.withdraw'], ['Book.id']),
    ],
  };
  const members: PlanPageDraft = {
    pageId: 'members', label: 'Members', explain, icon: 'users', actors: ['librarian'],
    shows: [{ entity: 'Member', fields: ['Member.details.identification.name'] }],
    does: [
      act('seeMembers', 'see', 'Member.locate.users', ['keepBooks.seeMembers']),
      act('enrol', 'do', 'Member.register.createOrAttach', ['keepBooks.enrol'], ['Member.details.identification.name']),
    ],
  };
  return { pages: [books, members], withoutScreen: [{ from: 'Book.delete', why: 'A lent book stays on record.' }] };
}

function broken(change: (plan: FrontendPlanDraft) => void, l4: L4PlanSources = sources()): L4PlanIssue[] {
  const plan = good();
  change(plan);
  return checkFrontendPlan(plan, l4);
}

/** The library where the reader also does what `steps` say. */
function withReader(journeyId: string, steps: Ns5JourneyStep[]): L4PlanSources {
  const l4 = sources();
  l4.journeys = [...l4.journeys, journey(journeyId, steps, 'reader')];
  return l4;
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
  return { answerId, kind: 'do', answer: 'can', basis, does: 'Does it.', refuses: [], reads: ['Book', 'Member'], writes: [] };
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

  assert.deepEqual(codes(broken(plan => { actionOf(plan, 'fixBook').steps.push('keepBooks.paint'); })), ['L4PLAN_UNKNOWN_STEP']);
  assert.deepEqual(codes(broken(plan => { plan.pages[1].actors.push('visitor'); })), ['L4PLAN_UNKNOWN_ACTOR', 'L4PLAN_PAGE_ACTORS']);
  assert.deepEqual(codes(broken(plan => { plan.pages[1].shows.push({ entity: 'Shelf', fields: [] }); })), ['L4PLAN_UNKNOWN_ENTITY']);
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
    enrol.steps.push('joinLibrary.join');
    enrol.informs = [];
    plan.pages[1].actors.push('reader');
  }, withReader('joinLibrary', [step('join', 'act', 'Member', 'create')]));
  assert.deepEqual(codes(issues), ['L4PLAN_ENTITY_NO_ACCESS']);
  assert.match(issues[0].message, /'reader' has no access to 'Member'.*librarian/);
});

void test('2: no field shown or informed is denied to who uses it', () => {
  const shown = broken(plan => { plan.pages[0].shows[0].fields.push('Book.details.price'); });
  assert.deepEqual(codes(shown), ['L4PLAN_FIELD_DENIED']);
  assert.match(shown[0].message, /'Book\.details\.price' to 'reader'.*Book\.title/);

  // The whole branch carries the denied field with it.
  assert.deepEqual(codes(broken(plan => { plan.pages[0].shows[0].fields.push('Book.details'); })), ['L4PLAN_FIELD_DENIED']);

  const informed = broken(plan => { actionOf(plan, 'seeBooks').informs = [{ field: 'Book.details.price', required: false }]; });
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
    const issues = broken(plan => { actionOf(plan, 'fixBook').informs.push({ field, required: false }); });
    assert.deepEqual(codes(issues), ['L4PLAN_INFORM_NOT_PERSON'], field);
    assert.match(issues[0].message, /Book\.title/);
  }
  const platform = broken(plan => { actionOf(plan, 'enrol').informs.push({ field: 'Member.version', required: false }); });
  assert.deepEqual(codes(platform), ['L4PLAN_INFORM_NOT_PERSON']);
});

void test('3: a see action is searched by what the system filled, still only with what its actor sees', () => {
  const fields = ['Book.status', 'Book.details.timesLent', 'Book.version'];
  const informing = (theirStep: string, field: string) => (plan: FrontendPlanDraft): void => {
    plan.pages[0].does.push(act('findBooks', 'see', 'Book.locate.byTitle', [theirStep], [field]));
  };
  for (const field of fields) assert.deepEqual(broken(informing('keepBooks.find', field)), [], field);
  assert.deepEqual(broken(plan => { actionOf(plan, 'seeMembers').informs = [{ field: 'Member.version', required: false }]; }), []);
  assert.deepEqual(codes(broken(informing('browseBooks.look', 'Book.details.price'))), ['L4PLAN_FIELD_DENIED']);
  assert.deepEqual(codes(broken(informing('keepBooks.find', 'Book.colour'))), ['L4PLAN_UNKNOWN_FIELD']);
});

void test('4: the by of the transition includes the actor of the action', () => {
  const issues = broken(plan => {
    const withdraw = actionOf(plan, 'withdrawBook');
    withdraw.steps.push('handBack.drop');
    withdraw.informs = [];
  }, withReader('handBack', [step('drop', 'act', 'Book', 'transition')]));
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
  assert.deepEqual(codes(broken(plan => {
    actionOf(plan, 'addBook').steps = [];
    plan.withoutScreen.push({ from: 'keepBooks.add', why: 'Arrives by donation.' });
  })), ['L4PLAN_NO_STEP']);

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
  const other = broken(plan => { plan.pages[1].shows.push({ entity: 'Book', fields: ['Book.title'] }); });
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
    pageId: 'orders', label: 'Orders', explain, icon: 'truck', actors: ['librarian'],
    shows: [{ entity: 'Supplier', fields: ['Supplier.name'] }],
    does: [
      act('seeSuppliers', 'see', 'vendor.listSuppliers', ['buyBooks.pick']),
      act('order', 'do', 'vendor.placeOrder', ['buyBooks.order']),
    ],
  });
  return plan;
}

const buyingCheck = (change: (plan: FrontendPlanDraft) => void, l4: L4PlanSources = outside()): L4PlanIssue[] => {
  const plan = buying();
  change(plan);
  return checkFrontendPlan(plan, l4);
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

  const readerBuys = outside();
  readerBuys.journeys.find(row => row.journeyId === 'buyBooks')!.business.actorRef = 'reader';
  const denied = buyingCheck(plan => {
    plan.pages[2].actors = ['reader'];
    plan.pages[2].shows = [];
  }, readerBuys);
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
  pageId: 'desk', label: 'Desk', explain, icon: 'book', actors: ['librarian'],
  shows: shows.map(entity => ({ entity, fields: [`${entity}.title`] })),
  does: from.map((ref, index) => act(`act${index}`, kind, ref, ['keepBooks.find'])),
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

const pageOf = (plan: FrontendPlanDraft, pageId: string): PlanPageDraft => plan.pages.find(page => page.pageId === pageId)!;

void test('an action with no step goes back with the steps of what it cites', () => {
  const issues = broken(plan => { actionOf(plan, 'seeMembers').steps = []; });
  assert.deepEqual(codes(issues), ['L4PLAN_NO_STEP']);
  assert.equal(issues[0].where, 'pages[members].does[seeMembers]');
  assert.match(issues[0].message, /note what it was for\. Valid steps: keepBooks\.enrol, keepBooks\.seeMembers\./);
  assert.equal(L4_PLAN_WARN_AFTER_ONE_RETURN.has('L4PLAN_NO_STEP'), false);
});

void test('a do cites one step of each actor who does it; a see cites all it serves', () => {
  const twice = broken(plan => { actionOf(plan, 'fixBook').steps.push('keepBooks.add'); });
  assert.deepEqual(codes(twice), ['L4PLAN_STEP_ACTOR']);
  assert.match(twice[0].message, /keepBooks\.fix, keepBooks\.add are all of 'librarian'/);

  assert.deepEqual(broken(plan => { actionOf(plan, 'seeBooks').steps.push('keepBooks.seeMembers'); }), []);
  // One step of each of two actors, and the same step written twice.
  assert.deepEqual(broken(plan => { actionOf(plan, 'fixBook').steps.push('keepBooks.fix'); }), []);
  assert.deepEqual(broken(plan => {
    actionOf(plan, 'fixBook').steps.push('mend.tape');
    actionOf(plan, 'fixBook').informs = [];
  }, (() => {
    const l4 = withReader('mend', [step('tape', 'act', 'Book', 'update')]);
    l4.access.grants[1].disclosure = { mode: 'fullRecord', description: 'All.' };
    return l4;
  })()), []);
});

void test('the actors of a page are the ones of its actions, no more and no less', () => {
  const more = broken(plan => { plan.pages[1].actors.push('reader'); });
  assert.deepEqual(codes(more), ['L4PLAN_PAGE_ACTORS']);
  assert.equal(more[0].where, 'pages[members].actors');
  assert.match(more[0].message, /it has librarian, reader\. Its actions are done by: librarian\./);

  const less = broken(plan => { plan.pages[0].actors = ['librarian']; });
  assert.deepEqual(codes(less), ['L4PLAN_PAGE_ACTORS']);
  assert.match(less[0].message, /Its actions are done by: librarian, reader\./);
});

void test('order cites fields of the L4 that who does the action may see', () => {
  const ordered = (actionId: string, field: string): L4PlanIssue[] => broken(plan => { actionOf(plan, actionId).order = [field]; });
  assert.deepEqual(ordered('seeBooks', 'Book.title'), []);
  assert.deepEqual(ordered('seeMembers', 'Member.details.identification.name'), []);
  const unknown = ordered('seeBooks', 'Book.colour');
  assert.deepEqual(unknown.map(item => [item.code, item.where]), [['L4PLAN_UNKNOWN_FIELD', 'pages[books].does[seeBooks].order']]);
  const denied = ordered('seeBooks', 'Book.details.price');
  assert.deepEqual(codes(denied), ['L4PLAN_FIELD_DENIED']);
  assert.match(denied[0].message, /to 'reader'/);
});

void test('a page says what it is for and how it is used', () => {
  const short = broken(plan => { plan.pages[0].explain = { short: '', more: 'How.' }; });
  assert.deepEqual(short.map(item => [item.code, item.where]), [['L4PLAN_EXPLAIN_EMPTY', 'pages[books].explain']]);
  assert.match(short[0].message, /`explain\.short` of page 'books'/);
  const both = broken(plan => { plan.pages[1].explain = { short: ' ', more: '' }; });
  assert.deepEqual(codes(both), ['L4PLAN_EXPLAIN_EMPTY']);
  assert.match(both[0].message, /`explain\.short` and `explain\.more`/);
});

void test('an inform has a field or says what it is, never both nor neither', () => {
  const informing = (inform: PlanAction['informs'][number]): string[] => codes(broken(plan => { actionOf(plan, 'fixBook').informs.push(inform); }));
  assert.deepEqual(informing({ what: 'The title', field: 'Book.title', required: true }), ['L4PLAN_INFORM_WHAT']);
  assert.deepEqual(informing({ what: '', field: null, required: true }), ['L4PLAN_INFORM_WHAT']);
  assert.deepEqual(informing({ field: null, required: true }), ['L4PLAN_INFORM_WHAT']);
  // The model's answer carries the empty text.
  assert.deepEqual(informing({ what: '', field: 'Book.title', required: true }), []);
  assert.deepEqual(informing({ what: 'A period', field: null, required: false }), []);
});

void test('a see that searches by text says what the person types', () => {
  const searching = { ...book, capabilities: { ...book.capabilities, 'locate.byText': 'Finds by text.', 'locate.byName': 'Finds by name.' } };
  const l4 = sources([searching, member]);
  const typed = { what: 'Part of the name', field: null, required: false };
  const searched = (from: string, informs: PlanAction['informs']): L4PlanIssue[] => broken(plan => {
    Object.assign(actionOf(plan, 'seeBooks'), { from: [from], informs });
  }, l4);

  for (const from of ['Book.locate.byText', 'Book.locate.byName']) {
    assert.deepEqual(searched(from, [typed]), [], from);
    const missing = searched(from, []);
    assert.deepEqual(missing.map(item => [item.code, item.where]), [['L4PLAN_SEARCH_TEXT', 'pages[books].does[seeBooks].informs']], from);
    assert.equal(missing[0].message, 'the action searches by text and no inform is what the person types. Add an inform with `field` null and `what` saying it, or take that search out of `from`.');
    // A field is not the text of the search, and neither is an inform that says nothing.
    assert.deepEqual(codes(searched(from, [{ field: 'Book.title', required: false }])), ['L4PLAN_SEARCH_TEXT'], from);
    assert.deepEqual(codes(searched(from, [{ what: ' ', field: null, required: false }])), ['L4PLAN_SEARCH_TEXT', 'L4PLAN_INFORM_WHAT'], from);
  }
  // Any other search asks for nothing.
  assert.deepEqual(searched('Book.locate.byTitle', []), []);
});

/** A book with two links the module fills: to the shelf, a table of the module, and to who has it, a person. */
function shelved(): L4PlanSources {
  const link = (name: string, to: string, via: string) =>
    ({ relationshipId: name, to, via, mode: 'fk' as const, cardinality: 'N:1' as const, title: name });
  const filled = { type: 'uuid' as const, filledBy: 'module' as const, description: 'Filled.' };
  const linked: Ns5OntologyEntityV3 = {
    ...book,
    record: { fields: { ...book.record.fields, shelfId: filled, borrowerId: filled } },
    relationships: { shelf: link('bookShelf', 'Shelf', 'Book.shelfId'), borrower: link('bookBorrower', 'Member', 'Book.borrowerId') },
  };
  const shelf: Ns5OntologyEntityV3 = { ...book, entityId: 'Shelf', lifecycleStates: [], transitions: [], capabilities: { 'read.byId': 'Reads one.' }, rules: [] };
  return sources([linked, member, shelf]);
}

const informed = (actionId: string, field: string): L4PlanIssue[] =>
  broken(plan => { actionOf(plan, actionId).informs.push({ field, required: true }); }, shelved());

void test('who creates a record may inform its link to a record of the module, also one marked module', () => {
  assert.deepEqual(informed('addBook', 'Book.shelfId'), []);
});

void test('a link to a person, another field marked module and a link outside a creation stay refused', () => {
  for (const [actionId, field] of [['addBook', 'Book.borrowerId'], ['addBook', 'Book.status'], ['fixBook', 'Book.shelfId']]) {
    assert.deepEqual(codes(informed(actionId, field)), ['L4PLAN_INFORM_NOT_PERSON'], `${actionId} ${field}`);
  }
  // What may be informed, as the message lists it, has the link of the module and not the one to the person.
  const message = informed('addBook', 'Book.status')[0].message;
  assert.match(message, /Book\.shelfId/);
  assert.doesNotMatch(message, /Book\.borrowerId/);
});

const table = (entity: string): NonNullable<Journey['tables']>[number] => ({ entity, maintenance: 'CRUD' });

/** The library with two who keep tables: the librarian the books, the clerk the members. Neither sees the other's. */
function kept(): L4PlanSources {
  const l4 = sources();
  l4.access.actors = [...l4.access.actors, actor('clerk')];
  l4.access.grants = [...l4.access.grants, {
    grantId: 'clerkKeeps', actorRef: 'clerk', title: 'Keeps', description: 'Keeps.', entityRefs: ['Member'],
    dataScope: { mode: 'organization', description: 'All.' }, disclosure: { mode: 'fullRecord', description: 'All.' },
  }];
  l4.journeys = [
    ...l4.journeys,
    journey('settingsLibrarian', [step('seeBooks', 'locate', 'Book'), step('addBook', 'act', 'Book', 'create')], 'librarian',
      { group: 'settings', tables: [table('Book')] }),
    journey('settingsClerk', [step('seeMembers', 'locate', 'Member'), step('addMember', 'act', 'Member', 'create')], 'clerk',
      { group: 'settings', tables: [table('Member')] }),
  ];
  return l4;
}

/** One screen of Settings for each of the two. */
const settingsPages = (): PlanPageDraft[] => [
  {
    pageId: 'settingsLibrarian', label: 'Settings', explain, icon: 'settings', actors: ['librarian'],
    shows: [{ entity: 'Book', fields: ['Book.title', 'Book.details.price'], maintenance: 'CRUD' }],
    does: [
      act('listBooks', 'see', 'Book.locate.byTitle', ['settingsLibrarian.seeBooks']),
      act('registerBook', 'do', 'Book.create', ['settingsLibrarian.addBook'], ['Book.title']),
    ],
  },
  {
    pageId: 'settingsClerk', label: 'Settings', explain, icon: 'settings', actors: ['clerk'],
    shows: [{ entity: 'Member', fields: ['Member.details.identification.name'], maintenance: 'CRUD' }],
    does: [
      act('listMembers', 'see', 'Member.locate.users', ['settingsClerk.seeMembers']),
      act('registerMember', 'do', 'Member.register.createOrAttach', ['settingsClerk.addMember'], ['Member.details.identification.name']),
    ],
  },
];

const keptCheck = (change: (plan: FrontendPlanDraft) => void, l4: L4PlanSources = kept()): L4PlanIssue[] => {
  const plan = good();
  plan.pages.push(...settingsPages());
  change(plan);
  return checkFrontendPlan(plan, l4);
};

void test('access and denied fields are of who does the action that brings the record, not of the whole page', () => {
  assert.deepEqual(keptCheck(() => {}), []);
  const l4 = kept();
  l4.access.grants[2].disclosure = { mode: 'fullRecord', deniedFields: ['Member.details.identification.name'], description: 'No name.' };
  const issues = keptCheck(() => {}, l4);
  // Of the clerk only, on the row and on the form: the librarian does not bring a member here.
  assert.deepEqual(issues.map(item => [item.code, item.where]), [
    ['L4PLAN_FIELD_DENIED', 'pages[settingsClerk].shows'],
    ['L4PLAN_FIELD_DENIED', 'pages[settingsClerk].does[registerMember].informs'],
  ]);
  for (const item of issues) assert.match(item.message, /to 'clerk'/);
});

/** A book that says who holds it: reading a book brings that member. */
const held: Ns5OntologyEntityV3 = {
  ...book,
  relationships: { holder: { relationshipId: 'bookHolder', to: 'Member', via: 'Book.holderId', mode: 'fk', cardinality: 'N:1', title: 'Holder' } },
};

void test('a denied field of a record that is only pointed to is returned', () => {
  const l4 = sources([held, member]);
  l4.access.grants[0].disclosure = { mode: 'fullRecord', deniedFields: ['Member.details.identification.name'], description: 'No name.' };
  const page: PlanPageDraft = {
    pageId: 'shelf', label: 'Shelf', explain, icon: 'book', actors: ['librarian'],
    shows: [{ entity: 'Member', fields: ['Member.details.identification.name'] }],
    does: [act('listBooks', 'see', 'Book.locate.byTitle', ['keepBooks.find'])],
  };
  const issues = checkFrontendPlan({ pages: [page], withoutScreen: [] }, l4).filter(item => item.code !== 'L4PLAN_NO_PLACE');
  assert.deepEqual(issues.map(item => [item.code, item.where]), [['L4PLAN_FIELD_DENIED', 'pages[shelf].shows']]);
  assert.match(issues[0].message, /to 'librarian'/);
});

void test('a record a see brings is read by who does that see, not by who only reads a record that points to it', () => {
  const l4 = { ...kept(), entities: [held, member] };
  l4.access.grants[0].entityRefs = ['Book'];
  const issues = checkFrontendPlan({ pages: settingsPages(), withoutScreen: [] }, l4).filter(item => item.code !== 'L4PLAN_NO_PLACE');
  assert.deepEqual(issues, []);
});

void test('with one actor in a settings page, the readers of a record are the same as on any other page', () => {
  const l4 = { ...kept(), entities: [held, member] };
  l4.access.grants[0].disclosure = { mode: 'fullRecord', deniedFields: ['Member.details.identification.name'], description: 'No name.' };
  const [books] = settingsPages();
  books.shows.push({ entity: 'Member', fields: ['Member.details.identification.name'] });
  const denied = (pageId: string) => checkFrontendPlan({ pages: [{ ...books, pageId }], withoutScreen: [] }, l4)
    .filter(item => item.code === 'L4PLAN_FIELD_DENIED').map(item => [item.where.replace(pageId, '*'), item.message]);
  assert.deepEqual(denied('settingsLibrarian'), denied('desk'));
  assert.equal(denied('settingsLibrarian').length, 1);
});

void test('5: the act steps of the settings journeys need a place; the ones of the About do not', () => {
  const l4 = kept();
  l4.journeys.find(row => row.journeyId === 'aboutModule')!.business.steps.push(step('try', 'act', 'Book', 'create'));
  assert.deepEqual(keptCheck(() => {}, l4), []);
  assert.deepEqual(
    keptCheck(plan => { plan.pages.splice(-2); }, l4).filter(item => item.code === 'L4PLAN_NO_PLACE').map(item => item.where),
    ['settingsLibrarian.addBook', 'settingsClerk.addMember'],
  );
});

const settingsIssues = (issues: L4PlanIssue[]): L4PlanIssue[] => issues.filter(item => item.code === 'L4PLAN_SETTINGS_PAGE');
const wheres = (issues: L4PlanIssue[]): string[] => settingsIssues(issues).map(item => item.where);

void test('each actor with a settings journey has a settings page, and the settings are only there', () => {
  const none = keptCheck(plan => { plan.pages.splice(-2); });
  assert.deepEqual(wheres(none), ['pages', 'pages']);
  assert.match(settingsIssues(none)[0].message, /'librarian' has.*no page with pageId 'settingsLibrarian'.*settingsLibrarian\.seeBooks/);
  assert.match(settingsIssues(none)[1].message, /'clerk' has.*no page with pageId 'settingsClerk'.*settingsClerk\.seeMembers/);
  // Another pageId is not it.
  assert.deepEqual(wheres(keptCheck(plan => { pageOf(plan, 'settingsClerk').pageId = 'setup'; })), [
    'pages[setup].does[listMembers]', 'pages[setup].does[registerMember]', 'pages',
  ]);

  const outsideIt = keptCheck(plan => { actionOf(plan, 'seeBooks').steps.push('settingsLibrarian.seeBooks'); });
  assert.deepEqual(codes(outsideIt), ['L4PLAN_SETTINGS_PAGE']);
  assert.equal(outsideIt[0].where, 'pages[books].does[seeBooks]');
  assert.match(outsideIt[0].message, /settingsLibrarian\.seeBooks is a settings step/);

  const business = keptCheck(plan => { actionOf(plan, 'listBooks').steps.push('keepBooks.find'); });
  assert.deepEqual(codes(business), ['L4PLAN_SETTINGS_PAGE']);
  assert.equal(business[0].where, 'pages[settingsLibrarian].does[listBooks]');
  assert.match(business[0].message, /keepBooks\.find is not a settings step/);

  const noRow = keptCheck(plan => { pageOf(plan, 'settingsClerk').shows.pop(); });
  assert.deepEqual(wheres(noRow), ['pages[settingsClerk].shows']);
  assert.match(settingsIssues(noRow)[0].message, /'clerk' keep 'Member'/);

  // A module with no settings journey asks for no such page.
  assert.deepEqual(checkFrontendPlan(good(), sources()), []);
});

void test('two actors in one settings page are refused, and the message says what to do', () => {
  const together = keptCheck(plan => {
    const clerk = plan.pages.pop()!;
    const page = pageOf(plan, 'settingsLibrarian');
    Object.assign(page, { pageId: 'settings', actors: ['librarian', 'clerk'], shows: [...page.shows, ...clerk.shows], does: [...page.does, ...clerk.does] });
  });
  assert.deepEqual(wheres(together), ['pages[settings]']);
  assert.match(settingsIssues(together)[0].message, /Make one page for each, 'settingsLibrarian' for 'librarian', 'settingsClerk' for 'clerk'/);
});

void test('a settings page is named for its actor, and each actor has one only', () => {
  const swapped = keptCheck(plan => {
    const [books, members] = plan.pages.slice(-2);
    [books.pageId, members.pageId] = [members.pageId, books.pageId];
  });
  assert.deepEqual(wheres(swapped), ['pages[settingsClerk]', 'pages[settingsLibrarian]']);
  assert.match(settingsIssues(swapped)[0].message, /Use 'settingsLibrarian'/);

  const twice = keptCheck(plan => { plan.pages.push({ ...settingsPages()[1], pageId: 'settings' }); });
  assert.deepEqual(wheres(twice), ['pages']);
  assert.match(settingsIssues(twice)[0].message, /'clerk' are in 2 pages, settingsClerk, settings/);

  const empty = keptCheck(plan => { plan.pages.push({ ...settingsPages()[1], pageId: 'settings', actors: [], shows: [], does: [] }); });
  assert.deepEqual(wheres(empty), ['pages[settings]']);
});

void test('the check takes both ids: the one kept from before and the composed one', () => {
  assert.deepEqual(keptCheck(plan => { pageOf(plan, 'settingsLibrarian').pageId = 'settings'; }), []);
  const l4 = kept();
  l4.journeys = l4.journeys.filter(row => row.journeyId !== 'settingsClerk');
  for (const pageId of ['settings', 'settingsLibrarian']) {
    const alone = keptCheck(plan => { plan.pages.pop(); pageOf(plan, 'settingsLibrarian').pageId = pageId; }, l4);
    assert.deepEqual(settingsIssues(alone), [], pageId);
  }
});

/** As `kept`, and the clerk keeps the books too. */
function shared(): L4PlanSources {
  const l4 = kept();
  l4.access.grants[2].entityRefs = ['Member', 'Book'];
  l4.journeys.find(row => row.journeyId === 'settingsClerk')!.tables!.push(table('Book'));
  l4.journeys.find(row => row.journeyId === 'settingsClerk')!.business.steps.push(step('seeBooks', 'locate', 'Book'));
  return l4;
}

/** The clerk lists the books with the same `actionId` as the librarian. */
function withBooks(plan: FrontendPlanDraft): void {
  const page = pageOf(plan, 'settingsClerk');
  page.shows.push({ entity: 'Book', fields: ['Book.title', 'Book.details.price'], maintenance: 'CRUD' });
  page.does.push(act('listBooks', 'see', 'Book.locate.byTitle', ['settingsClerk.seeBooks']));
}

void test('a table two actors keep has its row in the two screens', () => {
  assert.deepEqual(wheres(keptCheck(() => {}, shared())), ['pages[settingsClerk].shows']);
  assert.deepEqual(keptCheck(withBooks, shared()), []);
});

void test('the same actionId in two settings screens asks for two answers, with two ids', () => {
  const plan = good();
  plan.pages.push(...settingsPages());
  withBooks(plan);
  const unanswered = checkBackendPlan({ frontend: 'web', pages: plan.pages, answers: [] }, shared())
    .filter(item => item.code === 'L4PLAN_UNANSWERED' && item.where.includes('.listBooks]') && item.where.includes('settings'));
  assert.deepEqual(unanswered.map(item => item.where), ['answers[web.settingsLibrarian.listBooks]', 'answers[web.settingsClerk.listBooks]']);
});

void test('a field denied to an actor is refused in their screen and does not reach the other one', () => {
  const l4 = shared();
  l4.access.grants[2].disclosure = { mode: 'fullRecord', deniedFields: ['Book.details.price'], description: 'No price.' };
  const issues = keptCheck(withBooks, l4);
  assert.deepEqual(issues.map(item => [item.code, item.where]), [['L4PLAN_FIELD_DENIED', 'pages[settingsClerk].shows']]);
  assert.match(issues[0].message, /to 'clerk'/);
});

void test('the refusal of a repeated value rests on the uniqueKeys of an entity that has one', () => {
  const keyed: Ns5OntologyEntityV3 = { ...book, uniqueKeys: [['title']] };
  const refusing = (basis: string): L4PlanIssue[] => checkBackendPlan({
    frontend: 'web',
    pages: good().pages,
    answers: answerIds.map(id => id === 'web.books.addBook'
      ? { ...answer(id, [basis]), refuses: [{ when: 'The title is taken', says: 'There is a book with this title.' }] }
      : answer(id)),
  }, sources([keyed, member]));
  assert.deepEqual(refusing('ontology.Book.uniqueKeys'), []);
  const none = refusing('ontology.Member.uniqueKeys');
  assert.deepEqual(codes(none), ['L4PLAN_UNKNOWN_BASIS']);
  assert.match(none[0].message, /ontology\.Member\.capabilities\.locate\.users/);
});

void test('l4_p4_444 s5: a search without its text goes back once and then stays as a warning', () => {
  assert.equal(L4_PLAN_WARN_AFTER_ONE_RETURN.has('L4PLAN_SEARCH_TEXT'), true);
});

/** A lending desk: a loan is recognised by its book (`displayField`) and belongs to a member. */
function lendingDesk(): { l4: L4PlanSources; page: PlanPageDraft } {
  const loan: Ns5OntologyEntityV3 = {
    ...book,
    entityId: 'Loan',
    displayField: 'bookId',
    record: {
      fields: {
        ...book.record.fields,
        bookId: { type: 'record', required: true, to: ['Book'], description: 'What was lent.' },
        memberId: { type: 'record', required: true, to: ['Member'], description: 'Who has it.' },
      },
    },
    transitions: [],
    relationships: {
      book: { relationshipId: 'book', to: 'Book', via: 'Loan.bookId', cardinality: 'N:1', mode: 'fk', description: 'What was lent.' },
      member: { relationshipId: 'member', to: 'Member', via: 'Loan.memberId', cardinality: 'N:1', mode: 'fk', description: 'Who has it.' },
    },
    capabilities: { 'create': 'Lends.', 'listByForeignKey': 'Lists the loans of a member.' },
    rules: [],
  };
  const page: PlanPageDraft = {
    pageId: 'desk', label: 'Desk', explain, icon: 'desk', actors: ['librarian'],
    shows: [{ entity: 'Member', fields: [] }, { entity: 'Book', fields: [] }, { entity: 'Loan', fields: [] }],
    does: [
      act('seeMembers', 'see', 'Member.locate.users', ['keepBooks.seeMembers']),
      act('seeBooks', 'see', 'Book.locate.byTitle', ['keepBooks.find']),
      act('seeLoans', 'see', 'Loan.listByForeignKey', ['keepBooks.seeMembers']),
      act('lend', 'do', 'Loan.create', ['keepBooks.add']),
    ],
  };
  return { l4: sources([book, member, loan]), page };
}

/** The `L4PLAN_READS_SHORT` of one answer of the desk. */
function shortReads(
  actionId: string,
  reads: string[],
  change: (page: PlanPageDraft) => void = () => undefined,
  reply: Partial<PlanAnswer> = {},
): L4PlanIssue[] {
  const { l4, page } = lendingDesk();
  change(page);
  const given = { ...answer(`web.desk.${actionId}`), kind: 'see', reads, ...reply } as PlanAnswer;
  return checkBackendPlan({ frontend: 'web', pages: [page], answers: [given] }, l4)
    .filter(item => item.code === 'L4PLAN_READS_SHORT');
}

const without = (actionId: string) => (page: PlanPageDraft): void => {
  page.does = page.does.filter(item => item.actionId !== actionId);
};

/** The entity each issue asks for. */
const asked = (issues: L4PlanIssue[]): string[] => issues.map(item => /fields of '(\w+)'/.exec(item.message)![1]);

void test('l4_p4_444 s7: what the listed record is recognised by is read, also with another list of it on the page', () => {
  const short = shortReads('seeLoans', ['Loan']);
  assert.deepEqual(short, [{
    code: 'L4PLAN_READS_SHORT',
    where: 'answers[web.desk.seeLoans].reads',
    message: "the page shows fields of 'Book' and this action brings it with 'Loan', but `reads` does not have it: without it the screen cannot show them. Add it to `reads` and say in `does` what it brings.",
  }]);
  assert.deepEqual(shortReads('seeLoans', ['Loan', 'Book']), []);
  assert.equal(L4_PLAN_WARN_AFTER_ONE_RETURN.has('L4PLAN_READS_SHORT'), false);
  assert.equal(L4_PLAN_WARN_ONLY.has('L4PLAN_READS_SHORT'), false);
});

void test('l4_p4_444 s7: a record pointed at is read when no other list of the page brings it by its own from', () => {
  // The owner of the list, which `seeMembers` brings: not asked for.
  assert.deepEqual(shortReads('seeLoans', ['Loan', 'Book']), []);
  assert.deepEqual(asked(shortReads('seeLoans', ['Loan', 'Book'], without('seeMembers'))), ['Member']);
  assert.deepEqual(shortReads('seeLoans', ['Loan', 'Book', 'Member'], without('seeMembers')), []);
  // Another list that only reaches it by the same link does not bring it by its own `from`.
  assert.deepEqual(asked(shortReads('seeLoans', ['Loan', 'Book'], page => {
    without('seeMembers')(page);
    page.does.push(act('seeLate', 'see', 'Loan.listByForeignKey', ['keepBooks.seeMembers']));
  })), ['Member']);
  // What the screen does not show is not asked for.
  assert.deepEqual(shortReads('seeLoans', ['Loan', 'Book'], page => {
    without('seeMembers')(page);
    page.shows = page.shows.filter(row => row.entity !== 'Member');
  }), []);
});

void test('l4_p4_444 s7: the entity of the own from is read; only a see answered can or canIf is checked', () => {
  assert.deepEqual(asked(shortReads('seeLoans', ['Book'])), ['Loan']);
  assert.match(shortReads('seeLoans', ['Book'])[0].message, /brings it with 'Loan'/);
  assert.deepEqual(asked(shortReads('seeBooks', [])), ['Book']);
  const condition: Partial<PlanAnswer> = { answer: 'canIf', condition: { owner: 'screen', text: 'Ask the member.' } };
  assert.deepEqual(asked(shortReads('seeLoans', ['Loan'], undefined, condition)), ['Book']);
  assert.deepEqual(shortReads('seeLoans', [], undefined, {
    answer: 'cannot', missing: { what: 'The loans', where: 'l4', nearest: 'none', whyNot: 'Not kept.' },
  }), []);
  assert.deepEqual(shortReads('lend', []), []);
});
