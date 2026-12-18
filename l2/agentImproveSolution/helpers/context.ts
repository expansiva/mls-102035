/// <mls fileReference="_102035_/l2/agentImproveSolution/helpers/context.ts" enhancement="_blank" />

import { isNs5OntologyEntityV3 } from '/_102035_/l2/solution/types.js';
import type {
  Ns5AccessArtifact,
  Ns5IntegrationArtifact,
  Ns5ModuleArtifact,
  Ns5OntologyAnyEntity,
  Ns5RulesAny,
  Ns5WorkflowsArtifact,
} from '/_102035_/l2/solution/types.js';
import type { Ns5OntologyAnyIndex } from '/_102035_/l2/solution/ontologyView.js';
import type { ImproveArtifacts } from '/_102035_/l2/agentImproveSolution/helpers/artifacts.js';
import type {
  ImproveHistoryEntry,
  ImproveReport,
  ImproveSource,
  ImproveSuggestion,
} from '/_102035_/l2/solution/improve/types.js';
import type { ImproveRevisionDecisionRecord, ImproveRevisionOutcome } from '/_102035_/l2/solution/improve/store.js';

/** Above this many characters the entities go in as a summary. */
export const IMPROVE_CONTEXT_MAX_CHARS = 600_000;

/** What a journey step says in the summary. The effect segment is empty when the step has none. */
export const IMPROVE_JOURNEY_STEP_FORMAT = 'kind:entity:effect' as const;

export interface ImproveJourneySummary {
  journeyId: string;
  actorRef: string;
  goal: string;
  /** One `kind:entity:effect` per step, in journey order. */
  steps: string[];
}

export interface ImproveEntitySummary {
  entityId: string;
  title: string;
  /** First-level field ids only. */
  fields: string[];
}

type ImproveContextSource = Pick<ImproveSource,
  'producer' | 'layer' | 'code' | 'evidenceRefs' | 'intentRef' | 'impact' | 'proposedChange'>;

type ImproveContextReport = Pick<ImproveReport,
  'id' | 'requirement' | 'target' | 'cause' | 'classification' | 'verificationStatus'
  | 'title' | 'motivation' | 'evidenceRefs' | 'owner'> & { source: ImproveContextSource[] };

type ImproveContextSuggestion = Pick<ImproveSuggestion,
  'id' | 'reportIds' | 'status' | 'priority' | 'title' | 'motivation' | 'proposedChange'>
  & { key?: string };

/** The recorded action remains separate from the revision outcome. */
type ImproveContextHistory = Pick<ImproveHistoryEntry,
  'id' | 'suggestionId' | 'origin' | 'occurredAt' | 'revisionRef'
  | 'baseRevision' | 'candidateRef' | 'releaseRef' | 'implementationReceipt'>
  & { decision: ImproveHistoryEntry['action'] };

/** Confirmed round. Outcome and decisions come only from the snapshot, never its frozen artifact. */
export interface ImproveContextConfirmedIntent {
  revisionRef: string;
  request: string;
  outcome?: ImproveRevisionOutcome;
  decisions?: ImproveRevisionDecisionRecord[];
}

export interface ImproveContextImprove {
  reports: ImproveContextReport[];
  suggestions: ImproveContextSuggestion[];
  /** One line per suggestion already stored: key, title, priority, status. */
  suggestionLines: string[];
  history: ImproveContextHistory[];
  confirmedIntent?: ImproveContextConfirmedIntent;
}

export interface ImproveContext {
  moduleName: string;
  userLanguage: string;
  /** The request the module was generated from. */
  sourcePrompt: string;
  direction: string;
  journeyStepFormat: typeof IMPROVE_JOURNEY_STEP_FORMAT;
  /** True when `entities` holds summaries instead of the whole entity files. */
  entitiesSummarized: boolean;
  module: Ns5ModuleArtifact;
  ontologyIndex: Ns5OntologyAnyIndex;
  entities: Ns5OntologyAnyEntity[] | ImproveEntitySummary[];
  rules: Ns5RulesAny;
  access: Ns5AccessArtifact;
  workflows: Ns5WorkflowsArtifact;
  integration: Ns5IntegrationArtifact;
  journeys: ImproveJourneySummary[];
  /** Current L4 release id, when the loader resolved one. */
  baseRevision?: string;
  /** Store projection. Absent when the module has no improve artifact and no confirmed intent. */
  improve?: ImproveContextImprove;
}

