/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/judge35/decideOpenIssue.test.ts" enhancement="_blank"/>

// l4_p4_265 s2b: judge35 sends an open `NS5_ONTOLOGY_DECIDE_NEEDS_BRANCH` back to the journey. The files in
// `fixtures/financeiro/` are the `financeiro` of the rebuildAll batch (mls-102047@3cbdfb78): module, workflows
// and journeys are literal copies; `ontology/*` and `pipeline.json` are what the real ontology30 finalize
// (l4_p4_265 s2a, `decideOpenIssue.test.ts` of that step) writes for that batch at its last own round, because
// the batch itself stopped there and left no ontology on disk. `Recebimento` keeps three transitions with no
// origin state, so the decide `escolherFormaPagamento` of `receberTitulo` has no branch.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { beforeNs5JudgePromptStep } from '/_102035_/l2/agentNewSolution5/steps/judge35/agentNs5Judge.js';
import {
  collectNs5JudgeDecideIssues,
  decideNs5JudgeDecideAction,
  NS5_JUDGE_MAX_ONTOLOGY_REPAIRS,
  NS5_JUDGE_MAX_REPAIRS,
} from '/_102035_/l2/agentNewSolution5/steps/judge35/contracts.js';
import {
  agentFile, draftFile, journeyFile, journeyIndexFile, moduleFile, ontologyEntityFile, ontologyIndexFile, pipelineFile,
  readDefsJson, readJson, workflowsFile,
} from '/_102035_/l2/solution/fs.js';
import type { Ns5JourneyArtifact, Ns5PipelineState } from '/_102035_/l2/solution/types.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.join(HERE, 'fixtures/financeiro');
const MODULE = 'financeiro';
const ENTITIES = ['Pagador', 'TituloReceber', 'Recebimento', 'StripePaymentIntent', 'ReceivablesDashboard'];
const DECIDE = 'NS5_ONTOLOGY_DECIDE_NEEDS_BRANCH';

function readFixture(file: string): string {
  return readFileSync(path.join(FIXTURE, file), 'utf8');
}

type Stored = { content: string; status: string; getValueInfo: () => Promise<{ content: string }>; getContent: () => Promise<string> };
type Edits = { journey?: (text: string) => string; pipeline?: (text: string) => string };

/** The module as the ontology30 step left it, in memory, with empty slots for what judge35 writes. */
function installStor(edits: Edits = {}): void {
  const files: Record<string, Stored> = {};
  const keyOf = (info: { project?: number; level?: number; folder?: string; shortName?: string; extension?: string }) =>
    [info.project, info.level, info.folder, info.shortName, info.extension].join('|');
  mls.stor.getKeyToFile = keyOf as typeof mls.stor.getKeyToFile;
  mls.stor.files = files as unknown as typeof mls.stor.files;
  mls.stor.localStor = {
    async setContent(file, payload) { (file as unknown as Stored).content = String(payload?.content ?? ''); },
  } as typeof mls.stor.localStor;
  const put = (info: Parameters<typeof keyOf>[0], content: string) => {
    const file: Stored = { content, status: 'changed', getValueInfo: async () => ({ content: file.content }), getContent: async () => file.content };
    files[keyOf(info)] = file;
  };
  put(moduleFile(MODULE), readFixture('module.defs.ts'));
  put(pipelineFile(MODULE), (edits.pipeline ?? (text => text))(readFixture('pipeline.json')));
  put(workflowsFile(MODULE), readFixture('workflows.defs.ts'));
  put(journeyIndexFile(MODULE), readFixture('journeys/index.defs.ts'));
  for (const name of readdirSync(path.join(FIXTURE, 'journeys'))) {
    if (name === 'index.defs.ts') continue;
    const text = readFixture(`journeys/${name}`);
    put(journeyFile(MODULE, name.replace('.defs.ts', '')), edits.journey && name === 'receberTitulo.defs.ts' ? edits.journey(text) : text);
  }
  put(draftFile(MODULE, 'ontology30-plan'), '{"entities":[{"entityId":"Recebimento"}]}');
  put(draftFile(MODULE, 'judge35'), '');
  // The model is not called here; its prompt and schema are what the step reads to ask for the verdicts.
  put(agentFile('steps/judge35', 'prompt', '.md'), readFileSync(path.join(HERE, 'prompt.md'), 'utf8'));
  put(agentFile('schemas', 'judge.schema', '.json'), readFileSync(path.join(HERE, '../../schemas/judge.schema.json'), 'utf8'));
  put(ontologyIndexFile(MODULE), readFixture('ontology/index.defs.ts'));
  for (const entityId of ENTITIES) put(ontologyEntityFile(MODULE, entityId), readFixture(`ontology/${entityId}.defs.ts`));
}

