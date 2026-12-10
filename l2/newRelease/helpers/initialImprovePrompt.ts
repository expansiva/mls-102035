/// <mls fileReference="_102035_/l2/newRelease/helpers/initialImprovePrompt.ts" enhancement="_blank" />

import { ensureUserId, getTemporaryContext } from "/_102025_/l2/collabMessagesHelper.js";
import { environment } from "/_102036_/l2/environmentContract.js";
import { msgGetMessage, msgGetMessagesAfter, msgGetTaskUpdate } from "/_102036_/l2/shared/api.js";
import type { ExecutionContext, Message, TaskData } from "/_102036_/l2/shared/interfaces.js";
import { resolveModuleThread } from "/_102035_/l2/solution/moduleThread.js";
import type { L4CandidateManifest } from "/_102035_/l2/solution/candidate/moduleRevision.js";
import {
  claimImproveRequestAttempt, findImprovePostPromptRevision, readImproveRequestProgress, recordImproveRequestTask, sealImprovePostPromptRevision,
  type ImproveRequestBinding, type ImproveRequestProgress, type ImproveRequestRef, type ImproveRequestTask,
} from "/_102035_/l2/solution/improve/round.js";
import { taskResultTexts } from "./agentCommandRunner.js";

export type InitialImprovePromptResult =
  | { status: "pending" }
  | { status: "stopped"; task: TaskData }
  | { status: "sealed"; manifest: L4CandidateManifest };

