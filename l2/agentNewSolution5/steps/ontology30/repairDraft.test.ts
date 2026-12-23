/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/repairDraft.test.ts" enhancement="_blank"/>

// l4_p4_445 s6: the current table of a repair goes to the model exactly as the tool returns it. Proved on every
// table stored in the repo: the draft passes the tool schema of that table, and read back as an answer it gives
// the same table.

import assert from 'node:assert/strict';
import { existsSync, globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { ddm } from '/_102034_/l4/ontology/ddm.defs.js';
import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { tdm } from '/_102034_/l4/ontology/tdm.defs.js';
import {
  flatJoinOptions,
  flatRepairDraft,
  ns5EntityToolSchemaFor,
} from '/_102035_/l2/agentNewSolution5/steps/ontology30/agentNs5Ontology.js';
import { normalizeNs5OntologyEntityV3, type Ns5OntologyV3PlanDraft } from '/_102035_/l2/solution/gates/ontology30/contractsV3.js';
import { extractNs4ClassicJsonObject } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';
import { joinNs5FlatEntity } from '/_102035_/l2/solution/helpers/ontologyFlatList.js';

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => value !== null && typeof value === 'object' && !Array.isArray(value);

const L2 = fileURLToPath(new URL('../../../', import.meta.url));
const SCHEMA = JSON.parse(readFileSync(fileURLToPath(new URL('../../schemas/ontology-entity-v3.schema.json', import.meta.url)), 'utf8')) as Json;

/** The subset of JSON Schema the entity tool uses: no validator is installed here. */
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
  if (node.type === 'string') {
    if (typeof value !== 'string') return [`${at}: not a string`];
    if (typeof node.minLength === 'number' && value.length < node.minLength) errors.push(`${at}: shorter than ${node.minLength}`);
    if (typeof node.pattern === 'string' && !new RegExp(node.pattern, 'u').test(value)) errors.push(`${at}: ${value} does not match`);
  }
  if (node.type === 'boolean' && typeof value !== 'boolean') errors.push(`${at}: not a boolean`);
  if ((node.type === 'number' || node.type === 'integer') && typeof value !== 'number') errors.push(`${at}: not a number`);
  if (node.type === 'array') {
    if (!Array.isArray(value)) return [`${at}: not an array`];
    if (typeof node.minItems === 'number' && value.length < node.minItems) errors.push(`${at}: fewer than ${node.minItems} items`);
    value.forEach((item, index) => errors.push(...validate(root, node.items, item, `${at}[${index}]`)));
  }
  return errors;
}

function defs(file: string): Json {
  return JSON.parse(extractNs4ClassicJsonObject(readFileSync(file, 'utf8'))) as Json;
}

interface Stored { file: string; entity: Json }

function storedTables(): Stored[] {
  return globSync('**/*.defs.ts', { cwd: L2 }).sort().flatMap(name => {
    const file = path.join(L2, name);
    const source = readFileSync(file, 'utf8');
    if (!source.includes('ns5-ontology-v3') || !source.includes('"record"')) return [];
    const entity = defs(file);
    return typeof entity.entityId === 'string' && isRecord(entity.record) ? [{ file: name, entity }] : [];
  });
}

/** The plan of the module of a stored table, from the files beside it: what the answer is read against. */
function planOf(file: string, tables: readonly Stored[]): Ns5OntologyV3PlanDraft {
  const folder = path.dirname(file);
  const entities = tables.filter(item => path.dirname(item.file) === folder).map(({ entity }) => {
    const storage = isRecord(entity.storage) ? { ...entity.storage } : undefined;
    delete storage?.timeField;
    const ddmRow = isRecord((entity.record as { fields: Json }).fields.details)
      && ((entity.record as { fields: { details: Json } }).fields.details.derived === true);
    return {
      entityId: entity.entityId, kind: entity.kind, family: entity.kind === 'role' ? 'mdm' : ddmRow ? 'ddm' : 'tdm',
      title: entity.title, description: entity.description, displayField: entity.displayField, writer: entity.writer,
      class: entity.class, storage, subtype: entity.subtype, roleTag: entity.roleTag, source: entity.source,
      connectionId: entity.connectionId, initialData: entity.initialData,
    };
  });
  const index = path.join(L2, folder, 'index.defs.ts');
  const relationships = existsSync(index) ? defs(index).relationships : [];
  return { moduleName: tables.find(item => item.file === file)!.entity.moduleName, entities, relationships } as unknown as Ns5OntologyV3PlanDraft;
}

function readAnswer(payload: Json, plan: Ns5OntologyV3PlanDraft, entityId: string): Json {
  const frozen = plan.entities.find(item => item.entityId === entityId)!;
  const joined = joinNs5FlatEntity(payload, flatJoinOptions(frozen, plan.moduleName));
  assert.ok(joined.ok && joined.result, `the draft joins: ${joined.ids.join(', ')}`);
  return JSON.parse(JSON.stringify(normalizeNs5OntologyEntityV3(joined.result, entityId, {
    moduleName: plan.moduleName, mdm, tdm, ddm, plan,
  }))) as Json;
}

/**
 * What two readings may differ in and still be the same table: a value with no label is the bare code,
 * `system` is the legacy word for `module`, and `default` and `link.target` are only ever written by hand
 * (the tool has neither).
 */
function comparable(table: Json): Json {
  return JSON.parse(JSON.stringify(table, (key, value) => {
    if (key === 'default' || key === 'target') return undefined;
    if (key === 'filledBy' && value === 'system') return 'module';
    return isRecord(value) && Object.keys(value).join() === 'value' ? value.value : value;
  })) as Json;
}

/** The table as the generator reads it today: an old file is brought to the form of now, a new one is itself. */
function read(table: Json, plan: Ns5OntologyV3PlanDraft, entityId: string): Json {
  const timeField = (table.storage as Json | undefined)?.timeField;
  return JSON.parse(JSON.stringify(normalizeNs5OntologyEntityV3({ ...table, timeField }, entityId, {
    moduleName: plan.moduleName, mdm, tdm, ddm, plan,
  }))) as Json;
}

void test('l4_p4_445 s6: every stored table goes to a repair in the shape of the tool, and reads back the same', () => {
  const tables = storedTables();
  assert.ok(tables.length > 80, `stored tables: ${tables.length}`);
  const refused: string[] = [];
  const changed: string[] = [];
  for (const { file, entity } of tables) {
    const plan = planOf(file, tables);
    const entityId = String(entity.entityId);
    const schema = ns5EntityToolSchemaFor(SCHEMA, plan.entities.find(item => item.entityId === entityId)!);
    const draft = flatRepairDraft({ entity, normalizations: [] }, schema) as Json;
    refused.push(...validate(schema, schema, draft).map(error => `${file} ${error}`));
    try {
      assert.deepEqual(comparable(readAnswer(draft, plan, entityId)), comparable(read(entity, plan, entityId)));
    } catch (error) {
      changed.push(`${file}: ${String((error as Error).message).slice(0, 900)}`);
    }
  }
  assert.deepEqual(refused.slice(0, 20), []);
  assert.deepEqual(changed.slice(0, 6), [], `${changed.length} tables changed: ${changed.map(line => line.split(':')[0]).join(' ')}`);
});
