/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/edit30/shapeRefusal.test.ts" enhancement="_blank" />

/**
 * l4_p4_296: the two answers of the real model that made a gate throw (an outbound row `{eventId, entityId, description}` and a process
 * `{id, name, tasks, trigger}`) are refused by `normalizeNrpEdit` with the path of each missing field; the retry of the edit step
 * carries the lines in `Previous operations were refused`, and the repair of gate40 refuses a repair that leaves the defect. The hooks run
 * for real over a stubbed store; no model is called.
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { NRP_CANDIDATE_REL } from '/_102035_/l2/agentNewReleasePrompt/helpers/invocation.js';
import { afterNrpGateStep, beforeNrpGateStep, createGate40Step, type NrpGateCursor } from '/_102035_/l2/agentNewReleasePrompt/steps/gate40/gate40.js';
import {
  NrpEditRefusal,
  afterNrpEditStep,
  beforeNrpEditStep,
  createEdit30Step,
  normalizeNrpEdit,
  type NrpFileScope,
} from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import type { NrpArtifactKind, NrpTriage } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';
import {
  accessFile,
  integrationFile,
  journeyFile,
  journeyIndexFile,
  moduleFile,
  ontologyEntityFile,
  ontologyIndexFile,
  renderDefsSource,
  rulesFile,
  setModuleRoot,
  workflowsFile,
} from '/_102035_/l2/solution/fs.js';
import type { Ns5AccessArtifact } from '/_102035_/l2/solution/types.js';

const HERE = dirname(fileURLToPath(import.meta.url));
// A v3 module of the access60 test whose files the whole gate accepts; its integration and workflows files are replaced below.
const FIXTURE = join(HERE, '../../../agentNewSolution5/steps/access60/fixtures/inscricaoEvento');
const MODULE = 'inscricaoEvento';
const ROOT = `${MODULE}/${NRP_CANDIDATE_REL}`;
const REQUEST = 'Publish the event when the repository changes; promote the first waitlisted registration when one is cancelled.';

interface Case {
  kind: NrpArtifactKind;
  base: Record<string, unknown>;
  operation: Record<string, unknown>;
  expected: string[];
}
const CASES = JSON.parse(readFileSync(join(HERE, 'fixtures/shapeCheck/cases.json'), 'utf8')) as { outbound: Case; process: Case };

type Info = Parameters<typeof mls.stor.getKeyToFile>[0];
type Stored = { content: string; status: string; getValueInfo: () => Promise<{ content: string }>; getContent: () => Promise<string> };

const read = (file: string) => readFileSync(join(FIXTURE, file), 'utf8');

/** The candidate module on a stubbed store: the fixture, with the integration or workflows file of the case under test. */
function installStor(replaced: { integration?: Record<string, unknown>; workflows?: Record<string, unknown> }): void {
  const files: Record<string, Stored> = {};
  const keyOf = (info: Info) => [info.project, info.level, info.folder, info.shortName, info.extension].join('|');
  mls.actualProject = 102035;
  mls.stor.getKeyToFile = keyOf as typeof mls.stor.getKeyToFile;
  mls.stor.files = files as unknown as typeof mls.stor.files;
  const put = (info: Info, content: string) => {
    const file: Stored = { content, status: 'changed', getValueInfo: async () => ({ content: file.content }), getContent: async () => file.content };
    files[keyOf(info)] = file;
  };
  setModuleRoot(MODULE, ROOT);
  put(moduleFile(MODULE), read('module.defs.ts'));
  put(journeyIndexFile(MODULE), read('journeys/index.defs.ts'));
  put(ontologyIndexFile(MODULE), read('ontology/index.defs.ts'));
  for (const name of readdirSync(join(FIXTURE, 'journeys'))) {
    if (name !== 'index.defs.ts') put(journeyFile(MODULE, name.replace('.defs.ts', '')), read(`journeys/${name}`));
  }
  for (const name of readdirSync(join(FIXTURE, 'ontology'))) {
    if (name !== 'index.defs.ts') put(ontologyEntityFile(MODULE, name.replace('.defs.ts', '')), read(`ontology/${name}`));
  }
  const render = (info: Info, name: string, value: unknown, type: string) => put(info, renderDefsSource(info, name, value, type));
  const draft = JSON.parse(read('access60-draft.json')) as { actors: Ns5AccessArtifact['actors']; grants: Ns5AccessArtifact['grants'] };
  render(accessFile(MODULE), `${MODULE}Access`, { schemaVersion: '2026-09-12-ns5-access-v3', moduleName: MODULE, ...draft }, 'Ns5AccessArtifact');
  render(rulesFile(MODULE), `${MODULE}Rules`, { schemaVersion: '2026-09-16-ns5-rules-v2', moduleName: MODULE, rules: {} }, 'Ns5RulesAny');
  render(workflowsFile(MODULE), `${MODULE}Workflows`, replaced.workflows || { processes: [] }, 'Ns5WorkflowsArtifact');
  render(integrationFile(MODULE), `${MODULE}Integration`, replaced.integration || { inbound: [], outbound: [], plugins: [] }, 'Ns5IntegrationArtifact');
  setModuleRoot(MODULE, null);
}

