/// <mls fileReference="_102035_/l2/agentNewSolution5/helpers/ns5Onboarding.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assembleOnboarding,
  buildOnboardingInput,
  buildOnboardingList,
  buildOnboardingSchema,
  onboardingCoverageIssues,
  type Ns5OnboardingModule,
  type Ns5OnboardingText,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Onboarding.js';

function moduleOf(extra: Partial<Ns5OnboardingModule>): Ns5OnboardingModule {
  return {
    moduleName: 'sample',
    request: 'request',
    userLanguage: 'en',
    operationPart1: 'part 1',
    operationPart2: '',
    actors: [
      { actorId: 'keeper', kind: 'internal', title: 'Keeper', description: 'Keeps records.' },
      { actorId: 'clerk', kind: 'internal', title: 'Clerk', description: 'Works the day.' },
      { actorId: 'clock', kind: 'system', title: 'Clock', description: 'Marks time.' },
    ],
    grants: [
      { actorRef: 'keeper', title: 'Keep beta', description: 'Maintains beta.', entityRefs: ['Beta'] },
      { actorRef: 'clerk', title: 'See alpha', description: 'Reads alpha.', entityRefs: ['Alpha'] },
      { actorRef: 'clock', title: 'Clock gamma', description: 'Touches gamma.', entityRefs: ['Gamma'] },
    ],
    journeys: [
      {
        journeyId: 'openAlpha', title: 'Open alpha', goal: 'Open it', actorRef: 'clerk',
        steps: [{ title: 'Create alpha', entity: 'Alpha', kind: 'act', effect: 'create' }],
      },
    ],
    entities: [],
    entityOrder: [],
    relationships: [],
    externalSystems: [],
    rules: [],
    processes: [],
    ...extra,
  };
}

/** An answer that takes `initial` as the initial records, in that order, and leaves the others out. */
function textFor(module: Ns5OnboardingModule, initial?: readonly string[]): Ns5OnboardingText {
  const list = buildOnboardingList(module);
  const chosen = initial || list.records.map(record => record.entityId);
  const records = chosen.map(entityId => {
    const record = list.records.find(item => item.entityId === entityId)!;
    return {
      entityId: record.entityId,
      goal: `Goal ${record.entityId}`,
      statement: `Done ${record.entityId}`,
      evidence: `Evidence ${record.entityId}`,
      explainTitle: `Explain ${record.entityId}`,
      explainText: `Why ${record.entityId}`,
      configuredBy: record.candidates[0]?.actorId,
      createTitle: `Create ${record.entityId}`,
      createText: `Fill ${record.entityId}`,
    };
  });
  const leftOut = list.records
    .filter(record => !chosen.includes(record.entityId))
    .map(record => ({ entityId: record.entityId, why: `Not initial ${record.entityId}` }));
  const outside: Ns5OnboardingText['outside'] = {};
  for (const setting of list.outside) {
    outside![setting.key] = { title: setting.title, text: setting.description, evidence: `Evidence ${setting.key}` };
  }
  return {
    about: {
      title: 'About',
      goal: 'Know the module.',
      purpose: { title: 'Purpose', text: 'It does the work.' },
      people: { title: 'People', text: 'The keeper keeps records.' },
      daily: { title: 'Day', text: 'Work runs to the end.' },
      limits: { title: 'Limits', text: 'It stops there.' },
      outcome: { statement: 'The person knows the module.', evidence: ['Says what it does'] },
    },
    gettingStarted: list.records.length || list.profiles.length ? {
      title: 'To get started',
      ...(list.profiles.length ? {
        people: { goal: 'Goal people', statement: 'Done people', evidence: 'Evidence people', explainTitle: 'Explain people', explainText: 'Why people' },
      } : {}),
      ...(list.records.length ? { records, leftOut } : {}),
    } : undefined,
    outside: list.outside.length ? outside : undefined,
  };
}

function schemaOptionalPaths(schema: Record<string, unknown>, path = '$'): string[] {
  const found: string[] = [];
  const properties = schema.properties as Record<string, Record<string, unknown>> | undefined;
  if (properties) {
    const required = new Set((schema.required as string[]) || []);
    if (schema.additionalProperties !== false) found.push(`${path}.additionalProperties`);
    for (const key of Object.keys(properties)) {
      if (!required.has(key)) found.push(`${path}.${key}`);
      found.push(...schemaOptionalPaths(properties[key], `${path}.${key}`));
    }
  }
  const items = schema.items as Record<string, unknown> | undefined;
  if (items && !Array.isArray(items)) found.push(...schemaOptionalPaths(items, `${path}[]`));
  const alternatives = schema.anyOf as Record<string, unknown>[] | undefined;
  (alternatives || []).forEach((item, index) => found.push(...schemaOptionalPaths(item, `${path}|${index}`)));
  return found;
}

