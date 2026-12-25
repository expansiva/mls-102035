/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/assemblyRepair.test.ts" enhancement="_blank"/>

// l4_p4_435: an error of one entity that only shows on the ontology assembly goes back to that entity, and
// when no repair round is left the code writes a missing `status` column from `lifecycleStates`.
// l4_p4_445: before that, the one `enum` column that already holds the states becomes `status`.
// The module is invented.

import { readLog } from '/_102035_/l2/solution/log/store.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { beforeNs5OntologyPromptStep, parallelEntityStep } from '/_102035_/l2/agentNewSolution5/steps/ontology30/agentNs5Ontology.js';
import {
  accessFile, draftFile, integrationFile, journeyFile, journeyIndexFile, moduleFile, ontologyEntityFile, ontologyIndexFile, pipelineFile,
  readDefsJson, readJson, workflowsFile,
} from '/_102035_/l2/solution/fs.js';
import type { Ns5AccessArtifact, Ns5IntegrationArtifact, Ns5PipelineState } from '/_102035_/l2/solution/types.js';

const MODULE = 'oficinaBicicleta';
const MONOREPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');
const COLUMN = 'NS5_ONTOLOGY_LIFECYCLE_STATUS_COLUMN';

interface Case {
  /** The `status` field the model sent. */
  status?: Record<string, unknown>;
  actor?: string;
  arrivesAt?: string;
  /** A link of the index to something that is not there: an error of no entity. */
  badLink?: boolean;
  /** Columns of Conserto in place of `status`, cited by its key, its move, and the access and integration files. */
  columns?: Record<string, unknown>;
}

const NO_VALUES = { type: 'string', required: true, indexed: true, title: 'Situação', filledBy: 'module' };

function defs(name: string, value: unknown): string {
  return `export const ${name} = ${JSON.stringify(value, null, 2)} as const;\n\nexport default ${name};\n`;
}

function entity(entityId: string, extra: Record<string, unknown>, fields: Record<string, unknown>): Record<string, unknown> {
  return {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1', moduleName: MODULE, entityId, title: entityId, description: entityId,
    displayField: 'name', relationships: {}, capabilities: {}, rules: [], writer: 'journey', kind: 'entity', class: 'core',
    storage: { target: 'moduleDatabase', table: `oficinabicicleta_${entityId.toLowerCase()}`, kind: 'relational' },
    record: {
      fields: {
        id: { type: 'uuid', required: true, derived: true, indexed: true, title: 'Id' },
        version: { type: 'integer', required: true, derived: true },
        name: { type: 'string', required: true, indexed: true, title: 'Nome' },
        ...fields,
        details: { type: 'object', required: true, fields: {} },
      },
    },
    ...extra,
  };
}

