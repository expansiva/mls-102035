/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/access60/agentNs5AccessStat.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { afterNs5AccessPromptStep, beforeNs5AccessPromptStep } from '/_102035_/l2/agentNewSolution5/steps/access60/agentNs5Access.js';
import { buildNs5AccessArtifact } from '/_102035_/l2/solution/gates/access60/contracts.js';
import { withoutDefsCreatedAt } from '/_102035_/l2/solution/helpers/defsCreatedAt.js';
import {
  accessFile,
  draftFile,
  journeyFile,
  journeyIndexFile,
  moduleFile,
  ontologyEntityFile,
  ontologyIndexFile,
  pipelineFile,
  readPipeline,
  renderDefsSource,
} from '/_102035_/l2/solution/fs.js';
import type { Ns5AccessGrant } from '/_102035_/l2/solution/types.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.join(HERE, 'fixtures/inscricaoEvento');
const MODULE = 'inscricaoEvento';

type Stored = { content: string; status: string; getValueInfo: () => Promise<{ content: string }>; getContent: () => Promise<string> };

function readFixture(file: string): string {
  return readFileSync(path.join(FIXTURE, file), 'utf8');
}

function installStor(): Record<string, Stored> {
  const files: Record<string, Stored> = {};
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
    async setContent(file, payload) { (file as unknown as Stored).content = String(payload?.content ?? ''); },
  } as typeof mls.stor.localStor;
  const put = (info: Parameters<typeof keyOf>[0], content: string) => {
    const file: Stored = { content, status: 'changed', getValueInfo: async () => ({ content: file.content }), getContent: async () => file.content };
    files[keyOf(info)] = file;
  };
  put(moduleFile(MODULE), readFixture('module.defs.ts'));
  put(pipelineFile(MODULE), readFixture('pipeline.json'));
  put(draftFile(MODULE, 'access60'), '');
  put(accessFile(MODULE), '');
  put(journeyIndexFile(MODULE), readFixture('journeys/index.defs.ts'));
  put(ontologyIndexFile(MODULE), readFixture('ontology/index.defs.ts'));
  for (const name of readdirSync(path.join(FIXTURE, 'journeys'))) {
    if (name !== 'index.defs.ts') put(journeyFile(MODULE, name.replace('.defs.ts', '')), readFixture(`journeys/${name}`));
  }
  for (const name of readdirSync(path.join(FIXTURE, 'ontology'))) {
    if (name !== 'index.defs.ts') put(ontologyEntityFile(MODULE, name.replace('.defs.ts', '')), readFixture(`ontology/${name}`));
  }
  return files;
}

function fileContent(files: Record<string, Stored>, info: { project?: number; level?: number; folder?: string; shortName?: string; extension?: string }): string {
  const key = [info.project, info.level, info.folder, info.shortName, info.extension].join('|');
  return files[key]?.content || '';
}

function fixedGrants(dropRegistrationEmail = false): Ns5AccessGrant[] {
  const draft = JSON.parse(readFixture('access60-draft.json')) as { grants: Ns5AccessGrant[] };
  return draft.grants.map(grant => {
    // l4_p4_337: creating an Inscricao also needs a row-by-row read of the RegistrationEmail it requires (not the actor person).
    if (grant.actorRef === 'publico') return { ...grant, entityRefs: [...grant.entityRefs, 'Evento', 'RegistrationEmail'] };
    if (dropRegistrationEmail && grant.grantId === 'consultarExportarInscritos') {
      return { ...grant, entityRefs: grant.entityRefs.filter(entityRef => entityRef !== 'RegistrationEmail') };
    }
    return grant;
  });
}

function contextOf(parent: mls.msg.AIAgentStep): mls.msg.ExecutionContext {
  return {
    message: { orderAt: '1', threadId: 'inscricao-stat' },
    task: { PK: 'inscricao-stat', iaCompressed: { longMemory: { moduleName: MODULE }, nextSteps: [parent] } },
  } as mls.msg.ExecutionContext;
}

async function runAccess(files: Record<string, Stored>, grants: Ns5AccessGrant[], statAttempt = 0, payload?: unknown) {
  const parent = { type: 'agent', stepId: 1, status: 'running', nextSteps: [] } as mls.msg.AIAgentStep;
  const persons = (JSON.parse(readFixture('access60-draft.json')) as { actors: Array<{ actorId: string; personEntity: string }> }).actors;
  const step = {
    type: 'agent',
    stepId: 2,
    status: 'running',
    prompt: JSON.stringify({ planId: 'access60', moduleName: MODULE, repairAttempt: 0, transportAttempt: 0, statAttempt }),
    interaction: {
      payload: [payload ?? { grants, actorPersons: persons.map(item => ({ actorRef: item.actorId, personEntity: item.personEntity })) }],
    },
  } as unknown as mls.msg.AIAgentStep;
  const intents = await afterNs5AccessPromptStep({} as never, contextOf(parent), parent, step, 1);
  return { intents, accessText: fileContent(files, accessFile(MODULE)) };
}

