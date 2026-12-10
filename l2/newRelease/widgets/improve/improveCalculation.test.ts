/// <mls fileReference="_102035_/l2/newRelease/widgets/improve/improveCalculation.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { tobeArtifactFileInfo } from '/_102035_/l2/solution/candidate/tobePaths.js';
import { readActiveL4Change, readCurrentL4ReleaseId, readSealedL4Candidate } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { saveChangeRequest } from '/_102035_/l2/newRelease/helpers/revisionSelection.js';
import { improveArtifactInfo, readImproveStore, writeImproveContribution, writeImproveDecision } from '/_102035_/l2/solution/improve/store.js';
import { writeJson, writeSourceText } from '/_102035_/l2/solution/fs.js';
import { IMPROVE_SCHEMA_VERSION } from '/_102035_/l2/solution/improve/types.js';
import { findImprovePostPromptRevision, findImproveRequestProgress, readImproveRequestProgress } from '/_102035_/l2/solution/improve/round.js';
import { prepareImproveCalculationReceipt, prepareImproveCalculationRequest, readImproveCalculationContext, revalidateImproveCalculationContext, sendAndSealImproveCalculationRequest, sendImproveCalculationRequest, type ImproveCalculationRunner, type ImproveCalculationTaskObservation } from './improveCalculation.ts';

const project = 102035;
const moduleName = 'orders';

function installStor() {
  const previous = (globalThis as { mls?: unknown }).mls;
  const files: Record<string, {
    project: number; level: number; folder: string; shortName: string; extension: string;
    status: string; versionRef: string;
    getContent: () => Promise<string>;
    getValueInfo: () => Promise<{ content: string }>;
  }> = {};
  const contents = new Map<string, string>();
  const keyOf = (info: { project: number; level: number; folder?: string; shortName: string; extension: string }) =>
    `${info.project}:${info.level}:${info.folder || ''}:${info.shortName}${info.extension}`;
  (globalThis as { mls?: unknown }).mls = {
    actualProject: project,
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: { project: number; level: number; folder?: string; shortName: string; extension: string }) => {
        const key = keyOf(info);
        files[key] = {
          project: info.project, level: info.level, folder: info.folder || '', shortName: info.shortName, extension: info.extension,
          status: 'unchanged', versionRef: '1',
          getContent: async () => contents.get(key) || '',
          getValueInfo: async () => ({ content: contents.get(key) || '' }),
        };
        return files[key];
      },
      localStor: {
        setContent: async (file: { project: number; level: number; folder?: string; shortName: string; extension: string }, value: { content: string }) => {
          contents.set(keyOf(file), value.content);
          return true;
        },
      },
    },
  };
  return {
    contents,
    keyOf,
    files,
    restore: () => { (globalThis as { mls?: unknown }).mls = previous; },
  };
}

function seedModule(stor: ReturnType<typeof installStor>, name: string) {
  const values: Array<[string, object]> = [
    ['module.defs.ts', { schemaVersion: '2026-09-10-ns5-module-v2', moduleName: name }],
    ['journeys/index.defs.ts', { schemaVersion: 'fixture', journeys: [] }],
    ['ontology/index.defs.ts', { schemaVersion: 'fixture', entities: [] }],
    ['rules.defs.ts', { schemaVersion: 'fixture' }],
    ['workflows.defs.ts', { schemaVersion: 'fixture' }],
    ['access.defs.ts', { schemaVersion: 'fixture' }],
    ['integration.defs.ts', { schemaVersion: 'fixture' }],
  ];
  for (const [path, value] of values) {
    const info = tobeArtifactFileInfo(project, name, path as never, 'asis');
    const key = stor.keyOf(info);
    const content = `export const fixture = ${JSON.stringify(value)} as const;\n`;
    stor.contents.set(key, content);
    stor.files[key] = {
      project, level: 4, folder: info.folder || '', shortName: info.shortName, extension: info.extension,
      status: 'unchanged', versionRef: '1',
      getContent: async () => stor.contents.get(key) || '',
      getValueInfo: async () => ({ content: stor.contents.get(key) || '' }),
    };
  }
}

function contribution(name: string, title: string) {
  return {
    moduleName: name,
    seenAt: '2026-12-10T03:00:00.000Z',
    baseRevision: 'base-seed',
    requirement: 'req.ship.window',
    target: 'field.deliveryDate',
    cause: 'definition.omits.ship.window',
    source: { producer: 'plannerL1', layer: 'L1', code: 'definition.omits.ship.window', authorId: 'plannerL1', evidenceRefs: ['evidence:window'] },
    title,
    motivation: 'definition omits the window',
    priority: 'must' as const,
    proposedChange: 'declare the window',
    verificationStatus: 'verified' as const,
    classification: 'moduleGap' as const,
  };
}

test('calculation context keeps only the selected ids and the current base', async () => {
  const stor = installStor();
  try {
    seedModule(stor, moduleName);
    assert.equal((await readImproveCalculationContext(project, moduleName)).ok, false);
    assert.equal((await readImproveCalculationContext(project, moduleName) as { reason?: string }).reason, 'empty-selection');

    const written = await writeImproveContribution(project, moduleName, [contribution(moduleName, 'Gap before the decision')]);
    const suggestionId = written.artifact.suggestions[0]?.id;
    assert.ok(suggestionId);
    assert.equal((await readImproveCalculationContext(project, moduleName) as { reason?: string }).reason, 'empty-selection');

    await writeImproveDecision(project, moduleName, {
      id: 'hist-select', suggestionId, action: 'selected', occurredAt: '2026-12-10T03:02:00.000Z',
      actorId: 'person', revisionRef: 'rev-select', origin: 'human',
    });
    const captured = await readImproveCalculationContext(project, moduleName);
    assert.equal(captured.ok, true);
    if (!captured.ok) return;
    assert.deepEqual(Object.keys(captured.context).sort(), ['baseRevision', 'moduleName', 'project', 'selectedIds']);
    assert.equal(captured.context.project, project);
    assert.equal(captured.context.moduleName, moduleName);
    assert.match(captured.context.baseRevision, /^base-[0-9a-f]{16}$/);
    assert.deepEqual(captured.context.selectedIds, [suggestionId]);
    assert.equal(JSON.stringify(captured.context).includes('Gap before'), false);

    const resumed = await readImproveCalculationContext(project, moduleName);
    assert.deepEqual(resumed, captured);
    const held = await revalidateImproveCalculationContext(captured.context);
    assert.equal(held.ok, true);
    assert.equal(await readActiveL4Change(project, moduleName), null);
    assert.equal(Object.values(stor.files).some(file => String(file.folder).includes('pipeline/changes') || String(file.folder).includes('/tobe')), false);
    assert.equal((await readImproveStore(project, moduleName)).history.some(entry => entry.action === 'calculated'), false);

    await writeImproveContribution(project, moduleName, [contribution(moduleName, 'Gap after metadata')]);
    const afterMetadata = await revalidateImproveCalculationContext(captured.context);
    assert.equal(afterMetadata.ok, true);
    assert.equal((await readImproveStore(project, moduleName)).suggestions[0]?.title, 'Gap after metadata');

    const other = await revalidateImproveCalculationContext(captured.context, { project, moduleName: 'billing' });
    assert.equal(other.ok, false);
    assert.match(other.reason ?? '', /another module/);
    assert.equal((await readImproveStore(project, 'billing')).suggestions.length, 0);

    await writeImproveDecision(project, moduleName, {
      id: 'hist-off', suggestionId, action: 'deselected', occurredAt: '2026-12-10T03:03:00.000Z',
      actorId: 'person', revisionRef: 'rev-off', origin: 'human',
    });
    const selectionRefused = await revalidateImproveCalculationContext(captured.context);
    assert.equal(selectionRefused.ok, false);
    assert.match(selectionRefused.reason ?? '', /selected set/);

    await writeImproveDecision(project, moduleName, {
      id: 'hist-again', suggestionId, action: 'selected', occurredAt: '2026-12-10T03:04:00.000Z',
      actorId: 'person', revisionRef: 'rev-again', origin: 'human',
    });
    const restored = await readImproveCalculationContext(project, moduleName);
    assert.equal(restored.ok, true);
    if (!restored.ok) return;
    const rules = tobeArtifactFileInfo(project, moduleName, 'rules.defs.ts', 'asis');
    const rulesKey = stor.keyOf(rules);
    stor.contents.set(rulesKey, `${stor.contents.get(rulesKey)}export const changed = true;\n`);
    const baseRefused = await revalidateImproveCalculationContext(restored.context);
    assert.equal(baseRefused.ok, false);
    assert.match(baseRefused.reason ?? '', /base/);
    assert.equal((await readImproveStore(project, moduleName)).history.some(entry => entry.action === 'calculated'), false);
  } finally {
    stor.restore();
  }
});

