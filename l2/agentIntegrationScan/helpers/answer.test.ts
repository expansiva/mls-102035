/// <mls fileReference="_102035_/l2/agentIntegrationScan/helpers/answer.test.ts" enhancement="_blank" />

// No model is called here: the answer of the decision alias as the engine hands it to the after hook.

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DecisionResponseError,
  RAW_EXCERPT_CHARS,
  parseDecisionResponse,
  rawExcerpt,
  reconcileAnswers,
  stripFence,
  unwrapDecisionPayload,
} from '/_102035_/l2/agentIntegrationScan/helpers/answer.js';
import { planBatch } from '/_102035_/l2/agentIntegrationScan/helpers/batch.js';
import { initialCursor } from '/_102035_/l2/agentIntegrationScan/helpers/cursor.js';
import { loadScanData, type ScanData } from '/_102035_/l2/agentIntegrationScan/helpers/pairs.js';
import { enginePayload, installScanHost } from '/_102035_/l2/agentIntegrationScan/fixtures/nodejsScanHost.js';

const GOOD = {
  answers: [
    { id: 'p0000', index: 0, confidence: 1, probabilities: [0.98, 0.01, 0.01] },
    { id: 'p0001', index: 1, confidence: 0.32, probabilities: [0.1, 0.66, 0.24] },
  ],
};

function code(run: () => unknown): string {
  try { run(); } catch (error) { return error instanceof DecisionResponseError ? error.code : `other: ${String(error)}`; }
  return 'no error';
}

async function batchOf(size: number) {
  installScanHost();
  const data: ScanData = await loadScanData();
  const cursor = initialCursor({ mode: 'scan', ceilingUsd: 1, batchSize: size, from: 0, spentUsd: 0 }, data.pairs.length);
  const batch = planBatch(cursor, data);
  assert.ok(batch);
  return batch;
}

void test('the payload the engine really leaves (type result, status failed, answers still there) is read through its answers', () => {
  const parsed = parseDecisionResponse(enginePayload(GOOD));
  assert.equal(parsed.partial, false);
  assert.deepEqual(parsed.answers.map(answer => [answer.id, answer.index, answer.confidence]), [['p0000', 0, 1], ['p0001', 1, 0.32]]);
  assert.deepEqual(parsed.answers[1].probabilities, [0.1, 0.66, 0.24]);
  assert.equal(enginePayload(GOOD).status, 'failed', 'the fixture is the mutated object: status and result are not an outcome');
});

void test('the clean object, the message text, a fenced json text and a fence with no language are all read', () => {
  const text = JSON.stringify(GOOD);
  for (const value of [GOOD, text, `\`\`\`json\n${text}\n\`\`\``, `\`\`\`\n${text}\n\`\`\``, `  \`\`\`json\n${text}\n\`\`\`  `]) {
    assert.equal(parseDecisionResponse(value).answers.length, 2);
  }
  assert.deepEqual(unwrapDecisionPayload({ type: 'flexible', result: `\`\`\`\n${text}\n\`\`\`` }).answers, GOOD.answers);
  assert.deepEqual(unwrapDecisionPayload({ type: 'flexible', result: GOOD }).answers, GOOD.answers);
  assert.deepEqual(unwrapDecisionPayload({ choices: [{ message: { role: 'assistant', content: text } }] }).answers, GOOD.answers);
  assert.equal(stripFence('```json\n{"a":1}\n```'), '{"a":1}');
  assert.equal(stripFence('{"a":1}'), '{"a":1}');
});

void test('partial: true, and an answer with an error, both make the answer partial', () => {
  const failed = { answers: [{ id: 'p0000', index: 0 }, { id: 'p0001', index: null, error: 'timeout' }], partial: true };
  const parsed = parseDecisionResponse(enginePayload(failed));
  assert.equal(parsed.partial, true);
  assert.equal(parsed.answers[1].error, 'timeout');
  const noFlag = parseDecisionResponse({ answers: [{ id: 'p0000', index: null, error: 'provider' }] });
  assert.equal(noFlag.partial, true, 'an error in an answer is partial even when the flag is missing');
});

