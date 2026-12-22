/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/notes25/notes25.test.ts" enhancement="_blank" />

// No model is called here. The answers are written by hand.

import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ImproveContext } from '/_102035_/l2/agentImproveSolution/helpers/context.js';
import {
  IMPROVE_NOTES_TOOL,
  readImproveNotesAnswer,
  type ImproveNotesAnswer,
  type ImproveNoteSubject,
} from '/_102035_/l2/agentImproveSolution/steps/notes25/gate.js';
import {
  buildNotesHumanPrompt,
  buildNotesRepairPrompt,
  checkImproveNotes,
  improveL4Text,
  improveSuggestionsToReview,
  listImproveNotes,
  settleImproveNotes,
} from '/_102035_/l2/agentImproveSolution/steps/notes25/subjects.js';
import { createStrictArtifactTool } from '/_102035_/l2/solution/lib.js';
import { IMPROVE_NOTES_SCHEMA_VERSION, type ImproveNote, type ImproveNotesFile } from '/_102035_/l2/solution/improve/notes.js';
import type { ImproveArtifact } from '/_102035_/l2/solution/improve/types.js';

const AGENT_DIR = join(dirname(fileURLToPath(import.meta.url)), '../..');

function note(id: string, over: Partial<ImproveNote> = {}): ImproveNote {
  return {
    id, at: '2026-01-01T00:00:00.000Z', producer: 'planner', where: 'route.a', origin: 'model', l4Revision: 'rev-1',
    subject: `subject ${id}`, l4Names: ['Item'], l4Says: 'nothing', decided: `decided ${id}`, ifWrong: `loses ${id}`,
    l4ShouldSay: `should say ${id}`, importance: 'must', ...over,
  };
}

function file(notes: ImproveNote[]): ImproveNotesFile {
  return { schemaVersion: IMPROVE_NOTES_SCHEMA_VERSION, moduleName: 'sample', lastId: notes.length, notes };
}

const NOTES = listImproveNotes([
  { layer: 1, file: file([note('n1'), note('n2', { l4Revision: 'rev-0', l4ShouldSay: ' ' }), note('n3', { importance: 'none' })]) },
  { layer: 2, file: file([note('n1', { where: 'page.b' })]) },
], 'rev-1');

const CONTEXT = {
  moduleName: 'sample',
  userLanguage: 'en',
  sourcePrompt: 'the person wants a yearly report of every item',
  direction: 'make the module complete',
  entitiesSummarized: false,
  module: { moduleName: 'sample', sourcePrompt: 'the person wants a yearly report of every item' },
  entities: [{ entityId: 'Item', description: 'An item keeps its "open" state.\nA closed item is read only.' }],
  journeys: [{ journeyId: 'closeItem', business: { outcome: { statement: 'The item is closed.' } } }],
  improve: { suggestions: [{ title: 'Add an audit trail to items' }] },
} as unknown as ImproveContext;
const L4 = improveL4Text(CONTEXT);

function subject(noteIds: string[], over: Partial<ImproveNoteSubject> = {}): ImproveNoteSubject {
  return {
    noteIds, l4Quote: '', requestQuote: '', reason: 'r', outcome: 'suggestion', key: `key${noteIds.join('').replace(/\W/gu, '')}`,
    title: 't', motivation: 'm', change: 'c', priority: 'should', ...over,
  };
}

function inL4(noteIds: string[], l4Quote: string): ImproveNoteSubject {
  return subject(noteIds, { outcome: 'alreadyInL4', l4Quote, key: '', title: '', motivation: '', change: '', priority: 'none' });
}

function check(answer: Partial<ImproveNotesAnswer>, reviewIds: string[] = []): ReturnType<typeof checkImproveNotes> {
  return checkImproveNotes({ subjects: [], reviewed: [], ...answer }, { notes: NOTES, reviewIds, l4Text: L4 });
}

void test('notes of both layers are numbered by code, say if the L4 is still theirs, and `none` does not go to the model', () => {
  assert.deepEqual(NOTES.map(item => [item.noteId, item.writtenForCurrentL4]), [['L1:n1', true], ['L1:n2', false], ['L2:n1', true]]);
  const prompt = buildNotesHumanPrompt({ notes: NOTES, reviewIds: ['sug:x'], contextText: '{}' });
  assert.ok(prompt.includes('"noteId":"L1:n1"'));
  assert.equal(prompt.includes('L1:n3'), false);
  assert.equal(prompt.includes('decided n3'), false);
  assert.ok(prompt.includes('## Open suggestions to review\nsug:x\n'));
  assert.ok(buildNotesHumanPrompt({ notes: [], reviewIds: [], contextText: '{}' }).includes('## Open suggestions to review\n(none)\n'));
  assert.deepEqual(listImproveNotes([{ layer: 1, file: null }], 'rev-1'), []);
});

