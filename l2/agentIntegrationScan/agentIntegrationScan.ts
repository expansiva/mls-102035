/// <mls fileReference="_102035_/l2/agentIntegrationScan/agentIntegrationScan.ts" enhancement="_blank" />

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { SCAN_AGENT_NAME, parseScanInvocation, serializeScanInvocation } from '/_102035_/l2/agentIntegrationScan/helpers/invocation.js';
import { beforeScanEntryStep } from '/_102035_/l2/agentIntegrationScan/steps/entry10/entry10.js';
import { afterScanStep, beforeScanStep } from '/_102035_/l2/agentIntegrationScan/steps/scan20/scan20.js';

export function createAgent(): IAgentAsync {
  return {
    agentName: SCAN_AGENT_NAME,
    agentProject: 102035,
    agentFolder: 'agentIntegrationScan',
    agentDescription: 'Measure which offered fields can fill the fields an arrival needs, asking the decision alias in batches, with a cost ceiling.',
    visibility: 'private',
    beforePromptImplicit,
    beforePromptStep,
    afterPromptStep,
  };
}

export async function beforePromptImplicit(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  userPrompt: string,
): Promise<mls.msg.AgentIntent[]> {
  try {
    const invocation = parseScanInvocation(userPrompt);
    const addMessage: mls.msg.AgentIntentAddMessageAI = {
      type: 'add-message-ai', skipRootLLM: true,
      request: {
        action: 'addMessageAI', agentName: agent.agentName,
        inputAI: [
          { type: 'system', content: 'agentIntegrationScan deterministic entry; root LLM is skipped.' },
          { type: 'human', content: `Integration scan, mode ${invocation.mode}.` },
        ],
        taskTitle: `Integration scan ${invocation.mode}`,
        threadId: context.message.threadId,
        userMessage: context.message.content,
        longTermMemory: { flowName: SCAN_AGENT_NAME },
      },
    };
    return [addMessage, {
      type: 'add-step', messageId: '', threadId: context.message.threadId, taskId: '', parentStepId: 1,
      step: {
        type: 'agent', stepId: 0, interaction: null, nextSteps: [], status: 'waiting_human_input',
        agentName: SCAN_AGENT_NAME, stepTitle: 'Prepare scan root',
        prompt: serializeScanInvocation(invocation), rags: [],
        planning: { planId: 'entry10', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
      } as mls.msg.AIAgentStep,
    }];
  } catch (error) {
    console.error('[agentIntegrationScan] implicit entry rejected', error);
    return statusOnly(agent, context, error instanceof Error ? error.message : String(error));
  }
}

export async function beforePromptStep(
  _agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  if (step.planning?.planId === 'entry10') return beforeScanEntryStep(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'scan20') return beforeScanStep(context, parentStep, step, hookSequential);
  if (!step.planning?.planId) {
    return [update(context, parentStep, step, hookSequential, 'completed', 'Root bootstrap completed without LLM.')];
  }
  return [update(context, parentStep, step, hookSequential, 'failed', `Step ${step.planning.planId} is not enabled.`)];
}

/** Only scan20 calls the model, so only scan20 has an after hook. */
export async function afterPromptStep(
  _agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  if (step.planning?.planId === 'scan20') return afterScanStep(context, parentStep, step, hookSequential);
  return [];
}

export function update(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIPayload,
  step: mls.msg.AIPayload,
  hookSequential: number,
  status: mls.msg.AIStepStatus,
  traceMsg: string,
): mls.msg.AgentIntentUpdateStatus {
  return {
    type: 'update-status', messageId: context.message.orderAt, threadId: context.message.threadId,
    taskId: context.task?.PK || '', parentStepId: parentStep.stepId, stepId: step.stepId,
    hookSequential, status, cleaner: 'input_output', traceMsg,
  };
}

function statusOnly(agent: IAgentMeta, context: mls.msg.ExecutionContext, message: string): mls.msg.AgentIntent[] {
  const addMessage: mls.msg.AgentIntentAddMessageAI = {
    type: 'add-message-ai', skipRootLLM: true,
    request: {
      action: 'addMessageAI', agentName: agent.agentName,
      inputAI: [{ type: 'system', content: 'Integration scan entry rejected before any work.' }, { type: 'human', content: message }],
      taskTitle: 'Integration scan rejected',
      threadId: context.message.threadId,
      userMessage: context.message.content,
    },
  };
  return [addMessage, {
    type: 'add-step', messageId: '', threadId: context.message.threadId, taskId: '', parentStepId: 1,
    step: {
      type: 'result', stepId: 0, interaction: null, nextSteps: [], status: 'completed',
      stepTitle: 'Status', result: message,
      planning: { planId: 'status', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
    } as mls.msg.AIResultStep,
  }];
}
