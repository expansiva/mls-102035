/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/gate40/gate40Stat.test.ts" enhancement="_blank" />

// l4_p4_271 s2c: the statistics judge inside gate40. The hooks run for real over a stubbed store; the judge answer is recorded, never asked.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { lintToolSchema } from '/_102025_/l2/toolSchemaLint.js';
import type { NrpModuleArtifacts } from '/_102035_/l2/agentNewReleasePrompt/helpers/compactIndex.js';
import { NRP_CANDIDATE_REL } from '/_102035_/l2/agentNewReleasePrompt/helpers/invocation.js';
import {
  afterNrpGateStep,
  beforeNrpGateStep,
  createGate40Step,
  type NrpGateCursor,
} from '/_102035_/l2/agentNewReleasePrompt/steps/gate40/gate40.js';
import type { NrpArtifactKind } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';
import type { NrpWritePayload } from '/_102035_/l2/agentNewReleasePrompt/steps/write50/write50.js';
import { NS5_ACCESS_STAT_SYSTEM_PROMPT } from '/_102035_/l2/solution/gates/accessStat/judge.js';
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
import type { Ns5AccessArtifact, Ns5AccessGrant } from '/_102035_/l2/solution/types.js';

const HERE = dirname(fileURLToPath(import.meta.url));
// The module of the access60 statistics test: a v3 module with capabilities, and a gate that accepts its grants.
const FIXTURE = join(HERE, '../../../agentNewSolution5/steps/access60/fixtures/inscricaoEvento');
const MODULE = 'inscricaoEvento';
const ROOT = `${MODULE}/${NRP_CANDIDATE_REL}`;
const REQUEST = 'The organizer sees the total of taken seats on the panel.';

type Info = Parameters<typeof mls.stor.getKeyToFile>[0];
type Stored = { content: string; status: string; getValueInfo: () => Promise<{ content: string }>; getContent: () => Promise<string> };

function readFixture(file: string): string {
  return readFileSync(join(FIXTURE, file), 'utf8');
}

function draftGrants(): { actors: Ns5AccessArtifact['actors']; grants: Ns5AccessGrant[] } {
  return JSON.parse(readFixture('access60-draft.json')) as { actors: Ns5AccessArtifact['actors']; grants: Ns5AccessGrant[] };
}

/** The grants of the fixture the way the access60 statistics test leaves them, minus the cover of one entity the judge may add. */
function baseGrants(): Ns5AccessGrant[] {
  return draftGrants().grants.map(grant => {
    if (grant.actorRef === 'publico') return { ...grant, entityRefs: [...grant.entityRefs, 'Evento'] };
    if (grant.grantId === 'consultarExportarInscritos') {
      return { ...grant, entityRefs: grant.entityRefs.filter(entityRef => entityRef !== 'RegistrationEmail') };
    }
    return grant;
  });
}

function accessOf(grants: Ns5AccessGrant[]): Ns5AccessArtifact {
  const draft = draftGrants();
  return { schemaVersion: '2026-09-12-ns5-access-v3', moduleName: MODULE, actors: draft.actors, grants } as unknown as Ns5AccessArtifact;
}

