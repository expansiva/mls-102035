/// <mls fileReference="_102035_/l2/agentPlannerL4/steps/l4files/finish.ts" enhancement="_blank"/>

/**
 * The end of a conversation: what the two last rounds said is checked, what does not pass is left out, and
 * the rest is handed to `writeClosedPlan`, the only write of the four plan files.
 */

import { moduleFile, readDefsJson } from '/_102035_/l2/solution/fs.js';
import { replaceLogLines, type ModuleLogEntry } from '/_102035_/l2/solution/log/store.js';
import { checkBackendPlan } from '/_102035_/l2/solution/plan/check.js';
import { readFrontendPlan, writeClosedPlan } from '/_102035_/l2/solution/plan/files.js';
import { planRegisters, type PlanRegisterMisfit, type PlanRegisterMisfitReason } from '/_102035_/l2/solution/plan/registers.js';
import { planRegisterTexts } from '/_102035_/l2/solution/plan/registerTexts.js';
import { readL4PlanSources } from '/_102035_/l2/solution/plan/sources.js';
import {
  BACKEND_PLAN_FILE,
  planOperationItem,
  planPageItem,
  planRegisterItem,
  planTableItem,
  type PlanAnswer,
  type PlanBackendRound,
  type PlanFiles,
  type PlanFrontendRound,
  type PlanRegisterOwnRules,
  type PlanRemoved,
  type PlanUnanswered,
} from '/_102035_/l2/solution/plan/types.js';
import type { L4DiffItem } from '/_102035_/l2/solution/poolPlan.js';
import type { Ns5ModuleArtifact } from '/_102035_/l2/solution/types.js';
import { readPlRound } from '/_102035_/l2/agentPlannerL4/steps/l4files/conversation.js';
import { PL_REPROVED } from '/_102035_/l2/agentPlannerL4/helpers/plLog.js';
import { logPlPlan, reprovePlPlan } from '/_102035_/l2/agentPlannerL4/steps/l4files/planLog.js';

export interface PlClosed {
  files: PlanFiles;
  /** `answerId` that ask for an answer and got none, and `register:<Entity>` whose rules did not come. */
  unanswered: string[];
}

/**
 * `screens` and `backend` are the last round each side delivered. Throws before the first write when a round
 * file is not there or the L4 cannot be read. `items`, the changes of the L4, is given in the review
 * of a version: the reasons of the removals go to the tasks. What the registers leave
 * out, what did not pass and what was not done go to the log of the L4, only outside a version.
 */
export async function closePlConversation(
  moduleName: string,
  rounds: { screens: number; backend: number },
  items?: L4DiffItem[],
): Promise<PlClosed> {
  const [first, second, sources, ready] = await Promise.all([
    readPlRound<PlanFrontendRound>(moduleName, 'l2', rounds.screens),
    readPlRound<PlanBackendRound>(moduleName, 'l1', rounds.backend),
    readL4PlanSources(moduleName),
    readFrontendPlan(moduleName),
  ]);
  if (!first || !second) throw new Error(`[l4files] a round of ${moduleName} is missing: nothing was written.`);
  const { said, served, refused, problems } = reprovePlPlan(first, second, sources, ready?.pages ?? []);
  // A version has no log to say what was left out: nothing is written and `/apply` does not take it as reviewed.
  if (items && problems.length) {
    const listed = problems.slice(0, 5).map(problem => problem.why[0]).join('; ');
    throw new Error(`[l4files] the plan of ${moduleName} ${PL_REPROVED} (${problems.length}), nothing was written: ${listed}.`);
  }
  const { frontend, pages } = said.plan;
  const asked = (answers: PlanAnswer[]) => checkBackendPlan({ frontend, pages, answers }, sources);
  // Everything that asks for an answer, events and processes included: `closePlan` only knows the screen actions.
  const expected = asked([]).filter(item => item.code === 'L4PLAN_UNANSWERED').map(item => item.where.slice('answers['.length, -1));
  const left = new Map([...served.unanswered, ...refused].map(row => [row.answerId, row]));
  const answered = new Set(served.answers.map(answer => answer.answerId));
  const unanswered = expected.filter(answerId => left.has(answerId) || !answered.has(answerId))
    // The row goes whole, `cause` and `codes` included; an action the backend side did not speak of is `noAnswer`.
    .map((answerId): PlanUnanswered => left.get(answerId) ?? { answerId, cause: 'noAnswer', reason: '' });
  // The screens of the round say which Settings page each actor already has.
  const { registers: built, misfits } = planRegisters({ moduleName, sources, frontend, ready: pages });
  const ruled = new Map((served.registers ?? []).map(row => [row.entity, row]));
  const unruled = built.map(row => planRegisterItem(row.entity))
    .flatMap((item, at): PlanUnanswered[] => {
      const said = left.get(item);
      if (said) return [said];
      return ruled.has(built[at].entity) ? [] : [{ answerId: item, cause: 'noAnswer', reason: '' }];
    });
  const removed = items ? await removalReasons(moduleName, rounds, frontend) : {};
  const files = await writeClosedPlan({
    moduleName,
    screens: said.plan,
    notes: said.notes,
    answers: served.answers,
    tables: served.tables,
    unanswered: [...unanswered, ...unruled],
    built,
    registers: served.registers,
  }, removed);
  // The closing kept the rules a register already had: its line says so.
  const kept = new Set((files.backend.registers ?? []).filter(row => row.rules.length).map(row => planRegisterItem(row.entity)));
  if (!items) {
    // Only a register that was not built says itself what has no place: a built one may still miss something.
    const unbuilt = new Set(misfits.map(misfit => misfit.entity).filter(entity => !built.some(row => row.entity === entity)));
    await logPlPlan(moduleName, problems, files, served, sources, said.plan, unbuilt);
    await logRegisters(moduleName, misfits, unruled, kept);
  }
  return { files, unanswered: [...unanswered, ...unruled].map(row => row.answerId) };
}

