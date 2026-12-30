/// <mls fileReference="_102035_/l2/agentPlannerL4/steps/l4files/planLog.ts" enhancement="_blank"/>

/**
 * What of a closed conversation did not pass the check, taken out of the plan, and the lines of the log that
 * say it and what stayed to be done. The registers have their own lines (`finish.ts`).
 */

import { replaceLogLines, type ModuleLogEntry } from '/_102035_/l2/solution/log/store.js';
import { moduleFile } from '/_102035_/l2/solution/fs.js';
import { planRegisterKindOf } from '/_102035_/l2/solution/plan/actors.js';
import { checkBackendPlan, checkFrontendPlan, L4_PLAN_WARN_AFTER_ONE_RETURN, type L4PlanIssue, type L4PlanSources } from '/_102035_/l2/solution/plan/check.js';
import {
  BACKEND_PLAN_FILE,
  FRONTEND_PLAN_FILE,
  TOBE_BACKEND_PLAN_FILE,
  TOBE_FRONTEND_PLAN_FILE,
  planAnswerId,
  planOperationItem,
  planPageItem,
  planRegisterItem,
  planTableItem,
  type FrontendPlanDraft,
  type PlanBackendRound,
  type PlanFiles,
  type PlanFrontendRound,
  type PlanPage,
  type PlanUnanswered,
} from '/_102035_/l2/solution/plan/types.js';
import { PL_AGENT_NAME } from '/_102035_/l2/agentPlannerL4/helpers/plCore.js';
import { PL_LOG_ITEM, plLogTexts, type PlLogTexts } from '/_102035_/l2/agentPlannerL4/helpers/plLog.js';

export interface PlPlanProblem {
  item: string;
  type: ModuleLogEntry['type'];
  what: keyof PlLogTexts;
  /** `<code> <where>` of each issue: never the text of a message. */
  why: string[];
}

export interface PlReproved {
  said: PlanFrontendRound;
  served: PlanBackendRound;
  /** Answers taken out: they are asked again, so they are unanswered with these codes. */
  refused: PlanUnanswered[];
  problems: PlPlanProblem[];
}

/**
 * The two rounds without what the check reproves. A screen goes whole, and the one of `ready` with its
 * `pageId` takes its place: leaving it out would give a ready screen as removed.
 */
