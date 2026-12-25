/// <mls fileReference="_102035_/l2/solution/plan/check.ts" enhancement="_blank"/>

/**
 * What code checks on a proposed plan before it becomes a `tobe_` file. PURE: the L4 comes in as objects.
 * Every issue says what is wrong and what would be valid, ready to go back to the model. Nothing is cut or
 * completed. Both sides are checked on the WHOLE plan (see `effectiveFrontend` / `effectiveBackend`).
 * Who does an action is not written in it: it is the actor of the journey of each step it cites.
 */

import {
  planActionActors,
  planRegisterKindOf,
  planSettingsPageId,
  planSettingsPages,
  type PlanSettingsPage,
} from '/_102035_/l2/solution/plan/actors.js';
import {
  GENERIC_TRANSITION_CAPABILITY,
  isReadOnlyCapability,
} from '/_102035_/l2/solution/plan/capabilities.js';
import { planRegisters } from '/_102035_/l2/solution/plan/registers.js';
import {
  planAnswerId,
  PLAN_SETTINGS_PAGE_ID,
  type FrontendPlanDraft,
  type PlanAction,
  type PlanAnswer,
  type PlanPageDraft,
  type PlanWarning,
} from '/_102035_/l2/solution/plan/types.js';
import { ns5OntologyEntityView, type Ns5OntologyEntityViewItem } from '/_102035_/l2/solution/ontologyView.js';
import { ns5RuleIds } from '/_102035_/l2/solution/rulesView.js';
import {
  isNs5OntologyEntityV3,
  type Ns5AccessArtifact,
  type Ns5AccessGrant,
  type Ns5IntegrationArtifact,
  type Ns5JourneyArtifact,
  type Ns5JourneyGroup,
  type Ns5OntologyAnyEntity,
  type Ns5OntologyFieldsV3,
  type Ns5RulesAny,
  type Ns5WorkflowTask,
  type Ns5WorkflowsArtifact,
} from '/_102035_/l2/solution/types.js';

/** What the check reads of one module's L4. */
export interface L4PlanSources {
  access: Ns5AccessArtifact;
  rules: Ns5RulesAny;
  journeys: readonly Ns5JourneyArtifact[];
  entities: readonly Ns5OntologyAnyEntity[];
  workflows: Ns5WorkflowsArtifact;
  integration: Ns5IntegrationArtifact;
}

export type L4PlanIssueCode =
  // 1: everything cited is in the L4 (plus the shape of what is cited)
  | 'L4PLAN_UNKNOWN_ACTOR'
  | 'L4PLAN_UNKNOWN_ENTITY'
  | 'L4PLAN_UNKNOWN_FROM'
  | 'L4PLAN_UNKNOWN_FIELD'
  | 'L4PLAN_UNKNOWN_STEP'
  | 'L4PLAN_UNKNOWN_BASIS'
  | 'L4PLAN_DO_FROM'
  | 'L4PLAN_DUPLICATE_ID'
  | 'L4PLAN_ID_FORMAT'
  // 2
  | 'L4PLAN_ENTITY_NO_ACCESS'
  | 'L4PLAN_FIELD_DENIED'
  // 3, 4, 5
  | 'L4PLAN_INFORM_NOT_PERSON'
  | 'L4PLAN_TRANSITION_ACTOR'
  | 'L4PLAN_NO_PLACE'
  // 6
  | 'L4PLAN_UNANSWERED'
  | 'L4PLAN_ANSWER_SURPLUS'
  // 7
  | 'L4PLAN_SHOWS_WITHOUT_SEE'
  | 'L4PLAN_READS_SHORT'
  // the steps of an action, and the actors that come from them
  | 'L4PLAN_NO_STEP'
  | 'L4PLAN_STEP_ACTOR'
  | 'L4PLAN_PAGE_ACTORS'
  // the `settings` page, and what a page and an inform say
  | 'L4PLAN_SETTINGS_PAGE'
  | 'L4PLAN_WORK_JOURNEY'
  | 'L4PLAN_INFORM_WHAT'
  | 'L4PLAN_SEARCH_TEXT'
  | 'L4PLAN_EXPLAIN_EMPTY';

export interface L4PlanIssue extends PlanWarning {
  code: L4PlanIssueCode;
}

/** These go back to the model once; what is left after that is a warning, not a stop. */
export const L4_PLAN_WARN_AFTER_ONE_RETURN: ReadonlySet<L4PlanIssueCode> = new Set<L4PlanIssueCode>([
  'L4PLAN_NO_PLACE',
  // A search without the typed text must not stop a whole conversation.
  'L4PLAN_SEARCH_TEXT',
  // A journey of the work with no screen goes back to who draws the screens.
  'L4PLAN_WORK_JOURNEY',
]);

/**
 * These are only warnings: the model cannot correct them, so they do not go back at all. One put here is also
 * put in `L4_PLAN_WARN_AFTER_ONE_RETURN`, so it never stops a caller that does not read this set. None today.
 */
export const L4_PLAN_WARN_ONLY: ReadonlySet<L4PlanIssueCode> = new Set<L4PlanIssueCode>();

export interface BackendPlanCheckInput {
  frontend: string;
  /** Every page of the plan, the ready ones included: an answer to an action of any of them is expected. */
  pages: readonly PlanPageDraft[];
  answers: readonly PlanAnswer[];
}

/**
 * The entities a `from` brings: its own (a connection operation brings its `entityRefs`) and the ones those
 * records point to, one hop. Check 7 and `changedPlanActions` take this same answer, on both planners.
 */
export function planBroughtEntities(sources: L4PlanSources): (from: string) => string[] {
  const l4 = indexL4(sources);
  return from => broughtBy(l4, from);
}

/** `<Entity>.<capability>`: a writing capability is one that makes a record. */
export const PLAN_CREATING_FROM = /^[^.]+\.(create|register\.[A-Za-z]+)$/;

