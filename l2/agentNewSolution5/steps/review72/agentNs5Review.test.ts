/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/review72/agentNs5Review.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { NS5_STEP_HOOKS } from '/_102035_/l2/agentNewSolution5/helpers/ns5Dispatch.js';
import { beforeNs5FinalizePromptStep } from '/_102035_/l2/agentNewSolution5/steps/finalize80/agentNs5Finalize.js';
import '/_102035_/l2/agentNewSolution5/steps/access60/agentNs5Access.js';
import '/_102035_/l2/agentNewSolution5/steps/journeys20/agentNs5Journeys.js';
import '/_102035_/l2/agentNewSolution5/steps/rules40/agentNs5Rules.js';
import {
  readNs5ReviewLeftovers,
  readNs5ReviewOracleFindings,
  readNs5ReviewRepairState,
  runNs5ReviewOwnerHook,
} from '/_102035_/l2/agentNewSolution5/steps/review72/repair.js';
import {
  afterNs5ReviewPromptStep,
  beforeNs5ReviewPromptStep,
  readNs5ReviewSources,
} from '/_102035_/l2/agentNewSolution5/steps/review72/agentNs5Review.js';
import {
  afterNs5AssumptionsPromptStep,
  beforeNs5AssumptionsPromptStep,
} from '/_102035_/l2/agentNewSolution5/steps/assumptions74/agentNs5Assumptions.js';
import type { Ns5AssumptionsDraft } from '/_102035_/l2/agentNewSolution5/steps/assumptions74/contracts.js';
import { NS5_STEP_DEPENDS_ON, buildNs5ResumeSteps, resumeNs5Pipeline } from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import {
  planNs5ReviewTasks,
  type Ns5ReviewDraft,
} from '/_102035_/l2/agentNewSolution5/steps/review72/contracts.js';
import { planNs5JudgeRepairSteps } from '/_102035_/l2/agentNewSolution5/steps/judge35/contracts.js';
import {
  buildNs5ReviewInput,
  checkNs5Assumptions,
  checkNs5Review,
  isNs5ReviewSent,
  ns5ReviewRefIssue,
  type Ns5ReviewSources,
} from '/_102035_/l2/solution/reviewReading.js';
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
  registryFile,
  renderDefsSource,
  rulesFile,
  workflowsFile,
  type Ns5FileInfo,
} from '/_102035_/l2/solution/fs.js';
import { extractNs4ClassicJsonObject } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';
import {
  NS5_FINALIZE_REVIEW_FINDING,
  type Ns5FinalizeReport,
} from '/_102035_/l2/solution/gates/finalize80/contracts.js';
import type {
  Ns5AccessArtifact,
  Ns5IntegrationArtifact,
  Ns5JourneyArtifact,
  Ns5JourneyIndexArtifact,
  Ns5JourneyStep,
  Ns5ModuleArtifact,
  Ns5PipelineState,
  Ns5PipelineStepState,
  Ns5StepId,
} from '/_102035_/l2/solution/types.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.join(HERE, '../../../solution/fixtures/finalize80/tarefas');
const PROJECT = 102047;
const MODULE = 'tarefas';
const AGENT = { agentName: 'agentNewSolution5' } as IAgentMeta;
const JOURNEYS = ['criarTarefa', 'executarTarefa', 'revisarTarefa', 'manterTarefa', 'gerenciarTarefas', 'manterListas'];
const REFUSED_BY_COMPILER = 'REFUSED_BY_COMPILER';
const DETAILS = { openByList: { title: 'Open by list', description: 'Count of open records.' } };

interface Host {
  read(info: Ns5FileInfo): string;
  write(info: Ns5FileInfo, content: string): void;
  remove(info: Ns5FileInfo): void;
  alive(info: Ns5FileInfo): boolean;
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
  const marked = (modelTs: { key: string }) => store[modelTs.key]?.includes(REFUSED_BY_COMPILER);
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
        compile: async (modelTs: { key: string; compilerResults: { prodDTS: string; errors: unknown[] } }) => {
          modelTs.compilerResults.prodDTS = 'export {};';
          modelTs.compilerResults.errors = marked(modelTs) ? [{ messageText: 'refused value' }] : [];
          return true;
        },
      },
    },
  };

  write({ project: 102035, level: 2, folder: 'solution', shortName: 'types', extension: '.ts' }, 'export type Probe = string;\n');
  write(agentFile('steps/review72', 'prompt', '.md'), readFileSync(path.join(HERE, 'prompt.md'), 'utf8'));
  write(agentFile('schemas', 'review.schema', '.json'), readFileSync(path.join(HERE, '../../schemas/review.schema.json'), 'utf8'));
  write(agentFile('steps/assumptions74', 'prompt', '.md'), readFileSync(path.join(HERE, '../assumptions74/prompt.md'), 'utf8'));
  write(agentFile('schemas', 'assumptions.schema', '.json'), readFileSync(path.join(HERE, '../../schemas/assumptions.schema.json'), 'utf8'));
  const moduleArtifact: Ns5ModuleArtifact = { ...parsed<Ns5ModuleArtifact>(fixture('module.defs.ts')), details: DETAILS };
  write(moduleFile(MODULE), renderDefsSource(moduleFile(MODULE), `${MODULE}Module`, moduleArtifact, 'Ns5ModuleArtifact'));
  write(accessFile(MODULE), fixture('access.defs.ts'));
  write(rulesFile(MODULE), fixture('rules.defs.ts'));
  write(workflowsFile(MODULE), fixture('workflows.defs.ts'));
  write(integrationFile(MODULE), fixture('integration.defs.ts'));
  write(ontologyIndexFile(MODULE), fixture('ontology/index.defs.ts'));
  for (const entityId of ['Tarefa', 'Lista']) write(ontologyEntityFile(MODULE, entityId), fixture(`ontology/${entityId}.defs.ts`));
  for (const journeyId of JOURNEYS) write(journeyFile(MODULE, journeyId), fixture(`journeys/${journeyId}.defs.ts`));
  write(journeyIndexFile(MODULE), fixture('journeys/index.defs.ts'));
  write(draftFile(MODULE, 'operation15'), JSON.stringify({ part1: 'Members pick a list first (assumption).', part2: 'Not this.' }));
  const done: Ns5PipelineStepState = { status: 'approved', updatedAt: '2026-12-22T00:00:00.000Z', compile: { status: 'clean', files: 1 } };
  const steps: Partial<Record<Ns5StepId, Ns5PipelineStepState>> = {
    module10: { ...done, actors: parsed<Ns5AccessArtifact>(fixture('access.defs.ts')).actors }, operation15: done, journeys20: done,
    workflows50: done, ontology30: done, judge35: done, rules40: done, access60: done, integration70: done,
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
    write,
    remove: info => { delete files[keyOf(info)]; delete store[keyOf(info)]; },
    alive: info => !!files[keyOf(info)] && files[keyOf(info)].status !== 'deleted',
    pipeline: () => JSON.parse(store[keyOf(pipelineFile(MODULE))]) as Ns5PipelineState,
  };
}

function anchors(): mls.msg.AIPayload[] {
  return ['journeys20', 'workflows50', 'ontology30', 'rules40', 'access60', 'integration70'].map((id, index) => ({
    type: 'result', stepId: 100 + index, status: 'completed', planning: { planId: `${id}-done` },
  } as unknown as mls.msg.AIPayload));
}

