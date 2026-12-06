/// <mls fileReference="_102035_/l2/agentIntegrationScan/steps/scan20/scan20.test.ts" enhancement="_blank" />

// No model, no network. The hooks run end to end on a fake model that answers the way `/v1/decisions` does, in the
// shape the engine hands to the after hook (see `enginePayload`).

import assert from 'node:assert/strict';
import test from 'node:test';
import { createScan20Step } from '/_102035_/l2/agentIntegrationScan/steps/scan20/scan20.js';
import { initialCursor, serializeCursor } from '/_102035_/l2/agentIntegrationScan/helpers/cursor.js';
import { parseScanInvocation } from '/_102035_/l2/agentIntegrationScan/helpers/invocation.js';
import { loadScanData, pairIndex, type ScanPair } from '/_102035_/l2/agentIntegrationScan/helpers/pairs.js';
import {
  META,
  context,
  fixtureList,
  installScanHost,
  rootStep,
  runChain,
  type FakeModel,
  type ChainRun,
} from '/_102035_/l2/agentIntegrationScan/fixtures/nodejsScanHost.js';
import { beforePromptStep } from '/_102035_/l2/agentIntegrationScan/agentIntegrationScan.js';

interface Final {
  status: string;
  stop: { status: string; detail: string; errorCode?: string; raw?: string | string[]; partial?: { batch: number; answered: string[]; unanswered: string[] }; probe?: { parsed: boolean; rawAnswer: string; callLines: string[] } };
  range: { start: number; next: number; end: number; total: number };
  resumeFrom: number;
  classificacao: {
    options: string[]; refusedIndex: number; columns: string[];
    needs: Array<{ key: string; inbound: string; from: string; event: string }>;
    offers: Array<[string, string]>;
    rows: Array<[number, number, number, number, number | null, number[] | null, number]>;
    batchesWithoutRows: number[];
  };
  counts: { answered: number; refused: number; unanswered: number; byOption: Record<string, number> };
  unanswered: string[];
  custo: { ceilingUsd: number; spentBeforeUsd: number; spentUsd: number; total: { batches: number; questions: number; inputTokens: number | null; outputTokens: number | null; usd: number }; batches: number[][] };
}

const final = (run: ChainRun): Final => {
  assert.ok(run.final, 'the run must end with the final result step');
  return run.final as unknown as Final;
};
const scan20Steps = (run: ChainRun) => run.added.filter(step => step.type === 'agent' && step.planning?.planId === 'scan20');

void test('probe: ONE batch with ONE question, the marker in the system, only the JSON in the user message, no tool', async () => {
  const run = await runChain('{"mode":"probe"}');
  assert.equal(run.prompts.length, 1);
  const prompt = run.prompts[0];
  assert.equal(prompt.system?.split('\n')[0], '<!-- modelType: decision -->');
  assert.equal(prompt.tools, undefined);
  assert.equal(prompt.toolChoice, undefined);
  const human = JSON.parse(prompt.human) as { state: unknown; questions: Array<{ id: string; options: string[] }> };
  assert.deepEqual(Object.keys(human), ['state', 'questions']);
  assert.equal(JSON.stringify(human), prompt.human);
  assert.equal(human.questions.length, 1);
  assert.equal(human.questions[0].id, 'p0000');
  assert.deepEqual(human.questions[0].options, ['sim', 'n\u00e3o', 'talvez']);

  const result = final(run);
  assert.equal(result.status, 'probe_done');
  assert.equal(result.custo.total.batches, 1);
  assert.equal(result.custo.total.questions, 1);
  assert.equal(result.custo.total.usd, 0.0004);
  assert.equal(result.custo.total.inputTokens, 100);
  assert.equal(result.classificacao.rows.length, 1);
  assert.equal(result.classificacao.rows[0][0], 0);
  assert.equal(result.stop.probe?.parsed, true);
  assert.match(result.stop.probe?.rawAnswer ?? '', /"answers"/u, 'the raw answer is kept, to read the real shape by eye');
  assert.equal(result.stop.probe?.callLines.length, 1);
  assert.equal(scan20Steps(run).length, 1, 'no second batch is planted after a probe');
});

