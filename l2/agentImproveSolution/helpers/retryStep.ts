/// <mls fileReference="_102035_/l2/agentImproveSolution/helpers/retryStep.ts" enhancement="_blank" />

import { IMPROVE_AGENT_NAME } from '/_102035_/l2/agentImproveSolution/helpers/invocation.js';

/** One repair, never more: the ceiling is a rule of the flow, so it lives where both the step and the test can read it. */
export const IMPROVE_MAX_REPAIRS = 1 as const;

export interface ImproveRepairArgs {
  moduleName: string;
  direction: string;
  repairAttempt: number;
  /** What the check refused, as the model reads it. */
  gateFeedback: string;
  /** The refused answer (its first items), as JSON text, so the model keeps what was fine. */
  previous: string;
  /** The model trace lines of the refused attempts, so the done anchor lists the model of every call. */
  priorCalls: string[];
}

/** The step that asks the model again. Its planId is `<stepId>-repair-<attempt>`, as the flow documents. */
export function createImproveRepairStep(stepId: string, args: ImproveRepairArgs, title: string): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    nextSteps: [],
    status: 'waiting_human_input',
    stepTitle: `${title} (repair ${args.repairAttempt})`,
    agentName: IMPROVE_AGENT_NAME,
    prompt: JSON.stringify(args),
    rags: [],
    planning: {
      planId: `${stepId}-repair-${args.repairAttempt}`,
      dependsOn: [],
      executionMode: 'sequential',
      executionHost: 'client',
    },
  };
}
