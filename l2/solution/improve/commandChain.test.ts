/// <mls fileReference="_102035_/l2/solution/improve/commandChain.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { plApplyText } from '/_102035_/l2/agentPlannerL4/helpers/plApply.js';
import { saveChangeRequest } from '/_102035_/l2/solution/candidate/changeRequest.js';
import { applyL4Revision } from '/_102035_/l2/solution/candidate/moduleApply.js';
import { L4_IMPLEMENTATION_SCHEMA } from '/_102035_/l2/solution/candidate/moduleImplementation.js';
import { captureConfirmedL4Release, deactivateL4Change, readSealedL4Candidate } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { tobeArtifactFileInfo } from '/_102035_/l2/solution/candidate/tobePaths.js';
import { writeJson, writeSourceText } from '/_102035_/l2/solution/fs.js';
import { mergeChangeEffort } from '/_102035_/l2/solution/gates/changeEffort/gate.js';
import { CHANGE_EFFORT_SCHEMA_VERSION } from '/_102035_/l2/solution/poolPlan.js';
import { closeConfirmedImproveRound, confirmedImproveRoundRef } from '/_102035_/l2/solution/improve/closeConfirmed.js';
import { prepareImproveCommandRequest } from '/_102035_/l2/solution/improve/commandRequest.js';
import { adoptWithImproveRound } from '/_102035_/l2/solution/improve/commandRound.js';
import { readCommandImproveSeal } from '/_102035_/l2/solution/improve/commandSeal.js';
import { approveImproveRoundForApply } from '/_102035_/l2/solution/improve/commandVerdict.js';
import { improveSelectedIds } from '/_102035_/l2/solution/improve/model.js';
import { reviewInvocationForModule } from '/_102035_/l2/agentReviewSolution/helpers/reviewByModule.js';
import { findImprovePostPromptRevision, findImproveRequestProgress, readImproveRound, recordImproveRequestTask, sealImprovePromptFromModule } from '/_102035_/l2/solution/improve/round.js';
import { readImproveStore, writeImproveContribution } from '/_102035_/l2/solution/improve/store.js';
import { finalizedAt, installFixture, moduleName, ns5ImproveFixtureSetupJson, project, publishNs5ImproveFixtureCandidate, recordReadyForClaim } from '/_102035_/l2/solution/testing/ns5ImproveFixture.js';

function roundBindingCount(): number {
  const files = (globalThis as { mls?: { stor?: { files?: Record<string, { folder?: string; shortName?: string }> } } }).mls?.stor?.files;
  if (!files) return 0;
  return Object.values(files).filter(file => file?.shortName === 'binding' && typeof file.folder === 'string' && file.folder.includes('/pipeline/improve/rounds/')).length;
}

