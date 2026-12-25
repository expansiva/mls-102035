/// <mls fileReference="_102035_/l2/solution/gates/journeys20/contracts.ts" enhancement="_blank"/>

import { normalizeModuleName } from '/_102035_/l2/solution/fs.js';
import { lucideIconName } from '/_102035_/l2/solution/lucideIcons.js';
import {
  NS5_JOURNEY_SCHEMA_VERSION,
  type Ns5JourneyArtifact,
  type Ns5JourneyGroup,
  type Ns5JourneyIndexArtifact,
  NS5_JOURNEY_TABLE_OPERATIONS,
  ns5RegisterStepKind,
  type Ns5JourneySettingsTable,
  type Ns5JourneySettingsTableDraft,
  type Ns5JourneyTableOperation,
  type Ns5JourneyStep,
  type Ns5SystemDecision,
} from '/_102035_/l2/solution/types.js';

const MEMBER_ID = /^[a-z][A-Za-z0-9]*$/;

/** A draft step may still carry an effect outside the union, so the gate can refuse it by name. */
export type Ns5JourneyDraftStep = Ns5JourneyStep & { rejectedEffect?: string };

export interface Ns5JourneyDraft {
  journeyId: string;
  business: Omit<Ns5JourneyArtifact['business'], 'steps'> & { steps: Ns5JourneyDraftStep[] };
  /** Absent on a business journey. */
  group?: Ns5JourneyGroup;
  /** The word the model wrote when it is neither `settings` nor `about`. The gate names it. */
  rejectedGroup?: string;
  /** Present when `group` is `settings`, and when a list arrived so a bad row is not dropped. */
  tables?: Ns5JourneySettingsTableDraft[];
  /** Why `tables` cannot be read as the settings list. The rows stay in `tables` when any were read. */
  tablesProblem?: string;
}

export const NS5_JOURNEY_ACT_EFFECTS = ['create', 'update', 'transition', 'delete'] as const;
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
  baseRecords: Ns5BaseRecordName[];
}

/** l4_p4_464: a base record the journeys step named. It goes to the ontology and settings requests, not to the L4. */
export interface Ns5BaseRecordName {
  name: string;
  why: string;
}

/** Each named base record once; a row without a name is nothing. */
export function normalizeNs5BaseRecords(value: unknown): Ns5BaseRecordName[] {
  const out = new Map<string, Ns5BaseRecordName>();
  for (const item of list(value)) {
    const row = record(item);
    const name = typeof row.name === 'string' ? row.name.trim() : '';
    if (name && !out.has(name)) out.set(name, { name, why: typeof row.why === 'string' ? row.why.trim() : '' });
  }
  return [...out.values()];
}

export function normalizeNs5JourneysPayload(value: unknown): Ns5JourneysNormalization {
  const root = record(value);
  const normalizations: Ns5JourneysFormNormalization[] = [];
  const journeys = list(root.journeys)
    .map(item => normalizeJourney(item, normalizations))
    .filter(journey => journey.journeyId || journey.business.title);
  return { journeys, normalizations, baseRecords: normalizeNs5BaseRecords(root.baseRecords) };
}

export function ns5JourneyFromDraft(draft: Ns5JourneyDraft): Ns5JourneyArtifact {
  const tables = draft.group === 'settings' ? settingsTables(draft.tables) : undefined;
  return {
    schemaVersion: NS5_JOURNEY_SCHEMA_VERSION,
    journeyId: draft.journeyId,
    ...(draft.group ? { group: draft.group } : {}),
    ...(tables ? { tables } : {}),
    business: {
      ...draft.business,
      steps: draft.business.steps.map(step => {
        const { rejectedEffect: _rejected, ...kept } = step;
        return kept;
      }),
    },
  };
}

/**
 * A journey on disk as the gate reads it. `group` and `tables` go only with a register step, which is valid
 * only under `settings`: a journey without one is read as it always was.
 */
