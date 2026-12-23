/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/review45/review45.test.ts" enhancement="_blank" />

// l4_p4_417 s2: the reading after the edit, in its two calls. The hooks of gate40, review45 and assumptions46 run for real over
// a stubbed store; no model is asked.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadNrpArtifacts } from '/_102035_/l2/agentNewReleasePrompt/helpers/artifacts.js';
import type { NrpModuleArtifacts } from '/_102035_/l2/agentNewReleasePrompt/helpers/compactIndex.js';
import { NRP_CANDIDATE_REL } from '/_102035_/l2/agentNewReleasePrompt/helpers/invocation.js';
import {
  afterNrpGateStep,
  beforeNrpGateStep,
  createGate40Step,
  type NrpGateCursor,
} from '/_102035_/l2/agentNewReleasePrompt/steps/gate40/gate40.js';
import { afterNrpAssumptionsStep, beforeNrpAssumptionsStep } from '/_102035_/l2/agentNewReleasePrompt/steps/assumptions46/assumptions46.js';
import {
  nrpReviewKinds,
  nrpReviewSources,
  splitNrpFindings,
  type NrpFinding,
} from '/_102035_/l2/agentNewReleasePrompt/steps/review45/contracts.js';
import { afterNrpReviewStep, beforeNrpReviewStep } from '/_102035_/l2/agentNewReleasePrompt/steps/review45/review45.js';
import { persistNrp, type NrpWritePayload } from '/_102035_/l2/agentNewReleasePrompt/steps/write50/write50.js';
import { agentFile, moduleFile, setModuleRoot, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import { extractNs4ClassicJsonObject } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';
import type { Ns5ModuleArtifact } from '/_102035_/l2/solution/types.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(HERE, '../../../solution/fixtures/finalize80/tarefas');
const REVIEW_PROMPT = readFileSync(join(HERE, '../../../agentNewSolution5/steps/review72/prompt.md'), 'utf8');
const REVIEW_SCHEMA = readFileSync(join(HERE, '../../../agentNewSolution5/schemas/review.schema.json'), 'utf8');
const ASSUMPTIONS_PROMPT = readFileSync(join(HERE, '../../../agentNewSolution5/steps/assumptions74/prompt.md'), 'utf8');
const ASSUMPTIONS_SCHEMA = readFileSync(join(HERE, '../../../agentNewSolution5/schemas/assumptions.schema.json'), 'utf8');
const FROM_LATEST = 'This reading comes after a change. `fromLatest` is true when the last item of `## Later requests` is what makes the finding: it asks for something the design still does not say, or what it changed no longer agrees with a part that stayed. It is false for what was already there before that request.';
const PROJECT = 102047;
const MODULE = 'tarefas';
const ROOT = `${MODULE}/${NRP_CANDIDATE_REL}`;
const REQUEST = 'The manager reviews a task only after its owner finishes it.';
const RULE_REF = 'rules.reviewAfterFinish';
const GRANT_REF = 'access.membroTarefas';
const OLD_ASSUMPTIONS = [{ id: 'a1', text: 'Decided before.', origin: 'design' as const, refs: [GRANT_REF] }];
const NEW_GRANT_TITLE = 'Tasks of the member';

const finding = (text: string, refs: string[], changeIn: string[], fromLatest = false): NrpFinding => ({
  kind: 'contradiction', text, refs, changeIn, change: 'Say it as the request does.', fromLatest,
});

const CHANGED_FINDING = finding('The grant and the new rule disagree.', [RULE_REF, GRANT_REF], [GRANT_REF]);
const OLD_FINDING = finding('Two grants disagree.', [GRANT_REF, 'access.gestorTarefas'], [GRANT_REF]);

const reading = (...findings: NrpFinding[]) => ({ findings });

const assumed = (stillOpen: number[] = [], text = 'A task is reviewed once it is finished.') => ({
  assumptions: [{ text, origin: 'design', refs: [GRANT_REF] }],
  stillOpen,
});

interface Host {
  read(info: Ns5FileInfo): string;
}

function installHost(moduleExtra: Partial<Ns5ModuleArtifact> = { assumptions: OLD_ASSUMPTIONS }): Host {
  const files: Record<string, { content: string; status: string; getContent: () => Promise<string>; getValueInfo: () => Promise<{ content: string }> }> = {};
  const keyOf = (info: Ns5FileInfo) => `${info.project}:${info.level}:${info.folder || ''}:${info.shortName}${info.extension}`;
  const put = (info: Ns5FileInfo, content: string) => {
    const file = {
      ...info, content, status: 'changed',
      getContent: async () => file.content,
      getValueInfo: async () => ({ content: file.content }),
    };
    files[keyOf(info)] = file;
    return file;
  };
  (globalThis as unknown as { mls: unknown }).mls = {
    actualProject: PROJECT,
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: Ns5FileInfo) => files[keyOf(info)] || put(info, ''),
      localStor: {
        setContent: async (info: Ns5FileInfo, value: { content: string }) => { files[keyOf(info)].content = value.content; },
      },
    },
    editor: { models: {}, getKeyModel: () => '' },
    common: { crc: { crc32: () => 0 } },
  };
  const defs = (folder: string, name: string) => put(
    { project: PROJECT, level: 4, folder: folder ? `${ROOT}/${folder}` : ROOT, shortName: name, extension: '.defs.ts' },
    readFileSync(join(FIXTURE, folder, `${name}.defs.ts`), 'utf8'),
  );
  for (const name of ['module', 'rules', 'access', 'workflows', 'integration']) defs('', name);
  for (const folder of ['journeys', 'ontology']) {
    for (const file of readdirSync(join(FIXTURE, folder))) defs(folder, file.replace('.defs.ts', ''));
  }
  put(agentFile('steps/review72', 'prompt', '.md'), REVIEW_PROMPT);
  put(agentFile('schemas', 'review.schema', '.json'), REVIEW_SCHEMA);
  put(agentFile('steps/assumptions74', 'prompt', '.md'), ASSUMPTIONS_PROMPT);
  put(agentFile('schemas', 'assumptions.schema', '.json'), ASSUMPTIONS_SCHEMA);
  const module = files[`${PROJECT}:4:${ROOT}:module.defs.ts`];
  module.content = module.content.replace(extractNs4ClassicJsonObject(module.content), JSON.stringify(
    { ...JSON.parse(extractNs4ClassicJsonObject(module.content)), ...moduleExtra },
    null,
    2,
  ));
  setModuleRoot(MODULE, null);
  return { read: info => files[keyOf(info)]?.content || '' };
}