async function runJudge(args: { repairAttempt?: number; ontologyRepairAttempt?: number } = {}): Promise<mls.msg.AgentIntent[]> {
  const parent = { type: 'agent', stepId: 1, status: 'running', nextSteps: [] } as mls.msg.AIAgentStep;
  const context = {
    message: { orderAt: '1', threadId: 'financeiro-judge' },
    task: { PK: 'financeiro-judge', iaCompressed: { longMemory: { moduleName: MODULE }, nextSteps: [parent] } },
  } as mls.msg.ExecutionContext;
  const step = {
    type: 'agent',
    stepId: 2,
    status: 'running',
    nextSteps: [],
    prompt: JSON.stringify({ planId: 'judge35', moduleName: MODULE, ...args }),
  } as mls.msg.AIAgentStep;
  return beforeNs5JudgePromptStep({ agentName: 'agentNewSolution5' } as never, context, parent, step, 3, step.prompt);
}

function addedSteps(intents: mls.msg.AgentIntent[]): mls.msg.AIAgentStep[] {
  return intents
    .filter((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step')
    .map(intent => intent.step as mls.msg.AIAgentStep);
}

function statusOf(intents: mls.msg.AgentIntent[]): mls.msg.AgentIntentUpdateStatus {
  const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.ok(status, 'the step reports a status');
  return status;
}

async function pipelineOf(): Promise<Ns5PipelineState | null> {
  return readJson<Ns5PipelineState>(pipelineFile(MODULE));
}

/** The journey after the repair: the decide is a choice that sets a value and goes on the same way. */
function decideBecomesActUpdate(text: string): string {
  const next = text.replace('"kind": "decide",\n        "entity": "Recebimento",', '"kind": "act",\n        "entity": "Recebimento",\n        "effect": "update",');
  assert.notEqual(next, text, 'the fixture journey has the decide step');
  return next;
}

function withoutOpenIssues(text: string): string {
  const json = JSON.parse(text) as Ns5PipelineState;
  delete json.steps.ontology30?.openIssues;
  return JSON.stringify(json, null, 2);
}

function repairJourneysBrief(intents: mls.msg.AgentIntent[]): string {
  const steps = addedSteps(intents);
  const repair = steps.find(item => item.planning?.planId === 'journeys20-repair-1');
  assert.ok(repair, 'the journeys20 repair is scheduled');
  const args = JSON.parse(String(repair.prompt)) as { planId: string; moduleName: string; repairAttempt: number; gateFeedback: string };
  assert.equal(args.planId, 'journeys20');
  assert.equal(args.moduleName, MODULE);
  assert.equal(args.repairAttempt, 1);
  const revalidate = steps.find(item => item.planning?.planId === 'judge35-revalidate-1');
  assert.ok(revalidate, 'the judge revalidates after the repair');
  assert.deepEqual(revalidate.planning?.dependsOn, ['journeys20-repair-1']);
  assert.equal(JSON.parse(String(revalidate.prompt)).repairAttempt, 1);
  return args.gateFeedback;
}

void test('l4_p4_265 s2b: the open decide of the batch financeiro goes back to journeys20 with a brief on the new definition', async () => {
  installStor();
  const intents = await runJudge();
  const brief = repairJourneysBrief(intents);
  assert.match(brief, /^A decide step is the choice of a person that leads to different paths, each outcome a different transition of the entity\. Choosing a value and following the same path is an act step with effect update\./);
  assert.match(brief, /make the step an act with effect update, or give its outcomes different paths/);
  assert.match(brief, /^- journey=receberTitulo step=escolherFormaPagamento entity=Recebimento$/m);
  assert.equal(brief.split('\n').filter(line => line.startsWith('- ')).length, 1, 'one decide step on the entity');
  assert.doesNotMatch(brief, /Pix|cart|Stripe|dinheiro/i, 'no phrase of the case, only ids from the check');
  assert.deepEqual(addedSteps(intents).map(item => item.planning?.planId), ['journeys20-repair-1', 'judge35-revalidate-1']);
  const status = statusOf(intents);
  assert.equal(status.status, 'completed');
  assert.match(String(status.traceMsg), /^judge35 scheduled journeys20 repair 1 for an open decide\./);
  const draft = await readJson<{ rounds: number }>(draftFile(MODULE, 'judge35'));
  assert.equal(draft?.rounds, 1);
  const state = (await pipelineOf())?.steps;
  assert.equal(state?.judge35, undefined, 'nothing is approved or failed yet');
  assert.equal(state?.ontology30?.openIssues?.length, 1, 'the clue stays until the check finds nothing');
});

void test('l4_p4_265 s2b: the check is the clue: the same defect without openIssues is handled the same way', async () => {
  installStor({ pipeline: withoutOpenIssues });
  const brief = repairJourneysBrief(await runJudge());
  assert.match(brief, /^- journey=receberTitulo step=escolherFormaPagamento entity=Recebimento$/m);
});

void test('l4_p4_265 s2b: the decide still open after the journeys repair goes to the existing ontology repair, with the gate line', async () => {
  installStor();
  const intents = await runJudge({ repairAttempt: 1 });
  const steps = addedSteps(intents);
  const parallel = intents.find(intent => intent.type === 'add-step' && 'executionMode' in intent && intent.executionMode?.type === 'parallel');
  assert.ok(parallel && parallel.type === 'add-step', 'the entity repair of the ontology is scheduled');
  const args = JSON.parse(String(parallel.step.prompt)) as { entityFeedback: Record<string, string>; repairRound: number };
  assert.deepEqual(Object.keys(args.entityFeedback), ['Recebimento']);
  assert.match(args.entityFeedback.Recebimento, /^ERROR NS5_ONTOLOGY_DECIDE_NEEDS_BRANCH entities\.Recebimento\.transitions: Recebimento has a decide step in journey receberTitulo \(escolherFormaPagamento\)/);
  assert.ok(steps.some(item => item.planning?.planId === 'ontology30-finalize-10'));
  const revalidate = steps.find(item => item.planning?.planId === 'judge35-revalidate-ontology-1');
  assert.ok(revalidate, 'the judge revalidates after the ontology repair');
  assert.deepEqual(JSON.parse(String(revalidate.prompt)), { planId: 'judge35', moduleName: MODULE, repairAttempt: 1, ontologyRepairAttempt: 1 });
  assert.equal(steps.some(item => item.planning?.planId?.startsWith('journeys20-repair')), false, 'no second journeys repair');
  assert.equal(statusOf(intents).status, 'completed');
});

/** The round failed: status `failed`, the code and the issue text in the message, and the judge never approved. */
async function assertFailsWithCode(intents: mls.msg.AgentIntent[]): Promise<void> {
  const status = statusOf(intents);
  assert.equal(status.status, 'failed');
  assert.match(String(status.traceMsg), new RegExp(DECIDE));
  assert.match(String(status.traceMsg), /Recebimento has a decide step in journey receberTitulo \(escolherFormaPagamento\): declare at least two transitions/);
  assert.equal(addedSteps(intents).length, 0, 'no repair and no done anchor');
  const state = (await pipelineOf())?.steps.judge35;
  assert.equal(state?.status, 'failed');
  assert.match(String(state?.error), new RegExp(DECIDE));
  assert.equal((await pipelineOf())?.status, 'failed');
}

void test('l4_p4_265 s2b: no repair left with the decide still open fails the round with the code in the message', async () => {
  installStor();
  await assertFailsWithCode(await runJudge({ repairAttempt: 1, ontologyRepairAttempt: NS5_JUDGE_MAX_ONTOLOGY_REPAIRS }));
  installStor();
  await assertFailsWithCode(await runJudge({ repairAttempt: NS5_JUDGE_MAX_REPAIRS, ontologyRepairAttempt: NS5_JUDGE_MAX_ONTOLOGY_REPAIRS }));
});

void test('l4_p4_265 s3: the failed round records codes [DECIDE] in pipeline.json next to the message', async () => {
  installStor();
  const intents = await runJudge({ repairAttempt: 1, ontologyRepairAttempt: NS5_JUDGE_MAX_ONTOLOGY_REPAIRS });
  const state = (await pipelineOf())?.steps.judge35;
  assert.equal(state?.status, 'failed');
  assert.deepEqual(state?.codes, [DECIDE]);
  assert.equal(state?.error, statusOf(intents).traceMsg, 'the message is the one the task carries');
});

void test('l4_p4_265 s2b: the decision is pure: journeys first, then the ontology, then a failure that names the code', async () => {
  installStor();
  const journeys: Ns5JourneyArtifact[] = [];
  for (const name of readdirSync(path.join(FIXTURE, 'journeys'))) {
    if (name === 'index.defs.ts') continue;
    const journey = await readDefsJson<Ns5JourneyArtifact>(journeyFile(MODULE, name.replace('.defs.ts', '')));
    assert.ok(journey);
    journeys.push(journey);
  }
  const entities = [{ entityId: 'Recebimento', lifecycleStates: [{ state: 'confirmed' }], transitions: [{ from: [] as string[] }, { from: [] as string[] }] }];
  const issues = collectNs5JudgeDecideIssues(journeys, entities);
  assert.equal(issues.length, 1);
  assert.deepEqual(issues[0].steps, [{ journeyId: 'receberTitulo', stepId: 'escolherFormaPagamento' }]);
  assert.equal(decideNs5JudgeDecideAction({ issues: [], repairAttempt: 0 }).type, 'none');
  assert.equal(decideNs5JudgeDecideAction({ issues, repairAttempt: 0 }).type, 'repairJourneys');
  assert.equal(decideNs5JudgeDecideAction({ issues, repairAttempt: 1 }).type, 'repairOntology');
  assert.equal(decideNs5JudgeDecideAction({ issues, repairAttempt: 1, ontologyRepairAttempt: 1 }).type, 'fail');
  const none = decideNs5JudgeDecideAction({ issues, repairAttempt: 0, maxRepairs: 0 });
  assert.equal(none.type, 'fail', 'a journeys repair that cannot be scheduled fails');
  assert.match(none.type === 'fail' ? none.message : '', new RegExp(DECIDE));
  assert.deepEqual(none.type === 'fail' ? none.codes : [], [DECIDE]);
  assert.deepEqual(issues[0].codes, [DECIDE]);
  // A decide on an entity with no lifecycle is a warning the ontology approves today: not an open decide.
  assert.deepEqual(collectNs5JudgeDecideIssues(journeys, [{ entityId: 'Recebimento', lifecycleStates: [], transitions: [] }]), []);
});

/** Nothing is added, nothing fails, and the judge goes on as before: its own verdict request. */
function assertNoNewStep(intents: mls.msg.AgentIntent[]): void {
  assert.equal(addedSteps(intents).filter(item => item.planning?.planId !== 'judge35-done').length, 0);
  assert.equal(intents.some(intent => intent.type === 'update-status' && intent.status === 'failed'), false);
  assert.ok(intents.some(intent => intent.type === 'prompt_ready'), 'the step asks the model for its verdicts, as before');
  assert.equal(intents.some(intent => intent.type === 'update-status' && /skipped/.test(String(intent.traceMsg))), false, 'it was not skipped for a missing input');
}

void test('l4_p4_265 s2b: without a decide no step is added, the files stay and a failure is never recorded', async () => {
  installStor({ pipeline: withoutOpenIssues, journey: decideBecomesActUpdate });
  const before = JSON.stringify(await pipelineOf());
  const intents = await runJudge();
  assertNoNewStep(intents);
  const after = await pipelineOf();
  assert.equal(after?.steps.judge35?.status === 'failed', false);
  assert.deepEqual(after?.steps.ontology30, JSON.parse(before).steps.ontology30);
});

void test('l4_p4_265 s2b: openIssues with the journey already corrected schedules nothing and the clue is cleared', async () => {
  installStor({ journey: decideBecomesActUpdate });
  const before = await pipelineOf();
  assert.equal(before?.steps.ontology30?.openIssues?.length, 1);
  const intents = await runJudge({ repairAttempt: 1 });
  assertNoNewStep(intents);
  const after = await pipelineOf();
  assert.equal(after?.steps.ontology30?.openIssues, undefined);
  assert.equal(after?.steps.ontology30?.status, 'approved');
  const { openIssues: _cleared, ...kept } = before?.steps.ontology30 ?? {};
  assert.deepEqual(after?.steps.ontology30, kept, 'only the open issues left the step state');
});