test('a module without an L4 base is refused before any handoff', async () => {
  const stor = installStor();
  try {
    const missing = await readImproveCalculationContext(project, 'bare');
    assert.deepEqual(missing, { ok: false, reason: 'missing-base' });
  } finally {
    stor.restore();
  }
});

test('prepare request re-reads the store and delegates refusal to the builder', async () => {
  const stor = installStor();
  try {
    seedModule(stor, moduleName);
    const baseOnly = (await readCurrentL4ReleaseId(project, moduleName)).trim();
    const absent = await prepareImproveCalculationRequest({
      project, moduleName, baseRevision: baseOnly, selectedIds: [],
    });
    assert.deepEqual(absent, { ok: true, baseRevision: baseOnly, selectedIds: [], request: null });

    const written = await writeImproveContribution(project, moduleName, [contribution(moduleName, 'Ship window')]);
    const suggestionId = written.artifact.suggestions[0]?.id;
    assert.ok(suggestionId);
    await writeImproveDecision(project, moduleName, {
      id: 'hist-calc', suggestionId, action: 'selected', occurredAt: '2026-12-10T04:00:00.000Z',
      actorId: 'person', revisionRef: 'rev-calc', origin: 'human',
    });
    const captured = await readImproveCalculationContext(project, moduleName);
    assert.equal(captured.ok, true);
    if (!captured.ok) return;

    const ready = await prepareImproveCalculationRequest(captured.context);
    assert.equal(ready.ok, true);
    if (!ready.ok) return;
    assert.equal(ready.baseRevision, captured.context.baseRevision);
    assert.deepEqual(ready.selectedIds, [suggestionId]);
    assert.equal(ready.request, '- declare the window\n');
    assert.equal(await readActiveL4Change(project, moduleName), null);
    assert.equal((await readImproveStore(project, moduleName)).history.some(entry => entry.action === 'calculated'), false);

    const rules = tobeArtifactFileInfo(project, moduleName, 'rules.defs.ts', 'asis');
    const rulesKey = stor.keyOf(rules);
    const rulesBefore = stor.contents.get(rulesKey) || '';
    stor.contents.set(rulesKey, `${rulesBefore}export const changed = true;\n`);
    const baseChanged = await prepareImproveCalculationRequest(captured.context);
    assert.equal(baseChanged.ok, false);
    if (baseChanged.ok) return;
    assert.match(baseChanged.reason, /base/);
    assert.equal('request' in baseChanged, false);
    stor.contents.set(rulesKey, rulesBefore);

    await writeImproveDecision(project, moduleName, {
      id: 'hist-calc-off', suggestionId, action: 'deselected', occurredAt: '2026-12-10T04:01:00.000Z',
      actorId: 'person', revisionRef: 'rev-calc-off', origin: 'human',
    });
    const idsChanged = await prepareImproveCalculationRequest(captured.context);
    assert.equal(idsChanged.ok, false);
    if (idsChanged.ok) return;
    assert.match(idsChanged.reason, /selected set/);

    await writeImproveDecision(project, moduleName, {
      id: 'hist-calc-on', suggestionId, action: 'selected', occurredAt: '2026-12-10T04:02:00.000Z',
      actorId: 'person', revisionRef: 'rev-calc-on', origin: 'human',
    });
    const info = improveArtifactInfo(project, moduleName);
    const key = stor.keyOf(info);
    const source = stor.contents.get(key) || '';
    assert.match(source, /"priority": "must"/);
    stor.contents.set(key, source.replace('"priority": "must"', '"priority": "wont"'));
    const ineligible = await prepareImproveCalculationRequest({
      ...captured.context,
      baseRevision: (await readImproveCalculationContext(project, moduleName) as { context: { baseRevision: string } }).context.baseRevision,
    });
    assert.equal(ineligible.ok, false);
    if (ineligible.ok) return;
    assert.match(ineligible.reason, /wont/);

    stor.contents.set(key, 'export const improve = { broken: true };\n');
    const unreadable = await prepareImproveCalculationRequest(captured.context);
    assert.deepEqual(unreadable, { ok: false, reason: 'artifact is missing' });
    assert.equal(await readActiveL4Change(project, moduleName), null);
  } finally {
    stor.restore();
  }
});

test('a stored artifact for another module is an inconsistent read', async () => {
  const stor = installStor();
  try {
    seedModule(stor, moduleName);
    const info = improveArtifactInfo(project, moduleName);
    await writeSourceText(info, `export const improveArtifact = ${JSON.stringify({
      schemaVersion: IMPROVE_SCHEMA_VERSION,
      moduleName: 'billing',
      reports: [],
      suggestions: [],
      history: [],
    })} as const;\n`);
    const foreign = await readImproveCalculationContext(project, moduleName);
    assert.deepEqual(foreign, { ok: false, reason: 'inconsistent-read' });
    assert.equal(await readActiveL4Change(project, moduleName), null);
  } finally {
    stor.restore();
  }
});

