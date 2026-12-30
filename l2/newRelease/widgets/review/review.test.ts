import test from 'node:test';
import assert from 'node:assert/strict';
import type { InitialReviewDependencies } from './review.js';
import type { InitialImplementationPlan, L4ImplementationRecord } from '../../../solution/candidate/moduleImplementation.js';
import type { L4SealedCandidateSnapshot, L4ChangeRecord, L4ReleaseManifest } from '../../../solution/candidate/moduleRevision.js';
import type { ChangeEffortFile } from '../../../solution/poolPlan.js';
import { buildChangeEffortView } from './changeEffortModel.js';

const documentStub = globalThis.document as Document & Record<string, unknown>;
documentStub.createTreeWalker = (() => ({ nextNode: () => null, currentNode: null })) as never;
documentStub.createElement = ((tag: string) => ({ tagName: tag.toUpperCase(), textContent: '' })) as never;
documentStub.createComment = (() => ({})) as never;
documentStub.head = { querySelector: () => null, appendChild: () => undefined } as never;
(globalThis as unknown as { window: typeof globalThis }).window = globalThis;
if (!globalThis.customElements) (globalThis as unknown as { customElements: unknown }).customElements = { define() {}, get() {} };
if (!globalThis.HTMLElement) (globalThis as unknown as { HTMLElement: unknown }).HTMLElement = class extends EventTarget {};
const storage = new Map<string, string>([['serviceCollabMessages', JSON.stringify({ userId: 'reviewer' })]]);
(globalThis as unknown as { localStorage: unknown }).localStorage = { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value), removeItem: (key: string) => storage.delete(key) };

const loader = require('node:module') as { _load: (request: string, ...args: unknown[]) => any };
const previousLoad = loader._load;
let reviewModule: typeof import('./review.ts');
try {
  loader._load = function (request, ...args) {
    if (request === '/_102020_/l2/aura/helpers/draftModuleDiscard.js') return { discardModuleInStudio: async () => { throw new Error('Unexpected real discard'); } };
    if (request === 'lit/decorators.js') return { customElement: () => () => undefined,
      property: () => () => undefined, state: () => () => undefined, query: () => () => undefined };
    return previousLoad.call(this, request, ...args);
  };
  reviewModule = require('./review.ts');
} finally { loader._load = previousLoad; }
const { applyInitialReview, reviewInitialCandidate, NewReleaseReview102035 } = reviewModule;
const { implementationCommands, layerScopes } = require('../../../solution/candidate/moduleImplementation.ts') as typeof import('../../../solution/candidate/moduleImplementation.ts');
const { L4_REVISION_SCHEMA } = require('../../../solution/candidate/moduleRevision.ts') as typeof import('../../../solution/candidate/moduleRevision.ts');

function setup(edited = false, fresh = true) {
  const calls: string[] = [];
  const project = 102035;
  const moduleName = 'fixture';
  const changeId = 'change1';
  const baseId = 'base1';
  const plan: InitialImplementationPlan = { project, moduleName, fresh, hashes: {
    'pool/l2/web/menu.json': 'menu-hash', 'pool/l1/web/needs.json': 'needs-hash', 'pool/l2/web/backend.json': 'backend-hash', 'pool/l2/web/effort.json': 'effort-hash',
  }, pipelines: { l1: 'l1-hash', l2: 'l2-hash' }, l4Hashes: { 'module.defs.ts': 'source-hash' } };
  const manifest = { schemaVersion: L4_REVISION_SCHEMA, project, moduleName, changeId, baseId,
    revisionId: 'rev1', createdAt: '', files: plan.l4Hashes, changedPaths: edited ? ['module.defs.ts'] : [], requestRevision: edited ? 1 : 0, requestHash: 'request-hash' };
  const sealed: L4SealedCandidateSnapshot = { manifest, request: edited ? 'saved structured edits' : '', sources: [] };
  const change: L4ChangeRecord = { schemaVersion: L4_REVISION_SCHEMA, project, moduleName, changeId, baseId,
    activeRevisionId: edited ? 'before-seal' : null, resultRevisionId: null, requestRevision: edited ? 1 : 0, sourcePrompt: '', updatedAt: '' };
  const release: L4ReleaseManifest = { schemaVersion: L4_REVISION_SCHEMA, project, moduleName, baseId,
    createdAt: '', files: plan.l4Hashes, schemas: {}, provenance: { status: 'unverified', label: '' } };
  let accepted: L4ImplementationRecord | undefined;
  const dependencies: InitialReviewDependencies = {
    plan: async () => { calls.push('plan'); return plan; },
    prepare: async () => { calls.push('prepare'); return { change, release, created: !edited }; },
    seal: async (_project, _module, expected) => { calls.push('seal'); assert.equal(expected, change.activeRevisionId); return manifest; },
    readSealed: async () => { calls.push('readSealed'); return sealed; },
    review: async (snapshot, userId) => { calls.push('review'); assert.equal(userId, 'reviewer'); return { ...snapshot, manifest: { ...snapshot.manifest, revisionId: 'reviewed' } }; },
    sealLayers: async () => { calls.push('layers'); return { schemaVersion: '2026-10-08-module-layers-v1', project, moduleName, baseId, createdAt: '', files: [] }; },
    sealApplication: async (_project, _module, expectedChange, revisionId) => {
      calls.push('application');
      assert.equal(expectedChange, changeId);
      return { schemaVersion: '2026-11-04-module-application-v2', project, moduleName, changeId, revisionId, files: [], l5: [] };
    },
    restoreApplication: async () => { calls.push('restoreApplication'); },
    promote: async (_project, _module, expectedChange, revisionId) => { calls.push('promote'); assert.equal(expectedChange, changeId); assert.equal(revisionId, edited ? 'reviewed' : 'rev1'); return { ...change, activeRevisionId: revisionId, promotedRevisionId: revisionId }; },
    accept: async (_project, _module, input) => {
      calls.push('accept'); assert.equal(input.kind, 'initial');
      if (input.kind !== 'initial') throw new Error('Expected initial acceptance');
      assert.deepEqual(input.plan, plan);
      accepted = { schemaVersion: '2026-10-08-nr-module-implementation-v1', changeId, revisionId: input.revisionId, acceptedBy: input.acceptedBy, acceptedAt: '',
        hashes: { plans: plan.hashes }, merged: { create: [], regenerateDefs: [], materialize: [], remove: [], runAgents: [], abend: [] },
        initial: { plan, replan: edited || !fresh, promotedAt: '' }, phases: [] };
      return accepted;
    },
  };
  return { calls, plan, change, sealed, dependencies, input: { project, moduleName, acceptedBy: 'reviewer', changeId: edited ? changeId : null, revisionId: edited ? 'before-seal' : null }, accepted: () => accepted };
}

for (const edited of [false, true]) test(`mr41 s3c Apply ${edited ? 'edited' : 'neutral'} creates and accepts initial revision in order`, async () => {
  const f = setup(edited);
  const record = await applyInitialReview(f.input, f.dependencies);
  assert.deepEqual(f.calls, ['plan', 'prepare', 'seal', 'readSealed', ...(edited ? ['review'] : []), 'application', 'layers', 'promote', 'accept']);
  assert.equal(record.revisionId, edited ? 'reviewed' : 'rev1');
  assert.equal(record.initial?.replan, edited);
  assert.equal(implementationCommands(record, 102035, 'fixture')[0].agent, edited ? 'agentPlannerL4' : 'agentDefsL2');
  assert.ok(implementationCommands(record, 102035, 'fixture').every(ref => !ref.command.includes('/candidate') && !ref.agent.startsWith('agentNewRelease')));
});

test('mr41 s3c old planning reaches acceptance with the original stale snapshot', async () => {
  const f = setup(false, false);
  const record = await applyInitialReview(f.input, f.dependencies);
  assert.equal(record.initial?.plan.fresh, false);
  assert.equal(implementationCommands(record, 102035, 'fixture')[0].command, '@@agentPlannerL4 fixture');
  assert.ok(!f.calls.includes('review'));
});

test('mr41 s3c refused reviewer stops before promotion and acceptance', async () => {
  const f = setup(true);
  f.dependencies.review = async () => { f.calls.push('review'); throw new Error('refused: invalid edit'); };
  await assert.rejects(applyInitialReview(f.input, f.dependencies), /refused/);
  assert.deepEqual(f.calls, ['plan', 'prepare', 'seal', 'readSealed', 'review']);
});

test('mr41 s3c changed active revision or changed screen context stops Apply', async () => {
  const f = setup();
  f.dependencies.current = () => f.calls.length < 2;
  await assert.rejects(applyInitialReview(f.input, f.dependencies), /implementation_conflict/);
  assert.ok(!f.calls.includes('promote'));
  const other = setup(true);
  other.input.revisionId = 'other';
  await assert.rejects(applyInitialReview(other.input, other.dependencies), /implementation_conflict/);
  assert.deepEqual(other.calls, ['plan', 'prepare']);
});

function widget() {
  const element = new NewReleaseReview102035();
  const review = element as unknown as Record<string, any>;
  review.project = 102035; review.moduleName = 'fixture'; review.version = 'asis';
  review.loading = false; review.hasRelease = false; review.initialPlan = setup().plan;
  review.data = { pipeline: { status: 'complete' }, validation: { ok: true }, diffs: [], changeId: null, revisionId: null };
  review.loadedFor = { project: review.project, moduleName: review.moduleName, version: review.version, data: review.data };
  review.t = (key: string) => key;
  return review;
}
function templateText(value: any): string {
  if (value?.strings) return value.strings.reduce((text: string, part: string, index: number) => text + part + templateText(value.values[index]), '');
  return Array.isArray(value) ? value.map(templateText).join('') : typeof value === 'string' ? value : '';
}

test('Copy review failure includes code, task, thread and run in full', async () => {
  const { createNewReleaseTranslator, loadNewReleaseMessages } = await import('../../helpers/i18n.js');
  const review = widget();
  review.version = 'tobe';
  review.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, 'pt'));
  review.channelRun = {
    runId: 'review-550', status: 'failed', attempt: 1, errorCode: 'review-worker.candidate_result_missing',
    binding: { changeId: 'change-1', inputRevisionId: 'rev-1', requestRevision: 2 },
    executions: [{ taskId: 'task-20261103173810', threadId: 'thread-20261102193705', provider: 'openai', model: 'test-model', resultRunId: null }],
  };
  const view = templateText(review.renderReviewRun());
  assert.match(view, /Copiar/);
  const copied: string[] = [];
  const prior = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (value: string) => { copied.push(value); } } });
  try {
    await review.copyReviewRun(review.channelRun);
    const report = JSON.parse(copied[0].split('\n').slice(1).join('\n'));
    assert.equal(report.errorCode, 'review-worker.candidate_result_missing');
    assert.equal(report.runId, 'review-550');
    assert.equal(report.taskId, 'task-20261103173810');
    assert.equal(report.threadId, 'thread-20261102193705');
    assert.equal(report.inputRevisionId, 'rev-1');
    assert.match(templateText(review.renderReviewRun()), /Copiado/);
  } finally {
    if (prior) Object.defineProperty(navigator, 'clipboard', prior);
    else delete (navigator as { clipboard?: unknown }).clipboard;
  }
});

test('mr41 s3c new planned module without active change enables Apply and keeps Calculate visible', () => {
  const review = widget();
  const action = review.actionPresentation(review.view(), true);
  assert.equal(action.kind, 'continue'); assert.equal(action.disabled, false);
  assert.equal(action.labelKey, 'review.implementation.accept');
  const output = templateText(review.render());
  assert.match(output, /review\.panels\.apply/);
  assert.match(output, /review\.calculate/);
  review.version = 'release:old';
  assert.notEqual(review.actionPresentation(review.view(), true).labelKey, 'review.implementation.accept');
});

test('confirmed snapshot shows its own effort and tasks without edit actions', () => {
  const review = widget();
  review.version = 'release:snap-change1';
  review.hasRelease = true;
  review.data = { ...review.data, confirmedRound: { changeId: 'change1', revisionId: 'rev1',
    sourceBaseId: 'base1', confirmedAt: '2026-11-06T12:00:00.000Z', confirmedBy: 'reviewer' } };
  review.loadedFor = { project: review.project, moduleName: review.moduleName, version: review.version, data: review.data };
  const record: L4ImplementationRecord = { schemaVersion: '2026-10-08-nr-module-implementation-v1',
    changeId: 'change1', revisionId: 'rev1', acceptedBy: 'reviewer', acceptedAt: '', hashes: {},
    merged: { create: [], regenerateDefs: [], materialize: [], remove: [],
      runAgents: [{ agent: 'agentAddLanguage', command: '@@agentAddLanguage [{"languages":[],"moduleName":"fixture","projectId":102035}]' }], abend: [] },
    // Old record: no commandList, so the stored phase keeps the previous agent.
    phases: [{ name: 'runAgents:0', agent: 'agentNewReleaseL2', command: '@@agentNewReleaseL2 fixture',
      attempt: 1, taskId: 'task1', threadId: 'thread1', messageId: 'thread1/message1', status: 'done', startedAt: '' }],
  };
  review.confirmedRounds = [{ record, confirmedAt: '2026-11-06T12:00:00.000Z', confirmedBy: 'reviewer' }];
  const output = templateText(review.render());
  assert.match(output, /review\.snapshot\.title/);
  assert.match(output, /review\.panels\.plannedChanges/);
  assert.match(output, /review\.implementation\.taskDetails/);
  assert.doesNotMatch(output, /review\.panels\.confirmAction|review\.panels\.publishAction|review\.calculate/);
});

test('mr41 s3c completed initial implementation shows unchanged with generated L2', async () => {
  const f = setup();
  const record = await applyInitialReview(f.input, f.dependencies);
  record.phases = implementationCommands(record, 102035, 'fixture').map((ref, index) => ({ ...ref, name: `runAgents:${index}`, attempt: 1, taskId: String(index), threadId: 'thread', messageId: 'message', status: 'done', startedAt: '' }));
  const review = widget();
  review.version = 'tobe'; review.hasRelease = true; review.implementation = record;
  review.data = { ...review.data, changeId: record.changeId, revisionId: record.revisionId };
  review.loadedFor = { project: review.project, moduleName: review.moduleName, version: review.version, data: review.data };
  assert.equal(review.implementationComplete(), true);
  assert.match(templateText(review.render()), /review\.release\.unchanged/);
});