/** The frontend side: references, steps and actors, access, what the person informs, places, reads and settings. */
export function checkFrontendPlan(plan: FrontendPlanDraft, sources: L4PlanSources): L4PlanIssue[] {
  const l4 = indexL4(sources);
  const issues: L4PlanIssue[] = [];
  const pageIds = new Set<string>();
  const placed = new Set<string>();

  for (const page of plan.pages) {
    const at = `pages[${page.pageId}]`;
    if (pageIds.has(page.pageId)) {
      issues.push(issue('L4PLAN_DUPLICATE_ID', at, `pageId '${page.pageId}' is used twice. Give each page its own pageId.`));
    }
    pageIds.add(page.pageId);
    checkId('pageId', page.pageId, at, issues);
    checkActors(page.actors, at, l4, issues);
    checkExplain(page, at, issues);

    for (const shown of page.shows) {
      if (!l4.views.has(shown.entity)) {
        issues.push(issue('L4PLAN_UNKNOWN_ENTITY', at, `shows cites entity '${shown.entity}', which the L4 does not have. ${valid('Entities', [...l4.views.keys()])}`));
      }
      const readers = readersOf(page, shown.entity, l4);
      for (const field of shown.fields) {
        if (!checkField(field, `${at}.shows`, l4, issues)) continue;
        checkVisible(field, readers, `${at}.shows`, l4, issues);
      }
    }

    const actionIds = new Set<string>();
    for (const action of page.does) {
      const where = `${at}.does[${action.actionId}]`;
      if (actionIds.has(action.actionId)) {
        issues.push(issue('L4PLAN_DUPLICATE_ID', where, `actionId '${action.actionId}' is used twice in page '${page.pageId}'. Give each action its own actionId.`));
      }
      actionIds.add(action.actionId);
      checkId('actionId', action.actionId, where, issues);
      checkAction(action, actorsOf(action, l4), where, l4, issues);
      for (const ref of [...action.from, ...action.steps]) placed.add(ref);
      for (const ref of action.from) for (const step of l4.from.get(ref)?.usedBy ?? []) placed.add(step);
    }

    // The screen of a register does what its capabilities do; a transition still asks for its own place.
    for (const { entity } of page.registers ?? []) {
      if (!l4.registers.has(entity)) continue;
      for (const [ref, address] of l4.from) {
        if (!address.by && !address.usedBy && entityOf(ref) === entity) placed.add(ref);
      }
    }

    checkShownAreRead(page, at, l4, issues);
    checkPageActors(page, at, l4, issues);
  }

  checkPlaces(plan, placed, l4, issues);
  checkSettingsPage(plan.pages, l4, issues);
  // Only a module with register steps: an older one is read as before.
  if (l4.journeys.some(journey => journey.group === 'settings' && journey.business.steps.some(planRegisterKindOf))) {
    issues.push(...planWorkJourneyIssues(plan.pages, l4.journeys));
  }
  return issues;
}

/**
 * A journey of the work has its own screen: being only in Settings, or only behind a register, is not one (the
 * settings screens never cite its steps). `checkFrontendPlan` runs it on a module with register steps; who
 * checks a plan against an L4 without them calls it too.
 */
export function planWorkJourneyIssues(pages: readonly PlanPageDraft[], journeys: readonly Ns5JourneyArtifact[]): L4PlanIssue[] {
  const cited = new Set(pages.flatMap(page => page.does.flatMap(action => action.steps)));
  // The records that have a register step: keeping them is what Settings does.
  const registers = new Set(journeys.flatMap(journey => journey.business.steps
    .filter(step => planRegisterKindOf(step)).map(step => step.entity)));
  return journeys.flatMap(journey => {
    if (journey.group || !journey.business.steps.length) return [];
    // Work that only keeps registers asks for no screen of its own: Settings has it. One that only consults does.
    if (journey.business.steps.every(step => registers.has(step.entity))
      && journey.business.steps.some(step => step.kind === 'act' && (step.effect === 'create' || step.effect === 'update'))) return [];
    const steps = journey.business.steps.map(step => `${journey.journeyId}.${step.stepId}`);
    if (steps.some(step => cited.has(step))) return [];
    return [issue('L4PLAN_WORK_JOURNEY', `journeys.${journey.journeyId}`, `the journey '${journey.journeyId}' is work of the day and no page has an action of it. Give it a page in \`pages\`, or put an action of it on the page of that work. ${valid('Its steps', steps)}`)];
  });
}

/**
 * The backend side: the references of each answer, one answer for everything that asks for one, and the reads
 * that bring what the screen shows.
 */
export function checkBackendPlan(input: BackendPlanCheckInput, sources: L4PlanSources): L4PlanIssue[] {
  const l4 = indexL4(sources);
  const issues: L4PlanIssue[] = [];
  const expected = expectedAnswerIds(input, sources);
  const answered = new Set<string>();
  const onScreen = new Map(input.pages.flatMap(page => page.does.map((action): [string, [PlanPageDraft, PlanAction]] =>
    [planAnswerId(input.frontend, page.pageId, action.actionId), [page, action]])));

  for (const answer of input.answers) {
    const at = `answers[${answer.answerId}]`;
    if (!expected.has(answer.answerId)) {
      issues.push(issue('L4PLAN_ANSWER_SURPLUS', at, `Nothing asks for '${answer.answerId}': remove it or use the right answerId. ${valid('Answer ids', [...expected])}`));
    } else if (answered.has(answer.answerId)) {
      issues.push(issue('L4PLAN_ANSWER_SURPLUS', at, `'${answer.answerId}' is answered twice. Keep one answer.`));
    }
    answered.add(answer.answerId);
    checkBasis(answer.basis, at, l4, issues);
    for (const offer of answer.offers ?? []) checkBasis(offer.basis, `${at}.offers`, l4, issues);
    const placed = onScreen.get(answer.answerId);
    if (placed) checkReadsShown(answer, ...placed, l4, issues);
  }

  for (const id of expected) {
    if (answered.has(id)) continue;
    issues.push(issue('L4PLAN_UNANSWERED', `answers[${id}]`, `'${id}' has no answer. Add one answer with this answerId: can, canIf or cannot.`));
  }
  return issues;
}

