/// <mls fileReference="_102035_/l2/solution/gates/journeys20/contracts.ts" enhancement="_blank"/>

import { normalizeModuleName } from '/_102035_/l2/solution/fs.js';
import { lucideIconName } from '/_102035_/l2/solution/lucideIcons.js';
import {
  NS5_JOURNEY_SCHEMA_VERSION,
  type Ns5JourneyArtifact,
  type Ns5JourneyIndexArtifact,
  type Ns5JourneyStep,
  type Ns5SystemDecision,
} from '/_102035_/l2/solution/types.js';

const MEMBER_ID = /^[a-z][A-Za-z0-9]*$/;

export interface Ns5JourneyDraft {
  journeyId: string;
  business: Ns5JourneyArtifact['business'];
}

export const NS5_JOURNEY_ACT_EFFECTS = ['create', 'update', 'transition'] as const;
export type Ns5JourneyActEffect = typeof NS5_JOURNEY_ACT_EFFECTS[number];

export const NS5_JOURNEY_DROP_TRANSITION_REF = 'dropTransitionRef' as const;
export const NS5_JOURNEY_DROP_UNKNOWN_ICON = 'dropUnknownIcon' as const;
export const NS5_JOURNEY_DROP_STEP_FIELD = 'dropStepField' as const;

/** Same shape as access60 / ontology30 `draft.normalizations[]`. */
export interface Ns5JourneysFormNormalization {
  kind: typeof NS5_JOURNEY_DROP_TRANSITION_REF | typeof NS5_JOURNEY_DROP_UNKNOWN_ICON | typeof NS5_JOURNEY_DROP_STEP_FIELD;
  journeyId: string;
  /** Empty when the dropped icon belonged to the journey, not a step. */
  stepId: string;
  detail: string;
}

export interface Ns5JourneysNormalization {
  journeys: Ns5JourneyDraft[];
  normalizations: Ns5JourneysFormNormalization[];
}

export function normalizeNs5JourneysPayload(value: unknown): Ns5JourneysNormalization {
  const root = record(value);
  const normalizations: Ns5JourneysFormNormalization[] = [];
  const journeys = list(root.journeys)
    .map(item => normalizeJourney(item, normalizations))
    .filter(journey => journey.journeyId || journey.business.title);
  return { journeys, normalizations };
}

export function ns5JourneyFromDraft(draft: Ns5JourneyDraft): Ns5JourneyArtifact {
  return {
    schemaVersion: NS5_JOURNEY_SCHEMA_VERSION,
    journeyId: draft.journeyId,
    business: draft.business,
  };
}

export function buildNs5JourneyIndex(
  moduleName: string,
  artifacts: Ns5JourneyArtifact[],
  systemDecisions: Ns5SystemDecision[],
): Ns5JourneyIndexArtifact {
  return {
    schemaVersion: NS5_JOURNEY_SCHEMA_VERSION,
    moduleName,
    journeys: artifacts.map(artifact => ({
      journeyId: artifact.journeyId,
      actorRef: artifact.business.actorRef,
      title: artifact.business.title,
    })),
    systemDecisions,
  };
}

export function countNs5DecideSteps(journeys: Array<{ business: { steps: Array<{ kind: string }> } }>): number {
  return journeys.reduce(
    (total, journey) => total + journey.business.steps.filter(step => step.kind === 'decide').length,
    0,
  );
}

/**
 * One step as the twin check counts it: `kind:entity`; an `act` that applies a transition is
 * `act:Entity#transitionRef`, so two actions on the same entity are different operations.
 * `create` and `update` stay `act:Entity`. An `explain` step is not an operation.
 * Empty when the step has no kind or entity, or when the step only explains.
 * Single source for the journeys20 gate and for the New Release signature (edit30).
 */
export function ns5JourneyStepOperation(step: { kind?: unknown; entity?: unknown; effect?: unknown; transitionRef?: unknown }): string {
  const kind = typeof step.kind === 'string' ? step.kind : '';
  const entity = typeof step.entity === 'string' ? step.entity : '';
  if (!kind || !entity || kind === 'explain') return '';
  const transition = kind === 'act' && step.effect === 'transition' && typeof step.transitionRef === 'string' ? step.transitionRef : '';
  return transition ? `${kind}:${entity}#${transition}` : `${kind}:${entity}`;
}

export function ns5JourneyOperationKey(journey: Ns5JourneyDraft): string {
  return [...new Set(journey.business.steps.map(ns5JourneyStepOperation).filter(Boolean))]
    .sort()
    .join(',');
}

function normalizeJourney(value: unknown, normalizations: Ns5JourneysFormNormalization[]): Ns5JourneyDraft {
  const source = record(value);
  const business = record(source.business);
  const entry = record(business.entry);
  const outcome = record(business.outcome);
  const mode = text(entry.mode);
  const journeyId = memberId(text(source.journeyId) || text(business.title), '');
  const icon = optionalIcon(business.icon, journeyId, '', normalizations);
  return {
    journeyId,
    business: {
      actorRef: memberId(text(business.actorRef), ''),
      title: text(business.title),
      goal: text(business.goal),
      ...(icon ? { icon } : {}),
      entry: {
        mode: mode as Ns5JourneyArtifact['business']['entry']['mode'],
      },
      steps: list(business.steps).map(item => normalizeStep(item, journeyId, normalizations)),
      outcome: {
        statement: text(outcome.statement),
        evidence: strings(outcome.evidence),
      },
    },
  };
}

