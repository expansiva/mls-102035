/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/ontologyJudgeStages.test.ts" enhancement="_blank"/>

// l4_p4_442 s7a: code judge per table, then fix 1, judge 2, fix 2. No model.

import assert from 'node:assert/strict';
import test from 'node:test';

import { beforeNs5OntologyPromptStep, scheduleOntologyWave } from '/_102035_/l2/agentNewSolution5/steps/ontology30/agentNs5Ontology.js';
import { NS5_AGENT_NAME } from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import { hooksFor } from '/_102035_/l2/agentNewSolution5/helpers/ns5Dispatch.js';
import { ns5OntologyJudgeSelector } from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import { draftFile, journeyFile, journeyIndexFile, moduleFile, pipelineFile, readJson, workflowsFile } from '/_102035_/l2/solution/fs.js';
import type { Ns5OntologyV3PlanDraft } from '/_102035_/l2/solution/types.js';

const MODULE = 'oficinaRelogio';

function defs(name: string, value: unknown): string {
  return `export const ${name} = ${JSON.stringify(value, null, 2)} as const;\n\nexport default ${name};\n`;
}

function entity(entityId: string, displayField: string): Record<string, unknown> {
  return {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1', moduleName: MODULE, entityId, title: entityId, description: entityId,
    displayField, relationships: {}, capabilities: {}, rules: [], writer: 'journey', kind: 'entity', class: 'core',
    storage: { target: 'moduleDatabase', table: `oficinarelogio_${entityId.toLowerCase()}`, kind: 'relational' },
    record: {
      fields: {
        id: { type: 'uuid', required: true, derived: true, indexed: true, title: 'Id' },
        version: { type: 'integer', required: true, derived: true },
        name: { type: 'string', required: true, indexed: true, title: 'Nome' },
        details: { type: 'object', required: true, fields: {} },
      },
    },
  };
}

function install(display: Record<string, string>): void {
  const files: Record<string, { content: string; status: string; getValueInfo: () => Promise<{ content: string }>; getContent: () => Promise<string> }> = {};
  const keyOf = (info: { project?: number; level?: number; folder?: string; shortName?: string; extension?: string }) =>
    [info.project, info.level, info.folder, info.shortName, info.extension].join('|');
  mls.stor.getKeyToFile = keyOf as typeof mls.stor.getKeyToFile;
  mls.stor.files = files as unknown as typeof mls.stor.files;
  // l4_p4_463: the step writes log.json, a file that is not there before the run.
  mls.stor.addOrUpdateFile = (async (info: Parameters<typeof keyOf>[0]) => {
    const file = { ...info, content: '' as unknown, status: 'new', getValueInfo: async () => ({ content: file.content }), getContent: async () => file.content };
    (files as Record<string, unknown>)[keyOf(info)] = file;
    return file;
  }) as unknown as typeof mls.stor.addOrUpdateFile;
  mls.stor.localStor = {
    async setContent(file, payload) { (file as unknown as { content: string }).content = String(payload?.content ?? ''); },
  } as typeof mls.stor.localStor;
  const put = (info: Parameters<typeof keyOf>[0], content: string) => {
    const file = { content, status: 'changed', getValueInfo: async () => ({ content: file.content }), getContent: async () => file.content };
    files[keyOf(info)] = file;
  };
  put(moduleFile(MODULE), defs('oficinaRelogioModule', {
    schemaVersion: '2026-09-10-ns5-module-v2', moduleName: MODULE, title: 'Oficina', userLanguage: 'pt-BR',
    productLanguages: ['pt-BR'], defaultLanguage: 'pt-BR', sourcePrompt: 'conserto de relogios',
  }));
  put(pipelineFile(MODULE), JSON.stringify({
    schemaVersion: '2026-09-10-ns5-pipeline-v1', flowId: 'agentNewSolution5', moduleName: MODULE, status: 'running',
    steps: { module10: { status: 'approved', actors: [{ actorId: 'relojoeiro', kind: 'internal', origin: 'named', title: 'Relojoeiro', description: 'conserta' }] }, journeys20: { status: 'approved' }, workflows50: { status: 'approved' } },
    sourcePrompt: 'conserto de relogios', invocation: { module: MODULE },
  }));
  put(journeyIndexFile(MODULE), defs('oficinaRelogioJourneyIndex', {
    schemaVersion: '2026-09-10-ns5-journey-v1', moduleName: MODULE,
    journeys: [{ journeyId: 'registrar', actorRef: 'relojoeiro', title: 'Registrar' }],
  }));
  put(journeyFile(MODULE, 'registrar'), defs('registrarJourney', {
    schemaVersion: '2026-09-10-ns5-journey-v1', journeyId: 'registrar',
    business: {
      actorRef: 'relojoeiro', title: 'Registrar', goal: 'registrar', entry: { mode: 'coldStart' },
      steps: ['Maquina', 'Peca'].map(id => ({ stepId: `criar${id}`, kind: 'act', entity: id, effect: 'create', title: id, description: id })),
      outcome: { statement: 'registrado', evidence: ['registro'] },
    },
  }));
  put(workflowsFile(MODULE), defs('oficinaRelogioWorkflows', {
    schemaVersion: '2026-09-17-ns5-workflows-v3', moduleName: MODULE, processes: [], journeyDecisions: [],
  }));
  const planned = (entityId: string) => ({
    entityId, kind: 'entity', family: 'tdm', title: entityId, description: entityId, displayField: 'name', writer: 'journey',
    class: 'core', storage: { target: 'moduleDatabase', table: `oficinarelogio_${entityId.toLowerCase()}`, kind: 'relational' },
  });
  put(draftFile(MODULE, 'ontology30-plan'), JSON.stringify({
    moduleName: MODULE, businessDomain: 'Oficina', entities: [planned('Maquina'), planned('Peca')], relationships: [],
  }));
  for (const id of ['Maquina', 'Peca']) put(draftFile(MODULE, `ontology30-entity-${id}`), JSON.stringify({ entity: entity(id, display[id] || 'name') }));
}

