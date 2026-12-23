/// <mls fileReference="_102035_/l2/agentNewSolution5/ns5ModuleResearch.test.ts" enhancement="_blank"/>

// `module.defs.ts` carries the research of operation15. It survives the steps that rewrite the file,
// and no NS5 request to the LLM changes because of it.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { createAgent } from '/_102035_/l2/agentNewSolution5/agentNewSolution5.js';
import { NS5_STEP_HOOKS } from '/_102035_/l2/agentNewSolution5/helpers/ns5Dispatch.js';
import {
  accessFile,
  agentFile,
  draftFile,
  integrationFile,
  journeyFile,
  journeyIndexFile,
  moduleFile,
  ontologyEntityFile,
  ontologyIndexFile,
  pipelineFile,
  readDefsJson,
  renderDefsSource,
  rulesFile,
  workflowsFile,
  type Ns5FileInfo,
} from '/_102035_/l2/solution/fs.js';
import { applyNs5ModuleDetails } from '/_102035_/l2/solution/gates/ontology30/contracts.js';
import { extractNs4ClassicJsonObject } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';
import type { Ns5AccessArtifact, Ns5ModuleArtifact, Ns5PipelineStepState, Ns5StepId } from '/_102035_/l2/solution/types.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.join(HERE, '../solution/fixtures/finalize80/tarefas');
const MODULE = 'tarefas';
const JOURNEYS = ['criarTarefa', 'executarTarefa', 'revisarTarefa', 'manterTarefa', 'gerenciarTarefas', 'manterListas'];
const AGENT = { agentName: 'agentNewSolution5' } as IAgentMeta;
const RESEARCH: NonNullable<Ns5ModuleArtifact['research']> = {
  description: ['RESEARCH_DESCRIPTION (assumption)', '', 'RESEARCH_SECOND_PARAGRAPH.'],
  notRequested: ['RESEARCH_NOT_REQUESTED'],
  sources: [{ title: 'RESEARCH_SOURCE', url: 'https://example.com/research' }],
};

function fixture(name: string): string {
  return readFileSync(path.join(FIXTURE, name), 'utf8');
}

function parsed<T>(source: string): T {
  return JSON.parse(extractNs4ClassicJsonObject(source) || '') as T;
}

/** A finished module on an in-memory host, with every prompt and schema of the agent. */
function install(research?: Ns5ModuleArtifact['research']): void {
  const store: Record<string, string> = {};
  const files: Record<string, any> = {};
  const keyOf = (info: { project?: number; level?: number; folder?: string; shortName?: string; extension?: string }) =>
    [info.project, info.level, info.folder, info.shortName, info.extension].join('|');
  const entry = (info: Ns5FileInfo) => files[keyOf(info)] = {
    ...info,
    status: 'changed',
    getValueInfo: async () => ({ content: store[keyOf(info)] }),
    getContent: async () => store[keyOf(info)],
  };
  const write = (info: Ns5FileInfo, content: string) => {
    entry(info);
    store[keyOf(info)] = content;
  };
  (globalThis as any).mls = {
    actualProject: 102047,
    events: { addEventListener() { /* noop */ }, removeEventListener() { /* noop */ }, dispatch() { /* noop */ }, fireFileAction() { /* noop */ } },
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: Ns5FileInfo) => entry(info),
      localStor: { setContent: async (file: Ns5FileInfo, value: { content: string }) => { store[keyOf(file)] = value.content; } },
    },
    l5: { getProjectDependencies: () => [] },
    editor: { models: {}, getKeyModel: () => '', deleteModels() { /* noop */ } },
  };

  for (const name of readdirSync(HERE, { recursive: true, encoding: 'utf8' })) {
    const extension = path.extname(name);
    if (extension !== '.md' && extension !== '.json') continue;
    const folder = path.dirname(name).split(path.sep).join('/');
    write(agentFile(folder === '.' ? '' : folder, path.basename(name, extension), extension), readFileSync(path.join(HERE, name), 'utf8'));
  }
  const moduleArtifact: Ns5ModuleArtifact = { ...parsed<Ns5ModuleArtifact>(fixture('module.defs.ts')), ...(research ? { research } : {}) };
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
  write(draftFile(MODULE, 'ontology30-plan'), JSON.stringify({
    moduleName: MODULE,
    businessDomain: 'tasks',
    entities: parsed<{ entities: unknown[] }>(fixture('ontology/index.defs.ts')).entities,
    relationships: [],
  }));
  const done: Ns5PipelineStepState = { status: 'approved', updatedAt: '2026-12-22T00:00:00.000Z', compile: { status: 'clean', files: 1 } };
  // A system actor is an integration signal: without one integration70 asks nothing.
  const actors = [
    ...parsed<Ns5AccessArtifact>(fixture('access.defs.ts')).actors,
    { actorId: 'gateway', kind: 'system' as const, origin: 'named' as const, title: 'Gateway', description: 'Sends the records.' },
  ];
  const steps: Partial<Record<Ns5StepId, Ns5PipelineStepState>> = {
    module10: { ...done, actors }, operation15: done, journeys20: done,
    workflows50: done, ontology30: done, judge35: done, rules40: done, access60: done, integration70: done, review72: done,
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
}

