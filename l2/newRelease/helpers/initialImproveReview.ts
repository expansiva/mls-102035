/// <mls fileReference="_102035_/l2/newRelease/helpers/initialImproveReview.ts" enhancement="_blank" />

import { ensureUserId } from "/_102025_/l2/collabMessagesHelper.js";
import { buildCandidateSnapshot, candidateRead } from "/_102035_/l2/solution/candidate/candidateGateway.js";
import { readCandidateWorkerGate } from "/_102035_/l2/solution/candidate/candidateWorkerGate.js";
import { adoptL4ReviewResult, originalL4FileInfo, readSealedL4Candidate } from "/_102035_/l2/solution/candidate/moduleRevision.js";
import { prepareReviewStartInput } from "/_102035_/l2/solution/candidate/reviewStart.js";
import { readSourceText } from "/_102035_/l2/solution/fs.js";
import {
  bindImproveRound, findImproveRoundsByRequest, readImproveRequestBinding, readImproveRound, recordImproveRoundCalculated,
  recordImproveRoundStop, type ImproveRequestRef, type ImproveRoundRef,
} from "/_102035_/l2/solution/improve/round.js";
import { createReviewStudioHost, createReviewWorkerTransport, observeReviewRun, startReviewRun } from "./reviewRunStudioWorker.js";
import { claimInputForRun, driveReviewRunWorker, outputRevisionIdForRun, publishedCandidateMatchesRunRevision, type PlatformReviewRun } from "./reviewRunWorker.js";

export type InitialImproveReviewResult =
  | { status: "pending"; roundRef: ImproveRoundRef | null }
  | { status: "stopped"; roundRef: ImproveRoundRef }
  | { status: "calculated"; roundRef: ImproveRoundRef };

function workerId(): string {
  const key = "collab-new-release-review-worker-id-v1";
  const previous = localStorage.getItem(key);
  if (previous) return previous;
  const created = "studio-" + crypto.randomUUID();
  localStorage.setItem(key, created);
  return created;
}

async function processReviewTick(run: PlatformReviewRun, userId: string): Promise<PlatformReviewRun> {
  const { project, moduleName, baseId, changeId, inputRevisionId, requestRevision } = run.binding;
  const input = await readSealedL4Candidate(project, moduleName, changeId, inputRevisionId);
  if (!input) throw new Error("[improve] automatic review input seal is missing");
  const sources = await Promise.all(input.sources.map(async item => ({
    path: item.path, source: await readSourceText(originalL4FileInfo(project, moduleName, baseId, item.path)),
  })));
  const base = await buildCandidateSnapshot({ baseId, requestRevision, request: input.request, sources });
  const candidate = await readCandidateWorkerGate(run);
  let publishedExecution: { taskId: string; resultRunId: string } | undefined;
  if ((run.status === "queued" || run.status === "reviewing") && run.candidateResult === null) {
    const published = await candidateRead({ project, moduleName });
    if (published.status === "read" && published.pointer && published.result
      && publishedCandidateMatchesRunRevision(run, published.pointer.revisionId, published)) {
      const manifest = published.result.manifest;
      if (typeof manifest.taskId === "string" && typeof manifest.runId === "string") {
        publishedExecution = { taskId: manifest.taskId, resultRunId: manifest.runId };
      }
    }
  }
  const result = await driveReviewRunWorker(
    createReviewWorkerTransport(), createReviewStudioHost(),
    claimInputForRun(run, userId, workerId(), ("sha256:" + base.hash) as `sha256:${string}`, candidate), publishedExecution,
  );
  return result.state === "reported" ? result.run : await observeReviewRun({ ...run.binding, userId });
}

export async function driveInitialImproveReview(
  requestRef: ImproveRequestRef, inputRevisionId: string, allowSend: boolean,
): Promise<InitialImproveReviewResult> {
  const { project, moduleName, changeId } = requestRef;
  if (mls.actualProject !== project) throw new Error("[improve] automatic review project changed");
  const lookup = await findImproveRoundsByRequest(requestRef);
  if (lookup.status === "ambiguous") throw new Error("[improve] automatic review binding is ambiguous");
  let roundRef = lookup.status === "found" ? lookup.binding.ref : null;
  if (roundRef) {
    if (roundRef.inputRevisionId !== inputRevisionId) throw new Error("[improve] automatic review input revision conflicts");
    const prior = await readImproveRound(roundRef);
    if (prior?.calculation) return { status: "calculated", roundRef };
    if (prior?.stops.length) return { status: "stopped", roundRef };
  }
  if (!roundRef && !allowSend) return { status: "pending", roundRef: null };
  const userId = await ensureUserId();
  if (!userId) throw new Error("[improve] automatic review user unavailable");
  const input = await readSealedL4Candidate(project, moduleName, changeId, inputRevisionId);
  const request = await readImproveRequestBinding(requestRef);
  if (!input || !request || request.origin !== "automatic" || !input.manifest.requestHash
    || input.manifest.baseId !== request.baseRevision || input.manifest.requestHash !== request.requestHash
    || input.request !== request.request || input.manifest.improvePrompt?.requestRevisionId !== requestRef.requestRevisionId) {
    throw new Error("[improve] automatic review request or input proof differs");
  }
  let run: PlatformReviewRun;
  if (roundRef) {
    const { baseId, requestRevision, requestHash } = input.manifest;
    const snapshot = await buildCandidateSnapshot({ baseId, requestRevision, request: input.request, sources: input.sources });
    run = await observeReviewRun({ ...roundRef, userId, baseId, requestRevision,
      requestHash: requestHash as `sha256:${string}`,
      inputSnapshotHash: ("sha256:" + snapshot.hash) as `sha256:${string}`,
    });
  } else {
    const prepared = await prepareReviewStartInput({ project, moduleName, changeId, revisionId: inputRevisionId,
      request: input.request, userId, loaded: input });
    run = await startReviewRun({ ...prepared.input, retry: false });
    roundRef = { project, moduleName, changeId, inputRevisionId, runId: run.runId };
    await bindImproveRound(roundRef, { origin: "automatic", baseRevision: request.baseRevision,
      selectedIds: request.selectedIds, requestRevisionId: requestRef.requestRevisionId });
  }
  if (run.runId !== roundRef.runId || run.binding.inputRevisionId !== inputRevisionId
    || run.binding.project !== project || run.binding.moduleName !== moduleName || run.binding.changeId !== changeId
    || run.binding.baseId !== request.baseRevision || run.binding.requestHash !== request.requestHash) {
    throw new Error("[improve] automatic platform review binding conflicts");
  }
  if (allowSend && !["ready", "failed", "disputed"].includes(run.status)) run = await processReviewTick(run, userId);

  if (run.status === "failed" || run.status === "disputed") {
    await recordImproveRoundStop(roundRef, { attempt: run.attempt, receiptId: run.runId,
      occurredAt: run.updatedAt, origin: "automatic", result: "failed" });
    return { status: "stopped", roundRef };
  }
  if (run.status !== "ready") return { status: "pending", roundRef };
  const outputRevisionId = outputRevisionIdForRun(run);
  const gate = await readCandidateWorkerGate(run);
  if (!outputRevisionId || !gate.pipelineComplete) throw new Error("[improve] automatic review gate is incomplete");
  await adoptL4ReviewResult(project, moduleName, { inputRevisionId, outputRevisionId });
  await recordImproveRoundCalculated(roundRef, run);
  return { status: "calculated", roundRef };
}
