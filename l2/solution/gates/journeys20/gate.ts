/// <mls fileReference="_102035_/l2/solution/gates/journeys20/gate.ts" enhancement="_blank"/>

import type { Ns5JourneyDraft } from '/_102035_/l2/solution/gates/journeys20/contracts.js';
import { ns5JourneyOperationKey } from '/_102035_/l2/solution/gates/journeys20/contracts.js';
import { NS5_JOURNEY_TABLE_OPERATIONS, ns5RegisterStepKind, type Ns5ModuleActor, type Ns5SystemDecision } from '/_102035_/l2/solution/types.js';

const MEMBER_ID = /^[a-z][A-Za-z0-9]*$/;
const ENTITY_ID = /^[A-Z][A-Za-z0-9]*$/;
/** ns5_43 T1: an entity, or a path into an embedded child of it (`Entity.details.items`). */
const ENTITY_REF = /^[A-Z][A-Za-z0-9]*(?:\.[A-Za-z][A-Za-z0-9]*)*$/;
const STEP_KINDS = new Set(['locate', 'inspect', 'act', 'decide', 'handoff', 'explain', 'crud', 'crudDeactivate']);
const ENTRY_MODES = new Set(['coldStart', 'contextOrLookup', 'fromNotification']);

export const NS5_JOURNEY_DROP_CHOICE = 'drop' as const;
export const NS5_JOURNEY_KEEP_CHOICE = 'keep' as const;

export interface Ns5JourneyGateIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  path?: string;
}

export interface Ns5JourneyGateResult {
  ok: boolean;
  issues: Ns5JourneyGateIssue[];
}

export interface Ns5JourneyGateContext {
  actors: readonly Ns5ModuleActor[];
  moduleName?: string;
  /** The base records the same answer named: with them, no journey of work is valid. */
  baseRecords?: ReadonlyArray<{ name: string }>;
}

export interface Ns5InferredActorDrop {
  journeys: Ns5JourneyDraft[];
  actors: Ns5ModuleActor[];
  systemDecisions: Ns5SystemDecision[];
  droppedActorIds: string[];
}