test('receipt seals the exact request, binds the real revision, and claims once', async () => {
  const stor = installStor();
  const attempt = { attemptId: 'attempt-1', occurredAt: '2026-12-10T05:00:00.000Z' };
  try {
    seedModule(stor, moduleName);
    const written = await writeImproveContribution(project, moduleName, [contribution(moduleName, 'Ship window')]);
    const suggestionId = written.artifact.suggestions[0]?.id;
    assert.ok(suggestionId);
    await writeImproveDecision(project, moduleName, {
      id: 'hist-receipt', suggestionId, action: 'selected', occurredAt: '2026-12-10T05:01:00.000Z',
      actorId: 'person', revisionRef: 'rev-receipt', origin: 'human',
    });
    const captured = await readImproveCalculationContext(project, moduleName);
    assert.equal(captured.ok, true);
    if (!captured.ok) return;

    const first = await prepareImproveCalculationReceipt(captured.context, { changeId: null, revisionId: null }, attempt);
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.equal(first.request, '- declare the window\n');
    assert.equal(first.request.endsWith('\n'), true);
    assert.equal(first.claimed, true);
    assert.equal(first.authorizeSend, true);
    assert.equal(first.progress.status, 'attempted');
    assert.equal(first.ref.requestRevisionId.length > 0, true);
    assert.equal(first.progress.binding.request, first.request);
    assert.equal(first.progress.binding.ref.requestRevisionId, first.ref.requestRevisionId);
    assert.deepEqual(first.progress.binding.selectedIds, [suggestionId]);
    const active = await readActiveL4Change(project, moduleName);
    assert.equal(active?.changeId, first.ref.changeId);
    assert.equal(active?.activeRevisionId, first.ref.requestRevisionId);
    assert.equal((await readImproveStore(project, moduleName)).history.some(entry => entry.action === 'calculated'), false);
    const improveKeys = () => [...stor.contents.keys()].filter(key => key.includes('/pipeline/improve/'));
    assert.equal(improveKeys().some(key => key.endsWith(':task.json')), false);
    assert.equal(improveKeys().filter(key => key.includes('/requests/')).length, 2);

    await writeImproveDecision(project, moduleName, {
      id: 'hist-receipt-off', suggestionId, action: 'deselected', occurredAt: '2026-12-10T05:02:00.000Z',
      actorId: 'person', revisionRef: 'rev-receipt-off', origin: 'human',
    });
    const idsChanged = await prepareImproveCalculationReceipt(captured.context, {
      changeId: first.ref.changeId, revisionId: first.ref.requestRevisionId,
    }, attempt);
    assert.equal(idsChanged.ok, false);
    if (idsChanged.ok) return;
    assert.match(idsChanged.reason, /selected set/);
    assert.equal(improveKeys().filter(key => key.endsWith(':attempt.json')).length, 1);

    await writeImproveDecision(project, moduleName, {
      id: 'hist-receipt-on', suggestionId, action: 'selected', occurredAt: '2026-12-10T05:03:00.000Z',
      actorId: 'person', revisionRef: 'rev-receipt-on', origin: 'human',
    });
    const rules = tobeArtifactFileInfo(project, moduleName, 'rules.defs.ts', 'asis');
    const rulesKey = stor.keyOf(rules);
    const rulesBefore = stor.contents.get(rulesKey) || '';
    stor.contents.set(rulesKey, `${rulesBefore}export const changed = true;\n`);
    const baseChanged = await prepareImproveCalculationReceipt(captured.context, {
      changeId: first.ref.changeId, revisionId: first.ref.requestRevisionId,
    }, attempt);
    assert.equal(baseChanged.ok, false);
    if (baseChanged.ok) return;
    assert.match(baseChanged.reason, /base/);
    stor.contents.set(rulesKey, rulesBefore);
    assert.equal((await readActiveL4Change(project, moduleName))?.activeRevisionId, first.ref.requestRevisionId);

    const repeated = await prepareImproveCalculationReceipt(captured.context, {
      changeId: first.ref.changeId, revisionId: first.ref.requestRevisionId,
    }, attempt);
    assert.equal(repeated.ok, false);
    if (repeated.ok) return;
    assert.match(repeated.reason, /still open/);
    assert.equal((await readActiveL4Change(project, moduleName))?.activeRevisionId, first.ref.requestRevisionId);
    assert.equal((await readActiveL4Change(project, moduleName))?.requestRevision, 1);
    assert.equal(improveKeys().filter(key => key.endsWith(':attempt.json')).length, 1);

    seedModule(stor, 'billing');
    const other = await writeImproveContribution(project, 'billing', [contribution('billing', 'Billing window')]);
    const otherId = other.artifact.suggestions[0]?.id;
    assert.ok(otherId);
    await writeImproveDecision(project, 'billing', {
      id: 'hist-bill', suggestionId: otherId, action: 'selected', occurredAt: '2026-12-10T05:04:00.000Z',
      actorId: 'person', revisionRef: 'rev-bill', origin: 'human',
    });
    const billing = await readImproveCalculationContext(project, 'billing');
    assert.equal(billing.ok, true);
    if (!billing.ok) return;
    const exact = await prepareImproveCalculationRequest(billing.context);
    assert.equal(exact.ok, true);
    if (!exact.ok || exact.request == null) return;
    const previousText = exact.request.replace(/\n$/, '');
    const trimmed = await saveChangeRequest(project, 'billing', previousText, null, null);
    const activeBilling = await readActiveL4Change(project, 'billing');
    assert.equal(activeBilling?.changeId, trimmed.changeId);
    assert.equal(activeBilling?.activeRevisionId, trimmed.revisionId);
    const sealedNewline = await prepareImproveCalculationReceipt(billing.context, {
      changeId: activeBilling?.changeId ?? null,
      revisionId: activeBilling?.activeRevisionId ?? null,
    }, attempt);
    assert.equal(sealedNewline.ok, true);
    if (!sealedNewline.ok) return;
    assert.equal(sealedNewline.request, exact.request);
    assert.equal(sealedNewline.request.endsWith('\n'), true);
    assert.notEqual(sealedNewline.ref.requestRevisionId, trimmed.revisionId);
    const previousSeal = await readSealedL4Candidate(project, 'billing', trimmed.changeId, trimmed.revisionId);
    const nextSeal = await readSealedL4Candidate(project, 'billing', sealedNewline.ref.changeId, sealedNewline.ref.requestRevisionId);
    assert.equal(previousSeal?.request, previousText);
    assert.equal(nextSeal?.request, exact.request);
    assert.equal(sealedNewline.progress.binding.request, exact.request);
    assert.equal((await readImproveStore(project, 'billing')).history.some(entry => entry.action === 'calculated'), false);
  } finally {
    stor.restore();
  }
});

