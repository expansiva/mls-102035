/// <mls fileReference="_102035_/l2/agentNewSolution5/ns5FormOnly.test.ts" enhancement="_blank"/>

// l4_p4_425 s3: what is only form, the code writes and records; the answer does not go back to the model.
// One test for each row of the table. What is meaning still reaches the gate.
import assert from 'node:assert/strict';
import test from 'node:test';

import { applyNs5AccessFormNormalizations, type Ns5AccessEntityView } from '/_102035_/l2/solution/gates/access60/contracts.js';
import { normalizeNs5IntegrationPayload } from '/_102035_/l2/solution/gates/integration70/contracts.js';
import { validateNs5Integration } from '/_102035_/l2/solution/gates/integration70/gate.js';
import { normalizeNs5JourneysPayload } from '/_102035_/l2/solution/gates/journeys20/contracts.js';
import { validateNs5Journeys } from '/_102035_/l2/solution/gates/journeys20/gate.js';
import { normalizeNs5RulesPayload } from '/_102035_/l2/solution/gates/rules40/contracts.js';
import { validateNs5Rules } from '/_102035_/l2/solution/gates/rules40/gate.js';
import { normalizeNs5WorkflowsPayload } from '/_102035_/l2/solution/gates/workflows50/contracts.js';
import { validateNs5Workflows } from '/_102035_/l2/solution/gates/workflows50/gate.js';
import { ns5LowerCamelId } from '/_102035_/l2/solution/lowerCamelId.js';
import type { Ns5AccessActor, Ns5AccessGrant, Ns5ModuleActor } from '/_102035_/l2/solution/types.js';

const actors: Ns5ModuleActor[] = [{ actorId: 'member', kind: 'internal', origin: 'named', title: 'Member', description: 'Person.' }];

function journeyOf(step: Record<string, unknown>) {
  const { journeys, normalizations } = normalizeNs5JourneysPayload({
    journeys: [{
      journeyId: 'work',
      business: {
        actorRef: 'member', title: 'Work', goal: 'Do it.', entry: { mode: 'coldStart' },
        steps: [{ stepId: 'one', entity: 'Item', title: 'One', description: 'Something is seen.', ...step }],
        outcome: { statement: 'Done.', evidence: ['Done.'] },
      },
    }],
  });
  return { step: journeys[0].business.steps[0], normalizations, gate: validateNs5Journeys(journeys, { actors }) };
}

const codesOf = (result: { issues: ReadonlyArray<{ code: string }> }) => result.issues.map(issue => issue.code);

function workflowsOf(tasks: Record<string, unknown>[], functions?: Record<string, unknown>[]) {
  const normalized = normalizeNs5WorkflowsPayload({
    processes: [{
      processId: 'monthly', title: 'Monthly', description: 'Each month.',
      trigger: { kind: 'scheduled', schedule: 'every month' }, tasks, ...(functions ? { functions } : {}),
    }],
  });
  const gate = validateNs5Workflows(normalized.processes, { actorIds: ['member'], journeys: [], entities: [] });
  return { tasks: normalized.processes[0].tasks, processes: normalized.processes, normalizations: normalized.normalizations, gate };
}

function integrationOf(payload: Record<string, unknown>) {
  const normalized = normalizeNs5IntegrationPayload(payload);
  const gate = validateNs5Integration(normalized.inbound, normalized.outbound, normalized.plugins, {
    actors: [], entities: [], registryModuleNames: [], sourcePrompt: '', journeySteps: [], siblingSystems: [],
  }, normalized.connections, normalized.externalSystems);
  return { normalized, gate };
}

const system = (ids: { system: string; setting: string; operation: string }, setting: Record<string, unknown> = {}) => ({
  id: ids.system, title: 'Host', description: 'A system outside.',
  settings: [{ id: ids.setting, title: 'Key', description: 'Opens it.', secret: true, ...setting }],
  operations: [{ operationId: ids.operation, direction: 'serve', description: 'A note arrives.' }],
});

