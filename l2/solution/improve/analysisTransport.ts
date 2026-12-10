/// <mls fileReference="_102035_/l2/solution/improve/analysisTransport.ts" enhancement="_blank" />

import { environment } from '/_102036_/l2/environmentContract.js';
import { msgGetMessage, msgGetMessagesAfter, msgGetTaskUpdate } from '/_102036_/l2/shared/api.js';
import type { ExecutionContext, Message, TaskData } from '/_102036_/l2/shared/interfaces.js';
import { ensureUserId, getTemporaryContext } from '/_102025_/l2/collabMessagesHelper.js';
import { resolveModuleThread } from '/_102035_/l2/newRelease/helpers/moduleThread.js';
import { IMPROVE_AGENT_NAME, buildReservedImproveAnalysisCommand } from '/_102035_/l2/solution/improve/analysisCommand.js';
import { sameImproveAnalysisInputs, type ImproveAnalysisInputs } from '/_102035_/l2/solution/improve/analysisInputs.js';
import {
  bindNs5ImproveAnalysisTask,
  readNs5ImproveAnalysisClaim,
  readNs5ImproveAnalysisTask,
  reserveNs5ImproveAnalysis,
  type ImproveAnalysisClaim,
} from '/_102035_/l2/solution/improve/analysisProgress.js';
import type { Ns5ImproveCreationRef } from '/_102035_/l2/solution/improve/initialCheckpoint.js';

declare const mls: { actualProject?: number | string };

export interface Ns5ImproveAnalysisTransportDependencies {
  project?: () => number | string | null | undefined;
  userId?: () => string | null | Promise<string | null>;
  moduleThread?: (project: number, moduleName: string) => Promise<{ threadId: string }>;
  context?: (threadId: string, userId: string, prompt: string) => ExecutionContext;
  execute?: (agentName: string, context: ExecutionContext) => Promise<void>;
  task?: (userId: string, taskId: string, messageId: string) => Promise<TaskData>;
  message?: (userId: string, threadId: string, messageId: string) => Promise<Message>;
  messagesAfter?: (userId: string, threadId: string, lastOrderAt: string) => Promise<Message[]>;
  onTaskChange?: (listener: (context: ExecutionContext) => void) => () => void;
  now?: () => string;
  reservationId?: () => string;
}

export type Ns5ImproveAnalysisTransportResult =
  | { status: 'missing' }
  | { status: 'pending'; claim: ImproveAnalysisClaim }
  | { status: 'observed'; claim: ImproveAnalysisClaim; task: TaskData };