test('mr41 s3c exact Apply click emits tobe only after persisting initial acceptance', async () => {
  const f = setup();
  const record = await applyInitialReview(f.input, f.dependencies);
  const review = widget();
  Object.defineProperty(review, 'isConnected', { value: true });
  let accepts = 0;
  review.initialApply = async (input: unknown) => { accepts++; assert.deepEqual(input, f.input); return record; };
  const previousDispatch = window.dispatchEvent;
  const events: CustomEvent[] = [];
  window.dispatchEvent = ((event: CustomEvent) => {
    if (event.type === 'nr-tobe-updated') assert.equal(review.implementation, record);
    events.push(event); return true;
  }) as typeof window.dispatchEvent;
  try {
    await review.runReviewPrimaryAction();
    assert.equal(accepts, 1);
    assert.deepEqual(events[0].detail, { project: 102035, moduleName: 'fixture', active: true });
    assert.equal(events[0].type, 'nr-implementation-state');
    assert.deepEqual(events[1].detail, { project: 102035, moduleName: 'fixture', version: 'tobe' });
    assert.equal(events[1].type, 'nr-tobe-updated');
    assert.equal(review.initialPlan, null);
    await review.runReviewPrimaryAction();
    assert.equal(accepts, 1);
    // The context owner now supplies tobe data. The persisted record is pending for load() to resume.
    review.version = 'tobe'; review.data = { ...review.data, changeId: record.changeId, revisionId: record.revisionId };
    assert.equal(review.implementationPending(), true);
  } finally { window.dispatchEvent = previousDispatch; }
});

test('the initial review runs on the thread of the module, by project and module name', async () => {
  const f = setup(true);
  const asked: Array<[number, string]> = [];
  await assert.rejects(reviewInitialCandidate(f.sealed, 'reviewer', {
    prepare: async () => ({ input: {} as never, userId: 'reviewer' }),
    moduleThread: async (project, moduleName) => { asked.push([project, moduleName]); return { threadId: 'module-thread' }; },
    context: (threadId, senderId, content) => ({ message: { threadId, senderId, content } } as never),
    execute: async () => { throw new Error('stop here'); },
  }), /stop here/);
  assert.deepEqual(asked, [[f.sealed.manifest.project, f.sealed.manifest.moduleName]]);
});

for (const reason of ['refused: invalid revision', 'failed: invalid revision']) {
  test(`mr41 s3c reviewer terminal done with ${reason.split(':')[0]} is rejected before reading output`, async () => {
    const f = setup(true);
    const commands: string[] = [];
    await assert.rejects(reviewInitialCandidate(f.sealed, 'reviewer', {
      prepare: async () => ({ input: {} as never, userId: 'reviewer' }),
      thread: async () => ({ threadId: 'thread' }),
      context: (threadId, senderId, content) => ({ message: { threadId, senderId, content } } as never),
      execute: async (agent, context) => {
        assert.equal(agent, 'agentReviewSolution');
        commands.push(context.message.content);
        context.task = { PK: 'task/reviewer', status: 'in progress' } as never;
      },
      wait: async () => undefined,
      task: async () => ({ PK: 'task/reviewer', status: 'done' }) as never,
      message: async () => ({ taskResults: [reason] }) as never,
    }), { message: reason });
    assert.equal(commands.length, 1);
    assert.ok(!commands[0].includes('/candidate'));
    assert.match(commands[0], /expectedRevisionId/);
  });
}


test('mr41 s3c initial reviewer uses authoritative result with input pointer and real sealed pipeline gate', async () => {
  const { buildCandidateSnapshot } = require('../../../solution/candidate/candidateGateway.ts') as typeof import('../../../solution/candidate/candidateGateway.ts');
  const { readCandidateWorkerGate } = require('../../helpers/candidateWorkerGate.ts') as typeof import('../../helpers/candidateWorkerGate.ts');
  const f = setup(true);
  const suffix = '2b9774db38c20e91680bb38a671c1588';
  const outputId = `review-${suffix}`;
  const sources = (['module.defs.ts', 'journeys/index.defs.ts', 'ontology/index.defs.ts', 'rules.defs.ts', 'workflows.defs.ts', 'access.defs.ts', 'integration.defs.ts'] as const).map(path => ({ path, source: `export const fixture = '${path}';` }));
  const outputSnapshot = await buildCandidateSnapshot({ baseId: 'base1', requestRevision: 1, request: f.sealed.request, sources });
  const output = { ...f.sealed, sources, manifest: { ...f.sealed.manifest, revisionId: outputId,
    files: Object.fromEntries(outputSnapshot.files.map(file => [file.path, `sha256:${file.sha256}`])) } };
  const revision = { changeId: 'change1', revisionId: outputId, baseId: 'base1', manifestHash: outputSnapshot.hash };
  const seal = { schemaVersion: '2026-09-22-agent-review-planner-seal-v1', flowId: 'agentReviewSolution', moduleName: 'fixture', revision };
  const traceHash = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(seal)))).toString('hex');
  const pipeline = { schemaVersion: '2026-09-22-agent-review-planner-pipeline-v1', flowId: 'agentReviewSolution', moduleName: 'fixture', status: 'complete', revision, reviewSeal: seal, reviewSealHash: traceHash };
  let adopted = 0;
  let resultStatus: 'completed' | 'failed' = 'completed';
  let published = false;
  const dependencies: import('./review.js').InitialSealDependencies = {
    prepare: async () => ({ input: { userId: 'reviewer', project: 102035, moduleName: 'fixture', changeId: 'change1', inputRevisionId: 'rev1', inputRevisionNumber: 1, inputSnapshotHash: 'sha256:input', baseId: 'base1', requestRevision: 1, requestHash: 'sha256:request', request: f.sealed.request }, userId: 'reviewer' }),
    thread: async () => ({ threadId: 'thread' }),
    context: (threadId, senderId, content) => ({ message: { threadId, senderId, content } } as never),
    execute: async (_agent, context) => { context.task = { PK: 'task/reviewer', status: 'done' } as never; },
    message: async () => ({ taskResults: ['review complete'] }) as never,
    candidate: async () => ({ status: 'read', pointer: published ? { changeId: 'change1', revisionId: outputId, snapshotHash: outputSnapshot.hash, revisionNumber: 2, source: { resultId: 'result1', resultHash: 'result-hash', revisionId: 'rev1', snapshotHash: 'input', revisionNumber: 1 } } : { changeId: 'change1', revisionId: 'rev1', snapshotHash: 'input', revisionNumber: 1 }, snapshot: outputSnapshot,
      result: { resultRevisionId: 'rev1', resultSnapshotHash: 'input', resultRevisionNumber: 1, resultId: 'result1', resultHash: 'result-hash', manifest: { runId: `result-${suffix}`, taskId: `task-${suffix}`, status: resultStatus, outputSnapshotHash: outputSnapshot.hash, artifacts: [], traceHash } } }),
    gate: async run => readCandidateWorkerGate(run, { readSourceText: async () => JSON.stringify(pipeline), readSealedL4Candidate: async () => output }),
    readSealed: async (_project, _module, _change, revisionId) => { assert.equal(revisionId, outputId); return output; },
    adopt: async (_project, _module, input) => { assert.deepEqual(input, { inputRevisionId: 'rev1', outputRevisionId: outputId }); adopted++; return { ...f.change, activeRevisionId: outputId, resultRevisionId: outputId }; },
    active: async () => ({ ...f.change, activeRevisionId: outputId, resultRevisionId: outputId }),
  };
  assert.equal((await reviewInitialCandidate(f.sealed, 'reviewer', dependencies)).manifest.revisionId, outputId);
  assert.equal(adopted, 1);
  published = true;
  assert.equal((await reviewInitialCandidate(f.sealed, 'reviewer', dependencies)).manifest.revisionId, outputId);
  assert.equal(adopted, 2);
  resultStatus = 'failed';
  await assert.rejects(reviewInitialCandidate(f.sealed, 'reviewer', dependencies), /implementation_conflict/);
  assert.equal(adopted, 2);
  resultStatus = 'completed';
  pipeline.status = 'failed';
  await assert.rejects(reviewInitialCandidate(f.sealed, 'reviewer', dependencies), /implementation_not_ready/);
  assert.equal(adopted, 2);
  pipeline.status = 'complete'; pipeline.reviewSealHash = 'foreign';
  await assert.rejects(reviewInitialCandidate(f.sealed, 'reviewer', dependencies), /implementation_not_ready/);
  assert.equal(adopted, 2);
});


test('mr41 s3c reloading after L2 generation keeps initial lifecycle until L1 materialization finishes', async () => {
  const f = setup();
  const record = await applyInitialReview(f.input, f.dependencies);
  record.phases = implementationCommands(record, 102035, 'fixture').slice(0, -1).map((ref, index) => ({ ...ref, name: `runAgents:${index}`, attempt: 1, taskId: String(index), threadId: 'thread', messageId: 'message', status: 'done', startedAt: '' }));
  const review = widget();
  review.version = 'tobe'; review.hasRelease = true; review.implementation = record;
  review.data = { ...review.data, changeId: record.changeId, revisionId: record.revisionId };
  review.loadedFor = { project: review.project, moduleName: review.moduleName, version: review.version, data: review.data };
  assert.equal(review.implementationComplete(), false);
  assert.equal(review.implementationPending(), true);
  assert.match(templateText(review.render()), /review\.release\.new/);
  assert.doesNotMatch(templateText(review.render()), /<h2>review\.release\.unchanged/);
});


test('mr41 s3c maintenance result retains blocked reason and maintenance handler without generated source fixture', async () => {
  const { mergeChangeEffort } = require('../../../solution/gates/changeEffort/gate.ts') as typeof import('../../../solution/gates/changeEffort/gate.ts');
  const golden = structuredClone(require('../fixtures/changeEffort-agendaClinica-regra-anotacao.json'));
  const blocked = structuredClone(golden);
  blocked.status = 'blocked';
  blocked.perItem[0].answers[0].status = 'abend';
  blocked.perItem[0].answers[0].abend = { reason: 'master unavailable' };
  blocked.merged = mergeChangeEffort(blocked.perItem);
  const review = widget();
  review.version = 'tobe'; review.data.resultCurrent = true; review.effortCurrent = true;
  review.changeEffortRead = { status: 'ok', path: 'effort', value: blocked };
  review.canImplement = () => false;
  assert.equal(review.actionPresentation(review.view(), true).descriptionKey, 'review.effort.status.blocked');
  let maintenance = 0;
  review.changeEffortRead = { status: 'ok', path: 'effort', value: golden };
  review.canImplement = () => true;
  review.acceptImplementation = async () => { maintenance++; };
  review.acceptInitialImplementation = async () => { assert.fail('Maintenance must retain its own handler'); };
  review.loadedFor = { project: review.project, moduleName: review.moduleName, version: review.version, data: review.data };
  await review.runReviewPrimaryAction();
  assert.equal(maintenance, 1);
});

test('mr41 s3c reviewer seal alone remains initial without maintenance effort', () => {
  const review = widget();
  review.version = 'tobe'; review.data.resultCurrent = true;
  review.changeEffortRead = { status: 'missing', path: 'effort' };
  assert.equal(review.actionPresentation(review.view(), true).descriptionKey, 'review.panels.fullGenerationBody');
});

test('review effort keeps coverage and backend without the actor menu', () => {
  const review = widget();
  review.hasRelease = true;
  review.renderChangeEffort = () => '';
  review.renderMenu = () => { throw new Error('actor menu must not render in review'); };
  review.renderBackend = () => 'backend remains';
  const ready = { kind: 'ready', status: 'simple', items: [], merged: null, untouched: null, errorCode: '' };
  review.effortRead = { status: 'missing', path: 'pool' };
  assert.equal(templateText(review.renderEffort(ready)), '');
  assert.match(templateText(review.renderEffortPanel({}, ready, true, [])), /review\.panels\.plannedChanges/);
  assert.match(templateText(review.renderEffortPanel({}, ready, true, [])), /review\.panels\.notCalculated/);
  review.data.diffs = [{ entries: [{}] }];
  assert.match(templateText(review.renderEffortPanel({}, ready, true, [])), /backend remains/);
  review.effortRead = { status: 'invalid', path: 'pool' };
  assert.match(templateText(review.renderEffort(ready)), /review\.backend\.effortInvalid/);
  assert.match(templateText(review.renderEffortPanel({}, ready, true, [])), /review\.backend\.effortInvalid/);
});

test('effort lists show screen and server work, menu titles and one reason per group', async () => {
  const { createNewReleaseTranslator, loadNewReleaseMessages } = await import('../../helpers/i18n.js');
  const value = structuredClone(require('../fixtures/changeEffort-agendaClinica-regra-anotacao.json')) as ChangeEffortFile;
  const change = value.request.items[0];
  const why = `${change.op} ${change.changeId}`;
  const second = { ...change, changeId: 'rule:validacaoDeRetorno' };
  value.request.items.push(second);
  const secondEffort = structuredClone(value.perItem[0]);
  secondEffort.item = second.changeId;
  for (const answer of secondEffort.answers) answer.item = second.changeId;
  value.perItem.push(secondEffort);
  const { mergeChangeEffort } = require('../../../solution/gates/changeEffort/gate.ts') as typeof import('../../../solution/gates/changeEffort/gate.ts');
  value.merged = mergeChangeEffort(value.perItem);
  value.lists = {
    l2: { side: 'l2', all: true, items: [
      { item: 'page:appointments', do: 'change', why: `${why}; ${second.op} ${second.changeId}` },
      { item: 'page:old', do: 'remove', why },
      { item: 'menu', do: 'create', why },
      { item: 'register:Patient', do: 'create', why },
    ] },
    l1: { side: 'l1', all: true, items: [{ item: 'server', do: 'change', why }] },
  };
  const review = widget();
  review.menuRead = { status: 'ok', path: '', value: { source: 'config', moduleName: 'fixture', navigation: [
    { id: 'appointments', label: 'Appointments', href: '/appointments', description: '', actors: ['front'] },
    { id: 'old', label: 'Old appointments', href: '/old', description: '', actors: ['back'] },
  ] } };
  review.selectedActor = 'actor:front';
  assert.deepEqual(review.view().tree.map((node: { id: string }) => node.id), ['appointments']);
  const titles = review.effortPageTitles();
  assert.equal(titles.old, 'Old appointments');
  const projected = buildChangeEffortView({ status: 'ok', path: '', value }, titles);
  review.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, 'pt'));
  const output = templateText(review.renderChangeEffort(projected));
  assert.equal(output.split('O que será alterado').length - 1, 1); // Accessible name, without a second visible heading.
  assert.match(output, /Telas/);
  assert.match(output, /Servidor/);
  assert.match(output, /Alterar · 1/);
  assert.match(output, /Criar · 2/);
  assert.match(output, /Apagar · 1/);
  assert.match(output, /Appointments/);
  assert.match(output, /Old appointments/);
  assert.match(output, /Cadastro: Patient/);
  assert.match(output, /O servidor inteiro/);
  assert.equal(output.split('Alterado: Consulta · Anotacao obrigatoria no atendimento').length - 1, 2);
  assert.equal(output.split('Alterado: Consulta · Validacao de retorno').length - 1, 1);
  assert.match(output, /Motivos 1, 2/);
  assert.equal(output.split('Motivos 1').length - 1, 5);
  assert.doesNotMatch(output, /Esforço por item|O contrato deste esforço não informa custo previsto|review.effort.master/);
  assert.doesNotMatch(output, /Servidor ·|<code>/);
  assert.ok(!output.includes(change.changeId));
  assert.ok(!output.includes(second.changeId));
});

