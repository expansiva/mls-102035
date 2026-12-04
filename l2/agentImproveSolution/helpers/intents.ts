/// <mls fileReference="_102035_/l2/agentImproveSolution/helpers/intents.ts" enhancement="_blank" />

import { getAllSteps } from '/_102027_/l2/aiAgentHelper.js';

export function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function intentBase(context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep): {
  messageId: string; threadId: string; taskId: string; parentStepId: number;
} {
  return {
    messageId: context.message.orderAt, threadId: context.message.threadId,
    taskId: context.task?.PK || '', parentStepId: parentStep.stepId,
  };
}

/** A completed marker step that carries what its successor needs: `result` is JSON. */
export function doneAnchorStep(planId: string, title: string, result: Record<string, unknown>): mls.msg.AIResultStep {
  return {
    type: 'result', stepId: 0, interaction: null, nextSteps: [], status: 'completed',
    stepTitle: title, result: JSON.stringify(result),
    planning: { planId, dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
  };
}

/** The JSON a done anchor of this task carries, or null when the task has no such anchor. */
export function readAnchorResult(context: mls.msg.ExecutionContext, planId: string): Record<string, unknown> | null {
  const anchor = getAllSteps(context.task?.iaCompressed?.nextSteps)
    .find(step => step.type === 'result' && step.planning?.planId === planId);
  if (!anchor || anchor.type !== 'result') return null;
  try {
    const parsed: unknown = JSON.parse(anchor.result);
    return isRecord(parsed) ? parsed : null;
  } catch (error) {
    console.error(`[agentImproveSolution] anchor ${planId} is not JSON`, error);
    return null;
  }
}
