/// <mls fileReference="_102035_/l2/solution/improve/store.test.ts" enhancement="_blank"/>
import assert from 'node:assert/strict';
import test from 'node:test';
import { setModuleRoot } from '/_102035_/l2/solution/fs.js';
import { improveOccurrenceId, improveSelectedIds, improveSuggestionIdForReport } from '/_102035_/l2/solution/improve/model.js';
import {
  captureImproveRevisionSnapshot,
  improveArtifactInfo,
  improveRevisionSnapshotInfo,
  readImproveRevisionSnapshot,
  readImproveStore,
  writeImproveContribution,
  writeImproveDecision,
} from '/_102035_/l2/solution/improve/store.js';
import { IMPROVE_SCHEMA_VERSION, type ImproveContribution, type ImproveHistoryEntry } from '/_102035_/l2/solution/improve/types.js';

const project = 102035;
const moduleName = 'orders';

function installStor() {
  const previous = (globalThis as { mls?: unknown }).mls;
  const files: Record<string, {
    project: number;
    level: number;
    folder: string;
    shortName: string;
    extension: string;
    status: string;
    versionRef: string;
    getContent: () => Promise<string>;
    getValueInfo: () => Promise<{ content: string }>;
  }> = {};
  const contents = new Map<string, string>();
  const keyOf = (info: { project: number; level: number; folder?: string; shortName: string; extension: string }) =>
    `${info.project}:${info.level}:${info.folder || ''}:${info.shortName}${info.extension}`;
  let failWrites = false;
  let refuseWrites = false;
  (globalThis as { mls?: unknown }).mls = {
    actualProject: project,
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: { project: number; level: number; folder?: string; shortName: string; extension: string; versionRef?: string }) => {
        const key = keyOf(info);
        const file = {
          project: info.project,
          level: info.level,
          folder: info.folder || '',
          shortName: info.shortName,
          extension: info.extension,
          status: 'new',
          versionRef: info.versionRef || '0',
          getContent: async () => contents.get(key) || '',
          getValueInfo: async () => ({ content: contents.get(key) || '' }),
        };
        files[key] = file;
        return file;
      },
      localStor: {
        setContent: async (file: { project: number; level: number; folder?: string; shortName: string; extension: string }, value: { content: string }) => {
          if (failWrites) throw new Error('the store refused the write');
          if (refuseWrites) return false;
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
    fail: (value: boolean) => { failWrites = value; },
    refuse: (value: boolean) => { refuseWrites = value; },
    restore: () => { (globalThis as { mls?: unknown }).mls = previous; },
  };
}

function contribution(cause: string): ImproveContribution {
  return {
    moduleName,
    seenAt: '2026-12-10T03:00:00.000Z',
    baseRevision: 'base1',
    requirement: 'req.ship.window',
    target: 'field.deliveryDate',
    cause,
    source: { producer: 'plannerL1', layer: 'L1', code: cause, authorId: 'plannerL1', evidenceRefs: [`evidence:${cause}`] },
    title: `Gap ${cause}`,
    motivation: 'definition omits the window',
    priority: 'must',
    proposedChange: 'declare the window',
    verificationStatus: 'verified',
    classification: 'moduleGap',
  };
}

test('missing improve file reads empty and write/read/reload keeps the artifact', async () => {
  const stor = installStor();
  try {
    setModuleRoot(moduleName, `${moduleName}/tobe/plan`);
    assert.deepEqual((await readImproveStore(project, moduleName)).reports, []);
    const written = await writeImproveContribution(project, moduleName, [contribution('definition.omits.ship.window')]);
    const info = improveArtifactInfo(project, moduleName);
    assert.equal(info.folder, moduleName);
    assert.equal(written.path, `l4/${moduleName}/improve.defs.ts`);
    const source = stor.contents.get(stor.keyOf(info)) || '';
    assert.match(source, /import type \{ ImproveArtifact \} from '\/_102035_\/l2\/solution\/improve\/types\.js'/);
    assert.match(source, /import type \{ Ns5Readonly \} from '\/_102035_\/l2\/solution\/types\.js'/);
    assert.match(source, /as const satisfies Ns5Readonly<ImproveArtifact>/);
    assert.equal(source.includes('http'), false);
    const reloaded = await readImproveStore(project, moduleName);
    assert.equal(reloaded.schemaVersion, IMPROVE_SCHEMA_VERSION);
    assert.equal(reloaded.reports.length, 1);
    assert.equal(reloaded.suggestions[0].id, improveSuggestionIdForReport(improveOccurrenceId({
      moduleName, requirement: 'req.ship.window', target: 'field.deliveryDate', cause: 'definition.omits.ship.window',
    })));
  } finally {
    setModuleRoot(moduleName, null);
    stor.restore();
  }
});

test('concurrent contribution and decision on the same module both survive', async () => {
  const stor = installStor();
  try {
    const first = await writeImproveContribution(project, moduleName, [contribution('cause.one')]);
    const suggestionId = first.artifact.suggestions[0].id;
    const decision: ImproveHistoryEntry = {
      id: 'hist-select-1',
      suggestionId,
      action: 'selected',
      occurredAt: '2026-12-10T03:01:00.000Z',
      actorId: 'person',
      revisionRef: 'rev1',
      origin: 'human',
      baseRevision: 'base1',
      candidateRef: 'candidate:rev1',
    };
    const [second, decided] = await Promise.all([
      writeImproveContribution(project, moduleName, [contribution('cause.two')]),
      writeImproveDecision(project, moduleName, decision),
    ]);
    assert.equal(second.artifact.reports.length, 2);
    assert.equal(decided.applied, true);
    const reloaded = await readImproveStore(project, moduleName);
    assert.equal(reloaded.reports.length, 2);
    assert.equal(reloaded.history.some(entry => entry.id === 'hist-select-1'), true);
  } finally {
    stor.restore();
  }
});

test('unreadable, foreign and partial artifacts throw and keep the bytes', async () => {
  const stor = installStor();
  try {
    const info = improveArtifactInfo(project, moduleName);
    const key = stor.keyOf(info);
    const file = await (globalThis as { mls: { stor: { addOrUpdateFile: (info: unknown) => Promise<unknown> } } }).mls.stor.addOrUpdateFile(info);
    const put = async (source: string) => {
      await (globalThis as { mls: { stor: { localStor: { setContent: (file: unknown, value: { content: string }) => Promise<boolean> } } } }).mls.stor.localStor.setContent(file, { content: source });
    };
    await put('export const improve = { broken');
    await assert.rejects(() => readImproveStore(project, moduleName), /unreadable/);
    assert.equal(stor.contents.get(key), 'export const improve = { broken');
    const foreign = {
      schemaVersion: IMPROVE_SCHEMA_VERSION,
      moduleName: 'other',
      reports: [],
      suggestions: [],
      history: [],
    };
    await put(`export const improve = ${JSON.stringify(foreign)} as const;\n`);
    await assert.rejects(() => readImproveStore(project, moduleName), /moduleName/);
    await put(`export const improve = ${JSON.stringify({ ...foreign, moduleName, schemaVersion: 'other' })} as const;\n`);
    await assert.rejects(() => readImproveStore(project, moduleName), /schemaVersion/);
    await put(`export const improve = ${JSON.stringify({ schemaVersion: IMPROVE_SCHEMA_VERSION, moduleName, reports: {}, suggestions: [], history: [] })} as const;\n`);
    await assert.rejects(() => writeImproveContribution(project, moduleName, [contribution('cause.one')]), /partial/);
    assert.match(stor.contents.get(key) || '', /"reports":\{\}/);
    await put(`export const improve = ${JSON.stringify({ schemaVersion: IMPROVE_SCHEMA_VERSION, moduleName, reports: [], suggestions: [], history: [] })} as const;\n`);
    const before = stor.contents.get(key);
    stor.fail(true);
    await assert.rejects(() => writeImproveContribution(project, moduleName, [contribution('cause.one')]), /refused the write/);
    assert.equal(stor.contents.get(key), before);
    stor.fail(false);
    stor.refuse(true);
    await assert.rejects(() => writeImproveContribution(project, moduleName, [contribution('cause.one')]), /write could not be verified/);
    assert.equal(stor.contents.get(key), before);
    stor.refuse(false);
    const refused = await writeImproveDecision(project, moduleName, {
      id: 'missing', suggestionId: 'sug:none', action: 'dismissed', occurredAt: '2026-12-10T03:02:00.000Z',
      actorId: 'person', revisionRef: 'rev1', origin: 'human',
    });
    assert.equal(refused.applied, false);
    assert.match(refused.reason || '', /not in the artifact/);
  } finally {
    stor.restore();
  }
});

test('a revision snapshot is immutable, idempotent, and is not the current artifact', async () => {
  const stor = installStor();
  try {
    const written = await writeImproveContribution(project, moduleName, [contribution('cause.one'), contribution('cause.two')]);
    const [dismissed, selected] = written.artifact.suggestions;
    const suggestionId = dismissed.id;
    await writeImproveDecision(project, moduleName, {
      id: 'hist-select', suggestionId: selected.id, action: 'selected', occurredAt: '2026-12-10T03:02:00.000Z',
      actorId: 'person', revisionRef: 'rev1', origin: 'human',
    });
    await writeImproveDecision(project, moduleName, {
      id: 'hist-dismiss', suggestionId, action: 'dismissed', occurredAt: '2026-12-10T03:03:00.000Z',
      actorId: 'person', revisionRef: 'rev1', origin: 'human',
    });
    const outcome = { origin: 'human', result: 'rejected', approvedIds: [], rejectedIds: [suggestionId], baseRevision: 'b0' } as const;
    const first = await captureImproveRevisionSnapshot(project, moduleName, 'rev1', outcome);
    assert.deepEqual(first.snapshot.outcome.rejectedIds, [suggestionId]);
    assert.deepEqual(first.snapshot.outcome.approvedIds, []);
    assert.equal(first.snapshot.decisions[1].origin, 'human');
    assert.equal(first.snapshot.decisions[1].result, 'dismissed');
    const again = await captureImproveRevisionSnapshot(project, moduleName, 'rev1', outcome);
    assert.equal(again.idempotent, true);
    await writeImproveDecision(project, moduleName, {
      id: 'hist-reopen', suggestionId, action: 'reopened', occurredAt: '2026-12-10T03:04:00.000Z',
      actorId: 'person', revisionRef: 'rev1', origin: 'automatic',
    });
    await assert.rejects(() => captureImproveRevisionSnapshot(project, moduleName, 'rev1', outcome), /different decisions/);
    const historical = await readImproveRevisionSnapshot(project, moduleName, 'rev1');
    assert.equal(historical?.decisions.length, 2);
    assert.equal(historical?.decisions[1].id, 'hist-dismiss');
    const failed = { origin: 'automatic', result: 'failed', approvedIds: [], rejectedIds: [], baseRevision: 'b1' } as const;
    const second = await captureImproveRevisionSnapshot(project, moduleName, 'rev2', failed);
    assert.deepEqual(second.snapshot.outcome, failed);
    assert.deepEqual((await readImproveRevisionSnapshot(project, moduleName, 'rev1'))?.outcome, outcome);
    const current = await readImproveStore(project, moduleName);
    assert.equal(current.history.length, 3);
    assert.equal(await readImproveRevisionSnapshot(project, moduleName, 'rev-absent'), null);
    await assert.rejects(() => captureImproveRevisionSnapshot(project, moduleName, 'rev/1', outcome), /safe file name/);
    await assert.rejects(() => writeImproveContribution(project, moduleName, [{
      ...contribution('cause.url'),
      source: { producer: 'plannerL1', layer: 'L1', code: 'u', authorId: 'plannerL1', evidenceRefs: ['https://secret.example/token=abc'] },
    }]), /reference contains a URL or credential/);
  } finally {
    stor.restore();
  }
});

test('deselect reloads from the store without changing status or a frozen revision', async () => {
  const stor = installStor();
  try {
    const written = await writeImproveContribution(project, moduleName, [
      contribution('cause.one'),
      contribution('cause.two'),
      contribution('cause.held'),
    ]);
    const [first, second, held] = written.artifact.suggestions;
    await writeImproveDecision(project, moduleName, {
      id: 'hist-sel-a', suggestionId: first.id, action: 'selected', occurredAt: '2026-12-10T04:00:00.000Z',
      actorId: 'person', revisionRef: 'rev-sel', origin: 'automatic', baseRevision: 'base1',
    });
    await writeImproveDecision(project, moduleName, {
      id: 'hist-sel-b', suggestionId: second.id, action: 'selected', occurredAt: '2026-12-10T04:01:00.000Z',
      actorId: 'person', revisionRef: 'rev-sel', origin: 'human', baseRevision: 'base1',
    });
    await writeImproveDecision(project, moduleName, {
      id: 'hist-held', suggestionId: held.id, action: 'dismissed', occurredAt: '2026-12-10T04:02:00.000Z',
      actorId: 'person', revisionRef: 'rev-dismiss', origin: 'human',
    });
    const outcome = {
      origin: 'human' as const,
      result: 'approved' as const,
      approvedIds: [first.id, second.id].sort(),
      rejectedIds: [] as string[],
      baseRevision: 'base1',
    };
    const frozen = await captureImproveRevisionSnapshot(project, moduleName, 'rev-sel', outcome);
    const snapshotInfo = improveRevisionSnapshotInfo(project, moduleName, 'rev-sel');
    const frozenBytes = stor.contents.get(stor.keyOf(snapshotInfo));
    const decided = await writeImproveDecision(project, moduleName, {
      id: 'hist-off', suggestionId: first.id, action: 'deselected', occurredAt: '2026-12-10T04:03:00.000Z',
      actorId: 'person', revisionRef: 'rev-off', origin: 'human', baseRevision: 'base1',
    });
    assert.equal(decided.applied, true);
    const reloaded = await readImproveStore(project, moduleName);
    assert.equal(reloaded.suggestions.find(item => item.id === first.id)?.status, 'proposed');
    assert.equal(reloaded.suggestions.find(item => item.id === second.id)?.status, 'proposed');
    assert.equal(reloaded.suggestions.find(item => item.id === held.id)?.status, 'dismissed');
    assert.deepEqual(improveSelectedIds(reloaded), [second.id]);
    assert.equal(reloaded.history.find(entry => entry.id === 'hist-off')?.action, 'deselected');
    assert.equal(reloaded.history.find(entry => entry.id === 'hist-sel-a')?.action, 'selected');
    const source = stor.contents.get(stor.keyOf(improveArtifactInfo(project, moduleName))) || '';
    assert.match(source, /"action": "deselected"/);
    const historical = await readImproveRevisionSnapshot(project, moduleName, 'rev-sel');
    assert.deepEqual(historical, frozen.snapshot);
    assert.equal(historical?.decisions.every(entry => entry.result === 'selected'), true);
    assert.equal(stor.contents.get(stor.keyOf(snapshotInfo)), frozenBytes);
  } finally {
    stor.restore();
  }
});
