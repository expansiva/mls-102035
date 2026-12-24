/// <mls fileReference="_102035_/l2/solution/improve/model.test.ts" enhancement="_blank"/>
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyImproveDecision,
  emptyImproveArtifact,
  improveAutomaticEligibleIds,
  improveCandidateIsCurrent,
  improveIdeaSuggestionId,
  improveOccurrenceId,
  improveSelectedIds,
  improveSuggestionIdForReport,
  mergeImproveArtifacts,
  mergeImproveContributions,
  readImproveArtifact,
  readImproveRevisionDecisions,
} from '/_102035_/l2/solution/improve/model.js';
import { IMPROVE_SCHEMA_VERSION, type ImproveContribution, type ImproveHistoryEntry, type ImproveSource } from '/_102035_/l2/solution/improve/types.js';

const MODULE = 'orders';
const REQUIREMENT = 'req.ship.window';
const TARGET = 'field.deliveryDate';
const CAUSE = 'definition.omits.ship.window';

function source(partial: Partial<ImproveSource> & Pick<ImproveSource, 'producer' | 'code'>): ImproveSource {
  return {
    layer: partial.layer ?? 'L1',
    authorId: partial.authorId ?? partial.producer,
    evidenceRefs: partial.evidenceRefs ?? [`evidence:${partial.code}`],
    producer: partial.producer,
    code: partial.code,
    intentRef: partial.intentRef,
    impact: partial.impact,
    proposedChange: partial.proposedChange,
  };
}

function gap(partial: Partial<ImproveContribution> & Pick<ImproveContribution, 'source'>): ImproveContribution {
  return {
    moduleName: MODULE,
    seenAt: '2026-12-10T12:00:00.000Z',
    baseRevision: 'B0',
    requirement: REQUIREMENT,
    target: TARGET,
    cause: CAUSE,
    title: 'Ship window is missing from the definition',
    motivation: 'The current intent asks for a delivery window and the definition has no field for it.',
    priority: 'must',
    proposedChange: 'Add the ship window to the module definition.',
    verificationStatus: 'verified',
    classification: 'moduleGap',
    ...partial,
  };
}

test('two planners with the same cause become one occurrence and keep both authors', () => {
  const l1 = gap({
    source: source({ producer: 'plannerL1', layer: 'L1', code: 'l1-ship', authorId: 'planner-l1', evidenceRefs: ['ev-l1'], intentRef: 'promptNS5#ship', impact: 'every delivery use', proposedChange: 'Define the window on the order.' }),
  });
  const l2 = gap({
    seenAt: '2026-12-10T12:05:00.000Z',
    title: 'Renamed title from L2',
    source: source({ producer: 'plannerL2', layer: 'L2', code: 'l2-ship', authorId: 'planner-l2', evidenceRefs: ['ev-l2'], intentRef: 'promptNS5#ship', impact: 'the release operation', proposedChange: 'Define the window on the order.' }),
  });
  const { artifact, reasons } = mergeImproveContributions(undefined, [l1, l2]);
  assert.deepEqual(reasons, []);
  assert.equal(artifact.reports.length, 1);
  assert.equal(artifact.suggestions.length, 1);
  assert.equal(artifact.reports[0].id, improveOccurrenceId({ moduleName: MODULE, requirement: REQUIREMENT, target: TARGET, cause: CAUSE }));
  assert.deepEqual(artifact.reports[0].source.map(item => item.producer).sort(), ['plannerL1', 'plannerL2']);
  assert.deepEqual(artifact.reports[0].evidenceRefs.sort(), ['ev-l1', 'ev-l2']);
  assert.equal(artifact.reports[0].source[0].intentRef, 'promptNS5#ship');
  assert.equal(artifact.reports[0].title, 'Renamed title from L2');
  assert.equal(artifact.reports[0].firstSeenAt, l1.seenAt);
  assert.equal(artifact.suggestions[0].reportIds[0], artifact.reports[0].id);
});

test('a new title or a new revision does not open a second occurrence', () => {
  const first = mergeImproveContributions(undefined, [gap({ source: source({ producer: 'plannerL1', code: 'l1-ship' }) })]).artifact;
  const second = mergeImproveContributions(first, [gap({
    seenAt: '2026-12-11T00:00:00.000Z',
    baseRevision: 'B1',
    title: 'A rewritten title',
    source: source({ producer: 'plannerL1', code: 'l1-ship', evidenceRefs: ['ev-l1-b'] }),
  })]).artifact;
  assert.equal(second.reports.length, 1);
  assert.equal(second.suggestions.length, 1);
  assert.equal(second.reports[0].title, 'A rewritten title');
  assert.equal(second.reports[0].baseRevision, 'B1');
  assert.deepEqual(second.reports[0].evidenceRefs.sort(), ['ev-l1-b', 'evidence:l1-ship']);
});

