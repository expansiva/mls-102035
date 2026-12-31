/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/agentNewReleasePrompt.ts" enhancement="_102027_/l2/enhancementAgent" />

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import {
  NRP_AGENT_NAME,
  parseNrpInvocation,
  serializeNrpInvocation,
} from '/_102035_/l2/agentNewReleasePrompt/helpers/invocation.js';
import { preserveModuleRoots } from '/_102035_/l2/solution/fs.js';
import { beforeNrpEntryStep } from '/_102035_/l2/agentNewReleasePrompt/steps/entry10/entry10.js';
import { beforeNrpIndexStep } from '/_102035_/l2/agentNewReleasePrompt/steps/index10/index10.js';
import { afterNrpTriageStep, beforeNrpTriageStep } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';
import { afterNrpEditStep, beforeNrpEditStep } from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import { afterNrpGateStep, beforeNrpGateStep } from '/_102035_/l2/agentNewReleasePrompt/steps/gate40/gate40.js';
import { afterNrpReviewStep, beforeNrpReviewStep } from '/_102035_/l2/agentNewReleasePrompt/steps/review45/review45.js';
import { afterNrpAssumptionsStep, beforeNrpAssumptionsStep } from '/_102035_/l2/agentNewReleasePrompt/steps/assumptions46/assumptions46.js';
import { beforeNrpWriteStep } from '/_102035_/l2/agentNewReleasePrompt/steps/write50/write50.js';
import { prepareImproveCommandRequest } from '/_102035_/l2/solution/improve/commandRequest.js';

export function createAgent(): IAgentAsync {
  return {
    agentName: NRP_AGENT_NAME,
    agentProject: 102035,
    agentFolder: 'agentNewReleasePrompt',
    agentDescription: 'Turn a free-text request into edits of the L4 version in editing.',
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
    const project = mls.actualProject || 0;
    let invocation = parseNrpInvocation(userPrompt, project);
    if (invocation.improve) {
      const actorId = (context.message?.senderId || context.task?.owner || '').trim();
      const prepared = await prepareImproveCommandRequest({
        project, moduleName: invocation.moduleName, ids: invocation.improve, actorId,
      });
      if (!prepared.ok) return statusOnly(agent, context, `refused: ${prepared.reason}`);
      invocation = {
        project,
        moduleName: invocation.moduleName,
        request: prepared.request,
        requestAttemptId: prepared.attemptId,
        improveRef: {
          changeId: prepared.ref.changeId,
          requestRevisionId: prepared.ref.requestRevisionId,
          attemptId: prepared.attemptId,
        },
      };
    }
    const addMessage: mls.msg.AgentIntentAddMessageAI = {
      type: 'add-message-ai', skipRootLLM: true,
      request: {
        action: 'addMessageAI', agentName: agent.agentName,
        inputAI: [
          { type: 'system', content: 'agentNewReleasePrompt deterministic entry; root LLM is skipped.' },
          { type: 'human', content: invocation.request },
        ],
        taskTitle: `Prompt edit ${invocation.moduleName}`,
        threadId: context.message.threadId,
        userMessage: context.message.content,
        longTermMemory: {
          flowName: NRP_AGENT_NAME,
          moduleName: invocation.moduleName,
          ...(invocation.improveRef ? { improveRef: JSON.stringify(invocation.improveRef) } : {}),
        },
      },
    };
    return [addMessage, {
      type: 'add-step', messageId: '', threadId: context.message.threadId, taskId: '', parentStepId: 1,
      step: {
        type: 'agent', stepId: 0, interaction: null, nextSteps: [], status: 'waiting_human_input',
        agentName: NRP_AGENT_NAME, stepTitle: 'Prepare edit root',
        prompt: serializeNrpInvocation(invocation), rags: [],
        planning: { planId: 'entry10', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
      } as mls.msg.AIAgentStep,
    }];
  } catch (error) {
    console.error('[agentNewReleasePrompt] implicit entry rejected', error);
    return statusOnly(agent, context, error instanceof Error ? error.message : String(error));
  }
}

export function beforePromptStep(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  return preserveModuleRoots(() => runBeforePromptStep(agent, context, parentStep, step, hookSequential));
}

async function runBeforePromptStep(
  _agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  if (step.planning?.planId === 'entry10') return beforeNrpEntryStep(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'index10') return beforeNrpIndexStep(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'triage20') return beforeNrpTriageStep(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'edit30') return beforeNrpEditStep(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'gate40') return beforeNrpGateStep(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'review45') return beforeNrpReviewStep(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'assumptions46') return beforeNrpAssumptionsStep(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'write50') return beforeNrpWriteStep(context, parentStep, step, hookSequential);
  if (!step.planning?.planId) {
    return [update(context, parentStep, step, hookSequential, 'completed', 'Root bootstrap completed without LLM.')];
  }
  return [update(context, parentStep, step, hookSequential, 'failed', `Step ${step.planning.planId} is not enabled.`)];
}

export function afterPromptStep(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  return preserveModuleRoots(() => runAfterPromptStep(agent, context, parentStep, step, hookSequential));
}

async function runAfterPromptStep(
  _agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  if (step.planning?.planId === 'triage20') return afterNrpTriageStep(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'edit30') return afterNrpEditStep(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'gate40') return afterNrpGateStep(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'review45') return afterNrpReviewStep(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'assumptions46') return afterNrpAssumptionsStep(context, parentStep, step, hookSequential);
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
      inputAI: [{ type: 'system', content: 'Prompt entry rejected before LLM work.' }, { type: 'human', content: message }],
      taskTitle: 'Prompt edit rejected',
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
