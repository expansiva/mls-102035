/// <mls fileReference="_102035_/l2/solution/improve/commandRound.ts" enhancement="_blank" />

import { candidateRead } from '/_102035_/l2/solution/candidate/candidateGateway.js';
import { adoptL4Output, type AdoptL4Dependencies, type AdoptL4Result } from '/_102035_/l2/solution/candidate/moduleAdopt.js';
import { readActiveL4Change, readSealedL4Candidate } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { bindImproveReviewRun } from '/_102035_/l2/solution/improve/reviewBinding.js';
import { recordImproveRoundCalculated, type ImproveRoundCalculationRun } from '/_102035_/l2/solution/improve/round.js';

export interface AdoptWithImproveDependencies extends AdoptL4Dependencies {
  /** Replaces the whole adoption. Tests use it to refuse the bind or the calculation. */
  adoptOutput?: typeof adoptL4Output;
  bind?: typeof bindImproveReviewRun;
  record?: typeof recordImproveRoundCalculated;
}

function refusal(code: string, error: unknown): Error {
  const message = error instanceof Error ? error.message : String(error);
  return new Error(message.startsWith(code + ':') ? message : code + ': ' + message);
}

/**
 * `/adopt` for a command. A sealed Improve prompt binds the round, adopts, then writes the calculation.
 * A round without that seal is the adoption the screen already does, and it writes nothing else.
 */
export async function adoptWithImproveRound(
  project: number,
  moduleName: string,
  deps: AdoptWithImproveDependencies = {},
): Promise<AdoptL4Result> {
  const readChange = deps.active ?? readActiveL4Change;
  const readCandidate = deps.candidate ?? candidateRead;
  const readSealed = deps.readSealed ?? readSealedL4Candidate;
  const adoptOutput = deps.adoptOutput ?? adoptL4Output;
  const bind = deps.bind ?? bindImproveReviewRun;
  const record = deps.record ?? recordImproveRoundCalculated;

  const change = await readChange(project, moduleName);
  const candidate = await readCandidate({ project, moduleName });
  const result = candidate && 'result' in candidate ? candidate.result : undefined;
  if (!result || !change?.changeId || !change.activeRevisionId) return adoptOutput(project, moduleName, deps);

  const inputRevisionId = result.resultRevisionId;
  const runId = result.manifest?.runId;
  const input = inputRevisionId ? await readSealed(project, moduleName, change.changeId, inputRevisionId) : null;
  if (!input?.manifest.improvePrompt || !runId) return adoptOutput(project, moduleName, deps);

  try {
    await bind({ project, moduleName, changeId: change.changeId, inputRevisionId, runId });
  } catch (error) {
    throw refusal('adopt.improve_unbound', error);
  }

  const adopted = await adoptOutput(project, moduleName, deps);
  const requestHash = input.manifest.requestHash;
  if (!requestHash) throw new Error('adopt.improve_calculation: the sealed input has no request hash');
  const ref = { project, moduleName, changeId: change.changeId, inputRevisionId, runId };
  const run: ImproveRoundCalculationRun = {
    runId,
    status: 'ready',
    binding: {
      project,
      moduleName,
      changeId: change.changeId,
      baseId: change.baseId,
      inputRevisionId,
      requestHash,
      inputSnapshotHash: 'sha256:' + result.resultSnapshotHash,
    },
    candidateResult: { ...result },
  };
  try {
    await record(ref, run);
  } catch (error) {
    throw refusal('adopt.improve_calculation', error);
  }
  return adopted;
}
