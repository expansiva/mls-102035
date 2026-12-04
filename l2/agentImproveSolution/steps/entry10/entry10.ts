/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/entry10/entry10.ts" enhancement="_blank" />

import {
  IMPROVE_AGENT_NAME,
  parseImproveInvocation,
  serializeImproveInvocation,
} from '/_102035_/l2/agentImproveSolution/helpers/invocation.js';
import { fileExists, moduleFile, setModuleRoot } from '/_102035_/l2/solution/fs.js';

export function createContext10Step(prompt: string): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    nextSteps: [],
    status: 'waiting_human_input',
    agentName: IMPROVE_AGENT_NAME,
    stepTitle: 'Read the module',
    prompt,
    rags: [],
    planning: { planId: 'context10', dependsOn: ['entry10-done'], executionMode: 'sequential', executionHost: 'client' },
  };
}

/** Reads only: checks the invocation and that the canonical module exists. Nothing is written. */
export async function beforeImproveEntryStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const base = {
    messageId: context.message.orderAt, threadId: context.message.threadId,
    taskId: context.task?.PK || '', parentStepId: parentStep.stepId,
  };
  try {
    const project = mls.actualProject || 0;
    const invocation = parseImproveInvocation(String(step.prompt || ''), project);
    setModuleRoot(invocation.moduleName, null);
    if (!fileExists(moduleFile(invocation.moduleName))) throw new Error(`Module ${invocation.moduleName} is missing.`);
    return [
      {
        type: 'add-step', ...base, step: {
          type: 'result', stepId: 0, status: 'completed', interaction: null, nextSteps: [],
          stepTitle: 'Entry verified',
          result: JSON.stringify({
            project, moduleName: invocation.moduleName, direction: invocation.direction, nextStep: 'context10',
          }),
          planning: { planId: 'entry10-done', dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
        } as mls.msg.AIResultStep,
      },
      { type: 'add-step', ...base, step: createContext10Step(serializeImproveInvocation(invocation)) },
      {
        type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'completed',
        cleaner: 'input_output',
        traceMsg: `entry10: module ${invocation.moduleName} found.`,
      },
    ];
  } catch (error) {
    console.error('[agentImproveSolution] entry10 failed', error);
    return [{
      type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'failed',
      cleaner: 'input_output',
      traceMsg: error instanceof Error ? error.message : String(error),
    }];
  }
}
