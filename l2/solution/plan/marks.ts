/// <mls fileReference="_102035_/l2/solution/plan/marks.ts" enhancement="_blank"/>

/**
 * How a `tobe_` file comes from a plan and how it lands on the ready one. PURE: no `mls.*`, no I/O.
 * The mark comes from comparing the WHOLE plan with the ready file: absent there is `new`, different is
 * `change`, gone from the plan is `remove`, equal does not enter.
 * A ready item that a change of the L4 reached enters as `change` with `why`, equal or not, and the `tobe_`
 * from before keeps that mark until the item is ready.
 */

import {
  BACKEND_PLAN_SCHEMA_VERSION,
  FRONTEND_PLAN_SCHEMA_VERSION,
  planContractPath,
  type BackendPlanDraft,
  type BackendPlanFile,
  type FrontendPlanDraft,
  type FrontendPlanFile,
  type PlanAnswer,
  type PlanPage,
  type PlanPageDraft,
  type PlanPendingMark,
  type PlanRemovalMark,
  type PlanTable,
  type PlanWithoutScreen,
  type TobeAnswer,
  type TobeBackendFile,
  type TobeFrontendFile,
  type TobePage,
  type TobeTable,
} from '/_102035_/l2/solution/plan/types.js';
import { planWhy } from '/_102035_/l2/solution/plan/touched.js';

/** `id` to the reason it left the plan. A removal without a reason is refused, never invented. */
export type PlanRemovalReasons = Readonly<Record<string, string>>;

export interface BackendRemovalReasons {
  answers?: PlanRemovalReasons;
  tables?: PlanRemovalReasons;
}

/** `id` to why a change of the L4 reaches it (see `touched.ts`). */
export type PlanTouched = Readonly<Record<string, string>>;

export interface BackendTouched {
  answers?: PlanTouched;
  tables?: PlanTouched;
}

export function markFrontend(
  moduleName: string,
  frontend: string,
  plan: FrontendPlanDraft,
  ready: FrontendPlanFile | null,
  removed: PlanRemovalReasons = {},
  touched: PlanTouched = {},
  previous: TobeFrontendFile | null = null,
): TobeFrontendFile {
  const planned = plan.pages.map(page => planPage(moduleName, frontend, page));
  const marked = markList(planned, ready?.pages ?? [], page => page.pageId, removed, 'page', touched, previous?.pages ?? []);
  return {
    schemaVersion: FRONTEND_PLAN_SCHEMA_VERSION,
    moduleName,
    frontend,
    pages: marked.map((row): TobePage => row.mark === 'remove'
      ? { pageId: row.id, mark: 'remove', why: row.why, ...row.kept }
      : { ...row.item, mark: row.mark, ...row.kept }),
    withoutScreen: plan.withoutScreen.map(row => ({ ...row })),
    order: planned.map(page => page.pageId),
  };
}

export function markBackend(
  moduleName: string,
  plan: BackendPlanDraft,
  ready: BackendPlanFile | null,
  removed: BackendRemovalReasons = {},
  touched: BackendTouched = {},
  previous: TobeBackendFile | null = null,
): TobeBackendFile {
  const answers = markList(plan.answers.map(pendingFree), ready?.answers ?? [], row => row.answerId, removed.answers ?? {}, 'answer', touched.answers ?? {}, previous?.answers ?? []);
  const tables = markList(plan.tables.map(pendingFree), ready?.tables ?? [], row => row.entity, removed.tables ?? {}, 'table', touched.tables ?? {}, previous?.tables ?? []);
  return {
    schemaVersion: BACKEND_PLAN_SCHEMA_VERSION,
    moduleName,
    answers: answers.map((row): TobeAnswer => row.mark === 'remove'
      ? { answerId: row.id, mark: 'remove', why: row.why, ...row.kept }
      : { ...row.item, mark: row.mark, ...row.kept }),
    tables: tables.map((row): TobeTable => row.mark === 'remove'
      ? { entity: row.id, mark: 'remove', why: row.why, ...row.kept }
      : { ...row.item, mark: row.mark, ...row.kept }),
  };
}

/** The pages in the planned menu order; one the order does not list (a pending removal) goes last. */
export function orderPages<T extends { pageId: string }>(pages: readonly T[], order: readonly string[] | undefined): T[] {
  if (!order) return [...pages];
  const at = new Map(order.map((pageId, index) => [pageId, index]));
  return [...pages].sort((a, b) => (at.get(a.pageId) ?? order.length) - (at.get(b.pageId) ?? order.length));
}

/** One pending page on the ready list: `change` keeps its place, `new` goes last, `remove` takes it out. */
export function applyTobePage(ready: readonly PlanPage[], item: TobePage): PlanPage[] {
  if (item.mark === 'remove') return ready.filter(page => page.pageId !== item.pageId);
  return upsert(ready, pendingFree<PlanPage>(item), page => page.pageId);
}

export function applyTobeAnswer(ready: readonly PlanAnswer[], item: TobeAnswer): PlanAnswer[] {
  if (item.mark === 'remove') return ready.filter(row => row.answerId !== item.answerId);
  return upsert(ready, pendingFree<PlanAnswer>(item), row => row.answerId);
}

