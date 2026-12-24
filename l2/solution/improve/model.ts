/// <mls fileReference="_102035_/l2/solution/improve/model.ts" enhancement="_blank"/>

import {
  IMPROVE_CLASSIFICATIONS,
  IMPROVE_DECISION_ORIGINS,
  IMPROVE_HISTORY_ACTIONS,
  IMPROVE_BASES,
  IMPROVE_PRIORITIES,
  IMPROVE_SCHEMA_VERSION,
  IMPROVE_SUGGESTION_STATUSES,
  IMPROVE_VERIFICATION_STATUSES,
  type ImproveArtifact,
  type ImproveClassification,
  type ImproveContribution,
  type ImproveDecisionOrigin,
  type ImproveHistoryAction,
  type ImproveHistoryEntry,
  type ImproveMergeResult,
  type ImproveOccurrenceKey,
  type ImproveOrigin,
  type ImprovePriority,
  type ImproveReport,
  type ImproveSource,
  type ImproveSuggestion,
  type ImproveSuggestionStatus,
  type ImproveVerificationStatus,
} from '/_102035_/l2/solution/improve/types.js';

export interface ImproveRead {
  artifact: ImproveArtifact;
  reasons: string[];
}

export interface ImproveDecisionResult {
  artifact: ImproveArtifact;
  applied: boolean;
  reason?: string;
}

/** Companion of an existing revision snapshot. Not a new business entity and not written over the current artifact. */
export interface ImproveRevisionDecisions {
  revisionRef: string;
  decisions: ImproveHistoryEntry[];
}

export interface ImproveCandidateCheck {
  ok: boolean;
  reason?: string;
}

const STATUS_ACTIONS = new Set<ImproveHistoryAction>(['dismissed', 'reopened', 'implemented']);

function enc(value: string): string {
  return encodeURIComponent(value.trim());
}

function blank(value: string | undefined): boolean {
  return value === undefined || value.trim() === '';
}

export function improveOccurrenceId(key: ImproveOccurrenceKey): string {
  return ['occ', enc(key.moduleName), enc(key.requirement), enc(key.target), enc(key.cause)].join(':');
}

export function improveSuggestionIdForReport(reportId: string): string {
  return `sug:${reportId}`;
}

export function improveIdeaSuggestionId(moduleName: string, ideaKey: string): string {
  return ['sug', 'idea', enc(moduleName), enc(ideaKey)].join(':');
}

export function emptyImproveArtifact(moduleName: string): ImproveArtifact {
  return { schemaVersion: IMPROVE_SCHEMA_VERSION, moduleName, reports: [], suggestions: [], history: [] };
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return undefined;
  return value as Record<string, unknown>;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return optionalOneOf(value, allowed) ?? fallback;
}

function optionalOneOf<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? value as T : undefined;
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.trim() !== '');
}

function readSource(value: unknown, reasons: string[], where: string): ImproveSource | undefined {
  const record = asRecord(value);
  if (!record) {
    reasons.push(`${where}: source is not an object`);
    return undefined;
  }
  const producer = typeof record.producer === 'string' ? record.producer.trim() : '';
  const layer = typeof record.layer === 'string' ? record.layer.trim() : '';
  const code = typeof record.code === 'string' ? record.code.trim() : '';
  const authorId = typeof record.authorId === 'string' ? record.authorId.trim() : '';
  if (!producer || !layer || !code || !authorId) {
    reasons.push(`${where}: source is missing producer, layer, code or authorId`);
    return undefined;
  }
  const source: ImproveSource = { producer, layer, code, authorId, evidenceRefs: stringList(record.evidenceRefs) };
  if (typeof record.intentRef === 'string' && record.intentRef.trim()) source.intentRef = record.intentRef;
  if (typeof record.impact === 'string' && record.impact.trim()) source.impact = record.impact;
  if (typeof record.proposedChange === 'string' && record.proposedChange.trim()) source.proposedChange = record.proposedChange;
  return source;
}