void test('any step: an id out of lowerCamel is joined, and what names it follows', () => {
  assert.equal(ns5LowerCamelId('remote_host.read'), 'remoteHostRead');
  assert.equal(ns5LowerCamelId('9/x'), '9/x');

  const flows = workflowsOf([{ taskId: 'warn', kind: 'alert', actorRef: 'member', next: [], description: 'Warn.' }],
    [{ functionId: 'close_month', description: 'Closes.' }]);
  assert.deepEqual(flows.processes[0].functions?.map(fn => fn.functionId), ['closeMonth']);
  assert.ok(flows.normalizations.some(item => item.kind === 'idToLowerCamel'));
  assert.equal(codesOf(flows.gate).includes('NS5_WORKFLOWS_FUNCTION_ID'), false);
  // A joined id another function already has is left for the gate.
  const taken = workflowsOf([], [{ functionId: 'closeMonth', description: 'A.' }, { functionId: 'close_month', description: 'B.' }]);
  assert.ok(codesOf(taken.gate).includes('NS5_WORKFLOWS_FUNCTION_ID'));

  const { normalized, gate } = integrationOf({
    externalSystems: [system({ system: 'remote_host', setting: 'access_key', operation: 'note_changed' })],
    connections: [{ connectionId: 'remote_host', operationId: 'note_changed', usedBy: ['A note arrives.'], description: 'Receives it.' }],
  });
  const declared = normalized.externalSystems[0];
  assert.deepEqual([declared.id, declared.settings[0].id, declared.operations[0].operationId], ['remoteHost', 'accessKey', 'noteChanged']);
  const row = normalized.connections[0];
  assert.deepEqual([row.connectionId, row.operationId, row.direction], ['remoteHost', 'noteChanged', 'serve']);
  assert.equal(codesOf(gate).some(code => code.startsWith('NS5_INTEGRATION_SYSTEM')), false, JSON.stringify(gate.issues));
});

void test('journeys20: EXPLAIN_FIELD', () => {
  const { step, normalizations, gate } = journeyOf({ kind: 'explain', effect: 'update', transitionRef: 'close', handoffTo: 'member', affects: ['Other'] });
  assert.deepEqual([step.effect, step.transitionRef, step.handoffTo, step.affects], [undefined, undefined, undefined, undefined]);
  assert.equal(normalizations.filter(item => item.kind === 'dropStepField').length, 4);
  assert.equal(codesOf(gate).includes('NS5_JOURNEY_EXPLAIN_FIELD'), false);
});

void test('journeys20: HANDOFF_TO_KIND', () => {
  const { step, gate } = journeyOf({ kind: 'inspect', handoffTo: 'member' });
  assert.equal(step.handoffTo, undefined);
  assert.equal(codesOf(gate).includes('NS5_JOURNEY_HANDOFF_TO_KIND'), false);
});

void test('journeys20: ACT_EFFECT_KIND', () => {
  const { step, gate } = journeyOf({ kind: 'locate', effect: 'update', transitionRef: 'close' });
  assert.deepEqual([step.effect, step.transitionRef], [undefined, undefined]);
  assert.equal(codesOf(gate).includes('NS5_JOURNEY_ACT_EFFECT_KIND'), false);
});

void test('journeys20: STEP_AFFECTS_KIND', () => {
  const { step, normalizations, gate } = journeyOf({ kind: 'inspect', affects: ['Other'] });
  assert.equal(step.affects, undefined);
  assert.match(normalizations[0].detail, /affects Other removed/);
  assert.equal(codesOf(gate).includes('NS5_JOURNEY_STEP_AFFECTS_KIND'), false);
});

void test('journeys20: STEP_AFFECTS_ENTITY', () => {
  const { step, normalizations, gate } = journeyOf({ kind: 'act', effect: 'update', affects: ['Item', 'Other'] });
  assert.deepEqual(step.affects, ['Other']);
  assert.equal(normalizations.length, 1);
  assert.equal(codesOf(gate).includes('NS5_JOURNEY_STEP_AFFECTS_ENTITY'), false);
});

void test('journeys20: STEP_AFFECTS_DUPLICATE', () => {
  const { step, gate } = journeyOf({ kind: 'act', effect: 'update', affects: ['Other', 'Other'] });
  assert.deepEqual(step.affects, ['Other']);
  assert.equal(codesOf(gate).includes('NS5_JOURNEY_STEP_AFFECTS_DUPLICATE'), false);
});

void test('workflows50: KIND, an alert with a journey or an entity', () => {
  const { tasks, normalizations, gate } = workflowsOf([
    { taskId: 'warn', kind: 'alert', actorRef: 'member', journeyRef: 'work', entityRef: 'Item', next: [], description: 'Warn.' },
  ]);
  assert.deepEqual([tasks[0].journeyRef, tasks[0].entityRef], [undefined, undefined]);
  assert.ok(normalizations.some(item => item.kind === 'dropAlertRef'));
  assert.equal(codesOf(gate).includes('NS5_WORKFLOWS_KIND'), false);
});