export function ns5JourneyDraftOfArtifact(artifact: Ns5JourneyArtifact): Ns5JourneyDraft {
  // A malformed file has no list of steps; the gate charges it.
  const steps = artifact.business?.steps;
  const register = Array.isArray(steps) && steps.some(step => ns5RegisterStepKind(step));
  return {
    journeyId: artifact.journeyId,
    ...(register && artifact.group ? { group: artifact.group } : {}),
    ...(register && artifact.tables ? { tables: artifact.tables } : {}),
    business: artifact.business,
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
  const grouped = readGroup(source.group);
  const tables = readTables(source.tables);
  return {
    journeyId,
    ...grouped,
    ...(tables.tables ? { tables: tables.tables } : {}),
    ...(tables.tablesProblem ? { tablesProblem: tables.tablesProblem } : {}),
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
): Ns5JourneyDraftStep {
  const step = record(value);
  const kind = text(step.kind) as Ns5JourneyStep['kind'];
  const stepId = memberId(text(step.stepId) || text(step.title), '');
  const drop = (detail: string) => normalizations.push({ kind: NS5_JOURNEY_DROP_STEP_FIELD, journeyId, stepId, detail });
  // l4_p4_425 s3: what a kind of step cannot carry is only form. handoffTo outside a handoff and effect
  // outside an act are never kept (the model fills handoffTo on every step as "who does this").
  const explain = kind === 'explain';
  const handoffTo = kind === 'handoff' ? memberId(text(step.handoffTo), '') : '';
  const effectRead = kind === 'act' ? actEffect(step.effect) : undefined;
  const effect = effectRead && typeof effectRead === 'object' ? undefined : effectRead;
  const rejectedEffect = effectRead && typeof effectRead === 'object' ? effectRead.rejected : '';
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
  const deactivate = ns5RegisterStepKind({ kind }) && step.deactivate ? readDeactivate(step.deactivate) : undefined;
  return {
    stepId,
    kind,
    entity,
    ...(affects.length ? { affects } : {}),
    ...(effect ? { effect } : {}),
    ...(rejectedEffect ? { rejectedEffect } : {}),
    ...(transitionRef ? { transitionRef } : {}),
    title: text(step.title),
    description: text(step.description),
    ...(handoffTo ? { handoffTo } : {}),
    ...(icon ? { icon } : {}),
    ...(decisionRef ? { decisionRef } : {}),
    ...(deactivate ? { deactivate } : {}),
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

function actEffect(value: unknown): Ns5JourneyActEffect | { rejected: string } | undefined {
  if (value == null || value === '') return undefined;
  if (typeof value !== 'string') return { rejected: String(value) };
  const name = value.trim();
  if (!name) return undefined;
  return (NS5_JOURNEY_ACT_EFFECTS as readonly string[]).includes(name) ? name as Ns5JourneyActEffect : { rejected: name };
}

/** Kept as written, so the gate can refuse an incomplete one by name. */
function readDeactivate(value: unknown): NonNullable<Ns5JourneyStep['deactivate']> {
  const out = record(value);
  return {
    where: text(out.where) as NonNullable<Ns5JourneyStep['deactivate']>['where'],
    why: text(out.why),
    confirm: text(out.confirm),
  };
}

function readGroup(value: unknown): { group?: Ns5JourneyGroup; rejectedGroup?: string } {
  if (value == null || value === '') return {};
  const name = text(value);
  if (!name) return { rejectedGroup: String(value) };
  if (name === 'settings' || name === 'about') return { group: name };
  return { rejectedGroup: name };
}

function readTables(value: unknown): { tables?: Ns5JourneySettingsTableDraft[]; tablesProblem?: string } {
  if (value == null) return {};
  if (!Array.isArray(value)) return { tablesProblem: 'tables must be a list.' };
  const tables = value.map(item => {
    const row = record(item);
    const without = list(row.without).map(entry => {
      const gap = record(entry);
      return { operation: text(gap.operation), why: text(gap.why) };
    });
    return {
      entity: text(row.entity),
      maintenance: text(row.maintenance),
      ...(without.length ? { without } : {}),
    };
  });
  return { tables };
}

function settingsTables(tables: Ns5JourneySettingsTableDraft[] | undefined): Ns5JourneySettingsTable[] | undefined {
  if (!tables?.length) return undefined;
  const out: Ns5JourneySettingsTable[] = [];
  for (const row of tables) {
    if (row.maintenance !== 'CRUD' || !row.entity) return undefined;
    const without: { operation: Ns5JourneyTableOperation; why: string }[] = [];
    for (const entry of row.without || []) {
      if (!isTableOperation(entry.operation) || !entry.why) return undefined;
      without.push({ operation: entry.operation, why: entry.why });
    }
    out.push({
      entity: row.entity,
      maintenance: 'CRUD',
      ...(without.length ? { without } : {}),
    });
  }
  return out;
}

function isTableOperation(value: string): value is Ns5JourneyTableOperation {
  return (NS5_JOURNEY_TABLE_OPERATIONS as readonly string[]).includes(value);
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