/** Said without a field, but of a register that is there. */
const MISFIT_WITH_REGISTER: ReadonlySet<PlanRegisterMisfitReason> = new Set<PlanRegisterMisfitReason>(['contact', 'secondKeeper']);

/** `generator`: the form does not take it yet. The others are of what the L4 says. */
const MISFIT_OF_L4: ReadonlySet<PlanRegisterMisfitReason> = new Set<PlanRegisterMisfitReason>([
  'noEntity',
  'secondKeeper',
  'mdmDelete',
  'noDisplay',
  'noGrant',
  'deniedField',
  'hiddenField',
  'noReferenceGrant',
  // The field is missing because the L4 is old or was changed.
  'platformField',
]);

/** One line for each register with something out of it: `error` when what is missing is required. */
export async function logRegisters(
  moduleName: string,
  misfits: readonly PlanRegisterMisfit[],
  /** `said`: the `failed` of the task, when the cause is no longer known (`/apply`). */
  unruled: readonly (PlanUnanswered & { said?: string })[],
  kept: ReadonlySet<string>,
): Promise<void> {
  const { project } = moduleFile(moduleName);
  const module = await readDefsJson<Ns5ModuleArtifact>(moduleFile(moduleName));
  const texts = planRegisterTexts(module?.userLanguage ?? '');
  const agent = 'agentPlannerL4';
  const where = `l4/${moduleName}/${BACKEND_PLAN_FILE}.json`;
  const lines = new Map<string, ModuleLogEntry>();
  const add = (line: ModuleLogEntry): void => {
    const first = lines.get(line.item);
    // Rules that did not come are the one thing that can be asked again: that line says what to do.
    lines.set(line.item, !first ? line : {
      ...(line.todo === 'again' ? line : first),
      type: line.type === 'error' || first.type === 'error' ? 'error' : 'warning',
      what: [...new Set([first.what, line.what])].join(' '),
      why: `${first.why}\n${line.why}`,
    });
  };
  for (const misfit of misfits) {
    add({
      // A register refused whole is a screen that is missing: that is pending, as a required field is.
      type: misfit.required || (!misfit.field && !MISFIT_WITH_REGISTER.has(misfit.reason)) ? 'error' : 'warning',
      agent,
      item: planRegisterItem(misfit.entity),
      what: misfit.title ? `${misfit.title}: ${texts.misfits[misfit.reason]}` : texts.misfits[misfit.reason],
      where,
      why: `${misfit.reason}: ${misfit.field ?? misfit.entity}`,
      todo: MISFIT_OF_L4.has(misfit.reason) ? 'l4' : 'generator',
    });
  }
  for (const row of unruled) {
    add({
      type: 'error',
      agent,
      item: row.answerId,
      what: kept.has(row.answerId) ? texts.rulesKept : texts.rulesMissing,
      where,
      why: row.said ?? `rules: ${row.cause}${row.codes?.length ? ` (${row.codes.join(', ')})` : ''}`,
      // No `command`: `/l4files` refuses a module that is ready.
      todo: 'again',
    });
  }
  await replaceLogLines(project, moduleName, 'l4', agent, planRegisterItem(''), [...lines.values()]);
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
    planRegisterItem(id),
    planTableItem(id),
    planOperationItem(id),
    planOperationItem(`${frontend}.${id}`),
  ].map(item => [item, why])));
}