test('send records the task on the captured ref before the next poll and does not send twice', async () => {
  const stor = installStor();
  const attempt = { attemptId: 'attempt-send', occurredAt: '2026-12-10T06:00:00.000Z' };
  const seen = { PK: 'task/#improve-1', messageid_created: 'thread-real/20261210060000', status: 'in progress' };
  try {
    seedModule(stor, moduleName);
    const written = await writeImproveContribution(project, moduleName, [contribution(moduleName, 'Ship window')]);
    const suggestionId = written.artifact.suggestions[0]?.id;
    assert.ok(suggestionId);
    await writeImproveDecision(project, moduleName, {
      id: 'hist-send', suggestionId, action: 'selected', occurredAt: '2026-12-10T06:01:00.000Z',
      actorId: 'person', revisionRef: 'rev-send', origin: 'human',
    });
    const captured = await readImproveCalculationContext(project, moduleName);
    assert.equal(captured.ok, true);
    if (!captured.ok) return;
    const receipt = await prepareImproveCalculationReceipt(captured.context, { changeId: null, revisionId: null }, attempt);
    assert.equal(receipt.ok, true);
    if (!receipt.ok) return;
    assert.equal(receipt.authorizeSend, true);
    assert.equal(receipt.claimed, true);

    const calls: Array<{ moduleName: string; request: string; project?: number }> = [];
    const writtenResults = ['{"written":true,"files":["l4/orders/orders.defs.ts"],"fileStates":[{"path":"l4/orders/orders.defs.ts","state":"changed"}]}'];
    let displayed = moduleName;
    const runner: ImproveCalculationRunner = async (name, request, progress, dependencies) => {
      calls.push({ moduleName: name, request, project: dependencies.project });
      await progress(seen);
      const mid = await readImproveRequestProgress(receipt.ref);
      assert.equal(mid?.status, 'task');
      if (mid?.status === 'task') {
        assert.equal(mid.task.taskId, seen.PK);
        assert.equal(mid.task.threadId, 'thread-real');
        assert.equal(mid.task.messageId, seen.messageid_created);
        assert.equal(mid.task.attemptId, attempt.attemptId);
        assert.equal(mid.binding.ref.moduleName, moduleName);
      }
      await progress({ ...seen, status: 'done' });
      return { task: { ...seen, status: 'done' }, results: writtenResults };
    };
    const sent = await sendImproveCalculationRequest(receipt, {
      run: runner,
      onDisplayed: async () => { displayed = 'billing'; },
    });
    assert.equal(sent.ok, true);
    if (!sent.ok) return;
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.moduleName, moduleName);
    assert.equal(calls[0]?.project, project);
    assert.equal(calls[0]?.request, receipt.request);
    assert.equal(calls[0]?.request, '- declare the window\n');
    assert.equal(sent.ref.moduleName, moduleName);
    assert.equal(sent.task.taskId, seen.PK);
    assert.equal(sent.task.threadId, 'thread-real');
    assert.equal(sent.task.messageId, seen.messageid_created);
    assert.equal(sent.outcome.task.PK, seen.PK);
    assert.equal(sent.outcome.task.messageid_created, seen.messageid_created);
    assert.deepEqual(sent.outcome.results, writtenResults);
    assert.equal(displayed, 'billing');
    assert.equal((await readImproveRequestProgress(receipt.ref))?.status, 'task');

    const repeated = await prepareImproveCalculationReceipt(captured.context, {
      changeId: receipt.ref.changeId, revisionId: receipt.ref.requestRevisionId,
    }, attempt);
    assert.equal(repeated.ok, false);
    if (repeated.ok) return;
    assert.match(repeated.reason, /still open/);
    assert.equal((await readActiveL4Change(project, moduleName))?.activeRevisionId, receipt.ref.requestRevisionId);
    const blocked = await sendImproveCalculationRequest(repeated, { run: runner });
    assert.equal(blocked.ok, false);
    assert.equal(calls.length, 1);

    const stored = await readImproveRequestProgress(receipt.ref);
    assert.equal(stored?.status, 'task');
    if (stored?.status !== 'task') return;
    const already = await sendImproveCalculationRequest({
      ok: true,
      ref: receipt.ref,
      request: receipt.request,
      claimed: true,
      authorizeSend: true,
      progress: stored,
    }, { run: runner });
    assert.equal(already.ok, false);
    assert.equal(calls.length, 1);

    const missing: ImproveCalculationTaskObservation = { PK: '', messageid_created: '', status: 'in progress' };
    const failing: ImproveCalculationRunner = async (name, request, progress, dependencies) => {
      calls.push({ moduleName: name, request, project: dependencies.project });
      await progress(missing);
      throw new Error('runner continued after a rejected callback');
    };
    const otherAttempt = { attemptId: 'attempt-missing', occurredAt: '2026-12-10T06:02:00.000Z' };
    seedModule(stor, 'billing');
    const billingWritten = await writeImproveContribution(project, 'billing', [contribution('billing', 'Billing window')]);
    const billingId = billingWritten.artifact.suggestions[0]?.id;
    assert.ok(billingId);
    await writeImproveDecision(project, 'billing', {
      id: 'hist-bill-send', suggestionId: billingId, action: 'selected', occurredAt: '2026-12-10T06:03:00.000Z',
      actorId: 'person', revisionRef: 'rev-bill-send', origin: 'human',
    });
    const billingContext = await readImproveCalculationContext(project, 'billing');
    assert.equal(billingContext.ok, true);
    if (!billingContext.ok) return;
    const billingReceipt = await prepareImproveCalculationReceipt(billingContext.context, { changeId: null, revisionId: null }, otherAttempt);
    assert.equal(billingReceipt.ok, true);
    if (!billingReceipt.ok) return;
    const rejected = await sendImproveCalculationRequest(billingReceipt, { run: failing });
    assert.equal(rejected.ok, false);
    if (rejected.ok) return;
    assert.match(rejected.reason, /identity missing/);
    assert.equal(calls.length, 2);
    assert.equal((await readImproveRequestProgress(billingReceipt.ref))?.status, 'attempted');

    const divergentCalls = calls.length;
    const divergent: ImproveCalculationRunner = async (name, request, progress, dependencies) => {
      calls.push({ moduleName: name, request, project: dependencies.project });
      await progress(seen);
      await progress({ PK: 'task/#other', messageid_created: 'thread-other/20261210060001', status: 'in progress' });
    };
    const conflictAttempt = { attemptId: 'attempt-conflict', occurredAt: '2026-12-10T06:04:00.000Z' };
    seedModule(stor, 'catalog');
    const catalogWritten = await writeImproveContribution(project, 'catalog', [contribution('catalog', 'Catalog window')]);
    const catalogId = catalogWritten.artifact.suggestions[0]?.id;
    assert.ok(catalogId);
    await writeImproveDecision(project, 'catalog', {
      id: 'hist-cat', suggestionId: catalogId, action: 'selected', occurredAt: '2026-12-10T06:05:00.000Z',
      actorId: 'person', revisionRef: 'rev-cat', origin: 'human',
    });
    const catalogContext = await readImproveCalculationContext(project, 'catalog');
    assert.equal(catalogContext.ok, true);
    if (!catalogContext.ok) return;
    const catalogReceipt = await prepareImproveCalculationReceipt(catalogContext.context, { changeId: null, revisionId: null }, conflictAttempt);
    assert.equal(catalogReceipt.ok, true);
    if (!catalogReceipt.ok) return;
    const conflict = await sendImproveCalculationRequest(catalogReceipt, { run: divergent });
    assert.equal(conflict.ok, false);
    if (conflict.ok) return;
    assert.match(conflict.reason, /conflict/);
    assert.equal(calls.length, divergentCalls + 1);
    const kept = await readImproveRequestProgress(catalogReceipt.ref);
    assert.equal(kept?.status, 'task');
    if (kept?.status === 'task') assert.equal(kept.task.taskId, seen.PK);
  } finally {
    stor.restore();
  }
});