void test('green gate with statAttempt 0 schedules access60-stat-1 and does not approve', async () => {
  const files = installStor();
  const { intents } = await runAccess(files, fixedGrants());
  const added = intents.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.type === 'agent');
  assert.equal(added?.step.planning?.planId, 'access60-stat-1');
  assert.equal(added?.step.stepTitle, 'Access · J1');
  const prompt = JSON.parse(String(added?.step.prompt || '{}')) as { statAttempt: number };
  assert.equal(prompt.statAttempt, 1);
  assert.equal(intents.some(intent => intent.type === 'add-step' && intent.step.type === 'result'), false);
  const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.traceMsg, 'access60 scheduled the statistics judge.');
  assert.equal((await readPipeline(MODULE))?.steps.access60?.status, 'running');
});

void test('an empty judge answer writes the same access.defs.ts the gate would write', async () => {
  const files = installStor();
  const grants = fixedGrants();
  await runAccess(files, grants);
  const withoutJudge = fileContent(files, accessFile(MODULE));
  const { accessText, intents } = await runAccess(files, grants, 1, { items: [] });
  assert.equal(accessText, withoutJudge);
  assert.match(intents.find(intent => intent.type === 'update-status')?.traceMsg || '', /^access60 approved/);
  const draft = JSON.parse(readFixture('access60-draft.json')) as { actors: Array<{ actorId: string; personEntity: string }> };
  const written = fileContent(files, draftFile(MODULE, 'access60'));
  const saved = JSON.parse(written) as { actors: typeof draft.actors; grants: Ns5AccessGrant[] };
  const expected = renderDefsSource(accessFile(MODULE), `${MODULE}Access`, buildNs5AccessArtifact(MODULE, saved.actors, saved.grants), 'Ns5AccessArtifact');
  assert.equal(withoutDefsCreatedAt(accessText), expected);
  assert.equal(accessText.split('// createdAt:').length, 2);
});

void test('a valid statistic item adds one aggregateOnly grant and records its id', async () => {
  const files = installStor();
  const grants = fixedGrants(true);
  await runAccess(files, grants);
  const { accessText } = await runAccess(files, grants, 1, {
    items: [{
      actorRef: 'organizador',
      entityRef: 'RegistrationEmail',
      stepRef: 'acompanharInscricoes.verVagasOcupadas',
      title: 'Total de vagas ocupadas',
      description: 'O organizador vê o total de inscrições confirmadas.',
    }],
  });
  const saved = JSON.parse(fileContent(files, draftFile(MODULE, 'access60'))) as { grants: Ns5AccessGrant[] };
  const added = saved.grants.find(grant => grant.grantId === 'organizadorEstatisticaRegistrationEmail');
  assert.ok(added);
  assert.equal(saved.grants.length, grants.length + 1);
  assert.equal(added?.disclosure.mode, 'aggregateOnly');
  assert.equal(added?.dataScope.mode, 'organization');
  assert.equal(added?.entityRefs[0], 'RegistrationEmail');
  assert.match(accessText, /organizadorEstatisticaRegistrationEmail/);
  const state = (await readPipeline(MODULE))?.steps.access60;
  assert.equal(state?.status, 'approved');
  assert.deepEqual(state?.statJudge?.added, ['organizadorEstatisticaRegistrationEmail']);
});

void test('a discarded item is recorded and the module still approves', async () => {
  const files = installStor();
  const grants = fixedGrants();
  await runAccess(files, grants);
  const before = fileContent(files, accessFile(MODULE));
  await runAccess(files, grants, 1, {
    items: [{
      actorRef: 'organizador',
      entityRef: 'Evento',
      stepRef: 'acompanharInscricoes.verVagasOcupadas',
      title: 'Evento',
      description: 'Já coberto.',
    }],
  });
  assert.equal(fileContent(files, accessFile(MODULE)), before);
  const state = (await readPipeline(MODULE))?.steps.access60;
  assert.equal(state?.status, 'approved');
  assert.equal(state?.statJudge?.discarded[0]?.code, 'NS5_ACCESS_STAT_ALREADY_COVERED');
  assert.deepEqual(state?.statJudge?.added, []);
});

void test('a garbage payload approves the grants already accepted and records statJudge.error', async () => {
  const files = installStor();
  const grants = fixedGrants();
  await runAccess(files, grants);
  const before = fileContent(files, accessFile(MODULE));
  const { intents } = await runAccess(files, grants, 1, { nope: true });
  assert.equal(fileContent(files, accessFile(MODULE)), before);
  assert.match(intents.find(intent => intent.type === 'update-status')?.traceMsg || '', /^access60 approved/);
  const state = (await readPipeline(MODULE))?.steps.access60;
  assert.equal(state?.status, 'approved');
  assert.match(state?.statJudge?.error || '', /no usable payload/);
});

void test('the judge prompt lists entity capabilities', async () => {
  const files = installStor();
  await runAccess(files, fixedGrants());
  const parent = { type: 'agent', stepId: 1, status: 'running', nextSteps: [] } as mls.msg.AIAgentStep;
  const step = {
    type: 'agent',
    stepId: 3,
    status: 'waiting_human_input',
    prompt: JSON.stringify({ planId: 'access60', moduleName: MODULE, statAttempt: 1 }),
  } as mls.msg.AIAgentStep;
  const intents = await beforeNs5AccessPromptStep({} as never, contextOf(parent), parent, step, 1);
  const ready = intents.find((intent): intent is mls.msg.AgentIntentPromptReady => intent.type === 'prompt_ready');
  assert.match(ready?.humanPrompt || '', /count: Apresenta ao organizador o total de vagas ocupadas/);
  assert.equal(ready?.tools?.[0]?.function.name, 'submitNs5AccessStat');
});
