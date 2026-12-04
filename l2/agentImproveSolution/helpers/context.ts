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

function assemble(artifacts: ImproveArtifacts, direction: string, summarized: boolean): ImproveContextBuild {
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
