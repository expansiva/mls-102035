/// <mls fileReference="_102035_/l2/solution/improve/round.ts" enhancement="_blank"/>

import {
  fileExists,
  readJson,
  writeJson,
  type Ns5FileInfo,
} from '/_102035_/l2/solution/fs.js';
import {
  readActiveL4Change,
  readCurrentL4ReleaseId,
  readSealedL4Candidate,
  withModuleWriter,
} from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { candidateRead } from '/_102035_/l2/solution/candidate/candidateGateway.js';
import { outputRevisionIdForRun, readCandidateWorkerGate } from '/_102035_/l2/solution/candidate/candidateWorkerGate.js';
import { buildImproveRequest } from '/_102035_/l2/solution/improve/request.js';
import { readImproveStore } from '/_102035_/l2/solution/improve/store.js';
import {
  IMPROVE_DECISION_ORIGINS,
  type ImproveDecisionOrigin,
  type ImproveHistoryEntry,
} from '/_102035_/l2/solution/improve/types.js';

export interface ImproveRequestRef {
  project: number;
  moduleName: string;
  changeId: string;
  requestRevisionId: string;
}

export interface ImproveRequestBinding {
  ref: ImproveRequestRef;
  baseRevision: string;
  selectedIds: string[];
  origin: ImproveDecisionOrigin;
  requestHash: string;
  request: string;
  selection: ImproveHistoryEntry[];
}

export interface ImproveRoundRef {
  project: number;
  moduleName: string;
  changeId: string;
  inputRevisionId: string;
  runId: string;
}

export interface ImproveRoundBinding {
  ref: ImproveRoundRef;
  baseRevision: string;
  selectedIds: string[];
  origin: ImproveDecisionOrigin;
  requestHash: string;
  requestRevisionId: string;
  selection: ImproveHistoryEntry[];
}

/** Local caller mark. Idempotency key is attemptId, never a task or run id. */
export interface ImproveRequestAttempt {
  attemptId: string;
  occurredAt: string;
}

/** Callback references recorded only after the matching attempt mark exists. */
export interface ImproveRequestTask {
  attemptId: string;
  taskId: string;
  threadId: string;
  messageId: string;
}

export type ImproveRequestProgress =
  | { status: 'prepared'; binding: ImproveRequestBinding }
  | { status: 'attempted'; binding: ImproveRequestBinding; attempt: ImproveRequestAttempt }
  | { status: 'task'; binding: ImproveRequestBinding; attempt: ImproveRequestAttempt; task: ImproveRequestTask };

export type ImproveRequestLookup =
  | { status: 'missing'; candidates: [] }
  | { status: 'found'; candidates: [ImproveRequestProgress] }
  | { status: 'ambiguous'; candidates: ImproveRequestProgress[] };

interface StoredAttempt extends ImproveRequestAttempt {
  ref: ImproveRequestRef;
  requestHash: string;
}

interface StoredTask extends ImproveRequestTask {
  ref: ImproveRequestRef;
  requestHash: string;
}

const SEGMENT = /^[A-Za-z0-9_-]+$/u;
const LOWER_CAMEL = /^[a-z][A-Za-z0-9]{0,59}$/u;
const REQUEST_HASH = /^sha256:[a-f0-9]{64}$/u;
const BARE_HASH = /^[a-f0-9]{64}$/u;
const OUTPUT_REVISION = /^review-[a-f0-9]{32}$/u;

export interface BindImproveRequestInput {
  baseRevision: string;
  selectedIds: readonly string[];
  origin: ImproveDecisionOrigin;
}

export interface BindImproveRoundInput extends BindImproveRequestInput {
  requestRevisionId: string;
}

function assertProject(project: number, label: string): void {
  if (!Number.isInteger(project) || project <= 0) throw new Error(`invalid improve ${label} project`);
}

function assertModule(moduleName: string, label: string): void {
  if (typeof moduleName !== 'string' || !LOWER_CAMEL.test(moduleName)) {
    throw new Error(`invalid improve ${label} module`);
  }
}

function assertSegment(segment: string, label: string): void {
  if (typeof segment !== 'string' || !SEGMENT.test(segment)) {
    throw new Error(`invalid improve ${label} segment`);
  }
}

function assertRequestRef(ref: ImproveRequestRef): void {
  if (!ref) throw new Error('invalid improve request project');
  assertProject(ref.project, 'request');
  assertModule(ref.moduleName, 'request');
  assertSegment(ref.changeId, 'request');
  assertSegment(ref.requestRevisionId, 'request');
}

function assertRoundRef(ref: ImproveRoundRef): void {
  if (!ref) throw new Error('invalid improve round project');
  assertProject(ref.project, 'round');
  assertModule(ref.moduleName, 'round');
  for (const segment of [ref.changeId, ref.inputRevisionId, ref.runId]) {
    assertSegment(segment, 'round');
  }
}