interface FromAddress {
  /** The entity of a capability or transition; the `entityRefs` of a connection operation. */
  entityIds: readonly string[];
  writes: boolean;
  /** Present on a transition: who may move it. Empty when a process or the system owns it. */
  by?: readonly string[];
  /** Present on a connection operation: citing it places the journey steps that use it. */
  usedBy?: readonly string[];
}

/** A link whose key is on the record itself: reading the record says which record of `to` it points to. */
interface PointingLink {
  to: string;
  via: string;
}

/** `pageId` and `actionId` become part of an `answerId`, split by dots, and of a file name. */
const PLAN_ID = /^[a-z][A-Za-z0-9]*$/;

/** The two locate capabilities of the catalogue that receive what a person types. */
const TEXT_SEARCH_FROM = /^[^.]+\.locate\.by(Text|Name)$/;

interface PlaceNeeded {
  ref: string;
  kind: 'capability' | 'transition' | 'journey step';
}

interface L4Index {
  actors: string[];
  grants: readonly Ns5AccessGrant[];
  views: Map<string, Ns5OntologyEntityViewItem>;
  from: Map<string, FromAddress>;
  /** By entity, the records it points to. */
  links: Map<string, PointingLink[]>;
  journeys: readonly Ns5JourneyArtifact[];
  /** By `<journeyId>.<stepId>`: the group of its journey (absent on a business one) and its entity. */
  steps: Map<string, { group?: Ns5JourneyGroup; entity: string; register: boolean }>;
  needPlace: PlaceNeeded[];
  /** The screens of Settings the journeys ask for, with what each actor keeps. */
  settings: PlanSettingsPage[];
  /** By entity, the step of each register `planRegisters` builds. */
  registers: Map<string, string>;
  basis: Set<string>;
}

/** Which registers the L4 has does not depend on the screens: only their `pageId` does. */
function registerStepsOf(sources: L4PlanSources): Map<string, string> {
  if (!sources.journeys.some(journey => journey.group === 'settings' && journey.business.steps.some(planRegisterKindOf))) {
    return new Map();
  }
  const { registers } = planRegisters({ moduleName: sources.access.moduleName, sources });
  return new Map(registers.map(register => [register.entity, register.step]));
}

function indexL4(sources: L4PlanSources): L4Index {
  const l4: L4Index = {
    actors: sources.access.actors.map(actor => actor.actorId),
    grants: sources.access.grants,
    views: new Map(),
    from: new Map(),
    links: new Map(),
    journeys: sources.journeys,
    steps: new Map(),
    needPlace: [],
    settings: planSettingsPages(sources.journeys, sources.access.actors),
    registers: registerStepsOf(sources),
    basis: new Set(),
  };
  for (const entity of sources.entities) indexEntity(ns5OntologyEntityView(entity), l4);
  for (const journey of sources.journeys) indexJourney(journey, l4);
  indexOtherBasis(sources, l4);
  indexConnections(sources.integration, l4);
  return l4;
}

/**
 * An entity that lives outside the module has no capability of its own: what reads or writes it is the
 * operation the module calls, `<connectionId>.<operationId>`.
 */
function indexConnections(integration: Ns5IntegrationArtifact, l4: L4Index): void {
  for (const row of integration.connections ?? []) {
    if (row.direction !== 'call' || !row.effect || !row.entityRefs?.length) continue;
    l4.from.set(`${row.connectionId}.${row.operationId}`, {
      entityIds: row.entityRefs,
      writes: row.effect !== 'list' && row.effect !== 'read',
      usedBy: row.usedBy,
    });
  }
}

function indexEntity(view: Ns5OntologyEntityViewItem, l4: L4Index): void {
  const id = view.entityId;
  l4.views.set(id, view);
  for (const ref of view.fieldRefs) l4.basis.add(`ontology.${ref}`);
  // The refusal of a repeated value rests on it.
  if (view.uniqueKeys.length) l4.basis.add(`ontology.${id}.uniqueKeys`);

  const source = view.source;
  if (isNs5OntologyEntityV3(source)) {
    for (const capability of Object.keys(source.capabilities ?? {})) {
      l4.basis.add(`ontology.${id}.capabilities.${capability}`);
      if (capability === GENERIC_TRANSITION_CAPABILITY) continue;
      const writes = !isReadOnlyCapability(capability);
      l4.from.set(`${id}.${capability}`, { entityIds: [id], writes });
      if (writes) l4.needPlace.push({ ref: `${id}.${capability}`, kind: 'capability' });
    }
    const links: PointingLink[] = [];
    for (const [name, link] of Object.entries(source.relationships ?? {})) {
      l4.basis.add(`ontology.${id}.relationships.${name}`);
      // The side is told by `via`, never by `direction`: the key has to be on this record.
      const single = link.cardinality === 'N:1' || link.cardinality === '1:1';
      if (single && link.via?.startsWith(`${id}.`)) links.push({ to: link.to, via: link.via });
    }
    l4.links.set(id, links);
    for (const rule of source.rules ?? []) l4.basis.add(`ontology.${id}.rules.${rule}`);
  }

  for (const transition of view.transitions) {
    const ref = `${id}.${transition.transitionId}`;
    const by = Array.isArray(transition.by) ? transition.by : [];
    l4.basis.add(`ontology.${id}.transitions.${transition.transitionId}`);
    l4.from.set(ref, { entityIds: [id], writes: true, by });
    if (by.length) l4.needPlace.push({ ref, kind: 'transition' });
  }
}