test('the same claimed receipt sends once, including two calls before the task is stored', async () => {
  const stor = installStor();
  const attempt = { attemptId: 'attempt-once', occurredAt: '2026-12-10T07:00:00.000Z' };
  const seen: ImproveCalculationTaskObservation = {
    PK: 'task/#once', messageid_created: 'thread-once/20261210070000', status: 'in progress',
  };
  try {
    seedModule(stor, moduleName);
    const written = await writeImproveContribution(project, moduleName, [contribution(moduleName, 'Ship window')]);
    const suggestionId = written.artifact.suggestions[0]?.id;
    assert.ok(suggestionId);
    await writeImproveDecision(project, moduleName, {
      id: 'hist-once', suggestionId, action: 'selected', occurredAt: '2026-12-10T07:01:00.000Z',
      actorId: 'person', revisionRef: 'rev-once', origin: 'human',
    });
    const captured = await readImproveCalculationContext(project, moduleName);
    assert.equal(captured.ok, true);
    if (!captured.ok) return;
    const receipt = await prepareImproveCalculationReceipt(captured.context, { changeId: null, revisionId: null }, attempt);
    assert.equal(receipt.ok, true);
    if (!receipt.ok) return;
    assert.equal(receipt.claimed, true);

    let calls = 0;
    const onceResults = ['{"written":true,"files":[]}'];
    const runner: ImproveCalculationRunner = async (_name, _request, progress) => {
      calls += 1;
      const before = await readImproveRequestProgress(receipt.ref);
      assert.equal(before?.status, 'attempted');
      await progress(seen);
      return { task: seen, results: onceResults };
    };
    const first = await sendImproveCalculationRequest(receipt, { run: runner });
    const second = await sendImproveCalculationRequest(receipt, { run: runner });
    assert.equal(first.ok, true);
    if (first.ok) assert.deepEqual(first.outcome.results, onceResults);
    assert.equal(second.ok, false);
    if (second.ok) return;
    assert.match(second.reason, /already used/);
    assert.equal(calls, 1);
    assert.equal((await readImproveRequestProgress(receipt.ref))?.status, 'task');

    seedModule(stor, 'billing');
    const billingWritten = await writeImproveContribution(project, 'billing', [contribution('billing', 'Billing window')]);
    const billingId = billingWritten.artifact.suggestions[0]?.id;
    assert.ok(billingId);
    await writeImproveDecision(project, 'billing', {
      id: 'hist-race', suggestionId: billingId, action: 'selected', occurredAt: '2026-12-10T07:02:00.000Z',
      actorId: 'person', revisionRef: 'rev-race', origin: 'human',
    });
    const billingContext = await readImproveCalculationContext(project, 'billing');
    assert.equal(billingContext.ok, true);
    if (!billingContext.ok) return;
    const raced = await prepareImproveCalculationReceipt(
      billingContext.context,
      { changeId: null, revisionId: null },
      { attemptId: 'attempt-race', occurredAt: '2026-12-10T07:03:00.000Z' },
    );
    assert.equal(raced.ok, true);
    if (!raced.ok) return;
    let racedCalls = 0;
    let release: () => void = () => {};
    let entered: () => void = () => {};
    const gate = new Promise<void>(resolve => { release = resolve; });
    const started = new Promise<void>(resolve => { entered = resolve; });
    const slow: ImproveCalculationRunner = async (_name, _request, progress) => {
      racedCalls += 1;
      entered();
      await gate;
      await progress(seen);
      return { task: seen, results: ['{"written":true,"files":[]}'] };
    };
    const pending = Promise.all([
      sendImproveCalculationRequest(raced, { run: slow }),
      sendImproveCalculationRequest(raced, { run: slow }),
    ]);
    await started;
    assert.equal(racedCalls, 1);
    assert.equal((await readImproveRequestProgress(raced.ref))?.status, 'attempted');
    release();
    const [won, lost] = await pending;
    assert.equal(racedCalls, 1);
    assert.equal(won.ok, true);
    assert.equal(lost.ok, false);
    if (lost.ok) return;
    assert.match(lost.reason, /already used/);
    assert.equal((await readImproveRequestProgress(raced.ref))?.status, 'task');
  } finally {
    stor.restore();
  }
});