void test('a refusal is an answer of its own: index null with refused, not a failure', () => {
  const parsed = parseDecisionResponse({ answers: [{ id: 'p0000', index: null, refused: true }] });
  assert.equal(parsed.partial, false);
  assert.equal(parsed.answers[0].refused, true);
  assert.equal(parsed.answers[0].index, null);
});

void test('an answer that breaks the format is refused with a code and the raw text, never read as something', () => {
  assert.equal(code(() => parseDecisionResponse('this is not json')), 'unparsable');
  assert.equal(code(() => parseDecisionResponse('```json\n{"answers":[\n```')), 'unparsable');
  assert.equal(code(() => parseDecisionResponse({ note: 'no answers here' })), 'no_answers');
  assert.equal(code(() => parseDecisionResponse(null)), 'no_answers');
  assert.equal(code(() => parseDecisionResponse(['x'])), 'no_answers');
  assert.equal(code(() => parseDecisionResponse({ answers: [{ id: 'p0000', index: 3 }] })), 'bad_answer');
  assert.equal(code(() => parseDecisionResponse({ answers: [{ id: 'p0000', index: -1 }] })), 'bad_answer');
  assert.equal(code(() => parseDecisionResponse({ answers: [{ id: 'p0000', index: 0.5 }] })), 'bad_answer');
  assert.equal(code(() => parseDecisionResponse({ answers: [{ index: 0 }] })), 'bad_answer');
  assert.equal(code(() => parseDecisionResponse({ answers: [{ id: 'p0000', index: null }] })), 'bad_answer');
  assert.equal(code(() => parseDecisionResponse({ answers: [{ id: 'p0000', index: 0, probabilities: [1, 0] }] })), 'bad_answer');
  assert.equal(code(() => parseDecisionResponse({ answers: [{ id: 'p0000', index: 0, confidence: 'high' }] })), 'bad_answer');
  try { parseDecisionResponse('this is not json'); assert.fail('must throw'); }
  catch (error) { assert.equal((error as DecisionResponseError).raw, 'this is not json'); }
});

void test('the raw text kept in a result is cut, with its full length said', () => {
  const long = 'x'.repeat(RAW_EXCERPT_CHARS + 500);
  const cut = rawExcerpt(long);
  assert.ok(cut.length < RAW_EXCERPT_CHARS + 60);
  assert.match(cut, new RegExp(`\\[${long.length} characters\\]$`, 'u'));
  assert.equal(rawExcerpt('short'), 'short');
});

void test('the answers are matched to the batch by id: all of them, once each, and no other', async () => {
  const batch = await batchOf(3);
  const ids = batch.questions.map(question => question.id);
  const ok = reconcileAnswers(parseDecisionResponse({ answers: [
    { id: ids[0], index: 0 }, { id: ids[1], index: null, refused: true }, { id: ids[2], index: 2 },
  ] }), batch);
  assert.deepEqual(ok.answered.map(answer => answer.id), [ids[0], ids[2]]);
  assert.deepEqual(ok.refused.map(answer => answer.id), [ids[1]]);
  assert.deepEqual(ok.unanswered, []);
  const half = reconcileAnswers(parseDecisionResponse({ partial: true, answers: [
    { id: ids[0], index: 0 }, { id: ids[1], index: null, error: 'timeout' }, { id: ids[2], index: null, error: 'timeout' },
  ] }), batch);
  assert.deepEqual(half.unanswered.map(answer => answer.id), [ids[1], ids[2]]);

  const missing = parseDecisionResponse({ answers: [{ id: ids[0], index: 0 }, { id: ids[1], index: 0 }] });
  assert.equal(code(() => reconcileAnswers(missing, batch)), 'ids_differ');
  const extra = parseDecisionResponse({ answers: [...ids, 'p9999'].map(id => ({ id, index: 0 })) });
  assert.equal(code(() => reconcileAnswers(extra, batch)), 'ids_differ');
  const twice = parseDecisionResponse({ answers: [ids[0], ids[0], ids[1]].map(id => ({ id, index: 0 })) });
  assert.equal(code(() => reconcileAnswers(twice, batch)), 'ids_differ');
});
