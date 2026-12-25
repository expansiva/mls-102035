/// <mls fileReference="_102035_/l2/agentNewSolution5/ns5Log.test.ts" enhancement="_blank"/>

// l4_p4_463 s3, leaf steps and finalize80: a part that does not come out, a run that stops halfway and a
// missing L4, on the tarefas module; a run with no failure leaves the log empty.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { createAgent } from '/_102035_/l2/agentNewSolution5/agentNewSolution5.js';
import { NS5_STEP_HOOKS } from '/_102035_/l2/agentNewSolution5/helpers/ns5Dispatch.js';
import { openLog, readLog } from '/_102035_/l2/solution/log/store.js';
import {
  accessFile, agentFile, integrationFile, journeyFile, journeyIndexFile, moduleFile, ontologyEntityFile, ontologyIndexFile,
  pipelineFile, renderDefsSource, rulesFile, workflowsFile, type Ns5FileInfo,
} from '/_102035_/l2/solution/fs.js';
import { extractNs4ClassicJsonObject } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';
import type { Ns5JourneyIndexArtifact, Ns5PipelineState, Ns5PipelineStepState, Ns5StepId } from '/_102035_/l2/solution/types.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.join(HERE, '../solution/fixtures/finalize80/tarefas');
const PROJECT = 102047;
const MODULE = 'tarefas';
const AGENT = { agentName: 'agentNewSolution5' } as IAgentMeta;
const BUSINESS = ['criarTarefa', 'executarTarefa', 'revisarTarefa', 'manterTarefa', 'gerenciarTarefas', 'manterListas'];

interface Host {
  read(info: Ns5FileInfo): string;
  exists(info: Ns5FileInfo): boolean;
  write(info: Ns5FileInfo, content: string): void;
  remove(info: Ns5FileInfo): void;
  pipeline(): Ns5PipelineState;
}

const keyOf = (info: { project?: number; level?: number; folder?: string; shortName?: string; extension?: string }) =>
  [info.project, info.level, info.folder, info.shortName, info.extension].join('|');

function fixture(name: string): string {
  return readFileSync(path.join(FIXTURE, name), 'utf8');
}

function parsed<T>(source: string): T {
  return JSON.parse(extractNs4ClassicJsonObject(source) || '') as T;
}