/** The write gate40 starts from: by default the request added one rule. */
async function firstGate(
  edit: (artifacts: NrpModuleArtifacts) => void = addRule,
  kind: 'rules' | 'ontology' = 'rules',
  request = REQUEST,
): Promise<mls.msg.AIAgentStep> {
  setModuleRoot(MODULE, ROOT);
  const edited = structuredClone(await loadNrpArtifacts(MODULE));
  setModuleRoot(MODULE, null);
  edit(edited);
  const cursor: NrpGateCursor = {
    moduleName: MODULE,
    request,
    triage: {
      valid: true, reason: null, clarification: null, artifacts: [kind], targets: [], intent: request,
      mechanical: [], mechanicalOnly: false, assumptions: [], l3Notice: null,
    },
    applied: [{ mode: 'apply', kind: null, artifact: edited }],
    repaired: [],
    modelCalls: 1,
    // An edit of the ontology would ask the statistics judge first, which these tests are not about.
    stat: { phase: 'done', added: [], discarded: [] },
  };
  return createGate40Step(cursor);
}

function addRule(artifacts: NrpModuleArtifacts): void {
  (artifacts.rules as unknown as { rules: unknown[] }).rules = [{ ruleId: 'reviewAfterFinish', description: 'A task is reviewed after it is finished.' }];
}

