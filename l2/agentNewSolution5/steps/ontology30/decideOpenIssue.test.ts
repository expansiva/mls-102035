/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/decideOpenIssue.test.ts" enhancement="_blank"/>

// l4_p4_265 s2a: the last own repair round of the entity fan-out concludes an entity whose ONLY error is
// NS5_ONTOLOGY_DECIDE_NEEDS_BRANCH (the cause is in the journey, judge35 repairs it) and records it on the
// step state. The files below are the `financeiro` of the rebuildAll batch (mls-102047@3cbdfb78): its
// `Recebimento` kept three transitions with no origin state, so the decide `escolherFormaPagamento` of
// `receberTitulo` had no branch, and the step died with "entities remain invalid after repair: Recebimento".
// `pipeline/pipeline.json` is that file cut to the steps ontology30 reads (module10, journeys20, workflows50).

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { beforeNs5OntologyPromptStep } from '/_102035_/l2/agentNewSolution5/steps/ontology30/agentNs5Ontology.js';
import {
  draftFile, journeyFile, journeyIndexFile, moduleFile, ontologyEntityFile, ontologyIndexFile, pipelineFile,
  readJson, workflowsFile,
} from '/_102035_/l2/solution/fs.js';
import { readLog } from '/_102035_/l2/solution/log/store.js';
import type { Ns5PipelineState } from '/_102035_/l2/solution/types.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.join(HERE, 'fixtures/financeiro');
const MODULE = 'financeiro';
const ENTITIES = ['Pagador', 'TituloReceber', 'Recebimento', 'StripePaymentIntent', 'ReceivablesDashboard'];
const DECIDE = 'NS5_ONTOLOGY_DECIDE_NEEDS_BRANCH';

function readFixture(file: string): string {
  return readFileSync(path.join(FIXTURE, file), 'utf8');
}

type Stored = { content: string; status: string; getValueInfo: () => Promise<{ content: string }>; getContent: () => Promise<string> };

/** The module on disk, the entity drafts, and empty slots for what the step writes. `edit` changes a draft text. */
function installFinanceiroStor(edit: (entityId: string, text: string) => string = (_id, text) => text): void {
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
  put(pipelineFile(MODULE), readFixture('pipeline/pipeline.json'));
  put(workflowsFile(MODULE), readFixture('workflows.defs.ts'));
  put(journeyIndexFile(MODULE), readFixture('journeys/index.defs.ts'));
  for (const name of readdirSync(path.join(FIXTURE, 'journeys'))) {
    if (name !== 'index.defs.ts') put(journeyFile(MODULE, name.replace('.defs.ts', '')), readFixture(`journeys/${name}`));
  }
  put(draftFile(MODULE, 'ontology30-plan'), readFixture('pipeline/ontology30-plan-draft.json'));
  put(draftFile(MODULE, 'ontology30'), '');
  put(ontologyIndexFile(MODULE), '');
  for (const entityId of ENTITIES) {
    put(draftFile(MODULE, `ontology30-entity-${entityId}`), edit(entityId, readFixture(`pipeline/ontology30-entity-${entityId}-draft.json`)));
    put(ontologyEntityFile(MODULE, entityId), '');
  }
}

async function runFinalize(entityRepairRound: number): Promise<{ intents: mls.msg.AgentIntent[] }> {
  const parent = { type: 'agent', stepId: 1, status: 'running', nextSteps: [] } as mls.msg.AIAgentStep;
  const context = {
    message: { orderAt: '1', threadId: 'financeiro-decide' },
    task: { PK: 'financeiro-decide', iaCompressed: { longMemory: { moduleName: MODULE }, nextSteps: [parent] } },
  } as mls.msg.ExecutionContext;
  const step = {
    type: 'agent',
    stepId: 2,
    status: 'running',
    nextSteps: [],
    prompt: JSON.stringify({ planId: 'ontology30', moduleName: MODULE, stage: 'finalize', entityRepairRound }),
  } as mls.msg.AIAgentStep;
  const intents = await beforeNs5OntologyPromptStep({} as never, context, parent, step, 3, step.prompt);
  return { intents };
}

function statusOf(intents: mls.msg.AgentIntent[]): mls.msg.AgentIntentUpdateStatus {
  const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.ok(status, 'the step reports a status');
  return status;
}

/** Same journey and entity, a second error next to the decide one: the display field names no path. */
function breakDisplayField(text: string): string {
  const json = JSON.parse(text) as { entity: { displayField: string } };
  json.entity.displayField = 'noSuchField';
  return JSON.stringify(json);
}

void test('l4_p4_265 s2a: round 0 and round 1 still repair the entity with the DECIDE feedback', async () => {
  for (const round of [0, 1]) {
    installFinanceiroStor();
    const { intents } = await runFinalize(round);
    const repair = intents.find(intent => intent.type === 'add-step' && 'executionMode' in intent && intent.executionMode?.type === 'parallel');
    assert.ok(repair && repair.type === 'add-step', `round ${round} schedules the entity repair`);
    const args = JSON.parse(String(repair.step.prompt)) as { entityFeedback: Record<string, string> };
    assert.deepEqual(Object.keys(args.entityFeedback), ['Recebimento']);
    assert.match(args.entityFeedback.Recebimento, /^ERROR NS5_ONTOLOGY_DECIDE_NEEDS_BRANCH entities\.Recebimento\.transitions: Recebimento has a decide step in journey receberTitulo \(escolherFormaPagamento\)/);
    const pipeline = await readJson<Ns5PipelineState>(pipelineFile(MODULE));
    assert.equal(pipeline?.steps.ontology30, undefined, 'nothing is approved yet');
  }
});

