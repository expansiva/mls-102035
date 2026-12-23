/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/formNormalize.test.ts" enhancement="_blank"/>
// l4_p4_422: what is only form is written by the code and recorded; one test per row of the table.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ddm } from '/_102034_/l4/ontology/ddm.defs.js';
import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { tdm } from '/_102034_/l4/ontology/tdm.defs.js';
import {
  normalizeNs5OntologyEntityV3,
  normalizeNs5OntologyPlanV3,
  type Ns5OntologyV3Normalization,
} from '/_102035_/l2/solution/gates/ontology30/contractsV3.js';
import { validateNs5OntologyEntityV3, validateNs5OntologyPlanV3 } from '/_102035_/l2/solution/gates/ontology30/gateV3.js';

const gateContext = { moduleName: 'bar', mdm, tdm, ddm };
const code = { id: 'code', type: 'string', title: 'Code', required: true, indexed: true };

type Raw = Record<string, unknown>;

function planOf(entities: Raw[] = [], relationships: Raw[] = []) {
  return normalizeNs5OntologyPlanV3({
    businessDomain: 'Bar',
    entities: [
      { entityId: 'Tab', kind: 'entity', class: 'core', storageKind: 'relational', title: 'Tab', description: 'x', displayField: 'code' },
      { entityId: 'Table', kind: 'entity', class: 'core', storageKind: 'relational', title: 'Table', description: 'x', displayField: 'code' },
      ...entities,
    ],
    relationships,
  } as never, 'bar');
}

const link = (relationshipId: string, patch: Raw = {}): Raw =>
  ({ relationshipId, from: 'Tab', to: 'Table', type: 'manyToOne', required: true, mode: 'fk', field: 'Tab.tableId', description: 'x', ...patch });

/** Builds one entity of the plan and reads the gate on it, as the step does. */
function build(raw: Raw, plan = planOf(), entityId = 'Tab') {
  const normalizations: Ns5OntologyV3Normalization[] = [];
  const entity = normalizeNs5OntologyEntityV3(
    { relationships: [], capabilities: [], rules: [], ...raw } as never,
    entityId,
    { moduleName: 'bar', mdm, tdm, ddm, plan },
    normalizations,
  )! as any;
  const issues = validateNs5OntologyEntityV3(entity, plan, gateContext).issues.filter(issue => issue.severity === 'error').map(issue => issue.code);
  const details = normalizations.filter(item => item.kind !== 'derivedFromPlatform').map(item => item.detail);
  return { entity, issues, details };
}

const fields = (...items: Raw[]) => ({ record: { fields: items } });
const fixed = (details: string[], gate: string) => details.some(detail => detail.startsWith(gate));

test('a module capability outside the spelling is joined as lowerCamel; when the result exists it stays for the gate', () => {
  const out = build({ ...fields(code), capabilities: [{ id: 'bar.locate.livres', sentence: 'free tables' }] });
  assert.deepEqual(Object.keys(out.entity.capabilities), ['bar.locateLivres']);
  assert.deepEqual(out.issues, []);
  assert.ok(out.details.includes('capability bar.locate.livres → bar.locateLivres'));
  const twice = build({ ...fields(code), capabilities: [{ id: 'bar.locate_livres', sentence: 'a' }, { id: 'bar.locateLivres', sentence: 'b' }] });
  assert.deepEqual(twice.issues, ['NS5_ONTOLOGY_CAPABILITY_ID']);
});

test('a module prefix in another case is the module\'s, on a capability and on a rule', () => {
  const plan = normalizeNs5OntologyPlanV3({
    businessDomain: 'Bar',
    entities: [{ entityId: 'Tab', kind: 'entity', class: 'core', storageKind: 'relational', title: 'Tab', description: 'x', displayField: 'code' }],
    relationships: [],
  } as never, 'barTabs');
  const normalizations: Ns5OntologyV3Normalization[] = [];
  const entity = normalizeNs5OntologyEntityV3({
    ...fields(code), relationships: [], rules: ['bartabs.oneTab'],
    capabilities: [{ id: 'bartabs.locateFree', sentence: 'x' }, { id: 'bar_tabs.close', sentence: 'y' }],
  } as never, 'Tab', { moduleName: 'barTabs', mdm, tdm, ddm, plan }, normalizations)! as any;
  assert.deepEqual(Object.keys(entity.capabilities), ['barTabs.locateFree', 'barTabs.close']);
  assert.deepEqual(entity.rules, ['oneTab']);
  assert.deepEqual(validateNs5OntologyEntityV3(entity, plan, { ...gateContext, moduleName: 'barTabs' }).issues, []);
});

