/// <mls fileReference="_102035_/l2/agentNewSolution5/settingsAbout.test.ts" enhancement="_blank"/>

// l4_p4_443 s5: an invented module (tools lent to members) with a settings journey for each responsible
// (`group: "settings"`, `tables` with `maintenance: "CRUD"`, a `delete` act and a "bring back" `update` act) and an About
// journey (`group: "about"`, only `explain` steps) goes through judge35, review72 and finalize80.
// `effect: "delete"`, `group` and `tables` are written as the spec has them, on a local type: the steps read them from disk.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { NS5_DEFS_WRITING_STEPS } from '/_102035_/l2/agentNewSolution5/helpers/ns5Compile.js';
import { readNs5OracleSources } from '/_102035_/l2/agentNewSolution5/helpers/ns5OracleSources.js';
import { beforeNs5FinalizePromptStep } from '/_102035_/l2/agentNewSolution5/steps/finalize80/agentNs5Finalize.js';
import { afterNs5JourneysPromptStep } from '/_102035_/l2/agentNewSolution5/steps/journeys20/agentNs5Journeys.js';
import { afterNs5JudgePromptStep, beforeNs5JudgePromptStep } from '/_102035_/l2/agentNewSolution5/steps/judge35/agentNs5Judge.js';
import {
  afterNs5ReviewPromptStep,
  beforeNs5ReviewPromptStep,
} from '/_102035_/l2/agentNewSolution5/steps/review72/agentNs5Review.js';
import {
  agentFile,
  journeyFile,
  journeyIndexFile,
  moduleFile,
  accessFile,
  integrationFile,
  ontologyEntityFile,
  ontologyIndexFile,
  pipelineFile,
  renderDefsSource,
  rulesFile,
  workflowsFile,
  draftFile,
  type Ns5FileInfo,
} from '/_102035_/l2/solution/fs.js';
import { extractNs4ClassicJsonObject } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';
import { runNs5Oracle } from '/_102035_/l2/solution/gates/finalize80/gate.js';
import {
  NS5_FLOW_ID,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import {
  NS5_JOURNEY_SCHEMA_VERSION,
  NS5_PIPELINE_SCHEMA_VERSION,
  type Ns5PipelineState,
  type Ns5StepId,
} from '/_102035_/l2/solution/types.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = 102998;
const MODULE = 'emprestimoFerramentas';
const AGENT = { agentName: 'agentNewSolution5' } as IAgentMeta;
const AT = '2026-12-23T00:00:00.000Z';
const ONTOLOGY_SCHEMA = '2026-09-15-ns5-ontology-v3';

// --- the invented module ----------------------------------------------------

type Step = { stepId: string; kind: string; entity: string; effect?: string; transitionRef?: string; title: string; description: string };
type Journey = {
  schemaVersion: string;
  journeyId: string;
  group?: 'settings' | 'about';
  tables?: Array<{ entity: string; maintenance: 'CRUD'; without?: Array<{ operation: string; why: string }> }>;
  business: { actorRef: string; title: string; goal: string; entry: { mode: string }; steps: Step[]; outcome: { statement: string; evidence: string[] } };
};

const step = (stepId: string, kind: string, entity: string, effect = '', transitionRef = ''): Step => ({
  stepId,
  kind,
  entity,
  ...(effect ? { effect } : {}),
  ...(transitionRef ? { transitionRef } : {}),
  title: stepId,
  description: `${stepId}: o que a pessoa informa ou o que muda.`,
});

function journey(journeyId: string, actorRef: string, steps: Step[], extra: Partial<Journey> = {}): Journey {
  return {
    schemaVersion: NS5_JOURNEY_SCHEMA_VERSION,
    journeyId,
    ...extra,
    business: {
      actorRef,
      title: journeyId,
      goal: `Objetivo de ${journeyId}.`,
      entry: { mode: 'coldStart' },
      steps,
      outcome: { statement: `${journeyId} concluída.`, evidence: ['A lista mostra o resultado.'] },
    },
  };
}

const BUSINESS: Journey[] = [
  journey('emprestarFerramenta', 'atendente', [
    step('localizarFerramenta', 'locate', 'Ferramenta'),
    step('cadastrarSocio', 'act', 'Socio', 'create'),
    step('abrirEmprestimo', 'act', 'Emprestimo', 'create'),
  ]),
  journey('devolverFerramenta', 'atendente', [
    step('localizarEmprestimo', 'locate', 'Emprestimo'),
    step('devolver', 'act', 'Emprestimo', 'transition', 'devolver'),
  ]),
];

const SETTINGS: Journey[] = [
  journey('settingsCoordenador', 'coordenador', [
    step('verCategorias', 'locate', 'Categoria'),
    step('cadastrarCategoria', 'act', 'Categoria', 'create'),
    step('corrigirCategoria', 'act', 'Categoria', 'update'),
    step('apagarCategoria', 'act', 'Categoria', 'delete'),
    step('verFerramentas', 'locate', 'Ferramenta'),
    step('cadastrarFerramenta', 'act', 'Ferramenta', 'create'),
    step('corrigirFerramenta', 'act', 'Ferramenta', 'update'),
    step('retirarFerramenta', 'act', 'Ferramenta', 'update'),
    step('trazerFerramentaDeVolta', 'act', 'Ferramenta', 'update'),
  ], {
    group: 'settings',
    tables: [{ entity: 'Categoria', maintenance: 'CRUD' }, { entity: 'Ferramenta', maintenance: 'CRUD' }],
  }),
  journey('settingsAtendente', 'atendente', [
    step('verSocios', 'locate', 'Socio'),
    step('corrigirSocio', 'act', 'Socio', 'update'),
    step('retirarSocio', 'act', 'Socio', 'update'),
    step('trazerSocioDeVolta', 'act', 'Socio', 'update'),
  ], {
    group: 'settings',
    tables: [{ entity: 'Socio', maintenance: 'CRUD', without: [{ operation: 'create', why: 'É cadastrado no balcão.' }] }],
  }),
];

const ABOUT: Journey = journey(
  'aboutModule',
  'coordenador',
  ['purpose', 'users', 'access', 'daily', 'limits'].map(id => step(id, 'explain', 'Categoria')),
  { group: 'about' },
);

const uuid = { type: 'uuid', required: true, derived: true, indexed: true, title: 'Identificador' };
const version = { type: 'integer', required: true, derived: true };
const textField = (title: string) => ({ type: 'string', required: true, title });
const tableEntity = (entityId: string, entityClass: string, fields: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  schemaVersion: ONTOLOGY_SCHEMA,
  moduleName: MODULE,
  entityId,
  title: entityId,
  description: `Registro ${entityId}.`,
  kind: 'entity',
  class: entityClass,
  storage: { target: 'moduleDatabase', table: `${MODULE}_${entityId.toLowerCase()}` },
  displayField: 'nome',
  record: { fields: { id: uuid, version, ...fields } },
  relationships: {},
  capabilities: { create: 'Cadastra.', update: 'Corrige.' },
  rules: [],
  ...extra,
});