export function validateNs5Journeys(
  journeys: Ns5JourneyDraft[],
  context: Ns5JourneyGateContext,
): Ns5JourneyGateResult {
  const issues: Ns5JourneyGateIssue[] = [];
  const actorIds = new Set(context.actors.map(actor => actor.actorId).filter(Boolean));

  // A module of base records only has no journey of work.
  if (!journeys.length && !context.baseRecords?.length) {
    error(issues, 'NS5_JOURNEY_NONE', 'At least one business journey is required.', 'journeys');
  }

  const journeyIds = new Set<string>();
  // Each record has one register in the whole module: where the first one is.
  const registers = new Map<string, string>();
  journeys.forEach((journey, journeyPosition) => {
    const base = `journeys[${journeyPosition}]`;
    if (!MEMBER_ID.test(journey.journeyId)) {
      error(issues, 'NS5_JOURNEY_ID', 'journeyId must be lowerCamel.', `${base}.journeyId`);
    }
    if (journey.journeyId === 'index') {
      error(issues, 'NS5_JOURNEY_ID_RESERVED', 'journeyId "index" is reserved for the catalogue file.', `${base}.journeyId`);
    }
    if (journey.journeyId && journeyIds.has(journey.journeyId)) {
      error(issues, 'NS5_JOURNEY_ID_DUPLICATE', `Duplicate journeyId ${journey.journeyId}.`, `${base}.journeyId`);
    }
    if (journey.journeyId) journeyIds.add(journey.journeyId);
    checkJourneyGroup(journey, base, issues);

    if (!journey.business.actorRef) {
      error(issues, 'NS5_JOURNEY_ACTOR', 'actorRef is required.', `${base}.business.actorRef`);
    } else if (!actorIds.has(journey.business.actorRef)) {
      error(issues, 'NS5_JOURNEY_ACTOR_UNKNOWN', `Unknown actorRef ${journey.business.actorRef}.`, `${base}.business.actorRef`);
    }
    if (!journey.business.title.trim()) {
      error(issues, 'NS5_JOURNEY_TITLE', 'Journey title is required.', `${base}.business.title`);
    }
    if (!journey.business.goal.trim()) {
      error(issues, 'NS5_JOURNEY_GOAL', 'Journey goal is required.', `${base}.business.goal`);
    }
    if (!ENTRY_MODES.has(journey.business.entry.mode)) {
      error(issues, 'NS5_JOURNEY_ENTRY', 'entry.mode must be coldStart, contextOrLookup or fromNotification.', `${base}.business.entry.mode`);
    }
    if (!journey.business.steps.length) {
      error(issues, 'NS5_JOURNEY_STEPS', 'Journey must contain at least one step.', `${base}.business.steps`);
    }
    if (!journey.business.outcome.statement.trim()) {
      error(issues, 'NS5_JOURNEY_OUTCOME', 'Outcome statement is required.', `${base}.business.outcome.statement`);
    }
    if (!journey.business.outcome.evidence.length || journey.business.outcome.evidence.some(item => !item.trim())) {
      error(issues, 'NS5_JOURNEY_EVIDENCE', 'Outcome needs observable evidence.', `${base}.business.outcome.evidence`);
    }

    const stepIds = new Set<string>();
    const decideIds = new Set<string>();
    journey.business.steps.forEach((step, stepPosition) => {
      const path = `${base}.business.steps[${stepPosition}]`;
      if (!MEMBER_ID.test(step.stepId)) {
        error(issues, 'NS5_JOURNEY_STEP_ID', 'stepId must be lowerCamel.', `${path}.stepId`);
      }
      if (step.stepId && stepIds.has(step.stepId)) {
        error(issues, 'NS5_JOURNEY_STEP_ID_DUPLICATE', `Duplicate stepId ${step.stepId}.`, `${path}.stepId`);
      }
      if (step.stepId) stepIds.add(step.stepId);
      if (step.kind === 'decide' && step.stepId) decideIds.add(step.stepId);
      if (!STEP_KINDS.has(step.kind)) {
        error(issues, 'NS5_JOURNEY_STEP_KIND', `Unknown step kind ${step.kind || '(empty)'}. Use locate, inspect, act, decide, handoff or explain.`, `${path}.kind`);
      }
      checkRegisterStep(journey, step, stepPosition, path, issues);
      if (ns5RegisterStepKind(step) && step.entity) {
        const first = registers.get(step.entity);
        if (first) {
          error(issues, 'NS5_JOURNEY_REGISTER_DUPLICATE', `${step.entity} already has its register in journey ${first}; one register step per record in the module. Registering it in the middle of a work is an act step with effect create.`, `${path}.kind`);
        } else {
          registers.set(step.entity, journey.journeyId);
        }
      }
      if (!step.entity) {
        error(issues, 'NS5_JOURNEY_STEP_ENTITY', 'Every step names the business record it operates on.', `${path}.entity`);
      } else if (!ENTITY_ID.test(step.entity)) {
        error(issues, 'NS5_JOURNEY_STEP_ENTITY_ID', 'Step entity must be a stable PascalCase identifier, not a display label.', `${path}.entity`);
      }
      if (!step.title.trim()) error(issues, 'NS5_JOURNEY_STEP_TITLE', 'Step title is required.', `${path}.title`);
      if (!step.description.trim()) {
        const descriptionMessage = step.kind === 'explain'
          ? 'The description of an explain step is what the person needs to understand.'
          : 'Step description must state an observable result.';
        error(issues, 'NS5_JOURNEY_STEP_DESCRIPTION', descriptionMessage, `${path}.description`);
      }
      if (step.kind === 'explain') {
        const stepName = step.stepId || `index ${stepPosition}`;
        const forbidden: Array<[boolean, string]> = [
          [Boolean(step.effect), 'effect'],
          [Boolean(step.transitionRef), 'transitionRef'],
          [Boolean(step.affects?.length), 'affects'],
          [Boolean(step.handoffTo), 'handoffTo'],
        ];
        forbidden.forEach(([present, field]) => {
          if (!present) return;
          error(
            issues,
            'NS5_JOURNEY_EXPLAIN_FIELD',
            `Step ${stepName}: remove the field ${field}. An explain step only explains; it reads and writes nothing.`,
            `${path}.${field}`,
          );
        });
      } else if (step.kind === 'handoff') {
        if (!step.handoffTo) {
          error(issues, 'NS5_JOURNEY_HANDOFF_TO', 'A handoff step names handoffTo.', `${path}.handoffTo`);
        } else if (!actorIds.has(step.handoffTo)) {
          error(issues, 'NS5_JOURNEY_HANDOFF_TO_UNKNOWN', `Unknown handoffTo ${step.handoffTo}.`, `${path}.handoffTo`);
        }
      } else if (step.handoffTo) {
        const stepName = step.stepId || `index ${stepPosition}`;
        error(
          issues,
          'NS5_JOURNEY_HANDOFF_TO_KIND',
          `Step ${stepName}: remove the field handoffTo. Only a handoff step names handoffTo.`,
          `${path}.handoffTo`,
        );
      }
      if (step.kind !== 'act' && step.kind !== 'explain' && (step.effect || step.transitionRef)) {
        const stepName = step.stepId || `index ${stepPosition}`;
        error(
          issues,
          'NS5_JOURNEY_ACT_EFFECT_KIND',
          `Step ${stepName}: effect and transitionRef belong only on an act step.`,
          path,
        );
      }
      if (step.kind === 'act' && step.rejectedEffect) {
        const stepName = step.stepId || `index ${stepPosition}`;
        error(
          issues,
          'NS5_JOURNEY_ACT_EFFECT',
          `Step ${stepName}: effect ${step.rejectedEffect} is not ${actEffectsOf(journey)}.`,
          `${path}.effect`,
        );
      } else if (step.kind === 'act' && !step.effect) {
        const stepName = step.stepId || `index ${stepPosition}`;
        error(
          issues,
          'NS5_JOURNEY_ACT_EFFECT_REQUIRED',
          `Step ${stepName}: an act must declare effect ${actEffectsOf(journey)}. Do not derive it.`,
          `${path}.effect`,
        );
      } else if (step.kind === 'act' && step.effect === 'transition') {
        if (!step.transitionRef) {
          const stepName = step.stepId || `index ${stepPosition}`;
          error(
            issues,
            'NS5_JOURNEY_TRANSITION_REF_REQUIRED',
            `Step ${stepName}: effect transition names transitionRef (a lowerCamel id the ontology will declare).`,
            `${path}.transitionRef`,
          );
        } else if (!MEMBER_ID.test(step.transitionRef)) {
          error(issues, 'NS5_JOURNEY_TRANSITION_REF', 'transitionRef must be lowerCamel.', `${path}.transitionRef`);
        }
      }
      if (step.affects?.length && step.kind !== 'explain') {
        if (step.kind !== 'act') {
          error(issues, 'NS5_JOURNEY_STEP_AFFECTS_KIND', 'Only an act step lists other business objects in affects.', `${path}.affects`);
        }
        const seen = new Set<string>();
        step.affects.forEach((affect, affectPosition) => {
          const affectPath = `${path}.affects[${affectPosition}]`;
          if (!affect) {
            error(issues, 'NS5_JOURNEY_STEP_AFFECTS', 'affects entries cannot be empty.', affectPath);
          } else if (!ENTITY_REF.test(affect)) {
            error(issues, 'NS5_JOURNEY_STEP_AFFECTS_ID', 'affects must be a stable PascalCase identifier, or a path into an embedded child of one, not a display label.', affectPath);
          } else if (affect === step.entity) {
            error(issues, 'NS5_JOURNEY_STEP_AFFECTS_ENTITY', 'affects must not repeat the step entity.', affectPath);
          } else if (seen.has(affect)) {
            error(issues, 'NS5_JOURNEY_STEP_AFFECTS_DUPLICATE', `Duplicate affects entry ${affect}.`, affectPath);
          } else {
            seen.add(affect);
          }
        });
      }
    });
    journey.business.steps.forEach((step, stepPosition) => {
      if (!step.decisionRef || decideIds.has(step.decisionRef)) return;
      const path = `${base}.business.steps[${stepPosition}]`;
      const stepName = step.stepId || `index ${stepPosition}`;
      error(
        issues,
        'NS5_JOURNEY_DECISION_REF',
        `Step ${stepName}: decisionRef must be the stepId of a decide step in this journey. Use null when this step is not a branch.`,
        `${path}.decisionRef`,
      );
    });
  });

  addTwinJourneyIssues(journeys, issues);
  return { ok: !issues.some(issue => issue.severity === 'error'), issues };
}