function readReport(value: unknown, reasons: string[], index: number): ImproveReport | undefined {
  const where = `reports[${index}]`;
  const record = asRecord(value);
  if (!record || typeof record.id !== 'string' || record.id.trim() === '') {
    reasons.push(`${where}: missing id`);
    return undefined;
  }
  const source: ImproveSource[] = [];
  if (Array.isArray(record.source)) {
    record.source.forEach((item, sourceIndex) => {
      const read = readSource(item, reasons, `${where}.source[${sourceIndex}]`);
      if (read) source.push(read);
    });
  }
  const classification = oneOf(record.classification, IMPROVE_CLASSIFICATIONS, 'unclassified');
  if (record.classification !== undefined && classification === 'unclassified' && record.classification !== 'unclassified') {
    reasons.push(`${where}: classification is not one of ${IMPROVE_CLASSIFICATIONS.join(', ')}`);
  }
  const report: ImproveReport = {
    id: record.id,
    moduleName: typeof record.moduleName === 'string' ? record.moduleName : '',
    requirement: typeof record.requirement === 'string' ? record.requirement : '',
    target: typeof record.target === 'string' ? record.target : '',
    cause: typeof record.cause === 'string' ? record.cause : '',
    source,
    title: typeof record.title === 'string' ? record.title : '',
    motivation: typeof record.motivation === 'string' ? record.motivation : '',
    firstSeenAt: typeof record.firstSeenAt === 'string' ? record.firstSeenAt : '',
    lastSeenAt: typeof record.lastSeenAt === 'string' ? record.lastSeenAt : '',
    baseRevision: typeof record.baseRevision === 'string' ? record.baseRevision : '',
    evidenceRefs: stringList(record.evidenceRefs),
    verificationStatus: oneOf(record.verificationStatus, IMPROVE_VERIFICATION_STATUSES, 'notMeasured'),
    classification,
  };
  if (typeof record.owner === 'string' && record.owner.trim()) report.owner = record.owner.trim();
  if (report.classification === 'generatorDefect' && !report.owner) {
    report.classification = 'unclassified';
    report.verificationStatus = 'notMeasured';
    reasons.push(`${where}: generatorDefect without an explicit owner was read as unclassified`);
  }
  return report;
}

function readSuggestion(value: unknown, reasons: string[], index: number): ImproveSuggestion | undefined {
  const record = asRecord(value);
  if (!record || typeof record.id !== 'string' || record.id.trim() === '') {
    reasons.push(`suggestions[${index}]: missing id`);
    return undefined;
  }
  const suggestion: ImproveSuggestion = {
    id: record.id,
    reportIds: stringList(record.reportIds),
    priority: oneOf(record.priority, IMPROVE_PRIORITIES, 'could'),
    title: typeof record.title === 'string' ? record.title : '',
    motivation: typeof record.motivation === 'string' ? record.motivation : '',
    proposedChange: typeof record.proposedChange === 'string' ? record.proposedChange : '',
    status: oneOf(record.status, IMPROVE_SUGGESTION_STATUSES, 'proposed'),
    baseRevision: typeof record.baseRevision === 'string' ? record.baseRevision : '',
  };
  const basis = optionalOneOf(record.basis, IMPROVE_BASES);
  if (basis) suggestion.basis = basis;
  const origins = readOrigins(record.origins);
  if (origins) suggestion.origins = origins;
  return suggestion;
}

/** A malformed item is left out; no good item gives no field. */
function readOrigins(value: unknown): ImproveOrigin[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const origins: ImproveOrigin[] = [];
  for (const item of value) {
    const record = asRecord(item);
    if (record && (record.layer === 1 || record.layer === 2) && typeof record.where === 'string') {
      origins.push({ layer: record.layer, where: record.where });
    }
  }
  return origins.length ? origins : undefined;
}

