/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/triage20/newIds.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { lintToolSchema } from '/_102025_/l2/toolSchemaLint.js';
import { stripNrpFences } from '/_102035_/l2/agentNewReleasePrompt/helpers/fenceStrip.test.js';
import {
  NRP_ARTIFACT_KINDS,
  NRP_NEW_ID_KINDS,
  NRP_TRIAGE_SYSTEM_PROMPT,
  NrpTriageRefusal,
  buildNrpTriageTool,
  normalizeNrpTriage,
  nrpTriageNotes,
  type NrpTriage,
} from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';
import {
  NRP_JOURNEY_EVIDENCE,
  buildNrpEditHumanPrompt,
  createEdit30Step,
  encodeNrpEditPrompt,
  parseNrpEditPrompt,
  type NrpEditCursor,
} from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASELINE = path.join(HERE, 'fixtures/noNewIdsBaseline.json');
/** Added to the shared lifecycle text by l4_p4_478 s5, after the prompts of `beforeFence`. */
const RULE_REFS_SENTENCE = '`ruleRefs` names only rules that allow, refuse or calculate something in this very move. ';
const REQUIRED_SENTENCE = ' `required: true` on a field means that no record can be created without it. A field that only a transition asks for goes in its `payload` and is not `required`; the `description` of the transition says that it has to be given.';

// The raw payloads below are what the model sends today (no `newIds`).
const payloads: Record<string, unknown> = {
  rulesAndOntology: {
    valid: true, reason: null, clarification: null, artifacts: ['ontology', 'rules'], targets: ['WorkItem'],
    intent: 'Add a field and a rule that cites it.', mechanical: [], mechanicalOnly: false,
    assumptions: ['who sees it: the manager'], l3Notice: null,
  },
  marks: {
    valid: true, reason: null, clarification: null, artifacts: ['ontology'], targets: ['WorkItem', 'priority'],
    intent: 'Priority becomes optional.', mechanical: [{ op: 'setOptional', targetId: 'WorkItem', fieldId: 'priority', value: '' }],
    mechanicalOnly: true, assumptions: [], l3Notice: null,
  },
  question: {
    valid: false, reason: null, clarification: 'Remove the field and its data?', artifacts: ['ontology'], targets: ['WorkItem'],
    intent: 'x', mechanical: [], mechanicalOnly: false, assumptions: ['y'], l3Notice: null,
  },
  invalid: {
    valid: false, reason: 'Outside the specification.', clarification: null, artifacts: [], targets: [],
    intent: null, mechanical: [], mechanicalOnly: false, assumptions: [], l3Notice: 'Interface work: check l3.',
  },
};

function triageOf(name: string): NrpTriage {
  return normalizeNrpTriage(payloads[name]);
}

/** Everything the change must keep byte for byte when the triage lists no new id. */
function noNewIdsOutputs(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of Object.keys(payloads)) {
    const triage = triageOf(name);
    out[`triage:${name}`] = JSON.stringify(triage);
    out[`notes:${name}`] = JSON.stringify(nrpTriageNotes(triage));
    out[`resultStep:${name}`] = JSON.stringify({ triage, nextStep: triage.valid ? 'edit30' : null, notes: nrpTriageNotes(triage) });
  }
  const triage = triageOf('rulesAndOntology');
  const files = [{ id: 'WorkItem', artifact: { entityId: 'WorkItem' } }];
  const sibling = { id: 'Other', artifact: { entityId: 'Other' } };
  const marks = [{ kind: 'rules' as const, path: 'rules/0/description', item: 'priority', text: 'Uses priority.' }];
  for (const kind of NRP_ARTIFACT_KINDS) {
    out[`edit:${kind}`] = buildNrpEditHumanPrompt('Add the thing.', triage, kind, files);
    out[`editFull:${kind}`] = buildNrpEditHumanPrompt(
      'Add the thing.', triage, kind, files, marks, ['NewThing'], ['Pointer is wrong.'], sibling, [sibling],
    );
  }
  const cursor: NrpEditCursor = {
    mode: 'model', kind: 'rules', triage, rest: [{ mode: 'model', kind: 'journeys' }], applied: [],
  };
  out.cursorPrompt = encodeNrpEditPrompt('sample', 'Add the thing.', cursor);
  out.stepPrompt = String(createEdit30Step('sample', 'Add the thing.', cursor).prompt);
  out.cursorRoundTrip = JSON.stringify(parseNrpEditPrompt(out.cursorPrompt, 102047).order);
  return out;
}

