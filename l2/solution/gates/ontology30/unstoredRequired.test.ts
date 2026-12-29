/// <mls fileReference="_102035_/l2/solution/gates/ontology30/unstoredRequired.test.ts" enhancement="_blank"/>

import test from 'node:test';
import assert from 'node:assert/strict';
import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import {
  normalizeNs5OntologyEntityV3,
  normalizeNs5OntologyPlanV3,
} from '/_102035_/l2/solution/gates/ontology30/contractsV3.js';
import type { Ns5OntologyFieldV3 } from '/_102035_/l2/solution/types.js';

const planOf = (entities: Record<string, unknown>[]) => normalizeNs5OntologyPlanV3({
  businessDomain: 'Shop',
  entities,
  relationships: [],
} as never, 'shop');

const tablePlan = planOf([
  { entityId: 'Note', kind: 'entity', class: 'core', title: 'Note', description: 'A note.', displayField: 'id' },
]);
const ddmPlan = planOf([
  { entityId: 'Board', kind: 'entity', family: 'ddm', class: 'core', title: 'Board', description: 'A board.', displayField: 'id' },
]);
const rolePlan = planOf([
  { entityId: 'Student', kind: 'role', family: 'mdm', subtype: 'Person', title: 'Student', description: 'A student.', displayField: 'details.identification.name' },
]);

function table(fields: Record<string, unknown>, derived?: unknown[]) {
  const entity = normalizeNs5OntologyEntityV3({
    record: { fields },
    ...(derived ? { derived } : {}),
    relationships: [],
    capabilities: [],
    rules: [],
  }, 'Note', { moduleName: 'shop', mdm, plan: tablePlan }, [])!;
  return entity.record.fields as Record<string, Ns5OntologyFieldV3>;
}

function role(own: Record<string, unknown>) {
  const entity = normalizeNs5OntologyEntityV3({
    record: { fields: { details: { type: 'object', fields: {
      identification: { type: 'object', fields: { name: { type: 'string', required: true } } },
      shop: { type: 'object', fields: own },
    } } } },
    relationships: [],
    capabilities: [],
    rules: [],
  }, 'Student', { moduleName: 'shop', mdm, plan: rolePlan }, [])!;
  return entity.record.fields as Record<string, Ns5OntologyFieldV3>;
}

test('details that holds only derived values is not required, including a derived[] item', () => {
  const written = table({
    details: { type: 'object', required: true, fields: { total: { type: 'integer', derived: true, required: true } } },
  });
  assert.equal('required' in written.details, false);
  assert.equal(written.details.fields?.total.derived, true);

  const folded = table({}, [{ id: 'total', type: 'integer', title: 'Total', description: 'Sum.', ruleRefs: [] }]);
  assert.equal('required' in folded.details, false);
  assert.equal(folded.details.fields?.total.derived, true);
});

test('details that also stores one value stays required', () => {
  const fields = table({
    details: { type: 'object', required: true, fields: {
      total: { type: 'integer', derived: true },
      note: { type: 'string', required: true },
    } },
  });
  assert.equal(fields.details.required, true);
  assert.equal(fields.details.fields?.note.required, true);
});

test('a nested group of only derived values loses required; the document that stores something keeps it', () => {
  const fields = table({
    details: { type: 'object', required: true, fields: {
      box: { type: 'object', required: true, fields: {
        inner: { type: 'object', required: true, fields: { total: { type: 'number', derived: true } } },
      } },
      note: { type: 'string' },
    } },
  });
  assert.equal(fields.details.required, true);
  assert.equal('required' in (fields.details.fields?.box ?? {}), false);
  assert.equal('required' in (fields.details.fields?.box.fields?.inner ?? {}), false);
});

test('an inner object without parts stores its value: it stays required and holds details', () => {
  const fields = table({
    details: { type: 'object', required: true, fields: {
      total: { type: 'integer', derived: true },
      address: { type: 'object', of: 'Address', required: true },
    } },
  });
  assert.equal(fields.details.required, true);
  assert.equal(fields.details.fields?.address.required, true);
});

test('a derived inner object stores nothing, whatever its parts say', () => {
  const fields = table({
    details: { type: 'object', required: true, fields: {
      summary: { type: 'object', required: true, derived: true, fields: { note: { type: 'string' } } },
    } },
  });
  assert.equal('required' in fields.details, false);
  assert.equal('required' in (fields.details.fields?.summary ?? {}), false);
});

test('an empty details document is not required', () => {
  const fields = table({});
  assert.deepEqual(fields.details, { type: 'object', fields: {} });
});

test('a ddm table keeps details required: the engine writes the calculated row', () => {
  const empty = normalizeNs5OntologyEntityV3({
    record: { fields: {} },
    relationships: [], capabilities: [], rules: [],
  }, 'Board', { moduleName: 'shop', mdm, plan: ddmPlan }, [])!;
  const fields = empty.record.fields as Record<string, Ns5OntologyFieldV3>;
  assert.equal(fields.details.required, true);
  assert.equal(fields.details.derived, true);

  const calculated = normalizeNs5OntologyEntityV3({
    record: { fields: { details: { type: 'object', required: true, fields: { total: { type: 'integer' } } } } },
    relationships: [], capabilities: [], rules: [],
  }, 'Board', { moduleName: 'shop', mdm, plan: ddmPlan }, [])!;
  const row = calculated.record.fields as Record<string, Ns5OntologyFieldV3>;
  assert.equal(row.details.required, true);
  assert.equal(row.details.fields?.total.derived, true);
  assert.equal(row.details.fields?.total.required, undefined);
});

test('the module namespace follows the same rule; the role details stays required', () => {
  const only = role({
    score: { type: 'object', required: true, fields: { total: { type: 'integer', derived: true } } },
  });
  assert.equal(only.details.required, true);
  const namespace = only.details.fields?.shop;
  assert.equal('required' in (namespace?.fields?.score ?? {}), false);

  const mixed = role({
    score: { type: 'object', required: true, fields: { total: { type: 'integer', derived: true } } },
    note: { type: 'string', required: true },
  });
  assert.equal(mixed.details.required, true);
  assert.equal(mixed.details.fields?.shop.fields?.note.required, true);
  assert.equal('required' in (mixed.details.fields?.shop.fields?.score ?? {}), false);
});