function readHistory(value: unknown, reasons: string[], index: number): ImproveHistoryEntry | undefined {
  const record = asRecord(value);
  if (!record || typeof record.id !== 'string' || record.id.trim() === '') {
    reasons.push(`history[${index}]: missing id`);
    return undefined;
  }
  if (typeof record.suggestionId !== 'string' || typeof record.occurredAt !== 'string' || typeof record.actorId !== 'string' || typeof record.revisionRef !== 'string') {
    reasons.push(`history[${index}]: missing suggestionId, occurredAt, actorId or revisionRef`);
    return undefined;
  }
  const action = oneOf(record.action, IMPROVE_HISTORY_ACTIONS, 'selected');
  if (!IMPROVE_HISTORY_ACTIONS.includes(record.action as ImproveHistoryAction)) {
    reasons.push(`history[${index}]: action is not a known decision`);
    return undefined;
  }
  const entry: ImproveHistoryEntry = {
    id: record.id,
    suggestionId: record.suggestionId,
    action,
    occurredAt: record.occurredAt,
    actorId: record.actorId,
    revisionRef: record.revisionRef,
    origin: oneOf(record.origin, IMPROVE_DECISION_ORIGINS, 'human'),
  };
  if (typeof record.baseRevision === 'string') entry.baseRevision = record.baseRevision;
  if (typeof record.candidateRef === 'string') entry.candidateRef = record.candidateRef;
  if (typeof record.releaseRef === 'string') entry.releaseRef = record.releaseRef;
  if (typeof record.implementationReceipt === 'string' && record.implementationReceipt.trim()) entry.implementationReceipt = record.implementationReceipt;
  if (entry.action === 'implemented' && !entry.implementationReceipt) {
    reasons.push(`history[${index}]: implemented without a receipt was not kept`);
    return undefined;
  }
  return entry;
}

/** Missing artifact or missing lists are empty. Does not invent reports. */
export function readImproveArtifact(value: unknown, fallbackModuleName = ''): ImproveRead {
  if (value == null) return { artifact: emptyImproveArtifact(fallbackModuleName), reasons: [] };
  const record = asRecord(value);
  if (!record) {
    return {
      artifact: emptyImproveArtifact(fallbackModuleName),
      reasons: ['improve artifact is not an object; read as empty'],
    };
  }
  const reasons: string[] = [];
  const moduleName = typeof record.moduleName === 'string' && record.moduleName.trim() ? record.moduleName : fallbackModuleName;
  const reports = readList(record.reports, 'reports', reasons, readReport);
  const suggestions = readList(record.suggestions, 'suggestions', reasons, readSuggestion);
  const history = readList(record.history, 'history', reasons, readHistory);
  return { artifact: project({ schemaVersion: IMPROVE_SCHEMA_VERSION, moduleName, reports, suggestions, history }), reasons };
}

function readList<T>(value: unknown, name: string, reasons: string[], readItem: (item: unknown, reasons: string[], index: number) => T | undefined): T[] {
  if (value == null) return [];
  if (!Array.isArray(value)) {
    reasons.push(`${name} is not a list; read as empty`);
    return [];
  }
  const items: T[] = [];
  value.forEach((item, index) => {
    const read = readItem(item, reasons, index);
    if (read) items.push(read);
  });
  return items;
}

function sourceKey(source: ImproveSource): string {
  return [source.producer, source.layer, source.code].join('\u0000');
}

function unionRefs(left: readonly string[], right: readonly string[]): string[] {
  return [...new Set([...left, ...right])];
}

function measurementOf(contribution: ImproveContribution, reasons: string[], where: string): Pick<ImproveReport, 'classification' | 'verificationStatus' | 'owner'> {
  if (contribution.classification !== undefined && !IMPROVE_CLASSIFICATIONS.includes(contribution.classification)) {
    reasons.push(`${where}: classification was not recognized`);
  }
  const classification = oneOf(contribution.classification, IMPROVE_CLASSIFICATIONS, 'unclassified');
  let verificationStatus = oneOf(contribution.verificationStatus, IMPROVE_VERIFICATION_STATUSES, 'notMeasured');
  const owner = contribution.owner?.trim() || undefined;
  if (classification === 'generatorDefect' && !owner) {
    reasons.push(`${where}: generatorDefect without an explicit owner stays unclassified`);
    const status = verificationStatus === 'verified' ? 'notMeasured' : verificationStatus;
    return { classification: 'unclassified', verificationStatus: status };
  }
  if (classification === 'unclassified' && verificationStatus === 'verified') {
    reasons.push(`${where}: unclassified cannot be verified; kept as notMeasured`);
    verificationStatus = 'notMeasured';
  }
  return owner ? { classification, verificationStatus, owner } : { classification, verificationStatus };
}

