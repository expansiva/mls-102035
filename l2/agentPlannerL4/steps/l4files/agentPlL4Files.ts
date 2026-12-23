/// <mls fileReference="_102035_/l2/agentPlannerL4/steps/l4files/agentPlL4Files.ts" enhancement="_blank"/>

/**
 * `@@agentPlannerL4 <module> /l4files`: the conversation of the two planners over the four plan files. The
 * frontend side plans the screens, the backend side answers each action, and what stays open goes back, up
 * to three rounds. Each side is a step of its own agent; this step waits for it, reads its `round-<n>.json`
 * and decides who is asked next. No model call here.
 */

import { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { getAllSteps } from '/_102027_/l2/aiAgentHelper.js';
import {
  PL_AGENT_NAME,
  PL_L4FILES_STEP_ID,
  plannerAgentPresent,
  plRoundTitle,
} from '/_102035_/l2/agentPlannerL4/helpers/plCore.js';
import { addPlStep, PL_STEP_HOOKS, updateStatus } from '/_102035_/l2/agentPlannerL4/helpers/plDispatch.js';
import {
  clearPlConversation,
  writeMissingReadyPlans,
  PL_TALK_MAX_ROUND,
  PL_TALK_SIDES,
  plBackendInput,
  plOpenActs,
  plTalkAskFile,
  plTalkFile,
  plTalkPlanId,
  plUnanswered,
  readPlRound,
  removePlPool,
  writePlOpenRound,
  type PlTalkSide,
} from '/_102035_/l2/agentPlannerL4/steps/l4files/conversation.js';
import { displayPath, setModuleRoot } from '/_102035_/l2/solution/fs.js';
import type { PlanBackendRound, PlanFrontendRound, PlanStepArgs } from '/_102035_/l2/solution/plan/types.js';

const TITLE = 'Plan files';

/** What a hook of this step works with. */
interface Talk {
  context: mls.msg.ExecutionContext;
  parentStep: mls.msg.AIAgentStep;
  step: mls.msg.AIAgentStep;
  hookSequential: number;
  moduleName: string;
  /** `/answers`: only the first round of the backend side. */
  answersOnly: boolean;
}

/** The side and the round a wait step is waiting for. */
interface Awaited {
  side: PlTalkSide;
  round: number;
}

export function createPlL4FilesStep(moduleName: string): mls.msg.AIAgentStep {
  return ownStep(PL_L4FILES_STEP_ID, [], { moduleName });
}

export async function beforePlL4FilesPromptStep(
  _agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  try {
    const moduleName = memoryString(context, 'moduleName');
    if (!moduleName) throw new Error('[l4files] the task has no moduleName.');
    setModuleRoot(moduleName, null);
    const talk: Talk = {
      context, parentStep, step, hookSequential, moduleName,
      answersOnly: memoryString(context, 'l4FilesAnswers') === 'true',
    };
    if (step.planning?.planId !== PL_L4FILES_STEP_ID) return await afterSide(talk);
    await clearPlConversation(moduleName, talk.answersOnly);
    return askSide(talk, { side: talk.answersOnly ? 'l1' : 'l2', round: 1 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', message)];
  }
}

export async function afterPlL4FilesPromptStep(
  _agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const message = 'l4files is deterministic and must never receive an LLM response.';
  return [updateStatus(context, parentStep, step, hookSequential, 'failed', message)];
}

/**
 * A side's step finishing does not end its round: it may have scheduled corrections and second questions.
 * With all of them over, `round-<n>.json` says whether the round was delivered.
 */
async function afterSide(talk: Talk): Promise<mls.msg.AgentIntent[]> {
  const { moduleName, context, parentStep, step, hookSequential } = talk;
  const awaited = parseAwaited(step.prompt);
  const { side, round } = awaited;
  const sideAgents: string[] = [PL_TALK_SIDES.l2.agentName, PL_TALK_SIDES.l1.agentName];
  const theirs = getAllSteps(context.task?.iaCompressed?.nextSteps)
    .filter((item): item is mls.msg.AIAgentStep => item.type === 'agent' && sideAgents.includes(item.agentName));

  const failed = theirs.find(item => item.status === 'failed');
  if (failed) throw new Error(`[l4files] ${failed.agentName} step ${failed.planning?.planId || ''} failed.`);
  const open = theirs.filter(item => item.status !== 'completed').map(item => item.planning?.planId || '');
  if (open.length) {
    return [
      addPlStep(context, parentStep, waitStep(talk, open, awaited)),
      updateStatus(context, parentStep, step, hookSequential, 'completed', `l4files waiting for ${open.join(', ')}.`),
    ];
  }

  const said = await readPlRound(moduleName, side, round);
  if (!said) {
    const { agentName, folder } = PL_TALK_SIDES[side];
    throw new Error(`[l4files] ${agentName} finished round ${round} without ${displayPath(plTalkFile(moduleName, `${folder}/round-${round}.json`))}: it may not handle the l4Files step yet, or it stopped without delivering.`);
  }

  if (side === 'l2') {
    if (round > 1 && !await plBackendInput(moduleName, said as PlanFrontendRound)) {
      return finish(talk, round, []);
    }
    return askSide(talk, { side: 'l1', round });
  }

  const acts = await plOpenActs(moduleName, (said as PlanBackendRound).doubts);
  // Offers alone send the screen side back once, after the first round.
  const goesBack = acts.items.length > 0 || (round === 1 && acts.offers.length > 0);
  if (talk.answersOnly || round >= PL_TALK_MAX_ROUND || !goesBack) {
    return finish(talk, round, acts.items.map(item => item.answerId));
  }
  await writePlOpenRound(moduleName, round + 1, acts);
  return askSide(talk, { side: 'l2', round: round + 1 });
}

function askSide(talk: Talk, awaited: Awaited): mls.msg.AgentIntent[] {
  const { context, parentStep, step, hookSequential, moduleName } = talk;
  const { side, round } = awaited;
  const { agentName } = PL_TALK_SIDES[side];
  if (!plannerAgentPresent(agentName)) {
    throw new Error(`[l4files] ${agentName} is not available in this project: /l4files needs it.`);
  }
  const planId = plTalkPlanId(side, round);
  const file = plTalkAskFile(side, round);
  const asked: PlanStepArgs = { moduleName, l4Files: true, round, ...(file ? { file } : {}) };
  return [
    addPlStep(context, parentStep, {
      type: 'agent',
      stepId: 0,
      interaction: null,
      stepTitle: plRoundTitle(side, round),
      status: 'waiting_human_input',
      nextSteps: [],
      agentName,
      prompt: JSON.stringify(asked),
      rags: [],
      planning: { planId, dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
    } as mls.msg.AIAgentStep),
    addPlStep(context, parentStep, waitStep(talk, [planId], awaited)),
    updateStatus(context, parentStep, step, hookSequential, 'completed', `l4files waiting for ${planId}.`),
  ];
}

function waitStep(talk: Talk, dependsOn: string[], awaited: Awaited): mls.msg.AIAgentStep {
  const tick = Number(/-wait-(\d+)$/.exec(talk.step.planning?.planId || '')?.[1] ?? 0) + 1;
  return ownStep(`${PL_L4FILES_STEP_ID}-wait-${tick}`, dependsOn, { moduleName: talk.moduleName, ...awaited });
}

function ownStep(planId: string, dependsOn: string[], prompt: Record<string, unknown>): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: TITLE,
    status: dependsOn.length ? 'waiting_dependency' : 'waiting_human_input',
    nextSteps: [],
    agentName: PL_AGENT_NAME,
    prompt: JSON.stringify({ planId, ...prompt }),
    rags: [],
    planning: { planId, dependsOn, executionMode: 'sequential', executionHost: 'client' },
  };
}

/**
 * The end of a conversation that did not fail. With everything answered `pool/` goes; with something missing
 * it did not end well: the plan stays as it is, `pool/` too, and no other round is asked.
 */
async function finish(talk: Talk, rounds: number, open: string[]): Promise<mls.msg.AgentIntent[]> {
  const { context, parentStep, step, hookSequential, moduleName } = talk;
  await writeMissingReadyPlans(moduleName);
  const unanswered = await plUnanswered(moduleName);
  const stayed = unanswered.length ? [] : await removePlPool(moduleName);
  const left = unanswered.length
    ? `${unanswered.length} without an answer: ${unanswered.join(', ')}; pool/ kept`
    : open.length ? `${open.length} act(s) still open in tobe_backend.json` : 'nothing open';
  const pool = stayed.length ? ` pool/ was not fully removed: ${stayed.join(', ')}.` : '';
  const status = `l4files done after round ${rounds}: ${left}.${pool}`;
  return [
    addPlStep(context, parentStep, {
      type: 'result',
      stepId: 0,
      interaction: null,
      stepTitle: `${TITLE} done`,
      status: 'completed',
      nextSteps: [],
      result: JSON.stringify({ moduleName, rounds, open, unanswered, completedStep: PL_L4FILES_STEP_ID }),
      planning: { planId: `${PL_L4FILES_STEP_ID}-done`, dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
    } as mls.msg.AIResultStep),
    updateStatus(context, parentStep, step, hookSequential, 'completed', status),
  ];
}

function parseAwaited(prompt: string | undefined): Awaited {
  const value = JSON.parse(String(prompt || '{}')) as Partial<Awaited>;
  if ((value.side !== 'l2' && value.side !== 'l1') || typeof value.round !== 'number') {
    throw new Error('[l4files] the wait step does not say which side and round it waits for.');
  }
  return { side: value.side, round: value.round };
}

function memoryString(context: mls.msg.ExecutionContext, key: string): string {
  const value = context.task?.iaCompressed?.longMemory?.[key];
  return typeof value === 'string' ? value.trim() : '';
}

PL_STEP_HOOKS.l4files = {
  beforePromptStep: beforePlL4FilesPromptStep,
  afterPromptStep: afterPlL4FilesPromptStep,
};