/** An `about` journey only explains: it asks for no place. Business and settings ones do. */
function indexJourney(journey: Ns5JourneyArtifact, l4: L4Index): void {
  l4.basis.add(`journeys.${journey.journeyId}`);
  for (const step of journey.business.steps) {
    const ref = `${journey.journeyId}.${step.stepId}`;
    l4.steps.set(ref, { group: journey.group, entity: step.entity, register: !!planRegisterKindOf(step) });
    l4.basis.add(`journeys.${ref}`);
    if (journey.group !== 'about' && step.kind === 'act') l4.needPlace.push({ ref, kind: 'journey step' });
  }
}

function indexOtherBasis(sources: L4PlanSources, l4: L4Index): void {
  for (const ruleId of ns5RuleIds(sources.rules)) l4.basis.add(`rules.${ruleId}`);
  for (const grant of sources.access.grants) l4.basis.add(`access.${grant.grantId}`);
  for (const process of sources.workflows.processes) {
    l4.basis.add(`workflows.${process.processId}`);
    for (const task of process.tasks) l4.basis.add(`workflows.${process.processId}.${task.taskId}`);
    for (const fn of process.functions ?? []) l4.basis.add(`workflows.${process.processId}.${fn.functionId}`);
  }
  const integration = sources.integration;
  for (const row of integration.inbound) l4.basis.add(`integration.inbound.${row.id}`);
  for (const row of integration.outbound) l4.basis.add(`integration.outbound.${row.id}`);
  for (const row of integration.connections ?? []) l4.basis.add(`integration.connections.${row.connectionId}.${row.operationId}`);
  for (const row of integration.plugins) l4.basis.add(`integration.plugins.${row.pluginId}`);
  for (const row of integration.externalSystems ?? []) l4.basis.add(`integration.externalSystems.${row.id}`);
}

function checkId(name: 'pageId' | 'actionId', id: string, where: string, issues: L4PlanIssue[]): void {
  if (PLAN_ID.test(id)) return;
  issues.push(issue('L4PLAN_ID_FORMAT', where, `${name} '${id}' is not a valid id. Use lowerCamel in English, ${PLAN_ID.source}: a lowercase letter, then letters and digits only.`));
}

function checkActors(actors: readonly string[], where: string, l4: L4Index, issues: L4PlanIssue[]): void {
  for (const actor of actors) {
    if (l4.actors.includes(actor)) continue;
    issues.push(issue('L4PLAN_UNKNOWN_ACTOR', where, `actor '${actor}' is not in the access of the module. ${valid('Actors', l4.actors)}`));
  }
}

function checkBasis(basis: readonly string[], where: string, l4: L4Index, issues: L4PlanIssue[]): void {
  for (const ref of basis) {
    if (l4.basis.has(ref)) continue;
    issues.push(issue('L4PLAN_UNKNOWN_BASIS', where, `basis '${ref}' is not in the L4. ${basisHint(ref, l4)}`));
  }
}

/** See `planActionActors`. */
function actorsOf(action: PlanAction, l4: L4Index): string[] {
  return planActionActors(action.steps, l4.journeys);
}

/**
 * Who has a record of `entity` on the page: the actors of every `see` action that brings it, directly or through
 * a record that points to it.
 */
function readersOf(page: PlanPageDraft, entity: string, l4: L4Index): string[] {
  const readers = page.does.filter(action => action.kind === 'see'
    && action.from.some(ref => broughtBy(l4, ref).includes(entity)));
  return [...new Set(readers.flatMap(action => actorsOf(action, l4)))];
}

function checkAction(action: PlanAction, actors: readonly string[], where: string, l4: L4Index, issues: L4PlanIssue[]): void {
  const known = actors.filter(actor => l4.actors.includes(actor));
  const writing = (): string[] => [...l4.from].filter(([, address]) => address.writes).map(([ref]) => ref);

  const readable = (): string[] => [...l4.from].filter(([, address]) => !(address.usedBy && address.writes)).map(([ref]) => ref);

  const entities = new Map<string, readonly string[]>();
  for (const ref of action.from) {
    const address = l4.from.get(ref);
    if (!address) {
      const all = action.kind === 'do' ? writing() : readable();
      const near = all.filter(item => item.startsWith(`${entityOf(ref)}.`));
      issues.push(issue('L4PLAN_UNKNOWN_FROM', where, `from '${ref}' is not a capability or transition of the L4. ${valid('Valid from', near.length ? near : all)}`));
      continue;
    }
    if (action.kind === 'see' && address.usedBy && address.writes) {
      issues.push(issue('L4PLAN_UNKNOWN_FROM', where, `from '${ref}' writes in another system: a 'see' action cites a connection operation that lists or reads. ${valid('Valid from', readable())}`));
    }
    entities.set(address.entityIds.join(', '), address.entityIds);
    for (const actor of known) {
      if (address.by && !address.by.includes(actor)) {
        issues.push(issue('L4PLAN_TRANSITION_ACTOR', where, `'${ref}' cannot be done by '${actor}'. ${valid('Its `by` is', address.by)} Take the actor out of the action or cite another transition.`));
      }
    }
  }

  // A connection operation may name several entities: access to one of them opens it, and each field
  // shown or informed is still checked on its own entity.
  const opens = (actor: string, ids: readonly string[]): boolean => ids.some(id => grantsOn(l4, actor, id).length);
  for (const [label, ids] of entities) {
    for (const actor of known) {
      if (opens(actor, ids)) continue;
      const allowed = l4.actors.filter(item => opens(item, ids));
      issues.push(issue('L4PLAN_ENTITY_NO_ACCESS', where, `'${actor}' has no access to '${label}'. ${valid('Actors with access to it', allowed)}`));
    }
  }

  if (action.kind === 'do') {
    const only = action.from.length === 1 ? l4.from.get(action.from[0]) : undefined;
    if (action.from.length !== 1 || (only && !only.writes)) {
      const all = writing();
      const near = all.filter(item => action.from.some(ref => item.startsWith(`${entityOf(ref)}.`)));
      issues.push(issue('L4PLAN_DO_FROM', where, `a 'do' action cites exactly one writing capability or transition; it cites ${action.from.length ? action.from.join(', ') : 'nothing'}. ${valid('Writing ones', near.length ? near : all)}`));
    }
  }

  checkSteps(action, actors, where, l4, issues);
  checkSearchText(action, where, l4, issues);

  for (const field of action.order ?? []) {
    if (checkField(field, `${where}.order`, l4, issues)) checkVisible(field, actors, `${where}.order`, l4, issues);
  }

  const created = action.kind === 'do'
    ? action.from.filter(ref => l4.from.has(ref) && PLAN_CREATING_FROM.test(ref)).map(entityOf)
    : [];
  const informable = (view: Ns5OntologyEntityViewItem, path: string): boolean =>
    personTypes(view, path, isModuleLink(l4, created, path));

  for (const inform of action.informs) {
    if (Boolean(inform.field) === Boolean(inform.what?.trim())) {
      issues.push(issue('L4PLAN_INFORM_WHAT', `${where}.informs`, inform.field
        ? `'${inform.field}' came with a \`what\`: the field already says what it is. Leave \`what\` empty.`
        : 'an inform has neither `field` nor `what`. Cite the field, or leave `field` null and say in `what` what the person informs (a search text, a period).'));
    }
    if (!inform.field) continue;
    if (!checkField(inform.field, `${where}.informs`, l4, issues)) continue;
    checkVisible(inform.field, actors, `${where}.informs`, l4, issues);
    const view = l4.views.get(entityOf(inform.field));
    // Only a writing action: searching by a number the system gave is typing it to find, not filling it.
    if (action.kind === 'do' && view && !informable(view, inform.field)) {
      const typed = view.fieldRefs.filter(ref => ref !== view.entityId && informable(view, ref));
      issues.push(issue('L4PLAN_INFORM_NOT_PERSON', `${where}.informs`, `'${inform.field}' is calculated or filled by the system: the person does not inform it. ${valid('Fields a person fills', typed)}`));
    }
  }
}

