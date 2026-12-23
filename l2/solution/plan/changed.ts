/// <mls fileReference="_102035_/l2/solution/plan/changed.ts" enhancement="_blank"/>

/**
 * Which screen actions the backend has to answer again between two plans of screens. PURE.
 * An action changed when it is new, or when itself (its steps say who does it) or, on a `see`, what its page
 * shows of an entity it brings (also one its record points to) is different. Label, explanation, icon, actors
 * of the page, page order, `withoutScreen` and a removed action are not changes. An empty text or list is the
 * same as an absent one: a proposed plan carries them and a written one does not.
 */

import { canonicalPlanJson } from '/_102035_/l2/solution/plan/marks.js';
import { planAnswerId, type PlanAction, type PlanPageDraft } from '/_102035_/l2/solution/plan/types.js';

export interface PlacedPlanAction {
  page: PlanPageDraft;
  action: PlanAction;
}

/** `answerId` to the action and its page. */
export function planScreenActions(pages: readonly PlanPageDraft[], frontend: string): Map<string, PlacedPlanAction> {
  return new Map(pages.flatMap(page => page.does.map((action): [string, PlacedPlanAction] =>
    [planAnswerId(frontend, page.pageId, action.actionId), { page, action }])));
}

/** `entitiesOf` says which entities a `from` of a `see` brings: both planners pass `planBroughtEntities`. */
export function changedPlanActions(
  before: readonly PlanPageDraft[],
  after: readonly PlanPageDraft[],
  frontend: string,
  entitiesOf: (from: string) => readonly string[],
): string[] {
  const old = planScreenActions(before, frontend);
  const seen = ({ page, action }: PlacedPlanAction): string => canonicalPlanJson(withoutEmpty({
    action,
    shows: action.kind === 'see'
      ? action.from.flatMap(entitiesOf).map(entity => page.shows.filter(row => row.entity === entity))
      : [],
  }));
  return [...planScreenActions(after, frontend)]
    .filter(([answerId, placed]) => {
      const prior = old.get(answerId);
      return !prior || seen(prior) !== seen(placed);
    })
    .map(([answerId]) => answerId);
}

function withoutEmpty(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value, (_key, node: unknown) =>
    node === '' || (Array.isArray(node) && !node.length) ? undefined : node));
}
