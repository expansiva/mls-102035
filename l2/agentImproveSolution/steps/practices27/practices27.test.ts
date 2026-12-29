/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/practices27/practices27.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { afterPromptStep, beforePromptStep } from '/_102035_/l2/agentImproveSolution/agentImproveSolution.js';
import { MODULE, installImproveHost, type Stored } from '/_102035_/l2/agentImproveSolution/fixtures/nodejsImproveHost.js';
import { createContext10Step } from '/_102035_/l2/agentImproveSolution/steps/entry10/entry10.js';
import { readImprovePracticesAnswer, type ImprovePracticeAnswer } from '/_102035_/l2/agentImproveSolution/steps/practices27/gate.js';
import { listImprovePracticeNames } from '/_102035_/l2/agentImproveSolution/steps/practices27/practices27.js';

const KNOWN = ['storedBalance'];

const META = { agentName: 'agentImproveSolution' } as IAgentMeta;
const INVOCATION = JSON.stringify({ moduleName: MODULE, mode: 'practices' });
const TRACE = ['provider: collab-llm model:model-n alias:reasoning_max inputTokens:1 outputTokens:1 cost:$0.0100 llmTime: 1s'];

function answer(over: Partial<ImprovePracticeAnswer> = {}): ImprovePracticeAnswer {
  return {
    practice: 'storedBalance', fits: true, evidence: 'sum of entries', reason: 'the total is rebuilt',
    title: 'A kept total', today: 'The total is added up on each read.', matters: 'It matters when the history grows.',
    effect: 'The read stays the same.', change: 'State one stored total.', ...over,
  };
}

void test('a fitting answer is kept, and one that does not fit may leave the texts empty', () => {
  const fit = readImprovePracticesAnswer({ answers: [answer()] }, KNOWN);
  assert.equal(fit.ok, true);
  if (fit.ok) assert.equal(fit.answers[0].practice, 'storedBalance');
  const aside = readImprovePracticesAnswer({
    answers: [answer({ fits: false, evidence: '', title: '', today: '', matters: '', effect: '', change: '' })],
  }, KNOWN);
  assert.equal(aside.ok, true);
  if (aside.ok) assert.equal(aside.answers[0].fits, false);
});

void test('the schema file names no practice', () => {
  const schema = JSON.parse(readFileSync(new URL('../../schemas/practices.schema.json', import.meta.url), 'utf8')) as {
    properties: { answers: { items: { properties: { practice: Record<string, unknown> } } } };
  };
  assert.equal('enum' in schema.properties.answers.items.properties.practice, false);
});

void test('without a list the reader checks shape and required texts only', () => {
  const read = readImprovePracticesAnswer({ answers: [answer()] });
  assert.equal(read.ok, true);
  if (read.ok) assert.equal(read.answers[0].practice, 'storedBalance');
  const empty = readImprovePracticesAnswer({ answers: [answer({ title: '  ' })] });
  assert.equal(empty.ok, false);
});

function plantPractice(files: Record<string, Stored>, shortName: string, body: string): void {
  const file = {
    project: 102035, level: 2, folder: 'agentImproveSolution/practices', shortName, extension: '.md',
    status: 'changed', versionRef: '1', content: body,
  } as Stored;
  file.getValueInfo = async () => ({ content: file.content });
  file.getContent = async () => file.content;
  files[`102035_2_agentImproveSolution/practices/${shortName}.md`] = file;
}

void test('an unknown or repeated practice does not enter', () => {
  const read = readImprovePracticesAnswer({
    answers: [
      answer({ practice: 'otherWay', title: 'no' }),
      answer({ title: 'first' }),
      answer({ title: 'second' }),
    ],
  }, KNOWN);
  assert.equal(read.ok, true);
  if (read.ok) {
    assert.equal(read.answers.length, 1);
    assert.equal(read.answers[0].title, 'first');
  }
});

void test('no answer, or a fit with an empty required text, is refused', () => {
  const missing = readImprovePracticesAnswer({ answers: [answer({ practice: 'otherWay' })] }, KNOWN);
  assert.equal(missing.ok, false);
  if (!missing.ok) assert.match(missing.message, /has no answer/u);
  for (const field of ['title', 'today', 'matters', 'change'] as const) {
    const empty = readImprovePracticesAnswer({ answers: [answer({ [field]: '  ' })] }, KNOWN);
    assert.equal(empty.ok, false, field);
    if (!empty.ok) assert.match(empty.message, /missing title, today, matters or change/u);
  }
  const broken = readImprovePracticesAnswer({ answers: 'no' }, KNOWN);
  assert.equal(broken.ok, false);
});

class Run {
  private readonly planted: mls.msg.AIPayload[] = [];
  private stepId = 1;
  status: mls.msg.AgentIntentUpdateStatus | undefined;

  get context(): mls.msg.ExecutionContext {
    return {
      message: { threadId: 'thread', orderAt: '20261226120000.001', content: '' },
      task: { PK: 'task/#2026-12-26T12:00:00.000Z', iaCompressed: { nextSteps: this.planted } },
      isTest: true,
    } as unknown as mls.msg.ExecutionContext;
  }

  plan(planId: string): mls.msg.AIAgentStep {
    const found = this.planted.find(step => step.type === 'agent' && step.planning?.planId === planId);
    assert.ok(found, `${planId} was not planted`);
    return found as mls.msg.AIAgentStep;
  }

