/// <mls fileReference="_102035_/l2/agentImproveSolution/agentImproveSolution.ts" enhancement="_blank" />

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import {
  IMPROVE_AGENT_NAME,
  parseImproveInvocation,
  serializeImproveInvocation,
} from '/_102035_/l2/agentImproveSolution/helpers/invocation.js';
import { preserveModuleRoots } from '/_102035_/l2/solution/fs.js';
import { beforeImproveEntryStep } from '/_102035_/l2/agentImproveSolution/steps/entry10/entry10.js';
import { beforeImproveContextStep } from '/_102035_/l2/agentImproveSolution/steps/context10/context10.js';
import {
  afterImproveNotesStep,
  beforeImproveNotesStep,
} from '/_102035_/l2/agentImproveSolution/steps/notes25/notes25.js';
import {
  afterImprovePracticesStep,
  beforeImprovePracticesStep,
} from '/_102035_/l2/agentImproveSolution/steps/practices27/practices27.js';
import {
  afterImproveResearchStep,
  beforeImproveResearchStep,
} from '/_102035_/l2/agentImproveSolution/steps/research20/research20.js';
import {
  afterImproveMoscowStep,
  beforeImproveMoscowStep,
} from '/_102035_/l2/agentImproveSolution/steps/moscow30/moscow30.js';
import { beforeImproveWriteStep } from '/_102035_/l2/agentImproveSolution/steps/write40/write40.js';

export function createAgent(): IAgentAsync {
  return {
    agentName: IMPROVE_AGENT_NAME,
    agentProject: 102035,
    agentFolder: 'agentImproveSolution',
    agentDescription: 'Read a generated module and suggest prioritized improvements. Writes only the analysis.',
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
    const invocation = parseImproveInvocation(userPrompt, project);
    const addMessage: mls.msg.AgentIntentAddMessageAI = {
      type: 'add-message-ai', skipRootLLM: true,
      request: {
        action: 'addMessageAI', agentName: agent.agentName,
        inputAI: [
          { type: 'system', content: 'agentImproveSolution deterministic entry; root LLM is skipped.' },
          { type: 'human', content: invocation.mode === 'notes'
            ? 'Bring the layer notebooks together.'
            : invocation.mode === 'practices'
              ? 'Say which practices fit the module.'
              : invocation.direction },
        ],
        taskTitle: `Improve ${invocation.moduleName}`,
        threadId: context.message.threadId,
        userMessage: context.message.content,
        longTermMemory: {
          flowName: IMPROVE_AGENT_NAME,
          moduleName: invocation.moduleName,
        },
      },
    };
    return [addMessage, {
      type: 'add-step', messageId: '', threadId: context.message.threadId, taskId: '', parentStepId: 1,
      step: {
        type: 'agent', stepId: 0, interaction: null, nextSteps: [], status: 'waiting_human_input',
        agentName: IMPROVE_AGENT_NAME, stepTitle: 'Prepare improve root',
        prompt: serializeImproveInvocation(invocation), rags: [],
        planning: { planId: 'entry10', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
      } as mls.msg.AIAgentStep,
    }];
  } catch (error) {
    console.error('[agentImproveSolution] implicit entry rejected', error);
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
  if (step.planning?.planId === 'entry10') return beforeImproveEntryStep(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'context10') return beforeImproveContextStep(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'research20') return beforeImproveResearchStep(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'moscow30') return beforeImproveMoscowStep(context, parentStep, step, hookSequential);
  if (isNotesStep(step)) return beforeImproveNotesStep(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'practices27') return beforeImprovePracticesStep(context, parentStep, step, hookSequential);
  if (step.planning?.planId === 'write40') return beforeImproveWriteStep(context, parentStep, step, hookSequential);
  if (!step.planning?.planId) {
    return [update(context, parentStep, step, hookSequential, 'completed', 'Root bootstrap completed without LLM.')];
  }
  return [update(context, parentStep, step, hookSequential, 'failed', `Step ${step.planning.planId} is not enabled.`)];
}

/** `notes25` and its one repair turn. */
function isNotesStep(step: mls.msg.AIAgentStep): boolean {
  return step.planning?.planId === 'notes25' || step.planning?.planId === 'notes25-repair-1';
}

/** Only the model steps have an after hook: research20, moscow30, notes25 and practices27. write40 has no model and works in its before hook. */
export function afterPromptStep(
  _agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  return preserveModuleRoots(async () => {
    if (step.planning?.planId === 'research20') return afterImproveResearchStep(context, parentStep, step, hookSequential);
    if (step.planning?.planId === 'moscow30') return afterImproveMoscowStep(context, parentStep, step, hookSequential);
    if (isNotesStep(step)) return afterImproveNotesStep(context, parentStep, step, hookSequential);
    if (step.planning?.planId === 'practices27') return afterImprovePracticesStep(context, parentStep, step, hookSequential);
    return [];
  });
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
      inputAI: [{ type: 'system', content: 'Improve entry rejected before any work.' }, { type: 'human', content: message }],
      taskTitle: 'Improve rejected',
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