function requestBindingInfo(ref: ImproveRequestRef): Ns5FileInfo {
  assertRequestRef(ref);
  return {
    project: ref.project,
    level: 4,
    folder: `${ref.moduleName}/pipeline/improve/requests/${ref.changeId}/${ref.requestRevisionId}`,
    shortName: 'binding',
    extension: '.json',
  };
}

function requestMarkInfo(ref: ImproveRequestRef, shortName: 'attempt' | 'task'): Ns5FileInfo {
  return { ...requestBindingInfo(ref), shortName };
}

function roundBindingInfo(ref: ImproveRoundRef): Ns5FileInfo {
  assertRoundRef(ref);
  return {
    project: ref.project,
    level: 4,
    folder: `${ref.moduleName}/pipeline/improve/rounds/${ref.changeId}/${ref.inputRevisionId}/${ref.runId}`,
    shortName: 'binding',
    extension: '.json',
  };
}

function calculationInfo(ref: ImproveRoundRef): Ns5FileInfo {
  return { ...roundBindingInfo(ref), shortName: 'calculation' };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOrigin(value: unknown): value is ImproveDecisionOrigin {
  return typeof value === 'string' && (IMPROVE_DECISION_ORIGINS as readonly string[]).includes(value);
}

function normalizeIds(ids: readonly string[]): string[] {
  return [...ids].sort();
}

function sameIds(left: readonly string[], right: readonly string[]): boolean {
  const a = normalizeIds(left);
  const b = normalizeIds(right);
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

function nonBlank(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

async function hashText(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  const hex = Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, '0')).join('');
  return `sha256:${hex}`;
}

function validSelectionEntry(value: unknown, suggestionId: string): value is ImproveHistoryEntry {
  return isRecord(value) && value.action === 'selected' && value.suggestionId === suggestionId
    && isOrigin(value.origin) && nonBlank(value.id) && nonBlank(value.actorId)
    && nonBlank(value.revisionRef) && nonBlank(value.occurredAt)
    && [value.baseRevision, value.candidateRef, value.releaseRef, value.implementationReceipt]
      .every(ref => ref === undefined || nonBlank(ref));
}

function copyEntry(entry: ImproveHistoryEntry): ImproveHistoryEntry {
  const copy: ImproveHistoryEntry = {
    id: entry.id,
    suggestionId: entry.suggestionId,
    action: entry.action,
    occurredAt: entry.occurredAt,
    actorId: entry.actorId,
    revisionRef: entry.revisionRef,
    origin: entry.origin,
  };
  if (entry.baseRevision !== undefined) copy.baseRevision = entry.baseRevision;
  if (entry.candidateRef !== undefined) copy.candidateRef = entry.candidateRef;
  if (entry.releaseRef !== undefined) copy.releaseRef = entry.releaseRef;
  if (entry.implementationReceipt !== undefined) copy.implementationReceipt = entry.implementationReceipt;
  return copy;
}

function assertSelectedIds(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || !value.length || !value.every(nonBlank) || new Set(value).size !== value.length) {
    throw new Error(label);
  }
  return value;
}

function assertSelection(selectedIds: readonly string[], selection: unknown): ImproveHistoryEntry[] {
  if (!Array.isArray(selection) || selection.length !== selectedIds.length
    || !selection.every((entry, index) => validSelectionEntry(entry, selectedIds[index]))
    || new Set(selection.map(entry => entry.id)).size !== selection.length) {
    throw new Error('invalid improve round selection');
  }
  return selection.map(copyEntry);
}

function assertInput(input: BindImproveRequestInput, label: string): void {
  if (!nonBlank(input?.baseRevision) || !SEGMENT.test(input.baseRevision)) {
    throw new Error(`invalid improve ${label} base`);
  }
  assertSelectedIds(input.selectedIds, `invalid improve ${label} selection ids`);
  if (!isOrigin(input.origin)) throw new Error(`invalid improve ${label} origin`);
}

async function assertRequestBinding(value: unknown, ref: ImproveRequestRef): Promise<ImproveRequestBinding> {
  if (!isRecord(value) || !isRecord(value.ref)) throw new Error('invalid improve request binding');
  const stored = value.ref;
  if (
    stored.project !== ref.project
    || stored.moduleName !== ref.moduleName
    || stored.changeId !== ref.changeId
    || stored.requestRevisionId !== ref.requestRevisionId
  ) {
    throw new Error('improve request binding scope mismatch');
  }
  if (!nonBlank(value.baseRevision) || !SEGMENT.test(value.baseRevision)) {
    throw new Error('invalid improve request binding');
  }
  const { selectedIds, selection, origin, requestHash, request, baseRevision } = value;
  const ids = assertSelectedIds(selectedIds, 'invalid improve request binding');
  if (!isOrigin(origin) || typeof requestHash !== 'string' || !REQUEST_HASH.test(requestHash)
    || typeof request !== 'string' || request.length === 0 || await hashText(request) !== requestHash) {
    throw new Error('invalid improve request binding');
  }
  return {
    ref: { ...ref },
    baseRevision,
    selectedIds: ids,
    origin,
    requestHash,
    request,
    selection: assertSelection(ids, selection),
  };
}

