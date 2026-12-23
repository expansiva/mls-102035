/// <mls fileReference="_102035_/l2/agentPlannerL4/steps/l4files/finish.ts" enhancement="_blank"/>

/**
 * The end of a conversation that did not fail: what the two last rounds said is checked and handed to
 * `writeClosedPlan`, the only write of the four plan files.
 */

import { checkBackendPlan, checkFrontendPlan, L4_PLAN_WARN_AFTER_ONE_RETURN } from '/_102035_/l2/solution/plan/check.js';
import { writeClosedPlan } from '/_102035_/l2/solution/plan/files.js';
import { readL4PlanSources } from '/_102035_/l2/solution/plan/sources.js';
import type { PlanAnswer, PlanBackendRound, PlanFiles, PlanFrontendRound, PlanUnanswered } from '/_102035_/l2/solution/plan/types.js';
import { readPlRound } from '/_102035_/l2/agentPlannerL4/steps/l4files/conversation.js';

export interface PlClosed {
  files: PlanFiles;
  /** `answerId` that ask for an answer and got none. */
  unanswered: string[];
}

/**
 * `screens` and `backend` are the last round each side delivered. Throws before the first write when a round
 * file is not there or the plan does not pass the check.
 */
export async function closePlConversation(moduleName: string, rounds: { screens: number; backend: number }): Promise<PlClosed> {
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
  const files = await writeClosedPlan({
    moduleName,
    screens: said.plan,
    notes: said.notes,
    answers: served.answers,
    tables: served.tables,
    unanswered,
  });
  return { files, unanswered: unanswered.map(row => row.answerId) };
}
