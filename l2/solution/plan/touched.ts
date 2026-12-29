/// <mls fileReference="_102035_/l2/solution/plan/touched.ts" enhancement="_blank"/>

/**
 * Who of a plan a change of the L4 reaches, one rule for both planners. PURE: no `mls.*`, no I/O.
 * An item cites entities and places (in the form of a `basis`). A change of an entity reaches by the entity;
 * one of a journey, process or integration reaches only by the place. `title`, `icon` and `artifact` never do.
 * A changed or removed rule reaches only by the place `rules.<id>`. A new rule also reaches by the entity when
 * `newRuleByEntity` is set, which is the default (who is choosing what to ask again). An entity whose only change
 * is the `rules` list reaches as those rules entering and leaving. A field reaches an item that names the fields
 * it shows, asks or orders only by those fields (the same one, or one inside the other); an item that names none
 * is still reached by the entity. Two more changes reach less than the entity: a grant, only what its actor does;
 * an entity where only the phrase of a reading changed, only who cites that reading. In doubt, the wider rule.
 */

import { isCitedReadCapability } from '/_102035_/l2/solution/plan/capabilities.js';
import type { L4PlanSources } from '/_102035_/l2/solution/plan/check.js';
import type { PlanAction, PlanAnswer, PlanPageDraft, PlanTable } from '/_102035_/l2/solution/plan/types.js';
import { L4_TEXT_ATTRIBUTES, type L4DiffItem, type L4DiffKind } from '/_102035_/l2/solution/poolPlan.js';
import { isNs5OntologyEntityV3 } from '/_102035_/l2/solution/types.js';

export interface PlanCites {
  entities: string[];
  /** `journeys.`, `ontology.`, `rules.`, `access.`, `workflows.` or `integration.` plus the place. */
  places: string[];
  /**
   * Who does the item: a grant of another actor does not reach it by the entity. Empty is nobody (a table);
   * absent is not known (an event, an arrival, a process), and then every grant of an entity it cites reaches it.
   */
  actors?: string[];
  /**
   * Fields the item shows, asks or orders: only these reach it. Absent when it names none, and then a field change
   * still reaches by the entity.
   */
  fields?: string[];
}

const PLACE_PREFIX: Partial<Record<L4DiffKind, string>> = {
  rule: 'rules.',
  grant: 'access.',
  journey: 'journeys.',
  step: 'journeys.',
  process: 'workflows.',
  task: 'workflows.',
  inbound: 'integration.inbound.',
  outbound: 'integration.outbound.',
  connection: 'integration.connections.',
  plugin: 'integration.plugins.',
  externalSystem: 'integration.externalSystems.',
};

/** `description` is source: only these two change nothing of what a plan decided. */
const PRESENTATION: ReadonlySet<string> = new Set(L4_TEXT_ATTRIBUTES.filter(key => key !== 'description'));

const WHY_SEPARATOR = '; ';

/** `rules` are the ones the screen's contract cites. Each becomes the place `rules.<id>`. */
export function planPageCites(page: PlanPageDraft, rules: readonly string[] = []): PlanCites {
  const from = fromCites(page.does.flatMap(action => action.from));
  return cites(
    [
      ...page.shows.flatMap(shown => [shown.entity, ...shown.fields.map(head)]),
      ...page.does.flatMap(action => action.informs.flatMap(inform => inform.field ? [head(inform.field)] : [])),
      ...page.does.flatMap(action => (action.order ?? []).map(head)),
      ...from.entities,
    ],
    [
      ...page.does.flatMap(action => action.steps.map(step => `journeys.${step}`)),
      ...from.places,
      ...rules.map(id => `rules.${id}`),
    ],
    [
      ...page.shows.flatMap(shown => shown.fields),
      ...page.does.flatMap(action => action.informs.flatMap(inform => inform.field ? [inform.field] : [])),
      ...page.does.flatMap(action => action.order ?? []),
    ],
  );
}

/**
 * Fields the action asks and orders, and, on a `see`, the ones its page shows of the entities its `from` brings.
 * `entitiesOf` is `planBroughtEntities`, the same one `changedPlanActions` takes. No field twice.
 */
export function planActionFields(
  page: PlanPageDraft,
  action: PlanAction,
  entitiesOf: (from: string) => readonly string[],
): string[] {
  const shown = action.kind === 'see'
    ? action.from.flatMap(entitiesOf).flatMap(entity => page.shows.filter(row => row.entity === entity).flatMap(row => row.fields))
    : [];
  const asked = action.informs.flatMap(inform => inform.field ? [inform.field] : []);
  return [...new Set([...asked, ...(action.order ?? []), ...shown])];
}

