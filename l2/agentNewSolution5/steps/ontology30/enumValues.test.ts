/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/enumValues.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { ns5EntityToolSchemaFor } from '/_102035_/l2/agentNewSolution5/steps/ontology30/agentNs5Ontology.js';
import {
  normalizeNs5OntologyEntityV3,
  normalizeNs5OntologyPlanV3,
} from '/_102035_/l2/solution/gates/ontology30/contractsV3.js';
import type { Ns5OntologyFieldsV3 } from '/_102035_/l2/solution/types.js';

// l4_p4_264: a field of `type: "enum"` always carries `values` (at least one), on a column, inside `details` and in a `derived[]` item.
// The tool schema is the guard; this is a small reader of the subset of JSON Schema it uses, because no validator is installed here.

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => value !== null && typeof value === 'object' && !Array.isArray(value);
const SCHEMA = JSON.parse(readFileSync(fileURLToPath(new URL('../../schemas/ontology-entity-v3.schema.json', import.meta.url)), 'utf8')) as Json;

function validate(root: Json, node: unknown, value: unknown, at = '$'): string[] {
  if (!isRecord(node)) return [];
  if (typeof node.$ref === 'string') {
    const target = node.$ref.slice(2).split('/').reduce<unknown>((cursor, key) => (isRecord(cursor) ? cursor[key] : undefined), root);
    return validate(root, target, value, at);
  }
  if (Array.isArray(node.anyOf)) {
    const tried = node.anyOf.map(alternative => validate(root, alternative, value, at));
    return tried.some(errors => errors.length === 0) ? [] : [`${at}: no alternative accepts it (${tried.map(errors => errors[0]).join(' | ')})`];
  }
  const errors: string[] = [];
  if ('const' in node && value !== node.const) errors.push(`${at}: not ${JSON.stringify(node.const)}`);
  if (Array.isArray(node.enum) && !node.enum.includes(value)) errors.push(`${at}: ${JSON.stringify(value)} is outside the enum`);
  if (node.type === 'object') {
    if (!isRecord(value)) return [`${at}: not an object`];
    for (const key of (node.required as string[] | undefined) ?? []) if (!(key in value)) errors.push(`${at}: ${key} is required`);
    const properties = (node.properties as Json | undefined) ?? {};
    for (const [key, child] of Object.entries(value)) {
      if (key in properties) errors.push(...validate(root, properties[key], child, `${at}.${key}`));
      else if (node.additionalProperties === false) errors.push(`${at}: ${key} is not allowed`);
    }
  }
  if (node.type === 'string' && typeof value === 'string' && typeof node.minLength === 'number' && value.length < node.minLength) errors.push(`${at}: shorter than ${node.minLength}`);
  if (node.type === 'array') {
    if (!Array.isArray(value)) return [`${at}: not an array`];
    if (typeof node.minItems === 'number' && value.length < node.minItems) errors.push(`${at}: fewer than ${node.minItems} items`);
    value.forEach((item, index) => errors.push(...validate(root, node.items, item, `${at}[${index}]`)));
  }
  return errors;
}

const column = (extra: Json): Json => ({ id: 'situation', type: 'enum', title: 'Situation', required: true, filledBy: 'person', ...extra });
const entity = (fields: Json[], derived: Json[] = []): Json => ({
  entityId: 'Bot', record: { fields }, relationships: [], capabilities: [], rules: [], derived,
});
const DOMAIN = [{ value: 'open', title: 'Open' }, { value: 'closed', title: 'Closed' }];
const accepted = (payload: Json, schema: Json = SCHEMA): string[] => validate(schema, schema, payload);

void test('l4_p4_264: the entity tool refuses an enum without values on a column, inside details and in derived[]', () => {
  const nested = (inner: Json): Json => ({ id: 'details', type: 'object', title: 'Details', required: true, filledBy: 'person', fields: [inner] });
  // The control: the same payloads with `values` are accepted, so the refusals below come from `values` and nothing else.
  assert.deepEqual(accepted(entity([column({ values: DOMAIN })])), []);
  assert.deepEqual(accepted(entity([nested(column({ values: DOMAIN }))])), []);
  assert.deepEqual(accepted(entity([], [{ id: 'situation', type: 'enum', title: 'Situation', description: 'x', ruleRefs: [], values: DOMAIN }])), []);

  assert.notDeepEqual(accepted(entity([column({})])), [], 'a column enum without values');
  assert.notDeepEqual(accepted(entity([nested(column({}))])), [], 'an enum inside details without values');
  assert.notDeepEqual(accepted(entity([nested(nested(column({})))])), [], 'an enum two levels down without values');
  assert.notDeepEqual(accepted(entity([column({ values: [] })])), [], 'an enum with an empty list');
  const blank = [{ value: '', title: 'Blank' }];
  assert.notDeepEqual(accepted(entity([column({ values: blank })])), [], 'an enum whose only item is blank');
  assert.notDeepEqual(accepted(entity([], [{ id: 'situation', type: 'enum', title: 'Situation', description: 'x', ruleRefs: [], values: blank }])), [], 'a derived enum whose only item is blank');
  assert.notDeepEqual(accepted(entity([], [{ id: 'situation', type: 'enum', title: 'Situation', description: 'x', ruleRefs: [] }])), [], 'a derived enum without values');

  // The tool of a role, an external record and a `ddm` table has no `filledBy`: the same two variants, the same refusal.
  const trimmed = ns5EntityToolSchemaFor(SCHEMA, { kind: 'role' });
  const bare = (extra: Json): Json => ({ id: 'situation', type: 'enum', title: 'Situation', required: true, ...extra });
  assert.deepEqual(accepted(entity([bare({ values: DOMAIN })]), trimmed), []);
  assert.notDeepEqual(accepted(entity([bare({})]), trimmed), []);
});

void test('l4_p4_264: a derived[] enum keeps its values in the record, and the type of a field list refuses an enum without them', () => {
  const plan = normalizeNs5OntologyPlanV3({
    businessDomain: 'Bots',
    entities: [{ entityId: 'Bot', kind: 'entity', class: 'core', storageKind: 'relational', title: 'Bot', description: 'x', displayField: 'name', writer: 'journey' }],
    relationships: [],
  } as never, 'bots');
  const built = normalizeNs5OntologyEntityV3({
    record: { fields: [{ id: 'name', type: 'string', title: 'Name', indexed: true, filledBy: 'person' }] },
    derived: [{ id: 'situation', type: 'enum', title: 'Situation', description: 'Open until closed.', ruleRefs: [], values: DOMAIN }],
    relationships: [], capabilities: [], rules: [], entityId: 'Bot',
  } as never, 'Bot', { moduleName: 'bots', mdm, plan }, [])!;
  assert.deepEqual(built.record.fields.details?.fields?.situation?.values, DOMAIN);

  // Checked by `tsc`: each line marked is an error the compiler must report, or the directive itself fails.
  const withValues: Ns5OntologyFieldsV3 = { status: { type: 'enum', values: ['open'] }, note: { type: 'text' } };
  // @ts-expect-error an enum without values
  const withoutValues: Ns5OntologyFieldsV3 = { status: { type: 'enum' } };
  // @ts-expect-error an enum with an empty list
  const emptyList: Ns5OntologyFieldsV3 = { status: { type: 'enum', values: [] } };
  const nestedWithout: Ns5OntologyFieldsV3 = { details: { type: 'object', fields: {
    // @ts-expect-error an enum without values, one level down
    status: { type: 'enum' },
  } } };
  assert.ok(withValues && withoutValues && emptyList && nestedWithout);
});