function install(options: Case = {}): void {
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

  put(moduleFile(MODULE), defs('oficinaBicicletaModule', {
    schemaVersion: '2026-09-10-ns5-module-v2', moduleName: MODULE, title: 'Oficina', userLanguage: 'pt-BR',
    productLanguages: ['pt-BR'], defaultLanguage: 'pt-BR', sourcePrompt: 'consertos de bicicleta e peças',
  }));
  put(pipelineFile(MODULE), JSON.stringify({
    schemaVersion: '2026-09-10-ns5-pipeline-v1', flowId: 'agentNewSolution5', moduleName: MODULE, status: 'running',
    steps: { module10: { status: 'approved', actors: [{ actorId: 'mecanico', kind: 'internal', origin: 'named', title: 'Mecânico', description: 'conserta' }] }, journeys20: { status: 'approved' }, workflows50: { status: 'approved' } },
    sourcePrompt: 'consertos de bicicleta e peças', invocation: { module: MODULE },
  }));
  put(journeyIndexFile(MODULE), defs('oficinaBicicletaJourneyIndex', {
    schemaVersion: '2026-09-10-ns5-journey-v1', moduleName: MODULE,
    journeys: [{ journeyId: 'registrarConserto', actorRef: 'mecanico', title: 'Registrar conserto' }],
  }));
  put(journeyFile(MODULE, 'registrarConserto'), defs('registrarConsertoJourney', {
    schemaVersion: '2026-09-10-ns5-journey-v1', journeyId: 'registrarConserto',
    business: {
      actorRef: 'mecanico', title: 'Registrar conserto', goal: 'registrar', entry: { mode: 'coldStart' },
      steps: ['Conserto', 'Peca'].map(id => ({ stepId: `criar${id}`, kind: 'act', entity: id, effect: 'create', title: id, description: id })),
      outcome: { statement: 'registrado', evidence: ['registro'] },
    },
  }));
  put(workflowsFile(MODULE), defs('oficinaBicicletaWorkflows', {
    schemaVersion: '2026-09-17-ns5-workflows-v3', moduleName: MODULE, processes: [], journeyDecisions: [],
  }));

  const planned = (entityId: string) => ({
    entityId, kind: 'entity', family: 'tdm', title: entityId, description: entityId, displayField: 'name', writer: 'journey',
    class: 'core', storage: { target: 'moduleDatabase', table: `oficinabicicleta_${entityId.toLowerCase()}`, kind: 'relational' },
  });
  put(draftFile(MODULE, 'ontology30-plan'), JSON.stringify({
    moduleName: MODULE, businessDomain: 'Oficina', entities: [planned('Conserto'), planned('Peca')],
    relationships: options.badLink
      ? [{ relationshipId: 'fornecedorPeca', from: 'Fornecedor', to: 'Peca', type: 'oneToMany', required: false, mode: 'mdmRelationship', description: 'fornece' }]
      : [],
  }));
  const conserto = entity('Conserto', {
    lifecycleStates: [{ state: 'recebido', reachedBy: 'actor' }, { state: 'pronto', reachedBy: 'actor' }],
    transitions: [{ transitionId: 'concluir', from: ['recebido'], to: options.arrivesAt ?? 'pronto', by: [options.actor ?? 'mecanico'], description: 'conclui' }],
  }, options.columns ?? { status: options.status ?? NO_VALUES });
  if (options.columns) {
    conserto.uniqueKeys = [['name', 'situacao']];
    (conserto.transitions as Array<Record<string, unknown>>)[0].payload = ['situacao'];
    put(accessFile(MODULE), defs('oficinaBicicletaAccess', {
      moduleName: MODULE,
      grants: [{ grantId: 'ver', disclosure: { mode: 'fieldsOnly', allowedFields: ['Conserto.situacao', 'Conserto.name'], deniedFields: ['Peca.situacao'] } }],
    }));
    put(integrationFile(MODULE), defs('oficinaBicicletaIntegration', {
      moduleName: MODULE,
      inbound: [{ id: 'chegada', maps: [{ field: 'Conserto.situacao', from: 'Conserto.situacao' }] }],
      outbound: [{ id: 'saida', on: 'Conserto.concluir', carries: ['Conserto.situacao'] }],
    }));
    put(draftFile(MODULE, 'access60'), JSON.stringify({
      grants: [{ grantId: 'ver', disclosure: { mode: 'fieldsOnly', deniedFields: ['Conserto.situacao'] } }], normalizations: [],
    }));
    put(draftFile(MODULE, 'integration70'), JSON.stringify({
      inbound: [], outbound: [{ id: 'saida', carries: ['Conserto.situacao', 'Conserto.name'] }],
    }));
  }
  put(draftFile(MODULE, 'ontology30-entity-Conserto'), JSON.stringify({ entity: conserto }));
  put(draftFile(MODULE, 'ontology30-entity-Peca'), JSON.stringify({ entity: entity('Peca', {}, {}) }));
  put(draftFile(MODULE, 'ontology30'), '');
  put(ontologyIndexFile(MODULE), '');
  for (const id of ['Conserto', 'Peca']) put(ontologyEntityFile(MODULE, id), '');
}

async function runFinalize(entityRepairRound: number): Promise<mls.msg.AgentIntent[]> {
  const parent = { type: 'agent', stepId: 1, status: 'running', nextSteps: [] } as mls.msg.AIAgentStep;
  const context = {
    message: { orderAt: '1', threadId: 'assembly-repair' },
    task: { PK: 'assembly-repair', iaCompressed: { longMemory: { moduleName: MODULE }, nextSteps: [parent] } },
  } as mls.msg.ExecutionContext;
  const step = {
    type: 'agent', stepId: 2, status: 'running', nextSteps: [],
    prompt: JSON.stringify({ planId: 'ontology30', moduleName: MODULE, stage: 'finalize', entityRepairRound }),
  } as mls.msg.AIAgentStep;
  return beforeNs5OntologyPromptStep({} as never, context, parent, step, 3, step.prompt);
}

function repairOf(intents: mls.msg.AgentIntent[]): Record<string, string> {
  const repair = intents.find(intent => intent.type === 'add-step' && 'executionMode' in intent && intent.executionMode?.type === 'parallel');
  assert.ok(repair && repair.type === 'add-step', 'an entity repair is scheduled');
  return (JSON.parse(String(repair.step.prompt)) as { entityFeedback: Record<string, string> }).entityFeedback;
}

