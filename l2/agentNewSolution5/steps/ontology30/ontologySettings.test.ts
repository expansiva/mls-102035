/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/ontologySettings.test.ts" enhancement="_blank"/>

// l4_p4_443 s3: the settings stage, between the table list and the detail. No model.

import { readLog } from '/_102035_/l2/solution/log/store.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  afterNs5OntologyPromptStep,
  beforeNs5OntologyPromptStep,
  buildNs5SettingsRequest,
} from '/_102035_/l2/agentNewSolution5/steps/ontology30/agentNs5Ontology.js';
import {
  applyNs5SettingsWriter,
  checkNs5Settings,
  ns5SettingsRecords,
} from '/_102035_/l2/agentNewSolution5/steps/ontology30/ontologySettings.js';
import { NS5_AGENT_NAME, createNs5AgentStep, ns5ResumeRunSteps, ownerStepId } from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import {
  agentFile,
  draftFile,
  journeyFile,
  journeyIndexFile,
  moduleFile,
  pipelineFile,
  readDefsJson,
  readJson,
  workflowsFile,
} from '/_102035_/l2/solution/fs.js';
import type {
  Ns5JourneyArtifact,
  Ns5JourneyIndexArtifact,
  Ns5ModuleActor,
  Ns5OntologyV3PlanDraft,
} from '/_102035_/l2/solution/types.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MODULE = 'emprestimoFerramentas';

const ACTORS: Ns5ModuleActor[] = [
  { actorId: 'coordenadora', kind: 'internal', origin: 'named', title: 'Coordenadora', description: 'cuida do acervo' },
  { actorId: 'atendente', kind: 'internal', origin: 'named', title: 'Atendente', description: 'atende no balcao' },
  { actorId: 'relogio', kind: 'system', origin: 'inferred', title: 'Relogio', description: 'avisa' },
];

type Step = Ns5JourneyArtifact['business']['steps'][number];

function business(journeyId: string, actorRef: string, steps: Array<Partial<Step> & Pick<Step, 'kind' | 'entity'>>): Ns5JourneyArtifact {
  return {
    schemaVersion: '2026-09-10-ns5-journey-v1',
    journeyId,
    business: {
      actorRef, title: journeyId, goal: journeyId, entry: { mode: 'coldStart' },
      steps: steps.map((step, index) => ({ stepId: `passo${index}`, title: `${journeyId} ${index}`, description: 'feito', ...step })),
      outcome: { statement: 'feito', evidence: ['feito'] },
    },
  };
}

const BUSINESS = [
  business('emprestar', 'atendente', [
    { kind: 'locate', entity: 'Ferramenta' },
    { kind: 'act', entity: 'Emprestimo', effect: 'create', affects: ['Ferramenta'] },
  ]),
  business('associar', 'atendente', [{ kind: 'act', entity: 'Socio', effect: 'create' }]),
];

function table(entityId: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    entityId, kind: 'entity', family: 'tdm', title: entityId, description: `registro de ${entityId}`, displayField: 'name',
    class: 'core', storage: { target: 'moduleDatabase', table: `${MODULE}_${entityId}`.toLowerCase(), kind: 'relational' },
    ...extra,
  };
}

function thePlan(): Ns5OntologyV3PlanDraft {
  const link = (relationshipId: string, from: string, to: string) => ({
    relationshipId, from, to, type: 'manyToOne', required: true, mode: 'fk', field: `${from}.${to.toLowerCase()}Id`, description: relationshipId,
  });
  return structuredClone({
    moduleName: MODULE,
    businessDomain: 'Emprestimo',
    entities: [
      table('Ferramenta'),
      table('Socio'),
      table('Emprestimo'),
      table('Resumo', { family: 'ddm' }),
      table('Leitura', { storage: { target: 'moduleDatabase', table: 'x_leitura', kind: 'timeSeries' } }),
      table('Entrada', { writer: 'inbound' }),
      { entityId: 'Catalogo', kind: 'external', family: 'tdm', title: 'Catalogo', description: 'de fora', displayField: 'name', connectionId: 'loja' },
    ],
    relationships: [link('doItem', 'Emprestimo', 'Ferramenta'), link('doSocio', 'Emprestimo', 'Socio')],
  }) as unknown as Ns5OntologyV3PlanDraft;
}