void test('a forgotten note asks for a repair and then becomes a could with its own text', () => {
  const result = check({ subjects: [subject(['L1:n1', 'L2:n1'], { priority: 'must' })] });
  assert.deepEqual(result.problems, ['Note L1:n2 is in no subject.']);
  assert.deepEqual(result.failures, [{ noteId: 'L1:n2', kind: 'unplaced' }]);
  const repair = buildNotesRepairPrompt('input', { subjects: result.subjects, reviewed: [] }, result.problems);
  assert.ok(repair.startsWith('input\n'));
  assert.ok(repair.includes('"noteIds":["L1:n1","L2:n1"]'));
  assert.ok(repair.includes('- Note L1:n2 is in no subject.'));

  const settled = settleImproveNotes(result, NOTES);
  assert.deepEqual(settled.fallback, result.failures);
  assert.deepEqual(settled.subjects.map(item => item.priority), ['must', 'could']);
  const could = settled.subjects[1];
  assert.deepEqual(
    [could.noteIds, could.outcome, could.key, could.title, could.change, could.motivation],
    [['L1:n2'], 'suggestion', 'noteL1n2', 'subject n2', 'decided n2', 'loses n2'],
    'with no l4ShouldSay the change is what the layer decided',
  );
});

void test('a quote that is not in the L4 asks for a repair and then becomes a could, never a must', () => {
  const result = check({ subjects: [
    inL4(['L1:n1'], 'Items are archived after a year.'),
    inL4(['L1:n2', 'L2:n1'], ''),
  ] });
  assert.equal(result.problems.length, 2);
  assert.deepEqual(result.failures.map(item => item.kind), ['quoteNotInL4', 'quoteNotInL4', 'quoteNotInL4']);
  const settled = settleImproveNotes(result, NOTES);
  assert.deepEqual(settled.subjects.map(item => [item.noteIds[0], item.priority, item.change]), [
    ['L1:n1', 'could', 'should say n1'],
    ['L1:n2', 'could', 'decided n2'],
    ['L2:n1', 'could', 'should say n1'],
  ]);
});

void test('a quote with JSON quotes and line breaks is accepted', () => {
  const quotes = [
    'An item keeps its "open" state.\nA closed item is read only.',
    'An item keeps its \\"open\\" state.\\nA closed item is read only.',
    '"description":"An item keeps its \\"open\\" state.',
    'The   item is\n closed.',
  ];
  for (const quote of quotes) {
    assert.deepEqual(check({ subjects: [inL4(['L1:n1', 'L1:n2', 'L2:n1'], quote)] }).problems, [], quote);
  }
});

void test('a quote that only the request or the current suggestions hold is refused', () => {
  for (const quote of [CONTEXT.sourcePrompt, CONTEXT.direction, 'Add an audit trail to items']) {
    const result = check({ subjects: [inL4(['L1:n1', 'L1:n2', 'L2:n1'], quote)] });
    assert.equal(result.failures.length, 3, quote);
  }
});

void test('an incomplete suggestion asks for a repair, and so does a key used twice', () => {
  const result = check({ subjects: [
    subject(['L1:n1'], { key: 'same' }),
    subject(['L1:n2'], { key: 'same' }),
    subject(['L2:n1'], { key: 'Bad key', title: '', change: '', priority: 'none' }),
  ] });
  assert.deepEqual(result.failures, [
    { noteId: 'L1:n2', kind: 'incompleteSuggestion' },
    { noteId: 'L2:n1', kind: 'incompleteSuggestion' },
  ]);
  assert.match(result.problems[0], /`same` is already used/u);
  assert.match(result.problems[1], /a lowerCamel key, a title, a change, a priority/u);
});

void test('a note that a subject holds does not become a could because another subject with it failed', () => {
  const result = check({ subjects: [
    subject(['L1:n1', 'L1:n2', 'L2:n1']),
    inL4(['L1:n1'], 'not there'),
  ] });
  assert.equal(result.problems.length, 1);
  assert.deepEqual(result.failures, []);
});

void test('made up ids are counted and ignored, and a subject with no note behind it does not become a suggestion', () => {
  const invented = subject(['L1:n9', 'L1:n3']);
  const own = subject([]);
  const result = check({
    subjects: [subject(['L1:n1', 'L1:n2', 'L2:n1', 'L9:n9']), invented, own],
    reviewed: [
      { id: 'sug:a', reason: 'r', stands: false, priority: 'could' },
      { id: 'sug:a', reason: 'again', stands: true, priority: 'must' },
      { id: 'sug:none', reason: 'r', stands: true, priority: 'must' },
    ],
  }, ['sug:a', 'sug:b']);
  assert.deepEqual(result.problems, [], 'nothing here is missing, a review left out included');
  assert.deepEqual(result.ignoredIds, ['L9:n9', 'L1:n9', 'L1:n3', 'sug:none']);
  assert.deepEqual(result.dropped, [invented, own]);
  assert.deepEqual(result.subjects.map(item => item.noteIds), [['L1:n1', 'L1:n2', 'L2:n1']]);
  assert.deepEqual(result.reviewed, [{ id: 'sug:a', reason: 'r', stands: false, priority: 'could' }]);
  assert.equal(settleImproveNotes(result, NOTES).subjects.length, 1);
});

