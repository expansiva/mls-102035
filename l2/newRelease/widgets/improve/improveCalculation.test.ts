/// <mls fileReference="_102035_/l2/newRelease/widgets/improve/improveCalculation.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { tobeArtifactFileInfo } from '/_102035_/l2/solution/candidate/tobePaths.js';
import { readActiveL4Change, readCurrentL4ReleaseId } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { saveChangeRequest } from '/_102035_/l2/newRelease/helpers/revisionSelection.js';
import { improveArtifactInfo, readImproveStore, writeImproveContribution, writeImproveDecision } from '/_102035_/l2/solution/improve/store.js';
import { writeSourceText } from '/_102035_/l2/solution/fs.js';
import { IMPROVE_SCHEMA_VERSION } from '/_102035_/l2/solution/improve/types.js';
import { prepareImproveCalculationReceipt, prepareImproveCalculationRequest, readImproveCalculationContext, revalidateImproveCalculationContext } from './improveCalculation.ts';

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
    assert.equal(repeated.ok, true);
    if (!repeated.ok) return;
    assert.equal(repeated.claimed, false);
    assert.equal(repeated.authorizeSend, false);
    assert.equal(repeated.request, first.request);
    assert.equal(repeated.ref.requestRevisionId, first.ref.requestRevisionId);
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
    const trimmed = await saveChangeRequest(project, 'billing', exact.request.replace(/\n$/, ''), null, null);
    const lostNewline = await prepareImproveCalculationReceipt(billing.context, {
      changeId: trimmed.changeId, revisionId: trimmed.revisionId,
    }, attempt);
    assert.equal(lostNewline.ok, false);
    if (lostNewline.ok) return;
    assert.match(lostNewline.reason, /bytes/);
    assert.equal([...stor.contents.keys()].some(key => key.includes('billing/pipeline/improve/')), false);
    assert.equal((await readImproveStore(project, 'billing')).history.some(entry => entry.action === 'calculated'), false);
  } finally {
    stor.restore();
  }
});