/** A finished module up to integration70, on an in-memory Studio host with a compiler that accepts. */
function installHost(): Host {
  const store: Record<string, string> = {};
  const files: Record<string, any> = {};
  const models: Record<string, any> = {};
  const keyModel = (project: number, shortName: string, folder: string, level: number) =>
    `_${project}_${level === 1 ? '1_' : ''}${folder ? `${folder}_` : ''}${shortName}`;
  const entry = (info: Ns5FileInfo) => {
    const key = keyOf(info);
    files[key] = {
      ...info,
      status: 'changed',
      getValueInfo: async () => ({ content: store[key] }),
      getContent: async () => store[key],
      getOrCreateModel: async () => {
        const modelTs = {
          key,
          model: { getValue: () => store[key], setValue: (value: string) => { store[key] = value; } },
          compilerResults: { errors: [] as unknown[], prodDTS: '' },
        };
        models[keyModel(info.project, info.shortName, info.folder, info.level)] = { ts: modelTs };
        return modelTs;
      },
    };
    return files[key];
  };
  const write = (info: Ns5FileInfo, content: string) => {
    entry(info);
    store[keyOf(info)] = content;
  };
  (globalThis as any).mls = {
    actualProject: PROJECT,
    events: { addEventListener() { /* noop */ }, removeEventListener() { /* noop */ }, dispatch() { /* noop */ }, fireFileAction() { /* noop */ } },
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: Ns5FileInfo) => entry(info),
      localStor: { setContent: async (file: Ns5FileInfo, value: { content: string }) => { store[keyOf(file)] = value.content; } },
    },
    l5: { getProjectDependencies: () => [] },
    editor: {
      models,
      getKeyModel: keyModel,
      deleteModels: (project: number, shortName: string, folder: string, _release: boolean, level: number) => {
        delete models[keyModel(project, shortName, folder, level)];
      },
    },
    l2: {
      typescript: {
        compile: async (modelTs: { compilerResults: { prodDTS: string } }) => {
          modelTs.compilerResults.prodDTS = 'export {};';
          return true;
        },
      },
    },
  };

  write({ project: 102035, level: 2, folder: 'solution', shortName: 'types', extension: '.ts' }, 'export type Probe = string;\n');
  write(agentFile('steps/onboarding75', 'prompt', '.md'), readFileSync(path.join(HERE, 'steps/onboarding75/prompt.md'), 'utf8'));
  write(moduleFile(MODULE), fixture('module.defs.ts'));
  write(accessFile(MODULE), fixture('access.defs.ts'));
  write(rulesFile(MODULE), fixture('rules.defs.ts'));
  write(workflowsFile(MODULE), fixture('workflows.defs.ts'));
  write(integrationFile(MODULE), fixture('integration.defs.ts'));
  write(ontologyIndexFile(MODULE), fixture('ontology/index.defs.ts'));
  for (const entityId of ['Tarefa', 'Lista']) write(ontologyEntityFile(MODULE, entityId), fixture(`ontology/${entityId}.defs.ts`));
  for (const journeyId of BUSINESS) write(journeyFile(MODULE, journeyId), fixture(`journeys/${journeyId}.defs.ts`));
  // As journeys20 writes it, so the lines that must not change are the ones a real module has.
  write(journeyIndexFile(MODULE), renderDefsSource(
    journeyIndexFile(MODULE),
    `${MODULE}JourneyIndex`,
    parsed<Ns5JourneyIndexArtifact>(fixture('journeys/index.defs.ts')),
    'Ns5JourneyIndexArtifact',
  ));
  const done: Ns5PipelineStepState = { status: 'approved', updatedAt: '2026-12-22T00:00:00.000Z', compile: { status: 'clean', files: 1 } };
  const steps: Partial<Record<Ns5StepId, Ns5PipelineStepState>> = {
    module10: done, operation15: done, journeys20: done, workflows50: done, ontology30: done,
    judge35: done, rules40: done, access60: done, integration70: done, review72: done, assumptions74: done,
  };
  write(pipelineFile(MODULE), `${JSON.stringify({
    schemaVersion: '2026-09-10-ns5-pipeline-v1',
    flowId: 'agentNewSolution5',
    moduleName: MODULE,
    status: 'inProgress',
    steps,
    sourcePrompt: 'Members run tasks in lists.',
    invocation: { fast: true, module: MODULE, rebuildAll: false },
    updatedAt: '2026-12-22T00:00:00.000Z',
  }, null, 2)}\n`);

  return {
    read: info => store[keyOf(info)] || '',
    exists: info => !!files[keyOf(info)],
    write,
    remove: info => { delete files[keyOf(info)]; delete store[keyOf(info)]; },
    pipeline: () => JSON.parse(store[keyOf(pipelineFile(MODULE))]) as Ns5PipelineState,
  };
}

type Hook = 'before' | 'after';