test('the same target with a different cause stays a different occurrence', () => {
  const shared = gap({ source: source({ producer: 'plannerL1', code: 'l1-ship' }) });
  const other = gap({
    cause: 'generator.writes.past.the.window',
    classification: 'generatorDefect',
    owner: 'generatorL2',
    title: 'The generator ignores a window the definition already states',
    source: source({ producer: 'plannerL2', code: 'l2-defect', layer: 'L2' }),
  });
  const { artifact } = mergeImproveContributions(undefined, [shared, other]);
  assert.equal(artifact.reports.length, 2);
  assert.equal(artifact.reports.filter(report => report.target === TARGET).length, 2);
  assert.notEqual(artifact.reports[0].id, artifact.reports[1].id);
});

test('classification and verification come from the measurement, not from the title', () => {
  const titled = gap({
    title: 'generatorDefect must verified owner',
    classification: 'unclassified',
    verificationStatus: 'notMeasured',
    source: source({ producer: 'plannerL1', code: 'l1-unknown' }),
  });
  const { artifact } = mergeImproveContributions(undefined, [titled]);
  assert.equal(artifact.reports[0].classification, 'unclassified');
  assert.equal(artifact.reports[0].verificationStatus, 'notMeasured');
  assert.equal(artifact.reports[0].owner, undefined);
});

test('a generator defect without an explicit owner is not treated as proven', () => {
  const { artifact, reasons } = mergeImproveContributions(undefined, [gap({
    classification: 'generatorDefect',
    owner: ' ',
    verificationStatus: 'verified',
    source: source({ producer: 'plannerL2', code: 'l2-no-owner' }),
  })]);
  assert.equal(artifact.reports[0].classification, 'unclassified');
  assert.equal(artifact.reports[0].verificationStatus, 'notMeasured');
  assert.ok(reasons.some(reason => reason.includes('explicit owner')));
});

test('dismissal survives a new analysis and a reopen is explicit', () => {
  const merged = mergeImproveContributions(undefined, [gap({ source: source({ producer: 'plannerL1', code: 'l1-ship' }) })]).artifact;
  const suggestionId = merged.suggestions[0].id;
  const dismissed = applyImproveDecision(merged, decision({ id: 'h-dismiss', suggestionId, action: 'dismissed', occurredAt: '2026-12-10T13:00:00.000Z' }));
  assert.equal(dismissed.applied, true);
  const again = mergeImproveContributions(dismissed.artifact, [gap({
    seenAt: '2026-12-12T00:00:00.000Z',
    title: 'Fresh wording of the same cause',
    source: source({ producer: 'plannerL2', code: 'l2-ship', layer: 'L2' }),
  })]).artifact;
  assert.equal(again.suggestions.length, 1);
  assert.equal(again.suggestions[0].status, 'dismissed');
  assert.equal(again.suggestions[0].title, 'Fresh wording of the same cause');
  const calculated = applyImproveDecision(again, decision({ id: 'h-calc', suggestionId, action: 'calculated', occurredAt: '2026-12-12T01:00:00.000Z' }));
  assert.equal(calculated.applied, false);
  assert.match(calculated.reason ?? '', /dismissed/);
  const reopened = applyImproveDecision(again, decision({ id: 'h-open', suggestionId, action: 'reopened', occurredAt: '2026-12-12T02:00:00.000Z' }));
  assert.equal(reopened.applied, true);
  assert.equal(reopened.artifact.suggestions[0].status, 'reopened');
});

