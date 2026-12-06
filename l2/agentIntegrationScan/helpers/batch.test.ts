/// <mls fileReference="_102035_/l2/agentIntegrationScan/helpers/batch.test.ts" enhancement="_blank" />

// No model is called here: the prompt a batch sends and the way the pairs are cut into batches.

import assert from 'node:assert/strict';
import test from 'node:test';
import { QUESTION_SENTENCE, planBatch, type ScanBatch } from '/_102035_/l2/agentIntegrationScan/helpers/batch.js';
import { initialCursor, type ScanCursor } from '/_102035_/l2/agentIntegrationScan/helpers/cursor.js';
import { DECISION_LIMITS, DECISION_SYSTEM_PROMPT, SCAN_OPTIONS } from '/_102035_/l2/agentIntegrationScan/helpers/limits.js';
import { loadScanData, pairId, pairIndex, segmentRuns, type ScanData, type ScanNeed, type ScanPair } from '/_102035_/l2/agentIntegrationScan/helpers/pairs.js';
import { fixtureList, installScanHost } from '/_102035_/l2/agentIntegrationScan/fixtures/nodejsScanHost.js';

const ID = /^[A-Za-z0-9_-]{1,64}$/u;

async function data(): Promise<ScanData> {
  installScanHost();
  return loadScanData();
}

function cursorOf(total: number, batchSize: number, mode: 'probe' | 'scan' = 'scan', from = 0): ScanCursor {
  return initialCursor({ mode, ceilingUsd: 1, batchSize: mode === 'probe' ? 1 : batchSize, from, spentUsd: 0 }, total);
}

function planAll(d: ScanData, batchSize: number): ScanBatch[] {
  let cursor = cursorOf(d.pairs.length, batchSize);
  const out: ScanBatch[] = [];
  for (;;) {
    const batch = planBatch(cursor, d);
    if (!batch) return out;
    out.push(batch);
    cursor = { ...cursor, next: batch.to, batchNo: batch.batchNo + 1 };
  }
}

void test('the fixture is the 3,994 pairs of the scan, in 22 runs that line up with the 22 needs', async () => {
  const d = await data();
  assert.equal(d.pairs.length, 3994);
  assert.equal(d.needs.length, 22);
  assert.equal(d.runs.length, 22);
  assert.equal(d.runs.reduce((sum, run) => sum + (run.to - run.from), 0), 3994);
  assert.ok(d.runs.every(run => run.to - run.from <= DECISION_LIMITS.maxQuestions), 'every run fits one request');
  d.runs.forEach((run, position) => {
    assert.equal(run.ref, position);
    assert.equal(run.needKey, `${run.need.module}.${run.need.field}`);
    assert.equal(d.pairs[run.from].need, run.needKey);
    assert.equal(d.pairs[run.from].needDescription, run.need.description, 'the needs file and the pairs say the same of the need');
  });
});

void test('a pairs file that does not line up with the needs file is refused, saying why', async () => {
  const d = await data();
  const needs = fixtureList<ScanNeed>('necessidades');
  assert.throws(() => segmentRuns(d.pairs, needs.slice(1)), /needs file has/u);
  assert.throws(() => segmentRuns(d.pairs, [needs[1], ...needs.slice(0, 1), ...needs.slice(2)]), /Run 0 of the pairs is the need/u);
  assert.throws(() => segmentRuns(d.pairs, [...needs, needs[0]]), /needs file has 23/u);
});

void test('the batches cover every pair once and in order, inside one need each, within the limit of a request', async () => {
  const d = await data();
  const batches = planAll(d, DECISION_LIMITS.maxQuestions);
  assert.equal(batches.length, 22, 'one batch per need: no run is above 300');
  let expected = 0;
  for (const batch of batches) {
    assert.equal(batch.from, expected);
    expected = batch.to;
    assert.ok(batch.questions.length >= 1 && batch.questions.length <= DECISION_LIMITS.maxQuestions);
    assert.equal(batch.questions.length, batch.to - batch.from);
    assert.ok(batch.from >= batch.run.from && batch.to <= batch.run.to, 'a batch never crosses a need');
    assert.ok(batch.pairs.every(pair => pair.need === batch.run.needKey));
  }
  assert.equal(expected, d.pairs.length);
});

void test('the question ids are the pair ids: unique, valid for the route, and the index of the pair', async () => {
  const d = await data();
  const ids = planAll(d, 300).flatMap(batch => batch.questions.map(question => question.id));
  assert.equal(ids.length, 3994);
  assert.equal(new Set(ids).size, 3994);
  ids.forEach((id, position) => {
    assert.match(id, ID);
    assert.equal(id, pairId(position));
    assert.equal(pairIndex(id), position);
  });
  assert.equal(pairId(0), 'p0000');
  assert.equal(pairId(3993), 'p3993');
  assert.equal(pairIndex('x12'), null);
});

