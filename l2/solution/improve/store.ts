/// <mls fileReference="_102035_/l2/solution/improve/store.ts" enhancement="_blank"/>

/**
 * Current improve artifact and the immutable revision companion.
 *
 * `readImproveStore(project, moduleName)` reads `l4/<module>/improve.defs.ts`.
 * A missing file is an empty artifact. A present file that is unreadable, has another
 * schemaVersion or moduleName, or only parses in part throws and is not rewritten.
 * `writeImproveContribution`, `writeImproveReviews` and `writeImproveDecision` take
 * `withModuleWriter`, reread under that lock, and apply only the delta. A refused decision is
 * returned and not written.
 * `readImproveRevisionDecisions` on the current artifact does not freeze a revision.
 * `captureImproveRevisionSnapshot(project, moduleName, revisionRef, outcome)` writes
 * `l4/<module>/pipeline/improve/revisions/<revision>.json`. The same revision and the same
 * normalized outcome return the original photo and do not reload the current artifact.
 * A different outcome for that revision throws and keeps the previous bytes.
 * The first photo freezes decisions, outcome and the current artifact in that companion.
 * `readImproveRevisionSnapshot` returns that file or null. A legacy file without `artifact`
 * stays without one. It never fills the field from the current artifact. A legacy file
 * without `verdict` stays without one.
 * `buildImproveClosureSnapshot` projects approved ids onto a copy. It does not write.
 * `completeImproveRound` journals that projection, then persists the missing history and the revision photo.
 * Paths ignore `setModuleRoot`. No CAS of base or candidate is claimed here.
 */

