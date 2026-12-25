/// <mls fileReference="_102035_/l2/agentNewSolution5/ns5Log.test.ts" enhancement="_blank"/>

// l4_p4_463 s3, leaf steps and finalize80: a part that does not come out, a run that stops halfway and a
// missing L4, on the tarefas module; a run with no failure leaves the log empty.

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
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

// l4_p4_463 s3, recorte (b): module, research, journeys, ontology and access.

const FOUNDATION_FILES = [
  ['steps/operation15', 'prompt', '.md'], ['schemas', 'operation.schema', '.json'],
  ['steps/journeys20', 'prompt', '.md'], ['schemas', 'journey.schema', '.json'],
  ['steps/ontology30', 'prompt', '.md'], ['schemas', 'ontology-plan-v3.schema', '.json'],
  ['steps/access60', 'prompt', '.md'], ['schemas', 'access.schema', '.json'],
  ['skills', 'mdm', '.md'], ['skills', 'baseRecord', '.md'], ['skills', 'ontologyTable', '.md'],
] as const;

function foundationHost(stepId: Ns5StepId): Host {
  const host = hostBefore(stepId);
  for (const [folder, name, extension] of FOUNDATION_FILES) {
    const file = path.join(HERE, folder, `${name}${extension}`);
    if (existsSync(file)) host.write(agentFile(folder, name, extension), readFileSync(file, 'utf8'));
  }
  return host;
}

for (const stepId of ['operation15', 'journeys20', 'ontology30', 'access60'] as const) {
  void test(`${stepId}: a run that stops halfway stays open; another agent records it and running again removes it`, async () => {
    foundationHost(stepId);
    const first = await run(stepId, 'before');
    assert.deepEqual((await logOf())?.running.map(item => item.taskId), ['task-1'], first.trace);
    await openLog({ project: PROJECT, moduleName: MODULE, layer: 'l4', agent: 'other', command: 'x', taskId: 'task-2', clear: [] });
    const ids = async () => (await logOf())!.lines.map(line => line.id);
    assert.ok((await ids()).includes('agentNewSolution5:run'));
    await run(stepId, 'before');
    assert.equal((await ids()).includes('agentNewSolution5:run'), false);
  });
}

for (const [stepId, item, missing] of [
  ['operation15', 'operation', pipelineFile(MODULE)],
  ['journeys20', 'journeys', moduleFile(MODULE)],
  ['ontology30', 'ontology', journeyIndexFile(MODULE)],
  ['access60', 'access', ontologyIndexFile(MODULE)],
] as const) {
  void test(`${stepId}: with no L4 to read it stops, and the line is written first`, async () => {
    const host = foundationHost(stepId);
    host.remove({ ...missing, project: PROJECT });
    const done = await run(stepId, 'before');
    assert.equal(done.status, 'failed', done.trace);
    const line = (await logOf())?.lines.find(entry => entry.item === item);
    assert.equal(line?.type, 'error', done.trace);
    assert.equal(line?.todo, 'again');
  });
}

void test('operation15: no answer is a warning and the run goes on; a good answer leaves no line', async () => {
  foundationHost('operation15');
  const skipped = await run('operation15', 'after', spent);
  assert.equal(skipped.status, 'completed', skipped.trace);
  assert.deepEqual(await lines(), ['operation warning']);
  const good = await run('operation15', 'after', { payload: { part1: 'How it works.', part2: '', sources: [] } });
  assert.equal(good.status, 'completed', good.trace);
  assert.deepEqual(await lines(), []);
});

const journeyDrafts = () => BUSINESS.map(journeyId => ({
  journeyId, business: parsed<{ business: { title: string } }>(fixture(`journeys/${journeyId}.defs.ts`)).business,
}));

void test('journeys20: a clean answer leaves no line; past the repairs the journeys are written and the refused one is a line', async () => {
  const host = foundationHost('journeys20');
  const pipeline = host.pipeline();
  const actors = [...new Set(journeyDrafts().map(journey => (journey.business as unknown as { actorRef: string }).actorRef))]
    .map(actorId => ({ actorId, kind: 'internal', origin: 'named', title: actorId, description: actorId }));
  host.write(pipelineFile(MODULE), JSON.stringify({ ...pipeline, steps: { ...pipeline.steps, module10: { ...pipeline.steps.module10, actors } } }));
  const clean = await run('journeys20', 'after', { payload: { journeys: journeyDrafts() } });
  assert.equal(clean.status, 'completed', clean.trace);
  assert.deepEqual(await lines(), [], (await logOf())?.lines[0]?.why);
  const journeys = journeyDrafts();
  journeys[0].business.title = '';
  const done = await run('journeys20', 'after', { args: { repairAttempt: 2 }, payload: { journeys } });
  assert.equal(done.status, 'completed', done.trace);
  assert.equal(host.pipeline().steps.journeys20?.status, 'approved');
  assert.deepEqual(await lines(), [`journeys:${BUSINESS[0]} error`]);
});

void test('journeys20: no answer and no draft stops with the line', async () => {
  foundationHost('journeys20');
  const done = await run('journeys20', 'after', spent);
  assert.equal(done.status, 'failed', done.trace);
  assert.deepEqual(await lines(), ['journeys error']);
});

/** A host with nothing of the module: what module10 finds. */
function newModuleHost(): Host {
  const host = foundationHost('module10');
  for (const file of [moduleFile, accessFile, rulesFile, workflowsFile, integrationFile, ontologyIndexFile, journeyIndexFile, pipelineFile]) host.remove(file(MODULE));
  for (const entityId of ['Tarefa', 'Lista']) host.remove(ontologyEntityFile(MODULE, entityId));
  for (const journeyId of BUSINESS) host.remove(journeyFile(MODULE, journeyId));
  return host;
}