/** Verified outranks an observed block; a block outranks the absence of a measurement. Contradiction still wins. */
function strongerStatus(left: ImproveVerificationStatus, right: ImproveVerificationStatus): ImproveVerificationStatus {
  const rank: Record<ImproveVerificationStatus, number> = { contradicted: 3, verified: 2, blocked: 1, notMeasured: 0 };
  return rank[left] >= rank[right] ? left : right;
}

function isVerifiedModuleChange(measurement: Pick<ImproveReport, 'classification' | 'verificationStatus'>): boolean {
  return measurement.classification === 'moduleGap' && measurement.verificationStatus === 'verified';
}

function combineMeasurement(
  current: Pick<ImproveReport, 'classification' | 'verificationStatus' | 'owner'>,
  incoming: Pick<ImproveReport, 'classification' | 'verificationStatus' | 'owner'>,
): Pick<ImproveReport, 'classification' | 'verificationStatus' | 'owner'> {
  if (current.classification === incoming.classification) {
    if (current.owner && incoming.owner && current.owner !== incoming.owner) {
      return { classification: 'unclassified', verificationStatus: 'contradicted' };
    }
    const verificationStatus = strongerStatus(current.verificationStatus, incoming.verificationStatus);
    const owner = incoming.owner ?? current.owner;
    return owner ? { classification: current.classification, verificationStatus, owner } : { classification: current.classification, verificationStatus };
  }
  const currentProven = current.verificationStatus === 'verified' && current.classification !== 'unclassified';
  const incomingProven = incoming.verificationStatus === 'verified' && incoming.classification !== 'unclassified';
  if (currentProven && incomingProven) return { classification: 'unclassified', verificationStatus: 'contradicted' };
  if (incomingProven) return incoming;
  if (currentProven) return current;
  return { classification: 'unclassified', verificationStatus: strongerStatus(current.verificationStatus, incoming.verificationStatus) };
}

function upsertSource(report: ImproveReport, source: ImproveSource | undefined): void {
  if (!source) return;
  const key = sourceKey(source);
  const index = report.source.findIndex(item => sourceKey(item) === key);
  if (index < 0) {
    report.source.push(source);
    return;
  }
  const previous = report.source[index];
  report.source[index] = {
    ...previous,
    ...source,
    evidenceRefs: unionRefs(previous.evidenceRefs, source.evidenceRefs),
  };
}

function occurrenceOf(contribution: ImproveContribution): ImproveOccurrenceKey | undefined {
  if (blank(contribution.requirement) || blank(contribution.target) || blank(contribution.cause) || blank(contribution.moduleName)) return undefined;
  return {
    moduleName: contribution.moduleName.trim(),
    requirement: contribution.requirement!.trim(),
    target: contribution.target!.trim(),
    cause: contribution.cause!.trim(),
  };
}

function applyContribution(
  artifact: ImproveArtifact,
  contribution: ImproveContribution,
  reasons: string[],
  index: number,
  ideaSeenAt: Map<string, string>,
): void {
  const where = `contributions[${index}]`;
  if (blank(contribution.moduleName) || blank(contribution.seenAt)) {
    reasons.push(`${where}: moduleName and seenAt are required`);
    return;
  }
  const moduleName = contribution.moduleName.trim();
  if (!artifact.moduleName.trim()) artifact.moduleName = moduleName;
  else if (moduleName !== artifact.moduleName.trim()) {
    reasons.push(`${where}: module ${moduleName} does not match ${artifact.moduleName}; the current artifact was kept`);
    return;
  }
  const key = occurrenceOf(contribution);
  if (!key && blank(contribution.ideaKey)) {
    reasons.push(`${where}: needs a requirement, target and cause, or an ideaKey`);
    return;
  }
  if (key) {
    upsertReport(artifact, contribution, key, reasons, where);
    return;
  }
  upsertIdea(artifact, contribution, ideaSeenAt);
}