import { buildCandidateSnapshot } from '/_102035_/l2/solution/candidate/candidateGateway.js';
import {
  L4_IMPLEMENTATION_SCHEMA,
  implementationCommands,
  type L4ImplementationRecord,
} from '/_102035_/l2/solution/candidate/moduleImplementation.js';
import {
  readActiveL4Change,
  readConfirmedL4Release,
  readCurrentL4ReleaseId,
  readSealedL4Candidate,
  withModuleWriter,
} from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { fileExists, readDefsJson, readJson, readSourceText, writeJson, writeSourceText, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import type {
  ImproveRound,
  ImproveRoundCalculation,
  ImproveRoundRef,
  ImproveRoundVerdict,
} from '/_102035_/l2/solution/improve/round.js';
import {
  applyImproveDecision,
  applyImproveReview,
  emptyImproveArtifact,
  improveAutomaticEligibleIds,
  improveSelectedIds,
  mergeImproveContributions,
  readImproveArtifact,
  type ImproveReview,
} from '/_102035_/l2/solution/improve/model.js';
import {
  IMPROVE_SCHEMA_VERSION,
  type ImproveArtifact,
  type ImproveContribution,
  type ImproveDecisionOrigin,
  type ImproveHistoryAction,
  type ImproveHistoryEntry,
  type ImproveReport,
  type ImproveSuggestion,
} from '/_102035_/l2/solution/improve/types.js';

const IMPROVE_TYPES = '/_102035_/l2/solution/improve/types.js';
const SOLUTION_TYPES = '/_102035_/l2/solution/types.js';
const SECRET_REF = /https?:\/\/|(?:^|[^a-z0-9])(?:token|secret|password|api[_-]?key)\s*[:=]/i;

export interface ImproveRevisionDecisionRecord {
  id: string;
  suggestionId: string;
  origin: ImproveDecisionOrigin;
  result: ImproveHistoryAction;
  baseRevision?: string;
  candidateRef?: string;
  implementationRef?: string;
  actorId?: string;
  occurredAt?: string;
  revisionRef?: string;
}

const REVISION_RESULTS = ['approved', 'rejected', 'failed', 'skipped', 'implemented'] as const;

/** An outcome received from the workflow, separate from the user's selection. */
export interface ImproveRevisionOutcome {
  origin: ImproveDecisionOrigin;
  result: (typeof REVISION_RESULTS)[number];
  approvedIds: readonly string[];
  rejectedIds: readonly string[];
  baseRevision: string;
  candidateRef?: string;
  implementationRef?: string;
}

/**
 * Companion snapshot for one revision. Not the current artifact and not a business entity.
 * `artifact` is the exemplar frozen at first capture. Absence means a legacy photo: decisions
 * and outcome only, never a fill from the current store.
 */
export interface ImproveRevisionSnapshot {
  schemaVersion: typeof IMPROVE_SCHEMA_VERSION;
  moduleName: string;
  revisionRef: string;
  outcome: ImproveRevisionOutcome;
  decisions: ImproveRevisionDecisionRecord[];
  artifact?: ImproveArtifact;
  verdict?: Pick<ImproveRoundVerdict, 'decisionId' | 'actorId' | 'occurredAt' | 'origin' | 'approvedIds' | 'rejectedIds'>;
}

export interface ImproveWriteResult {
  artifact: ImproveArtifact;
  reasons: string[];
  path: string;
}

export interface ImproveDecisionWriteResult {
  artifact: ImproveArtifact;
  applied: boolean;
  reason?: string;
  path?: string;
}

export interface ImproveSnapshotWriteResult {
  snapshot: ImproveRevisionSnapshot;
  idempotent: boolean;
  path: string;
}

export interface ImproveConfirmationInput {
  releaseId: string;
  outputRevisionId: string;
  resultId: string;
}

export interface ImproveConfirmedRoundProof {
  round: ImproveRound & { calculation: ImproveRoundCalculation; verdict: ImproveRoundVerdict };
  releaseId: string;
  confirmedAt: string;
  confirmedBy: string;
  acceptedBy: string;
}

/** Read the actual completed implementation outside its confirmation writer. */
export async function verifyImproveRoundConfirmation(
  ref: ImproveRoundRef,
  input?: ImproveConfirmationInput,
): Promise<ImproveConfirmedRoundProof> {
  if (input !== undefined && (!input || typeof input.releaseId !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/u.test(input.releaseId)
      || typeof input.outputRevisionId !== 'string' || typeof input.resultId !== 'string')) {
    throw new Error('[improve] invalid confirmation release');
  }
  const { readImproveRound } = await import('/_102035_/l2/solution/improve/round.js');
  const round = await readImproveRound(ref);
  const calculation = round?.calculation;
  const verdict = round?.verdict;
  if (!round || !calculation || !verdict || !verdict.approvedIds.length
      || (input !== undefined && (calculation.outputRevisionId !== input.outputRevisionId || calculation.resultId !== input.resultId))) {
    throw new Error('[improve] confirmation does not match an approved round');
  }

  const { project, moduleName, changeId } = ref;
  const revisionId = calculation.outputRevisionId;
  const folder = `${moduleName}/pipeline/changes/${changeId}`;
  const info: Ns5FileInfo = { project, level: 4, folder, shortName: 'confirmation', extension: '.json' };
  const [marker, record, active, release, sealed] = await Promise.all([
    readJson<{ changeId: string; revisionId: string; confirmedAt: string; confirmedBy: string }>(info),
    readJson<L4ImplementationRecord>({ ...info, shortName: 'implementation' }),
    readActiveL4Change(project, moduleName),
    readConfirmedL4Release(project, moduleName, changeId, revisionId),
    readSealedL4Candidate(project, moduleName, changeId, revisionId),
  ]);
  if (input && release && input.releaseId !== release.baseId) throw new Error('[improve] confirmation release id conflicts');
  const confirmed = release?.confirmedRound;
  if (active?.changeId === changeId || !marker || marker.changeId !== changeId || marker.revisionId !== revisionId
      || typeof marker.confirmedAt !== 'string' || !Number.isFinite(Date.parse(marker.confirmedAt))
      || typeof marker.confirmedBy !== 'string' || !confirmed || confirmed.changeId !== changeId
      || confirmed.revisionId !== revisionId || confirmed.sourceBaseId !== round.binding.baseRevision
      || confirmed.confirmedAt !== marker.confirmedAt || confirmed.confirmedBy !== marker.confirmedBy) {
    throw new Error('[improve] implementation confirmation is missing or divergent');
  }
  if (!record || record.schemaVersion !== L4_IMPLEMENTATION_SCHEMA || record.changeId !== changeId
      || record.revisionId !== revisionId || typeof record.acceptedBy !== 'string' || !record.acceptedBy.trim()
      || typeof record.acceptedAt !== 'string' || !Number.isFinite(Date.parse(record.acceptedAt))
      || !Array.isArray(record.merged?.runAgents) || !Array.isArray(record.phases)
      || !implementationCommands(record, project, moduleName).every((_, index) =>
        record.phases.some(phase => phase?.name === `runAgents:${index}` && phase.status === 'done'))) {
    throw new Error('[improve] implementation receipt is incomplete');
  }
  if (!release || !sealed || sealed.manifest.baseId !== round.binding.baseRevision
      || Object.keys(release.files).length !== Object.keys(sealed.manifest.files).length
      || Object.entries(release.files).some(([path, hash]) => sealed.manifest.files[path] !== hash)) {
    throw new Error('[improve] confirmation artifact hashes diverge');
  }
  const snapshot = await buildCandidateSnapshot({
    baseId: sealed.manifest.baseId, requestRevision: sealed.manifest.requestRevision,
    request: sealed.request, sources: sealed.sources,
  });
  if (snapshot.hash !== calculation.outputSnapshotHash) {
    throw new Error('[improve] confirmation snapshot differs from the calculation');
  }
  return {
    round: { ...round, calculation, verdict }, releaseId: release.baseId,
    confirmedAt: marker.confirmedAt, confirmedBy: marker.confirmedBy, acceptedBy: record.acceptedBy,
  };
}

/** Pure closure photo. The input artifact is not mutated and nothing is written. */
export function buildImproveClosureSnapshot(
  proof: ImproveConfirmedRoundProof,
  artifact: ImproveArtifact,
): { events: ImproveHistoryEntry[]; snapshot: ImproveRevisionSnapshot } {
  const { binding, calculation, verdict } = proof.round;
  if (artifact.moduleName !== binding.ref.moduleName) {
    throw new Error('[improve] closure artifact belongs to another module');
  }
  const outputRevisionId = calculation.outputRevisionId;
  const outcome = normalizeOutcome({
    origin: verdict.origin,
    result: 'implemented',
    approvedIds: verdict.approvedIds,
    rejectedIds: verdict.rejectedIds,
    baseRevision: binding.baseRevision,
    candidateRef: outputRevisionId,
    implementationRef: proof.releaseId,
  });
  const events: ImproveHistoryEntry[] = outcome.approvedIds.map(suggestionId => ({
    id: `implemented:${outputRevisionId}:${suggestionId}`,
    suggestionId,
    action: 'implemented',
    occurredAt: proof.confirmedAt,
    actorId: proof.confirmedBy || proof.acceptedBy,
    revisionRef: outputRevisionId,
    origin: verdict.origin,
    baseRevision: binding.baseRevision,
    candidateRef: outputRevisionId,
    releaseRef: proof.releaseId,
    implementationReceipt: proof.releaseId,
  }));
  const merged = mergeImproveContributions(artifact, [], events);
  if (merged.reasons.length > 0) {
    throw new Error(`[improve] ${merged.reasons[0]}`);
  }
  assertSafeArtifact(merged.artifact);
  const snapshot = snapshotFromArtifact(merged.artifact, artifact.moduleName, outputRevisionId, outcome);
  const decisions = new Map(snapshot.decisions.map(record => [record.id, record]));
  for (const entry of binding.selection) {
    const bound = revisionDecision(entry);
    const current = decisions.get(bound.id);
    if (current && JSON.stringify(current) !== JSON.stringify(bound)) {
      throw new Error('[improve] bound selection conflicts with revision history');
    }
    decisions.set(bound.id, bound);
  }
  snapshot.decisions = [...decisions.values()];
  snapshot.verdict = readVerdict({
    decisionId: verdict.decisionId,
    actorId: verdict.actorId,
    occurredAt: verdict.occurredAt,
    origin: verdict.origin,
    approvedIds: outcome.approvedIds,
    rejectedIds: outcome.rejectedIds,
  }, outcome);
  return { events, snapshot };
}

export async function completeImproveRound(
  ref: ImproveRoundRef,
  input?: ImproveConfirmationInput,
): Promise<ImproveSnapshotWriteResult> {
  const { project, moduleName } = ref;
  return withModuleWriter(project, moduleName, async () => {
    const proof = await verifyImproveRoundConfirmation(ref, input);
    const { binding, calculation, verdict } = proof.round;
    const revisionRef = calculation.outputRevisionId;
    const snapshotInfo = improveRevisionSnapshotInfo(project, moduleName, revisionRef);
    const journalInfo = { ...snapshotInfo, folder: `${moduleName}/pipeline/improve/closures` };
    const identity = JSON.stringify({ binding, calculation, verdict, releaseId: proof.releaseId,
      confirmedAt: proof.confirmedAt, confirmedBy: proof.confirmedBy, acceptedBy: proof.acceptedBy });
    const current = await loadArtifact(project, moduleName);
    const { events, snapshot: projected } = buildImproveClosureSnapshot(proof, current);
    const snapshotReserved = await isEmptyImproveReservation(snapshotInfo);
    const priorSnapshot = snapshotReserved ? null : await readSnapshotFile(snapshotInfo, moduleName, revisionRef);
    const missing = events.filter(event => !current.history.some(entry => entry.id === event.id));
    let snapshot = projected;
    if (fileExists(journalInfo) && !await isEmptyImproveReservation(journalInfo)) {
      const journal = await readJson<{ identity: string; snapshot: Record<string, unknown> }>(journalInfo);
      if (!journal || journal.identity !== identity) throw new Error('[improve] closure journal conflicts with confirmation');
      snapshot = parseSnapshot(journal.snapshot, moduleName, revisionRef);
      if (!snapshot.artifact || stableSnapshot(buildImproveClosureSnapshot(proof, snapshot.artifact).snapshot) !== stableSnapshot(snapshot)) {
        throw new Error('[improve] closure journal does not match the projected history');
      }
    } else {
      if (priorSnapshot || snapshotReserved || missing.length !== events.length) throw new Error('[improve] closure requires its original journal');
      const journal = { identity, snapshot };
      await writeJson(journalInfo, journal);
      if (JSON.stringify(await readJson(journalInfo)) !== JSON.stringify(journal)) throw new Error('[improve] closure journal write could not be verified');
    }
    if (priorSnapshot && stableSnapshot(priorSnapshot) !== stableSnapshot(snapshot)) {
      throw new Error('[improve] revision snapshot conflicts with the closure journal');
    }
    if (missing.length) await persistArtifact(project, moduleName, projected.artifact!);
    if (!priorSnapshot) {
      await writeJson(snapshotInfo, snapshot);
      const stored = await readSnapshotFile(snapshotInfo, moduleName, revisionRef);
      if (!stored || stableSnapshot(stored) !== stableSnapshot(snapshot)) throw new Error('[improve] closure snapshot write could not be verified');
    }
    return { snapshot, idempotent: !!priorSnapshot && !missing.length, path: display(snapshotInfo) };
  });
}

export function improveArtifactInfo(project: number, moduleName: string): Ns5FileInfo {
  return { project, level: 4, folder: moduleKey(moduleName), shortName: 'improve', extension: '.defs.ts' };
}

export function improveRevisionSnapshotInfo(project: number, moduleName: string, revisionRef: string): Ns5FileInfo {
  return {
    project,
    level: 4,
    folder: `${moduleKey(moduleName)}/pipeline/improve/revisions`,
    shortName: revisionKey(revisionRef),
    extension: '.json',
  };
}

export async function readImproveStore(project: number, moduleName: string): Promise<ImproveArtifact> {
  moduleKey(moduleName);
  return loadArtifact(project, moduleName);
}

export async function writeImproveContribution(
  project: number,
  moduleName: string,
  contributions: readonly ImproveContribution[],
): Promise<ImproveWriteResult> {
  return withModuleWriter(project, moduleName, async () => {
    const current = await loadArtifact(project, moduleName);
    const merged = mergeImproveContributions(current, contributions);
    assertSafeArtifact(merged.artifact);
    const path = await persistArtifact(project, moduleName, merged.artifact);
    return { artifact: merged.artifact, reasons: merged.reasons, path };
  });
}

/** The history of each suggestion is checked here, on the artifact reread under the lock. */
export async function writeImproveReviews(
  project: number,
  moduleName: string,
  reviews: readonly ImproveReview[],
): Promise<void> {
  await withModuleWriter(project, moduleName, async () => {
    const current = await loadArtifact(project, moduleName);
    const next = reviews.reduce((artifact, review) => applyImproveReview(artifact, review), current);
    if (next === current) return;
    assertSafeArtifact(next);
    await persistArtifact(project, moduleName, next);
  });
}

export async function writeImproveDecision(
  project: number,
  moduleName: string,
  entry: ImproveHistoryEntry,
): Promise<ImproveDecisionWriteResult> {
  return withModuleWriter(project, moduleName, async () => {
    const current = await loadArtifact(project, moduleName);
    const decided = applyImproveDecision(current, entry);
    if (!decided.applied) return { artifact: current, applied: false, reason: decided.reason };
    assertSafeArtifact(decided.artifact);
    const path = await persistArtifact(project, moduleName, decided.artifact);
    return { artifact: decided.artifact, applied: true, path };
  });
}

export async function writeNs5ImproveSelection(
  ref: import('/_102035_/l2/solution/improve/initialCheckpoint.js').Ns5ImproveCreationRef, actorId: string,
): Promise<{ artifact: ImproveArtifact; baseId: string; selectedIds: string[] }> {
  if (!actorId || actorId !== actorId.trim()) throw new Error('[improve] automatic selection actor is missing');
  const { project, moduleName } = ref;
  return withModuleWriter(project, moduleName, async () => {
    const { checkpointInfo, readNs5ImproveProgress } = await import('/_102035_/l2/solution/improve/initialCheckpoint.js');
    const { readNs5ImproveAnalysisCompletion } = await import('/_102035_/l2/solution/improve/analysisProgress.js');
    const progress = await readNs5ImproveProgress(ref);
    if (progress?.claim?.status !== 'reserved' || !await readNs5ImproveAnalysisCompletion(ref)) {
      throw new Error('[improve] automatic selection requires analyzed and reserved NS5');
    }
    const baseId = progress.checkpoint.evidence.baseId;
    if (await readCurrentL4ReleaseId(project, moduleName) !== baseId) throw new Error('[improve] automatic selection base changed');
    const initial = await loadArtifact(project, moduleName);
    const selectedIds = progress.claim.selectedIds;
    const requested = new Set(selectedIds);
    const eligible = new Set(improveAutomaticEligibleIds(initial));
    const current = new Set(improveSelectedIds(initial));
    if ([...current].some(id => !requested.has(id))
      || selectedIds.some(id => !eligible.has(id) || initial.suggestions.find(item => item.id === id)?.baseRevision !== baseId)) {
      throw new Error('[improve] automatic selection conflicts with current decisions');
    }

    const scope = (await checkpointInfo(ref)).shortName;
    const occurredAt = new Date().toISOString();
    let artifact = initial;
    for (const suggestionId of selectedIds) {
      const id = scope + '-selected-' + suggestionId;
      const previous = initial.history.find(entry => entry.id === id);
      if (previous) {
        if (!current.has(suggestionId) || previous.suggestionId !== suggestionId || previous.action !== 'selected'
          || previous.origin !== 'automatic' || previous.baseRevision !== baseId) {
          throw new Error('[improve] automatic selection replay conflicts with current history');
        }
        continue;
      }
      const decided = applyImproveDecision(artifact, {
        id, suggestionId, action: 'selected', occurredAt, actorId, revisionRef: baseId, baseRevision: baseId, origin: 'automatic',
      });
      if (!decided.applied) throw new Error(decided.reason ?? '[improve] automatic selection refused');
      artifact = decided.artifact;
    }
    if (artifact !== initial) {
      assertSafeArtifact(artifact);
      await persistArtifact(project, moduleName, artifact);
    }
    return { artifact, baseId, selectedIds: [...selectedIds] };
  });
}

export async function captureImproveRevisionSnapshot(
  project: number,
  moduleName: string,
  revisionRef: string,
  outcome: ImproveRevisionOutcome,
): Promise<ImproveSnapshotWriteResult> {
  const info = improveRevisionSnapshotInfo(project, moduleName, revisionRef);
  const revision = revisionRef.trim();
  return withModuleWriter(project, moduleName, async () => {
    const frozenOutcome = normalizeOutcome(outcome);
    const existing = await readSnapshotFile(info, moduleName, revision);
    if (existing) {
      if (stableOutcome(existing.outcome) === stableOutcome(frozenOutcome)) {
        return { snapshot: existing, idempotent: true, path: display(info) };
      }
      throw new Error('[improve] revision snapshot already exists with a different outcome');
    }
    const artifact = await loadArtifact(project, moduleName);
    assertSafeArtifact(artifact);
    const snapshot = snapshotFromArtifact(artifact, moduleName, revision, frozenOutcome);
    await writeJson(info, snapshot);
    const stored = await readSnapshotFile(info, moduleName, revision);
    if (!stored || stableSnapshot(stored) !== stableSnapshot(snapshot)) {
      throw new Error('[improve] revision snapshot write could not be verified');
    }
    return { snapshot: stored, idempotent: false, path: display(info) };
  });
}

export async function readImproveRevisionSnapshot(
  project: number,
  moduleName: string,
  revisionRef: string,
): Promise<ImproveRevisionSnapshot | null> {
  const info = improveRevisionSnapshotInfo(project, moduleName, revisionRef);
  if (!fileExists(info)) return null;
  return readSnapshotFile(info, moduleName, revisionRef.trim());
}

function moduleKey(moduleName: string): string {
  if (!/^[a-z][A-Za-z0-9]{0,59}$/u.test(moduleName)) throw new Error('[improve] invalid module name');
  return moduleName;
}

function revisionKey(revisionRef: string): string {
  const key = revisionRef.trim();
  if (!/^[A-Za-z0-9_-]+$/u.test(key)) throw new Error('[improve] revision key is not a safe file name');
  return key;
}

async function loadArtifact(project: number, moduleName: string): Promise<ImproveArtifact> {
  const info = improveArtifactInfo(project, moduleName);
  if (!fileExists(info)) return emptyImproveArtifact(moduleName);
  const raw = await readDefsJson<unknown>(info);
  if (raw == null) throw new Error('[improve] stored artifact is unreadable');
  return assertStoredArtifact(raw, moduleName);
}

function assertStoredArtifact(value: unknown, moduleName: string): ImproveArtifact {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('[improve] stored artifact is not an object');
  }
  const record = value as Record<string, unknown>;
  if (record.schemaVersion !== IMPROVE_SCHEMA_VERSION) {
    throw new Error('[improve] stored schemaVersion does not match the current artifact');
  }
  if (record.moduleName !== moduleName) {
    throw new Error('[improve] stored moduleName does not match the requested module');
  }
  if (![record.reports, record.suggestions, record.history].every(Array.isArray)) {
    throw new Error('[improve] stored artifact is partial');
  }
  const read = readImproveArtifact(value, moduleName);
  if (read.reasons.length > 0) throw new Error('[improve] stored artifact is partial');
  return read.artifact;
}