test('a rule outside the spelling is joined, in the list and in the transition that cites it', () => {
  const states = [{ state: 'open', reachedBy: 'actor' }, { state: 'closed', reachedBy: 'actor' }];
  const out = build({
    ...fields(code), rules: ['taxa_extra'], lifecycleStates: states,
    transitions: [{ transitionId: 'close', from: ['open'], to: 'closed', by: ['waiter'], description: 'x', ruleRefs: ['taxa_extra'] }],
  });
  assert.deepEqual(out.entity.rules, ['taxaExtra']);
  assert.deepEqual(out.entity.transitions[0].ruleRefs, ['taxaExtra']);
  assert.deepEqual(out.issues, []);
  assert.deepEqual(build({ ...fields(code), rules: ['taxa_extra', 'taxaExtra'] }).issues, ['NS5_ONTOLOGY_RULE_ID']);
});

test('a relationship id outside the spelling is joined in the plan and in the entity', () => {
  const plan = planOf([], [link('tab_table')]);
  assert.equal(plan.relationships[0].relationshipId, 'tabTable');
  assert.deepEqual(validateNs5OntologyPlanV3(plan, gateContext).issues, []);
  const out = build({ ...fields(code), relationships: [{ name: 'table', relationshipId: 'tab_table', to: 'Table', cardinality: 'N:1' }] }, plan);
  assert.equal(out.entity.relationships.table.relationshipId, 'tabTable');
  assert.deepEqual(out.issues, []);
  const clash = planOf([], [link('tabTable'), link('tab_table')]);
  assert.ok(validateNs5OntologyPlanV3(clash, gateContext).issues.some(issue => issue.code === 'NS5_ONTOLOGY_RELATIONSHIP_ID'));
});

const shown = (displayField: string, raw: Raw) => {
  const plan = planOf([{ entityId: 'Item', kind: 'entity', class: 'core', storageKind: 'relational', title: 'Item', description: 'x', displayField }]);
  return build(raw, plan, 'Item');
};
const text = (id: string, patch: Raw = {}): Raw => ({ id, type: 'string', title: id, ...patch });
const inDetails = (...items: Raw[]): Raw => ({ id: 'details', type: 'object', fields: items });

test('displayField not created: the same field id elsewhere in the record', () => {
  const out = shown('details.general.label', fields(text('other', { required: true, indexed: true }), inDetails(text('label'))));
  assert.equal(out.entity.displayField, 'details.label');
  assert.deepEqual(out.issues, []);
});

test('displayField not created: the first required and unique text, else the first required text', () => {
  const unique = shown('label', fields(text('first', { required: true, indexed: true }), text('plate', { required: true, unique: true, indexed: true })));
  assert.equal(unique.entity.displayField, 'plate');
  assert.ok(unique.details.includes('label → plate'));
  const keyed = shown('label', { ...fields(text('first', { required: true, indexed: true }), text('plate', { required: true, indexed: true })), uniqueKeys: [['plate']] });
  assert.equal(keyed.entity.displayField, 'plate');
  const required = shown('label', fields(text('note', { indexed: true }), inDetails(text('first', { required: true }))));
  assert.equal(required.entity.displayField, 'details.first');
});

test('displayField not created: the sequence number; with none of these the gate says so', () => {
  const sequence = shown('label', {
    ...fields({ id: 'number', type: 'integer', indexed: true, description: 'From sequence.next.' }),
    capabilities: [{ id: 'sequence.next', sentence: 'numbers it' }],
  });
  assert.equal(sequence.entity.displayField, 'number');
  assert.deepEqual(sequence.issues, []);
  const none = shown('name', fields({ id: 'count', type: 'integer', indexed: true }, inDetails({ id: 'lines', type: 'object', collection: true, fields: [text('label', { required: true })] })));
  assert.equal(none.entity.displayField, 'name');
  assert.deepEqual(none.issues, ['NS5_ONTOLOGY_DISPLAY_FIELD_UNRESOLVED']);
});