test('an older to-be does not overwrite history, and calculated is not implemented', () => {
  const merged = mergeImproveContributions(undefined, [gap({ source: source({ producer: 'plannerL1', code: 'l1-ship' }) })]).artifact;
  const suggestionId = merged.suggestions[0].id;
  const withDecision = applyImproveDecision(merged, decision({
    id: 'h1',
    suggestionId,
    action: 'calculated',
    occurredAt: '2026-12-10T15:00:00.000Z',
    revisionRef: 'rev-b1',
    candidateRef: 'cand-1',
  })).artifact;
  const older = emptyImproveArtifact(MODULE);
  older.history.push(decision({
    id: 'h1',
    suggestionId,
    action: 'dismissed',
    occurredAt: '2026-12-01T00:00:00.000Z',
    revisionRef: 'rev-old',
  }));
  const { artifact, reasons } = mergeImproveArtifacts(withDecision, older);
  const kept = artifact.history.find(entry => entry.id === 'h1');
  assert.equal(kept?.action, 'calculated');
  assert.equal(kept?.candidateRef, 'cand-1');
  assert.ok(reasons.some(reason => reason.includes('h1')));
  assert.equal(artifact.suggestions[0].status, 'proposed');
  const noReceipt = applyImproveDecision(artifact, decision({ id: 'h-impl', suggestionId, action: 'implemented', occurredAt: '2026-12-10T16:00:00.000Z' }));
  assert.equal(noReceipt.applied, false);
  const done = applyImproveDecision(artifact, decision({
    id: 'h-impl',
    suggestionId,
    action: 'implemented',
    occurredAt: '2026-12-10T16:00:00.000Z',
    implementationReceipt: 'impl-b1',
    releaseRef: 'rel-b1',
  }));
  assert.equal(done.applied, true);
  assert.equal(done.artifact.suggestions[0].status, 'implemented');
  assert.equal(done.artifact.history.filter(entry => entry.action === 'implemented').length, 1);
});

test('a market idea with no report keeps its id when the wording changes', () => {
  const idea = (title: string): ImproveContribution => ({
    moduleName: MODULE,
    ideaKey: 'market.batch.pick',
    seenAt: '2026-12-10T12:00:00.000Z',
    baseRevision: 'B0',
    title,
    motivation: 'Warehouses ask for batch picking.',
    priority: 'could',
    proposedChange: 'Offer batch picking.',
  });
  const first = mergeImproveContributions(undefined, [idea('Batch picking')]).artifact;
  const second = mergeImproveContributions(first, [idea('Batch picking, rewritten')]).artifact;
  const id = improveIdeaSuggestionId(MODULE, 'market.batch.pick');
  assert.equal(first.suggestions[0].id, id);
  assert.equal(second.suggestions.length, 1);
  assert.equal(second.suggestions[0].id, id);
  assert.equal(second.reports.length, 0);
  assert.deepEqual(improveAutomaticEligibleIds(second), []);
});

test('an idea keeps basis and priority, the same key stays one suggestion, and dismissed stays dismissed', () => {
  const idea = (seenAt: string, title: string): ImproveContribution => ({
    moduleName: MODULE,
    ideaKey: 'keepWindow',
    seenAt,
    baseRevision: 'B0',
    title,
    motivation: 'Asked.',
    priority: 'should',
    basis: 'request',
    proposedChange: 'Keep the window field.',
  });
  const first = mergeImproveContributions(undefined, [idea('2026-12-10T12:00:00.000Z', 'Keep the window')]).artifact;
  assert.equal(first.reports.length, 0);
  assert.equal(first.suggestions.length, 1);
  assert.equal(first.suggestions[0].priority, 'should');
  assert.equal(first.suggestions[0].basis, 'request');
  const again = mergeImproveContributions(first, [idea('2026-12-11T12:00:00.000Z', 'Keep the window, rewritten')]).artifact;
  assert.equal(again.suggestions.length, 1);
  assert.equal(again.suggestions[0].id, first.suggestions[0].id);
  assert.equal(again.suggestions[0].basis, 'request');
  assert.equal(again.reports.length, 0);
  const dismissed = applyImproveDecision(again, decision({
    id: 'h-dismiss-idea',
    suggestionId: again.suggestions[0].id,
    action: 'dismissed',
    occurredAt: '2026-12-11T13:00:00.000Z',
  }));
  const third = mergeImproveContributions(dismissed.artifact, [idea('2026-12-12T12:00:00.000Z', 'Keep the window, once more')]).artifact;
  assert.equal(third.suggestions.length, 1);
  assert.equal(third.suggestions[0].status, 'dismissed');
  assert.equal(third.suggestions[0].basis, 'request');
});