/**
 * `from` is the one of the action it answers: a `cannot` may read and write nothing.
 * `fields`, when passed, are the ones the action names. The result then also names the fields the `basis` cites
 * (`ontology.<Entity>.<path>`, not `capabilities` or `transitions`) and the `writes` as written: a whole entity
 * reaches any field of it. `reads` stay out. Without `fields`, the result is the one of before, same keys.
 */
export function planAnswerCites(
  answer: PlanAnswer,
  from: readonly string[] = [],
  actors?: readonly string[],
  fields?: readonly string[],
): PlanCites {
  const action = fromCites(from);
  const cited = cites(
    [
      ...[...answer.reads, ...answer.writes].map(head),
      ...answer.basis.filter(ref => ref.startsWith('ontology.')).map(ref => ref.split('.')[1]),
      ...action.entities,
    ],
    [...answer.basis, ...action.places],
    fields && [...fields, ...basisFields(answer.basis), ...answer.writes],
  );
  return actors ? { ...cited, actors: [...actors] } : cited;
}

export function planTableCites(table: PlanTable): PlanCites {
  // No access changes a table.
  return { ...cites([table.entity], []), actors: [] };
}

/**
 * The reasons, one per change that reaches the item; empty when none does. `sources` is the NEW L4.
 * `newRuleByEntity` (default) is who is choosing what to ask again. Task assembly passes false.
 */
export function planTouchedBy(
  item: PlanCites,
  changes: readonly L4DiffItem[],
  sources: L4PlanSources,
  newRuleByEntity = true,
): string[] {
  const entities = new Set(item.entities);
  return changes.flatMap(change => rulesOnly(change) ?? [change])
    .filter(change => reaches(item, change, sources, entities, newRuleByEntity))
    .map(change => `${change.op} ${change.changeId}`);
}

function reaches(
  item: PlanCites,
  change: L4DiffItem,
  sources: L4PlanSources,
  entities: ReadonlySet<string>,
  newRuleByEntity: boolean,
): boolean {
  if (change.kind === 'artifact' || onlyPresentation(change)) return false;
  const prefix = PLACE_PREFIX[change.kind];
  if (prefix) {
    const id = change.changeId.slice(change.kind.length + 1);
    // The comparison writes a step as `<journey>/<step>`.
    const place = prefix + (change.kind === 'step' ? id.replace('/', '.') : id);
    if (item.places.some(cited => overlaps(cited, place))) return true;
  }
  if (change.kind === 'rule') {
    return change.op === 'added' && newRuleByEntity && changedEntities(change, sources).some(entity => entities.has(entity));
  }
  if (change.kind === 'field' && item.fields) {
    const path = change.changeId.slice('field:'.length);
    return item.fields.some(cited => overlaps(cited, path));
  }
  if (change.kind === 'grant' && item.actors) {
    // A change that names no actor does not say who to leave out: the entity rule decides.
    const actors = grantActors(change);
    if (actors.length && !actors.some(actor => item.actors?.includes(actor))) return false;
  }
  const readings = changedReadings(change);
  if (readings) {
    // `ontology.` is how a `basis` writes it; the bare form is the `from` of the action.
    return readings.some(id => item.places.includes(`ontology.${change.entity}.capabilities.${id}`)
      || item.places.includes(`${change.entity}.${id}`));
  }
  return changedEntities(change, sources).some(entity => entities.has(entity));
}

/** An entity change that is only the `rules` list, as the rules that entered and the ones that left. */
function rulesOnly(change: L4DiffItem): L4DiffItem[] | undefined {
  if (change.kind !== 'entity' || change.op !== 'changed') return undefined;
  const before = asRecord(change.before);
  const after = asRecord(change.after);
  if (!before || !after) return undefined;
  const beforeRules = asRuleIds(before.rules);
  const afterRules = asRuleIds(after.rules);
  if (!beforeRules || !afterRules) return undefined;
  const { rules: _beforeRules, ...beforeRest } = before;
  const { rules: _afterRules, ...afterRest } = after;
  if (canonical(beforeRest) !== canonical(afterRest)) return undefined;
  const added = afterRules.filter(id => !beforeRules.includes(id));
  const removed = beforeRules.filter(id => !afterRules.includes(id));
  if (!added.length && !removed.length) return undefined;
  return [
    ...added.map(id => ruleItem(change, id, 'added')),
    ...removed.map(id => ruleItem(change, id, 'removed')),
  ];
}

function ruleItem(change: L4DiffItem, ruleId: string, op: 'added' | 'removed'): L4DiffItem {
  return { ...change, changeId: `rule:${ruleId}`, kind: 'rule', op };
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function asRuleIds(value: unknown): string[] | undefined {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some(id => typeof id !== 'string')) return undefined;
  return value;
}