test('a copied receipt is the same claim, including a concurrent copy and a runner error', async () => {
  const stor = installStor();
  const seen: ImproveCalculationTaskObservation = {
    PK: 'task/#copy', messageid_created: 'thread-copy/20261210080000', status: 'in progress',
  };
  const copyOf = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
  async function claimed(name: string, attemptId: string) {
    seedModule(stor, name);
    const written = await writeImproveContribution(project, name, [contribution(name, `${name} window`)]);
    const suggestionId = written.artifact.suggestions[0]?.id;
    assert.ok(suggestionId);
    await writeImproveDecision(project, name, {
      id: `hist-${attemptId}`, suggestionId, action: 'selected', occurredAt: '2026-12-10T08:01:00.000Z',
      actorId: 'person', revisionRef: `rev-${attemptId}`, origin: 'human',
    });
    const captured = await readImproveCalculationContext(project, name);
    assert.equal(captured.ok, true);
    if (!captured.ok) throw new Error('context');
    const receipt = await prepareImproveCalculationReceipt(
      captured.context,
      { changeId: null, revisionId: null },
      { attemptId, occurredAt: '2026-12-10T08:00:00.000Z' },
    );
    assert.equal(receipt.ok, true);
    if (!receipt.ok) throw new Error('receipt');
    return receipt;
  }
  try {
    const receipt = await claimed(moduleName, 'attempt-copy');
    let calls = 0;
    let release: () => void = () => {};
    let entered: () => void = () => {};
    const gate = new Promise<void>(resolve => { release = resolve; });
    const started = new Promise<void>(resolve => { entered = resolve; });
    const slow: ImproveCalculationRunner = async (_name, request, progress) => {
      calls += 1;
      assert.equal(request, receipt.request);
      entered();
      await gate;
      await progress(seen);
      return { task: seen, results: ['{"written":true,"files":[]}'] };
    };
    const first = sendImproveCalculationRequest(receipt, { run: slow });
    await started;
    const clone = copyOf(receipt);
    assert.notEqual(clone, receipt);
    const second = await sendImproveCalculationRequest(clone, { run: slow });
    assert.equal(second.ok, false);
    if (second.ok) return;
    assert.match(second.reason, /already used/);
    assert.equal(calls, 1);
    assert.equal((await readImproveRequestProgress(receipt.ref))?.status, 'attempted');
    release();
    const finished = await first;
    assert.equal(finished.ok, true);
    assert.equal(calls, 1);
    const after = await sendImproveCalculationRequest(copyOf(receipt), { run: slow });
    assert.equal(after.ok, false);
    if (after.ok) return;
    assert.match(after.reason, /already used/);
    assert.equal(calls, 1);
    assert.equal((await readImproveRequestProgress(receipt.ref))?.status, 'task');

    const raced = await claimed('billing', 'attempt-copy-race');
    let racedCalls = 0;
    const parallel: ImproveCalculationRunner = async (_name, request, progress) => {
      racedCalls += 1;
      assert.equal(request, raced.request);
      const task = { ...seen, PK: 'task/#copy-race', messageid_created: 'thread-copy-race/20261210080001' };
      await progress(task);
      return { task, results: ['{"written":true,"files":[]}'] };
    };
    const left = copyOf(raced);
    const right = copyOf(raced);
    const [won, lost] = await Promise.all([
      sendImproveCalculationRequest(left, { run: parallel }),
      sendImproveCalculationRequest(right, { run: parallel }),
    ]);
    assert.equal(racedCalls, 1);
    const oks = [won.ok, lost.ok].filter(Boolean);
    assert.equal(oks.length, 1);
    const refused = won.ok ? lost : won;
    assert.equal(refused.ok, false);
    if (refused.ok) return;
    assert.match(refused.reason, /already used/);
    assert.equal((await readImproveRequestProgress(raced.ref))?.status, 'task');

    const broken = await claimed('catalog', 'attempt-copy-fail');
    let failedCalls = 0;
    const failing: ImproveCalculationRunner = async () => {
      failedCalls += 1;
      throw new Error('runner failed before a task');
    };
    const failed = await sendImproveCalculationRequest(broken, { run: failing });
    assert.equal(failed.ok, false);
    if (failed.ok) return;
    assert.match(failed.reason, /runner failed/);
    assert.equal((await readImproveRequestProgress(broken.ref))?.status, 'attempted');
    const retry = await sendImproveCalculationRequest(copyOf(broken), { run: failing });
    assert.equal(retry.ok, false);
    if (retry.ok) return;
    assert.match(retry.reason, /already used/);
    assert.equal(failedCalls, 1);
    assert.equal((await readImproveRequestProgress(broken.ref))?.status, 'attempted');
  } finally {
    stor.restore();
  }
});

test('a new action seals another revision and keeps the previous manual request', async () => {
  const stor = installStor();
  const attempt = { attemptId: 'attempt-new-seal', occurredAt: '2026-12-10T09:00:00.000Z' };
  try {
    seedModule(stor, moduleName);
    const written = await writeImproveContribution(project, moduleName, [contribution(moduleName, 'Ship window')]);
    const suggestionId = written.artifact.suggestions[0]?.id;
    assert.ok(suggestionId);
    await writeImproveDecision(project, moduleName, {
      id: 'hist-new-seal', suggestionId, action: 'selected', occurredAt: '2026-12-10T09:01:00.000Z',
      actorId: 'person', revisionRef: 'rev-new-seal', origin: 'human',
    });
    const captured = await readImproveCalculationContext(project, moduleName);
    assert.equal(captured.ok, true);
    if (!captured.ok) return;
    const built = await prepareImproveCalculationRequest(captured.context);
    assert.equal(built.ok, true);
    if (!built.ok || built.request == null) return;
    const manual = await saveChangeRequest(project, moduleName, 'manual request without newline', null, null);
    const active = await readActiveL4Change(project, moduleName);
    assert.equal(active?.changeId, manual.changeId);
    assert.equal(active?.activeRevisionId, manual.revisionId);
    const keysBefore = [...stor.contents.keys()];

    const created = await prepareImproveCalculationReceipt(captured.context, {
      changeId: active?.changeId ?? null,
      revisionId: active?.activeRevisionId ?? null,
    }, attempt);
    assert.equal(created.ok, true);
    if (!created.ok) return;
    assert.equal(created.request, built.request);
    assert.notEqual(created.ref.requestRevisionId, manual.revisionId);
    assert.equal(created.ref.changeId, manual.changeId);
    const kept = await readSealedL4Candidate(project, moduleName, manual.changeId, manual.revisionId);
    assert.equal(kept?.request, 'manual request without newline');
    const fresh = await readSealedL4Candidate(project, moduleName, created.ref.changeId, created.ref.requestRevisionId);
    assert.equal(fresh?.request, built.request);
    assert.equal((await readActiveL4Change(project, moduleName))?.activeRevisionId, created.ref.requestRevisionId);
    assert.equal(keysBefore.some(key => key.includes('/pipeline/improve/')), false);
    assert.equal([...stor.contents.keys()].some(key => key.includes(`${manual.revisionId}`)), true);

    const conflictKeys = new Set(stor.contents.keys());
    const conflict = await prepareImproveCalculationReceipt(captured.context, {
      changeId: created.ref.changeId,
      revisionId: manual.revisionId,
    }, { attemptId: 'attempt-conflict', occurredAt: '2026-12-10T09:02:00.000Z' });
    assert.equal(conflict.ok, false);
    if (conflict.ok) return;
    assert.match(conflict.reason, /still open/);
    assert.deepEqual(new Set(stor.contents.keys()), conflictKeys);

    seedModule(stor, 'billing');
    const billingWritten = await writeImproveContribution(project, 'billing', [contribution('billing', 'Billing window')]);
    const billingId = billingWritten.artifact.suggestions[0]?.id;
    assert.ok(billingId);
    await writeImproveDecision(project, 'billing', {
      id: 'hist-conflict', suggestionId: billingId, action: 'selected', occurredAt: '2026-12-10T09:03:00.000Z',
      actorId: 'person', revisionRef: 'rev-conflict', origin: 'human',
    });
    const billing = await readImproveCalculationContext(project, 'billing');
    assert.equal(billing.ok, true);
    if (!billing.ok) return;
    const bare = await saveChangeRequest(project, 'billing', 'other manual', null, null);
    const billingKeys = new Set([...stor.contents.keys()].filter(key => key.includes('billing/')));
    const revisionConflict = await prepareImproveCalculationReceipt(billing.context, {
      changeId: bare.changeId,
      revisionId: 'rev-stale',
    }, attempt);
    assert.equal(revisionConflict.ok, false);
    if (revisionConflict.ok) return;
    assert.match(revisionConflict.reason, /revision conflict/);
    assert.deepEqual(new Set([...stor.contents.keys()].filter(key => key.includes('billing/'))), billingKeys);
    assert.equal((await readActiveL4Change(project, 'billing'))?.activeRevisionId, bare.revisionId);
  } finally {
    stor.restore();
  }
});