void test('l4_p4_265 s2a: the last round with only the DECIDE concludes, writes the entity and records the open issue', async () => {
  installFinanceiroStor();
  const { intents } = await runFinalize(2);
  const status = statusOf(intents);
  assert.equal(status.status, 'completed');
  assert.match(String(status.traceMsg), /^ontology30 approved: /);
  assert.match(String(status.traceMsg), / \| entity Recebimento concluded with NS5_ONTOLOGY_DECIDE_NEEDS_BRANCH for judge35 to repair: Recebimento has a decide step in journey receberTitulo \(escolherFormaPagamento\)/);
  const pipeline = await readJson<Ns5PipelineState>(pipelineFile(MODULE));
  const state = pipeline?.steps.ontology30;
  assert.equal(state?.status, 'approved');
  assert.equal(state?.openIssues?.length, 1);
  assert.equal(state?.openIssues?.[0].code, DECIDE);
  assert.equal(state?.openIssues?.[0].entityId, 'Recebimento');
  assert.match(String(state?.openIssues?.[0].message), /^Recebimento has a decide step in journey receberTitulo \(escolherFormaPagamento\): declare at least two transitions leaving the same state/);
  assert.deepEqual(Object.keys(state?.openIssues?.[0] ?? {}).sort(), ['code', 'entityId', 'message']);
  assert.ok(state?.artifactPaths?.includes('l4/financeiro/ontology/Recebimento.defs.ts'), 'the entity is written as it is');
  const draft = await readJson<{ entities: Array<{ entityId: string }>; openIssues: unknown[] }>(draftFile(MODULE, 'ontology30'));
  assert.deepEqual(draft?.entities.map(item => item.entityId).sort(), [...ENTITIES].sort());
  assert.equal(draft?.openIssues.length, 1);
});

void test('l4_p4_265 s2a: a clean ontology records no open issue', async () => {
  installFinanceiroStor((entityId, text) => {
    if (entityId !== 'Recebimento') return text;
    const json = JSON.parse(text) as { entity: { transitions: Array<{ from: string[] }> } };
    json.entity.transitions[0].from = ['confirmed'];
    return JSON.stringify(json);
  });
  const { intents } = await runFinalize(2);
  assert.doesNotMatch(String(statusOf(intents).traceMsg), /concluded with/);
  const pipeline = await readJson<Ns5PipelineState>(pipelineFile(MODULE));
  assert.equal(pipeline?.steps.ontology30?.status, 'approved');
  assert.equal(pipeline?.steps.ontology30?.openIssues, undefined);
  assert.deepEqual((await readLog(mls.actualProject || 0, MODULE, 'l4'))?.lines, [], 'a clean run leaves no line');
});

/** l4_p4_463: the step goes on: approved, and `log.json` says each entity that is not right. */
async function assertPending(round: number, items: string[]): Promise<void> {
  const { intents } = await runFinalize(round);
  const status = statusOf(intents);
  assert.equal(status.status, 'completed', status.traceMsg);
  const state = (await readJson<Ns5PipelineState>(pipelineFile(MODULE)))?.steps.ontology30;
  assert.equal(state?.status, 'approved');
  const log = await readLog(mls.actualProject || 0, MODULE, 'l4');
  assert.deepEqual((log?.lines || []).map(line => `${line.item} ${line.type}`).sort(), items.map(item => `${item} error`).sort());
}

void test('l4_p4_265 s2a: another error on the same entity is a line and the run goes on', async () => {
  installFinanceiroStor((entityId, text) => entityId === 'Recebimento' ? breakDisplayField(text) : text);
  await assertPending(2, ['ontology:Recebimento']);
});

void test('l4_p4_265 s2a: another error on another entity gives one line for each', async () => {
  installFinanceiroStor((entityId, text) => entityId === 'TituloReceber' ? breakDisplayField(text) : text);
  // Recebimento has only the DECIDE: it stays an open issue for judge35, not a line.
  await assertPending(2, ['ontology:TituloReceber']);
});

void test('l4_p4_265 s2a: a round judge35 schedules writes the DECIDE as a line', async () => {
  installFinanceiroStor();
  await assertPending(10, ['ontology:Recebimento']);
});

void test('l4_p4_463: an entity with no readable draft at the last round leaves the list, with a line', async () => {
  installFinanceiroStor((entityId, text) => entityId === 'Pagador' ? '' : text);
  const { intents } = await runFinalize(2);
  assert.equal(statusOf(intents).status, 'completed', statusOf(intents).traceMsg);
  const draft = await readJson<{ entities: Array<{ entityId: string }> }>(draftFile(MODULE, 'ontology30'));
  assert.equal(draft?.entities.some(entity => entity.entityId === 'Pagador'), false);
  const log = await readLog(mls.actualProject || 0, MODULE, 'l4');
  assert.ok(log?.lines.some(line => line.item === 'ontology:Pagador' && line.type === 'error'));
});

void test('l4_p4_265 s3: a failure with no check behind it (plan draft missing) records no codes', async () => {
  installFinanceiroStor();
  const key = mls.stor.getKeyToFile(draftFile(MODULE, 'ontology30-plan') as Parameters<typeof mls.stor.getKeyToFile>[0]);
  (mls.stor.files as unknown as Record<string, Stored>)[key].content = '';
  const { intents } = await runFinalize(2);
  assert.equal(statusOf(intents).status, 'failed');
  const state = (await readJson<Ns5PipelineState>(pipelineFile(MODULE)))?.steps.ontology30;
  assert.equal(state?.status, 'failed');
  assert.match(String(state?.error), /plan draft is missing/);
  assert.equal('codes' in (state || {}), false);
});
