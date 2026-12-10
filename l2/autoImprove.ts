/// <mls fileReference="_102035_/l2/autoImprove.ts" enhancement="_blank" />

import { readCurrentL4ReleaseId } from "/_102035_/l2/solution/candidate/moduleRevision.js";
import { advanceNs5ImproveAnalysis, recoverNs5ImproveAnalysisState } from "/_102035_/l2/solution/improve/analysisCoordinator.js";
import {
  claimNs5ImproveCheckpoint, readNs5ImproveProducerState, readNs5ImproveProgress, recordNs5ImproveReadyFromTask,
  recoverNs5ImproveReadyFromProducer,
  type Ns5ImproveCreationRef, type Ns5ImproveTaskTerminal,
} from "/_102035_/l2/solution/improve/initialCheckpoint.js";
import { finishInitialImproveDelivery } from "/_102035_/l2/solution/improve/initialDelivery.js";
import { prepareNs5ImproveRequest } from "/_102035_/l2/solution/improve/initialRequest.js";
import { recordNs5ImproveAutomaticVerdict, type ImproveRequestRef, type ImproveRoundRef } from "/_102035_/l2/solution/improve/round.js";

export { readNs5ImproveProducerState } from "/_102035_/l2/solution/improve/initialCheckpoint.js";

export type Ns5ImproveRecovery =
  | { status: "missing"; ref: Ns5ImproveCreationRef }
  | { status: "pending"; phase: "finalization" | "analysis" | "quota" | "request" | "review" | "delivery"; ref: Ns5ImproveCreationRef;
      requestRef?: ImproveRequestRef; roundRef?: ImproveRoundRef }
  | { status: "stopped"; phase: "analysis" | "request" | "review" | "verdict"; ref: Ns5ImproveCreationRef;
      taskPk?: string; requestRef?: ImproveRequestRef; roundRef?: ImproveRoundRef }
  | { status: "skipped"; ref: Ns5ImproveCreationRef; baseId: string }
  | { status: "awaiting-verdict"; ref: Ns5ImproveCreationRef; requestRef: ImproveRequestRef; roundRef: ImproveRoundRef }
  | { status: "evolved"; ref: Ns5ImproveCreationRef; requestRef: ImproveRequestRef; roundRef: ImproveRoundRef; revisionId: string };

export type Ns5ImproveAdvanceResult = Ns5ImproveRecovery;

async function drive(ref: Ns5ImproveCreationRef, ns5?: Ns5ImproveTaskTerminal): Promise<Ns5ImproveRecovery> {
  if (mls.actualProject !== ref.project) throw new Error("[improve] NS5 coordinator project changed");
  const allowSend = ns5 !== undefined;
  const analysis = await (allowSend ? advanceNs5ImproveAnalysis(ref) : recoverNs5ImproveAnalysisState(ref));
  if (analysis.status === "missing") return { status: "missing", ref };
  if (analysis.status === "pending") return { status: "pending", phase: "analysis", ref };
  if (analysis.status === "stopped") return { status: "stopped", phase: "analysis", ref, taskPk: analysis.task.PK };
  const progress = ns5 ? (await claimNs5ImproveCheckpoint(ref, ns5)).progress : await readNs5ImproveProgress(ref);
  if (!progress?.claim) return { status: "pending", phase: "quota", ref };
  if (progress.claim.status === "skipped") {
    const baseId = progress.checkpoint.evidence.baseId;
    if (await readCurrentL4ReleaseId(ref.project, ref.moduleName) !== baseId) {
      throw new Error("[improve] skipped NS5 base has changed");
    }
    return { status: "skipped", ref, baseId };
  }
  let requestRef = progress.requestRef;
  if (allowSend) {
    const actor = progress.claim.ns5ActorId;
    if (!actor) throw new Error("[improve] original NS5 task owner is required for the automatic round");
    if (!requestRef) requestRef = (await prepareNs5ImproveRequest(ref, actor)).binding.ref;
  }
  if (!requestRef) return { status: "pending", phase: "request", ref };
  const { driveInitialImprovePrompt } = await import("/_102035_/l2/newRelease/helpers/initialImprovePrompt.js");
  const prompt = await driveInitialImprovePrompt(requestRef, allowSend);
  if (prompt.status === "pending") return { status: "pending", phase: "request", ref, requestRef };
  if (prompt.status === "stopped") return { status: "stopped", phase: "request", ref, requestRef, taskPk: prompt.task.PK };
  const { driveInitialImproveReview } = await import("/_102035_/l2/newRelease/helpers/initialImproveReview.js");
  const review = await driveInitialImproveReview(requestRef, prompt.manifest.revisionId, allowSend);
  if (review.status === "pending") return { status: "pending", phase: "review", ref, requestRef,
    ...(review.roundRef ? { roundRef: review.roundRef } : {}) };
  if (review.status === "stopped") return { status: "stopped", phase: "review", ref, requestRef, roundRef: review.roundRef };
  const roundRef = review.roundRef;
  await recordNs5ImproveAutomaticVerdict(ref, roundRef);
  const delivery = await finishInitialImproveDelivery(roundRef, allowSend);
  if (delivery.status === "pending") return { status: "pending", phase: "delivery", ref, requestRef, roundRef };
  if (delivery.status === "refused") return { status: "stopped", phase: "verdict", ref, requestRef, roundRef };
  if (delivery.status === "evolved") return { status: "evolved", ref, requestRef, roundRef, revisionId: delivery.revisionId };
  return { status: "awaiting-verdict", ref, requestRef, roundRef };
}

/** Current project Studio caller may advance a successful, original creation. */
export async function advanceNs5ImproveAfterFinalize(
  scope: Pick<Ns5ImproveCreationRef, "project" | "moduleName">, completion: Ns5ImproveTaskTerminal,
): Promise<Ns5ImproveAdvanceResult> {
  const ready = await recordNs5ImproveReadyFromTask(scope, completion);
  return drive(ready.creation, completion);
}

/** Observes original receipts/tasks and can reconcile their proofs without a new send. */
export async function recoverNs5ImproveExecution(ref: Ns5ImproveCreationRef): Promise<Ns5ImproveRecovery> {
  const producer = await readNs5ImproveProducerState(ref);
  if (producer) {
    if (producer.creation.ns5TaskPk !== ref.ns5TaskPk) throw new Error("[improve] original NS5 creation does not match producer");
    if (!producer.evidence) return { status: "pending", phase: "finalization", ref };
    await recoverNs5ImproveReadyFromProducer(ref);
  }
  return drive(ref);
}