test('partial effort lists and legacy effort keep their distinct presentation in three languages', async () => {
  const { createNewReleaseTranslator, loadNewReleaseMessages } = await import('../../helpers/i18n.js');
  const value = structuredClone(require('../fixtures/changeEffort-agendaClinica-regra-anotacao.json')) as ChangeEffortFile;
  const why = `${value.request.items[0].op} ${value.request.items[0].changeId}`;
  value.lists = {
    l2: { side: 'l2', all: false, items: [{ item: 'page:unknown', do: 'remove', why }] },
    l1: { side: 'l1', all: false, items: [{ item: 'page:unknown', do: 'change', why }] },
  };
  const review = widget();
  for (const [locale, labels] of [
    ['en', ['Screens', 'Server', 'Remove · 1', 'Changed: Consulta · Anotacao obrigatoria no atendimento']],
    ['pt', ['Telas', 'Servidor', 'Apagar · 1', 'Alterado: Consulta · Anotacao obrigatoria no atendimento']],
    ['es', ['Pantallas', 'Servidor', 'Eliminar · 1', 'Cambiado: Consulta · Anotacao obrigatoria no atendimento']],
  ] as const) {
    review.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, locale));
    const output = templateText(review.renderChangeEffort(buildChangeEffortView({ status: 'ok', path: '', value })));
    for (const label of labels) assert.ok(output.includes(label), `${locale}: ${label}`);
    assert.match(output, /unknown/);
    assert.doesNotMatch(output, /Effort per item|Esforço por item|<code>/);
  }
  delete value.lists;
  review.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, 'en'));
  const legacy = templateText(review.renderChangeEffort(buildChangeEffortView({ status: 'ok', path: '', value })));
  assert.match(legacy, /Effort per item/);
  assert.match(legacy, /Predicted cost is not provided/);
  assert.match(legacy, new RegExp(value.request.items[0].changeId));
});

test('Apply notice shows both effort scopes, complete estimates and test-file exclusions, then disappears', async () => {
  const { createNewReleaseTranslator, loadNewReleaseMessages } = await import('../../helpers/i18n.js');
  const value = structuredClone(require('../fixtures/changeEffort-agendaClinica-regra-anotacao.json')) as ChangeEffortFile;
  const why = `${value.request.items[0].op} ${value.request.items[0].changeId}`;
  value.lists = {
    l2: { side: 'l2', all: true, items: [
      { item: 'page:appointments', do: 'change', why }, { item: 'page:upcoming', do: 'change', why },
      { item: 'page:old', do: 'remove', why },
    ], estimate: { usd: 12.5, minutes: 30 }, testFile: { path: 'tests/screens.json', left: ['page:later'] } },
    l1: { side: 'l1', all: true, items: [{ item: 'server', do: 'change', why }],
      estimate: { usd: 7.25, minutes: 20 }, testFile: { path: 'tests/server.json', left: ['operation:web.old.update'] } },
  };
  const review = widget();
  review.version = 'tobe'; review.hasRelease = true; review.data.resultCurrent = true; review.effortCurrent = true;
  review.loadedFor = { project: review.project, moduleName: review.moduleName, version: review.version, data: review.data };
  review.changeEffortRead = { status: 'ok', path: 'effort', value };
  review.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, 'pt'));
  const notice = () => templateText(review.render());
  let output = notice();
  assert.match(output, /tudo será refeito: todas as 2 telas e o servidor inteiro/);
  assert.match(output, /Total estimado: US\$ 19\.75 e 50 minutos, incluindo definições e código/);
  assert.match(output, /Mudanças feitas à mão no código do que será refeito se perdem/);
  assert.match(output, /tests\/screens\.json/);
  assert.match(output, /tests\/server\.json/);
  assert.match(output, /<li>page:later<\/li><li>operation:web\.old\.update<\/li>/);
  value.lists.l1.testFile = { path: 'tests/screens.json', left: ['operation:web.old.update'] };
  output = notice();
  assert.equal(output.match(/Lista reduzida por um arquivo de teste: tests\/screens\.json/g)?.length, 1);
  assert.match(output, /<li>page:later<\/li><li>operation:web\.old\.update<\/li>/);
  value.lists.l1 = { side: 'l1', all: false, items: [{ item: 'page:appointment', do: 'change', why }],
    estimate: { usd: 7.25, minutes: 20 } };
  output = notice();
  assert.match(output, /todas as 2 telas; itens do servidor na lista: 1/);
  assert.doesNotMatch(output, /tests\/server\.json|operation:web\.old\.update/);
  delete value.lists.l1.estimate;
  output = notice();
  assert.match(output, /Custo e tempo estimados indisponíveis/);
  assert.doesNotMatch(output, /US\$ 12\.50|Total estimado/);
  value.lists.l2.all = false;
  output = notice();
  assert.match(output, /itens de telas na lista: 3; itens do servidor na lista: 1/);
  value.lists.l1.all = true;
  assert.match(notice(), /itens de telas na lista: 3; o servidor inteiro/);
  value.lists.l1.all = false;
  review.effortCurrent = false;
  assert.doesNotMatch(notice(), /nr-review__effort-notice/);
  review.effortCurrent = true;
  for (const [locale, expected] of [
    ['en', 'Estimated cost and time are unavailable.'],
    ['es', 'Costo y tiempo estimados no disponibles.'],
  ] as const) {
    review.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, locale));
    assert.match(notice(), new RegExp(expected));
  }
  review.hasImplementation = () => true;
  const projected = buildChangeEffortView(review.changeEffortRead);
  output = templateText(review.renderPrimaryAction({ placement: 'top', announceError: false,
    action: { descriptionKey: 'review.actionContinueBody', labelKey: 'review.panels.applyAction', disabled: false, busy: false } }, true,
  projected.kind === 'ready' ? projected.lists : undefined));
  assert.doesNotMatch(output, /nr-review__effort-notice|Custo e tempo estimados indisponíveis/);
  review.hasImplementation = () => false;
  delete value.lists;
  assert.doesNotMatch(notice(), /nr-review__effort-notice/);
  value.lists = { l2: { side: 'l2', all: true, items: [] }, l1: { side: 'l1', all: true, items: [] } };
  value.lists.l1.items = [{ item: '', do: 'change', why }];
  assert.doesNotMatch(notice(), /nr-review__effort-notice/);
});

test('recalculating effort hides the previous summary and shows the active phase', () => {
  const review = widget();
  review.version = 'tobe'; review.hasRelease = true;
  review.data = { ...review.data, resultCurrent: true, changeId: 'change1', revisionId: 'rev1' };
  review.loadedFor = { project: review.project, moduleName: review.moduleName, version: review.version, data: review.data };
  review.effortRead = { status: 'ok', path: 'old', value: { screens: [{ name: 'OLD_EFFORT' }] } };
  review.effortRefreshPending = true;
  review.channelRun = { status: 'planning', runId: 'run1', executions: [], binding: {}, attempt: 2 };
  const output = templateText(review.render());
  assert.match(output, /review\.panels\.starting/);
  assert.doesNotMatch(output, /<progress/);
  assert.doesNotMatch(output, /OLD_EFFORT/);
});

test('planned Apply tasks show all commands before running, then hide when stale', () => {
  const review = widget();
  review.version = 'tobe'; review.hasRelease = true;
  review.data = { ...review.data, resultCurrent: true, changeId: 'change1', revisionId: 'rev1' };
  review.loadedFor = { project: review.project, moduleName: review.moduleName, version: review.version, data: review.data };
  review.effortCurrent = true;
  const plan = { kind: 'ready', status: 'simple', errorCode: '', untouched: { count: 0 },
    items: [{ item: { kind: 'entity', op: 'changed', entity: 'Order', id: 'item1' }, answers: [] }],
    merged: { create: [{ kind: 'l1', id: 'Order', path: 'l1/Order.ts', project: '102035' }], regenerateDefs: [], materialize: [], remove: [],
      runAgents: [{ agent: 'agentDefsL1', command: '@@agentDefsL1 fixture' }], abend: [] } };
  // Old list: the preview record has no commandList, so the fixed prefix stays the previous 5.
  const listed = implementationCommands({ merged: plan.merged }, 102035, 'fixture');
  assert.deepEqual(listed.slice(0, 5).map(ref => ref.agent), ['agentNewReleaseL2', 'agentNewReleaseL1', 'agentDefsL1', 'agentNewReleaseL1', 'agentMaterializeL1']);
  assert.equal(listed[3].command, '@@agentNewReleaseL1 fixture /compare');
  const ready = templateText(review.renderPlannedImplementation(plan));
  assert.match(ready, /review\.implementation\.details/);
  assert.match(ready, /agentNewReleaseL2/);
  assert.match(ready, /agentDefsL1/);
  assert.match(ready, /review\.implementation\.waiting/);
  assert.equal(templateText(review.renderPlannedImplementation({ ...plan, kind: 'invalid' })), '');
  review.effortCurrent = false;
  assert.equal(templateText(review.renderPlannedImplementation(plan)), '');
});

test('s3a maintenance preview follows the accepted command list for all, listed and one empty layer', () => {
  const source = structuredClone(require('../fixtures/changeEffort-agendaClinica-regra-anotacao.json')) as ChangeEffortFile;
  const why = `${source.request.items[0].op} ${source.request.items[0].changeId}`;
  const cases: NonNullable<ChangeEffortFile['lists']>[] = [
    { l2: { side: 'l2', all: true, items: [] }, l1: { side: 'l1', all: true, items: [] } },
    { l2: { side: 'l2', all: false, items: [{ item: 'page:appointments', do: 'change', why }] },
      l1: { side: 'l1', all: false, items: [{ item: 'page:appointments', do: 'change', why }] } },
    { l2: { side: 'l2', all: false, items: [{ item: 'page:appointments', do: 'change', why }] },
      l1: { side: 'l1', all: false, items: [] } },
  ];
  for (const lists of cases) {
    const effort: ChangeEffortFile = { ...source, lists };
    const view = buildChangeEffortView({ status: 'ok', path: '', value: effort });
    assert.equal(view.kind, 'ready');
    const review = widget();
    review.version = 'tobe'; review.hasRelease = true; review.effortCurrent = true;
    const accepted = { merged: effort.merged, commandList: 2 as const, layers: layerScopes(effort.lists!) };
    const expected = implementationCommands(accepted, 102035, 'fixture').map(ref => ref.agent);
    const shown = [...templateText(review.renderPlannedImplementation(view)).matchAll(/<span>(agent\w+)<\/span>/gu)].map(match => match[1]);
    assert.deepEqual(shown, expected, JSON.stringify(accepted.layers));
  }

  const initial = widget();
  const initialCommands = implementationCommands({
    initial: { plan: initial.initialPlan, replan: false, promotedAt: '' },
    merged: { create: [], regenerateDefs: [], remove: [], materialize: [], runAgents: [], abend: [] },
  }, 102035, 'fixture');
  const shownInitial = [...templateText(initial.renderPlannedImplementation(buildChangeEffortView({ status: 'missing', path: '' })))
    .matchAll(/<span>(agent\w+)<\/span>/gu)].map(match => match[1]);
  assert.deepEqual(shownInitial, initialCommands.map(ref => ref.agent));
});

test('review task shows reported zero cost and opens only on explicit card click', () => {
  const review = widget();
  review.t = (key: string, values?: { cost?: string }) => values?.cost ? `${key} ${values.cost}` : key;
  review.version = 'tobe'; review.hasRelease = true;
  review.channelRun = { status: 'ready', runId: 'run1', binding: {}, attempt: 1,
    executions: [{ taskId: 'task1', threadId: 'thread1' }] };
  assert.match(templateText(review.renderReviewTask()), /review\.implementation\.taskLoading/);
  review.reviewTask = { PK: 'task1', status: 'done', messageid_created: 'thread1/20261104120000', last_updated: 1,
    iaCompressed: { nextSteps: [{ interaction: { cost: 0, payload: [] }, nextSteps: [] }] } };
  const card = review.renderReviewTask();
  assert.match(templateText(card), /<collab-messages-task-102025/);
  assert.doesNotMatch(templateText(card), /review\.implementation\.taskCost/);
  const events: Event[] = [];
  const previousDispatch = window.dispatchEvent;
  window.dispatchEvent = ((event: Event) => { events.push(event); return true; }) as typeof window.dispatchEvent;
  try {
    review.render();
    assert.equal(events.length, 0);
    (card.values.find((value: unknown) => typeof value === 'function') as () => void)();
    assert.equal(events.length, 1);
  } finally { window.dispatchEvent = previousDispatch; }
  assert.equal(events[0].type, 'thread-open');
});