function entities(): Array<Record<string, any>> {
  return [
    tableEntity('Categoria', 'supporting', { nome: textField('Nome') }, {
      writer: 'crud',
      capabilities: { create: 'Cadastra.', update: 'Corrige.', delete: 'Apaga a categoria sem ferramenta.' },
    }),
    tableEntity('Ferramenta', 'supporting', {
      nome: textField('Nome'),
      categoriaId: textField('Categoria'),
      foraDeUso: { type: 'boolean', required: true, title: 'Fora de uso' },
    }, { writer: 'crud' }),
    {
      schemaVersion: ONTOLOGY_SCHEMA,
      moduleName: MODULE,
      entityId: 'Socio',
      title: 'Sócio',
      description: 'Pessoa que pega ferramenta emprestada.',
      kind: 'role',
      subtype: 'Person',
      roleTag: `${MODULE}.Socio`,
      source: '/_102034_/l4/ontology/mdm.defs.ts',
      displayField: 'details.identification.name',
      record: {
        fields: {
          id: uuid,
          version,
          details: {
            type: 'object',
            required: true,
            fields: {
              identification: { type: 'object', owner: 'platform', fields: { name: textField('Nome') } },
              [MODULE]: { type: 'object', owner: 'module', fields: { apelido: textField('Apelido') } },
            },
          },
        },
      },
      relationships: {},
      capabilities: { 'register.createOrAttach': 'Cadastra.', 'edit.moduleNamespace': 'Corrige.', inactivate: 'Tira de uso.' },
      rules: [],
    },
    tableEntity('Emprestimo', 'core', {
      ferramentaId: textField('Ferramenta'),
      socioId: textField('Sócio'),
      status: { type: 'enum', required: true, title: 'Situação', values: ['emprestado', 'devolvido'] },
    }, {
      displayField: 'status',
      lifecycleStates: [{ state: 'emprestado' }, { state: 'devolvido' }],
      transitions: [{ transitionId: 'devolver', from: ['emprestado'], to: 'devolvido', by: ['atendente'], description: 'Recebe de volta.' }],
    }),
  ];
}