const AGENT = "agentNewReleasePrompt";
const normalizeTaskPk = (pk: string) => pk.replace(/^task(?:\/#?|#)/u, "");

function command(binding: ImproveRequestBinding, requestAttemptId: string): string {
  return "@@" + AGENT + " " + JSON.stringify({ moduleName: binding.ref.moduleName, request: binding.request, requestAttemptId });
}

function currentTaskLink(context: ExecutionContext, attemptId: string): ImproveRequestTask | null {
  const task = context.task;
  if (!task?.PK || !task.messageid_created) return null;
  return { attemptId, taskId: task.PK, messageId: task.messageid_created, threadId: context.message.threadId };
}

async function executePrepared(ref: ImproveRequestRef, context: ExecutionContext, attemptId: string): Promise<void> {
  let binding: ReturnType<typeof recordImproveRequestTask> | undefined;
  const capture = (current: ExecutionContext) => {
    if (current !== context || binding) return;
    const link = currentTaskLink(current, attemptId);
    if (!link) return;
    binding = recordImproveRequestTask(ref, link);
    void binding.catch(() => undefined);
  };
  const target = typeof window === "undefined" ? undefined : window.top ?? window;
  const handle = (event: Event) => {
    const changed = (event as CustomEvent<{ context: ExecutionContext }>).detail?.context;
    if (changed) capture(changed);
  };
  target?.addEventListener("task-change", handle);
  try {
    await environment.agents.executeAgent(AGENT, context);
  } finally {
    target?.removeEventListener("task-change", handle);
    capture(context);
    await binding;
  }
}

async function readTask(userId: string, pk: string, messageId: string): Promise<TaskData> {
  const taskId = normalizeTaskPk(pk);
  const response = await msgGetTaskUpdate({ userId, taskId, messageId });
  const task = response.response?.task;
  if (!response.success || !task) throw new Error(response.error || "[improve] original New Release task is unavailable");
  if (normalizeTaskPk(task.PK) !== taskId || task.messageid_created !== messageId) {
    throw new Error("[improve] original New Release task does not match its message");
  }
  return task;
}

async function locateTask(
  progress: Exclude<ImproveRequestProgress, { status: "prepared" }>, userId: string,
): Promise<TaskData | null> {
  if (progress.status === "task") return readTask(userId, progress.task.taskId, progress.task.messageId);
  const { attempt, binding } = progress;
  const intent = attempt.messageIntent;
  if (!intent) throw new Error("[improve] automatic request attempt has no durable message intent");
  const { threadId, actorId, createAt } = intent;
  if (actorId !== userId) throw new Error("[improve] reattach the original author for this uncertain New Release request");
  const cursor = createAt.slice(0, 14);
  const result = await msgGetMessagesAfter({ userId, threadId, lastOrderAt: cursor });
  if (!result.success) throw new Error(result.error || "[improve] New Release messages are unavailable");
  const expected = command(binding, attempt.attemptId);
  const matches = (message: Message) => message.threadId === threadId && message.senderId === actorId
    && message.content === expected && !!message.taskId && !!message.orderAt;
  const found = (result.response?.data ?? []).filter(matches);
  if (found.length > 1) throw new Error("[improve] automatic New Release message is ambiguous");
  const listed = found[0];
  if (!listed?.taskId) return null;
  const messageId = threadId + "/" + listed.orderAt;
  const fetched = await msgGetMessage({ userId, threadId, messageId });
  const message = fetched.response?.message;
  if (!fetched.success || !message?.taskId || !matches(message)
    || message.orderAt !== listed.orderAt || message.taskId !== listed.taskId) {
    throw new Error(fetched.error || "[improve] automatic New Release message differs from its reservation");
  }
  const task = await readTask(userId, message.taskId, messageId);
  await recordImproveRequestTask(binding.ref, { attemptId: attempt.attemptId, taskId: task.PK, messageId, threadId });
  return task;
}

/** An observation never sends. An advance can send only after it minted a durable attempt. */
export async function driveInitialImprovePrompt(ref: ImproveRequestRef, allowSend: boolean): Promise<InitialImprovePromptResult> {
  if (mls.actualProject !== ref.project) throw new Error("[improve] automatic request project changed");
  const sealed = await findImprovePostPromptRevision(ref);
  if (sealed.status === "ambiguous") throw new Error("[improve] automatic post-prompt seal is ambiguous");
  if (sealed.status === "found" && sealed.activation !== "pending") return { status: "sealed", manifest: sealed.manifest };
  let progress = await readImproveRequestProgress(ref);
  if (!progress || progress.binding.origin !== "automatic") throw new Error("[improve] automatic R0 receipt is missing");
  if (progress.status === "prepared" && !allowSend) return { status: "pending" };
  const userId = await ensureUserId();
  if (!userId) throw new Error("[improve] automatic request user unavailable");
  let dispatchError: unknown;
  if (progress.status === "prepared") {
    const { threadId } = await resolveModuleThread(ref.project, ref.moduleName);
    const attemptId = crypto.randomUUID();
    const prompt = command(progress.binding, attemptId);
    const context = getTemporaryContext(threadId, userId, prompt);
    try {
      const reservation = await claimImproveRequestAttempt(ref, {
        attemptId, occurredAt: new Date().toISOString(), messageIntent: { threadId, actorId: userId, createAt: context.message.createAt },
      });
      if (reservation.claimed) await executePrepared(ref, context, attemptId);
    } catch (error) {
      dispatchError = error;
    }
    progress = await readImproveRequestProgress(ref);
    if (!progress || progress.status === "prepared") throw dispatchError ?? new Error("[improve] automatic request attempt missing");
  }
  const task = await locateTask(progress, userId);
  if (!task) {
    if (dispatchError) throw dispatchError;
    return { status: "pending" };
  }
  if (task.status === "failed" || task.status === "paused") return { status: "stopped", task };
  if (task.status !== "done") return { status: "pending" };
  const manifest = await sealImprovePostPromptRevision(ref, {
    expectedChangeId: ref.changeId, expectedRevisionId: ref.requestRevisionId,
    attemptId: progress.attempt.attemptId, expectedSelectedIds: progress.binding.selectedIds,
    outcome: { task, results: taskResultTexts(task) },
  });
  return { status: "sealed", manifest };
}
