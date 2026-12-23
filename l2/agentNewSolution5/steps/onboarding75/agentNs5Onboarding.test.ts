/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/onboarding75/agentNs5Onboarding.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { createAgent } from '/_102035_/l2/agentNewSolution5/agentNewSolution5.js';
import { NS5_STEP_HOOKS } from '/_102035_/l2/agentNewSolution5/helpers/ns5Dispatch.js';
import { ns5CompileBlockers } from '/_102035_/l2/agentNewSolution5/helpers/ns5Compile.js';
import { beforeNs5FinalizePromptStep } from '/_102035_/l2/agentNewSolution5/steps/finalize80/agentNs5Finalize.js';
import {
  afterNs5OnboardingPromptStep,
  beforeNs5OnboardingPromptStep,
} from '/_102035_/l2/agentNewSolution5/steps/onboarding75/agentNs5Onboarding.js';
import {
  accessFile,
  agentFile,
  draftFile,
  finalizeReportFile,
  integrationFile,
  journeyFile,
  journeyIndexFile,
  moduleFile,
  ontologyEntityFile,
  ontologyIndexFile,
  pipelineFile,
  renderDefsSource,
  rulesFile,
  workflowsFile,
  type Ns5FileInfo,
} from '/_102035_/l2/solution/fs.js';
import { extractNs4ClassicJsonObject } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';
import {
  NS5_FINALIZE_ONBOARDING_SKIPPED,
  type Ns5FinalizeReport,
} from '/_102035_/l2/solution/gates/finalize80/contracts.js';
import type {
  Ns5AccessArtifact,
  Ns5JourneyArtifact,
  Ns5JourneyIndexArtifact,
  Ns5PipelineState,
  Ns5PipelineStepState,
  Ns5StepId,
} from '/_102035_/l2/solution/types.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.join(HERE, '../../../solution/fixtures/finalize80/tarefas');
const PROJECT = 102047;
const MODULE = 'tarefas';
const AGENT = { agentName: 'agentNewSolution5' } as IAgentMeta;
const BUSINESS = ['criarTarefa', 'executarTarefa', 'revisarTarefa', 'manterTarefa', 'gerenciarTarefas', 'manterListas'];
const ABOUT = 'aboutModule';
const PEOPLE = 'gettingStartedPeople';
const RECORD = 'gettingStartedLista';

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
  write(agentFile('steps/onboarding75', 'prompt', '.md'), readFileSync(path.join(HERE, 'prompt.md'), 'utf8'));
  write(moduleFile(MODULE), fixture('module.defs.ts'));
  write(accessFile(MODULE), fixture('access.defs.ts'));
  write(rulesFile(MODULE), fixture('rules.defs.ts'));
  write(workflowsFile(MODULE), fixture('workflows.defs.ts'));
  write(integrationFile(MODULE), fixture('integration.defs.ts'));
  write(ontologyIndexFile(MODULE), fixture('ontology/index.defs.ts'));
  for (const entityId of ['Tarefa', 'Lista']) write(ontologyEntityFile(MODULE, entityId), fixture(`ontology/${entityId}.defs.ts`));
  // The fixture declares no capability; a list that is registered has `create`.
  write(ontologyEntityFile(MODULE, 'Lista'), fixture('ontology/Lista.defs.ts').replace('"capabilities": {}', '"capabilities": { "create": "Creates a list." }'));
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