test('Apply embeds the live task card, follows updates and replaces a retried task', () => {
  const review = widget();
  review.version = 'tobe'; review.hasRelease = true;
  const record: L4ImplementationRecord = { schemaVersion: '2026-10-08-nr-module-implementation-v1', changeId: 'change1', revisionId: 'rev1', acceptedBy: 'reviewer', acceptedAt: '', hashes: { changeEffort: 'hash' },
    merged: { create: [], regenerateDefs: [], materialize: [], remove: [], runAgents: [{ agent: 'agentAddLanguage', command: '@@agentAddLanguage []' }], abend: [] },
    phases: [{ name: 'runAgents:0', agent: 'agentAddLanguage', command: '@@agentAddLanguage []', attempt: 1,
      taskId: 'task1', threadId: 'thread1', messageId: 'thread1/message', status: 'running', startedAt: '' }] };
  review.implementation = record;
  review.data = { ...review.data, changeId: record.changeId, revisionId: record.revisionId };
  review.loadedFor = { project: review.project, moduleName: review.moduleName, version: review.version, data: review.data };
  const task = { PK: 'task1', status: 'in progress', last_updated: 1,
    iaCompressed: { nextSteps: [{ interaction: { cost: 0.08, payload: [] }, nextSteps: [] }] } };
  review.implementationTasks = { 'runAgents:0': task };
  review.implementationTaskChanges = { 'runAgents:0': 1 };
  const running = templateText(review.render());
  assert.match(running, /<collab-messages-task-102025/);
  assert.doesNotMatch(running, /nr-review__task-link/);
  assert.doesNotMatch(running, /<progress/);
  const card = review.renderImplementationTask('runAgents:0');
  assert.equal(card.values.find((value: any) => value?.task)?.task, task);
  const firstChanged = card.values.find((value: any) => value === 'task1:1');
  task.last_updated = 2;
  task.iaCompressed.nextSteps[0].interaction.cost = 0.12;
  review.implementationTaskChanges['runAgents:0'] = 2;
  const updated = review.renderImplementationTask('runAgents:0');
  assert.equal(updated.values.find((value: any) => value?.task)?.task, task);
  assert.equal(updated.values.find((value: any) => value === 'task1:2'), 'task1:2');
  assert.notEqual(firstChanged, 'task1:2');
  assert.equal(updated.values.find((value: any) => value?.task)?.task.iaCompressed.nextSteps[0].interaction.cost, 0.12);
  const previousDispatch = window.dispatchEvent;
  const events: CustomEvent[] = [];
  window.dispatchEvent = ((event: CustomEvent) => { events.push(event); return true; }) as typeof window.dispatchEvent;
  try { (updated.values.find((value: any) => typeof value === 'function') as () => void)(); }
  finally { window.dispatchEvent = previousDispatch; }
  assert.equal(events[0].type, 'thread-open');
  assert.deepEqual(events[0].detail, { threadId: 'thread1', taskId: 'task1' });
  record.phases[0].taskId = 'task2';
  assert.match(templateText(review.renderImplementationTask('runAgents:0')), /review\.implementation\.taskLoading/);
  review.implementationTasks = { 'runAgents:0': { ...task, PK: 'task2' } };
  assert.match(templateText(review.renderImplementationTask('runAgents:0')), /<collab-messages-task-102025/);
  record.phases[0].status = 'done';
  const complete = templateText(review.render());
  assert.match(complete, /review\.implementation\.completedBody/);
  assert.doesNotMatch(complete.slice(complete.indexOf('nr-review__implementation')), /<progress/);
});

test('Apply mounts the card when the running phase receives its persisted task ID', () => {
  const review = widget();
  review.version = 'tobe';
  // Old record: no commandList; the running phase still names the previous agent.
  const phase = { name: 'runAgents:0', agent: 'agentNewReleaseL2', command: '@@agentNewReleaseL2 fixture',
    attempt: 1, taskId: '', threadId: 'thread1', messageId: 'thread1/message1', status: 'running', startedAt: '' } as const;
  const record: L4ImplementationRecord = { schemaVersion: '2026-10-08-nr-module-implementation-v1',
    changeId: 'change1', revisionId: 'rev1', acceptedBy: 'reviewer', acceptedAt: '', hashes: {},
    merged: { create: [], regenerateDefs: [], materialize: [], remove: [], runAgents: [], abend: [] },
    phases: [phase] };
  review.implementation = record;
  review.data = { ...review.data, changeId: record.changeId, revisionId: record.revisionId };
  assert.match(templateText(review.renderImplementationTask('runAgents:0')), /review\.implementation\.starting/);
  review.implementationTasks = { 'runAgents:0': { PK: 'early', status: 'in progress', last_updated: 1 } };
  review.rememberImplementationPhase(review.project, review.moduleName, { ...phase, taskId: 'early' });
  assert.notEqual(review.implementation, record);
  assert.match(templateText(review.renderImplementationTask('runAgents:0')), /<collab-messages-task-102025/);
  assert.equal(review.implementation.phases[0].status, 'running');
});

test('task card waits for persisted snapshots and keeps the newest one after reload', async () => {
  const review = widget();
  let releaseFirst!: () => void;
  const firstWrite = new Promise<void>(resolve => { releaseFirst = resolve; });
  const persisted: string[] = [];
  const store = async (task: { PK: string; status: string }) => {
    persisted.push(`${task.PK}:${task.status}`);
    if (task.status === 'in progress') await firstWrite;
  };
  const running = { PK: '20261103185746.1001', status: 'in progress', last_updated: 1 };
  const done = { ...running, status: 'done', last_updated: 2 };
  const first = review.rememberImplementationTask('runAgents:0', running, review.loadToken, store);
  const second = review.rememberImplementationTask('runAgents:0', done, review.loadToken, store);
  await Promise.resolve();
  assert.equal(review.implementationTasks['runAgents:0'], undefined);
  releaseFirst();
  await Promise.all([first, second]);
  assert.deepEqual(persisted, [`${running.PK}:in progress`, `${running.PK}:done`]);
  assert.equal(review.implementationTasks['runAgents:0'], done);
});

for (const language of ['en', 'pt']) test(`menu closing receipt is localized in ${language} without changing other report lines`, async () => {
  const { createNewReleaseTranslator, loadNewReleaseMessages } = await import('../../helpers/i18n.js');
  const review = widget();
  review.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, language));
  const notes = [
    ['removed', 'removed'], ['kept: absent', 'absent'],
    ['kept: finalize70 not approved', 'notApproved'], ['kept: l1 incomplete', 'incomplete'],
    ['kept: delete left the file', 'deleteFailed'], ['kept: EACCES: /pool/menu.json', 'technicalError'],
  ];
  for (const [note, key] of notes) {
    const body = 'Agent result\r\nmenu.json removed\r\nOther evidence';
    const report = `${body}\r\nmenu.json ${note}\r\n`;
    const translated = review.t(`review.implementation.menu.${key}`, { reason: 'EACCES: /pool/menu.json' });
    assert.equal(review.implementationReport(report), `${body}\r\n${translated}\r\n`);
    for (const complete of [false, true]) {
      const f = setup();
      const record = await applyInitialReview(f.input, f.dependencies);
      record.phases = [{ name: 'runAgents:0', agent: 'agentDefsL2', command: '', attempt: 1, taskId: '1', threadId: 'thread', messageId: 'message', status: 'done', startedAt: '', report }];
      review.implementation = record;
      review.hasImplementation = () => true;
      review.implementationComplete = () => complete;
      const output = templateText(review.renderImplementation('top'));
      assert.ok(output.includes(`${body}\r\n${translated}\r\n`));
      assert.equal(record.phases[0].report, report);
    }
  }
  for (const report of ['plain report', 'menu.json kept: absent\nmore evidence', 'prefix menu.json removed', '']) {
    assert.equal(review.implementationReport(report), report);
  }
});


test('task polling backs off, pauses manual checks, resumes on updates and resets by task', () => {
  const observe = reviewModule.observeImplementationTask;
  const now = 1800000000000;
  let polling = observe(null, 'task1', now, 'in progress', '', now);
  const intervals = [polling.interval];
  for (let index = 0; index < 6; index++) {
    polling = observe(polling, 'task1', now, 'in progress', '', now + index * 30000);
    intervals.push(polling.interval);
  }
  assert.deepEqual(intervals, [1500, 3000, 6000, 12000, 24000, 30000, 30000]);
  polling = observe(polling, 'task1', now, 'in progress', '', now + 600000);
  assert.equal(polling.paused, true);
  polling = observe(polling, 'task1', now, 'in progress', '', now + 610000);
  assert.equal(polling.paused, true);
  polling = observe(polling, 'task1', now + 610000, 'in progress', '', now + 610000);
  assert.equal(polling.paused, false);
  assert.equal(polling.interval, 1500);
  assert.equal(observe(polling, 'task1', now, 'done', '', now + 620000).paused, false);
  polling = observe(polling, 'task2', now + 620000, 'in progress', '', now + 620000);
  assert.equal(polling.taskId, 'task2');
  assert.equal(polling.interval, 1500);
  assert.equal(polling.paused, false);
  assert.equal(observe(null, 'old', now - 3600000, 'in progress', '', now).paused, true);
  assert.equal(observe(null, 'invalid', NaN, 'in progress', new Date(now - 600000).toISOString(), now).paused, true);
  const fallback = observe(null, 'invalid', 0, 'in progress', '', now);
  assert.equal(observe(fallback, 'invalid', 0, 'in progress', '', now + 600000).paused, true);
});


test('Apply stops timers after a stale snapshot, manual check stays single and done closes', async () => {
  const review = widget();
  review.t = (key: string, args?: { status?: string }) => args?.status ? `${key}:${args.status}` : key;
  const now = Date.now();
  let snapshotTime = now - 3600000;
  let done = false;
  let calls = 0;
  let finalized = 0;
  const timers: number[] = [];
  review.implementationContextCurrent = () => true;
  review.implementationPending = () => !done;
  review.implementationComplete = () => done;
  review.finalizeImplementation = async () => { finalized++; };
  review.data = { changeId: 'change1' };
  review.implementationRunner = { runNext: async () => {
    calls++;
    review.implementationPolling = reviewModule.observeImplementationTask(review.implementationPolling,
      'task1', snapshotTime, done ? 'done' : 'in progress', '', now);
    return { changeId: 'change1', phases: [{ name: 'runAgents:0', status: done ? 'done' : 'running', taskId: 'task1' }] };
  } };
  const setTimer = window.setTimeout;
  const clearTimer = window.clearTimeout;
  window.setTimeout = ((_callback: () => void, delay: number) => { timers.push(delay); return 1; }) as typeof window.setTimeout;
  window.clearTimeout = (() => undefined) as typeof window.clearTimeout;
  try {
    await review.advanceImplementation();
    assert.equal(calls, 1);
    assert.deepEqual(timers, []);
    review.hasImplementation = () => true;
    review.implementation = { merged: { create: [], regenerateDefs: [], remove: [], materialize: [], runAgents: [], abend: [] }, phases: [] };
    review.implementationComplete = () => false;
    const panel = review.renderImplementation('top');
    assert.match(templateText(panel), /review.implementation.pollingPaused/);
    assert.match(templateText(panel), /review.implementation.checkNow/);
    const manual = panel.values.flatMap((value: any) => value?.values ?? []).find((value: any) => typeof value === 'function');
    assert.equal(typeof manual, 'function');
    await manual();
    assert.equal(calls, 2);
    assert.equal(review.implementation.phases[0].status, 'running');
    assert.match(review.implementationCheckFeedback, /review.implementation.checked/);
    assert.match(review.implementationCheckFeedback, /review.implementation.updated/);
    assert.deepEqual(timers, []);
    snapshotTime = now;
    await manual();
    assert.equal(calls, 3);
    assert.match(review.implementationCheckFeedback, /review.implementation.updated/);
    assert.deepEqual(timers, [1500]);
    done = true;
    review.implementationPending = () => review.implementation.phases[0].status !== 'done';
    review.implementationComplete = () => review.implementation.phases[0].status === 'done';
    review.implementationPolling = { ...review.implementationPolling, paused: true };
    await manual();
    assert.equal(calls, 4);
    assert.equal(review.implementation.phases[0].status, 'done');
    assert.equal(finalized, 0);
    await review.finalizeImplementation();
    assert.equal(finalized, 1);
    assert.deepEqual(timers, [1500]);
  } finally {
    window.setTimeout = setTimer;
    window.clearTimeout = clearTimer;
  }
});

function failedImplementationWidget() {
  const review = widget();
  review.version = 'tobe';
  const f = setup();
  review.implementation = {
    changeId: 'change1', revisionId: 'rev1',
    initial: { plan: f.plan, replan: false },
    merged: { create: [], regenerateDefs: [], materialize: [], remove: [], runAgents: [], abend: [] },
    phases: [{ name: 'runAgents:0', status: 'failed', attempt: 1, error: 'refused: broken page' }],
  };
  review.data = { ...review.data, changeId: 'change1', revisionId: 'rev1' };
  review.loadedFor = { project: review.project, moduleName: review.moduleName, version: review.version, data: review.data };
  return review;
}

function discardClick(review: Record<string, any>): () => Promise<void> {
  function find(value: any): (() => Promise<void>) | undefined {
    if (value?.strings) {
      if (value.strings.join('').includes('@click=') && value.values.some((item: unknown) => item === 'review.implementation.discardModule')) {
        return value.values.find((item: unknown) => typeof item === 'function');
      }
      for (const item of value.values) { const found = find(item); if (found) return found; }
    }
    if (Array.isArray(value)) for (const item of value) { const found = find(item); if (found) return found; }
    return undefined;
  }
  const click = find(review.renderImplementation('top'));
  assert.ok(click, 'failed phase renders the discard button with its handler');
  return click;
}

test('mr51 failed phase discard button confirms, calls Studio once and reloads the published context', async () => {
  const review = failedImplementationWidget();
  const record = review.implementation;
  const calls: unknown[] = [];
  let finish!: () => void;
  const pending = new Promise<void>(resolve => { finish = resolve; });
  review.discardModule = async (...args: unknown[]) => { calls.push(args); await pending; };
  const prior = window.confirm;
  window.confirm = text => { calls.push(text); return true; };
  const onReload = (event: Event) => { calls.push((event as CustomEvent).detail); };
  const previousDispatch = window.dispatchEvent;
  window.dispatchEvent = event => { if (event.type === 'nr-tobe-updated') onReload(event); return true; };
  try {
    assert.match(templateText(review.renderImplementation('top')), /refused: broken page/);
    const click = discardClick(review);
    const running = click();
    assert.equal(review.discardBusy, true);
    await click();
    assert.deepEqual(calls, ['review.implementation.discardConfirm', [102035, 'fixture']]);
    finish(); await running;
    assert.deepEqual(calls.at(-1), { project: 102035, moduleName: 'fixture', version: 'asis' });
    assert.equal(review.discardBusy, false);
    assert.equal(review.implementation, record, 'the in-memory implementation is unchanged before the context owner handles the reload');
    review.implementation.phases[0].status = 'done';
    assert.doesNotMatch(templateText(review.renderImplementation('top')), /review.implementation.discardModule/);
  } finally { window.confirm = prior; window.dispatchEvent = previousDispatch; }
});

test('mr51 canceled or failed Studio discard never announces success and preserves the phase error', async () => {
  const review = failedImplementationWidget();
  const prior = window.confirm;
  const events: Event[] = [];
  const onReload = (event: Event) => { events.push(event); };
  const previousDispatch = window.dispatchEvent;
  window.dispatchEvent = event => { if (event.type === 'nr-tobe-updated') onReload(event); return true; };
  let calls = 0;
  review.discardModule = async () => { calls++; throw new Error('draft.not_owner'); };
  try {
    window.confirm = () => false;
    await discardClick(review)();
    assert.equal(calls, 0);
    window.confirm = () => true;
    const { createNewReleaseTranslator, loadNewReleaseMessages } = await import('../../helpers/i18n.js');
    review.t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, 'pt'));
    await review.discardFailedModule();
    assert.equal(calls, 1);
    assert.equal(events.length, 0);
    assert.equal(review.discardBusy, false);
    assert.match(templateText(review.renderImplementation('top')), /Você não é o dono deste rascunho/);
    assert.match(templateText(review.renderImplementation('top')), /refused: broken page/);
    assert.equal(review.implementationRestored, false);
  } finally { window.confirm = prior; window.dispatchEvent = previousDispatch; }
});

