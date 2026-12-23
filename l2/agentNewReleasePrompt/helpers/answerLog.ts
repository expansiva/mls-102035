/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/helpers/answerLog.ts" enhancement="_blank" />

import { appendJsonLine, displayPath, pipelineJsonFileForProject, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';

/**
 * l4_p4_303: the New Release closes every step with the `input_output` cleaner, so the stored task keeps no answer of the model.
 * The answers the hooks ACCEPT are kept here, one line each, beside `newReleasePrompt-refused.json` (the refused ones).
 */
export const NRP_ANSWERS_SHORT_NAME = 'newReleasePrompt-answers' as const;

/** `edit` is the model call of edit30; `repair` is the model call of a gate40 repair; `review` is the reading of review45; `assumptions` is the call of assumptions46. */
export type NrpAnswerKind = 'edit' | 'repair' | 'review' | 'assumptions';

/**
 * One line of `pipeline/newReleasePrompt-answers.jsonl`. No prompt and no context.
 * - `round`: the id of the task (one send of the agent); null when the context has none.
 * - `step`: `stepId` of the agent step in that task; null when the step has none.
 * - `attempt`: edit = which model call of the edit order (1, or 2 after a refused answer); repair = the repair rounds of that artifact kind, this one included.
 * - `model`, `costUsd`: from the trace and the cost of the step interaction; null when it does not say.
 * - `answer`: `interaction.payload[0]` exactly as it reached the hook, before any unwrap or normalize.
 */
export interface NrpAnswerLine {
  round: string | null;
  step: number | null;
  attempt: number;
  model: string | null;
  costUsd: number | null;
  kind: NrpAnswerKind;
  answer: unknown;
}

const PROVIDER_LINE = /^provider: \S+ model:(\S+)/u;

/** The model of the last `provider: … model:<name> …` line of the trace (the call that answered). Only the name is kept: the line also carries the user id. */
export function nrpAnswerModel(trace: readonly string[] | null | undefined): string | null {
  let model: string | null = null;
  for (const line of trace ?? []) {
    const found = PROVIDER_LINE.exec(line);
    if (found) model = found[1];
  }
  return model;
}

export function buildNrpAnswerLine(
  context: mls.msg.ExecutionContext,
  step: mls.msg.AIAgentStep,
  kind: NrpAnswerKind,
  attempt: number,
): NrpAnswerLine {
  const interaction = step.interaction;
  const cost = interaction?.cost;
  return {
    round: context.task?.PK ? String(context.task.PK) : null,
    step: typeof step.stepId === 'number' ? step.stepId : null,
    attempt,
    model: nrpAnswerModel(interaction?.trace),
    costUsd: typeof cost === 'number' && Number.isFinite(cost) ? cost : null,
    kind,
    answer: interaction?.payload?.[0],
  };
}

export function nrpAnswersFile(project: number, moduleName: string): Ns5FileInfo {
  return { ...pipelineJsonFileForProject(project, moduleName, NRP_ANSWERS_SHORT_NAME), extension: '.jsonl' };
}

/**
 * Records the answer a hook just accepted. It never throws and returns nothing: a record that cannot be written is logged
 * with the path and the step goes on, so the outcome of the step is the same with and without the record.
 */
export async function recordNrpAnswer(
  at: { project: number; moduleName: string; context: mls.msg.ExecutionContext; step: mls.msg.AIAgentStep; kind: NrpAnswerKind; attempt: number },
  append: (file: Ns5FileInfo, value: unknown) => Promise<unknown> = appendJsonLine,
): Promise<void> {
  let target = `${at.moduleName}/pipeline/${NRP_ANSWERS_SHORT_NAME}.jsonl`;
  try {
    const file = nrpAnswersFile(at.project, at.moduleName);
    target = displayPath(file);
    await append(file, buildNrpAnswerLine(at.context, at.step, at.kind, at.attempt));
  } catch (error) {
    console.error(`[agentNewReleasePrompt] could not record the accepted ${at.kind} answer in ${target}`, error);
  }
}