export function reprovePlPlan(
  said: PlanFrontendRound,
  served: PlanBackendRound,
  sources: L4PlanSources,
  ready: readonly PlanPage[],
): PlReproved {
  const problems = new Map<string, PlPlanProblem>();
  const note = (item: string, type: PlPlanProblem['type'], what: PlPlanProblem['what'], why: string): void => {
    const found = problems.get(item);
    if (!found) problems.set(item, { item, type, what, why: [why] });
    else if (!found.why.includes(why)) found.why.push(why);
  };
  const stops = (issue: L4PlanIssue): boolean =>
    issue.code !== 'L4PLAN_UNANSWERED' && !L4_PLAN_WARN_AFTER_ONE_RETURN.has(issue.code);
  const before = new Map(ready.map(page => [page.pageId, page]));

  const badPages = new Set<string>();
  const badRows = new Set<string>();
  for (const issue of checkFrontendPlan(said.plan, sources).filter(stops)) {
    const why = `${issue.code} ${issue.where}`;
    const page = /^pages\[([^\]]*)\]/.exec(issue.where)?.[1];
    const row = /^withoutScreen\[(.*)\]$/.exec(issue.where)?.[1];
    if (page !== undefined) {
      badPages.add(page);
      note(planPageItem(page), 'error', before.has(page) ? 'pageKept' : 'pageOut', why);
    } else if (row !== undefined) {
      badRows.add(row);
      note(PL_LOG_ITEM, 'warning', 'rowOut', why);
    } else {
      note('navigation', 'error', 'missingScreen', why);
    }
  }
  const placed = new Set<string>();
  const pages = said.plan.pages.flatMap((page): PlanFrontendRound['plan']['pages'] => {
    if (!badPages.has(page.pageId)) return [page];
    const old = before.get(page.pageId);
    if (!old || placed.has(page.pageId)) return [];
    placed.add(page.pageId);
    return [old];
  });
  const plan = { ...said.plan, pages, withoutScreen: said.plan.withoutScreen.filter(row => !badRows.has(row.from)) };

  const actionIds = (list: PlanFrontendRound['plan']['pages']): Set<string> =>
    new Set(list.flatMap(page => page.does.map(action => planAnswerId(plan.frontend, page.pageId, action.actionId))));
  const kept = actionIds(pages);
  // The answers of a screen that left are not problems of their own: its line says it.
  const gone = new Set([...actionIds(said.plan.pages)].filter(id => !kept.has(id)));
  const answers = served.answers.filter(answer => !gone.has(answer.answerId));
  const bad = new Map<string, Set<string>>();
  for (const issue of checkBackendPlan({ frontend: plan.frontend, pages, answers }, sources).filter(stops)) {
    // What an offer cites does not go to the plan.
    const id = issue.where.endsWith('.offers') ? undefined : /^answers\[([^\]]*)\]/.exec(issue.where)?.[1];
    if (id === undefined) continue;
    bad.set(id, (bad.get(id) ?? new Set<string>()).add(issue.code));
    note(planOperationItem(id), 'error', 'answerOut', `${issue.code} ${issue.where}`);
  }
  const tables = new Map<string, PlanBackendRound['tables'][number]>();
  for (const table of served.tables) {
    if (tables.has(table.entity)) note(planTableItem(table.entity), 'warning', 'rowOut', `duplicate tables[${table.entity}]`);
    else tables.set(table.entity, table);
  }
  return {
    said: { ...said, plan },
    served: { ...served, answers: answers.filter(answer => !bad.has(answer.answerId)), tables: [...tables.values()] },
    refused: [...bad].map(([answerId, codes]): PlanUnanswered => ({ answerId, cause: 'refused', codes: [...codes], reason: '' })),
    problems: [...problems.values()],
  };
}

/**
 * The module may be closed with an error of its last check: a journey step on data that is neither an entity of
 * it nor brought by a connection. A register step has the line of its register.
 */
function journeyHoles(moduleName: string, sources: L4PlanSources, texts: PlLogTexts): ModuleLogEntry[] {
  const known = new Set([
    ...sources.entities.map(entity => entity.entityId),
    ...(sources.integration.connections ?? []).flatMap(row => row.entityRefs ?? []),
  ]);
  return sources.journeys.flatMap(journey => journey.business.steps
    .filter(step => !known.has(step.entity) && !planRegisterKindOf(step))
    .map((step): ModuleLogEntry => ({
      type: 'error',
      agent: PL_AGENT_NAME,
      item: `${PL_LOG_ITEM}:${journey.journeyId}.${step.stepId}`,
      what: texts.journeyHole,
      where: `l4/${moduleName}/journeys/${journey.journeyId}.defs.ts`,
      why: `unknown entity '${step.entity}'`,
      todo: 'l4',
    })));
}

/**
 * The screens as they were written, checked once after what was taken out: nothing more leaves. What would have
 * reproved is an `error` line, one for each screen (or for the navigation); the warnings, one line each. None of
 * it is in `problems`, which would stop a version under review.
 */