interface Asked {
  planId: string;
  system: string;
  human: string;
  tool: mls.msg.LLMTool;
}

interface Run {
  steps: string[];
  asked: Asked[];
  write: NrpWritePayload;
}

const PARENT = { type: 'agent', stepId: 1, status: 'running', nextSteps: [] } as unknown as mls.msg.AIAgentStep;
const CONTEXT = { message: { orderAt: '1', threadId: 'review45' }, task: { PK: 'review45' } } as unknown as mls.msg.ExecutionContext;

const HOOKS: Record<string, [typeof beforeNrpGateStep, typeof afterNrpGateStep]> = {
  gate40: [beforeNrpGateStep, afterNrpGateStep],
  review45: [beforeNrpReviewStep, afterNrpReviewStep],
  assumptions46: [beforeNrpAssumptionsStep, afterNrpAssumptionsStep],
};

/** Runs the chain from gate40 to the write step, answering each model call with the next answer. */
async function drive(answers: unknown[], first?: mls.msg.AIAgentStep): Promise<Run> {
  let step = first || await firstGate();
  const steps: string[] = [];
  const asked: Asked[] = [];
  while (step.planning?.planId !== 'write50') {
    const planId = step.planning!.planId;
    assert.ok(steps.length < 12, `the chain does not end: ${steps.join(' ')}`);
    steps.push(planId);
    const [before, after] = HOOKS[planId];
    let intents = await before(CONTEXT, PARENT, step, 1);
    const ready = intents.find((intent): intent is mls.msg.AgentIntentPromptReady => intent.type === 'prompt_ready');
    if (ready) {
      asked.push({ planId, system: String(ready.systemPrompt), human: String(ready.humanPrompt), tool: ready.tools![0] });
      assert.ok(answers.length, `no answer left for ${planId}: ${steps.join(' ')}`);
      const answered = { ...step, interaction: { payload: [answers.shift()] } } as unknown as mls.msg.AIAgentStep;
      intents = await after(CONTEXT, PARENT, answered, 1);
    }
    const add = intents.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
    const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
    assert.ok(add, `no step was added: ${status?.traceMsg}`);
    step = add.step as mls.msg.AIAgentStep;
  }
  assert.equal(answers.length, 0, `answers not asked for: ${steps.join(' ')}`);
  return { steps, asked, write: (JSON.parse(String(step.prompt)) as { nrpWrite: NrpWritePayload }).nrpWrite };
}

/** What write50 leaves in the module file and in the report. */
async function persist(host: Host, write: NrpWritePayload) {
  const persisted = await persistNrp(write, 'review45', 'change1');
  assert.equal(persisted.reason, null);
  setModuleRoot(MODULE, ROOT);
  const module = JSON.parse(extractNs4ClassicJsonObject(host.read(moduleFile(MODULE)))) as Ns5ModuleArtifact;
  setModuleRoot(MODULE, null);
  const report = JSON.parse(host.read({ project: PROJECT, level: 4, folder: `${MODULE}/pipeline`, shortName: 'newReleasePrompt', extension: '.json' })) as {
    review?: NrpWritePayload['review'];
  };
  return { module, report, summary: persisted.summary };
}

const accessFixture = () => JSON.parse(extractNs4ClassicJsonObject(readFileSync(join(FIXTURE, 'access.defs.ts'), 'utf8'))) as {
  grants: Array<{ title: string; actorRef: string }>;
};

function grantRepair(title: string) {
  return { operations: [{ file: 'access', op: 'set', pointer: '/grants/0/title', expected: accessFixture().grants[0].title, value: title, reason: 'As the rule says.' }] };
}

const REFUSED_REPAIR = { operations: [{ file: 'access', op: 'set', pointer: '/grants/99/title', expected: 'x', value: 'y', reason: 'No such grant.' }] };

const grantTitle = (write: NrpWritePayload) => write.artifacts.access.grants[0].title;

