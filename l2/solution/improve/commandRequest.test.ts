/// <mls fileReference="_102035_/l2/solution/improve/commandRequest.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { tobeArtifactFileInfo } from '/_102035_/l2/solution/candidate/tobePaths.js';
import { readActiveL4Change } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { prepareImproveCommandRequest } from '/_102035_/l2/solution/improve/commandRequest.ts';
import { improveSelectedIds } from '/_102035_/l2/solution/improve/model.js';
import { findImproveRequestProgress } from '/_102035_/l2/solution/improve/round.js';
import { improveArtifactInfo, readImproveStore, writeImproveContribution, writeImproveDecision } from '/_102035_/l2/solution/improve/store.js';

const project = 102035;
const moduleName = 'orders';
const when = '2026-12-19T12:00:00.000Z';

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

function contribution(name: string, title: string, cause = 'definition.omits.ship.window') {
  return {
    moduleName: name,
    seenAt: '2026-12-10T03:00:00.000Z',
    baseRevision: 'base-seed',
    requirement: 'req.' + cause,
    target: 'field.deliveryDate',
    cause,
    source: { producer: 'plannerL1', layer: 'L1', code: 'definition.omits.ship.window', authorId: 'plannerL1', evidenceRefs: ['evidence:window'] },
    title,
    motivation: 'definition omits the window',
    priority: 'must' as const,
    proposedChange: 'declare the window',
    verificationStatus: 'verified' as const,
    classification: 'moduleGap' as const,
  };
}

function improveSource(stor: ReturnType<typeof installStor>): string {
  const info = improveArtifactInfo(project, moduleName);
  return stor.contents.get(stor.keyOf(info)) || '';
}

function receiptPaths(stor: ReturnType<typeof installStor>): string[] {
  return Object.values(stor.files)
    .map(file => `${file.folder}/${file.shortName}${file.extension}`)
    .filter(path => path.includes('/pipeline/'))
    .sort();
}

async function seedSuggestion(title: string, cause?: string): Promise<string> {
  const written = await writeImproveContribution(project, moduleName, [contribution(moduleName, title, cause)]);
  const id = written.artifact.suggestions.find(item => item.title === title)?.id;
  assert.ok(id);
  return id;
}

test('a command for one already selected id records a human binding and a claim', async () => {
  const stor = installStor();
  try {
    seedModule(stor, moduleName);
    const suggestionId = await seedSuggestion('Ship window');
    await writeImproveDecision(project, moduleName, {
      id: 'hist-select', suggestionId, action: 'selected', occurredAt: '2026-12-10T03:02:00.000Z',
      actorId: 'person', revisionRef: 'rev-select', origin: 'human',
    });
    const prepared = await prepareImproveCommandRequest({
      project, moduleName, ids: [suggestionId], actorId: 'person', now: () => when,
    });
    assert.equal(prepared.ok, true);
    if (!prepared.ok) return;
    assert.equal(prepared.request, '- declare the window\n');
    assert.ok(prepared.attemptId);
    const change = await readActiveL4Change(project, moduleName);
    assert.ok(change);
    const lookup = await findImproveRequestProgress({ project, moduleName, changeId: change.changeId });
    assert.equal(lookup.status, 'found');
    if (lookup.status !== 'found') return;
    assert.equal(lookup.candidates.length, 1);
    const progress = lookup.candidates[0];
    assert.equal(progress.status, 'attempted');
    if (progress.status !== 'attempted') return;
    assert.equal(progress.binding.origin, 'human');
    assert.deepEqual(progress.binding.selectedIds, [suggestionId]);
    assert.equal(progress.attempt.attemptId, prepared.attemptId);
  } finally {
    stor.restore();
  }
});

