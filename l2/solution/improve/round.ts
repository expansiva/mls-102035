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

const SEGMENT = /^[A-Za-z0-9_-]+$/u;
const LOWER_CAMEL = /^[a-z][A-Za-z0-9]{0,59}$/u;
const REQUEST_HASH = /^sha256:[a-f0-9]{64}$/u;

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
    const binding: ImproveRequestBinding = {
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
