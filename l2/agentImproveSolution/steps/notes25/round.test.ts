/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/notes25/round.test.ts" enhancement="_blank" />

// The whole `notes` round: context10, notes25 and write40 on the in-memory host. No model: the answers are by hand.

import assert from 'node:assert/strict';
import test from 'node:test';
import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { afterPromptStep, beforePromptStep } from '/_102035_/l2/agentImproveSolution/agentImproveSolution.js';
import { MODULE, PROJECT, installImproveHost, keyOf, storWrites, storedText } from '/_102035_/l2/agentImproveSolution/fixtures/nodejsImproveHost.js';
import { createContext10Step } from '/_102035_/l2/agentImproveSolution/steps/entry10/entry10.js';
import type { ImproveNoteSubject, ImproveReviewedSuggestion } from '/_102035_/l2/agentImproveSolution/steps/notes25/gate.js';
import { deriveImproveRunId, type ImproveRunRecord } from '/_102035_/l2/agentImproveSolution/steps/write40/record.js';
import { improveRunFiles } from '/_102035_/l2/agentImproveSolution/steps/write40/write40.js';
import { writeJson, writeSourceText } from '/_102035_/l2/solution/fs.js';
import { readCurrentL4ReleaseId } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { improveIdeaSuggestionId } from '/_102035_/l2/solution/improve/model.js';
import { improveNotesInfo, replaceImproveNotes, type ImproveNoteDraft } from '/_102035_/l2/solution/improve/notes.js';
import { improveArtifactInfo, readImproveStore, writeImproveContribution, writeImproveDecision, writeImproveReviews } from '/_102035_/l2/solution/improve/store.js';
import type { ImproveContribution, ImproveHistoryAction, ImproveSuggestion } from '/_102035_/l2/solution/improve/types.js';
import { TOBE_PLAN_SCHEMA_VERSION, type PlanNote, type PlanTask } from '/_102035_/l2/solution/plan/types.js';

const META = { agentName: 'agentImproveSolution' } as IAgentMeta;
const INVOCATION = JSON.stringify({ moduleName: MODULE, mode: 'notes' });
const TASK_PK = 'task/#2026-12-03T10:20:30.456Z';
const ORDER_AT = '20261203102030.001';
const TRACE = ['provider: collab-llm model:model-n alias:reasoning_max inputTokens:1 outputTokens:1 cost:$0.0100 llmTime: 1s'];

/** A task as the engine keeps it: every planted step stays, so the anchors can be read by the next one. */
class Run {
  private readonly planted: mls.msg.AIPayload[] = [];
  private stepId = 1;
  status: mls.msg.AgentIntentUpdateStatus | undefined;

  get context(): mls.msg.ExecutionContext {
    return {
      message: { threadId: 'thread', orderAt: ORDER_AT, content: '' },
      task: { PK: TASK_PK, iaCompressed: { nextSteps: this.planted } },
      isTest: true,
    } as unknown as mls.msg.ExecutionContext;
  }

  plan(planId: string): mls.msg.AIAgentStep {
    const found = this.planted.find(step => step.type === 'agent' && step.planning?.planId === planId);
    assert.ok(found, `${planId} was not planted`);
    return found as mls.msg.AIAgentStep;
  }

  plans(): string[] {
    return this.planted.map(step => (step as mls.msg.AIAgentStep).planning?.planId ?? '');
  }

  result(planId: string): Record<string, unknown> {
    const found = this.planted.find(step => step.type === 'result' && step.planning?.planId === planId);
    assert.ok(found, `${planId} was not planted`);
    return JSON.parse((found as mls.msg.AIResultStep).result) as Record<string, unknown>;
  }

  private keep(intents: mls.msg.AgentIntent[]): mls.msg.AgentIntent[] {
    for (const intent of intents) {
      if (intent.type === 'add-step') this.planted.push({ ...intent.step, stepId: ++this.stepId });
      if (intent.type === 'update-status') this.status = intent;
    }
    return intents;
  }

  async context10(prompt = INVOCATION): Promise<void> {
    this.keep(await beforePromptStep(META, this.context, parent(), { ...createContext10Step(prompt), stepId: 1 }, 1));
  }

  async before(planId: string): Promise<mls.msg.AgentIntentPromptReady | undefined> {
    const intents = this.keep(await beforePromptStep(META, this.context, parent(), this.plan(planId), 1));
    return intents.find(item => item.type === 'prompt_ready') as mls.msg.AgentIntentPromptReady | undefined;
  }

  async after(planId: string, answer: unknown): Promise<void> {
    const step = {
      ...this.plan(planId),
      interaction: { input: [], cost: 0, trace: TRACE, payload: [{ type: 'flexible', result: answer } as unknown as mls.msg.AIPayload] },
    };
    this.keep(await afterPromptStep(META, this.context, parent(), step, 1));
  }
}

