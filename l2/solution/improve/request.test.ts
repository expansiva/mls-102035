/// <mls fileReference="_102035_/l2/solution/improve/request.test.ts" enhancement="_blank"/>
import assert from 'node:assert/strict';
import test from 'node:test';
import { buildImproveRequest } from '/_102035_/l2/solution/improve/request.js';
import type {
  ImproveArtifact,
  ImproveHistoryEntry,
  ImproveReport,
  ImproveSuggestion,
} from '/_102035_/l2/solution/improve/types.js';

const MODULE = 'orders';
const BASE = 'rev-7';

function report(partial: Partial<ImproveReport> & Pick<ImproveReport, 'id'>): ImproveReport {
  return {
    moduleName: MODULE,
    requirement: 'req.ship.window',
    target: 'field.deliveryDate',
    cause: 'definition.omits.ship.window',
    source: [],
    title: partial.id,
    motivation: 'measured gap',
    firstSeenAt: '2026-12-10T00:00:00Z',
    lastSeenAt: '2026-12-10T00:00:00Z',
    baseRevision: BASE,
    evidenceRefs: [],
    verificationStatus: 'verified',
    classification: 'moduleGap',
    ...partial,
  };
}

function suggestion(partial: Partial<ImproveSuggestion> & Pick<ImproveSuggestion, 'id' | 'proposedChange'>): ImproveSuggestion {
  return {
    reportIds: [],
    priority: 'must',
    title: partial.id,
    motivation: 'human choice',
    status: 'proposed',
    baseRevision: BASE,
    ...partial,
  };
}

function selected(suggestionId: string, at: string): ImproveHistoryEntry {
  return {
    id: `hist:${suggestionId}`,
    suggestionId,
    action: 'selected',
    occurredAt: at,
    actorId: 'human.1',
    revisionRef: BASE,
    origin: 'human',
    baseRevision: BASE,
  };
}

function artifact(suggestions: ImproveSuggestion[], history: ImproveHistoryEntry[] = [], reports: ImproveReport[] = []): ImproveArtifact {
  return { schemaVersion: '2026-12-10-improve-artifact-v1', moduleName: MODULE, reports, suggestions, history };
}

test('explicit selection does not pull another must', () => {
  const kept = suggestion({ id: 'sug:b', proposedChange: 'keep the window', reportIds: ['rep:b'] });
  const other = suggestion({ id: 'sug:a', proposedChange: 'other must', reportIds: ['rep:a'] });
  const result = buildImproveRequest({
    moduleName: MODULE,
    artifact: artifact(
      [other, kept],
      [selected('sug:b', '2026-12-10T01:00:00Z')],
      [report({ id: 'rep:a' }), report({ id: 'rep:b' })],
    ),
    expectedBaseRevision: BASE,
    currentBaseRevision: BASE,
    selectedIds: ['sug:b'],
  });
  assert.deepEqual(result, {
    ok: true,
    baseRevision: BASE,
    selectedIds: ['sug:b'],
    request: '- keep the window\n',
  });
});

test('renders the explicit set in lexical order and normalizes internal breaks', () => {
  const first = suggestion({ id: 'sug:b', proposedChange: 'beta\r\nline', reportIds: ['rep:b'], priority: 'should' });
  const second = suggestion({ id: 'sug:a', proposedChange: 'alpha   stays', reportIds: ['rep:a'], priority: 'could' });
  const result = buildImproveRequest({
    moduleName: MODULE,
    artifact: artifact(
      [first, second],
      [selected('sug:b', '2026-12-10T01:00:00Z'), selected('sug:a', '2026-12-10T02:00:00Z')],
      [report({ id: 'rep:a' }), report({ id: 'rep:b' })],
    ),
    expectedBaseRevision: BASE,
    currentBaseRevision: BASE,
    selectedIds: ['sug:b', 'sug:a'],
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.selectedIds, ['sug:a', 'sug:b']);
  assert.equal(result.request, '- alpha   stays\n- beta line\n');
});

test('matching empty sets return a null request', () => {
  const result = buildImproveRequest({
    moduleName: MODULE,
    artifact: artifact([]),
    expectedBaseRevision: BASE,
    currentBaseRevision: BASE,
    selectedIds: [],
  });
  assert.deepEqual(result, { ok: true, baseRevision: BASE, selectedIds: [], request: null });
});

test('refuses a divergent base or selected set', () => {
  const item = suggestion({ id: 'sug:a', proposedChange: 'alpha', reportIds: ['rep:a'] });
  const body = artifact([item], [selected('sug:a', '2026-12-10T01:00:00Z')], [report({ id: 'rep:a' })]);
  const base = buildImproveRequest({
    moduleName: MODULE,
    artifact: body,
    expectedBaseRevision: 'rev-old',
    currentBaseRevision: BASE,
    selectedIds: ['sug:a'],
  });
  assert.equal(base.ok, false);
  if (!base.ok) assert.match(base.reason, /base/);
  const set = buildImproveRequest({
    moduleName: MODULE,
    artifact: body,
    expectedBaseRevision: BASE,
    currentBaseRevision: BASE,
    selectedIds: [],
  });
  assert.equal(set.ok, false);
  if (!set.ok) assert.match(set.reason, /selected set/);
});

test('the builder compares the module, base and selected ids exactly', () => {
  const body = artifact(
    [suggestion({ id: 'sug:a', proposedChange: 'keep the exact text', reportIds: ['rep:a'] })],
    [selected('sug:a', '2026-12-10T01:00:00Z')],
    [report({ id: 'rep:a' })],
  );
  const input = {
    moduleName: MODULE,
    artifact: body,
    expectedBaseRevision: BASE,
    currentBaseRevision: BASE,
    selectedIds: ['sug:a'],
  };
  for (const [change, reason] of [
    [{ moduleName: MODULE + ' ' }, /module/],
    [{ expectedBaseRevision: BASE + ' ' }, /base/],
    [{ selectedIds: ['sug:a '] }, /selected set/],
  ] as const) {
    const result = buildImproveRequest({ ...input, ...change });
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.reason, reason);
  }
});