function upsertReport(artifact: ImproveArtifact, contribution: ImproveContribution, key: ImproveOccurrenceKey, reasons: string[], where: string): void {
  const id = improveOccurrenceId(key);
  let report = artifact.reports.find(item => item.id === id);
  const measured = measurementOf(contribution, reasons, where);
  const created = !report;
  if (!report) {
    report = {
      id,
      moduleName: key.moduleName,
      requirement: key.requirement,
      target: key.target,
      cause: key.cause,
      source: [],
      title: contribution.title,
      motivation: contribution.motivation,
      firstSeenAt: contribution.seenAt,
      lastSeenAt: contribution.seenAt,
      baseRevision: contribution.baseRevision,
      evidenceRefs: [],
      verificationStatus: measured.verificationStatus,
      classification: measured.classification,
    };
    if (measured.owner) report.owner = measured.owner;
    artifact.reports.push(report);
  }
  upsertSource(report, contribution.source);
  if (contribution.source) report.evidenceRefs = unionRefs(report.evidenceRefs, contribution.source.evidenceRefs);
  const newer = created || contribution.seenAt >= report.lastSeenAt;
  if (!created && contribution.seenAt < report.firstSeenAt) report.firstSeenAt = contribution.seenAt;
  if (newer && !created) {
    report.title = contribution.title;
    report.motivation = contribution.motivation;
    report.lastSeenAt = contribution.seenAt;
    report.baseRevision = contribution.baseRevision;
    const combined = combineMeasurement(report, measured);
    report.classification = combined.classification;
    report.verificationStatus = combined.verificationStatus;
    if (combined.owner) report.owner = combined.owner;
    else delete report.owner;
  }
  const suggestionId = improveSuggestionIdForReport(id);
  const proposal = contribution.proposedChange ?? contribution.source?.proposedChange ?? '';
  const priority = oneOf(contribution.priority, IMPROVE_PRIORITIES, 'could');
  const currentMeasurement = { classification: report.classification, verificationStatus: report.verificationStatus };
  if (!isVerifiedModuleChange(currentMeasurement)) return;
  upsertSuggestion(artifact, {
    id: suggestionId,
    reportIds: [id],
    priority,
    title: contribution.title,
    motivation: contribution.motivation,
    proposedChange: proposal,
    status: 'proposed',
    baseRevision: contribution.baseRevision,
  }, newer);
}

function upsertIdea(artifact: ImproveArtifact, contribution: ImproveContribution, ideaSeenAt: Map<string, string>): void {
  const id = improveIdeaSuggestionId(contribution.moduleName.trim(), contribution.ideaKey!.trim());
  const previous = ideaSeenAt.get(id);
  const replace = previous === undefined || contribution.seenAt >= previous;
  if (replace) ideaSeenAt.set(id, contribution.seenAt);
  const suggestion: ImproveSuggestion = {
    id,
    reportIds: [],
    priority: oneOf(contribution.priority, IMPROVE_PRIORITIES, 'could'),
    title: contribution.title,
    motivation: contribution.motivation,
    proposedChange: contribution.proposedChange ?? '',
    status: 'proposed',
    baseRevision: contribution.baseRevision,
  };
  const basis = optionalOneOf(contribution.basis, IMPROVE_BASES);
  if (basis) suggestion.basis = basis;
  const origins = readOrigins(contribution.origins);
  if (origins) suggestion.origins = origins;
  upsertSuggestion(artifact, suggestion, replace);
}

function upsertSuggestion(artifact: ImproveArtifact, incoming: ImproveSuggestion, replaceProse: boolean): void {
  const index = artifact.suggestions.findIndex(item => item.id === incoming.id);
  if (index < 0) {
    artifact.suggestions.push(incoming);
    return;
  }
  const current = artifact.suggestions[index];
  if (!replaceProse) return;
  const next: ImproveSuggestion = {
    ...incoming,
    reportIds: unionRefs(current.reportIds, incoming.reportIds),
    status: current.status,
  };
  const basis = incoming.basis ?? current.basis;
  if (basis) next.basis = basis;
  else delete next.basis;
  const origins = incoming.origins ?? current.origins;
  if (origins) next.origins = origins;
  artifact.suggestions[index] = next;
}

function byTime(left: ImproveHistoryEntry, right: ImproveHistoryEntry): number {
  if (left.occurredAt === right.occurredAt) return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
  return left.occurredAt < right.occurredAt ? -1 : 1;
}