async function persistArtifact(project: number, moduleName: string, artifact: ImproveArtifact): Promise<string> {
  const info = improveArtifactInfo(project, moduleName);
  const source = renderImproveSource(info, canonicalArtifact(artifact, moduleName));
  await writeSourceText(info, source);
  if (await readSourceText(info) !== source) throw new Error('[improve] artifact write could not be verified');
  return display(info);
}

function canonicalArtifact(artifact: ImproveArtifact, moduleName: string): ImproveArtifact {
  return {
    schemaVersion: IMPROVE_SCHEMA_VERSION,
    moduleName,
    reports: artifact.reports.map(report => canonicalReport(report)),
    suggestions: artifact.suggestions.map(suggestion => canonicalSuggestion(suggestion)),
    history: artifact.history.map(entry => canonicalHistory(entry)),
  };
}

function canonicalReport(report: ImproveReport): ImproveReport {
  const next: ImproveReport = {
    id: report.id,
    moduleName: report.moduleName,
    requirement: report.requirement,
    target: report.target,
    cause: report.cause,
    source: report.source.map(source => {
      const item: ImproveReport['source'][number] = {
        producer: source.producer,
        layer: source.layer,
        code: source.code,
        authorId: source.authorId,
        evidenceRefs: [...source.evidenceRefs],
      };
      if (source.intentRef) item.intentRef = source.intentRef;
      if (source.impact) item.impact = source.impact;
      if (source.proposedChange) item.proposedChange = source.proposedChange;
      return item;
    }),
    title: report.title,
    motivation: report.motivation,
    firstSeenAt: report.firstSeenAt,
    lastSeenAt: report.lastSeenAt,
    baseRevision: report.baseRevision,
    evidenceRefs: [...report.evidenceRefs],
    verificationStatus: report.verificationStatus,
    classification: report.classification,
  };
  if (report.owner) next.owner = report.owner;
  return next;
}

