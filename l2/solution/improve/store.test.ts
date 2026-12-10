/// <mls fileReference="_102035_/l2/solution/improve/store.test.ts" enhancement="_blank"/>
import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCandidateSnapshot } from '/_102035_/l2/solution/candidate/candidateGateway.js';
import { L4_IMPLEMENTATION_SCHEMA } from '/_102035_/l2/solution/candidate/moduleImplementation.js';
import { captureConfirmedL4Release, deactivateL4Change, prepareL4Change, sealL4Revision, writeL4OutputRevision } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { tobeArtifactFileInfo, type Ns5TobeArtifactPath } from '/_102035_/l2/solution/candidate/tobePaths.js';
import { setModuleRoot, writeJson, writeSourceText } from '/_102035_/l2/solution/fs.js';
import { improveOccurrenceId, improveSelectedIds, improveSuggestionIdForReport } from '/_102035_/l2/solution/improve/model.js';
import {
  buildImproveClosureSnapshot,
  captureImproveRevisionSnapshot,
  completeImproveRound,
  improveArtifactInfo,
  improveRevisionSnapshotInfo,
  readImproveRevisionSnapshot,
  readImproveStore,
  verifyImproveRoundConfirmation,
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
  let writes = 0;
  let failWrites = false;
  let refuseWrites = false;
  let failFile: string | null = null;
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
          const key = keyOf(file);
          if (failFile === key) {
            failFile = null;
            throw new Error('interrupted stored write');
          }
          contents.set(key, value.content);
          writes++;
          return true;
        },
      },
    },
  };
  return {
    contents,
    writes: () => writes,
    keyOf,
    files,
    fail: (value: boolean) => { failWrites = value; },
    refuse: (value: boolean) => { refuseWrites = value; },
    failFileOnce: (key: string) => { failFile = key; },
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
    assert.equal(first.snapshot.artifact?.suggestions.length, 2);
    const again = await captureImproveRevisionSnapshot(project, moduleName, 'rev1', outcome);
    assert.equal(again.idempotent, true);
    await writeImproveDecision(project, moduleName, {
      id: 'hist-reopen', suggestionId, action: 'reopened', occurredAt: '2026-12-10T03:04:00.000Z',
      actorId: 'person', revisionRef: 'rev1', origin: 'automatic',
    });
    const replay = await captureImproveRevisionSnapshot(project, moduleName, 'rev1', outcome);
    assert.equal(replay.idempotent, true);
    assert.equal(replay.snapshot.decisions.length, 2);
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

test('a frozen revision keeps the exemplar, a replay stays idempotent, and a legacy photo is not projected', async () => {
  const stor = installStor();
  try {
    const written = await writeImproveContribution(project, moduleName, [contribution('cause.one')]);
    const suggestion = written.artifact.suggestions[0];
    const report = written.artifact.reports[0];
    await writeImproveDecision(project, moduleName, {
      id: 'hist-before-calc', suggestionId: suggestion.id, action: 'selected', occurredAt: '2026-12-10T02:00:00.000Z',
      actorId: 'person', revisionRef: 'rev-base', origin: 'human', baseRevision: 'base1',
    });
    await writeImproveDecision(project, moduleName, {
      id: 'hist-rev-a', suggestionId: suggestion.id, action: 'selected', occurredAt: '2026-12-10T02:05:00.000Z',
      actorId: 'person', revisionRef: 'rev-a', origin: 'human', baseRevision: 'base1',
    });
    const outcome = {
      origin: 'human' as const,
      result: 'approved' as const,
      approvedIds: [suggestion.id],
      rejectedIds: [] as string[],
      baseRevision: 'base1',
    };
    await assert.rejects(() => captureImproveRevisionSnapshot(project, moduleName, 'rev-impl', {
      origin: 'human', result: 'implemented', approvedIds: [], rejectedIds: [], baseRevision: 'base1',
    }), /implementation reference/);
    const photo = await captureImproveRevisionSnapshot(project, moduleName, 'rev-a', outcome);
    const snapshotInfo = improveRevisionSnapshotInfo(project, moduleName, 'rev-a');
    const frozenBytes = stor.contents.get(stor.keyOf(snapshotInfo));
    assert.equal(photo.snapshot.artifact?.reports[0].title, 'Gap cause.one');
    assert.equal(photo.snapshot.artifact?.suggestions[0].proposedChange, 'declare the window');
    assert.equal(photo.snapshot.artifact?.suggestions[0].priority, 'must');
    assert.equal(photo.snapshot.artifact?.reports[0].source[0].producer, 'plannerL1');
    assert.equal(photo.snapshot.artifact?.reports[0].id, report.id);
    assert.equal(photo.snapshot.artifact?.suggestions[0].id, suggestion.id);
    assert.equal(photo.snapshot.outcome.origin, 'human');
    assert.equal(photo.snapshot.outcome.result, 'approved');
    assert.equal(photo.snapshot.decisions[0].result, 'selected');
    assert.equal(photo.snapshot.decisions.length, 1);
    assert.deepEqual(photo.snapshot.artifact?.history.map(entry => entry.id), ['hist-before-calc', 'hist-rev-a']);
    await writeImproveContribution(project, moduleName, [
      {
        ...contribution('cause.one'),
        seenAt: '2026-12-10T05:00:00.000Z',
        title: 'Gap rewritten',
        proposedChange: 'rewrite the window',
        motivation: 'later prose',
      },
      contribution('cause.two'),
    ]);
    await writeImproveDecision(project, moduleName, {
      id: 'hist-later', suggestionId: suggestion.id, action: 'dismissed', occurredAt: '2026-12-10T05:10:00.000Z',
      actorId: 'person', revisionRef: 'rev-later', origin: 'human',
    });
    const current = await readImproveStore(project, moduleName);
    assert.equal(current.reports.find(item => item.id === report.id)?.title, 'Gap rewritten');
    assert.equal(current.suggestions.length, 2);
    assert.equal(current.suggestions.find(item => item.id === suggestion.id)?.proposedChange, "rewrite the window");
    const historical = await readImproveRevisionSnapshot(project, moduleName, 'rev-a');
    assert.deepEqual(historical, photo.snapshot);
    assert.equal(historical?.artifact?.reports[0].title, 'Gap cause.one');
    assert.equal(historical?.artifact?.suggestions[0].proposedChange, 'declare the window');
    assert.equal(historical?.artifact?.reports[0].id, report.id);
    assert.equal(historical?.artifact?.suggestions[0].id, suggestion.id);
    assert.equal(historical?.artifact?.reports[0].source[0].producer, 'plannerL1');
    assert.equal(historical?.outcome.origin, 'human');
    assert.equal(historical?.outcome.result, 'approved');
    assert.deepEqual(historical?.artifact?.history.map(entry => entry.id), ['hist-before-calc', 'hist-rev-a']);
    assert.equal(stor.contents.get(stor.keyOf(snapshotInfo)), frozenBytes);
    const replay = await captureImproveRevisionSnapshot(project, moduleName, 'rev-a', {
      ...outcome,
      approvedIds: [suggestion.id],
    });
    assert.equal(replay.idempotent, true);
    assert.equal(replay.snapshot.artifact?.reports[0].title, 'Gap cause.one');
    assert.equal(stor.contents.get(stor.keyOf(snapshotInfo)), frozenBytes);
    await assert.rejects(() => captureImproveRevisionSnapshot(project, moduleName, 'rev-a', {
      ...outcome,
      result: 'rejected',
      approvedIds: [],
      rejectedIds: [suggestion.id],
    }), /different outcome/);
    assert.equal(stor.contents.get(stor.keyOf(snapshotInfo)), frozenBytes);
    const legacyInfo = improveRevisionSnapshotInfo(project, moduleName, 'rev-legacy');
    const legacyBody = {
      schemaVersion: IMPROVE_SCHEMA_VERSION,
      moduleName,
      revisionRef: 'rev-legacy',
      outcome,
      decisions: [{ id: 'hist-legacy', suggestionId: suggestion.id, origin: 'human', result: 'selected' }],
    };
    await writeJson(legacyInfo, legacyBody);
    const legacy = await readImproveRevisionSnapshot(project, moduleName, 'rev-legacy');
    assert.equal(legacy?.artifact, undefined);
    assert.equal(Object.prototype.hasOwnProperty.call(legacy, 'artifact'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(legacy, 'verdict'), false);
    assert.equal(legacy?.decisions[0].id, 'hist-legacy');
    assert.equal(legacy?.outcome.result, 'approved');
    const foreignInfo = improveRevisionSnapshotInfo(project, moduleName, 'rev-foreign');
    const foreignBody = {
      ...legacyBody,
      revisionRef: 'rev-foreign',
      artifact: { schemaVersion: IMPROVE_SCHEMA_VERSION, moduleName: 'other', reports: [], suggestions: [], history: [] },
    };
    await writeJson(foreignInfo, foreignBody);
    const foreignBytes = stor.contents.get(stor.keyOf(foreignInfo));
    await assert.rejects(() => readImproveRevisionSnapshot(project, moduleName, 'rev-foreign'), /moduleName/);
    assert.equal(stor.contents.get(stor.keyOf(foreignInfo)), foreignBytes);
    const brokenBody = {
      ...legacyBody,
      revisionRef: 'rev-broken',
      artifact: { schemaVersion: IMPROVE_SCHEMA_VERSION, moduleName, reports: {}, suggestions: [], history: [] },
    };
    const brokenInfo = improveRevisionSnapshotInfo(project, moduleName, 'rev-broken');
    await writeJson(brokenInfo, brokenBody);
    const brokenBytes = stor.contents.get(stor.keyOf(brokenInfo));
    await assert.rejects(() => readImproveRevisionSnapshot(project, moduleName, 'rev-broken'), /partial/);
    assert.equal(stor.contents.get(stor.keyOf(brokenInfo)), brokenBytes);
    await writeSourceText(improveArtifactInfo(project, moduleName), "export const improve = { broken");
    const afterPoison = await captureImproveRevisionSnapshot(project, moduleName, 'rev-a', outcome);
    assert.equal(afterPoison.idempotent, true);
    assert.equal(afterPoison.snapshot.artifact?.reports[0].title, 'Gap cause.one');
    assert.equal(stor.contents.get(stor.keyOf(snapshotInfo)), frozenBytes);
  } finally {
    stor.restore();
  }
});


async function prepareConfirmationFixture() {
  const definitions: Array<[Ns5TobeArtifactPath, object]> = [
    ['module.defs.ts', { schemaVersion: '2026-09-10-ns5-module-v2', moduleName }],
    ['journeys/index.defs.ts', { schemaVersion: 'fixture', journeys: [] }],
    ['ontology/index.defs.ts', { schemaVersion: 'fixture', entities: [] }],
    ['rules.defs.ts', { schemaVersion: 'fixture' }],
    ['workflows.defs.ts', { schemaVersion: 'fixture' }],
    ['access.defs.ts', { schemaVersion: 'fixture' }],
    ['integration.defs.ts', { schemaVersion: 'fixture' }],
  ];
  const sources = definitions.map(([path, value]) => ({
    path, source: `export const fixture = ${JSON.stringify(value)} as const;\n`,
  }));
  for (const item of sources) {
    await writeSourceText(tobeArtifactFileInfo(project, moduleName, item.path, 'asis'), item.source);
  }
  const { release, change } = await prepareL4Change(project, moduleName);
  const baseRevision = release.baseId;
  const request = 'Add the confirmed improvement\n';
  const sealed = await sealL4Revision(project, moduleName, change.activeRevisionId, request);
  const changeId = sealed.changeId;
  const outputRevisionId = `review-${'e'.repeat(32)}`;
  const resultId = 'result-1';
  const ref = { project, moduleName, changeId, inputRevisionId: sealed.revisionId, runId: 'run-1' };
  await writeL4OutputRevision(project, moduleName, {
    changeId, revisionId: outputRevisionId, baseId: baseRevision,
    requestRevision: sealed.requestRevision, requestHash: sealed.requestHash!, changedPaths: [], sources,
  });
  const candidate = await buildCandidateSnapshot({
    baseId: baseRevision, requestRevision: sealed.requestRevision, request, sources,
  });
  const { artifact } = await writeImproveContribution(project, moduleName, [contribution('terminal')]);
  const suggestionId = artifact.suggestions[0].id;
  const selection: ImproveHistoryEntry = {
    id: 'selection-terminal', suggestionId, origin: 'human', actorId: 'selector', action: 'selected',
    revisionRef: baseRevision, occurredAt: '2026-12-10T11:00:00.000Z',
  };
  await writeImproveDecision(project, moduleName, selection);
  const roundFolder = `${moduleName}/pipeline/improve/rounds/${changeId}/${ref.inputRevisionId}/${ref.runId}`;
  const changeFolder = `${moduleName}/pipeline/changes/${changeId}`;
  const info = (folder: string, shortName: string) => ({ project, level: 4, folder, shortName, extension: '.json' });
  const shared = { ref, baseRevision, requestHash: sealed.requestHash };
  const calculation = {
    ...shared, outputRevisionId, resultId, resultHash: 'a'.repeat(64),
    outputSnapshotHash: candidate.hash, inputSnapshotHash: `sha256:${'b'.repeat(64)}`,
    pipelineSnapshotHash: `sha256:${'c'.repeat(64)}`, taskId: 'task-1',
  };
  await writeJson(info(roundFolder, 'binding'), {
    ...shared, origin: 'human', selectedIds: [suggestionId], selection: [selection], requestRevisionId: sealed.revisionId,
  });
  await writeJson(info(roundFolder, 'calculation'), calculation);
  await writeJson(info(roundFolder, 'verdict'), {
    ...shared, outputRevisionId, resultId, decisionId: 'verdict-1', occurredAt: '2026-12-10T12:00:00.000Z',
    actorId: 'reviewer', origin: 'human', approvedIds: [suggestionId], rejectedIds: [],
  });
  const marker = { changeId, revisionId: outputRevisionId, confirmedAt: '2026-12-10T13:00:00.000Z', confirmedBy: 'confirmer' };
  const record = {
    schemaVersion: L4_IMPLEMENTATION_SCHEMA, changeId, revisionId: outputRevisionId,
    acceptedBy: 'reviewer', acceptedAt: '2026-12-10T12:00:00.000Z', hashes: { changeEffort: `sha256:${'d'.repeat(64)}` },
    merged: { create: [], regenerateDefs: [], remove: [], materialize: [], runAgents: [{ agent: 'agentAddLanguage', command: 'fixture' }] },
    phases: [{ name: 'runAgents:0', status: 'done' }],
  };
  const putRecord = (phases = record.phases) => writeJson(info(changeFolder, 'implementation'), { ...record, phases });
  const putCalculation = (outputSnapshotHash = calculation.outputSnapshotHash) =>
    writeJson(info(roundFolder, 'calculation'), { ...calculation, outputSnapshotHash });
  const snapshot = await captureConfirmedL4Release(project, moduleName, changeId, outputRevisionId, baseRevision, marker.confirmedAt, marker.confirmedBy);
  const putMarker = () => writeJson(info(changeFolder, 'confirmation'), marker);
  return {
    ref, baseRevision, input: { releaseId: snapshot.baseId, outputRevisionId, resultId }, marker, suggestionId, selection,
    putRecord, putMarker, putCalculation,
  };
}

test('confirmation proof requires real matching release, marker and completed implementation after deactivation', async () => {
  const host = installStor();
  try {
    const setup = await prepareConfirmationFixture();
    await assert.rejects(() => verifyImproveRoundConfirmation(setup.ref, setup.input), /confirmation.*missing or divergent/);
    await setup.putMarker();
    await setup.putRecord();
    await assert.rejects(() => verifyImproveRoundConfirmation(setup.ref, setup.input), /confirmation.*missing or divergent/);
    await deactivateL4Change(project, moduleName);
    await setup.putRecord([]);
    await assert.rejects(() => verifyImproveRoundConfirmation(setup.ref, setup.input), /receipt is incomplete/);
    await setup.putRecord();
    await setup.putCalculation('f'.repeat(64));
    await assert.rejects(() => verifyImproveRoundConfirmation(setup.ref, setup.input), /snapshot differs/);
    await setup.putCalculation();
    await assert.rejects(() => verifyImproveRoundConfirmation(setup.ref, { ...setup.input, resultId: 'other' }), /approved round/);
    const before = [...host.contents];
    const proof = await verifyImproveRoundConfirmation(setup.ref, setup.input);
    const implicit = await verifyImproveRoundConfirmation(setup.ref);
    assert.deepEqual(implicit, proof);
    assert.deepEqual(await verifyImproveRoundConfirmation(setup.ref, setup.input), implicit);
    const catalogKey = [...host.contents.keys()].find(key => key.includes('pipeline/releases') && key.endsWith('index.json'));
    const catalog = JSON.parse(host.contents.get(catalogKey!) || '{}') as { releases: Array<{ baseId: string }> };
    assert.ok(catalog.releases.some(entry => entry.baseId === setup.baseRevision));
    assert.ok(catalog.releases.some(entry => entry.baseId === proof.releaseId));
    assert.notEqual(proof.releaseId, setup.baseRevision);
    assert.equal(proof.releaseId, setup.input.releaseId);
    assert.equal(proof.confirmedAt, setup.marker.confirmedAt);
    assert.equal(proof.confirmedBy, setup.marker.confirmedBy);
    assert.deepEqual(proof.round.verdict.approvedIds, [setup.suggestionId]);
    assert.deepEqual([...host.contents], before);
  } finally { host.restore(); }
});

test('closure snapshot projects only approved ids and keeps the pre-calculation selection', async () => {
  const host = installStor();
  try {
    const setup = await prepareConfirmationFixture();
    await setup.putMarker();
    await setup.putRecord();
    await deactivateL4Change(project, moduleName);
    const proof = await verifyImproveRoundConfirmation(setup.ref, setup.input);
    // Extend the verified fixture to exercise the pure projection with three recorded choices.
    const { artifact } = await writeImproveContribution(project, moduleName, [contribution('rejected'), contribution('omitted')]);
    const [rejectedId, omittedId] = artifact.suggestions.map(item => item.id).filter(id => id !== setup.suggestionId);
    const projected = structuredClone(proof);
    for (const suggestionId of [rejectedId, omittedId]) {
      projected.round.binding.selectedIds.push(suggestionId);
      projected.round.binding.selection.push({ ...setup.selection, id: `choice:${suggestionId}`, suggestionId });
    }
    projected.round.verdict.rejectedIds = [rejectedId];
    const history = artifact.history;
    const first = buildImproveClosureSnapshot(projected, artifact);
    const again = buildImproveClosureSnapshot(projected, artifact);
    assert.deepEqual(again, first);
    assert.equal(artifact.history, history);
    assert.equal(first.events.length, 1);
    assert.equal(first.events.some(entry => entry.suggestionId === rejectedId), false);
    const outputRevisionId = proof.round.calculation.outputRevisionId;
    const event = first.events[0];
    assert.equal(event.id, `implemented:${outputRevisionId}:${setup.suggestionId}`);
    assert.equal(event.action, 'implemented');
    assert.equal(event.origin, 'human');
    assert.equal(event.actorId, proof.confirmedBy);
    assert.equal(event.occurredAt, proof.confirmedAt);
    assert.equal(event.revisionRef, outputRevisionId);
    assert.equal(event.baseRevision, proof.round.binding.baseRevision);
    assert.equal(event.candidateRef, outputRevisionId);
    assert.equal(event.implementationReceipt, proof.releaseId);
    assert.equal(event.releaseRef, proof.releaseId);
    const selected = first.snapshot.decisions.find(record => record.id === setup.selection.id);
    assert.equal(selected?.actorId, setup.selection.actorId);
    assert.equal(selected?.occurredAt, setup.selection.occurredAt);
    assert.equal(selected?.revisionRef, setup.selection.revisionRef);
    assert.equal(selected?.result, 'selected');
    const implemented = first.snapshot.decisions.find(record => record.id === event.id);
    assert.equal(implemented?.actorId, proof.confirmedBy);
    assert.equal(implemented?.revisionRef, outputRevisionId);
    assert.equal(first.snapshot.verdict?.decisionId, proof.round.verdict.decisionId);
    assert.equal(first.snapshot.verdict?.actorId, proof.round.verdict.actorId);
    assert.equal(first.snapshot.verdict?.occurredAt, proof.round.verdict.occurredAt);
    assert.deepEqual(first.snapshot.verdict?.approvedIds, [setup.suggestionId]);
    assert.deepEqual(first.snapshot.verdict?.rejectedIds, [rejectedId]);
    assert.equal(first.snapshot.verdict?.approvedIds.includes(omittedId), false);
    assert.equal(first.snapshot.verdict?.rejectedIds.includes(omittedId), false);
    assert.throws(() => buildImproveClosureSnapshot(projected, { ...artifact, moduleName: 'foreign' }), /another module/);
    assert.deepEqual(buildImproveClosureSnapshot(projected, first.snapshot.artifact!), first);
    assert.throws(() => buildImproveClosureSnapshot(projected, {
      ...artifact, history: [...artifact.history, { ...event, actorId: 'conflict' }],
    }), /earlier entry was kept/);
    const automatic = structuredClone(projected);
    automatic.confirmedBy = '';
    automatic.round.verdict.origin = 'automatic';
    const autoProjection = buildImproveClosureSnapshot(automatic, artifact);
    assert.equal(autoProjection.events[0].actorId, projected.acceptedBy);
    assert.equal(autoProjection.events[0].origin, 'automatic');
    assert.equal(autoProjection.snapshot.verdict?.origin, 'automatic');
    assert.equal(autoProjection.snapshot.verdict?.actorId, projected.round.verdict.actorId);

    assert.equal(first.snapshot.artifact?.suggestions[0].status, 'implemented');
    const info = improveRevisionSnapshotInfo(project, moduleName, outputRevisionId);
    await writeJson(info, first.snapshot);
    assert.deepEqual(await readImproveRevisionSnapshot(project, moduleName, outputRevisionId), first.snapshot);
    await writeJson(info, { ...first.snapshot, verdict: { ...first.snapshot.verdict, rejectedIds: [omittedId] } });
    await assert.rejects(() => readImproveRevisionSnapshot(project, moduleName, outputRevisionId), /snapshot verdict is partial/);

  } finally { host.restore(); }
});

test('closure writes the journal and snapshot once after confirmation', async () => {
  const host = installStor();
  try {
    const setup = await prepareConfirmationFixture();
    const before = host.writes();
    await assert.rejects(() => completeImproveRound(setup.ref, setup.input), /confirmation.*missing or divergent/);
    assert.equal(host.writes(), before);
    await setup.putMarker();
    await setup.putRecord();
    await deactivateL4Change(project, moduleName);

    const armed = host.writes();
    await assert.rejects(() => completeImproveRound(setup.ref, { ...setup.input, releaseId: 'snap-not-the-producer' }), /release id conflicts/);
    await assert.rejects(() => completeImproveRound(setup.ref, { ...setup.input, resultId: 'other' }), /approved round/);
    await assert.rejects(() => completeImproveRound(setup.ref, { ...setup.input, outputRevisionId: `review-${'f'.repeat(32)}` }), /approved round/);
    assert.equal(host.writes(), armed);

    const closed = await completeImproveRound(setup.ref);
    assert.equal(closed.idempotent, false);
    assert.equal(closed.snapshot.verdict?.decisionId, 'verdict-1');
    const snapshotInfo = improveRevisionSnapshotInfo(project, moduleName, setup.input.outputRevisionId);
    const journalInfo = { ...snapshotInfo, folder: `${moduleName}/pipeline/improve/closures` };
    assert.ok(host.contents.has(host.keyOf(journalInfo)));
    assert.deepEqual(await readImproveRevisionSnapshot(project, moduleName, setup.input.outputRevisionId), closed.snapshot);
    const current = await readImproveStore(project, moduleName);
    assert.equal(current.history.filter(entry => entry.action === 'implemented').length, 1);

    const afterClose = host.writes();
    const replay = await completeImproveRound(setup.ref, setup.input);
    assert.equal(replay.idempotent, true);
    assert.deepEqual(replay.snapshot, closed.snapshot);
    assert.equal(host.writes(), afterClose);
  } finally { host.restore(); }
});

test('closure accepts the explicit signature first and replays without it', async () => {
  const host = installStor();
  try {
    const setup = await prepareConfirmationFixture();
    await setup.putMarker();
    await setup.putRecord();
    await deactivateL4Change(project, moduleName);
    const closed = await completeImproveRound(setup.ref, setup.input);
    const afterClose = host.writes();
    const replay = await completeImproveRound(setup.ref);
    assert.equal(replay.idempotent, true);
    assert.deepEqual(replay.snapshot, closed.snapshot);
    assert.equal(replay.snapshot.artifact?.suggestions.find(item => item.id === setup.suggestionId)?.status, 'implemented');
    assert.equal(host.writes(), afterClose);
  } finally { host.restore(); }
});

test('closure conflicts with an existing approved snapshot before any write', async () => {
  const host = installStor();
  try {
    const setup = await prepareConfirmationFixture();
    await setup.putMarker();
    await setup.putRecord();
    await deactivateL4Change(project, moduleName);
    await captureImproveRevisionSnapshot(project, moduleName, setup.input.outputRevisionId, {
      origin: 'human',
      result: 'approved',
      approvedIds: [setup.suggestionId],
      rejectedIds: [],
      baseRevision: 'base1',
    });
    const before = [...host.contents];
    await assert.rejects(() => completeImproveRound(setup.ref, setup.input), /original journal/);
    assert.deepEqual([...host.contents], before);
  } finally { host.restore(); }
});

test('empty snapshot reservation resumes from the verified journal and keeps the photo', async () => {
  const host = installStor();
  try {
    const setup = await prepareConfirmationFixture();
    await setup.putMarker();
    await setup.putRecord();
    await deactivateL4Change(project, moduleName);
    const snapshotInfo = improveRevisionSnapshotInfo(project, moduleName, setup.input.outputRevisionId);
    const journalInfo = { ...snapshotInfo, folder: `${moduleName}/pipeline/improve/closures` };
    host.failFileOnce(host.keyOf(snapshotInfo));
    await assert.rejects(() => completeImproveRound(setup.ref, setup.input), /interrupted stored write/);
    const reserved = host.files[host.keyOf(snapshotInfo)];
    assert.equal(reserved.status, 'new');
    assert.equal(reserved.versionRef, '0');
    assert.equal((await reserved.getValueInfo()).content, '');
    assert.equal((await readImproveStore(project, moduleName)).history.filter(entry => entry.action === 'implemented').length, 1);
    await writeImproveContribution(project, moduleName, [{
      ...contribution('terminal'),
      title: 'Window title after interrupt',
      seenAt: '2026-12-10T18:00:00.000Z',
    }]);
    const closed = await completeImproveRound(setup.ref, setup.input);
    const current = await readImproveStore(project, moduleName);
    assert.equal(current.history.filter(entry => entry.action === 'implemented').length, 1);
    assert.equal(current.suggestions.find(item => item.id === setup.suggestionId)?.title, 'Window title after interrupt');
    assert.equal(closed.snapshot.artifact?.suggestions.find(item => item.id === setup.suggestionId)?.title, 'Gap terminal');
    const reread = await readImproveRevisionSnapshot(project, moduleName, setup.input.outputRevisionId);
    assert.equal(reread?.artifact?.suggestions.find(item => item.id === setup.suggestionId)?.title, 'Gap terminal');
    const afterClose = host.writes();
    const replay = await completeImproveRound(setup.ref, setup.input);
    assert.equal(replay.idempotent, true);
    assert.deepEqual(replay.snapshot, closed.snapshot);
    assert.equal(host.writes(), afterClose);
    assert.ok(host.contents.has(host.keyOf(journalInfo)));
  } finally { host.restore(); }
});

test('empty journal reservation can be rewritten only before current or photo effects', async () => {
  const host = installStor();
  try {
    const setup = await prepareConfirmationFixture();
    await setup.putMarker();
    await setup.putRecord();
    await deactivateL4Change(project, moduleName);
    const snapshotInfo = improveRevisionSnapshotInfo(project, moduleName, setup.input.outputRevisionId);
    const journalInfo = { ...snapshotInfo, folder: `${moduleName}/pipeline/improve/closures` };
    host.failFileOnce(host.keyOf(journalInfo));
    await assert.rejects(() => completeImproveRound(setup.ref, setup.input), /interrupted stored write/);
    const reserved = host.files[host.keyOf(journalInfo)];
    assert.equal(reserved.status, 'new');
    assert.equal(reserved.versionRef, '0');
    assert.equal((await reserved.getValueInfo()).content, '');
    assert.equal((await readImproveStore(project, moduleName)).history.some(entry => entry.action === 'implemented'), false);
    assert.equal(host.contents.has(host.keyOf(snapshotInfo)), false);
    const closed = await completeImproveRound(setup.ref, setup.input);
    assert.equal(closed.idempotent, false);
    assert.equal((await readImproveStore(project, moduleName)).history.filter(entry => entry.action === 'implemented').length, 1);
  } finally { host.restore(); }
});

test('invalid json and a published snapshot stay present and keep their bytes', async () => {
  const host = installStor();
  try {
    const setup = await prepareConfirmationFixture();
    await setup.putMarker();
    await setup.putRecord();
    await deactivateL4Change(project, moduleName);
    const snapshotInfo = improveRevisionSnapshotInfo(project, moduleName, setup.input.outputRevisionId);
    const journalInfo = { ...snapshotInfo, folder: `${moduleName}/pipeline/improve/closures` };
    host.failFileOnce(host.keyOf(journalInfo));
    await assert.rejects(() => completeImproveRound(setup.ref, setup.input), /interrupted stored write/);
    host.contents.set(host.keyOf(journalInfo), '{');
    const journalBytes = host.contents.get(host.keyOf(journalInfo));
    const beforeJournal = host.writes();
    await assert.rejects(() => completeImproveRound(setup.ref, setup.input), /closure journal conflicts/);
    assert.equal(host.contents.get(host.keyOf(journalInfo)), journalBytes);
    assert.equal(host.writes(), beforeJournal);

    host.contents.delete(host.keyOf(journalInfo));
    delete host.files[host.keyOf(journalInfo)];
    await writeJson(snapshotInfo, { schemaVersion: IMPROVE_SCHEMA_VERSION });
    host.contents.set(host.keyOf(snapshotInfo), '   ');
    const spaced = host.contents.get(host.keyOf(snapshotInfo));
    await assert.rejects(() => completeImproveRound(setup.ref, setup.input), /unreadable/);
    assert.equal(host.contents.get(host.keyOf(snapshotInfo)), spaced);

    const published = host.files[host.keyOf(snapshotInfo)];
    published.status = 'published';
    published.versionRef = '4';
    host.contents.set(host.keyOf(snapshotInfo), '');
    const publishedBytes = host.contents.get(host.keyOf(snapshotInfo));
    const beforePublished = host.writes();
    await assert.rejects(() => completeImproveRound(setup.ref, setup.input), /unreadable/);
    assert.equal(host.contents.get(host.keyOf(snapshotInfo)), publishedBytes);
    assert.equal(published.status, 'published');
    assert.equal(published.versionRef, '4');
    assert.equal(host.writes(), beforePublished);
  } finally { host.restore(); }
});
