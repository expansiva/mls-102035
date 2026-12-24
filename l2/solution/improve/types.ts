/// <mls fileReference="_102035_/l2/solution/improve/types.ts" enhancement="_blank"/>

/**
 * Current improve artifact for one module. Absence of the file is an empty artifact of this version.
 * Receipts under `pipeline/improve` stay per run and are not a second editable state.
 * Secrets, accounts, tokens and private payloads have no field here: only references.
 */
export const IMPROVE_SCHEMA_VERSION = '2026-12-10-improve-artifact-v1' as const;

/** What confirmed the classification. Routing reads this; it is never inferred from the title. */
export const IMPROVE_CLASSIFICATIONS = ['moduleGap', 'generatorDefect', 'unclassified'] as const;
export type ImproveClassification = (typeof IMPROVE_CLASSIFICATIONS)[number];

/**
 * Measurement, not a guess.
 * `blocked` is an observed stop, distinct from `notMeasured` (no measurement) and not eligible.
 * `notMeasured` is the insufficient-proof state.
 */
export const IMPROVE_VERIFICATION_STATUSES = ['verified', 'blocked', 'notMeasured', 'contradicted'] as const;
export type ImproveVerificationStatus = (typeof IMPROVE_VERIFICATION_STATUSES)[number];

/** Proposal only. The human decision lives in history and does not follow this value. */
export const IMPROVE_PRIORITIES = ['must', 'should', 'could', 'wont'] as const;
export type ImprovePriority = (typeof IMPROVE_PRIORITIES)[number];

/** Where a suggestion came from. Absent on an older file and on a contribution that has no basis. */
export const IMPROVE_BASES = ['request', 'essential', 'idea'] as const;
export type ImproveBasis = (typeof IMPROVE_BASES)[number];

/** A layer and the `where` it wrote a note about. */
export interface ImproveOrigin {
  layer: 1 | 2;
  where: string;
}

export const IMPROVE_HISTORY_ACTIONS = ['selected', 'deselected', 'dismissed', 'reopened', 'calculated', 'implemented'] as const;
export type ImproveHistoryAction = (typeof IMPROVE_HISTORY_ACTIONS)[number];

/** Who closed a decision recorded on a revision. `automatic` is the single eligible first round. */
export const IMPROVE_DECISION_ORIGINS = ['automatic', 'human'] as const;
export type ImproveDecisionOrigin = (typeof IMPROVE_DECISION_ORIGINS)[number];

/** Projected from history. A new analysis must not move `dismissed` back to `proposed`. */
export const IMPROVE_SUGGESTION_STATUSES = ['proposed', 'dismissed', 'reopened', 'implemented'] as const;
export type ImproveSuggestionStatus = (typeof IMPROVE_SUGGESTION_STATUSES)[number];

/**
 * One author of an occurrence. `producer` is an explicit id (`plannerL1`, `plannerL2`, …), never a word of the title.
 * `code` is that author's own stable code. Intent and proposal stay with the author when several share a cause.
 */
export interface ImproveSource {
  producer: string;
  layer: string;
  code: string;
  authorId: string;
  evidenceRefs: string[];
  intentRef?: string;
  impact?: string;
  proposedChange?: string;
}

/**
 * Factual identity of an occurrence: module + requirement + target + cause.
 * The same cause from L1 and L2 is one id. The same target with another cause is another id.
 */
export interface ImproveOccurrenceKey {
  moduleName: string;
  requirement: string;
  target: string;
  cause: string;
}

export interface ImproveReport {
  id: string;
  moduleName: string;
  requirement: string;
  target: string;
  cause: string;
  source: ImproveSource[];
  title: string;
  motivation: string;
  firstSeenAt: string;
  lastSeenAt: string;
  baseRevision: string;
  evidenceRefs: string[];
  verificationStatus: ImproveVerificationStatus;
  classification: ImproveClassification;
  /** Present only when the classification is technically proven and the owner was stated. */
  owner?: string;
}

export interface ImproveSuggestion {
  id: string;
  reportIds: string[];
  priority: ImprovePriority;
  title: string;
  motivation: string;
  proposedChange: string;
  status: ImproveSuggestionStatus;
  baseRevision: string;
  /** Absent on a file written before this field, and on a contribution that did not state one. */
  basis?: ImproveBasis;
  /** The layer notes this suggestion came from. Reader: the L1 New Release, to redo the use cases behind it. */
  origins?: ImproveOrigin[];
}

export interface ImproveHistoryEntry {
  id: string;
  suggestionId: string;
  action: ImproveHistoryAction;
  occurredAt: string;
  actorId: string;
  revisionRef: string;
  origin: ImproveDecisionOrigin;
  baseRevision?: string;
  candidateRef?: string;
  releaseRef?: string;
  /** Required for `implemented`. Calculate never fills this. */
  implementationReceipt?: string;
}

export interface ImproveArtifact {
  schemaVersion: typeof IMPROVE_SCHEMA_VERSION;
  moduleName: string;
  reports: ImproveReport[];
  suggestions: ImproveSuggestion[];
  history: ImproveHistoryEntry[];
}

/** A planner or diagnostic contribution. Either a factual occurrence or a market idea with no report. */
export interface ImproveContribution {
  moduleName: string;
  seenAt: string;
  baseRevision: string;
  requirement?: string;
  target?: string;
  cause?: string;
  /** Stable identity for a market/idea that has no report. Not remapped per render. */
  ideaKey?: string;
  source?: ImproveSource;
  title: string;
  motivation: string;
  priority?: ImprovePriority;
  basis?: ImproveBasis;
  /** The layer notes this suggestion came from. Reader: the L1 New Release, to redo the use cases behind it. */
  origins?: ImproveOrigin[];
  proposedChange?: string;
  verificationStatus?: ImproveVerificationStatus;
  classification?: ImproveClassification;
  owner?: string;
}

export interface ImproveMergeResult {
  artifact: ImproveArtifact;
  reasons: string[];
}
