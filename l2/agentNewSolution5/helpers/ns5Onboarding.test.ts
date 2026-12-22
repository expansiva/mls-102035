/// <mls fileReference="_102035_/l2/agentNewSolution5/helpers/ns5Onboarding.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assembleOnboarding,
  buildOnboardingInput,
  buildOnboardingList,
  buildOnboardingSchema,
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

function textFor(module: Ns5OnboardingModule): Ns5OnboardingText {
  const list = buildOnboardingList(module);
  const records: NonNullable<Ns5OnboardingText['gettingStarted']>['records'] = {};
  for (const record of list.records) {
    records![record.entityId] = {
      goal: `Goal ${record.entityId}`,
      statement: `Done ${record.entityId}`,
      evidence: `Evidence ${record.entityId}`,
      explainTitle: `Explain ${record.entityId}`,
      explainText: `Why ${record.entityId}`,
      configuredBy: record.candidates[0]?.actorId,
      createTitle: `Create ${record.entityId}`,
      createText: `Fill ${record.entityId}`,
    };
  }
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
    gettingStarted: list.records.length ? { title: 'To get started', records } : undefined,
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
  return found;
}

void test('four list forms, a dependent that still requires its own record, and an external link on both sides', () => {
  const linked = moduleOf({
    entities: [
      { entityId: 'Alpha', title: 'Alpha', description: 'Opened by a journey.', writer: 'journey' },
      { entityId: 'Beta', title: 'Beta', description: 'Kept by a person.', writer: 'crud', capabilities: ['create'] },
      { entityId: 'Gamma', title: 'Gamma', description: 'No person keeps it.', writer: 'crud', capabilities: ['register.gamma'] },
      { entityId: 'Delta', title: 'Delta', description: 'Required and never written.', writer: 'journey' },
      { entityId: 'Launch', title: 'Launch', description: 'Required, and it requires another record.', writer: 'journey' },
      { entityId: 'Inbound', title: 'Inbound', description: 'Arrives from outside.', writer: 'inbound' },
      { entityId: 'Seeded', title: 'Seeded', description: 'Already filled.', writer: 'crud', capabilities: ['create'], initialData: 'a fixed set' },
      { entityId: 'Foreign', title: 'Foreign', description: 'Lives outside.', kind: 'external', connectionId: 'far' },
      { entityId: 'OnlyForeign', title: 'Only foreign', description: 'Required only by the outside record.', writer: 'journey' },
    ],
    entityOrder: ['Launch', 'Alpha', 'Beta', 'Gamma', 'Delta', 'Inbound', 'Seeded', 'Foreign', 'OnlyForeign'],
    relationships: [
      { from: 'Beta', to: 'Alpha', type: 'manyToOne', required: true },
      { from: 'Gamma', to: 'Delta', type: 'manyToOne', required: true },
      { from: 'Beta', to: 'Launch', type: 'manyToOne', required: true },
      { from: 'Launch', to: 'Alpha', type: 'manyToOne', required: true },
      { from: 'Beta', to: 'Foreign', type: 'manyToOne', required: true },
      { from: 'Foreign', to: 'OnlyForeign', type: 'manyToOne', required: true },
      { from: 'OnlyForeign', to: 'Foreign', type: 'manyToOne', required: true },
    ],
  });
  const list = buildOnboardingList(linked);
  assert.deepEqual(list.records.map(record => [record.entityId, record.mode, record.createdByActorId || '']), [
    ['Alpha', 'explain', 'clerk'],
    ['Beta', 'create', ''],
    ['Gamma', 'explain', ''],
  ]);
  assert.deepEqual(list.excluded, ['Delta']);
  assert.deepEqual(list.records.find(record => record.entityId === 'Beta')!.candidates.map(candidate => candidate.actorId), ['keeper']);
  assert.equal(list.records.some(record => record.entityId === 'Launch'), false);
  assert.equal(list.excluded.includes('Launch'), false);
  assert.equal(list.records.some(record => record.entityId === 'Foreign' || record.entityId === 'OnlyForeign'), false);
  assert.equal(list.excluded.includes('OnlyForeign'), false);

  const built = assembleOnboarding(linked, list, textFor(linked));
  assert.deepEqual(built.journeys.map(journey => journey.journeyId), [
    'aboutModule', 'gettingStartedAlpha', 'gettingStartedBeta', 'gettingStartedGamma',
  ]);
  assert.equal(built.journeys[0].business.steps.some(step => step.stepId === 'limits'), false);
  assert.equal(built.journeys[1].business.actorRef, 'clerk');
  assert.deepEqual(built.journeys[1].business.steps.map(step => step.kind), ['explain']);
  assert.deepEqual(built.journeys[2].business.steps.map(step => step.kind), ['explain', 'act']);
  assert.equal(built.journeys[2].business.steps[1].effect, 'create');
  assert.equal(built.journeys[2].business.actorRef, 'keeper');
  assert.equal(built.journeys[2].business.title, 'To get started: Beta');
  assert.equal(built.journeys[2].business.goal, 'Goal Beta');
  assert.equal(built.journeys[2].business.outcome.statement, 'Done Beta');
  for (const journey of built.journeys.slice(1)) {
    const entity = journey.journeyId.slice('gettingStarted'.length);
    assert.ok(journey.business.steps.every(step => step.entity === entity));
  }
  assert.equal(buildOnboardingInput(linked, list).includes('already registered by a journey'), true);

  const schema = buildOnboardingSchema(linked, list);
  const aboutRequired = (schema.properties as { about: { required: string[] } }).about.required;
  assert.equal(aboutRequired.includes('limits'), false);
  const records = ((schema.properties as { gettingStarted: { properties: { records: { properties: Record<string, { required: string[] }> } } } }).gettingStarted.properties.records.properties);
  assert.equal(records.Beta.required.includes('createText'), true);
  assert.equal(records.Beta.required.includes('configuredBy'), true);
  assert.equal(records.Alpha.required.includes('createText'), false);
  assert.equal(records.Gamma.required.includes('configuredBy'), false);
  assert.deepEqual(schemaOptionalPaths(schema), []);
});