function assertRoundBinding(value: unknown, ref: ImproveRoundRef): ImproveRoundBinding {
  if (!isRecord(value) || !isRecord(value.ref)) throw new Error('invalid improve round binding');
  const stored = value.ref;
  if (
    stored.project !== ref.project
    || stored.moduleName !== ref.moduleName
    || stored.changeId !== ref.changeId
    || stored.inputRevisionId !== ref.inputRevisionId
    || stored.runId !== ref.runId
  ) {
    throw new Error('improve round binding scope mismatch');
  }
  if (!nonBlank(value.baseRevision) || !SEGMENT.test(value.baseRevision)) {
    throw new Error('invalid improve round binding');
  }
  const { selectedIds, selection, origin, requestHash, requestRevisionId, baseRevision } = value;
  const ids = assertSelectedIds(selectedIds, 'invalid improve round binding');
  if (!isOrigin(origin) || typeof requestHash !== 'string' || !REQUEST_HASH.test(requestHash)) {
    throw new Error('invalid improve round binding');
  }
  assertSegment(requestRevisionId as string, 'round');
  return {
    ref: { ...ref },
    baseRevision,
    selectedIds: ids,
    origin,
    requestHash,
    requestRevisionId: requestRevisionId as string,
    selection: assertSelection(ids, selection),
  };
}

function sameRequestInput(existing: ImproveRequestBinding, input: BindImproveRequestInput): boolean {
  return existing.baseRevision === input.baseRevision
    && existing.origin === input.origin
    && sameIds(existing.selectedIds, input.selectedIds);
}

function sameRoundInput(existing: ImproveRoundBinding, input: BindImproveRoundInput): boolean {
  return existing.baseRevision === input.baseRevision
    && existing.origin === input.origin
    && existing.requestRevisionId === input.requestRevisionId
    && sameIds(existing.selectedIds, input.selectedIds);
}

/** Null only when binding.json is absent. A present file with a bad object or scope throws. */
export async function readImproveRequestBinding(ref: ImproveRequestRef): Promise<ImproveRequestBinding | null> {
  const info = requestBindingInfo(ref);
  if (!fileExists(info)) return null;
  return assertRequestBinding(await readJson<unknown>(info), ref);
}

/** Null only when binding.json is absent. A present file with a bad object or scope throws. */
export async function readImproveRoundBinding(ref: ImproveRoundRef): Promise<ImproveRoundBinding | null> {
  const info = roundBindingInfo(ref);
  if (!fileExists(info)) return null;
  return assertRoundBinding(await readJson<unknown>(info), ref);
}

function lastSelected(history: readonly ImproveHistoryEntry[], suggestionId: string): ImproveHistoryEntry {
  let found: ImproveHistoryEntry | undefined;
  for (const entry of history) {
    if (entry.suggestionId === suggestionId && entry.action === 'selected') found = entry;
  }
  if (!found) throw new Error('missing selected improve history entry');
  return copyEntry(found);
}

async function persist<T>(info: Ns5FileInfo, binding: T, check: (value: unknown) => T | Promise<T>): Promise<T> {
  const expected = await check(binding);
  await writeJson(info, expected);
  const readback = await check(await readJson<unknown>(info));
  if (JSON.stringify(readback) !== JSON.stringify(expected)) {
    throw new Error('improve binding readback mismatch');
  }
  return readback;
}

async function prepareRequestBinding(ref: ImproveRequestRef, input: BindImproveRequestInput): Promise<ImproveRequestBinding> {
  const active = await readActiveL4Change(ref.project, ref.moduleName);
  if (
    !active
    || active.changeId !== ref.changeId
    || active.baseId !== input.baseRevision
    || active.activeRevisionId !== ref.requestRevisionId
  ) {
    throw new Error('improve request active change mismatch');
  }

  const sealed = await readSealedL4Candidate(
    ref.project,
    ref.moduleName,
    ref.changeId,
    ref.requestRevisionId,
  );
  if (!sealed?.manifest?.baseId || sealed.manifest.baseId !== input.baseRevision) {
    throw new Error('improve request seal missing base');
  }
  const requestHash = sealed.manifest.requestHash;
  if (!requestHash || !REQUEST_HASH.test(requestHash)) {
    throw new Error('improve request seal missing request hash');
  }

  const artifact = await readImproveStore(ref.project, ref.moduleName);
  const currentBaseRevision = await readCurrentL4ReleaseId(ref.project, ref.moduleName);
  const result = buildImproveRequest({
    moduleName: ref.moduleName,
    artifact,
    expectedBaseRevision: input.baseRevision,
    currentBaseRevision,
    selectedIds: input.selectedIds,
  });
  if (!result.ok || result.request == null || result.request !== sealed.request) {
    throw new Error('improve request mismatch');
  }

  const selection = result.selectedIds.map(id => lastSelected(artifact.history, id));
  return {
    ref: {
      project: ref.project,
      moduleName: ref.moduleName,
      changeId: ref.changeId,
      requestRevisionId: ref.requestRevisionId,
    },
    baseRevision: input.baseRevision,
    selectedIds: [...result.selectedIds],
    origin: input.origin,
    requestHash,
    request: sealed.request,
    selection,
  };
}