/** l4_p4_463: no round or nothing to repair: approved, nothing scheduled again, and the gate lines in the log. */
async function assertPending(round: number, error: RegExp): Promise<void> {
  const intents = await runFinalize(round);
  const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.status, 'completed', status?.traceMsg);
  assert.equal((await ontologyState())?.status, 'approved');
  const log = await readLog(mls.actualProject || 0, MODULE, 'l4');
  assert.match((log?.lines || []).map(line => line.why).join('\n'), error);
}

async function ontologyState() {
  return (await readJson<Ns5PipelineState>(pipelineFile(MODULE)))?.steps.ontology30;
}

async function written(): Promise<{ type: string; indexed: boolean; values: unknown }> {
  const draft = await readJson<{ entities: Array<{ entityId: string; record: { fields: { status: { type: string; indexed: boolean; values: unknown } } } }> }>(draftFile(MODULE, 'ontology30'));
  return draft!.entities.find(item => item.entityId === 'Conserto')!.record.fields.status;
}

/** `install` replaces the stor. Agent prompts and schemas stay on disk. */
function allowAgentFilesFromDisk(): void {
  const files = mls.stor.files as Record<string, unknown>;
  mls.stor.files = new Proxy(files, {
    get(target, key) {
      if (typeof key === 'symbol' || key in target) return target[key as string];
      const parts = String(key).split('|');
      if (parts.length !== 5) return undefined;
      const [project, level, folder, shortName, extension] = parts;
      const filePath = path.join(MONOREPO, `mls-${project}`, `l${level}`, folder, `${shortName}${extension}`);
      try {
        const content = readFileSync(filePath, 'utf8');
        return { content, status: 'unchanged', getValueInfo: async () => ({ content }), getContent: async () => content };
      } catch {
        return undefined;
      }
    },
  }) as typeof mls.stor.files;
}

/** The platform reuses the child with `prompt` = `entity:<Name>`. The request stays on the parent. */
async function entityHumanPrompt(entityId: string, entityFeedback: Record<string, string>): Promise<string> {
  allowAgentFilesFromDisk();
  const plan = await readJson<Parameters<typeof parallelEntityStep>[3]>(draftFile(MODULE, 'ontology30-plan'));
  assert.ok(plan);
  const root = { type: 'agent', stepId: 1, nextSteps: [] } as mls.msg.AIAgentStep;
  const context = {
    message: { orderAt: '1', threadId: 'repair-request' },
    task: { PK: 'repair-request', iaCompressed: { longMemory: { moduleName: MODULE }, nextSteps: [root] } },
  } as mls.msg.ExecutionContext;
  const intent = parallelEntityStep(context, { stepId: 7 } as mls.msg.AIAgentStep, 'agentNewSolution5', plan, 1, [entityId], entityFeedback);
  const host = { ...(intent.step as object), stepId: 26 } as mls.msg.AIAgentStep;
  const arg = `entity:${entityId}`;
  const child = { type: 'agent', stepId: 27, prompt: arg, nextSteps: [] } as mls.msg.AIAgentStep;
  const out = await beforeNs5OntologyPromptStep({} as never, context, host, child, 3, arg);
  const ready = out.find(item => item.type === 'prompt_ready');
  assert.ok(ready && ready.type === 'prompt_ready', JSON.stringify(out).slice(0, 500));
  return ready.humanPrompt;
}

