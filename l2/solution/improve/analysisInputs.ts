/// <mls fileReference="_102035_/l2/solution/improve/analysisInputs.ts" enhancement="_blank" />

import { readCurrentL4ReleaseId, readL4Release, readSealedL4Candidate } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { readImproveRevisionSnapshot, readImproveStore, type ImproveRevisionSnapshot } from '/_102035_/l2/solution/improve/store.js';
import type { ImproveArtifact } from '/_102035_/l2/solution/improve/types.js';

/** Local envelope version. It is part of the digest and is not a stored prompt. */
export const IMPROVE_ANALYSIS_INPUTS_VERSION = '2026-12-10-improve-analysis-inputs-v1' as const;

const ANALYSIS_FINGERPRINT = /^sha256:[0-9a-f]{64}$/u;

/** Proof of the inputs that were consumed. The digest replaces the inputs themselves. */
export interface ImproveAnalysisInputs {
  baseRevision: string;
  direction: string;
  fingerprint: string;
}

/** Same shape `loadImproveArtifacts` keeps for a snap confirmation. */
export interface ImproveConfirmedIntent {
  revisionRef: string;
  request: string;
  snapshot: ImproveRevisionSnapshot | null;
}

function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const nested = (value as Record<string, unknown>)[key];
      if (nested !== undefined) sorted[key] = stableValue(nested);
    }
    return sorted;
  }
  return value;
}

async function sha256Digest(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  const hex = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  return `sha256:${hex}`;
}

export function isImproveAnalysisInputs(value: unknown): value is ImproveAnalysisInputs {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return typeof record.baseRevision === 'string' && record.baseRevision.trim() !== ''
    && typeof record.direction === 'string'
    && typeof record.fingerprint === 'string'
    && ANALYSIS_FINGERPRINT.test(record.fingerprint);
}

export function sameImproveAnalysisInputs(left: ImproveAnalysisInputs, right: ImproveAnalysisInputs): boolean {
  return left.baseRevision === right.baseRevision
    && left.direction === right.direction
    && left.fingerprint === right.fingerprint;
}

/**
 * Legacy anchors omit `analysisInputs` and are left alone. When the property is present it must be well formed
 * and equal to the inputs the step is about to use.
 */
export async function assertImproveAnalysisInputs(
  contextResult: Record<string, unknown> | null | undefined,
  readCurrent: () => Promise<ImproveAnalysisInputs>,
): Promise<void> {
  if (!contextResult || !Object.prototype.hasOwnProperty.call(contextResult, 'analysisInputs')) return;
  if (!isImproveAnalysisInputs(contextResult.analysisInputs)) {
    throw new Error('Improve analysis inputs on the context anchor are malformed.');
  }
  const current = await readCurrent();
  if (!sameImproveAnalysisInputs(contextResult.analysisInputs, current)) {
    throw new Error('Improve analysis inputs diverged from the inputs this step is about to use.');
  }
}

/** Hash a stable envelope. The returned proof keeps the base, the direction and the digest only. */
export async function fingerprintImproveAnalysis(
  baseRevision: string,
  direction: string,
  artifact: ImproveArtifact,
  confirmedIntent?: unknown,
): Promise<ImproveAnalysisInputs> {
  const envelope = stableValue({
    version: IMPROVE_ANALYSIS_INPUTS_VERSION,
    baseRevision,
    direction,
    artifact,
    confirmedIntent: confirmedIntent ?? null,
  });
  return {
    baseRevision,
    direction,
    fingerprint: await sha256Digest(JSON.stringify(envelope)),
  };
}

/**
 * Re-read the store and, on a snap base, the release, the sealed request and the revision snapshot.
 * An incomplete snap is refused. Nothing is invented.
 */
export async function readImproveAnalysisInputs(
  project: number,
  moduleName: string,
  direction: string,
): Promise<ImproveAnalysisInputs> {
  const artifact = await readImproveStore(project, moduleName);
  const baseRevision = await readCurrentL4ReleaseId(project, moduleName);
  let confirmedIntent: ImproveConfirmedIntent | undefined;
  if (baseRevision.startsWith('snap-')) {
    const release = await readL4Release(project, moduleName, baseRevision);
    const confirmedRound = release?.confirmedRound;
    if (!release || !confirmedRound) {
      throw new Error(`Confirmed base ${baseRevision} for ${moduleName} is missing its release or confirmed round.`);
    }
    const seal = await readSealedL4Candidate(project, moduleName, confirmedRound.changeId, confirmedRound.revisionId);
    if (!seal || seal.manifest.baseId !== confirmedRound.sourceBaseId || typeof seal.request !== 'string') {
      throw new Error(`Confirmed base ${baseRevision} for ${moduleName} has no intact seal for its source base.`);
    }
    const snapshot = await readImproveRevisionSnapshot(project, moduleName, confirmedRound.revisionId);
    confirmedIntent = { revisionRef: confirmedRound.revisionId, request: seal.request, snapshot };
  }
  return fingerprintImproveAnalysis(baseRevision, direction, artifact, confirmedIntent);
}