function context(): mls.msg.ExecutionContext {
  const root = { type: 'agent', stepId: 1, status: 'running', nextSteps: [] } as mls.msg.AIAgentStep;
  return {
    message: { orderAt: '1', threadId: 'ontology-judge' },
    task: { PK: 'ontology-judge', iaCompressed: { longMemory: { moduleName: MODULE }, nextSteps: [root] } },
  } as mls.msg.ExecutionContext;
}

function titlesOf(intents: mls.msg.AgentIntent[]): string[] {
  return intents.filter(intent => intent.type === 'add-step').map(intent => String((intent as mls.msg.AgentIntentAddStep).step.stepTitle || ''));
}

function repairIds(intents: mls.msg.AgentIntent[]): string[] {
  const repair = intents.find(intent => intent.type === 'add-step' && intent.executionMode?.type === 'parallel' && String(intent.executionMode.args?.[0] || '').startsWith('entity:'));
  assert.ok(repair && repair.type === 'add-step');
  return (repair.executionMode?.args || []).map(arg => arg.slice('entity:'.length));
}

async function runFinalize(round: number): Promise<mls.msg.AgentIntent[]> {
  const parent = { type: 'agent', stepId: 1, status: 'running', nextSteps: [] } as mls.msg.AIAgentStep;
  const step = {
    type: 'agent', stepId: 2, status: 'running', nextSteps: [],
    prompt: JSON.stringify({ planId: 'ontology30', moduleName: MODULE, stage: 'finalize', entityRepairRound: round }),
  } as mls.msg.AIAgentStep;
  return beforeNs5OntologyPromptStep({} as never, context(), parent, step, 4, step.prompt);
}

async function runJudge(entityId: string): Promise<mls.msg.AgentIntent[]> {
  const parent = {
    type: 'agent', stepId: 26, status: 'in_progress', nextSteps: [],
    prompt: JSON.stringify({ planId: 'ontology30', moduleName: MODULE, stage: 'judge' }),
  } as mls.msg.AIAgentStep;
  const arg = `judge:${entityId}`;
  const child = { type: 'agent', stepId: 27, prompt: arg, nextSteps: [] } as mls.msg.AIAgentStep;
  return beforeNs5OntologyPromptStep({} as never, context(), parent, child, 3, arg);
}

async function wave(round: number, ids?: string[]): Promise<mls.msg.AgentIntent[]> {
  const plan = await readJson<Ns5OntologyV3PlanDraft>(draftFile(MODULE, 'ontology30-plan'));
  assert.ok(plan);
  return scheduleOntologyWave(context(), { stepId: 1 } as mls.msg.AIAgentStep, plan, round, ids);
}