test('a suggestion written before basis still reads', () => {
  const read = readImproveArtifact({
    schemaVersion: IMPROVE_SCHEMA_VERSION,
    moduleName: MODULE,
    reports: [],
    suggestions: [{
      id: improveIdeaSuggestionId(MODULE, 'keepWindow'),
      reportIds: [],
      priority: 'could',
      title: 'Keep the window',
      motivation: 'Asked.',
      proposedChange: 'Keep the window field.',
      status: 'proposed',
      baseRevision: 'B0',
    }],
    history: [],
  }, MODULE);
  assert.equal(read.reasons.length, 0);
  assert.equal(read.artifact.suggestions.length, 1);
  assert.equal(read.artifact.suggestions[0].basis, undefined);
  assert.equal(read.artifact.suggestions[0].priority, 'could');
});

test('absence is an empty artifact and private payload fields are not stored', () => {
  const missing = readImproveArtifact(undefined, MODULE);
  assert.deepEqual(missing.artifact, emptyImproveArtifact(MODULE));
  const partial = readImproveArtifact({ moduleName: MODULE }, MODULE);
  assert.deepEqual(partial.artifact.reports, []);
  assert.deepEqual(partial.artifact.history, []);
  const dirty = gap({ source: source({ producer: 'plannerL1', code: 'l1-ship' }) }) as ImproveContribution & { secret?: string; payload?: string };
  dirty.secret = 'sk-live-secret';
  dirty.payload = 'password=hunter2';
  const stored = JSON.stringify(mergeImproveContributions(undefined, [dirty]).artifact);
  assert.equal(stored.includes('sk-live-secret'), false);
  assert.equal(stored.includes('hunter2'), false);
});

test('the automatic cut is one must set of verified definition gaps', () => {
  const gapItem = gap({ source: source({ producer: 'plannerL1', code: 'l1-ship' }) });
  const defect = gap({
    cause: 'generator.drops.field',
    classification: 'generatorDefect',
    owner: 'generatorL1',
    priority: 'must',
    source: source({ producer: 'plannerL1', code: 'l1-defect' }),
  });
  const unproven = gap({
    cause: 'maybe.missing',
    classification: 'unclassified',
    verificationStatus: 'notMeasured',
    priority: 'must',
    source: source({ producer: 'plannerL2', code: 'l2-maybe', layer: 'L2' }),
  });
  const optional = gap({
    cause: 'nice.column',
    priority: 'should',
    source: source({ producer: 'plannerL2', code: 'l2-should', layer: 'L2' }),
  });
  const { artifact } = mergeImproveContributions(undefined, [gapItem, defect, unproven, optional]);
  assert.deepEqual(improveAutomaticEligibleIds(artifact), [artifact.suggestions.find(item => item.priority === 'must' && item.reportIds.some(id => artifact.reports.find(report => report.id === id)?.classification === 'moduleGap'))!.id]);
});

test('a must with no report is eligible; dismissed, implemented, other priorities and unproven reports are not', () => {
  const idea = (ideaKey: string, priority: ImproveContribution['priority']): ImproveContribution => ({
    moduleName: MODULE,
    ideaKey,
    seenAt: '2026-12-10T12:00:00.000Z',
    baseRevision: 'B0',
    title: ideaKey,
    motivation: 'Asked.',
    priority,
    proposedChange: `Declare ${ideaKey}.`,
  });
  const merged = mergeImproveContributions(undefined, [
    idea('openMust', 'must'),
    idea('dismissedMust', 'must'),
    idea('doneMust', 'must'),
    idea('openShould', 'should'),
    idea('openWont', 'wont'),
    gap({
      cause: 'maybe.missing',
      verificationStatus: 'notMeasured',
      priority: 'must',
      source: source({ producer: 'plannerL2', code: 'l2-maybe', layer: 'L2' }),
    }),
  ]).artifact;
  const dismissed = applyImproveDecision(merged, decision({
    id: 'h-dismiss-must',
    suggestionId: improveIdeaSuggestionId(MODULE, 'dismissedMust'),
    action: 'dismissed',
    occurredAt: '2026-12-10T13:00:00.000Z',
  })).artifact;
  const artifact = applyImproveDecision(dismissed, decision({
    id: 'h-done-must',
    suggestionId: improveIdeaSuggestionId(MODULE, 'doneMust'),
    action: 'implemented',
    occurredAt: '2026-12-10T14:00:00.000Z',
    implementationReceipt: 'impl-1',
  })).artifact;
  assert.deepEqual(improveAutomaticEligibleIds(artifact), [improveIdeaSuggestionId(MODULE, 'openMust')]);
});