async function hook(
  stepId: Ns5StepId,
  kind: 'before' | 'after',
  args?: string,
  payload?: unknown,
): Promise<mls.msg.AgentIntent[]> {
  const step = {
    type: 'agent',
    stepId: 2,
    status: 'running',
    nextSteps: [],
    prompt: JSON.stringify({ planId: stepId, moduleName: MODULE }),
    interaction: payload === undefined ? null : { input: [], payload: [payload] },
  } as unknown as mls.msg.AIAgentStep;
  const root = { type: 'agent', stepId: 1, status: 'running', nextSteps: [step] } as unknown as mls.msg.AIAgentStep;
  const context = {
    message: { orderAt: 'msg-1', threadId: 'thread-1', content: '' },
    task: { PK: 'task-1', iaCompressed: { nextSteps: [root], longMemory: { moduleName: MODULE } } },
  } as unknown as mls.msg.ExecutionContext;
  const hooks = NS5_STEP_HOOKS[stepId]!;
  return kind === 'before'
    ? hooks.beforePromptStep!(AGENT, context, root, step, 1, args)
    : hooks.afterPromptStep!(AGENT, context, root, step, 1);
}

async function requests(research?: Ns5ModuleArtifact['research']) {
  const calls: [Ns5StepId, string?][] = [
    ['module10'], ['operation15'], ['journeys20'], ['workflows50'], ['ontology30'], ['ontology30', 'entity:Tarefa'],
    ['judge35'], ['rules40'], ['access60'], ['integration70'], ['review72'], ['assumptions74'], ['onboarding75'],
  ];
  const sent: { call: string; system: string; human: string; tools: unknown }[] = [];
  for (const [stepId, args] of calls) {
    install(research);
    for (const intent of await hook(stepId, 'before', args)) {
      if (intent.type !== 'prompt_ready') continue;
      sent.push({ call: [stepId, args].filter(Boolean).join(' '), system: intent.systemPrompt || '', human: intent.humanPrompt || '', tools: intent.tools });
    }
  }
  return sent;
}

void test('the LLM request of every NS5 step is the same with and without the research', async () => {
  createAgent();
  const without = await requests();
  const withResearch = await requests(RESEARCH);
  // judge35 asks only when it has a candidate, and this module has none.
  assert.deepEqual(without.map(item => item.call), [
    'module10', 'operation15', 'journeys20', 'workflows50', 'ontology30', 'ontology30 entity:Tarefa',
    'rules40', 'access60', 'integration70', 'review72', 'assumptions74', 'onboarding75',
  ]);
  assert.deepEqual(withResearch, without);
});

void test('the research survives the module.details that ontology30 writes and removes', () => {
  const module = { ...parsed<Ns5ModuleArtifact>(fixture('module.defs.ts')), research: RESEARCH };
  const lifted = applyNs5ModuleDetails(module, { openByList: { title: 'Open by list', description: 'Count of open records.' } } as never);
  assert.deepEqual(lifted.research, RESEARCH);
  assert.deepEqual(applyNs5ModuleDetails(lifted, undefined).research, RESEARCH);
});

void test('the research survives the module.defs.ts that assumptions74 rewrites', async () => {
  install(RESEARCH);
  await hook('assumptions74', 'after', undefined, {
    assumptions: [{ text: 'Only the manager reviews.', origin: 'design', refs: ['access.grants'] }],
    stillOpen: [],
  });
  const written = await readDefsJson<Ns5ModuleArtifact>(moduleFile(MODULE));
  assert.ok(written?.assumptions, 'assumptions74 rewrote the file');
  assert.deepEqual(written?.research, RESEARCH);
});
