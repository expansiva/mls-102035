/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/helpers/answerLog.test.ts" enhancement="_blank" />

// l4_p4_303: where each field of a line of `newReleasePrompt-answers.jsonl` comes from, and what is written when the step does not say.

import assert from 'node:assert/strict';
import test from 'node:test';

import { buildNrpAnswerLine, nrpAnswerModel, nrpAnswersFile, recordNrpAnswer } from '/_102035_/l2/agentNewReleasePrompt/helpers/answerLog.js';
import { displayPath } from '/_102035_/l2/solution/fs.js';

const CONTEXT = { message: { orderAt: '1', threadId: 't' }, task: { PK: 'task-1' } } as unknown as mls.msg.ExecutionContext;
const stepWith = (interaction: unknown, extra: object = { stepId: 4 }): mls.msg.AIAgentStep => ({ type: 'agent', ...extra, interaction } as unknown as mls.msg.AIAgentStep);

void test('the model is the last provider line of the trace, never the starting line (which holds the alias) and never the user id', () => {
  assert.equal(nrpAnswerModel([
    'starting provider: collab-llm model: reasoning_max user:\'u1\'',
    'provider: anthropic model:claude-opus-5-5 alias:reasoning user:\'u1\' inputTokens:1 outputTokens:2 cost:$0.0100 llmTime: 3s',
    'provider: openrouter model:openai/gpt-5.6-terra alias:design2 user:\'u1\' inputTokens:1 outputTokens:2 cost:$0.0200 llmTime: 3s',
  ]), 'openai/gpt-5.6-terra');
  assert.equal(nrpAnswerModel(['starting provider: collab-llm model: reasoning_max']), null);
  assert.equal(nrpAnswerModel([]), null);
  assert.equal(nrpAnswerModel(undefined), null);
});

void test('a field the step does not say is null; the answer is payload[0] as it came, a text included', () => {
  const line = buildNrpAnswerLine({ message: {}, task: undefined } as unknown as mls.msg.ExecutionContext, stepWith({ payload: ['{"a":1}'], trace: [], cost: Number.NaN }, {}), 'edit', 1);
  assert.deepEqual(line, { round: null, step: null, attempt: 1, model: null, costUsd: null, kind: 'edit', answer: '{"a":1}' });
  const zero = buildNrpAnswerLine(CONTEXT, stepWith({ payload: [{ operations: [] }], trace: [], cost: 0 }), 'repair', 3);
  assert.equal(zero.costUsd, 0, 'a cost of zero is a cost');
  assert.equal(zero.round, 'task-1');
});

void test('the record goes to the .jsonl beside the refused file, in the folder the module root points at', () => {
  assert.equal(displayPath(nrpAnswersFile(102035, 'controleEstoque')), 'l4/controleEstoque/pipeline/newReleasePrompt-answers.jsonl');
});

void test('recordNrpAnswer hands one line to the writer and swallows nothing silently: a writer that throws is logged with the path', async () => {
  const lines: unknown[] = [];
  await recordNrpAnswer(
    { project: 102035, moduleName: 'controleEstoque', context: CONTEXT, step: stepWith({ payload: [{ x: 1 }], trace: [], cost: 0.5 }), kind: 'edit', attempt: 1 },
    async (_file, value) => { lines.push(value); },
  );
  assert.equal(lines.length, 1);
  const log = console.error;
  const errors: unknown[][] = [];
  console.error = (...args: unknown[]) => { errors.push(args); };
  try {
    await recordNrpAnswer(
      { project: 102035, moduleName: 'controleEstoque', context: CONTEXT, step: stepWith({ payload: [{ x: 1 }] }), kind: 'repair', attempt: 2 },
      async () => { throw new Error('disk full'); },
    );
  } finally {
    console.error = log;
  }
  assert.equal(errors.length, 1);
  assert.match(String(errors[0][0]), /could not record the accepted repair answer in l4\/controleEstoque\/pipeline\/newReleasePrompt-answers\.jsonl/);
  assert.equal((errors[0][1] as Error).message, 'disk full');
});