test('resume reads R0 while R1 is active and does not seal or execute', async () => {
  const stor = installStor();
  const attempt = { attemptId: 'attempt-resume', occurredAt: '2026-12-10T10:00:00.000Z' };
  try {
    seedModule(stor, moduleName);
    const written = await writeImproveContribution(project, moduleName, [contribution(moduleName, 'Ship window')]);
    const suggestionId = written.artifact.suggestions[0]?.id;
    assert.ok(suggestionId);
    await writeImproveDecision(project, moduleName, {
      id: 'hist-resume', suggestionId, action: 'selected', occurredAt: '2026-12-10T10:01:00.000Z',
      actorId: 'person', revisionRef: 'rev-resume', origin: 'human',
    });
    const captured = await readImproveCalculationContext(project, moduleName);
    assert.equal(captured.ok, true);
    if (!captured.ok) return;
    const receipt = await prepareImproveCalculationReceipt(captured.context, { changeId: null, revisionId: null }, attempt);
    assert.equal(receipt.ok, true);
    if (!receipt.ok) return;
    const later = await saveChangeRequest(
      project,
      moduleName,
      'later prompt revision\n',
      receipt.ref.changeId,
      receipt.ref.requestRevisionId,
    );
    assert.notEqual(later.revisionId, receipt.ref.requestRevisionId);
    const active = await readActiveL4Change(project, moduleName);
    assert.equal(active?.activeRevisionId, later.revisionId);
    const keys = new Set(stor.contents.keys());

    const lookup = await findImproveRequestProgress({
      project,
      moduleName,
      changeId: receipt.ref.changeId,
    });
    const byRef = await readImproveRequestProgress(receipt.ref);
    assert.equal(lookup.status, 'found');
    if (lookup.status !== 'found') return;
    assert.equal(lookup.candidates[0]?.binding.ref.requestRevisionId, receipt.ref.requestRevisionId);
    assert.notEqual(lookup.candidates[0]?.binding.ref.requestRevisionId, later.revisionId);
    assert.equal(byRef?.status, 'attempted');
    assert.equal(byRef?.binding.ref.requestRevisionId, receipt.ref.requestRevisionId);
    assert.equal(byRef?.binding.request, receipt.request);
    assert.equal((await readActiveL4Change(project, moduleName))?.activeRevisionId, later.revisionId);
    assert.deepEqual(new Set(stor.contents.keys()), keys);
    assert.equal([...keys].some(key => key.endsWith(':task.json')), false);
  } finally {
    stor.restore();
  }
});

test('send returns the runner outcome and refuses a missing or divergent final task without a second execute', async () => {
  const stor = installStor();
  const copyOf = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
  async function claimed(name: string, attemptId: string) {
    seedModule(stor, name);
    const written = await writeImproveContribution(project, name, [contribution(name, `${name} window`)]);
    const suggestionId = written.artifact.suggestions[0]?.id;
    assert.ok(suggestionId);
    await writeImproveDecision(project, name, {
      id: `hist-${attemptId}`, suggestionId, action: 'selected', occurredAt: '2026-12-10T11:01:00.000Z',
      actorId: 'person', revisionRef: `rev-${attemptId}`, origin: 'human',
    });
    const captured = await readImproveCalculationContext(project, name);
    assert.equal(captured.ok, true);
    if (!captured.ok) throw new Error('context');
    const receipt = await prepareImproveCalculationReceipt(
      captured.context,
      { changeId: null, revisionId: null },
      { attemptId, occurredAt: '2026-12-10T11:00:00.000Z' },
    );
    assert.equal(receipt.ok, true);
    if (!receipt.ok) throw new Error('receipt');
    return receipt;
  }
  const recorded: ImproveCalculationTaskObservation = {
    PK: 'task/#outcome', messageid_created: 'thread-outcome/20261210110000', status: 'done',
  };
  try {
    const receipt = await claimed(moduleName, 'attempt-outcome');
    const results = ['{"written":true,"files":["l4/orders/orders.defs.ts"]}'];
    let calls = 0;
    const runner: ImproveCalculationRunner = async (_name, request, progress) => {
      calls += 1;
      assert.equal(request, receipt.request);
      assert.equal(request.endsWith('\n'), true);
      await progress(recorded);
      return { task: recorded, results };
    };
    const sent = await sendImproveCalculationRequest(receipt, { run: runner });
    assert.equal(sent.ok, true);
    if (!sent.ok) return;
    assert.equal(calls, 1);
    assert.deepEqual(sent.outcome.results, results);
    assert.equal(sent.outcome.task.PK, recorded.PK);
    assert.equal(sent.task.taskId, recorded.PK);
    assert.equal(sent.task.threadId, 'thread-outcome');
    assert.equal(sent.task.messageId, recorded.messageid_created);
    const stored = await readImproveRequestProgress(receipt.ref);
    assert.equal(stored?.status, 'task');
    if (stored?.status === 'task') {
      assert.equal(stored.task.taskId, recorded.PK);
      assert.equal(stored.binding.request, receipt.request);
    }
    const again = await sendImproveCalculationRequest(copyOf(receipt), { run: runner });
    assert.equal(again.ok, false);
    assert.equal(calls, 1);

    const missing = await claimed('billing', 'attempt-outcome-missing');
    let missingCalls = 0;
    const silent: ImproveCalculationRunner = async (_name, request, progress) => {
      missingCalls += 1;
      assert.equal(request, missing.request);
      await progress(recorded);
      return { task: recorded };
    };
    const refused = await sendImproveCalculationRequest(missing, { run: silent });
    assert.equal(refused.ok, false);
    if (refused.ok) return;
    assert.match(refused.reason, /outcome is missing/);
    assert.equal(missingCalls, 1);
    const missingStored = await readImproveRequestProgress(missing.ref);
    assert.equal(missingStored?.status, 'task');
    if (missingStored?.status === 'task') assert.equal(missingStored.task.taskId, recorded.PK);
    const missingRetry = await sendImproveCalculationRequest(copyOf(missing), { run: silent });
    assert.equal(missingRetry.ok, false);
    if (missingRetry.ok) return;
    assert.match(missingRetry.reason, /already used/);
    assert.equal(missingCalls, 1);

    const divergent = await claimed('catalog', 'attempt-outcome-diverge');
    let divergentCalls = 0;
    const other: ImproveCalculationRunner = async (_name, request, progress) => {
      divergentCalls += 1;
      assert.equal(request, divergent.request);
      await progress(recorded);
      return {
        task: { PK: 'task/#other-final', messageid_created: 'thread-other/20261210110001', status: 'done' },
        results,
      };
    };
    const conflict = await sendImproveCalculationRequest(divergent, { run: other });
    assert.equal(conflict.ok, false);
    if (conflict.ok) return;
    assert.match(conflict.reason, /diverges/);
    assert.equal(divergentCalls, 1);
    const divergentStored = await readImproveRequestProgress(divergent.ref);
    assert.equal(divergentStored?.status, 'task');
    if (divergentStored?.status === 'task') assert.equal(divergentStored.task.taskId, recorded.PK);
    assert.equal(divergentStored?.binding.request, divergent.request);
    const divergentRetry = await sendImproveCalculationRequest(copyOf(divergent), { run: other });
    assert.equal(divergentRetry.ok, false);
    if (divergentRetry.ok) return;
    assert.match(divergentRetry.reason, /already used/);
    assert.equal(divergentCalls, 1);
  } finally {
    stor.restore();
  }
});