function canonicalSuggestion(suggestion: ImproveSuggestion): ImproveSuggestion {
  const next: ImproveSuggestion = {
    id: suggestion.id,
    reportIds: [...suggestion.reportIds],
    priority: suggestion.priority,
    title: suggestion.title,
    motivation: suggestion.motivation,
    proposedChange: suggestion.proposedChange,
    status: suggestion.status,
    baseRevision: suggestion.baseRevision,
  };
  if (suggestion.basis) next.basis = suggestion.basis;
  if (suggestion.origins) next.origins = suggestion.origins.map(origin => ({ layer: origin.layer, where: origin.where }));
  return next;
}

function canonicalHistory(entry: ImproveHistoryEntry): ImproveHistoryEntry {
  const next: ImproveHistoryEntry = {
    id: entry.id,
    suggestionId: entry.suggestionId,
    action: entry.action,
    occurredAt: entry.occurredAt,
    actorId: entry.actorId,
    revisionRef: entry.revisionRef,
    origin: entry.origin,
  };
  if (entry.baseRevision !== undefined) next.baseRevision = entry.baseRevision;
  if (entry.candidateRef !== undefined) next.candidateRef = entry.candidateRef;
  if (entry.releaseRef !== undefined) next.releaseRef = entry.releaseRef;
  if (entry.implementationReceipt !== undefined) next.implementationReceipt = entry.implementationReceipt;
  return next;
}