/** A `see` that searches by text says what the person types: an inform with no field and a `what`. */
function checkSearchText(action: PlanAction, where: string, l4: L4Index, issues: L4PlanIssue[]): void {
  if (action.kind !== 'see' || !action.from.some(ref => l4.from.has(ref) && TEXT_SEARCH_FROM.test(ref))) return;
  if (action.informs.some(inform => !inform.field && inform.what?.trim())) return;
  issues.push(issue('L4PLAN_SEARCH_TEXT', `${where}.informs`, 'the action searches by text and no inform is what the person types. Add an inform with `field` null and `what` saying it, or take that search out of `from`.'));
}

/** An action has at least one step, and a `do` one step of each actor who does it. */
function checkSteps(action: PlanAction, actors: readonly string[], where: string, l4: L4Index, issues: L4PlanIssue[]): void {
  const all = [...l4.steps.keys()];
  if (!action.steps.length) {
    const entities = new Set(action.from.flatMap(ref => l4.from.get(ref)?.entityIds ?? []));
    const near = all.filter(ref => entities.has(l4.steps.get(ref)!.entity));
    issues.push(issue('L4PLAN_NO_STEP', where, `the action cites no journey step. Put in \`steps\` the step it ${action.kind === 'do' ? 'does' : 'serves'}, or take the action out and note what it was for. ${valid('Valid steps', near.length ? near : all)}`));
  }
  for (const step of action.steps) {
    if (l4.steps.has(step)) continue;
    const near = all.filter(item => item.startsWith(`${entityOf(step)}.`));
    issues.push(issue('L4PLAN_UNKNOWN_STEP', where, `step '${step}' is not in the journeys. ${valid('Valid steps', near.length ? near : all)}`));
  }
  if (action.kind !== 'do') return;
  for (const actor of actors) {
    const theirs = [...new Set(action.steps)].filter(step => planActionActors([step], l4.journeys).includes(actor));
    if (theirs.length < 2) continue;
    issues.push(issue('L4PLAN_STEP_ACTOR', where, `a 'do' action cites one step of each actor who does it; ${theirs.join(', ')} are all of '${actor}'. Keep one of them here and give each other one its own action.`));
  }
}

function checkExplain(page: PlanPageDraft, at: string, issues: L4PlanIssue[]): void {
  const empty = (['short', 'more'] as const).filter(key => !page.explain?.[key]?.trim());
  if (!empty.length) return;
  issues.push(issue('L4PLAN_EXPLAIN_EMPTY', `${at}.explain`, `${empty.map(key => `\`explain.${key}\``).join(' and ')} of page '${page.pageId}' cannot be empty: \`short\` says what the screen is for, \`more\` how it is used.`));
}

function registerStepsOn(page: PlanPageDraft, l4: L4Index): string[] {
  return (page.registers ?? []).flatMap(({ entity }) => l4.registers.get(entity) ?? []);
}

/** The actors of a page are the ones of its actions and registers, no more and no less. */
function checkPageActors(page: PlanPageDraft, at: string, l4: L4Index, issues: L4PlanIssue[]): void {
  // An action without a known step has no actor yet: its own issue goes back first.
  if (page.does.some(action => !action.steps.length || action.steps.some(step => !l4.steps.has(step)))) return;
  const doing = [...new Set([
    ...page.does.flatMap(action => actorsOf(action, l4)),
    ...planActionActors(registerStepsOn(page, l4), l4.journeys),
  ])];
  if (doing.every(actor => page.actors.includes(actor)) && page.actors.every(actor => doing.includes(actor))) return;
  issues.push(issue('L4PLAN_PAGE_ACTORS', `${at}.actors`, `\`actors\` of a page are the ones who do its actions (the actor of the journey of each step), no more and no less; it has ${page.actors.join(', ') || 'none'}. ${valid('Its actions are done by', doing)}`));
}