void test('only the open suggestions nobody touched are reviewed', () => {
  const suggestion = (id: string, over: Partial<ImproveArtifact['suggestions'][number]> = {}) => ({
    id, reportIds: [], priority: 'must' as const, title: 't', motivation: 'm', proposedChange: 'p',
    status: 'proposed' as const, baseRevision: 'b', ...over,
  });
  const artifact: ImproveArtifact = {
    schemaVersion: '2026-12-10-improve-artifact-v1',
    moduleName: 'sample',
    reports: [],
    suggestions: [
      suggestion('open'),
      suggestion('left', { priority: 'wont' }),
      suggestion('gone', { status: 'dismissed' }),
      suggestion('done', { status: 'implemented' }),
      suggestion('chosen'),
    ],
    history: [{ id: 'h', suggestionId: 'chosen', action: 'selected', occurredAt: 't', actorId: 'a', revisionRef: 'r', origin: 'human' }],
  };
  assert.deepEqual(improveSuggestionsToReview(artifact), ['open']);
});

void test('the reader types the answer and refuses another shape', () => {
  const answer = { subjects: [subject(['L1:n1'])], reviewed: [{ id: 'sug:a', reason: 'r', stands: true, priority: 'could' }] };
  assert.deepEqual(readImproveNotesAnswer(answer), { ok: true, ...answer });
  for (const bad of [
    undefined,
    { subjects: [] },
    { subjects: [{ ...subject(['L1:n1']), outcome: 'maybe' }], reviewed: [] },
    { subjects: [{ ...subject(['L1:n1']), change: null }], reviewed: [] },
    { subjects: [], reviewed: [{ id: 'sug:a', reason: 'r', stands: 'yes', priority: 'could' }] },
  ]) assert.equal(readImproveNotesAnswer(bad).ok, false);
});

type Json = Record<string, unknown>;

interface StrictModule {
  toStrictToolParameters(schema: Json): Json | null;
  toAnthropicStrictToolParameters(schema: Json): Json | null;
  strictIncompatibilityReason(schema: Json): string | null;
}

interface ValidationModule {
  validateToolCallArguments(envelope: Json | null, tools: unknown[]): { valid: boolean; errors: string[] };
}

void test('the tool schema passes the strict converter and the validation of collab-llm, with every field required', async () => {
  const schema = JSON.parse(readFileSync(join(AGENT_DIR, 'schemas/notes.schema.json'), 'utf8')) as Json;
  const tool = createStrictArtifactTool(IMPROVE_NOTES_TOOL, 'notes', schema);
  const parameters = tool.function.parameters as unknown as Json;
  const helpers = '../../../../../../collab-workspace/collab-llm/src/helpers/';
  const strict = await import(new URL(`${helpers}strictToolSchema.ts`, import.meta.url).href) as StrictModule;
  assert.equal(strict.strictIncompatibilityReason(parameters), null);
  assert.ok(strict.toStrictToolParameters(parameters));
  assert.ok(strict.toAnthropicStrictToolParameters(parameters));

  const walk = (value: unknown): void => {
    if (!value || typeof value !== 'object') return;
    const node = value as Json;
    if (node.properties) {
      assert.equal(node.additionalProperties, false);
      assert.deepEqual([...(node.required as string[])].sort(), Object.keys(node.properties as Json).sort());
    }
    Object.values(node).forEach(walk);
  };
  walk(parameters);

  const proxy = await import(new URL(`${helpers}toolArgsValidation.ts`, import.meta.url).href) as ValidationModule;
  const valid = (result: unknown): boolean => proxy.validateToolCallArguments(
    { choices: [{ message: { tool_calls: [{ function: { name: IMPROVE_NOTES_TOOL, arguments: JSON.stringify({ type: 'flexible', result }) } }] } }] },
    [tool],
  ).valid;
  assert.equal(valid({ subjects: [subject(['L1:n1']), inL4(['L1:n2'], 'q')], reviewed: [] }), true, 'an empty key is allowed');
  assert.equal(valid({ subjects: [subject(['L1:n1'], { key: 'Bad key' })], reviewed: [] }), false);
});