export function formatNs5JourneyGate(issues: Ns5JourneyGateIssue[]): string {
  return issues
    .filter(issue => issue.severity === 'error')
    .map(issue => {
      const where = issue.path ? ` ${issue.path}` : '';
      return `${issue.code}${where}: ${issue.message}`;
    })
    .join('\n');
}

export function ns5DropInferredActorDecisionId(actorId: string): string {
  return `dropInferredActor${pascalActor(actorId)}`;
}

/**
 * Inferred external actor whose steps are all also performed by another actor (or who has no
 * steps) is a persona: drop the actor and their journeys. kind:system stays. origin is the only
 * structured signal.
 */
export function applyNs5InferredActorDrop(
  journeys: Ns5JourneyDraft[],
  actors: readonly Ns5ModuleActor[],
): Ns5InferredActorDrop {
  let remainingJourneys = journeys;
  const remainingActors = [...actors];
  const systemDecisions: Ns5SystemDecision[] = [];
  const droppedActorIds: string[] = [];

  for (const actor of actors) {
    if (actor.kind === 'system') continue;
    if (actor.kind !== 'external' || actor.origin !== 'inferred') continue;
    if (actorHasExclusiveSteps(remainingJourneys, actor.actorId)) continue;
    remainingJourneys = remainingJourneys.filter(journey => journey.business.actorRef !== actor.actorId);
    const actorIndex = remainingActors.findIndex(item => item.actorId === actor.actorId);
    if (actorIndex >= 0) remainingActors.splice(actorIndex, 1);
    droppedActorIds.push(actor.actorId);
    systemDecisions.push({
      decisionId: ns5DropInferredActorDecisionId(actor.actorId),
      chosen: NS5_JOURNEY_DROP_CHOICE,
      alternatives: [NS5_JOURNEY_KEEP_CHOICE],
      decidedBy: 'system',
    });
  }

  return { journeys: remainingJourneys, actors: remainingActors, systemDecisions, droppedActorIds };
}

