/// <mls fileReference="_102035_/l2/solution/improve/initialRequest.ts" enhancement="_blank" />

import { assertNewReleaseEditable } from '/_102035_/l2/solution/candidate/moduleImplementation.js';
import { prepareL4Change, readCurrentL4ReleaseId, sealL4InitialImproveRequest } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { bindNs5ImproveRequest, readNs5ImproveProgress, type Ns5ImproveCreationRef } from './initialCheckpoint.js';
import { buildImproveRequest } from './request.js';
import { bindImproveRequest, readImproveRequestProgress, type ImproveRequestProgress } from './round.js';
import { writeNs5ImproveSelection } from './store.js';

export async function prepareNs5ImproveRequest(ref: Ns5ImproveCreationRef, actorId: string): Promise<ImproveRequestProgress> {
  const progress = await readNs5ImproveProgress(ref);
  if (progress?.claim?.status !== 'reserved') throw new Error('[improve] no automatic round is reserved');
  if (progress.requestRef) {
    const existing = await readImproveRequestProgress(progress.requestRef);
    if (!existing) throw new Error('[improve] automatic request binding is missing');
    return existing;
  }
  const { project, moduleName, ns5TaskPk } = ref;
  await assertNewReleaseEditable(project, moduleName);
  const { artifact, baseId, selectedIds } = await writeNs5ImproveSelection(ref, actorId);
  const built = buildImproveRequest({
    moduleName, artifact, selectedIds, expectedBaseRevision: baseId, currentBaseRevision: await readCurrentL4ReleaseId(project, moduleName),
  });
  if (!built.ok || built.request == null) throw new Error('[improve] automatic request could not be built from its selection');
  const source = { ns5TaskPk, baseId };
  const { change } = await prepareL4Change(project, moduleName, null, source);
  const r0 = await sealL4InitialImproveRequest(project, moduleName, change.changeId, source, built.request);
  const requestRef = { project, moduleName, changeId: r0.changeId, requestRevisionId: r0.revisionId };
  await bindImproveRequest(requestRef, { baseRevision: baseId, origin: 'automatic', selectedIds });
  await bindNs5ImproveRequest(ref, requestRef);
  const linked = await readImproveRequestProgress(requestRef);
  if (!linked) throw new Error('[improve] automatic request binding could not be verified');
  return linked;
}