const relationship = (relationshipId: string, from: string, to: string) => ({
  relationshipId, from, to, type: 'manyToOne', required: true, mode: 'fk', field: `${from}.${to.toLowerCase()}Id`, description: `${from} de ${to}.`,
});

const actor = (actorId: string) => ({ actorId, kind: 'internal', origin: 'named', title: actorId, description: `Papel ${actorId}.`, personEntity: '' });

const grant = (grantId: string, actorRef: string, entityRefs: string[]) => ({
  grantId,
  actorRef,
  title: grantId,
  description: grantId,
  entityRefs,
  dataScope: { mode: 'organization', description: 'Da organização.' },
  disclosure: { mode: 'fullRecord', description: 'O registro inteiro.' },
});

// --- the disk ---------------------------------------------------------------

/** An in-memory Studio host with a compiler that accepts and a disk that deletes. */
function installHost(options: { entities?: Array<Record<string, any>>; grants?: unknown[] } = {}) {
  const previous = (globalThis as any).mls;
  const store: Record<string, string> = {};
  const files: Record<string, any> = {};
  const models: Record<string, any> = {};
  const keyOf = (info: Ns5FileInfo) => [info.project, info.level, info.folder, info.shortName, info.extension].join('|');
  const keyModel = (project: number, shortName: string, folder: string, level: number) => [project, level, folder, shortName].join('|');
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
      localStor: {
        setContent: async (file: Ns5FileInfo, value: { content: string }) => { store[keyOf(file)] = value.content; },
        deleteFile: async (file: Ns5FileInfo) => { delete files[keyOf(file)]; delete store[keyOf(file)]; },
      },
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

  const defs = (info: Ns5FileInfo, value: unknown) => write(info, renderDefsSource(info, 'value', value, 'Ns5Probe'));
  const agentText = (folder: string, shortName: string, extension: '.md' | '.json', relative: string) =>
    write(agentFile(folder, shortName, extension), readFileSync(path.join(HERE, relative), 'utf8'));

  write({ project: 102035, level: 2, folder: 'solution', shortName: 'types', extension: '.ts' }, 'export type Probe = string;\n');
  agentText('steps/judge35', 'prompt', '.md', 'steps/judge35/prompt.md');
  agentText('schemas', 'judge.schema', '.json', 'schemas/judge.schema.json');
  agentText('steps/review72', 'prompt', '.md', 'steps/review72/prompt.md');
  agentText('schemas', 'review.schema', '.json', 'schemas/review.schema.json');

  const moduleEntities = options.entities || entities();
  const journeys = [...BUSINESS, ...SETTINGS];
  const actors = [actor('coordenador'), actor('atendente')];
  defs(moduleFile(MODULE), {
    schemaVersion: '2026-09-10-ns5-module-v2',
    moduleName: MODULE,
    title: 'Empréstimo de ferramentas',
    userLanguage: 'pt-BR',
    productLanguages: ['pt-BR'],
    defaultLanguage: 'pt-BR',
    sourcePrompt: 'A oficina empresta ferramentas aos sócios e recebe de volta.',
  });
  for (const item of journeys) defs(journeyFile(MODULE, item.journeyId), item);
  const writeIndex = (items: Journey[]) => defs(journeyIndexFile(MODULE), {
    schemaVersion: NS5_JOURNEY_SCHEMA_VERSION,
    moduleName: MODULE,
    journeys: items.map(item => ({ journeyId: item.journeyId, actorRef: item.business.actorRef, title: item.business.title })),
    systemDecisions: [],
  });
  writeIndex(journeys);
  defs(ontologyIndexFile(MODULE), {
    schemaVersion: ONTOLOGY_SCHEMA,
    moduleName: MODULE,
    businessDomain: 'Empréstimo de ferramentas',
    platformOntology: '/_102034_/l4/ontology/mdm.defs.ts',
    moduleNamespace: { key: MODULE, description: `Ramo details.${MODULE}.` },
    entities: moduleEntities.map(item => ({ entityId: item.entityId, kind: item.kind, ...(item.class ? { class: item.class } : {}) })),
    relationships: [
      relationship('ferramentaCategoria', 'Ferramenta', 'Categoria'),
      relationship('emprestimoFerramenta', 'Emprestimo', 'Ferramenta'),
      relationship('emprestimoSocio', 'Emprestimo', 'Socio'),
    ],
  });
  for (const item of moduleEntities) defs(ontologyEntityFile(MODULE, item.entityId), item);
  defs(rulesFile(MODULE), { schemaVersion: '2026-09-10-ns5-rules-v1', moduleName: MODULE, rules: [] });
  defs(workflowsFile(MODULE), { schemaVersion: '2026-09-17-ns5-workflows-v3', moduleName: MODULE, processes: [], journeyDecisions: [] });
  defs(accessFile(MODULE), {
    schemaVersion: '2026-09-12-ns5-access-v3',
    moduleName: MODULE,
    actors,
    grants: options.grants || [
      grant('coordenadorCadastros', 'coordenador', ['Categoria', 'Ferramenta']),
      grant('atendenteBalcao', 'atendente', ['Ferramenta', 'Socio', 'Emprestimo']),
    ],
  });
  defs(integrationFile(MODULE), { schemaVersion: '2026-09-12-ns5-integration-v2', moduleName: MODULE, inbound: [], outbound: [], plugins: [] });
  // What journeys20 keeps of its own answer: the business journeys only; settings is written later, by ontology30.
  write(draftFile(MODULE, 'journeys20'), JSON.stringify({ journeys: BUSINESS }));

  const done = (id: string) => ({
    status: 'approved', updatedAt: AT,
    ...((NS5_DEFS_WRITING_STEPS as readonly string[]).includes(id) ? { compile: { status: 'clean', files: 1 } } : {}),
  });
  const approve = (...ids: Ns5StepId[]) => {
    const pipeline = readPipelineNow();
    for (const id of ids) pipeline.steps[id] = done(id) as never;
    write(pipelineFile(MODULE), JSON.stringify(pipeline));
  };
  const readPipelineNow = () => JSON.parse(store[keyOf(pipelineFile(MODULE))]) as Ns5PipelineState;
  write(pipelineFile(MODULE), JSON.stringify({
    schemaVersion: NS5_PIPELINE_SCHEMA_VERSION,
    flowId: NS5_FLOW_ID,
    moduleName: MODULE,
    status: 'inProgress',
    steps: {},
    sourcePrompt: 'A oficina empresta ferramentas aos sócios e recebe de volta.',
    invocation: {},
    updatedAt: AT,
  }));
  const pipeline = readPipelineNow();
  pipeline.steps.module10 = { ...done('module10'), actors } as never;
  write(pipelineFile(MODULE), JSON.stringify(pipeline));
  approve('operation15', 'journeys20', 'workflows50', 'ontology30');

  const readJourney = (journeyId: string): Journey | undefined => {
    const source = store[keyOf(journeyFile(MODULE, journeyId))];
    return source ? JSON.parse(extractNs4ClassicJsonObject(source) || '') as Journey : undefined;
  };

  return {
    approve,
    readJourney,
    pipeline: readPipelineNow,
    /** Every journey and entity file of the module, as text. */
    l4: () => Object.fromEntries(Object.entries(store).filter(([key]) => /\|emprestimoFerramentas\/(journeys|ontology)\|/.test(key))),
    /** What onboarding75 leaves: the About journey in the folder and in the index. */
    addAbout: () => {
      defs(journeyFile(MODULE, ABOUT.journeyId), ABOUT);
      writeIndex([...journeys, ABOUT]);
    },
    restore: () => { (globalThis as any).mls = previous; },
  };
}

