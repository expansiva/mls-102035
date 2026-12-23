/// <mls fileReference="_102035_/l2/solution/plan/actors.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { planActionActors } from '/_102035_/l2/solution/plan/actors.js';
import type { Ns5JourneyArtifact } from '/_102035_/l2/solution/types.js';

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
