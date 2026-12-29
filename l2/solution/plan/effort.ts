/// <mls fileReference="_102035_/l2/solution/plan/effort.ts" enhancement="_blank"/>

/**
 * The effort of a version with a plan (`pool/l4/changeEffort.json`), written by code from the tasks of the two
 * `tobe_`, in the form `validateChangeEffort` takes: screens in the `l2` master, operations and tables in the
 * `l1` one, each task under the changes of the L4 that reach it, or under the first. A task that came into the
 * conversation with `failed` and that no change reaches stays out. PURE: no `mls.*`, no I/O.
 * With no change of the L4 there is no item to hold a task: the effort is empty and the tasks stay in `tobe_`.
 */

import { changeEffortFileStatus, mergeChangeEffort } from '/_102035_/l2/solution/gates/changeEffort/gate.js';
import { PLAN_MENU_ITEM, planContractPath, planOperationItem, planPageItem, planRegisterItem, planTableItem, type PlanTask } from '/_102035_/l2/solution/plan/types.js';
import {
  CHANGE_EFFORT_SCHEMA_VERSION,
  type ChangeEffortFile,
  type EffortAnswer,
  type EffortMaster,
  type EffortUnitRef,
  type L4DiffItem,
} from '/_102035_/l2/solution/poolPlan.js';

export interface PlanEffortInput {
  moduleName: string;
  /** Name of the frontend in the plan: the folder of the contracts. */
  frontend: string;
  base: ChangeEffortFile['base'];
  requestText: string;
  masters: EffortMaster[];
  items: L4DiffItem[];
  screenTasks: readonly PlanTask[];
  serverTasks: readonly PlanTask[];
  /** Item of the plan to the `<op> <changeId>` that reach it, as `closePlConversation` gives it. */
  touched: Readonly<Record<string, string>>;
  /** Items whose task already had `failed` before this conversation. */
  openFailed: ReadonlySet<string>;
}

/** The file without `untouched`, which the caller measures over the answers. */
export function planChangeEffort(input: PlanEffortInput): Omit<ChangeEffortFile, 'untouched'> {
  const { moduleName, items, masters, touched } = input;
  const asked = (tasks: readonly PlanTask[]): PlanTask[] =>
    tasks.filter(task => !(task.failed && input.openFailed.has(task.item) && !touched[task.item]));
  const sides = [['l2', asked(input.screenTasks)], ['l1', asked(input.serverTasks)]] as const;
  const reached = (task: PlanTask): L4DiffItem[] => {
    const why = new Set((touched[task.item] ?? '').split('; '));
    const own = items.filter(item => why.has(`${item.op} ${item.changeId}`));
    return own.length ? own : items.slice(0, 1);
  };
  const perItem = items.flatMap(item => {
    const answers = sides.flatMap(([kind, all]): EffortAnswer[] => {
      const tasks = all.filter(task => reached(task).includes(item));
      if (!tasks.length) return [];
      const master = masters.find(each => each.kind === kind);
      if (!master) throw new Error(`[l4Plan] there are ${kind} tasks and no ${kind} master in l5/project.json.`);
      const units = (what: PlanTask['do']): EffortUnitRef[] => tasks.filter(task => task.do === what).map(task => unitOf(input, task));
      const reason = tasks.filter(task => task.failed).map(task => `${task.item}: ${task.failed}`).join('; ');
      return [{
        master,
        item: item.changeId,
        status: reason ? 'abend' : 'computed',
        create: units('create'),
        regenerateDefs: units('change'),
        materialize: [],
        remove: units('remove'),
        runAgents: [],
        contract: 'keep',
        ...(reason ? { abend: { reason } } : {}),
      }];
    });
    return answers.length ? [{ item: item.changeId, answers }] : [];
  });
  return {
    schemaVersion: CHANGE_EFFORT_SCHEMA_VERSION,
    module: moduleName,
    base: input.base,
    request: { text: input.requestText, items },
    masters,
    perItem,
    merged: mergeChangeEffort(perItem),
    status: changeEffortFileStatus(perItem),
  };
}

/** The unit of a task. The defs of an operation and of a table are the L1's to name: the path is the plan's file. */
function unitOf({ moduleName, frontend }: PlanEffortInput, task: PlanTask): EffortUnitRef {
  if (task.item === PLAN_MENU_ITEM) return { kind: 'shared', id: PLAN_MENU_ITEM, path: `l4/${moduleName}/frontend.json` };
  const id = task.item.slice(task.item.indexOf(':') + 1);
  if (task.item.startsWith(planPageItem(''))) return { kind: 'page', id, path: planContractPath(moduleName, frontend, id) };
  if (task.item.startsWith(planOperationItem('')) || task.item.startsWith(planRegisterItem(''))) {
    return { kind: 'usecase', id, path: `l4/${moduleName}/backend.json` };
  }
  if (task.item.startsWith(planTableItem(''))) {
    const table = id.charAt(0).toLowerCase() + id.slice(1);
    return { kind: 'table', id: table, path: `l4/${moduleName}/backend.json` };
  }
  if (task.item.startsWith('rule:')) return { kind: 'usecase', id, path: `l4/${moduleName}/rules.defs.ts` };
  if (task.item.startsWith('field:')) {
    const entity = id.split('.')[0];
    return { kind: 'usecase', id, path: `l4/${moduleName}/ontology/${entity}.defs.ts` };
  }
  throw new Error(`[l4Plan] the task '${task.item}' is not of a page, the menu, an operation, a register, a table, a rule or a field.`);
}
