/// <mls fileReference="_102035_/l2/agentNewSolution5/helpers/ns5Resume.test.ts" enhancement="_blank"/>

// l4_p4_426: `/resume <module>` runs again the steps that are not approved and what depends on them, over
// an in-memory host, with no model.

import assert from 'node:assert/strict';
import test from 'node:test';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { createAgent } from '/_102035_/l2/agentNewSolution5/agentNewSolution5.js';
import {
  ns5EntryRefusal,
  ns5ResumeRunSteps,
  parseNs5Invocation,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import { beforeNs5FinalizePromptStep } from '/_102035_/l2/agentNewSolution5/steps/finalize80/agentNs5Finalize.js';
import { draftFile, moduleFile, pipelineFile, pipelineJsonFile, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import {
  NS5_STEP_IDS,
  type Ns5PipelineState,
  type Ns5PipelineStepState,
  type Ns5StepId,
} from '/_102035_/l2/solution/types.js';

const PROJECT = 102047;
const MODULE = 'oficina';
const AT = '2026-12-23T00:00:00.000Z';
const DRAFTS = [
  'module10', 'operation15', 'journeys20', 'ontology30', 'ontology30-plan', 'ontology30-entity-Cliente',
  'judge35', 'rules40', 'access60', 'integration70', 'review72', 'review72-repair', 'onboarding75',
];

const keyOf = (info: { project?: number; level?: number; folder?: string; shortName?: string; extension?: string }) =>
  [info.project, info.level, info.folder, info.shortName, info.extension].join('|');

function installHost() {
  const store: Record<string, string> = {};
  const files: Record<string, any> = {};
  const entry = (info: Ns5FileInfo) => {
    const key = keyOf(info);
    files[key] = { ...info, status: 'changed', getValueInfo: async () => ({ content: store[key] }), getContent: async () => store[key] };
    return files[key];
  };
  (globalThis as any).mls = {
    actualProject: PROJECT,
    events: { addEventListener() { /* noop */ }, removeEventListener() { /* noop */ }, dispatch() { /* noop */ }, fireFileAction() { /* noop */ } },
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: Ns5FileInfo) => entry(info),
      localStor: {
        setContent: async (file: Ns5FileInfo, value: { content: string }) => { store[keyOf(file)] = value.content; },
        deleteFile: async (file: Ns5FileInfo) => { delete files[keyOf(file)]; delete store[keyOf(file)]; },
      },
    },
  };
  return {
    write(info: Ns5FileInfo, content: string) { entry(info); store[keyOf(info)] = content; },
    disk: () => JSON.stringify([Object.keys(files).sort(), store]),
    has: (info: Ns5FileInfo) => !!files[keyOf(info)],
    json: <T>(info: Ns5FileInfo) => JSON.parse(store[keyOf(info)]) as T,
  };
}

const approved: Ns5PipelineStepState = { status: 'approved', updatedAt: AT };
const failed: Ns5PipelineStepState = { status: 'failed', updatedAt: AT, error: 'refused' };

/** Every step before `stepId` approved, plus `extra`. */
function stoppedAt(stepId: Ns5StepId, extra: Partial<Record<Ns5StepId, Ns5PipelineStepState>> = {}): Ns5PipelineState {
  const before = NS5_STEP_IDS.slice(0, NS5_STEP_IDS.indexOf(stepId));
  return {
    schemaVersion: '2026-09-10-ns5-pipeline-v1',
    flowId: 'agentNewSolution5',
    moduleName: MODULE,
    status: 'failed',
    steps: { ...Object.fromEntries(before.map(id => [id, { ...approved, artifactPaths: [`l4/${MODULE}/${id}`] }])), [stepId]: failed, ...extra },
    sourcePrompt: 'A repair shop.',
    invocation: { fast: true, module: MODULE, rebuildAll: true },
    messageThreadId: 'thread-first',
    updatedAt: AT,
  };
}

function hostWith(pipeline: Ns5PipelineState | null) {
  const host = installHost();
  host.write(moduleFile(MODULE), 'export const oficinaModule = {} as const;\n');
  if (pipeline) host.write(pipelineFile(MODULE), JSON.stringify(pipeline));
  for (const name of DRAFTS) host.write(draftFile(MODULE, name), '{}');
  return host;
}

const context = { message: { orderAt: 'msg-1', threadId: 'thread-now', content: '' } } as unknown as mls.msg.ExecutionContext;

async function send(prompt: string) {
  const agent = createAgent();
  const intents = await agent.beforePromptImplicit!(agent, context, prompt);
  const [message, ...rest] = intents as [mls.msg.AgentIntentAddMessageAI, ...mls.msg.AgentIntentAddStep[]];
  return { memory: message.request.longTermMemory as Record<string, string>, steps: rest.map(intent => intent.step) };
}

const planIds = (steps: mls.msg.AIPayload[]) => steps.map(step => step.planning?.planId);
const keptDrafts = (host: { has(info: Ns5FileInfo): boolean }) => DRAFTS.filter(name => host.has(draftFile(MODULE, name)));

void test('parseNs5Invocation reads /resume <module>, and the entry refuses what a resume does not take', () => {
  const parsed = parseNs5Invocation('/resume ordenServicio /fast');
  assert.deepEqual(parsed, { fast: true, rebuildAll: false, resume: true, module: 'ordenServicio', prompt: '' });
  assert.equal(ns5EntryRefusal(parsed, 'ordenServicio'), '');
  assert.match(ns5EntryRefusal(parseNs5Invocation('add a report /resume oficina'), MODULE), /takes no request text/);
  assert.match(ns5EntryRefusal(parseNs5Invocation('/resume oficina /rebuild all'), MODULE), /do not go together/);
  assert.match(ns5EntryRefusal(parseNs5Invocation('/resume'), ''), /needs the module name/);
  assert.match(ns5EntryRefusal(parseNs5Invocation('/resume oficina'), ''), /does not exist/);
});

