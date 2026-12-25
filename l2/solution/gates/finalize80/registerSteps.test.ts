/// <mls fileReference="_102035_/l2/solution/gates/finalize80/registerSteps.test.ts" enhancement="_blank"/>

import test from 'node:test';
import assert from 'node:assert/strict';
import { ns5RegisterCapabilities } from '/_102035_/l2/solution/entityWriter.js';
import { checkOwnEntityReads } from '/_102035_/l2/solution/gates/ownEntityRead/contracts.js';

test('the capabilities of a register step follow the kind and where the record lives', () => {
  assert.deepEqual(ns5RegisterCapabilities({ kind: 'crud' }, false), ['create', 'update', 'delete']);
  assert.deepEqual(ns5RegisterCapabilities({ kind: 'crudDeactivate', deactivate: { where: 'module' } }, false), ['create', 'update']);
  assert.deepEqual(ns5RegisterCapabilities({ kind: 'crudDeactivate', deactivate: { where: 'module' } }, true),
    ['register.createOrAttach', 'edit.platformFields', 'edit.moduleNamespace']);
  assert.deepEqual(ns5RegisterCapabilities({ kind: 'crudDeactivate', deactivate: { where: 'organization' } }, true),
    ['register.createOrAttach', 'edit.platformFields', 'inactivate']);
  assert.deepEqual(ns5RegisterCapabilities({ kind: 'act' }, false), []);
});

test('a register step is not in the usedBy of a call that lists the table of the module', () => {
  const issues = checkOwnEntityReads(
    [{ journeyId: 'settingsManager', stepId: 'keepPlan', kind: 'crud', entityId: 'Plan' }],
    [{ entityId: 'Plan', kind: 'entity' }],
    [{ connectionId: 'erp', operationId: 'listPlans', direction: 'call', effect: 'list', usedBy: ['settingsManager.keepPlan'] }],
  );
  assert.equal(issues.length, 1);
});