function project(artifact: ImproveArtifact): ImproveArtifact {
  const history = [...artifact.history].sort(byTime);
  const suggestions = artifact.suggestions.map(suggestion => ({ ...suggestion, status: statusFromHistory(history, suggestion.id) }));
  return { ...artifact, schemaVersion: IMPROVE_SCHEMA_VERSION, history, suggestions };
}

export function statusFromHistory(history: readonly ImproveHistoryEntry[], suggestionId: string): ImproveSuggestionStatus {
  let status: ImproveSuggestionStatus = 'proposed';
  for (const entry of [...history].sort(byTime)) {
    if (entry.suggestionId !== suggestionId || !STATUS_ACTIONS.has(entry.action)) continue;
    if (entry.action === 'dismissed') status = 'dismissed';
    else if (entry.action === 'reopened') status = 'reopened';
    else if (entry.action === 'implemented' && entry.implementationReceipt) status = 'implemented';
  }
  return status;
}

function appendHistory(artifact: ImproveArtifact, entries: readonly ImproveHistoryEntry[], reasons: string[]): void {
  for (const entry of entries) {
    const known = artifact.history.find(item => item.id === entry.id);
    if (known) {
      if (JSON.stringify(known) !== JSON.stringify(entry)) reasons.push(`history ${entry.id} already recorded; the earlier entry was kept`);
      continue;
    }
    if (entry.action === 'implemented' && !entry.implementationReceipt) {
      reasons.push(`history ${entry.id}: implemented without a receipt was not kept`);
      continue;
    }
    artifact.history.push(entry);
  }
}

/**
 * Upsert by occurrence identity. A new title or revision updates the same report.
 * Dismissal is reapplied from history after the prose update, so a new analysis cannot resurrect it.
 */
export function mergeImproveContributions(
  current: ImproveArtifact | undefined,
  contributions: readonly ImproveContribution[],
  history: readonly ImproveHistoryEntry[] = [],
): ImproveMergeResult {
  const reasons: string[] = [];
  const artifact = current
    ? { ...current, reports: current.reports.map(item => ({ ...item, source: [...item.source] })), suggestions: [...current.suggestions], history: [...current.history] }
    : emptyImproveArtifact('');
  const ideaSeenAt = new Map<string, string>();
  contributions.forEach((contribution, index) => applyContribution(artifact, contribution, reasons, index, ideaSeenAt));
  appendHistory(artifact, history, reasons);
  return { artifact: project(artifact), reasons };
}

/**
 * Store merge. History ids already present win, so an older to-be cannot overwrite a later decision.
 */
