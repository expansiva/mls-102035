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
  sealL4ImprovePromptRevision,
  withModuleWriter,
  type L4CandidateManifest,
} from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { buildCandidateSnapshot, candidateRead } from '/_102035_/l2/solution/candidate/candidateGateway.js';
import { outputRevisionIdForRun, readCandidateWorkerGate } from '/_102035_/l2/solution/candidate/candidateWorkerGate.js';
import { buildImproveRequest } from '/_102035_/l2/solution/improve/request.js';
import { improveAutomaticEligibleIds } from '/_102035_/l2/solution/improve/model.js';
import type { Ns5ImproveCreationRef } from '/_102035_/l2/solution/improve/initialCheckpoint.js';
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
export interface ImproveRequestMessageIntent {
  threadId: string;
  actorId: string;
  createAt: string;
}

export interface ImproveRequestAttempt {
  attemptId: string;
  occurredAt: string;
  messageIntent?: ImproveRequestMessageIntent;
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

export type ImproveRoundLookup =
  | { status: 'missing'; candidates: [] }
  | { status: 'found'; binding: ImproveRoundBinding }
  | { status: 'ambiguous'; candidates: ImproveRoundBinding[] };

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

function readRequestMessageIntent(value: unknown): ImproveRequestMessageIntent | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value) || !nonBlank(value.threadId) || value.threadId.includes('/') || value.threadId !== value.threadId.trim()
    || !nonBlank(value.actorId) || value.actorId !== value.actorId.trim()
    || typeof value.createAt !== 'string' || !/^\d{14}\.\d+$/u.test(value.createAt)) {
    throw new Error('invalid improve request message intent');
  }
  return { threadId: value.threadId, actorId: value.actorId, createAt: value.createAt };
}

function assertRequestTaskMessage(attempt: ImproveRequestAttempt, task: ImproveRequestTask): void {
  const intent = attempt.messageIntent;
  if (!intent) return;
  const [threadId, orderAt, ...extra] = task.messageId.split('/');
  if (threadId !== intent.threadId || task.threadId !== threadId || !nonBlank(orderAt) || extra.length) {
    throw new Error('improve request task message differs from its intent');
  }
}

