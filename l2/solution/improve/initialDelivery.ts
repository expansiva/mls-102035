/// <mls fileReference="_102035_/l2/solution/improve/initialDelivery.ts" enhancement="_blank" />

import { restoreModuleApplication, sealModuleApplication, sealModuleLayers } from '/_102035_/l2/solution/candidate/moduleLayers.js';
import { promoteL4Revision, readActiveL4Change, readCurrentL4ReleaseId, readSealedL4Candidate } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { readInitialImproveApproval, readInitialImproveHowGate } from './initialHow.js';
import type { ImproveRoundRef } from './round.js';

export type InitialImproveDelivery =
  | { status: 'awaiting-verdict' }
  | { status: 'refused' }
  | { status: 'pending' }
  | { status: 'evolved'; revisionId: string };

const activeDeliveries = new Map<string, Promise<InitialImproveDelivery>>();

export async function finishInitialImproveDelivery(ref: ImproveRoundRef, allowPromotion: boolean): Promise<InitialImproveDelivery> {
  if (!allowPromotion) return deliver(ref, false);
  const key = 'initial-improve-delivery:' + ref.project + '/' + ref.moduleName + '/' + ref.runId;
  const current = activeDeliveries.get(key);
  if (current) return current;
  const action = typeof navigator !== 'undefined' && navigator.locks
    ? Promise.resolve(navigator.locks.request(key, () => deliver(ref, true)))
    : deliver(ref, true);
  activeDeliveries.set(key, action);
  try { return await action; }
  finally { if (activeDeliveries.get(key) === action) activeDeliveries.delete(key); }
}

async function deliver(ref: ImproveRoundRef, allowPromotion: boolean): Promise<InitialImproveDelivery> {
  const approval = await readInitialImproveApproval(ref);
  if (approval.status === 'pending') return { status: 'awaiting-verdict' };
  if (approval.status === 'refused') return { status: 'refused' };
  const { project, moduleName, changeId } = ref;
  const { baseId, revisionId } = approval;
  const active = await readActiveL4Change(project, moduleName);
  if (active?.changeId !== changeId || active.baseId !== baseId
    || active.activeRevisionId !== revisionId || active.resultRevisionId !== revisionId) {
    throw new Error('[improve] automatic delivery needs the adopted L4 revision');
  }
  if (active.promotedRevisionId !== revisionId) {
    if (!allowPromotion) return { status: 'pending' };
    const seal = await readSealedL4Candidate(project, moduleName, changeId, revisionId);
    if (!seal || seal.manifest.baseId !== baseId || await readCurrentL4ReleaseId(project, moduleName) !== baseId) {
      throw new Error('[improve] automatic delivery base or candidate changed');
    }
    await sealModuleApplication(project, moduleName, changeId, revisionId);
    try {
      await sealModuleLayers(project, moduleName, baseId);
      await promoteL4Revision(project, moduleName, changeId, revisionId);
    } catch (error) {
      const after = await readActiveL4Change(project, moduleName);
      if (after?.changeId === changeId && after.activeRevisionId === revisionId && after.promotedRevisionId !== revisionId) {
        await restoreModuleApplication(project, moduleName, changeId, revisionId);
      }
      throw error;
    }
  }
  const how = await readInitialImproveHowGate(project, moduleName);
  if (how.status !== 'evolved' || how.revisionId !== revisionId || how.roundRef.runId !== ref.runId) {
    throw new Error('[improve] automatic delivery could not be verified');
  }
  return { status: 'evolved', revisionId };
}