test('refuses invalid priority, defect or unverified cause, and terminal status', () => {
  const gap = report({ id: 'rep:ok' });
  const cases: { name: string; suggestion: ImproveSuggestion; reports: ImproveReport[]; pattern: RegExp }[] = [
    {
      name: 'wont',
      suggestion: suggestion({ id: 'sug:w', proposedChange: 'skip', priority: 'wont' }),
      reports: [],
      pattern: /wont/,
    },
    {
      name: 'defect',
      suggestion: suggestion({ id: 'sug:d', proposedChange: 'fix gen', reportIds: ['rep:d'] }),
      reports: [report({ id: 'rep:d', classification: 'generatorDefect', verificationStatus: 'verified', owner: 'gen.owner' })],
      pattern: /not a verified module-definition change/,
    },
    {
      name: 'unverified',
      suggestion: suggestion({ id: 'sug:u', proposedChange: 'guess', reportIds: ['rep:u'] }),
      reports: [report({ id: 'rep:u', verificationStatus: 'notMeasured' })],
      pattern: /not a verified module-definition change/,
    },
    {
      name: 'dismissed',
      suggestion: suggestion({ id: 'sug:x', proposedChange: 'gone', status: 'dismissed', reportIds: ['rep:ok'] }),
      reports: [gap],
      pattern: /dismissed/,
    },
    {
      name: 'implemented',
      suggestion: suggestion({ id: 'sug:i', proposedChange: 'done', status: 'implemented', reportIds: ['rep:ok'] }),
      reports: [gap],
      pattern: /implemented/,
    },
  ];
  for (const item of cases) {
    const result = buildImproveRequest({
      moduleName: MODULE,
      artifact: artifact([item.suggestion], [selected(item.suggestion.id, '2026-12-10T01:00:00Z')], item.reports),
      expectedBaseRevision: BASE,
      currentBaseRevision: BASE,
      selectedIds: [item.suggestion.id],
    });
    assert.equal(result.ok, false, item.name);
    if (!result.ok) assert.match(result.reason, item.pattern, item.name);
  }
});

test('an idea with no report stays eligible', () => {
  const idea = suggestion({ id: 'sug:idea:orders:lane', proposedChange: 'offer a lane', priority: 'could', reportIds: [] });
  const result = buildImproveRequest({
    moduleName: MODULE,
    artifact: artifact([idea], [selected(idea.id, '2026-12-10T01:00:00Z')]),
    expectedBaseRevision: BASE,
    currentBaseRevision: BASE,
    selectedIds: [idea.id],
  });
  assert.deepEqual(result, {
    ok: true,
    baseRevision: BASE,
    selectedIds: [idea.id],
    request: '- offer a lane\n',
  });
});

test('refuses unknown ids, duplicates, an empty change, and a blank base', () => {
  const item = suggestion({ id: 'sug:a', proposedChange: 'alpha', reportIds: ['rep:a'] });
  const body = artifact([item], [selected('sug:a', '2026-12-10T01:00:00Z'), selected('missing', '2026-12-10T02:00:00Z')], [report({ id: 'rep:a' })]);
  const unknown = buildImproveRequest({
    moduleName: MODULE,
    artifact: body,
    expectedBaseRevision: BASE,
    currentBaseRevision: BASE,
    selectedIds: ['sug:a', 'missing'],
  });
  assert.equal(unknown.ok, false);
  if (!unknown.ok) assert.match(unknown.reason, /not in the artifact/);

  const duplicate = buildImproveRequest({
    moduleName: MODULE,
    artifact: artifact([item], [selected('sug:a', '2026-12-10T01:00:00Z')], [report({ id: 'rep:a' })]),
    expectedBaseRevision: BASE,
    currentBaseRevision: BASE,
    selectedIds: ['sug:a', 'sug:a'],
  });
  assert.equal(duplicate.ok, false);
  if (!duplicate.ok) assert.match(duplicate.reason, /duplicate/);

  const emptyChange = suggestion({ id: 'sug:e', proposedChange: ' \n\t', reportIds: ['rep:a'] });
  const blank = buildImproveRequest({
    moduleName: MODULE,
    artifact: artifact([emptyChange], [selected('sug:e', '2026-12-10T01:00:00Z')], [report({ id: 'rep:a' })]),
    expectedBaseRevision: BASE,
    currentBaseRevision: BASE,
    selectedIds: ['sug:e'],
  });
  assert.equal(blank.ok, false);
  if (!blank.ok) assert.match(blank.reason, /empty proposed change/);

  const noBase = buildImproveRequest({
    moduleName: MODULE,
    artifact: artifact([]),
    expectedBaseRevision: '  ',
    currentBaseRevision: BASE,
    selectedIds: [],
  });
  assert.equal(noBase.ok, false);
  if (!noBase.ok) assert.match(noBase.reason, /empty/);
});
