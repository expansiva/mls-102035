/// <mls fileReference="_102035_/l2/agentIntegrationScan/helpers/intents.ts" enhancement="_blank" />

export interface IntentBase {
  messageId: string;
  threadId: string;
  taskId: string;
  parentStepId: number;
}

export function intentBase(context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep): IntentBase {
  return {
    messageId: context.message.orderAt, threadId: context.message.threadId,
    taskId: context.task?.PK || '', parentStepId: parentStep.stepId,
  };
}

/** A completed result step that nobody runs: it only carries JSON for the supervisor and for the steps after it. */
export function resultStep(planId: string, title: string, result: unknown): mls.msg.AIResultStep {
  return {
    type: 'result', stepId: 0, interaction: null, nextSteps: [], status: 'completed',
    stepTitle: title, result: JSON.stringify(result),
    planning: { planId, dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
  };
}

export function completed(
  base: IntentBase,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  traceMsg: string,
): mls.msg.AgentIntentUpdateStatus {
  return { type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'completed', cleaner: 'input_output', traceMsg };
}

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