void test('workflows50: EFFECT, entityRef and effect are those of the first entry', () => {
  const { tasks, normalizations, gate } = workflowsOf([{
    taskId: 'close', kind: 'mechanical', entityRef: 'Other', effect: 'update', next: [], description: 'Closes.',
    entityEffects: [{ entityId: 'Item', effects: ['create'] }],
  }]);
  assert.deepEqual([tasks[0].entityRef, tasks[0].effect], ['Item', 'create']);
  assert.ok(normalizations.some(item => item.kind === 'copyFirstEntityEffect'));
  assert.equal(codesOf(gate).includes('NS5_WORKFLOWS_EFFECT'), false);
});

void test('rules40: ID_DUPLICATE with the same sentence', () => {
  const rule = { ruleId: 'closedStays', description: 'A closed record stays closed.', entityId: 'Item' };
  const same = normalizeNs5RulesPayload({ rules: [{ ...rule, entityId: '' }, rule] });
  assert.deepEqual(Object.keys(same.rules), ['closedStays']);
  assert.deepEqual(same.duplicateRuleIds, []);
  assert.equal(same.governs.closedStays, 'Item');
  assert.deepEqual(same.normalizations.map(item => item.kind), ['repeatedRuleDropped']);
  const other = normalizeNs5RulesPayload({ rules: [rule, { ...rule, description: 'Another sentence.' }] });
  assert.ok(codesOf(validateNs5Rules(other.rules, { duplicateRuleIds: other.duplicateRuleIds })).includes('NS5_RULES_ID_DUPLICATE'));
});

void test('access60: DISCLOSURE_FIELDS, a list that covers every field', () => {
  const item: Ns5AccessEntityView = { entityId: 'Item', party: 'none', fields: [{ fieldId: 'name' }], storage: { idField: 'id' } };
  const member: Ns5AccessActor = { ...actors[0], personEntity: '' };
  const grant = (mode: Ns5AccessGrant['disclosure']['mode'], allowedFields?: string[]): Ns5AccessGrant => ({
    grantId: 'all', actorRef: 'member', title: 'All', description: 'Reads.', entityRefs: ['Item'],
    dataScope: { mode: 'organization', description: 'All.' },
    disclosure: { mode, description: 'All.', ...(allowedFields ? { allowedFields } : {}) },
  });
  const every = ['Item.id', 'Item.name'];
  for (const mode of ['fieldsOnly', 'summaryOnly'] as const) {
    const done = applyNs5AccessFormNormalizations([grant(mode, every)], [item], [member]);
    assert.equal(done.grants[0].disclosure.mode, 'fullRecord', mode);
    assert.deepEqual(done.normalizations.map(entry => entry.kind), ['disclosureFullRecord']);
  }
  // A summary with no list, or a part of the fields, says something.
  assert.equal(applyNs5AccessFormNormalizations([grant('summaryOnly')], [item], [member]).grants[0].disclosure.mode, 'summaryOnly');
  assert.equal(applyNs5AccessFormNormalizations([grant('summaryOnly', ['Item.name'])], [item], [member]).grants[0].disclosure.mode, 'summaryOnly');
});

void test('integration70: generated without secret', () => {
  const { normalized, gate } = integrationOf({
    externalSystems: [system({ system: 'remoteHost', setting: 'accessKey', operation: 'noteChanged' }, { secret: false, generated: true })],
  });
  assert.equal('generated' in normalized.externalSystems[0].settings[0], false);
  assert.ok(normalized.normalizations.some(item => item.kind === 'dropGeneratedWithoutSecret'));
  assert.equal(codesOf(gate).includes('NS5_INTEGRATION_SYSTEM_SETTING'), false);
});

void test('integration70: MAPS_FIELD listed twice, equal rows', () => {
  const row = { field: 'Item.name', from: 'Source.name' };
  const inbound = (maps: unknown[]) => ({ inbound: [{ id: 'itemArrived', kind: 'event', from: 'sales', description: 'Arrives.', maps }] });
  const same = integrationOf(inbound([row, { ...row }]));
  assert.deepEqual(same.normalized.inbound[0].maps, [row]);
  assert.ok(same.normalized.normalizations.some(item => item.kind === 'dropRepeatedMapsRow'));
  assert.equal(same.gate.issues.some(issue => /listed twice/.test(issue.message)), false);
  const different = integrationOf(inbound([row, { ...row, from: 'Source.title' }]));
  assert.equal(different.normalized.inbound[0].maps?.length, 2);
});
