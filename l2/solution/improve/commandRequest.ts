/// <mls fileReference="_102035_/l2/solution/improve/commandRequest.ts" enhancement="_blank" />

import { readActiveL4Change, readCurrentL4ReleaseId } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { prepareImproveCalculationReceipt } from '/_102035_/l2/solution/improve/calculationReceipt.js';
import { improveAutomaticEligibleIds, improveSelectedIds } from '/_102035_/l2/solution/improve/model.js';
import type { ImproveRequestRef } from '/_102035_/l2/solution/improve/round.js';
import { readImproveStore, writeImproveDecision } from '/_102035_/l2/solution/improve/store.js';
import type { ImproveArtifact } from '/_102035_/l2/solution/improve/types.js';

/**
 * The Musts of the one automatic command: every eligible one on the current base. A module has one
 * such turn, marked by any `selected` entry of origin `automatic`.
 */
export function automaticMustIds(artifact: ImproveArtifact, base: string): { ok: true; ids: string[] } | { ok: false; reason: string } {
  const used = artifact.history.find(entry => entry.action === 'selected' && entry.origin === 'automatic');
  if (used) {
    return { ok: false, reason: `improve.must_already_used: the automatic turn of this module was used on ${used.occurredAt}; to repeat, ask by id` };
  }
  const eligible = new Set(improveAutomaticEligibleIds(artifact));
  const musts = artifact.suggestions.filter(item => eligible.has(item.id));
  const ids = musts.filter(item => item.baseRevision === base).map(item => item.id);
  if (ids.length > 0) return { ok: true, ids };
  const older = musts.length > 0 ? `; ${musts.length} eligible on an older base` : '';
  return { ok: false, reason: `improve.must_none: no eligible must on the current base${older}` };
}

export async function prepareImproveCommandRequest(input: {
  project: number;
  moduleName: string;
  /** Suggestion ids, or `must` for the one automatic turn of the module. */
  ids: readonly string[] | 'must';
  actorId: string;
  attemptId?: string;
  now?: () => string;
}): Promise<
  | { ok: true; request: string; ref: ImproveRequestRef; attemptId: string }
  | { ok: false; reason: string }
> {
  if (input.ids !== 'must' && (!Array.isArray(input.ids) || input.ids.length === 0
    || input.ids.some(id => typeof id !== 'string' || id.trim() === '') || new Set(input.ids).size !== input.ids.length)) {
    return { ok: false, reason: 'improve.ids_invalid: ids must be a non-empty list of unique values' };
  }
  const actorId = typeof input.actorId === 'string' ? input.actorId.trim() : '';
  if (!actorId) return { ok: false, reason: 'improve.actor_missing: actorId is empty' };

  const now = input.now ?? (() => new Date().toISOString());
  let artifact;
  try {
    artifact = await readImproveStore(input.project, input.moduleName);
  } catch (error) {
    return { ok: false, reason: `improve.request_refused: ${error instanceof Error ? error.message : 'improve store read failed'}` };
  }
  let base = '';
  try {
    base = (await readCurrentL4ReleaseId(input.project, input.moduleName)).trim();
  } catch (error) {
    return { ok: false, reason: `improve.request_refused: ${error instanceof Error ? error.message : 'base read failed'}` };
  }
  const automatic = input.ids === 'must';
  let ids: readonly string[];
  if (input.ids === 'must') {
    const musts = automaticMustIds(artifact, base);
    if (!musts.ok) return musts;
    ids = musts.ids;
  } else {
    ids = input.ids;
  }
  const selected = improveSelectedIds(artifact);
  const asked = new Set(ids);
  const outside = selected.filter(id => !asked.has(id));
  if (outside.length > 0) {
    return {
      ok: false,
      reason: `improve.selection_differs: the store selects ${selected.join(', ')}; this command asks for ${ids.join(', ')}`,
    };
  }

  for (const suggestionId of ids) {
    // The automatic turn records every id, a person's choice included: that is what marks the turn.
    if (!automatic && selected.includes(suggestionId)) continue;
    const written = await writeImproveDecision(input.project, input.moduleName, {
      id: 'dec-' + crypto.randomUUID(),
      suggestionId,
      action: 'selected',
      occurredAt: now(),
      actorId,
      revisionRef: base,
      origin: automatic ? 'automatic' : 'human',
    });
    if (!written.applied) return { ok: false, reason: `improve.selection_refused: ${written.reason ?? 'selection was not applied'}` };
  }

  let active: { changeId: string; activeRevisionId: string | null } | null;
  try {
    active = await readActiveL4Change(input.project, input.moduleName);
  } catch (error) {
    return { ok: false, reason: `improve.request_refused: ${error instanceof Error ? error.message : 'active change read failed'}` };
  }
  const attemptId = input.attemptId ?? crypto.randomUUID();
  const receipt = await prepareImproveCalculationReceipt(
    { project: input.project, moduleName: input.moduleName, baseRevision: base, selectedIds: ids },
    { changeId: active?.changeId ?? null, revisionId: active?.activeRevisionId ?? null },
    { attemptId, occurredAt: now() },
  );
  if (!receipt.ok) return { ok: false, reason: `improve.request_refused: ${receipt.reason}` };
  if (receipt.claimed !== true) return { ok: false, reason: 'improve.request_already_sent: the attempt was already claimed' };
  return { ok: true, request: receipt.request, ref: receipt.ref, attemptId };
}
