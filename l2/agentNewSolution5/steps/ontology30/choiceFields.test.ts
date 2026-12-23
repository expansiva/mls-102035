/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/choiceFields.test.ts" enhancement="_blank"/>

// l4_p4_445 s2: a list of choices written without its values goes back to the model.

import assert from 'node:assert/strict';
import test from 'node:test';

import { ddm } from '/_102034_/l4/ontology/ddm.defs.js';
import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { tdm } from '/_102034_/l4/ontology/tdm.defs.js';
import {
  normalizeNs5OntologyEntityV3,
  normalizeNs5OntologyPlanV3,
} from '/_102035_/l2/solution/gates/ontology30/contractsV3.js';
import { validateNs5OntologyEntityV3 } from '/_102035_/l2/solution/gates/ontology30/gateV3.js';

const MESSAGE = 'a `record` field names in `to` what it points at; a closed list of choices is an `enum` with its `values`';

/** The issues of the two checks on a `Parcel` with these fields, as `[code, path]`. */
function refused(fields: Record<string, unknown>[], derived: Record<string, unknown>[] = []) {
  const plan = normalizeNs5OntologyPlanV3({
    businessDomain: 'Depot',
    entities: [{ entityId: 'Parcel', kind: 'entity', class: 'core', storageKind: 'relational', title: 'Parcel', description: 'x', displayField: 'label', writer: 'journey' }],
    relationships: [],
  } as never, 'depot');
  const entity = normalizeNs5OntologyEntityV3({
    entityId: 'Parcel',
    record: { fields: [{ id: 'label', type: 'string', title: 'Label', indexed: true }, ...fields] },
    derived, relationships: [], capabilities: [], rules: [],
  } as never, 'Parcel', { moduleName: 'depot', mdm, plan }, [])!;
  const issues = validateNs5OntologyEntityV3(entity, plan, { moduleName: 'depot', mdm, tdm, ddm }).issues
    .filter(issue => issue.code === 'NS5_ONTOLOGY_RECORD_WITHOUT_TO' || issue.code === 'NS5_ONTOLOGY_TEXT_IS_LIST');
  for (const issue of issues) assert.deepEqual([issue.severity, issue.message], ['error', MESSAGE]);
  return issues.map(issue => [issue.code, issue.path]);
}

void test('l4_p4_445: a record with no `to` is refused on a column, inside a group and on a derived field', () => {
  assert.deepEqual(refused([
    { id: 'carrier', type: 'record', title: 'Carrier' },
    { id: 'details', type: 'object', fields: [
      { id: 'packing', type: 'object', title: 'Packing', fields: [
        { id: 'material', type: 'record', title: 'Material', to: [] },
        { id: 'courier', type: 'record', title: 'Courier', to: ['Person'] },
      ] },
    ] },
  ], [{ id: 'nextHandler', type: 'record', title: 'Next handler', description: 'x', ruleRefs: [] }]), [
    ['NS5_ONTOLOGY_RECORD_WITHOUT_TO', 'entities.Parcel.record.fields.carrier'],
    ['NS5_ONTOLOGY_RECORD_WITHOUT_TO', 'entities.Parcel.record.fields.details.fields.packing.fields.material'],
    ['NS5_ONTOLOGY_RECORD_WITHOUT_TO', 'entities.Parcel.record.fields.details.fields.nextHandler'],
  ]);
});

void test('l4_p4_445: a text whose pattern only enumerates fixed words is refused', () => {
  const patterns = ['^(air|sea|road)$', '^(?:small|large)$', '^low$|^high$', '^(às-pressas|sem pressa)?$'];
  for (const type of ['string', 'text']) {
    for (const pattern of patterns) {
      assert.deepEqual(
        refused([{ id: 'details', type: 'object', fields: [{ id: 'mode', type, title: 'Mode', pattern }] }]),
        [['NS5_ONTOLOGY_TEXT_IS_LIST', 'entities.Parcel.record.fields.details.fields.mode']],
        `${type} ${pattern}`,
      );
    }
  }
});

void test('l4_p4_445: a format pattern, a single fixed word and an enum pass', () => {
  const patterns = [
    '^[A-Z]{3}-\\d{4}$', '^\\+?\\d{10,15}$', '^[a-z][A-Za-z0-9]*$', '^(BR|PT)-\\d+$', '^(\\d{5}|\\d{9})$',
    '^(ab|cd)[0-9]+$', '^(a|b)-(c|d)$', '^fixed$',
  ];
  assert.deepEqual(refused([
    ...patterns.map((pattern, index) => ({ id: `code${index}`, type: 'string', title: 'Code', indexed: true, pattern })),
    { id: 'size', type: 'enum', title: 'Size', indexed: true, values: [{ value: 'small', title: 'Small' }] },
  ]), []);
});