/** The command chain up to the approved verdict: request by id, seal, review output, adoption. */
async function approvedImproveChain(host: ReturnType<typeof installFixture>) {
  const ready = await recordReadyForClaim(host);
  const { artifact } = await writeImproveContribution(project, moduleName, [{
    moduleName, requirement: 'r', target: 'field.x', motivation: 'proof', proposedChange: 'Add X',
    priority: 'must', classification: 'moduleGap', verificationStatus: 'verified', seenAt: finalizedAt,
    title: 'Verified X', cause: 'missing.x', baseRevision: ready.baseId,
    source: { producer: 'plannerL2', layer: 'L2', code: 'case', authorId: 'planner', evidenceRefs: ['proof:x'] },
  }]);
  const suggestionId = artifact.suggestions[0].id;
  const prepared = await prepareImproveCommandRequest({ project, moduleName, ids: [suggestionId], actorId: 'operator' });
  assert.equal(prepared.ok, true);
  if (!prepared.ok) throw new Error(prepared.reason);
  const selected = await readImproveStore(project, moduleName);
  assert.deepEqual(improveSelectedIds(selected), [suggestionId]);
  const choice = selected.history.find(entry => entry.suggestionId === suggestionId && entry.action === 'selected');
  assert.equal(choice?.actorId, 'operator');
  assert.equal(choice?.origin, 'human');
  const progress = await findImproveRequestProgress({ project, moduleName, changeId: prepared.ref.changeId });
  assert.equal(progress.status, 'found');
  if (progress.status !== 'found') throw new Error(progress.status);
  assert.equal(progress.candidates[0].binding.origin, 'human');

  await recordImproveRequestTask(prepared.ref, {
    attemptId: prepared.attemptId, taskId: 'prompt-task', messageId: 'thread-1/message-1', threadId: 'thread-1',
  });
  const setupJson = ns5ImproveFixtureSetupJson();
  await setupJson('tobe/operations', 'prompt-operation', {
    source: 'prompt', taskId: 'prompt-task', request: prepared.request, changes: [{ file: 'module.defs.ts' }],
  });

  const manifest = await sealImprovePromptFromModule(prepared.ref, prepared.attemptId);
  assert.equal(manifest.changeId, prepared.ref.changeId);
  assert.equal(await readCommandImproveSeal(project, moduleName), 'ready');
  const late = await findImprovePostPromptRevision(prepared.ref);
  assert.equal(late.status, 'found');
  if (late.status !== 'found') throw new Error(late.status);
  assert.equal(late.activation, 'active');

  const published = await publishNs5ImproveFixtureCandidate({
    baseId: ready.baseId, late: late.manifest, request: prepared.request, runId: 'cmd-review', setupJson,
  });
  const adopted = await adoptWithImproveRound(project, moduleName);
  assert.equal(adopted.alreadyAdopted, false);
  const runId = published.candidate.result?.manifest.runId;
  assert.equal(typeof runId, 'string');
  const round = await readImproveRound({
    project, moduleName, changeId: late.manifest.changeId, inputRevisionId: late.manifest.revisionId, runId: runId!,
  });
  assert.ok(round);
  assert.equal(round?.binding.origin, 'human');
  assert.deepEqual(round?.binding.selectedIds, [suggestionId]);
  assert.equal(round?.calculation?.outputRevisionId, adopted.outputRevisionId);
  assert.equal(round?.verdict ?? null, null);

  const verdict = await approveImproveRoundForApply(project, moduleName, 'operator');
  assert.equal(verdict, 'approved');
  const approved = await readImproveRound({
    project, moduleName, changeId: late.manifest.changeId, inputRevisionId: late.manifest.revisionId, runId: runId!,
  });
  assert.deepEqual(approved?.verdict?.approvedIds, [suggestionId]);
  assert.equal(approved?.verdict?.origin, 'human');
  assert.equal(approved?.verdict?.actorId, 'operator');

  return { ready, suggestionId, late, adopted };
}

test('l4_p4_374: a command improve chain closes the chosen suggestion', async () => {
  const host = installFixture();
  try {
    const { ready, suggestionId, late, adopted } = await approvedImproveChain(host);
    const changeId = late.manifest.changeId;
    const outputRevisionId = adopted.outputRevisionId;
    const confirmedAt = '2026-12-10T13:00:00.000Z';
    const output = await readSealedL4Candidate(project, moduleName, changeId, outputRevisionId);
    assert.ok(output);
    for (const item of output.sources) {
      await writeSourceText(tobeArtifactFileInfo(project, moduleName, item.path, 'asis'), item.source);
    }
    const folder = `${moduleName}/pipeline/changes/${changeId}`;
    await writeJson({ project, level: 4, folder, shortName: 'implementation', extension: '.json' }, {
      schemaVersion: L4_IMPLEMENTATION_SCHEMA, changeId, revisionId: outputRevisionId,
      acceptedBy: 'operator', acceptedAt: finalizedAt, hashes: {},
      merged: { create: [], regenerateDefs: [], remove: [], materialize: [], runAgents: [] },
      phases: [],
    });
    const release = await captureConfirmedL4Release(project, moduleName, changeId, outputRevisionId, ready.baseId, confirmedAt, 'confirmer');
    await writeJson({ project, level: 4, folder, shortName: 'confirmation', extension: '.json' }, {
      changeId, revisionId: outputRevisionId, confirmedAt, confirmedBy: 'confirmer',
    });
    await deactivateL4Change(project, moduleName);
    await closeConfirmedImproveRound(project, moduleName, changeId, outputRevisionId);

    const closed = await readImproveStore(project, moduleName);
    const suggestion = closed.suggestions.find(item => item.id === suggestionId);
    assert.equal(suggestion?.status, 'implemented');
    const event = closed.history.find(entry => entry.id === `implemented:${outputRevisionId}:${suggestionId}`);
    assert.ok(event);
    assert.equal(event?.releaseRef, release.baseId);
    assert.equal(event?.candidateRef, outputRevisionId);
  } finally {
    host.restore();
  }
});

