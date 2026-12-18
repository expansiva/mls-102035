/// <mls fileReference="_102035_/l2/agentNewSolution5/schemaStrict.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

// l4_p4_227 s1: a schema with `oneOf` is sent to the provider with strict off, and without strict the model drops required fields.
// `anyOf` gives the same result when the alternatives are disjoint and goes with strict on (precedent: mls-102020@639fa670).

const schemasDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'schemas');
const files = readdirSync(schemasDir).filter(name => name.endsWith('.json')).sort();

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => value !== null && typeof value === 'object' && !Array.isArray(value);
const load = (name: string): Json => JSON.parse(readFileSync(path.join(schemasDir, name), 'utf8')) as Json;

void test('no NS5 schema uses oneOf, allOf or not at any level (the strict converter refuses them)', () => {
  const found: string[] = [];
  const walk = (value: unknown, where: string): void => {
    if (Array.isArray(value)) { value.forEach((item, index) => walk(item, `${where}[${index}]`)); return; }
    if (!isRecord(value)) return;
    for (const [key, child] of Object.entries(value)) {
      if (key === 'oneOf' || key === 'allOf' || key === 'not') found.push(`${where}.${key}`);
      walk(child, `${where}.${key}`);
    }
  };
  assert.ok(files.length > 0);
  for (const name of files) walk(load(name), name);
  assert.deepEqual(found, []);
});

function discriminators(alternatives: unknown[], property: string): unknown[][] {
  return alternatives.map(alternative => {
    const spec = ((alternative as Json).properties as Json | undefined)?.[property] as Json | undefined;
    assert.ok(spec, `every alternative declares ${property}`);
    return 'const' in spec ? [spec.const] : (spec.enum as unknown[]);
  });
}

function assertDisjoint(sets: unknown[][], label: string): void {
  const seen = new Set<string>();
  for (const set of sets) {
    for (const value of set) {
      const key = JSON.stringify(value);
      assert.equal(seen.has(key), false, `${label}: the value ${key} is accepted by two alternatives`);
      seen.add(key);
    }
  }
}

void test('the alternatives that were oneOf stay disjoint by their own discriminator, so anyOf accepts exactly what oneOf did', () => {
  const workflows = load('workflows.schema.json');
  const defs = workflows.$defs as Record<string, Json>;
  const trigger = defs.trigger.anyOf as unknown[];
  assert.equal(trigger.length, 3);
  assertDisjoint(discriminators(trigger, 'kind'), 'trigger.kind');
  const task = defs.task.anyOf as unknown[];
  assert.equal(task.length, 4);
  assertDisjoint(discriminators(task, 'kind'), 'task.kind');
  const wait = task.find(item => ((item as Json).properties as Json).wake) as Json;
  const wake = ((wait.properties as Json).wake as Json).anyOf as unknown[];
  assert.equal(wake.length, 2);
  assertDisjoint(discriminators(wake, 'mode'), 'wake.mode');
  const decision = defs.journeyDecision.anyOf as unknown[];
  assert.equal(decision.length, 2);
  assertDisjoint(discriminators(decision, 'inProcess'), 'journeyDecision.inProcess');
  const entity = load('ontology-entity.schema.json');
  const by = ((entity.$defs as Record<string, Json>).transitionBy.anyOf as Json[]).map(item => item.type);
  assert.deepEqual(by, ['string', 'array']);
  // l4_p4_264: a `derived[]` item is an enum, which carries `values`, or any other type; `type` tells them apart.
  // l4_p4_372: a field is one of three. `fieldPlain` and `fieldGroup` both use `type: object`; they stay exclusive
  // because one requires `filledBy` and forbids `fields`, and the other requires `fields` and forbids `filledBy`.
  const v3 = (load('ontology-entity-v3.schema.json').$defs as Record<string, Json>);
  const derived = (v3.derivedField.anyOf as Array<{ $ref: string }>).map(item => v3[item.$ref.split('/').pop() as string]);
  assert.equal(derived.length, 2);
  assertDisjoint(discriminators(derived, 'type'), 'derivedField.type');
  const fieldRefs = (v3.field.anyOf as Array<{ $ref: string }>).map(item => item.$ref.split('/').pop());
  assert.deepEqual(fieldRefs, ['fieldPlain', 'fieldEnum', 'fieldGroup']);
});
