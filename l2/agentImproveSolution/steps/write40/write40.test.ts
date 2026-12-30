/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/write40/write40.test.ts" enhancement="_blank" />

// No model is called here. The suggestion lists are the ones recorded by hand in `fixtures/answers`.

import assert from 'node:assert/strict';
import test from 'node:test';
import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { afterPromptStep, beforePromptStep } from '/_102035_/l2/agentImproveSolution/agentImproveSolution.js';
import { MODULE, installImproveHost, recordedAnswer, storWrites, storedText, type Stored } from '/_102035_/l2/agentImproveSolution/fixtures/nodejsImproveHost.js';
import { createMoscow30Step } from '/_102035_/l2/agentImproveSolution/steps/moscow30/moscow30.js';
import type { ImproveSuggestion } from '/_102035_/l2/agentImproveSolution/steps/moscow30/gate.js';
import {
  IMPROVE_RUN_SCHEMA_VERSION,
  buildMustRequest,
  deriveImproveRunId,
  improveRunObservations,
  type ImproveRunRecord,
} from '/_102035_/l2/agentImproveSolution/steps/write40/record.js';
import { createWrite40Step, improveRunFiles } from '/_102035_/l2/agentImproveSolution/steps/write40/write40.js';
import { replaceImproveNotes } from '/_102035_/l2/solution/improve/notes.js';
import { moduleFile, setModuleRoot, writeJson, writeSourceText } from '/_102035_/l2/solution/fs.js';

import type { ImproveContribution } from '/_102035_/l2/solution/improve/types.js';
import { mergeImproveContributions } from '/_102035_/l2/solution/improve/model.js';
import { improveAutomaticEligibleIds, improveIdeaSuggestionId, l4SelectionBlock } from '/_102035_/l2/solution/improve/model.js';
import { readImproveStore, writeImproveContribution, writeImproveDecision } from '/_102035_/l2/solution/improve/store.js';
import { prepareL4Change, readCurrentL4ReleaseId } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { readImproveAnalysisInputs } from '/_102035_/l2/solution/improve/analysisInputs.js';
const META = { agentName: 'agentImproveSolution' } as IAgentMeta;
const DIRECTION = 'make the module complete';
const INVOCATION = JSON.stringify({ moduleName: MODULE, direction: DIRECTION });
const PROJECT = 102047;
const TASK_PK = 'task/#2026-12-03T10:20:30.456Z';
const RESEARCH_CALLS = ['provider: collab-llm model:model-r alias:reasoning_max inputTokens:10 outputTokens:5 cost:$0.0010 llmTime: 1s'];
const SUGGEST_CALLS = ['provider: collab-llm model:model-s alias:reasoning_max inputTokens:100 outputTokens:50 cost:$0.0100 llmTime: 3s'];
const TRACE = [
  'provider: collab-llm model:model-s alias:reasoning_max user:\'u1\' inputTokens:100 outputTokens:50 cost:$0.0100 llmTime: 3s',
];

function acceptedList(): ImproveSuggestion[] {
  return (recordedAnswer('accepted') as { result: { suggestions: ImproveSuggestion[] } }).result.suggestions;
}