test('a candidate from another base or another selected set is refused, and a revision snapshot stays put', () => {
  const merged = mergeImproveContributions(undefined, [gap({ source: source({ producer: 'plannerL1', code: 'l1-ship' }) })]).artifact;
  const suggestionId = merged.suggestions[0].id;
  const selected = applyImproveDecision(merged, decision({
    id: 'h-sel',
    suggestionId,
    action: 'selected',
    origin: 'automatic',
    occurredAt: '2026-12-10T14:00:00.000Z',
    revisionRef: 'rev-b1',
    baseRevision: 'B0',
    candidateRef: 'cand-1',
  })).artifact;
  assert.deepEqual(improveSelectedIds(selected), [suggestionId]);
  assert.equal(improveCandidateIsCurrent({
    candidateBaseRevision: 'B0',
    currentBaseRevision: 'B0',
    candidateSelectedIds: [suggestionId],
    currentSelectedIds: improveSelectedIds(selected),
  }).ok, true);
  const stale = improveCandidateIsCurrent({
    candidateBaseRevision: 'B0',
    currentBaseRevision: 'B1',
    candidateSelectedIds: [suggestionId],
    currentSelectedIds: [suggestionId],
  });
  assert.equal(stale.ok, false);
  assert.match(stale.reason ?? '', /base/);
  const dismissed = applyImproveDecision(selected, decision({
    id: 'h-dismiss',
    suggestionId,
    action: 'dismissed',
    occurredAt: '2026-12-10T18:00:00.000Z',
    revisionRef: 'rev-b2',
  })).artifact;
  const changed = improveCandidateIsCurrent({
    candidateBaseRevision: 'B0',
    currentBaseRevision: 'B0',
    candidateSelectedIds: [suggestionId],
    currentSelectedIds: improveSelectedIds(dismissed),
  });
  assert.equal(changed.ok, false);
  const snapshot = readImproveRevisionDecisions(dismissed, 'rev-b1');
  assert.equal(snapshot.decisions.length, 1);
  assert.equal(snapshot.decisions[0].action, 'selected');
  assert.equal(snapshot.decisions[0].origin, 'automatic');
  assert.equal(readImproveRevisionDecisions(dismissed, 'rev-b2').decisions[0].action, 'dismissed');
});