type Host = ReturnType<typeof installHost>;

async function withHost(run: (host: Host) => Promise<void>, options: Parameters<typeof installHost>[0] = {}): Promise<void> {
  const host = installHost(options);
  try {
    await run(host);
  } finally {
    host.restore();
  }
}

// --- the steps --------------------------------------------------------------

function taskOf(planId: string, prompt: Record<string, unknown> = {}, payload?: unknown) {
  const agentStep = {
    type: 'agent',
    stepId: 50,
    interaction: payload === undefined ? null : { input: [], payload: [payload] },
    stepTitle: planId,
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentNewSolution5',
    prompt: JSON.stringify({ planId, moduleName: MODULE, ...prompt }),
    rags: [],
    planning: { planId, dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as unknown as mls.msg.AIAgentStep;
  const root = { type: 'agent', stepId: 1, status: 'waiting_human_input', nextSteps: [agentStep] } as unknown as mls.msg.AIAgentStep;
  const context = {
    message: { orderAt: 'msg-1', threadId: 'thread-1', content: '' },
    task: { PK: 'task-1', iaCompressed: { nextSteps: [root], longMemory: { moduleName: MODULE } } },
  } as unknown as mls.msg.ExecutionContext;
  return [AGENT, context, root, agentStep, 1] as const;
}

function statusOf(intents: mls.msg.AgentIntent[]): mls.msg.AgentIntentUpdateStatus {
  const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.ok(status);
  return status;
}

function addedPlanIds(intents: mls.msg.AgentIntent[]): string[] {
  return intents
    .filter((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step')
    .map(intent => String(intent.step.planning?.planId || ''));
}

function scheduledPrompt(intents: mls.msg.AgentIntent[]): Record<string, unknown> {
  const added = intents.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.type === 'agent');
  assert.ok(added, JSON.stringify(intents));
  return JSON.parse(String((added.step as mls.msg.AIAgentStep).prompt));
}

async function runJudge(host: Host): Promise<void> {
  const intents = await beforeNs5JudgePromptStep(...taskOf('judge35'));
  assert.equal(intents.some(intent => intent.type === 'prompt_ready'), false, 'judge35 has no candidate to send');
  assert.equal(statusOf(intents).status, 'completed', statusOf(intents).traceMsg);
  assert.deepEqual(addedPlanIds(intents), ['judge35-done']);
  assert.equal(host.pipeline().steps.judge35?.status, 'approved');
  assert.equal(host.pipeline().steps.judge35?.noJudgeSignal, true);
  assert.equal(host.pipeline().steps.judge35?.normalizations, undefined, 'approved, not skipped with a comment');
}

async function runReview(host: Host): Promise<void> {
  const ready = (await beforeNs5ReviewPromptStep(...taskOf('review72')))[0] as mls.msg.AgentIntentPromptReady;
  assert.equal(ready.type, 'prompt_ready');
  for (const item of [...BUSINESS, ...SETTINGS]) assert.ok(String(ready.humanPrompt).includes(`\n### journeys.${item.journeyId}\n`), item.journeyId);
  assert.match(String(ready.humanPrompt), /"stepId":"apagarCategoria"[^}]*"effect":"delete"/);
  const intents = await afterNs5ReviewPromptStep(...taskOf('review72', {}, { findings: [] }));
  assert.equal(statusOf(intents).status, 'completed', statusOf(intents).traceMsg);
  assert.deepEqual(addedPlanIds(intents), ['review72-done'], 'no repair is asked: the checks of finalize80 find nothing either');
  assert.equal(host.pipeline().steps.review72?.status, 'approved');
  assert.equal(host.pipeline().steps.review72?.skipReason, undefined);
  assert.equal(host.pipeline().steps.review72?.checksSkipped, undefined);
}

async function runFinalize() {
  const intents = await beforeNs5FinalizePromptStep(...taskOf('finalize80'));
  const added = intents.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  return {
    status: statusOf(intents),
    result: added ? JSON.parse((added.step as mls.msg.AIResultStep).result || '{}') as { warnings: Array<{ code: string; message: string }> } : null,
  };
}

// --- the proof --------------------------------------------------------------

void test('l4_p4_443 s5: settings and About pass judge35, review72 and finalize80, and no journey or entity changes', () => withHost(async host => {
  await runJudge(host);
  host.approve('rules40', 'access60', 'integration70');
  const before = host.l4();
  await runReview(host);
  assert.deepEqual(host.l4(), before);

  host.addAbout();
  host.approve('assumptions74', 'onboarding75');
  const sources = await readNs5OracleSources(MODULE);
  assert.equal(sources.journeys.length, 5);
  const report = runNs5Oracle(sources);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  const written = host.l4();

  const finalize = await runFinalize();
  assert.equal(finalize.status.status, 'completed', finalize.status.traceMsg);
  assert.deepEqual(finalize.result?.warnings, []);
  assert.deepEqual(host.l4(), written);
  assert.deepEqual(host.readJourney('settingsCoordenador')?.tables, SETTINGS[0].tables);
  assert.equal(host.readJourney('aboutModule')?.group, 'about');
}));

void test('l4_p4_443 s5: finalize80 does read the settings steps: a grant missing for one is refused', () => withHost(async host => {
  const sources = await readNs5OracleSources(MODULE);
  const errors = runNs5Oracle(sources).errors;
  assert.deepEqual(errors.map(issue => issue.code), ['ENTITY_WITHOUT_GRANT']);
  assert.match(errors[0].message, /settingsCoordenador\.verCategorias/);
}, {
  grants: [
    grant('coordenadorCadastros', 'coordenador', ['Ferramenta']),
    grant('atendenteBalcao', 'atendente', ['Ferramenta', 'Socio', 'Emprestimo']),
  ],
}));

// --- findings: what a repair of the journeys does to the settings -----------

/** The module with one human transition that no journey cites, so judge35 has something to send back. */
function withUncitedTransition(): Array<Record<string, any>> {
  return entities().map(item => item.entityId === 'Emprestimo'
    ? {
      ...item,
      transitions: [...item.transitions, { transitionId: 'renovar', from: ['emprestado'], to: 'emprestado', by: ['atendente'], description: 'Renova.' }],
    }
    : item);
}

void test('l4_p4_443 s5: a journeys repair asked by judge35 keeps the settings journeys', {
  todo: 'finding: agentNs5Journeys keeps only what the model answered, and the settings files are deleted as orphans',
}, () => withHost(async host => {
  const ready = await beforeNs5JudgePromptStep(...taskOf('judge35'));
  assert.equal(ready[0].type, 'prompt_ready');
  const judged = await afterNs5JudgePromptStep(...taskOf('judge35', {}, {
    verdicts: [{
      candidateId: 'uncited:Emprestimo.renovar',
      verdict: 'missingJourney',
      journeyBrief: { actor: 'atendente', title: 'Renovar', goal: 'Renovar o empréstimo.', transitionRef: 'Emprestimo.renovar' },
      coveredBy: '',
    }],
  }));
  const renew = journey('renovarEmprestimo', 'atendente', [step('renovar', 'act', 'Emprestimo', 'transition', 'renovar')]);
  const repaired = await afterNs5JourneysPromptStep(...taskOf('journeys20', scheduledPrompt(judged), { journeys: [...BUSINESS, renew] }));
  assert.equal(statusOf(repaired).status, 'completed', statusOf(repaired).traceMsg);
  assert.ok(host.readJourney('settingsCoordenador'), 'settingsCoordenador was deleted');
  assert.ok(host.readJourney('settingsAtendente'), 'settingsAtendente was deleted');
}, { entities: withUncitedTransition() }));

void test('l4_p4_443 s5: a journeys repair asked by review72 keeps group and tables of the journeys it did not rewrite', {
  todo: 'finding: agentNs5Journeys withKeptJourneys rebuilds a kept journey from journeyId and business only',
}, () => withHost(async host => {
  host.approve('judge35', 'rules40', 'access60', 'integration70');
  const reviewed = await afterNs5ReviewPromptStep(...taskOf('review72', {}, {
    findings: [{
      kind: 'gap', text: 'A devolução não diz o estado da ferramenta.',
      refs: ['journeys.devolverFerramenta.devolver'], changeIn: ['journeys.devolverFerramenta.devolver'], change: 'Diga o estado.',
    }],
  }));
  const repaired = await afterNs5JourneysPromptStep(...taskOf('journeys20', scheduledPrompt(reviewed), { journeys: [BUSINESS[1]] }));
  assert.equal(statusOf(repaired).status, 'completed', statusOf(repaired).traceMsg);
  assert.equal(host.readJourney('settingsCoordenador')?.business.steps.length, SETTINGS[0].business.steps.length);
  assert.equal(host.readJourney('settingsCoordenador')?.group, 'settings', 'group was dropped');
  assert.deepEqual(host.readJourney('settingsCoordenador')?.tables, SETTINGS[0].tables);
}));