const keeper = (actorRef: string) => ({ actorRef, title: `Cadastros de ${actorRef}`, goal: 'manter', statement: 'mantido', evidence: ['lista atual'] });

const OUT = { where: 'module', why: 'O historico fica.', confirm: 'Deixa de ser usado. Da para voltar.' };
const FERRAMENTA = {
  entityId: 'Ferramenta', actorRef: 'coordenadora', kind: 'crudDeactivate',
  title: 'Ferramentas', description: 'O acervo.', deactivate: OUT,
};
const SOCIO = { entityId: 'Socio', actorRef: 'atendente', kind: 'crud', title: 'Socios', description: 'Quem pega.', deactivate: null };

function answer(
  records: unknown[] = [FERRAMENTA, SOCIO],
  leftOut: unknown[] = [{ entityId: 'Emprestimo', why: 'E o proprio trabalho.' }],
  journeys: unknown[] = [keeper('coordenadora'), keeper('atendente')],
): Record<string, unknown> {
  return { records, leftOut, journeys };
}

function check(value: unknown) {
  return checkNs5Settings(value, { records: ns5SettingsRecords(thePlan(), BUSINESS), actors: ACTORS, moduleName: MODULE });
}

void test('l4_p4_443 s3: the records leave out external, ddm, inbound and series, and never carry the writer', () => {
  const plan = thePlan();
  plan.entities[0].writer = 'crud';
  const records = ns5SettingsRecords(plan, BUSINESS);
  assert.deepEqual(records.map(record => record.entityId), ['Ferramenta', 'Socio', 'Emprestimo']);
  assert.deepEqual(records[0].pointedAtBy, ['Emprestimo (Emprestimo)']);
  assert.equal(records[0].owner, 'module');
  assert.deepEqual(records[0].journeyUse, [
    'emprestar (atendente): locate: emprestar 0',
    'emprestar (atendente): also changed by act create of Emprestimo: emprestar 1',
  ]);
  const request = buildNs5SettingsRequest({
    sourcePrompt: 'emprestimo de ferramentas', userLanguage: 'pt-BR', actors: ACTORS, journeys: BUSINESS, plan,
    systemPrompt: readFileSync(path.join(HERE, 'promptSettings.md'), 'utf8'),
    schema: JSON.parse(readFileSync(path.join(HERE, '../../schemas/ontology-settings.schema.json'), 'utf8')),
  });
  assert.ok(request);
  assert.equal(request.modelType, 'reasoning');
  assert.equal(request.reasoningEffort, 'high');
  assert.doesNotMatch(request.humanPrompt, /writer|crud|inbound|Resumo|Leitura|Catalogo|relogio/);
  assert.equal(request.tool.function.name, 'submitNs5Settings');
  const parameters = JSON.stringify(request.tool.function.parameters);
  assert.match(parameters, /"enum":\["Ferramenta","Socio","Emprestimo"\]/);
  assert.match(parameters, /"enum":\["coordenadora","atendente"\]/);
});

void test('l4_p4_464 s3: two keepers give two journeys, one register step per record', () => {
  const result = check(answer());
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.journeys.map(journey => [journey.journeyId, journey.group, journey.business.actorRef, journey.tables]), [
    ['settingsCoordenadora', 'settings', 'coordenadora', undefined],
    ['settingsAtendente', 'settings', 'atendente', undefined],
  ]);
  assert.deepEqual(result.journeys[0].business.steps, [
    { stepId: 'keepFerramenta', kind: 'crudDeactivate', entity: 'Ferramenta', title: 'Ferramentas', description: 'O acervo.', deactivate: OUT },
  ]);
  assert.deepEqual(result.journeys[1].business.steps.map(item => [item.stepId, item.kind, item.deactivate]), [['keepSocio', 'crud', undefined]]);
});

