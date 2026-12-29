/// <mls fileReference="_102035_/l2/solution/gates/finalize80/registerSteps.test.ts" enhancement="_blank"/>

import test from 'node:test';
import assert from 'node:assert/strict';
import { ns5RegisterCapabilities } from '/_102035_/l2/solution/entityWriter.js';
import { checkOwnEntityReads } from '/_102035_/l2/solution/gates/ownEntityRead/contracts.js';
import { runNs5Oracle } from '/_102035_/l2/solution/gates/finalize80/gate.js';
import { ns5OntologyEntityViews } from '/_102035_/l2/solution/ontologyView.js';
import type { Ns5OntologyEntityV3 } from '/_102035_/l2/solution/types.js';
import { loadNs5OracleSources } from '/_102035_/l2/solution/testing/ns5RealFixtures.test.js';

test('the capabilities of a register step follow the kind and where the record lives', () => {
  assert.deepEqual(ns5RegisterCapabilities({ kind: 'crud' }, false), ['create', 'update', 'delete']);
  assert.deepEqual(ns5RegisterCapabilities({ kind: 'crudDeactivate', deactivate: { where: 'module' } }, false), ['create', 'update']);
  assert.deepEqual(ns5RegisterCapabilities({ kind: 'crudDeactivate', deactivate: { where: 'module' } }, true),
    ['register.createOrAttach', 'edit.platformFields', 'edit.moduleNamespace']);
  assert.deepEqual(ns5RegisterCapabilities({ kind: 'crudDeactivate', deactivate: { where: 'organization' } }, true),
    ['register.createOrAttach', 'edit.platformFields', 'inactivate']);
  assert.deepEqual(ns5RegisterCapabilities({ kind: 'act' }, false), []);
});

const PLATFORM = {
  'register.createOrAttach': 'a',
  'edit.platformFields': 'b',
  'edit.moduleNamespace': 'c',
  inactivate: 'd',
};

function keepMessages(raw: Record<string, unknown>, capabilities: Record<string, string>): string[] {
  const sources = JSON.parse(JSON.stringify(loadNs5OracleSources('comandaRestaurante5')));
  const view = ns5OntologyEntityViews([raw as Ns5OntologyEntityV3])[0];
  view.source = { capabilities } as typeof view.source;
  sources.entities.push(view);
  const journey = sources.journeys[0];
  journey.business.steps = [{
    stepId: 'keepRecord', kind: 'crudDeactivate', entity: view.entityId, title: 'Keep', description: 'Keep.',
    deactivate: { where: 'organization', why: 'w', confirm: 'c' },
  }];
  sources.journeys = [journey];
  return runNs5Oracle(sources).errors
    .map(issue => issue.message)
    .filter(message => message.includes('keepRecord')
      && (message.includes('needs the capabilities') || message.includes('record of the organization') || message.includes('table of the module')));
}

test('a role in the current format is an organization record (l4_p4_478 s1)', () => {
  const base = { schemaVersion: '2026-09-15-ns5-ontology-v3', moduleName: 'shop', record: { fields: {} } };
  const role = {
    ...base, entityId: 'Member', title: 'Member', description: 'A member.', kind: 'role', subtype: 'Person',
    displayField: 'details.identification.name',
  };
  const table = {
    ...base, entityId: 'Desk', title: 'Desk', description: 'A desk.', kind: 'entity', class: 'core',
    displayField: 'name',
  };
  assert.deepEqual(keepMessages(role, PLATFORM), []);
  const missing = keepMessages(role, { 'register.createOrAttach': 'a', 'edit.platformFields': 'b' });
  assert.equal(missing.length, 1);
  assert.match(missing[0], /inactivate/);
  assert.doesNotMatch(missing[0], /create|update/);
  const moduleTable = keepMessages(table, { create: 'c' });
  assert.equal(moduleTable.length, 2);
  assert.match(moduleTable[0], /table of the module/);
  assert.match(moduleTable[1], /needs the capabilities update/);
});

test('a register step is not in the usedBy of a call that lists the table of the module', () => {
  const issues = checkOwnEntityReads(
    [{ journeyId: 'settingsManager', stepId: 'keepPlan', kind: 'crud', entityId: 'Plan' }],
    [{ entityId: 'Plan', kind: 'entity' }],
    [{ connectionId: 'erp', operationId: 'listPlans', direction: 'call', effect: 'list', usedBy: ['settingsManager.keepPlan'] }],
  );
  assert.equal(issues.length, 1);
});
