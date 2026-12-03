/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/filledBy.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import {
  normalizeNs5OntologyEntityV3,
  normalizeNs5OntologyPlanV3,
} from '/_102035_/l2/solution/gates/ontology30/contractsV3.js';
import { entityShapeIssuesV3 } from '/_102035_/l2/solution/gates/ontology30/entityShapeV3.js';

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

void test('l4_p4_263: filledBy "system" is stored; "person" leaves no key, on a column and inside details', () => {
  const built = build([
    { id: 'number', type: 'integer', title: 'Number', filledBy: 'system' },
    { id: 'note', type: 'text', title: 'Note', filledBy: 'person' },
    { id: 'details', type: 'object', title: 'Details', filledBy: 'person', fields: [
      { id: 'stamp', type: 'timestamp', title: 'Stamp', filledBy: 'system' },
      { id: 'memo', type: 'text', title: 'Memo', filledBy: 'person' },
    ] },
  ]);
  const fields = built.record.fields;
  assert.equal(fields.number?.filledBy, 'system');
  assert.equal('filledBy' in fields.note!, false);
  assert.equal('filledBy' in fields.name!, false);
  assert.equal(fields.details?.fields?.stamp?.filledBy, 'system');
  assert.equal('filledBy' in fields.details!.fields!.memo!, false);
  assert.equal(fields.id?.derived, true);
  assert.equal('filledBy' in fields.id!, false);
  assert.deepEqual(entityShapeIssuesV3(built), []);
});