function installStor(grants: Ns5AccessGrant[] = baseGrants()): void {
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
  put(moduleFile(MODULE), readFixture('module.defs.ts'));
  put(journeyIndexFile(MODULE), readFixture('journeys/index.defs.ts'));
  put(ontologyIndexFile(MODULE), readFixture('ontology/index.defs.ts'));
  for (const name of readdirSync(join(FIXTURE, 'journeys'))) {
    if (name !== 'index.defs.ts') put(journeyFile(MODULE, name.replace('.defs.ts', '')), readFixture(`journeys/${name}`));
  }
  for (const name of readdirSync(join(FIXTURE, 'ontology'))) {
    if (name !== 'index.defs.ts') put(ontologyEntityFile(MODULE, name.replace('.defs.ts', '')), readFixture(`ontology/${name}`));
  }
  const render = (info: Info, name: string, value: unknown, type: string) =>
    put(info, renderDefsSource(info, name, value, type));
  render(accessFile(MODULE), `${MODULE}Access`, accessOf(grants), 'Ns5AccessArtifact');
  render(rulesFile(MODULE), `${MODULE}Rules`, { schemaVersion: '2026-09-16-ns5-rules-v2', moduleName: MODULE, rules: {} }, 'Ns5RulesAny');
  render(workflowsFile(MODULE), `${MODULE}Workflows`, { processes: [] }, 'Ns5WorkflowsArtifact');
  render(integrationFile(MODULE), `${MODULE}Integration`, { inbound: [], outbound: [], plugins: [] }, 'Ns5IntegrationArtifact');
  setModuleRoot(MODULE, null);
}

function cursorOf(artifacts: NrpArtifactKind[], extra: Partial<NrpGateCursor> = {}): NrpGateCursor {
  return {
    moduleName: MODULE,
    request: REQUEST,
    triage: {
      valid: true, reason: null, clarification: null, artifacts, targets: [], intent: REQUEST,
      mechanical: [], mechanicalOnly: false, assumptions: [], l3Notice: null,
    },
    applied: [],
    repaired: [],
    modelCalls: 0,
    ...extra,
  };
}

const PARENT = { type: 'agent', stepId: 1, status: 'running', nextSteps: [] } as unknown as mls.msg.AIAgentStep;
const CONTEXT = {
  message: { orderAt: '1', threadId: 'gate40-stat' },
  task: { PK: 'gate40-stat' },
} as unknown as mls.msg.ExecutionContext;

function statusOf(intents: mls.msg.AgentIntent[]): mls.msg.AgentIntentUpdateStatus {
  const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.ok(status, 'the hook reports a status');
  return status;
}

function addedStep(intents: mls.msg.AgentIntent[]): mls.msg.AIAgentStep {
  const add = intents.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  assert.ok(add, `no step was added: ${statusOf(intents).traceMsg}`);
  return add.step as mls.msg.AIAgentStep;
}

function cursorOfStep(step: mls.msg.AIAgentStep): NrpGateCursor & { stat?: unknown } {
  assert.equal(step.planning?.planId, 'gate40');
  return (JSON.parse(String(step.prompt)) as { nrpGate: NrpGateCursor }).nrpGate;
}

function writeOf(step: mls.msg.AIAgentStep): NrpWritePayload {
  assert.equal(step.planning?.planId, 'write50');
  return (JSON.parse(String(step.prompt)) as { nrpWrite: NrpWritePayload }).nrpWrite;
}

function runBefore(step: mls.msg.AIAgentStep): Promise<mls.msg.AgentIntent[]> {
  return beforeNrpGateStep(CONTEXT, PARENT, step, 1);
}

function runAfter(step: mls.msg.AIAgentStep, payload: unknown): Promise<mls.msg.AgentIntent[]> {
  const answered = { ...step, interaction: { payload: [payload] } } as unknown as mls.msg.AIAgentStep;
  return afterNrpGateStep(CONTEXT, PARENT, answered, 1);
}

/** The write50 payload of an edit that did not touch the statistics surface: what the code produced before the judge. */
async function today(): Promise<NrpWritePayload> {
  return writeOf(addedStep(await runBefore(createGate40Step(cursorOf(['rules'])))));
}

/** Gate, judge answer, gate again: the write50 payload and the intermediate gate step. */
async function withJudge(kinds: NrpArtifactKind[], answer: unknown): Promise<{ asked: mls.msg.AIAgentStep; settled: mls.msg.AIAgentStep; write: NrpWritePayload }> {
  const asked = addedStep(await runBefore(createGate40Step(cursorOf(kinds))));
  const settled = addedStep(await runAfter(asked, answer));
  const write = writeOf(addedStep(await runBefore(settled)));
  return { asked, settled, write };
}