export interface ImproveContextBuild {
  context: ImproveContext;
  /** The context as the model reads it: compact JSON of `context`. */
  text: string;
  /** `text.length`. */
  chars: number;
}

export interface ImproveContextOptions {
  direction: string;
  /** Defaults to `IMPROVE_CONTEXT_MAX_CHARS`. */
  limit?: number;
}

function journeySummary(journey: ImproveArtifacts['journeys'][number]): ImproveJourneySummary {
  return {
    journeyId: journey.journeyId,
    actorRef: journey.business.actorRef,
    goal: journey.business.goal,
    steps: journey.business.steps.map(step => `${step.kind}:${step.entity}:${step.effect ?? ''}`),
  };
}

function firstLevelFieldIds(entity: Ns5OntologyAnyEntity): string[] {
  if (isNs5OntologyEntityV3(entity)) return Object.keys(entity.record.fields ?? {});
  return (entity.fields ?? []).map(field => field.fieldId);
}

function entitySummary(entity: Ns5OntologyAnyEntity): ImproveEntitySummary {
  return { entityId: entity.entityId, title: entity.title, fields: firstLevelFieldIds(entity) };
}

function whenDefined<T extends object>(fields: T): Partial<T> {
  const present: Partial<T> = {};
  for (const key of Object.keys(fields) as Array<keyof T>) {
    if (fields[key] !== undefined) present[key] = fields[key];
  }
  return present;
}

function projectSource(source: ImproveSource): ImproveContextSource {
  return {
    producer: source.producer,
    layer: source.layer,
    code: source.code,
    evidenceRefs: source.evidenceRefs,
    ...whenDefined({ intentRef: source.intentRef, impact: source.impact, proposedChange: source.proposedChange }),
  };
}

function projectReport(report: ImproveReport): ImproveContextReport {
  return {
    id: report.id,
    requirement: report.requirement,
    target: report.target,
    cause: report.cause,
    classification: report.classification,
    verificationStatus: report.verificationStatus,
    title: report.title,
    motivation: report.motivation,
    evidenceRefs: report.evidenceRefs,
    source: report.source.map(projectSource),
    ...whenDefined({ owner: report.owner }),
  };
}

/** Theme key stored inside an idea suggestion id (`sug:idea:<module>:<key>`). Absent for any other id. */
export function improveThemeKey(id: string): string | undefined {
  const parts = id.split(':');
  if (parts.length < 4 || parts[0] !== 'sug' || parts[1] !== 'idea') return undefined;
  try {
    const key = decodeURIComponent(parts.slice(3).join(':'));
    return key || undefined;
  } catch {
    return undefined;
  }
}

function suggestionLine(suggestion: ImproveSuggestion): string {
  const key = improveThemeKey(suggestion.id) ?? '';
  return `${key} | ${suggestion.title} | ${suggestion.priority} | ${suggestion.status}`;
}

function projectSuggestion(suggestion: ImproveSuggestion): ImproveContextSuggestion {
  return {
    id: suggestion.id,
    reportIds: suggestion.reportIds,
    status: suggestion.status,
    priority: suggestion.priority,
    title: suggestion.title,
    motivation: suggestion.motivation,
    proposedChange: suggestion.proposedChange,
    ...whenDefined({ key: improveThemeKey(suggestion.id) }),
  };
}

function projectHistory(entry: ImproveHistoryEntry): ImproveContextHistory {
  return {
    id: entry.id,
    suggestionId: entry.suggestionId,
    decision: entry.action,
    origin: entry.origin,
    occurredAt: entry.occurredAt,
    revisionRef: entry.revisionRef,
    ...whenDefined({
      baseRevision: entry.baseRevision,
      candidateRef: entry.candidateRef,
      releaseRef: entry.releaseRef,
      implementationReceipt: entry.implementationReceipt,
    }),
  };
}