void test('l4_p4_464 s3: the code checks the form and the infrastructure', () => {
  const issuesOf = (value: unknown) => check(value).issues.join('\n');
  assert.match(issuesOf(answer([FERRAMENTA])), /Socio is missing/);
  assert.match(issuesOf(answer(undefined, [{ entityId: 'Emprestimo', why: 'trabalho' }, { entityId: 'Socio', why: 'outra' }])), /Socio appears 2 times/);
  assert.match(issuesOf(answer(undefined, [{ entityId: 'Emprestimo', why: '' }])), /leftOut\.Emprestimo: write the reason/);
  assert.match(issuesOf(answer([{ ...FERRAMENTA, kind: 'tables' }, SOCIO])), /kind is crud or crudDeactivate/);
  assert.match(issuesOf(answer([{ ...FERRAMENTA, deactivate: null }, SOCIO])), /records\.Ferramenta: crudDeactivate has `deactivate`/);
  assert.match(issuesOf(answer([{ ...FERRAMENTA, deactivate: { ...OUT, where: 'organization' } }, SOCIO])), /a table of the module stops being used in `module`/);
  assert.match(issuesOf(answer([FERRAMENTA, { ...SOCIO, deactivate: OUT }])), /records\.Socio: crud has no `deactivate`/);
  assert.match(issuesOf(answer([{ ...FERRAMENTA, title: ' ' }, SOCIO])), /write the title and the description/);
  assert.match(issuesOf(answer([{ ...FERRAMENTA, actorRef: 'relogio2' }, SOCIO])), /actorRef relogio2 is not an actor/);
  assert.match(issuesOf(answer(undefined, undefined, [keeper('atendente')])), /journeys: write one item for coordenadora, who keeps Ferramenta/);
  const records = ns5SettingsRecords(thePlan(), BUSINESS).map(record => ({ ...record, owner: 'organization' as const }));
  assert.match(checkNs5Settings(answer(), { records, actors: ACTORS, moduleName: MODULE }).issues.join('\n'),
    /records\.Socio: a record of the organization is never deleted/);
});

void test('l4_p4_443 s3: nothing to configure is an answer', () => {
  const result = check(answer([], ['Ferramenta', 'Socio', 'Emprestimo'].map(entityId => ({ entityId, why: 'nada' })), []));
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.journeys, []);
});

void test('l4_p4_443 s3: the writer follows the settings, and only that way', () => {
  const plan = thePlan();
  plan.entities[2].writer = 'crud';
  const settings = check(answer()).journeys;
  assert.equal(applyNs5SettingsWriter(plan, BUSINESS, settings), true);
  // Created by the settings and by no business act (a create that only changes it does not count).
  assert.equal(plan.entities[0].writer, 'crud');
  assert.deepEqual(plan.normalizations?.map(item => [item.kind, item.entityId]), [['writerFromSettings', 'Ferramenta']]);
  // Not created by the settings: the value of the list stays.
  assert.equal(plan.entities[1].writer, undefined);
  // Out of the settings: the value of the list stays.
  assert.equal(plan.entities[2].writer, 'crud');

  const daily = thePlan();
  const member = check(answer()).journeys;
  applyNs5SettingsWriter(daily, BUSINESS, member);
  assert.equal(daily.entities[1].writer, undefined, 'a business journey creates it');
});

// ---------------------------------------------------------------------------
// The stage in the task
// ---------------------------------------------------------------------------

function defs(name: string, value: unknown): string {
  return `export const ${name} = ${JSON.stringify(value, null, 2)} as const;\n\nexport default ${name};\n`;
}