void test('without new ids the triage result and the edit prompts are byte for byte what they were', () => {
  const expected = JSON.parse(readFileSync(BASELINE, 'utf8')) as Record<string, string>;
  const actual = noNewIdsOutputs();
  assert.deepEqual(Object.keys(actual), Object.keys(expected));
  for (const key of Object.keys(expected)) assert.equal(actual[key], expected[key], key);
});

void test('proof (d) of l4_p4_275 after the JSON blocks: without the two fence lines of each block the edit prompts are byte for byte the ones before them', () => {
  const before = JSON.parse(readFileSync(path.join(HERE, 'fixtures/beforeFence/noNewIdsPrompts.json'), 'utf8')) as Record<string, string>;
  const actual = noNewIdsOutputs();
  assert.equal(Object.keys(before).length, 2 * NRP_ARTIFACT_KINDS.length);
  for (const key of Object.keys(before)) {
    assert.notEqual(actual[key], before[key], `${key} now has its blocks`);
    // The sentence of l4_p4_434 s1c came after these prompts too.
    const older = actual[key].replaceAll(`\n\n${NRP_JOURNEY_EVIDENCE}`, '').replaceAll(REQUIRED_SENTENCE, '').replaceAll(RULE_REFS_SENTENCE, '');
    assert.equal(stripNrpFences(older), before[key], key);
  }
});

const created = [
  { id: 'requiresSupplier', kind: 'rule', owner: 'rules' },
  { id: 'approve', kind: 'transition', owner: 'ontology' },
];

void test('the triage tool asks for newIds, every entry with id, kind and owner from the vocabulary', () => {
  const tool = buildNrpTriageTool();
  assert.equal(lintToolSchema(JSON.stringify(tool.function.parameters)), null);
  const result = (tool.function.parameters as { properties: { result: { required: string[]; properties: Record<string, unknown> } } }).properties.result;
  assert.ok(result.required.includes('newIds'));
  const schema = result.properties.newIds as { type: string; items: { required: string[]; additionalProperties: boolean; properties: { kind: { enum: string[] }; owner: { enum: string[] } } } };
  assert.equal(schema.type, 'array');
  assert.equal(schema.items.additionalProperties, false);
  assert.deepEqual(schema.items.required, ['id', 'kind', 'owner']);
  assert.deepEqual(schema.items.properties.kind.enum, [...NRP_NEW_ID_KINDS]);
  assert.deepEqual(schema.items.properties.owner.enum, [...NRP_ARTIFACT_KINDS]);
  assert.match(NRP_TRIAGE_SYSTEM_PROMPT, /newIds lists every id the change creates that another edit will need to cite/);
});

void test('every id the triage creates follows the ids of the same kind in the index, whatever the language of the request', () => {
  assert.match(
    NRP_TRIAGE_SYSTEM_PROMPT,
    /Every id the change creates \(in targets and in newIds\) is named the way the ids of the same kind in the index are named, in their language, whatever the language of the request: lowerCamel, UpperCamel for an entity\. When the index has no id of that kind, follow the other ids of the index\./u,
  );
  assert.equal(/written in English/u.test(NRP_TRIAGE_SYSTEM_PROMPT), false);
});

void test('the triage keeps the new ids it was given, in order', () => {
  const triage = normalizeNrpTriage({ ...(payloads.rulesAndOntology as object), newIds: created });
  assert.deepEqual(triage.newIds, created);
  assert.deepEqual(normalizeNrpTriage(JSON.parse(JSON.stringify(triage))).newIds, created, 'survives the cursor round trip');
});