void test('l4_p4_442: the child step reads only its own repair request from the parent prompt', async () => {
  const cases = {
    conference: 'ERROR NS5_SAMPLE_FIELD entities.Conserto.displayField: MARK_CONFERENCE apelido is not a field of Conserto.',
    decide: 'ERROR NS5_ONTOLOGY_DECIDE_NEEDS_BRANCH entities.Conserto.transitions: MARK_DECIDE Conserto has a decide step in journey escolherPeca (escolher).',
    reread: 'The repairs of this round made the checks below fail. Change only what they ask; keep everything else as it is.\nMARK_REREAD Conserto has no way out of a row opened by mistake.',
  } as const;
  for (const [name, own] of Object.entries(cases)) {
    const other = `MARK_OTHER_${name} belongs to Peca only`;
    install();
    const prompt = await entityHumanPrompt('Conserto', { Conserto: own, Peca: other });
    assert.match(prompt, /## Deterministic repair required/u, name);
    assert.match(prompt, new RegExp(name === 'conference' ? 'MARK_CONFERENCE' : name === 'decide' ? 'MARK_DECIDE' : 'MARK_REREAD'), name);
    assert.equal(prompt.includes(other), false, `${name} must not carry the other table`);
    install();
    const quiet = await entityHumanPrompt('Peca', { Conserto: own });
    assert.equal(quiet.includes('Deterministic repair required'), false, `${name}: a table with no request stays without one`);
    assert.equal(quiet.includes('MARK_'), false, name);
  }
});

void test('l4_p4_435: an assembly error of one entity goes back to that entity only', async () => {
  for (const round of [0, 1]) {
    install();
    const feedback = repairOf(await runFinalize(round));
    assert.deepEqual(Object.keys(feedback), ['Conserto']);
    assert.equal(feedback.Conserto, `ERROR ${COLUMN} entities.Conserto.record.fields.status: Conserto has a lifecycle and no indexed 'status' column covering recebido|pronto.`);
    assert.notEqual((await ontologyState())?.status, 'approved', 'nothing is approved yet');
  }
  install({ actor: 'cliente' });
  assert.match(repairOf(await runFinalize(0)).Conserto, /NS5_ONTOLOGY_TRANSITION_ACTOR_UNKNOWN entities\.Conserto\.transitions\.concluir\.by/);
});

void test('l4_p4_435: an error of the index, alone or with an entity one, is a line', async () => {
  const valid = { type: 'enum', required: true, indexed: true, values: ['recebido', 'pronto'] };
  for (const [status, round] of [[valid, 0], [undefined, 0], [undefined, 2]] as const) {
    install({ badLink: true, status });
    await assertPending(round, /NS5_ONTOLOGY_RELATIONSHIP_ENDPOINT relationships\.fornecedorPeca\.from/);
  }
});

void test('l4_p4_435: no round left, another entity error is a line, and a missing state is not invented', async () => {
  for (const options of [{ actor: 'cliente' }, { arrivesAt: 'entregue' }]) {
    // 10: a round judge35 scheduled; it has no budget of its own either.
    for (const round of [2, 10]) {
      install(options);
      await assertPending(round, /NS5_ONTOLOGY_TRANSITION_/);
    }
  }
});

void test('l4_p4_435: no round left and only the status column: the code writes it and records it', async () => {
  install();
  const intents = await runFinalize(2);
  const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.status, 'completed');
  assert.match(String(status?.traceMsg), /^ontology30 approved: .* \| entity Conserto: the code wrote record\.fields\.status from lifecycleStates; the name of recebido, pronto is missing \(the title is the state code\)$/);
  assert.deepEqual(await written(), {
    ...NO_VALUES, type: 'enum', indexed: true,
    values: [{ value: 'recebido', title: 'recebido' }, { value: 'pronto', title: 'pronto' }],
  });
  const state = await ontologyState();
  assert.equal(state?.status, 'approved');
  assert.deepEqual(state?.normalizations?.filter(item => item.kind === 'statusColumnFromLifecycle'), [{
    kind: 'statusColumnFromLifecycle', entityId: 'Conserto',
    detail: 'record.fields.status: enum, indexed, values copied from lifecycleStates recebido|pronto; title is the state code for recebido|pronto',
  }]);
});

void test('l4_p4_435: a name the model already gave a state is kept', async () => {
  install({ status: { type: 'enum', required: true, indexed: true, title: 'Situação', values: [{ value: 'recebido', title: 'Recebido' }] } });
  const intents = await runFinalize(2);
  assert.match(JSON.stringify(intents), /the name of pronto is missing/);
  assert.deepEqual((await written()).values, [{ value: 'recebido', title: 'Recebido' }, { value: 'pronto', title: 'pronto' }]);
});

const STATES = [{ value: 'recebido', title: 'Recebido' }, { value: 'pronto', title: 'Pronto' }];
const stateColumn = (extra: Record<string, unknown> = {}) => ({ type: 'enum', required: true, indexed: true, title: 'Situação', values: STATES, ...extra });

interface Written { displayField: string; uniqueKeys: string[][]; transitions: Array<{ payload: string[] }>; record: { fields: Record<string, Record<string, unknown>> } }

async function conserto(): Promise<Written> {
  const draft = await readJson<{ entities: Array<Written & { entityId: string }> }>(draftFile(MODULE, 'ontology30'));
  return draft!.entities.find(item => item.entityId === 'Conserto')!;
}