async function run(stepId: Ns5StepId, hook: Hook, options: { payload?: unknown; args?: Record<string, unknown> } = {}) {
  createAgent();
  const step = {
    type: 'agent', stepId: 40, status: 'waiting_human_input', nextSteps: [], agentName: 'agentNewSolution5',
    interaction: options.payload === undefined ? null : { input: [], payload: [options.payload] },
    prompt: JSON.stringify({ planId: stepId, moduleName: MODULE, ...options.args }),
    planning: { planId: stepId, dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as unknown as mls.msg.AIAgentStep;
  const root = { type: 'agent', stepId: 1, status: 'waiting_human_input', nextSteps: [step] } as unknown as mls.msg.AIAgentStep;
  const context = {
    message: { orderAt: 'msg-1', threadId: 'thread-1', content: '' },
    task: { PK: 'task-1', iaCompressed: { nextSteps: [root], longMemory: { moduleName: MODULE } } },
  } as unknown as mls.msg.ExecutionContext;
  const hooks = NS5_STEP_HOOKS[stepId]!;
  const call = hook === 'before' ? hooks.beforePromptStep! : hooks.afterPromptStep!;
  const intents = await call(AGENT, context, root, step, 1);
  const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  return { intents, status: status?.status, trace: String(status?.traceMsg || '') };
}

/** The module up to the step before `stepId`: the steps from it on have no state. */
function hostBefore(stepId: Ns5StepId): Host {
  const host = installHost();
  const pipeline = host.pipeline();
  const order: Ns5StepId[] = ['rules40', 'integration70', 'review72', 'assumptions74', 'onboarding75'];
  const from = order.indexOf(stepId);
  for (const later of from < 0 ? [stepId] : order.slice(from)) delete pipeline.steps[later];
  host.write(pipelineFile(MODULE), JSON.stringify(pipeline));
  for (const [folder, name] of [['steps/rules40', 'rules'], ['steps/workflows50', 'workflows'], ['steps/integration70', 'integration'], ['steps/review72', 'review'], ['steps/assumptions74', 'assumptions']]) {
    host.write(agentFile(folder, 'prompt', '.md'), readFileSync(path.join(HERE, folder, 'prompt.md'), 'utf8'));
    host.write(agentFile('schemas', `${name}.schema`, '.json'), readFileSync(path.join(HERE, 'schemas', `${name}.schema.json`), 'utf8'));
  }
  return host;
}

const logOf = () => readLog(PROJECT, MODULE, 'l4');
const lines = async () => ((await logOf())?.lines || []).map(line => `${line.item} ${line.type}`);
const artifact = <T,>(host: Host, info: Ns5FileInfo) => JSON.parse(extractNs4ClassicJsonObject(host.read(info)) || '') as T;
const spent = { args: { transportAttempt: 1 }, payload: 'no tool result' };

void test('a run with no failure leaves log.json with empty lists', async () => {
  const host = hostBefore('onboarding75');
  const part = { title: 'Heading', text: 'Text.' };
  await run('onboarding75', 'after', { payload: { about: {
    title: 'About', goal: 'Know the module.', purpose: part, people: part, daily: part,
    outcome: { statement: 'The person knows the module.', evidence: ['Says what it does'] },
  } } });
  const done = await run('finalize80', 'before');
  assert.equal(done.status, 'completed', done.trace);
  assert.match(done.trace, /finalize80 passed; pipeline complete\./);
  assert.equal(host.pipeline().status, 'complete');
  const log = await logOf();
  assert.deepEqual([log?.running, log?.lines], [[], []]);
});

for (const [stepId, item, type] of [
  ['rules40', 'rules', 'error'],
  ['workflows50', 'workflows', 'error'],
  ['integration70', 'integration', 'error'],
  ['judge35', 'judge', 'warning'],
  ['review72', 'review', 'warning'],
  ['assumptions74', 'assumptions', 'error'],
  ['onboarding75', 'onboarding', 'error'],
] as const) {
  void test(`${stepId}: a part that does not come out is a line and the run goes on`, async () => {
    const host = hostBefore(stepId);
    const done = await run(stepId, 'after', spent);
    assert.equal(done.status, 'completed', done.trace);
    assert.ok((await lines()).includes(`${item} ${type}`), `${await lines()} ${done.trace}`);
    if (stepId !== 'judge35') assert.equal(host.pipeline().steps[stepId]?.status, 'approved', done.trace);
  });
}

void test('rules40, workflows50 and integration70 write the empty version when no draft can be read', async () => {
  for (const [stepId, file, empty] of [
    ['rules40', rulesFile, { rules: {} }],
    ['workflows50', workflowsFile, { processes: [] }],
    ['integration70', integrationFile, { inbound: [], outbound: [], plugins: [] }],
  ] as const) {
    const host = hostBefore(stepId);
    await run(stepId, 'after', spent);
    const written = artifact<Record<string, unknown>>(host, file(MODULE));
    for (const [key, value] of Object.entries(empty)) assert.deepEqual(written[key], value, `${stepId}.${key}`);
  }
});

void test('rules40 past the repairs writes what can be read and says the rest, one line for each rule', async () => {
  const host = hostBefore('rules40');
  const done = await run('rules40', 'after', { args: { repairAttempt: 2 }, payload: { rules: [
    { ruleId: 'goodRule', description: 'A task has one list.', entityId: 'Tarefa' },
    { ruleId: 'emptyRule', description: '', entityId: 'Tarefa' },
  ] } });
  assert.equal(done.status, 'completed', done.trace);
  assert.deepEqual(artifact<{ rules: object }>(host, rulesFile(MODULE)).rules, { goodRule: 'A task has one list.' });
  assert.deepEqual(await lines(), ['rules:emptyRule error']);
  const [line] = (await logOf())!.lines;
  assert.equal(line.what, 'Escrito com problema: emptyRule.');
});

for (const stepId of ['rules40', 'workflows50', 'integration70', 'review72', 'assumptions74', 'onboarding75'] as const) {
  void test(`${stepId}: a run that stops halfway stays open; another agent records it and running again removes it`, async () => {
    hostBefore(stepId);
    await run(stepId, 'before');
    assert.deepEqual((await logOf())?.running.map(item => item.taskId), ['task-1']);
    await openLog({ project: PROJECT, moduleName: MODULE, layer: 'l4', agent: 'other', command: 'x', taskId: 'task-2', clear: [] });
    const own = async () => (await logOf())!.lines.map(line => line.id);
    assert.ok((await own()).includes('agentNewSolution5:run'));
    await run(stepId, 'before');
    assert.equal((await own()).includes('agentNewSolution5:run'), false);
  });
}

for (const [stepId, item, missing] of [
  ['rules40', 'rules', ontologyIndexFile(MODULE)],
  ['workflows50', 'workflows', journeyIndexFile(MODULE)],
  ['integration70', 'integration', ontologyIndexFile(MODULE)],
  ['review72', 'review', rulesFile(MODULE)],
  ['onboarding75', 'onboarding', rulesFile(MODULE)],
  ['finalize80', 'finalize', moduleFile(MODULE)],
] as const) {
  void test(`${stepId}: with no L4 to read it stops, and the line is written first`, async () => {
    const host = hostBefore(stepId);
    host.remove({ ...missing, project: PROJECT });
    const done = await run(stepId, 'before');
    assert.equal(done.status, 'failed', done.trace);
    const log = await logOf();
    assert.deepEqual(log?.running, []);
    const line = log?.lines.find(entry => entry.item === item);
    assert.equal(line?.type, 'error', done.trace);
    assert.equal(line?.todo, 'again');
    assert.equal(line?.command, undefined);
  });
}

void test('judge35 and assumptions74 with no L4 to read go on with a line', async () => {
  for (const [stepId, item] of [['judge35', 'judge warning'], ['assumptions74', 'assumptions error']] as const) {
    const host = hostBefore(stepId);
    host.remove(rulesFile(MODULE));
    host.remove(ontologyIndexFile(MODULE));
    const done = await run(stepId, 'before');
    assert.equal(done.status, 'completed', done.trace);
    assert.ok((await lines()).includes(item), `${await lines()}`);
  }
});

void test('finalize80 closes the module with one line for each file and each check that fails', async () => {
  const host = hostBefore('finalize80');
  const pipeline = host.pipeline();
  const done = pipeline.steps.module10!;
  pipeline.steps.onboarding75 = done;
  pipeline.steps.rules40 = {
    ...done, artifactPaths: ['l4/tarefas/rules.defs.ts'], compile: { status: 'unavailable', files: 1, reason: 'no compiler' },
  };
  host.write(pipelineFile(MODULE), JSON.stringify(pipeline));
  const access = artifact<{ grants: unknown[] }>(host, accessFile(MODULE));
  access.grants = [];
  host.write(accessFile(MODULE), renderDefsSource(accessFile(MODULE), `${MODULE}Access`, access, 'Ns5AccessArtifact'));

  const result = await run('finalize80', 'before');
  assert.equal(result.status, 'completed', result.trace);
  assert.equal(host.pipeline().status, 'complete');
  const log = (await logOf())!;
  assert.deepEqual(log.running, []);
  assert.ok(log.lines.every(line => line.type === 'error'));
  assert.ok(log.lines.some(line => line.item === 'file:l4/tarefas/rules.defs.ts'));
  assert.ok(log.lines.some(line => line.item.startsWith('check:')), `${await lines()}`);
  assert.match(result.trace, new RegExp(`concluída com ${log.lines.length} pendências`));
});