test('CARDINALITY_INCOHERENT: the cardinality of the plan is written', () => {
  const out = build({ ...fields(code), relationships: [{ name: 'table', relationshipId: 'tabTable', to: 'Table', cardinality: '1:N' }] }, planOf([], [link('tabTable')]));
  assert.equal(out.entity.relationships.table.cardinality, 'N:1');
  assert.deepEqual(out.issues, []);
  assert.ok(fixed(out.details, 'NS5_ONTOLOGY_CARDINALITY_INCOHERENT'));
});

test('FK_FIELD_UNRESOLVED: the column of the plan is created, and a copy inside details moves to it', () => {
  const out = build(fields(code, inDetails(text('tableId', { title: 'Table' }))), planOf([], [link('tabTable')]));
  assert.deepEqual(out.entity.record.fields.tableId, { title: 'Table', type: 'record', to: ['Table'], indexed: true, required: true });
  assert.equal('tableId' in out.entity.record.fields.details.fields, false);
  assert.deepEqual(out.issues, []);
  assert.ok(fixed(out.details, 'NS5_ONTOLOGY_FK_FIELD_UNRESOLVED'));
});

test('RELATIONSHIP_UNKNOWN and RELATIONSHIP_SIDE: a link that is not of the plan is taken out', () => {
  const plan = planOf(
    [{ entityId: 'Cook', kind: 'entity', class: 'core', title: 'Cook', description: 'x', displayField: 'code' }],
    [link('cookTable', { from: 'Cook', field: 'Cook.tableId' })],
  );
  const out = build({
    ...fields(code),
    relationships: [
      { name: 'ghost', relationshipId: 'ghost', to: 'Table', cardinality: 'N:1' },
      { name: 'foreign', relationshipId: 'cookTable', to: 'Table', cardinality: 'N:1' },
    ],
  }, plan);
  assert.deepEqual(out.entity.relationships, {});
  assert.deepEqual(out.issues, []);
  assert.ok(fixed(out.details, 'NS5_ONTOLOGY_RELATIONSHIP_UNKNOWN'));
  assert.ok(fixed(out.details, 'NS5_ONTOLOGY_RELATIONSHIP_SIDE'));
});

test('DETAILS_MISSING, COLUMN_IS_OBJECT and COLUMN_WITHOUT_INDEX', () => {
  assert.deepEqual(build(fields(code)).entity.record.fields.details, { type: 'object', required: true, fields: {} });
  const out = build(fields(code, { id: 'size', type: 'integer' }, { id: 'extra', type: 'object', indexed: true, fields: [text('a')] }));
  assert.equal(out.entity.record.fields.size.indexed, true);
  assert.equal('extra' in out.entity.record.fields, false);
  assert.equal(out.entity.record.fields.details.fields.extra.type, 'object');
  assert.equal('indexed' in out.entity.record.fields.details.fields.extra, false);
  assert.deepEqual(out.issues, []);
});

test('CAPABILITY_EMPTY: a catalog id takes the catalog sentence; a module id with no sentence leaves', () => {
  const out = build({ ...fields(code), capabilities: [{ id: 'sequence.next', sentence: '' }, { id: 'bar.close', sentence: '' }] });
  assert.equal(out.entity.capabilities['sequence.next'], tdm.capabilities['sequence.next'].sentence);
  assert.equal('bar.close' in out.entity.capabilities, false);
  assert.deepEqual(out.issues, []);
});

test('GROUP_FILLED_BY and TIMEFIELD_NOT_TIMESERIES: the key that is too much leaves', () => {
  const out = build({ ...fields(code, inDetails({ id: 'group', type: 'object', filledBy: 'module', fields: [text('a')] })), timeField: 'code' });
  assert.equal('filledBy' in out.entity.record.fields.details.fields.group, false);
  assert.equal('timeField' in out.entity.storage, false);
  assert.deepEqual(out.issues, []);
});