test('deselect removes only that suggestion id and leaves status, dismissal and origin', () => {
  const other = gap({
    cause: 'definition.omits.priority',
    target: 'field.priority',
    source: source({ producer: 'plannerL1', code: 'l1-priority' }),
  });
  const held = gap({
    cause: 'definition.omits.note',
    target: 'field.note',
    source: source({ producer: 'plannerL2', code: 'l2-note', layer: 'L2' }),
  });
  const merged = mergeImproveContributions(undefined, [
    gap({ source: source({ producer: 'plannerL1', code: 'l1-ship' }) }),
    other,
    held,
  ]).artifact;
  const suggestionId = merged.suggestions.find(item => item.reportIds.some(id => merged.reports.find(report => report.id === id)?.cause === CAUSE))!.id;
  const otherId = merged.suggestions.find(item => item.reportIds.some(id => merged.reports.find(report => report.id === id)?.cause === 'definition.omits.priority'))!.id;
  const heldId = merged.suggestions.find(item => item.reportIds.some(id => merged.reports.find(report => report.id === id)?.cause === 'definition.omits.note'))!.id;
  const selectedBoth = applyImproveDecision(applyImproveDecision(merged, decision({
    id: 'h-sel-a',
    suggestionId,
    action: 'selected',
    origin: 'automatic',
    occurredAt: '2026-12-10T14:00:00.000Z',
    revisionRef: 'rev-sel',
    baseRevision: 'B0',
  })).artifact, decision({
    id: 'h-sel-b',
    suggestionId: otherId,
    action: 'selected',
    occurredAt: '2026-12-10T14:01:00.000Z',
    revisionRef: 'rev-sel',
  })).artifact;
  const dismissed = applyImproveDecision(selectedBoth, decision({
    id: 'h-dismiss-held',
    suggestionId: heldId,
    action: 'dismissed',
    origin: 'human',
    occurredAt: '2026-12-10T14:02:00.000Z',
    revisionRef: 'rev-dismiss',
  })).artifact;
  assert.equal(dismissed.suggestions.find(item => item.id === heldId)?.status, 'dismissed');
  const off = applyImproveDecision(dismissed, decision({
    id: 'h-off',
    suggestionId,
    action: 'deselected',
    origin: 'human',
    occurredAt: '2026-12-10T14:03:00.000Z',
    revisionRef: 'rev-off',
  }));
  assert.equal(off.applied, true);
  assert.deepEqual(improveSelectedIds(off.artifact), [otherId]);
  assert.equal(off.artifact.suggestions.find(item => item.id === suggestionId)?.status, 'proposed');
  assert.equal(off.artifact.suggestions.find(item => item.id === suggestionId)?.priority, 'must');
  assert.equal(off.artifact.suggestions.find(item => item.id === heldId)?.status, 'dismissed');
  assert.equal(off.artifact.history.find(entry => entry.id === 'h-dismiss-held')?.origin, 'human');
  assert.equal(off.artifact.history.find(entry => entry.id === 'h-sel-a')?.origin, 'automatic');
  assert.deepEqual(off.artifact.reports, dismissed.reports);
  const snapshot = readImproveRevisionDecisions(off.artifact, 'rev-sel');
  assert.equal(snapshot.decisions.every(entry => entry.action === 'selected'), true);
  assert.equal(readImproveRevisionDecisions(off.artifact, 'rev-off').decisions[0].action, 'deselected');
  const duplicate = applyImproveDecision(off.artifact, decision({
    id: 'h-off',
    suggestionId,
    action: 'deselected',
    occurredAt: '2026-12-10T14:04:00.000Z',
  }));
  assert.equal(duplicate.applied, false);
  assert.equal(duplicate.artifact.history.filter(entry => entry.id === 'h-off').length, 1);
  assert.deepEqual(improveSelectedIds(duplicate.artifact), [otherId]);
  const reread = readImproveArtifact(JSON.parse(JSON.stringify(off.artifact)));
  assert.equal(reread.reasons.length, 0);
  assert.equal(reread.artifact.schemaVersion, off.artifact.schemaVersion);
  assert.equal(reread.artifact.history.find(entry => entry.id === 'h-off')?.action, 'deselected');
  assert.deepEqual(improveSelectedIds(reread.artifact), [otherId]);
  const reanalyzed = mergeImproveContributions(off.artifact, [gap({
    seenAt: '2026-12-10T15:00:00.000Z',
    title: 'Ship window still missing after another pass',
    source: source({ producer: 'plannerL2', code: 'l2-ship', layer: 'L2' }),
  })]).artifact;
  assert.equal(reanalyzed.suggestions.find(item => item.id === suggestionId)?.status, 'proposed');
  assert.equal(reanalyzed.suggestions.find(item => item.id === heldId)?.status, 'dismissed');
  assert.deepEqual(improveSelectedIds(reanalyzed), [otherId]);
  assert.equal(reanalyzed.history.some(entry => entry.id === 'h-off' && entry.action === 'deselected'), true);
  const diverged = improveCandidateIsCurrent({
    candidateBaseRevision: 'B0',
    currentBaseRevision: 'B0',
    candidateSelectedIds: [suggestionId, otherId],
    currentSelectedIds: improveSelectedIds(reanalyzed),
  });
  assert.equal(diverged.ok, false);
  assert.match(diverged.reason ?? '', /selected set/);
  const again = applyImproveDecision(reanalyzed, decision({
    id: 'h-sel-again',
    suggestionId,
    action: 'selected',
    occurredAt: '2026-12-10T16:00:00.000Z',
    revisionRef: 'rev-again',
  }));
  assert.equal(again.applied, true);
  assert.deepEqual(improveSelectedIds(again.artifact), [otherId, suggestionId].sort());
  assert.equal(again.artifact.suggestions.find(item => item.id === suggestionId)?.status, 'proposed');
  assert.equal(again.artifact.suggestions.find(item => item.id === heldId)?.status, 'dismissed');
});

