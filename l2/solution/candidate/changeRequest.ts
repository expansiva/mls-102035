/// <mls fileReference="_102035_/l2/solution/candidate/changeRequest.ts" enhancement="_blank" />

import { assertNewReleaseEditable } from '/_102035_/l2/solution/candidate/moduleImplementation.js';
import { readJson } from '/_102035_/l2/solution/fs.js';
import { prepareL4Change, sealL4Revision } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import type { Ns5TobeManifest } from '/_102035_/l2/solution/candidate/tobePaths.js';

export async function saveChangeRequest(
  project: number,
  moduleName: string,
  text: string,
  expectedChangeId: string | null,
  expectedRevisionId: string | null,
): Promise<{ changeId: string; revisionId: string }> {
  await assertNewReleaseEditable(project, moduleName);
  const legacy = await readJson<Ns5TobeManifest>({ project, level: 4, folder: `${moduleName}/tobe/plan`, shortName: 'tobe', extension: '.json' });
  const prepared = await prepareL4Change(project, moduleName, legacy);
  if ((prepared.created && expectedChangeId !== null) || (!prepared.created && prepared.change.changeId !== expectedChangeId)) {
    throw new Error('L4 change conflict: reload before saving.');
  }
  if (prepared.change.activeRevisionId !== expectedRevisionId) throw new Error('L4 revision conflict: reload before saving.');
  const revision = await sealL4Revision(project, moduleName, expectedRevisionId, text);
  return { changeId: prepared.change.changeId, revisionId: revision.revisionId };
}
