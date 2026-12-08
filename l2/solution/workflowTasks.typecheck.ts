/// <mls fileReference="_102035_/l2/solution/workflowTasks.typecheck.ts" enhancement="_blank"/>

/**
 * Compiled by `tsc -p tsconfig.frontend.json` (`l2/**`, and that config excludes `*.test.ts`).
 * `tsconfig.backend.json` excludes `l2`, so this file is the type test the frontend compiler runs.
 */

import type { Ns5WorkflowTaskView, Ns5WorkflowTriggerView } from '/_102035_/l2/solution/workflowTasks.js';

export function ns5WorkflowTaskEntityRefIsNotOnAPerson(task: Ns5WorkflowTaskView): void {
  if (task.kind === 'human') {
    // @ts-expect-error entityRef is not a field of a human task
    void task.entityRef;
  }
  if (task.kind === 'alert') {
    // @ts-expect-error entityRef is not a field of an alert task
    void task.entityRef;
  }
}

export function ns5WorkflowTriggerFieldsBelongToTheirKind(trigger: Ns5WorkflowTriggerView): void {
  if (trigger.kind === 'manual') {
    // @ts-expect-error schedule is not a field of a manual trigger
    void trigger.schedule;
  }
  if (trigger.kind === 'event') {
    // @ts-expect-error actorRef is not a field of an event trigger
    void trigger.actorRef;
  }
}
