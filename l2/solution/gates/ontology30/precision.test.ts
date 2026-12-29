/// <mls fileReference="_102035_/l2/solution/gates/ontology30/precision.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { normalizeNs5OntologyEntityV3, normalizeNs5OntologyPlanV3 } from '/_102035_/l2/solution/gates/ontology30/contractsV3.js';

function build(fields: Record<string, unknown>[]) {
  const plan = normalizeNs5OntologyPlanV3({
    businessDomain: 'Bots',
    entities: [{ entityId: 'Bot', kind: 'entity', class: 'core', storageKind: 'relational', title: 'Bot', description: 'x', displayField: 'name', writer: 'journey' }],
    relationships: [],
  } as never, 'bots');
  return normalizeNs5OntologyEntityV3({
    record: { fields: [{ id: 'name', type: 'string', title: 'Name', indexed: true, filledBy: 'person' }, ...fields] },
    relationships: [], capabilities: [], rules: [], entityId: 'Bot',
  } as never, 'Bot', { moduleName: 'bots', mdm, plan }, [])!;
}

void test('l4_p4_478: precision round-trips on number and money and is dropped elsewhere', () => {
  const built = build([
    { id: 'amount', type: 'money', title: 'Amount', precision: 2 },
    { id: 'rate', type: 'number', title: 'Rate', precision: 0 },
    { id: 'label', type: 'string', title: 'Label', precision: 2 },
    { id: 'count', type: 'integer', title: 'Count', precision: 2 },
    { id: 'wide', type: 'number', title: 'Wide', precision: 19 },
    { id: 'loose', type: 'money', title: 'Loose', precision: 1.5 },
  ]);
  const fields = built.record.fields;
  assert.equal(fields.amount?.precision, 2);
  assert.equal(fields.rate?.precision, 0);
  assert.equal('precision' in fields.label!, false);
  assert.equal('precision' in fields.count!, false);
  assert.equal('precision' in fields.wide!, false);
  assert.equal('precision' in fields.loose!, false);
  assert.equal('precision' in fields.name!, false);
});