function assertStoredAttempt(value: unknown, ref: ImproveRequestRef, requestHash: string): StoredAttempt {
  if (!isRecord(value) || !isRecord(value.ref)) throw new Error('invalid improve request attempt');
  assertSameRequestScope(value.ref, ref, 'attempt');
  if (typeof value.requestHash !== 'string' || value.requestHash !== requestHash || !REQUEST_HASH.test(value.requestHash)) {
    throw new Error('invalid improve request attempt');
  }
  if (!nonBlank(value.attemptId) || !nonBlank(value.occurredAt)) throw new Error('invalid improve request attempt');
  const messageIntent = readRequestMessageIntent(value.messageIntent);
  return {
    ref: copyRequestRef(ref),
    requestHash,
    attemptId: value.attemptId,
    occurredAt: value.occurredAt,
    ...(messageIntent ? { messageIntent } : {}),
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
  const { attemptId, occurredAt, messageIntent } = stored;
  return { attemptId, occurredAt, ...(messageIntent ? { messageIntent } : {}) };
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
  assertRequestTaskMessage(attempt, task);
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

/** Recover durable round bindings from the original request, independently of the active revision. */
export async function findImproveRoundsByRequest(ref: ImproveRequestRef): Promise<ImproveRoundLookup> {
  assertRequestRef(ref);
  const { project, moduleName, changeId, requestRevisionId } = ref;
  if (typeof mls === 'undefined' || !mls.stor?.files) throw new Error('improve round storage unavailable');
  const prefix = `${moduleName}/pipeline/improve/rounds/${changeId}/`;
  const folders = new Set<string>();
  for (const file of Object.values(mls.stor.files)) {
    if (!file || file.project !== project || file.level !== 4 || file.status === 'deleted'
        || file.shortName !== 'binding' || file.extension !== '.json' || typeof file.folder !== 'string'
        || !file.folder.startsWith(prefix)) continue;
    folders.add(file.folder.slice(prefix.length));
  }
  const candidates: ImproveRoundBinding[] = [];
  for (const folder of [...folders].sort()) {
    const parts = folder.split('/');
    if (parts.length !== 2 || !parts.every(part => SEGMENT.test(part))) throw new Error('improve round binding folder is corrupt');
    const [inputRevisionId, runId] = parts;
    const binding = await readImproveRoundBinding({ project, moduleName, changeId, inputRevisionId, runId });
    if (!binding) throw new Error('improve round binding is corrupt');
    if (binding.requestRevisionId === requestRevisionId) candidates.push(binding);
  }
  if (!candidates.length) return { status: 'missing', candidates: [] };
  const initial = await readImproveRequestBinding(ref);
  if (!initial || candidates.some(binding => !sameRequestInput(initial, binding)
      || binding.requestHash !== initial.requestHash
      || JSON.stringify(binding.selection) !== JSON.stringify(initial.selection))) {
    throw new Error('improve round binding does not match the original request');
  }
  return candidates.length === 1 ? { status: 'found', binding: candidates[0] } : { status: 'ambiguous', candidates };
}

/**
 * First durable mark for one local attempt. claimed is true only on the first write.
 * A later call with the same attemptId and occurredAt returns the current progress and claimed false,
 * including when a task is already known. attempted means the send outcome is still unknown.
 */
export async function claimImproveRequestAttempt(
  ref: ImproveRequestRef,
  input: ImproveRequestAttempt,
): Promise<{ claimed: boolean; progress: ImproveRequestProgress }> {
  assertAttemptInput(input);
  const messageIntent = readRequestMessageIntent(input.messageIntent);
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
        ...(messageIntent ? { messageIntent } : {}),
      };
      const written = await persist(attemptInfo, stored, value => assertStoredAttempt(value, ref, progress.binding.requestHash));
      return {
        claimed: true,
        progress: { status: 'attempted', binding: progress.binding, attempt: attemptOf(written) },
      };
    }
    if (progress.attempt.attemptId !== input.attemptId || progress.attempt.occurredAt !== input.occurredAt
      || JSON.stringify(progress.attempt.messageIntent) !== JSON.stringify(messageIntent)) {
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
    assertRequestTaskMessage(progress.attempt, next);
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

const STOP_RESULTS = ['failed', 'skipped'] as const;
export type ImproveRoundStopResult = (typeof STOP_RESULTS)[number];

export interface ImproveRoundVerdictInput {
  outputRevisionId: string;
  resultId: string;
  decisionId: string;
  occurredAt: string;
  actorId: string;
  origin: ImproveDecisionOrigin;
  approvedIds: readonly string[];
  rejectedIds: readonly string[];
}

export interface ImproveRoundVerdict {
  ref: ImproveRoundRef;
  baseRevision: string;
  requestHash: string;
  outputRevisionId: string;
  resultId: string;
  decisionId: string;
  occurredAt: string;
  actorId: string;
  origin: ImproveDecisionOrigin;
  approvedIds: string[];
  rejectedIds: string[];
}

export interface ImproveRoundStopInput {
  attempt: number;
  receiptId: string;
  occurredAt: string;
  origin: ImproveDecisionOrigin;
  result: ImproveRoundStopResult;
}

export interface ImproveRoundStop {
  ref: ImproveRoundRef;
  baseRevision: string;
  requestHash: string;
  attempt: number;
  receiptId: string;
  occurredAt: string;
  origin: ImproveDecisionOrigin;
  result: ImproveRoundStopResult;
}

/** Binding is required. Calculation, verdict and stops are absent until their own files exist. */
export interface ImproveRound {
  binding: ImproveRoundBinding;
  calculation: ImproveRoundCalculation | null;
  verdict: ImproveRoundVerdict | null;
  stops: ImproveRoundStop[];
}

const STOP_SHORT = /^stop-([1-9][0-9]{0,8})$/u;
const ROUND_MARKS = new Set(['binding', 'calculation', 'verdict']);

function verdictInfo(ref: ImproveRoundRef): Ns5FileInfo {
  return { ...roundBindingInfo(ref), shortName: 'verdict' };
}

function stopInfo(ref: ImproveRoundRef, attempt: number): Ns5FileInfo {
  return { ...roundBindingInfo(ref), shortName: `stop-${attempt}` };
}

function isStopResult(value: unknown): value is ImproveRoundStopResult {
  return typeof value === 'string' && (STOP_RESULTS as readonly string[]).includes(value);
}

function canonicalIdList(ids: readonly string[], label: string): string[] {
  if (!Array.isArray(ids) || !ids.every(nonBlank)) {
    throw new Error(label);
  }
  if (new Set(ids).size !== ids.length) throw new Error(label);
  return normalizeIds(ids);
}

function storedIdList(value: unknown, label: string): string[] {
  const ids = canonicalIdList(Array.isArray(value) ? value as string[] : [], label);
  if (!Array.isArray(value) || ids.some((id, index) => value[index] !== id)) throw new Error(label);
  return ids;
}

function assertVerdict(value: unknown, ref: ImproveRoundRef): ImproveRoundVerdict {
  if (!isRecord(value) || !isRecord(value.ref)) throw new Error('improve round state=corrupt: verdict');
  const stored = value.ref;
  if (
    stored.project !== ref.project
    || stored.moduleName !== ref.moduleName
    || stored.changeId !== ref.changeId
    || stored.inputRevisionId !== ref.inputRevisionId
    || stored.runId !== ref.runId
  ) {
    throw new Error('improve round state=corrupt: verdict scope');
  }
  const {
    baseRevision, requestHash, outputRevisionId, resultId, decisionId, occurredAt, actorId, origin,
    approvedIds, rejectedIds,
  } = value;
  if (
    typeof baseRevision !== 'string' || !SEGMENT.test(baseRevision)
    || typeof requestHash !== 'string' || !REQUEST_HASH.test(requestHash)
    || typeof outputRevisionId !== 'string' || !OUTPUT_REVISION.test(outputRevisionId)
    || typeof resultId !== 'string' || !SEGMENT.test(resultId)
    || typeof decisionId !== 'string' || !SEGMENT.test(decisionId)
    || !nonBlank(occurredAt) || !nonBlank(actorId) || !isOrigin(origin)
    || ('releaseRef' in value) || ('implementationReceipt' in value)
  ) {
    throw new Error('improve round state=corrupt: verdict');
  }
  const approved = storedIdList(approvedIds, 'improve round state=corrupt: verdict');
  const rejected = storedIdList(rejectedIds, 'improve round state=corrupt: verdict');
  if (approved.length + rejected.length === 0 || approved.some(id => rejected.includes(id))) {
    throw new Error('improve round state=corrupt: verdict');
  }
  return {
    ref: copyRoundRef(ref),
    baseRevision,
    requestHash,
    outputRevisionId,
    resultId,
    decisionId,
    occurredAt,
    actorId,
    origin,
    approvedIds: approved,
    rejectedIds: rejected,
  };
}

function assertStop(value: unknown, ref: ImproveRoundRef, attempt: number): ImproveRoundStop {
  if (!isRecord(value) || !isRecord(value.ref)) throw new Error('improve round state=corrupt: stop');
  const stored = value.ref;
  if (
    stored.project !== ref.project
    || stored.moduleName !== ref.moduleName
    || stored.changeId !== ref.changeId
    || stored.inputRevisionId !== ref.inputRevisionId
    || stored.runId !== ref.runId
  ) {
    throw new Error('improve round state=corrupt: stop scope');
  }
  const { baseRevision, requestHash, receiptId, occurredAt, origin, result } = value;
  if (
    value.attempt !== attempt
    || typeof baseRevision !== 'string' || !SEGMENT.test(baseRevision)
    || typeof requestHash !== 'string' || !REQUEST_HASH.test(requestHash)
    || typeof receiptId !== 'string' || !SEGMENT.test(receiptId)
    || !nonBlank(occurredAt) || !isOrigin(origin) || !isStopResult(result)
    || ('approvedIds' in value) || ('rejectedIds' in value) || ('releaseRef' in value)
  ) {
    throw new Error('improve round state=corrupt: stop');
  }
  return {
    ref: copyRoundRef(ref),
    baseRevision,
    requestHash,
    attempt,
    receiptId,
    occurredAt,
    origin,
    result,
  };
}

function roundMarkNames(ref: ImproveRoundRef): string[] {
  assertRoundRef(ref);
  if (typeof mls === 'undefined' || !mls.stor?.files) throw new Error('improve round storage unavailable');
  const folder = `${ref.moduleName}/pipeline/improve/rounds/${ref.changeId}/${ref.inputRevisionId}/${ref.runId}`;
  const names: string[] = [];
  for (const file of Object.values(mls.stor.files)) {
    if (!file || file.project !== ref.project || file.level !== 4 || file.status === 'deleted') continue;
    if (file.extension !== '.json' || file.folder !== folder || typeof file.shortName !== 'string') continue;
    names.push(file.shortName);
  }
  return names;
}

function assertKnownMarks(names: readonly string[]): number[] {
  const attempts: number[] = [];
  for (const name of names) {
    if (ROUND_MARKS.has(name)) continue;
    const match = STOP_SHORT.exec(name);
    if (!match) throw new Error(`improve round state=orphan: ${name}`);
    attempts.push(Number(match[1]));
  }
  return attempts.sort((left, right) => left - right);
}

async function loadCalculation(ref: ImproveRoundRef): Promise<ImproveRoundCalculation | null> {
  const info = calculationInfo(ref);
  if (!fileExists(info)) return null;
  const parsed = await readJson<unknown>(info);
  if (parsed == null) throw new Error('improve round state=corrupt: calculation');
  try {
    return assertCalculation(parsed, ref);
  } catch (cause) {
    throw new Error('improve round state=corrupt: calculation', { cause });
  }
}

async function loadVerdict(ref: ImproveRoundRef): Promise<ImproveRoundVerdict | null> {
  const info = verdictInfo(ref);
  if (!fileExists(info)) return null;
  const parsed = await readJson<unknown>(info);
  if (parsed == null) throw new Error('improve round state=corrupt: verdict');
  return assertVerdict(parsed, ref);
}

async function loadStop(ref: ImproveRoundRef, attempt: number): Promise<ImproveRoundStop> {
  const parsed = await readJson<unknown>(stopInfo(ref, attempt));
  if (parsed == null) throw new Error('improve round state=corrupt: stop');
  return assertStop(parsed, ref, attempt);
}

/**
 * Composite read of one round folder. Null only when that folder has no marks.
 * A stray verdict, stop or unknown file without binding is an orphan.
 * A present file with a bad shape is corrupt. The active change is not consulted.
 */
export async function readImproveRound(ref: ImproveRoundRef): Promise<ImproveRound | null> {
  const names = roundMarkNames(ref);
  if (names.length === 0) return null;
  const attempts = assertKnownMarks(names);
  if (!names.includes('binding')) throw new Error('improve round state=orphan: missing binding');
  let binding: ImproveRoundBinding;
  try {
    const parsed = await readJson<unknown>(roundBindingInfo(ref));
    if (parsed == null) throw new Error('empty');
    binding = assertRoundBinding(parsed, ref);
  } catch (cause) {
    throw new Error('improve round state=corrupt: binding', { cause });
  }
  const calculation = names.includes('calculation') ? await loadCalculation(ref) : null;
  if (calculation && (
    calculation.baseRevision !== binding.baseRevision || calculation.requestHash !== binding.requestHash
  )) {
    throw new Error('improve round state=corrupt: calculation link');
  }
  if (names.includes('verdict') && !calculation) throw new Error('improve round state=orphan: verdict without calculation');
  const verdict = names.includes('verdict') ? await loadVerdict(ref) : null;
  if (verdict && calculation && (
    verdict.baseRevision !== binding.baseRevision
    || verdict.requestHash !== binding.requestHash
    || verdict.baseRevision !== calculation.baseRevision
    || verdict.requestHash !== calculation.requestHash
    || verdict.outputRevisionId !== calculation.outputRevisionId
    || verdict.resultId !== calculation.resultId
    || [...verdict.approvedIds, ...verdict.rejectedIds].some(id => !binding.selectedIds.includes(id))
  )) {
    throw new Error('improve round state=corrupt: verdict link');
  }
  const stops: ImproveRoundStop[] = [];
  for (const attempt of attempts) {
    const stop = await loadStop(ref, attempt);
    if (stop.baseRevision !== binding.baseRevision || stop.requestHash !== binding.requestHash) {
      throw new Error('improve round state=corrupt: stop link');
    }
    stops.push(stop);
  }
  return { binding, calculation, verdict, stops };
}

function partitionIds(
  approvedIds: readonly string[],
  rejectedIds: readonly string[],
  allowed: readonly string[],
): { approvedIds: string[]; rejectedIds: string[] } {
  const approved = canonicalIdList(approvedIds, 'invalid improve round verdict ids');
  const rejected = canonicalIdList(rejectedIds, 'invalid improve round verdict ids');
  if (approved.length + rejected.length === 0) throw new Error('invalid improve round verdict ids');
  const overlap = approved.some(id => rejected.includes(id));
  const outside = [...approved, ...rejected].some(id => !allowed.includes(id));
  if (overlap || outside) throw new Error('invalid improve round verdict ids');
  return { approvedIds: approved, rejectedIds: rejected };
}

function sameVerdict(existing: ImproveRoundVerdict, next: ImproveRoundVerdict): boolean {
  return existing.baseRevision === next.baseRevision
    && existing.requestHash === next.requestHash
    && existing.outputRevisionId === next.outputRevisionId
    && existing.resultId === next.resultId
    && existing.decisionId === next.decisionId
    && existing.occurredAt === next.occurredAt
    && existing.actorId === next.actorId
    && existing.origin === next.origin
    && sameIds(existing.approvedIds, next.approvedIds)
    && sameIds(existing.rejectedIds, next.rejectedIds);
}

/**
 * One human or automatic verdict for the calculation receipt.
 * Omitted binding ids stay without a verdict. Nothing is promoted to implemented.
 * A different verification of the same receipt conflicts and leaves the original bytes.
 */
export async function recordImproveRoundVerdict(
  ref: ImproveRoundRef,
  input: ImproveRoundVerdictInput,
): Promise<ImproveRoundVerdict> {
  if (
    !input || typeof input.outputRevisionId !== 'string' || !OUTPUT_REVISION.test(input.outputRevisionId)
    || typeof input.resultId !== 'string' || !SEGMENT.test(input.resultId)
    || typeof input.decisionId !== 'string' || !SEGMENT.test(input.decisionId)
    || !nonBlank(input.occurredAt) || !nonBlank(input.actorId) || !isOrigin(input.origin)
  ) {
    throw new Error('invalid improve round verdict');
  }
  return withModuleWriter(ref.project, ref.moduleName, async () => {
    const round = await readImproveRound(ref);
    return recordVerdictInsideWriter(ref, round, input);
  });
}

async function recordVerdictInsideWriter(
  ref: ImproveRoundRef, round: ImproveRound | null, input: ImproveRoundVerdictInput,
): Promise<ImproveRoundVerdict> {
  const info = verdictInfo(ref);
  if (!round) throw new Error('improve round binding missing');
  const calculation = round.calculation;
  if (!calculation) throw new Error('improve round verdict missing calculation');
  if (input.outputRevisionId !== calculation.outputRevisionId || input.resultId !== calculation.resultId) {
    throw new Error('improve round verdict scope mismatch');
  }
  const ids = partitionIds(input.approvedIds, input.rejectedIds, round.binding.selectedIds);
  const next: ImproveRoundVerdict = {
    ref: copyRoundRef(ref),
    baseRevision: round.binding.baseRevision,
    requestHash: round.binding.requestHash,
    outputRevisionId: calculation.outputRevisionId,
    resultId: calculation.resultId,
    decisionId: input.decisionId,
    occurredAt: input.occurredAt,
    actorId: input.actorId,
    origin: input.origin,
    approvedIds: ids.approvedIds,
    rejectedIds: ids.rejectedIds,
  };
  if (fileExists(info)) {
    const existing = round.verdict ?? assertVerdict(await readJson<unknown>(info), ref);
    if (!sameVerdict(existing, next)) throw new Error('improve round verdict conflict');
    return existing;
  }
  return persist(info, next, value => assertVerdict(value, ref));
}

/** Apply the authorized initial policy to the exact analyzed and adopted automatic round. */
export async function recordNs5ImproveAutomaticVerdict(
  creation: Ns5ImproveCreationRef, ref: ImproveRoundRef,
): Promise<ImproveRoundVerdict> {
  if (creation.project !== ref.project || creation.moduleName !== ref.moduleName) throw new Error('automatic verdict creation scope mismatch');
  const { project, moduleName, changeId, inputRevisionId } = ref;
  return withModuleWriter(project, moduleName, async () => {
    const { checkpointInfo, readNs5ImproveProgress } = await import('/_102035_/l2/solution/improve/initialCheckpoint.js');
    const { readNs5ImproveAnalysisCompletion } = await import('/_102035_/l2/solution/improve/analysisProgress.js');
    const progress = await readNs5ImproveProgress(creation);
    const claim = progress?.claim;
    const requestRef = progress?.requestRef;
    const actorId = claim?.ns5ActorId;
    if (claim?.status !== 'reserved' || !actorId || !requestRef || requestRef.changeId !== changeId
      || !await readNs5ImproveAnalysisCompletion(creation)) throw new Error('automatic verdict requires the analyzed NS5 creation and actor');
    const round = await readImproveRound(ref);
    const calculation = round?.calculation;
    const baseId = progress.checkpoint.evidence.baseId;
    if (!round || !calculation || round.stops.length || round.binding.origin !== 'automatic'
      || round.binding.baseRevision !== baseId || round.binding.requestRevisionId !== requestRef.requestRevisionId
      || !sameIds(round.binding.selectedIds, claim.selectedIds)) throw new Error('automatic verdict calculation or lot conflicts');
    const lookup = await findImproveRoundsByRequest(requestRef);
    if (lookup.status !== 'found' || lookup.binding.ref.runId !== ref.runId || lookup.binding.ref.inputRevisionId !== inputRevisionId) {
      throw new Error('automatic verdict review identity conflicts');
    }
    const { outputRevisionId, resultId } = calculation;
    const decisionId = 'automatic-' + (await checkpointInfo(creation)).shortName;
    const input: ImproveRoundVerdictInput = { outputRevisionId, resultId, decisionId, actorId, origin: 'automatic',
      occurredAt: round.verdict?.occurredAt ?? new Date().toISOString(), approvedIds: claim.selectedIds, rejectedIds: [] };
    const r0 = await readSealedL4Candidate(project, moduleName, changeId, requestRef.requestRevisionId);
    const r1 = await findImprovePostPromptRevision(requestRef);
    if (r0?.manifest.initialImproveRequest?.ns5TaskPk !== creation.ns5TaskPk || r0.manifest.baseId !== baseId
      || r0.manifest.requestHash !== calculation.requestHash || r1.status !== 'found'
      || r1.manifest.revisionId !== inputRevisionId || r1.manifest.requestHash !== calculation.requestHash) {
      throw new Error('automatic verdict request seals conflict');
    }
    const sealed = await readSealedL4Candidate(project, moduleName, changeId, inputRevisionId);
    if (!sealed) throw new Error('automatic verdict input seal missing');
    const { request, sources, manifest } = sealed;
    const snapshot = await buildCandidateSnapshot({ baseId, requestRevision: manifest.requestRevision, request, sources });
    if ('sha256:' + snapshot.hash !== calculation.inputSnapshotHash) throw new Error('automatic verdict input snapshot conflicts');

    if (round.verdict) return recordVerdictInsideWriter(ref, round, input);

    const active = await readActiveL4Change(project, moduleName);
    if (active?.changeId !== changeId || active.baseId !== baseId || active.activeRevisionId !== outputRevisionId
      || active.resultRevisionId !== outputRevisionId || await readCurrentL4ReleaseId(project, moduleName) !== baseId) {
      throw new Error('automatic verdict requires the adopted calculated revision and current base');
    }
    const gate = await readCandidateWorkerGate({ binding: { project, moduleName, changeId, baseId },
      candidateResult: { manifest: { runId: outputRevisionId.replace(/^review-/u, 'result-'),
        outputSnapshotHash: calculation.outputSnapshotHash, traceHash: calculation.pipelineSnapshotHash.slice('sha256:'.length) } } });
    if (!gate.pipelineComplete || gate.pipelineSnapshotHash !== calculation.pipelineSnapshotHash) throw new Error('automatic verdict gate incomplete');

    const artifact = await readImproveStore(project, moduleName);
    const eligible = new Set(improveAutomaticEligibleIds(artifact));
    if (claim.selectedIds.some(id => !eligible.has(id) || artifact.suggestions.find(item => item.id === id)?.baseRevision !== baseId)) {
      throw new Error('automatic verdict selected Must eligibility changed');
    }
    const built = buildImproveRequest({ moduleName, artifact, expectedBaseRevision: baseId, currentBaseRevision: baseId, selectedIds: claim.selectedIds });
    if (!built.ok || built.request !== request) throw new Error('automatic verdict selected lot changed');
    return recordVerdictInsideWriter(ref, round, input);
  });
}

function assertStopInput(input: ImproveRoundStopInput | undefined): void {
  if (
    !input || !Number.isInteger(input.attempt) || input.attempt < 1 || input.attempt > 999999999
    || typeof input.receiptId !== 'string' || !SEGMENT.test(input.receiptId)
    || !nonBlank(input.occurredAt) || !isOrigin(input.origin) || !isStopResult(input.result)
  ) {
    throw new Error('invalid improve round stop');
  }
}

function sameStop(existing: ImproveRoundStop, next: ImproveRoundStop): boolean {
  return existing.baseRevision === next.baseRevision
    && existing.requestHash === next.requestHash
    && existing.attempt === next.attempt
    && existing.receiptId === next.receiptId
    && existing.occurredAt === next.occurredAt
    && existing.origin === next.origin
    && existing.result === next.result;
}

/**
 * Technical stop for one observed attempt. Binding is enough: calculation and release are not created.
 * The same attempt replays only when the provided receipt matches. A different receipt conflicts.
 */
export async function recordImproveRoundStop(
  ref: ImproveRoundRef,
  input: ImproveRoundStopInput,
): Promise<ImproveRoundStop> {
  assertStopInput(input);
  const info = stopInfo(ref, input.attempt);
  return withModuleWriter(ref.project, ref.moduleName, async () => {
    const binding = await readImproveRoundBinding(ref);
    if (!binding) throw new Error('improve round binding missing');
    const next: ImproveRoundStop = {
      ref: copyRoundRef(ref),
      baseRevision: binding.baseRevision,
      requestHash: binding.requestHash,
      attempt: input.attempt,
      receiptId: input.receiptId,
      occurredAt: input.occurredAt,
      origin: input.origin,
      result: input.result,
    };
    if (fileExists(info)) {
      const parsed = await readJson<unknown>(info);
      if (parsed == null) throw new Error('improve round state=corrupt: stop');
      const existing = assertStop(parsed, ref, input.attempt);
      if (!sameStop(existing, next)) throw new Error('improve round stop conflict');
      return existing;
    }
    return persist(info, next, value => assertStop(value, ref, input.attempt));
  });
}

export interface ImprovePromptOutcome {
  task: { PK?: string; messageid_created?: string; status?: string };
  results: readonly string[];
}

export interface ImprovePostPromptSealInput {
  expectedChangeId: string;
  expectedRevisionId: string;
  attemptId: string;
  expectedSelectedIds: readonly string[];
  outcome: ImprovePromptOutcome;
}

export type ImprovePostPromptLookup =
  | { status: 'missing' }
  | { status: 'ambiguous'; revisionIds: string[] }
  | { status: 'found'; manifest: L4CandidateManifest; activation: 'active' | 'pending' | 'historical' };

type ObservedImprovePrompt = Extract<ImproveRequestProgress, { status: 'task' }>;

async function findImprovePromptSeals(ref: ImproveRequestRef, progress: ImproveRequestProgress | null): Promise<L4CandidateManifest[]> {
  const { project, moduleName, changeId, requestRevisionId } = ref;
  if (typeof mls === 'undefined' || !mls.stor?.files) throw new Error('improve prompt storage unavailable');
  const prefix = `${moduleName}/pipeline/changes/${changeId}/revisions/`;
  const manifests: L4CandidateManifest[] = [];
  const origin = progress?.status === 'task'
    ? await readSealedL4Candidate(project, moduleName, changeId, requestRevisionId) : null;
  for (const file of Object.values(mls.stor.files)) {
    if (!file || file.project !== project || file.level !== 4 || file.status === 'deleted'
        || file.shortName !== 'manifest' || file.extension !== '.json' || typeof file.folder !== 'string'
        || !file.folder.startsWith(prefix)) continue;
    const revisionId = file.folder.slice(prefix.length);
    const raw = await readJson<unknown>({ project, level: 4, folder: file.folder, shortName: 'manifest', extension: '.json' });
    if (!SEGMENT.test(revisionId) || !isRecord(raw)) throw new Error('improve prompt manifest is corrupt');
    if (!('improvePrompt' in raw)) continue;
    const source = raw.improvePrompt;
    if (!isRecord(source) || !nonBlank(source.requestRevisionId) || !nonBlank(source.attemptId) || !nonBlank(source.taskId)) {
      throw new Error('improve prompt manifest provenance is corrupt');
    }
    if (source.requestRevisionId !== requestRevisionId) continue;
    const sealed = await readSealedL4Candidate(project, moduleName, changeId, revisionId);
    if (!sealed || !origin || progress?.status !== 'task' || source.attemptId !== progress.attempt.attemptId
        || source.taskId !== progress.task.taskId || sealed.manifest.baseId !== progress.binding.baseRevision
        || origin.manifest.baseId !== progress.binding.baseRevision
        || sealed.manifest.requestRevision !== origin.manifest.requestRevision
        || sealed.manifest.requestHash !== progress.binding.requestHash || sealed.request !== progress.binding.request
        || origin.manifest.requestHash !== progress.binding.requestHash || origin.request !== progress.binding.request) {
      throw new Error('improve prompt manifest does not match its request');
    }
    manifests.push(sealed.manifest);
  }
  return manifests.sort((a, b) => a.revisionId.localeCompare(b.revisionId));
}

export async function findImprovePostPromptRevision(ref: ImproveRequestRef): Promise<ImprovePostPromptLookup> {
  assertRequestRef(ref);
  const manifests = await findImprovePromptSeals(ref, await readImproveRequestProgress(ref));
  if (!manifests.length) return { status: 'missing' };
  if (manifests.length > 1) return { status: 'ambiguous', revisionIds: manifests.map(item => item.revisionId) };
  const [manifest] = manifests;
  const active = await readActiveL4Change(ref.project, ref.moduleName);
  let activation: 'active' | 'pending' | 'historical' = 'historical';
  if (active?.changeId === ref.changeId && active.baseId === manifest.baseId
      && active.requestRevision === manifest.requestRevision) {
    if (active.activeRevisionId === manifest.revisionId) activation = 'active';
    if (active.activeRevisionId === ref.requestRevisionId) activation = 'pending';
  }
  return { status: 'found', manifest, activation };
}

function validateImprovePromptOutcome(outcome: ImprovePromptOutcome, progress: ObservedImprovePrompt): string[] {
  const task = outcome?.task;
  const messageId = task?.messageid_created?.trim();
  if (task?.status !== 'done' || task.PK?.trim() !== progress.task.taskId || messageId !== progress.task.messageId
      || messageId?.split('/')[0] !== progress.task.threadId || !Array.isArray(outcome.results)
      || !outcome.results.every(result => typeof result === 'string')) throw new Error('improve prompt task outcome is invalid');
  const results: Record<string, unknown>[] = [];
  for (const result of new Set(outcome.results)) {
    let value: unknown;
    try { value = JSON.parse(result); } catch { continue; }
    if (isRecord(value) && 'written' in value && ('report' in value || 'files' in value)) results.push(value);
  }
  const [result] = results;
  if (results.length !== 1 || !result || result.written !== true || !isRecord(result.report)
      || result.report.written !== true || result.report.request !== progress.binding.request
      || 'revisionId' in result || !Array.isArray(result.files) || !result.files.every(nonBlank)) {
    throw new Error('improve prompt write50 outcome is unverified');
  }
  return result.files;
}

async function validateImprovePromptOperation(ref: ImproveRequestRef, progress: ObservedImprovePrompt, files: readonly string[]): Promise<void> {
  const folder = `${ref.moduleName}/tobe/operations`;
  const prefix = `l4/${folder}/`;
  const operations = files.filter(path => path.startsWith(prefix));
  const shortName = operations[0]?.slice(prefix.length, -'.json'.length);
  if (operations.length !== 1 || !operations[0].endsWith('.json') || !shortName || !SEGMENT.test(shortName)) {
    throw new Error('improve prompt operation receipt is missing');
  }
  const raw = await readJson<unknown>({ project: ref.project, level: 4, folder, shortName, extension: '.json' });
  if (!isRecord(raw) || raw.source !== 'prompt' || raw.taskId !== progress.task.taskId
      || raw.request !== progress.binding.request || !Array.isArray(raw.changes) || !raw.changes.length) {
    throw new Error('improve prompt operation receipt is invalid');
  }
}

function assertImprovePromptRefs(
  ref: ImproveRequestRef,
  progress: ImproveRequestProgress | null,
  attemptId: string,
  selectedIds: readonly string[],
): asserts progress is ObservedImprovePrompt {
  if (progress?.status !== 'task' || attemptId !== progress.attempt.attemptId
      || !sameIds(assertSelectedIds(selectedIds, 'improve prompt selection is invalid'), progress.binding.selectedIds)) {
    throw new Error('improve prompt request refs do not match');
  }
}

/** Receipts of this task only (`source: 'prompt'`, its task id and the request text). Other files in the folder stay out. */
async function moduleOperationFiles(project: number, moduleName: string, progress: ObservedImprovePrompt): Promise<string[]> {
  if (typeof mls === 'undefined' || !mls.stor?.files) throw new Error('improve prompt storage unavailable');
  const folder = `${moduleName}/tobe/operations`;
  const paths: string[] = [];
  for (const file of Object.values(mls.stor.files)) {
    if (!file || file.project !== project || file.level !== 4 || file.status === 'deleted'
        || file.extension !== '.json' || file.folder !== folder || typeof file.shortName !== 'string'
        || !SEGMENT.test(file.shortName)) continue;
    const raw = await readJson<unknown>({ project, level: 4, folder, shortName: file.shortName, extension: '.json' });
    if (!isRecord(raw) || raw.source !== 'prompt' || raw.taskId !== progress.task.taskId
        || raw.request !== progress.binding.request) continue;
    paths.push(`l4/${folder}/${file.shortName}.json`);
  }
  return paths.sort();
}

/** Shared by the screen seal and the command seal: request, attempt, selection, base and the operation receipt. */
async function completeImprovePromptSeal(
  ref: ImproveRequestRef,
  progress: ObservedImprovePrompt,
  files: readonly string[],
  attemptId: string,
): Promise<{ expectedChangeId: string; expectedRevisionId: string; source: { requestRevisionId: string; attemptId: string; taskId: string }; existingRevisionId?: string }> {
  const existing = await findImprovePromptSeals(ref, progress);
  if (existing.length > 1) throw new Error('improve prompt already has ambiguous seals');
  if (!existing.length) {
    if (await readCurrentL4ReleaseId(ref.project, ref.moduleName) !== progress.binding.baseRevision) {
      throw new Error('improve prompt base revision changed');
    }
    await validateImprovePromptOperation(ref, progress, files);
  }
  return {
    expectedChangeId: ref.changeId,
    expectedRevisionId: ref.requestRevisionId,
    source: { requestRevisionId: ref.requestRevisionId, attemptId, taskId: progress.task.taskId },
    ...(existing.length ? { existingRevisionId: existing[0].revisionId } : {}),
  };
}

export async function sealImprovePostPromptRevision(ref: ImproveRequestRef, input: ImprovePostPromptSealInput): Promise<L4CandidateManifest> {
  assertRequestRef(ref);
  return sealL4ImprovePromptRevision(ref.project, ref.moduleName, async () => {
    if (input?.expectedChangeId !== ref.changeId || input?.expectedRevisionId !== ref.requestRevisionId) {
      throw new Error('improve prompt request refs do not match');
    }
    const progress = await readImproveRequestProgress(ref);
    assertImprovePromptRefs(ref, progress, input.attemptId, input.expectedSelectedIds);
    const files = validateImprovePromptOutcome(input.outcome, progress);
    return completeImprovePromptSeal(ref, progress, files, input.attemptId);
  });
}

/** Seal from the module after a command write. The task body is not read; the operation receipt is. */
export async function sealImprovePromptFromModule(ref: ImproveRequestRef, attemptId: string): Promise<L4CandidateManifest> {
  assertRequestRef(ref);
  return sealL4ImprovePromptRevision(ref.project, ref.moduleName, async () => {
    const progress = await readImproveRequestProgress(ref);
    if (progress?.status !== 'task') throw new Error('improve prompt request refs do not match');
    assertImprovePromptRefs(ref, progress, attemptId, progress.binding.selectedIds);
    return completeImprovePromptSeal(ref, progress, await moduleOperationFiles(ref.project, ref.moduleName, progress), attemptId);
  });
}
