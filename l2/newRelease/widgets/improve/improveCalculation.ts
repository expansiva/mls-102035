/// <mls fileReference="_102035_/l2/newRelease/widgets/improve/improveCalculation.ts" enhancement="_blank"/>

/**
 * Identity captured before a future New Release handoff.
 * Selection is the stored id set only. Semantic eligibility stays with the builder.
 * This helper does not write a decision, open a candidate, or call an agent.
 */

import { readCurrentL4ReleaseId } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { improveCandidateIsCurrent, improveSelectedIds, type ImproveCandidateCheck } from '/_102035_/l2/solution/improve/model.js';
import { buildImproveRequest, type BuildImproveRequestResult } from '/_102035_/l2/solution/improve/request.js';
import { readImproveStore } from '/_102035_/l2/solution/improve/store.js';

export interface ImproveCalculationContext {
  project: number;
  moduleName: string;
  baseRevision: string;
  selectedIds: readonly string[];
}

export type ImproveCalculationCapture =
  | { ok: true; context: ImproveCalculationContext }
  | { ok: false; reason: 'empty-selection' | 'missing-base' | 'inconsistent-read' };

interface LoadedIdentity {
  baseRevision: string;
  selectedIds: string[];
}

async function loadIdentity(
  project: number,
  moduleName: string,
): Promise<{ ok: true; identity: LoadedIdentity } | { ok: false; reason: 'missing-base' | 'inconsistent-read' }> {
  let artifact;
  try {
    artifact = await readImproveStore(project, moduleName);
  } catch {
    return { ok: false, reason: 'inconsistent-read' };
  }
  if (artifact.moduleName !== moduleName) return { ok: false, reason: 'inconsistent-read' };
  const selectedIds = improveSelectedIds(artifact);
  const known = new Set(artifact.suggestions.map(item => item.id));
  if (selectedIds.some(id => !known.has(id))) return { ok: false, reason: 'inconsistent-read' };
  let baseRevision = '';
  try {
    baseRevision = (await readCurrentL4ReleaseId(project, moduleName)).trim();
  } catch {
    return { ok: false, reason: 'missing-base' };
  }
  if (!baseRevision) return { ok: false, reason: 'missing-base' };
  return { ok: true, identity: { baseRevision, selectedIds } };
}

/** Read the current base and the selected suggestion ids. Refuses an empty set, a missing base, or a store that does not match the module. */
export async function readImproveCalculationContext(project: number, moduleName: string): Promise<ImproveCalculationCapture> {
  const loaded = await loadIdentity(project, moduleName);
  if (!loaded.ok) return loaded;
  if (loaded.identity.selectedIds.length === 0) return { ok: false, reason: 'empty-selection' };
  return {
    ok: true,
    context: {
      project,
      moduleName,
      baseRevision: loaded.identity.baseRevision,
      selectedIds: loaded.identity.selectedIds,
    },
  };
}

/**
 * Re-read the same module immediately before a handoff.
 * A metadata-only edit stays current. Another module, another base, or another selected set does not.
 */
export async function revalidateImproveCalculationContext(
  captured: ImproveCalculationContext,
  delivery: { project: number; moduleName: string } = { project: captured.project, moduleName: captured.moduleName },
): Promise<ImproveCandidateCheck> {
  if (delivery.project !== captured.project || delivery.moduleName !== captured.moduleName) {
    return { ok: false, reason: 'the calculation context belongs to another module' };
  }
  const loaded = await loadIdentity(delivery.project, delivery.moduleName);
  if (!loaded.ok) {
    return {
      ok: false,
      reason: loaded.reason === 'missing-base'
        ? 'the candidate base revision differs from the current base'
        : 'the stored improve artifact is inconsistent',
    };
  }
  return improveCandidateIsCurrent({
    candidateBaseRevision: captured.baseRevision,
    currentBaseRevision: loaded.identity.baseRevision,
    candidateSelectedIds: captured.selectedIds,
    currentSelectedIds: loaded.identity.selectedIds,
  });
}

/**
 * Re-read the canonical artifact and base, then ask the common builder for the request text.
 * Expected ids and base come from the captured context. Eligibility stays inside the builder.
 * This adapter does not write, open a candidate, or call an agent.
 */
export async function prepareImproveCalculationRequest(
  captured: ImproveCalculationContext,
): Promise<BuildImproveRequestResult> {
  let artifact;
  try {
    artifact = await readImproveStore(captured.project, captured.moduleName);
  } catch {
    return { ok: false, reason: 'artifact is missing' };
  }
  let currentBaseRevision = '';
  try {
    currentBaseRevision = (await readCurrentL4ReleaseId(captured.project, captured.moduleName)).trim();
  } catch {
    currentBaseRevision = '';
  }
  return buildImproveRequest({
    moduleName: captured.moduleName,
    artifact,
    expectedBaseRevision: captured.baseRevision,
    currentBaseRevision,
    selectedIds: captured.selectedIds,
  });
}
