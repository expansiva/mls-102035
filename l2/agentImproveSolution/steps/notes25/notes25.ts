/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/notes25/notes25.ts" enhancement="_blank" />

// The step of `notes` mode. It writes no file: the result stays in the `notes25-done` anchor.

import {
  IMPROVE_AGENT_NAME,
  parseImproveInvocation,
  serializeImproveInvocation,
  type ImproveInvocation,
} from '/_102035_/l2/agentImproveSolution/helpers/invocation.js';
import { loadImproveArtifacts } from '/_102035_/l2/agentImproveSolution/helpers/artifacts.js';
import { buildImproveContext } from '/_102035_/l2/agentImproveSolution/helpers/context.js';
import {
  doneAnchorStep,
  errorText,
  intentBase,
  isRecord,
  readAnchorResult,
} from '/_102035_/l2/agentImproveSolution/helpers/intents.js';
import { assertImproveNoteIds, loadImproveNotes } from '/_102035_/l2/agentImproveSolution/helpers/notebooks.js';
import { modelTraceLines } from '/_102035_/l2/agentImproveSolution/helpers/trace.js';
import {
  IMPROVE_NOTES_TOOL,
  readImproveNotesAnswer,
  type ImproveNotesAnswer,
} from '/_102035_/l2/agentImproveSolution/steps/notes25/gate.js';
import {
  buildNotesHumanPrompt,
  buildNotesRepairPrompt,
  checkImproveNotes,
  improveL4Text,
  improveSuggestionsToReview,
  settleImproveNotes,
  type ImproveListedNote,
  type ImproveNotesSettled,
} from '/_102035_/l2/agentImproveSolution/steps/notes25/subjects.js';
import { createWrite40Step } from '/_102035_/l2/agentImproveSolution/steps/write40/write40.js';
import { readSourceText, setModuleRoot } from '/_102035_/l2/solution/fs.js';
import { assertImproveAnalysisInputs, readImproveAnalysisInputs } from '/_102035_/l2/solution/improve/analysisInputs.js';
import { createStrictArtifactTool, unwrapArtifactPayload } from '/_102035_/l2/solution/lib.js';

export const IMPROVE_NOTES_PROMPT_FILE = {
  project: 102035, level: 2, folder: 'agentImproveSolution/steps/notes25', shortName: 'prompt', extension: '.md',
} as const;
export const IMPROVE_NOTES_SCHEMA_FILE = {
  project: 102035, level: 2, folder: 'agentImproveSolution/schemas', shortName: 'notes.schema', extension: '.json',
} as const;

const REPAIR_PLAN_ID = 'notes25-repair-1';
/** The first answer, kept for the repair turn. */
const DRAFT_PLAN_ID = 'notes25-draft';

/** What the `notes25-done` anchor holds. */
export interface ImproveNotesResult extends ImproveNotesSettled {
  moduleName: string;
  userLanguage: string;
  /** Model trace lines, the repair included. Empty when no model was called. */
  calls: string[];
}

export function createNotes25Step(prompt: string): mls.msg.AIAgentStep {
  return modelStep(prompt, 'notes25', 'context10-done', 'Bring the notes together');
}

function modelStep(prompt: string, planId: string, dependsOn: string, stepTitle: string): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    nextSteps: [],
    status: 'waiting_human_input',
    agentName: IMPROVE_AGENT_NAME,
    stepTitle,
    prompt,
    rags: [],
    planning: { planId, dependsOn: [dependsOn], executionMode: 'sequential', executionHost: 'client' },
  };
}

interface NotesInput {
  userLanguage: string;
  notes: ImproveListedNote[];
  reviewIds: string[];
  l4Text: string;
  humanPrompt: string;
}

/** Built again from the canonical files in each hook, after checking they are the ones context10 saw. */
async function readNotesInput(context: mls.msg.ExecutionContext, invocation: ImproveInvocation): Promise<NotesInput> {
  const { project, moduleName, direction } = invocation;
  setModuleRoot(moduleName, null);
  const artifacts = await loadImproveArtifacts(moduleName);
  const contextDone = readAnchorResult(context, 'context10-done');
  await assertImproveAnalysisInputs(contextDone, () => readImproveAnalysisInputs(project, moduleName, direction));
  if (!artifacts.baseRevision || !artifacts.improveArtifact) {
    throw new Error('notes25 is missing the base revision or the improve artifact.');
  }
  const notes = await loadImproveNotes(project, moduleName, artifacts.baseRevision);
  assertImproveNoteIds(contextDone, notes);
  const built = buildImproveContext(artifacts, { direction });
  const reviewIds = improveSuggestionsToReview(artifacts.improveArtifact);
  return {
    userLanguage: built.context.userLanguage,
    notes,
    reviewIds,
    l4Text: improveL4Text(built.context),
    humanPrompt: buildNotesHumanPrompt({ notes, reviewIds, contextText: built.text }),
  };
}