function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, node: unknown) => (
    node && typeof node === 'object' && !Array.isArray(node)
      ? Object.fromEntries(Object.entries(node as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)))
      : node
  ));
}

/** The `why` of a mark: the reasons given, none repeated. An earlier `why` may come in as one of them. */
export function planWhy(reasons: readonly (string | undefined)[]): string {
  return [...new Set(reasons.flatMap(reason => (reason ?? '').split(WHY_SEPARATOR)).map(part => part.trim()))]
    .filter(Boolean)
    .join(WHY_SEPARATOR);
}

/** The entities a change is of. Journeys, processes and integration have none: they reach by the place. */
function changedEntities(change: L4DiffItem, sources: L4PlanSources): string[] {
  if (change.kind === 'entity' || change.kind === 'field' || change.kind === 'transition') return [change.entity];
  if (change.kind === 'grant') {
    return [change.before, change.after].flatMap(side => (side as { entityRefs?: string[] } | undefined)?.entityRefs ?? []);
  }
  if (change.kind !== 'rule') return [];
  return planRuleCiters(change.changeId.slice('rule:'.length), sources);
}

/** The entities that cite a rule, in their `rules` or in a transition. */
export function planRuleCiters(ruleId: string, sources: L4PlanSources): string[] {
  return sources.entities
    .filter(entity => (isNs5OntologyEntityV3(entity) && (entity.rules ?? []).includes(ruleId))
      || (entity.transitions ?? []).some(transition => transition.ruleRefs?.includes(ruleId)))
    .map(entity => entity.entityId);
}

/** The actor of the grant before and now. */
function grantActors(change: L4DiffItem): string[] {
  return [change.before, change.after].flatMap(side => (side as { actorRef?: string } | undefined)?.actorRef ?? []);
}

/**
 * The capabilities of a changed entity whose phrase is the whole change, all of them readings a plan cites.
 * `undefined` for any other change: one added or removed, another kind of capability, or anything else of the entity.
 */
function changedReadings(change: L4DiffItem): string[] | undefined {
  if (change.kind !== 'entity' || change.op !== 'changed') return undefined;
  const sides = [change.before, change.after] as ({ capabilities?: Record<string, string> } | undefined)[];
  const [before, after] = sides.map(side => side?.capabilities);
  if (!before || !after) return undefined;
  const [rest, restNow] = sides.map(side => withoutPresentation({ ...side, capabilities: undefined }));
  if (rest !== restNow) return undefined;
  const ids = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(id => before[id] !== after[id]);
  const safe = ids.every(id => id in before && id in after && isCitedReadCapability(id));
  return ids.length && safe ? ids : undefined;
}

/** A change of `title` or `icon` alone: it changes nothing of what a plan decided. */
export function onlyPresentation(change: L4DiffItem): boolean {
  return change.op === 'changed' && withoutPresentation(change.before) === withoutPresentation(change.after);
}

function withoutPresentation(value: unknown): string {
  return JSON.stringify(value, (key, node: unknown) => {
    if (PRESENTATION.has(key)) return undefined;
    return node && typeof node === 'object' && !Array.isArray(node)
      ? Object.fromEntries(Object.entries(node).sort(([a], [b]) => a.localeCompare(b)))
      : node;
  });
}

/** `<Entity>.<capability>` or `<connectionId>.<operationId>`: the two never share a name, so both are cited. */
function fromCites(from: readonly string[]): PlanCites {
  return { entities: from.map(head), places: from.flatMap(ref => [ref, `integration.connections.${ref}`]) };
}

function cites(entities: readonly string[], places: readonly string[], fields?: readonly string[]): PlanCites {
  return {
    entities: [...new Set(entities)],
    places: [...new Set(places)],
    ...(fields?.length ? { fields: [...new Set(fields)] } : {}),
  };
}

/** The same place, or one inside the other. */
function overlaps(a: string, b: string): boolean {
  return a === b || a.startsWith(`${b}.`) || b.startsWith(`${a}.`);
}

function head(ref: string): string {
  return ref.split('.')[0];
}

/** `ontology.<Entity>.<path>`, leaving out `capabilities` and `transitions`. */
function basisFields(basis: readonly string[]): string[] {
  return basis.flatMap(ref => {
    if (!ref.startsWith('ontology.')) return [];
    const rest = ref.slice('ontology.'.length);
    const path = rest.slice(rest.indexOf('.') + 1);
    if (!rest.includes('.') || path === 'capabilities' || path.startsWith('capabilities.') || path === 'transitions' || path.startsWith('transitions.')) return [];
    return [rest];
  });
}