function assertSafeArtifact(artifact: ImproveArtifact): void {
  artifact.reports.forEach(report => {
    report.evidenceRefs.forEach(ref => assertSafeRef(ref));
    report.source.forEach(source => {
      source.evidenceRefs.forEach(ref => assertSafeRef(ref));
      assertSafeRef(source.intentRef);
    });
  });
  artifact.history.forEach(entry => {
    assertSafeRef(entry.baseRevision);
    assertSafeRef(entry.candidateRef);
    assertSafeRef(entry.releaseRef);
    assertSafeRef(entry.implementationReceipt);
  });
}

function assertSafeRef(value: string | undefined): void {
  if (value && SECRET_REF.test(value)) throw new Error('[improve] reference contains a URL or credential');
}

function renderImproveSource(fileInfo: Ns5FileInfo, value: ImproveArtifact): string {
  const header = `/// <mls fileReference="_${fileInfo.project}_/l${fileInfo.level}/${fileInfo.folder}/${fileInfo.shortName}${fileInfo.extension}" enhancement="_blank"/>`;
  return `${header}\n\n`
    + `import type { ImproveArtifact } from '${IMPROVE_TYPES}';\n`
    + `import type { Ns5Readonly } from '${SOLUTION_TYPES}';\n\n`
    + `export const improve = ${JSON.stringify(value, null, 2)} as const satisfies Ns5Readonly<ImproveArtifact>;\n\n`
    + `export type ImproveType = typeof improve;\n\n`
    + `export default improve;\n`;
}

