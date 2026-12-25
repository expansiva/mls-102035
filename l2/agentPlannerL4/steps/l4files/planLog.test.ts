/// <mls fileReference="_102035_/l2/agentPlannerL4/steps/l4files/planLog.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { reprovePlPlan } from '/_102035_/l2/agentPlannerL4/steps/l4files/planLog.js';
import { checkFrontendPlan, type L4PlanSources } from '/_102035_/l2/solution/plan/check.js';
import type { PlanBackendRound, PlanFrontendRound } from '/_102035_/l2/solution/plan/types.js';

/** A module with one register in Settings and a work of the day that no screen has. */
const SOURCES = {
  access: { moduleName: 'shop', actors: [{ actorId: 'clerk' }], grants: [{ grantId: 'g', actorRef: 'clerk', entityRefs: ['Shelf', 'Sale'], dataScope: { mode: 'organization' }, disclosure: { mode: 'fullRecord' } }] },
  rules: { rules: [] },
  journeys: [
    { journeyId: 'selling', business: { actorRef: 'clerk', steps: [{ stepId: 'sell', kind: 'act', effect: 'create', entity: 'Sale' }] } },
    { journeyId: 'settingsClerk', group: 'settings', business: { actorRef: 'clerk', steps: [{ stepId: 'keepShelf', kind: 'crud', entity: 'Shelf' }] } },
  ],
  entities: ['Shelf', 'Sale'].map(entityId => ({
    schemaVersion: '2026-09-17-ns5-ontology-v3.1', entityId, kind: 'entity', title: entityId, displayField: 'name', relationships: {},
    storage: { target: 'moduleDatabase', table: entityId.toLowerCase() },
    record: { fields: { id: { type: 'uuid', filledBy: 'platform' }, name: { type: 'string', required: true } } },
    capabilities: { 'read.byId': 'Reads.' },
  })),
  workflows: { processes: [] }, integration: { inbound: [], outbound: [], plugins: [] },
} as unknown as L4PlanSources;

const SAID = {
  round: 1, changed: [], replies: [], removed: [], warnings: [], notes: [],
  plan: {
    frontend: 'web', withoutScreen: [],
    pages: [{
      pageId: 'settings', label: 'Settings', icon: 'settings', actors: ['clerk'], explain: { short: 'Keep.', more: 'Keep.' }, shows: [], does: [],
      registers: [{ entity: 'Shelf', title: 'Shelves', singular: 'Shelf', explain: 'Keeps.', confirm: 'Sure?' }],
    }],
  },
} as unknown as PlanFrontendRound;

void test('a warning of the closing is not a problem of the plan, so it stops no version', () => {
  assert.ok(checkFrontendPlan(SAID.plan, SOURCES).some(issue => issue.code === 'L4PLAN_WORK_JOURNEY'));
  const served = { round: 1, answered: [], answers: [], tables: [], doubts: [], warnings: [], unanswered: [] } as unknown as PlanBackendRound;
  assert.deepEqual(reprovePlPlan(SAID, served, SOURCES, []).problems, []);
});