const triageOf = (artifacts: NrpArtifactKind[]): NrpTriage => ({
  valid: true, reason: null, clarification: null, artifacts, targets: [], intent: REQUEST,
  mechanical: [], mechanicalOnly: false, assumptions: [], l3Notice: null,
});

const PARENT = { type: 'agent', stepId: 1, status: 'running', nextSteps: [] } as unknown as mls.msg.AIAgentStep;
const CONTEXT = { message: { orderAt: '1', threadId: 'shape' }, task: { PK: 'shape' } } as unknown as mls.msg.ExecutionContext;

function scopeOf(item: Case): NrpFileScope {
  return { present: [item.kind], creates: [], files: [{ id: item.kind, artifact: item.base }] };
}

/** l4_p4_301: the keys the invented objects carry are refused too; these tests are about the fields that are missing, so the key lines are read apart. */
const KEY_LINE = ' is not a field of ';
const missingLines = (message: string): string[] => message.split('\n').filter(line => !line.includes(KEY_LINE));
const keyLines = (message: string): string[] => message.split('\n').filter(line => line.includes(KEY_LINE)).map(line => line.split(' is not a field of ')[0]);

function refusalOf(run: () => unknown): NrpEditRefusal {
  try { run(); } catch (error) {
    assert.ok(error instanceof NrpEditRefusal, String(error));
    return error;
  }
  throw new assert.AssertionError({ message: 'the answer was accepted' });
}

function addedStep(intents: mls.msg.AgentIntent[]): mls.msg.AIAgentStep {
  const add = intents.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.ok(add, `no step was added: ${status?.traceMsg || ''}`);
  return add.step as mls.msg.AIAgentStep;
}

/** The refused answer of the edit step, then the prompt of the retry the hook plans. */
async function retryPromptOf(item: Case): Promise<{ intents: mls.msg.AgentIntent[]; human: string }> {
  installStor({ [item.kind]: item.base } as { integration?: Record<string, unknown>; workflows?: Record<string, unknown> });
  const first = createEdit30Step(MODULE, REQUEST, { mode: 'model', kind: item.kind, triage: triageOf([item.kind]), rest: [], applied: [] });
  const prepared = await beforeNrpEditStep(CONTEXT, PARENT, { ...first, stepId: 5 } as mls.msg.AIAgentStep, 1);
  const ready = prepared.find((intent): intent is mls.msg.AgentIntentPromptReady => intent.type === 'prompt_ready');
  assert.ok(ready, 'the first edit asks for operations');
  assert.equal(String(ready.humanPrompt).includes('Previous operations were refused'), false);
  const answered = { ...first, stepId: 5, interaction: { payload: [{ operations: [item.operation] }] } } as unknown as mls.msg.AIAgentStep;
  const intents = await afterNrpEditStep(CONTEXT, PARENT, answered, 1);
  const retry = addedStep(intents);
  assert.equal(retry.planning?.planId, 'edit30', 'the answer is refused and the edit is asked again');
  const again = await beforeNrpEditStep(CONTEXT, PARENT, { ...retry, stepId: 6 } as mls.msg.AIAgentStep, 1);
  const human = String(again.find((intent): intent is mls.msg.AgentIntentPromptReady => intent.type === 'prompt_ready')?.humanPrompt || '');
  return { intents, human };
}