export function applyTobeTable(ready: readonly PlanTable[], item: TobeTable): PlanTable[] {
  if (item.mark === 'remove') return ready.filter(row => row.entity !== item.entity);
  return upsert(ready, pendingFree<PlanTable>(item), row => row.entity);
}

/** The frontend as it will be once everything pending is done: what the check looks at. */
export function effectiveFrontend(
  ready: FrontendPlanFile | null,
  tobe: TobeFrontendFile | null,
): { pages: PlanPage[]; withoutScreen: PlanWithoutScreen[] } {
  return {
    pages: orderPages((tobe?.pages ?? []).reduce<PlanPage[]>(applyTobePage, [...(ready?.pages ?? [])]), tobe?.order),
    withoutScreen: [...(tobe?.withoutScreen ?? ready?.withoutScreen ?? [])],
  };
}

export function effectiveBackend(ready: BackendPlanFile | null, tobe: TobeBackendFile | null): BackendPlanDraft {
  return {
    answers: (tobe?.answers ?? []).reduce<PlanAnswer[]>(applyTobeAnswer, [...(ready?.answers ?? [])]),
    tables: (tobe?.tables ?? []).reduce<PlanTable[]>(applyTobeTable, [...(ready?.tables ?? [])]),
  };
}

/** `kept` is what the mark carries besides itself: `why` of a `change`, `blocked` of a pending item. */
type MarkedRow<T> =
  | { mark: 'new' | 'change'; id: string; item: T; kept: { why?: string; blocked?: string } }
  | { mark: 'remove'; id: string; why: string; kept: { blocked?: string } };

type PriorMark = Partial<PlanPendingMark | PlanRemovalMark>;

function markList<T extends object>(
  planned: readonly T[],
  ready: readonly T[],
  idOf: (item: T) => string,
  removed: PlanRemovalReasons,
  what: string,
  touched: PlanTouched,
  previous: readonly object[],
): MarkedRow<T>[] {
  const readyById = new Map(ready.map(item => [idOf(item), item]));
  const previousById = new Map(previous.map(item => [idOf(item as T), item as T & PriorMark]));
  const plannedIds = new Set<string>();
  const rows: MarkedRow<T>[] = [];
  for (const item of planned) {
    const id = idOf(item);
    if (plannedIds.has(id)) throw new Error(`[l4Plan] ${what} '${id}' appears twice in the plan.`);
    plannedIds.add(id);
    const prior = readyById.get(id);
    const before = previousById.get(id);
    const reached = planWhy([touched[id]]);
    const same = !reached && before && before.mark !== 'remove' && canonicalPlanJson(pendingFree<T>(before)) === canonicalPlanJson(item);
    const kept = same && before.blocked ? { blocked: before.blocked } : {};
    if (prior === undefined) {
      rows.push({ mark: 'new', id, item, kept });
      continue;
    }
    const why = planWhy([before?.mark === 'change' ? before.why : undefined, reached]);
    if (why) rows.push({ mark: 'change', id, item, kept: { why, ...kept } });
    else if (canonicalPlanJson(prior) !== canonicalPlanJson(item)) rows.push({ mark: 'change', id, item, kept });
  }
  for (const item of ready) {
    const id = idOf(item);
    if (plannedIds.has(id)) continue;
    const why = (removed[id] ?? '').trim();
    if (!why) throw new Error(`[l4Plan] ${what} '${id}' left the plan and has no reason for the removal.`);
    const before = previousById.get(id);
    const same = before?.mark === 'remove' && before.why === why && !planWhy([touched[id]]);
    rows.push({ mark: 'remove', id, why, kept: same && before.blocked ? { blocked: before.blocked } : {} });
  }
  return rows;
}

/** A page of the plan with the address code gives it, whatever the draft brought in those keys. */
function planPage(moduleName: string, frontend: string, draft: PlanPageDraft): PlanPage {
  const page = pendingFree<PlanPageDraft & { contract?: string }>(draft);
  delete page.contract;
  return { ...page, contract: planContractPath(moduleName, frontend, page.pageId) };
}

/** A copy without `mark`, `why` and `blocked`: what a ready file holds. */
function pendingFree<T extends object>(value: T & Partial<PlanPendingMark | PlanRemovalMark>): T {
  const copy = { ...value };
  delete copy.mark;
  delete (copy as PriorMark & { why?: string }).why;
  delete copy.blocked;
  return copy;
}

function upsert<T>(list: readonly T[], item: T, idOf: (row: T) => string): T[] {
  const id = idOf(item);
  return list.some(row => idOf(row) === id)
    ? list.map(row => idOf(row) === id ? item : row)
    : [...list, item];
}

/** Key order is not a change; list order is. */
export function canonicalPlanJson(value: unknown): string {
  return JSON.stringify(value, (_key, node: unknown) => node && typeof node === 'object' && !Array.isArray(node)
    ? Object.fromEntries(Object.entries(node).sort(([a], [b]) => a.localeCompare(b)))
    : node);
}