test('mr51 completed discard announces its captured module even after switching version', async () => {
  const review = failedImplementationWidget();
  const prior = window.confirm;
  const previousDispatch = window.dispatchEvent;
  const events: Event[] = [];
  window.confirm = () => true;
  window.dispatchEvent = event => { events.push(event); return true; };
  review.discardModule = async () => { review.version = 'release:old'; };
  try {
    await review.discardFailedModule();
    assert.equal(events.length, 1);
    assert.deepEqual((events[0] as CustomEvent).detail, { project: 102035, moduleName: 'fixture', version: 'asis' });
    assert.equal(review.discardBusy, false);
  } finally { window.confirm = prior; window.dispatchEvent = previousDispatch; }
});

test('mr51 loading another context clears its previous discard error', async () => {
  const review = failedImplementationWidget();
  review.discardError = 'previous discard failure';
  review.moduleName = '';
  await review.load();
  assert.equal(review.discardError, '');
});

test('mr51 a pending discard disables and rejects phase retry', async () => {
  const review = failedImplementationWidget();
  Object.defineProperty(review, 'isConnected', { value: true });
  review.implementation.phases[0].podeTentarDeNovo = true;
  let retries = 0;
  review.implementationRunner = { retryPhase: async () => { retries++; throw new Error('Unexpected retry'); } };
  let finish!: () => void;
  const pending = new Promise<void>(resolve => { finish = resolve; });
  review.discardModule = async () => pending;
  const prior = window.confirm;
  const previousDispatch = window.dispatchEvent;
  window.confirm = () => true;
  window.dispatchEvent = () => true;
  function retryDisabled(value: any): boolean | undefined {
    if (value?.strings) {
      if (value.strings.some((part: string) => part.includes('nr-review__implementation-retry'))) return value.values[0];
      for (const item of value.values) { const found = retryDisabled(item); if (found !== undefined) return found; }
    }
    if (Array.isArray(value)) for (const item of value) { const found = retryDisabled(item); if (found !== undefined) return found; }
    return undefined;
  }
  try {
    assert.equal(retryDisabled(review.renderImplementation('top')), false);
    const discarding = review.discardFailedModule();
    assert.equal(review.discardBusy, true);
    assert.equal(retryDisabled(review.renderImplementation('top')), true);
    await review.advanceImplementation(review.loadToken, 'runAgents:0');
    await review.runImplementation(review.loadToken, 'runAgents:0');
    assert.equal(retries, 0);
    assert.equal(review.implementationFlight, null);
    finish(); await discarding;
  } finally { finish(); window.confirm = prior; window.dispatchEvent = previousDispatch; }
});

const { readReviewRunLink, saveReviewRunLink } = require('../../helpers/reviewRunWorker.ts') as typeof import('../../helpers/reviewRunWorker.ts');

function reviewRunFixture(status: 'queued' | 'ready' = 'queued', runId = 'run-real') {
  return {
    runId, status, attempt: 1,
    binding: {
      userId: 'reviewer', project: 102035, moduleName: 'fixture', changeId: 'change1',
      inputRevisionId: 'rev1', inputSnapshotHash: 'sha256:abc', baseId: 'base1',
      requestRevision: 1, requestHash: 'sha256:req', runId,
      inputRevisionNumber: 1, originalL4Path: 'original', temporaryL4Path: 'temporary', request: 'saved request',
    },
    executions: [], candidateResult: null, plannerArtifacts: [], errorCode: null, createdAt: '', updatedAt: '',
  };
}

function calculateReview() {
  const review = widget();
  review.version = 'tobe';
  review.hasRelease = true;
  review.initialPlan = null;
  review.request = 'saved request';
  review.data = { ...review.data, changeId: 'change1', revisionId: 'rev1', resultCurrent: false, sealedRevision: { manifest: { revisionId: 'rev1' } } };
  review.loadedFor = { project: review.project, moduleName: review.moduleName, version: review.version, data: review.data };
  const prepared = { input: {
    userId: 'reviewer', project: 102035, moduleName: 'fixture', changeId: 'change1', inputRevisionId: 'rev1',
    inputSnapshotHash: 'sha256:abc', baseId: 'base1', requestRevision: 1, requestHash: 'sha256:req', request: 'saved request',
  }, userId: 'reviewer' };
  review.prepareStartInput = async () => prepared;
  return review;
}

test('s4b3b2 start binds the real run before the worker and keeps the link when binding fails', async () => {
  const review = calculateReview();
  const run = reviewRunFixture();
  const order: string[] = [];
  let writes = 0;
  review.startReview = async () => { order.push('start'); return run; };
  review.driveWorker = async () => { order.push('drive'); };
  review.bindImproveReview = async (identity: { runId: string; inputRevisionId: string }) => {
    order.push('bind');
    writes += 1;
    const link = readReviewRunLink({ project: 102035, moduleName: 'fixture', changeId: 'change1', inputRevisionId: 'rev1' });
    assert.equal(link?.runId, run.runId);
    assert.equal(identity.runId, run.runId);
    assert.equal(identity.inputRevisionId, run.binding.inputRevisionId);
    return { status: 'bound', binding: { runId: run.runId } };
  };
  await review.runReviewPrimaryAction();
  assert.deepEqual(order, ['start', 'bind', 'drive']);
  assert.equal(review.channelRun.runId, run.runId);
  assert.equal(writes, 1);

  const blocked = calculateReview();
  let driven = 0;
  blocked.startReview = async () => run;
  blocked.driveWorker = async () => { driven++; };
  blocked.bindImproveReview = async () => { throw new Error('improve review seal missing'); };
  await blocked.runReviewPrimaryAction();
  assert.equal(driven, 0);
  assert.equal(blocked.channelRun, null);
  assert.equal(blocked.actionError, 'review.run.error.generic');
  assert.equal(readReviewRunLink({ project: 102035, moduleName: 'fixture', changeId: 'change1', inputRevisionId: 'rev1' })?.runId, run.runId);

  const manual = calculateReview();
  const steps: string[] = [];
  manual.startReview = async () => run;
  manual.driveWorker = async () => { steps.push('drive'); };
  manual.bindImproveReview = async () => { steps.push('common'); return { status: 'common' }; };
  await manual.runReviewPrimaryAction();
  assert.deepEqual(steps, ['common', 'drive']);
});

test('s4b3b2 reload binds before resume or result, replays, and ignores a stale module', async () => {
  const review = calculateReview();
  const run = reviewRunFixture('queued');
  saveReviewRunLink({ ...run.binding, runId: run.runId });
  const order: string[] = [];
  review.observeReview = async () => { order.push('observe'); return run; };
  review.driveWorker = async () => { order.push('drive'); };
  review.loadCandidateArtifacts = async () => { order.push('result'); };
  review.bindImproveReview = async (identity: { runId: string }) => {
    order.push('bind');
    assert.equal(identity.runId, run.runId);
    return { status: 'bound', binding: { runId: run.runId } };
  };
  const context = { project: 102035, moduleName: 'fixture', version: 'tobe' as const, data: review.data };
  await review.loadChannelRun(context, review.loadToken);
  await review.loadChannelRun(context, review.loadToken);
  assert.deepEqual(order, ['observe', 'bind', 'drive', 'observe', 'bind', 'drive']);

  const ready = calculateReview();
  const readyRun = reviewRunFixture('ready', 'run-ready');
  saveReviewRunLink({ ...readyRun.binding, runId: readyRun.runId });
  const readyOrder: string[] = [];
  ready.observeReview = async () => readyRun;
  ready.driveWorker = async () => { readyOrder.push('drive'); };
  ready.loadCandidateArtifacts = async () => { readyOrder.push('result'); };
  ready.bindImproveReview = async () => { readyOrder.push('bind'); return { status: 'common' }; };
  await ready.loadChannelRun(context, ready.loadToken);
  assert.deepEqual(readyOrder, ['bind', 'result']);

  const stale = calculateReview();
  saveReviewRunLink({ ...run.binding, runId: run.runId });
  let projected = 0;
  const token = stale.loadToken;
  stale.observeReview = async () => run;
  stale.driveWorker = async () => { projected++; };
  stale.loadCandidateArtifacts = async () => { projected++; };
  stale.bindImproveReview = async () => {
    stale.loadToken += 1;
    stale.moduleName = 'other-module';
    return { status: 'bound', binding: { runId: run.runId } };
  };
  await stale.loadChannelRun(context, token);
  assert.equal(projected, 0);
  assert.equal(stale.channelRun, null);
  assert.equal(stale.reviewRunLoadError, '');
});

const OUTPUT_HEX = 'a'.repeat(32);
const OUTPUT_REVISION = `review-${OUTPUT_HEX}`;

function readyCalculatedRun() {
  const run = reviewRunFixture('ready', 'run-ready');
  run.candidateResult = { manifest: { runId: `result-${OUTPUT_HEX}`, status: 'completed' } };
  return run;
}

function withEmptyStor(run: () => Promise<void>): Promise<void> {
  const stor = (globalThis as { mls: { stor: { files?: Record<string, unknown>; getKeyToFile?: (file: unknown) => string } } }).mls.stor;
  const previousFiles = stor.files;
  const previousKey = stor.getKeyToFile;
  stor.files = {};
  stor.getKeyToFile = () => 'missing';
  return run().finally(() => {
    stor.files = previousFiles;
    stor.getKeyToFile = previousKey;
  });
}

function calculatedHarness() {
  const review = calculateReview();
  const order: string[] = [];
  const receipts: unknown[] = [];
  const receipt = { outputRevisionId: OUTPUT_REVISION, resultId: 'result-1' };
  const controls: { binding: unknown; gate: boolean; adoptError: Error | null; recordError: Error | null } = {
    binding: { requestRevisionId: 'rev0' }, gate: true, adoptError: null, recordError: null,
  };
  review.readReviewGate = async () => { order.push('gate'); return { pipelineComplete: controls.gate }; };
  review.adoptReviewResult = async () => {
    order.push('adopt');
    if (controls.adoptError) throw controls.adoptError;
  };
  review.readImproveBinding = async () => { order.push('binding'); return controls.binding; };
  review.recordImproveCalculated = async (ref: { runId: string }, run: { runId: string }) => {
    order.push('calculated');
    assert.equal(ref.runId, run.runId);
    assert.equal(ref.inputRevisionId, 'rev1');
    if (controls.recordError) throw controls.recordError;
    receipts.push(receipt);
    return receipt;
  };
  return { review, order, receipts, controls, receipt };
}

test('s4b3b3 records calculated after the gate and adoption, and skips a manual run', async () => {
  const events: string[] = [];
  const previous = window.dispatchEvent;
  window.dispatchEvent = ((event: Event) => { events.push(event.type); return true; }) as typeof window.dispatchEvent;
  try {
    await withEmptyStor(async () => {
    const fresh = calculatedHarness();
    await fresh.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', fresh.review.loadToken);
    assert.deepEqual(fresh.order, ['gate', 'adopt', 'binding', 'calculated']);
    assert.deepEqual(events, ['nr-tobe-updated']);
    assert.equal(fresh.receipts[0], fresh.receipt);

    events.length = 0;
    const manual = calculatedHarness();
    manual.controls.binding = null;
    await manual.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', manual.review.loadToken);
    assert.deepEqual(manual.order, ['gate', 'adopt', 'binding']);
    assert.deepEqual(events, ['nr-tobe-updated']);

    events.length = 0;
    const blocked = calculatedHarness();
    blocked.controls.gate = false;
    await blocked.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', blocked.review.loadToken);
    assert.deepEqual(blocked.order, ['gate']);
    assert.deepEqual(events, []);

    const failedAdopt = calculatedHarness();
    failedAdopt.controls.adoptError = new Error('l4.adopt_failed');
    await assert.rejects(
      failedAdopt.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', failedAdopt.review.loadToken),
      /l4\.adopt_failed/,
    );
    assert.deepEqual(failedAdopt.order, ['gate', 'adopt']);

    const stale = calculatedHarness();
    stale.controls.adoptError = new Error('l4.result_stale');
    await stale.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', stale.review.loadToken);
    assert.deepEqual(stale.order, ['gate', 'adopt']);
    await stale.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', stale.review.loadToken);
    assert.deepEqual(stale.order, ['gate', 'adopt']);
    });
  } finally { window.dispatchEvent = previous; }
});

test('s4b3b3 retries a failed receipt without a second adoption and replays the adopted result', async () => {
  const events: string[] = [];
  const previous = window.dispatchEvent;
  window.dispatchEvent = ((event: Event) => { events.push(event.type); return true; }) as typeof window.dispatchEvent;
  try {
    await withEmptyStor(async () => {
    const failed = calculatedHarness();
    failed.controls.recordError = new Error('improve round calculation conflict');
    await assert.rejects(
      failed.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', failed.review.loadToken),
      /calculation conflict/,
    );
    assert.deepEqual(events, []);
    assert.deepEqual(failed.order, ['gate', 'adopt', 'binding', 'calculated']);
    failed.controls.recordError = null;
    await failed.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', failed.review.loadToken);
    assert.deepEqual(failed.order, ['gate', 'adopt', 'binding', 'calculated', 'gate', 'binding', 'calculated']);
    assert.deepEqual(events, ['nr-tobe-updated']);

    events.length = 0;
    const resumed = calculatedHarness();
    resumed.review.data = { ...resumed.review.data, revisionId: OUTPUT_REVISION, resultCurrent: true };
    await resumed.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', resumed.review.loadToken);
    await resumed.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', resumed.review.loadToken);
    assert.deepEqual(resumed.order, ['gate', 'binding', 'calculated', 'gate', 'binding', 'calculated']);
    assert.equal(resumed.receipts[0], resumed.receipts[1]);
    assert.deepEqual(events, []);
    });
  } finally { window.dispatchEvent = previous; }
});

const SEALED_REQUEST = 'SEALED REQUEST\nproposal frozen at calculation';
const CURRENT_PROPOSAL = 'CURRENT STORE PROPOSAL after reanalysis';

function sealedRequest(ids: string[], patch: Record<string, unknown> = {}) {
  return {
    ref: { project: 102035, moduleName: 'fixture', changeId: 'change1', requestRevisionId: 'rev-request' },
    baseRevision: 'base1',
    selectedIds: [...ids],
    requestHash: 'sha256:req',
    request: SEALED_REQUEST,
    ...patch,
  };
}