/**
 * Each actor with a settings journey has one screen of Settings, `settings` or `settings<Actor>`: the settings
 * steps are in the actions of those screens and in no other, no other step is in them, each one has the steps of
 * one actor (the one of its name), and each table that actor keeps has its row in `shows`. A register of the page
 * counts as its step; every register of the L4 is in one page, and only once, and there is no other. Which of the two ids
 * a screen takes is not checked here: it depends on what was ready (`planSettingsPages`).
 */
function checkSettingsPage(pages: readonly PlanPageDraft[], l4: L4Index, issues: L4PlanIssue[]): void {
  if (!l4.settings.length && !pages.some(page => page.registers?.length)) return;
  const report = (where: string, message: string): void => {
    issues.push(issue('L4PLAN_SETTINGS_PAGE', where, message));
  };
  const ids = new Set([PLAN_SETTINGS_PAGE_ID, ...l4.settings.map(row => planSettingsPageId(row.actorRef))]);
  const expected = l4.settings.map(row => `'${row.pageId}' of '${row.actorRef}'`).join(', ');
  const settingsSteps = (actorRef: string): string[] => [...l4.steps]
    .filter(([ref, step]) => step.group === 'settings' && planActionActors([ref], l4.journeys).includes(actorRef))
    .map(([ref]) => ref);
  const screens = new Map<string, string[]>();
  const kept = new Map<string, string[]>();
  for (const page of pages) {
    const inside = ids.has(page.pageId);
    for (const action of page.does) {
      const byCode = action.steps.filter(ref => l4.steps.get(ref)?.register);
      if (byCode.length) {
        report(`pages[${page.pageId}].does[${action.actionId}]`, `${byCode.join(', ')} is the step of a register: its screen is written by code, from \`registers\`. Take the step out of this action.`);
        continue;
      }
      const wrong = action.steps.filter(ref => {
        const step = l4.steps.get(ref);
        return step && (step.group === 'settings') !== inside;
      });
      if (!wrong.length) continue;
      report(`pages[${page.pageId}].does[${action.actionId}]`, inside
        ? `the \`${page.pageId}\` page only has the actions of the settings, and ${wrong.join(', ')} is not a settings step. Take the step out, or move the action to the page of that work.`
        : `${wrong.join(', ')} is a settings step: only an action of a settings page cites it, the one of its actor (${expected}). Move the action there, or take the step out of this one.`);
    }
    const at = `pages[${page.pageId}]`;
    for (const { entity } of page.registers ?? []) {
      if (l4.registers.has(entity)) kept.set(entity, [...(kept.get(entity) ?? []), page.pageId]);
      else report(`${at}.registers`, `the L4 has no register of '${entity}': take it out. ${valid('Registers', [...l4.registers.keys()])}`);
    }
    if (!inside) {
      if (page.registers?.length) report(`${at}.registers`, `only a settings page has registers. Move them to ${expected || 'one'}.`);
      continue;
    }

    const cited = [
      ...page.does.flatMap(action => action.steps).filter(ref => l4.steps.get(ref)?.group === 'settings'),
      ...registerStepsOn(page, l4),
    ];
    const actors = planActionActors(cited, l4.journeys);
    for (const actorRef of actors) screens.set(actorRef, [...(screens.get(actorRef) ?? []), page.pageId]);
    const split = l4.settings.filter(row => actors.includes(row.actorRef))
      .map(row => `'${planSettingsPageId(row.actorRef)}' for '${row.actorRef}'`);
    if (!actors.length) {
      report(at, `'${page.pageId}' is a settings page and no action of it cites a settings step. Put there the actions of one actor, or take the page out. ${valid('Settings pages', l4.settings.map(row => row.pageId))}`);
    } else if (actors.length > 1) {
      report(at, `'${page.pageId}' has settings of ${actors.join(', ')}: a settings page is of one actor. Make one page for each, ${split.join(', ')}, and move each action to the page of who does it.`);
    } else if (page.pageId !== PLAN_SETTINGS_PAGE_ID && page.pageId !== planSettingsPageId(actors[0])) {
      report(at, `'${page.pageId}' has the settings of '${actors[0]}', and its pageId names another actor. Use '${planSettingsPageId(actors[0])}'.`);
    }
    for (const row of l4.settings) {
      if (!actors.includes(row.actorRef)) continue;
      for (const entity of row.tables) {
        // The record of a register step is checked as a register, below.
        if (registerStepsKept(row.actorRef, l4).includes(entity)) continue;
        if (page.shows.some(shown => shown.entity === entity)) continue;
        report(`${at}.shows`, `the settings of '${row.actorRef}' keep '${entity}' and \`shows\` of the page '${page.pageId}' has no row for it. Add one, with the fields the person sees.`);
      }
    }
  }
  for (const [entity, step] of l4.registers) {
    const has = kept.get(entity) ?? [];
    if (has.length === 1) continue;
    const [actorRef] = planActionActors([step], l4.journeys);
    const pageId = l4.settings.find(row => row.actorRef === actorRef)?.pageId;
    report('pages', has.length
      ? `the register of '${entity}' is ${has.length} times, in ${has.join(', ')}: keep it once, in '${pageId}'.`
      : `no page has the register of '${entity}': put it in \`registers\` of '${pageId}', the settings page of '${actorRef}'.`);
  }
  for (const { actorRef, pageId } of l4.settings) {
    const has = screens.get(actorRef) ?? [];
    if (!has.length) {
      if (!asksForScreen(actorRef, l4)) continue;
      report('pages', `'${actorRef}' has settings journeys and no settings page of their own: there is no page with pageId '${pageId}' with their actions. Add that one page. ${valid('Settings steps', settingsSteps(actorRef))}`);
    } else if (has.length > 1) {
      report('pages', `the settings of '${actorRef}' are in ${has.length} pages, ${has.join(', ')}: each actor has one. Keep '${pageId}' and move the actions there.`);
    }
  }
}

