/// <mls fileReference="_102035_/l2/solution/improve/analysisRun.ts" enhancement="_blank" />

import { isImproveAnalysisReservationId } from '/_102035_/l2/solution/improve/analysisCommand.js';
import { normalizeModuleName, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';

export const IMPROVE_RUN_SCHEMA_VERSION = '2026-12-03-improve-run-v1' as const;
/** The folder of the written results, under `l4/<module>/pipeline`. */
export const IMPROVE_RUN_FOLDER = 'pipeline/improve' as const;
export const IMPROVE_RUN_JSON_EXTENSION = '.json' as const;
/** One compound extension, like `.defs.ts`: the shortName is the runId and never has a dot. */
export const IMPROVE_REQUEST_EXTENSION = '.request.txt' as const;

/**
 * The id of one run: the task id with only letters and digits, prefixed by `r`. One `send` is one task, so it is
 * unique per run, and the same task always gives the same id (a re-run overwrites its own two files). The message
 * `orderAt` (`yyyyMMddHHmmss.nnn`, also unique) is the fallback when there is no task. No dot can get in: the
 * runId is a shortName.
 */
export function deriveImproveRunId(taskPk: string | undefined, messageOrderAt: string | undefined): string {
  const fromTask = (taskPk ?? '').replace(/^task\/#?/u, '').replace(/[^A-Za-z0-9]+/gu, '');
  const fromMessage = (messageOrderAt ?? '').replace(/[^A-Za-z0-9]+/gu, '');
  const id = fromTask || fromMessage;
  if (!id) throw new Error('write40 cannot name the run: the task has no id and the message has no orderAt.');
  return `r${id}`.slice(0, 64);
}

/**
 * The two files of a run, in `l4/<module>/pipeline/improve`. The folder is the canonical one whatever root
 * `setModuleRoot` points at (the agent never writes a candidate), and the shortName is the runId.
 */
export function improveRunFiles(project: number, moduleName: string, runId: string): { json: Ns5FileInfo; request: Ns5FileInfo } {
  const folder = `${normalizeModuleName(moduleName)}/${IMPROVE_RUN_FOLDER}`;
  return {
    json: { project, level: 4, folder, shortName: runId, extension: IMPROVE_RUN_JSON_EXTENSION },
    request: { project, level: 4, folder, shortName: runId, extension: IMPROVE_REQUEST_EXTENSION },
  };
}

/** Task, canonical message and the optional reservation that booked this analysis. */
export interface ImproveAnalysisRunIdentity {
  taskPk: string;
  messageId: string;
  analysisReservationId?: string;
}

/** Thread and order are both present, split on the single slash. Nothing is built from orderAt. */
function isCanonicalMessageId(value: string): boolean {
  const slash = value.indexOf('/');
  if (slash <= 0 || slash !== value.lastIndexOf('/') || slash === value.length - 1) return false;
  const thread = value.slice(0, slash);
  const order = value.slice(slash + 1);
  return thread === thread.trim() && order === order.trim();
}

export function isImproveAnalysisRunIdentity(value: unknown): value is ImproveAnalysisRunIdentity {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  if (typeof record.taskPk !== 'string' || record.taskPk.length === 0 || record.taskPk.trim() !== record.taskPk) return false;
  if (typeof record.messageId !== 'string' || !isCanonicalMessageId(record.messageId)) return false;
  if (record.analysisReservationId !== undefined && !isImproveAnalysisReservationId(record.analysisReservationId)) return false;
  return true;
}

/** The three canonical fields. Field order in the object is not part of the comparison. */
export function sameImproveAnalysisRunIdentity(left: ImproveAnalysisRunIdentity, right: ImproveAnalysisRunIdentity): boolean {
  return left.taskPk === right.taskPk
    && left.messageId === right.messageId
    && left.analysisReservationId === right.analysisReservationId;
}