/** An in-memory Studio with the module up to workflows50 and the table list frozen. */
function install(journeys: Ns5JourneyArtifact[] = BUSINESS): void {
  const files: Record<string, any> = {};
  const keyOf = (info: { project?: number; level?: number; folder?: string; shortName?: string; extension?: string }) =>
    [info.project, info.level, info.folder, info.shortName, info.extension].join('|');
  const entry = (info: Parameters<typeof keyOf>[0], content = '') => {
    const file = {
      ...info, content, status: 'changed',
      getValueInfo: async () => ({ content: file.content }),
      getContent: async () => file.content,
    };
    files[keyOf(info)] = file;
    return file;
  };
  mls.stor.getKeyToFile = keyOf as typeof mls.stor.getKeyToFile;
  mls.stor.files = files as unknown as typeof mls.stor.files;
  mls.stor.addOrUpdateFile = (async (info: Parameters<typeof keyOf>[0]) => entry(info)) as unknown as typeof mls.stor.addOrUpdateFile;
  mls.stor.localStor = {
    async setContent(file: unknown, payload: { content?: unknown } | undefined) { (file as { content: string }).content = String(payload?.content ?? ''); },
    // The reconcile deletes a settings journey that left, through libStor.
    async deleteFile(file: { status: string }) { file.status = 'deleted'; },
  } as unknown as typeof mls.stor.localStor;
  entry(agentFile('steps/ontology30', 'promptSettings', '.md'), readFileSync(path.join(HERE, 'promptSettings.md'), 'utf8'));
  entry(agentFile('steps/ontology30', 'prompt', '.md'), readFileSync(path.join(HERE, 'prompt.md'), 'utf8'));
  entry(agentFile('steps/ontology30', 'promptEntity', '.md'), readFileSync(path.join(HERE, 'promptEntity.md'), 'utf8'));
  for (const name of ['ontology-settings.schema', 'ontology-plan-v3.schema', 'ontology-entity-v3.schema']) {
    entry(agentFile('schemas', name, '.json'), readFileSync(path.join(HERE, `../../schemas/${name}.json`), 'utf8'));
  }
  for (const name of ['mdm', 'ontologyTable', 'baseRecord']) {
    entry(agentFile('skills', name, '.md'), readFileSync(path.join(HERE, `../../skills/${name}.md`), 'utf8'));
  }
  entry(moduleFile(MODULE), defs(`${MODULE}Module`, {
    schemaVersion: '2026-09-10-ns5-module-v2', moduleName: MODULE, title: 'Emprestimo', userLanguage: 'pt-BR',
    productLanguages: ['pt-BR'], defaultLanguage: 'pt-BR', sourcePrompt: 'emprestimo de ferramentas',
  }));
  entry(pipelineFile(MODULE), JSON.stringify({
    schemaVersion: '2026-09-10-ns5-pipeline-v1', flowId: 'agentNewSolution5', moduleName: MODULE, status: 'inProgress',
    steps: { module10: { status: 'approved', actors: ACTORS }, journeys20: { status: 'approved' }, workflows50: { status: 'approved' } },
    sourcePrompt: 'emprestimo de ferramentas', invocation: { module: MODULE },
  }));
  entry(journeyIndexFile(MODULE), defs(`${MODULE}JourneyIndex`, {
    schemaVersion: '2026-09-10-ns5-journey-v1', moduleName: MODULE,
    journeys: journeys.map(journey => ({ journeyId: journey.journeyId, actorRef: journey.business.actorRef, title: journey.business.title })),
    systemDecisions: [],
  }));
  for (const journey of journeys) entry(journeyFile(MODULE, journey.journeyId), defs(`${journey.journeyId}Journey`, journey));
  entry(workflowsFile(MODULE), defs(`${MODULE}Workflows`, {
    schemaVersion: '2026-09-17-ns5-workflows-v3', moduleName: MODULE, processes: [], journeyDecisions: [],
  }));
  const plan = thePlan();
  plan.entities = plan.entities.slice(0, 3);
  entry(draftFile(MODULE, 'ontology30-plan'), JSON.stringify(plan));
}

function context(): mls.msg.ExecutionContext {
  const root = { type: 'agent', stepId: 1, status: 'running', nextSteps: [] } as mls.msg.AIAgentStep;
  return {
    message: { orderAt: '1', threadId: 'settings' },
    task: { PK: 'settings', iaCompressed: { longMemory: { moduleName: MODULE }, nextSteps: [root] } },
  } as mls.msg.ExecutionContext;
}

const ROOT = { type: 'agent', stepId: 1, status: 'running', nextSteps: [] } as mls.msg.AIAgentStep;

function settingsAgentStep(extra: Record<string, unknown> = {}, payload?: unknown): mls.msg.AIAgentStep {
  return {
    type: 'agent', stepId: 2, status: 'running', nextSteps: [],
    interaction: payload === undefined ? null : { input: [], payload: [payload] },
    prompt: JSON.stringify({ planId: 'ontology30', moduleName: MODULE, stage: 'settings', ...extra }),
  } as unknown as mls.msg.AIAgentStep;
}