function projectOutcome(outcome: ImproveRevisionOutcome): ImproveRevisionOutcome {
  return {
    origin: outcome.origin,
    result: outcome.result,
    approvedIds: outcome.approvedIds,
    rejectedIds: outcome.rejectedIds,
    baseRevision: outcome.baseRevision,
    ...whenDefined({ candidateRef: outcome.candidateRef, implementationRef: outcome.implementationRef }),
  };
}

function projectDecision(decision: ImproveRevisionDecisionRecord): ImproveRevisionDecisionRecord {
  return {
    id: decision.id,
    suggestionId: decision.suggestionId,
    origin: decision.origin,
    result: decision.result,
    ...whenDefined({
      baseRevision: decision.baseRevision,
      candidateRef: decision.candidateRef,
      implementationRef: decision.implementationRef,
    }),
  };
}

function projectConfirmedIntent(
  intent: NonNullable<ImproveArtifacts['confirmedIntent']>,
): ImproveContextConfirmedIntent {
  const snapshot = intent.snapshot;
  return {
    revisionRef: intent.revisionRef,
    request: intent.request,
    ...(snapshot
      ? { outcome: projectOutcome(snapshot.outcome), decisions: snapshot.decisions.map(projectDecision) }
      : {}),
  };
}

function projectImprove(artifacts: ImproveArtifacts): ImproveContextImprove | undefined {
  if (artifacts.improveArtifact === undefined && artifacts.confirmedIntent === undefined) return undefined;
  const artifact = artifacts.improveArtifact;
  return {
    reports: (artifact?.reports ?? []).map(projectReport),
    suggestions: (artifact?.suggestions ?? []).map(projectSuggestion),
    suggestionLines: (artifact?.suggestions ?? []).map(suggestionLine),
    history: (artifact?.history ?? []).map(projectHistory),
    ...(artifacts.confirmedIntent ? { confirmedIntent: projectConfirmedIntent(artifacts.confirmedIntent) } : {}),
  };
}

function assemble(artifacts: ImproveArtifacts, direction: string, summarized: boolean): ImproveContextBuild {
  const improve = projectImprove(artifacts);
  const context: ImproveContext = {
    moduleName: artifacts.module.moduleName,
    userLanguage: artifacts.module.userLanguage,
    sourcePrompt: artifacts.module.sourcePrompt,
    direction,
    journeyStepFormat: IMPROVE_JOURNEY_STEP_FORMAT,
    entitiesSummarized: summarized,
    module: artifacts.module,
    ontologyIndex: artifacts.ontologyIndex,
    entities: summarized ? artifacts.entities.map(entitySummary) : artifacts.entities,
    rules: artifacts.rules,
    access: artifacts.access,
    workflows: artifacts.workflows,
    integration: artifacts.integration,
    journeys: artifacts.journeys.map(journeySummary),
    ...(artifacts.baseRevision !== undefined ? { baseRevision: artifacts.baseRevision } : {}),
    ...(improve ? { improve } : {}),
  };
  const text = JSON.stringify(context);
  return { context, text, chars: text.length };
}

/**
 * Pure. Whole artifacts, journeys in summary. When the whole context passes the limit the entities
 * are summarized as well; nothing else is cut.
 */
export function buildImproveContext(artifacts: ImproveArtifacts, options: ImproveContextOptions): ImproveContextBuild {
  const limit = options.limit ?? IMPROVE_CONTEXT_MAX_CHARS;
  const whole = assemble(artifacts, options.direction, false);
  if (whole.chars <= limit) return whole;
  return assemble(artifacts, options.direction, true);
}

/** Characters of each top-level part of the context, for the step result. */
export function improveSectionChars(context: ImproveContext): Record<string, number> {
  const sizes: Record<string, number> = {};
  for (const [name, value] of Object.entries(context)) sizes[name] = JSON.stringify(value).length;
  return sizes;
}