function addTwinJourneyIssues(journeys: Ns5JourneyDraft[], issues: Ns5JourneyGateIssue[]): void {
  const groups = new Map<string, Ns5JourneyDraft[]>();
  journeys.forEach(journey => {
    const operations = ns5JourneyOperationKey(journey);
    if (!operations || !journey.business.actorRef) return;
    const key = `${journey.business.actorRef}|${operations}`;
    const group = groups.get(key) || [];
    group.push(journey);
    groups.set(key, group);
  });
  groups.forEach((group, key) => {
    if (group.length < 2) return;
    const separator = key.indexOf('|');
    const actorRef = key.slice(0, separator);
    const operations = key.slice(separator + 1);
    error(
      issues,
      'NS5_JOURNEY_TWIN',
      `Journeys ${group.map(item => item.journeyId).join(', ')} are twins: same actor (${actorRef}) and same operations (${operations}).`,
      'journeys',
    );
  });
}

function actorHasExclusiveSteps(journeys: Ns5JourneyDraft[], actorId: string): boolean {
  const own = new Set<string>();
  const others = new Set<string>();
  journeys.forEach(journey => {
    const target = journey.business.actorRef === actorId ? own : others;
    journey.business.steps.forEach(step => {
      if (step.kind === 'explain') return;
      const fingerprint = step.kind && step.entity ? `${step.kind}:${step.entity}` : '';
      if (fingerprint) target.add(fingerprint);
    });
  });
  if (!own.size) return false;
  for (const fingerprint of own) if (!others.has(fingerprint)) return true;
  return false;
}

