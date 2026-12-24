/// <mls fileReference="_102035_/l2/agentPlannerL4/steps/l4files/finish.ts" enhancement="_blank"/>

/**
 * The end of a conversation that did not fail: what the two last rounds said is checked and handed to
 * `writeClosedPlan`, the only write of the four plan files.
 */

import { planActionActors } from '/_102035_/l2/solution/plan/actors.js';
import { planScreenActions } from '/_102035_/l2/solution/plan/changed.js';
import { checkBackendPlan, checkFrontendPlan, L4_PLAN_WARN_AFTER_ONE_RETURN, type L4PlanSources } from '/_102035_/l2/solution/plan/check.js';
import { writeClosedPlan } from '/_102035_/l2/solution/plan/files.js';
import { readL4PlanSources } from '/_102035_/l2/solution/plan/sources.js';
import { planAnswerCites, planPageCites, planTableCites, planTouchedBy, planWhy, type PlanCites } from '/_102035_/l2/solution/plan/touched.js';
import {
  planOperationItem,
  planPageItem,
  planTableItem,
  type PlanAnswer,
  type PlanBackendRound,
  type PlanFiles,
  type PlanFrontendRound,
  type PlanRemoved,
  type PlanUnanswered,
} from '/_102035_/l2/solution/plan/types.js';
import type { L4DiffItem } from '/_102035_/l2/solution/poolPlan.js';
import { readPlRound } from '/_102035_/l2/agentPlannerL4/steps/l4files/conversation.js';

export interface PlClosed {
  files: PlanFiles;
  /** `answerId` that ask for an answer and got none. */
  unanswered: string[];
  /** In the review of a version: item to the reasons, `<op> <changeId>`, that the changes of the L4 reach it. */
  touched: Record<string, string>;
}

/**
 * `screens` and `backend` are the last round each side delivered. Throws before the first write when a round
 * file is not there or the plan does not pass the check. `items`, the changes of the L4, is given in the review
 * of a version: the items they reach and the reasons of the removals go to the tasks.
 */
export async function closePlConversation(
  moduleName: string,
  rounds: { screens: number; backend: number },
  items?: L4DiffItem[],
): Promise<PlClosed> {
  const [said, served, sources] = await Promise.all([
    readPlRound<PlanFrontendRound>(moduleName, 'l2', rounds.screens),
    readPlRound<PlanBackendRound>(moduleName, 'l1', rounds.backend),
    readL4PlanSources(moduleName),
  ]);
  if (!said || !served) throw new Error(`[l4files] a round of ${moduleName} is missing: nothing was written.`);
  const { frontend, pages } = said.plan;
  const asked = (answers: PlanAnswer[]) => checkBackendPlan({ frontend, pages, answers }, sources);
  const wrong = [...checkFrontendPlan(said.plan, sources), ...asked(served.answers)]
    .filter(item => item.code !== 'L4PLAN_UNANSWERED' && !L4_PLAN_WARN_AFTER_ONE_RETURN.has(item.code));
  if (wrong.length) {
    const first = wrong.slice(0, 5).map(item => `${item.code} ${item.where}`).join('; ');
    throw new Error(`[l4files] the plan of ${moduleName} does not pass the check (${wrong.length}), nothing was written: ${first}.`);
  }
  // Everything that asks for an answer, events and processes included: `closePlan` only knows the screen actions.
  const expected = asked([]).filter(item => item.code === 'L4PLAN_UNANSWERED').map(item => item.where.slice('answers['.length, -1));
  const left = new Map(served.unanswered.map(row => [row.answerId, row]));
  const answered = new Set(served.answers.map(answer => answer.answerId));
  const unanswered = expected.filter(answerId => left.has(answerId) || !answered.has(answerId))
    // The row goes whole, `cause` and `codes` included; an action the backend side did not speak of is `noAnswer`.
    .map((answerId): PlanUnanswered => left.get(answerId) ?? { answerId, cause: 'noAnswer', reason: '' });
  const touched = items ? reachedItems(said, served, items, sources) : {};
  const removed = items ? await removalReasons(moduleName, rounds, frontend) : {};
  const files = await writeClosedPlan({
    moduleName,
    screens: said.plan,
    notes: said.notes,
    answers: served.answers,
    tables: served.tables,
    unanswered,
  }, touched, removed);
  return { files, unanswered: unanswered.map(row => row.answerId), touched };
}

/** Item of the plan to the changes of the L4 that reach it, over the screens, the answers and the tables. */
function reachedItems(
  said: PlanFrontendRound,
  served: PlanBackendRound,
  items: readonly L4DiffItem[],
  sources: L4PlanSources,
): Record<string, string> {
  const { frontend, pages } = said.plan;
  const actions = planScreenActions(pages, frontend);
  // An event, an arrival or a process has no step, so no actor: absent, and not the empty list of a table.
  const actorsOf = (steps: readonly string[]): string[] | undefined => {
    const actors = planActionActors(steps, sources.journeys);
    return actors.length ? actors : undefined;
  };
  const cited: [string, PlanCites][] = [
    ...pages.map((page): [string, PlanCites] =>
      [planPageItem(page.pageId), { ...planPageCites(page), actors: actorsOf(page.does.flatMap(action => action.steps)) }]),
    ...served.answers.map((answer): [string, PlanCites] => {
      const action = actions.get(answer.answerId)?.action;
      return [planOperationItem(answer.answerId), planAnswerCites(answer, action?.from ?? [], actorsOf(action?.steps ?? []))];
    }),
    ...served.tables.map((table): [string, PlanCites] => [planTableItem(table.entity), planTableCites(table)]),
  ];
  return Object.fromEntries(cited.flatMap(([item, cites]) => {
    const why = planWhy(planTouchedBy(cites, items, sources));
    return why ? [[item, why]] : [];
  }));
}

/**
 * Why each side took something out, in every round, under the items the id may name: a page or a table by its
 * name, an operation by its `answerId`, which the screen side writes without the frontend (`<page>.<action>`).
 */
async function removalReasons(
  moduleName: string,
  rounds: { screens: number; backend: number },
  frontend: string,
): Promise<Record<string, string>> {
  const said = await Promise.all([
    ...Array.from({ length: rounds.screens }, (_, at) => readPlRound<PlanFrontendRound>(moduleName, 'l2', at + 1)),
    ...Array.from({ length: rounds.backend }, (_, at) => readPlRound<PlanBackendRound>(moduleName, 'l1', at + 1)),
  ]);
  const rows: PlanRemoved[] = said.flatMap(round => round?.removed ?? []);
  return Object.fromEntries(rows.flatMap(({ id, why }) => [
    planPageItem(id),
    planTableItem(id),
    planOperationItem(id),
    planOperationItem(`${frontend}.${id}`),
  ].map(item => [item, why])));
}
