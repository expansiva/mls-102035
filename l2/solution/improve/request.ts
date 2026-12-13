/// <mls fileReference="_102035_/l2/solution/improve/request.ts" enhancement="_blank"/>

import {
  IMPROVE_PRIORITIES,
  IMPROVE_SUGGESTION_STATUSES,
  type ImproveArtifact,
  type ImproveSuggestion,
} from '/_102035_/l2/solution/improve/types.js';
import {
  improveCandidateIsCurrent,
  improveSelectedIds,
  l4SelectionBlock,
  statusFromHistory,
} from '/_102035_/l2/solution/improve/model.js';

export interface BuildImproveRequestInput {
  moduleName: string;
  artifact: ImproveArtifact;
  expectedBaseRevision: string;
  currentBaseRevision: string;
  selectedIds: readonly string[];
}

export type BuildImproveRequestResult =
  | { ok: true; baseRevision: string; selectedIds: string[]; request: string | null }
  | { ok: false; reason: string };

export function normalizeProposedChange(value: string): string {
  return value.replace(/\s*[\r\n\u2028\u2029]+\s*/gu, ' ').trim();
}

/** Render an explicit human selection. Does not write, send, change history, or select anything else. */
export function buildImproveRequest(input: BuildImproveRequestInput): BuildImproveRequestResult {
  const artifact = input?.artifact;
  if (!artifact || !Array.isArray(artifact.reports) || !Array.isArray(artifact.suggestions) || !Array.isArray(artifact.history)) {
    return { ok: false, reason: 'artifact is missing' };
  }
  const { moduleName } = input;
  if (typeof moduleName !== 'string' || !moduleName.trim() || moduleName !== artifact.moduleName) {
    return { ok: false, reason: 'module does not match the artifact' };
  }
  const { expectedBaseRevision, currentBaseRevision } = input;
  if (typeof expectedBaseRevision !== 'string' || !expectedBaseRevision.trim()
    || typeof currentBaseRevision !== 'string' || !currentBaseRevision.trim()) {
    return { ok: false, reason: 'base revision is empty' };
  }
  if (!Array.isArray(input.selectedIds)) {
    return { ok: false, reason: 'selected ids must be explicit' };
  }
  if (input.selectedIds.some(id => typeof id !== 'string' || id.trim() === '')) {
    return { ok: false, reason: 'selected ids must be explicit' };
  }
  const requested = new Set(input.selectedIds);
  if (requested.size !== input.selectedIds.length) {
    return { ok: false, reason: 'selected ids contain duplicates' };
  }

  const stored = improveSelectedIds(artifact);
  const current = improveCandidateIsCurrent({
    candidateBaseRevision: expectedBaseRevision,
    currentBaseRevision,
    candidateSelectedIds: input.selectedIds,
    currentSelectedIds: stored,
  });
  if (!current.ok) return { ok: false, reason: current.reason ?? 'the candidate is not current' };

  if (stored.length !== requested.size || stored.some(id => !requested.has(id))) {
    return { ok: false, reason: 'the selected set changed after the candidate was built' };
  }
  if (stored.length === 0) {
    return { ok: true, baseRevision: currentBaseRevision, selectedIds: [], request: null };
  }

  const suggestions = new Map(artifact.suggestions.map(item => [item.id, item]));
  const lines: string[] = [];
  for (const id of stored) {
    const suggestion = suggestions.get(id);
    if (!suggestion) return { ok: false, reason: `suggestion ${id} is not in the artifact` };
    const blocked = selectionRefusal(artifact, suggestion);
    if (blocked) return { ok: false, reason: blocked };
    const change = normalizeProposedChange(suggestion.proposedChange);
    if (!change) return { ok: false, reason: `suggestion ${id} has an empty proposed change` };
    lines.push(`- ${change}`);
  }
  return {
    ok: true,
    baseRevision: currentBaseRevision,
    selectedIds: stored,
    request: `${lines.join('\n')}\n`,
  };
}

function selectionRefusal(artifact: ImproveArtifact, suggestion: ImproveSuggestion): string | undefined {
  const { id } = suggestion;
  if (!(IMPROVE_SUGGESTION_STATUSES as readonly string[]).includes(suggestion.status)) {
    return `suggestion ${id} has an invalid status`;
  }
  if (!(IMPROVE_PRIORITIES as readonly string[]).includes(suggestion.priority)) {
    return `suggestion ${id} has an invalid priority`;
  }
  const status = statusFromHistory(artifact.history, id);
  if (suggestion.status === 'dismissed' || status === 'dismissed') return `suggestion ${id} is dismissed`;
  if (suggestion.status === 'implemented' || status === 'implemented') return `suggestion ${id} is implemented`;
  return l4SelectionBlock(artifact, suggestion);
}
