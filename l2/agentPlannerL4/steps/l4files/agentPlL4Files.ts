/// <mls fileReference="_102035_/l2/agentPlannerL4/steps/l4files/agentPlL4Files.ts" enhancement="_blank"/>

/**
 * `@@agentPlannerL4 <module> /l4files`: the conversation of the two planners over the four plan files. The
 * frontend side plans the screens, the backend side answers each action, and what stays open goes back, up
 * to three rounds. Each side is a step of its own agent; this step waits for it, reads its `round-<n>.json`
 * and decides who is asked next. The four files are written once, at the end. No model call here.
 */

import { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { getAllSteps } from '/_102027_/l2/aiAgentHelper.js';
import {
  PL_AGENT_NAME,
  PL_L4FILES_STEP_ID,
  candidateRootOf,
  plannerAgentPresent,
  plRoundTitle,
} from '/_102035_/l2/agentPlannerL4/helpers/plCore.js';
import { PL_LOG_ITEM, plLogRunLine } from '/_102035_/l2/agentPlannerL4/helpers/plLog.js';
import { addPlStep, PL_STEP_HOOKS, updateStatus } from '/_102035_/l2/agentPlannerL4/helpers/plDispatch.js';
import {
  clearPlConversation,
  PL_TALK_MAX_ROUND,
  PL_TALK_SIDES,
  plBackendInput,
  plOpenActs,
  plTalkAskFile,
  plTalkFile,
  plTalkPlanId,
  readPlRound,
  removePlPool,
  writePlOpenRound,
  type PlTalkSide,
} from '/_102035_/l2/agentPlannerL4/steps/l4files/conversation.js';
import { closePlConversation } from '/_102035_/l2/agentPlannerL4/steps/l4files/finish.js';
import { dropPlVersionPlan, preparePlVersion, readPlVersionItems, writePlVersionEffort } from '/_102035_/l2/agentPlannerL4/steps/l4files/version.js';
import { displayPath, moduleFile, readDefsJson, setModuleRoot } from '/_102035_/l2/solution/fs.js';
import type { PlanBackendRound, PlanFrontendRound, PlanStepArgs } from '/_102035_/l2/solution/plan/types.js';
import { isUnusedRuleTask, planServerRedo } from '/_102035_/l2/solution/plan/marks.js';
import type { Ns5ModuleArtifact } from '/_102035_/l2/solution/types.js';

const TITLE = 'Plan files';

/** What a hook of this step works with. */
interface Talk {
  context: mls.msg.ExecutionContext;
  parentStep: mls.msg.AIAgentStep;
  step: mls.msg.AIAgentStep;
  hookSequential: number;
  moduleName: string;
  /** The task reviews the plan in the root of a version (`/candidate`), not in the module. */
  version: boolean;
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
  const moduleName = memoryString(context, 'moduleName');
  const candidate = memoryString(context, 'candidate');
  try {
    if (!moduleName) throw new Error('[l4files] the task has no moduleName.');
    setModuleRoot(moduleName, candidate || null);
    const talk: Talk = { context, parentStep, step, hookSequential, moduleName, version: !!candidate };
    if (step.planning?.planId !== PL_L4FILES_STEP_ID) return await afterSide(talk);
    if (talk.version) await preparePlVersion(moduleName);
    else await clearPlConversation(moduleName);
    return askSide(talk, { side: 'l2', round: 1 });
  } catch (error) {
    let message = error instanceof Error ? error.message : String(error);
    if (moduleName && candidate) {
      // A version left with the copies would pass for a reviewed plan at `/apply`.
      try {
        await dropPlVersionPlan(moduleName);
      } catch (cleanup) {
        message += ` The plan copied to the version was not removed: ${cleanup instanceof Error ? cleanup.message : String(cleanup)}`;
      }
    }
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
  if (failed) return lastGoodRound(talk, awaited, `[l4files] ${failed.agentName} step ${failed.planning?.planId || ''} failed.`);
  const open = theirs.filter(item => item.status !== 'completed').map(item => item.planning?.planId || '');
  if (open.length) {
    return [
      addPlStep(context, parentStep, waitStep(talk, open, awaited)),
      updateStatus(context, parentStep, step, hookSequential, 'completed', `l4files waiting for ${open.join(', ')}.`),
    ];
  }

  let next: Next;
  try {
    const said = await readPlRound(moduleName, side, round);
    if (!said) {
      const { agentName, folder } = PL_TALK_SIDES[side];
      throw new Error(`[l4files] ${agentName} finished round ${round} without ${displayPath(plTalkFile(moduleName, `${folder}/round-${round}.json`))}: it may not handle the l4Files step yet, or it stopped without delivering.`);
    }
    next = await nextMove(talk, awaited, said);
  } catch (error) {
    return lastGoodRound(talk, awaited, error instanceof Error ? error.message : String(error));
  }
  return 'side' in next ? askSide(talk, next) : finish(talk, next);
}

/** Who is asked next, or the rounds the plan is closed from. */
type Next = Awaited | { screens: number; backend: number };

async function nextMove(talk: Talk, { side, round }: Awaited, said: PlanFrontendRound | PlanBackendRound): Promise<Next> {
  const { moduleName } = talk;
  if (side === 'l2') {
    const items = talk.version && round === 1 ? await readPlVersionItems(moduleName) : undefined;
    if ((round > 1 || talk.version) && !await plBackendInput(moduleName, said as PlanFrontendRound, items)) {
      return { screens: round, backend: round - 1 };
    }
    return { side: 'l1', round };
  }

  const acts = await plOpenActs(moduleName, said as PlanBackendRound);
  // Offers alone send the screen side back once, after the first round; in a version they open no round.
  const goesBack = acts.items.length > 0 || (!talk.version && round === 1 && acts.offers.length > 0);
  if (round >= PL_TALK_MAX_ROUND || !goesBack) return { screens: round, backend: round };
  await writePlOpenRound(moduleName, round + 1, acts);
  return { side: 'l2', round: round + 1 };
}

/**
 * A round that did not come closes the plan from the one before; without one there is no plan to write. A
 * version has no log to say it, so there the task fails.
 */
async function lastGoodRound(talk: Talk, { round }: Awaited, why: string): Promise<mls.msg.AgentIntent[]> {
  if (round < 2 || talk.version) throw new Error(why);
  return finish(talk, { screens: round - 1, backend: round - 1 }, why);
}

function askSide(talk: Talk, awaited: Awaited): mls.msg.AgentIntent[] {
  const { context, parentStep, step, hookSequential, moduleName } = talk;
  const { side, round } = awaited;
  const { agentName } = PL_TALK_SIDES[side];
  if (!plannerAgentPresent(agentName)) {
    throw new Error(`[l4files] ${agentName} is not available in this project: /l4files needs it.`);
  }
  const planId = plTalkPlanId(side, round);
  const file = plTalkAskFile(side, round, talk.version);
  const candidate = candidateRootOf(moduleName);
  const asked: PlanStepArgs = { moduleName, l4Files: true, round, ...(file ? { file } : {}), ...(candidate ? { candidate } : {}) };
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
 * The end of a conversation: the four files are written. What was not done stays as a task
 * with `failed`, one without an answer too. `pool/` goes; only a side that failed leaves it. In a version only
 * the conversation goes: the `l4diff.json` of `pool/` stays for `/apply`.
 */
async function finish(talk: Talk, last: { screens: number; backend: number }, lost = ''): Promise<mls.msg.AgentIntent[]> {
  const { context, parentStep, step, hookSequential, moduleName } = talk;
  const items = talk.version ? await readPlVersionItems(moduleName) : undefined;
  const { files, unanswered, touched } = await closePlConversation(moduleName, last, items);
  if (items) await writePlVersionEffort(moduleName, files, items, touched);
  else if (lost) await plLogRunLine(moduleName, 'roundLost', 'warning', lost, `${PL_LOG_ITEM}:round`);
  const tasks = [...files.tobeFrontend.tasks, ...files.tobeBackend.tasks];
  if (talk.version) await clearPlConversation(moduleName);
  const stayed = talk.version ? [] : await removePlPool(moduleName);
  const rounds = last.screens;
  const failed = tasks.filter(task => task.failed).map(task => ({ item: task.item, failed: task.failed }));
  const listed = [...files.tobeFrontend.notes, ...files.tobeBackend.notes].sort((a, b) => a.subject.localeCompare(b.subject))
    .map(({ subject, item }) => ({ subject, ...(item ? { item } : {}) }));
  const subjects = [...new Set(listed.map(note => note.subject))];
  const said = [
    `${tasks.length} task(s) to do`,
    failed.length ? `${failed.length} with a failure: ${failed.map(row => row.item).join(', ')}` : 'no failure',
    ...unanswered.length ? [`${unanswered.length} without an answer: ${unanswered.join(', ')}`] : [],
    ...subjects.length ? [`notes: ${subjects.join('; ')}`] : [],
    ...tasks.filter(isUnusedRuleTask).map(task => task.why),
    ...talk.version ? [await serverRedoNotice(moduleName, files.tobeBackend.tasks)] : [],
  ].filter(part => part).join('; ');
  const pool = stayed.length ? ` pool/ was not fully removed: ${stayed.join(', ')}.` : '';
  const status = `l4files done after round ${rounds}: ${said}.${pool}${lost ? ` A round was lost: ${lost}` : ''}`;
  return [
    addPlStep(context, parentStep, {
      type: 'result',
      stepId: 0,
      interaction: null,
      stepTitle: `${TITLE} done`,
      status: 'completed',
      nextSteps: [],
      result: JSON.stringify({ moduleName, rounds, tasks: tasks.length, failed, unanswered, notes: listed, completedStep: PL_L4FILES_STEP_ID }),
      planning: { planId: `${PL_L4FILES_STEP_ID}-done`, dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
    } as mls.msg.AIResultStep),
    updateStatus(context, parentStep, step, hookSequential, 'completed', status),
  ];
}

/** The language of the module, English when it cannot be read. The notice stays a warning. */
async function serverRedoNotice(moduleName: string, tasks: Parameters<typeof planServerRedo>[0]): Promise<string> {
  let language = '';
  try {
    language = (await readDefsJson<Ns5ModuleArtifact>(moduleFile(moduleName)))?.userLanguage ?? '';
  } catch (error) {
    console.warn(`[l4files] the module of ${moduleName} could not be read; the server notice goes in English.`, error);
  }
  return planServerRedo(tasks, language);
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