test('another module is refused on both merge paths and the current artifact stays', () => {
  const rowA = gap({ source: source({ producer: 'plannerL1', code: 'l1-ship' }) });
  const rowB = gap({
    moduleName: 'billing',
    source: source({ producer: 'plannerL2', code: 'l2-other', layer: 'L2' }),
  });
  const named = mergeImproveContributions(emptyImproveArtifact(MODULE), [rowA, rowB]);
  assert.equal(named.artifact.moduleName, MODULE);
  assert.equal(named.artifact.reports.length, 1);
  assert.equal(named.artifact.reports[0].moduleName, MODULE);
  assert.equal(named.artifact.suggestions.length, 1);
  assert.ok(named.reasons.some(reason => reason.includes('billing')));
  const firstDefines = mergeImproveContributions(undefined, [rowA, rowB]);
  assert.equal(firstDefines.artifact.moduleName, MODULE);
  assert.equal(firstDefines.artifact.reports.length, 1);
  assert.ok(firstDefines.reasons.some(reason => reason.includes('billing')));
  const foreign = mergeImproveContributions(undefined, [rowB]).artifact;
  foreign.history.push(decision({
    id: 'h-foreign',
    suggestionId: foreign.suggestions[0].id,
    action: 'dismissed',
    occurredAt: '2026-12-10T12:30:00.000Z',
  }));
  const across = mergeImproveArtifacts(named.artifact, foreign);
  assert.equal(across.artifact.moduleName, MODULE);
  assert.equal(across.artifact.reports.length, 1);
  assert.equal(across.artifact.suggestions.length, 1);
  assert.equal(across.artifact.suggestions[0].id, named.artifact.suggestions[0].id);
  assert.equal(across.artifact.history.some(entry => entry.id === 'h-foreign'), false);
  assert.ok(across.reasons.some(reason => reason.includes('billing') && reason.includes('history')));
});

test('blocked stays an observed status and is not eligible until a stronger proof', () => {
  const blocked = mergeImproveContributions(undefined, [gap({
    verificationStatus: 'blocked',
    source: source({ producer: 'plannerL1', code: 'l1-blocked' }),
  })]);
  assert.equal(blocked.artifact.reports[0].verificationStatus, 'blocked');
  assert.equal(blocked.artifact.suggestions.length, 0);
  assert.deepEqual(improveAutomaticEligibleIds(blocked.artifact), []);
  const proved = mergeImproveContributions(blocked.artifact, [gap({
    seenAt: '2026-12-10T13:00:00.000Z',
    verificationStatus: 'verified',
    source: source({ producer: 'plannerL2', code: 'l2-proof', layer: 'L2' }),
  })]).artifact;
  assert.equal(proved.reports[0].verificationStatus, 'verified');
  assert.equal(proved.suggestions.length, 1);
});

test('a generator defect or an unproven report stays routable and is not an L4 suggestion', () => {
  const defect = gap({
    cause: 'generator.drops.field',
    classification: 'generatorDefect',
    owner: 'generatorL2',
    verificationStatus: 'verified',
    priority: 'must',
    source: source({ producer: 'plannerL2', code: 'l2-defect', layer: 'L2' }),
  });
  const unproven = gap({
    cause: 'maybe.missing',
    classification: 'unclassified',
    verificationStatus: 'notMeasured',
    priority: 'must',
    source: source({ producer: 'plannerL1', code: 'l1-maybe' }),
  });
  const verified = gap({ source: source({ producer: 'plannerL1', code: 'l1-ship' }) });
  const { artifact } = mergeImproveContributions(undefined, [defect, unproven, verified]);
  assert.equal(artifact.reports.length, 3);
  assert.equal(artifact.reports.filter(report => report.classification === 'generatorDefect').length, 1);
  assert.equal(artifact.suggestions.length, 1);
  const defectId = artifact.reports.find(report => report.classification === 'generatorDefect')!.id;
  const missing = applyImproveDecision(artifact, decision({
    id: 'h-sel-defect',
    suggestionId: improveSuggestionIdForReport(defectId),
    action: 'selected',
    occurredAt: '2026-12-10T13:00:00.000Z',
  }));
  assert.equal(missing.applied, false);
  const selected = applyImproveDecision(artifact, decision({
    id: 'h-sel-gap',
    suggestionId: artifact.suggestions[0].id,
    action: 'selected',
    occurredAt: '2026-12-10T13:00:00.000Z',
  }));
  assert.equal(selected.applied, true);
  const lost = mergeImproveContributions(selected.artifact, [gap({
    seenAt: '2026-12-11T00:00:00.000Z',
    classification: 'generatorDefect',
    owner: 'generatorL2',
    verificationStatus: 'verified',
    source: source({ producer: 'plannerL2', code: 'l2-conflict', layer: 'L2' }),
  })]).artifact;
  assert.equal(lost.suggestions.length, 1);
  assert.equal(lost.history.some(entry => entry.action === 'selected'), true);
  const lostReport = lost.reports.find(report => report.cause === CAUSE);
  assert.equal(lostReport?.classification, 'unclassified');
  assert.equal(lostReport?.verificationStatus, 'contradicted');
  const calculated = applyImproveDecision(lost, decision({
    id: 'h-calc-lost',
    suggestionId: lost.suggestions[0].id,
    action: 'calculated',
    occurredAt: '2026-12-11T01:00:00.000Z',
  }));
  assert.equal(calculated.applied, false);
  assert.match(calculated.reason ?? '', /not selectable or calculable/);
  const wont = mergeImproveContributions(undefined, [gap({
    cause: 'explicitly.out',
    priority: 'wont',
    source: source({ producer: 'plannerL1', code: 'l1-wont' }),
  })]).artifact;
  const wontSelected = applyImproveDecision(wont, decision({
    id: 'h-wont',
    suggestionId: wont.suggestions[0].id,
    action: 'selected',
    occurredAt: '2026-12-10T13:00:00.000Z',
  }));
  assert.equal(wontSelected.applied, false);
  assert.match(wontSelected.reason ?? '', /wont/);
  const idea = mergeImproveContributions(undefined, [{
    moduleName: MODULE,
    ideaKey: 'market.batch.pick',
    seenAt: '2026-12-10T12:00:00.000Z',
    baseRevision: 'B0',
    title: 'Batch picking',
    motivation: 'Warehouses ask for batch picking.',
    priority: 'could',
    proposedChange: 'Offer batch picking.',
  }]).artifact;
  const ideaSelected = applyImproveDecision(idea, decision({
    id: 'h-idea',
    suggestionId: idea.suggestions[0].id,
    action: 'selected',
    occurredAt: '2026-12-10T13:00:00.000Z',
  }));
  assert.equal(ideaSelected.applied, true);
  assert.equal(idea.reports.length, 0);
});

