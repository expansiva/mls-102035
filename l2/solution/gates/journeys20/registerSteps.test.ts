/// <mls fileReference="_102035_/l2/solution/gates/journeys20/registerSteps.test.ts" enhancement="_blank"/>

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeNs5JourneysPayload,
  ns5JourneyDraftOfArtifact,
  ns5JourneyFromDraft,
} from '/_102035_/l2/solution/gates/journeys20/contracts.js';
import { validateNs5Journeys } from '/_102035_/l2/solution/gates/journeys20/gate.js';
import { unknownJourneyStepKeyIssues } from '/_102035_/l2/solution/candidate/moduleVerification.js';
import type { Ns5ModuleActor } from '/_102035_/l2/solution/types.js';

const actors: Ns5ModuleActor[] = [{ actorId: 'manager', title: 'Manager', description: 'Keeps.', kind: 'internal', origin: 'stated' }];
const deactivate = { where: 'module', why: 'History stays.', confirm: 'No new use.' };

function payload(group: string | undefined, steps: Record<string, unknown>[], tables?: unknown) {
  return {
    journeys: [{
      journeyId: 'settingsManager', ...(group ? { group } : {}), ...(tables ? { tables } : {}),
      business: {
        actorRef: 'manager', title: 'Settings', goal: 'Keep.', entry: { mode: 'coldStart' },
        steps, outcome: { statement: 'Kept.', evidence: ['Listed.'] },
      },
    }],
  };
}
const step = (kind: string, extra: Record<string, unknown> = {}) =>
  ({ stepId: 'keepPlan', kind, entity: 'Plan', title: 'Plans', description: 'The plans offered.', ...extra });
const codes = (value: ReturnType<typeof payload>) =>
  validateNs5Journeys(normalizeNs5JourneysPayload(value).journeys, { actors }).issues.map(issue => issue.code);

test('register steps pass in the settings, without a list of tables, and keep deactivate', () => {
  const value = payload('settings', [step('crudDeactivate', { deactivate })]);
  assert.deepEqual(codes(value), []);
  const [draft] = normalizeNs5JourneysPayload(value).journeys;
  const artifact = ns5JourneyFromDraft(draft);
  assert.deepEqual(artifact.business.steps[0].deactivate, deactivate);
  assert.deepEqual(validateNs5Journeys([ns5JourneyDraftOfArtifact(artifact)], { actors }).issues, []);
  assert.deepEqual(codes(payload('settings', [step('crud')])), []);
});

test('a register kind outside the settings is refused', () => {
  assert.deepEqual(codes(payload(undefined, [step('crud')])), ['NS5_JOURNEY_STEP_KIND']);
});

test('deactivate follows the kind', () => {
  assert.deepEqual(codes(payload('settings', [step('crud', { deactivate })])), ['NS5_JOURNEY_DEACTIVATE']);
  assert.deepEqual(codes(payload('settings', [step('crudDeactivate')])), ['NS5_JOURNEY_DEACTIVATE']);
  assert.deepEqual(codes(payload('settings', [step('crudDeactivate', { deactivate: { where: 'module' } })])), ['NS5_JOURNEY_DEACTIVATE']);
});

test('a journey without a register step is read from disk as before, and still names its tables', () => {
  const old = ns5JourneyFromDraft(normalizeNs5JourneysPayload(payload('settings', [step('act', { effect: 'update' })])).journeys[0]);
  assert.deepEqual(ns5JourneyDraftOfArtifact(old), { journeyId: old.journeyId, business: old.business });
  assert.deepEqual(codes(payload('settings', [step('act', { effect: 'update' })])), ['NS5_JOURNEY_TABLES']);
});

test('the check of a step on disk knows deactivate', () => {
  const [draft] = normalizeNs5JourneysPayload(payload('settings', [step('crudDeactivate', { deactivate })])).journeys;
  assert.deepEqual(unknownJourneyStepKeyIssues([ns5JourneyFromDraft(draft)]), []);
});

test('a record has one register step in the whole module', () => {
  const again = { ...step('crud'), stepId: 'keepPlanAgain' };
  const issues = (value: ReturnType<typeof payload>) =>
    validateNs5Journeys(normalizeNs5JourneysPayload(value).journeys, { actors: [...actors, { ...actors[0], actorId: 'owner' }] }).issues;
  const same = issues(payload('settings', [step('crud'), again]));
  assert.deepEqual(same.map(issue => issue.code), ['NS5_JOURNEY_REGISTER_DUPLICATE']);
  assert.match(same[0].message, /journey settingsManager.*act step with effect create/);
  const two = payload('settings', [step('crud')]);
  const other = payload('settings', [step('crud')]).journeys[0];
  two.journeys.push({ ...other, journeyId: 'settingsOwner', business: { ...other.business, actorRef: 'owner' } });
  assert.deepEqual(issues(two).map(issue => issue.code), ['NS5_JOURNEY_REGISTER_DUPLICATE']);
  const work = payload('settings', [step('crud')]);
  work.journeys.push({
    ...payload(undefined, [{ ...step('act', { effect: 'create' }), stepId: 'addPlan' }]).journeys[0], journeyId: 'sellPlan',
  });
  assert.deepEqual(issues(work), []);
});