const VALID_ITEM = {
  actorRef: 'organizador',
  entityRef: 'RegistrationEmail',
  stepRef: 'acompanharInscricoes.verVagasOcupadas',
  title: 'Total de vagas ocupadas',
  description: 'O organizador vê o total de inscrições confirmadas.',
};

void test('an edit of rules, workflows or integration goes straight to write50 and the judge does not run', async () => {
  installStor();
  const reference = await today();
  assert.equal(reference.modelCalls, 0);
  assert.deepEqual(reference.notes, []);
  for (const kind of ['rules', 'workflows', 'integration'] as const) {
    const intents = await runBefore(createGate40Step(cursorOf([kind])));
    assert.equal(intents.some(intent => intent.type === 'prompt_ready'), false, kind);
    const step = addedStep(intents);
    assert.equal(step.planning?.planId, 'write50', kind);
    const { triage: _own, ...written } = writeOf(step);
    const { triage: _ref, ...expected } = reference;
    assert.equal(JSON.stringify(written), JSON.stringify(expected), kind);
    assert.equal(Object.hasOwn(JSON.parse(String(step.prompt)).nrpWrite, 'stat'), false);
    assert.match(statusOf(intents).traceMsg || '', /^gate40 passed\. write50 will record the version\./);
  }
  const gate = createGate40Step(cursorOf(['rules']));
  assert.equal(Object.hasOwn(cursorOfStep(gate), 'stat'), false);
});

void test('an edit of a journey, the ontology or the access schedules the ask phase', async () => {
  installStor();
  for (const kind of ['journeys', 'ontology', 'access'] as const) {
    const intents = await runBefore(createGate40Step(cursorOf(['rules', kind])));
    const step = addedStep(intents);
    assert.deepEqual(cursorOfStep(step).stat, { phase: 'ask', added: [], discarded: [] }, kind);
    assert.equal(cursorOfStep(step).modelCalls, 0);
    assert.equal(statusOf(intents).traceMsg, 'gate40 scheduled the statistics judge.');
  }
});