/** Receipt of the exact request sealed by saveChangeRequest, before any run. */
export async function bindImproveRequest(
  ref: ImproveRequestRef,
  input: BindImproveRequestInput,
): Promise<ImproveRequestBinding> {
  const info = requestBindingInfo(ref);
  assertInput(input, 'request');

  return withModuleWriter(ref.project, ref.moduleName, async () => {
    if (fileExists(info)) {
      const existing = await assertRequestBinding(await readJson<unknown>(info), ref);
      if (!sameRequestInput(existing, input)) throw new Error('improve request binding conflict');
      return existing;
    }

    const binding = await prepareRequestBinding(ref, input);
    return persist(info, binding, value => assertRequestBinding(value, ref));
  });
}

export async function bindImproveRound(
  ref: ImproveRoundRef,
  input: BindImproveRoundInput,
): Promise<ImproveRoundBinding> {
  const info = roundBindingInfo(ref);
  assertInput(input, 'round');
  assertSegment(input.requestRevisionId, 'request');
  if (input.requestRevisionId === ref.inputRevisionId) throw new Error('improve round needs a post-request input revision');

  return withModuleWriter(ref.project, ref.moduleName, async () => {
    if (fileExists(info)) {
      const existing = assertRoundBinding(await readJson<unknown>(info), ref);
      if (!sameRoundInput(existing, input)) throw new Error('improve round binding conflict');
      return existing;
    }

    const active = await readActiveL4Change(ref.project, ref.moduleName);
    if (
      !active
      || active.changeId !== ref.changeId
      || active.baseId !== input.baseRevision
      || active.activeRevisionId !== ref.inputRevisionId
    ) {
      throw new Error('improve round active change mismatch');
    }

    const initial = await readImproveRequestBinding({
      project: ref.project,
      moduleName: ref.moduleName,
      changeId: ref.changeId,
      requestRevisionId: input.requestRevisionId,
    });
    if (!initial || !sameRequestInput(initial, input)) {
      throw new Error('improve round request link mismatch');
    }

    const sealed = await readSealedL4Candidate(
      ref.project,
      ref.moduleName,
      ref.changeId,
      ref.inputRevisionId,
    );
    if (!sealed?.manifest?.baseId || sealed.manifest.baseId !== input.baseRevision) {
      throw new Error('improve round seal missing base');
    }
    const requestHash = sealed.manifest.requestHash;
    if (!requestHash || requestHash !== initial.requestHash || sealed.request !== initial.request) {
      throw new Error('improve round seal mismatch');
    }

    const artifact = await readImproveStore(ref.project, ref.moduleName);
    const currentBaseRevision = await readCurrentL4ReleaseId(ref.project, ref.moduleName);
    const result = buildImproveRequest({
      moduleName: ref.moduleName,
      artifact,
      expectedBaseRevision: input.baseRevision,
      currentBaseRevision,
      selectedIds: input.selectedIds,
    });
    if (!result.ok || !sameIds(result.selectedIds, initial.selectedIds)) {
      throw new Error('improve round request mismatch');
    }

    const binding: ImproveRoundBinding = {
      ref: {
        project: ref.project,
        moduleName: ref.moduleName,
        changeId: ref.changeId,
        inputRevisionId: ref.inputRevisionId,
        runId: ref.runId,
      },
      baseRevision: input.baseRevision,
      selectedIds: [...initial.selectedIds],
      origin: initial.origin,
      requestHash,
      requestRevisionId: initial.ref.requestRevisionId,
      selection: initial.selection.map(copyEntry),
    };
    return persist(info, binding, value => assertRoundBinding(value, ref));
  });
}

function copyRequestRef(ref: ImproveRequestRef): ImproveRequestRef {
  return {
    project: ref.project,
    moduleName: ref.moduleName,
    changeId: ref.changeId,
    requestRevisionId: ref.requestRevisionId,
  };
}

function assertSameRequestScope(stored: Record<string, unknown>, ref: ImproveRequestRef, label: string): void {
  if (
    stored.project !== ref.project
    || stored.moduleName !== ref.moduleName
    || stored.changeId !== ref.changeId
    || stored.requestRevisionId !== ref.requestRevisionId
  ) {
    throw new Error(`improve request ${label} scope mismatch`);
  }
}