const TWO_CALLS = ['gate40', 'review45', 'assumptions46'];
const REPAIRED = ['gate40', 'review45', 'gate40', 'gate40', 'assumptions46'];

void test('l4_p4_417: a module without assumptions goes from gate40 to write50, with no call and no new field', async () => {
  installHost({});
  const run = await drive([]);
  assert.deepEqual(run.steps, ['gate40']);
  assert.equal(run.asked.length, 0);
  assert.equal('review' in run.write, false);
  assert.equal(run.write.modelCalls, 1);
});

void test('l4_p4_417: the two calls are the ones of review72 and assumptions74, the first with fromLatest', async () => {
  const host = installHost();
  const run = await drive([reading(), assumed()]);
  assert.deepEqual(run.steps, TWO_CALLS);
  const [findings, assumptions] = run.asked;
  assert.equal(findings.system, `${REVIEW_PROMPT.trimEnd()}\n\n${FROM_LATEST}\n`);
  assert.equal(findings.tool.function.name, 'submitNs5Review');
  const schema = JSON.stringify(findings.tool.function.parameters);
  assert.equal(schema.includes('"fromLatest":{"type":"boolean"}'), true);
  assert.match(schema, /"required":\["kind","text","refs","changeIn","change","fromLatest"\]/u);
  assert.equal(assumptions.system, ASSUMPTIONS_PROMPT);
  assert.equal(assumptions.tool.function.name, 'submitNs5Assumptions');
  assert.equal(JSON.stringify(assumptions.tool.function.parameters).includes('fromLatest'), false);
  for (const asked of run.asked) {
    assert.match(asked.human, /## Source request\nMembros criam[^\n]*\n\n## Later requests\nEach later request was accepted after the ones above it\. Where they differ, the latest wins\.\n/u);
    assert.equal(asked.human.includes(REQUEST), true);
    assert.equal(asked.human.includes('### rules.reviewAfterFinish'), true);
  }
  assert.equal(findings.human.includes('## Items that were sent back'), false);
  assert.equal(assumptions.human.endsWith('## Items that were sent back\n(none)'), true);
  assert.equal(run.write.modelCalls, 3);
  const { module, report } = await persist(host, run.write);
  assert.deepEqual(module.assumptions, [{ id: 'a1', text: 'A task is reviewed once it is finished.', origin: 'design', refs: [GRANT_REF] }]);
  assert.equal(module.laterRequests?.[0].text, REQUEST);
  assert.deepEqual(report.review, { assumptions: module.assumptions, warnings: [], sent: [], older: [] });
});

void test('l4_p4_417: what a removal leaves unchanged goes back when the request is what makes the finding', async () => {
  const removal = 'A task no longer has a priority.';
  const removePriority = (artifacts: NrpModuleArtifacts) => {
    delete taskFields(artifacts).prioridade;
  };
  // Every place it can name is as it was: the removed field is not a place of the design any more.
  const left = finding('The grant still speaks of the priority.', [GRANT_REF, 'ontology.Tarefa.prioridade'], [GRANT_REF], true);

  const host = installHost();
  const run = await drive([reading(left), grantRepair(NEW_GRANT_TITLE), assumed()], await firstGate(removePriority, 'ontology', removal));
  assert.deepEqual(run.steps, REPAIRED);
  assert.equal(run.asked[1].human.startsWith('Kind: access\n'), true);
  assert.equal(run.asked[1].human.includes(`NRP_REVIEW_FINDING access/membroTarefas: ${left.text}`), true);
  assert.equal(grantTitle(run.write), NEW_GRANT_TITLE);
  assert.equal(run.asked[2].human.endsWith(`## Items that were sent back\n1. ${left.text} | ${left.change}`), true);
  assert.deepEqual(run.write.review?.sent, [{ ...left, refs: [GRANT_REF] }]);
  assert.deepEqual(run.write.review?.warnings, []);
  assert.equal(run.write.review?.normalizations?.some(item => item.kind === 'dropReviewRef'), true);
  const { module } = await persist(host, run.write);
  assert.equal(module.laterRequests?.[0].text, removal);

  installHost();
  const before = await drive([reading({ ...left, fromLatest: false }), assumed()], await firstGate(removePriority, 'ontology', removal));
  assert.deepEqual(before.steps, TWO_CALLS);
  assert.deepEqual(before.write.review?.older.map(item => item.text), [left.text]);
});

void test('l4_p4_417: a finding about a changed item goes back once, and what is still open is a warning', async () => {
  const host = installHost();
  const run = await drive([reading(CHANGED_FINDING), grantRepair(NEW_GRANT_TITLE), assumed([1], 'Read at the end.')]);
  // No second findings call: the repair is checked and the assumptions are read.
  assert.deepEqual(run.steps, REPAIRED);
  assert.deepEqual(run.asked.map(asked => asked.planId), ['review45', 'gate40', 'assumptions46']);
  const repair = run.asked[1];
  assert.equal(repair.human.includes('Kind: access'), true);
  assert.equal(repair.human.includes(
    `NRP_REVIEW_FINDING access/membroTarefas: ${CHANGED_FINDING.text} Change (${GRANT_REF}): ${CHANGED_FINDING.change}`,
  ), true);
  assert.equal(repair.human.includes([
    'What stays as it is, for the findings above (reference only):',
    'rules.reviewAfterFinish = "A task is reviewed after it is finished."',
  ].join('\n')), true, repair.human);
  assert.equal(grantTitle(run.write), NEW_GRANT_TITLE);
  assert.equal(run.write.modelCalls, 4);
  const { module, report, summary } = await persist(host, run.write);
  assert.equal(module.assumptions?.[0].text, 'Read at the end.');
  assert.deepEqual(report.review?.warnings, [CHANGED_FINDING]);
  assert.deepEqual(report.review?.sent, [CHANGED_FINDING]);
  assert.equal(summary.includes(`A conferir: ${CHANGED_FINDING.text}`), true);

  const solved = installHost();
  const closed = await drive([reading(CHANGED_FINDING), grantRepair(NEW_GRANT_TITLE), assumed()]);
  const after = await persist(solved, closed.write);
  assert.deepEqual(after.report.review?.warnings, []);
  assert.equal(after.summary.includes(CHANGED_FINDING.text), false);
});

void test('l4_p4_417: an older finding stays in the report, and one with no place to change is a warning', async () => {
  const host = installHost();
  const nowhere = finding('Nobody can reopen a task.', [RULE_REF], [], true);
  const run = await drive([reading(OLD_FINDING, nowhere), assumed([1])]);
  assert.deepEqual(run.steps, TWO_CALLS);
  assert.deepEqual(run.write.review?.older, [OLD_FINDING]);
  assert.deepEqual(run.write.review?.sent, []);
  assert.deepEqual(run.write.review?.warnings, [nowhere]);
  const { report, summary } = await persist(host, run.write);
  assert.deepEqual(report.review?.older, [OLD_FINDING]);
  assert.equal(summary.includes(OLD_FINDING.text), false);
  assert.equal(summary.includes(`A conferir: ${nowhere.text}`), true);
});

void test('l4_p4_417: a failed findings call warns, and the assumptions are still read', async () => {
  for (const answer of [{ result: 'the provider failed' }, { assumptions: [] }]) {
    const host = installHost();
    const run = await drive([answer, answer, assumed()]);
    assert.deepEqual(run.steps, ['gate40', 'review45', 'review45', 'assumptions46']);
    assert.equal(run.write.modelCalls, 4);
    assert.deepEqual(run.write.review?.failures, ['reading']);
    const { module, summary } = await persist(host, run.write);
    assert.equal(module.assumptions?.[0].text, 'A task is reviewed once it is finished.');
    assert.equal(module.laterRequests?.length, 1);
    assert.equal(summary.includes('Não foi possível reler o módulo'), true);
  }
});

void test('l4_p4_417: a failed assumptions call keeps the assumptions, and what was sent back is a warning', async () => {
  const host = installHost();
  const failed = { result: 'the provider failed' };
  const run = await drive([reading(CHANGED_FINDING), grantRepair(NEW_GRANT_TITLE), failed, failed]);
  assert.deepEqual(run.steps, [...REPAIRED, 'assumptions46']);
  assert.equal(run.write.modelCalls, 5);
  assert.deepEqual(run.write.review?.failures, ['assumptions']);
  assert.equal(grantTitle(run.write), NEW_GRANT_TITLE);
  const { module, summary } = await persist(host, run.write);
  assert.deepEqual(module.assumptions, OLD_ASSUMPTIONS);
  assert.equal(module.laterRequests?.length, 1);
  assert.equal(summary.includes('Não foi possível atualizar as suposições'), true);
  assert.equal(summary.includes(`A conferir: ${CHANGED_FINDING.text}`), true);
});

void test('l4_p4_417: a refused repair, or one the check cannot take, writes the version that was read', async () => {
  const { actorRef } = accessFixture().grants[0];
  const broken = { operations: [{ file: 'access', op: 'set', pointer: '/grants/0/actorRef', expected: actorRef, value: 'nobody', reason: 'Wrong.' }] };
  for (const [repairs, asked] of [[[REFUSED_REPAIR], 3], [[broken, REFUSED_REPAIR], 4]] as const) {
    const host = installHost();
    // The last call says nothing is open: no repair reached the version, so every item is still a warning.
    const run = await drive([reading(CHANGED_FINDING), ...repairs, assumed()]);
    assert.equal(run.asked.length, asked);
    assert.equal(run.asked[asked - 1].planId, 'assumptions46');
    assert.deepEqual(run.write.review?.failures, ['repair']);
    assert.deepEqual(run.write.review?.warnings, [CHANGED_FINDING]);
    assert.equal(run.write.artifacts.access.grants[0].actorRef, actorRef);
    const { module, summary } = await persist(host, run.write);
    assert.equal(module.assumptions?.[0].text, 'A task is reviewed once it is finished.');
    assert.equal(summary.includes('Não foi possível corrigir'), true);
  }
});

void test('l4_p4_417: the item of a kind whose repair was refused is open even when the other kind was repaired', async () => {
  const onRule = finding('The rule does not say who reviews.', [RULE_REF], [RULE_REF]);
  const ruleRepair = { operations: [{ file: 'rules', op: 'set', pointer: '/rules/0/description', expected: 'A task is reviewed after it is finished.', value: 'The manager reviews a finished task.', reason: 'As asked.' }] };
  installHost();
  const run = await drive([reading(onRule, CHANGED_FINDING), ruleRepair, REFUSED_REPAIR, assumed()]);
  assert.deepEqual(run.steps, ['gate40', 'review45', 'gate40', 'gate40', 'gate40', 'assumptions46']);
  assert.equal(run.write.review?.failures, undefined);
  assert.deepEqual(run.write.review?.warnings, [CHANGED_FINDING]);
  assert.deepEqual(run.write.review?.sent, [onRule, CHANGED_FINDING]);
});

void test('l4_p4_417: each call of the reading is asked once more when its answer has no shape', async () => {
  for (const shapeless of [undefined, { result: 'the provider failed' }]) {
    const host = installHost();
    const run = await drive([shapeless, reading(CHANGED_FINDING), grantRepair(NEW_GRANT_TITLE), shapeless, assumed()]);
    assert.deepEqual(run.steps, ['gate40', 'review45', 'review45', 'gate40', 'gate40', 'assumptions46', 'assumptions46']);
    const [first, second, , third, fourth] = run.asked;
    for (const [before, retried] of [[first, second], [third, fourth]]) {
      assert.equal(retried.planId, before.planId);
      assert.equal(retried.system, before.system);
      assert.equal(before.human.includes('## Deterministic repair required'), false);
      assert.match(retried.human, /\n\n## Deterministic repair required\n\S/u);
    }
    assert.equal(run.write.review?.failures, undefined);
    assert.deepEqual(run.write.review?.sent, [CHANGED_FINDING]);
    assert.equal(run.write.modelCalls, 6);
    const { module } = await persist(host, run.write);
    assert.equal(module.assumptions?.[0].text, 'A task is reviewed once it is finished.');
  }
});

/** A copy of the fixture L4 as the reading takes it, after `edit`. */
async function sourcesOf(edit: (artifacts: NrpModuleArtifacts) => void = () => {}) {
  installHost();
  setModuleRoot(MODULE, ROOT);
  const artifacts = structuredClone(await loadNrpArtifacts(MODULE));
  setModuleRoot(MODULE, null);
  edit(artifacts);
  return nrpReviewSources(MODULE, artifacts, REQUEST, '2026-01-02T03:04:05.000Z', '');
}

function taskFields(artifacts: NrpModuleArtifacts) {
  return (artifacts.entities.find(entity => entity.entityId === 'Tarefa') as unknown as {
    record: { fields: Record<string, { title?: string }> };
  }).record.fields;
}

const about = (...refs: string[]) => finding(refs.join(' '), refs, refs);

void test('l4_p4_417: a finding counts by the item its refs name, or by fromLatest', async () => {
  const before = await sourcesOf();
  const after = await sourcesOf(artifacts => {
    artifacts.access.grants[0].title = NEW_GRANT_TITLE;
    taskFields(artifacts).prioridade.title = 'Urgency';
    addRule(artifacts);
  });
  const counted = [
    about(GRANT_REF),
    about(RULE_REF),
    about('ontology.Tarefa.prioridade'),
    about('ontology.Tarefa.record.fields.prioridade'),
    about('ontology.Tarefa'),
    about('access.gestorTarefas', GRANT_REF),
    { ...about('journeys.manterLista'), fromLatest: true },
  ];
  const older = [
    about('access.gestorTarefas'),
    about('ontology.Tarefa.titulo'),
    about('ontology.Tarefa.record.fields.titulo'),
    about('journeys.criarTarefa'),
  ];
  const split = splitNrpFindings([...counted, ...older], before, after);
  assert.deepEqual(split.counted.map(item => item.text), counted.map(item => item.text));
  assert.deepEqual(split.older.map(item => item.text), older.map(item => item.text));
  assert.deepEqual(nrpReviewKinds([CHANGED_FINDING]), ['access']);
  assert.deepEqual(nrpReviewKinds([about(GRANT_REF, RULE_REF)]), ['rules', 'access']);
  assert.deepEqual(nrpReviewKinds([{ ...CHANGED_FINDING, changeIn: [] }]), []);
});

void test('l4_p4_417: the repair of a finding reads the original request and the later ones', async () => {
  const earlier = { changeId: 'change0', at: '2026-01-02T03:04:05.000Z', text: 'A task may have no due date.' };
  installHost({ assumptions: OLD_ASSUMPTIONS, laterRequests: [earlier] });
  const run = await drive([reading(CHANGED_FINDING), grantRepair(NEW_GRANT_TITLE), assumed()]);
  const [kind, request] = run.asked[1].human.split(/\n\nModule language:/u)[0].split('\n\nRequest:\n');
  assert.equal(kind, 'Kind: access');
  const { sourcePrompt } = JSON.parse(extractNs4ClassicJsonObject(readFileSync(join(FIXTURE, 'module.defs.ts'), 'utf8'))) as Ns5ModuleArtifact;
  const [at, ...last] = request.split(`\n\n${earlier.at}\n${earlier.text}\n\n`)[1].split('\n');
  assert.equal(request.startsWith([
    sourcePrompt, '',
    '## Later requests',
    'Each later request was accepted after the ones above it. Where they differ, the latest wins.',
    '', earlier.at, earlier.text, '',
  ].join('\n')), true, request);
  assert.equal(new Date(at).toISOString(), at);
  assert.deepEqual(last, [REQUEST]);
});