test('a command selects a missing id for the actor and then records the same receipt', async () => {
  const stor = installStor();
  try {
    seedModule(stor, moduleName);
    const suggestionId = await seedSuggestion('Ship window');
    const prepared = await prepareImproveCommandRequest({
      project, moduleName, ids: [suggestionId], actorId: 'commander', now: () => when,
    });
    assert.equal(prepared.ok, true);
    if (!prepared.ok) return;
    const artifact = await readImproveStore(project, moduleName);
    assert.deepEqual(improveSelectedIds(artifact), [suggestionId]);
    const decision = artifact.history.find(entry => entry.action === 'selected' && entry.suggestionId === suggestionId);
    assert.ok(decision);
    assert.equal(decision.actorId, 'commander');
    assert.equal(decision.origin, 'human');
    assert.match(decision.revisionRef, /^base-/);
    const change = await readActiveL4Change(project, moduleName);
    assert.ok(change);
    const lookup = await findImproveRequestProgress({ project, moduleName, changeId: change.changeId });
    assert.equal(lookup.status, 'found');
    if (lookup.status !== 'found') return;
    const progress = lookup.candidates[0];
    assert.equal(progress.status, 'attempted');
    if (progress.status !== 'attempted') return;
    assert.equal(progress.binding.origin, 'human');
    assert.equal(progress.attempt.attemptId, prepared.attemptId);
  } finally {
    stor.restore();
  }
});

test('another selected id refuses and writes nothing', async () => {
  const stor = installStor();
  try {
    seedModule(stor, moduleName);
    const kept = await seedSuggestion('Ship window');
    const other = await seedSuggestion('Other gap', 'definition.omits.other.gap');
    await writeImproveDecision(project, moduleName, {
      id: 'hist-other', suggestionId: other, action: 'selected', occurredAt: '2026-12-10T03:02:00.000Z',
      actorId: 'person', revisionRef: 'rev-other', origin: 'human',
    });
    const before = improveSource(stor);
    const pathsBefore = receiptPaths(stor);
    const prepared = await prepareImproveCommandRequest({
      project, moduleName, ids: [kept], actorId: 'person', now: () => when,
    });
    assert.equal(prepared.ok, false);
    if (prepared.ok) return;
    assert.equal(prepared.reason, `improve.selection_differs: the store selects ${other}; this command asks for ${kept}`);
    assert.equal(improveSource(stor), before);
    assert.deepEqual(receiptPaths(stor), pathsBefore);
  } finally {
    stor.restore();
  }
});

test('a second command while the receipt is open is refused', async () => {
  const stor = installStor();
  try {
    seedModule(stor, moduleName);
    const suggestionId = await seedSuggestion('Ship window');
    const first = await prepareImproveCommandRequest({
      project, moduleName, ids: [suggestionId], actorId: 'person', now: () => when,
    });
    assert.equal(first.ok, true);
    const second = await prepareImproveCommandRequest({
      project, moduleName, ids: [suggestionId], actorId: 'person', now: () => when,
    });
    assert.equal(second.ok, false);
    if (second.ok) return;
    assert.match(second.reason, /^improve\.request_refused: .*still open/);
  } finally {
    stor.restore();
  }
});

test('empty ids are refused before any write', async () => {
  const stor = installStor();
  try {
    seedModule(stor, moduleName);
    const before = improveSource(stor);
    const empty = await prepareImproveCommandRequest({ project, moduleName, ids: [], actorId: 'person', now: () => when });
    assert.equal(empty.ok, false);
    if (empty.ok) return;
    assert.match(empty.reason, /^improve\.ids_invalid:/);
    const blank = await prepareImproveCommandRequest({ project, moduleName, ids: ['  '], actorId: 'person', now: () => when });
    assert.equal(blank.ok, false);
    if (blank.ok) return;
    assert.match(blank.reason, /^improve\.ids_invalid:/);
    const actor = await prepareImproveCommandRequest({ project, moduleName, ids: ['sug-1'], actorId: '  ', now: () => when });
    assert.equal(actor.ok, false);
    if (actor.ok) return;
    assert.match(actor.reason, /^improve\.actor_missing:/);
    assert.equal(improveSource(stor), before);
    assert.deepEqual(receiptPaths(stor), []);
  } finally {
    stor.restore();
  }
});

test('an id missing from the artifact is refused and records no receipt', async () => {
  const stor = installStor();
  try {
    seedModule(stor, moduleName);
    await seedSuggestion('Ship window');
    const before = improveSource(stor);
    const pathsBefore = receiptPaths(stor);
    const prepared = await prepareImproveCommandRequest({
      project, moduleName, ids: ['sug-missing'], actorId: 'person', now: () => when,
    });
    assert.equal(prepared.ok, false);
    if (prepared.ok) return;
    assert.match(prepared.reason, /^improve\.selection_refused: .*not in the artifact/);
    assert.equal(improveSource(stor), before);
    assert.deepEqual(receiptPaths(stor), pathsBefore);
  } finally {
    stor.restore();
  }
});