function assertStoredAttempt(value: unknown, ref: ImproveRequestRef, requestHash: string): StoredAttempt {
  if (!isRecord(value) || !isRecord(value.ref)) throw new Error('invalid improve request attempt');
  assertSameRequestScope(value.ref, ref, 'attempt');
  if (typeof value.requestHash !== 'string' || value.requestHash !== requestHash || !REQUEST_HASH.test(value.requestHash)) {
    throw new Error('invalid improve request attempt');
  }
  if (!nonBlank(value.attemptId) || !nonBlank(value.occurredAt)) throw new Error('invalid improve request attempt');
  return {
    ref: copyRequestRef(ref),
    requestHash,
    attemptId: value.attemptId,
    occurredAt: value.occurredAt,
  };
}

function assertStoredTask(value: unknown, ref: ImproveRequestRef, requestHash: string, attemptId: string): StoredTask {
  if (!isRecord(value) || !isRecord(value.ref)) throw new Error('invalid improve request task');
  assertSameRequestScope(value.ref, ref, 'task');
  if (typeof value.requestHash !== 'string' || value.requestHash !== requestHash || !REQUEST_HASH.test(value.requestHash)) {
    throw new Error('invalid improve request task');
  }
  if (!nonBlank(value.attemptId) || value.attemptId !== attemptId
    || !nonBlank(value.taskId) || !nonBlank(value.threadId) || !nonBlank(value.messageId)) {
    throw new Error('invalid improve request task');
  }
  return {
    ref: copyRequestRef(ref),
    requestHash,
    attemptId: value.attemptId,
    taskId: value.taskId,
    threadId: value.threadId,
    messageId: value.messageId,
  };
}

function attemptOf(stored: StoredAttempt): ImproveRequestAttempt {
  return { attemptId: stored.attemptId, occurredAt: stored.occurredAt };
}

function taskOf(stored: StoredTask): ImproveRequestTask {
  return {
    attemptId: stored.attemptId,
    taskId: stored.taskId,
    threadId: stored.threadId,
    messageId: stored.messageId,
  };
}

function assertAttemptInput(input: { attemptId: string; occurredAt: string } | undefined): void {
  if (!input || !nonBlank(input.attemptId) || !nonBlank(input.occurredAt)) {
    throw new Error('invalid improve request attempt');
  }
}

function assertTaskInput(input: ImproveRequestTask | undefined): void {
  if (!input || !nonBlank(input.attemptId) || !nonBlank(input.taskId) || !nonBlank(input.threadId) || !nonBlank(input.messageId)) {
    throw new Error('invalid improve request task');
  }
}

/** Null only when the initial receipt folder has no binding. A stray attempt or task throws. */
export async function readImproveRequestProgress(ref: ImproveRequestRef): Promise<ImproveRequestProgress | null> {
  const bindingInfo = requestBindingInfo(ref);
  const attemptInfo = requestMarkInfo(ref, 'attempt');
  const taskInfo = requestMarkInfo(ref, 'task');
  const taskPresent = fileExists(taskInfo);
  const attemptPresent = fileExists(attemptInfo);
  const bindingPresent = fileExists(bindingInfo);
  if (!bindingPresent) {
    if (attemptPresent || taskPresent) throw new Error('improve request attempt without binding');
    return null;
  }
  const binding = await readImproveRequestBinding(ref);
  if (!binding) throw new Error('improve request binding missing');
  if (!attemptPresent) {
    if (taskPresent) throw new Error('improve request task without attempt');
    return { status: 'prepared', binding };
  }
  const attempt = attemptOf(assertStoredAttempt(await readJson<unknown>(attemptInfo), ref, binding.requestHash));
  if (!taskPresent) return { status: 'attempted', binding, attempt };
  const task = taskOf(assertStoredTask(await readJson<unknown>(taskInfo), ref, binding.requestHash, attempt.attemptId));
  return { status: 'task', binding, attempt, task };
}

const REQUEST_MARKS = new Set(['binding', 'attempt', 'task']);

/**
 * Receipts under one change, addressed only by project, module and changeId.
 * Each candidate keeps binding.ref. Several receipts stay ambiguous; none is chosen by date, title or the active revision.
 */