function taskOf(planId: 'onboarding75' | 'finalize80', extra: Record<string, unknown> = {}, payload?: unknown) {
  const step = {
    type: 'agent',
    stepId: 75,
    interaction: payload === undefined ? null : { input: [], payload: [payload] },
    stepTitle: planId,
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentNewSolution5',
    prompt: JSON.stringify({ planId, moduleName: MODULE, ...extra }),
    rags: [],
    planning: { planId, dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as unknown as mls.msg.AIAgentStep;
  const root = { type: 'agent', stepId: 1, status: 'waiting_human_input', nextSteps: [step] } as unknown as mls.msg.AIAgentStep;
  const context = {
    message: { orderAt: 'msg-1', threadId: 'thread-1', content: '' },
    task: { PK: 'task-1', iaCompressed: { nextSteps: [root], longMemory: { moduleName: MODULE } } },
  } as unknown as mls.msg.ExecutionContext;
  return { context, root, step };
}

function before(extra: Record<string, unknown> = {}) {
  const { context, root, step } = taskOf('onboarding75', extra);
  return beforeNs5OnboardingPromptStep(AGENT, context, root, step, 1);
}

function after(payload: unknown, extra: Record<string, unknown> = {}) {
  const { context, root, step } = taskOf('onboarding75', extra, payload);
  return afterNs5OnboardingPromptStep(AGENT, context, root, step, 1);
}

function finalize() {
  const { context, root, step } = taskOf('finalize80');
  return beforeNs5FinalizePromptStep(AGENT, context, root, step, 1);
}

function statusOf(intents: mls.msg.AgentIntent[]): mls.msg.AgentIntentUpdateStatus {
  const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.ok(status);
  return status;
}

function addedSteps(intents: mls.msg.AgentIntent[]): mls.msg.AIPayload[] {
  return intents.filter((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step').map(intent => intent.step);
}

function retryArgs(intents: mls.msg.AgentIntent[]): { repairAttempt?: number; transportAttempt?: number; gateFeedback?: string } {
  const [added] = addedSteps(intents);
  return JSON.parse(String((added as mls.msg.AIAgentStep).prompt));
}

const LEFT_OUT = [{ entityId: 'Tarefa', why: 'The daily work creates it.' }];

function answer(record: Record<string, unknown> = {}, leftOut: unknown[] = LEFT_OUT): Record<string, unknown> {
  const part = { title: 'Heading', text: 'Text.' };
  return {
    about: {
      title: 'About', goal: 'Know the module.', purpose: part, people: part, daily: part,
      outcome: { statement: 'The person knows the module.', evidence: ['Says what it does'] },
    },
    gettingStarted: {
      title: 'To get started',
      people: {
        goal: 'Know who gets in.', statement: 'The person knows who gives access.', evidence: 'Says who gives access',
        explainTitle: 'People', explainText: 'The administrator puts the person in a team.',
      },
      records: [{
        entityId: 'Lista',
        goal: 'Register a list.', statement: 'The list exists.', evidence: 'The list is shown.',
        explainTitle: 'Lists', explainText: 'Tasks live in lists.',
        configuredBy: 'gestor', createTitle: 'New list', createText: 'Fill the name.',
        ...record,
      }],
      leftOut,
    },
  };
}

const businessSources = (host: Host) => BUSINESS.map(id => host.read(journeyFile(MODULE, id)));

void test('onboarding75 is hooked and sends the finished module to the tool submitNs5Onboarding', async () => {
  createAgent();
  assert.equal(NS5_STEP_HOOKS.onboarding75?.beforePromptStep, beforeNs5OnboardingPromptStep);
  installHost();
  const [ready] = await before() as [mls.msg.AgentIntentPromptReady];
  assert.equal(ready.type, 'prompt_ready');
  assert.match(String(ready.systemPrompt), /<!-- modelType: reasoning -->/);
  assert.equal(ready.tools?.[0].function.name, 'submitNs5Onboarding');
  assert.match(String(ready.systemPrompt), /\*\*Which records are initial\.\*\* For each record listed in `## Records of the module`/);
  assert.match(String(ready.humanPrompt), /## Records of the module\n- Tarefa \(Tarefa\):[^\n]*\n {2}- already registered by a journey: [^\n]+ \([a-z]+\)\n/);
  assert.match(String(ready.humanPrompt), /\n- Lista \(Lista\):[^\n]*\n {2}- registered in onboarding\n {2}- needed by: Tarefa\n/);
  assert.match(String(ready.humanPrompt), /- candidates: membro, gestor/);
  assert.equal(String(ready.humanPrompt).includes('## Not in this module'), false);
  assert.match(String(ready.humanPrompt), /## People who use the module\nAccess is given outside this module,/);
  assert.match(String(ready.systemPrompt), /- `people`: who gives each profile/);
});

void test('onboarding75 reads the request of the module when the pipeline still holds an older one', async () => {
  installHost();
  const [ready] = await before() as [mls.msg.AgentIntentPromptReady];
  assert.match(String(ready.humanPrompt), /## Request\nMembros criam e executam tarefas em listas\./);
  assert.equal(String(ready.humanPrompt).includes('Members run tasks in lists.'), false);
});

void test('onboarding75 adds its journeys and leaves the business ones and their index lines as they were', async () => {
  const host = installHost();
  const sourcesBefore = businessSources(host);
  const indexBefore = host.read(journeyIndexFile(MODULE));

  const intents = await after(answer());
  assert.equal(statusOf(intents).status, 'completed');
  assert.match(String(statusOf(intents).traceMsg), /onboarding75 approved/);
  assert.equal(addedSteps(intents)[0].planning?.planId, 'onboarding75-done');

  assert.deepEqual(businessSources(host), sourcesBefore);
  const indexAfter = host.read(journeyIndexFile(MODULE));
  const cut = indexBefore.indexOf('\n  ],\n  "systemDecisions"');
  assert.ok(cut > 0);
  assert.ok(indexAfter.startsWith(`${indexBefore.slice(0, cut)},\n`), 'the business lines stay first and unchanged');
  assert.ok(indexAfter.endsWith(indexBefore.slice(cut)), 'what follows the list is unchanged');
  const index = parsed<Ns5JourneyIndexArtifact>(indexAfter);
  assert.deepEqual(index.journeys.map(row => row.journeyId), [...BUSINESS, ABOUT, PEOPLE, RECORD]);

  const record = parsed<Ns5JourneyArtifact>(host.read(journeyFile(MODULE, RECORD)));
  assert.equal(record.business.actorRef, 'gestor');
  assert.equal(record.business.title, 'To get started: Lista');
  assert.deepEqual(record.business.steps.map(step => `${step.kind}:${step.entity}`), ['explain:Lista', 'act:Lista']);

  const state = host.pipeline().steps.onboarding75;
  assert.equal(state?.status, 'approved');
  assert.equal(state?.compile?.status, 'clean');
  assert.equal(state?.compile?.files, 4);
  assert.equal(state?.skipReason, undefined);
  assert.match(host.read(draftFile(MODULE, 'onboarding75')), /"response"/);

  await finalize();
  assert.equal(host.pipeline().status, 'complete', host.pipeline().steps.finalize80?.error);
  const report = JSON.parse(host.read(finalizeReportFile(MODULE))) as Ns5FinalizeReport;
  assert.equal(report.warnings.some(issue => issue.code === NS5_FINALIZE_ONBOARDING_SKIPPED), false);
});

void test('onboarding75 with a failed model call retries once, then the module ends complete with a warning', async () => {
  const host = installHost();
  const sourcesBefore = businessSources(host);
  const indexBefore = host.read(journeyIndexFile(MODULE));

  const retry = await after('no tool result');
  assert.equal(retryArgs(retry).transportAttempt, 1);
  assert.equal(host.pipeline().steps.onboarding75, undefined);

  const skipped = await after('no tool result', { transportAttempt: 1 });
  assert.equal(statusOf(skipped).status, 'completed');
  assert.match(String(statusOf(skipped).traceMsg), /onboarding75 skipped: onboarding75 returned no usable onboarding artifact\./);
  assert.equal(addedSteps(skipped)[0].planning?.planId, 'onboarding75-done');
  const state = host.pipeline().steps.onboarding75;
  assert.equal(state?.status, 'approved');
  assert.match(String(state?.skipReason), /no usable onboarding artifact/);
  assert.equal(state?.compile, undefined);
  assert.deepEqual(ns5CompileBlockers(host.pipeline()), []);
  assert.equal(host.exists(journeyFile(MODULE, ABOUT)), false);
  assert.equal(host.read(journeyIndexFile(MODULE)), indexBefore);
  assert.deepEqual(businessSources(host), sourcesBefore);

  await finalize();
  assert.equal(host.pipeline().status, 'complete', host.pipeline().steps.finalize80?.error);
  const report = JSON.parse(host.read(finalizeReportFile(MODULE))) as Ns5FinalizeReport;
  assert.equal(report.finalStatus, 'passed');
  const warning = report.warnings.find(issue => issue.code === NS5_FINALIZE_ONBOARDING_SKIPPED);
  assert.equal(warning?.path, 'steps.onboarding75');
  assert.match(String(warning?.message), /no usable onboarding artifact/);
});

void test('onboarding75 repairs a rejected answer once and then skips without writing a journey', async () => {
  const host = installHost();
  const first = await after(answer({ evidence: ' ' }));
  const args = retryArgs(first);
  assert.equal(args.repairAttempt, 1);
  assert.match(String(args.gateFeedback), /NS5_JOURNEY_EVIDENCE journeys\.gettingStartedLista\.business\.outcome\.evidence/);
  assert.equal(host.pipeline().steps.onboarding75?.status, 'running');
  const [ready] = await before({ repairAttempt: 1, gateFeedback: args.gateFeedback }) as [mls.msg.AgentIntentPromptReady];
  assert.match(String(ready.humanPrompt), /## Deterministic repair required\nNS5_JOURNEY_EVIDENCE/);

  const second = await after(answer({ explainText: 3 }), { repairAttempt: 1 });
  assert.match(String(statusOf(second).traceMsg), /onboarding75 skipped: answer\.gettingStarted\.records\[0\]\.explainText must be a string/);
  assert.equal(host.pipeline().steps.onboarding75?.status, 'approved');
  assert.equal(host.exists(journeyFile(MODULE, ABOUT)), false);
});

void test('onboarding75 runs the access check over the business journeys and the new ones', async () => {
  const host = installHost();
  const access = parsed<Ns5AccessArtifact>(host.read(accessFile(MODULE)));
  access.grants[1].entityRefs = ['Lista'];
  host.write(accessFile(MODULE), renderDefsSource(accessFile(MODULE), `${MODULE}Access`, access, 'Ns5AccessArtifact'));
  const intents = await after(answer());
  assert.match(String(retryArgs(intents).gateFeedback), /ENTITY_WITHOUT_GRANT access\.grants: Actor gestor works on Tarefa/);
  assert.equal(host.exists(journeyFile(MODULE, ABOUT)), false);
});

void test('onboarding75 does not call the model when the module already has onboarding journeys', async () => {
  const host = installHost();
  await after(answer());
  const indexBefore = host.read(journeyIndexFile(MODULE));
  const pipeline = host.pipeline();
  delete pipeline.steps.onboarding75;
  host.write(pipelineFile(MODULE), JSON.stringify(pipeline));

  const intents = await before();
  assert.equal(intents.some(intent => intent.type === 'prompt_ready'), false);
  assert.match(String(statusOf(intents).traceMsg), /onboarding75 skipped: the module already has the onboarding journeys aboutModule, gettingStartedPeople, gettingStartedLista/);
  assert.match(String(host.pipeline().steps.onboarding75?.skipReason), /already has/);
  assert.equal(host.read(journeyIndexFile(MODULE)), indexBefore);
});

void test('onboarding75 sends a forgotten record back to the model with the reason', async () => {
  const host = installHost();
  const intents = await after(answer({}, []));
  const args = retryArgs(intents);
  assert.equal(args.repairAttempt, 1);
  assert.equal(args.gateFeedback, 'gettingStarted: Tarefa is in neither records nor leftOut. Each record of the module goes in exactly one of them.');
  assert.equal(host.exists(journeyFile(MODULE, ABOUT)), false);
  const [ready] = await before({ repairAttempt: 1, gateFeedback: args.gateFeedback }) as [mls.msg.AgentIntentPromptReady];
  assert.match(String(ready.humanPrompt), /## Deterministic repair required\ngettingStarted: Tarefa is in neither records nor leftOut/);
});

void test('onboarding75 keeps the records left out in the draft and names them in the trace', async () => {
  const host = installHost();
  const payload = answer();
  const started = payload.gettingStarted as { records: unknown[]; leftOut: unknown[] };
  started.records = [];
  started.leftOut = [...LEFT_OUT, { entityId: 'Lista', why: 'The work starts without it.' }];
  const intents = await after(payload);
  assert.match(String(statusOf(intents).traceMsg), /onboarding75 approved: .*; not initial records: Tarefa, Lista$/);
  const draft = JSON.parse(host.read(draftFile(MODULE, 'onboarding75'))) as { leftOut: unknown };
  assert.deepEqual(draft.leftOut, started.leftOut);
  assert.equal(host.exists(journeyFile(MODULE, ABOUT)), true);
  assert.equal(host.exists(journeyFile(MODULE, RECORD)), false);
});

void test('onboarding75 fails, and does not skip, when a module file cannot be read', async () => {
  const host = installHost();
  host.remove(rulesFile(MODULE));
  const intents = await before();
  assert.equal(statusOf(intents).status, 'failed');
  assert.match(String(statusOf(intents).traceMsg), /onboarding75 cannot read l4\/tarefas\/rules\.defs\.ts/);
  assert.equal(host.pipeline().steps.onboarding75?.status, 'failed');
});
