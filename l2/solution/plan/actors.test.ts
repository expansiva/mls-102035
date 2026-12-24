/// <mls fileReference="_102035_/l2/solution/plan/actors.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { planActionActors, planSettingsActor, planSettingsPages } from '/_102035_/l2/solution/plan/actors.js';
import type { Ns5AccessActor, Ns5JourneyArtifact } from '/_102035_/l2/solution/types.js';

const journey = (journeyId: string, actorRef: string, steps: string[]): Ns5JourneyArtifact =>
  ({ journeyId, business: { actorRef, steps: steps.map(stepId => ({ stepId })) } }) as unknown as Ns5JourneyArtifact;

const JOURNEYS = [
  journey('lendTool', 'clerk', ['pick', 'lend']),
  journey('lendToolLate', 'coordinator', ['lend']),
  journey('returnTool', 'clerk', ['receive']),
];

void test('actors.ts stays a pure file', () => {
  const source = readFileSync(new URL('./actors.ts', import.meta.url), 'utf8');
  assert.equal(/from 'node:|solution\/fs\.js|\bmls\./.test(source.replace(/\/\*[\s\S]*?\*\//g, '')), false);
});

void test('the actors of an action are the ones of the journeys of its steps, each once', () => {
  assert.deepEqual(planActionActors(['lendTool.pick', 'returnTool.receive'], JOURNEYS), ['clerk']);
  assert.deepEqual(planActionActors(['lendToolLate.lend', 'lendTool.lend'], JOURNEYS), ['coordinator', 'clerk']);
  assert.deepEqual(planActionActors(['lendTool.absent', 'nowhere.lend'], JOURNEYS), []);
  assert.deepEqual(planActionActors([], JOURNEYS), []);
});

const settingsJourney = (journeyId: string, actorRef: string, entities: string[]): Ns5JourneyArtifact => ({
  ...journey(journeyId, actorRef, ['see']), group: 'settings', tables: entities.map(entity => ({ entity, maintenance: 'CRUD' as const })),
});
const TOOLS = settingsJourney('settingsCoordinator', 'coordinator', ['Tool']);
const MEMBERS = settingsJourney('settingsClerk', 'clerk', ['Member']);
const ACCESS = ['clerk', 'coordinator'].map(actorId => ({ actorId }) as Ns5AccessActor);
const readyPage = (pageId: string, ...steps: string[]) => ({ pageId, does: [{ steps }] });

void test('a screen is of Settings by the steps it cites, and of the one actor of them', () => {
  const journeys = [...JOURNEYS, TOOLS, MEMBERS];
  assert.equal(planSettingsActor(readyPage('any', 'settingsClerk.see', 'lendTool.pick'), journeys), 'clerk');
  assert.equal(planSettingsActor(readyPage('settings', 'lendTool.pick'), journeys), undefined);
  assert.equal(planSettingsActor(readyPage('settings', 'settingsClerk.see', 'settingsCoordinator.see'), journeys), undefined);
});

void test('one actor with Settings: the screen is `settings`, with the tables of all their journeys', () => {
  const more = settingsJourney('settingsClerkMore', 'clerk', ['Shelf', 'Member']);
  assert.deepEqual(planSettingsPages([...JOURNEYS, MEMBERS, more], ACCESS), [{ pageId: 'settings', actorRef: 'clerk', tables: ['Member', 'Shelf'] }]);
});

void test('two actors with Settings: one screen each, named for the actor, in the order of the access', () => {
  assert.deepEqual(planSettingsPages([TOOLS, MEMBERS], ACCESS), [
    { pageId: 'settingsClerk', actorRef: 'clerk', tables: ['Member'] },
    { pageId: 'settingsCoordinator', actorRef: 'coordinator', tables: ['Tool'] },
  ]);
});

void test('no settings journey: no screen', () => {
  assert.deepEqual(planSettingsPages(JOURNEYS, ACCESS), []);
});

const idsOf = (journeys: Ns5JourneyArtifact[], ready: ReturnType<typeof readyPage>[]) =>
  planSettingsPages(journeys, ACCESS, ready).map(row => row.pageId);

void test('a second actor arriving keeps `settings` ready; only the new screen takes the composed name', () => {
  assert.deepEqual(idsOf([TOOLS, MEMBERS], [readyPage('settings', 'settingsCoordinator.see')]), ['settingsClerk', 'settings']);
});

void test('two actors becoming one: the screen that stays keeps its name', () => {
  const ready = [readyPage('settingsClerk', 'settingsClerk.see'), readyPage('settingsCoordinator', 'settingsCoordinator.see')];
  assert.deepEqual(idsOf([MEMBERS], ready), ['settingsClerk']);
});

void test('a ready screen of two actors holds the id for none', () => {
  assert.deepEqual(idsOf([TOOLS, MEMBERS], [readyPage('settings', 'settingsClerk.see', 'settingsCoordinator.see')]),
    ['settingsClerk', 'settingsCoordinator']);
});