function afterCut(
  moduleName: string, plan: FrontendPlanDraft, sources: L4PlanSources, texts: PlLogTexts, registered: ReadonlySet<string>,
  said: ReadonlySet<string>,
): ModuleLogEntry[] {
  const still = new Map<string, ModuleLogEntry>();
  const warnings = checkFrontendPlan(plan, sources).flatMap((issue): ModuleLogEntry[] => {
    if (!L4_PLAN_WARN_AFTER_ONE_RETURN.has(issue.code)) {
      // An answer that did not come is a task with a failure already.
      if (issue.code === 'L4PLAN_UNANSWERED') return [];
      const page = /^pages\[([^\]]*)\]/.exec(issue.where)?.[1];
      const item = page === undefined ? 'navigation' : planPageItem(page);
      const why = `${issue.code} ${issue.where}`;
      const found = still.get(item);
      still.set(item, found ? { ...found, why: `${found.why}\n${why}` } : {
        type: 'error',
        agent: PL_AGENT_NAME,
        item,
        what: texts[page === undefined ? 'missingScreen' : 'pageWrong'],
        where: `l4/${moduleName}/${FRONTEND_PLAN_FILE}.json`,
        why,
        todo: 'again',
      });
      return [];
    }
    // The line of a register that was not built already says what is missing for it.
    if (issue.code === 'L4PLAN_NO_PLACE' && (registered.has(issue.where.split('.')[0]) || said.has(issue.where))) return [];
    const work = issue.code === 'L4PLAN_WORK_JOURNEY';
    return [{
      type: work ? 'error' : 'warning',
      agent: PL_AGENT_NAME,
      item: `${work ? 'navigation' : PL_LOG_ITEM}:${issue.code}:${issue.where}`,
      what: texts[work ? 'workWithoutScreen' : issue.code === 'L4PLAN_NO_PLACE' ? 'noPlace' : 'searchWithoutText'],
      where: `l4/${moduleName}/${FRONTEND_PLAN_FILE}.json`,
      why: `${issue.code} ${issue.where}`,
      todo: 'again',
    }];
  });
  return [...still.values(), ...warnings];
}

/** The prefixes of the lines that say what is in the plan files; `register:` is written apart. */
const PLAN_PREFIXES = [planPageItem(''), planOperationItem(''), planTableItem(''), PL_LOG_ITEM, 'navigation'];

/** One line for each item: what was reproved and what has a task with `failed`. The ones of before leave. */
export async function logPlPlan(
  moduleName: string,
  problems: readonly PlPlanProblem[],
  files: PlanFiles,
  served: PlanBackendRound,
  sources: L4PlanSources,
  plan: FrontendPlanDraft,
  /** Entities whose register was not built. */
  registered: ReadonlySet<string>,
): Promise<void> {
  const texts = await plLogTexts(moduleName);
  const agent = PL_AGENT_NAME;
  const lines = new Map<string, ModuleLogEntry>(problems.map(problem => [problem.item, {
    type: problem.type,
    agent,
    item: problem.item,
    what: texts[problem.what],
    where: `l4/${moduleName}/${problem.item.startsWith(planPageItem('')) || problem.item === 'navigation' ? FRONTEND_PLAN_FILE : BACKEND_PLAN_FILE}.json`,
    why: problem.why.join('\n'),
    todo: 'again',
  }]));
  for (const line of journeyHoles(moduleName, sources, texts)) lines.set(line.item, line);
  // A step on data the module does not have has its line already, and has no place for that reason.
  const said = new Set([...lines.keys()].map(item => item.slice(`${PL_LOG_ITEM}:`.length)));
  for (const line of afterCut(moduleName, plan, sources, texts, registered, said)) {
    // A screen or the navigation that already has its line only adds why.
    const first = lines.get(line.item);
    lines.set(line.item, !first ? line : { ...first, why: `${first.why}\n${line.why}` });
  }
  const ofL4 = new Set(served.answers
    .filter(answer => answer.answer === 'cannot' && answer.missing.where === 'l4')
    .map(answer => planOperationItem(answer.answerId)));
  for (const [name, tasks] of [[TOBE_FRONTEND_PLAN_FILE, files.tobeFrontend.tasks], [TOBE_BACKEND_PLAN_FILE, files.tobeBackend.tasks]] as const) {
    for (const task of tasks) {
      if (!task.failed || task.item.startsWith(planRegisterItem(''))) continue;
      const line = lines.get(task.item);
      lines.set(task.item, line ? { ...line, why: `${line.why}\n${task.failed}` } : {
        type: 'error',
        agent,
        item: task.item,
        what: texts.notDone,
        where: `l4/${moduleName}/${name}.json`,
        why: task.failed,
        todo: ofL4.has(task.item) ? 'l4' : 'again',
      });
    }
  }
  const project = moduleFile(moduleName).project;
  for (const prefix of PLAN_PREFIXES) {
    await replaceLogLines(project, moduleName, 'l4', agent, prefix,
      [...lines.values()].filter(line => line.item.startsWith(prefix)));
  }
}