/** The records of the register steps of an actor, the refused ones too. */
function registerStepsKept(actorRef: string, l4: L4Index): string[] {
  return l4.journeys
    .filter(journey => journey.group === 'settings' && journey.business.actorRef === actorRef)
    .flatMap(journey => journey.business.steps.filter(planRegisterKindOf).map(step => step.entity));
}

/** Not the one whose settings are only registers that did not fit the form: code writes no screen for them. */
function asksForScreen(actorRef: string, l4: L4Index): boolean {
  const journeys = l4.journeys.filter(journey => journey.group === 'settings' && journey.business.actorRef === actorRef);
  const steps = journeys.flatMap(journey => journey.business.steps);
  if (!steps.length || !steps.every(planRegisterKindOf) || journeys.some(journey => journey.tables?.length)) return true;
  return [...l4.registers.values()].some(step => planActionActors([step], l4.journeys).includes(actorRef));
}

/**
 * Every entity a page shows is brought by some `see` action of that page, directly or as a record that one it
 * reads points to: that is what loads it.
 */
function checkShownAreRead(page: PlanPageDraft, at: string, l4: L4Index, issues: L4PlanIssue[]): void {
  const read = new Set(page.does.filter(action => action.kind === 'see')
    .flatMap(action => action.from.flatMap(ref => broughtBy(l4, ref))));
  for (const entity of new Set(page.shows.map(shown => shown.entity))) {
    if (!l4.views.has(entity) || read.has(entity)) continue;
    const pointing = [...l4.links].flatMap(([id, links]) =>
      links.filter(link => link.to === entity && id !== entity).map(link => `${id} (by ${link.via})`));
    const reading = [...l4.from].filter(([ref, address]) => !address.writes && broughtBy(l4, ref).includes(entity)).map(([ref]) => ref);
    issues.push(issue('L4PLAN_SHOWS_WITHOUT_SEE', `${at}.shows`, `the page shows '${entity}' and no 'see' action of it brings it. Add a 'see' action that reads '${entity}', or one that reads a record that points to it, or stop showing it. ${valid('Records that point to it', pointing)} ${valid('Reading ones', reading)}`));
  }
}

/**
 * A `see` answered `can` or `canIf` has in `reads` an entity its page shows and its `from` brings when one of
 * these holds: it is of its own `from`; no other `see` of the page brings it by its own `from`; or it is how the
 * listed record is recognised, which another list may not have the record for. Otherwise, as with the record
 * that owns a list, another action of the page is enough.
 */
function checkReadsShown(answer: PlanAnswer, page: PlanPageDraft, action: PlanAction, l4: L4Index, issues: L4PlanIssue[]): void {
  if (action.kind !== 'see' || answer.answer === 'cannot') return;
  const ownOf = (item: PlanAction): string[] => item.from.flatMap(ref => l4.from.get(ref)?.entityIds ?? []);
  const own = ownOf(action);
  const brought = new Set(action.from.flatMap(ref => broughtBy(l4, ref)));
  const elsewhere = new Set(page.does.filter(item => item !== action && item.kind === 'see').flatMap(ownOf));
  const read = new Set(answer.reads.map(entityOf));
  for (const entity of new Set(page.shows.map(shown => shown.entity))) {
    if (!brought.has(entity) || read.has(entity)) continue;
    const recognised = own.find(id => (l4.links.get(id) ?? []).some(link =>
      link.to === entity && link.via === `${id}.${l4.views.get(id)?.displayField}`));
    if (!recognised && !own.includes(entity) && elsewhere.has(entity)) continue;
    const record = recognised
      ?? (own.includes(entity) ? entity : own.find(id => (l4.links.get(id) ?? []).some(link => link.to === entity)));
    issues.push(issue('L4PLAN_READS_SHORT', `answers[${answer.answerId}].reads`, `the page shows fields of '${entity}' and this action brings it with '${record}', but \`reads\` does not have it: without it the screen cannot show them. Add it to \`reads\` and say in \`does\` what it brings.`));
  }
}

/** See `planBroughtEntities`. */
function broughtBy(l4: L4Index, from: string): string[] {
  const own = l4.from.get(from)?.entityIds ?? [];
  // A link may point outside the module (a platform subtype): that is not an entity a page shows.
  const pointed = own.flatMap(id => (l4.links.get(id) ?? []).map(link => link.to)).filter(to => l4.views.has(to));
  return [...new Set([...own, ...pointed])];
}

function checkField(field: string, where: string, l4: L4Index, issues: L4PlanIssue[]): boolean {
  const view = l4.views.get(entityOf(field));
  if (view?.fieldRefs.includes(field)) return true;
  const options = view
    ? valid(`Fields of ${view.entityId}`, view.fieldRefs)
    : valid('Entities', [...l4.views.keys()]);
  issues.push(issue('L4PLAN_UNKNOWN_FIELD', where, `field '${field}' is not in the L4. ${options}`));
  return false;
}

function checkVisible(field: string, actors: readonly string[], where: string, l4: L4Index, issues: L4PlanIssue[]): void {
  const view = l4.views.get(entityOf(field));
  if (!view) return;
  for (const actor of actors) {
    if (!l4.actors.includes(actor) || sees(l4, actor, view, field)) continue;
    const visible = view.fieldRefs.filter(ref => sees(l4, actor, view, ref));
    issues.push(issue('L4PLAN_FIELD_DENIED', where, `the access denies '${field}' to '${actor}'. ${valid(`Fields of ${view.entityId} '${actor}' may see`, visible)}`));
  }
}

function grantsOn(l4: L4Index, actor: string, entityId: string): Ns5AccessGrant[] {
  return l4.grants.filter(grant => grant.actorRef === actor && grant.entityRefs.includes(entityId));
}

/**
 * Whether some grant of the actor shows `path`, and no part under it stays hidden. The identity of a record
 * is not withheld by an allow list. An actor who only has aggregates is stopped only by what is denied.
 */
