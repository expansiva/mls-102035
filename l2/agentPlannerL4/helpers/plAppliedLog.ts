/// <mls fileReference="_102035_/l2/agentPlannerL4/helpers/plAppliedLog.ts" enhancement="_blank"/>

/**
 * The review of a version writes no log. When `/apply` makes its plan the one of the module, the `register:`
 * lines of that plan go to `l4/<module>/log.json`.
 */

import { setModuleRoot } from '/_102035_/l2/solution/fs.js';
import { readBackendPlan, readFrontendPlan, readTobeBackendPlan } from '/_102035_/l2/solution/plan/files.js';
import { planRegisters } from '/_102035_/l2/solution/plan/registers.js';
import { readL4PlanSources } from '/_102035_/l2/solution/plan/sources.js';
import { planRegisterItem } from '/_102035_/l2/solution/plan/types.js';
import { logRegisters } from '/_102035_/l2/agentPlannerL4/steps/l4files/finish.js';

export async function logAppliedRegisters(moduleName: string): Promise<void> {
  setModuleRoot(moduleName, null);
  const [plan, backend, tobe] = await Promise.all([
    readFrontendPlan(moduleName), readBackendPlan(moduleName), readTobeBackendPlan(moduleName),
  ]);
  // A module of the previous way has no plan files.
  if (!plan) return;
  const sources = await readL4PlanSources(moduleName);
  const { misfits } = planRegisters({ moduleName, sources, frontend: plan.frontend, ready: plan.pages });
  // Only the rules of a register leave it with `failed`, and the task says why.
  const unruled = (tobe?.tasks ?? []).flatMap(task => task.failed && task.item.startsWith(planRegisterItem(''))
    ? [{ answerId: task.item, cause: 'noAnswer' as const, reason: '', said: task.failed }]
    : []);
  // The registers of the applied plan that have rules: theirs went on when the new ones did not come.
  const kept = new Set((backend?.registers ?? []).filter(row => row.rules.length).map(row => planRegisterItem(row.entity)));
  await logRegisters(moduleName, misfits, unruled, kept);
}
