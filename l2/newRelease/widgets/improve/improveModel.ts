/// <mls fileReference="_102035_/l2/newRelease/widgets/improve/improveModel.ts" enhancement="_blank" />

export type ImprovePriority = 'must' | 'should' | 'could' | 'wont';
export type ImproveBasis = 'request' | 'essential' | 'idea';
export type ImproveClassification = 'moduleGap' | 'generatorDefect' | 'unclassified';
export type ImproveDecisionAction = 'selected' | 'dismissed' | 'reopened';
export type ImproveOriginKind = 'automatic' | 'human';
export type ImproveSnapshotVerdict = 'approved' | 'rejected';
export type ImproveVersionKind = 'asis' | 'tobe' | `release:${string}`;

export interface ImproveSourceInput {
  layer?: string;
  producer?: string;
  code?: string;
  authorId?: string;
}

export interface ImproveReportInput {
  id: string;
  source?: ImproveSourceInput[];
  target?: string;
  title?: string;
  motivation?: string;
  classification?: ImproveClassification;
  evidenceRefs?: string[];
}

export interface ImproveSuggestionInput {
  id: string;
  reportIds?: string[];
  priority?: ImprovePriority;
  title?: string;
  motivation?: string;
  proposedChange?: string;
  status?: string;
  /** Copied only when the artifact states one of the three bases. Never inferred from text. */
  basis?: ImproveBasis;
  value?: string | { gain?: string; who?: string; example?: string };
}

export interface ImproveHistoryInput {
  id?: string;
  suggestionId: string;
  action?: string;
  origin?: ImproveOriginKind;
  occurredAt?: string;
  actorId?: string;
  revisionRef?: string;
  releaseRef?: string;
}

export interface ImproveFrozenDecisionInput {
  suggestionId: string;
  origin?: ImproveOriginKind;
  verdict?: ImproveSnapshotVerdict;
  result?: string;
}

export interface ImproveArtifactInput {
  schemaVersion?: string;
  moduleName?: string;
  reports?: ImproveReportInput[];
  suggestions?: ImproveSuggestionInput[];
  history?: ImproveHistoryInput[];
}

export interface ImprovePresentOptions {
  version?: ImproveVersionKind;
  canEdit?: boolean;
  implementationActive?: boolean;
  frozenDecisions?: ImproveFrozenDecisionInput[] | null;
  selectedIds?: readonly string[];
  dismissedIds?: readonly string[];
}

export interface ImproveRowView {
  id: string;
  title: string;
  priority: ImprovePriority;
  value: string;
  motivation: string;
  proposedChange: string;
  origin: string;
  evidence: string[];
  history: ImproveHistoryInput[];
  classification: ImproveClassification;
  selectable: boolean;
  calculable: boolean;
  selected: boolean;
  dismissed: boolean;
  snapshotOrigin?: ImproveOriginKind;
  snapshotVerdict?: ImproveSnapshotVerdict;
  snapshotResult?: string;
  basis?: ImproveBasis;
  /** Set when the suggestion status is `implemented`. The row stays visible and is not selectable. */
  status?: string;
  /** Latest history entry whose action is `implemented`. */
  implemented?: ImproveHistoryInput;
}

export interface ImproveView {
  empty: boolean;
  canDecide: boolean;
  rows: ImproveRowView[];
  selectedIds: string[];
  calculableIds: string[];
}

export interface ImproveDecisionIntent {
  action: ImproveDecisionAction;
  suggestionIds: string[];
}

const PRIORITIES = new Set<ImprovePriority>(['must', 'should', 'could', 'wont']);
const BASES = new Set<ImproveBasis>(['request', 'essential', 'idea']);

export function canDecideImprove(options: ImprovePresentOptions = {}): boolean {
  if (options.implementationActive) return false;
  if (options.canEdit === false) return false;
  const version = options.version || 'tobe';
  if (version.startsWith('release:')) return false;
  if (version === 'asis') return false;
  return true;
}

export function formatImproveValue(value: ImproveSuggestionInput['value']): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return [value.gain, value.who, value.example].filter(Boolean).join(' · ');
}

export function formatImproveOrigin(sources: ImproveSourceInput[] | undefined): string {
  if (!sources?.length) return '';
  return sources.map(source => [source.layer, source.producer, source.code, source.authorId].filter(Boolean).join('/')).join(' · ');
}

function reportsById(reports: ImproveReportInput[]): Map<string, ImproveReportInput> {
  return new Map(reports.map(report => [report.id, report]));
}

function classificationFor(suggestion: ImproveSuggestionInput, reports: Map<string, ImproveReportInput>): ImproveClassification {
  const linked = (suggestion.reportIds || []).map(id => reports.get(id)).filter((report): report is ImproveReportInput => !!report);
  if (linked.some(report => report.classification === 'generatorDefect')) return 'generatorDefect';
  if (linked.some(report => report.classification === 'moduleGap')) return 'moduleGap';
  if (linked.some(report => report.classification === 'unclassified')) return 'unclassified';
  return 'unclassified';
}