interface RecordSchema {
  required: string[];
  properties: { entityId: { enum: string[] }; configuredBy?: { enum: string[] } };
}

function recordSchemas(schema: Record<string, unknown>): Record<string, RecordSchema> {
  const started = (schema.properties as { gettingStarted: { properties: { records: { items: { anyOf: RecordSchema[] } } } } }).gettingStarted;
  return Object.fromEntries(started.properties.records.items.anyOf.map(item => [item.properties.entityId.enum[0], item]));
}

void test('the candidates are every record that is not external, inbound, recalculated nor seeded, each with who registers and needs it', () => {
  const linked = moduleOf({
    entities: [
      { entityId: 'Alpha', title: 'Alpha', description: 'Opened by a journey.', writer: 'journey' },
      { entityId: 'Beta', title: 'Beta', description: 'Kept by a person.', writer: 'crud', capabilities: ['create'] },
      { entityId: 'Gamma', title: 'Gamma', description: 'No person keeps it.', writer: 'crud', capabilities: ['register.gamma'] },
      { entityId: 'Delta', title: 'Delta', description: 'Required and never written.', writer: 'journey' },
      { entityId: 'Inbound', title: 'Inbound', description: 'Arrives from outside.', writer: 'inbound' },
      { entityId: 'Seeded', title: 'Seeded', description: 'Already filled.', writer: 'crud', capabilities: ['create'], initialData: 'a fixed set' },
      { entityId: 'Foreign', title: 'Foreign', description: 'Lives outside.', kind: 'external', connectionId: 'far' },
      {
        entityId: 'Totals', title: 'Totals', description: 'Recalculated.', kind: 'entity',
        record: { fields: { id: { derived: true }, amount: { title: 'Amount', derived: true } } },
      },
      {
        entityId: 'Line', title: 'Line', description: 'Written by the day.', kind: 'entity', writer: 'journey',
        record: { fields: { id: { derived: true }, note: { title: 'Note' } } },
      },
    ],
    entityOrder: ['Alpha', 'Beta', 'Gamma', 'Delta', 'Inbound', 'Seeded', 'Foreign', 'Totals', 'Line'],
    relationships: [
      { from: 'Beta', to: 'Alpha', type: 'manyToOne', required: true },
      { from: 'Delta', to: 'Line', type: 'oneToMany', required: true },
      { from: 'Gamma', to: 'Delta', type: 'manyToOne', required: true },
      { from: 'Line', to: 'Alpha', type: 'manyToOne', required: true },
      { from: 'Alpha', to: 'Beta', type: 'manyToOne', required: false },
      { from: 'Beta', to: 'Foreign', type: 'manyToOne', required: true },
    ],
  });
  const list = buildOnboardingList(linked);
  assert.deepEqual(list.records.map(record => [record.entityId, record.mode, record.neededBy.join(',')]), [
    ['Alpha', 'explain', 'Beta,Line'],
    ['Beta', 'create', ''],
    ['Gamma', 'explain', ''],
    ['Delta', 'explain', 'Gamma,Line'],
    ['Line', 'explain', ''],
  ]);
  assert.deepEqual(list.records[0].createdBy, { title: 'Open alpha', actorId: 'clerk' });
  assert.deepEqual(list.records.find(record => record.entityId === 'Beta')!.candidates.map(candidate => candidate.actorId), ['keeper']);

  const input = buildOnboardingInput(linked, list);
  assert.ok(input.includes('## Records of the module\n- Alpha (Alpha): Opened by a journey.\n'
    + '  - already registered by a journey: Open alpha (clerk)\n  - needed by: Beta, Line\n'));
  assert.ok(input.includes('- Beta (Beta): Kept by a person.\n  - registered in onboarding\n'));
  assert.ok(input.includes('- Gamma (Gamma): No person keeps it.\n  - explained only\n'));

  const schema = buildOnboardingSchema(linked, list);
  const aboutRequired = (schema.properties as { about: { required: string[] } }).about.required;
  assert.equal(aboutRequired.includes('limits'), false);
  const records = recordSchemas(schema);
  assert.deepEqual(Object.keys(records), ['Alpha', 'Beta', 'Gamma', 'Delta', 'Line']);
  assert.equal(records.Beta.required.includes('createText'), true);
  assert.deepEqual(records.Beta.properties.configuredBy?.enum, ['keeper']);
  assert.equal(records.Alpha.required.includes('createText'), false);
  assert.equal(records.Gamma.required.includes('configuredBy'), false);
  assert.deepEqual(schemaOptionalPaths(schema), []);
});