test('p4_449: origins arrive, survive a contribution without them and drop what is malformed on reading', () => {
  const idea = (seenAt: string, origins?: ImproveContribution['origins']): ImproveContribution => ({
    moduleName: MODULE, ideaKey: 'keepWindow', seenAt, baseRevision: 'B0', title: 'Keep', motivation: 'Asked.',
    ...(origins ? { origins } : {}),
  });
  const first = mergeImproveContributions(undefined, [idea('2026-12-10T12:00:00.000Z', [{ layer: 1, where: 'a' }])]).artifact;
  assert.deepEqual(first.suggestions[0].origins, [{ layer: 1, where: 'a' }]);
  const without = mergeImproveContributions(first, [idea('2026-12-11T12:00:00.000Z')]).artifact;
  assert.deepEqual(without.suggestions[0].origins, [{ layer: 1, where: 'a' }]);
  const newer = mergeImproveContributions(without, [idea('2026-12-12T12:00:00.000Z', [{ layer: 2, where: 'b' }])]).artifact;
  assert.deepEqual(newer.suggestions[0].origins, [{ layer: 2, where: 'b' }]);

  const read = (origins: unknown) => readImproveArtifact({ ...newer, suggestions: [{ ...newer.suggestions[0], origins }] }, MODULE);
  const mixed = read([{ layer: 3, where: 'x' }, null, { layer: 1 }, { layer: 2, where: 'b', extra: 1 }]);
  assert.deepEqual([mixed.reasons, mixed.artifact.suggestions[0].origins], [[], [{ layer: 2, where: 'b' }]]);
  for (const bad of ['b', [], [{ layer: '1', where: 'a' }]]) {
    assert.equal('origins' in read(bad).artifact.suggestions[0], false);
  }
});

test('p4_449: an idea with no note has no origins field', () => {
  const merged = mergeImproveContributions(undefined, [{
    moduleName: MODULE, ideaKey: 'market', seenAt: '2026-12-10T12:00:00.000Z', baseRevision: 'B0', title: 't', motivation: 'm',
  }]).artifact;
  assert.equal('origins' in merged.suggestions[0], false);
});

function decision(partial: Pick<ImproveHistoryEntry, 'id' | 'suggestionId' | 'action' | 'occurredAt'> & Partial<ImproveHistoryEntry>): ImproveHistoryEntry {
  return {
    actorId: 'person',
    revisionRef: 'rev',
    origin: 'human',
    ...partial,
  };
}