function parent(): mls.msg.AIAgentStep {
  return {
    type: 'agent', stepId: 1, interaction: null, nextSteps: [], status: 'in_progress',
    agentName: 'agentImproveSolution', stepTitle: 'Improve', prompt: '', rags: [],
    planning: { planId: 'root', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  };
}

function draft(subject: string, over: Partial<ImproveNoteDraft> = {}): ImproveNoteDraft {
  return {
    subject, l4Names: [], l4Says: 'nothing', decided: `decided ${subject}`, ifWrong: `loses ${subject}`,
    l4ShouldSay: `say ${subject}`, importance: 'should', ...over,
  };
}

async function notebooks(first: ImproveNoteDraft[], second: ImproveNoteDraft[] = []): Promise<void> {
  await replaceImproveNotes(PROJECT, MODULE, 1, { producer: 'planner', units: [{ where: 'route.a', notes: first }] });
  if (second.length) await replaceImproveNotes(PROJECT, MODULE, 2, { producer: 'planner', units: [{ where: 'page.b', notes: second }] });
}

function subject(noteIds: string[], key: string, over: Partial<ImproveNoteSubject> = {}): ImproveNoteSubject {
  return {
    noteIds, l4Quote: '', requestQuote: '', reason: 'r', outcome: 'suggestion', key,
    title: `title ${key}`, motivation: `gain ${key}`, change: `change ${key}`, priority: 'should', ...over,
  };
}

const ideaId = (key: string): string => improveIdeaSuggestionId(MODULE, key);
const files = (): ReturnType<typeof improveRunFiles> => improveRunFiles(PROJECT, MODULE, deriveImproveRunId(TASK_PK, ORDER_AT));

function idea(key: string, over: Partial<ImproveContribution> = {}): ImproveContribution {
  return {
    moduleName: MODULE, ideaKey: key, baseRevision: 'old-rev', seenAt: '2026-12-01T00:00:00.000Z',
    title: `old ${key}`, motivation: `old gain ${key}`, priority: 'must', basis: 'request', proposedChange: `old change ${key}`, ...over,
  };
}

/** A measured report, dated in ISO as a layer writes it. */
function measured(target: string): ImproveContribution {
  return {
    moduleName: MODULE, requirement: 'r', target, cause: `definition.omits.${target}`,
    source: { producer: 'plannerL1', layer: 'L1', code: target, authorId: 'l1', evidenceRefs: ['evidence:x'] },
    baseRevision: 'old-rev', seenAt: '2026-12-30T00:00:00.000Z', title: `gap ${target}`, motivation: `gap gain ${target}`,
    priority: 'must', proposedChange: `gap change ${target}`, classification: 'moduleGap', verificationStatus: 'verified',
  };
}

async function decide(suggestionId: string, action: ImproveHistoryAction): Promise<void> {
  const written = await writeImproveDecision(PROJECT, MODULE, {
    id: `${action}-${suggestionId}`, suggestionId, action, revisionRef: 'old-rev', origin: 'human', actorId: 'tester',
    occurredAt: '2026-12-02T00:00:00.000Z', implementationReceipt: 'rel-1',
  });
  assert.equal(written.applied, true, written.reason);
}

async function stored(): Promise<Map<string, ImproveSuggestion>> {
  return new Map((await readImproveStore(PROJECT, MODULE)).suggestions.map(item => [item.id, item]));
}

/** The reports exactly as the file holds them. */
function reportsText(host: ReturnType<typeof installImproveHost>): string {
  const text = storedText(host, improveArtifactInfo(PROJECT, MODULE));
  const [from, to] = [text.indexOf('"reports": ['), text.indexOf('"suggestions": [')];
  assert.ok(from >= 0 && to > from);
  return text.slice(from, to);
}

void test('notes mode plants notes25 only, with no direction; with nothing to read it calls no model', async () => {
  const host = installImproveHost();
  const run = new Run();
  await run.context10();
  assert.deepEqual(run.plans(), ['context10-done', 'notes25']);
  assert.equal(run.result('context10-done').direction, '');
  assert.deepEqual(run.result('context10-done').noteIds, []);
  assert.equal('direction' in (run.result('context10-done').sectionChars as object), false);

  assert.equal(await run.before('notes25'), undefined);
  assert.equal(run.status?.status, 'completed');
  assert.deepEqual(run.plans(), ['context10-done', 'notes25', 'notes25-done', 'write40']);
  assert.deepEqual(run.plan('write40').planning?.dependsOn, ['notes25-done']);

  await run.before('write40');
  assert.equal(run.status?.status, 'completed');
  const record = JSON.parse(storedText(host, files().json)) as ImproveRunRecord;
  assert.deepEqual(record.suggestions, []);
  assert.deepEqual(record.modelCalls, { research20: [], moscow30: [] });
  assert.deepEqual(record.notes, { notes: [], subjects: [], reviewed: [], fallback: [], dropped: [], ignoredIds: [], calls: [] });
  assert.equal(storedText(host, files().request), '');
  assert.equal(storWrites.some(line => line.endsWith('improve.defs.ts')), false);
  assert.doesNotMatch(String(run.status?.traceMsg), /otebook/u);
});

void test('without a mode the run goes to research20 as before', async () => {
  installImproveHost();
  await notebooks([draft('a')]);
  const run = new Run();
  await run.context10(JSON.stringify({ moduleName: MODULE }));
  assert.deepEqual(run.plans(), ['context10-done', 'research20']);
  assert.equal('noteIds' in run.result('context10-done'), false);
});

void test('a whole round: who was touched stays, reviews move or close, the subject wins, and a repeat changes nothing', async () => {
  const host = installImproveHost();
  await writeImproveContribution(PROJECT, MODULE, [
    idea('stale'), idea('holds'), idea('lower'), idea('replaced'),
    idea('dismissed'), idea('chosen'), idea('served'),
    measured('kept'), measured('closed'),
  ]);
  await decide(ideaId('dismissed'), 'dismissed');
  await decide(ideaId('chosen'), 'selected');
  await decide(ideaId('served'), 'implemented');
  const before = await stored();
  const reportsBefore = reportsText(host);
  const reportId = (target: string): string => [...before.keys()].find(id => id.includes(`.${target}`) && id.startsWith('sug:occ'))!;
  await notebooks([draft('a'), draft('b'), draft('c'), draft('d')], [draft('e')]);
  const current = await readCurrentL4ReleaseId(PROJECT, MODULE);

  const run = new Run();
  await run.context10();
  assert.deepEqual(run.result('context10-done').noteIds, ['L1:n1', 'L1:n2', 'L1:n3', 'L1:n4', 'L2:n1']);
  const ready = await run.before('notes25');
  assert.ok(ready);
  assert.ok(ready.humanPrompt.includes('"noteId":"L2:n1"'));
  assert.equal(ready.humanPrompt.includes('make the module complete'), false);
  assert.equal('direction' in (JSON.parse(ready.humanPrompt.split('## Context\n')[1]) as object), false);
  const reviewSection = ready.humanPrompt.split('## Open suggestions to review\n')[1].split('\n\n')[0].split('\n');
  assert.deepEqual([...reviewSection].sort(), [
    ...['stale', 'holds', 'lower', 'replaced'].map(ideaId), reportId('kept'), reportId('closed'),
  ].sort(), 'only the open ones nobody touched');

  const review = (id: string, over: Partial<ImproveReviewedSuggestion> = {}): ImproveReviewedSuggestion => (
    { id, reason: 'no longer holds', stands: true, priority: 'must', ...over });
  await run.after('notes25', {
    subjects: [
      subject(['L1:n1'], 'newOne', { priority: 'must', requestQuote: 'asked' }),
      subject(['L1:n2'], 'replaced'),
      subject(['L1:n3'], 'dismissed'),
      subject(['L1:n4'], 'chosen'),
      subject(['L2:n1'], 'served'),
      subject([], 'invented'),
    ],
    reviewed: [
      review(ideaId('stale'), { stands: false }),
      review(ideaId('holds')),
      review(ideaId('lower'), { priority: 'could' }),
      review(ideaId('replaced'), { stands: false }),
      review(reportId('kept')),
      review(reportId('closed'), { stands: false }),
    ],
  });
  assert.equal(run.status?.status, 'completed');
  await run.before('write40');
  assert.equal(run.status?.status, 'completed');
  assert.match(String(run.status?.traceMsg), / 3 suggestions of this run already decided by someone, not written: dismissed, chosen, served\./u);

  const after = await stored();
  const get = (id: string): ImproveSuggestion => after.get(id)!;
  for (const key of ['dismissed', 'chosen', 'served']) assert.deepEqual(get(ideaId(key)), before.get(ideaId(key)), key);
  assert.equal(after.has(ideaId('invented')), false);
  assert.deepEqual([get(ideaId('newOne')).priority, get(ideaId('newOne')).basis, get(ideaId('newOne')).baseRevision], ['must', 'request', current]);
  assert.deepEqual(get(ideaId('stale')), { ...before.get(ideaId('stale')), priority: 'wont', motivation: 'no longer holds', baseRevision: current });
  assert.deepEqual([get(ideaId('holds')).priority, get(ideaId('holds')).baseRevision, get(ideaId('holds')).motivation], ['must', current, 'old gain holds']);
  assert.equal(get(ideaId('lower')).priority, 'could');
  assert.deepEqual([get(ideaId('replaced')).priority, get(ideaId('replaced')).title], ['should', 'title replaced'], 'the subject wins');
  // The review of a report-backed suggestion changes the suggestion alone.
  assert.deepEqual(get(reportId('kept')), { ...before.get(reportId('kept')), baseRevision: current });
  assert.deepEqual(get(reportId('closed')), { ...before.get(reportId('closed')), priority: 'wont', motivation: 'no longer holds', baseRevision: current });
  assert.equal(reportsText(host), reportsBefore);
  // The Musts of the current base: the idea that stands, the report that stands and the new subject.
  assert.equal(storedText(host, files().request), '- old change holds\n- gap change kept\n- change newOne\n');

  const record = JSON.parse(storedText(host, files().json)) as ImproveRunRecord;
  assert.equal(record.direction, '');
  assert.equal(record.notes?.notes.length, 5);
  assert.deepEqual(record.notes?.dropped.map(item => item.key), ['invented']);
  assert.equal(record.notes?.reviewed[0].before.priority, 'must');
  assert.equal(record.notes?.reviewed[0].before.motivation, 'old gain stale');
  assert.equal(record.notes?.calls.length, 1);

  const artifact = await readImproveStore(PROJECT, MODULE);
  const texts = [storedText(host, files().json), storedText(host, files().request)];
  await run.before('write40');
  assert.equal(run.status?.status, 'completed');
  assert.deepEqual(await readImproveStore(PROJECT, MODULE), artifact);
  assert.deepEqual([storedText(host, files().json), storedText(host, files().request)], texts);

  await writeImproveContribution(PROJECT, MODULE, [{ ...measured('kept'), seenAt: '2026-12-31T00:00:00.000Z', title: 'seen again' }]);
  const again = await readImproveStore(PROJECT, MODULE);
  assert.deepEqual(
    [again.reports.find(item => item.target === 'kept')?.lastSeenAt, again.suggestions.find(item => item.id === reportId('kept'))?.title],
    ['2026-12-31T00:00:00.000Z', 'seen again'],
  );
});

void test('closing a report-backed must for a new subject keeps what its layer saw', async () => {
  const host = installImproveHost();
  await writeImproveContribution(PROJECT, MODULE, [measured('gap')]);
  const [old] = [...(await stored()).values()];
  const reportsBefore = reportsText(host);
  await notebooks([draft('a')]);
  const current = await readCurrentL4ReleaseId(PROJECT, MODULE);

  const run = new Run();
  await run.context10();
  await run.before('notes25');
  await run.after('notes25', {
    subjects: [subject(['L1:n1'], 'sameGap', { priority: 'must', requestQuote: 'asked' })],
    reviewed: [{ id: old.id, reason: 'replaced by sameGap', stands: false, priority: 'must' }],
  });
  await run.before('write40');
  assert.equal(run.status?.status, 'completed');
  assert.doesNotMatch(String(run.status?.traceMsg), /already decided/u);

  const after = await stored();
  assert.deepEqual(after.get(old.id), { ...old, priority: 'wont', motivation: 'replaced by sameGap', baseRevision: current });
  assert.equal(after.get(ideaId('sameGap'))?.priority, 'must');
  assert.equal(reportsText(host), reportsBefore);
  assert.equal(storedText(host, files().request), '- change sameGap\n');
});

void test('a review checks the history when it writes, and a decided suggestion stays as it is', async () => {
  const host = installImproveHost();
  await writeImproveContribution(PROJECT, MODULE, [idea('chosen'), idea('open')]);
  await decide(ideaId('chosen'), 'selected');
  const before = await stored();
  const text = storedText(host, improveArtifactInfo(PROJECT, MODULE));
  const close = (key: string) => ({ id: ideaId(key), priority: 'wont' as const, motivation: 'closed', baseRevision: 'new-rev' });

  await writeImproveReviews(PROJECT, MODULE, [close('chosen'), close('unknown')]);
  assert.equal(storedText(host, improveArtifactInfo(PROJECT, MODULE)), text);

  await writeImproveReviews(PROJECT, MODULE, [close('chosen'), close('open')]);
  const after = await stored();
  assert.deepEqual(after.get(ideaId('chosen')), before.get(ideaId('chosen')));
  assert.deepEqual([after.get(ideaId('open'))?.priority, after.get(ideaId('open'))?.motivation], ['wont', 'closed']);
});

void test('one repair: the model gets its answer and what is missing', async () => {
  installImproveHost();
  await notebooks([draft('a'), draft('b')]);
  const run = new Run();
  await run.context10();
  await run.before('notes25');
  await run.after('notes25', { subjects: [subject(['L1:n1'], 'first')], reviewed: [] });
  assert.deepEqual(run.plans(), ['context10-done', 'notes25', 'notes25-draft', 'notes25-repair-1']);
  const repair = await run.before('notes25-repair-1');
  assert.ok(repair?.humanPrompt.includes('## Your previous answer'));
  assert.ok(repair?.humanPrompt.includes('- Note L1:n2 is in no subject.'));
  await run.after('notes25-repair-1', { subjects: [subject(['L1:n1', 'L1:n2'], 'both')], reviewed: [] });
  const done = run.result('notes25-done') as { subjects: ImproveNoteSubject[]; fallback: unknown[]; calls: string[] };
  assert.deepEqual(done.subjects.map(item => item.key), ['both']);
  assert.deepEqual(done.fallback, []);
  assert.equal(done.calls.length, 2);
  assert.equal(run.plans().filter(plan => plan === 'notes25-repair-1').length, 1);
});

void test('an unreadable repair leaves the first answer, and what it lacked becomes a could', async () => {
  installImproveHost();
  await notebooks([draft('a'), draft('b')]);
  const run = new Run();
  await run.context10();
  await run.before('notes25');
  await run.after('notes25', { subjects: [subject(['L1:n1'], 'first')], reviewed: [] });
  await run.after('notes25-repair-1', { nothing: true });
  assert.equal(run.status?.status, 'completed');
  await run.before('write40');
  const after = await stored();
  assert.deepEqual([after.get(ideaId('first'))?.priority, after.get(ideaId('noteL1n2'))?.priority], ['should', 'could']);
  assert.equal(after.get(ideaId('noteL1n2'))?.proposedChange, 'say b');
});

void test('an unreadable first answer fails the step and nothing is written', async () => {
  installImproveHost();
  await notebooks([draft('a')]);
  const run = new Run();
  await run.context10();
  const writes = storWrites.length;
  await run.after('notes25', { nothing: true });
  assert.equal(run.status?.status, 'failed');
  assert.deepEqual(run.plans(), ['context10-done', 'notes25']);
  assert.equal(storWrites.length, writes);
});

void test('a notebook that cannot be read fails the step with its path', async () => {
  installImproveHost();
  await writeSourceText(improveNotesInfo(PROJECT, MODULE, 2), 'not json');
  const run = new Run();
  await run.context10();
  assert.equal(run.status?.status, 'failed');
  assert.match(String(run.status?.traceMsg), new RegExp(`l2/${MODULE}/improve\\.defs\\.ts`, 'u'));
});

void test('a notebook rewritten during the run stops it', async () => {
  const host = installImproveHost();
  await notebooks([draft('a')]);
  const run = new Run();
  await run.context10();
  await notebooks([draft('a')]);
  assert.equal(await run.before('notes25'), undefined);
  assert.match(String(run.status?.traceMsg), /notebooks changed after context10/u);

  const second = new Run();
  await second.context10();
  await second.before('notes25');
  await second.after('notes25', { subjects: [subject(['L1:n2'], 'a')], reviewed: [] });
  await notebooks([draft('a')]);
  await second.before('write40');
  assert.equal(second.status?.status, 'failed');
  assert.equal(Object.keys(host).some(key => key.endsWith('.request.txt')), false);
});

const notebookKey = (layer: 1 | 2): string => `${PROJECT}_${layer}_${MODULE}/improve.defs.ts`;
const hasNotebook = (host: ReturnType<typeof installImproveHost>, layer: 1 | 2): boolean => notebookKey(layer) in host;

/** context10 and notes25 done, with one subject `a` for the notes listed; write40 is the next step. */
async function readyToWrite(noteIds: string[], over: Partial<ImproveNoteSubject> = {}): Promise<Run> {
  const run = new Run();
  await run.context10();
  await run.before('notes25');
  await run.after('notes25', { subjects: [subject(noteIds, 'a', over)], reviewed: [] });
  return run;
}

/** Runs `act` in the place of a write of a file whose key ends in `suffix`; `write` is the real one. */
function onWrite(suffix: string, act: (write: () => Promise<void>) => Promise<void>): () => void {
  const { localStor } = (globalThis as unknown as { mls: { stor: { localStor: {
    setContent: (file: Parameters<typeof keyOf>[0], value: { content: string }) => Promise<void>;
  } } } }).mls.stor;
  const real = localStor.setContent;
  localStor.setContent = async (file, value) => {
    if (!keyOf(file).endsWith(suffix)) return real(file, value);
    await act(() => real(file, value));
  };
  return () => { localStor.setContent = real; };
}

for (const [name, layers, noteIds] of [
  ['both layers', [1, 2], ['L1:n1', 'L2:n1']],
  ['L1 only', [1], ['L1:n1']],
  ['L2 only', [2], ['L2:n1']],
] as Array<[string, Array<1 | 2>, string[]]>) {
  void test(`the notebooks leave after the suggestions are recorded: ${name}; a repeat ends well`, async () => {
    const host = installImproveHost();
    for (const layer of layers) {
      await replaceImproveNotes(PROJECT, MODULE, layer, { producer: 'planner', units: [{ where: 'unit', notes: [draft('a')] }] });
    }
    const run = await readyToWrite(noteIds);
    await run.before('write40');
    assert.equal(run.status?.status, 'completed');
    assert.deepEqual([hasNotebook(host, 1), hasNotebook(host, 2)], [false, false]);
    const paths = layers.map(layer => `l${layer}/${MODULE}/improve.defs.ts`).join(', ');
    assert.ok(String(run.status?.traceMsg).endsWith(` Notebooks deleted: ${paths}.`));
    assert.equal((await stored()).get(ideaId('a'))?.proposedChange, 'change a');

    const writes = storWrites.length;
    await run.before('write40');
    assert.equal(run.status?.status, 'completed');
    assert.doesNotMatch(String(run.status?.traceMsg), /otebook/u);
    assert.equal(storWrites.slice(writes).some(line => line.startsWith('delete ')), false);
  });
}

void test('notes that bring no suggestion are deleted too: they are in the receipt', async () => {
  const host = installImproveHost();
  await notebooks([draft('a')], [draft('b')]);
  const run = await readyToWrite(['L1:n1', 'L2:n1'], { outcome: 'notL4' });
  await run.before('write40');
  assert.equal(run.status?.status, 'completed');
  assert.deepEqual([hasNotebook(host, 1), hasNotebook(host, 2)], [false, false]);
});

void test('the list that cannot be written keeps both notebooks', async () => {
  const host = installImproveHost();
  await notebooks([draft('a')], [draft('b')]);
  const run = await readyToWrite(['L1:n1', 'L2:n1']);
  const restore = onWrite(`4_${MODULE}/improve.defs.ts`, async () => { throw new Error('disk refused'); });
  await run.before('write40');
  restore();
  assert.equal(run.status?.status, 'failed');
  assert.match(String(run.status?.traceMsg), /disk refused/u);
  assert.deepEqual([hasNotebook(host, 1), hasNotebook(host, 2)], [true, true]);
});

void test('a list that lost a suggestion of the run keeps both notebooks', async () => {
  const host = installImproveHost();
  await notebooks([draft('a')], [draft('b')]);
  const run = await readyToWrite(['L1:n1', 'L2:n1']);
  // The request is written after the list: the list is changed at that moment.
  const restore = onWrite('.request.txt', async write => {
    await write();
    const list = host[keyOf(improveArtifactInfo(PROJECT, MODULE))];
    list.content = list.content.replace('change a', 'another text');
  });
  await run.before('write40');
  restore();
  assert.equal(run.status?.status, 'failed');
  assert.ok(String(run.status?.traceMsg).includes(`not recorded in the artifact: ${ideaId('a')}`));
  assert.deepEqual([hasNotebook(host, 1), hasNotebook(host, 2)], [true, true]);
});

void test('a notebook rewritten after the receipt keeps both, with the same ids or not', async () => {
  for (const sameIds of [false, true]) {
    const host = installImproveHost();
    await notebooks([draft('a')], [draft('b')]);
    const run = await readyToWrite(['L1:n1', 'L2:n1']);
    const restore = onWrite('.request.txt', async write => {
      await write();
      // The step holds the module writer here: the file is changed by hand, not through `replaceImproveNotes`.
      const notebook = host[notebookKey(1)];
      notebook.content = notebook.content.replace('decided a', 'decided otherwise');
      if (!sameIds) notebook.content = notebook.content.replace('"id": "n1"', '"id": "n2"');
    });
    await run.before('write40');
    restore();
    assert.equal(run.status?.status, 'completed');
    assert.ok(String(run.status?.traceMsg).endsWith(` No notebook deleted and no plan note marked: l1/${MODULE}/improve.defs.ts changed during the run.`));
    assert.deepEqual([hasNotebook(host, 1), hasNotebook(host, 2)], [true, true]);
  }
});

void test('one notebook that cannot be deleted is named, and the list stands', async () => {
  const host = installImproveHost();
  await notebooks([draft('a')], [draft('b')]);
  const run = await readyToWrite(['L1:n1', 'L2:n1']);
  const { localStor } = (globalThis as unknown as { mls: { stor: { localStor: {
    deleteFile: (file: Parameters<typeof keyOf>[0]) => Promise<void>;
  } } } }).mls.stor;
  const real = localStor.deleteFile;
  localStor.deleteFile = async file => {
    if (keyOf(file) === notebookKey(2)) throw new Error('busy');
    await real(file);
  };
  await run.before('write40');
  localStor.deleteFile = real;
  assert.equal(run.status?.status, 'completed');
  assert.ok(String(run.status?.traceMsg).endsWith(
    ` Notebooks deleted: l1/${MODULE}/improve.defs.ts. Recorded, but not deleted or marked: l2/${MODULE}/improve.defs.ts.`));
  assert.deepEqual([hasNotebook(host, 1), hasNotebook(host, 2)], [false, true]);
  assert.ok((await stored()).has(ideaId('a')));
});

void test('p4_449: a subject with notes of both layers keeps where each came from, once, in the order of the notes', async () => {
  const host = installImproveHost();
  await replaceImproveNotes(PROJECT, MODULE, 1, { producer: 'planner', units: [
    { where: 'route.a', notes: [draft('a'), draft('b')] }, { where: 'route.c', notes: [draft('c')] },
  ] });
  await replaceImproveNotes(PROJECT, MODULE, 2, { producer: 'planner', units: [{ where: 'page.b', notes: [draft('d')] }] });
  const run = new Run();
  await run.context10();
  await run.before('notes25');
  await run.after('notes25', { subjects: [subject(['L2:n1', 'L1:n2', 'L1:n1'], 'both'), subject(['L1:n3'], 'one')], reviewed: [] });
  await run.before('write40');
  assert.equal(run.status?.status, 'completed');
  const both = [{ layer: 1, where: 'route.a' }, { layer: 2, where: 'page.b' }];
  const after = await stored();
  assert.deepEqual(after.get(ideaId('both'))?.origins, both);
  assert.deepEqual(after.get(ideaId('one'))?.origins, [{ layer: 1, where: 'route.c' }]);

  // Selecting, calculating and implementing keep the field.
  for (const action of ['selected', 'calculated', 'implemented'] as const) {
    await decide(ideaId('both'), action);
    assert.deepEqual((await stored()).get(ideaId('both'))?.origins, both, action);
  }
  assert.ok(storedText(host, improveArtifactInfo(PROJECT, MODULE)).includes('"origins": ['));
});

void test('p4_449: a list written before origins is read and written byte for byte', async () => {
  const host = installImproveHost();
  await writeImproveContribution(PROJECT, MODULE, [idea('old')]);
  const info = improveArtifactInfo(PROJECT, MODULE);
  const old = `/// <mls fileReference="_${PROJECT}_/l4/${MODULE}/improve.defs.ts" enhancement="_blank"/>

import type { ImproveArtifact } from '/_102035_/l2/solution/improve/types.js';
import type { Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const improve = ${JSON.stringify({
    schemaVersion: (await readImproveStore(PROJECT, MODULE)).schemaVersion, moduleName: MODULE, reports: [],
    suggestions: [{
      id: ideaId('old'), reportIds: [], priority: 'must', title: 'old old', motivation: 'old gain old',
      proposedChange: 'old change old', status: 'proposed', baseRevision: 'old-rev', basis: 'request',
    }],
    history: [],
  }, null, 2)} as const satisfies Ns5Readonly<ImproveArtifact>;
`;
  const written = storedText(host, info);
  assert.ok(written.startsWith(old), written);
  host[keyOf(info)].content = written;
  await writeImproveContribution(PROJECT, MODULE, [idea('old')]);
  assert.equal(storedText(host, info), written);
  assert.equal(written.includes('origins'), false);
});

type TobeName = 'tobe_frontend_web' | 'tobe_backend';
const planKey = (name: string): string => `${PROJECT}_4_${MODULE}/${name}.json`;
const PLAN_TASKS: PlanTask[] = [{ item: 'menu', do: 'change', why: 'w' }];

function planNote(subjectName: string, over: Partial<PlanNote> = {}): PlanNote {
  return { ...draft(subjectName), ...over };
}

async function putPlanFile(name: string, value: unknown): Promise<void> {
  await writeJson({ project: PROJECT, level: 4, folder: MODULE, shortName: name, extension: '.json' }, value);
}

async function putTobe(name: TobeName, notes: PlanNote[]): Promise<void> {
  await putPlanFile(name, { schemaVersion: TOBE_PLAN_SCHEMA_VERSION, moduleName: MODULE, tasks: PLAN_TASKS, notes });
}

/** The four plan files; only the two `tobe_` are read here. */
async function plan(screens: PlanNote[], server: PlanNote[] = []): Promise<void> {
  await putPlanFile('frontend_web', {});
  await putPlanFile('backend', {});
  await putTobe('tobe_frontend_web', screens);
  await putTobe('tobe_backend', server);
}

function tobe(host: ReturnType<typeof installImproveHost>, name: TobeName): { tasks: PlanTask[]; notes: PlanNote[] } {
  return JSON.parse(host[planKey(name)].content) as { tasks: PlanTask[]; notes: PlanNote[] };
}

void test('p4_465: the four sources go to the model, are recorded, the plan ones are marked, and a repeat does nothing', async () => {
  const host = installImproveHost();
  await notebooks([draft('a')], [draft('b')]);
  await plan([planNote('unit', { importance: 'none' }), planNote('c')], [planNote('d', { item: 'operation:web.x', importance: 'must' })]);
  const run = new Run();
  await run.context10();
  const sent = String((await run.before('notes25'))?.humanPrompt);
  assert.ok(sent.includes('"noteId":"PF:n2","writtenForCurrentL4":true,"where":"tobe_frontend_web.json"'), 'no item: the file name');
  assert.ok(sent.includes('"noteId":"PB:n1","writtenForCurrentL4":true,"where":"operation:web.x"'));
  assert.equal(sent.includes('PF:n1'), false);
  await run.after('notes25', { subjects: [subject(['L1:n1', 'L2:n1', 'PF:n2', 'PB:n1'], 'a', { priority: 'must' })], reviewed: [] });
  await run.before('write40');
  assert.equal(run.status?.status, 'completed');
  assert.deepEqual([hasNotebook(host, 1), hasNotebook(host, 2)], [false, false]);
  assert.deepEqual(tobe(host, 'tobe_frontend_web').notes.map(item => [item.subject, item.readByImprove]),
    [['unit', undefined], ['c', true]], 'a note that was not read is not marked');
  assert.deepEqual(tobe(host, 'tobe_backend').notes, [planNote('d', { item: 'operation:web.x', importance: 'must', readByImprove: true })]);
  assert.deepEqual(tobe(host, 'tobe_backend').tasks, PLAN_TASKS);
  assert.ok(String(run.status?.traceMsg).endsWith(
    ` Plan notes marked as read: l4/${MODULE}/tobe_frontend_web.json, l4/${MODULE}/tobe_backend.json.`));
  assert.deepEqual((await stored()).get(ideaId('a'))?.origins, [{ layer: 1, where: 'route.a' }, { layer: 2, where: 'page.b' }],
    'a plan note is of no layer');
  const record = JSON.parse(storedText(host, files().json)) as ImproveRunRecord;
  assert.deepEqual(record.notes?.notes.map(item => item.noteId), ['L1:n1', 'L2:n1', 'PF:n2', 'PB:n1']);

  const writes = storWrites.length;
  await run.before('write40');
  assert.equal(run.status?.status, 'completed');
  assert.doesNotMatch(String(run.status?.traceMsg), /otebook|marked/u);
  assert.equal(storWrites.slice(writes).some(line => line.startsWith('delete ') || line.includes('tobe_')), false);

  const next = new Run();
  await next.context10();
  assert.deepEqual(next.result('context10-done').noteIds, [], 'the next round does not read them again');
});

void test('p4_465: a marked note is left out and the others keep their position', async () => {
  installImproveHost();
  await plan([planNote('old', { readByImprove: true }), planNote('new')]);
  const run = new Run();
  await run.context10();
  const sent = String((await run.before('notes25'))?.humanPrompt);
  assert.ok(sent.includes('"noteId":"PF:n2"'));
  assert.equal(sent.includes('PF:n1'), false);
});

void test('p4_465: with only the plan, a note nobody placed becomes a could of its own and is marked', async () => {
  const host = installImproveHost();
  await plan([], [planNote('c')]);
  const run = new Run();
  await run.context10();
  await run.before('notes25');
  await run.after('notes25', { subjects: [], reviewed: [] });
  await run.after('notes25-repair-1', { subjects: [], reviewed: [] });
  await run.before('write40');
  assert.equal(run.status?.status, 'completed');
  assert.equal(tobe(host, 'tobe_backend').notes[0].readByImprove, true);
  const added = [...(await stored()).values()];
  assert.deepEqual(added.map(item => [item.title, item.priority, item.origins]), [['c', 'could', undefined]]);
  assert.match(added[0].id, /notePBn1[0-9a-z]+/iu, 'the next plan has another PB:n1, so the text is in the key');
  assert.ok(String(run.status?.traceMsg).includes(`Plan notes marked as read: l4/${MODULE}/tobe_backend.json.`));
});

void test('p4_465: a tobe_ changed after the receipt keeps every note, notebooks included', async () => {
  const host = installImproveHost();
  await notebooks([draft('a')]);
  await plan([planNote('b')], [planNote('c')]);
  const run = await readyToWrite(['L1:n1', 'PF:n1', 'PB:n1']);
  const restore = onWrite('.request.txt', async write => {
    await write();
    const file = host[planKey('tobe_backend')];
    file.content = file.content.replace('decided c', 'decided otherwise');
  });
  await run.before('write40');
  restore();
  assert.equal(run.status?.status, 'completed');
  assert.ok(String(run.status?.traceMsg).includes(
    `No notebook deleted and no plan note marked: l4/${MODULE}/tobe_backend.json changed during the run.`));
  assert.equal(hasNotebook(host, 1), true);
  assert.deepEqual([...tobe(host, 'tobe_frontend_web').notes, ...tobe(host, 'tobe_backend').notes].map(item => item.readByImprove),
    [undefined, undefined]);
});

void test('p4_465: a plan remade after context10, with the same positions, stops the run', async () => {
  const host = installImproveHost();
  await plan([planNote('b')]);
  const run = new Run();
  await run.context10();
  await run.before('notes25');
  await run.after('notes25', { subjects: [subject(['PF:n1'], 'a')], reviewed: [] });
  await putTobe('tobe_frontend_web', [planNote('another')]);
  await run.before('write40');
  assert.equal(run.status?.status, 'failed');
  assert.match(String(run.status?.traceMsg), /plan notes or the layer notebooks changed/u);
  assert.equal(tobe(host, 'tobe_frontend_web').notes[0].readByImprove, undefined);
});

void test('p4_465: a module without the four plan files reads and writes no plan note', async () => {
  const host = installImproveHost();
  await notebooks([draft('a')]);
  await putTobe('tobe_frontend_web', [planNote('b')]);
  const run = await readyToWrite(['L1:n1']);
  assert.deepEqual(run.result('context10-done').noteIds, ['L1:n1']);
  await run.before('write40');
  assert.equal(run.status?.status, 'completed');
  assert.equal(tobe(host, 'tobe_frontend_web').notes[0].readByImprove, undefined);
  assert.doesNotMatch(String(run.status?.traceMsg), /marked/u);
});

void test('p4_465: a tobe_ that cannot be read stops the run with its path', async () => {
  const host = installImproveHost();
  await plan([], []);
  host[planKey('tobe_backend')].content = '{';
  const run = new Run();
  await run.context10();
  assert.equal(run.status?.status, 'failed');
  assert.match(String(run.status?.traceMsg), new RegExp(`cannot read l4/${MODULE}/tobe_backend\\.json`, 'u'));
});