const after = (payload: unknown, extra: Record<string, unknown> = {}) =>
  afterNs5OntologyPromptStep({} as never, context(), ROOT, settingsAgentStep(extra, payload), 2);

function added(intents: mls.msg.AgentIntent[]): mls.msg.AgentIntentAddStep[] {
  return intents.filter((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
}
const titles = (intents: mls.msg.AgentIntent[]) => added(intents).map(intent => String(intent.step.stepTitle));
const statusOf = (intents: mls.msg.AgentIntent[]) => intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status')!;
const agentStepOf = (intents: mls.msg.AgentIntent[]) => added(intents)[0].step as mls.msg.AIAgentStep;

async function journeyIds(): Promise<string[]> {
  const index = await readDefsJson<Ns5JourneyIndexArtifact>(journeyIndexFile(MODULE));
  return (index?.journeys || []).map(entry => entry.journeyId);
}

async function detailPrompt(entityId: string): Promise<string> {
  const parent = { type: 'agent', stepId: 5, status: 'in_progress', nextSteps: [], prompt: JSON.stringify({ planId: 'ontology30', moduleName: MODULE }) } as mls.msg.AIAgentStep;
  const child = { type: 'agent', stepId: 6, nextSteps: [], prompt: `entity:${entityId}` } as mls.msg.AIAgentStep;
  const intents = await beforeNs5OntologyPromptStep({} as never, context(), parent, child, 3, `entity:${entityId}`);
  const ready = intents[0] as mls.msg.AgentIntentPromptReady;
  assert.equal(ready.type, 'prompt_ready', JSON.stringify(ready));
  return ready.humanPrompt;
}

void test('l4_p4_443 s3: the journeys are on disk before the detail, which reads them', async () => {
  install();
  const asked = await beforeNs5OntologyPromptStep({} as never, context(), ROOT, settingsAgentStep(), 1);
  assert.equal(asked.length, 1);
  assert.equal(asked[0].type, 'prompt_ready');

  const done = await after(answer());
  assert.equal(statusOf(done).status, 'completed', statusOf(done).traceMsg);
  assert.deepEqual(titles(done), ['Ontology · detail {{completed}}/{{total}}', 'Ontology · judge']);
  assert.deepEqual(await journeyIds(), ['emprestar', 'associar', 'settingsCoordenadora', 'settingsAtendente']);
  const written = await readDefsJson<Ns5JourneyArtifact>(journeyFile(MODULE, 'settingsCoordenadora'));
  assert.equal(written?.group, 'settings');
  assert.deepEqual(written?.business.steps.map(item => item.kind), ['crudDeactivate']);
  const plan = await readJson<Ns5OntologyV3PlanDraft>(draftFile(MODULE, 'ontology30-plan'));
  assert.equal(plan?.entities[0].writer, 'crud');

  const prompt = await detailPrompt('Ferramenta');
  const touching = prompt.slice(prompt.indexOf('## Journeys that touch this entity'), prompt.indexOf('## Process stages'));
  assert.match(touching, /### settingsCoordenadora \(coordenadora\)/);
  assert.match(touching, /keepFerramenta crudDeactivate Ferramenta/);

  // A later run of the stage replaces the settings journeys and leaves the business ones.
  const again = await after(answer([FERRAMENTA], [
    { entityId: 'Socio', why: 'nada' }, { entityId: 'Emprestimo', why: 'trabalho' },
  ], [keeper('coordenadora')]));
  assert.equal(statusOf(again).status, 'completed', statusOf(again).traceMsg);
  assert.deepEqual(await journeyIds(), ['emprestar', 'associar', 'settingsCoordenadora']);
  assert.equal(mls.stor.files[mls.stor.getKeyToFile(journeyFile(MODULE, 'settingsAtendente'))]?.status ?? 'deleted', 'deleted');
});

void test('l4_p4_443 s3: a refused answer goes back with the reason, then the records that pass are written', async () => {
  install();
  const first = await after(answer([FERRAMENTA]));
  const repair = agentStepOf(first);
  assert.equal(repair.stepTitle, 'Ontology · settings · R1');
  assert.equal(repair.planning?.planId, 'ontology30-settings-repair-1');
  assert.equal(ownerStepId(String(repair.planning?.planId)), 'ontology30');
  assert.match(JSON.parse(String(repair.prompt)).gateFeedback, /Socio is missing/);
  const asked = await beforeNs5OntologyPromptStep({} as never, context(), ROOT, { ...repair, stepId: 9 }, 1);
  const human = (asked[0] as mls.msg.AgentIntentPromptReady).humanPrompt;
  assert.match(human, /## Deterministic repair required\nSocio is missing/);
  assert.match(human, /## Current draft; keep unrelated fields/);

  const last = await after(answer([FERRAMENTA]), { repairAttempt: 2 });
  assert.deepEqual(titles(last), ['Ontology · detail {{completed}}/{{total}}', 'Ontology · judge']);
  assert.match(String(statusOf(last).traceMsg), /WARNING: 1 records left out: Socio/);
  assert.equal((await journeyIds()).length, 3, 'the settings journey of the record that passed');
  const log = await readLog(mls.actualProject || 0, MODULE, 'l4');
  assert.deepEqual(log?.lines.map(line => `${line.item} ${line.type}`), ['register:Socio error']);
});

void test('l4_p4_443 s3: a call that fails is retried once, then the module goes on without settings', async () => {
  install();
  const retry = await after(undefined, { repairAttempt: 1, gateFeedback: 'Socio is missing' });
  const next = agentStepOf(retry);
  assert.equal(next.planning?.planId, 'ontology30-settings-transport-1');
  assert.equal(next.stepTitle, 'Ontology · settings · T1');
  assert.equal(next.onFailure, 'wait_after_prompt');
  assert.deepEqual(JSON.parse(String(next.prompt)), {
    planId: 'ontology30', moduleName: MODULE, stage: 'settings', repairAttempt: 1, transportAttempt: 1, gateFeedback: 'Socio is missing',
  });
  const last = await after(undefined, { transportAttempt: 1 });
  assert.equal(statusOf(last).status, 'completed');
  assert.deepEqual(titles(last), ['Ontology · detail {{completed}}/{{total}}', 'Ontology · judge']);
  assert.match(String(statusOf(last).traceMsg), /WARNING: skipped/);
});

void test('l4_p4_443 s3: in the host, the title comes between the list and the detail; a resume runs the stage again', async () => {
  install();
  const host = {
    message: { orderAt: '1', threadId: 'settings', content: '', senderId: 'u' },
    task: { PK: 'task/#ensaio', iaCompressed: { longMemory: { moduleName: MODULE }, nextSteps: [] } },
    isTest: true,
  } as mls.msg.ExecutionContext;
  const order: string[] = [];
  const list = createNs5AgentStep('ontology30', MODULE);
  const planAnswer = {
    businessDomain: 'Emprestimo',
    entities: ['Ferramenta', 'Socio', 'Emprestimo'].map(entityId => ({
      entityId, kind: 'entity', family: 'tdm', storageKind: 'relational', title: entityId, description: entityId,
      displayField: 'name', writer: 'journey', class: 'core',
    })),
    relationships: [],
  };
  const { runUntilDone } = await import(['/_102035_/l2/', 'ensaio/hostSimulado.js'].join(''));
  const ran = await runUntilDone({
    createAgent: () => ({
      agentName: NS5_AGENT_NAME,
      beforePromptImplicit: async () => [
        { type: 'add-message-ai', skipRootLLM: true, messageId: '1', threadId: 'settings', request: { agentName: NS5_AGENT_NAME, taskTitle: 'ontology', inputAI: [], longTermMemory: { moduleName: MODULE } } },
        { type: 'add-step', messageId: '1', threadId: 'settings', taskId: 'task/#ensaio', parentStepId: 1, step: { ...list, stepTitle: 'Ontology', status: 'waiting_human_input', planning: { ...list.planning, dependsOn: [] } } },
      ],
      beforePromptStep: async (agent: never, ctx: mls.msg.ExecutionContext, parent: mls.msg.AIAgentStep, current: mls.msg.AIAgentStep, hook: number, args?: string) => {
        order.push(args || String(current.stepTitle));
        const stage = /"stage":"(\w+)"/.exec(String(current.prompt || ''))?.[1] || '';
        if (!args && (stage === 'settings' || String(current.stepTitle) === 'Ontology')) {
          return beforeNs5OntologyPromptStep(agent, ctx, parent, current, hook, args);
        }
        return [{ type: 'update-status', stepId: current.stepId, status: 'completed', parentStepId: parent.stepId, hookSequential: hook, messageId: '1', threadId: 'settings', taskId: 'task/#ensaio' } as mls.msg.AgentIntent];
      },
      afterPromptStep: afterNs5OntologyPromptStep,
    } as never),
  }, host, {
    ontology30: { type: 'flexible', result: planAnswer } as never,
    'ontology30-settings': { type: 'flexible', result: answer() } as never,
  });
  assert.equal(ran.context.task?.status, 'done', `${ran.context.task?.last_update_log} | ${order.join(' | ')}`);
  assert.deepEqual(order.slice(0, 2), ['Ontology', 'Ontology · settings']);
  assert.deepEqual(order.slice(2, 5).sort(), ['entity:Emprestimo', 'entity:Ferramenta', 'entity:Socio']);
  assert.deepEqual(await journeyIds(), ['emprestar', 'associar', 'settingsCoordenadora', 'settingsAtendente']);

  // /resume of a run that stopped in ontology30: the list is made again from the business journeys only.
  const stopped = JSON.parse(await mls.stor.files[mls.stor.getKeyToFile(pipelineFile(MODULE))]!.getContent() as string);
  assert.equal(ns5ResumeRunSteps({ ...stopped, steps: { ...stopped.steps, ontology30: { status: 'failed' } } }).includes('ontology30'), true);
  const planStep = { type: 'agent', stepId: 2, status: 'running', nextSteps: [], prompt: JSON.stringify({ planId: 'ontology30', moduleName: MODULE }) } as mls.msg.AIAgentStep;
  const asked = await beforeNs5OntologyPromptStep({} as never, context(), ROOT, planStep, 1);
  const human = (asked[0] as mls.msg.AgentIntentPromptReady).humanPrompt;
  assert.match(human, /### emprestar \(atendente\)/);
  assert.doesNotMatch(human, /settingsCoordenadora|settingsAtendente/);
});

void test('l4_p4_464 s7: the contact channel of the MDM is not a record of the settings', () => {
  const plan = thePlan();
  const base = { ...plan.entities[1], relationships: undefined };
  plan.entities.push(
    { ...base, entityId: 'Contato', title: 'Contato', kind: 'role', subtype: 'ContactChannel', writer: 'crud' },
    { ...base, entityId: 'Parceiro', title: 'Parceiro', kind: 'role', subtype: 'Company', writer: 'crud' },
  );
  const ids = ns5SettingsRecords(plan, BUSINESS).map(record => record.entityId);
  assert.ok(!ids.includes('Contato'), ids.join(','));
  assert.ok(ids.includes('Parceiro'), ids.join(','));
  // Nor does it point at the others.
  plan.relationships.push(...['Contato', 'Parceiro'].map(from => (
    { relationshipId: `of${from}`, from, to: plan.entities[0].entityId, type: 'manyToOne' as const, required: false, mode: 'mdmRelationship' as const, description: '' }
  )));
  const [first] = ns5SettingsRecords(plan, BUSINESS).filter(record => record.entityId === plan.entities[0].entityId);
  assert.ok(first.pointedAtBy.some(row => row.startsWith('Parceiro')), first.pointedAtBy.join(','));
  assert.ok(!first.pointedAtBy.some(row => row.startsWith('Contato')), first.pointedAtBy.join(','));
});

void test('l4_p4_464: an empty title, goal, outcome or evidence of a settings journey is refused, by the actor', () => {
  for (const empty of [{ title: '' }, { goal: '' }, { statement: '' }, { evidence: [] as string[] }]) {
    const result = check(answer(undefined, undefined, [{ ...keeper('coordenadora'), ...empty }, keeper('atendente')]));
    assert.match(result.issues.join('\n'), /journeys\.coordenadora/, JSON.stringify(empty));
    assert.doesNotMatch(result.issues.join('\n'), /journeys\.atendente|journeys\[/, JSON.stringify(empty));
  }
  assert.deepEqual(check(answer()).issues, []);
});