function revisionDecision(entry: ImproveHistoryEntry): ImproveRevisionDecisionRecord {
  const record: ImproveRevisionDecisionRecord = {
    id: entry.id,
    suggestionId: entry.suggestionId,
    origin: entry.origin,
    result: entry.action,
  };
  if (entry.baseRevision) record.baseRevision = entry.baseRevision;
  if (entry.candidateRef) record.candidateRef = entry.candidateRef;
  const implementationRef = entry.implementationReceipt || entry.releaseRef;
  if (implementationRef) record.implementationRef = implementationRef;
  if (entry.actorId) record.actorId = entry.actorId;
  if (entry.occurredAt) record.occurredAt = entry.occurredAt;
  if (entry.revisionRef) record.revisionRef = entry.revisionRef;
  return record;
}

function snapshotFromArtifact(
  artifact: ImproveArtifact,
  moduleName: string,
  revisionRef: string,
  outcome: ImproveRevisionOutcome,
): ImproveRevisionSnapshot {
  const decisions = artifact.history.filter(entry => entry.revisionRef === revisionRef).map(entry => revisionDecision(entry));
  return {
    schemaVersion: IMPROVE_SCHEMA_VERSION,
    moduleName,
    revisionRef,
    outcome,
    decisions,
    artifact: canonicalArtifact(artifact, moduleName),
  };
}

