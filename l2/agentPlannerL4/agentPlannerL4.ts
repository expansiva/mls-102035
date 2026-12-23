/// <mls fileReference="_102035_/l2/agentPlannerL4/agentPlannerL4.ts" enhancement="_102027_/l2/enhancementAgent"/>

import { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { plAdoptText } from '/_102035_/l2/agentPlannerL4/helpers/plAdopt.js';
import { plImplementedText } from '/_102035_/l2/agentPlannerL4/helpers/plImplemented.js';
import { plApplyText } from '/_102035_/l2/agentPlannerL4/helpers/plApply.js';
import { plSealText } from '/_102035_/l2/agentPlannerL4/helpers/plSeal.js';
import { plLanguagesText } from '/_102035_/l2/agentPlannerL4/helpers/plLanguages.js';
import { setModuleRoot } from '/_102035_/l2/solution/fs.js';
import {
  PL_AGENT_NAME,
  buildPlPlannedSteps,
  existingModuleName,
  gatherPlEntryFacts,
  isPlStepId,
  parsePlInvocation,
  plEntryRefusal,
  plL4FilesRefusal,
  type PlStepId,
} from '/_102035_/l2/agentPlannerL4/helpers/plCore.js';
import {
  drainWaitingSiblings,
  hooksFor,
  planIdOf,
  updateStatus,
} from '/_102035_/l2/agentPlannerL4/helpers/plDispatch.js';
import '/_102035_/l2/agentPlannerL4/steps/entry10/agentPlEntry.js';
import '/_102035_/l2/agentPlannerL4/steps/diff20/agentPlDiff.js';
import '/_102035_/l2/agentPlannerL4/steps/dispatch20/agentPlDispatch.js';
import '/_102035_/l2/agentPlannerL4/steps/loop30/agentPlLoop.js';
import { createPlL4FilesStep } from '/_102035_/l2/agentPlannerL4/steps/l4files/agentPlL4Files.js';
import { plL4FilesEntryRefusal } from '/_102035_/l2/agentPlannerL4/steps/l4files/conversation.js';

export function createAgent(): IAgentAsync {
  return {
    agentName: PL_AGENT_NAME,
    agentProject: 102035,
    agentFolder: 'agentPlannerL4',
    agentDescription: 'L4 planner — wipes the module pool, lists artifacts, writes pool/l2, and orchestrates L2 → L1 → L2 by steps in the same task.',
    visibility: 'public',
    beforePromptImplicit,
    beforePromptStep,
    afterPromptStep,
  };
}

async function beforePromptImplicit(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  userPrompt: string,
): Promise<mls.msg.AgentIntent[]> {
  const invocation = parsePlInvocation(userPrompt || '');
  const badOptions = plL4FilesRefusal(invocation);
  if (badOptions) return statusTask(agent, context, badOptions);
  if (invocation.adopt) return statusTask(agent, context, await plAdoptText(invocation.module));
  if (invocation.apply) return statusTask(agent, context, await plApplyText(invocation.module, { ownerId: context.message?.senderId || context.task?.owner || '' }));
  if (invocation.seal) return statusTask(agent, context, await plSealText(invocation.module));
  if (invocation.languages) return statusTask(agent, context, await plLanguagesText(invocation.module, invocation.languages.codes, invocation.languages.defaultLanguage));
  if (invocation.implemented) return statusTask(agent, context, await plImplementedText(invocation.module, invocation.confirm, { ownerId: context.message?.senderId || context.task?.owner || '' }));
  setModuleRoot(invocation.module, invocation.candidate || null);
  const facts = await gatherPlEntryFacts(invocation.module);
  const refusal = plEntryRefusal(invocation, facts);
  if (refusal) return statusTask(agent, context, refusal);

  const moduleName = existingModuleName(invocation.module) || invocation.module;
  const l4FilesRefused = invocation.l4Files ? await plL4FilesEntryRefusal(moduleName, invocation.answers) : '';
  if (l4FilesRefused) return statusTask(agent, context, l4FilesRefused);
  const addMessage: mls.msg.AgentIntentAddMessageAI = {
    type: 'add-message-ai',
    skipRootLLM: true,
    request: {
      action: 'addMessageAI',
      agentName: agent.agentName,
      inputAI: [
        { type: 'system', content: 'agentPlannerL4 deterministic bootstrap. The root LLM is skipped by AgentIntentAddMessageAI.skipRootLLM.' },
        { type: 'human', content: moduleName },
      ],
      taskTitle: `plan ${moduleName}`,
      threadId: context.message.threadId,
      userMessage: context.message.content,
      longTermMemory: {
        taskName: 'plannerL4',
        flowName: PL_AGENT_NAME,
        moduleName,
        candidate: invocation.candidate,
        ...(invocation.fast ? { fastMode: 'true' } : {}),
        ...(invocation.l4Files ? { l4Files: 'true' } : {}),
        ...(invocation.answers ? { l4FilesAnswers: 'true' } : {}),
      },
    },
  };

  const planned = invocation.l4Files ? [createPlL4FilesStep(moduleName)] : buildPlPlannedSteps(moduleName);
  const steps = planned.map(step => addStepIntent(context, step));
  return [addMessage, ...steps];
}

async function beforePromptStep(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  args?: string,
): Promise<mls.msg.AgentIntent[]> {
  const planId = planIdOf(step);
  const hooks = hooksFor(planId);
  if (hooks?.beforePromptStep) return hooks.beforePromptStep(agent, context, parentStep, step, hookSequential, args);
  if (isPlStepId(planId)) return notImplemented(context, parentStep, step, hookSequential, planId);
  return [updateStatus(context, parentStep, step, hookSequential, 'completed', 'Root bootstrap completed (no model).')];
}

async function afterPromptStep(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  args?: string,
): Promise<mls.msg.AgentIntent[]> {
  const planId = planIdOf(step);
  const hooks = hooksFor(planId);
  if (hooks?.afterPromptStep) return hooks.afterPromptStep(agent, context, parentStep, step, hookSequential, args);
  if (isPlStepId(planId)) return notImplemented(context, parentStep, step, hookSequential, planId);
  return [updateStatus(context, parentStep, step, hookSequential, 'completed', 'Root bootstrap completed (no model).')];
}

async function notImplemented(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  stepId: PlStepId,
): Promise<mls.msg.AgentIntent[]> {
  const traceMsg = `step ${stepId} not implemented yet`;
  return [
    ...drainWaitingSiblings(context, step, hookSequential, `stopped: awaiting step ${stepId}`, { onlyUnimplemented: true }),
    updateStatus(context, parentStep, step, hookSequential, 'completed', traceMsg),
  ];
}

function addStepIntent(context: mls.msg.ExecutionContext, step: mls.msg.AIPayload): mls.msg.AgentIntentAddStep {
  return {
    type: 'add-step',
    messageId: '',
    threadId: context.message.threadId,
    taskId: '',
    parentStepId: 1,
    step,
  };
}

function plStatusMessage(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  message: string,
): mls.msg.AgentIntentAddMessageAI {
  return {
    type: 'add-message-ai',
    skipRootLLM: true,
    request: {
      action: 'addMessageAI',
      agentName: agent.agentName,
      inputAI: [
        { type: 'system', content: `<!-- modelType: general -->\n${message}` },
        { type: 'human', content: message },
      ],
      taskTitle: 'planner L4',
      threadId: context.message.threadId,
      userMessage: context.message.content,
      longTermMemory: { taskName: 'plannerL4', flowName: PL_AGENT_NAME, statusOnly: 'true' },
    },
  };
}

function statusTask(agent: IAgentMeta, context: mls.msg.ExecutionContext, message: string): mls.msg.AgentIntent[] {
  const addMessage = plStatusMessage(agent, context, message);
  const result: mls.msg.AIPayload = {
    type: 'result',
    stepId: 0,
    status: 'completed',
    interaction: null,
    nextSteps: [],
    stepTitle: 'Status',
    result: message,
    planning: { planId: 'status', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIResultStep;
  return [addMessage, addStepIntent(context, result)];
}
