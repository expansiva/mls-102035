/// <mls fileReference="_102035_/l2/solution/helpers/ns4OptionalNeutral.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseNs4ClassicDefsSource } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';
import { createNs4FlexibleWorkerTool, optionalNeutralClassification, optionalNeutralNamesOf, unwrapNs4FlexibleWorkerPayload } from '/_102035_/l2/solution/helpers/ns4WorkerTools.js';

const SENTENCE = 'An optional property with a "none" value takes "none" when nothing in the request asks for another value.';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const NS5_SCHEMAS = path.resolve(HERE, '../../agentNewSolution5/schemas');
const NS5_STEPS = path.resolve(HERE, '../../agentNewSolution5');
const NRP_ROOT = path.resolve(HERE, '../../agentNewReleasePrompt');
const TELEGRAM = path.resolve(HERE, '../../../../mls-102047/l4/telegram/ontology');

function load(name: string): Record<string, unknown> {
  return JSON.parse(readFileSync(path.join(NS5_SCHEMAS, name), 'utf8')) as Record<string, unknown>;
}

function readCalls(dir: string): string[] {
  const names: string[] = [];
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules') continue;
        walk(full);
      } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')) {
        const text = readFileSync(full, 'utf8');
        for (const match of text.matchAll(/readAgentJson(?:<[^'"]*>)?\(\s*'schemas'\s*,\s*'([^']+)'/g)) names.push(match[1]);
      }
    }
  };
  walk(dir);
  return [...new Set(names)].sort();
}

function artifactOf(tool: mls.msg.LLMTool): Record<string, unknown> {
  const parameters = tool.function.parameters as { properties: { result: Record<string, unknown> }; $defs?: Record<string, unknown> };
  const result = structuredClone(parameters.properties.result);
  if (parameters.$defs) result.$defs = structuredClone(parameters.$defs);
  return result;
}

function enumsNamed(value: unknown, name: string, found: unknown[][] = []): unknown[][] {
  if (Array.isArray(value)) {
    value.forEach(item => enumsNamed(item, name, found));
    return found;
  }
  if (!value || typeof value !== 'object') return found;
  const record = value as Record<string, unknown>;
  const properties = record.properties;
  if (properties && typeof properties === 'object' && !Array.isArray(properties)) {
    const property = (properties as Record<string, unknown>)[name];
    if (property && typeof property === 'object' && Array.isArray((property as { enum?: unknown }).enum)) {
      found.push([...(property as { enum: unknown[] }).enum]);
    }
  }
  for (const child of Object.values(record)) enumsNamed(child, name, found);
  return found;
}

const ns5Read = readCalls(NS5_STEPS);
const nrpRead = readCalls(NRP_ROOT);

void test('NS5 reads the v3 schemas through readAgentJson; the v2 ontology schemas are not read', () => {
  assert.deepEqual(ns5Read, [
    'access.schema',
    'integration.schema',
    'journey.schema',
    'judge.schema',
    'module.schema',
    'ontology-entity-v3.schema',
    'ontology-plan-v3.schema',
    'ontology-settings.schema',
    'operation.schema',
    'rules.schema',
    'workflows.schema',
  ]);
  assert.equal(ns5Read.includes('ontology-plan.schema'), false);
  assert.equal(ns5Read.includes('ontology-entity.schema'), false);
  assert.deepEqual(nrpRead, []);
  // l4_p4_417: review.schema and assumptions.schema are loaded by the reading NS5 and the New Release share.
  const shared = readFileSync(path.resolve(HERE, '../reviewReading.ts'), 'utf8');
  for (const name of ['review', 'assumptions']) assert.match(shared, new RegExp(`readAgentJson<[^\\n]*>\\('schemas', '${name}\\.schema'`, 'u'));
});