test('send and seal keeps the original request newline and does not retry a divergent operation', async () => {
  const stor = installStor();
  const copyOf = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
  async function claimed(name: string, attemptId: string) {
    seedModule(stor, name);
    const written = await writeImproveContribution(project, name, [contribution(name, `${name} window`)]);
    const suggestionId = written.artifact.suggestions[0]?.id;
    assert.ok(suggestionId);
    await writeImproveDecision(project, name, {
      id: `hist-${attemptId}`, suggestionId, action: 'selected', occurredAt: '2026-12-10T12:01:00.000Z',
      actorId: 'person', revisionRef: `rev-${attemptId}`, origin: 'human',
    });
    const captured = await readImproveCalculationContext(project, name);
    assert.equal(captured.ok, true);
    if (!captured.ok) throw new Error('context');
    const receipt = await prepareImproveCalculationReceipt(
      captured.context,
      { changeId: null, revisionId: null },
      { attemptId, occurredAt: '2026-12-10T12:00:00.000Z' },
    );
    assert.equal(receipt.ok, true);
    if (!receipt.ok) throw new Error('receipt');
    return receipt;
  }
  const recorded: ImproveCalculationTaskObservation = {
    PK: 'task-seal-1', messageid_created: 'thread-seal/message-1', status: 'done',
  };
  try {
    const invalid = await sendAndSealImproveCalculationRequest(
      { ok: false, reason: 'improve request receipt is invalid' },
      { run: async () => { throw new Error('runner'); } },
    );
    assert.equal(invalid.ok, false);
    if (invalid.ok) return;
    assert.equal(invalid.reason, 'improve request receipt is invalid');

    const receipt = await claimed(moduleName, 'attempt-seal');
    const operation = 'op-seal-1';
    const operationPath = `l4/${moduleName}/tobe/operations/${operation}.json`;
    const results = [JSON.stringify({
      written: true,
      files: [operationPath],
      report: { written: true, request: receipt.request },
    })];
    let calls = 0;
    const runner: ImproveCalculationRunner = async (_name, request, progress) => {
      calls += 1;
      assert.equal(request, receipt.request);
      await progress(recorded);
      await writeJson(
        { project, level: 4, folder: `${moduleName}/tobe/operations`, shortName: operation, extension: '.json' },
        { source: 'prompt', taskId: recorded.PK, request, changes: [{ file: 'module.defs.ts', jsonPath: 'title' }] },
      );
      return { task: recorded, results };
    };
    const sealed = await sendAndSealImproveCalculationRequest(receipt, { run: runner });
    assert.equal(sealed.ok, true);
    if (!sealed.ok) return;
    assert.equal(calls, 1);
    assert.equal(sealed.ref.requestRevisionId, receipt.ref.requestRevisionId);
    assert.equal(sealed.task.taskId, recorded.PK);
    assert.deepEqual(sealed.outcome.results, results);
    assert.equal(sealed.manifest.improvePrompt?.requestRevisionId, receipt.ref.requestRevisionId);
    assert.equal(sealed.manifest.improvePrompt?.attemptId, 'attempt-seal');
    assert.equal(sealed.manifest.improvePrompt?.taskId, recorded.PK);
    assert.notEqual(sealed.manifest.revisionId, receipt.ref.requestRevisionId);
    const r1 = await readSealedL4Candidate(project, moduleName, receipt.ref.changeId, sealed.manifest.revisionId);
    assert.equal(r1?.request, receipt.request);
    assert.equal(r1?.request.endsWith('\n'), true);
    assert.deepEqual(await findImprovePostPromptRevision(receipt.ref), {
      status: 'found', manifest: sealed.manifest, activation: 'active',
    });
    const again = await sendAndSealImproveCalculationRequest(copyOf(receipt), { run: runner });
    assert.equal(again.ok, false);
    assert.equal(calls, 1);

    const divergent = await claimed('billing', 'attempt-seal-diverge');
    let divergentCalls = 0;
    const mismatch: ImproveCalculationRunner = async (_name, request, progress) => {
      divergentCalls += 1;
      await progress(recorded);
      await writeJson(
        { project, level: 4, folder: 'billing/tobe/operations', shortName: 'op-seal-mismatch', extension: '.json' },
        { source: 'prompt', taskId: recorded.PK, request: `${request}other\n`, changes: [{ file: 'module.defs.ts', jsonPath: 'title' }] },
      );
      return {
        task: recorded,
        results: [JSON.stringify({
          written: true,
          files: ['l4/billing/tobe/operations/op-seal-mismatch.json'],
          report: { written: true, request },
        })],
      };
    };
    const refused = await sendAndSealImproveCalculationRequest(divergent, { run: mismatch });
    assert.equal(refused.ok, false);
    if (refused.ok) return;
    assert.match(refused.reason, /operation receipt/);
    assert.equal(divergentCalls, 1);
    assert.deepEqual(await findImprovePostPromptRevision(divergent.ref), { status: 'missing' });
    const retry = await sendAndSealImproveCalculationRequest(copyOf(divergent), { run: mismatch });
    assert.equal(retry.ok, false);
    if (retry.ok) return;
    assert.match(retry.reason, /already used/);
    assert.equal(divergentCalls, 1);
    assert.deepEqual(await findImprovePostPromptRevision(divergent.ref), { status: 'missing' });
  } finally {
    stor.restore();
  }
});