void test('probe from a given pair asks that pair, and a probe is one question even if batchSize says more', async () => {
  const run = await runChain('{"mode":"probe","from":1500,"batchSize":200}');
  assert.equal(run.prompts.length, 1);
  assert.deepEqual((JSON.parse(run.prompts[0].human) as { questions: Array<{ id: string }> }).questions.map(q => q.id), ['p1500']);
  assert.equal(final(run).range.start, 1500);
});

void test('scan: every pair is asked once, in 22 batches, and the final result is complete and self-contained', async () => {
  const run = await runChain('{"mode":"scan"}');
  assert.equal(run.prompts.length, 22);
  const asked = run.prompts.flatMap(prompt => (JSON.parse(prompt.human) as { questions: Array<{ id: string }> }).questions.map(q => q.id));
  assert.equal(asked.length, 3994);
  assert.deepEqual(asked, asked.map((_, index) => `p${String(index).padStart(4, '0')}`), 'ids preserved, in order, none twice');
  for (const prompt of run.prompts) {
    assert.equal(prompt.system?.split('\n')[0], '<!-- modelType: decision -->');
    assert.equal(prompt.tools, undefined);
    const body = JSON.parse(prompt.human) as { state: { need: unknown }; questions: unknown[] };
    assert.ok(body.questions.length <= 300);
    assert.deepEqual(Object.keys(body), ['state', 'questions']);
  }

  const result = final(run);
  assert.equal(result.status, 'complete');
  assert.equal(result.range.next, 3994);
  assert.equal(result.classificacao.rows.length, 3994);
  assert.equal(result.counts.answered, 3994);
  assert.equal(result.counts.byOption.sim, 3994);
  assert.equal(result.custo.total.batches, 22);
  assert.equal(result.custo.total.questions, 3994);
  assert.equal(result.custo.total.usd, 0.0088);
  assert.equal(result.custo.total.inputTokens, 399400);
  assert.deepEqual(result.classificacao.batchesWithoutRows, []);

  // Self-contained: each row says its need, its offer and the arrival without the fixture.
  const pairs = fixtureList<ScanPair>('pares');
  for (const row of result.classificacao.rows) {
    const pair = pairs[row[0]];
    assert.equal(result.classificacao.needs[row[1]].key, pair.need);
    assert.deepEqual(result.classificacao.offers[row[2]], [pair.offer, pair.offerEvent]);
    assert.equal(row[6], pair.declared ? 1 : 0);
    assert.equal(row[3], 0);
  }
  assert.equal(result.classificacao.needs.length, 22, 'the three arrivals of a field are three needs of the dictionary');
  assert.equal(result.classificacao.rows.length, new Set(result.classificacao.rows.map(row => row[0])).size);
});

void test('scan: the size of what the task keeps stays bounded', async () => {
  const run = await runChain('{"mode":"scan"}');
  const finalBytes = Buffer.byteLength(run.finalText ?? '');
  const anchors = run.added.filter(step => step.type === 'result' && /^scan20-b\d{4}-done$/u.test(step.planning?.planId ?? '')) as mls.msg.AIResultStep[];
  const anchorBytes = anchors.reduce((sum, step) => sum + Buffer.byteLength(step.result), 0);
  const promptBytes = scan20Steps(run).reduce((sum, step) => sum + Buffer.byteLength((step as mls.msg.AIAgentStep).prompt ?? ''), 0);
  console.log(`[size] final result ${finalBytes} bytes; ${anchors.length} batch results ${anchorBytes} bytes; ${scan20Steps(run).length} cursors ${promptBytes} bytes; max cursor ${Math.max(...scan20Steps(run).map(step => Buffer.byteLength((step as mls.msg.AIAgentStep).prompt ?? '')))} bytes`);
  assert.equal(anchors.length, 22);
  assert.ok(finalBytes < 250_000, `final result of ${finalBytes} bytes`);
  assert.ok(anchorBytes < 200_000, `batch results of ${anchorBytes} bytes`);
  assert.ok(promptBytes < 40_000, `cursors of ${promptBytes} bytes`);
  assert.ok(finalBytes + anchorBytes + promptBytes < 400_000);
});

