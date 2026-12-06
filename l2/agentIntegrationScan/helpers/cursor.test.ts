/// <mls fileReference="_102035_/l2/agentIntegrationScan/helpers/cursor.test.ts" enhancement="_blank" />

// No model is called here: the invocation, the cursor, the ceiling of the cost and how the cost is read from a step.

import assert from 'node:assert/strict';
import test from 'node:test';
import { costUnreadable, errorTraceLines, llmErrorCode, readStepCost } from '/_102035_/l2/agentIntegrationScan/helpers/cost.js';
import {
  ceilingCheck,
  effectiveCeilingUsd,
  initialCursor,
  parseCursor,
  serializeCursor,
  spentUsd,
  type ScanCall,
  type ScanCursor,
} from '/_102035_/l2/agentIntegrationScan/helpers/cursor.js';
import { parseScanInvocation, serializeScanInvocation } from '/_102035_/l2/agentIntegrationScan/helpers/invocation.js';
import { DECISION_LIMITS, PROBE_BATCH_SIZE, SCAN_CEILING_USD, SCAN_DEFAULT_BATCH_SIZE } from '/_102035_/l2/agentIntegrationScan/helpers/limits.js';

function cursor(patch: Partial<ScanCursor> = {}): ScanCursor {
  return { ...initialCursor(parseScanInvocation('{"mode":"scan"}'), 3994), ...patch };
}

void test('the invocation has defaults and a prefix is accepted', () => {
  const scan = parseScanInvocation('@@agentIntegrationScan {"mode":"scan"}');
  assert.deepEqual(scan, { mode: 'scan', ceilingUsd: 1, batchSize: 300, from: 0, spentUsd: 0 });
  assert.equal(SCAN_DEFAULT_BATCH_SIZE, DECISION_LIMITS.maxQuestions);
  assert.deepEqual(parseScanInvocation(serializeScanInvocation(scan)), scan);
  assert.deepEqual(parseScanInvocation({ mode: 'scan', from: 700, spentUsd: 0.25, batchSize: 100, ceilingUsd: 0.5 }),
    { mode: 'scan', ceilingUsd: 0.5, batchSize: 100, from: 700, spentUsd: 0.25 });
});

void test('a probe is always one question per batch, whatever batchSize says', () => {
  assert.equal(parseScanInvocation('{"mode":"probe"}').batchSize, PROBE_BATCH_SIZE);
  assert.equal(parseScanInvocation('{"mode":"probe","batchSize":250}').batchSize, 1);
  const probe = initialCursor(parseScanInvocation('{"mode":"probe","from":40}'), 3994);
  assert.equal(probe.start, 40);
  assert.equal(probe.end, 41);
});

void test('the ceiling can be lowered by the call and cannot be raised above 1.00: it is refused, not clamped', () => {
  assert.equal(SCAN_CEILING_USD, 1);
  assert.equal(parseScanInvocation('{"mode":"scan","ceilingUsd":1}').ceilingUsd, 1);
  assert.equal(parseScanInvocation('{"mode":"scan","ceilingUsd":0.05}').ceilingUsd, 0.05);
  assert.throws(() => parseScanInvocation('{"mode":"scan","ceilingUsd":1.01}'), /cannot be raised above 1/u);
  assert.throws(() => parseScanInvocation('{"mode":"scan","ceilingUsd":5}'), /cannot be raised above 1/u);
  assert.throws(() => parseScanInvocation('{"mode":"scan","ceilingUsd":0}'), /above 0/u);
  assert.throws(() => parseScanInvocation('{"mode":"scan","ceilingUsd":"1"}'), /above 0/u);
  assert.throws(() => parseScanInvocation('{"mode":"scan","ceilingUsd":-1}'), /above 0/u);
  // Even a cursor that was written by hand with a higher ceiling is held at 1.00.
  assert.equal(effectiveCeilingUsd(cursor({ ceilingUsd: 50 })), 1);
});

void test('the invocation refuses what it does not know, saying why', () => {
  assert.throws(() => parseScanInvocation('not json'), /valid JSON object/u);
  assert.throws(() => parseScanInvocation('[1]'), /one JSON object/u);
  assert.throws(() => parseScanInvocation('{"mode":"run"}'), /mode must be/u);
  assert.throws(() => parseScanInvocation('{}'), /mode must be/u);
  assert.throws(() => parseScanInvocation('{"mode":"scan","token":"x"}'), /Unexpected field: token/u);
  assert.throws(() => parseScanInvocation('{"mode":"scan","batchSize":301}'), /batchSize must be/u);
  assert.throws(() => parseScanInvocation('{"mode":"scan","batchSize":0}'), /batchSize must be/u);
  assert.throws(() => parseScanInvocation('{"mode":"scan","from":-1}'), /from must be/u);
  assert.throws(() => parseScanInvocation('{"mode":"scan","from":1.5}'), /from must be/u);
  assert.throws(() => parseScanInvocation('{"mode":"scan","spentUsd":-0.1}'), /spentUsd must be/u);
  assert.throws(() => initialCursor(parseScanInvocation('{"mode":"scan","from":3994}'), 3994), /outside the 3994 pairs/u);
});

