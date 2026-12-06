/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/edit30/acceptedAnswer.test.ts" enhancement="_blank" />

/**
 * l4_p4_303: the edit hook and the repair hook of gate40 keep the answer they ACCEPT, one line each, in
 * `pipeline/newReleasePrompt-answers.jsonl` of the candidate. The hooks run for real over a stubbed store that can be written;
 * no model is called. A record that cannot be written changes nothing in what the step returns and is logged with its path.
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { NRP_CANDIDATE_REL } from '/_102035_/l2/agentNewReleasePrompt/helpers/invocation.js';
import { nrpAnswersFile } from '/_102035_/l2/agentNewReleasePrompt/helpers/answerLog.js';
import { afterNrpGateStep, beforeNrpGateStep, createGate40Step, type NrpGateCursor } from '/_102035_/l2/agentNewReleasePrompt/steps/gate40/gate40.js';
import { afterNrpEditStep, beforeNrpEditStep, createEdit30Step } from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import type { NrpArtifactKind, NrpTriage } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';
import {
  accessFile,
  displayPath,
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
// The module of the access60 test whose files the whole gate accepts; its integration file is replaced below.
const FIXTURE = join(HERE, '../../../agentNewSolution5/steps/access60/fixtures/inscricaoEvento');
const MODULE = 'inscricaoEvento';
const ROOT = `${MODULE}/${NRP_CANDIDATE_REL}`;
const REQUEST = 'Publish the event when the repository changes; promote the first waitlisted registration when one is cancelled.';
const ANSWERS_PATH = `l4/${ROOT}/pipeline/newReleasePrompt-answers.jsonl`;

interface Case {
  kind: NrpArtifactKind;
  base: Record<string, unknown>;
  operation: Record<string, unknown>;
}
const CASE = (JSON.parse(readFileSync(join(HERE, 'fixtures/shapeCheck/cases.json'), 'utf8')) as { outbound: Case }).outbound;
const DESCRIPTION = (CASE.operation.value as { description: string }).description;

type Info = Parameters<typeof mls.stor.getKeyToFile>[0];
type Stored = { content: string; status: string; getValueInfo: () => Promise<{ content: string }>; getContent: () => Promise<string> };

const read = (file: string) => readFileSync(join(FIXTURE, file), 'utf8');
let files: Record<string, Stored> = {};
const keyOf = (info: Info) => [info.project, info.level, info.folder, info.shortName, info.extension].join('|');

/** The candidate module on a stubbed store that can be written (`addOrUpdateFile` + `localStor.setContent`); `failWrites` makes every write throw. */
function installStor(options: { failWrites?: boolean } = {}): void {
  files = {};
  mls.actualProject = 102035;
  mls.stor.getKeyToFile = keyOf as typeof mls.stor.getKeyToFile;
  mls.stor.files = files as unknown as typeof mls.stor.files;
  const create = (info: Info, content: string): Stored => {
    const file: Stored = { content, status: 'changed', getValueInfo: async () => ({ content: file.content }), getContent: async () => file.content };
    files[keyOf(info)] = file;
    return file;
  };
  (mls.stor as unknown as { addOrUpdateFile: (info: Info) => Promise<Stored> }).addOrUpdateFile = async info => Object.assign(create(info, ''), info);
  (mls.stor as unknown as { localStor: unknown }).localStor = {
    setContent: async (file: Stored, value: { content: string }) => {
      if (options.failWrites) throw new Error('the store refused the write');
      file.content = value.content;
    },
  };
  setModuleRoot(MODULE, ROOT);
  const put = (info: Info, content: string) => create(info, content);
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
  render(workflowsFile(MODULE), `${MODULE}Workflows`, { processes: [] }, 'Ns5WorkflowsArtifact');
  render(integrationFile(MODULE), `${MODULE}Integration`, CASE.base, 'Ns5IntegrationArtifact');
  setModuleRoot(MODULE, null);
}

const triage: NrpTriage = {
  valid: true, reason: null, clarification: null, artifacts: ['integration'], targets: [], intent: REQUEST,
  mechanical: [], mechanicalOnly: false, assumptions: [], l3Notice: null,
};

const PARENT = { type: 'agent', stepId: 1, status: 'running', nextSteps: [] } as unknown as mls.msg.AIAgentStep;
const CONTEXT = { message: { orderAt: '1', threadId: 'accepted' }, task: { PK: 'task-303' } } as unknown as mls.msg.ExecutionContext;
const TRACE = [
  'starting provider: collab-llm model: reasoning_max user:\'u1\'',
  'provider: anthropic model:claude-opus-5-5 alias:reasoning user:\'u1\' inputTokens:100 outputTokens:50 cost:$0.0123 llmTime: 3s',
];

