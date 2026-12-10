/// <mls fileReference="_102035_/l2/solution/improve/analysisProgress.ts" enhancement="_blank" />

import { fileExists, readJson, writeJson, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import { withModuleWriter } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { buildReservedImproveAnalysisCommand, isImproveAnalysisReservationId } from '/_102035_/l2/solution/improve/analysisCommand.js';
import { isImproveAnalysisInputs, readImproveAnalysisInputs, sameImproveAnalysisInputs, type ImproveAnalysisInputs } from '/_102035_/l2/solution/improve/analysisInputs.js';
import { checkpointInfo, readNs5ImproveCheckpoint, type Ns5ImproveCreationRef } from '/_102035_/l2/solution/improve/initialCheckpoint.js';

export interface ImproveAnalysisReservation {
  analysisReservationId: string;
  threadId: string;
  userId: string;
  createAt: string;
  savedAt: string;
  command: string;
}

export interface ImproveAnalysisClaim {
  schemaVersion: 1;
  creation: Ns5ImproveCreationRef;
  inputs: ImproveAnalysisInputs;
  reservation: ImproveAnalysisReservation;
}

function canonicalStamp(value: unknown, slashFree: boolean): string | null {
  if (typeof value !== 'string' || value.length === 0 || value !== value.trim()) return null;
  if (slashFree && value.includes('/')) return null;
  return value;
}

function reservationRecord(
  ref: Ns5ImproveCreationRef,
  inputs: ImproveAnalysisInputs,
  reservation: ImproveAnalysisReservation,
): ImproveAnalysisReservation {
  const analysisReservationId = reservation?.analysisReservationId;
  const threadId = canonicalStamp(reservation?.threadId, true);
  const userId = canonicalStamp(reservation?.userId, false);
  const createAt = canonicalStamp(reservation?.createAt, true);
  const savedAt = reservation?.savedAt;
  if (!isImproveAnalysisReservationId(analysisReservationId) || !threadId || !userId || !createAt
      || typeof savedAt !== 'string' || !Number.isFinite(Date.parse(savedAt)) || typeof reservation.command !== 'string') {
    throw new Error('[improve] invalid NS5 analysis reservation');
  }
  const command = buildReservedImproveAnalysisCommand({
    moduleName: ref.moduleName,
    direction: inputs.direction,
    analysisReservationId,
  });
  if (reservation.command !== command) throw new Error('[improve] NS5 analysis command is incompatible');
  return { analysisReservationId, threadId, userId, createAt, savedAt, command };
}

function claimRecord(ref: Ns5ImproveCreationRef, inputs: ImproveAnalysisInputs, reservation: ImproveAnalysisReservation): ImproveAnalysisClaim {
  if (!isImproveAnalysisInputs(inputs)) throw new Error('[improve] invalid NS5 analysis reservation');
  const { project, moduleName, ns5TaskPk } = ref;
  const { baseRevision, direction, fingerprint } = inputs;
  return {
    schemaVersion: 1,
    creation: { project, moduleName, ns5TaskPk },
    inputs: { baseRevision, direction, fingerprint },
    reservation: reservationRecord(ref, inputs, reservation),
  };
}

async function analysisClaimInfo(ref: Ns5ImproveCreationRef): Promise<Ns5FileInfo> {
  const base = await checkpointInfo(ref);
  return { ...base, folder: `${base.folder}/${base.shortName}/analysis`, shortName: 'claim' };
}

export async function readNs5ImproveAnalysisClaim(ref: Ns5ImproveCreationRef): Promise<ImproveAnalysisClaim | null> {
  const info = await analysisClaimInfo(ref);
  if (!fileExists(info)) return null;
  const raw = await readJson<ImproveAnalysisClaim>(info);
  if (!raw || raw.schemaVersion !== 1 || !raw.creation || !raw.inputs || !raw.reservation) {
    throw new Error('[improve] NS5 analysis claim is corrupt');
  }
  let claim: ImproveAnalysisClaim;
  try {
    claim = claimRecord(raw.creation, raw.inputs, raw.reservation);
  } catch {
    throw new Error('[improve] NS5 analysis claim is corrupt');
  }
  const expected = await analysisClaimInfo(claim.creation);
  if (expected.project !== info.project || expected.folder !== info.folder || expected.shortName !== info.shortName
      || expected.extension !== info.extension) {
    throw new Error('[improve] NS5 analysis claim scope differs');
  }
  const ready = await readNs5ImproveCheckpoint(claim.creation);
  if (!ready || ready.evidence.baseId !== claim.inputs.baseRevision) {
    throw new Error('[improve] NS5 analysis claim base does not match the ready receipt');
  }
  return claim;
}

export async function reserveNs5ImproveAnalysis(
  ref: Ns5ImproveCreationRef,
  inputs: ImproveAnalysisInputs,
  reservation: ImproveAnalysisReservation,
): Promise<{ claimed: boolean; claim: ImproveAnalysisClaim }> {
  const info = await analysisClaimInfo(ref);
  const record = claimRecord(ref, inputs, reservation);
  const { project, moduleName } = ref;
  return withModuleWriter(project, moduleName, async () => {
    const existing = await readNs5ImproveAnalysisClaim(ref);
    if (existing) {
      if (!sameImproveAnalysisInputs(existing.inputs, record.inputs)) {
        throw new Error('[improve] NS5 analysis fingerprint conflicts');
      }
      return { claimed: false, claim: existing };
    }
    const ready = await readNs5ImproveCheckpoint(ref);
    if (!ready || ready.evidence.baseId !== record.inputs.baseRevision) {
      throw new Error('[improve] NS5 analysis reservation requires the ready base');
    }
    const current = await readImproveAnalysisInputs(project, moduleName, record.inputs.direction);
    if (!sameImproveAnalysisInputs(current, record.inputs)) {
      throw new Error('[improve] NS5 analysis inputs drifted');
    }
    await writeJson(info, record);
    const stored = await readNs5ImproveAnalysisClaim(ref);
    if (!stored || JSON.stringify(stored) !== JSON.stringify(record)) {
      throw new Error('[improve] NS5 analysis reservation write could not be verified');
    }
    return { claimed: true, claim: stored };
  });
}

export interface ImproveAnalysisTaskRef {
  taskPk: string;
  messageId: string;
}

function analysisTaskRecord(claim: ImproveAnalysisClaim, task: ImproveAnalysisTaskRef): ImproveAnalysisTaskRef {
  const taskPk = canonicalStamp(task?.taskPk, false);
  const messageId = canonicalStamp(task?.messageId, false);
  const [thread, order, ...extra] = messageId?.split('/') ?? [];
  if (!taskPk || !messageId || thread !== claim.reservation.threadId
      || !canonicalStamp(order, true) || extra.length) {
    throw new Error('[improve] NS5 analysis task identity is invalid');
  }
  return { taskPk, messageId };
}

export async function readNs5ImproveAnalysisTask(ref: Ns5ImproveCreationRef): Promise<ImproveAnalysisTaskRef | null> {
  const info = { ...await analysisClaimInfo(ref), shortName: 'task' };
  if (!fileExists(info)) return null;
  const [claim, marker] = await Promise.all([
    readNs5ImproveAnalysisClaim(ref),
    readJson<{ schemaVersion: number; creation: Ns5ImproveCreationRef; analysisReservationId: string; task: ImproveAnalysisTaskRef }>(info),
  ]);
  if (!claim || marker?.schemaVersion !== 1 || marker.creation?.project !== ref.project
      || marker.creation.moduleName !== ref.moduleName || marker.creation.ns5TaskPk !== ref.ns5TaskPk
      || marker.analysisReservationId !== claim.reservation.analysisReservationId) {
    throw new Error('[improve] NS5 analysis task receipt conflicts with its claim');
  }
  return analysisTaskRecord(claim, marker.task);
}

export async function bindNs5ImproveAnalysisTask(
  ref: Ns5ImproveCreationRef, claimedReservationId: string, observed: { PK?: string; messageid_created?: string },
): Promise<ImproveAnalysisTaskRef> {
  return withModuleWriter(ref.project, ref.moduleName, async () => {
    const claim = await readNs5ImproveAnalysisClaim(ref);
    if (!claim || claim.reservation.analysisReservationId !== claimedReservationId) {
      throw new Error('[improve] NS5 analysis task requires its original reservation');
    }
    if (!observed?.PK || !observed.messageid_created) throw new Error('[improve] missing NS5 analysis task identity');
    const task = analysisTaskRecord(claim, { taskPk: observed.PK, messageId: observed.messageid_created });
    const prior = await readNs5ImproveAnalysisTask(ref);
    if (prior) {
      if (prior.taskPk !== task.taskPk || prior.messageId !== task.messageId) {
        throw new Error('[improve] NS5 analysis task receipt conflicts');
      }
      return prior;
    }
    const info = { ...await analysisClaimInfo(ref), shortName: 'task' };
    await writeJson(info, { schemaVersion: 1, creation: claim.creation, analysisReservationId: claimedReservationId, task });
    const stored = await readNs5ImproveAnalysisTask(ref);
    if (stored?.taskPk !== task.taskPk || stored?.messageId !== task.messageId) {
      throw new Error('[improve] NS5 analysis task write could not be verified');
    }
    return stored;
  });
}