test('DDM_HAS_WRITER, DDM_UNIQUE_KEY, CONNECTION_NOT_EXTERNAL and the external rows of the plan', () => {
  const plan = planOf([
    { entityId: 'Daily', kind: 'entity', class: 'supporting', family: 'ddm', storageKind: 'timeSeries', title: 'Daily', description: 'x', displayField: 'code', writer: 'crud', connectionId: 'cm' },
    { entityId: 'Invoice', kind: 'external', connectionId: 'erp', class: 'core', subtype: 'Person', initialData: 'x', retentionDays: 9, storageKind: 'relational', title: 'Invoice', description: 'x', displayField: 'code' },
  ]);
  assert.deepEqual(validateNs5OntologyPlanV3(plan, gateContext).issues, []);
  const daily = build({ ...fields(code), uniqueKeys: [['code']] }, plan, 'Daily');
  assert.equal('uniqueKeys' in daily.entity, false);
  assert.deepEqual(daily.issues, []);
});

test('EXTERNAL_LIFECYCLE, _TRANSITIONS, _UNIQUE_KEYS, _STORAGE and _CAPABILITIES: an outside record keeps none', () => {
  const plan = planOf([{ entityId: 'Invoice', kind: 'external', connectionId: 'erp', title: 'Invoice', description: 'x', displayField: 'code' }]);
  const out = build({
    ...fields(code), capabilities: [{ id: 'bar.pay', sentence: 'x' }], uniqueKeys: [['code']],
    lifecycleStates: [{ state: 'open', reachedBy: 'actor' }], transitions: [{ transitionId: 'close', from: ['open'], to: 'closed', by: [] }],
  }, plan, 'Invoice');
  assert.deepEqual(out.entity.capabilities, {});
  for (const key of ['lifecycleStates', 'transitions', 'uniqueKeys', 'storage']) assert.equal(key in out.entity, false, key);
  assert.deepEqual(out.issues, []);
});

test('NAMESPACE_EMPTY_TEXT and PLATFORM_FIELD_LOOSENED: a role gets back what the platform declares', () => {
  const plan = planOf([{ entityId: 'Guest', kind: 'role', subtype: 'Person', title: 'Guest', description: 'x', displayField: 'details.identification.name' }]);
  const out = build(fields(inDetails(
    { id: 'identification', type: 'object', fields: [text('name'), { id: 'status', type: 'enum', values: ['Active', 'Banned'] }] },
    { id: 'bar', type: 'object', description: 'for example, the favourite drink' },
  )), plan, 'Guest');
  assert.deepEqual(out.entity.record.fields.details.fields.identification.fields.status.values, mdm.groups.identification.fields!.status.values);
  assert.deepEqual(out.issues, []);
  assert.ok(fixed(out.details, 'NS5_ONTOLOGY_PLATFORM_FIELD_LOOSENED'));
  assert.equal(validateNs5OntologyEntityV3(out.entity, plan, gateContext).issues.some(issue => issue.code === 'NS5_ONTOLOGY_NAMESPACE_EMPTY_TEXT'), false);
});

const reading = (name: string, relationshipId: string, to: string, cardinality = 'N:1'): Raw =>
  ({ name, relationshipId, to, cardinality, requiredWhen: 'always' });

test('l4_p4_427: a link over a required key is required whatever requiredWhen says; a condition over an empty key stays', () => {
  const keyed = build({ ...fields(code), relationships: [reading('table', 'tabTable', 'Table')] }, planOf([], [link('tabTable')]));
  assert.equal(keyed.entity.relationships.table.required, true);
  assert.ok(keyed.details.includes('relationships.table.required: true, the key Tab.tableId is required'));
  const empty = build({ ...fields(code), relationships: [reading('table', 'tabTable', 'Table')] }, planOf([], [link('tabTable', { required: false })]));
  assert.equal(empty.entity.relationships.table.required, 'always');
});

test('l4_p4_427: the side without the key never says required, and via decides the side, never direction', () => {
  const other = build({ ...fields(code), relationships: [reading('tabs', 'tabTable', 'Tab', '1:N')] }, planOf([], [link('tabTable')]), 'Table');
  assert.equal(other.entity.relationships.tabs.direction, 'to');
  assert.equal('required' in other.entity.relationships.tabs, false);
  // The key on the side `direction` calls 'to'.
  const plan = planOf([], [link('tableTabs', { from: 'Table', to: 'Tab', type: 'oneToMany' })]);
  const keyed = build({ ...fields(code), relationships: [reading('table', 'tableTabs', 'Table')] }, plan);
  assert.equal(keyed.entity.relationships.table.direction, 'to');
  assert.equal(keyed.entity.relationships.table.required, true);
});