export async function findImproveRequestProgress(
  scope: Pick<ImproveRequestRef, 'project' | 'moduleName' | 'changeId'>,
): Promise<ImproveRequestLookup> {
  if (!scope) throw new Error('invalid improve request project');
  const { project, moduleName, changeId } = scope;
  assertProject(project, 'request');
  assertModule(moduleName, 'request');
  assertSegment(changeId, 'request');
  if (typeof mls === 'undefined' || !mls.stor?.files) throw new Error('improve request storage unavailable');
  const prefix = `${moduleName}/pipeline/improve/requests/${changeId}/`;
  const revisions = new Set<string>();
  for (const file of Object.values(mls.stor.files)) {
    if (!file || file.project !== project || file.level !== 4 || file.status === 'deleted') continue;
    if (file.extension !== '.json' || !file.shortName || !REQUEST_MARKS.has(file.shortName)) continue;
    const folder = typeof file.folder === 'string' ? file.folder : '';
    if (!folder.startsWith(prefix)) continue;
    const requestRevisionId = folder.slice(prefix.length);
    if (!SEGMENT.test(requestRevisionId)) {
      throw new Error(`invalid improve request revision ${requestRevisionId || folder}`);
    }
    revisions.add(requestRevisionId);
  }
  const candidates: ImproveRequestProgress[] = [];
  for (const requestRevisionId of [...revisions].sort()) {
    const ref: ImproveRequestRef = {
      project,
      moduleName,
      changeId,
      requestRevisionId,
    };
    let progress: ImproveRequestProgress | null;
    try {
      progress = await readImproveRequestProgress(ref);
    } catch (cause) {
      throw new Error(`invalid improve request revision ${requestRevisionId}`, { cause });
    }
    if (!progress) throw new Error(`invalid improve request revision ${requestRevisionId}`);
    candidates.push(progress);
  }
  if (candidates.length === 0) return { status: 'missing', candidates: [] };
  if (candidates.length === 1) return { status: 'found', candidates: [candidates[0]] };
  return { status: 'ambiguous', candidates };
}

/**
 * First durable mark for one local attempt. claimed is true only on the first write.
 * A later call with the same attemptId and occurredAt returns the current progress and claimed false,
 * including when a task is already known. attempted means the send outcome is still unknown.
 */
export async function claimImproveRequestAttempt(
  ref: ImproveRequestRef,
  input: { attemptId: string; occurredAt: string },
): Promise<{ claimed: boolean; progress: ImproveRequestProgress }> {
  assertAttemptInput(input);
  const attemptInfo = requestMarkInfo(ref, 'attempt');
  return withModuleWriter(ref.project, ref.moduleName, async () => {
    const progress = await readImproveRequestProgress(ref);
    if (!progress) throw new Error('improve request binding missing');
    if (progress.status === 'prepared') {
      const current = await prepareRequestBinding(ref, progress.binding);
      if (current.requestHash !== progress.binding.requestHash || current.request !== progress.binding.request) {
        throw new Error('improve request seal mismatch before attempt');
      }
      const stored: StoredAttempt = {
        ref: copyRequestRef(ref),
        requestHash: progress.binding.requestHash,
        attemptId: input.attemptId,
        occurredAt: input.occurredAt,
      };
      const written = await persist(attemptInfo, stored, value => assertStoredAttempt(value, ref, progress.binding.requestHash));
      return {
        claimed: true,
        progress: { status: 'attempted', binding: progress.binding, attempt: attemptOf(written) },
      };
    }
    if (progress.attempt.attemptId !== input.attemptId || progress.attempt.occurredAt !== input.occurredAt) {
      throw new Error('improve request attempt conflict');
    }
    return { claimed: false, progress };
  });
}

/** Attach callback ids to the exact claimed attempt. The same set is returned without rewriting. */
export async function recordImproveRequestTask(
  ref: ImproveRequestRef,
  input: ImproveRequestTask,
): Promise<ImproveRequestTask> {
  assertTaskInput(input);
  const taskInfo = requestMarkInfo(ref, 'task');
  return withModuleWriter(ref.project, ref.moduleName, async () => {
    const progress = await readImproveRequestProgress(ref);
    if (!progress || progress.status === 'prepared') throw new Error('improve request attempt missing');
    if (progress.attempt.attemptId !== input.attemptId) throw new Error('improve request task conflict');
    const next: ImproveRequestTask = {
      attemptId: input.attemptId,
      taskId: input.taskId,
      threadId: input.threadId,
      messageId: input.messageId,
    };
    if (progress.status === 'task') {
      const current = progress.task;
      if (current.taskId !== next.taskId || current.threadId !== next.threadId || current.messageId !== next.messageId) {
        throw new Error('improve request task conflict');
      }
      return current;
    }
    const stored: StoredTask = {
      ref: copyRequestRef(ref),
      requestHash: progress.binding.requestHash,
      ...next,
    };
    const written = await persist(taskInfo, stored, value => assertStoredTask(value, ref, progress.binding.requestHash, progress.attempt.attemptId));
    return taskOf(written);
  });
}

/** Run handed to the calculation receipt. Snapshot hash may be bare or `sha256:`-prefixed. */
export interface ImproveRoundCalculationRun {
  runId: string;
  status: string;
  binding: {
    project: number;
    moduleName: string;
    changeId: string;
    baseId: string;
    inputRevisionId: string;
    requestHash: string;
    inputSnapshotHash: string;
  };
  candidateResult: Record<string, unknown> | null;
}