function normalizeOutcome(outcome: ImproveRevisionOutcome): ImproveRevisionOutcome {
  if ((outcome.origin !== 'automatic' && outcome.origin !== 'human')
      || !REVISION_RESULTS.includes(outcome.result)
      || typeof outcome.baseRevision !== 'string' || !outcome.baseRevision.trim()
      || !isIdList(outcome.approvedIds) || !isIdList(outcome.rejectedIds)
      || outcome.approvedIds.some(id => outcome.rejectedIds.includes(id))) {
    throw new Error('[improve] invalid revision outcome');
  }
  if (outcome.result === 'implemented' && !outcome.implementationRef?.trim()) {
    throw new Error('[improve] implemented revision requires an implementation reference');
  }
  for (const value of [outcome.baseRevision, outcome.candidateRef, outcome.implementationRef]) {
    if (value !== undefined && typeof value !== 'string') throw new Error('[improve] invalid revision reference');
    assertSafeRef(value);
  }
  return {
    origin: outcome.origin,
    result: outcome.result,
    approvedIds: [...new Set(outcome.approvedIds)].sort(),
    rejectedIds: [...new Set(outcome.rejectedIds)].sort(),
    baseRevision: outcome.baseRevision,
    ...(outcome.candidateRef !== undefined ? { candidateRef: outcome.candidateRef } : {}),
    ...(outcome.implementationRef !== undefined ? { implementationRef: outcome.implementationRef } : {}),
  };
}