export function mergeImproveArtifacts(current: ImproveArtifact, incoming: ImproveArtifact): ImproveMergeResult {
  const reasons: string[] = [];
  if (current.moduleName.trim() && incoming.moduleName.trim() && current.moduleName.trim() !== incoming.moduleName.trim()) {
    reasons.push(`artifact module ${incoming.moduleName} does not match ${current.moduleName}; reports, suggestions and history of the other module were kept out`);
    return {
      artifact: project({
        ...current,
        reports: current.reports.map(item => ({ ...item, source: item.source.map(source => ({ ...source })), evidenceRefs: [...item.evidenceRefs] })),
        suggestions: current.suggestions.map(item => ({ ...item, reportIds: [...item.reportIds] })),
        history: [...current.history],
      }),
      reasons,
    };
  }
  const seenAt = new Map(current.reports.map(report => [report.id, report.lastSeenAt]));
  const incomingSeenAt = new Map(incoming.reports.map(report => [report.id, report.lastSeenAt]));
  const artifact: ImproveArtifact = {
    schemaVersion: IMPROVE_SCHEMA_VERSION,
    moduleName: current.moduleName || incoming.moduleName,
    reports: current.reports.map(item => ({ ...item, source: item.source.map(source => ({ ...source })), evidenceRefs: [...item.evidenceRefs] })),
    suggestions: current.suggestions.map(item => ({ ...item, reportIds: [...item.reportIds] })),
    history: [...current.history],
  };
  for (const report of incoming.reports) {
    const index = artifact.reports.findIndex(item => item.id === report.id);
    if (index < 0) {
      artifact.reports.push({ ...report, source: report.source.map(source => ({ ...source })), evidenceRefs: [...report.evidenceRefs] });
      continue;
    }
    const kept = artifact.reports[index];
    const incomingNewer = report.lastSeenAt >= kept.lastSeenAt;
    const prose = incomingNewer ? report : kept;
    const measurement = incomingNewer ? combineMeasurement(kept, report) : kept;
    const source = [...kept.source];
    for (const item of report.source) {
      const key = sourceKey(item);
      const found = source.findIndex(existing => sourceKey(existing) === key);
      if (found < 0) source.push({ ...item });
      else source[found] = { ...source[found], evidenceRefs: unionRefs(source[found].evidenceRefs, item.evidenceRefs) };
    }
    artifact.reports[index] = {
      ...prose,
      source,
      evidenceRefs: unionRefs(kept.evidenceRefs, report.evidenceRefs),
      firstSeenAt: kept.firstSeenAt && report.firstSeenAt && report.firstSeenAt < kept.firstSeenAt ? report.firstSeenAt : kept.firstSeenAt || report.firstSeenAt,
      classification: measurement.classification,
      verificationStatus: measurement.verificationStatus,
      owner: measurement.owner,
    };
  }
  for (const suggestion of incoming.suggestions) {
    const index = artifact.suggestions.findIndex(item => item.id === suggestion.id);
    if (index < 0) artifact.suggestions.push({ ...suggestion, reportIds: [...suggestion.reportIds] });
    else {
      const kept = artifact.suggestions[index];
      const incomingSeen = suggestion.reportIds.map(id => incomingSeenAt.get(id) ?? '').sort().at(-1) ?? '';
      const keptSeen = kept.reportIds.map(id => seenAt.get(id) ?? '').sort().at(-1) ?? '';
      const replace = incomingSeen !== '' && incomingSeen >= keptSeen;
      if (replace) {
        artifact.suggestions[index] = { ...suggestion, reportIds: unionRefs(kept.reportIds, suggestion.reportIds), status: kept.status };
      }
    }
  }
  appendHistory(artifact, incoming.history, reasons);
  return { artifact: project(artifact), reasons };
}

/** Append one decision. Refuses implemented without a receipt, and refuses to use a dismissed suggestion until reopen. */
export function applyImproveDecision(artifact: ImproveArtifact, entry: ImproveHistoryEntry): ImproveDecisionResult {
  if (artifact.history.some(item => item.id === entry.id)) {
    return { artifact, applied: false, reason: `history ${entry.id} is already recorded` };
  }
  if (!artifact.suggestions.some(item => item.id === entry.suggestionId)) {
    return { artifact, applied: false, reason: `suggestion ${entry.suggestionId} is not in the artifact` };
  }
  if (entry.action === 'implemented' && !entry.implementationReceipt?.trim()) {
    return { artifact, applied: false, reason: 'implemented requires an implementation receipt' };
  }
  const blocked = entry.action === 'selected' || entry.action === 'calculated' || entry.action === 'implemented';
  if (blocked && statusFromHistory(artifact.history, entry.suggestionId) === 'dismissed') {
    return { artifact, applied: false, reason: 'the suggestion stays dismissed until an explicit reopen' };
  }
  if (entry.action === 'selected' || entry.action === 'calculated') {
    const suggestion = artifact.suggestions.find(item => item.id === entry.suggestionId);
    const ineligible = suggestion ? l4SelectionBlock(artifact, suggestion) : 'the suggestion is not a verified module-definition change';
    if (ineligible) return { artifact, applied: false, reason: ineligible };
  }
  if (entry.action === 'reopened' && statusFromHistory(artifact.history, entry.suggestionId) !== 'dismissed') {
    return { artifact, applied: false, reason: 'reopen applies only to a dismissed suggestion' };
  }
  const next: ImproveArtifact = { ...artifact, reports: artifact.reports, suggestions: artifact.suggestions, history: [...artifact.history, entry] };
  return { artifact: project(next), applied: true };
}

/** What the review of an open suggestion may change. */
export interface ImproveReview {
  id: string;
  priority: ImprovePriority;
  /** The reason, when the review closes it. Absent keeps the current text. */
  motivation?: string;
  baseRevision: string;
}