/** The effects a message may name: the business journeys' schema does not take `delete`. */
function actEffectsOf(journey: Ns5JourneyDraft): string {
  return journey.group === 'settings' ? 'create, update, transition or delete' : 'create, update or transition';
}

function pascalActor(actorId: string): string {
  return `${actorId.charAt(0).toUpperCase()}${actorId.slice(1)}`;
}

/**
 * A register step belongs to the settings, and only `crudDeactivate` says how the record is taken out of use.
 * Whether the record may be deleted depends on where it lives, which finalize80 knows.
 */
function checkRegisterStep(
  journey: Ns5JourneyDraft,
  step: Ns5JourneyDraft['business']['steps'][number],
  position: number,
  path: string,
  issues: Ns5JourneyGateIssue[],
): void {
  const kind = ns5RegisterStepKind(step);
  if (!kind) return;
  const stepName = step.stepId || `index ${position}`;
  if (journey.group !== 'settings') {
    error(issues, 'NS5_JOURNEY_STEP_KIND', `Step ${stepName}: kind ${kind} belongs only on a journey whose group is settings.`, `${path}.kind`);
  }
  const out = step.deactivate;
  if (kind === 'crud') {
    if (out) error(issues, 'NS5_JOURNEY_DEACTIVATE', `Step ${stepName}: crud has no deactivate.`, `${path}.deactivate`);
  } else if (!out || (out.where !== 'module' && out.where !== 'organization') || !out.why || !out.confirm) {
    error(issues, 'NS5_JOURNEY_DEACTIVATE', `Step ${stepName}: crudDeactivate has deactivate with where (module or organization), why and confirm.`, `${path}.deactivate`);
  }
}

function checkJourneyGroup(journey: Ns5JourneyDraft, base: string, issues: Ns5JourneyGateIssue[]): void {
  if (journey.rejectedGroup) {
    error(
      issues,
      'NS5_JOURNEY_GROUP',
      `group ${journey.rejectedGroup} is not settings or about. Leave it out for a business journey.`,
      `${base}.group`,
    );
  }
  const settings = journey.group === 'settings';
  if (!settings && (journey.tables || journey.tablesProblem)) {
    error(issues, 'NS5_JOURNEY_TABLES', 'tables belong on a journey whose group is settings.', `${base}.tables`);
    return;
  }
  if (!settings) return;
  if (journey.tablesProblem) {
    error(issues, 'NS5_JOURNEY_TABLES', journey.tablesProblem, `${base}.tables`);
  }
  if (!journey.tables?.length) {
    // A register step names its record itself; the list of tables is the form of the modules before it.
    if (journey.business.steps.some(step => ns5RegisterStepKind(step))) return;
    error(issues, 'NS5_JOURNEY_TABLES', 'A settings journey names each table it keeps.', `${base}.tables`);
    return;
  }
  journey.tables.forEach((row, index) => {
    const path = `${base}.tables[${index}]`;
    if (!row.entity || !ENTITY_ID.test(row.entity)) {
      error(issues, 'NS5_JOURNEY_TABLES', `Table ${row.entity || '(missing)'} must be a PascalCase entity id.`, `${path}.entity`);
    }
    if (row.maintenance !== 'CRUD') {
      error(issues, 'NS5_JOURNEY_TABLES', `Table ${row.entity || index}: maintenance must be CRUD.`, `${path}.maintenance`);
    }
    (row.without || []).forEach((gap, gapIndex) => {
      const gapPath = `${path}.without[${gapIndex}]`;
      if (!(NS5_JOURNEY_TABLE_OPERATIONS as readonly string[]).includes(gap.operation)) {
        error(issues, 'NS5_JOURNEY_TABLES', `Table ${row.entity || index}: operation ${gap.operation || '(missing)'} is not see, create, change, retire, restore or delete.`, `${gapPath}.operation`);
      }
      if (!gap.why.trim()) {
        error(issues, 'NS5_JOURNEY_TABLES', `Table ${row.entity || index}: a missing operation needs a reason.`, `${gapPath}.why`);
      }
    });
  });
}

function error(issues: Ns5JourneyGateIssue[], code: string, message: string, path?: string): void {
  issues.push({ severity: 'error', code, message, ...(path ? { path } : {}) });
}
