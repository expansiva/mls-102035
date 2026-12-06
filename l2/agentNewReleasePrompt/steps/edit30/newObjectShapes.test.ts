/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/edit30/newObjectShapes.test.ts" enhancement="_blank" />

// l4_p4_295: the edit30 prompt and the repair prompt show the form of the objects the change creates, only when the triage
// listed a new id of the kind of the call. Without that signal the prompts are the ones they were (the goldens of
// edit30.test.ts, newIdsCreates.test.ts, repairPrompt.test.ts and repairCases.test.ts are untouched).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { nrpJsonValueBlock } from '/_102035_/l2/agentNewReleasePrompt/helpers/jsonBlock.js';
import {
  NRP_NEW_ID_OBJECT_TYPES,
  NRP_NEW_OBJECT_LIMIT,
  NRP_NEW_OBJECT_SHAPES,
  nrpNewObjectBlock,
  type NrpNewObjectType,
} from '/_102035_/l2/agentNewReleasePrompt/helpers/newObjectShapes.js';
import { buildNrpRepairHumanPrompt } from '/_102035_/l2/agentNewReleasePrompt/helpers/releaseGate.js';
import { buildNrpEditHumanPrompt } from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import { repairHumanPrompt } from '/_102035_/l2/agentNewReleasePrompt/steps/gate40/gate40.js';
import {
  comprasBase,
  comprasCursor,
  comprasMerged,
  comprasTriage,
} from '/_102035_/l2/agentNewReleasePrompt/steps/gate40/repairCases.test.js';
import {
  NRP_NEW_ID_KINDS,
  NRP_ARTIFACT_KINDS,
  type NrpArtifactKind,
  type NrpNewId,
  type NrpTriage,
} from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

interface ShapeFixture {
  source: string;
  translated: boolean;
  object: unknown;
}

/** Copies of the source items (`mls-102047/l4`). The test never reads that project. */
const SOURCES = JSON.parse(readFileSync(path.join(HERE, 'fixtures/newObjectShapes/shapes.json'), 'utf8')) as Record<string, ShapeFixture>;

/** Where each example comes from: the type and the position in its list of examples. */
const EXAMPLE_SOURCE: Array<[NrpNewObjectType, number, string]> = [
  ['process', 0, 'process'], ['trigger', 0, 'trigger'], ['task', 0, 'task'], ['outbound', 0, 'outbound'],
  ['inbound', 0, 'inbound'], ['connection', 0, 'connection'], ['externalSystem', 0, 'externalSystem'],
  ['field', 0, 'fieldDetails'], ['field', 1, 'fieldColumn'], ['rule', 0, 'rule'], ['step', 0, 'step'], ['indexRow', 0, 'indexRow'],
];

/** Free text of a source in another language is translated; everything else of the item stays. */
function withoutProse(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value, (key, item) => ((key === 'title' || key === 'description') && typeof item === 'string' ? '' : item)));
}

void test('each example is the item of its source, the free text aside when the source is in another language', () => {
  for (const [type, at, key] of EXAMPLE_SOURCE) {
    const source = SOURCES[key];
    assert.ok(source, key);
    assert.match(source.source, /^mls-102047\/l4\/[A-Za-z]+\/[\w./]+:\d+(-\d+)?$/u, `${key}: file and lines`);
    const example = NRP_NEW_OBJECT_SHAPES[type].examples[at].value;
    if (source.translated) assert.deepEqual(withoutProse(example), source.object, key);
    else assert.deepEqual(example, source.object, key);
  }
  assert.equal(Object.keys(SOURCES).length, EXAMPLE_SOURCE.length, 'a source without an example');
  const total = EXAMPLE_SOURCE.length;
  assert.equal(Object.values(NRP_NEW_OBJECT_SHAPES).reduce((sum, shape) => sum + shape.examples.length, 0), total);
});