void test('l4_p4_442 s7a: judge, fix 1, judge 2, fix 2; a passed table does not return', async () => {
  install({ Maquina: 'apelido', Peca: 'apelido' });
  const opened = await wave(0);
  assert.deepEqual(titlesOf(opened), [
    'Ontology · detail {{completed}}/{{total}}',
    'Ontology · judge',
  ]);
  const gate = opened.find(item => item.type === 'add-step' && item.step.stepTitle === 'Ontology · judge');
  assert.ok(gate && gate.type === 'add-step' && gate.step.type === 'agent');
  assert.equal(gate.step.interaction, null);
  assert.equal(gate.step.planning?.executionMode, 'sequential');
  assert.equal(gate.executionMode, undefined);
  const host = { type: 'agent', stepId: 1, status: 'running', nextSteps: [] } as mls.msg.AIAgentStep;
  const gateStep = { ...gate.step, stepId: 20 };
  const inside = await beforeNs5OntologyPromptStep({} as never, context(), host, gateStep, 5, gateStep.prompt);
  assert.deepEqual(titlesOf(inside), [
    'Ontology · judge {{completed}}/{{total}}',
    'Ontology · check',
  ]);
  // The fan opens inside the gate; the check is its sibling, so the next waves do not nest under the gate.
  const [fan, check] = inside.filter((item): item is mls.msg.AgentIntentAddStep => item.type === 'add-step');
  assert.equal(fan.parentStepId, gateStep.stepId);
  assert.equal(check.parentStepId, host.stepId);
  for (const id of ['Maquina', 'Peca']) {
    const judged = await runJudge(id);
    assert.equal(judged.some(item => item.type === 'prompt_ready'), false);
    assert.equal((judged.find(item => item.type === 'update-status') as mls.msg.AgentIntentUpdateStatus | undefined)?.status, 'completed');
  }
  const fix1 = await runFinalize(0);
  assert.deepEqual(repairIds(fix1), ['Maquina', 'Peca']);
  assert.deepEqual(titlesOf(fix1), ['Ontology · fix 1', 'Ontology · judge 2']);
  const gate2 = fix1.find(item => item.type === 'add-step' && item.step.stepTitle === 'Ontology · judge 2');
  assert.ok(gate2 && gate2.type === 'add-step');
  const inside2 = await beforeNs5OntologyPromptStep({} as never, context(), gate2.step as mls.msg.AIAgentStep, gate2.step as mls.msg.AIAgentStep, 6, (gate2.step as mls.msg.AIAgentStep).prompt);
  assert.deepEqual(titlesOf(inside2), [
    'Ontology · judge 2 {{completed}}/{{total}}',
    'Ontology · check',
  ]);

  const fixed = await readJson<{ entity: { displayField: string } }>(draftFile(MODULE, 'ontology30-entity-Maquina'));
  assert.ok(fixed);
  fixed.entity.displayField = 'name';
  mls.stor.files[mls.stor.getKeyToFile(draftFile(MODULE, 'ontology30-entity-Maquina'))]!.content = JSON.stringify(fixed);
  for (const id of ['Maquina', 'Peca']) await runJudge(id);
  const fix2 = await runFinalize(1);
  assert.deepEqual(repairIds(fix2), ['Peca']);
  assert.deepEqual(titlesOf(fix2), ['Ontology · fix 2', 'Ontology · check']);
  assert.equal(titlesOf(fix2).some(title => title.startsWith('Ontology · judge')), false);
});

void test('l4_p4_442 s7a: resume after detail and after fix 1 schedules the same tables', async () => {
  install({ Maquina: 'apelido', Peca: 'apelido' });
  const afterDetail = await runFinalize(0);
  const afterDetailIds = repairIds(afterDetail);
  assert.deepEqual(afterDetailIds, ['Maquina', 'Peca']);

  const fixed = await readJson<{ entity: { displayField: string } }>(draftFile(MODULE, 'ontology30-entity-Maquina'));
  assert.ok(fixed);
  fixed.entity.displayField = 'name';
  mls.stor.files[mls.stor.getKeyToFile(draftFile(MODULE, 'ontology30-entity-Maquina'))]!.content = JSON.stringify(fixed);
  await mls.stor.localStor.setContent(
    mls.stor.files[mls.stor.getKeyToFile(draftFile(MODULE, 'ontology30-judge-Maquina'))] as never,
    { content: '' },
  ).catch(() => undefined);
  const stale = { content: JSON.stringify({ findings: ['ERROR NS5_ONTOLOGY_DISPLAY_FIELD_UNRESOLVED entities.Maquina.displayField: stale'] }), status: 'changed', getValueInfo: async () => ({ content: '' }), getContent: async () => '' };
  stale.getValueInfo = async () => ({ content: stale.content });
  stale.getContent = async () => stale.content;
  mls.stor.files[mls.stor.getKeyToFile(draftFile(MODULE, 'ontology30-judge-Maquina'))] = stale as never;
  const afterFix = await runFinalize(1);
  assert.deepEqual(repairIds(afterFix), ['Peca']);
  assert.deepEqual(titlesOf(afterFix), ['Ontology · fix 2', 'Ontology · check']);
  assert.equal(afterFix.some(item => item.type === 'add-step' && item.step.stepTitle === 'Ontology · judge 2'), false);
});