/**
 * Change the reviewed suggestion and nothing else: its report is what the layer saw and stays as written.
 * A suggestion with any history entry was decided by someone, and it and an unknown id give the same artifact back.
 */
export function applyImproveReview(artifact: ImproveArtifact, review: ImproveReview): ImproveArtifact {
  if (artifact.history.some(entry => entry.suggestionId === review.id)) return artifact;
  if (!artifact.suggestions.some(item => item.id === review.id)) return artifact;
  const { id, priority, motivation, baseRevision } = review;
  const suggestions = artifact.suggestions.map(item => item.id === id
    ? { ...item, priority, baseRevision, ...(motivation !== undefined ? { motivation } : {}) }
    : item);
  return { ...artifact, suggestions };
}

/** Ids currently selected. Deselection, dismissal and implementation remove only that id; calculated does not. */
export function improveSelectedIds(artifact: ImproveArtifact): string[] {
  const selected = new Set<string>();
  for (const entry of artifact.history) {
    if (entry.action === 'selected') selected.add(entry.suggestionId);
    if (entry.action === 'deselected' || entry.action === 'dismissed' || entry.action === 'implemented') selected.delete(entry.suggestionId);
  }
  return [...selected].sort();
}

/**
 * A candidate built on another base, or on another selected set, is stale.
 * Metadata-only edits are not part of this comparison: callers pass the business base and the selected ids.
 */
export function improveCandidateIsCurrent(input: {
  candidateBaseRevision: string;
  currentBaseRevision: string;
  candidateSelectedIds: readonly string[];
  currentSelectedIds: readonly string[];
}): ImproveCandidateCheck {
  if (input.candidateBaseRevision !== input.currentBaseRevision) {
    return { ok: false, reason: 'the candidate base revision differs from the current base' };
  }
  const left = [...input.candidateSelectedIds].sort().join('\u0000');
  const right = [...input.currentSelectedIds].sort().join('\u0000');
  if (left !== right) return { ok: false, reason: 'the selected set changed after the candidate was built' };
  return { ok: true };
}

/** Decisions of one revision, for the snapshot reader. Later decisions on the current artifact are not included. */
export function readImproveRevisionDecisions(artifact: ImproveArtifact, revisionRef: string): ImproveRevisionDecisions {
  return {
    revisionRef,
    decisions: artifact.history.filter(entry => entry.revisionRef === revisionRef),
  };
}

/**
 * The single automatic round: open must-priority suggestions, the analysis ones (no report) included.
 * One with reports needs every report to be a verified definition gap: defects and anything not
 * measured stay out. This does not implement them.
 */
export function improveAutomaticEligibleIds(artifact: ImproveArtifact): string[] {
  const reports = new Map(artifact.reports.map(report => [report.id, report]));
  return artifact.suggestions.filter(suggestion => {
    if (suggestion.priority !== 'must') return false;
    if (suggestion.status === 'dismissed' || suggestion.status === 'implemented') return false;
    return suggestion.reportIds.every(id => {
      const report = reports.get(id);
      return report?.classification === 'moduleGap' && report.verificationStatus === 'verified';
    });
  }).map(suggestion => suggestion.id);
}

export function improveSuggestionDismissed(artifact: ImproveArtifact, suggestionId: string): boolean {
  return statusFromHistory(artifact.history, suggestionId) === 'dismissed';
}

/** Selection and calculation accept a verified module change, or an idea with no report. Won't never qualifies. */
export function l4SelectionBlock(artifact: ImproveArtifact, suggestion: ImproveSuggestion): string | undefined {
  if (suggestion.priority === 'wont') return 'a wont suggestion is not selectable or calculable';
  if (suggestion.reportIds.length === 0) return undefined;
  const reports = new Map(artifact.reports.map(report => [report.id, report]));
  const eligible = suggestion.reportIds.every(id => {
    const report = reports.get(id);
    return report !== undefined && isVerifiedModuleChange(report);
  });
  if (eligible) return undefined;
  return 'the suggestion is not selectable or calculable while its report is not a verified module-definition change';
}