/** The fields every type asks for: the minimum of the gates, and the ids `types.ts` asks for that no gate reads. */
const REQUIRED: Record<NrpNewObjectType, string[]> = {
  process: ['processId', 'title', 'description', 'trigger', 'tasks'],
  trigger: ['kind', 'event'],
  task: ['taskId', 'kind', 'next', 'description'],
  outbound: ['id', 'kind', 'to', 'event', 'on', 'description', 'entityRefs'],
  inbound: ['id', 'kind', 'from', 'event', 'description', 'entityRefs'],
  connection: ['connectionId', 'operationId', 'direction', 'usedBy', 'description'],
  externalSystem: ['id', 'title', 'description', 'settings', 'operations'],
  field: ['type', 'title', 'description'],
  rule: ['ruleId'],
  step: ['stepId', 'kind', 'entity', 'title', 'description'],
  indexRow: ['journeyId', 'actorRef', 'title'],
};

void test('the sentence of each type names the required fields, and its example carries them', () => {
  for (const [type, fields] of Object.entries(REQUIRED) as Array<[NrpNewObjectType, string[]]>) {
    const shape = NRP_NEW_OBJECT_SHAPES[type];
    for (const field of fields) assert.ok(shape.sentence.includes(field), `${type}: the sentence names ${field}`);
    if (type === 'rule' || type === 'field') continue;
    for (const example of shape.examples) {
      for (const field of fields) assert.ok(field in (example.value as Record<string, unknown>), `${type}: the example has ${field}`);
    }
  }
  assert.match(NRP_NEW_OBJECT_SHAPES.task.sentence, /next \[\]/u, 'a task with no follower has next []');
  assert.match(NRP_NEW_OBJECT_SHAPES.inbound.sentence, /entityRefs/u);
  assert.match(NRP_NEW_OBJECT_SHAPES.step.sentence, /title and description/u);
  assert.match(NRP_NEW_OBJECT_SHAPES.step.sentence, /locate, inspect, act, decide, handoff or explain/u);
  assert.match(NRP_NEW_OBJECT_SHAPES.step.sentence, /explain: the step only explains something to the person; it reads and writes nothing/u);
});

void test('every id kind of the triage has a decision: its types, or none for transition and state', () => {
  const without = NRP_NEW_ID_KINDS.filter(kind => !NRP_NEW_ID_OBJECT_TYPES[kind]);
  assert.deepEqual([...without], ['transition', 'state']);
});

function triageOf(newIds: NrpNewId[] | undefined, kind: NrpArtifactKind): NrpTriage {
  return { ...comprasTriage({ artifacts: [kind], targets: [] }), ...(newIds ? { newIds } : {}) };
}

function editPrompt(kind: NrpArtifactKind, newIds?: NrpNewId[], extra: { occupied?: Array<{ id: string; artifact: unknown }> } = {}): string {
  const files = kind === 'journeys' || kind === 'ontology' ? [{ id: 'index', artifact: { journeys: [] } }] : [{ id: kind, artifact: {} }];
  return buildNrpEditHumanPrompt('Do the request.', triageOf(newIds, kind), kind, files, [], [], [], null, extra.occupied ?? null);
}

function newId(id: string, kind: NrpNewId['kind'], owner: NrpArtifactKind): NrpNewId {
  return { id, kind, owner };
}

/** The types that appear in a block, by their sentences. */
function typesIn(text: string): NrpNewObjectType[] {
  return (Object.keys(NRP_NEW_OBJECT_SHAPES) as NrpNewObjectType[]).filter(type => text.includes(NRP_NEW_OBJECT_SHAPES[type].sentence));
}

const SHOWN: Array<[string, NrpArtifactKind, NrpNewId[], NrpNewObjectType[]]> = [
  ['a task of workflows', 'workflows', [newId('promoteFirst', 'task', 'workflows')], ['process', 'trigger', 'task']],
  ['an event of integration', 'integration', [newId('changeCreated', 'event', 'integration')], ['outbound', 'inbound']],
  ['a connection of integration', 'integration', [newId('github', 'connection', 'integration')], ['connection', 'externalSystem']],
  ['a field of ontology', 'ontology', [newId('name', 'field', 'ontology')], ['field']],
  ['a rule of rules', 'rules', [newId('onlyActive', 'rule', 'rules')], ['rule']],
  ['a journey of journeys', 'journeys', [newId('newJourney', 'journey', 'journeys')], ['step', 'indexRow']],
];