function isIdList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(id => typeof id === 'string' && id.trim() !== '');
}

function sameIdSet(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false;
  const sorted = [...right].sort();
  return [...left].sort().every((id, index) => id === sorted[index]);
}

function readVerdict(
  value: unknown,
  outcome: ImproveRevisionOutcome,
): NonNullable<ImproveRevisionSnapshot['verdict']> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('[improve] revision snapshot verdict is partial');
  }
  const raw = value as Record<string, unknown>;
  if (typeof raw.decisionId !== 'string' || !raw.decisionId.trim()
      || typeof raw.actorId !== 'string' || !raw.actorId.trim()
      || typeof raw.occurredAt !== 'string' || !Number.isFinite(Date.parse(raw.occurredAt))
      || (raw.origin !== 'human' && raw.origin !== 'automatic')
      || raw.origin !== outcome.origin
      || !isIdList(raw.approvedIds) || !isIdList(raw.rejectedIds)
      || !sameIdSet(raw.approvedIds, outcome.approvedIds)
      || !sameIdSet(raw.rejectedIds, outcome.rejectedIds)) {
    throw new Error('[improve] revision snapshot verdict is partial');
  }
  return {
    decisionId: raw.decisionId,
    actorId: raw.actorId,
    occurredAt: raw.occurredAt,
    origin: raw.origin,
    approvedIds: [...raw.approvedIds],
    rejectedIds: [...raw.rejectedIds],
  };
}

async function isEmptyImproveReservation(info: Ns5FileInfo): Promise<boolean> {
  const file = mls.stor.files[mls.stor.getKeyToFile(info)] as {
    status?: string;
    versionRef?: unknown;
    getValueInfo?: () => Promise<{ content?: unknown } | undefined>;
  } | undefined;
  if (!file || file.status !== 'new' || file.versionRef !== '0' || typeof file.getValueInfo !== 'function') return false;
  try {
    const value = await file.getValueInfo();
    return !!value && value.content === '';
  } catch {
    return false;
  }
}

async function readSnapshotFile(
  info: Ns5FileInfo,
  moduleName: string,
  revisionRef: string,
): Promise<ImproveRevisionSnapshot | null> {
  if (!fileExists(info)) return null;
  const raw = await readJson<Record<string, unknown>>(info);
  return parseSnapshot(raw, moduleName, revisionRef);
}

function parseSnapshot(raw: Record<string, unknown> | null, moduleName: string, revisionRef: string): ImproveRevisionSnapshot {
  if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('[improve] revision snapshot is unreadable');
  if (raw.schemaVersion !== IMPROVE_SCHEMA_VERSION || raw.moduleName !== moduleName || raw.revisionRef !== revisionRef
      || !Array.isArray(raw.decisions) || !raw.outcome || typeof raw.outcome !== 'object') {
    throw new Error('[improve] revision snapshot is partial or belongs to another revision');
  }
  const snapshot: ImproveRevisionSnapshot = {
    schemaVersion: IMPROVE_SCHEMA_VERSION,
    moduleName,
    revisionRef,
    outcome: normalizeOutcome(raw.outcome as ImproveRevisionOutcome),
    decisions: raw.decisions as ImproveRevisionDecisionRecord[],
  };
  if (Object.prototype.hasOwnProperty.call(raw, 'artifact')) {
    const artifact = assertStoredArtifact(raw.artifact, moduleName);
    assertSafeArtifact(artifact);
    snapshot.artifact = canonicalArtifact(artifact, moduleName);
  }
  if (Object.prototype.hasOwnProperty.call(raw, 'verdict')) {
    snapshot.verdict = readVerdict(raw.verdict, snapshot.outcome);
  }
  return snapshot;
}

function stableOutcome(outcome: ImproveRevisionOutcome): string {
  return JSON.stringify(outcome);
}

function stableSnapshot(snapshot: ImproveRevisionSnapshot): string {
  return JSON.stringify(snapshot);
}

function display(info: Ns5FileInfo): string {
  return `l${info.level}/${info.folder}/${info.shortName}${info.extension}`;
}