function taskOf(extra: Record<string, unknown> = {}, payload?: unknown) {
  const step = {
    type: 'agent',
    stepId: 72,
    interaction: payload === undefined ? null : { input: [], payload: [payload] },
    stepTitle: 'review72',
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentNewSolution5',
    prompt: JSON.stringify({ planId: 'review72', moduleName: MODULE, ...extra }),
    rags: [],
    planning: { planId: 'review72', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as unknown as mls.msg.AIAgentStep;
  const root = { type: 'agent', stepId: 1, status: 'waiting_human_input', nextSteps: [step, ...anchors()] } as unknown as mls.msg.AIAgentStep;
  const context = {
    message: { orderAt: 'msg-1', threadId: 'thread-1', content: '' },
    task: { PK: 'task-1', iaCompressed: { nextSteps: [root], longMemory: { moduleName: MODULE } } },
  } as unknown as mls.msg.ExecutionContext;
  return { context, root, step };
}

function before(extra: Record<string, unknown> = {}) {
  const { context, root, step } = taskOf(extra);
  return beforeNs5ReviewPromptStep(AGENT, context, root, step, 1);
}

function after(payload: unknown, extra: Record<string, unknown> = {}) {
  const { context, root, step } = taskOf(extra, payload);
  return afterNs5ReviewPromptStep(AGENT, context, root, step, 1);
}

function statusOf(intents: mls.msg.AgentIntent[]): mls.msg.AgentIntentUpdateStatus {
  const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.ok(status);
  return status;
}

function addedSteps(intents: mls.msg.AgentIntent[]): mls.msg.AIPayload[] {
  return intents.filter((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step').map(intent => intent.step);
}

function retryArgs(intents: mls.msg.AgentIntent[]): { transportAttempt?: number; gateFeedback?: string } {
  const [added] = addedSteps(intents);
  return JSON.parse(String((added as mls.msg.AIAgentStep).prompt));
}

const ASSUMPTION = { text: 'Only the manager reviews.', origin: 'design', refs: ['access.gestorTarefas', 'journeys.criarTarefa.criar'] };
const FINDING = {
  kind: 'contradiction', text: 'Who cancels differs.', refs: ['access.membroTarefas', 'ontology.Tarefa.transitions.cancelar'],
  changeIn: ['access.membroTarefas'], change: 'The grant says who cancels.',
};

function answer(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { findings: [FINDING], ...extra };
}

async function sourcesOf(): Promise<Ns5ReviewSources> {
  installHost();
  return (await readNs5ReviewSources(MODULE)).sources;
}

void test('review72 sends the request, the research and the whole L4, each block headed by its ref, to submitNs5Review', async () => {
  assert.equal(NS5_STEP_HOOKS.review72?.beforePromptStep, beforeNs5ReviewPromptStep);
  installHost();
  const [ready] = await before() as [mls.msg.AgentIntentPromptReady];
  assert.equal(ready.type, 'prompt_ready');
  assert.match(String(ready.systemPrompt), /<!-- modelType: reasoning_max -->\n<!-- reasoningEffort: high -->/);
  assert.equal(ready.tools?.[0].function.name, 'submitNs5Review');
  const input = String(ready.humanPrompt);
  assert.match(input, /^## Source request\nMembros criam e executam tarefas em listas\./);
  assert.match(input, /## Client request, described further\n[^\n]+\n\nMembers pick a list first \(assumption\)\./);
  assert.equal(input.includes('Not this.'), false);
  for (const ref of ['journeys.criarTarefa', 'ontology.Tarefa', 'ontology.Lista', 'workflows.cicloTarefa', 'access.membroTarefas']) {
    assert.ok(input.includes(`\n### ${ref}\n`), ref);
  }
  assert.match(input, /\n## Rules\n/);
  assert.match(input, /\n## Integration\n\(none\)/);
  assert.equal(input.includes('## Deterministic repair required'), false);
});

void test('l4_p4_417: the later requests are read right after the source request, and a module without them sends the same input', async () => {
  installHost();
  const { sources } = await readNs5ReviewSources(MODULE);
  assert.equal(sources.laterRequests, undefined);
  const before = buildNs5ReviewInput(sources);
  assert.equal(before.includes('## Later requests'), false);
  const laterRequests = [
    { changeId: 'change1', at: '2026-01-02T03:04:05.000Z', text: 'First change.' },
    { changeId: 'change2', at: '2026-01-03T03:04:05.000Z', text: 'Second change.' },
  ];
  const block = [
    '## Later requests',
    'Each later request was accepted after the ones above it. Where they differ, the latest wins.',
    '', laterRequests[0].at, laterRequests[0].text,
    '', laterRequests[1].at, laterRequests[1].text,
  ].join('\n');
  const head = `## Source request\n${sources.request}`;
  assert.equal(buildNs5ReviewInput({ ...sources, laterRequests }), before.replace(head, () => `${head}\n\n${block}`));
});

void test('a ref names a place of the design, and one that does not says why', async () => {
  const sources = await sourcesOf();
  const integration: Ns5IntegrationArtifact = {
    ...sources.integration,
    connections: [{ connectionId: 'far', operationId: 'send', direction: 'call', usedBy: [], description: 'Sends.' }],
  };
  const all = { ...sources, integration, rules: [{ ruleId: 'oneOwner', description: 'One owner.' }] };
  for (const ref of [
    'journeys.criarTarefa', 'journeys.criarTarefa.criar',
    'ontology.Tarefa', 'ontology.Tarefa.details', 'ontology.Tarefa.record.fields.id',
    'ontology.Tarefa.transitions.cancelar', 'ontology.Tarefa.lifecycleStates.aFazer',
    'rules.oneOwner', 'workflows.avisarPrazos', 'access.gestorTarefas', 'integration.far.send',
  ]) {
    assert.equal(ns5ReviewRefIssue(all, ref), '', ref);
  }
  assert.equal(ns5ReviewRefIssue(all, 'journeys.other'), 'there is no journey other');
  assert.equal(ns5ReviewRefIssue(all, 'journeys.criarTarefa.other'), 'journey criarTarefa has no step other');
  assert.equal(ns5ReviewRefIssue(all, 'ontology.Other'), 'there is no entity Other');
  assert.equal(ns5ReviewRefIssue(all, 'ontology.Tarefa.other'), 'entity Tarefa has no other');
  assert.equal(ns5ReviewRefIssue(all, 'rules.other'), 'there is no rule other');
  assert.equal(ns5ReviewRefIssue(all, 'workflows.other'), 'there is no process other');
  assert.equal(ns5ReviewRefIssue(all, 'access.other'), 'there is no grant other');
  assert.equal(ns5ReviewRefIssue(all, 'integration.other'), 'there is no integration row other');
  assert.match(ns5ReviewRefIssue(all, 'screens.other'), /^a ref starts with/);
  assert.match(ns5ReviewRefIssue(all, 'request'), /^a ref is a heading/);
});

void test('l4_p4_427: a field path without the `fields` of the file is the same place, written as the file writes it', async () => {
  const sources = await sourcesOf();
  const entity = sources.entities.find(item => item.entityId === 'Tarefa') as unknown as { record: { fields: Record<string, { fields?: object }> } };
  const name = Object.keys(entity.record.fields.details.fields!)[0];
  const full = `ontology.Tarefa.record.fields.details.fields.${name}`;
  const read = checkNs5Review(sources, answer({
    findings: [{
      ...FINDING,
      refs: [`ontology.Tarefa.record.fields.details.${name}`, full, 'ontology.Tarefa.record.fields.details.other'],
      changeIn: [`ontology.Tarefa.record.fields.details.${name}`],
    }],
  }));
  assert.deepEqual(read.findings[0].refs, [full]);
  assert.deepEqual(read.findings[0].changeIn, [full]);
  assert.ok(read.normalizations.some(item => item.kind === 'reviewRefPath'));
  assert.ok(read.normalizations.some(item => item.kind === 'dropReviewRef' && item.detail.includes('details.other')));
});

void test('an unknown ref is dropped by code and never sends the call back', async () => {
  const sources = await sourcesOf();
  const read = checkNs5Review(sources, answer({
    findings: [
      { ...FINDING, refs: ['access.membroTarefas', 'Access'], changeIn: ['access.membroTarefas', 'access.other'] },
      { ...FINDING, refs: ['access.gestorTarefas'], changeIn: ['access.other'] },
      { ...FINDING, kind: 'gap', refs: [], changeIn: ['journeys.criarTarefa'] },
      { ...FINDING, text: '' },
    ],
  }));
  assert.deepEqual(read.issues, []);
  assert.deepEqual(read.findings.map(item => [item.refs, item.changeIn, isNs5ReviewSent(item)]), [
    [['access.membroTarefas'], ['access.membroTarefas'], true],
    [['access.gestorTarefas'], [], false],
    [['journeys.criarTarefa'], ['journeys.criarTarefa'], true],
  ]);
  assert.ok(read.normalizations.some(item => item.detail === 'findings[0].refs "Access" dropped: a ref is a heading of the input, such as `rules.<id>`'));
  assert.deepEqual(checkNs5Review(sources, { assumptions: [] }).issues, ['findings must be a list']);
  const assumed = checkNs5Assumptions(sources, [], { assumptions: [{ ...ASSUMPTION, refs: ['Access'] }], stillOpen: [1] });
  assert.deepEqual([assumed.issues, assumed.assumptions[0].refs, assumed.stillOpen], [[], [], []]);
});

void test('review72 writes only its draft, records what it dropped and schedules no retry', async () => {
  const host = installHost();
  const moduleBefore = host.read(moduleFile(MODULE));
  const unsent = { ...FINDING, refs: ['access.membroTarefas', 'Access'], changeIn: ['Access'] };
  const intents = await after(answer({ findings: [unsent] }));
  assert.equal(statusOf(intents).status, 'completed');
  assert.equal(statusOf(intents).traceMsg, 'review72 approved; findings: 1');
  assert.deepEqual(planIds(intents), ['review72-done']);
  assert.equal(host.read(moduleFile(MODULE)), moduleBefore);
  const draft = JSON.parse(host.read(draftFile(MODULE, 'review72'))) as Ns5ReviewDraft;
  assert.deepEqual(draft.findings, [{ ...unsent, refs: ['access.membroTarefas'], changeIn: [] }]);
  const state = host.pipeline().steps.review72;
  assert.equal(state?.status, 'approved');
  assert.equal(state?.skipReason, undefined);
  assert.equal(state?.normalizations?.length, 3);
  assert.deepEqual((await readNs5ReviewLeftovers(MODULE)).map(item => item.text), [FINDING.text]);
});

void test('review72 sends a shapeless answer back once, as a transport retry, then skips', async () => {
  const host = installHost();
  const wrong = { nothing: true };
  const args = retryArgs(await after(wrong));
  assert.equal(args.transportAttempt, 1);
  assert.equal(args.gateFeedback, 'findings must be a list');
  const [ready] = await before({ transportAttempt: 1, gateFeedback: args.gateFeedback }) as [mls.msg.AgentIntentPromptReady];
  assert.ok(String(ready.humanPrompt).endsWith(`## Current draft; keep unrelated items\n${JSON.stringify(wrong)}`));

  const second = await after(wrong, { transportAttempt: 1 });
  assert.equal(statusOf(second).traceMsg, 'review72 skipped: findings must be a list');
  assert.deepEqual(planIds(second), ['review72-done']);
  assert.equal(host.pipeline().steps.review72?.status, 'approved');
  assert.equal(host.pipeline().steps.review72?.skipReason, 'findings must be a list');
});

void test('review72 with a failed model call retries once, then skips', async () => {
  const host = installHost();
  const retry = await after('no tool result');
  assert.equal(retryArgs(retry).transportAttempt, 1);
  assert.equal(host.pipeline().steps.review72, undefined);

  const skipped = await after('no tool result', { transportAttempt: 1 });
  assert.match(String(statusOf(skipped).traceMsg), /review72 skipped: review72 returned no usable review artifact\./);
  assert.equal(host.pipeline().steps.review72?.status, 'approved');
  assert.match(String(host.pipeline().steps.review72?.skipReason), /no usable review artifact/);
});

void test('review72 fails, and does not skip, when a module file cannot be read', async () => {
  const host = installHost();
  host.remove(rulesFile(MODULE));
  const intents = await before();
  assert.equal(statusOf(intents).status, 'failed');
  assert.match(String(statusOf(intents).traceMsg), /review72 cannot read l4\/tarefas\/rules\.defs\.ts/);
  assert.equal(host.pipeline().steps.review72?.status, 'failed');
});

// --- the findings go back to the step that wrote each part ------------------

const GRANT_FINDING = {
  kind: 'contradiction', text: 'The grant says less than the journeys.', refs: ['access.membroTarefas'],
  changeIn: ['access.membroTarefas'], change: 'The grant says the same as the journeys.',
};

/** Runs a scheduled step as the agent does, through the review wrapper. */
function runScheduled(step: mls.msg.AIPayload, payload: unknown, done = anchors()) {
  const agentStep = step as mls.msg.AIAgentStep;
  const stepId = String(agentStep.planning?.planId || '').split('-')[0] as Ns5StepId;
  const hook = NS5_STEP_HOOKS[stepId]!.afterPromptStep!;
  const running = { ...agentStep, stepId: 500, interaction: { input: [], payload: [payload] } } as unknown as mls.msg.AIAgentStep;
  const root = { type: 'agent', stepId: 1, status: 'waiting_human_input', nextSteps: [running, ...done] } as unknown as mls.msg.AIAgentStep;
  const context = {
    message: { orderAt: 'msg-1', threadId: 'thread-1', content: '' },
    task: { PK: 'task-1', iaCompressed: { nextSteps: [root], longMemory: { moduleName: MODULE } } },
  } as unknown as mls.msg.ExecutionContext;
  return runNs5ReviewOwnerHook(hook, AGENT, context, root, running, 1);
}

const planIds = (intents: mls.msg.AgentIntent[]) => addedSteps(intents).map(step => step.planning?.planId);
const promptOf = (step: mls.msg.AIPayload) => JSON.parse(String((step as mls.msg.AIAgentStep).prompt)) as Record<string, unknown>;

function accessAnswer(host: Host, description: string): Record<string, unknown> {
  const access = parsed<Ns5AccessArtifact>(host.read(accessFile(MODULE)));
  return { grants: access.grants.map((grant, index) => index ? grant : { ...grant, description }), actorPersons: [] };
}

void test('a finding about a grant goes back to access60, and nothing reads the L4 again', async () => {
  const host = installHost();
  const first = await after(answer({ findings: [GRANT_FINDING] }));
  assert.deepEqual(planIds(first), ['access60-review1']);
  assert.match(String(statusOf(first).traceMsg), /repairs: access60$/);
  assert.equal(host.pipeline().steps.review72?.status, 'running');
  const [owner] = addedSteps(first);
  assert.equal(promptOf(owner).planId, 'access60');
  assert.equal(promptOf(owner).gateFeedback, [
    'A review of the finished design found the items below. Change only what each item asks; keep everything else as it is.',
    '- The grant says less than the journeys.',
    '  Stays: the client request',
    '  Change (access.membroTarefas): The grant says the same as the journeys.',
  ].join('\n'));

  // access60 runs its statistics judge after the grants: the retry keeps the findings and the round.
  const judged = await runScheduled(owner, accessAnswer(host, 'Says what the journeys say.'));
  assert.deepEqual(planIds(judged), ['access60-stat-1-review1']);
  assert.equal(promptOf(addedSteps(judged)[0]).reviewOwner, 'access60');
  const ended = await runScheduled(addedSteps(judged)[0], 'no tool result');
  assert.deepEqual(planIds(ended), ['review72-done'], 'no second reading and no second access60-done');
  assert.equal(host.pipeline().steps.review72?.status, 'approved');
  assert.equal(parsed<Ns5AccessArtifact>(host.read(accessFile(MODULE))).grants[0].description, 'Says what the journeys say.');
  assert.deepEqual(await readNs5ReviewLeftovers(MODULE), []);
});

void test('l4_p4_426: in a resumed task, the review repair of a kept step does not repeat its done-anchor', async () => {
  const host = installHost();
  const resumed = await resumeNs5Pipeline(MODULE);
  assert.ok(resumed.pipeline);
  const done = buildNs5ResumeSteps(resumed.pipeline).filter(step => step.type === 'result')
    .map((step, index) => ({ ...step, stepId: 100 + index }));
  const [owner] = addedSteps(await after(answer({ findings: [GRANT_FINDING] })));
  const judged = await runScheduled(owner, accessAnswer(host, 'Says what the journeys say.'), done);
  const ended = await runScheduled(addedSteps(judged)[0], 'no tool result', done);
  assert.deepEqual(planIds(ended), ['review72-done']);
});

void test('the owner comes from changeIn, and the other refs go with their content as what stays', async () => {
  installHost();
  const sources = (await readNs5ReviewSources(MODULE)).sources;
  const tasks = planNs5ReviewTasks(sources, [{
    ...GRANT_FINDING, kind: 'contradiction',
    refs: ['journeys.criarTarefa.criar', 'access.membroTarefas'], changeIn: ['access.membroTarefas'],
  }]);
  assert.deepEqual(tasks.map(task => task.owner), ['access60']);
  assert.match(tasks[0].feedback, /  Stays: journeys\.criarTarefa\.criar = \{/);
});

void test('l4_p4_445: the table an entity writes again is named in what stays, not repeated; the other places keep their content', async () => {
  installHost();
  const sources = (await readNs5ReviewSources(MODULE)).sources;
  const [task] = planNs5ReviewTasks(sources, [{
    ...GRANT_FINDING, kind: 'contradiction',
    refs: ['ontology.Tarefa', 'journeys.criarTarefa.criar', 'ontology.Tarefa.transitions.cancelar'],
    changeIn: ['ontology.Tarefa.transitions.cancelar'],
  }]);
  assert.equal(task.owner, 'ontology30');
  assert.match(task.entityFeedback.Tarefa, /^ {2}Stays: ontology\.Tarefa$/m);
  assert.match(task.entityFeedback.Tarefa, /^ {2}Stays: journeys\.criarTarefa\.criar = \{/m);
  const [other] = planNs5ReviewTasks(sources, [{ ...GRANT_FINDING, refs: ['ontology.Tarefa', 'access.membroTarefas'], changeIn: ['access.membroTarefas'] }]);
  assert.match(other.feedback, /^ {2}Stays: ontology\.Tarefa = \{/m, 'a step that has no draft of the table reads it whole');
});

void test('two owners run one after the other, in the order of NS5', async () => {
  const host = installHost();
  const places = ['access.membroTarefas', 'journeys.criarTarefa.criar'];
  const both = { ...GRANT_FINDING, refs: places, changeIn: places };
  const tasks = planNs5ReviewTasks((await readNs5ReviewSources(MODULE)).sources, [both as never]);
  assert.deepEqual(tasks.map(task => task.owner), ['journeys20', 'access60']);
  assert.deepEqual(tasks[0].journeyIds, ['criarTarefa']);
  assert.match(tasks[0].feedback, /This repair is partial: answer with only these journeys, each one whole: criarTarefa\. When an item asks for something that no journey has, write a new one\./);
  assert.match(tasks[0].feedback, /Change \(journeys\.criarTarefa\.criar\)/);
  assert.equal(tasks[0].feedback.includes('access.membroTarefas'), false);

  const first = await after(answer({ findings: [both] }));
  assert.deepEqual(planIds(first), ['journeys20-review1']);
  const state = await readNs5ReviewRepairState(MODULE);
  assert.deepEqual(state?.tasks.map(task => task.owner), ['journeys20', 'access60']);
  assert.ok(state?.snapshot.some(item => item.info.shortName === 'criarTarefa'));
  assert.equal(host.pipeline().steps.review72?.status, 'running');
});

void test('a repair the owner gate refuses puts the previous file back and the item becomes a warning', async () => {
  const host = installHost();
  const accessBefore = host.read(accessFile(MODULE));
  const moduleStatus = () => host.pipeline().steps.access60?.status;
  const first = await after(answer({ findings: [GRANT_FINDING] }));
  const refused = accessAnswer(host, REFUSED_BY_COMPILER);

  let step = addedSteps(first)[0];
  for (const attempt of [1, 2]) {
    const retry = await runScheduled(step, refused);
    assert.deepEqual(planIds(retry), [`access60-repair-${attempt}-review1`]);
    step = addedSteps(retry)[0];
    assert.match(String(promptOf(step).gateFeedback), /The grant says less than the journeys\.[\s\S]+Studio compiler rejected/);
  }
  assert.notEqual(host.read(accessFile(MODULE)), accessBefore, 'the refused file was written');
  const last = await runScheduled(step, refused);

  assert.equal(host.read(accessFile(MODULE)), accessBefore);
  assert.deepEqual(planIds(last), ['review72-done']);
  assert.equal(last.filter(intent => intent.type === 'update-status').length, 1, 'no sibling is drained');
  assert.equal(statusOf(last).status, 'completed');
  assert.match(String(statusOf(last).traceMsg), /access60 repair rejected, previous files restored/);
  assert.equal(moduleStatus(), 'approved');
  assert.deepEqual((await readNs5ReviewLeftovers(MODULE)).map(item => item.text), [GRANT_FINDING.text]);
});

void test('a refused journeys repair takes the added file away, puts the others back, and the next owner runs', async () => {
  const host = installHost();
  const places = ['access.membroTarefas', 'journeys.criarTarefa.criar'];
  const both = { ...GRANT_FINDING, refs: places, changeIn: places };
  const first = await after(answer({ findings: [both] }));
  const indexBefore = host.read(journeyIndexFile(MODULE));
  const journeysBefore = JOURNEYS.map(id => host.read(journeyFile(MODULE, id)));
  const journeys = JOURNEYS.map(id => parsed<Ns5JourneyArtifact>(host.read(journeyFile(MODULE, id))));
  const added = { ...journeys[0], journeyId: 'addedByRepair', business: { ...journeys[0].business, goal: REFUSED_BY_COMPILER } };

  let step = addedSteps(first)[0];
  let last: mls.msg.AgentIntent[] = [];
  for (let attempt = 0; attempt < 3; attempt += 1) {
    last = await runScheduled(step, { journeys: [journeys[0], added] });
    step = addedSteps(last)[0];
  }

  assert.deepEqual(planIds(last), ['access60-review1']);
  assert.match(String(statusOf(last).traceMsg), /journeys20 repair rejected/);
  assert.equal(host.read(journeyIndexFile(MODULE)), indexBefore);
  assert.deepEqual(JOURNEYS.map(id => host.read(journeyFile(MODULE, id))), journeysBefore);
  assert.equal(host.alive(journeyFile(MODULE, 'addedByRepair')), false);
});

void test('a partial journeys repair rewrites the cited journey, adds the new one and keeps the others', async () => {
  const host = installHost();
  const finding = { ...GRANT_FINDING, refs: ['journeys.criarTarefa.criar'], changeIn: ['journeys.criarTarefa.criar'] };
  const first = await after(answer({ findings: [finding] }));
  const [owner] = addedSteps(first);
  assert.deepEqual(promptOf(owner).reviewJourneys, ['criarTarefa']);
  const read = (id: string) => parsed<Ns5JourneyArtifact>(host.read(journeyFile(MODULE, id)));
  const others = JOURNEYS.slice(1).map(read);
  const businessOf = (journeys: Ns5JourneyArtifact[]) => journeys.map(journey => journey.business);
  const cited = read('criarTarefa');
  const rewritten = { ...cited, business: { ...cited.business, goal: 'Said by the repair.' } };
  const look: Ns5JourneyStep = { stepId: 'look', kind: 'inspect', entity: 'Lista', title: 'Look', description: 'Look at the list.' };
  const added = { ...cited, journeyId: 'addedByRepair', business: { ...cited.business, title: 'Added', steps: [look] } };
  const ignored = { ...others[0], business: { ...others[0].business, goal: 'Not cited.' } };
  await runScheduled(owner, { journeys: [rewritten, ignored, added] });
  assert.equal(read('criarTarefa').business.goal, 'Said by the repair.');
  assert.deepEqual(businessOf(JOURNEYS.slice(1).map(read)), businessOf(others));
  assert.equal(read('addedByRepair').business.title, 'Added');
});

// --- a repair never fails the module ----------------------------------------

const JOURNEY_FINDING = { ...GRANT_FINDING, refs: ['journeys.criarTarefa.criar'], changeIn: ['journeys.criarTarefa.criar'] };
const PLAN = { moduleName: MODULE, entities: [{ entityId: 'Tarefa', kind: 'entity' }, { entityId: 'Lista', kind: 'entity' }], relationships: [] };

/** The journeys of the fixture as a repair returns them, with one more step on the first one. */
function journeysWith(host: Host, extra: Partial<Ns5JourneyStep>): Record<string, unknown> {
  const journeys = JOURNEYS.map(id => parsed<Ns5JourneyArtifact>(host.read(journeyFile(MODULE, id))));
  journeys[0].business.steps.push({ stepId: 'extra', kind: 'act', entity: 'Tarefa', title: 'Extra', description: 'One more thing.', ...extra });
  return { journeys };
}

function finalizeReport(host: Host) {
  const pipeline = host.pipeline();
  pipeline.steps.onboarding75 = { status: 'approved', updatedAt: '2026-12-22T00:00:00.000Z', skipReason: 'not in this test' };
  pipeline.steps.assumptions74 ||= { status: 'approved', updatedAt: '2026-12-22T00:00:00.000Z', skipReason: 'not in this test' };
  host.write(pipelineFile(MODULE), JSON.stringify(pipeline));
  const { context, root, step } = taskOf();
  return beforeNs5FinalizePromptStep(AGENT, context, root, step, 1)
    .then(() => JSON.parse(host.read(finalizeReportFile(MODULE))) as Ns5FinalizeReport);
}

void test('a transition the repaired journeys cite and the entity lacks brings the entity into the same round', async () => {
  const host = installHost();
  host.write(draftFile(MODULE, 'ontology30-plan'), JSON.stringify(PLAN));
  const first = await after(answer({ findings: [JOURNEY_FINDING] }));
  const ended = await runScheduled(addedSteps(first)[0], journeysWith(host, { effect: 'transition', transitionRef: 'arquivar' }));
  assert.deepEqual(planIds(ended), ['ontology30-entities-20', 'ontology30-finalize-20']);
  const feedback = (promptOf(addedSteps(ended)[0]).entityFeedback as Record<string, string>).Tarefa;
  assert.match(feedback, /^The repairs of this round made the checks below fail\./);
  assert.match(feedback, /Unknown transition arquivar on Tarefa\./);
  assert.match(String(statusOf(ended).traceMsg), /joined the round: ontology30 Tarefa$/);
});

void test('an entity the repaired journeys use without a grant brings access60 into the same round', async () => {
  const host = installHost();
  const access = parsed<Ns5AccessArtifact>(host.read(accessFile(MODULE)));
  access.grants[0].entityRefs = ['Tarefa'];
  // Without its person the actor owes no grant on what a record it creates requires: nothing fails yet.
  delete access.actors[0].personEntity;
  host.write(accessFile(MODULE), renderDefsSource(accessFile(MODULE), `${MODULE}Access`, access, 'Ns5AccessArtifact'));
  host.write(draftFile(MODULE, 'ontology30-plan'), JSON.stringify(PLAN));
  const first = await after(answer({ findings: [JOURNEY_FINDING] }));
  const ended = await runScheduled(addedSteps(first)[0], journeysWith(host, { kind: 'locate', entity: 'Lista' }));
  assert.deepEqual(planIds(ended), ['access60-review1']);
  assert.match(String(promptOf(addedSteps(ended)[0]).gateFeedback), /ENTITY_WITHOUT_GRANT [^\n]+membro[^\n]+Lista/);
});

void test('a repair the oracle refuses after the round is undone whole, and the module finishes with the warnings', async () => {
  const host = installHost();
  const indexBefore = host.read(journeyIndexFile(MODULE));
  const journeysBefore = JOURNEYS.map(id => host.read(journeyFile(MODULE, id)));
  // No ontology30 plan draft here: the entity cannot join the round, and the net is what is left.
  const first = await after(answer({ findings: [JOURNEY_FINDING] }));
  const ended = await runScheduled(addedSteps(first)[0], journeysWith(host, { effect: 'transition', transitionRef: 'arquivar' }));
  assert.deepEqual(planIds(ended), ['review72-done']);
  assert.equal(host.read(journeyIndexFile(MODULE)), indexBefore);
  assert.deepEqual(JOURNEYS.map(id => host.read(journeyFile(MODULE, id))), journeysBefore);
  assert.equal(host.pipeline().steps.review72?.status, 'approved');
  await assumptionsAfter({ assumptions: [], stillOpen: [] });

  const report = await finalizeReport(host);
  assert.equal(report.finalStatus, 'passed');
  assert.equal(host.pipeline().status, 'complete');
  const warnings = report.warnings.filter(issue => issue.code === NS5_FINALIZE_REVIEW_FINDING);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0].message, /^contradiction: [^|]+\| [^|]+\| repairs undone: .*Unknown transition arquivar/);
});

// --- assumptions74, beside onboarding75 --------------------------------------

function assumptionsTask(extra: Record<string, unknown> = {}, payload?: unknown) {
  const { context, root, step } = taskOf({ planId: 'assumptions74', ...extra }, payload);
  step.planning = { planId: 'assumptions74', dependsOn: ['review72-done'], executionMode: 'sequential', executionHost: 'client' };
  return { context, root, step };
}

function assumptionsAfter(payload: unknown, extra: Record<string, unknown> = {}) {
  const { context, root, step } = assumptionsTask(extra, payload);
  return afterNs5AssumptionsPromptStep(AGENT, context, root, step, 1);
}

/** A review whose one finding went to access60 and was repaired. */
async function reviewed(): Promise<Host> {
  const host = installHost();
  const first = await after(answer({ findings: [GRANT_FINDING] }));
  const judged = await runScheduled(addedSteps(first)[0], accessAnswer(host, 'Says what the journeys say.'));
  await runScheduled(addedSteps(judged)[0], 'no tool result');
  return host;
}

void test('assumptions74 reads the repaired L4 and the numbered items, and writes the assumptions beside the rest', async () => {
  const host = await reviewed();
  const moduleBefore = parsed<Ns5ModuleArtifact>(host.read(moduleFile(MODULE)));
  const { context, root, step } = assumptionsTask();
  const [ready] = await beforeNs5AssumptionsPromptStep(AGENT, context, root, step, 1) as [mls.msg.AgentIntentPromptReady];
  assert.match(String(ready.systemPrompt), /<!-- modelType: reasoning -->\n<!-- reasoningEffort: medium -->/);
  assert.equal(ready.tools?.[0].function.name, 'submitNs5Assumptions');
  assert.match(String(ready.humanPrompt), /Says what the journeys say\./);
  assert.ok(String(ready.humanPrompt).endsWith(
    `## Items that were sent back\n1. ${GRANT_FINDING.text} | ${GRANT_FINDING.change}`));

  const intents = await assumptionsAfter({ assumptions: [ASSUMPTION], stillOpen: [1, 7] });
  assert.deepEqual(planIds(intents), ['assumptions74-done']);
  assert.deepEqual(parsed<Ns5ModuleArtifact>(host.read(moduleFile(MODULE))), { ...moduleBefore, assumptions: [{ id: 'a1', ...ASSUMPTION }] });
  const state = host.pipeline().steps.assumptions74;
  assert.equal(state?.status, 'approved');
  assert.equal(state?.compile?.status, 'clean');
  const draft = JSON.parse(host.read(draftFile(MODULE, 'assumptions74'))) as Ns5AssumptionsDraft;
  assert.equal(draft.stillOpen.length, 1);

  const report = await finalizeReport(host);
  assert.equal(report.finalStatus, 'passed');
  assert.deepEqual(report.warnings.filter(issue => issue.code === NS5_FINALIZE_REVIEW_FINDING).map(issue => [issue.path, issue.message]), [
    ['access.membroTarefas', `contradiction: ${GRANT_FINDING.text} | ${GRANT_FINDING.change}`],
  ]);
});

void test('a failed assumptions74 call retries once, then skips with a warning and the run still finishes', async () => {
  const host = await reviewed();
  const retry = await assumptionsAfter('no tool result');
  assert.deepEqual(planIds(retry), ['assumptions74-transport-1']);
  const skipped = await assumptionsAfter('no tool result', { transportAttempt: 1 });
  assert.deepEqual(planIds(skipped), ['assumptions74-done']);
  assert.equal(statusOf(skipped).status, 'completed');
  const report = await finalizeReport(host);
  assert.equal(report.finalStatus, 'passed');
  assert.ok(report.warnings.some(issue => issue.code === 'NS5_FINALIZE_ASSUMPTIONS_SKIPPED'));

  const other = await reviewed();
  other.remove(rulesFile(MODULE));
  const { context, root, step } = assumptionsTask();
  const unread = await beforeNs5AssumptionsPromptStep(AGENT, context, root, step, 1);
  assert.equal(statusOf(unread).status, 'completed');
  assert.deepEqual(planIds(unread), ['assumptions74-done']);
  assert.match(String(other.pipeline().steps.assumptions74?.skipReason), /cannot read/);
});

void test('finalize80 waits for assumptions74 and for onboarding75', () => {
  assert.deepEqual(NS5_STEP_DEPENDS_ON.finalize80, ['onboarding75-done', 'assumptions74-done']);
  assert.deepEqual(NS5_STEP_DEPENDS_ON.assumptions74, ['review72-done']);
  assert.deepEqual(NS5_STEP_DEPENDS_ON.onboarding75, ['review72-done']);
});

void test('a finding about an entity goes to that entity call of ontology30, from the file as it is now', async () => {
  const host = installHost();
  const finding = { ...GRANT_FINDING, refs: ['ontology.Tarefa.transitions.cancelar'], changeIn: ['ontology.Tarefa.transitions.cancelar'] };
  const plan = { moduleName: MODULE, entities: ['Tarefa', 'Lista'].map(entityId => ({ entityId })) };
  host.write(draftFile(MODULE, 'ontology30-plan'), JSON.stringify(plan));
  const first = await after(answer({ findings: [finding] }));
  assert.deepEqual(planIds(first), ['ontology30-entities-20', 'ontology30-finalize-20']);
  const [parallel, finalize] = addedSteps(first);
  assert.deepEqual(Object.keys(promptOf(parallel).entityFeedback as object), ['Tarefa']);
  assert.equal(promptOf(parallel).reviewOwner, undefined, 'the entity children are not the end of the owner');
  assert.equal(promptOf(finalize).reviewOwner, 'ontology30');
  const draft = JSON.parse(host.read(draftFile(MODULE, 'ontology30-entity-Tarefa'))) as { entity: { entityId: string } };
  assert.equal(draft.entity.entityId, 'Tarefa');
});

// --- l4_p4_425 s2: what finalize80 would refuse goes back in the same round ----

/** One more named actor, with a copy of a grant of another and no journey. */
function addActorWithoutJourney(host: Host): void {
  const access = parsed<Ns5AccessArtifact>(host.read(accessFile(MODULE)));
  access.actors.push({ ...access.actors[1], actorId: 'auditor', title: 'Auditor', description: 'Looks at the lists.' });
  access.grants.push({ ...access.grants[1], grantId: 'auditorListas', actorRef: 'auditor', entityRefs: ['Lista'] });
  host.write(accessFile(MODULE), renderDefsSource(accessFile(MODULE), `${MODULE}Access`, access, 'Ns5AccessArtifact'));
  const pipeline = host.pipeline();
  pipeline.steps.module10!.actors = access.actors;
  host.write(pipelineFile(MODULE), JSON.stringify(pipeline));
}

/** A catalog that loses its writer: written fields, no act, not crud. */
function dropWriterOfLista(host: Host): void {
  const file = ontologyEntityFile(MODULE, 'Lista');
  host.write(file, host.read(file).replace('  "writer": "crud",\n', ''));
  assert.equal(host.read(file).includes('"writer"'), false);
}

const oracleCheck = (code: string, at: string) => `A check of the finished design fails: ${code} ${at}.`;

void test('l4_p4_425: with no error the reading input, the draft and the round are what they were', async () => {
  const host = installHost();
  assert.deepEqual(await readNs5ReviewOracleFindings(MODULE), []);
  const sources = (await readNs5ReviewSources(MODULE)).sources;
  const [ready] = await before() as [mls.msg.AgentIntentPromptReady];
  assert.equal(ready.humanPrompt, buildNs5ReviewInput(sources));
  const intents = await after(answer({ findings: [GRANT_FINDING] }));
  assert.equal(statusOf(intents).traceMsg, 'review72 findings: 1; repairs: access60');
  assert.deepEqual((JSON.parse(host.read(draftFile(MODULE, 'review72'))) as Ns5ReviewDraft).findings, [GRANT_FINDING]);
});

void test('l4_p4_425: a named actor with no journey goes back to journeys20, which only adds', async () => {
  const host = installHost();
  addActorWithoutJourney(host);
  const first = await after(answer({ findings: [] }));
  assert.equal(statusOf(first).traceMsg, 'review72 findings: 0; checks: 1; repairs: journeys20');
  assert.deepEqual(planIds(first), ['journeys20-review1']);
  const [owner] = addedSteps(first);
  assert.deepEqual(promptOf(owner).reviewJourneys, []);
  const feedback = String(promptOf(owner).gateFeedback);
  assert.match(feedback, /answer with only the new journeys the items ask for/);
  assert.match(feedback, /Every other journey is kept as it is; do not send it: criarTarefa, /);
  assert.match(feedback, /Change \(journeys\): Actor auditor has no journey\./);
  const draft = JSON.parse(host.read(draftFile(MODULE, 'review72'))) as Ns5ReviewDraft;
  assert.equal(draft.findings[0].text, oracleCheck('NS5_FINALIZE_I3', 'access.actors.auditor'));

  const read = (id: string) => parsed<Ns5JourneyArtifact>(host.read(journeyFile(MODULE, id)));
  const kept = JOURNEYS.map(id => read(id).business);
  const look: Ns5JourneyStep = { stepId: 'look', kind: 'inspect', entity: 'Lista', title: 'Look', description: 'Look at the list.' };
  const added = { journeyId: 'auditarListas', business: { ...read('manterListas').business, actorRef: 'auditor', steps: [look] } };
  const ended = await runScheduled(owner, { journeys: [added] });
  assert.deepEqual(planIds(ended), ['review72-done']);
  assert.deepEqual(JOURNEYS.map(id => read(id).business), kept);
  assert.equal(read('auditarListas').business.actorRef, 'auditor');
  assert.equal((await readNs5ReviewRepairState(MODULE))?.reverted, undefined);
  assert.deepEqual(await readNs5ReviewOracleFindings(MODULE), []);
});

const UNWRITTEN = 'No act writes `Lista`, so what it keeps is never recorded. Say where the person records it: in the act that writes it together with another record, listing it in `affects`, or in a journey of its own that registers, corrects and takes it out of use.';

const citesLista = (host: Host) => JOURNEYS.filter(id => parsed<Ns5JourneyArtifact>(host.read(journeyFile(MODULE, id)))
  .business.steps.some(step => [step.entity, ...(step.affects || [])].some(ref => ref.split('.')[0] === 'Lista')));

void test('l4_p4_425: an entity nothing writes goes back to the journeys that cite it, and a new act passes I10', async () => {
  const host = installHost();
  dropWriterOfLista(host);
  const entityBefore = host.read(ontologyEntityFile(MODULE, 'Lista'));
  const cited = citesLista(host);
  assert.ok(cited.includes('manterListas'));
  const first = await after(answer({ findings: [] }));
  assert.deepEqual(planIds(first), ['journeys20-review1']);
  const [owner] = addedSteps(first);
  assert.deepEqual(promptOf(owner).reviewJourneys, cited);
  assert.ok(String(promptOf(owner).gateFeedback).includes(`Change (${cited.map(id => `journeys.${id}`).join(', ')}): ${UNWRITTEN}`));

  const journeys = cited.map(id => parsed<Ns5JourneyArtifact>(host.read(journeyFile(MODULE, id))));
  journeys.find(journey => journey.journeyId === 'manterListas')!.business.steps.push({
    stepId: 'register', kind: 'act', entity: 'Lista', effect: 'create', title: 'Register', description: 'The list is recorded.',
  });
  const ended = await runScheduled(owner, { journeys });
  assert.deepEqual(planIds(ended), ['review72-done']);
  assert.equal((await readNs5ReviewRepairState(MODULE))?.reverted, undefined);
  assert.deepEqual(await readNs5ReviewOracleFindings(MODULE), []);
  assert.equal(host.read(ontologyEntityFile(MODULE, 'Lista')), entityBefore, 'the writer is not declared');
});

void test('l4_p4_425: an entity nothing writes and no journey cites asks for a new journey', async () => {
  const host = installHost();
  dropWriterOfLista(host);
  for (const id of citesLista(host)) {
    const file = journeyFile(MODULE, id);
    host.write(file, host.read(file).replaceAll('"Lista"', '"Tarefa"'));
  }
  const found = (await readNs5ReviewOracleFindings(MODULE)).filter(item => item.change === UNWRITTEN);
  assert.deepEqual(found.map(item => item.changeIn), [['journeys']]);
});

void test('l4_p4_443: an entity nothing writes that only a settings journey cites asks for a new journey', async () => {
  const host = installHost();
  dropWriterOfLista(host);
  for (const id of citesLista(host)) {
    const file = journeyFile(MODULE, id);
    host.write(file, host.read(file).replace('"journeyId":', '"group": "settings",\n  "journeyId":'));
    assert.equal(parsed<Ns5JourneyArtifact>(host.read(file)).group, 'settings');
  }
  const found = (await readNs5ReviewOracleFindings(MODULE)).filter(item => item.change === UNWRITTEN);
  assert.deepEqual(found.map(item => item.changeIn), [['journeys']]);
});

void test('l4_p4_425: an arrival that is missing goes to integration70; a catalog with no grant, to access60', async () => {
  const host = installHost();
  const file = ontologyEntityFile(MODULE, 'Lista');
  host.write(file, host.read(file).replace('"writer": "crud"', '"writer": "inbound"'));
  const first = await after(answer({ findings: [] }));
  assert.deepEqual(planIds(first), ['integration70-review1']);
  assert.match(String(promptOf(addedSteps(first)[0]).gateFeedback), /Change \(integration\): Entity Lista declares writer inbound but no inbound\.writes names it\./);

  const other = installHost();
  const access = parsed<Ns5AccessArtifact>(other.read(accessFile(MODULE)));
  for (const grant of access.grants) grant.entityRefs = ['Tarefa'];
  other.write(accessFile(MODULE), renderDefsSource(accessFile(MODULE), `${MODULE}Access`, access, 'Ns5AccessArtifact'));
  const found = await readNs5ReviewOracleFindings(MODULE);
  assert.ok(found.length);
  assert.deepEqual([...new Set(found.flatMap(item => item.changeIn))], ['access']);
  assert.ok(found.some(item => /CRUD entity Lista has no grant/.test(item.change)));
});

void test('l4_p4_425: checks that cannot run do not stop the reading and leave a warning', async () => {
  const host = installHost();
  const registry = registryFile();
  host.write(registry, 'x');
  (globalThis as any).mls.stor.files[keyOf(registry)].getValueInfo = async () => { throw new Error('the registry cannot be read'); };
  const first = await after(answer({ findings: [GRANT_FINDING] }));
  assert.equal(statusOf(first).traceMsg, 'review72 findings: 1; checks not run: the registry cannot be read; repairs: access60');
  host.remove(registry);
  const judged = await runScheduled(addedSteps(first)[0], accessAnswer(host, 'Says what the journeys say.'));
  await runScheduled(addedSteps(judged)[0], 'no tool result');
  assert.equal(host.pipeline().steps.review72?.status, 'approved');
  assert.equal(host.pipeline().steps.review72?.checksSkipped, 'the registry cannot be read');
  const report = await finalizeReport(host);
  assert.equal(report.finalStatus, 'passed');
  assert.deepEqual(report.warnings.filter(issue => issue.code === 'NS5_FINALIZE_REVIEW_CHECKS_SKIPPED').map(issue => [issue.path, issue.message]), [
    ['steps.review72', 'The checks did not run before the review repairs: the registry cannot be read'],
  ]);
});

void test('l4_p4_425: with no usable reading the checks still go back, and the report says the reading was skipped', async () => {
  const host = installHost();
  addActorWithoutJourney(host);
  const intents = await after('no tool result', { transportAttempt: 1 });
  assert.deepEqual(planIds(intents), ['journeys20-review1']);
  assert.match(String(statusOf(intents).traceMsg), /^review72 skipped: .+; repairs: journeys20$/);
  assert.equal(host.pipeline().steps.review72?.status, 'running');
  assert.ok(host.pipeline().steps.review72?.skipReason);

  // Nothing repaired: the error is the same as before the round, so nothing is undone and finalize80 refuses it.
  const ended = await runScheduled(addedSteps(intents)[0], { journeys: [] });
  assert.deepEqual(planIds(ended), ['review72-done']);
  assert.equal((await readNs5ReviewRepairState(MODULE))?.reverted, undefined);
  assert.equal(host.pipeline().steps.review72?.status, 'approved');
  assert.ok(host.pipeline().steps.review72?.skipReason);
  const report = await finalizeReport(host);
  assert.equal(report.finalStatus, 'failed');
});

// --- l4_p4_429: a rule an entity cites and the catalog lacks goes to rules40 ---

const RULE = 'arquivarExigeConclusao';
const RULE_TEXT = 'A task is archived only after it is concluded.';
const MISSING = 'The ontology cites a rule that the catalog does not have. Write it with exactly this `ruleId`, and keep every other rule as it is.';
const ENTITY_FINDING = { ...GRANT_FINDING, refs: ['ontology.Tarefa'], changeIn: ['ontology.Tarefa'] };

interface CitingEntity {
  transitions: Array<Record<string, unknown>>;
  rules: string[];
  record: { fields: { details: { fields: Record<string, unknown> } } };
}

interface Cite { transition?: boolean; rules?: boolean; dropChecklist?: boolean }

/** The entity as a repair of ontology30 leaves it: a new transition with a condition, a rule of its own, or both. */
function citeOnTarefa(host: Host, cite: Cite): void {
  const file = ontologyEntityFile(MODULE, 'Tarefa');
  const entity = parsed<CitingEntity>(host.read(file));
  if (cite.transition) {
    entity.transitions.push({ ...entity.transitions[0], transitionId: 'arquivar', description: 'Archive the task.', ruleRefs: [RULE] });
  }
  if (cite.rules) entity.rules.push(RULE);
  if (cite.dropChecklist) delete entity.record.fields.details.fields.checklist;
  host.write(file, renderDefsSource(file, `${MODULE}EntityTarefa`, entity, 'Ns5OntologyEntityV3'));
}

/** The review sends Tarefa to ontology30, and its finalize, stood for here, writes `cite`. */
async function repairEntity(host: Host, cite: Cite): Promise<mls.msg.AgentIntent[]> {
  host.write(draftFile(MODULE, 'ontology30-plan'), JSON.stringify(PLAN));
  const first = await after(answer({ findings: [ENTITY_FINDING] }));
  const finalize = { ...addedSteps(first)[1], stepId: 500 } as mls.msg.AIAgentStep;
  const root = { type: 'agent', stepId: 1, status: 'waiting_human_input', nextSteps: [finalize, ...anchors()] } as unknown as mls.msg.AIAgentStep;
  const context = {
    message: { orderAt: 'msg-1', threadId: 'thread-1', content: '' },
    task: { PK: 'task-1', iaCompressed: { nextSteps: [root], longMemory: { moduleName: MODULE } } },
  } as unknown as mls.msg.ExecutionContext;
  return runNs5ReviewOwnerHook(async () => {
    citeOnTarefa(host, cite);
    return [{ type: 'update-status', stepId: 500, status: 'completed' } as unknown as mls.msg.AgentIntent];
  }, AGENT, context, root, finalize, 1);
}

const rulesAnswer = (...ruleIds: string[]) => ({
  rules: ruleIds.map(ruleId => ({ ruleId, entityId: 'Tarefa', description: RULE_TEXT })),
});

for (const [name, cite, line] of [
  ['a new transition', { transition: true, rules: true }, `- ruleId \`${RULE}\`, entity Tarefa, transition arquivar: Archive the task.`],
  ['only the rules of the entity', { rules: true }, `- ruleId \`${RULE}\`, entity Tarefa`],
] as const) {
  void test(`l4_p4_429: a new rule cited by ${name} goes to rules40 in the same round, and the repair stays`, async () => {
    const host = installHost();
    const repaired = await repairEntity(host, cite);
    assert.deepEqual(planIds(repaired), ['rules40-review1']);
    assert.match(String(statusOf(repaired).traceMsg), /joined the round: rules40$/);
    const [owner] = addedSteps(repaired);
    assert.equal(promptOf(owner).gateFeedback, `${MISSING}\n${line}`);
    const ended = await runScheduled(owner, rulesAnswer(RULE));
    assert.deepEqual(planIds(ended), ['review72-done']);
    assert.equal((await readNs5ReviewRepairState(MODULE))?.reverted, undefined);
    assert.ok(host.read(rulesFile(MODULE)).includes(RULE_TEXT));
    assert.ok(host.read(ontologyEntityFile(MODULE, 'Tarefa')).includes(RULE));
  });
}

void test('l4_p4_429: an access that fails after ontology30 goes to access60, and nothing goes back to ontology30', async () => {
  const host = installHost();
  const access = parsed<Ns5AccessArtifact>(host.read(accessFile(MODULE)));
  access.grants[0].disclosure = { mode: 'fieldsOnly', description: 'Title and checklist.', allowedFields: ['Tarefa.titulo', 'Tarefa.details.checklist'] };
  host.write(accessFile(MODULE), renderDefsSource(accessFile(MODULE), `${MODULE}Access`, access, 'Ns5AccessArtifact'));
  const repaired = await repairEntity(host, { dropChecklist: true });
  assert.deepEqual(planIds(repaired), ['access60-review1']);
  assert.match(String(statusOf(repaired).traceMsg), /joined the round: access60$/);
  const feedback = String(promptOf(addedSteps(repaired)[0]).gateFeedback);
  assert.match(feedback, /^The repairs of this round made the checks below fail\. [\s\S]+Tarefa\.details\.checklist/);
});

void test('l4_p4_429: a rule the catalog already has calls no one', async () => {
  const host = installHost();
  const file = rulesFile(MODULE);
  host.write(file, renderDefsSource(file, `${MODULE}Rules`,
    { schemaVersion: '2026-09-16-ns5-rules-v2', moduleName: MODULE, rules: { [RULE]: RULE_TEXT } }, 'Ns5RulesArtifactV2'));
  const repaired = await repairEntity(host, { transition: true });
  assert.deepEqual(planIds(repaired), ['review72-done']);
  assert.equal((await readNs5ReviewRepairState(MODULE))?.reverted, undefined);
});

void test('l4_p4_429: when rules40 does not write the id asked for, the round is undone', async () => {
  const host = installHost();
  const entityBefore = host.read(ontologyEntityFile(MODULE, 'Tarefa'));
  const rulesBefore = host.read(rulesFile(MODULE));
  const [owner] = addedSteps(await repairEntity(host, { transition: true }));
  const ended = await runScheduled(owner, rulesAnswer('anotherId'));
  assert.deepEqual(planIds(ended), ['review72-done']);
  assert.match(String((await readNs5ReviewRepairState(MODULE))?.reverted), new RegExp(`Unknown rule ${RULE}`));
  assert.equal(host.read(ontologyEntityFile(MODULE, 'Tarefa')), entityBefore);
  assert.equal(host.read(rulesFile(MODULE)), rulesBefore);
});

void test('l4_p4_429: the same I4 found before the reading goes to rules40, one finding for the two places', async () => {
  const host = installHost();
  citeOnTarefa(host, { transition: true, rules: true });
  const first = await after(answer({ findings: [] }));
  assert.equal(statusOf(first).traceMsg, 'review72 findings: 0; checks: 1; repairs: rules40');
  assert.deepEqual(planIds(first), ['rules40-review1']);
  const [owner] = addedSteps(first);
  assert.ok(String(promptOf(owner).gateFeedback)
    .includes(`Change (rules): ${MISSING}\n- ruleId \`${RULE}\`, entity Tarefa, transition arquivar: Archive the task.`));
  const ended = await runScheduled(owner, rulesAnswer(RULE));
  assert.deepEqual(planIds(ended), ['review72-done']);
  assert.equal((await readNs5ReviewRepairState(MODULE))?.reverted, undefined);
  assert.deepEqual(await readNs5ReviewOracleFindings(MODULE), []);
});

// --- l4_p4_433: a role nobody gives anyone ---

const NOBODY = 'Say who registers one and how: when it is a person who already signs in to the organization, registering is choosing that person among its users.';

/** An invented role of the module, chosen on a task through a link; it keeps no field of the module. */
function addRevisor(host: Host, required = false): void {
  const file = ontologyEntityFile(MODULE, 'Revisor');
  host.write(file, renderDefsSource(file, `${MODULE}EntityRevisor`, {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1', moduleName: MODULE, entityId: 'Revisor', title: 'Revisor',
    description: 'The user of the organization who reviews a task.', displayField: 'details.identification.name',
    kind: 'role', subtype: 'Person', roleTag: `${MODULE}.Revisor`, source: '/_102034_/l4/ontology/mdm.defs.ts',
    relationships: {}, capabilities: { 'locate.users': 'Lists the users who review.' }, rules: [],
    record: { fields: {
      id: { type: 'uuid', required: true, indexed: true, filledBy: 'platform' },
      version: { type: 'integer', required: true, filledBy: 'platform' },
      details: { type: 'object', required: true, fields: {
        identification: { type: 'object', owner: 'platform', fields: { name: { type: 'string', required: true } } },
        [MODULE]: { type: 'object', owner: 'module', fields: {} },
      } },
    } },
  }, 'Ns5OntologyEntityV3'));
  const index = parsed<{ entities: object[]; relationships: object[] }>(host.read(ontologyIndexFile(MODULE)));
  index.entities.push({ entityId: 'Revisor', kind: 'role', subtype: 'Person' });
  index.relationships.push({
    relationshipId: 'revisorTarefas', from: 'Revisor', to: 'Tarefa', type: 'oneToMany', required, mode: 'fk',
    field: 'Tarefa.responsavelId', description: 'Who reviews the task.',
  });
  host.write(ontologyIndexFile(MODULE), renderDefsSource(ontologyIndexFile(MODULE), `${MODULE}OntologyIndex`, index, 'Ns5OntologyIndexV3'));
  const access = parsed<Ns5AccessArtifact>(host.read(accessFile(MODULE)));
  for (const grant of access.grants) grant.entityRefs.push('Revisor');
  host.write(accessFile(MODULE), renderDefsSource(accessFile(MODULE), `${MODULE}Access`, access, 'Ns5AccessArtifact'));
}

const nobodyFindings = async () => (await readNs5ReviewOracleFindings(MODULE)).filter(item => item.change === NOBODY);

function addStepToJourney(host: Host, journeyId: string, step: Ns5JourneyStep): void {
  const file = journeyFile(MODULE, journeyId);
  const journey = parsed<Ns5JourneyArtifact>(host.read(file));
  journey.business.steps.push(step);
  host.write(file, renderDefsSource(file, `${journeyId}Journey`, journey, 'Ns5JourneyArtifact'));
}

const REGISTER: Ns5JourneyStep = {
  stepId: 'chooseRevisor', kind: 'act', entity: 'Revisor', effect: 'create', title: 'Choose', description: 'Choose the person among the users.',
};

void test('l4_p4_433: a role chosen through an optional link that nobody gives goes to journeys20, and a new journey closes it', async () => {
  const host = installHost();
  addRevisor(host);
  assert.deepEqual(await readNs5ReviewOracleFindings(MODULE), [{
    kind: 'gap',
    text: 'No act makes anyone a `Revisor`, so there is nobody to choose.',
    refs: ['ontology.Revisor', 'journeys'],
    changeIn: ['journeys'],
    change: NOBODY,
  }]);
  const first = await after(answer({ findings: [] }));
  assert.equal(statusOf(first).traceMsg, 'review72 findings: 0; checks: 1; repairs: journeys20');
  const [owner] = addedSteps(first);
  assert.deepEqual(promptOf(owner).reviewJourneys, []);
  const feedback = String(promptOf(owner).gateFeedback);
  assert.match(feedback, /No act makes anyone a `Revisor`/);
  assert.match(feedback, /Stays: ontology\.Revisor = /);
  assert.ok(feedback.includes(`Change (journeys): ${NOBODY}`));

  const { business } = parsed<Ns5JourneyArtifact>(host.read(journeyFile(MODULE, 'manterListas')));
  const added = { journeyId: 'manterRevisores', business: { ...business, steps: [REGISTER] } };
  const ended = await runScheduled(owner, { journeys: [added] });
  assert.deepEqual(planIds(ended), ['review72-done']);
  assert.deepEqual((await readNs5ReviewRepairState(MODULE))?.rejected, []);
  assert.equal((await readNs5ReviewRepairState(MODULE))?.reverted, undefined);
  assert.deepEqual(await nobodyFindings(), []);
});

void test('l4_p4_433: the journeys that cite the role are the ones to change; a repair that gives it to no one fails nothing', async () => {
  const host = installHost();
  addRevisor(host);
  addStepToJourney(host, 'manterListas', { stepId: 'seeRevisor', kind: 'inspect', entity: 'Revisor', title: 'See', description: 'See who reviews.' });
  assert.deepEqual((await nobodyFindings()).map(item => item.changeIn), [['journeys.manterListas']]);
  const [owner] = addedSteps(await after(answer({ findings: [] })));
  const journey = parsed<Ns5JourneyArtifact>(host.read(journeyFile(MODULE, 'manterListas')));
  const ended = await runScheduled(owner, { journeys: [journey] });
  assert.deepEqual(planIds(ended), ['review72-done']);
  assert.equal((await readNs5ReviewRepairState(MODULE))?.reverted, undefined);
  assert.equal((await nobodyFindings()).length, 1);
});

void test('l4_p4_433: a role with an act, attached by a required link or that arrives from outside is not a finding', async () => {
  const acted = installHost();
  addRevisor(acted);
  addStepToJourney(acted, 'manterListas', REGISTER);
  assert.deepEqual(await nobodyFindings(), []);

  const attached = installHost();
  addRevisor(attached, true);
  assert.deepEqual(await nobodyFindings(), []);

  const arriving = installHost();
  addRevisor(arriving);
  const integration = parsed<Record<string, unknown>>(arriving.read(integrationFile(MODULE)));
  integration.inbound = [{ id: 'reviewerHired', from: 'people', event: 'reviewerHired', description: 'A reviewer arrives.', entityRefs: ['Revisor'], writes: ['Revisor'], effect: 'create' }];
  arriving.write(integrationFile(MODULE), renderDefsSource(integrationFile(MODULE), `${MODULE}Integration`, integration, 'Ns5IntegrationArtifact'));
  assert.deepEqual(await nobodyFindings(), []);
});

// --- l4_p4_443: a journeys repair after `Ontology · settings` leaves the settings journeys as they are ---

const SETTINGS = 'settingsGestor';

/** The journey and the index line as the settings stage of ontology30 writes them: after the business ones. */
function addSettingsJourney(host: Host, extra: Ns5JourneyStep[] = []): { file: string; line: string; index: string } {
  const step = (stepId: string, kind: 'inspect' | 'act', effect?: 'create' | 'update'): Ns5JourneyStep => ({
    stepId, kind, entity: 'Lista', ...(effect ? { effect } : {}), title: stepId, description: `The manager does ${stepId}.`,
  });
  const journey: Ns5JourneyArtifact = {
    schemaVersion: '2026-09-10-ns5-journey-v1',
    journeyId: SETTINGS,
    group: 'settings',
    tables: [{ entity: 'Lista', maintenance: 'CRUD', without: [{ operation: 'delete', why: 'A list is only retired.' }] }],
    business: {
      actorRef: 'gestor', title: 'Keep the lists', goal: 'The lists are up to date.', entry: { mode: 'coldStart' },
      steps: [step('seeLista', 'inspect'), step('createLista', 'act', 'create'), step('changeLista', 'act', 'update'), ...extra],
      outcome: { statement: 'The lists are kept.', evidence: ['The current list of lists.'] },
    },
  };
  const file = journeyFile(MODULE, SETTINGS);
  host.write(file, renderDefsSource(file, `${SETTINGS}Journey`, journey, 'Ns5JourneyArtifact'));
  const indexFile = journeyIndexFile(MODULE);
  const index = parsed<Ns5JourneyIndexArtifact>(host.read(indexFile));
  index.journeys.push({ journeyId: SETTINGS, actorRef: 'gestor', title: journey.business.title });
  host.write(indexFile, renderDefsSource(indexFile, `${MODULE}JourneyIndex`, index, 'Ns5JourneyIndexArtifact'));
  const source = host.read(indexFile);
  return { file: host.read(file), line: indexLine(source, SETTINGS), index: source };
}

/** The lines of one journey in the index file, braces included. */
function indexLine(source: string, journeyId: string): string {
  const lines = new RegExp(`\\{[^{}]*"journeyId": "${journeyId}"[^{}]*\\}`, 'g');
  const found = source.match(lines) || [];
  assert.equal(found.length, 1, `${journeyId} has one line in the index`);
  return found[0];
}

function assertSettingsKept(host: Host, kept: { file: string; line: string }): void {
  assert.equal(host.alive(journeyFile(MODULE, SETTINGS)), true, 'the settings journey is not removed');
  assert.equal(host.read(journeyFile(MODULE, SETTINGS)), kept.file);
  assert.equal(indexLine(host.read(journeyIndexFile(MODULE)), SETTINGS), kept.line);
}

const businessOnDisk = (host: Host) => JOURNEYS.map(id => parsed<Ns5JourneyArtifact>(host.read(journeyFile(MODULE, id))));

const reviewWarnings = (report: Ns5FinalizeReport) => report.warnings
  .filter(issue => issue.code === NS5_FINALIZE_REVIEW_FINDING).map(issue => issue.message);

void test('l4_p4_443: a judge35 journeys repair keeps the settings journey and its index line', async () => {
  const host = installHost();
  const kept = addSettingsJourney(host);
  const owner = planNs5JudgeRepairSteps(MODULE, 1, 'Write the missing journey.').repair;
  const business = businessOnDisk(host);

  await runScheduled(owner, { journeys: business });
  assertSettingsKept(host, kept);
  assert.equal(host.read(journeyIndexFile(MODULE)), kept.index);

  const added = { ...business[0], journeyId: 'addedByJudge', business: { ...business[0].business, title: 'Added', steps: [
    { stepId: 'look', kind: 'inspect', entity: 'Lista', title: 'Look', description: 'Look at the list.' },
  ] } };
  // A journey the model names like a settings one is not written over it: it never saw that journey.
  const clash = { ...added, journeyId: SETTINGS };
  await runScheduled(owner, { journeys: [...business, added, clash] });
  assertSettingsKept(host, kept);
  assert.deepEqual(parsed<Ns5JourneyIndexArtifact>(host.read(journeyIndexFile(MODULE))).journeys.map(entry => entry.journeyId),
    [...JOURNEYS, 'addedByJudge', SETTINGS]);
});

void test('l4_p4_443: the transport retry of a judge35 repair keeps the settings journey too', async () => {
  const host = installHost();
  const kept = addSettingsJourney(host);
  const owner = planNs5JudgeRepairSteps(MODULE, 1, 'Write the missing journey.').repair;
  const retry = await runScheduled(owner, 'no tool result');
  assert.deepEqual(planIds(retry), ['journeys20-transport-1']);
  await runScheduled(addedSteps(retry)[0], { journeys: businessOnDisk(host) });
  assertSettingsKept(host, kept);
  assert.equal(host.read(journeyIndexFile(MODULE)), kept.index);
});

void test('l4_p4_443: a review72 repair of a business journey leaves the settings file byte for byte', async () => {
  const host = installHost();
  const kept = addSettingsJourney(host);
  const places = ['journeys.criarTarefa.criar'];
  const [owner] = addedSteps(await after(answer({ findings: [{ ...GRANT_FINDING, refs: places, changeIn: places }] })));
  await runScheduled(owner, { journeys: [businessOnDisk(host)[0]] });
  assertSettingsKept(host, kept);
  assert.equal(host.read(journeyIndexFile(MODULE)), kept.index);
});

void test('l4_p4_443: a review72 journeys repair keeps the group and the tables of the settings journey', async () => {
  const host = installHost();
  const kept = addSettingsJourney(host);
  const places = ['journeys.criarTarefa.criar', `journeys.${SETTINGS}.createLista`];
  const finding = { ...GRANT_FINDING, text: 'Both ways of creating are wrong.', refs: places, changeIn: places };
  const [owner] = addedSteps(await after(answer({ findings: [finding] })));
  assert.deepEqual(promptOf(owner).reviewJourneys, ['criarTarefa']);
  const feedback = String(promptOf(owner).gateFeedback);
  assert.match(feedback, /answer with only these journeys, each one whole: criarTarefa\./);
  assert.match(feedback, /Change \(journeys\.criarTarefa\.criar\)/);

  const cited = businessOnDisk(host)[0];
  const ended = await runScheduled(owner, { journeys: [{ ...cited, business: { ...cited.business, goal: 'Said by the repair.' } }] });
  assert.deepEqual(planIds(ended), ['review72-done']);
  assert.equal((await readNs5ReviewRepairState(MODULE))?.reverted, undefined);
  assert.equal(businessOnDisk(host)[0].business.goal, 'Said by the repair.');
  assertSettingsKept(host, kept);
  assert.equal(host.read(journeyIndexFile(MODULE)), kept.index);
  // The settings part is still a warning, with the text of the finding.
  assert.deepEqual(reviewWarnings(await finalizeReport(host)), [`contradiction: ${finding.text} | ${finding.change}`]);
});

void test('l4_p4_443: a finding about a settings journey alone calls no one and is a warning', async () => {
  const host = installHost();
  const kept = addSettingsJourney(host);
  const places = [`journeys.${SETTINGS}`];
  const finding = { ...GRANT_FINDING, text: 'The manager cannot merge two lists.', refs: places, changeIn: places };
  const intents = await after(answer({ findings: [finding] }));
  assert.deepEqual(planIds(intents), ['review72-done']);
  assert.equal(host.pipeline().steps.review72?.status, 'approved');
  assertSettingsKept(host, kept);
  assert.equal(host.read(journeyIndexFile(MODULE)), kept.index);
  const report = await finalizeReport(host);
  assert.equal(report.finalStatus, 'passed');
  assert.deepEqual(reviewWarnings(report), [`contradiction: ${finding.text} | ${finding.change}`]);
});

void test('l4_p4_443: the table part of a settings finding goes to its owner as usual', async () => {
  const host = installHost();
  addSettingsJourney(host);
  const places = [`journeys.${SETTINGS}.createLista`, 'access.membroTarefas'];
  const finding = { ...GRANT_FINDING, refs: places, changeIn: places };
  const [owner, ...others] = addedSteps(await after(answer({ findings: [finding] })));
  assert.equal(others.length, 0);
  assert.equal(owner.planning?.planId, 'access60-review1');
  assert.match(String(promptOf(owner).gateFeedback), /Change \(access\.membroTarefas\): /);
  assert.deepEqual((await readNs5ReviewLeftovers(MODULE)).map(item => item.text), [finding.text]);
});

void test('l4_p4_443: a check that fails on a settings journey is a warning, with no reading too', async () => {
  const host = installHost();
  const kept = addSettingsJourney(host, [
    { stepId: 'passLista', kind: 'handoff', entity: 'Lista', handoffTo: 'ninguem', title: 'Pass', description: 'Passed on.' },
  ]);
  const intents = await after('no tool result', { transportAttempt: 1 });
  assert.deepEqual(planIds(intents), ['review72-done']);
  assertSettingsKept(host, kept);
  const left = await readNs5ReviewLeftovers(MODULE);
  assert.deepEqual(left.map(item => item.changeIn), [[`journeys.${SETTINGS}.passLista`]]);
  assert.match(left[0].text, /NS5_FINALIZE_I1 journeys\.settingsGestor/);
});
