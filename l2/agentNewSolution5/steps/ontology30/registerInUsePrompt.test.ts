/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/registerInUsePrompt.test.ts" enhancement="_blank"/>

import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeNs5OntologyPlanV3 } from '/_102035_/l2/solution/gates/ontology30/contractsV3.js';
import { buildNs5OntologyEntityHumanPrompt } from '/_102035_/l2/agentNewSolution5/steps/ontology30/agentNs5Ontology.js';
import type { Ns5JourneyArtifact } from '/_102035_/l2/solution/types.js';

const plan = normalizeNs5OntologyPlanV3({
  entities: [
    { entityId: 'Machine', kind: 'entity', family: 'tdm', title: 'Machine', description: 'A machine.', displayField: 'name' },
    { entityId: 'Student', kind: 'role', family: 'mdm', subtype: 'Person', title: 'Student', description: 'A student.', displayField: 'details.identification.name' },
  ],
  relationships: [],
}, 'shop');

const journeys = (entity: string, where: 'module' | 'organization', kind = 'crudDeactivate') => [{
  journeyId: 'settingsManager', group: 'settings',
  business: { actorRef: 'manager', steps: [{
    stepId: `keep${entity}`, kind, entity, title: 'Keep', description: 'Keep.',
    ...(kind === 'crud' ? {} : { deactivate: { where, why: 'w', confirm: 'c' } }),
  }] },
}] as unknown as Ns5JourneyArtifact[];

test('the request of the detail says which field the code writes, only for a record that is deactivated', () => {
  const ask = (entityId: string, rows: Ns5JourneyArtifact[]) => buildNs5OntologyEntityHumanPrompt({
    sourcePrompt: 'x', userLanguage: 'pt', actors: [], journeys: rows, plan, entityId, moduleName: 'shop', platformCatalog: '',
  });
  assert.match(ask('Machine', journeys('Machine', 'module')), /## In use\nThe code writes `inUse` \(boolean column\)/);
  assert.match(ask('Student', journeys('Student', 'module')), /`details\.shop\.inUse`/);
  assert.match(ask('Student', journeys('Student', 'organization')), /`details\.identification\.status`/);
  assert.doesNotMatch(ask('Machine', journeys('Machine', 'module', 'crud')), /## In use/);
});