const TASK_PREFIX = /^task(?:\/#?|#)/u;

function normalizeTaskId(value: string): string {
  return value.replace(TASK_PREFIX, '');
}

function openProject(dependencies: Ns5ImproveAnalysisTransportDependencies): number {
  const raw = dependencies.project ? dependencies.project() : mls.actualProject;
  return typeof raw === 'number' ? raw : Number(raw || 0);
}

function assertOpenProject(ref: Ns5ImproveCreationRef, dependencies: Ns5ImproveAnalysisTransportDependencies): void {
  if (ref.project !== openProject(dependencies)) throw new Error('[improve] NS5 analysis project is not the open project');
}

async function currentUser(dependencies: Ns5ImproveAnalysisTransportDependencies): Promise<string> {
  const userId = await (dependencies.userId ?? ensureUserId)();
  if (!userId) throw new Error('[improve] NS5 analysis user is unavailable');
  return userId;
}

function requireServer<T>(success: boolean, value: T | null | undefined, error: string | undefined, fallback: string): T {
  if (!success || value == null) throw new Error(error || fallback);
  return value;
}

function defaultTask(userId: string, taskId: string, messageId: string): Promise<TaskData> {
  return msgGetTaskUpdate({ userId, taskId, messageId }).then(result =>
    requireServer(result.success, result.response?.task, result.error, '[improve] NS5 analysis task is unavailable'));
}

function defaultMessage(userId: string, threadId: string, messageId: string): Promise<Message> {
  return msgGetMessage({ userId, threadId, messageId }).then(result =>
    requireServer(result.success, result.response?.message, result.error, '[improve] NS5 analysis message is unavailable'));
}

function defaultMessagesAfter(userId: string, threadId: string, lastOrderAt: string): Promise<Message[]> {
  return msgGetMessagesAfter({ userId, threadId, lastOrderAt }).then(result => {
    if (!result.success) throw new Error(result.error || '[improve] NS5 analysis messages are unavailable');
    return result.response?.data ?? [];
  });
}

function defaultTaskChange(listener: (context: ExecutionContext) => void): () => void {
  const target = typeof window === 'undefined' ? undefined : window.top ?? window;
  if (!target?.addEventListener) return () => undefined;
  const handler = (event: Event) => {
    const changed = (event as CustomEvent<{ context: ExecutionContext }>).detail?.context;
    if (changed) listener(changed);
  };
  target.addEventListener('task-change', handler);
  return () => target.removeEventListener('task-change', handler);
}

/** First 14 digits of the message stamp, before any sequence. That cursor sits before the first order of the second. */
function cursorBeforeCreateSecond(createAt: string): string {
  const second = /^(\d{14})/u.exec(createAt)?.[1];
  if (!second) throw new Error('[improve] NS5 analysis message time is missing');
  return second;
}

function canonicalMessageId(threadId: string, messageId: string): boolean {
  const [thread, order, ...extra] = messageId.split('/');
  return thread === threadId && !!order && order === order.trim() && !order.includes('/') && extra.length === 0;
}

function authenticTask(context: ExecutionContext, threadId: string): { PK: string; messageid_created: string } | null {
  const pk = context.task?.PK;
  const messageId = context.task?.messageid_created;
  if (typeof pk !== 'string' || pk.length === 0 || pk !== pk.trim()) return null;
  if (typeof messageId !== 'string' || !canonicalMessageId(threadId, messageId)) return null;
  return { PK: pk, messageid_created: messageId };
}

function sameCommandMessage(message: Message, claim: ImproveAnalysisClaim): boolean {
  return message.threadId === claim.reservation.threadId
    && message.senderId === claim.reservation.userId
    && message.content === claim.reservation.command
    && typeof message.taskId === 'string'
    && message.taskId.length > 0
    && typeof message.orderAt === 'string'
    && message.orderAt.length > 0;
}

export async function readImproveAnalysisServerTask(
  userId: string,
  taskPk: string,
  messageId: string,
  dependencies: Pick<Ns5ImproveAnalysisTransportDependencies, 'task'> = {},
): Promise<TaskData> {
  const taskId = normalizeTaskId(taskPk);
  if (!taskId) throw new Error('[improve] NS5 analysis task identity is missing');
  const task = await (dependencies.task ?? defaultTask)(userId, taskId, messageId);
  if (normalizeTaskId(task.PK) !== taskId || task.messageid_created !== messageId) {
    throw new Error('[improve] NS5 analysis task identity does not match its message');
  }
  return task;
}

export async function recoverReservedNs5ImproveAnalysis(
  ref: Ns5ImproveCreationRef,
  dependencies: Ns5ImproveAnalysisTransportDependencies = {},
): Promise<Ns5ImproveAnalysisTransportResult> {
  assertOpenProject(ref, dependencies);
  const claim = await readNs5ImproveAnalysisClaim(ref);
  if (!claim) return { status: 'missing' };
  const userId = await currentUser(dependencies);
  const linked = await readNs5ImproveAnalysisTask(ref);
  if (!linked && userId !== claim.reservation.userId) {
    throw new Error('[improve] NS5 analysis attempt belongs to another author');
  }
  if (linked) {
    const task = await readImproveAnalysisServerTask(userId, linked.taskPk, linked.messageId, dependencies);
    if (task.PK !== linked.taskPk) throw new Error('[improve] NS5 analysis task PK does not match its receipt');
    return { status: 'observed', claim, task };
  }

  const listed = await (dependencies.messagesAfter ?? defaultMessagesAfter)(
    userId,
    claim.reservation.threadId,
    cursorBeforeCreateSecond(claim.reservation.createAt),
  );
  const matches = listed.filter(message => sameCommandMessage(message, claim));
  if (matches.length > 1) throw new Error('[improve] NS5 analysis start is ambiguous');
  if (matches.length === 0) return { status: 'pending', claim };

  const found = matches[0];
  const messageId = `${claim.reservation.threadId}/${found.orderAt}`;
  const message = await (dependencies.message ?? defaultMessage)(userId, claim.reservation.threadId, messageId);
  if (!message.taskId || !sameCommandMessage(message, claim) || message.orderAt !== found.orderAt || message.taskId !== found.taskId) {
    throw new Error('[improve] NS5 analysis message does not match its reservation');
  }
  const task = await readImproveAnalysisServerTask(userId, message.taskId, messageId, dependencies);
  await bindNs5ImproveAnalysisTask(ref, claim.reservation.analysisReservationId, {
    PK: task.PK,
    messageid_created: task.messageid_created,
  });
  return { status: 'observed', claim, task };
}

export async function startReservedNs5ImproveAnalysis(
  ref: Ns5ImproveCreationRef,
  inputs: ImproveAnalysisInputs,
  dependencies: Ns5ImproveAnalysisTransportDependencies = {},
): Promise<Ns5ImproveAnalysisTransportResult> {
  assertOpenProject(ref, dependencies);
  const existing = await recoverReservedNs5ImproveAnalysis(ref, dependencies);
  if (existing.status !== 'missing') {
    if (!sameImproveAnalysisInputs(existing.claim.inputs, inputs)) {
      throw new Error('[improve] NS5 analysis fingerprint conflicts');
    }
    return existing;
  }

  const userId = await currentUser(dependencies);
  const thread = await (dependencies.moduleThread ?? resolveModuleThread)(ref.project, ref.moduleName);
  if (!thread?.threadId) throw new Error('[improve] NS5 analysis thread is unavailable');
  const analysisReservationId = (dependencies.reservationId ?? (() => crypto.randomUUID()))();
  const command = buildReservedImproveAnalysisCommand({
    moduleName: ref.moduleName,
    direction: inputs.direction,
    analysisReservationId,
  });
  const context = (dependencies.context ?? getTemporaryContext)(thread.threadId, userId, command);
  const { createAt, threadId, senderId, content } = context.message;
  if (threadId !== thread.threadId || senderId !== userId || content !== command || !/^\d{14}\.\d+$/u.test(createAt) || context.task) {
    throw new Error('[improve] NS5 analysis context does not match its reservation');
  }
  const reserved = await reserveNs5ImproveAnalysis(ref, inputs, {
    analysisReservationId,
    threadId: thread.threadId,
    userId,
    createAt,
    savedAt: (dependencies.now ?? (() => new Date().toISOString()))(),
    command,
  });
  if (!reserved.claimed) return recoverReservedNs5ImproveAnalysis(ref, dependencies);

  let binding: ReturnType<typeof bindNs5ImproveAnalysisTask> | undefined;
  const observe = (changed: ExecutionContext) => {
    if (changed !== context || binding) return;
    const task = authenticTask(changed, threadId);
    if (!task) return;
    binding = bindNs5ImproveAnalysisTask(ref, analysisReservationId, task);
    void binding.catch(() => undefined);
  };
  const unsubscribe = (dependencies.onTaskChange ?? defaultTaskChange)(observe);
  try {
    try {
      await (dependencies.execute ?? ((agentName, current) => environment.agents.executeAgent(agentName, current)))(
        IMPROVE_AGENT_NAME,
        context,
      );
    } catch (error) {
      observe(context);
      await binding;
      const recovered = await recoverReservedNs5ImproveAnalysis(ref, dependencies);
      if (recovered.status === 'observed') return recovered;
      throw error;
    }
    observe(context);
    await binding;
    return recoverReservedNs5ImproveAnalysis(ref, dependencies);
  } finally {
    unsubscribe();
  }
}