function evidenceFor(suggestion: ImproveSuggestionInput, reports: Map<string, ImproveReportInput>): string[] {
  const refs: string[] = [];
  for (const id of suggestion.reportIds || []) {
    const report = reports.get(id);
    if (report?.evidenceRefs) refs.push(...report.evidenceRefs);
  }
  return [...new Set(refs)];
}

function originFor(suggestion: ImproveSuggestionInput, reports: Map<string, ImproveReportInput>): string {
  const sources: ImproveSourceInput[] = [];
  for (const id of suggestion.reportIds || []) {
    const report = reports.get(id);
    if (report?.source) sources.push(...report.source);
  }
  return formatImproveOrigin(sources);
}

function basisFor(suggestion: ImproveSuggestionInput): ImproveBasis | undefined {
  return suggestion.basis && BASES.has(suggestion.basis) ? suggestion.basis : undefined;
}

function latestImplemented(entries: ImproveHistoryInput[]): ImproveHistoryInput | undefined {
  const implemented = entries.filter(entry => entry.action === 'implemented');
  if (!implemented.length) return undefined;
  return implemented.reduce((latest, entry) => (entry.occurredAt || '') >= (latest.occurredAt || '') ? entry : latest);
}

export function presentImprove(
  artifact: ImproveArtifactInput | null | undefined,
  options: ImprovePresentOptions = {},
): ImproveView {
  const suggestions = artifact?.suggestions || [];
  const reports = reportsById(artifact?.reports || []);
  const history = artifact?.history || [];
  const empty = !artifact || (!suggestions.length && !(artifact.reports || []).length && !history.length);
  const canDecide = canDecideImprove(options);
  const historical = (options.version || '').startsWith('release:');
  const captured = Array.isArray(options.frozenDecisions);
  const frozen = historical || captured
    ? new Map((options.frozenDecisions || []).map(decision => [decision.suggestionId, decision]))
    : null;
  const selectionProvided = options.selectedIds !== undefined;
  const liveSelected = new Set(options.selectedIds || []);
  const liveDismissed = new Set(options.dismissedIds || []);

  const rows: ImproveRowView[] = suggestions.map(suggestion => {
    const priority = PRIORITIES.has(suggestion.priority as ImprovePriority) ? suggestion.priority as ImprovePriority : 'could';
    const classification = classificationFor(suggestion, reports);
    const rowHistory = history.filter(entry => entry.suggestionId === suggestion.id);
    const implemented = suggestion.status === 'implemented';
    const selectable = !implemented && priority !== 'wont' && (suggestion.reportIds?.length === 0 || classification === 'moduleGap');
    const snapshot = frozen?.get(suggestion.id);
    const dismissed = frozen
      ? snapshot?.verdict === 'rejected'
      : liveDismissed.has(suggestion.id) || suggestion.status === 'dismissed';
    const liveChosen = selectionProvided
      ? liveSelected.has(suggestion.id)
      : suggestion.status === 'selected';
    const selected = frozen
      ? snapshot?.verdict === 'approved'
      : selectable && !dismissed && liveChosen;
    const calculable = !frozen && selected && selectable && !dismissed && canDecide;
    return {
      id: suggestion.id,
      title: suggestion.title || '',
      priority,
      value: formatImproveValue(suggestion.value) || suggestion.motivation || suggestion.proposedChange || '',
      motivation: suggestion.motivation || '',
      proposedChange: suggestion.proposedChange || '',
      origin: originFor(suggestion, reports),
      evidence: evidenceFor(suggestion, reports),
      history: rowHistory,
      classification,
      selectable,
      calculable,
      selected,
      dismissed,
      snapshotOrigin: snapshot?.origin,
      snapshotVerdict: snapshot?.verdict,
      snapshotResult: snapshot?.result,
      basis: basisFor(suggestion),
      status: implemented ? 'implemented' : undefined,
      implemented: implemented ? latestImplemented(rowHistory) : undefined,
    };
  });

  const selectedIds = rows.filter(row => row.selected && !row.dismissed).map(row => row.id);
  const calculableIds = rows.filter(row => row.calculable).map(row => row.id);
  return { empty, canDecide, rows, selectedIds, calculableIds };
}

export function toggleImproveSelection(view: ImproveView, suggestionId: string): string[] {
  const row = view.rows.find(item => item.id === suggestionId);
  if (!view.canDecide || !row?.selectable || row.dismissed) return [...view.selectedIds];
  const next = new Set(view.selectedIds);
  if (next.has(suggestionId)) next.delete(suggestionId);
  else next.add(suggestionId);
  return view.rows.filter(item => next.has(item.id)).map(item => item.id);
}

export function improveDecisionIntent(action: ImproveDecisionAction, suggestionIds: readonly string[]): ImproveDecisionIntent {
  return { action, suggestionIds: [...suggestionIds] };
}