function anchor(planId: string, result: Record<string, unknown>): unknown {
  return {
    type: 'result', stepId: 5, status: 'completed', interaction: null, nextSteps: [], stepTitle: planId,
    result: JSON.stringify(result), planning: { planId, dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
  };
}

function researchAnchor(): unknown {
  return anchor('research20-done', {
    moduleName: MODULE, research: 'Notes.', web: { requested: true, usedReportedByModel: false }, calls: RESEARCH_CALLS,
  });
}

function suggestAnchor(list: readonly unknown[]): unknown {
  return anchor('moscow30-done', {
    moduleName: MODULE, direction: DIRECTION, userLanguage: 'pt-BR', suggestions: list, calls: SUGGEST_CALLS,
  });
}

function taskContext(anchors: unknown[], pk: string | undefined = TASK_PK, orderAt = '20261203102030.001'): mls.msg.ExecutionContext {
  return {
    message: { threadId: 'thread', orderAt, content: '' },
    task: { PK: pk, iaCompressed: { nextSteps: [{ type: 'agent', stepId: 1, status: 'in_progress', interaction: null, nextSteps: anchors }] } },
    isTest: true,
  } as unknown as mls.msg.ExecutionContext;
}

function parent(): mls.msg.AIAgentStep {
  return {
    type: 'agent', stepId: 1, interaction: null, nextSteps: [], status: 'in_progress',
    agentName: 'agentImproveSolution', stepTitle: 'Improve', prompt: '', rags: [],
    planning: { planId: 'root', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  };
}

function write40Step(): mls.msg.AIAgentStep { return { ...createWrite40Step(INVOCATION), stepId: 9 }; }

function lastStatus(intents: mls.msg.AgentIntent[]): mls.msg.AgentIntentUpdateStatus {
  const last = intents[intents.length - 1];
  assert.equal(last.type, 'update-status');
  return last as mls.msg.AgentIntentUpdateStatus;
}

function planted(intents: mls.msg.AgentIntent[]): mls.msg.AIPayload[] {
  return (intents.filter(item => item.type === 'add-step') as mls.msg.AgentIntentAddStep[]).map(item => item.step);
}

const FOLDER = `${MODULE}/pipeline/improve`;
const jsonInfo = (runId: string) => ({ project: PROJECT, level: 4, folder: FOLDER, shortName: runId, extension: '.json' });
const requestInfo = (runId: string) => ({ project: PROJECT, level: 4, folder: FOLDER, shortName: runId, extension: '.request.txt' });

void test('the runId comes from the task id: letters and digits only, no dot, stable, different for another task', () => {
  const id = deriveImproveRunId(TASK_PK, '20261203102030.001');
  assert.equal(id, 'r20261203T102030456Z');
  assert.match(id, /^r[A-Za-z0-9]+$/u);
  assert.equal(id.includes('.'), false);
  assert.equal(id, deriveImproveRunId(TASK_PK, '20261203102030.001'), 'the same task gives the same id');
  assert.equal(id, deriveImproveRunId(TASK_PK, 'another'), 'the task wins over the message');
  assert.notEqual(id, deriveImproveRunId('task/#2026-12-03T10:20:31.000Z', '20261203102030.001'));
  assert.equal(deriveImproveRunId('task/#abc-123', undefined), 'rabc123');
  // No task: the message orderAt, with its dot removed.
  assert.equal(deriveImproveRunId(undefined, '20261203102030.001'), 'r20261203102030001');
  assert.equal(deriveImproveRunId('', '20261203102030.002'), 'r20261203102030002');
  assert.throws(() => deriveImproveRunId(undefined, ''), /cannot name the run/u);
  assert.throws(() => deriveImproveRunId('task/#', undefined), /cannot name the run/u);
  assert.ok(deriveImproveRunId(`task/#${'a'.repeat(200)}`, undefined).length <= 64);
});

void test('writes the two files from an accepted list, and nothing else', async () => {
  const files = installImproveHost();
  const list = acceptedList();
  const before = Object.keys(files).sort();
  const contentBefore = new Map(Object.entries(files).map(([key, file]) => [key, file.content]));
  const intents = await beforePromptStep(META, taskContext([researchAnchor(), suggestAnchor(list)]), parent(), write40Step(), 6);

  const runId = deriveImproveRunId(TASK_PK, '');
  const after = Object.keys(files).sort();
  assert.deepEqual(after.filter(key => !before.includes(key)), [
    `${PROJECT}_4_${MODULE}/improve.defs.ts`,
    `${PROJECT}_4_${FOLDER}/${runId}.json`,
    `${PROJECT}_4_${FOLDER}/${runId}.request.txt`,
  ].sort());
  // Pipeline receipts plus the improve contribution. Nothing else of the module was rewritten.
  const touched = [...new Set(storWrites.map(line => line.replace(/^(add|set) /u, '')))].sort();
  assert.deepEqual(touched, [
    `${PROJECT}_4_${MODULE}/improve.defs.ts`,
    `${PROJECT}_4_${FOLDER}/${runId}.json`,
    `${PROJECT}_4_${FOLDER}/${runId}.request.txt`,
  ].sort());
  assert.ok(storWrites.filter(line => line.startsWith('add ')).length >= 2);
  for (const [key, content] of contentBefore) assert.equal(files[key].content, content, key);

  const record = JSON.parse(storedText(files, jsonInfo(runId))) as ImproveRunRecord;
  assert.equal(record.schemaVersion, IMPROVE_RUN_SCHEMA_VERSION);
  assert.equal(record.runId, runId);
  assert.equal(record.moduleName, MODULE);
  assert.equal(record.direction, DIRECTION);
  assert.equal(record.userLanguage, 'pt-BR');
  assert.deepEqual(record.modelCalls, { research20: RESEARCH_CALLS, moscow30: SUGGEST_CALLS });
  assert.deepEqual(record.web, { requested: true, usedReportedByModel: false });
  assert.equal('repairAttempts' in record, false);
  assert.equal('notes' in record, false);
  assert.deepEqual(record.suggestions, list, 'the whole list, equal to the input');
  assert.equal(record.suggestions.length, 4);

  // Model Musts have no report and are eligible: one line each, and nothing else.
  const must = list.filter(item => item.priority === 'must');
  assert.equal(must.length, 2);
  const text = storedText(files, requestInfo(runId));
  assert.equal(text, must.map(item => `- ${item.change}\n`).join(''));
  for (const other of list.filter(item => item.priority !== 'must')) {
    assert.equal(text.includes(other.change), false, other.title);
    assert.equal(text.includes(other.title), false, other.title);
  }
  assert.equal(text.includes(must[1].title), false, 'the title is not in the request');

  // The step is completed, and the done anchor says where the files are.
  const status = lastStatus(intents);
  assert.equal(status.status, 'completed');
  assert.equal(status.stepId, 9);
  assert.equal(status.hookSequential, 6);
  assert.equal(status.cleaner, 'input_output');
  assert.match(String(status.traceMsg), new RegExp(`4 suggestions, 2 must; receipts l4/${FOLDER}/${runId}\\.json and l4/${FOLDER}/${runId}\\.request\\.txt`, 'u'));
  const steps = planted(intents);
  assert.equal(steps.length, 1);
  assert.equal((steps[0] as mls.msg.AIResultStep).planning?.planId, 'write40-done');
  assert.deepEqual(JSON.parse((steps[0] as mls.msg.AIResultStep).result), {
    moduleName: MODULE, runId,
    files: { json: `l4/${FOLDER}/${runId}.json`, request: `l4/${FOLDER}/${runId}.request.txt` },
    suggestions: 4, musts: 2,
  });
});

void test('a list with no Must gives an empty request.txt, and the analysis is written all the same', async () => {
  const files = installImproveHost();
  const list = acceptedList().filter(item => item.priority !== 'must');
  assert.equal(list.length, 2);
  const intents = await beforePromptStep(META, taskContext([researchAnchor(), suggestAnchor(list)]), parent(), write40Step(), 6);
  const runId = deriveImproveRunId(TASK_PK, '');
  assert.equal(storedText(files, requestInfo(runId)), '');
  assert.deepEqual((JSON.parse(storedText(files, jsonInfo(runId))) as ImproveRunRecord).suggestions, list);
  assert.match(String(lastStatus(intents).traceMsg), /0 must/u);
  assert.equal(JSON.parse((planted(intents)[0] as mls.msg.AIResultStep).result).musts, 0);
  assert.equal(buildMustRequest([]), '');
});

void test('an empty list is written too; Should, Could and Wont never reach the request', async () => {
  const files = installImproveHost();
  await beforePromptStep(META, taskContext([researchAnchor(), suggestAnchor([])]), parent(), write40Step(), 6);
  const runId = deriveImproveRunId(TASK_PK, '');
  assert.deepEqual((JSON.parse(storedText(files, jsonInfo(runId))) as ImproveRunRecord).suggestions, []);
  assert.equal(storedText(files, requestInfo(runId)), '');
  const base = acceptedList()[0];
  const mixed = (['must', 'should', 'could', 'wont'] as const).map(priority => ({ ...base, priority, change: `change ${priority}`, requestQuote: '' }));
  assert.equal(buildMustRequest(mixed), '- change must\n');
});

void test('a line break inside a field does not split a Must; the rest of the text is as the model wrote it', () => {
  const base = acceptedList()[0];
  const text = buildMustRequest([
    { ...base, priority: 'must', change: 'Line one.\r\nLine  two\n\n  line three.', requestQuote: 'quote a\nquote  b' },
    { ...base, priority: 'must', change: 'Second.', basis: 'essential', requestQuote: '' },
  ]);
  assert.equal(text, '- Line one. Line  two line three. [request: "quote a quote  b"]\n- Second.\n');
  assert.equal(text.trimEnd().split('\n').length, 2);
});

void test('the files land in the canonical folder even when a candidate root is set, and tobe/plan is not touched', async () => {
  const files = installImproveHost();
  setModuleRoot(MODULE, `${MODULE}/tobe/plan`);
  await beforePromptStep(META, taskContext([researchAnchor(), suggestAnchor(acceptedList())]), parent(), write40Step(), 6);
  assert.ok(storWrites.length > 0 && storWrites.every(line => line.includes(`${PROJECT}_4_${FOLDER}/`) || line.includes(`${PROJECT}_4_${MODULE}/improve`)));
  assert.equal(Object.keys(files).some(key => key.includes('/tobe/')), false);
  const info = improveRunFiles(PROJECT, MODULE, 'rX');
  assert.equal(info.json.folder, FOLDER);
  assert.equal(info.request.folder, FOLDER);
  assert.equal(info.json.shortName.includes('.'), false);
  assert.equal(info.request.shortName.includes('.'), false);
  // The module file the loader reads is still the canonical one.
  setModuleRoot(MODULE, null);
  assert.equal(moduleFile(MODULE).folder, MODULE);
});

void test('a re-run keeps its receipts and another task writes its own receipts', async () => {
  const files = installImproveHost();
  const ctx = taskContext([researchAnchor(), suggestAnchor(acceptedList())]);
  await beforePromptStep(META, ctx, parent(), write40Step(), 6);
  const count = Object.keys(files).length;
  await beforePromptStep(META, ctx, parent(), write40Step(), 7);
  assert.equal(Object.keys(files).length, count);
  storWrites.length = 0;
  await beforePromptStep(META, taskContext([researchAnchor(), suggestAnchor(acceptedList())], 'task/#second'), parent(), write40Step(), 6);
  assert.equal(Object.keys(files).length, count + 2);
});

void test('without an anchor, or with an unreadable list, the step fails and writes nothing', async () => {
  const files = installImproveHost();
  const before = Object.keys(files).length;
  const noSuggestions = await beforePromptStep(META, taskContext([researchAnchor()]), parent(), write40Step(), 6);
  assert.equal(lastStatus(noSuggestions).status, 'failed');
  assert.match(String(lastStatus(noSuggestions).traceMsg), /needs the moscow30-done and research20-done anchors/u);
  const noResearch = await beforePromptStep(META, taskContext([suggestAnchor(acceptedList())]), parent(), write40Step(), 6);
  assert.equal(lastStatus(noResearch).status, 'failed');
  const unreadable = await beforePromptStep(META, taskContext([researchAnchor(), suggestAnchor([{ priority: 'urgent' }])]), parent(), write40Step(), 6);
  assert.equal(lastStatus(unreadable).status, 'failed');
  assert.match(String(lastStatus(unreadable).traceMsg), /does not hold a list of suggestions/u);
  const noName = await beforePromptStep(META, taskContext([researchAnchor(), suggestAnchor(acceptedList())], '', ''), parent(), write40Step(), 6);
  assert.equal(lastStatus(noName).status, 'failed');
  assert.match(String(lastStatus(noName).traceMsg), /cannot name the run/u);
  assert.equal(Object.keys(files).length, before);
  assert.deepEqual(storWrites, []);
  assert.equal(noName.some(item => item.type === 'add-step'), false);
});

void test('write40 has no after hook', async () => {
  installImproveHost();
  const answered = { ...write40Step(), interaction: { input: [], cost: 0, trace: TRACE, payload: [] } } as mls.msg.AIAgentStep;
  assert.deepEqual(await afterPromptStep(META, taskContext([]), parent(), answered, 1), []);
});

void test('moscow30 plants write40 when its answer is read as a list; the chain writes the files', async () => {
  const files = installImproveHost();
  const answer = (step: mls.msg.AIAgentStep, name: string): mls.msg.AIAgentStep => ({
    ...step, stepId: 7, interaction: { input: [], cost: 0, trace: TRACE, payload: [recordedAnswer(name) as mls.msg.AIPayload] },
  });
  const moscowAnchor = anchor('research20-done', { moduleName: MODULE, research: 'Notes.', web: { requested: true, usedReportedByModel: true }, calls: RESEARCH_CALLS });

  const first = await afterPromptStep(META, taskContext([moscowAnchor]), parent(), answer({ ...createMoscow30Step(INVOCATION) }, 'accepted'), 4);
  const firstSteps = planted(first);
  assert.deepEqual(firstSteps.map(step => step.planning?.planId), ['moscow30-done', 'write40']);
  assert.equal(lastStatus(first).status, 'completed');
  const next = firstSteps[1] as mls.msg.AIAgentStep;
  assert.equal(next.type, 'agent');
  assert.equal(next.agentName, 'agentImproveSolution');
  assert.deepEqual(next.planning?.dependsOn, ['moscow30-done']);
  assert.equal(next.prompt, INVOCATION);

  // An answer that is not a list plants no write40 (and no repair).
  const refused = await afterPromptStep(META, taskContext([moscowAnchor]), parent(), answer({ ...createMoscow30Step(INVOCATION) }, 'not_a_list'), 4);
  assert.deepEqual(planted(refused), []);

  // The planted step, run on the anchors the engine would have, writes the two files with the same list.
  const done = planted(first)[0];
  const ctx = taskContext([moscowAnchor, { ...(done as object), stepId: 8 }]);
  const written = await beforePromptStep(META, ctx, parent(), { ...next, stepId: 10 }, 6);
  assert.equal(lastStatus(written).status, 'completed');
  const runId = deriveImproveRunId(TASK_PK, '');
  const record = JSON.parse(storedText(files, jsonInfo(runId))) as ImproveRunRecord;
  assert.deepEqual(record.suggestions, acceptedList());
  assert.deepEqual(record.web, { requested: true, usedReportedByModel: true });
  assert.equal(record.modelCalls.moscow30.length, 1);
  assert.ok(record.modelCalls.moscow30[0].startsWith('provider: collab-llm model:model-s alias:reasoning_max'));
  assert.equal(record.modelCalls.moscow30[0].includes('user:'), false, 'the user id is not kept');
});

test('retry after a store failure preserves the run and classified planner history', async () => {
  const files = installImproveHost();
  const baseRevision = await readCurrentL4ReleaseId(PROJECT, MODULE);
  const first: ImproveContribution = {
    moduleName: MODULE, requirement: 'r', target: 'field.x', cause: 'definition.omits.x',
    source: { producer: 'plannerL1', layer: 'L1', code: 'test1', authorId: 'l1', evidenceRefs: ['evidence:x'] },
    baseRevision, seenAt: '2026-12-03T10:00:00.000Z', title: 'Gap X', motivation: 'fixture',
    proposedChange: 'Add X', priority: 'must', classification: 'moduleGap', verificationStatus: 'verified',
  };
  const { artifact } = await writeImproveContribution(PROJECT, MODULE, [
    first,
    { ...first, source: { ...first.source!, producer: 'plannerL2', layer: 'L2', code: 'test2', authorId: 'l2' } },
    { ...first, target: 'field.y', cause: 'definition.omits.y', title: 'Gap Y' },
  ]);
  const x=artifact.suggestions.find(item=>item.title==='Gap X')!;
  const y=artifact.suggestions.find(item=>item.title==='Gap Y')!;
  await writeImproveDecision(PROJECT,MODULE,{
    id:'dismiss-x', suggestionId:x.id, action:'dismissed', revisionRef:baseRevision, baseRevision,
    origin:'human', actorId:'tester', occurredAt:'2026-12-03T10:01:00.000Z',
  });
  await writeImproveDecision(PROJECT,MODULE,{
    id:'select-y', suggestionId:y.id, action:'selected', revisionRef:baseRevision, baseRevision,
    origin:'human', actorId:'tester', occurredAt:'2026-12-03T10:02:00.000Z',
  });
  const original = await readImproveStore(PROJECT,MODULE);
  const local = (globalThis as unknown as {mls:{stor:{localStor:{setContent: (file:{shortName:string},value:{content:string})=>Promise<void>}}}}).mls.stor.localStor;
  const set = local.setContent;
  let once = true;
  local.setContent = async (file,value) => {
    if (once && file.shortName==='improve') { once=false; throw new Error('simulate artifact failure'); }
    return set(file,value);
  };
  const context = taskContext([researchAnchor(), suggestAnchor(acceptedList())]);
  try {
    const failed = await beforePromptStep(META,context,parent(),write40Step(),6);
    assert.equal(lastStatus(failed).status,'failed');
  } finally {
    local.setContent = set;
  }
  const runId = deriveImproveRunId(TASK_PK, '');
  const receipt = storedText(files,jsonInfo(runId));
  assert.equal(files[`${PROJECT}_4_${FOLDER}/${runId}.request.txt`], undefined);
  const retry = await beforePromptStep(META,context,parent(),write40Step(),7);
  assert.equal(lastStatus(retry).status,'completed');
  assert.equal(storedText(files,jsonInfo(runId)), receipt);
  const merged = await readImproveStore(PROJECT,MODULE);
  assert.deepEqual(merged.history,original.history);
  const added = merged.suggestions.filter(item => !original.suggestions.some(previous => previous.id === item.id));
  assert.equal(added.length, acceptedList().length);
  assert.ok(added.every(item => item.priority && item.basis));
  assert.equal(merged.reports.filter(report => report.source.some(item => item.producer === 'moscow30')).length, 0);
  assert.equal(merged.suggestions.find(item => item.title === 'Gap X')?.status, 'dismissed');
  const existing = merged.reports.find(report=>report.target==='field.x');
  assert.equal(existing?.classification,'moduleGap');
  assert.equal(existing?.source.length,2);
  const again = await beforePromptStep(META,context,parent(),write40Step(),8);
  assert.equal(lastStatus(again).status,'completed');
  assert.deepEqual(await readImproveStore(PROJECT,MODULE),merged);
  const ownMusts = acceptedList().filter(item => item.priority === 'must').map(item => `- ${item.change}\n`).join('');
  assert.equal(storedText(files, requestInfo(runId)), `- Add X\n${ownMusts}`);
  assert.equal(JSON.parse((planted(retry)[0] as mls.msg.AIResultStep).result).musts, 3);
});

test('an existing v1 receipt and its historical request remain unchanged on replay', async () => {
  const files = installImproveHost();
  const context = taskContext([researchAnchor(), suggestAnchor(acceptedList())]);
  const runId = deriveImproveRunId(TASK_PK, '');
  const legacy: ImproveRunRecord = {
    schemaVersion: IMPROVE_RUN_SCHEMA_VERSION, moduleName: MODULE, runId, direction: DIRECTION, userLanguage: 'pt-BR',
    modelCalls: { research20: RESEARCH_CALLS, moscow30: SUGGEST_CALLS },
    web: { requested: true, usedReportedByModel: false }, suggestions: acceptedList(),
  };
  await writeJson(jsonInfo(runId), legacy);
  await writeSourceText(requestInfo(runId), buildMustRequest(legacy.suggestions));
  const before = [storedText(files, jsonInfo(runId)), storedText(files, requestInfo(runId))];
  const writes = storWrites.length;
  const result = await beforePromptStep(META, context, parent(), write40Step(), 6);
  assert.equal(lastStatus(result).status, 'completed');
  assert.equal(JSON.parse((planted(result)[0] as mls.msg.AIResultStep).result).musts, 0);
  assert.deepEqual([storedText(files, jsonInfo(runId)), storedText(files, requestInfo(runId))], before);
  assert.equal(storWrites.length, writes);
  assert.deepEqual((await readImproveStore(PROJECT, MODULE)).reports, []);
});

async function measuredMust(extra: Partial<ImproveContribution> = {}): Promise<ImproveContribution> {
  const baseRevision = await readCurrentL4ReleaseId(PROJECT, MODULE);
  return {
    moduleName: MODULE, requirement: 'r', target: extra.target ?? 'field.km', cause: extra.cause ?? 'definition.omits.km',
    source: { producer: 'plannerL1', layer: 'L1', code: extra.cause ?? 'km', authorId: 'l1', evidenceRefs: ['evidence:km'] },
    baseRevision, seenAt: '2026-12-13T19:00:00.000Z', title: extra.title ?? 'Keep km',
    motivation: 'fixture', proposedChange: extra.proposedChange ?? 'Keep the current km on the vehicle.',
    priority: 'must', classification: 'moduleGap', verificationStatus: 'verified',
    ...extra,
  };
}

void test('a verified must from another producer becomes the request even when the model list is empty', async () => {
  const files = installImproveHost();
  const plantedGap = await measuredMust();
  await writeImproveContribution(PROJECT, MODULE, [plantedGap]);
  const intents = await beforePromptStep(META, taskContext([researchAnchor(), suggestAnchor([])]), parent(), write40Step(), 6);
  const runId = deriveImproveRunId(TASK_PK, '');
  assert.equal(lastStatus(intents).status, 'completed');
  assert.equal(storedText(files, requestInfo(runId)), '- Keep the current km on the vehicle.\n');
  assert.equal(JSON.parse((planted(intents)[0] as mls.msg.AIResultStep).result).musts, 1);
  assert.match(String(lastStatus(intents).traceMsg), /1 must/u);
});

void test('a round of four items becomes four suggestions with priority and basis and no new report', () => {
  const list = acceptedList();
  assert.equal(list.length, 4);
  const record: ImproveRunRecord = {
    schemaVersion: IMPROVE_RUN_SCHEMA_VERSION, moduleName: MODULE, runId: 'r1', direction: DIRECTION, userLanguage: 'pt-BR',
    modelCalls: { research20: [], moscow30: [] },
    web: { requested: false, usedReportedByModel: null }, suggestions: list,
  };
  const input = { baseRevision: 'B0', receiptRef: 'l4/improve/r1.json', seenAt: '2026-12-18T12:00:00.000Z' };
  const first = improveRunObservations(record, input);
  assert.equal(first.length, 4);
  assert.ok(first.every(item => item.ideaKey && item.priority && item.basis && item.proposedChange && item.source?.evidenceRefs.includes(input.receiptRef)));
  assert.deepEqual(first.map(item => item.ideaKey), list.map(item => item.key));
  assert.ok(first.every(item => !item.requirement && !item.target && !item.cause));
  const stored = mergeImproveContributions(undefined, first).artifact;
  assert.equal(stored.reports.length, 0);
  assert.equal(stored.suggestions.length, 4);
  assert.deepEqual(stored.suggestions.map(item => item.priority), list.map(item => item.priority));
  assert.deepEqual(stored.suggestions.map(item => item.basis), list.map(item => item.basis));
  const second = mergeImproveContributions(stored, improveRunObservations(
    { ...record, runId: 'r2' },
    { ...input, receiptRef: 'l4/improve/r2.json', seenAt: '2026-12-18T13:00:00.000Z' },
  )).artifact;
  assert.equal(second.suggestions.length, 4);
  assert.equal(second.reports.length, 0);
});

void test('a model must, which has no report, reaches the request', async () => {
  const files = installImproveHost();
  const list = acceptedList().filter(item => item.priority === 'must');
  assert.ok(list.length > 0);
  const intents = await beforePromptStep(META, taskContext([researchAnchor(), suggestAnchor(list)]), parent(), write40Step(), 6);
  const runId = deriveImproveRunId(TASK_PK, '');
  assert.equal(storedText(files, requestInfo(runId)), list.map(item => `- ${item.change}\n`).join(''));
  assert.equal(JSON.parse((planted(intents)[0] as mls.msg.AIResultStep).result).musts, list.length);
});

void test('dismissed, implemented, other revision and unmeasured reports stay out of the request', async () => {
  const files = installImproveHost();
  const baseRevision = await readCurrentL4ReleaseId(PROJECT, MODULE);
  const dismissed = await measuredMust({ target: 'field.a', cause: 'definition.omits.a', title: 'A', proposedChange: 'Change A' });
  const implemented = await measuredMust({ target: 'field.b', cause: 'definition.omits.b', title: 'B', proposedChange: 'Change B' });
  const otherRev = await measuredMust({
    target: 'field.c', cause: 'definition.omits.c', title: 'C', proposedChange: 'Change C', baseRevision: 'other-rev',
  });
  const unmeasured: ImproveContribution = {
    moduleName: MODULE, requirement: 'r', target: 'field.d', cause: 'definition.omits.d',
    source: { producer: 'plannerL1', layer: 'L1', code: 'd', authorId: 'l1', evidenceRefs: ['e'] },
    baseRevision, seenAt: '2026-12-13T19:00:00.000Z', title: 'D', motivation: 'fixture',
    proposedChange: 'Change D', priority: 'must', classification: 'unclassified', verificationStatus: 'notMeasured',
  };
  const { artifact } = await writeImproveContribution(PROJECT, MODULE, [dismissed, implemented, otherRev, unmeasured]);
  const a = artifact.suggestions.find(item => item.title === 'A')!;
  const b = artifact.suggestions.find(item => item.title === 'B')!;
  await writeImproveDecision(PROJECT, MODULE, {
    id: 'dismiss-a', suggestionId: a.id, action: 'dismissed', revisionRef: baseRevision, baseRevision,
    origin: 'human', actorId: 'tester', occurredAt: '2026-12-13T19:01:00.000Z',
  });
  await writeImproveDecision(PROJECT, MODULE, {
    id: 'impl-b', suggestionId: b.id, action: 'implemented', revisionRef: baseRevision, baseRevision,
    origin: 'human', actorId: 'tester', occurredAt: '2026-12-13T19:02:00.000Z', implementationReceipt: 'rel-1',
  });
  const intents = await beforePromptStep(META, taskContext([researchAnchor(), suggestAnchor([])]), parent(), write40Step(), 6);
  const runId = deriveImproveRunId(TASK_PK, '');
  assert.equal(storedText(files, requestInfo(runId)), '');
  const anchor = JSON.parse((planted(intents)[0] as mls.msg.AIResultStep).result);
  assert.equal(anchor.musts, 0);
  assert.equal(anchor.staleBase.count, 1);
  assert.deepEqual(anchor.staleBase.bases, ['other-rev']);
  assert.match(String(lastStatus(intents).traceMsg), new RegExp(
    `1 eligible suggestion left out: recorded on other-rev, current is ${baseRevision}\\.`,
    'u',
  ));
});

void test('two eligible suggestions become two lines in file order; a line break becomes a space', async () => {
  const files = installImproveHost();
  await writeImproveContribution(PROJECT, MODULE, [
    await measuredMust({ target: 'field.one', cause: 'definition.omits.one', title: 'One', proposedChange: 'First.\nStill first.' }),
    await measuredMust({ target: 'field.two', cause: 'definition.omits.two', title: 'Two', proposedChange: 'Second.' }),
  ]);
  const intents = await beforePromptStep(META, taskContext([researchAnchor(), suggestAnchor([])]), parent(), write40Step(), 6);
  const runId = deriveImproveRunId(TASK_PK, '');
  assert.equal(storedText(files, requestInfo(runId)), '- First. Still first.\n- Second.\n');
  assert.equal(JSON.parse((planted(intents)[0] as mls.msg.AIResultStep).result).musts, 2);
});

void test('an eligible suggestion with an empty proposed change fails the step', async () => {
  installImproveHost();
  await writeImproveContribution(PROJECT, MODULE, [
    await measuredMust({ proposedChange: '  \n  ' }),
  ]);
  const intents = await beforePromptStep(META, taskContext([researchAnchor(), suggestAnchor([])]), parent(), write40Step(), 6);
  assert.equal(lastStatus(intents).status, 'failed');
  assert.match(String(lastStatus(intents).traceMsg), /empty proposed change/u);
});

void test('a replay of the same task keeps a non-empty request', async () => {
  const files = installImproveHost();
  await writeImproveContribution(PROJECT, MODULE, [await measuredMust({ proposedChange: 'Keep this line.' })]);
  const ctx = taskContext([researchAnchor(), suggestAnchor([])]);
  const first = await beforePromptStep(META, ctx, parent(), write40Step(), 6);
  const runId = deriveImproveRunId(TASK_PK, '');
  assert.equal(storedText(files, requestInfo(runId)), '- Keep this line.\n');
  await writeImproveContribution(PROJECT, MODULE, [
    await measuredMust({ target: 'field.other', cause: 'definition.omits.other', title: 'Other', proposedChange: 'Would overwrite.' }),
  ]);
  const second = await beforePromptStep(META, ctx, parent(), write40Step(), 7);
  assert.equal(lastStatus(second).status, 'completed');
  assert.equal(storedText(files, requestInfo(runId)), '- Keep this line.\n');
  assert.equal(JSON.parse((planted(first)[0] as mls.msg.AIResultStep).result).musts, 1);
  assert.equal(JSON.parse((planted(second)[0] as mls.msg.AIResultStep).result).musts, 1);
});

void test('ideas mode deletes no notebook', async () => {
  const files = installImproveHost();
  for (const layer of [1, 2] as const) {
    await replaceImproveNotes(PROJECT, MODULE, layer, {
      producer: 'planner',
      units: [{ where: 'unit', notes: [{ subject: 'a', l4Names: [], l4Says: '', decided: 'd', ifWrong: '', l4ShouldSay: '', importance: 'must' }] }],
    });
  }
  const intents = await beforePromptStep(META, taskContext([researchAnchor(), suggestAnchor(acceptedList())]), parent(), write40Step(), 6);
  assert.equal(lastStatus(intents).status, 'completed');
  assert.ok(`${PROJECT}_1_${MODULE}/improve.defs.ts` in files);
  assert.ok(`${PROJECT}_2_${MODULE}/improve.defs.ts` in files);
  assert.equal(storWrites.some(line => line.startsWith('delete ')), false);
});

/** The host module with the four plan files: what a run with no Must closes. */
function installPlannedHost(): ReturnType<typeof installImproveHost> {
  const files = installImproveHost();
  for (const name of ['frontend_web', 'backend', 'tobe_frontend_web', 'tobe_backend']) {
    const info = { project: PROJECT, level: 4, folder: MODULE, shortName: name, extension: '.json' };
    const file = {
      ...info, status: 'changed', versionRef: '1', content: '{}',
      getValueInfo: async () => ({ content: file.content }), getContent: async () => file.content,
    };
    files[`${PROJECT}_4_${MODULE}/${name}.json`] = file;
  }
  return files;
}

const inFolder = (files: Record<string, unknown>, folder: string): string[] =>
  Object.keys(files).filter(key => key.startsWith(`${PROJECT}_4_${MODULE}/${folder}`)).sort();
const noMust = () => acceptedList().filter(item => item.priority !== 'must');
const runWrite40 = (list: readonly unknown[]) =>
  beforePromptStep(META, taskContext([researchAnchor(), suggestAnchor(list)]), parent(), write40Step(), 6);

void test('no Must in a planned module: pipeline/ goes, releases/ is not created, and repeating with the anchor writes nothing', async () => {
  const files = installPlannedHost();
  const first = await runWrite40(noMust());
  assert.equal(lastStatus(first).status, 'completed');
  assert.match(String(lastStatus(first).traceMsg), /pipeline\/improve\/ removed/u);
  assert.deepEqual(inFolder(files, 'pipeline/'), []);
  assert.deepEqual(inFolder(files, 'releases/'), []);
  const artifact = await readImproveStore(PROJECT, MODULE);
  assert.ok(artifact.suggestions.length > 0);
  assert.equal(artifact.suggestions.some(item => item.priority === 'must'), false);

  storWrites.length = 0;
  const again = await beforePromptStep(META, taskContext([
    researchAnchor(), suggestAnchor(noMust()), planted(first)[0],
  ]), parent(), write40Step(), 7);
  assert.equal(lastStatus(again).status, 'completed');
  assert.match(String(lastStatus(again).traceMsg), /nothing was written/u);
  assert.equal(planted(again).length, 0);
  assert.deepEqual(storWrites, []);
});

void test('practices mode with the plan and no must removes pipeline/ and keeps the suggestion', async () => {
  const files = installPlannedHost();
  const intents = await beforePromptStep(META, taskContext([practicesAnchor([practiceAnswer(true)])]), parent(), practicesStep(), 6);
  assert.equal(lastStatus(intents).status, 'completed');
  assert.match(String(lastStatus(intents).traceMsg), /pipeline\/improve\/ removed/u);
  assert.deepEqual(inFolder(files, 'pipeline/'), []);
  assert.deepEqual(inFolder(files, 'releases/'), []);
  const artifact = await readImproveStore(PROJECT, MODULE);
  assert.equal(artifact.suggestions.length, 1);
  assert.equal(artifact.suggestions[0].id, improveIdeaSuggestionId(MODULE, 'storedBalance'));
});

void test('notes mode with the plan and no must removes pipeline/ and writes no releases file', async () => {
  const files = installPlannedHost();
  const plan = (shortName: string, body: Record<string, unknown>): void => {
    const key = `${PROJECT}_4_${MODULE}/${shortName}.json`;
    const file = files[key];
    file.content = JSON.stringify(body);
  };
  plan('frontend_web', {
    schemaVersion: '2026-12-23-frontend-v2', moduleName: MODULE, frontend: 'web', pages: [], withoutScreen: [],
  });
  plan('backend', { schemaVersion: '2026-12-23-backend-v2', moduleName: MODULE, operations: [], tables: [] });
  const tobe = { schemaVersion: '2026-12-23-tobe-v1', moduleName: MODULE, tasks: [], notes: [] };
  plan('tobe_frontend_web', tobe);
  plan('tobe_backend', tobe);
  const inputs = await readImproveAnalysisInputs(PROJECT, MODULE, '');
  const prompt = JSON.stringify({ moduleName: MODULE, mode: 'notes' });
  const step = { ...createWrite40Step(prompt, 'notes25-done'), stepId: 9 };
  const intents = await beforePromptStep(META, taskContext([
    anchor('context10-done', { moduleName: MODULE, noteIds: [], analysisInputs: inputs }),
    anchor('notes25-done', {
      subjects: [], reviewed: [], dropped: [], fallback: [], ignoredIds: [], calls: [], userLanguage: 'en',
    }),
  ]), parent(), step, 6);
  assert.equal(lastStatus(intents).status, 'completed');
  assert.match(String(lastStatus(intents).traceMsg), /pipeline\/improve\/ removed/u);
  assert.deepEqual(inFolder(files, 'pipeline/'), []);
  assert.deepEqual(inFolder(files, 'releases/'), []);
  assert.deepEqual((await readImproveStore(PROJECT, MODULE)).suggestions, []);
});

void test('with a Must, pipeline/improve/ stays whole for the New Release', async () => {
  const files = installPlannedHost();
  const runId = deriveImproveRunId(TASK_PK, '');
  await runWrite40(acceptedList());
  assert.deepEqual(inFolder(files, 'pipeline/'), [`${PROJECT}_4_${FOLDER}/${runId}.json`, `${PROJECT}_4_${FOLDER}/${runId}.request.txt`].sort());
  assert.notEqual(storedText(files, requestInfo(runId)), '');
  assert.deepEqual(inFolder(files, 'releases/'), []);
});

void test('with an open change nothing is cleaned', async () => {
  const files = installPlannedHost();
  await prepareL4Change(PROJECT, MODULE);
  const intents = await runWrite40(noMust());
  assert.equal(lastStatus(intents).status, 'completed');
  assert.match(String(lastStatus(intents).traceMsg), /a change is open/u);
  assert.equal(inFolder(files, 'pipeline/improve/').length, 2);
  assert.deepEqual(inFolder(files, 'releases/'), []);
});

void test('with a confirmed version still not closed nothing is cleaned', async () => {
  const files = installPlannedHost();
  await writeJson({ project: PROJECT, level: 4, folder: `${MODULE}/pipeline/changes/c1`, shortName: 'confirmation', extension: '.json' },
    { changeId: 'c1', revisionId: 'r1', confirmedAt: '2026-12-24T00:00:00.000Z', confirmedBy: 'someone' });
  const intents = await runWrite40(noMust());
  assert.match(String(lastStatus(intents).traceMsg), /is not closed yet/u);
  assert.equal(inFolder(files, 'pipeline/improve/').length, 2);
  assert.deepEqual(inFolder(files, 'releases/'), []);
});

void test('an old releases/improve-1.json stays byte for byte when pipeline/ leaves', async () => {
  const files = installPlannedHost();
  const key = `${PROJECT}_4_${MODULE}/releases/improve-1.json`;
  const bytes = '{"runId":"old","kept":true}\n';
  const info = { project: PROJECT, level: 4, folder: `${MODULE}/releases`, shortName: 'improve-1', extension: '.json' };
  const file = {
    ...info, status: 'changed', versionRef: '1', content: bytes,
    getValueInfo: async () => ({ content: file.content }), getContent: async () => file.content,
  };
  files[key] = file;
  const intents = await runWrite40(noMust());
  assert.equal(lastStatus(intents).status, 'completed');
  assert.equal(files[key].content, bytes);
  assert.deepEqual(inFolder(files, 'pipeline/'), []);
  assert.deepEqual(inFolder(files, 'releases/'), [key]);
});

const PRACTICES = JSON.stringify({ moduleName: MODULE, mode: 'practices' });
const PRACTICE_CALLS = ['provider: collab-llm model:model-p alias:reasoning_max inputTokens:20 outputTokens:8 cost:$0.0020 llmTime: 1s'];

function practiceAnswer(fits: boolean): Record<string, unknown> {
  return {
    practice: 'storedBalance', fits, evidence: fits ? 'sum of every entry' : '',
    reason: fits ? 'the total is rebuilt on each read' : 'the sum is one closed order',
    title: fits ? 'A kept total' : '', today: fits ? 'The total is added on each read.' : '',
    matters: fits ? 'It matters when the history grows.' : '', effect: fits ? 'What people see stays.' : '',
    change: fits ? 'State one stored total per owner.' : '',
  };
}

function practicesAnchor(answers: readonly unknown[]): unknown {
  return anchor('practices27-done', {
    moduleName: MODULE, userLanguage: 'pt-BR', producer: 'practices27', answers, calls: PRACTICE_CALLS,
  });
}

function practicesStep(): mls.msg.AIAgentStep {
  return { ...createWrite40Step(PRACTICES, 'practices27-done'), stepId: 9 };
}

const runPractices = (answers: readonly unknown[]) =>
  beforePromptStep(META, taskContext([practicesAnchor(answers)]), parent(), practicesStep(), 6);

void test('a practice that fits becomes one could suggestion, selectable and outside the automatic request', async () => {
  const files = installImproveHost();
  const intents = await runPractices([practiceAnswer(true)]);
  assert.equal(lastStatus(intents).status, 'completed');
  const runId = deriveImproveRunId(TASK_PK, '');
  const record = JSON.parse(storedText(files, jsonInfo(runId))) as ImproveRunRecord;
  assert.equal(record.direction, '');
  assert.deepEqual(record.suggestions, []);
  assert.deepEqual(record.modelCalls, { research20: [], moscow30: [] });
  assert.deepEqual(record.web, { requested: false, usedReportedByModel: null });
  assert.equal(record.practices?.producer, 'practices27');
  assert.deepEqual(record.practices?.calls, PRACTICE_CALLS);
  assert.equal(record.practices?.answers[0].reason, 'the total is rebuilt on each read');
  assert.equal(storedText(files, requestInfo(runId)), '');
  const artifact = await readImproveStore(PROJECT, MODULE);
  assert.equal(artifact.suggestions.length, 1);
  const suggestion = artifact.suggestions[0];
  assert.equal(suggestion.id, improveIdeaSuggestionId(MODULE, 'storedBalance'));
  assert.equal(suggestion.priority, 'could');
  assert.equal(suggestion.basis, 'idea');
  assert.deepEqual(suggestion.reportIds, []);
  assert.equal(suggestion.proposedChange, 'State one stored total per owner.');
  assert.equal(suggestion.motivation, 'The total is added on each read. It matters when the history grows. What people see stays.');
  assert.equal(l4SelectionBlock(artifact, suggestion), undefined);
  assert.deepEqual(improveAutomaticEligibleIds(artifact), []);
});

void test('a practice that does not fit leaves the list as it is and keeps the reason on the receipt', async () => {
  const files = installImproveHost();
  const intents = await runPractices([practiceAnswer(false)]);
  assert.equal(lastStatus(intents).status, 'completed');
  const runId = deriveImproveRunId(TASK_PK, '');
  const record = JSON.parse(storedText(files, jsonInfo(runId))) as ImproveRunRecord;
  assert.equal(record.practices?.answers.length, 1);
  assert.equal(record.practices?.answers[0].fits, false);
  assert.equal(record.practices?.answers[0].reason, 'the sum is one closed order');
  assert.equal(record.practices?.answers[0].evidence, '');
  const artifact = await readImproveStore(PROJECT, MODULE);
  assert.deepEqual(artifact.suggestions, []);
  assert.equal(storedText(files, requestInfo(runId)), '');
  assert.match(String(lastStatus(intents).traceMsg), /0 suggestions, 0 must/u);
});

void test('a dismissed practice does not come back, and repeating the step writes the same result', async () => {
  const files = installImproveHost();
  const baseRevision = await readCurrentL4ReleaseId(PROJECT, MODULE);
  const id = improveIdeaSuggestionId(MODULE, 'storedBalance');
  await writeImproveContribution(PROJECT, MODULE, [{
    moduleName: MODULE, baseRevision, seenAt: '2026-12-03T09:00:00.000Z', ideaKey: 'storedBalance',
    title: 'Old total', motivation: 'old', priority: 'could', basis: 'idea', proposedChange: 'Old change.',
    source: { producer: 'practices27', layer: 'L4', code: 'storedBalance', authorId: 'agentImproveSolution', evidenceRefs: [], proposedChange: 'Old change.' },
  }]);
  await writeImproveDecision(PROJECT, MODULE, {
    id: 'dismiss-balance', suggestionId: id, action: 'dismissed', revisionRef: baseRevision, baseRevision,
    origin: 'human', actorId: 'tester', occurredAt: '2026-12-03T09:01:00.000Z',
  });
  const first = await runPractices([practiceAnswer(true)]);
  assert.equal(lastStatus(first).status, 'completed');
  const after = await readImproveStore(PROJECT, MODULE);
  assert.equal(after.suggestions.length, 1);
  assert.equal(after.suggestions[0].status, 'dismissed');
  assert.equal(after.suggestions[0].id, id);
  assert.deepEqual(improveAutomaticEligibleIds(after), []);
  const runId = deriveImproveRunId(TASK_PK, '');
  const receipt = storedText(files, jsonInfo(runId));
  const again = await runPractices([practiceAnswer(true)]);
  assert.equal(lastStatus(again).status, 'completed');
  assert.equal(storedText(files, jsonInfo(runId)), receipt);
  const repeated = await readImproveStore(PROJECT, MODULE);
  assert.equal(repeated.suggestions[0].status, 'dismissed');
  assert.equal(repeated.suggestions.length, 1);
});

void test('a receipt with fewer practices than the folder still records', async () => {
  const files = installImproveHost();
  const extra = {
    project: 102035, level: 2, folder: 'agentImproveSolution/practices', shortName: 'alphaWay', extension: '.md',
    status: 'changed', versionRef: '1', content: '# alphaWay\n',
  } as Stored;
  extra.getValueInfo = async () => ({ content: extra.content });
  extra.getContent = async () => extra.content;
  files['102035_2_agentImproveSolution/practices/alphaWay.md'] = extra;
  const intents = await runPractices([practiceAnswer(true)]);
  assert.equal(lastStatus(intents).status, 'completed');
  const artifact = await readImproveStore(PROJECT, MODULE);
  assert.equal(artifact.suggestions.length, 1);
  assert.equal(artifact.suggestions[0].id, improveIdeaSuggestionId(MODULE, 'storedBalance'));
});

void test('a practice answer that does not read fails before anything is written', async () => {
  const files = installImproveHost();
  const before = Object.keys(files).sort();
  const intents = await runPractices([{ ...practiceAnswer(true), title: '  ' }]);
  assert.equal(lastStatus(intents).status, 'failed');
  assert.match(String(lastStatus(intents).traceMsg), /title, today, matters or change/u);
  assert.deepEqual(Object.keys(files).sort(), before);
});

void test('a module of the previous way keeps its pipeline/improve/', async () => {
  const files = installImproveHost();
  await runWrite40(noMust());
  assert.equal(inFolder(files, 'pipeline/improve/').length, 2);
  assert.deepEqual(inFolder(files, 'releases/'), []);
});