void test('l4_p4_442 s7a: rounds 10 and 20 schedule no judge', async () => {
  install({ Maquina: 'name', Peca: 'name' });
  const outside = await wave(10, ['Peca']);
  assert.deepEqual(titlesOf(outside), [
    'Detailing {{completed}}/{{total}} ontology entities, failed {{failed}}',
    'Finalize ontology · 10',
  ]);
  assert.equal(outside.some(item => item.type === 'add-step' && item.executionMode?.args?.some(arg => arg.startsWith('judge:'))), false);
  const reread = await wave(20, ['Peca']);
  assert.deepEqual(titlesOf(reread), ['Ontology · fix (review) {{completed}}/{{total}}', 'Finalize ontology · 20']);
  assert.equal(reread.some(item => item.type === 'add-step' && item.executionMode?.args?.some(arg => arg.startsWith('judge:'))), false);
  assert.equal(ns5OntologyJudgeSelector('judge:Peca'), 'Peca');
  assert.equal(typeof hooksFor('', 'judge:Peca')?.beforePromptStep, 'function');
  assert.equal(typeof hooksFor('ontology30-judge-2', 'judge:Peca')?.beforePromptStep, 'function');
});

/** Checks still waiting whose dependencies are all completed, by the host's rule (plan ids). */
function readyChecks(ctx: mls.msg.ExecutionContext): string[] {
  const all: mls.msg.AIPayload[] = [];
  const walk = (step: mls.msg.AIPayload) => { all.push(step); (step.nextSteps ?? []).forEach(walk); };
  (ctx.task?.iaCompressed?.nextSteps ?? []).forEach(walk);
  const completed = new Set(all.filter(step => step.status === 'completed').map(step => step.planning?.planId));
  return all
    .filter(step => step.type === 'agent' && step.stepTitle === 'Ontology · check' && step.status !== 'completed'
      && (step.planning?.dependsOn ?? []).every(planId => completed.has(planId)))
    .map(step => String(step.stepId));
}

async function waveOrder(round: number): Promise<string[]> {
  const order: string[] = [];
  const host = {
    message: { orderAt: '1', threadId: 'ontology-judge', content: '', senderId: 'u' },
    task: { PK: 'task/#ensaio', iaCompressed: { longMemory: { moduleName: MODULE }, nextSteps: [] } },
    isTest: true,
  } as mls.msg.ExecutionContext;
  const plan = await readJson<Ns5OntologyV3PlanDraft>(draftFile(MODULE, 'ontology30-plan'));
  assert.ok(plan);
  const opened = await scheduleOntologyWave(host, { stepId: 1 } as mls.msg.AIAgentStep, plan, round);
  const { runUntilDone } = await import(['/_102035_/l2/', 'ensaio/hostSimulado.js'].join(''));
  const ran = await runUntilDone({
    createAgent: () => ({
      agentName: NS5_AGENT_NAME,
      beforePromptImplicit: async () => [
        { type: 'add-message-ai', skipRootLLM: true, messageId: '1', threadId: 'ontology-judge', request: { agentName: NS5_AGENT_NAME, taskTitle: 'ontology', inputAI: [], longTermMemory: { moduleName: MODULE } } },
        ...opened,
      ],
      beforePromptStep: async (agent, ctx, parent, step, hook, args) => {
        const done = [{ type: 'update-status', stepId: step.stepId, status: 'completed', parentStepId: parent.stepId, hookSequential: hook, messageId: '1', threadId: 'ontology-judge', taskId: 'task/#ensaio' } as mls.msg.AgentIntent];
        if (args) {
          order.push(args);
          // The host unlocks a step once every plan id it waits for is completed. While a judge child
          // runs, the check must not be unlockable, even with the gate already finished.
          if (args.startsWith('judge:')) assert.deepEqual(readyChecks(ctx), [], `check unlocked before ${args} finished`);
          return done;
        }
        if (step.planning?.executionMode === 'sequential' && String(step.prompt || '').includes('"stage":"judge"')) {
          order.push(String(step.stepTitle || ''));
          return beforeNs5OntologyPromptStep(agent, ctx, parent, step, hook, args);
        }
        order.push(String(step.stepTitle || step.planning?.planId || ''));
        return done;
      },
    } as never),
  }, host, {});
  assert.equal(ran.context.task?.status, 'done', order.join(' | '));
  const lastTable = Math.max(...order.map((item, index) => item.startsWith('entity:') ? index : -1));
  const firstJudge = order.findIndex(item => item.startsWith('judge:'));
  assert.ok(lastTable >= 0 && firstJudge > lastTable, order.join(' | '));
  return order;
}

void test('l4_p4_442 s7a2: a judge child starts only after the last table of the wave', async () => {
  install({ Maquina: 'apelido', Peca: 'apelido' });
  const detail = await waveOrder(0);
  assert.ok(detail.includes('Ontology · judge'), detail.join(' | '));
  const fix1 = await waveOrder(1);
  assert.ok(fix1.includes('Ontology · judge 2'), fix1.join(' | '));
});