function frozenRound(ids: string[], verdict: Record<string, unknown> | null = null, outputRevisionId = OUTPUT_REVISION) {
  return {
    binding: { selectedIds: ids, baseRevision: 'base1', requestHash: 'sha256:req', requestRevisionId: 'rev-request' },
    calculation: { outputRevisionId, baseRevision: 'base1', requestHash: 'sha256:req', resultId: 'result-1' },
    verdict: verdict && {
      baseRevision: 'base1', requestHash: 'sha256:req', outputRevisionId, resultId: 'result-1',
      decisionId: 'prior-decision', occurredAt: '2026-01-01T00:00:00.000Z', actorId: 'prior-actor', origin: 'human',
      ...verdict,
    },
  };
}

function showSealed(review: Record<string, any>, ids: string[], patch: Record<string, unknown> = {}) {
  review.readImproveRequest = async (ref: { project: number; moduleName: string; changeId: string; requestRevisionId: string }) => {
    assert.equal(ref.project, 102035);
    assert.equal(ref.moduleName, 'fixture');
    assert.equal(ref.changeId, 'change1');
    assert.equal(ref.requestRevisionId, 'rev-request');
    return sealedRequest(ids, patch);
  };
}

function continueReady(review: Record<string, any>) {
  review.version = 'tobe';
  review.effortCurrent = true;
  review.changeEffortRead = { status: 'ok', path: 'x', value: {} };
  review.canImplement = () => true;
  review.channelRun = readyCalculatedRun();
  review.data = { ...review.data, revisionId: OUTPUT_REVISION, resultCurrent: true };
  review.loadedFor = { project: review.project, moduleName: review.moduleName, version: review.version, data: review.data };
}

test('s4b3c1 shows the frozen calculated batch and keeps continue disabled until a verdict exists', async () => {
  const previousDispatch = window.dispatchEvent;
  window.dispatchEvent = (() => true) as typeof window.dispatchEvent;
  try {
  await withEmptyStor(async () => {
    const shown = calculatedHarness();
    shown.review.readImproveRoundState = async () => frozenRound(['b', 'a']);
    showSealed(shown.review, ['b', 'a']);
    await shown.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', shown.review.loadToken);
    assert.deepEqual(shown.review.improveLot, ['b', 'a']);
    assert.equal(shown.review.improveSealedRequest, SEALED_REQUEST);
    assert.equal(shown.review.improveVerdictKey, 'review.improveLot.verdict.pending');
    const pendingText = templateText(shown.review.render());
    assert.equal(pendingText.includes(SEALED_REQUEST), true);
    assert.equal(pendingText.includes('<li>b</li>'), true);
    assert.equal(pendingText.includes('<li>a</li>'), true);
    assert.equal(pendingText.includes(CURRENT_PROPOSAL), false);
    continueReady(shown.review);
    const pending = shown.review.actionPresentation(shown.review.view(), true);
    assert.equal(pending.kind, 'continue');
    assert.equal(pending.disabled, false);
    assert.equal(pending.labelKey, 'review.improveLot.approveAndApply');
    assert.equal(templateText(shown.review.render()).includes('review.improveLot.reject'), true);

    const missing = calculatedHarness();
    missing.review.readImproveRoundState = async () => frozenRound(['b', 'a']);
    missing.review.readImproveRequest = async () => null;
    await missing.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', missing.review.loadToken);
    assert.equal(missing.review.improveLot, null);
    assert.equal(missing.review.improveSealedRequest, '');
    assert.equal(missing.review.improveLotError, 'review.improveLot.incomplete');
    const missingText = templateText(missing.review.render());
    assert.equal(missingText.includes(SEALED_REQUEST), false);
    assert.equal(missingText.includes(CURRENT_PROPOSAL), false);
    continueReady(missing.review);
    const blocked = missing.review.actionPresentation(missing.review.view(), true);
    assert.equal(blocked.disabled, true);

    const resumed = calculatedHarness();
    let roundReads = 0;
    resumed.review.readImproveRoundState = async () => {
      roundReads += 1;
      return frozenRound(['a'], { approvedIds: ['a'], rejectedIds: [] });
    };
    showSealed(resumed.review, ['a']);
    resumed.review.data = { ...resumed.review.data, revisionId: OUTPUT_REVISION, resultCurrent: true };
    await resumed.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', resumed.review.loadToken);
    await resumed.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', resumed.review.loadToken);
    assert.equal(roundReads, 2);
    assert.equal(resumed.review.improveVerdictKey, 'review.improveLot.verdict.approved');
    continueReady(resumed.review);
    assert.equal(resumed.review.actionPresentation(resumed.review.view(), true).disabled, false);

    const moved = calculatedHarness();
    const token = moved.review.loadToken;
    moved.review.readImproveRoundState = async () => frozenRound(['a']);
    moved.review.readImproveRequest = async () => {
      moved.review.loadToken += 1;
      moved.review.moduleName = 'other-module';
      return sealedRequest(['a'], { request: 'Foreign proposal' });
    };
    await moved.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', token);
    assert.equal(moved.review.improveLot, null);
    assert.equal(moved.review.improveLotError, '');
    assert.equal(templateText(moved.review.render()).includes('Foreign'), false);

    const manual = calculatedHarness();
    manual.controls.binding = null;
    let roundReadsOnManual = 0;
    manual.review.readImproveRoundState = async () => { roundReadsOnManual += 1; return frozenRound(['a']); };
    await manual.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', manual.review.loadToken);
    continueReady(manual.review);
    assert.equal(roundReadsOnManual, 0);
    assert.equal(manual.review.improveLot, null);
    assert.equal(manual.review.improveLotError, '');
    assert.equal(manual.review.actionPresentation(manual.review.view(), true).disabled, false);
  });
  } finally { window.dispatchEvent = previousDispatch; }
});

test('s4b3c1a keeps the sealed request when the same id is reanalyzed and blocks a divergent binding', async () => {
  const previousDispatch = window.dispatchEvent;
  window.dispatchEvent = (() => true) as typeof window.dispatchEvent;
  try {
  await withEmptyStor(async () => {
    const shown = calculatedHarness();
    let reads = 0;
    shown.review.readImproveRoundState = async () => frozenRound(['a'], { approvedIds: ['a'], rejectedIds: [] });
    shown.review.readImproveRequest = async () => {
      reads += 1;
      return sealedRequest(['a']);
    };
    shown.review.data = { ...shown.review.data, revisionId: OUTPUT_REVISION, resultCurrent: true };
    await shown.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', shown.review.loadToken);
    const first = shown.review.improveSealedRequest;
    await shown.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', shown.review.loadToken);
    assert.equal(reads, 2);
    assert.equal(shown.review.improveSealedRequest, first);
    assert.equal(shown.review.improveSealedRequest, SEALED_REQUEST);
    assert.deepEqual(shown.review.improveLot, ['a']);
    const text = templateText(shown.review.render());
    assert.equal(text.includes(SEALED_REQUEST), true);
    assert.equal(text.includes(CURRENT_PROPOSAL), false);
    continueReady(shown.review);
    assert.equal(shown.review.actionPresentation(shown.review.view(), true).disabled, false);

    const cases: { label: string; request: () => Promise<unknown> | unknown }[] = [
      { label: 'missing', request: () => null },
      { label: 'throw', request: () => { throw new Error('improve request unreadable'); } },
      { label: 'hash', request: () => sealedRequest(['a'], { requestHash: 'sha256:other' }) },
      { label: 'base', request: () => sealedRequest(['a'], { baseRevision: 'base-other' }) },
      { label: 'ids', request: () => sealedRequest(['other']) },
      { label: 'ref', request: () => sealedRequest(['a'], { ref: { project: 102035, moduleName: 'fixture', changeId: 'change1', requestRevisionId: 'rev-other' } }) },
      { label: 'empty', request: () => sealedRequest(['a'], { request: '' }) },
    ];
    for (const item of cases) {
      const blocked = calculatedHarness();
      blocked.review.readImproveRoundState = async () => frozenRound(['a'], { approvedIds: ['a'], rejectedIds: [] });
      blocked.review.readImproveRequest = async () => item.request();
      await blocked.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', blocked.review.loadToken);
      continueReady(blocked.review);
      assert.equal(blocked.review.improveLot, null, item.label);
      assert.equal(blocked.review.improveSealedRequest, '', item.label);
      assert.equal(blocked.review.improveLotError, 'review.improveLot.incomplete', item.label);
      assert.equal(templateText(blocked.review.render()).includes(CURRENT_PROPOSAL), false, item.label);
      const action = blocked.review.actionPresentation(blocked.review.view(), true);
      assert.equal(action.disabled, true, item.label);
      assert.equal(action.descriptionKey, 'review.improveLot.incomplete', item.label);
    }

    const manual = calculatedHarness();
    manual.controls.binding = null;
    let requestReads = 0;
    manual.review.readImproveRequest = async () => { requestReads += 1; return sealedRequest(['a']); };
    await manual.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', manual.review.loadToken);
    continueReady(manual.review);
    assert.equal(requestReads, 0);
    assert.equal(manual.review.improveApplyClass, 'manual');
    assert.equal(manual.review.improveSealedRequest, '');
    assert.equal(manual.review.actionPresentation(manual.review.view(), true).disabled, false);
  });
  } finally { window.dispatchEvent = previousDispatch; }
});

test('s4b3c1 blocks rejected and partial verdicts and keeps the previous batch off a new review', async () => {
  const previousDispatch = window.dispatchEvent;
  window.dispatchEvent = (() => true) as typeof window.dispatchEvent;
  try {
  await withEmptyStor(async () => {
    const rejected = calculatedHarness();
    rejected.review.readImproveRoundState = async () => frozenRound(['a', 'b'], { approvedIds: [], rejectedIds: ['b', 'a'] });
    showSealed(rejected.review, ['a', 'b']);
    await rejected.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', rejected.review.loadToken);
    continueReady(rejected.review);
    assert.equal(rejected.review.improveVerdictKey, 'review.improveLot.verdict.rejected');
    assert.equal(templateText(rejected.review.render()).includes(SEALED_REQUEST), true);
    const rejectedAction = rejected.review.actionPresentation(rejected.review.view(), true);
    assert.equal(rejectedAction.disabled, true);
    assert.equal(rejectedAction.descriptionKey, 'review.improveLot.notApproved');

    const partial = calculatedHarness();
    partial.review.readImproveRoundState = async () => frozenRound(['a', 'b'], { approvedIds: ['a'], rejectedIds: ['b'] });
    showSealed(partial.review, ['a', 'b']);
    await partial.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', partial.review.loadToken);
    continueReady(partial.review);
    assert.equal(partial.review.improveVerdictKey, 'review.improveLot.verdict.recorded');
    assert.equal(templateText(partial.review.render()).includes(SEALED_REQUEST), true);
    const partialAction = partial.review.actionPresentation(partial.review.view(), true);
    assert.equal(partialAction.disabled, true);
    assert.equal(partialAction.descriptionKey, 'review.improveLot.notApproved');

    const subset = calculatedHarness();
    subset.review.readImproveRoundState = async () => frozenRound(['a', 'b'], { approvedIds: ['a'], rejectedIds: [] });
    showSealed(subset.review, ['a', 'b']);
    await subset.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', subset.review.loadToken);
    continueReady(subset.review);
    assert.equal(subset.review.actionPresentation(subset.review.view(), true).disabled, true);

    const reloaded = calculatedHarness();
    reloaded.review.readImproveRoundState = async () => frozenRound(['a'], { approvedIds: ['a'], rejectedIds: [] });
    showSealed(reloaded.review, ['a']);
    await reloaded.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', reloaded.review.loadToken);
    continueReady(reloaded.review);
    assert.equal(reloaded.review.actionPresentation(reloaded.review.view(), true).disabled, false);
    reloaded.review.data = { ...reloaded.review.data, changeId: 'change1', revisionId: 'rev2' };
    const flight = reloaded.review.load();
    assert.equal(reloaded.review.improveLot, null);
    assert.equal(templateText(reloaded.review.render()).includes(SEALED_REQUEST), false);
    continueReady(reloaded.review);
    reloaded.review.data = { ...reloaded.review.data, revisionId: 'rev2' };
    const whileLoading = reloaded.review.actionPresentation(reloaded.review.view(), true);
    assert.equal(whileLoading.disabled, true);
    assert.equal(whileLoading.descriptionKey, 'review.improveLot.unresolved');
    await flight;
    assert.equal(reloaded.review.improveLot, null);
    assert.equal(reloaded.review.improveLotError, '');

    let releaseRead: () => void = () => {};
    const readGate = new Promise<void>(resolve => { releaseRead = resolve; });
    const reading = calculatedHarness();
    const run = readyCalculatedRun();
    reading.review.readImproveRoundState = async () => {
      await readGate;
      return frozenRound(['a']);
    };
    showSealed(reading.review, ['a']);
    const pendingRead = reading.review.loadCandidateArtifacts(run, 'reviewer', reading.review.loadToken);
    continueReady(reading.review);
    const unknown = reading.review.actionPresentation(reading.review.view(), true);
    assert.equal(unknown.disabled, true);
    assert.equal(unknown.descriptionKey, 'review.improveLot.unresolved');
    releaseRead();
    await pendingRead;

    const manual = calculatedHarness();
    manual.controls.binding = null;
    let sawUnresolved = false;
    manual.review.readImproveBinding = async () => {
      continueReady(manual.review);
      const during = manual.review.actionPresentation(manual.review.view(), true);
      sawUnresolved = during.disabled === true && during.descriptionKey === 'review.improveLot.unresolved';
      return null;
    };
    await manual.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', manual.review.loadToken);
    continueReady(manual.review);
    assert.equal(sawUnresolved, true);
    assert.equal(manual.review.improveLot, null);
    assert.equal(manual.review.actionPresentation(manual.review.view(), true).disabled, false);

    const noRun = calculatedHarness();
    noRun.review.readImproveRoundState = async () => frozenRound(['a'], { approvedIds: ['a'], rejectedIds: [] });
    showSealed(noRun.review, ['a']);
    await noRun.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', noRun.review.loadToken);
    const nextData = { ...noRun.review.data, changeId: 'change-legacy', revisionId: 'rev-legacy', resultCurrent: true };
    noRun.review.data = nextData;
    await noRun.review.loadChannelRun({ project: noRun.review.project, moduleName: noRun.review.moduleName, version: 'tobe', data: nextData }, noRun.review.loadToken);
    assert.equal(noRun.review.improveLot, null);
    assert.equal(noRun.review.improveApplyClass, 'legacy');
    continueReady(noRun.review);
    noRun.review.channelRun = null;
    noRun.review.data = { ...noRun.review.data, changeId: 'change-legacy', revisionId: 'rev-legacy' };
    assert.equal(noRun.review.actionPresentation(noRun.review.view(), true).disabled, false);
  });
  } finally { window.dispatchEvent = previousDispatch; }
});