function sees(l4: L4Index, actor: string, view: Ns5OntologyEntityViewItem, path: string): boolean {
  const grants = grantsOn(l4, actor, view.entityId);
  if (!grants.length) return false;
  const deniedBy = (grant: Ns5AccessGrant): string[] => grant.disclosure.deniedFields ?? [];
  const under = grants.flatMap(deniedBy).filter(item => item.startsWith(`${path}.`));
  if (grants.every(grant => grant.disclosure.mode === 'aggregateOnly')) {
    return !under.length && !grants.some(grant => deniedBy(grant).some(item => covers(item, path)));
  }
  const identity = path === `${view.entityId}.${view.idField}` || path === `${view.entityId}.version`;
  const shows = (grant: Ns5AccessGrant, ref: string): boolean => {
    if (deniedBy(grant).some(item => covers(item, ref))) return false;
    const { mode, allowedFields } = grant.disclosure;
    if (mode === 'fullRecord') return true;
    if (mode === 'aggregateOnly') return false;
    return identity || !allowedFields?.length || allowedFields.some(item => covers(item, ref));
  };
  return grants.some(grant => shows(grant, path)) && under.every(item => grants.some(grant => shows(grant, item)));
}

/** Whether `path` points from one of the `created` records to a record of a table of the module. */
function isModuleLink(l4: L4Index, created: readonly string[], path: string): boolean {
  return created.some(id => (l4.links.get(id) ?? []).some(link =>
    link.via === path && l4.views.get(link.to)?.source.kind === 'entity'));
}

/**
 * False for what the engine calculates or the platform or module fills. Picking a record by its id is typing.
 * With `moduleLink` the mark `module` does not stop it: who creates the record may say which one it points to.
 */
function personTypes(view: Ns5OntologyEntityViewItem, path: string, moduleLink: boolean): boolean {
  if (path === `${view.entityId}.${view.idField}`) return true;
  const segments = path.split('.').slice(1);
  const source = view.source;
  // v2 has no per-field mark: its `details` are the calculated values.
  if (!isNs5OntologyEntityV3(source)) return segments[0] !== 'details';
  let fields: Ns5OntologyFieldsV3 | undefined = source.record.fields;
  for (const segment of segments) {
    const field: Ns5OntologyFieldsV3[string] | undefined = fields?.[segment];
    if (!field) return true;
    if (field.derived === true) return false;
    if (field.filledBy !== undefined && !(moduleLink && field.filledBy === 'module')) return false;
    fields = field.fields;
  }
  return true;
}

function checkPlaces(plan: FrontendPlanDraft, placed: ReadonlySet<string>, l4: L4Index, issues: L4PlanIssue[]): void {
  const reasons = new Map<string, string>();
  for (const row of plan.withoutScreen) {
    reasons.set(row.from, row.why.trim());
    if (l4.from.has(row.from) || l4.steps.has(row.from)) continue;
    issues.push(issue('L4PLAN_UNKNOWN_FROM', `withoutScreen[${row.from}]`, `from '${row.from}' is not a capability, transition or journey step of the L4. ${valid('What needs a place', l4.needPlace.map(item => item.ref))}`));
  }
  for (const { ref, kind } of l4.needPlace) {
    if (placed.has(ref) || reasons.get(ref)) continue;
    const list = kind === 'journey step' ? '`steps`' : '`from`';
    issues.push(issue('L4PLAN_NO_PLACE', ref, `${kind} '${ref}' has no place. Put it in the ${list} of the action that does it, or list it in withoutScreen with the reason.`));
  }
}

/**
 * The process tasks the backend runs: a `human` one is answered by its screen, a `wait` does nothing.
 * A process function asks too, unless it `receives`: then the arrival of that operation is what is answered.
 */
const ANSWERED_TASK_KINDS: ReadonlySet<Ns5WorkflowTask['kind']> = new Set<Ns5WorkflowTask['kind']>(['mechanical', 'llm', 'alert']);

function expectedAnswerIds(input: BackendPlanCheckInput, sources: L4PlanSources): Set<string> {
  const ids = new Set<string>();
  for (const page of input.pages) {
    for (const action of page.does) ids.add(planAnswerId(input.frontend, page.pageId, action.actionId));
  }
  const integration = sources.integration;
  for (const row of integration.outbound) ids.add(`event.${row.id}`);
  for (const row of integration.inbound) ids.add(`arrival.${row.id}`);
  for (const row of integration.connections ?? []) {
    if (row.direction === 'serve') ids.add(`arrival.${row.connectionId}.${row.operationId}`);
  }
  for (const process of sources.workflows.processes) {
    for (const task of process.tasks) {
      if (ANSWERED_TASK_KINDS.has(task.kind)) ids.add(`process.${process.processId}.${task.taskId}`);
    }
    for (const fn of process.functions ?? []) {
      if (!fn.receives) ids.add(`process.${process.processId}.${fn.functionId}`);
    }
  }
  return ids;
}

/** The valid places next to the wrong one: same file, then same entity, journey or process. */
function basisHint(basis: string, l4: L4Index): string {
  const all = [...l4.basis];
  const [file, owner] = basis.split('.');
  const same = all.filter(item => item.startsWith(`${file}.`));
  if (!same.length) return 'A basis starts with journeys., ontology., rules., access., workflows. or integration.';
  const near = owner ? same.filter(item => item === `${file}.${owner}` || item.startsWith(`${file}.${owner}.`)) : [];
  if (near.length) return valid('Valid basis', near);
  const owners = [...new Set(same.map(item => item.split('.').slice(0, 2).join('.')))];
  return valid('Valid basis start with', owners);
}

function entityOf(ref: string): string {
  return ref.split('.')[0];
}

function covers(item: string, path: string): boolean {
  return item === path || path.startsWith(`${item}.`);
}

function valid(label: string, values: readonly string[]): string {
  return `${label}: ${values.length ? values.join(', ') : 'none'}.`;
}

function issue(code: L4PlanIssueCode, where: string, message: string): L4PlanIssue {
  return { code, where, message };
}