void test('answers, probabilities and confidence reach the rows; a refusal is kept and does not stop the run', async () => {
  const model: FakeModel = {
    answer: question => {
      const index = pairIndex(question.id) ?? 0;
      if (index % 7 === 0) return { index: null, refused: true };
      if (index % 5 === 0) return { index: 1 };
      return { index: 2, confidence: 0.5, probabilities: [0.1, 0.2, 0.7] };
    },
  };
  const result = final(await runChain('{"mode":"scan"}', model));
  assert.equal(result.status, 'complete');
  const row = (n: number) => result.classificacao.rows.find(item => item[0] === n)!;
  assert.deepEqual([row(1)[3], row(1)[4], row(1)[5]], [2, 0.5, [0.1, 0.2, 0.7]]);
  assert.deepEqual([row(5)[3], row(5)[4], row(5)[5]], [1, null, null]);
  assert.equal(row(7)[3], result.classificacao.refusedIndex);
  assert.equal(result.counts.refused, Math.ceil(3994 / 7));
  assert.equal(result.counts.answered + result.counts.refused, 3994);
  assert.equal(result.counts.byOption['n\u00e3o'] + result.counts.byOption.talvez, result.counts.answered);
});

void test('partial: the run STOPS, lists answered and unanswered ids, and does not send the next batch', async () => {
  const run = await runChain('{"mode":"scan"}', { partialWhen: batch => batch === 2 });
  assert.equal(run.prompts.length, 2, 'the third batch is never sent');
  const result = final(run);
  assert.equal(result.status, 'partial');
  const partial = result.stop.partial!;
  assert.equal(partial.batch, 2);
  assert.ok(partial.unanswered.length > 0 && partial.answered.length > 0);
  assert.equal(partial.unanswered.length + partial.answered.length, 195, 'the second batch is the second need: 195 pairs');
  assert.deepEqual(result.unanswered, partial.unanswered);
  assert.equal(result.counts.unanswered, partial.unanswered.length);
  assert.equal(result.resumeFrom, pairIndex(partial.unanswered[0]), 'a re-run starts at the first pair with no answer');
  assert.equal(result.classificacao.rows.length, 300 + partial.answered.length, 'the answered pairs of the partial batch are kept');
  assert.ok(result.classificacao.rows.every(row => !partial.unanswered.includes(`p${String(row[0]).padStart(4, '0')}`)));
  assert.equal(scan20Steps(run).length, 2);
  assert.match(result.stop.detail, /partial/u);
  assert.match(run.traceMsgs[run.traceMsgs.length - 1], /scan20: partial/u);
});

void test('an answer that is not valid stops the run with a status, the reason and the raw text', async () => {
  const cases: Array<[string, (batchNo: number, text: string) => unknown, RegExp, string]> = [
    ['text that is not JSON', () => 'the model wrote a sentence', /unparsable/u, 'the model wrote a sentence'],
    ['no answers list', () => ({ note: 'nothing' }), /no_answers/u, 'nothing'],
    ['an index outside the options', () => ({ answers: [{ id: 'p0000', index: 9 }] }), /bad_answer/u, '"index":9'],
    ['ids that are not the batch', () => ({ answers: [{ id: 'zzz', index: 0 }] }), /ids_differ/u, 'zzz'],
    ['a short list', (_n, text) => { const body = JSON.parse(text) as { answers: unknown[] }; return { answers: body.answers.slice(1) }; }, /ids_differ/u, 'p0001'],
  ];
  for (const [name, rawPayload, code, rawPart] of cases) {
    const run = await runChain('{"mode":"scan"}', { rawPayload });
    const result = final(run);
    assert.equal(result.status, 'invalid_response', name);
    assert.match(result.stop.detail, code, name);
    assert.ok(String(result.stop.raw).includes(rawPart), `${name}: the raw text is in the result`);
    assert.equal(run.prompts.length, 1, `${name}: the run stopped at the first batch`);
    assert.equal(scan20Steps(run).length, 1, name);
    assert.equal(run.failed.length, 0, `${name}: the task is not left failed with no result`);
  }
});

