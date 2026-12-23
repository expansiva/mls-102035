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
      { actorRef: 'keeper', title: 'Keep beta', description: 'Maintains beta.' },
      { actorRef: 'clerk', title: 'See alpha', description: 'Reads alpha.' },
    ],
    journeys: [
      {
        journeyId: 'openAlpha', title: 'Open alpha', goal: 'Open it', actorRef: 'clerk',
        steps: [{ title: 'Create alpha' }],
      },
    ],
    entities: [{ entityId: 'Alpha', title: 'Alpha', description: 'Opened by a journey.' }],
    entityOrder: ['Alpha'],
    externalSystems: [],
    rules: [],
    processes: [],
    ...extra,
  };
}

/** An answer to every part the module asks for. */
function textFor(module: Ns5OnboardingModule): Ns5OnboardingText {
  const list = buildOnboardingList(module);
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

const FAR = {
  entities: [
    { entityId: 'Beta', title: 'Beta', description: 'Kept.' },
    { entityId: 'Far', title: 'Far', description: 'Outside.', kind: 'external', connectionId: 'far' },
  ],
  entityOrder: ['Far', 'Beta'],
  externalSystems: [{ id: 'far', title: 'Far system', description: 'Outside.', settings: [{ id: 'token', title: 'Token', description: 'A token.', secret: true }] }],
};

void test('the only journey is about: explain steps, group about, read by an internal actor', () => {
  const sample = moduleOf({});
  const list = buildOnboardingList(sample);
  const schema = buildOnboardingSchema(sample, list);
  assert.deepEqual(Object.keys(schema.properties as object), ['about']);
  assert.deepEqual(schema.required, ['about']);
  assert.deepEqual(schemaOptionalPaths(schema), []);

  const built = assembleOnboarding(sample, list, textFor(sample));
  assert.deepEqual(built.journeys.map(journey => journey.journeyId), ['aboutModule']);
  assert.deepEqual(built.indexEntries, [{ journeyId: 'aboutModule', actorRef: 'keeper', title: 'About' }]);
  const [about] = built.journeys;
  assert.equal(about.group, 'about');
  // `limits` is asked and written only when part 2 of the operation is present.
  assert.deepEqual(about.business.steps.map(step => `${step.stepId}:${step.kind}:${step.entity}`), [
    'purpose:explain:Alpha', 'people:explain:Alpha', 'daily:explain:Alpha',
  ]);
  assert.ok(about.business.steps.every(step => step.effect === undefined));

  const limited = moduleOf({ operationPart2: '- not this' });
  const limitedList = buildOnboardingList(limited);
  assert.equal((buildOnboardingSchema(limited, limitedList).properties as { about: { required: string[] } }).about.required.includes('limits'), true);
  assert.equal(assembleOnboarding(limited, limitedList, textFor(limited)).journeys[0].business.steps.at(-1)!.stepId, 'limits');
});

void test('what has to be brought from outside enters about only when it exists', () => {
  const sample = moduleOf(FAR);
  const list = buildOnboardingList(sample);
  const schema = buildOnboardingSchema(sample, list);
  assert.deepEqual(schema.required, ['about', 'outside']);
  assert.deepEqual(schemaOptionalPaths(schema), []);
  assert.ok(buildOnboardingInput(sample, list).endsWith('## Outside settings\n- far.token Far system / Token: A token. (secret)'));

  const answer = textFor(sample);
  const [about] = assembleOnboarding(sample, list, answer).journeys;
  assert.deepEqual(about.business.steps.map(step => `${step.stepId}:${step.kind}:${step.entity}`), [
    'purpose:explain:Beta', 'people:explain:Beta', 'daily:explain:Beta', 'explainFarToken:explain:Beta',
  ]);
  assert.deepEqual(about.business.outcome.evidence, ['Says what it does', 'Evidence far.token']);
  assert.deepEqual(answer.about.outcome.evidence, ['Says what it does'], 'the answer kept in the draft is not changed');

  const none = buildOnboardingList(moduleOf({}));
  assert.deepEqual(none.outside, []);
  assert.ok(buildOnboardingInput(moduleOf({}), none).endsWith('## Outside settings\n(none)'));
});

void test('the input says how access is given when an internal actor uses the module', () => {
  const sample = moduleOf({});
  const input = buildOnboardingInput(sample, buildOnboardingList(sample));
  assert.ok(input.includes('## People who use the module\nAccess is given outside this module, in the organization: its administrator puts the person in a team that has the profile of this module, and takes the person out of the team to remove the access. The profiles are: Keeper (Keeps records); Clerk (Works the day).\n'));
  assert.equal(input.includes('## Records of the module'), false);

  const outsiders = moduleOf({ actors: [{ actorId: 'guest', kind: 'external', title: 'Guest', description: 'Asks.' }] });
  const list = buildOnboardingList(outsiders);
  assert.deepEqual(list.profiles, []);
  assert.equal(buildOnboardingInput(outsiders, list).includes('## People who use the module'), false);
  // Without an internal actor, about is read by the actor of the first journey.
  assert.equal(assembleOnboarding(outsiders, list, textFor(outsiders)).journeys[0].business.actorRef, 'clerk');
});

void test('l4_p4_443 s4: settings journeys go under their own heading, apart from the business ones', () => {
  const module = moduleOf({
    journeys: [
      { journeyId: 'openAlpha', title: 'Open alpha', goal: 'Open it', actorRef: 'clerk', steps: [{ title: 'Create alpha' }] },
      { journeyId: 'settingsKeeper', title: 'Keep beta', goal: 'Keep it', actorRef: 'keeper', group: 'settings', steps: [{ title: 'Correct beta' }] },
    ],
  });
  const input = buildOnboardingInput(module, buildOnboardingList(module));
  const business = input.slice(input.indexOf('## Business journeys'), input.indexOf('## Settings journeys'));
  assert.match(business, /Open alpha/);
  assert.doesNotMatch(business, /Keep beta/);
  const who = (actorId: string) => module.actors.find(actor => actor.actorId === actorId)!.title;
  assert.ok(business.includes(`- Open alpha (${who('clerk')}): Open it`), business);
  assert.ok(input.includes(`- Keep beta (${who('keeper')}): Keep it`), input);
  assert.match(input.slice(input.indexOf('## Settings journeys'), input.indexOf('## Entities')), /Keep beta/);
});