test('l4_p4_432: /apply with nothing left to run closes the Improve round, with no screen step', async () => {
  const host = installFixture();
  try {
    const { suggestionId, late, adopted } = await approvedImproveChain(host);
    // libStor deletes through the editor models and its own key function; the fixture host has neither.
    const studio = (globalThis as { mls?: any }).mls;
    studio.editor = { models: {}, getKeyModel: () => '' };
    studio.stor.getKeyToFiles = (p: number, level: number, shortName: string, folder: string, extension: string) =>
      studio.stor.getKeyToFile({ project: p, level, shortName, folder, extension });
    const root = `${moduleName}/pipeline/changes/${late.manifest.changeId}/revisions/${adopted.outputRevisionId}/l4`;
    await writeJson({ project, level: 4, folder: `${root}/pool/l4`, shortName: 'changeEffort', extension: '.json' }, {
      schemaVersion: CHANGE_EFFORT_SCHEMA_VERSION, module: moduleName,
      base: { baseId: late.manifest.baseId, revisionId: adopted.outputRevisionId, candidateRoot: root },
      request: { text: 'Add X', items: [] }, masters: [], perItem: [], merged: mergeChangeEffort([]),
      untouched: { count: 0, sealHash: 'sha256:abc' }, status: 'simple',
    });
    const before = await readImproveStore(project, moduleName);
    assert.equal(before.suggestions.find(item => item.id === suggestionId)?.status, 'proposed');
    const text = await plApplyText(moduleName, {
      ownerId: 'operator', project,
      apply: (p, m, by) => applyL4Revision(p, m, by, { effortMatches: async () => true }),
    });
    assert.match(text, /^applied: .*"pendingCommands":0,"completed":true\}$/u);
    const closed = await readImproveStore(project, moduleName);
    assert.equal(closed.suggestions.find(item => item.id === suggestionId)?.status, 'implemented');
  } finally {
    host.restore();
  }
});

test('l4_p4_374: free text does not close an improve suggestion', async () => {
  const host = installFixture();
  try {
    const ready = await recordReadyForClaim(host);
    await writeImproveContribution(project, moduleName, [{
      moduleName, requirement: 'r', target: 'field.x', motivation: 'proof', proposedChange: 'Add X',
      priority: 'must', classification: 'moduleGap', verificationStatus: 'verified', seenAt: finalizedAt,
      title: 'Verified X', cause: 'missing.x', baseRevision: ready.baseId,
      source: { producer: 'plannerL2', layer: 'L2', code: 'case', authorId: 'planner', evidenceRefs: ['proof:x'] },
    }]);
    const before = JSON.stringify(await readImproveStore(project, moduleName));
    const saved = await saveChangeRequest(project, moduleName, 'free text request\n', null, null);
    const ref = await confirmedImproveRoundRef(project, moduleName, saved.changeId, saved.revisionId);
    assert.equal(ref, null);
    await closeConfirmedImproveRound(project, moduleName, saved.changeId, saved.revisionId);
    assert.equal(JSON.stringify(await readImproveStore(project, moduleName)), before);
  } finally {
    host.restore();
  }
});

test('l4_p4_374: adopting a revision without an improve prompt writes no round binding', async () => {
  const host = installFixture();
  try {
    await recordReadyForClaim(host);
    await saveChangeRequest(project, moduleName, 'free text request\n', null, null);
    await assert.rejects(() => adoptWithImproveRound(project, moduleName), /l4\.adopt_no_result/);
    assert.equal(roundBindingCount(), 0);
  } finally {
    host.restore();
  }
});

test('l4_p4_508: a refused command review writes nothing and does not use the network', async () => {
  const host = installFixture();
  const originalFetch = globalThis.fetch;
  let network = false;
  globalThis.fetch = (() => {
    network = true;
    throw new Error('network blocked');
  }) as typeof fetch;
  try {
    const ready = await recordReadyForClaim(host);
    const { artifact } = await writeImproveContribution(project, moduleName, [{
      moduleName, requirement: 'r', target: 'field.x', motivation: 'proof', proposedChange: 'Add X',
      priority: 'must', classification: 'moduleGap', verificationStatus: 'verified', seenAt: finalizedAt,
      title: 'Verified X', cause: 'missing.x', baseRevision: ready.baseId,
      source: { producer: 'plannerL2', layer: 'L2', code: 'case', authorId: 'planner', evidenceRefs: ['proof:x'] },
    }]);
    const prepared = await prepareImproveCommandRequest({
      project, moduleName, ids: [artifact.suggestions[0].id], actorId: 'operator',
    });
    assert.equal(prepared.ok, true);
    if (!prepared.ok) throw new Error(prepared.reason);
    await recordImproveRequestTask(prepared.ref, {
      attemptId: prepared.attemptId, taskId: 'prompt-task', messageId: 'thread-1/message-1', threadId: 'thread-1',
    });
    const before = host.writes();
    await assert.rejects(
      () => reviewInvocationForModule(project, moduleName, 'operator@example.test'),
      /review\.improve_unsealed: the improve request has no sealed revision/,
    );
    assert.equal(host.writes(), before);
    assert.equal(network, false);
  } finally {
    globalThis.fetch = originalFetch;
    host.restore();
  }
});
