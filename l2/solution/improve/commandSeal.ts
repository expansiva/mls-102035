/// <mls fileReference="_102035_/l2/solution/improve/commandSeal.ts" enhancement="_blank" />
import { ensureUserId } from '/_102025_/l2/collabMessagesHelper.js';
import { msgGetTaskUpdate } from '/_102036_/l2/shared/api.js';
import type { TaskData } from '/_102036_/l2/shared/interfaces.js';
import { readActiveL4Change } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { taskResultTexts } from '/_102035_/l2/solution/taskResults.js';
import {
  findImprovePostPromptRevision, findImproveRequestProgress, sealImprovePostPromptRevision,
} from '/_102035_/l2/solution/improve/round.js';

const normalizeTaskPk = (pk: string) => pk.replace(/^task(?:\/#?|#)/u, '');

export interface SealOpenImproveRequestDependencies {
  readTask?: (taskId: string, messageId: string) => Promise<TaskData>;
  userId?: () => Promise<string | null>;
}

function prefixed(error: unknown): Error {
  const message = error instanceof Error ? error.message : String(error);
  if (message.startsWith('review.improve_unsealed')) return error instanceof Error ? error : new Error(message);
  return new Error(`review.improve_unsealed: ${message}`);
}

async function readTaskUpdate(taskId: string, messageId: string, userId: () => Promise<string | null>): Promise<TaskData> {
  const id = await userId();
  if (!id) throw new Error('review.improve_unsealed: it was not possible to know who asks the review');
  const normalized = normalizeTaskPk(taskId);
  const response = await msgGetTaskUpdate({ userId: id, taskId: normalized, messageId });
  const task = response.response?.task;
  if (!response.success || !task) throw new Error(response.error || 'the improve request task is unavailable');
  if (normalizeTaskPk(task.PK) !== normalized || task.messageid_created !== messageId) {
    throw new Error('the improve request task does not match its message');
  }
  return task;
}

/** Seal the open Improve request before a command review reads the active revision. No request leaves the review as it is. */
export async function sealOpenImproveRequest(
  project: number,
  moduleName: string,
  deps?: SealOpenImproveRequestDependencies,
): Promise<'none' | 'sealed' | 'already'> {
  const change = await readActiveL4Change(project, moduleName);
  if (!change) return 'none';
  const lookup = await findImproveRequestProgress({ project, moduleName, changeId: change.changeId });
  if (lookup.status === 'missing') return 'none';
  if (lookup.status === 'ambiguous') throw new Error('review.improve_unsealed: more than one improve request is open');
  const progress = lookup.candidates[0];
  const located = await findImprovePostPromptRevision(progress.binding.ref);
  if (located.status === 'found' && located.activation === 'active') return 'already';
  if (located.status === 'ambiguous') throw new Error('review.improve_unsealed: the improve post-prompt seal is ambiguous');
  if (progress.status !== 'task') {
    throw new Error('review.improve_unsealed: the improve request has no task yet; run @@agentNewReleasePrompt first');
  }
  const readTask = deps?.readTask ?? ((taskId, messageId) => readTaskUpdate(taskId, messageId, deps?.userId ?? ensureUserId));
  let task: TaskData;
  try {
    task = await readTask(progress.task.taskId, progress.task.messageId);
  } catch (error) {
    throw prefixed(error);
  }
  if (task.status !== 'done') throw new Error(`review.improve_unsealed: the improve request task is ${task.status}`);
  try {
    await sealImprovePostPromptRevision(progress.binding.ref, {
      expectedChangeId: progress.binding.ref.changeId,
      expectedRevisionId: progress.binding.ref.requestRevisionId,
      attemptId: progress.attempt.attemptId,
      expectedSelectedIds: progress.binding.selectedIds,
      outcome: { task, results: taskResultTexts(task) },
    });
  } catch (error) {
    throw prefixed(error);
  }
  return 'sealed';
}
