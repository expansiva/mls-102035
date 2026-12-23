/// <mls fileReference="_102035_/l2/solution/plan/check.ts" enhancement="_blank"/>

/**
 * What code checks on a proposed plan before it becomes a `tobe_` file. PURE: the L4 comes in as objects.
 * Every issue says what is wrong and what would be valid, ready to go back to the model. Nothing is cut or
 * completed. Both sides are checked on the WHOLE plan (see `effectiveFrontend` / `effectiveBackend`).
 */

import {
  GENERIC_TRANSITION_CAPABILITY,
  isReadOnlyCapability,
} from '/_102035_/l2/solution/plan/capabilities.js';
import {
  planAnswerId,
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
  // 8
  | 'L4PLAN_UNKNOWN_HELP'
  | 'L4PLAN_HELP_MISSING'
  | 'L4PLAN_HELP_REPEATED'
  | 'L4PLAN_HELP_ACTOR'
  | 'L4PLAN_HELP_NO_SCREEN';

export interface L4PlanIssue extends PlanWarning {
  code: L4PlanIssueCode;
}

/** These go back to the model once; what is left after that is a warning, not a stop. */
export const L4_PLAN_WARN_AFTER_ONE_RETURN: ReadonlySet<L4PlanIssueCode> = new Set<L4PlanIssueCode>([
  'L4PLAN_NO_PLACE',
  'L4PLAN_HELP_MISSING',
  'L4PLAN_HELP_REPEATED',
  'L4PLAN_HELP_ACTOR',
  'L4PLAN_HELP_NO_SCREEN',
]);

/**
 * These are only warnings: the model cannot correct them, so they do not go back at all. They are also in
 * `L4_PLAN_WARN_AFTER_ONE_RETURN`, so they never stop a caller that does not read this set.
 */
export const L4_PLAN_WARN_ONLY: ReadonlySet<L4PlanIssueCode> = new Set<L4PlanIssueCode>(['L4PLAN_HELP_NO_SCREEN']);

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

/** The frontend side: references, access, what the person informs, transition actors, places, reads and help. */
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

    for (const shown of page.shows) {
      if (!l4.views.has(shown.entity)) {
        issues.push(issue('L4PLAN_UNKNOWN_ENTITY', at, `shows cites entity '${shown.entity}', which the L4 does not have. ${valid('Entities', [...l4.views.keys()])}`));
      }
      for (const field of shown.fields) {
        if (!checkField(field, `${at}.shows`, l4, issues)) continue;
        checkVisible(field, page.actors, `${at}.shows`, l4, issues);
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
      // The form no longer has the actors of an action: without them it is done by the ones of its page.
      // l4_p4_444 s2 reads who does it from its steps (`planActionActors`).
      const own = actorsCarried(action);
      checkAction(action, own.length ? own : page.actors, where, l4, issues);
      for (const ref of [...action.from, ...action.steps]) placed.add(ref);
      for (const ref of action.from) for (const step of l4.from.get(ref)?.usedBy ?? []) placed.add(step);
    }

    checkShownAreRead(page, at, l4, issues);
  }

  checkPlaces(plan, placed, l4, issues);
  checkHelp(plan.pages, l4, issues);
  return issues;
}

/** The backend side: the references of each answer, and one answer for everything that asks for one. */
export function checkBackendPlan(input: BackendPlanCheckInput, sources: L4PlanSources): L4PlanIssue[] {
  const l4 = indexL4(sources);
  const issues: L4PlanIssue[] = [];
  const expected = expectedAnswerIds(input, sources);
  const answered = new Set<string>();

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
  steps: Set<string>;
  needPlace: PlaceNeeded[];
  /** The onboarding journeys, each to be shown on one page its actor uses. */
  help: { journeyId: string; actor: string }[];
  basis: Set<string>;
}