void test('the answer in the other shapes the host may give (fenced text, flexible) is read like the real one', async () => {
  for (const wrap of [
    (text: string) => text,
    (text: string) => `\`\`\`json\n${text}\n\`\`\``,
    (text: string) => ({ type: 'flexible', result: `\`\`\`\n${text}\n\`\`\`` }),
    (text: string) => ({ type: 'flexible', result: JSON.parse(text) }),
  ]) {
    const result = final(await runChain('{"mode":"probe"}', { rawPayload: (_n, text) => wrap(text) }));
    assert.equal(result.status, 'probe_done');
    assert.equal(result.classificacao.rows.length, 1);
  }
});

void test('a failed call (a 400 or 404 of the proxy) stops with the llm code and the error lines, never silently', async () => {
  const cases: Array<[string, string[], string]> = [
    ['invalid prompt', ['Error invoking Collab LLM proxy: 400 {"code":"llm.decision.invalid_prompt"}', 'Error executing AI task: Error: Failed to invoke Collab LLM proxy'], 'llm.decision.invalid_prompt'],
    ['alias not found', ['Error invoking Collab LLM proxy: 404 llm.model.alias_not_found'], 'llm.model.alias_not_found'],
    ['chat stream', ['Error invoking Collab LLM proxy: 400 llm.decision.chat_stream'], 'llm.decision.chat_stream'],
  ];
  for (const [name, lines, errorCode] of cases) {
    const run = await runChain('{"mode":"scan"}', { failWith: () => lines });
    const result = final(run);
    assert.equal(result.status, 'provider_error', name);
    assert.equal(result.stop.errorCode, errorCode, name);
    assert.deepEqual(result.stop.raw, lines, `${name}: the raw error lines`);
    assert.equal(run.prompts.length, 1, name);
    assert.equal(result.classificacao.rows.length, 0);
  }
  const unknown = final(await runChain('{"mode":"probe"}', { failWith: () => ['Error executing AI task: Error: socket hang up'] }));
  assert.equal(unknown.status, 'provider_error');
  assert.equal(unknown.stop.errorCode, undefined);
  const empty = final(await runChain('{"mode":"probe"}', { failWith: () => [] }));
  assert.equal(empty.status, 'provider_error');
  assert.match(String(empty.stop.raw), /no payload/u);
});

void test('the cost is added up per batch and the run stops BEFORE the next batch when it would pass the ceiling', async () => {
  const projected = await runChain('{"mode":"scan","ceilingUsd":0.001}');
  assert.equal(projected.prompts.length, 2, '0.0004 + 0.0004 is under 0.001, a third would pass it');
  const a = final(projected);
  assert.equal(a.status, 'ceiling');
  assert.equal(a.custo.spentUsd, 0.0008);
  assert.equal(a.custo.ceilingUsd, 0.001);
  assert.match(a.stop.detail, /would pass the ceiling/u);

  const expensive = await runChain('{"mode":"scan"}', { usd: () => 0.6 });
  assert.equal(expensive.prompts.length, 1, 'after 0.60 the next batch (0.60 again) would pass 1.00: it is not sent');
  assert.equal(final(expensive).status, 'ceiling');
  assert.equal(final(expensive).custo.spentUsd, 0.6);

  const reached = await runChain('{"mode":"scan"}', { usd: () => 1.2 });
  assert.equal(reached.prompts.length, 1);
  assert.match(final(reached).stop.detail, /reached the ceiling/u);
});