function readDraft(context: mls.msg.ExecutionContext): { answer: ImproveNotesAnswer; calls: string[] } {
  const anchor = readAnchorResult(context, DRAFT_PLAN_ID);
  const read = readImproveNotesAnswer(anchor);
  if (!anchor || !read.ok) throw new Error(`notes25 needs the ${DRAFT_PLAN_ID} anchor and it is missing or unreadable.`);
  const calls = Array.isArray(anchor.calls) ? anchor.calls.filter((line): line is string => typeof line === 'string') : [];
  return { answer: { subjects: read.subjects, reviewed: read.reviewed }, calls };
}

function done(
  base: ReturnType<typeof intentBase>,
  invocation: ImproveInvocation,
  result: ImproveNotesResult,
): mls.msg.AgentIntent[] {
  return [
    { type: 'add-step', ...base, step: doneAnchorStep('notes25-done', 'Notes done', { ...result }) },
    { type: 'add-step', ...base, step: createWrite40Step(serializeImproveInvocation(invocation), 'notes25-done') },
  ];
}

export async function beforeImproveNotesStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const base = intentBase(context, parentStep);
  try {
    const invocation = parseImproveInvocation(step.prompt, mls.actualProject || 0);
    const input = await readNotesInput(context, invocation);
    if (!input.notes.length && !input.reviewIds.length) {
      return [
        ...done(base, invocation, {
          moduleName: invocation.moduleName, userLanguage: input.userLanguage,
          subjects: [], reviewed: [], dropped: [], ignoredIds: [], fallback: [], calls: [],
        }),
        {
          type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'completed', cleaner: 'input_output',
          traceMsg: 'notes25: no note and no suggestion to review; no model call.',
        },
      ];
    }
    let humanPrompt = input.humanPrompt;
    if (step.planning?.planId === REPAIR_PLAN_ID) {
      const draft = readDraft(context);
      humanPrompt = buildNotesRepairPrompt(humanPrompt, draft.answer, checkImproveNotes(draft.answer, input).problems);
    }
    const [systemPrompt, schemaText] = await Promise.all([
      readSourceText(IMPROVE_NOTES_PROMPT_FILE), readSourceText(IMPROVE_NOTES_SCHEMA_FILE),
    ]);
    const schema: unknown = JSON.parse(schemaText);
    if (!isRecord(schema)) throw new Error('The notes schema must be an object.');
    const tool = createStrictArtifactTool(IMPROVE_NOTES_TOOL, 'Return the notes by subject and the review of the open suggestions.', schema);
    return [{
      type: 'prompt_ready', ...base, hookSequential, args: String(step.prompt || ''),
      systemPrompt,
      humanPrompt,
      tools: [tool],
      toolChoice: { type: 'function', function: { name: tool.function.name } },
    }];
  } catch (error) {
    console.error('[agentImproveSolution] notes25 failed before the model', error);
    return [failed(base, step, hookSequential, errorText(error))];
  }
}

/**
 * One repair turn. An unreadable first answer fails the step. An unreadable repair leaves the first answer,
 * with what it lacks turned into `could`.
 */
export async function afterImproveNotesStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const base = intentBase(context, parentStep);
  try {
    const invocation = parseImproveInvocation(step.prompt, mls.actualProject || 0);
    const input = await readNotesInput(context, invocation);
    const draft = step.planning?.planId === REPAIR_PLAN_ID ? readDraft(context) : null;
    const read = readImproveNotesAnswer(unwrapArtifactPayload(step.interaction?.payload?.[0]));
    const answer = read.ok ? { subjects: read.subjects, reviewed: read.reviewed } : draft?.answer;
    if (!answer) return [failed(base, step, hookSequential, `notes25: ${read.ok ? 'no answer' : read.message}`)];
    const calls = [...(draft?.calls ?? []), ...modelTraceLines(step.interaction?.trace)];
    const checked = checkImproveNotes(answer, input);
    const completed = (traceMsg: string): mls.msg.AgentIntentUpdateStatus => ({
      type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'completed', cleaner: 'input_output', traceMsg,
    });
    if (!draft && checked.problems.length) {
      return [
        { type: 'add-step', ...base, step: doneAnchorStep(DRAFT_PLAN_ID, 'Notes to repair', { ...answer, calls }) },
        { type: 'add-step', ...base, step: modelStep(serializeImproveInvocation(invocation), REPAIR_PLAN_ID, DRAFT_PLAN_ID, 'Repair the notes') },
        completed(`notes25: ${checked.problems.length} problems, one repair asked.`),
      ];
    }
    const settled = settleImproveNotes(checked, input.notes);
    return [
      ...done(base, invocation, {
        moduleName: invocation.moduleName, userLanguage: input.userLanguage, ...settled, calls,
      }),
      completed(`notes25: ${settled.subjects.length} subjects, ${settled.reviewed.length} reviewed, `
        + `${settled.fallback.length} notes kept as could.${read.ok ? '' : ` The repair was not read: ${read.message}`}`),
    ];
  } catch (error) {
    console.error('[agentImproveSolution] notes25 failed after the model', error);
    return [failed(base, step, hookSequential, errorText(error))];
  }
}

function failed(
  base: ReturnType<typeof intentBase>,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  traceMsg: string,
): mls.msg.AgentIntentUpdateStatus {
  return { type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'failed', cleaner: 'input', traceMsg };
}