function normalizeStep(
  value: unknown,
  journeyId: string,
  normalizations: Ns5JourneysFormNormalization[],
): Ns5JourneyStep {
  const step = record(value);
  const kind = text(step.kind) as Ns5JourneyStep['kind'];
  const stepId = memberId(text(step.stepId) || text(step.title), '');
  const drop = (detail: string) => normalizations.push({ kind: NS5_JOURNEY_DROP_STEP_FIELD, journeyId, stepId, detail });
  // l4_p4_425 s3: what a kind of step cannot carry is only form. handoffTo outside a handoff and effect
  // outside an act are never kept (the model fills handoffTo on every step as "who does this").
  const explain = kind === 'explain';
  const handoffTo = kind === 'handoff' ? memberId(text(step.handoffTo), '') : '';
  const effect = kind === 'act' ? actEffect(step.effect) : undefined;
  const rawTransitionRef = kind === 'act' ? memberId(text(step.transitionRef), '') : '';
  if (kind === 'act' && rawTransitionRef && effect !== 'transition') {
    normalizations.push({
      kind: NS5_JOURNEY_DROP_TRANSITION_REF,
      journeyId,
      stepId,
      detail: `transitionRef ${rawTransitionRef} dropped; effect is ${effect || '(missing)'}.`,
    });
  }
  const transitionRef = effect === 'transition' ? rawTransitionRef : '';
  if (explain) {
    for (const field of ['effect', 'transitionRef', 'handoffTo'] as const) {
      if (text(step[field])) drop(`${field} removed from an explain step.`);
    }
  }
  const listed = uniquePascalIds(step.affects);
  const entity = normalizeEntityId(step.entity);
  const affects = kind === 'act' ? listed.filter(ref => ref !== entity) : [];
  if (kind !== 'act' && listed.length) drop(`affects ${listed.join(', ')} removed; only an act step lists them.`);
  else if (affects.length < listed.length) drop(`affects ${entity} removed; it is the entity of the step.`);
  const icon = optionalIcon(step.icon, journeyId, stepId, normalizations);
  const decisionRaw = text(step.decisionRef);
  const decisionRef = decisionRaw ? memberId(decisionRaw, decisionRaw) : '';
  return {
    stepId,
    kind,
    entity,
    ...(affects.length ? { affects } : {}),
    ...(effect ? { effect } : {}),
    ...(transitionRef ? { transitionRef } : {}),
    title: text(step.title),
    description: text(step.description),
    ...(handoffTo ? { handoffTo } : {}),
    ...(icon ? { icon } : {}),
    ...(decisionRef ? { decisionRef } : {}),
  };
}

/** `null` and blank become absent. A name outside the Lucide catalog is dropped and recorded. */
function optionalIcon(
  value: unknown,
  journeyId: string,
  stepId: string,
  normalizations: Ns5JourneysFormNormalization[],
): string | undefined {
  if (value == null) return undefined;
  const name = text(value);
  if (!name) return undefined;
  const catalogName = lucideIconName(name);
  if (catalogName) return catalogName;
  normalizations.push({
    kind: NS5_JOURNEY_DROP_UNKNOWN_ICON,
    journeyId,
    stepId,
    detail: `icon ${name} is not in the Lucide catalog; dropped.`,
  });
  return undefined;
}

function actEffect(value: unknown): Ns5JourneyActEffect | undefined {
  return value === 'create' || value === 'update' || value === 'transition' ? value : undefined;
}

/**
 * ns5_43 T1. An `affects` entry is an entity id, or a path into an embedded child of one
 * (`Entity.details.items`). Only the ROOT is an entity id and gets the PascalCase treatment; the
 * path segments are field ids written as they are, so normalising them would rename real fields.
 */
function uniquePascalIds(value: unknown): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of strings(value)) {
    const dot = raw.indexOf('.');
    const root = normalizeEntityId(dot < 0 ? raw : raw.slice(0, dot));
    if (!root) continue;
    const ref = dot < 0 ? root : `${root}.${raw.slice(dot + 1).trim()}`;
    if (seen.has(ref)) continue;
    seen.add(ref);
    out.push(ref);
  }
  return out;
}

/** Lexical PascalCase id. Does not translate or substitute a domain noun. */
export function normalizeEntityId(value: unknown): string {
  const raw = text(value);
  if (!raw) return '';
  const decomposed = raw.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  const words = decomposed.replace(/([a-z0-9])([A-Z])/g, '$1 $2').match(/[A-Za-z0-9]+/g) || [];
  return words.map(word => {
    if (/^[A-Z0-9]+$/.test(word)) return word;
    return `${word.charAt(0).toUpperCase()}${word.slice(1)}`;
  }).join('');
}

function memberId(value: string, fallback: string): string {
  const id = normalizeModuleName(value || fallback, fallback);
  return MEMBER_ID.test(id) ? id : fallback;
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function strings(value: unknown): string[] {
  return list(value).map(text).filter(Boolean);
}