const modulePayload = (title: string) => ({
  ...JSON.parse(readFileSync(path.join(HERE, '../solution/fixtures/module10/controleEstoque-draft.json'), 'utf8')) as Record<string, unknown>,
  moduleName: MODULE, title,
});

void test('module10: past the repairs the module is written with a line; a module that exists is a refusal', async () => {
  const host = newModuleHost();
  const done = await run('module10', 'after', { args: { repairAttempt: 2 }, payload: modulePayload('x'.repeat(61)) });
  assert.equal(done.status, 'completed', done.trace);
  assert.ok(host.exists(moduleFile(MODULE)));
  assert.equal(host.pipeline().steps.module10?.status, 'approved');
  assert.ok((await lines()).includes('module error'), `${await lines()}`);
  const before = host.read(moduleFile(MODULE));
  const again = await run('module10', 'after', { payload: modulePayload('Other') });
  assert.equal(again.status, 'completed', again.trace);
  assert.match(again.trace, /module10 refused: Module "tarefas" already exists/);
  assert.equal(host.read(moduleFile(MODULE)), before);
});

void test('module10: no answer stops and leaves no folder in l4/', async () => {
  newModuleHost();
  const done = await run('module10', 'after', spent);
  assert.equal(done.status, 'failed', done.trace);
  assert.equal(await logOf(), null);
});

/** With the actors the grants of the fixture name. */
function accessHost(): Host {
  const host = foundationHost('access60');
  const pipeline = host.pipeline();
  const actors = [...new Set(parsed<{ grants: { actorRef: string }[] }>(fixture('access.defs.ts')).grants.map(grant => grant.actorRef))]
    .map(actorId => ({ actorId, kind: 'internal', origin: 'named', title: actorId, description: actorId }));
  host.write(pipelineFile(MODULE), JSON.stringify({ ...pipeline, steps: { ...pipeline.steps, module10: { ...pipeline.steps.module10, actors } } }));
  return host;
}

void test('access60: clean grants leave no line, before and after the statistics judge', async () => {
  const host = accessHost();
  const { grants } = parsed<{ grants: unknown[] }>(fixture('access.defs.ts'));
  const asked = await run('access60', 'after', { payload: { grants } });
  assert.match(asked.trace, /access60 scheduled the statistics judge/, `${await lines()}`);
  assert.deepEqual(await lines(), []);
  const done = await run('access60', 'after', { args: { statAttempt: 1 }, payload: { items: [] } });
  assert.equal(done.status, 'completed', done.trace);
  assert.deepEqual(await lines(), []);
  assert.equal(host.pipeline().steps.access60?.status, 'approved');
});

void test('access60: with a pending grant the judge does not run, and a warning says so', async () => {
  accessHost();
  const { grants } = parsed<{ grants: unknown[] }>(fixture('access.defs.ts'));
  const done = await run('access60', 'after', { args: { repairAttempt: 2 }, payload: { grants: grants.slice(1) } });
  assert.equal(done.status, 'completed', done.trace);
  assert.doesNotMatch(done.trace, /statistics judge/);
  assert.ok((await lines()).includes('access:statistics warning'), `${await lines()}`);
});

void test('module10: a run that stops after writing stays open; another agent records it and the next step removes it', async () => {
  newModuleHost();
  const done = await run('module10', 'after', { payload: modulePayload('Tasks') });
  assert.equal(done.status, 'completed', done.trace);
  assert.deepEqual(await lines(), []);
  assert.deepEqual((await logOf())?.running.map(item => item.taskId), ['task-1']);
  await openLog({ project: PROJECT, moduleName: MODULE, layer: 'l4', agent: 'other', command: 'x', taskId: 'task-2', clear: [] });
  assert.ok((await logOf())!.lines.some(line => line.id === 'agentNewSolution5:run'), `${await lines()}`);
  await run('operation15', 'before');
  // The one of the other agent, left open here, becomes its own line; the one of the NS5 leaves.
  assert.equal((await logOf())!.lines.some(line => line.id === 'agentNewSolution5:run'), false);
});


void test('access60: past the repairs a refused grant is not written, and the module goes on', async () => {
  const host = accessHost();
  const { grants } = parsed<{ grants: { grantId: string; actorRef: string }[] }>(fixture('access.defs.ts'));
  const bad = { ...grants[0], grantId: 'ghostGrant', actorRef: 'ghost' };
  const done = await run('access60', 'after', { args: { repairAttempt: 2 }, payload: { grants: [...grants, bad] } });
  assert.equal(done.status, 'completed', done.trace);
  const written = artifact<{ grants: { grantId: string }[] }>(host, accessFile(MODULE));
  assert.deepEqual(written.grants.map(grant => grant.grantId), grants.map(grant => grant.grantId));
  assert.ok((await lines()).includes('access:ghostGrant error'), `${await lines()}`);
  assert.match((await logOf())!.lines.find(line => line.item === 'access:ghostGrant')!.why, /grant removed: NS5_ACCESS_GRANT_ACTOR/);
});

void test('access60: with no valid grant left it stops, and nothing is written', async () => {
  const host = accessHost();
  host.remove({ ...accessFile(MODULE), project: PROJECT });
  const { grants } = parsed<{ grants: { actorRef: string }[] }>(fixture('access.defs.ts'));
  const done = await run('access60', 'after', {
    args: { repairAttempt: 2 }, payload: { grants: grants.map(grant => ({ ...grant, actorRef: 'ghost' })) },
  });
  assert.equal(done.status, 'failed', done.trace);
  assert.match(done.trace, /No valid grant is left/);
  assert.equal(host.exists(accessFile(MODULE)), false);
});