function indexL4(sources: L4PlanSources): L4Index {
  const l4: L4Index = {
    actors: sources.access.actors.map(actor => actor.actorId),
    grants: sources.access.grants,
    views: new Map(),
    from: new Map(),
    links: new Map(),
    steps: new Set(),
    needPlace: [],
    help: [],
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

function indexJourney(journey: Ns5JourneyArtifact, l4: L4Index): void {
  l4.basis.add(`journeys.${journey.journeyId}`);
  const business = !isGettingStarted(journey);
  if (!business) l4.help.push({ journeyId: journey.journeyId, actor: journey.business.actorRef });
  for (const step of journey.business.steps) {
    const ref = `${journey.journeyId}.${step.stepId}`;
    l4.steps.add(ref);
    l4.basis.add(`journeys.${ref}`);
    if (business && step.kind === 'act') l4.needPlace.push({ ref, kind: 'journey step' });
  }
}

/**
 * An onboarding journey (`gettingStarted…`: one entity, explanations and at most its creation at the end)
 * is help, not business. `aboutModule` only explains, so it has no `act` step to leave out.
 */
function isGettingStarted(journey: Ns5JourneyArtifact): boolean {
  if (!journey.journeyId.startsWith('gettingStarted')) return false;
  const steps = journey.business.steps;
  if (new Set(steps.map(step => step.entity)).size !== 1) return false;
  if (!steps.some(step => step.kind === 'explain')) return false;
  const rest = steps.filter(step => step.kind !== 'explain');
  if (!rest.length) return true;
  return rest.length === 1 && rest[0] === steps[steps.length - 1] && rest[0].kind === 'act' && rest[0].effect === 'create';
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

function checkAction(action: PlanAction, actors: readonly string[], where: string, l4: L4Index, issues: L4PlanIssue[]): void {
  checkActors(actorsCarried(action), where, l4, issues);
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

  for (const step of action.steps) {
    if (l4.steps.has(step)) continue;
    const near = [...l4.steps].filter(item => item.startsWith(`${entityOf(step)}.`));
    issues.push(issue('L4PLAN_UNKNOWN_STEP', where, `step '${step}' is not in the journeys. ${valid('Valid steps', near.length ? near : [...l4.steps])}`));
  }

  for (const inform of action.informs) {
    if (inform.field === null) continue;
    if (!checkField(inform.field, `${where}.informs`, l4, issues)) continue;
    checkVisible(inform.field, actors, `${where}.informs`, l4, issues);
    const view = l4.views.get(entityOf(inform.field));
    // Only a writing action: searching by a number the system gave is typing it to find, not filling it.
    if (action.kind === 'do' && view && !personTypes(view, inform.field)) {
      const typed = view.fieldRefs.filter(ref => ref !== view.entityId && personTypes(view, ref));
      issues.push(issue('L4PLAN_INFORM_NOT_PERSON', `${where}.informs`, `'${inform.field}' is calculated or filled by the system: the person does not inform it. ${valid('Fields a person fills', typed)}`));
    }
  }
}

function actorsCarried(action: PlanAction): readonly string[] {
  return (action as PlanAction & { actors?: string[] }).actors ?? [];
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

/** False for what the engine calculates or the platform or module fills. Picking a record by its id is typing. */
function personTypes(view: Ns5OntologyEntityViewItem, path: string): boolean {
  if (path === `${view.entityId}.${view.idField}`) return true;
  const segments = path.split('.').slice(1);
  const source = view.source;
  // v2 has no per-field mark: its `details` are the calculated values.
  if (!isNs5OntologyEntityV3(source)) return segments[0] !== 'details';
  let fields: Ns5OntologyFieldsV3 | undefined = source.record.fields;
  for (const segment of segments) {
    const field: Ns5OntologyFieldsV3[string] | undefined = fields?.[segment];
    if (!field) return true;
    if (field.derived === true || field.filledBy !== undefined) return false;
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
 * Each onboarding journey is in the `help` of one page, and of one only, that its actor uses; nothing else
 * goes in `help`. With no page of the actor there is nowhere to put it: that is only a warning.
 */
function checkHelp(pages: readonly PlanPageDraft[], l4: L4Index, issues: L4PlanIssue[]): void {
  const known = l4.help.map(row => row.journeyId);
  // The form no longer has `help`: a page shows none. Check 8 leaves with l4_p4_444 s2.
  const helpOf = (page: PlanPageDraft): readonly string[] => (page as PlanPageDraft & { help?: string[] }).help ?? [];
  for (const page of pages) {
    for (const id of helpOf(page)) {
      if (known.includes(id)) continue;
      issues.push(issue('L4PLAN_UNKNOWN_HELP', `pages[${page.pageId}].help`, `help '${id}' is not an onboarding journey of the module. ${valid('Valid help', known)}`));
    }
  }
  for (const { journeyId, actor } of l4.help) {
    const listing = pages.flatMap(page => helpOf(page).filter(id => id === journeyId).map(() => page));
    const usable = pages.filter(page => page.actors.includes(actor)).map(page => page.pageId);
    const where = `help[${journeyId}]`;
    if (listing.length > 1) {
      issues.push(issue('L4PLAN_HELP_REPEATED', where, `'${journeyId}' is in the \`help\` of ${listing.map(page => page.pageId).join(', ')}: keep it once, on one page. ${valid(`Pages of '${actor}'`, usable)}`));
    }
    for (const page of new Set(listing)) {
      if (page.actors.includes(actor)) continue;
      const fix = usable.length ? 'Move it to one of them.' : 'Take it out of `help`.';
      issues.push(issue('L4PLAN_HELP_ACTOR', `pages[${page.pageId}].help[${journeyId}]`, `'${journeyId}' is the help of '${actor}', who does not use page '${page.pageId}'. ${valid(`Pages of '${actor}'`, usable)} ${fix}`));
    }
    if (listing.length) continue;
    if (usable.length) {
      issues.push(issue('L4PLAN_HELP_MISSING', where, `the onboarding journey '${journeyId}' of '${actor}' is in no page's \`help\`. Put it in the \`help\` of one page of this actor. ${valid(`Pages of '${actor}'`, usable)}`));
    } else {
      issues.push(issue('L4PLAN_HELP_NO_SCREEN', where, `'${actor}' uses no page, so the onboarding journey '${journeyId}' has nowhere to show.`));
    }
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