void test('a crud record registers with create or register.*; without them it enters only when a journey creates it', () => {
  const sample = moduleOf({
    grants: [{ actorRef: 'keeper', title: 'Keep', description: 'Maintains.', entityRefs: ['Made', 'Signed', 'Picked', 'Alpha'] }],
    entities: [
      { entityId: 'Made', title: 'Made', description: 'Created here.', writer: 'crud', capabilities: ['create'] },
      { entityId: 'Signed', title: 'Signed', description: 'Registered here.', writer: 'crud', capabilities: ['register.person'] },
      { entityId: 'Picked', title: 'Picked', description: 'Only located.', writer: 'crud', capabilities: ['locate.users', 'read.byId'] },
      { entityId: 'Alpha', title: 'Alpha', description: 'Opened by a journey.', writer: 'crud', capabilities: ['read.byId'] },
      { entityId: 'Line', title: 'Line', description: 'Requires the others.', writer: 'journey' },
    ],
    entityOrder: ['Made', 'Signed', 'Picked', 'Alpha', 'Line'],
    relationships: ['Made', 'Signed', 'Picked', 'Alpha'].map(to => ({ from: 'Line', to, type: 'manyToOne', required: true })),
  });
  const list = buildOnboardingList(sample);
  assert.deepEqual(
    list.records.map(record => [record.entityId, record.mode, record.createdByActorId || '']).sort(),
    [['Alpha', 'explain', 'clerk'], ['Made', 'create', ''], ['Signed', 'create', '']],
  );
  assert.deepEqual(list.excluded, ['Picked']);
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
  assert.deepEqual(onRecordBuilt.journeys[1].business.steps.map(step => step.stepId), ['explainFarToken', 'explainBeta', 'createBeta']);
  assert.ok(onRecordBuilt.journeys[1].business.steps.every(step => step.entity === 'Beta'));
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
  assert.equal(onFirstBuilt.journeys[1].business.steps[0].stepId, 'explainFarToken');
  assert.equal(onFirstBuilt.journeys[1].business.steps[0].entity, 'Beta');

  const onAbout = moduleOf({
    entities: [{ entityId: 'Far', title: 'Far', description: 'Outside.', kind: 'external', connectionId: 'far' }],
    entityOrder: ['Far'],
    externalSystems: [{ id: 'far', title: 'Far system', description: 'Outside.', settings: [{ id: 'token', title: 'Token', description: 'A token.', secret: false }] }],
  });
  const onAboutList = buildOnboardingList(onAbout);
  assert.equal(onAboutList.records.length, 0);
  const onAboutBuilt = assembleOnboarding(onAbout, onAboutList, textFor(onAbout));
  assert.deepEqual(onAboutBuilt.journeys.map(journey => journey.journeyId), ['aboutModule']);
  assert.equal(onAboutBuilt.journeys[0].business.steps.at(-1)!.stepId, 'explainFarToken');
  assert.equal((buildOnboardingSchema(onAbout, onAboutList).required as string[]).includes('gettingStarted'), false);
  assert.equal((buildOnboardingSchema(onAbout, onAboutList).required as string[]).includes('outside'), true);
});