const ACCEPTED_EDIT = {
  operations: [{
    ...CASE.operation,
    value: { id: 'repositoryChangeCreated', kind: 'event', description: DESCRIPTION, entityRefs: ['RepositoryChange'] },
  }],
};
const REFUSED_EDIT = { operations: [CASE.operation] };
const ACCEPTED_REPAIR = {
  operations: [
    { file: 'integration', op: 'add', pointer: '/outbound/0/entityRefs', expected: null, value: ['RepositoryChange'], reason: 'entities' },
    { file: 'integration', op: 'remove', pointer: '/outbound/0/eventId', expected: 'repositoryChangeCreated', value: null, reason: 'not a field' },
    { file: 'integration', op: 'remove', pointer: '/outbound/0/entityId', expected: 'RepositoryChange', value: null, reason: 'not a field' },
  ],
};
const REFUSED_REPAIR = {
  operations: [{ file: 'integration', op: 'set', pointer: '/outbound/0/description', expected: DESCRIPTION, value: 'Published when a change is recorded.', reason: 'text' }],
};

function answered(step: mls.msg.AIAgentStep, answer: unknown, stepId: number): mls.msg.AIAgentStep {
  return { ...step, stepId, interaction: { input: [], cost: 0.0123, trace: TRACE, payload: [answer] } } as unknown as mls.msg.AIAgentStep;
}

async function editRound(answer: unknown, attempts = 0): Promise<mls.msg.AgentIntent[]> {
  const first = createEdit30Step(MODULE, REQUEST, { mode: 'model', kind: 'integration', triage, rest: [], applied: [], attempts });
  return afterNrpEditStep(CONTEXT, PARENT, answered(first, answer, 5), 1);
}

/** Runs `run` with console.error captured (the gate over the invented row logs its TypeError on purpose); returns what it logged. */
async function captured<T>(run: () => Promise<T>): Promise<{ result: T; errors: unknown[][] }> {
  const log = console.error;
  const errors: unknown[][] = [];
  console.error = (...args: unknown[]) => { errors.push(args); };
  try {
    return { result: await run(), errors };
  } finally {
    console.error = log;
  }
}

const recordErrors = (errors: unknown[][]): unknown[][] => errors.filter(call => String(call[0]).includes('could not record the accepted'));

async function repairRoundLogged(answer: unknown, repaired: NrpGateCursor['repaired'] = []): Promise<{ result: mls.msg.AgentIntent[]; errors: unknown[][] }> {
  return captured(async () => {
    const cursor: NrpGateCursor = {
      moduleName: MODULE, request: REQUEST, triage,
      applied: [{ mode: 'model', kind: 'integration', artifact: { files: [{ id: 'integration', artifact: { ...CASE.base, outbound: [CASE.operation.value] } }] } }],
      repaired, modelCalls: 1,
    };
    const step = { ...createGate40Step(cursor), stepId: 7 } as mls.msg.AIAgentStep;
    const asked = await beforeNrpGateStep(CONTEXT, PARENT, step, 1);
    assert.ok(asked.some(intent => intent.type === 'prompt_ready'), 'the gate throws on the invented row and asks for a repair');
    return afterNrpGateStep(CONTEXT, PARENT, answered(step, answer, 7), 1);
  });
}

const repairRound = async (answer: unknown, repaired: NrpGateCursor['repaired'] = []): Promise<mls.msg.AgentIntent[]> => (await repairRoundLogged(answer, repaired)).result;

function answersFile(): Stored | undefined {
  return files[keyOf(nrpAnswersFile(102035, MODULE))];
}

function lines(): Array<Record<string, unknown>> {
  const text = answersFile()?.content ?? '';
  return text.split('\n').filter(Boolean).map(line => JSON.parse(line) as Record<string, unknown>);
}

function stepsOf(intents: mls.msg.AgentIntent[]): string[] {
  return intents.map(intent => intent.type === 'add-step' ? `add:${(intent.step as mls.msg.AIAgentStep).planning?.planId ?? (intent.step as mls.msg.AIResultStep).stepTitle}` : `${intent.type}:${(intent as { status?: string }).status}`);
}

void test('an accepted edit answer is one line with the seven fields, the answer as it came, and no prompt', async () => {
  installStor();
  const intents = await editRound(ACCEPTED_EDIT);
  assert.deepEqual(stepsOf(intents), ['add:edit30-done', 'add:gate40', 'update-status:completed']);
  const [line, ...rest] = lines();
  assert.equal(rest.length, 0);
  assert.deepEqual(Object.keys(line), ['round', 'step', 'attempt', 'model', 'costUsd', 'kind', 'answer']);
  assert.deepEqual(line, { round: 'task-303', step: 5, attempt: 1, model: 'claude-opus-5-5', costUsd: 0.0123, kind: 'edit', answer: ACCEPTED_EDIT });
  const text = answersFile()?.content ?? '';
  assert.equal(text.endsWith('\n'), true);
  assert.equal(text.includes(REQUEST), false, 'the request (the prompt) is not recorded');
  assert.equal(text.includes('Previous operations'), false);
  assert.equal(text.includes('u1'), false, 'the user id of the provider line is not recorded');
  assert.equal(displayPath(nrpAnswersFile(102035, MODULE)), ANSWERS_PATH, 'beside the refused file of the candidate');
});