  plans(): string[] {
    return this.planted.map(step => (step as mls.msg.AIAgentStep).planning?.planId ?? '');
  }

  result(planId: string): Record<string, unknown> {
    const found = this.planted.find(step => step.type === 'result' && step.planning?.planId === planId);
    assert.ok(found, `${planId} was not planted`);
    return JSON.parse((found as mls.msg.AIResultStep).result) as Record<string, unknown>;
  }

  private keep(intents: mls.msg.AgentIntent[]): mls.msg.AgentIntent[] {
    for (const intent of intents) {
      if (intent.type === 'add-step') this.planted.push({ ...intent.step, stepId: ++this.stepId });
      if (intent.type === 'update-status') this.status = intent;
    }
    return intents;
  }

  async context10(): Promise<void> {
    const parent = { stepId: 1 } as mls.msg.AIAgentStep;
    this.keep(await beforePromptStep(META, this.context, parent, { ...createContext10Step(INVOCATION), stepId: 1 }, 1));
  }

  async before(planId: string): Promise<mls.msg.AgentIntentPromptReady | undefined> {
    const parent = { stepId: 1 } as mls.msg.AIAgentStep;
    const intents = this.keep(await beforePromptStep(META, this.context, parent, this.plan(planId), 1));
    return intents.find(item => item.type === 'prompt_ready') as mls.msg.AgentIntentPromptReady | undefined;
  }

  async after(answer: unknown): Promise<void> {
    const parent = { stepId: 1 } as mls.msg.AIAgentStep;
    const step = {
      ...this.plan('practices27'),
      interaction: { input: [], cost: 0, trace: TRACE, payload: [{ type: 'flexible', result: answer } as unknown as mls.msg.AIPayload] },
    };
    this.keep(await afterPromptStep(META, this.context, parent, step, 1));
  }
}

void test('practices mode reaches practices27-done and plants write40', async () => {
  installImproveHost();
  const run = new Run();
  await run.context10();
  assert.deepEqual(run.plans(), ['context10-done', 'practices27']);
  assert.equal(run.result('context10-done').direction, '');
  assert.equal('noteIds' in run.result('context10-done'), false);

  const ready = await run.before('practices27');
  assert.ok(ready);
  assert.match(ready.systemPrompt, /submitImprovePractices/u);
  assert.match(ready.humanPrompt, /storedBalance/u);
  assert.equal(ready.humanPrompt.includes('make the module complete'), false);
  assert.equal(ready.tools?.[0]?.function.name, 'submitImprovePractices');

  const names = listImprovePracticeNames();
  await run.after({ answers: [...names.map(practice => answer({ practice })), answer({ practice: 'otherWay' })] });
  assert.equal(run.status?.status, 'completed');
  assert.deepEqual(run.plans(), ['context10-done', 'practices27', 'practices27-done', 'write40']);
  assert.deepEqual(run.plan('write40').planning?.dependsOn, ['practices27-done']);
  const done = run.result('practices27-done');
  assert.equal(done.producer, 'practices27');
  assert.equal((done.answers as ImprovePracticeAnswer[]).length, names.length);
  assert.ok((done.calls as string[]).some(line => line.includes('alias:reasoning_max')));
});

void test('a practice file that exists only in the test is asked, listed and required', async () => {
  const files = installImproveHost();
  plantPractice(files, 'alphaWay', '# alphaWay\n\nWhen it fits.\n');
  const run = new Run();
  await run.context10();
  const ready = await run.before('practices27');
  assert.ok(ready);
  assert.match(ready.humanPrompt, /alphaWay/u);
  const parameters = ready.tools?.[0]?.function.parameters as {
    properties: { result: { properties: { answers: { items: { properties: { practice: { enum: string[] } } } } } } };
  };
  const names = listImprovePracticeNames();
  assert.ok(names.includes('alphaWay'));
  assert.ok(names.includes('storedBalance'));
  assert.deepEqual(parameters.properties.result.properties.answers.items.properties.practice.enum, names);
  await run.after({ answers: [answer()] });
  assert.equal(run.status?.status, 'failed');
  assert.match(String(run.status?.traceMsg), /alphaWay has no answer/u);
});

void test('an empty practices folder fails before the model', async () => {
  const files = installImproveHost();
  for (const key of Object.keys(files)) {
    if (key.includes('agentImproveSolution/practices/') && key.endsWith('.md')) delete files[key];
  }
  const run = new Run();
  await run.context10();
  const ready = await run.before('practices27');
  assert.equal(ready, undefined);
  assert.equal(run.status?.status, 'failed');
  assert.match(String(run.status?.traceMsg), /The practices folder is empty/u);
  assert.equal(run.plans().includes('practices27-done'), false);
});

void test('a missing answer or an empty fit writes nothing', async () => {
  installImproveHost();
  for (const payload of [{ answers: [] }, { answers: [answer({ change: '' })] }, { nope: true }]) {
    const run = new Run();
    await run.context10();
    await run.before('practices27');
    await run.after(payload);
    assert.equal(run.status?.status, 'failed');
    assert.equal(run.plans().includes('practices27-done'), false);
    assert.equal(run.plans().includes('write40'), false);
  }
});