void test('a smaller batch size cuts each need into pieces of at most that size, nothing lost', async () => {
  const d = await data();
  const batches = planAll(d, 100);
  assert.ok(batches.every(batch => batch.questions.length <= 100));
  assert.equal(batches.length, d.runs.reduce((sum, run) => sum + Math.ceil((run.to - run.from) / 100), 0));
  assert.equal(batches.reduce((sum, batch) => sum + batch.questions.length, 0), 3994);
  assert.ok(planAll(d, 100).every((batch, position, all) => position === 0 || batch.from === all[position - 1].to));
});

void test('the user message is only the JSON of state and questions, and the options are the three of the order', async () => {
  const d = await data();
  const batch = planAll(d, 300)[0];
  const parsed = JSON.parse(batch.humanPrompt) as { state: unknown; questions: Array<Record<string, unknown>> };
  assert.deepEqual(Object.keys(parsed), ['state', 'questions']);
  assert.equal(JSON.stringify(parsed), batch.humanPrompt, 'nothing but the JSON: no prose, no fence, no indentation');
  assert.equal(parsed.questions.length, batch.questions.length);
  for (const question of parsed.questions) {
    assert.deepEqual(Object.keys(question).sort(), ['id', 'instructions', 'options']);
    assert.deepEqual(question.options, ['sim', 'n\u00e3o', 'talvez']);
    assert.ok(typeof question.instructions === 'string' && (question.instructions as string).length > 20);
  }
  assert.deepEqual([...SCAN_OPTIONS], ['sim', 'n\u00e3o', 'talvez']);
});

void test('the state is the need and its arrival, not the offers: the three arrivals of one field are three different cases', async () => {
  const d = await data();
  const batches = planAll(d, 300);
  const first = batches[0];
  const state = JSON.parse(first.humanPrompt).state as { need: Record<string, unknown> };
  assert.deepEqual(Object.keys(state), ['need']);
  assert.deepEqual(Object.keys(state.need).sort(), ['arrival', 'description', 'field', 'to', 'type']);
  assert.equal(state.need.field, 'controleEstoque.StockMovement.productId');
  assert.deepEqual(state.need.arrival, { inbound: 'entradaEstoqueRegistrada', from: 'compras', event: 'entradaEstoqueRegistrada' });
  assert.ok(JSON.stringify(first.state).length < 1000, 'the state goes to every part of 10 questions: it stays small');
  const owners = batches.filter(batch => batch.run.needKey === 'financeiro.Titulo.pagadorId').map(batch => JSON.stringify(batch.state));
  assert.equal(owners.length, 3);
  assert.equal(new Set(owners).size, 3, 'same need key, different arrival in the state');
  for (const batch of batches) {
    for (const question of batch.questions) assert.equal(JSON.stringify(batch.state).includes(question.id), false);
  }
});

void test('each question carries its own offer: the field, its type, its event and its description', async () => {
  const d = await data();
  const batch = planAll(d, 300)[1];
  batch.questions.forEach((question, offset) => {
    const pair: ScanPair = d.pairs[batch.from + offset];
    assert.ok(question.instructions.includes(pair.offer));
    assert.ok(question.instructions.includes(pair.offerEvent));
    assert.ok(question.instructions.includes(`tipo ${pair.offerType}`));
    assert.ok(question.instructions.startsWith('O campo oferecido pode preencher o campo necess\u00e1rio?'), 'the sentence of the order, first');
    assert.equal(QUESTION_SENTENCE, 'O campo oferecido pode preencher o campo necess\u00e1rio?');
    if (pair.offerDescription.trim()) assert.ok(question.instructions.includes(pair.offerDescription.trim()));
    assert.equal(question.instructions.includes(String(pair.declared)), false, 'the declared flag is not told to the model');
  });
});

void test('a probe is one batch of one question: the first pair of the run', async () => {
  const d = await data();
  const first = planBatch(cursorOf(d.pairs.length, 300, 'probe'), d);
  assert.ok(first);
  assert.equal(first.questions.length, 1);
  assert.equal(first.questions[0].id, 'p0000');
  const later = planBatch(cursorOf(d.pairs.length, 300, 'probe', 1500), d);
  assert.ok(later);
  assert.equal(later.questions.length, 1);
  assert.equal(later.questions[0].id, 'p1500');
  assert.equal(later.run.needKey, 'financeiro.Pagador.details.identification.name');
  const done = { ...cursorOf(d.pairs.length, 300, 'probe'), next: 1 };
  assert.equal(planBatch(done, d), null, 'the probe ends after its one question');
});

void test('the system prompt has the decision marker on line 1 and asks for no tool', () => {
  assert.equal(DECISION_SYSTEM_PROMPT.split('\n')[0], '<!-- modelType: decision -->');
  assert.doesNotMatch(DECISION_SYSTEM_PROMPT, /tool|function|schema|x-tool-strict|response_format/iu);
  assert.equal([...DECISION_SYSTEM_PROMPT.matchAll(/<!--/gu)].length, 1, 'one marker, no other');
});