for (const [label, kind, ids, types] of SHOWN) {
  void test(`edit30: ${label} shows the form of its objects, with the example, right before the files`, () => {
    const human = editPrompt(kind, ids);
    const block = nrpNewObjectBlock(kind, ids);
    assert.deepEqual(typesIn(block), types);
    assert.deepEqual(typesIn(human), types);
    assert.ok(human.includes(`\n\n${block}\n\nFiles:\n`), 'the block sits between the kind text and Files');
    for (const type of types) {
      for (const example of NRP_NEW_OBJECT_SHAPES[type].examples) assert.ok(human.includes(nrpJsonValueBlock(example.value)), `${type} example`);
    }
    const without = editPrompt(kind);
    if (kind === 'journeys') return;
    const rest = human.replace(`${block}\n\n`, '').replace(/New ids \(use exactly these ids[^\n]*\n(?:[^\n]+\n)+\n/u, '');
    assert.equal(rest, without, 'the rest is the prompt without ids');
  });
}

void test('edit30: no block without a new id, with an empty list, or with an id of another owner', () => {
  for (const [, kind] of SHOWN) {
    const plain = editPrompt(kind);
    // l4_p4_309: journeys with no target file show the step and the index row even when the triage lists no new id.
    assert.deepEqual(typesIn(plain), kind === 'journeys' ? ['step', 'indexRow'] : []);
    assert.equal(editPrompt(kind, []), plain, 'an empty list changes nothing');
  }
  for (const [, kind, ids] of SHOWN) {
    const other = NRP_ARTIFACT_KINDS.find(item => item !== kind && item !== ids[0].owner && item !== 'access') as NrpArtifactKind;
    const moved = ids.map(item => ({ ...item, owner: other }));
    assert.equal(nrpNewObjectBlock(kind, moved), '', `${kind} with an id of ${other}`);
    assert.equal(nrpNewObjectBlock(other, ids), '', `${other} with an id owned by ${ids[0].owner}`);
  }
});

void test('edit30: transition and state ids show nothing, and the prompt is byte for byte the one without them', () => {
  const ids = [newId('approve', 'transition', 'ontology'), newId('approved', 'state', 'ontology')];
  const plain = editPrompt('ontology');
  const stripped = editPrompt('ontology', ids).replace(/New ids \(use exactly these ids[^\n]*\n(?:[^\n]+\n)+\n/u, '');
  assert.equal(stripped, plain);
  assert.equal(nrpNewObjectBlock('ontology', ids), '');
});

void test('access never has a block, not even for an id the triage labelled with owner access', () => {
  for (const kind of NRP_NEW_ID_KINDS) assert.equal(nrpNewObjectBlock('access', [newId('x', kind, 'access')]), '', kind);
  const ids = [newId('x', 'task', 'access')];
  const stripped = editPrompt('access', ids).replace(/New ids \(use exactly these ids[^\n]*\n(?:[^\n]+\n)+\n/u, '');
  assert.equal(stripped, editPrompt('access'));
});

void test('several ids of one kind show each type once, in a fixed order whatever the order of the ids', () => {
  const one = nrpNewObjectBlock('workflows', [newId('a', 'task', 'workflows')]);
  assert.equal(nrpNewObjectBlock('workflows', [newId('a', 'task', 'workflows'), newId('b', 'task', 'workflows')]), one);
  const forward = nrpNewObjectBlock('integration', [newId('a', 'event', 'integration'), newId('b', 'connection', 'integration')]);
  const backward = nrpNewObjectBlock('integration', [newId('b', 'connection', 'integration'), newId('a', 'event', 'integration')]);
  assert.equal(forward, backward);
  assert.ok(forward.indexOf(NRP_NEW_OBJECT_SHAPES.outbound.sentence) < forward.indexOf(NRP_NEW_OBJECT_SHAPES.connection.sentence));
});

void test('a block over the limit keeps the sentence of the external system and drops its example', () => {
  const ids = [newId('a', 'event', 'integration'), newId('b', 'connection', 'integration')];
  const cut = nrpNewObjectBlock('integration', ids);
  const example = nrpJsonValueBlock(NRP_NEW_OBJECT_SHAPES.externalSystem.examples[0].value);
  assert.ok(cut.includes(NRP_NEW_OBJECT_SHAPES.externalSystem.sentence));
  assert.equal(cut.includes(example), false);
  for (const type of ['outbound', 'inbound', 'connection'] as const) {
    assert.ok(cut.includes(nrpJsonValueBlock(NRP_NEW_OBJECT_SHAPES[type].examples[0].value)), `${type} stays whole`);
  }
  assert.ok(cut.length <= NRP_NEW_OBJECT_LIMIT, `${cut.length} characters`);
  const alone = nrpNewObjectBlock('integration', [ids[1]]);
  assert.ok(alone.includes(example), 'with the connection alone the example stays');
  assert.ok(alone.length <= NRP_NEW_OBJECT_LIMIT, `${alone.length} characters`);
});

void test('the block of each shown kind is within the limit', () => {
  for (const [label, kind, ids] of SHOWN) {
    const block = nrpNewObjectBlock(kind, ids);
    assert.ok(block.length > 0 && block.length <= NRP_NEW_OBJECT_LIMIT, `${label}: ${block.length}`);
  }
});

void test('journeys: a new id whose file already exists shows nothing, a new one shows the step and the index row', () => {
  const occupied = [{ id: 'closeTab', artifact: {} }];
  const existing = [newId('closeTab', 'journey', 'journeys')];
  const fresh = [newId('closeTab', 'journey', 'journeys'), newId('openTab', 'journey', 'journeys')];
  assert.equal(nrpNewObjectBlock('journeys', existing, ['closeTab']), '');
  assert.deepEqual(typesIn(nrpNewObjectBlock('journeys', fresh, ['closeTab'])), ['step', 'indexRow']);
  const plain = editPrompt('journeys', undefined, { occupied });
  const withExisting = editPrompt('journeys', existing, { occupied }).replace(/New ids \(use exactly these ids[^\n]*\n(?:[^\n]+\n)+\n/u, '');
  assert.equal(withExisting, plain);
  assert.deepEqual(typesIn(editPrompt('journeys', fresh, { occupied })), ['step', 'indexRow']);
});

void test('repair: the block comes from the new ids of the cursor, for the kind of the repair only, before the files', () => {
  const badRule = comprasMerged();
  (badRule.rules as { rules: Record<string, string> }).rules.BadId = '';
  const triage = (newIds?: NrpNewId[]) => comprasTriage({ artifacts: ['rules'], targets: [], ...(newIds ? { newIds } : {}) });
  const prompt = (newIds?: NrpNewId[]) => repairHumanPrompt(comprasCursor(badRule, 'Add a rule.', triage(newIds)), comprasBase(), []);
  const ids = [newId('BadId', 'rule', 'rules')];
  const withBlock = prompt(ids);
  const block = nrpNewObjectBlock('rules', ids);
  assert.ok(block.length > 0);
  assert.ok(withBlock.includes(`\n\n${block}\n\nFiles:\n`), 'the block sits before the files');
  const others = prompt([newId('x', 'rule', 'ontology'), newId('y', 'transition', 'rules')]).replace(/New ids fixed by the triage[^\n]*\n\n/u, '');
  assert.equal(others, prompt(), 'ids of another kind change nothing but the line that lists them');
  assert.equal(prompt([]), prompt());
  assert.deepEqual(typesIn(withBlock), ['rule']);
});

void test('repair builder: the block is the last text before the files and an empty block adds no separator', () => {
  const catalog = [{ id: 'rules', artifact: { rules: {} } }];
  const plain = buildNrpRepairHumanPrompt('Request.', 'rules', [], catalog);
  assert.equal(buildNrpRepairHumanPrompt('Request.', 'rules', [], catalog, [], null, [], [], '', ''), plain);
  const block = nrpNewObjectBlock('rules', [newId('r', 'rule', 'rules')]);
  const withBlock = buildNrpRepairHumanPrompt('Request.', 'rules', [], catalog, [], null, [], [], '', block);
  assert.equal(withBlock.replace(`${block}\n\n`, ''), plain);
});
