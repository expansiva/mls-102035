/// <mls fileReference="_102035_/l2/solution/registerReaders.test.ts" enhancement="_blank"/>

import test from 'node:test';
import assert from 'node:assert/strict';
import { ns5ResolveEntityWriter } from '/_102035_/l2/solution/entityWriter.js';
import { checkJourneyEntityGrants } from '/_102035_/l2/solution/gates/accessEntity/contracts.js';

const journeys = (kind: string) => [{
  journeyId: 'settingsManager',
  business: { actorRef: 'manager', steps: [{ stepId: 'keepPlan', kind, entity: 'Plan' }] },
}];

test('a register step makes the record crud, and a step that only reads does not', () => {
  for (const kind of ['crud', 'crudDeactivate']) {
    assert.deepEqual(ns5ResolveEntityWriter({ entityId: 'Plan' }, undefined, journeys(kind)), { kind: 'crud' });
  }
  assert.deepEqual(ns5ResolveEntityWriter({ entityId: 'Plan' }, undefined, journeys('locate')), { kind: 'none' });
});

test('a register step needs the grant of the record and reads its required parent', () => {
  const edges = [{ relationshipId: 'planUnit', fromEntity: 'Plan', toEntity: 'Unit', type: 'manyToOne', required: true }];
  const actors = [{ actorId: 'manager', personEntity: '' }];
  assert.deepEqual(
    checkJourneyEntityGrants(journeys('crud'), [], edges, actors).map(issue => issue.entityId),
    ['Plan', 'Unit'],
  );
});
