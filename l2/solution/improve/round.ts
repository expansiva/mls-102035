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
  selection: ImproveHistoryEntry[];
}

const SEGMENT = /^[A-Za-z0-9_-]+$/u;
const LOWER_CAMEL = /^[a-z][A-Za-z0-9]{0,59}$/u;
const REQUEST_HASH = /^sha256:[a-f0-9]{64}$/u;

export interface BindImproveRoundInput {
  baseRevision: string;
  selectedIds: readonly string[];
  origin: ImproveDecisionOrigin;
}

function assertRef(ref: ImproveRoundRef): void {
  if (!ref || !Number.isInteger(ref.project) || ref.project <= 0) {
    throw new Error('invalid improve round project');
  }
  if (typeof ref.moduleName !== 'string' || !LOWER_CAMEL.test(ref.moduleName)) {
    throw new Error('invalid improve round module');
  }
  for (const segment of [ref.changeId, ref.inputRevisionId, ref.runId]) {
    if (typeof segment !== 'string' || !SEGMENT.test(segment)) {
      throw new Error('invalid improve round segment');
    }
  }
}

function bindingInfo(ref: ImproveRoundRef): Ns5FileInfo {
  assertRef(ref);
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

function validSelectionEntry(value: unknown, suggestionId: string): value is ImproveHistoryEntry {
  return isRecord(value) && value.action === 'selected' && value.suggestionId === suggestionId
    && isOrigin(value.origin) && nonBlank(value.id) && nonBlank(value.actorId)
    && nonBlank(value.revisionRef) && nonBlank(value.occurredAt)
    && [value.baseRevision, value.candidateRef, value.releaseRef, value.implementationReceipt]
      .every(ref => ref === undefined || nonBlank(ref));
}

function assertBinding(value: unknown, ref: ImproveRoundRef): ImproveRoundBinding {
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
  const { selectedIds, selection, origin, requestHash, baseRevision } = value;
  if (!Array.isArray(selectedIds) || !selectedIds.length || !selectedIds.every(nonBlank)
    || new Set(selectedIds).size !== selectedIds.length || !isOrigin(origin)
    || typeof requestHash !== 'string' || !REQUEST_HASH.test(requestHash)) {
    throw new Error('invalid improve round binding');
  }
  if (!Array.isArray(selection) || selection.length !== selectedIds.length
    || !selection.every((entry, index) => validSelectionEntry(entry, selectedIds[index]))
    || new Set(selection.map(entry => entry.id)).size !== selection.length) {
    throw new Error('invalid improve round selection');
  }
  return { ref: { ...ref }, baseRevision, selectedIds, origin, requestHash, selection: selection.map(copyEntry) };
}

/** Null only when binding.json is absent. A present file with a bad object or scope throws. */
export async function readImproveRoundBinding(ref: ImproveRoundRef): Promise<ImproveRoundBinding | null> {
  const info = bindingInfo(ref);
  if (!fileExists(info)) return null;
  const parsed = await readJson<unknown>(info);
  return assertBinding(parsed, ref);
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

function lastSelected(history: readonly ImproveHistoryEntry[], suggestionId: string): ImproveHistoryEntry {
  let found: ImproveHistoryEntry | undefined;
  for (const entry of history) {
    if (entry.suggestionId === suggestionId && entry.action === 'selected') found = entry;
  }
  if (!found) throw new Error('missing selected improve history entry');
  return copyEntry(found);
}

export async function bindImproveRound(
  ref: ImproveRoundRef,
  input: BindImproveRoundInput,
): Promise<ImproveRoundBinding> {
  const info = bindingInfo(ref);
  if (!nonBlank(input?.baseRevision) || !SEGMENT.test(input.baseRevision)) {
    throw new Error('invalid improve round base');
  }
  if (!Array.isArray(input.selectedIds) || !input.selectedIds.length || !input.selectedIds.every(nonBlank)
    || new Set(input.selectedIds).size !== input.selectedIds.length) {
    throw new Error('invalid improve round selection ids');
  }
  if (!isOrigin(input.origin)) throw new Error('invalid improve round origin');

  return withModuleWriter(ref.project, ref.moduleName, async () => {
    if (fileExists(info)) {
      const existing = assertBinding(await readJson<unknown>(info), ref);
      if (
        existing.baseRevision !== input.baseRevision
        || existing.origin !== input.origin
        || !sameIds(existing.selectedIds, input.selectedIds)
      ) {
        throw new Error('improve round binding conflict');
      }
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
    if (!requestHash || !REQUEST_HASH.test(requestHash)) throw new Error('improve round seal missing request hash');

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
      throw new Error('improve round request mismatch');
    }

    const selection = result.selectedIds.map(id => lastSelected(artifact.history, id));
    const binding: ImproveRoundBinding = {
      ref: {
        project: ref.project,
        moduleName: ref.moduleName,
        changeId: ref.changeId,
        inputRevisionId: ref.inputRevisionId,
        runId: ref.runId,
      },
      baseRevision: input.baseRevision,
      selectedIds: [...result.selectedIds],
      origin: input.origin,
      requestHash,
      selection,
    };
    assertBinding(binding, ref);
    await writeJson(info, binding);
    const readback = assertBinding(await readJson<unknown>(info), ref);
    if (JSON.stringify(readback) !== JSON.stringify(binding)) {
      throw new Error('improve round readback mismatch');
    }
    return readback;
  });
}