void test('the outbound row the model invented in the repository run is refused with the path of the missing field', () => {
  const { outbound } = CASES;
  const refusal = refusalOf(() => normalizeNrpEdit(outbound.kind, { operations: [outbound.operation] }, scopeOf(outbound)));
  assert.deepEqual(missingLines(refusal.message), outbound.expected);
  assert.deepEqual(keyLines(refusal.message), ['integration.outbound[0].eventId', 'integration.outbound[0].entityId']);
});

void test('the process the model invented in the registration run is refused with one line for each missing field', () => {
  const { process } = CASES;
  const refusal = refusalOf(() => normalizeNrpEdit(process.kind, { operations: [process.operation] }, scopeOf(process)));
  assert.deepEqual(missingLines(refusal.message), process.expected);
  assert.deepEqual(keyLines(refusal.message), [
    'workflows.processes[0].id', 'workflows.processes[0].name', 'workflows.processes[0].trigger.effect', 'workflows.processes[0].trigger.entityRef',
    'workflows.processes[0].trigger.fromStatus', 'workflows.processes[0].trigger.transitionRef', 'workflows.processes[0].tasks[0].id', 'workflows.processes[0].tasks[0].type',
  ]);
});

void test('the same objects with the fields the gates read and the keys the types declare are accepted', () => {
  const { outbound, process } = CASES;
  const row = { id: 'repositoryChangeCreated', kind: 'event', description: (outbound.operation.value as { description: string }).description, entityRefs: ['RepositoryChange'] };
  assert.equal(normalizeNrpEdit('integration', { operations: [{ ...outbound.operation, value: row }] }, scopeOf(outbound)).files.length, 1);
  const task = { taskId: 'promoteFirstWaitlistedTask', kind: 'mechanical', effect: 'transition', entityRef: 'Registration', transitionRef: 'promote', description: 'Promote.', next: [] };
  const fixed = { processId: 'promoteFirstWaitlisted', title: 'T', description: 'D', trigger: { kind: 'event', event: 'Registration.cancel' }, tasks: [task] };
  assert.equal(normalizeNrpEdit('workflows', { operations: [{ ...process.operation, value: fixed }] }, scopeOf(process)).files.length, 1);
});

void test('a defect the file already had is not the answer\'s; the repair of the gate sees the whole file', () => {
  const { outbound } = CASES;
  const broken = { ...outbound.base, outbound: [{ eventId: 'old', description: 'An old row without entityRefs.' }] };
  const operation = { file: 'integration', op: 'add', pointer: '/inbound/-', expected: null, value: { id: 'arrived', kind: 'event', from: 'organization', description: 'D', entityRefs: [] }, reason: 'arrival' };
  const scope: NrpFileScope = { present: ['integration'], creates: [], files: [{ id: 'integration', artifact: broken }] };
  assert.equal(normalizeNrpEdit('integration', { operations: [operation] }, scope).files.length, 1, 'the edit step takes the file as it is on disk');
  const whole = refusalOf(() => normalizeNrpEdit('integration', { operations: [operation] }, scope, { wholeFile: true }));
  assert.deepEqual(missingLines(whole.message), ['integration.outbound[0].entityRefs is required (list of entity ids)']);
  assert.deepEqual(keyLines(whole.message), ['integration.outbound[0].eventId']);
});

