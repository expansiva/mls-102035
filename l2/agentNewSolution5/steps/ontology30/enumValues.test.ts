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

function missingPropertyDescriptions(node: unknown, at: string, missing: string[]): void {
  if (!isRecord(node)) return;
  const properties = node.properties;
  if (isRecord(properties)) {
    for (const [key, child] of Object.entries(properties)) {
      const where = `${at}.properties.${key}`;
      if (!isRecord(child) || typeof child.description !== 'string' || child.description.trim() === '') missing.push(where);
      missingPropertyDescriptions(child, where, missing);
    }
  }
  const items = node.items;
  if (Array.isArray(items)) items.forEach((item, index) => missingPropertyDescriptions(item, `${at}.items[${index}]`, missing));
  else missingPropertyDescriptions(items, `${at}.items`, missing);
  if (Array.isArray(node.anyOf)) node.anyOf.forEach((item, index) => missingPropertyDescriptions(item, `${at}.anyOf[${index}]`, missing));
  const defs = node.$defs;
  if (isRecord(defs)) {
    for (const [name, def] of Object.entries(defs)) missingPropertyDescriptions(def, `${at}.$defs.${name}`, missing);
  }
}

void test('l4_p4_372: every property of the entity tool schema has a description', () => {
  const missing: string[] = [];
  missingPropertyDescriptions(SCHEMA, '$', missing);
  assert.deepEqual(missing, []);
  const defs = SCHEMA.$defs as Json;
  const filledBy = 'Who writes this value. `module`: the module\'s own flow writes it and the person never sends it. `person`: the person fills it (the file keeps no mark). Only on a field, never on a group: each field inside a group says it.';
  const payload = 'The fields the person fills in or chooses when doing this action. What the action only shows, or what the system records as a result, is not listed here.';
  for (const name of ['fieldPlain', 'fieldEnum']) {
    assert.equal((((defs[name] as Json).properties as Json).filledBy as Json).description, filledBy);
  }
  // l4_p4_390: the two deeper group copies keep the same description and the same filledBy × fields split.
  for (const name of ['fieldGroup', 'fieldGroup2', 'fieldGroup3']) {
    assert.equal((defs[name] as Json).description, 'A group of fields does not say who fills it; each field inside says it.');
    assert.equal('filledBy' in ((defs[name] as Json).properties as Json), false);
    assert.equal('fields' in ((defs[name] as Json).properties as Json), true);
  }
  assert.equal((((defs.transition as Json).properties as Json).payload as Json).description, payload);
});

void test('l4_p4_372: the entity tool refuses filledBy on a group and accepts a group whose leaves say who fills them', () => {
  const leaf = (id: string, filledBy: string): Json => ({ id, type: 'text', required: true, filledBy });
  const group = { id: 'details', type: 'object', required: true, fields: [leaf('qty', 'module'), leaf('note', 'person')] };
  assert.deepEqual(accepted(entity([group])), []);
  assert.notDeepEqual(accepted(entity([{ ...group, filledBy: 'module' }])), [], 'a group that says who fills it');
  const address = { id: 'place', type: 'object', required: true, filledBy: 'person', of: 'Address' };
  assert.deepEqual(accepted(entity([address])), [], 'an object with of and no fields stays a leaf');
  const trimmed = ns5EntityToolSchemaFor(SCHEMA, { kind: 'external' });
  const bare = (id: string): Json => ({ id, type: 'text', required: true });
  assert.deepEqual(accepted(entity([{ id: 'details', type: 'object', required: true, fields: [bare('qty'), bare('note')] }]), trimmed), []);
  for (const name of ['fieldGroup', 'fieldGroup2', 'fieldGroup3']) {
    const group = (trimmed.$defs as Record<string, Json>)[name] as Json;
    assert.equal('filledBy' in (group.properties as object), false, name);
    assert.equal('fields' in (group.properties as object), true, name);
  }
});

void test('l4_p4_264: the entity tool refuses an enum without values on a column, inside details and in derived[]', () => {
  const nested = (inner: Json): Json => ({ id: 'details', type: 'object', title: 'Details', required: true, fields: [inner] });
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