void test('a person picked among the users, with only locate.users and edit.moduleNamespace, is a candidate registered here', () => {
  const sample = moduleOf({
    grants: [{ actorRef: 'keeper', title: 'Keep', description: 'Maintains.', entityRefs: ['Picked'] }],
    entities: [{
      entityId: 'Picked', title: 'Picked', description: 'Chosen among the users.', kind: 'role', writer: 'crud',
      capabilities: ['locate.users', 'edit.moduleNamespace'],
    }],
    entityOrder: ['Picked'],
  });
  const list = buildOnboardingList(sample);
  assert.deepEqual(list.records.map(record => [record.entityId, record.mode]), [['Picked', 'create']]);
  const built = assembleOnboarding(sample, list, textFor(sample));
  assert.deepEqual(built.journeys[2].business.steps.map(step => `${step.kind}:${step.effect || ''}`), ['explain:', 'act:create']);
});

void test('each candidate is in exactly one of records and leftOut', () => {
  const sample = moduleOf({
    entities: ['Alpha', 'Beta', 'Gamma'].map(entityId => ({ entityId, title: entityId, description: 'Kept.', writer: 'crud' })),
    entityOrder: ['Alpha', 'Beta', 'Gamma'],
  });
  const list = buildOnboardingList(sample);
  assert.deepEqual(onboardingCoverageIssues(list, textFor(sample, ['Beta'])), []);

  const forgotten = textFor(sample, ['Beta']);
  forgotten.gettingStarted!.leftOut = forgotten.gettingStarted!.leftOut!.filter(item => item.entityId !== 'Gamma');
  assert.deepEqual(onboardingCoverageIssues(list, forgotten), [
    'gettingStarted: Gamma is in neither records nor leftOut. Each record of the module goes in exactly one of them.',
  ]);

  const repeated = textFor(sample, ['Beta']);
  repeated.gettingStarted!.leftOut!.push({ entityId: 'Beta', why: 'Twice' }, { entityId: 'Other', why: 'Unknown' });
  assert.deepEqual(onboardingCoverageIssues(list, repeated), [
    'gettingStarted: Other is not a record of the module.',
    'gettingStarted: Beta appears 2 times in records and leftOut. Each record of the module goes in exactly one of them, once.',
  ]);
});

void test('the journeys follow the order of the answer and only the initial records have one', () => {
  const sample = moduleOf({
    entities: ['Alpha', 'Beta', 'Gamma'].map(entityId => ({ entityId, title: entityId, description: 'Kept.', writer: 'crud' })),
    entityOrder: ['Alpha', 'Beta', 'Gamma'],
  });
  const list = buildOnboardingList(sample);
  const built = assembleOnboarding(sample, list, textFor(sample, ['Gamma', 'Beta']));
  const ids = ['aboutModule', 'gettingStartedPeople', 'gettingStartedGamma', 'gettingStartedBeta'];
  assert.deepEqual(built.journeys.map(journey => journey.journeyId), ids);
  assert.deepEqual(built.indexEntries.map(entry => entry.journeyId), ids);
  // `about` is read by whoever starts: the actor of the first initial record.
  assert.equal(built.journeys[0].business.actorRef, built.journeys[2].business.actorRef);
  assert.equal(built.journeys[3].business.actorRef, 'keeper');
  assert.equal(built.journeys[3].business.title, 'To get started: Beta');
  assert.equal(built.journeys[3].business.goal, 'Goal Beta');
  assert.equal(built.journeys[3].business.outcome.statement, 'Done Beta');
  for (const journey of built.journeys.slice(2)) {
    const entity = journey.journeyId.slice('gettingStarted'.length);
    assert.ok(journey.business.steps.every(step => step.entity === entity));
  }
});

