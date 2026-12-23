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
import {
  readNs5ReviewLeftovers,
  readNs5ReviewRepairState,
  runNs5ReviewOwnerHook,
} from '/_102035_/l2/agentNewSolution5/steps/review72/repair.js';
import {
  afterNs5ReviewPromptStep,
  beforeNs5ReviewPromptStep,
  readNs5ReviewSources,
} from '/_102035_/l2/agentNewSolution5/steps/review72/agentNs5Review.js';
import {
  checkNs5Review,
  ns5ReviewRefIssue,
  planNs5ReviewTasks,
  type Ns5ReviewDraft,
  type Ns5ReviewSources,
} from '/_102035_/l2/agentNewSolution5/steps/review72/contracts.js';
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
  NS5_FINALIZE_REVIEW_FINDING,
  type Ns5FinalizeReport,
} from '/_102035_/l2/solution/gates/finalize80/contracts.js';
import type {
  Ns5AccessArtifact,
  Ns5IntegrationArtifact,
  Ns5JourneyArtifact,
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

function retryArgs(intents: mls.msg.AgentIntent[]): { repairAttempt?: number; transportAttempt?: number; gateFeedback?: string } {
  const [added] = addedSteps(intents);
  return JSON.parse(String((added as mls.msg.AIAgentStep).prompt));
}

const ASSUMPTION = { text: 'Only the manager reviews.', origin: 'design', refs: ['access.gestorTarefas', 'journeys.criarTarefa.criar'] };
const FINDING = {
  kind: 'contradiction', text: 'Who cancels differs.', refs: ['access.membroTarefas', 'ontology.Tarefa.transitions.cancelar'],
  stays: 'ontology.Tarefa.transitions.cancelar', change: 'The grant says who cancels.',
};

function answer(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { assumptions: [ASSUMPTION], findings: [FINDING], ...extra };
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
  assert.match(String(ready.systemPrompt), /<!-- modelType: reasoning -->\n<!-- reasoningEffort: high -->/);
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

void test('the gate asks for a ref on every item, a stays among them or request, and request on a gap', async () => {
  const sources = await sourcesOf();
  const passed = checkNs5Review(sources, answer({
    findings: [FINDING, { ...FINDING, stays: 'request' }, { ...FINDING, kind: 'gap', stays: 'request' }],
  }));
  assert.deepEqual(passed.issues, []);
  assert.deepEqual(passed.assumptions, [{ id: 'a1', ...ASSUMPTION }]);
  assert.equal(passed.findings.length, 3);

  const rejected = checkNs5Review(sources, answer({
    assumptions: [{ ...ASSUMPTION, refs: [] }],
    findings: [{ ...FINDING, stays: 'access.gestorTarefas' }, { ...FINDING, kind: 'gap' }],
  }));
  assert.deepEqual(rejected.issues, [
    'assumptions[0].refs must have at least one place of the design',
    'findings[0].stays "access.gestorTarefas" must be one of its refs, or request',
    'findings[1].stays of a gap is request',
  ]);
  assert.deepEqual([rejected.assumptions, rejected.findings], [[], []]);
});

void test('review72 writes the assumptions on the module, keeps its details, and leaves the findings on the draft', async () => {
  const host = installHost();
  const accessBefore = host.read(accessFile(MODULE));
  const moduleBefore = parsed<Ns5ModuleArtifact>(host.read(moduleFile(MODULE)));

  const settled = { ...FINDING, refs: [FINDING.stays] };
  const intents = await after(answer({ findings: [settled] }));
  assert.equal(statusOf(intents).status, 'completed');
  assert.match(String(statusOf(intents).traceMsg), /review72 approved: .*; assumptions: 1; findings: 1$/);
  assert.equal(addedSteps(intents)[0].planning?.planId, 'review72-done');

  assert.deepEqual(parsed<Ns5ModuleArtifact>(host.read(moduleFile(MODULE))), { ...moduleBefore, assumptions: [{ id: 'a1', ...ASSUMPTION }] });
  assert.equal(host.read(accessFile(MODULE)), accessBefore);
  const draft = JSON.parse(host.read(draftFile(MODULE, 'review72'))) as Ns5ReviewDraft;
  assert.deepEqual(draft.findings, [settled]);
  const state = host.pipeline().steps.review72;
  assert.equal(state?.status, 'approved');
  assert.equal(state?.compile?.status, 'clean');
  assert.equal(state?.skipReason, undefined);
});

void test('review72 writes empty lists', async () => {
  const host = installHost();
  await after({ assumptions: [], findings: [] });
  assert.deepEqual(parsed<Ns5ModuleArtifact>(host.read(moduleFile(MODULE))).assumptions, []);
});

void test('review72 sends a missing place back once with the answer, then skips and leaves the module as it was', async () => {
  const host = installHost();
  const moduleBefore = host.read(moduleFile(MODULE));
  const wrong = answer({ assumptions: [{ ...ASSUMPTION, refs: ['access.other'] }] });

  const first = await after(wrong);
  const args = retryArgs(first);
  assert.equal(args.repairAttempt, 1);
  assert.equal(args.gateFeedback, 'assumptions[0].refs[0] "access.other": there is no grant other');
  assert.equal(host.pipeline().steps.review72?.status, 'running');
  const [ready] = await before({ repairAttempt: 1, gateFeedback: args.gateFeedback }) as [mls.msg.AgentIntentPromptReady];
  assert.match(String(ready.humanPrompt), /## Deterministic repair required\nassumptions\[0\]\.refs\[0\] "access\.other"/);
  assert.ok(String(ready.humanPrompt).endsWith(`## Current draft; keep unrelated items\n${JSON.stringify(wrong)}`));

  const second = await after(wrong, { repairAttempt: 1 });
  assert.match(String(statusOf(second).traceMsg), /review72 skipped: assumptions\[0\]\.refs\[0\]/);
  assert.equal(addedSteps(second)[0].planning?.planId, 'review72-done');
  assert.equal(host.pipeline().steps.review72?.status, 'approved');
  assert.match(String(host.pipeline().steps.review72?.skipReason), /there is no grant other/);
  assert.equal(host.read(moduleFile(MODULE)), moduleBefore);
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
  stays: 'request', change: 'The grant says the same as the journeys.',
};

/** Runs a scheduled step as the agent does, through the review wrapper. */
function runScheduled(step: mls.msg.AIPayload, payload: unknown) {
  const agentStep = step as mls.msg.AIAgentStep;
  const stepId = String(agentStep.planning?.planId || '').split('-')[0] as Ns5StepId;
  const hook = NS5_STEP_HOOKS[stepId]!.afterPromptStep!;
  const running = { ...agentStep, stepId: 500, interaction: { input: [], payload: [payload] } } as unknown as mls.msg.AIAgentStep;
  const root = { type: 'agent', stepId: 1, status: 'waiting_human_input', nextSteps: [running, ...anchors()] } as unknown as mls.msg.AIAgentStep;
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

void test('a finding about a grant goes back to access60, and review72 reads again when it ends', async () => {
  const host = installHost();
  const first = await after(answer({ findings: [GRANT_FINDING] }));
  assert.deepEqual(planIds(first), ['access60-review1']);
  assert.match(String(statusOf(first).traceMsg), /repair round 1: access60$/);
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
  assert.deepEqual(planIds(ended), ['review72-review1'], 'and no second access60-done');
  assert.equal(parsed<Ns5AccessArtifact>(host.read(accessFile(MODULE))).grants[0].description, 'Says what the journeys say.');

  const again = await after({ assumptions: [], findings: [] }, { reviewRound: 1 });
  assert.deepEqual(planIds(again), ['review72-done']);
  assert.equal(host.pipeline().steps.review72?.status, 'approved');
  assert.deepEqual(parsed<Ns5ModuleArtifact>(host.read(moduleFile(MODULE))).assumptions, [], 'the last reading is the one written');
  assert.deepEqual(await readNs5ReviewLeftovers(MODULE), []);
});

void test('two owners run one after the other, in the order of NS5', async () => {
  const host = installHost();
  const both = { ...GRANT_FINDING, refs: ['access.membroTarefas', 'journeys.criarTarefa.criar'] };
  const tasks = planNs5ReviewTasks((await readNs5ReviewSources(MODULE)).sources, [both as never]);
  assert.deepEqual(tasks.map(task => task.owner), ['journeys20', 'access60']);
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
  assert.deepEqual(planIds(last), ['review72-review1']);
  assert.equal(last.filter(intent => intent.type === 'update-status').length, 1, 'no sibling is drained');
  assert.equal(statusOf(last).status, 'completed');
  assert.match(String(statusOf(last).traceMsg), /access60 repair rejected, previous files restored/);
  assert.equal(moduleStatus(), 'approved');
  assert.deepEqual((await readNs5ReviewLeftovers(MODULE)).map(item => item.text), [GRANT_FINDING.text]);
});

void test('a refused journeys repair takes the added file away, puts the others back, and the next owner runs', async () => {
  const host = installHost();
  const both = { ...GRANT_FINDING, refs: ['access.membroTarefas', 'journeys.criarTarefa.criar'] };
  const first = await after(answer({ findings: [both] }));
  const indexBefore = host.read(journeyIndexFile(MODULE));
  const journeysBefore = JOURNEYS.map(id => host.read(journeyFile(MODULE, id)));
  const journeys = JOURNEYS.map(id => parsed<Ns5JourneyArtifact>(host.read(journeyFile(MODULE, id))));
  const added = { ...journeys[0], journeyId: 'addedByRepair', business: { ...journeys[0].business, goal: REFUSED_BY_COMPILER } };

  let step = addedSteps(first)[0];
  let last: mls.msg.AgentIntent[] = [];
  for (let attempt = 0; attempt < 3; attempt += 1) {
    last = await runScheduled(step, { journeys: [...journeys, added] });
    step = addedSteps(last)[0];
  }

  assert.deepEqual(planIds(last), ['access60-review1']);
  assert.match(String(statusOf(last).traceMsg), /journeys20 repair rejected/);
  assert.equal(host.read(journeyIndexFile(MODULE)), indexBefore);
  assert.deepEqual(JOURNEYS.map(id => host.read(journeyFile(MODULE, id))), journeysBefore);
  assert.equal(host.alive(journeyFile(MODULE, 'addedByRepair')), false);
});

void test('a third repair round does not happen: what is left goes to the finalize report', async () => {
  const host = installHost();
  await after(answer({ findings: [GRANT_FINDING] }));
  const third = await after(answer({ findings: [GRANT_FINDING] }), { reviewRound: 2 });
  assert.deepEqual(planIds(third), ['review72-done']);
  assert.equal(host.pipeline().steps.review72?.status, 'approved');

  const pipeline = host.pipeline();
  pipeline.steps.onboarding75 = { status: 'approved', updatedAt: '2026-12-22T00:00:00.000Z', skipReason: 'not in this test' };
  host.write(pipelineFile(MODULE), JSON.stringify(pipeline));
  const { context, root, step } = taskOf();
  await beforeNs5FinalizePromptStep(AGENT, context, root, step, 1);
  const report = JSON.parse(host.read(finalizeReportFile(MODULE))) as Ns5FinalizeReport;
  assert.equal(report.finalStatus, 'passed');
  assert.deepEqual(report.warnings.filter(issue => issue.code === NS5_FINALIZE_REVIEW_FINDING).map(issue => [issue.path, issue.message]), [
    ['access.membroTarefas', `contradiction: ${GRANT_FINDING.text} | ${GRANT_FINDING.change}`],
  ]);
});

// --- a repair never fails the module ----------------------------------------

const JOURNEY_FINDING = { ...GRANT_FINDING, refs: ['journeys.criarTarefa.criar'] };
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
  assert.match(feedback, /^The repair of the journeys or processes made the checks below fail\./);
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

void test('a repair the oracle refuses after the rounds is undone whole, and the module finishes with the warnings', async () => {
  const host = installHost();
  const indexBefore = host.read(journeyIndexFile(MODULE));
  const journeysBefore = JOURNEYS.map(id => host.read(journeyFile(MODULE, id)));
  // No ontology30 plan draft here: the entity cannot join the round, and the net is what is left.
  const first = await after(answer({ findings: [JOURNEY_FINDING] }));
  const moduleBefore = host.read(moduleFile(MODULE));
  const ended = await runScheduled(addedSteps(first)[0], journeysWith(host, { effect: 'transition', transitionRef: 'arquivar' }));
  assert.deepEqual(planIds(ended), ['review72-review1']);

  const again = await after({ assumptions: [{ ...ASSUMPTION, text: 'Said on the second reading.' }], findings: [] }, { reviewRound: 1 });
  assert.deepEqual(planIds(again), ['review72-done']);
  assert.match(String(statusOf(again).traceMsg), /repairs undone: [^;]*Unknown transition arquivar on Tarefa/);
  assert.equal(host.read(journeyIndexFile(MODULE)), indexBefore);
  assert.deepEqual(JOURNEYS.map(id => host.read(journeyFile(MODULE, id))), journeysBefore);
  assert.equal(host.read(moduleFile(MODULE)), moduleBefore, 'the assumptions of the first reading');

  const report = await finalizeReport(host);
  assert.equal(report.finalStatus, 'passed');
  assert.equal(host.pipeline().status, 'complete');
  const warnings = report.warnings.filter(issue => issue.code === NS5_FINALIZE_REVIEW_FINDING);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0].message, /^contradiction: [^|]+\| [^|]+\| repairs undone: .*Unknown transition arquivar/);
});

void test('a reading that fails after a repair round undoes the repairs instead of failing the run', async () => {
  const host = installHost();
  const first = await after(answer({ findings: [GRANT_FINDING] }));
  const accessBefore = host.read(accessFile(MODULE));
  const judged = await runScheduled(addedSteps(first)[0], accessAnswer(host, 'Changed by the repair.'));
  await runScheduled(addedSteps(judged)[0], 'no tool result');
  host.remove(rulesFile(MODULE));

  const failed = await before({ reviewRound: 1 });
  assert.equal(statusOf(failed).status, 'completed');
  assert.deepEqual(planIds(failed), ['review72-done']);
  assert.equal(host.read(accessFile(MODULE)), accessBefore);
  assert.equal(host.alive(rulesFile(MODULE)), true);
  assert.match(String(host.pipeline().steps.review72?.skipReason), /cannot read l4\/tarefas\/rules\.defs\.ts/);
  assert.equal((await finalizeReport(host)).finalStatus, 'passed');
});

void test('a finding about an entity goes to that entity call of ontology30, from the file as it is now', async () => {
  const host = installHost();
  const finding = { ...GRANT_FINDING, refs: ['ontology.Tarefa.transitions.cancelar'] };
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