test('s4b3c1 blocks Apply when F5 has an improve receipt without a matching run link', async () => {
  const previousDispatch = window.dispatchEvent;
  window.dispatchEvent = (() => true) as typeof window.dispatchEvent;
  const linkIdentity = {
    userId: 'reviewer', project: 102035, moduleName: 'fixture', changeId: 'change-mismatch',
    inputRevisionId: 'rev-other', inputSnapshotHash: 'sha256:abc' as `sha256:${string}`, baseId: 'base1',
    requestRevision: 1, requestHash: 'sha256:req' as `sha256:${string}`, runId: 'run-ready',
  };
  try {
  await withEmptyStor(async () => {
    const contextFor = (review: Record<string, any>, revisionId: string, changeId = 'change-f5') => ({
      project: review.project, moduleName: review.moduleName, version: 'tobe' as const,
      data: { ...review.data, changeId, revisionId },
    });
    const found = calculatedHarness();
    let storeReads = 0;
    let sawPending = false;
    found.review.channelRun = readyCalculatedRun();
    found.review.improveLot = ['a'];
    found.review.improveSealedRequest = 'Old proposal';
    found.review.improveApplyClass = 'bound';
    found.review.readImproveRequest = async () => { storeReads += 1; return sealedRequest(['a']); };
    found.review.findImproveRequests = async (scope: { changeId: string }) => {
      sawPending = found.review.improveApplyClass === 'pending' && found.review.channelRun === null && found.review.improveLot === null;
      assert.equal(scope.changeId, 'change-f5');
      return { status: 'found', candidates: [{ status: 'task' }] };
    };
    await found.review.loadChannelRun(contextFor(found.review, 'rev1'), found.review.loadToken);
    assert.equal(sawPending, true);
    assert.equal(storeReads, 0);
    assert.equal(found.review.channelRun, null);
    assert.equal(found.review.improveLot, null);
    assert.equal(found.review.improveApplyClass, 'unlinked');
    assert.equal(found.review.improveLotError, 'review.improveLot.linkMissing');
    continueReady(found.review);
    const blocked = found.review.actionPresentation(found.review.view(), true);
    assert.equal(blocked.disabled, true);
    assert.equal(blocked.descriptionKey, 'review.improveLot.linkMissing');
    assert.equal(templateText(found.review.render()).includes('Old proposal'), false);

    const ambiguous = calculatedHarness();
    ambiguous.review.findImproveRequests = async () => ({ status: 'ambiguous', candidates: [{}, {}] });
    await ambiguous.review.loadChannelRun(contextFor(ambiguous.review, 'rev1'), ambiguous.review.loadToken);
    continueReady(ambiguous.review);
    assert.equal(ambiguous.review.actionPresentation(ambiguous.review.view(), true).disabled, true);
    assert.equal(ambiguous.review.improveApplyClass, 'unlinked');

    const failedLookup = calculatedHarness();
    failedLookup.review.findImproveRequests = async () => { throw new Error('improve request storage unavailable'); };
    await failedLookup.review.loadChannelRun(contextFor(failedLookup.review, 'rev1'), failedLookup.review.loadToken);
    continueReady(failedLookup.review);
    assert.equal(failedLookup.review.improveApplyClass, 'unlinked');
    assert.equal(failedLookup.review.actionPresentation(failedLookup.review.view(), true).descriptionKey, 'review.improveLot.linkMissing');

    saveReviewRunLink(linkIdentity);
    const mismatched = calculatedHarness();
    let mismatchedStoreReads = 0;
    mismatched.review.observeReview = async () => readyCalculatedRun();
    mismatched.review.readImproveRequest = async () => { mismatchedStoreReads += 1; return sealedRequest(['a']); };
    mismatched.review.channelRun = readyCalculatedRun();
    mismatched.review.findImproveRequests = async () => ({ status: 'found', candidates: [{ status: 'prepared' }] });
    await mismatched.review.loadChannelRun(contextFor(mismatched.review, 'rev-other', 'change-mismatch'), mismatched.review.loadToken);
    assert.equal(mismatchedStoreReads, 0);
    assert.equal(mismatched.review.channelRun, null);
    assert.equal(mismatched.review.improveApplyClass, 'unlinked');
    continueReady(mismatched.review);
    assert.equal(mismatched.review.actionPresentation(mismatched.review.view(), true).disabled, true);

    const legacy = calculatedHarness();
    const realFinder = legacy.review.findImproveRequests;
    let lookups = 0;
    legacy.review.findImproveRequests = async (scope: { project: number; moduleName: string; changeId: string }) => {
      lookups += 1;
      return realFinder(scope);
    };
    legacy.review.channelRun = readyCalculatedRun();
    const legacyData = { ...legacy.review.data, changeId: 'change-legacy', revisionId: 'rev-legacy', resultCurrent: true };
    await legacy.review.loadChannelRun({
      project: legacy.review.project, moduleName: legacy.review.moduleName, version: 'tobe', data: legacyData,
    }, legacy.review.loadToken);
    assert.equal(lookups, 1);
    assert.equal(legacy.review.improveApplyClass, 'legacy');
    assert.equal(legacy.review.channelRun, null);
    assert.equal(legacy.review.improveLotError, '');
    continueReady(legacy.review);
    legacy.review.channelRun = null;
    legacy.review.data = { ...legacy.review.data, changeId: 'change-legacy', revisionId: 'rev-legacy' };
    assert.equal(legacy.review.actionPresentation(legacy.review.view(), true).disabled, false);
  });
  } finally {
    window.dispatchEvent = previousDispatch;
    localStorage.removeItem(`collab-new-release-review-link-v1/${linkIdentity.project}/${linkIdentity.moduleName}/${linkIdentity.changeId}/${linkIdentity.inputRevisionId}`);
    localStorage.removeItem(`collab-new-release-review-link-v1/${linkIdentity.project}/${linkIdentity.moduleName}/${linkIdentity.changeId}`);
  }
});