/** The columns that hold exactly the states, by name. */
async function stateColumns(): Promise<string[]> {
  return Object.entries((await conserto()).record.fields)
    .filter(([, field]) => JSON.stringify((field.values as Array<{ value: string }> | undefined)?.map(item => item.value)) === '["recebido","pronto"]')
    .map(([name]) => name);
}

const citations = async () => ({
  access: (await readDefsJson<Ns5AccessArtifact>(accessFile(MODULE)))!.grants[0].disclosure,
  integration: (await readDefsJson<Ns5IntegrationArtifact>(integrationFile(MODULE)))!,
});

const renames = async () => (await ontologyState())?.normalizations?.filter(item => item.kind.startsWith('statusColumnFrom'));

void test('l4_p4_445: the one column that holds the states becomes `status`, and whoever cites it follows', async () => {
  install({ columns: { situacao: stateColumn(), turno: stateColumn({ values: ['manha', 'tarde'], title: 'Turno' }) } });
  const intents = await runFinalize(0);
  assert.equal(intents.some(intent => intent.type === 'add-step' && 'executionMode' in intent && intent.executionMode?.type === 'parallel'), false);
  assert.equal((await ontologyState())?.status, 'approved');
  const written = await conserto();
  assert.deepEqual(Object.keys(written.record.fields), ['id', 'version', 'name', 'status', 'turno', 'details']);
  assert.deepEqual(written.record.fields.status, { ...stateColumn(), filledBy: 'module' });
  assert.deepEqual(await stateColumns(), ['status']);
  assert.deepEqual(written.uniqueKeys, [['name', 'status']]);
  assert.deepEqual(written.transitions[0].payload, ['status']);
  assert.deepEqual(await renames(), [{
    kind: 'statusColumnFromEnum', entityId: 'Conserto',
    detail: 'record.fields.situacao → record.fields.status: its values are the lifecycleStates recebido|pronto',
  }]);
  const { access, integration } = await citations();
  assert.deepEqual(access.allowedFields, ['Conserto.status', 'Conserto.name']);
  assert.deepEqual(access.deniedFields, ['Peca.situacao']);
  assert.deepEqual(integration.inbound[0].maps, [{ field: 'Conserto.status', from: 'Conserto.situacao' }]);
  assert.deepEqual(integration.outbound[0].carries, ['Conserto.status']);
  assert.equal(integration.outbound[0].on, 'Conserto.concluir');
});

void test('l4_p4_445: the drafts access60 and integration70 start a repair from cite the new name too', async () => {
  install({ columns: { situacao: stateColumn() } });
  await runFinalize(0);
  const access = await readJson<Ns5AccessArtifact>(draftFile(MODULE, 'access60'));
  assert.deepEqual(access?.grants[0].disclosure.deniedFields, ['Conserto.status']);
  const integration = await readJson<Ns5IntegrationArtifact>(draftFile(MODULE, 'integration70'));
  assert.deepEqual(integration?.outbound[0].carries, ['Conserto.status', 'Conserto.name']);
});

void test('l4_p4_445: with no column that holds exactly the states, the repair and the last round stay as they were', async () => {
  const columns = { situacao: stateColumn({ values: ['recebido', 'pronto', 'entregue'] }) };
  install({ columns });
  assert.match(repairOf(await runFinalize(0)).Conserto, /NS5_ONTOLOGY_LIFECYCLE_STATUS_COLUMN/);
  install({ columns });
  await runFinalize(2);
  assert.deepEqual(Object.keys((await conserto()).record.fields), ['id', 'version', 'name', 'situacao', 'details', 'status']);
  assert.deepEqual(await stateColumns(), ['status']);
  assert.deepEqual((await renames())?.map(item => item.kind), ['statusColumnFromLifecycle']);
  assert.deepEqual((await citations()).access.allowedFields, ['Conserto.situacao', 'Conserto.name']);
});

void test('l4_p4_445: with two columns that hold the states, none is renamed', async () => {
  const columns = { situacao: stateColumn(), etapa: stateColumn({ title: 'Etapa' }) };
  install({ columns });
  assert.match(repairOf(await runFinalize(0)).Conserto, /NS5_ONTOLOGY_LIFECYCLE_STATUS_COLUMN/);
  install({ columns });
  await runFinalize(2);
  assert.deepEqual(Object.keys((await conserto()).record.fields), ['id', 'version', 'name', 'situacao', 'etapa', 'details', 'status']);
  assert.deepEqual((await renames())?.map(item => item.kind), ['statusColumnFromLifecycle']);
  assert.deepEqual((await citations()).access.allowedFields, ['Conserto.situacao', 'Conserto.name']);
});