void test('the input carries the description of each field to fill in; a field the platform fills stays out', () => {
  const sample = moduleOf({
    entities: [{
      entityId: 'Beta', title: 'Beta', description: 'Kept.', writer: 'crud', capabilities: ['create'],
      record: {
        fields: {
          key: { title: 'Key', description: 'Given by the outside service; the whole message is accepted.', required: true },
          details: { title: 'Details', fields: { note: { title: 'Note' } } },
          stamp: { title: 'Stamp', description: 'Written at registration.', filledBy: 'platform' },
        },
      },
    }],
    entityOrder: ['Beta'],
  });
  const input = buildOnboardingInput(sample, buildOnboardingList(sample));
  assert.ok(input.includes('\n  - Key (required): Given by the outside service; the whole message is accepted.\n'));
  assert.ok(input.includes('\n  - Note (optional)\n'));
  assert.equal(input.includes('Stamp'), false);
  assert.equal(input.includes('Written at registration.'), false);
});

void test('an outside setting sits on the record that needs it, on the first record, or at the end of about', () => {
  const onRecord = moduleOf({
    operationPart2: '- not this',
    entities: [
      { entityId: 'Beta', title: 'Beta', description: 'Kept.', writer: 'crud', capabilities: ['create'] },
      { entityId: 'Far', title: 'Far', description: 'Outside.', kind: 'external', connectionId: 'far' },
    ],
    entityOrder: ['Beta', 'Far'],
    relationships: [{ from: 'Beta', to: 'Far', type: 'manyToOne', required: true }],
    externalSystems: [{ id: 'far', title: 'Far system', description: 'Outside.', settings: [{ id: 'token', title: 'Token', description: 'A token.', secret: true }] }],
  });
  const onRecordList = buildOnboardingList(onRecord);
  const onRecordBuilt = assembleOnboarding(onRecord, onRecordList, textFor(onRecord));
  assert.deepEqual(onRecordBuilt.journeys[2].business.steps.map(step => step.stepId), ['explainFarToken', 'explainBeta', 'createBeta']);
  assert.ok(onRecordBuilt.journeys[2].business.steps.every(step => step.entity === 'Beta'));
  assert.equal(onRecordBuilt.journeys[0].business.steps.some(step => step.stepId === 'limits'), true);
  assert.equal((buildOnboardingSchema(onRecord, onRecordList).properties as { about: { required: string[] } }).about.required.includes('limits'), true);

  const onFirst = moduleOf({
    entities: [
      { entityId: 'Beta', title: 'Beta', description: 'Kept.', writer: 'crud', capabilities: ['create'] },
      { entityId: 'Far', title: 'Far', description: 'Outside.', kind: 'external', connectionId: 'far' },
    ],
    entityOrder: ['Beta', 'Far'],
    externalSystems: [{ id: 'far', title: 'Far system', description: 'Outside.', settings: [{ id: 'token', title: 'Token', description: 'A token.', secret: false }] }],
  });
  const onFirstBuilt = assembleOnboarding(onFirst, buildOnboardingList(onFirst), textFor(onFirst));
  assert.equal(onFirstBuilt.journeys[2].business.steps[0].stepId, 'explainFarToken');
  assert.equal(onFirstBuilt.journeys[2].business.steps[0].entity, 'Beta');

  const leftOutNeeds = moduleOf({
    entities: [
      { entityId: 'Alpha', title: 'Alpha', description: 'Kept.', writer: 'crud' },
      { entityId: 'Beta', title: 'Beta', description: 'Kept.', writer: 'crud' },
      { entityId: 'Far', title: 'Far', description: 'Outside.', kind: 'external', connectionId: 'far' },
    ],
    entityOrder: ['Alpha', 'Beta', 'Far'],
    relationships: [{ from: 'Beta', to: 'Far', type: 'manyToOne', required: true }],
    externalSystems: [{ id: 'far', title: 'Far system', description: 'Outside.', settings: [{ id: 'token', title: 'Token', description: 'A token.', secret: false }] }],
  });
  const firstOnly = assembleOnboarding(leftOutNeeds, buildOnboardingList(leftOutNeeds), textFor(leftOutNeeds, ['Alpha']));
  assert.deepEqual(firstOnly.journeys[2].business.steps.map(step => step.stepId), ['explainFarToken', 'explainAlpha']);
  const none = assembleOnboarding(leftOutNeeds, buildOnboardingList(leftOutNeeds), textFor(leftOutNeeds, []));
  assert.deepEqual(none.journeys.map(journey => journey.journeyId), ['aboutModule', 'gettingStartedPeople']);
  assert.equal(none.journeys[0].business.steps.at(-1)!.stepId, 'explainFarToken');

  const onAbout = moduleOf({
    entities: [{ entityId: 'Far', title: 'Far', description: 'Outside.', kind: 'external', connectionId: 'far' }],
    entityOrder: ['Far'],
    externalSystems: [{ id: 'far', title: 'Far system', description: 'Outside.', settings: [{ id: 'token', title: 'Token', description: 'A token.', secret: false }] }],
  });
  const onAboutList = buildOnboardingList(onAbout);
  assert.equal(onAboutList.records.length, 0);
  const onAboutBuilt = assembleOnboarding(onAbout, onAboutList, textFor(onAbout));
  assert.deepEqual(onAboutBuilt.journeys.map(journey => journey.journeyId), ['aboutModule', 'gettingStartedPeople']);
  assert.equal(onAboutBuilt.journeys[0].business.steps.at(-1)!.stepId, 'explainFarToken');
  const started = (buildOnboardingSchema(onAbout, onAboutList).properties as { gettingStarted: { required: string[] } }).gettingStarted;
  assert.deepEqual(started.required, ['title', 'people']);
  assert.equal((buildOnboardingSchema(onAbout, onAboutList).required as string[]).includes('outside'), true);
});