void test('the steps of a resume are the ones not approved and the ones that depend on them', () => {
  assert.deepEqual(ns5ResumeRunSteps(stoppedAt('access60')),
    ['access60', 'integration70', 'review72', 'assumptions74', 'onboarding75', 'finalize80']);
  assert.deepEqual(ns5ResumeRunSteps(stoppedAt('ontology30')), NS5_STEP_IDS.slice(NS5_STEP_IDS.indexOf('ontology30')));
  // An approved step after a failed one it depends on runs again; its parallel sibling stays.
  assert.deepEqual(ns5ResumeRunSteps(stoppedAt('rules40', { access60: approved, integration70: approved })),
    ['rules40', 'integration70', 'review72', 'assumptions74', 'onboarding75', 'finalize80']);
});

void test('/resume after a failure at access60 keeps rules40, cleans what runs and leaves access60 its draft', async () => {
  const host = hostWith(stoppedAt('access60'));
  const { memory, steps } = await send('/resume oficina');
  assert.deepEqual(memory, { taskName: 'newSolution5', flowName: 'agentNewSolution5', moduleName: MODULE, sourcePrompt: 'A repair shop.', fastMode: 'true' });

  const pipeline = host.json<Ns5PipelineState>(pipelineFile(MODULE));
  assert.equal(pipeline.status, 'inProgress');
  assert.equal(pipeline.sourcePrompt, 'A repair shop.');
  assert.equal(pipeline.messageThreadId, 'thread-first');
  assert.deepEqual(pipeline.invocation, { fast: true, module: MODULE, rebuildAll: true });
  assert.deepEqual(Object.keys(pipeline.steps), NS5_STEP_IDS.slice(0, NS5_STEP_IDS.indexOf('access60')));
  assert.deepEqual(pipeline.resumedFrom?.map(item => item.step), ['access60']);
  assert.deepEqual(keptDrafts(host),
    ['module10', 'operation15', 'journeys20', 'ontology30', 'ontology30-plan', 'ontology30-entity-Cliente', 'judge35', 'rules40', 'access60']);

  // The agent steps come first: the host would close a root whose only children are completed anchors.
  const agents = steps.filter(step => step.type === 'agent');
  const anchors = steps.filter(step => step.type === 'result');
  assert.deepEqual(steps, [...agents, ...anchors]);
  assert.deepEqual(planIds(agents), ['access60', 'integration70', 'review72', 'assumptions74', 'onboarding75', 'finalize80']);
  assert.deepEqual(agents.map(step => step.status), ['waiting_human_input', ...Array(5).fill('waiting_dependency')]);
  assert.deepEqual(planIds(anchors), NS5_STEP_IDS.slice(0, NS5_STEP_IDS.indexOf('access60')).map(id => `${id}-done`));
  assert.ok(anchors.every(step => step.status === 'completed'));
  assert.match((anchors[0] as mls.msg.AIResultStep).result, /l4\/oficina\/module10/);
});

void test('/resume after a failure at ontology30 keeps every ontology30 draft and drops the later ones', async () => {
  const host = hostWith(stoppedAt('ontology30'));
  const { steps } = await send('/resume oficina');
  assert.equal(planIds(steps)[0], 'ontology30');
  assert.equal(steps[0].status, 'waiting_human_input');
  assert.deepEqual(keptDrafts(host),
    ['module10', 'operation15', 'journeys20', 'ontology30', 'ontology30-plan', 'ontology30-entity-Cliente']);
});

void test('/resume refuses without touching the disk', async () => {
  const complete = { ...stoppedAt('finalize80', { finalize80: approved }), status: 'complete' as const };
  const cases: Array<[Ns5PipelineState | null, string, RegExp]> = [
    [complete, '/resume oficina', /is complete/],
    [stoppedAt('module10'), '/resume oficina', /before module10 was approved/],
    [null, '/resume oficina', /no NS5 pipeline\.json/],
    [stoppedAt('access60'), '/resume outro', /does not exist/],
    [stoppedAt('access60'), 'more text /resume oficina', /takes no request text/],
  ];
  for (const [pipeline, prompt, reason] of cases) {
    const host = hostWith(pipeline);
    const before = host.disk();
    const { memory, steps } = await send(prompt);
    assert.equal(memory.statusOnly, 'true', prompt);
    assert.match((steps[0] as mls.msg.AIResultStep).result, reason);
    assert.equal(host.disk(), before, prompt);
  }
});

void test('the run summary of a resumed run says where it resumed from', async () => {
  const host = hostWith(stoppedAt('access60'));
  await send('/resume oficina');
  const step = { type: 'agent', stepId: 80, prompt: JSON.stringify({ planId: 'finalize80', moduleName: MODULE }), nextSteps: [] } as unknown as mls.msg.AIAgentStep;
  const root = { type: 'agent', stepId: 1, status: 'in_progress', nextSteps: [step] } as unknown as mls.msg.AIAgentStep;
  const running = { ...context, task: { PK: 'task-1', iaCompressed: { nextSteps: [root], longMemory: {} } } } as unknown as mls.msg.ExecutionContext;
  // onboarding75 has not run here: finalize80 fails, and a failed run has its summary too.
  await beforeNs5FinalizePromptStep({ agentName: 'agentNewSolution5' } as IAgentMeta, running, root, step, 1);
  const summary = host.json<{ verdict: string; resumedFrom?: Array<{ step: string }> }>(pipelineJsonFile(MODULE, 'run01_newsolution5'));
  assert.equal(summary.verdict, 'failed');
  assert.deepEqual(summary.resumedFrom?.map(item => item.step), ['access60']);
});