void test('the ask phase sends the judge prompt with the capabilities and the derived fields of the merged module', async () => {
  installStor();
  const asked = addedStep(await runBefore(createGate40Step(cursorOf(['journeys']))));
  const intents = await runBefore(asked);
  const ready = intents.find((intent): intent is mls.msg.AgentIntentPromptReady => intent.type === 'prompt_ready');
  assert.ok(ready, 'the ask phase asks the model');
  assert.equal(ready.systemPrompt, NS5_ACCESS_STAT_SYSTEM_PROMPT);
  for (const marker of ['<!-- modelType: reasoning -->', '<!-- reasoningEffort: high -->', '<!-- x-tool-strict: true -->']) {
    assert.equal(ready.systemPrompt?.includes(marker), true, marker);
  }
  const human = ready.humanPrompt || '';
  assert.match(human, /## Actors/);
  assert.match(human, /- organizador: Organizador/);
  assert.match(human, /- Inscricao: organization/);
  assert.match(human, /count: Apresenta ao organizador o total de vagas ocupadas/);
  assert.match(human, /Derived:\n- /);
  assert.equal(ready.tools?.length, 1);
  assert.equal(ready.tools?.[0]?.function.name, 'submitNs5AccessStat');
  assert.equal(lintToolSchema(JSON.stringify(ready.tools?.[0]?.function.parameters)), null);
  assert.deepEqual(ready.toolChoice, { type: 'function', function: { name: 'submitNs5AccessStat' } });
  assert.equal(ready.args, asked.prompt);
});

void test('the judge reads the merged module, not the stored one', async () => {
  installStor();
  const base = await loadMerged();
  const edited = JSON.parse(JSON.stringify(base)) as NrpModuleArtifacts;
  edited.access.grants = edited.access.grants.map(grant =>
    grant.grantId === 'consultarExportarInscritos' ? { ...grant, entityRefs: [...grant.entityRefs, 'RegistrationEmail'] } : grant);
  const cursor = cursorOf(['access'], { applied: [{ mode: 'apply', kind: null, artifact: edited }] });
  const asked = addedStep(await runBefore(createGate40Step(cursor)));
  const ready = (await runBefore(asked)).find((intent): intent is mls.msg.AgentIntentPromptReady => intent.type === 'prompt_ready');
  assert.match(ready?.humanPrompt || '', /- RegistrationEmail: organization/);
});

void test('an empty judge answer leaves the write50 artifacts as they were, and the call is counted', async () => {
  installStor();
  const reference = await today();
  const { asked, settled, write } = await withJudge(['journeys'], { items: [] });
  assert.equal(JSON.stringify(write.artifacts), JSON.stringify(reference.artifacts));
  assert.deepEqual(write.notes, []);
  assert.equal(JSON.stringify(write.issues), JSON.stringify(reference.issues));
  assert.equal(cursorOfStep(asked).modelCalls, 0);
  assert.equal(cursorOfStep(settled).modelCalls, 1);
  assert.equal(write.modelCalls, 1);
  const stat = cursorOfStep(settled).stat as { phase: string; added: string[]; discarded: unknown[]; grants?: unknown; error?: string };
  assert.deepEqual(stat, { phase: 'done', added: [], discarded: [] });
});

void test('the answer is read through the flexible envelope the tool carries', async () => {
  installStor();
  const { write } = await withJudge(['ontology'], { type: 'flexible', result: { items: [VALID_ITEM] } });
  assert.equal(write.artifacts.access.grants.some(grant => grant.grantId === 'organizadorEstatisticaRegistrationEmail'), true);
});

void test('a valid item adds one aggregateOnly grant with the scope of the output grant, and the notes say so', async () => {
  installStor();
  const reference = await today();
  const { settled, write } = await withJudge(['journeys', 'access'], { items: [VALID_ITEM] });
  const grants = write.artifacts.access.grants;
  assert.equal(grants.length, reference.artifacts.access.grants.length + 1);
  assert.equal(JSON.stringify(grants.slice(0, -1)), JSON.stringify(reference.artifacts.access.grants));
  const added = grants[grants.length - 1];
  assert.equal(added.grantId, 'organizadorEstatisticaRegistrationEmail');
  assert.deepEqual(added.entityRefs, ['RegistrationEmail']);
  assert.equal(added.disclosure.mode, 'aggregateOnly');
  const source = reference.artifacts.access.grants.find(grant => grant.grantId === 'gerenciarEventos');
  assert.deepEqual(added.dataScope, source?.dataScope);
  assert.equal(JSON.stringify({ ...write.artifacts, access: reference.artifacts.access }), JSON.stringify(reference.artifacts));
  assert.deepEqual((cursorOfStep(settled).stat as { added: string[] }).added, ['organizadorEstatisticaRegistrationEmail']);
  assert.equal(write.notes?.length, 1);
  assert.match(write.notes?.[0] || '', /^statistics judge added grant organizadorEstatisticaRegistrationEmail: /);
  assert.equal(write.modelCalls, 1);
  assert.equal(write.issues.filter(issue => !issue.baseline).length, reference.issues.filter(issue => !issue.baseline).length);
});

void test('the new grant sits beside the fields the fieldsOnly fix included, and neither erases the other', async () => {
  installStor();
  const merged = await loadMerged();
  const edited = JSON.parse(JSON.stringify(merged)) as NrpModuleArtifacts;
  const evento = edited.entities.find(entity => (entity as { entityId?: string }).entityId === 'Evento') as unknown as { record: { fields: Record<string, unknown> } };
  evento.record.fields.newNote = { type: 'string', description: 'A note.' };
  const cursor = cursorOf(['ontology'], { applied: [{ mode: 'apply', kind: null, artifact: edited }] });
  const asked = addedStep(await runBefore(createGate40Step(cursor)));
  const settled = addedStep(await runAfter(asked, { items: [VALID_ITEM] }));
  const write = writeOf(addedStep(await runBefore(settled)));
  const grants = write.artifacts.access.grants;
  const events = grants.find(grant => grant.grantId === 'gerenciarEventos');
  assert.equal(events?.disclosure.allowedFields?.includes('Evento.newNote'), true);
  assert.equal(grants.some(grant => grant.grantId === 'organizadorEstatisticaRegistrationEmail'), true);
  assert.equal(write.notes?.some(note => note.includes('Evento.newNote')), true);
  assert.equal(write.notes?.some(note => note.startsWith('statistics judge added grant')), true);
});

void test('a discarded item is noted with its code, the grants stay as they were and the round goes on', async () => {
  installStor();
  const reference = await today();
  const { settled, write } = await withJudge(['journeys'], {
    items: [{ ...VALID_ITEM, entityRef: 'Evento', title: 'Evento', description: 'Already covered.' }],
  });
  assert.equal(JSON.stringify(write.artifacts), JSON.stringify(reference.artifacts));
  const stat = cursorOfStep(settled).stat as { added: string[]; discarded: Array<{ code: string; entityRef: string }> };
  assert.deepEqual(stat.added, []);
  assert.equal(stat.discarded[0]?.code, 'NS5_ACCESS_STAT_ALREADY_COVERED');
  assert.equal(write.notes?.length, 1);
  assert.match(write.notes?.[0] || '', /^statistics judge discarded organizador Evento \(acompanharInscricoes\.verVagasOcupadas\) NS5_ACCESS_STAT_ALREADY_COVERED: /);
});

void test('an unusable answer records the error, adds nothing and does not stop the round', async () => {
  installStor();
  const reference = await today();
  const answers: Array<[string, unknown, RegExp]> = [
    ['garbage object', { nope: true }, /no usable payload/],
    ['failure text', { result: 'The model call failed.' }, /^The model call failed\.$/],
    ['bare string', 'not json', /no usable payload/],
    ['items that is not a list', { items: 'none' }, /no usable payload/],
  ];
  for (const [label, answer, error] of answers) {
    const { settled, write } = await withJudge(['journeys'], answer);
    assert.equal(JSON.stringify(write.artifacts), JSON.stringify(reference.artifacts), label);
    const stat = cursorOfStep(settled).stat as { phase: string; added: string[]; grants?: unknown; error?: string };
    assert.equal(stat.phase, 'done', label);
    assert.deepEqual(stat.added, [], label);
    assert.equal(Object.hasOwn(stat, 'grants'), false, label);
    assert.match(stat.error || '', error, label);
    assert.equal(write.notes?.length, 1, label);
    assert.match(write.notes?.[0] || '', /^statistics judge added nothing: /, label);
    assert.equal(write.modelCalls, 1, label);
    assert.equal(write.allowWrite, true, label);
  }
});

void test('a cursor with a malformed stat is refused by the step, not read as absent', async () => {
  installStor();
  const step = createGate40Step(cursorOf(['journeys']));
  const prompt = JSON.parse(String(step.prompt)) as { nrpGate: Record<string, unknown> };
  prompt.nrpGate.stat = { phase: 'later', added: [], discarded: [] };
  const intents = await runBefore({ ...step, prompt: JSON.stringify(prompt) } as mls.msg.AIAgentStep);
  assert.equal(statusOf(intents).status, 'failed');
  assert.match(statusOf(intents).traceMsg || '', /phase must be ask or done/);
});

/** The stored module, loaded the way the hooks load it. */
async function loadMerged(): Promise<NrpModuleArtifacts> {
  const asked = addedStep(await runBefore(createGate40Step(cursorOf(['rules']))));
  return writeOf(asked).artifacts;
}