void test('the retry of the edit step receives the path in Previous operations were refused (outbound of the repository run)', async () => {
  const { human, intents } = await retryPromptOf(CASES.outbound);
  assert.match(human, /Previous operations were refused:\nintegration\.outbound\[0\]\.eventId is not a field of Ns5IntegrationItem\./);
  assert.match(human, /\nintegration\.outbound\[0\]\.entityRefs is required \(list of entity ids\)/);
  assert.ok(human.includes('Submit a corrected list.'));
  assert.equal(intents.some(intent => intent.type === 'update-status' && intent.status === 'completed'), true);
});

void test('the retry of the edit step receives one line for each missing field of the process', async () => {
  const { human } = await retryPromptOf(CASES.process);
  const from = human.indexOf('Previous operations were refused:\n') + 'Previous operations were refused:\n'.length;
  const lines = human.slice(from, human.indexOf('\nSubmit a corrected list.', from)).split('\n');
  for (const line of CASES.process.expected) assert.ok(lines.includes(line) || lines.some(item => item.startsWith(`${line} See `)) || lines.some(item => item.startsWith(`${line} The refused`)), line);
});

/** A gate40 round over the module with the model edit already applied, and the repair answer the model gives. */
async function repairWith(item: Case, applied: Record<string, unknown>, answer: unknown): Promise<mls.msg.AgentIntent[]> {
  // The gate over the invented row throws on purpose and logs the TypeError; the round under test is not about that log.
  const log = console.error;
  console.error = () => undefined;
  try {
    return await repairRound(item, applied, answer);
  } finally {
    console.error = log;
  }
}

async function repairRound(item: Case, applied: Record<string, unknown>, answer: unknown): Promise<mls.msg.AgentIntent[]> {
  installStor({ [item.kind]: item.base } as { integration?: Record<string, unknown>; workflows?: Record<string, unknown> });
  const cursor: NrpGateCursor = {
    moduleName: MODULE, request: REQUEST, triage: triageOf([item.kind]),
    applied: [{ mode: 'model', kind: item.kind, artifact: { files: [{ id: item.kind, artifact: applied }] } }],
    repaired: [], modelCalls: 1,
  };
  const step = { ...createGate40Step(cursor), stepId: 7 } as mls.msg.AIAgentStep;
  const asked = await beforeNrpGateStep(CONTEXT, PARENT, step, 1);
  const ready = asked.find((intent): intent is mls.msg.AgentIntentPromptReady => intent.type === 'prompt_ready');
  assert.ok(ready, 'the gate throws on the invented row and asks for a repair');
  const answered = { ...step, interaction: { payload: [answer] } } as unknown as mls.msg.AIAgentStep;
  return afterNrpGateStep(CONTEXT, PARENT, answered, 1);
}

void test('the repair of gate40 that leaves the row without entityRefs is refused with the path; the one that adds it is taken', async () => {
  const item = CASES.outbound;
  const invented = { ...item.base, outbound: [item.operation.value] };
  const leaves = await repairWith(item, invented, {
    operations: [{ file: 'integration', op: 'set', pointer: '/outbound/0/description', expected: (item.operation.value as { description: string }).description, value: 'Published when a change is recorded.', reason: 'text' }],
  });
  const status = leaves.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.status, 'failed');
  assert.match(String(status?.traceMsg), /integration\.outbound\[0\]\.entityRefs is required \(list of entity ids\)/);
  const adds = await repairWith(item, invented, {
    operations: [
      { file: 'integration', op: 'add', pointer: '/outbound/0/entityRefs', expected: null, value: ['RepositoryChange'], reason: 'entities' },
      { file: 'integration', op: 'remove', pointer: '/outbound/0/eventId', expected: 'repositoryChangeCreated', value: null, reason: 'not a field' },
      { file: 'integration', op: 'remove', pointer: '/outbound/0/entityId', expected: 'RepositoryChange', value: null, reason: 'not a field' },
    ],
  });
  assert.equal(addedStep(adds).planning?.planId, 'gate40', 'the repair is applied and the gate runs again');
});