export interface ImproveRoundCalculation {
  ref: ImproveRoundRef;
  baseRevision: string;
  requestHash: string;
  outputRevisionId: string;
  resultId: string;
  resultHash: string;
  inputSnapshotHash: string;
  outputSnapshotHash: string;
  pipelineSnapshotHash: string;
  taskId: string;
}

function copyRoundRef(ref: ImproveRoundRef): ImproveRoundRef {
  return {
    project: ref.project,
    moduleName: ref.moduleName,
    changeId: ref.changeId,
    inputRevisionId: ref.inputRevisionId,
    runId: ref.runId,
  };
}

function bareHash(value: string): string | null {
  if (BARE_HASH.test(value)) return value;
  if (REQUEST_HASH.test(value)) return value.slice('sha256:'.length);
  return null;
}

interface CalculationIdentity {
  outputRevisionId: string;
  resultId: string;
  resultHash: string;
  inputSnapshotHash: string;
  outputSnapshotHash: string;
  taskId: string;
  manifestRunId: string;
  pipelineSnapshotHash: string;
}

function assertCalculationRun(
  run: ImproveRoundCalculationRun,
  ref: ImproveRoundRef,
  binding: ImproveRoundBinding,
): CalculationIdentity {
  if (!run || run.status !== 'ready' || run.runId !== ref.runId) {
    throw new Error('improve round calculation not ready');
  }
  const context = run.binding;
  if (
    !context
    || context.project !== ref.project
    || context.moduleName !== ref.moduleName
    || context.changeId !== ref.changeId
    || context.inputRevisionId !== ref.inputRevisionId
    || context.baseId !== binding.baseRevision
    || context.requestHash !== binding.requestHash
  ) {
    throw new Error('improve round calculation scope mismatch');
  }
  const inputHash = typeof context.inputSnapshotHash === 'string' ? bareHash(context.inputSnapshotHash) : null;
  if (!inputHash) throw new Error('improve round calculation snapshot');
  const outputRevisionId = outputRevisionIdForRun(run);
  const result = run.candidateResult;
  if (!outputRevisionId || !OUTPUT_REVISION.test(outputRevisionId) || !isRecord(result) || !isRecord(result.manifest)) {
    throw new Error('improve round calculation result');
  }
  const manifest = result.manifest;
  if (
    typeof result.resultId !== 'string' || !SEGMENT.test(result.resultId)
    || typeof result.resultHash !== 'string' || !BARE_HASH.test(result.resultHash)
    || result.resultRevisionId !== ref.inputRevisionId || result.resultSnapshotHash !== inputHash
    || typeof manifest.traceHash !== 'string' || !BARE_HASH.test(manifest.traceHash)
    || typeof manifest.taskId !== 'string' || !nonBlank(manifest.taskId)
    || manifest.status !== 'completed'
    || typeof manifest.outputSnapshotHash !== 'string' || !BARE_HASH.test(manifest.outputSnapshotHash)
    || typeof manifest.runId !== 'string' || !nonBlank(manifest.runId)
  ) {
    throw new Error('improve round calculation result');
  }
  return {
    outputRevisionId,
    resultId: result.resultId,
    resultHash: result.resultHash,
    inputSnapshotHash: `sha256:${inputHash}`,
    outputSnapshotHash: manifest.outputSnapshotHash,
    taskId: manifest.taskId,
    manifestRunId: manifest.runId,
    pipelineSnapshotHash: `sha256:${manifest.traceHash}`,
  };
}

function sameCalculationIdentity(
  existing: ImproveRoundCalculation,
  binding: ImproveRoundBinding,
  identity: CalculationIdentity,
): boolean {
  return existing.baseRevision === binding.baseRevision
    && existing.requestHash === binding.requestHash
    && existing.outputRevisionId === identity.outputRevisionId
    && existing.resultId === identity.resultId
    && existing.resultHash === identity.resultHash
    && existing.inputSnapshotHash === identity.inputSnapshotHash
    && existing.outputSnapshotHash === identity.outputSnapshotHash
    && existing.pipelineSnapshotHash === identity.pipelineSnapshotHash
    && existing.taskId === identity.taskId;
}