void test('p4_419 an internal actor adds gettingStartedPeople after about, one explain step, with the profiles in the input', () => {
  const sample = moduleOf({
    entities: [{ entityId: 'Beta', title: 'Beta', description: 'Kept.', writer: 'crud', capabilities: ['create'] }],
    entityOrder: ['Beta'],
  });
  const list = buildOnboardingList(sample);
  assert.ok(buildOnboardingInput(sample, list).includes('## People who use the module\nAccess is given outside this module, in the organization: its administrator puts the person in a team that has the profile of this module, and takes the person out of the team to remove the access. The profiles are: Keeper (Keeps records); Clerk (Works the day).\n'));
  assert.deepEqual(schemaOptionalPaths(buildOnboardingSchema(sample, list)), []);
  const built = assembleOnboarding(sample, list, textFor(sample));
  assert.deepEqual(built.journeys.map(journey => journey.journeyId), ['aboutModule', 'gettingStartedPeople', 'gettingStartedBeta']);
  const people = built.journeys[1].business;
  assert.deepEqual(people.steps.map(step => `${step.kind}:${step.entity}`), ['explain:Beta']);
  assert.equal(people.actorRef, 'keeper');
  assert.equal(people.title, 'To get started: Explain people');
});

void test('p4_419 an internal actor gets gettingStartedPeople even with no record to register, read by an internal actor', () => {
  const sample = moduleOf({
    journeys: [{
      journeyId: 'openAlpha', title: 'Open alpha', goal: 'Open it', actorRef: 'guest',
      steps: [{ title: 'Create alpha', entity: 'Alpha', kind: 'act', effect: 'create' }],
    }],
    actors: [
      { actorId: 'guest', kind: 'external', title: 'Guest', description: 'Asks.' },
      { actorId: 'clerk', kind: 'internal', title: 'Clerk', description: 'Works the day.' },
    ],
    entities: [{ entityId: 'Alpha', title: 'Alpha', description: 'Opened by a journey.', writer: 'journey' }],
    entityOrder: ['Alpha'],
  });
  const list = buildOnboardingList(sample);
  const built = assembleOnboarding(sample, list, textFor(sample));
  assert.deepEqual(built.journeys.map(journey => journey.journeyId), ['aboutModule', 'gettingStartedPeople', 'gettingStartedAlpha']);
  assert.equal(built.journeys[0].business.actorRef, 'guest');
  assert.equal(built.journeys[1].business.actorRef, 'clerk');
  const none = assembleOnboarding(sample, list, textFor(sample, []));
  assert.deepEqual(none.journeys.map(journey => journey.journeyId), ['aboutModule', 'gettingStartedPeople']);
});

void test('p4_419 a module used only by external people has no gettingStartedPeople', () => {
  const sample = moduleOf({
    actors: [{ actorId: 'guest', kind: 'external', title: 'Guest', description: 'Asks.' }],
    journeys: [],
    entities: [{ entityId: 'Alpha', title: 'Alpha', description: 'Kept.', writer: 'journey' }],
    entityOrder: ['Alpha'],
  });
  const list = buildOnboardingList(sample);
  assert.deepEqual(list.profiles, []);
  assert.equal(buildOnboardingInput(sample, list).includes('## People who use the module'), false);
  const started = (buildOnboardingSchema(sample, list).properties as { gettingStarted: { required: string[] } }).gettingStarted;
  assert.deepEqual(started.required, ['title', 'records', 'leftOut']);
  const built = assembleOnboarding(sample, list, textFor(sample));
  assert.deepEqual(built.journeys.map(journey => journey.journeyId), ['aboutModule', 'gettingStartedAlpha']);
});