void test('the cursor round-trips and refuses a shape it does not know', () => {
  const c = cursor({ next: 300, batchNo: 2, calls: [[1, 0, 300, 30000, 900, 0.0012]] });
  assert.deepEqual(parseCursor(serializeCursor(c)), c);
  assert.throws(() => parseCursor('nope'), /not a scan cursor/u);
  assert.throws(() => parseCursor('{"v":2}'), /invalid shape/u);
  assert.throws(() => parseCursor(JSON.stringify({ ...c, next: 5000 })), /invalid shape/u);
  assert.throws(() => parseCursor(JSON.stringify({ ...c, calls: 'x' })), /invalid shape/u);
});

void test('the cursor stays small after the 22 batches of a full run: the answers are not in it', () => {
  const calls: ScanCall[] = Array.from({ length: 22 }, (_, i) => [i + 1, i * 200, i * 200 + 200, 31234, 912, 0.0012]);
  const text = serializeCursor(cursor({ next: 3994, batchNo: 23, calls }));
  assert.ok(text.length < 1_500, `cursor of ${text.length} characters`);
});

void test('the ceiling stops the run before the next batch: when reached, and when the next would pass it', () => {
  const call = (usd: number): ScanCall => [1, 0, 300, 100, 10, usd];
  assert.deepEqual(ceilingCheck(cursor()), { stop: false });
  const reached = ceilingCheck(cursor({ calls: [call(0.6), call(0.4)] }));
  assert.equal(reached.stop && reached.why, 'spent');
  const projected = ceilingCheck(cursor({ calls: [call(0.6)] }));
  assert.equal(projected.stop && projected.why, 'projected', '0.6 spent and the last batch cost 0.6: the next would pass 1.00');
  assert.deepEqual(ceilingCheck(cursor({ calls: [call(0.4)] })), { stop: false });
  const earlier = ceilingCheck(cursor({ spentBeforeUsd: 1 }));
  assert.equal(earlier.stop && earlier.why, 'spent', 'what an earlier run spent counts');
  assert.equal(spentUsd(cursor({ spentBeforeUsd: 0.25, calls: [call(0.0004), call(0.0006)] })), 0.251);
  const lower = ceilingCheck(cursor({ ceilingUsd: 0.001, calls: [call(0.0004), call(0.0004)] }));
  assert.equal(lower.stop && lower.why, 'projected');
});

void test('the cost is read from the step: tokens from the provider line, USD from the interaction, with the cases that give less', () => {
  const line = "provider: collab-llm model:typesafe/jev-1.14 alias:decision user:'u1' inputTokens:1234 outputTokens:56 totalTokens:1290 cost:$0.0001 llmTime: 00:01";
  const full = readStepCost({ cost: 0.0001, trace: ['starting provider', line] });
  assert.equal(full.inputTokens, 1234);
  assert.equal(full.outputTokens, 56);
  assert.equal(full.usd, 0.0001);
  assert.equal(full.usdFrom, 'interaction');
  assert.ok(!full.lines[0].includes("user:'u1'"), 'the user is not kept');
  assert.equal(costUnreadable(full), false);

  const rounded = readStepCost({ cost: 0, trace: [line.replace('cost:$0.0001', 'cost:$0.0000')] });
  assert.equal(rounded.inputTokens, 1234, 'a cost that rounds to 0 still has exact tokens');
  assert.equal(rounded.usd, 0);
  assert.equal(rounded.usdFrom, 'none');
  assert.equal(costUnreadable(rounded), false, 'tokens are there: the call is known, only its price rounded to nothing');

  const fromTrace = readStepCost({ trace: [line, line.replace('cost:$0.0001', 'cost:$0.0003')] });
  assert.equal(fromTrace.usd, 0.0004);
  assert.equal(fromTrace.usdFrom, 'trace');
  assert.equal(fromTrace.inputTokens, 2468);

  const undef = readStepCost({ cost: 0, trace: ["provider: collab-llm model:x alias:decision user:'u1', cost: undefined, llmTime: 00:01"] });
  assert.equal(undef.inputTokens, null, 'no tokens in that line: null, not 0');
  assert.equal(costUnreadable(undef), true);
  assert.equal(costUnreadable(readStepCost(null)), true);
  assert.equal(costUnreadable(readStepCost({ cost: 0.01, trace: [] })), false);
});

void test('the error of a failed call is found in the trace, with the llm code when there is one', () => {
  const lines = errorTraceLines([
    'starting provider: collab-llm model: decision',
    'Error invoking Collab LLM proxy: 400 {"code":"llm.decision.invalid_prompt","message":"the last user message must be a JSON object"}',
    'Error executing AI task: Error: Failed to invoke Collab LLM proxy',
    'unrelated line',
  ]);
  assert.equal(lines.length, 2);
  assert.equal(llmErrorCode(lines), 'llm.decision.invalid_prompt');
  assert.equal(llmErrorCode(['Error invoking Collab LLM proxy: 404 llm.model.alias_not_found']), 'llm.model.alias_not_found');
  assert.equal(llmErrorCode(['Error invoking Collab LLM proxy: 400 llm.decision.chat_stream']), 'llm.decision.chat_stream');
  assert.equal(llmErrorCode(['Error: socket hang up']), null);
  assert.deepEqual(errorTraceLines(undefined), []);
});