function assertCalculation(value: unknown, ref: ImproveRoundRef): ImproveRoundCalculation {
  if (!isRecord(value) || !isRecord(value.ref)) throw new Error('invalid improve round calculation');
  const stored = value.ref;
  if (
    stored.project !== ref.project
    || stored.moduleName !== ref.moduleName
    || stored.changeId !== ref.changeId
    || stored.inputRevisionId !== ref.inputRevisionId
    || stored.runId !== ref.runId
  ) {
    throw new Error('improve round calculation scope mismatch');
  }
  const {
    baseRevision, requestHash, outputRevisionId, resultId, resultHash,
    inputSnapshotHash, outputSnapshotHash, pipelineSnapshotHash, taskId,
  } = value;
  if (
    typeof baseRevision !== 'string' || !SEGMENT.test(baseRevision)
    || typeof requestHash !== 'string' || !REQUEST_HASH.test(requestHash)
    || typeof outputRevisionId !== 'string' || !OUTPUT_REVISION.test(outputRevisionId)
    || typeof resultId !== 'string' || !SEGMENT.test(resultId)
    || typeof resultHash !== 'string' || !BARE_HASH.test(resultHash)
    || typeof inputSnapshotHash !== 'string' || !REQUEST_HASH.test(inputSnapshotHash)
    || typeof outputSnapshotHash !== 'string' || !BARE_HASH.test(outputSnapshotHash)
    || typeof pipelineSnapshotHash !== 'string' || !REQUEST_HASH.test(pipelineSnapshotHash)
    || typeof taskId !== 'string' || !nonBlank(taskId)
  ) {
    throw new Error('invalid improve round calculation');
  }
  return {
    ref: copyRoundRef(ref),
    baseRevision,
    requestHash,
    outputRevisionId,
    resultId,
    resultHash,
    inputSnapshotHash,
    outputSnapshotHash,
    pipelineSnapshotHash,
    taskId,
  };
}

/** Null only when calculation.json is absent. A present file with a bad object, scope or hash throws. */
export async function readImproveRoundCalculation(ref: ImproveRoundRef): Promise<ImproveRoundCalculation | null> {
  const info = calculationInfo(ref);
  if (!fileExists(info)) return null;
  return assertCalculation(await readJson<unknown>(info), ref);
}

/**
 * Durable calculation receipt for one improve round.
 * The same run identity is returned without consulting the active change.
 * A different identity conflicts. A first write requires the adopted output and a complete worker gate.
 */
export async function recordImproveRoundCalculated(
  ref: ImproveRoundRef,
  run: ImproveRoundCalculationRun,
): Promise<ImproveRoundCalculation> {
  const info = calculationInfo(ref);
  return withModuleWriter(ref.project, ref.moduleName, async () => {
    const binding = await readImproveRoundBinding(ref);
    if (!binding) throw new Error('improve round binding missing');
    const identity = assertCalculationRun(run, ref, binding);
    if (fileExists(info)) {
      const existing = assertCalculation(await readJson<unknown>(info), ref);
      if (!sameCalculationIdentity(existing, binding, identity)) {
        throw new Error('improve round calculation conflict');
      }
      return existing;
    }

    const active = await readActiveL4Change(ref.project, ref.moduleName);
    if (
      !active
      || active.changeId !== ref.changeId
      || active.baseId !== binding.baseRevision
      || active.activeRevisionId !== identity.outputRevisionId
      || active.resultRevisionId !== identity.outputRevisionId
    ) {
      throw new Error('improve round calculation adoption mismatch');
    }

    const loaded = await candidateRead({ project: ref.project, moduleName: ref.moduleName });
    const pointer = loaded.pointer;
    const result = 'result' in loaded ? loaded.result : undefined;
    const source = pointer?.source;
    const inputBare = bareHash(identity.inputSnapshotHash);
    if (
      !pointer || !result || !source
      || pointer.changeId !== ref.changeId
      || pointer.revisionId !== identity.outputRevisionId
      || pointer.snapshotHash !== identity.outputSnapshotHash
      || source.revisionId !== ref.inputRevisionId
      || source.snapshotHash !== inputBare
      || source.resultId !== identity.resultId
      || source.resultHash !== identity.resultHash
      || result.resultId !== identity.resultId
      || result.resultHash !== identity.resultHash
      || result.resultRevisionId !== ref.inputRevisionId
      || result.resultSnapshotHash !== inputBare
      || result.manifest.status !== 'completed'
      || result.manifest.outputSnapshotHash !== identity.outputSnapshotHash
      || result.manifest.taskId !== identity.taskId
      || result.manifest.runId !== identity.manifestRunId
    ) {
      throw new Error('improve round calculation adoption mismatch');
    }

    const gate = await readCandidateWorkerGate({
      binding: run.binding,
      candidateResult: { ...result },
    });
    if (!gate.pipelineComplete || gate.pipelineSnapshotHash !== identity.pipelineSnapshotHash) {
      throw new Error('improve round calculation gate incomplete');
    }

    const receipt: ImproveRoundCalculation = {
      ref: copyRoundRef(ref),
      baseRevision: binding.baseRevision,
      requestHash: binding.requestHash,
      outputRevisionId: identity.outputRevisionId,
      resultId: identity.resultId,
      resultHash: identity.resultHash,
      inputSnapshotHash: identity.inputSnapshotHash,
      outputSnapshotHash: identity.outputSnapshotHash,
      pipelineSnapshotHash: gate.pipelineSnapshotHash,
      taskId: identity.taskId,
    };
    return persist(info, receipt, value => assertCalculation(value, ref));
  });
}
