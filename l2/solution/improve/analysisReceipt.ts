/// <mls fileReference="_102035_/l2/solution/improve/analysisReceipt.ts" enhancement="_blank" />

import type { AIPayload, TaskData } from '/_102036_/l2/shared/interfaces.js';
import {
  IMPROVE_RUN_JSON_EXTENSION,
  IMPROVE_RUN_SCHEMA_VERSION,
  deriveImproveRunId,
  improveRunFiles,
  isImproveAnalysisRunIdentity,
  sameImproveAnalysisRunIdentity,
  type ImproveAnalysisRunIdentity,
} from '/_102035_/l2/solution/improve/analysisRun.js';
import {
  isImproveAnalysisInputs,
  sameImproveAnalysisInputs,
  type ImproveAnalysisInputs,
} from '/_102035_/l2/solution/improve/analysisInputs.js';
import { displayPath, fileExists, readJson, readSourceText } from '/_102035_/l2/solution/fs.js';

const CANONICAL_RUN_ID = /^r[A-Za-z0-9]{1,63}$/u;

export interface ImproveAnalysisReceipt {
  runId: string;
  inputs: ImproveAnalysisInputs;
  runIdentity: ImproveAnalysisRunIdentity;
  jsonPath: string;
}

export interface ImproveAnalysisTaskExpectation {
  inputs: ImproveAnalysisInputs;
  runIdentity: ImproveAnalysisRunIdentity;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function assertCanonicalRunId(runId: string): void {
  if (!CANONICAL_RUN_ID.test(runId)) throw new Error('Improve analysis runId is not canonical.');
}

/** Absent, well formed, or present and malformed. A missing historical field is not an error by itself. */
function optionalProof<T>(
  raw: Record<string, unknown>,
  key: string,
  isValid: (value: unknown) => value is T,
): T | undefined {
  if (!Object.prototype.hasOwnProperty.call(raw, key)) return undefined;
  const value = raw[key];
  if (!isValid(value)) throw new Error(`Improve analysis receipt ${key} is not valid.`);
  return value;
}

function consolidationOf(raw: Record<string, unknown>, inputs: ImproveAnalysisInputs): void {
  const consolidation = raw.consolidation;
  if (!isRecord(consolidation)
    || consolidation.baseRevision !== inputs.baseRevision
    || typeof consolidation.seenAt !== 'string'
    || consolidation.seenAt.trim() === '') {
    throw new Error('Improve analysis receipt consolidation does not match its proof.');
  }
}

async function confirmEmptyRequest(project: number, moduleName: string, runId: string): Promise<void> {
  const request = improveRunFiles(project, moduleName, runId).request;
  if (!fileExists(request)) throw new Error('Improve analysis receipt request is missing.');
  if (await readSourceText(request) !== '') throw new Error('Improve analysis receipt request is not empty.');
}

/**
 * Read one canonical receipt. A missing file, or a historical V1 with neither proof field, returns null.
 * A present proof field that is malformed fails. Paths come from `improveRunFiles`, then `displayPath`.
 */
export async function readImproveAnalysisReceipt(
  project: number,
  moduleName: string,
  runId: string,
): Promise<ImproveAnalysisReceipt | null> {
  assertCanonicalRunId(runId);
  const json = improveRunFiles(project, moduleName, runId).json;
  if (!fileExists(json)) return null;
  const raw = await readJson<unknown>(json);
  if (!isRecord(raw)) throw new Error('Improve analysis receipt is not a record.');
  const inputs = optionalProof(raw, 'analysisInputs', isImproveAnalysisInputs);
  const runIdentity = optionalProof(raw, 'runIdentity', isImproveAnalysisRunIdentity);
  if (!inputs || !runIdentity) return null;
  if (raw.schemaVersion !== IMPROVE_RUN_SCHEMA_VERSION
    || raw.moduleName !== moduleName
    || raw.runId !== runId) {
    throw new Error('Improve analysis receipt is outside this run scope.');
  }
  if (raw.direction !== inputs.direction) throw new Error('Improve analysis receipt direction differs from its proof.');
  if (deriveImproveRunId(runIdentity.taskPk, undefined) !== runId) {
    throw new Error('Improve analysis receipt runId does not derive from its task.');
  }
  consolidationOf(raw, inputs);
  await confirmEmptyRequest(project, moduleName, runId);
  return { runId, inputs, runIdentity, jsonPath: displayPath(json) };
}

function collectWrite40Anchors(steps: AIPayload[] | null | undefined, found: AIPayload[], pending: { value: boolean }): void {
  if (!steps) return;
  for (const step of steps) {
    if (step.type === 'result' && step.planning?.planId === 'write40-done') {
      if (step.status !== 'completed') pending.value = true;
      else found.push(step);
    }
    collectWrite40Anchors(step.nextSteps, found, pending);
  }
}

function anchorRecord(step: AIPayload): Record<string, unknown> {
  if (step.type !== 'result') throw new Error('Improve analysis anchor is not a result.');
  let parsed: unknown;
  try {
    parsed = JSON.parse(step.result);
  } catch {
    throw new Error('Improve analysis anchor is not JSON.');
  }
  if (!isRecord(parsed)) throw new Error('Improve analysis anchor is not a record.');
  return parsed;
}

/**
 * The done task must carry exactly one completed `write40-done` result in `nextSteps`.
 * The anchor and the receipt must both equal `expected`. Interaction payloads are ignored.
 */
export async function verifyImproveAnalysisTask(
  project: number,
  moduleName: string,
  task: TaskData,
  expected: ImproveAnalysisTaskExpectation,
): Promise<ImproveAnalysisReceipt> {
  if (!isImproveAnalysisInputs(expected.inputs) || !isImproveAnalysisRunIdentity(expected.runIdentity)) {
    throw new Error('Improve analysis task expectation is not valid.');
  }
  if (task.status !== 'done') throw new Error('Improve analysis task is not done.');
  if (task.PK !== expected.runIdentity.taskPk || task.messageid_created !== expected.runIdentity.messageId) {
    throw new Error('Improve analysis task identity does not match.');
  }
  const found: AIPayload[] = [];
  const pending = { value: false };
  collectWrite40Anchors(task.iaCompressed?.nextSteps, found, pending);
  if (pending.value) throw new Error('Improve analysis task write40-done anchor is pending.');
  if (found.length !== 1) throw new Error('Improve analysis task has no single write40-done anchor.');
  const anchor = anchorRecord(found[0]);
  const anchorInputs = anchor.analysisInputs;
  const anchorIdentity = anchor.runIdentity;
  const runId = deriveImproveRunId(task.PK, undefined);
  if (anchor.completedStep !== 'write40'
    || anchor.moduleName !== moduleName
    || anchor.runId !== runId
    || !isImproveAnalysisInputs(anchorInputs)
    || !sameImproveAnalysisInputs(anchorInputs, expected.inputs)
    || !isImproveAnalysisRunIdentity(anchorIdentity)
    || !sameImproveAnalysisRunIdentity(anchorIdentity, expected.runIdentity)) {
    throw new Error('Improve analysis anchor does not match the expected proof.');
  }
  const receipt = await readImproveAnalysisReceipt(project, moduleName, runId);
  if (!receipt
    || !sameImproveAnalysisInputs(receipt.inputs, expected.inputs)
    || !sameImproveAnalysisRunIdentity(receipt.runIdentity, expected.runIdentity)) {
    throw new Error('Improve analysis receipt is missing or diverges from the task.');
  }
  return receipt;
}

function messageOrder(receipt: ImproveAnalysisReceipt): string {
  const messageId = receipt.runIdentity.messageId;
  const slash = messageId.indexOf('/');
  return slash > 0 ? messageId.slice(slash + 1) : receipt.runId;
}

/**
 * Receipts in the canonical improve folder with the same fingerprint, base and direction.
 * Deleted files, foreign names and historical V1 receipts are skipped. A malformed proof fails.
 * Order is the message `orderAt`, then `runId`. The caller still has to confirm the done task.
 */
export async function listReusableImproveAnalysisReceipts(
  project: number,
  moduleName: string,
  inputs: ImproveAnalysisInputs,
): Promise<ImproveAnalysisReceipt[]> {
  if (!isImproveAnalysisInputs(inputs)) throw new Error('Improve analysis inputs are not a valid proof.');
  const folder = improveRunFiles(project, moduleName, 'r').json.folder;
  const runIds: string[] = [];
  for (const file of Object.values(mls.stor.files)) {
    if (!file || file.status === 'deleted') continue;
    if (file.project !== project || file.level !== 4 || file.folder !== folder) continue;
    if (file.extension !== IMPROVE_RUN_JSON_EXTENSION) continue;
    if (typeof file.shortName !== 'string' || !CANONICAL_RUN_ID.test(file.shortName)) continue;
    runIds.push(file.shortName);
  }
  const receipts: ImproveAnalysisReceipt[] = [];
  for (const runId of runIds) {
    const receipt = await readImproveAnalysisReceipt(project, moduleName, runId);
    if (!receipt || !sameImproveAnalysisInputs(receipt.inputs, inputs)) continue;
    receipts.push(receipt);
  }
  receipts.sort((left, right) => {
    const order = messageOrder(left) < messageOrder(right) ? -1 : messageOrder(left) > messageOrder(right) ? 1 : 0;
    if (order !== 0) return order;
    return left.runId < right.runId ? -1 : left.runId > right.runId ? 1 : 0;
  });
  return receipts;
}
