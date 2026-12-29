/// <mls fileReference="_102035_/l2/agentPlannerL4/steps/l4files/finish.ts" enhancement="_blank"/>

/**
 * The end of a conversation: what the two last rounds said is checked, what does not pass is left out, and
 * the rest is handed to `writeClosedPlan`, the only write of the four plan files.
 */

import { readContractRules } from '/_102020_/l2/helpers/contractRules.js';
import { moduleFile, readDefsJson } from '/_102035_/l2/solution/fs.js';
import { replaceLogLines, type ModuleLogEntry } from '/_102035_/l2/solution/log/store.js';
import { planActionActors } from '/_102035_/l2/solution/plan/actors.js';
import { planScreenActions } from '/_102035_/l2/solution/plan/changed.js';
import { checkBackendPlan, type L4PlanSources } from '/_102035_/l2/solution/plan/check.js';
import { readBackendPlan, readFrontendPlan, writeClosedPlan } from '/_102035_/l2/solution/plan/files.js';
import { rulesOfScreen } from '/_102035_/l2/solution/plan/marks.js';
import { planRegisters, type PlanRegisterMisfit, type PlanRegisterMisfitReason } from '/_102035_/l2/solution/plan/registers.js';
import { planRegisterTexts } from '/_102035_/l2/solution/plan/registerTexts.js';
import { readL4PlanSources } from '/_102035_/l2/solution/plan/sources.js';
import { planAnswerCites, planPageCites, planRuleCiters, planTableCites, planTouchedBy, planWhy, type PlanCites } from '/_102035_/l2/solution/plan/touched.js';
import {
  planOperationItem,
  planPageItem,
  planRegisterItem,
  planTableItem,
  type PlanAnswer,
  type PlanBackendRound,
  type PlanFiles,
  type PlanFrontendRound,
  type PlanRegister,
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
  /** In the review of a version: item to the reasons, `<op> <changeId>`, that the changes of the L4 reach it. */
  touched: Record<string, string>;
}

/**
 * `screens` and `backend` are the last round each side delivered. Throws before the first write when a round
 * file is not there or the L4 cannot be read. `items`, the changes of the L4, is given in the review
 * of a version: the items they reach and the reasons of the removals go to the tasks. What the registers leave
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
  const beforePlan = items ? await readBackendPlan(moduleName) : null;
  // Rules each screen's contract cites, of the module and not of the version root. Only in a version.
  const pageRules = items ? await readContractRules({ project: moduleFile(moduleName).project, module: moduleName }) : {};
  // Later rounds do not repeat `newRules`: round 1 is this round when it is the only one.
  const opening = !items ? null : rounds.screens === 1 ? said : await readPlRound<PlanFrontendRound>(moduleName, 'l2', 1);
  const newRules = opening?.newRules;
  const touched = items ? reachedItems(said, served, items, sources, built, pageRules, beforePlan?.operations ?? [], newRules) : {};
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
  }, touched, removed, items ? { items, pageRules, citedBy: citersOf(items, sources), answeredRules: (newRules ?? []).map(rule => rule.ruleId) } : undefined);
  if (items) {
    for (const task of files.tobeBackend.tasks) {
      if (task.item.startsWith('rule:') || task.item.startsWith('field:')) touched[task.item] = task.why;
    }
  }
  // The closing kept the rules a register already had: its line says so.
  const kept = new Set((files.backend.registers ?? []).filter(row => row.rules.length).map(row => planRegisterItem(row.entity)));
  if (!items) {
    // Only a register that was not built says itself what has no place: a built one may still miss something.
    const unbuilt = new Set(misfits.map(misfit => misfit.entity).filter(entity => !built.some(row => row.entity === entity)));
    await logPlPlan(moduleName, problems, files, served, sources, said.plan, unbuilt);
    await logRegisters(moduleName, misfits, unruled, kept);
  }
  return { files, unanswered: [...unanswered, ...unruled].map(row => row.answerId), touched };
}

/** Each new rule to the entities that cite it. */
function citersOf(items: readonly L4DiffItem[], sources: L4PlanSources): Record<string, string[]> {
  return Object.fromEntries(items.filter(change => change.kind === 'rule' && change.op === 'added')
    .map(change => change.changeId.slice('rule:'.length))
    .map(ruleId => [ruleId, planRuleCiters(ruleId, sources)]));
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
  const where = `l4/${moduleName}/backend.json`;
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

/** Item of the plan to the changes of the L4 that reach it, over the screens, the answers and the tables. */
function reachedItems(
  said: PlanFrontendRound,
  served: PlanBackendRound,
  items: readonly L4DiffItem[],
  sources: L4PlanSources,
  built: readonly PlanRegister[],
  pageRules: Readonly<Record<string, readonly string[]>>,
  before: readonly { operationId: string; basis: readonly string[] }[],
  newRules: PlanFrontendRound['newRules'],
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
      [planPageItem(page.pageId), {
        ...planPageCites(page, rulesOfScreen(page.pageId, frontend, pageRules, before, served.answers)),
        actors: actorsOf(page.does.flatMap(action => action.steps)),
      }]),
    ...served.answers.map((answer): [string, PlanCites] => {
      const action = actions.get(answer.answerId)?.action;
      return [planOperationItem(answer.answerId), planAnswerCites(answer, action?.from ?? [], actorsOf(action?.steps ?? []))];
    }),
    ...served.tables.map((table): [string, PlanCites] => [planTableItem(table.entity), planTableCites(table)]),
  ];
  // Every other data of a register is compared as it is; a rule of the L4 may change what it means only.
  const rules = items.filter(change => change.kind === 'rule');
  const registers = built.map((register): [string, PlanCites, readonly L4DiffItem[]] => [
    planRegisterItem(register.entity),
    {
      entities: [register.entity],
      places: (served.registers?.find(row => row.entity === register.entity)?.rules ?? []).map(rule => `rules.${rule.ruleId}`),
      actors: [],
    },
    rules,
  ]);
  const every = [...cited.map(([item, cites]): [string, PlanCites, readonly L4DiffItem[]] => [item, cites, items]), ...registers];
  const marked = Object.fromEntries(every.flatMap(([item, cites, changes]) => {
    const why = planWhy(planTouchedBy(cites, changes, sources, false));
    return why ? [[item, why]] : [];
  }));
  // A screen whose action is still on the plan is reached, even when no operation cites the rule.
  const byPage = new Map<string, string[]>();
  for (const rule of newRules ?? []) {
    for (const reach of rule.reaches) {
      const placed = actions.get(reach.answerId);
      if (!placed) continue;
      const item = planPageItem(placed.page.pageId);
      const reasons = byPage.get(item) ?? [];
      reasons.push(`added rule:${rule.ruleId}`);
      byPage.set(item, reasons);
    }
  }
  return Object.fromEntries([...new Set([...Object.keys(marked), ...byPage.keys()])].flatMap(item => {
    const why = planWhy([marked[item], ...(byPage.get(item) ?? [])]);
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
    planRegisterItem(id),
    planTableItem(id),
    planOperationItem(id),
    planOperationItem(`${frontend}.${id}`),
  ].map(item => [item, why])));
}