void test('the second model call of an edit order is attempt 2', async () => {
  installStor();
  await editRound(ACCEPTED_EDIT, 1);
  assert.equal(lines()[0].attempt, 2);
});

void test('a refused edit answer is not recorded here (it goes to the refused file) and the retry is planned as before', async () => {
  installStor();
  const intents = await editRound(REFUSED_EDIT);
  assert.deepEqual(stepsOf(intents), ['add:edit30', 'update-status:completed']);
  assert.equal(answersFile(), undefined);
});

void test('an accepted repair answer is one line of kind repair, and the next repair of the kind is attempt 2', async () => {
  installStor();
  const intents = await repairRound(ACCEPTED_REPAIR);
  assert.deepEqual(stepsOf(intents), ['add:gate40', 'update-status:completed']);
  const [line, ...rest] = lines();
  assert.equal(rest.length, 0);
  assert.deepEqual(line, { round: 'task-303', step: 7, attempt: 1, model: 'claude-opus-5-5', costUsd: 0.0123, kind: 'repair', answer: ACCEPTED_REPAIR });
  installStor();
  await repairRound(ACCEPTED_REPAIR, [{ kind: 'integration', keys: [], lines: [] }]);
  assert.equal(lines()[0].attempt, 2);
});

void test('a refused repair answer is not recorded here and the step fails as before', async () => {
  installStor();
  const intents = await repairRound(REFUSED_REPAIR);
  assert.deepEqual(stepsOf(intents), ['update-status:failed']);
  assert.equal(answersFile(), undefined);
});

void test('the lines accumulate: an edit and then a repair in the same file, one JSON per line', async () => {
  installStor();
  await editRound(ACCEPTED_EDIT);
  await repairRound(ACCEPTED_REPAIR);
  assert.deepEqual(lines().map(line => line.kind), ['edit', 'repair']);
  assert.equal((answersFile()?.content ?? '').split('\n').filter(Boolean).length, 2);
});

void test('the edit step returns the same with the record written and with the write failing; the failure is logged with the path', async () => {
  installStor();
  const recorded = await editRound(ACCEPTED_EDIT);
  assert.equal(lines().length, 1);
  installStor({ failWrites: true });
  const { result, errors } = await captured(() => editRound(ACCEPTED_EDIT));
  assert.deepEqual(result, recorded);
  assert.equal(answersFile()?.content ?? '', '');
  assert.equal(recordErrors(errors).length, 1, 'one visible error, no mute catch');
  assert.match(String(recordErrors(errors)[0][0]), /could not record the accepted edit answer in l4\/inscricaoEvento\/tobe\/plan\/pipeline\/newReleasePrompt-answers\.jsonl/);
  assert.match(String((recordErrors(errors)[0][1] as Error).message), /the store refused the write/);
});

void test('the repair step returns the same with the record written and with the write failing; the failure is logged with the path', async () => {
  installStor();
  const recorded = await repairRound(ACCEPTED_REPAIR);
  assert.equal(lines().length, 1);
  installStor({ failWrites: true });
  const { result, errors } = await repairRoundLogged(ACCEPTED_REPAIR);
  assert.deepEqual(result, recorded);
  assert.equal(answersFile()?.content ?? '', '');
  const own = recordErrors(errors);
  assert.equal(own.length, 1, 'one visible error, no mute catch');
  assert.match(String(own[0][0]), /could not record the accepted repair answer in l4\/inscricaoEvento\/tobe\/plan\/pipeline\/newReleasePrompt-answers\.jsonl/);
  assert.match(String((own[0][1] as Error).message), /the store refused the write/);
});

void test('beforeNrpEditStep is untouched by the record: it asks the model with the same prompt', async () => {
  installStor();
  const first = createEdit30Step(MODULE, REQUEST, { mode: 'model', kind: 'integration', triage, rest: [], applied: [] });
  const prepared = await beforeNrpEditStep(CONTEXT, PARENT, { ...first, stepId: 5 } as mls.msg.AIAgentStep, 1);
  assert.equal(prepared.some(intent => intent.type === 'prompt_ready'), true);
  assert.equal(answersFile(), undefined, 'nothing is recorded before the model answers');
});