test('s4b3c2 records the human verdict after fresh effort and before any seal', async () => {
  const previousDispatch = window.dispatchEvent;
  window.dispatchEvent = (() => true) as typeof window.dispatchEvent;
  try {
  await withEmptyStor(async () => {
    const arm = (review: Record<string, any>) => {
      continueReady(review);
      review.data = { ...review.data, sealedRevision: { manifest: { revisionId: OUTPUT_REVISION, baseId: 'base1' } } };
      review.loadedFor = { project: review.project, moduleName: review.moduleName, version: review.version, data: review.data };
      const order: string[] = [];
      review.matchChangeEffort = async () => { order.push('effort'); return true; };
      review.sealApplication = async () => { order.push('seal'); };
      review.sealLayersOf = async () => { order.push('layers'); };
      review.promoteRevision = async () => { order.push('promote'); };
      review.acceptRecordedImplementation = async () => { order.push('accept'); return { changeId: 'change1', revisionId: OUTPUT_REVISION, phases: [] }; };
      return order;
    };

    const approved = calculatedHarness();
    let stored: Record<string, unknown> | null = null;
    const writes: Record<string, unknown>[] = [];
    approved.review.readImproveRoundState = async () => frozenRound(['b', 'a'], stored);
    showSealed(approved.review, ['b', 'a']);
    await approved.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', approved.review.loadToken);
    const order = arm(approved.review);
    approved.review.readImproveRoundState = async () => {
      if (stored) order.push('readback');
      return frozenRound(['b', 'a'], stored);
    };
    approved.review.recordImproveVerdict = async (_ref: unknown, input: Record<string, unknown>) => {
      order.push('writer');
      writes.push(input);
      stored = input;
      return input;
    };
    assert.equal(approved.review.actionPresentation(approved.review.view(), true).labelKey, 'review.improveLot.approveAndApply');
    const flight = approved.review.acceptImplementation();
    assert.equal(approved.review.actionBusy, true);
    assert.equal(templateText(approved.review.renderImproveLot()).includes('review.improveLot.reject'), true);
    let rejectedDuring = 0;
    approved.review.recordImproveVerdict = async (_ref: unknown, input: Record<string, unknown>) => {
      if ((input.rejectedIds as string[]).length) rejectedDuring += 1;
      order.push('writer');
      writes.push(input);
      stored = input;
      return input;
    };
    await approved.review.rejectImproveLot();
    await flight;
    assert.equal(rejectedDuring, 0);
    assert.deepEqual(order, ['effort', 'writer', 'readback', 'seal', 'layers', 'promote', 'accept']);
    assert.equal(writes.length, 1);
    assert.deepEqual(writes[0].approvedIds, ['b', 'a']);
    assert.deepEqual(writes[0].rejectedIds, []);
    assert.equal(writes[0].origin, 'human');
    assert.equal(writes[0].actorId, 'reviewer');
    assert.equal(writes[0].outputRevisionId, OUTPUT_REVISION);
    assert.equal(writes[0].resultId, 'result-1');
    assert.match(String(writes[0].decisionId), /^human-[0-9a-f-]{36}$/u);
    assert.equal(approved.review.actionError, '');

    const retry = calculatedHarness();
    let retryWrites = 0;
    retry.review.readImproveRoundState = async () => frozenRound(['a'], { approvedIds: ['a'], rejectedIds: [] });
    showSealed(retry.review, ['a']);
    retry.review.recordImproveVerdict = async () => { retryWrites += 1; throw new Error('should not write'); };
    await retry.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', retry.review.loadToken);
    const retryOrder = arm(retry.review);
    await retry.review.acceptImplementation();
    assert.equal(retryWrites, 0);
    assert.equal(retryOrder[0], 'effort');
    assert.equal(retryOrder.includes('seal'), true);

    const uncertain = calculatedHarness();
    let landed = false;
    let uncertainWrites = 0;
    let uncertainAttempt: Record<string, unknown> | null = null;
    uncertain.review.readImproveRoundState = async () => frozenRound(['a'], landed ? uncertainAttempt : null);
    showSealed(uncertain.review, ['a']);
    uncertain.review.recordImproveVerdict = async (_ref: unknown, input: Record<string, unknown>) => {
      uncertainWrites += 1;
      uncertainAttempt = input;
      landed = true;
      throw new Error('improve round verdict conflict');
    };
    await uncertain.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', uncertain.review.loadToken);
    const uncertainOrder = arm(uncertain.review);
    await uncertain.review.acceptImplementation();
    assert.equal(uncertainWrites, 1);
    assert.equal(uncertainOrder[0], 'effort');
    assert.equal(uncertainOrder.includes('seal'), true);

    const manual = calculatedHarness();
    manual.controls.binding = null;
    let manualWrites = 0;
    manual.review.recordImproveVerdict = async () => { manualWrites += 1; };
    await manual.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', manual.review.loadToken);
    const manualOrder = arm(manual.review);
    await manual.review.acceptImplementation();
    assert.equal(manualWrites, 0);
    assert.equal(manual.review.improveApplyClass, 'manual');
    assert.deepEqual(manualOrder, ['effort', 'seal', 'layers', 'promote', 'accept']);

    const rejected = calculatedHarness();
    let rejectWrites = 0;
    let rejectStored: Record<string, unknown> | null = null;
    rejected.review.readImproveRoundState = async () => frozenRound(['b', 'a'], rejectStored);
    showSealed(rejected.review, ['b', 'a']);
    rejected.review.recordImproveVerdict = async (_ref: unknown, input: Record<string, unknown>) => {
      rejectWrites += 1;
      assert.deepEqual(input.approvedIds, []);
      assert.deepEqual(input.rejectedIds, ['b', 'a']);
      assert.equal(input.origin, 'human');
      rejectStored = input;
      return input;
    };
    rejected.review.sealApplication = async () => { throw new Error('seal after rejection'); };
    rejected.review.promoteRevision = async () => { throw new Error('promote after rejection'); };
    await rejected.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', rejected.review.loadToken);
    continueReady(rejected.review);
    await rejected.review.rejectImproveLot();
    assert.equal(rejectWrites, 1);
    assert.equal(rejected.review.improveVerdictKey, 'review.improveLot.verdict.rejected');
    assert.equal(rejected.review.actionError, '');
    assert.equal(rejected.review.actionPresentation(rejected.review.view(), true).disabled, true);
    await rejected.review.rejectImproveLot();
    assert.equal(rejectWrites, 1);

    const alreadyRejected = calculatedHarness();
    let alreadyWrites = 0;
    alreadyRejected.review.readImproveRoundState = async () => frozenRound(['a'], { approvedIds: [], rejectedIds: ['a'] });
    showSealed(alreadyRejected.review, ['a']);
    alreadyRejected.review.recordImproveVerdict = async () => { alreadyWrites += 1; };
    await alreadyRejected.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', alreadyRejected.review.loadToken);
    continueReady(alreadyRejected.review);
    alreadyRejected.review.improveVerdictKey = 'review.improveLot.verdict.pending';
    await alreadyRejected.review.rejectImproveLot();
    assert.equal(alreadyWrites, 0);
    assert.equal(alreadyRejected.review.improveVerdictKey, 'review.improveLot.verdict.rejected');

    const blocks: { label: string; prepare: (review: Record<string, any>) => void }[] = [
      { label: 'partial', prepare: review => { review.readImproveRoundState = async () => frozenRound(['a', 'b'], { approvedIds: ['a'], rejectedIds: ['b'] }); } },
      { label: 'automatic', prepare: review => { review.readImproveRoundState = async () => frozenRound(['a'], { approvedIds: ['a'], rejectedIds: [], origin: 'automatic', actorId: 'planner', decisionId: 'auto-1' }); } },
      { label: 'rejected', prepare: review => { review.readImproveRoundState = async () => frozenRound(['a'], { approvedIds: [], rejectedIds: ['a'] }); } },
      { label: 'request', prepare: review => { review.readImproveRequest = async () => sealedRequest(['a'], { request: 'OTHER REQUEST' }); } },
      { label: 'conflict', prepare: review => { review.recordImproveVerdict = async () => { throw new Error('improve round verdict conflict'); }; } },
      { label: 'read', prepare: review => { review.readImproveRoundState = async () => { throw new Error('improve round state=corrupt: verdict'); }; } },
    ];
    for (const item of blocks) {
      const blocked = calculatedHarness();
      let seals = 0;
      blocked.review.readImproveRoundState = async () => frozenRound(['a']);
      showSealed(blocked.review, ['a']);
      blocked.review.recordImproveVerdict = async () => { throw new Error('unexpected write'); };
      await blocked.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', blocked.review.loadToken);
      item.prepare(blocked.review);
      const blockedOrder = arm(blocked.review);
      blocked.review.sealApplication = async () => { seals += 1; blockedOrder.push('seal'); };
      await blocked.review.acceptImplementation();
      assert.equal(seals, 0, item.label);
      assert.equal(blocked.review.actionError, 'review.improveLot.verdictFailed', item.label);
      assert.equal(blocked.review.implementation, null, item.label);
    }

    const staleEffort = calculatedHarness();
    let effortWrites = 0;
    staleEffort.review.readImproveRoundState = async () => frozenRound(['a']);
    showSealed(staleEffort.review, ['a']);
    staleEffort.review.recordImproveVerdict = async () => { effortWrites += 1; };
    await staleEffort.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', staleEffort.review.loadToken);
    const staleOrder = arm(staleEffort.review);
    staleEffort.review.matchChangeEffort = async () => false;
    await staleEffort.review.acceptImplementation();
    assert.equal(effortWrites, 0);
    assert.equal(staleOrder.includes('seal'), false);
    assert.equal(staleEffort.review.actionError, 'review.implementation.error.conflict');

    const raced = calculatedHarness();
    raced.review.readImproveRoundState = async () => frozenRound(['a']);
    showSealed(raced.review, ['a']);
    await raced.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', raced.review.loadToken);
    const raceOrder = arm(raced.review);
    let raceWrote = false;
    raced.review.recordImproveVerdict = async () => {
      raceWrote = true;
      raceOrder.push('writer');
      throw new Error('improve round verdict conflict');
    };
    raced.review.readImproveRoundState = async () => {
      if (!raceWrote) return frozenRound(['a']);
      raceOrder.push('readback');
      return frozenRound(['a'], {
        approvedIds: ['a'], rejectedIds: [], decisionId: 'other-decision', actorId: 'other-actor', origin: 'automatic', occurredAt: '2026-02-02T00:00:00.000Z',
      });
    };
    raced.review.sealApplication = async () => { raceOrder.push('seal'); };
    raced.review.promoteRevision = async () => { raceOrder.push('promote'); };
    await raced.review.acceptImplementation();
    assert.equal(raceWrote, true);
    assert.deepEqual(raceOrder, ['effort', 'writer', 'readback']);
    assert.equal(raced.review.actionError, 'review.improveLot.verdictFailed');
    assert.equal(raced.review.implementation, null);

    const moved = calculatedHarness();
    let movedSeals = 0;
    moved.review.readImproveRoundState = async () => frozenRound(['a']);
    showSealed(moved.review, ['a']);
    await moved.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', moved.review.loadToken);
    arm(moved.review);
    moved.review.readImproveRoundState = async () => {
      moved.review.moduleName = 'other-module';
      moved.review.loadToken += 1;
      return frozenRound(['a']);
    };
    moved.review.sealApplication = async () => { movedSeals += 1; };
    await moved.review.acceptImplementation();
    assert.equal(movedSeals, 0);
    assert.equal(moved.review.actionError, '');

    const automaticShown = calculatedHarness();
    automaticShown.review.readImproveRoundState = async () => frozenRound(['a'], { approvedIds: ['a'], rejectedIds: [], origin: 'automatic', actorId: 'planner', decisionId: 'auto-1' });
    showSealed(automaticShown.review, ['a']);
    await automaticShown.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', automaticShown.review.loadToken);
    continueReady(automaticShown.review);
    assert.equal(automaticShown.review.improveVerdictKey, 'review.improveLot.verdict.recorded');
    const automaticAction = automaticShown.review.actionPresentation(automaticShown.review.view(), true);
    assert.equal(automaticAction.disabled, true);
    assert.notEqual(automaticAction.labelKey, 'review.improveLot.approveAndApply');

    const versionSwap = calculatedHarness();
    let versionStored: Record<string, unknown> | null = null;
    let versionSeals = 0;
    versionSwap.review.readImproveRoundState = async () => frozenRound(['a'], versionStored);
    showSealed(versionSwap.review, ['a']);
    await versionSwap.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', versionSwap.review.loadToken);
    arm(versionSwap.review);
    versionSwap.review.recordImproveVerdict = async (_ref: unknown, input: Record<string, unknown>) => { versionStored = input; return input; };
    versionSwap.review.readImproveRoundState = async () => {
      if (versionStored) versionSwap.review.version = 'asis';
      return frozenRound(['a'], versionStored);
    };
    versionSwap.review.sealApplication = async () => { versionSeals += 1; };
    await versionSwap.review.acceptImplementation();
    assert.equal(versionSeals, 0);
    assert.equal(versionSwap.review.implementation, null);
    assert.equal(versionSwap.review.actionError, '');

    const replacedData = calculatedHarness();
    let replacedStored: Record<string, unknown> | null = null;
    let replacedSeals = 0;
    replacedData.review.readImproveRoundState = async () => frozenRound(['a'], replacedStored);
    showSealed(replacedData.review, ['a']);
    await replacedData.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', replacedData.review.loadToken);
    arm(replacedData.review);
    replacedData.review.recordImproveVerdict = async (_ref: unknown, input: Record<string, unknown>) => { replacedStored = input; return input; };
    replacedData.review.readImproveRoundState = async () => {
      if (replacedStored) replacedData.review.data = { ...replacedData.review.data, changeId: 'change1', revisionId: OUTPUT_REVISION };
      return frozenRound(['a'], replacedStored);
    };
    replacedData.review.sealApplication = async () => { replacedSeals += 1; };
    await replacedData.review.acceptImplementation();
    assert.equal(replacedSeals, 0);
    assert.equal(replacedData.review.implementation, null);
    assert.equal(replacedData.review.actionError, '');

    const staleLoad = calculatedHarness();
    let staleWrites = 0;
    let staleSeals = 0;
    staleLoad.review.readImproveRoundState = async () => frozenRound(['a']);
    showSealed(staleLoad.review, ['a']);
    await staleLoad.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', staleLoad.review.loadToken);
    arm(staleLoad.review);
    staleLoad.review.recordImproveVerdict = async () => { staleWrites += 1; };
    staleLoad.review.sealApplication = async () => { staleSeals += 1; };
    const shownData = staleLoad.review.data;
    staleLoad.review.loadedFor = {
      project: staleLoad.review.project,
      moduleName: staleLoad.review.moduleName,
      version: staleLoad.review.version,
      data: { ...shownData },
    };
    assert.equal(staleLoad.review.loadedFor.data.changeId, shownData.changeId);
    assert.equal(staleLoad.review.loadedFor.data.revisionId, shownData.revisionId);
    assert.equal(staleLoad.review.improveApplyClass, 'bound');
    await staleLoad.review.acceptImplementation();
    assert.equal(staleWrites, 0);
    assert.equal(staleSeals, 0);
    assert.equal(staleLoad.review.implementation, null);

    const initial = calculatedHarness();
    let initialWrites = 0;
    let initialApplies = 0;
    initial.review.readImproveRoundState = async () => frozenRound(['a']);
    showSealed(initial.review, ['a']);
    initial.review.recordImproveVerdict = async () => { initialWrites += 1; };
    await initial.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', initial.review.loadToken);
    initial.review.channelRun = readyCalculatedRun();
    initial.review.hasRelease = false;
    initial.review.initialPlan = { project: 102035, moduleName: 'fixture' };
    initial.review.data = { ...initial.review.data, resultCurrent: false, revisionId: OUTPUT_REVISION };
    initial.review.changeEffortRead = { status: 'missing' };
    initial.review.loadedFor = { project: initial.review.project, moduleName: initial.review.moduleName, version: initial.review.version, data: initial.review.data };
    initial.review.initialApply = async () => { initialApplies += 1; return { changeId: 'change1', revisionId: 'rev1', phases: [] }; };
    for (const applyClass of ['bound', 'pending', 'unlinked'] as const) {
      initial.review.improveApplyClass = applyClass;
      const open = initial.review.actionPresentation(initial.review.view(), true);
      assert.equal(open.disabled, false, applyClass);
      assert.equal(open.descriptionKey, 'review.panels.fullGenerationBody', applyClass);
    }
    initial.review.improveApplyClass = 'bound';
    await initial.review.acceptInitialImplementation();
    assert.equal(initialWrites, 0);
    assert.equal(initialApplies, 1);

    const initialBlocked = calculatedHarness();
    let initialBlockedApplies = 0;
    initialBlocked.review.readImproveRoundState = async () => null;
    showSealed(initialBlocked.review, ['a']);
    await initialBlocked.review.loadCandidateArtifacts(readyCalculatedRun(), 'reviewer', initialBlocked.review.loadToken);
    initialBlocked.review.readImproveRoundState = async () => null;
    initialBlocked.review.channelRun = readyCalculatedRun();
    initialBlocked.review.hasRelease = false;
    initialBlocked.review.initialPlan = { project: 102035, moduleName: 'fixture' };
    initialBlocked.review.data = { ...initialBlocked.review.data, resultCurrent: false, revisionId: OUTPUT_REVISION };
    initialBlocked.review.changeEffortRead = { status: 'missing' };
    initialBlocked.review.loadedFor = { project: initialBlocked.review.project, moduleName: initialBlocked.review.moduleName, version: initialBlocked.review.version, data: initialBlocked.review.data };
    initialBlocked.review.initialApply = async () => { initialBlockedApplies += 1; return { phases: [] }; };
    let initialBlockedWrites = 0;
    initialBlocked.review.recordImproveVerdict = async () => { initialBlockedWrites += 1; };
    await initialBlocked.review.acceptInitialImplementation();
    assert.equal(initialBlockedWrites, 0);
    assert.equal(initialBlockedApplies, 1);
    assert.equal(initialBlocked.review.actionError, '');

    const legacy = calculateReview();
    let legacyWrites = 0;
    let legacyApplies = 0;
    legacy.hasRelease = false;
    legacy.initialPlan = { project: 102035, moduleName: 'fixture' };
    legacy.data = { ...legacy.data, resultCurrent: false };
    legacy.changeEffortRead = { status: 'missing' };
    legacy.loadedFor = { project: legacy.project, moduleName: legacy.moduleName, version: legacy.version, data: legacy.data };
    legacy.recordImproveVerdict = async () => { legacyWrites += 1; };
    legacy.initialApply = async () => { legacyApplies += 1; return { changeId: 'change1', revisionId: 'rev1', phases: [] }; };
    await legacy.acceptInitialImplementation();
    assert.equal(legacyWrites, 0);
    assert.equal(legacyApplies, 1);
  });
  } finally { window.dispatchEvent = previousDispatch; }
});

test('s5compose calculated NS5 Apply accepts a finished pipeline that has no Improve analysis', async () => {
  const { createCalculatedNs5ImproveFixture } = require('../../../solution/testing/ns5ImproveFixture.ts') as typeof import('../../../solution/testing/ns5ImproveFixture.ts');
  const { readInitialImproveHowGate } = require('../../../solution/improve/initialHow.ts') as typeof import('../../../solution/improve/initialHow.ts');
  const { writeSourceText } = require('../../../solution/fs.ts') as typeof import('../../../solution/fs.ts');
  const { readActiveL4Change } = require('../../../solution/candidate/moduleRevision.ts') as typeof import('../../../solution/candidate/moduleRevision.ts');
  const { INITIAL_PLAN_PATHS, readInitialImplementationPlan, readL4Implementation } = require('../../../solution/candidate/moduleImplementation.ts') as typeof import('../../../solution/candidate/moduleImplementation.ts');
  const fixture = await createCalculatedNs5ImproveFixture();
  const previousDispatch = window.dispatchEvent;
  window.dispatchEvent = () => true;
  try {
    const { project, moduleName } = fixture;
    await assert.rejects(readInitialImproveHowGate(project, moduleName), /l4\.initial_improve_/);
    const active = await readActiveL4Change(project, moduleName);
    assert.ok(active?.activeRevisionId);

    const planFile = (path: string) => {
      const slash = path.lastIndexOf('/');
      return { project, level: 4 as const, folder: `${moduleName}/${path.slice(0, slash)}`, shortName: path.slice(slash + 1, -5), extension: '.json' };
    };
    for (const path of INITIAL_PLAN_PATHS) await writeSourceText(planFile(path), JSON.stringify({ moduleName }));
    for (const side of ['l1', 'l2'] as const) {
      await writeSourceText(
        { project, level: 4, folder: `${moduleName}/pool/${side}`, shortName: 'pipeline', extension: '.json' },
        JSON.stringify({ moduleName, status: 'complete', thread: 'thread-1' }),
      );
    }
    const stor = (globalThis as { mls: { stor: { files: Record<string, { level?: number } | undefined> } } }).mls.stor;
    assert.equal(Object.values(stor.files).some(file => file?.level === 1 || file?.level === 2), false);
    const plan = await readInitialImplementationPlan(project, moduleName);
    assert.equal(plan.project, project);
    assert.equal(plan.moduleName, moduleName);
    assert.deepEqual(Object.keys(plan.hashes).sort(), [...INITIAL_PLAN_PATHS].sort());
    for (const path of INITIAL_PLAN_PATHS) assert.match(plan.hashes[path], /^sha256:[0-9a-f]{64}$/u);
    assert.match(plan.pipelines.l1, /^sha256:[0-9a-f]{64}$/u);
    assert.match(plan.pipelines.l2, /^sha256:[0-9a-f]{64}$/u);
    assert.match(plan.l4Hashes['module.defs.ts'], /^sha256:[0-9a-f]{64}$/u);

    const data = { pipeline: { status: 'complete' }, validation: { ok: true }, diffs: [], changeId: active!.changeId, revisionId: active!.activeRevisionId };
    const review = widget();
    review.project = project;
    review.moduleName = moduleName;
    review.data = data;
    Object.defineProperty(review, 'isConnected', { value: true });
    await review.load();
    assert.equal(review.initialPlan?.project, project);
    assert.equal(review.initialPlan?.moduleName, moduleName);
    await assert.rejects(readInitialImproveHowGate(project, moduleName), /l4\.initial_improve_/);
    review.initialApply = async (input: Parameters<typeof applyInitialReview>[0], dependencies: InitialReviewDependencies = {}) => applyInitialReview(input, {
      ...dependencies,
      review: async snapshot => snapshot,
    });
    const action = review.actionPresentation(review.view(), review.isCurrentLoad());
    assert.equal(action.kind, 'continue');
    assert.equal(action.disabled, false);
    await review.runReviewPrimaryAction();
    assert.equal(review.actionError, '');
    const acceptedRevisionId = review.implementation?.revisionId;
    assert.ok(acceptedRevisionId);
    assert.equal((await readL4Implementation(project, moduleName))?.revisionId, acceptedRevisionId);

    const again = widget();
    again.project = project;
    again.moduleName = moduleName;
    again.data = { ...data, revisionId: acceptedRevisionId };
    Object.defineProperty(again, 'isConnected', { value: true });
    const writesAfterAccept = fixture.writes();
    await again.load();
    assert.equal(again.implementation?.revisionId, acceptedRevisionId);
    assert.equal((await readL4Implementation(project, moduleName))?.revisionId, acceptedRevisionId);
    assert.equal(fixture.writes(), writesAfterAccept);
  } finally {
    window.dispatchEvent = previousDispatch;
    fixture.restore();
  }
});