void test('l4_p4_247: the mounted tool gains "none" only on an optional for real (of); class, subtype and effect get none', () => {
  const mount = (name: string) => artifactOf(createNs4FlexibleWorkerTool('submit', 'Submit the artifact.', load(name)));
  const entityTool = createNs4FlexibleWorkerTool('submit', 'Submit the artifact.', load('ontology-entity-v3.schema.json'));
  assert.equal(entityTool.function.description.endsWith(SENTENCE), true);
  const journeyTool = createNs4FlexibleWorkerTool('submit', 'Submit the artifact.', load('journey.schema.json'));
  assert.equal(journeyTool.function.description.includes(SENTENCE), false);
  const entity = artifactOf(entityTool);
  const plan = mount('ontology-plan-v3.schema.json');
  const journey = artifactOf(journeyTool);
  const integration = mount('integration.schema.json');
  // l4_p4_264: `of` sits on both variants of the field (an enum, and every other type), so it is widened once in each.
  // l4_p4_372: `fieldGroup` is a third field shape and carries `of` and `display` as well, so each list is widened once more.
  // The flat entity schema keeps `of` and `display` on the leaf and on the one group, so each list has three.
  const ofWithNone = ['Address', 'GeoPoint', 'PrivacyConsent', 'ContactSummary', 'none'];
  const displayValues = ['normal', 'onRequest', 'never'];
  assert.deepEqual(enumsNamed(entity, 'of'), [ofWithNone, ofWithNone, ofWithNone]);
  assert.deepEqual(enumsNamed(entity, 'display'), [displayValues, displayValues, displayValues]);
  // `whenMissing.source` of a maps row has a `none` of its own (a domain value); the tool adds none to it.
  assert.deepEqual(enumsNamed(integration, 'source'), [['fixed', 'computed', 'person', 'none']]);
  assert.equal(JSON.stringify(integration).split('"none"').length - 1, 1, 'integration tool has no added none');
  for (const [name, artifact] of [['plan', plan], ['journey', journey]] as const) {
    assert.equal(JSON.stringify(artifact).includes('"none"'), false, `${name} tool has no none (class, subtype and effect are required when they apply)`);
  }
  assert.deepEqual(optionalNeutralNamesOf(load('ontology-plan-v3.schema.json')).required, ['class', 'subtype']);
  assert.ok(enumsNamed(plan, 'class').length > 0);
  assert.ok(enumsNamed(journey, 'effect').some(values => values.includes('create')));
  assert.ok(enumsNamed(integration, 'effect').some(values => values.includes('list')));
});

void test('an added "none" (of) is dropped on read; a domain "none" and a response without it stay', () => {
  createNs4FlexibleWorkerTool('submit', 'Submit the artifact.', load('ontology-plan.schema.json'));
  createNs4FlexibleWorkerTool('submit', 'Submit the artifact.', load('workflows.schema.json'));
  const read = unwrapNs4FlexibleWorkerPayload({
    type: 'flexible',
    result: {
      of: 'none',
      display: 'normal',
      party: 'none',
      mode: 'none',
      kept: { of: 'Address', effect: 'create', class: 'core' },
      fields: [{ of: 'none', display: 'onRequest' }],
    },
  });
  assert.deepEqual(read, {
    display: 'normal',
    party: 'none',
    mode: 'none',
    kept: { of: 'Address', effect: 'create', class: 'core' },
    fields: [{ display: 'onRequest' }],
  });
});

void test('the guard names an optional closed value that is in neither list', () => {
  const schema = {
    type: 'object',
    properties: { hue: { type: 'string', enum: ['red', 'blue'] } },
  };
  assert.deepEqual(optionalNeutralNamesOf(schema).unclassified, ['/hue']);
});

void test('the telegram ontology reads the same after the neutral is stripped', () => {
  const files = readdirSync(TELEGRAM).filter(name => name.endsWith('.defs.ts')).sort();
  assert.ok(files.length >= 5);
  for (const name of files) {
    const parsed = parseNs4ClassicDefsSource(readFileSync(path.join(TELEGRAM, name), 'utf8'));
    assert.ok(parsed, name);
    assert.deepEqual(unwrapNs4FlexibleWorkerPayload(parsed), parsed);
  }
});

void test('l4_p4_247: every optional closed value of the NS5 schemas is classified, and the lists name nothing the schemas do not have', () => {
  const found = { optional: new Set<string>(), required: new Set<string>(), original: new Set<string>() };
  for (const name of ns5Read) {
    const names = optionalNeutralNamesOf(load(`${name}.json`));
    assert.deepEqual(names.unclassified, [], `${name} has an optional closed value in neither list`);
    names.optional.forEach(item => found.optional.add(item));
    names.required.forEach(item => found.required.add(item));
    names.original.forEach(item => found.original.add(item));
  }
  const listed = optionalNeutralClassification();
  assert.deepEqual([...found.optional].sort(), listed.optional);
  assert.deepEqual([...found.required].sort(), listed.required);
  assert.deepEqual([...found.original].sort(), listed.original);
});