void test('what earlier runs spent counts against the ceiling, and a run that has already reached it sends nothing', async () => {
  const none = await runChain('{"mode":"scan","spentUsd":1}');
  assert.equal(none.prompts.length, 0);
  assert.equal(final(none).status, 'ceiling');
  const near = await runChain('{"mode":"scan","spentUsd":0.9985}');
  assert.equal(near.prompts.length, 3, '0.9985 + 0.0004 x 3 = 0.9997; a fourth would pass 1.00');
  assert.equal(final(near).status, 'ceiling');
  assert.equal(final(near).custo.spentBeforeUsd, 0.9985);
});

void test('a ceiling above 1.00 is refused at the entry, and a cursor planted with one is held at 1.00 before the send', async () => {
  const run = await runChain('{"mode":"scan","ceilingUsd":1.5}');
  assert.equal(run.prompts.length, 0);
  assert.equal(scan20Steps(run).length, 0);
  assert.equal(run.final, null);

  installScanHost();
  const data = await loadScanData();
  const planted = { ...initialCursor(parseScanInvocation('{"mode":"scan"}'), data.pairs.length), ceilingUsd: 50, spentBeforeUsd: 1.2 };
  const intents = await beforePromptStep(META, context(), rootStep(), { ...createScan20Step(planted), stepId: 9 }, 1);
  assert.equal(intents.some(intent => intent.type === 'prompt_ready'), false, 'no send');
  const added = intents.find(intent => intent.type === 'add-step') as mls.msg.AgentIntentAddStep;
  assert.equal((JSON.parse((added.step as mls.msg.AIResultStep).result) as Final).status, 'ceiling');
});

void test('a batch with neither tokens nor a charge stops a scan (the ceiling would be blind); a probe reports it and ends', async () => {
  const blind: FakeModel = { usd: () => 0, traceLine: () => null };
  const scan = await runChain('{"mode":"scan"}', blind);
  assert.equal(scan.prompts.length, 1);
  assert.equal(final(scan).status, 'cost_unreadable');
  const probe = final(await runChain('{"mode":"probe"}', blind));
  assert.equal(probe.status, 'probe_done');
  assert.match(probe.stop.detail, /not found/u);
  assert.equal(probe.custo.total.inputTokens, null);

  const rounded = await runChain('{"mode":"probe"}', { usd: () => 0 });
  assert.equal(final(rounded).status, 'probe_done');
  assert.match(final(rounded).stop.detail, /input tokens/u, 'a cost rounded to 0 still shows its exact tokens');
});

void test('a resumed run starts at the pair it is told to, keeps going to the end, and carries the earlier spending', async () => {
  const run = await runChain('{"mode":"scan","from":3000,"spentUsd":0.5}');
  const first = (JSON.parse(run.prompts[0].human) as { questions: Array<{ id: string }> }).questions[0].id;
  assert.equal(first, 'p3000');
  const result = final(run);
  assert.equal(result.status, 'complete');
  assert.equal(result.range.start, 3000);
  assert.equal(result.classificacao.rows.length, 994);
  assert.equal(result.custo.spentBeforeUsd, 0.5);
  assert.equal(run.prompts.length, 6, 'the rest of the third arrival: six needs');
  assert.equal(result.custo.total.usd, 0.0024, 'the total is of this run only, the earlier spending is apart');
  assert.equal(result.custo.spentUsd, 0.5024);
});

void test('the batch step is sequential, waits for its own errors, and keeps a small cursor', async () => {
  const run = await runChain('{"mode":"scan"}');
  const steps = scan20Steps(run) as mls.msg.AIAgentStep[];
  assert.equal(steps.length, 22);
  for (const step of steps) {
    assert.equal(step.planning?.executionMode, 'sequential', 'never parallel: the parallel path counts every decision answer as failed');
    assert.equal(step.onFailure, 'wait_after_prompt');
    assert.ok(Buffer.byteLength(step.prompt ?? '') < 1_500);
    assert.equal(JSON.parse(step.prompt ?? '{}').calls.length, steps.indexOf(step));
  }
  const text = serializeCursor(initialCursor(parseScanInvocation('{"mode":"scan"}'), 3994));
  assert.ok(text.length < 300);
});
