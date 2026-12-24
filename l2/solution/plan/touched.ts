/// <mls fileReference="_102035_/l2/solution/plan/touched.ts" enhancement="_blank"/>

/**
 * Who of a plan a change of the L4 reaches, one rule for both planners. PURE: no `mls.*`, no I/O.
 * An item cites entities and places (in the form of a `basis`). A change of an entity reaches by the entity;
 * one of a journey, process or integration reaches only by the place. `title`, `icon` and `artifact` never do.
 * Two changes reach less than the entity: a grant, only what its actor does; an entity where only the phrase of
 * a reading changed, only who cites that reading. In doubt, the wider rule.
 */

import { isCitedReadCapability } from '/_102035_/l2/solution/plan/capabilities.js';
import type { L4PlanSources } from '/_102035_/l2/solution/plan/check.js';
import type { PlanAnswer, PlanPageDraft, PlanTable } from '/_102035_/l2/solution/plan/types.js';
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

export function planPageCites(page: PlanPageDraft): PlanCites {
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
    ],
  );
}

/** `from` is the one of the action it answers: a `cannot` may read and write nothing. */
export function planAnswerCites(answer: PlanAnswer, from: readonly string[] = [], actors?: readonly string[]): PlanCites {
  const action = fromCites(from);
  const cited = cites(
    [
      ...[...answer.reads, ...answer.writes].map(head),
      ...answer.basis.filter(ref => ref.startsWith('ontology.')).map(ref => ref.split('.')[1]),
      ...action.entities,
    ],
    [...answer.basis, ...action.places],
  );
  return actors ? { ...cited, actors: [...actors] } : cited;
}

export function planTableCites(table: PlanTable): PlanCites {
  // No access changes a table.
  return { ...cites([table.entity], []), actors: [] };
}

/** The reasons, one per change that reaches the item; empty when none does. `sources` is the NEW L4. */
export function planTouchedBy(item: PlanCites, changes: readonly L4DiffItem[], sources: L4PlanSources): string[] {
  const entities = new Set(item.entities);
  return changes
    .filter(change => {
      if (change.kind === 'artifact' || onlyPresentation(change)) return false;
      const prefix = PLACE_PREFIX[change.kind];
      if (prefix) {
        const id = change.changeId.slice(change.kind.length + 1);
        // The comparison writes a step as `<journey>/<step>`.
        const place = prefix + (change.kind === 'step' ? id.replace('/', '.') : id);
        if (item.places.some(cited => overlaps(cited, place))) return true;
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
    })
    .map(change => `${change.op} ${change.changeId}`);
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
  const ruleId = change.changeId.slice('rule:'.length);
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

function onlyPresentation(change: L4DiffItem): boolean {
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

function cites(entities: readonly string[], places: readonly string[]): PlanCites {
  return { entities: [...new Set(entities)], places: [...new Set(places)] };
}

/** The same place, or one inside the other. */
function overlaps(a: string, b: string): boolean {
  return a === b || a.startsWith(`${b}.`) || b.startsWith(`${a}.`);
}

function head(ref: string): string {
  return ref.split('.')[0];
}