void test('an empty or absent newIds leaves no trace in the stored triage', () => {
  const empty = normalizeNrpTriage({ ...(payloads.rulesAndOntology as object), newIds: [] });
  assert.equal(empty.newIds, undefined);
  assert.equal(JSON.stringify(empty), JSON.stringify(triageOf('rulesAndOntology')));
  assert.equal('newIds' in empty, false);
});

void test('a question or a refusal drops the new ids with a note', () => {
  const question = normalizeNrpTriage({ ...(payloads.question as object), newIds: created });
  assert.equal(question.newIds, undefined);
  assert.deepEqual(nrpTriageNotes(question), ['Discarded fields.']);
  const invalid = normalizeNrpTriage({ ...(payloads.invalid as object), newIds: created });
  assert.equal(invalid.newIds, undefined);
});

void test('a malformed newIds is refused with a message that says what is wrong', () => {
  const base = payloads.rulesAndOntology as object;
  const refused = (newIds: unknown, message: RegExp) => assert.throws(
    () => normalizeNrpTriage({ ...base, newIds }),
    (error: unknown) => error instanceof NrpTriageRefusal && message.test(error.message),
  );
  refused('requiresSupplier', /newIds must be an array/);
  refused(null, /newIds must be an array/);
  refused(['requiresSupplier'], /must be an object with id, kind and owner/);
  refused([[]], /must be an object with id, kind and owner/);
  refused([{ id: '', kind: 'rule', owner: 'rules' }], /needs a non-empty id/);
  refused([{ id: '  ', kind: 'rule', owner: 'rules' }], /needs a non-empty id/);
  refused([{ kind: 'rule', owner: 'rules' }], /needs a non-empty id/);
  refused([{ id: 'a', kind: 'widget', owner: 'rules' }], /Unknown new id kind: widget/);
  refused([{ id: 'a', owner: 'rules' }], /Unknown new id kind: undefined/);
  refused([{ id: 'a', kind: 'rule', owner: 'screens' }], /Unknown new id owner: screens/);
  refused([{ id: 'a', kind: 'rule' }], /Unknown new id owner: undefined/);
});

void test('every edit prompt carries the new ids with the instruction, and only when there are some', () => {
  const triage = normalizeNrpTriage({ ...(payloads.rulesAndOntology as object), newIds: created });
  const files = [{ id: 'WorkItem', artifact: { entityId: 'WorkItem' } }];
  for (const kind of NRP_ARTIFACT_KINDS) {
    const prompt = buildNrpEditHumanPrompt('Add the thing.', triage, kind, files);
    assert.ok(prompt.includes('New ids (use exactly these ids; do not invent another for the same thing):'), kind);
    assert.ok(prompt.includes('requiresSupplier — rule, declared in rules'), kind);
    assert.ok(prompt.includes('approve — transition, declared in ontology'), kind);
    assert.equal(prompt.split('New ids').length, 2, `${kind}: the list appears once`);
    assert.equal(buildNrpEditHumanPrompt('Add the thing.', triageOf('rulesAndOntology'), kind, files).includes('New ids'), false, kind);
  }
});

void test('the new ids reach every following edit through the cursor', () => {
  const triage = normalizeNrpTriage({ ...(payloads.rulesAndOntology as object), newIds: created });
  const cursor: NrpEditCursor = { mode: 'model', kind: 'ontology', triage, rest: [{ mode: 'model', kind: 'rules' }], applied: [] };
  const parsed = parseNrpEditPrompt(String(createEdit30Step('sample', 'Add the thing.', cursor).prompt), 102047);
  assert.deepEqual(parsed.order.triage.newIds, created);
  const prompt = buildNrpEditHumanPrompt(parsed.request, parsed.order.triage, 'rules', [{ id: 'rules', artifact: { rules: [] } }]);
  assert.ok(prompt.includes('requiresSupplier — rule, declared in rules'));
});
