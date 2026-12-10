/// <mls fileReference="_102035_/l2/solution/improve/analysisCoordinator.ts" enhancement="_blank" />

import { ensureUserId } from "/_102025_/l2/collabMessagesHelper.js";
import type { TaskData } from "/_102036_/l2/shared/interfaces.js";
import { IMPROVE_DEFAULT_DIRECTION } from "./analysisCommand.js";
import { readImproveAnalysisInputs } from "./analysisInputs.js";
import {
  readNs5ImproveAnalysisCompletion, recordNs5ImproveAnalysisCompletion,
  type ImproveAnalysisClaim, type ImproveAnalysisCompletion,
} from "./analysisProgress.js";
import { listReusableImproveAnalysisReceipts } from "./analysisReceipt.js";
import {
  readImproveAnalysisServerTask, recoverReservedNs5ImproveAnalysis, startReservedNs5ImproveAnalysis,
  type Ns5ImproveAnalysisTransportDependencies, type Ns5ImproveAnalysisTransportResult,
} from "./analysisTransport.js";
import { readNs5ImproveCheckpoint, type Ns5ImproveCreationRef } from "./initialCheckpoint.js";

export type Ns5ImproveAnalysisState =
  | { status: "missing" }
  | { status: "pending"; claim: ImproveAnalysisClaim | null; task: TaskData | null }
  | { status: "stopped"; claim: ImproveAnalysisClaim; task: TaskData }
  | { status: "completed"; completion: ImproveAnalysisCompletion };

async function resolveObservation(
  ref: Ns5ImproveCreationRef, observed: Ns5ImproveAnalysisTransportResult,
): Promise<Ns5ImproveAnalysisState> {
  if (observed.status === "missing") return { status: "pending", claim: null, task: null };
  const { claim } = observed;
  if (observed.status === "pending") return { status: "pending", claim, task: null };
  const { task } = observed;
  if (task.status === "failed" || task.status === "paused") return { status: "stopped", claim, task };
  if (task.status !== "done") return { status: "pending", claim, task };
  if (!task.messageid_created) throw new Error("[improve] completed analysis task has no original message");
  const completion = await recordNs5ImproveAnalysisCompletion(ref, {
    source: "executed",
    inputs: claim.inputs,
    runIdentity: {
      taskPk: task.PK,
      messageId: task.messageid_created,
      analysisReservationId: claim.reservation.analysisReservationId,
    },
  }, task);
  return { status: "completed", completion };
}

export async function recoverNs5ImproveAnalysisState(
  ref: Ns5ImproveCreationRef, dependencies: Ns5ImproveAnalysisTransportDependencies = {},
): Promise<Ns5ImproveAnalysisState> {
  const completion = await readNs5ImproveAnalysisCompletion(ref);
  if (completion) return { status: "completed", completion };
  if (!await readNs5ImproveCheckpoint(ref)) return { status: "missing" };
  return resolveObservation(ref, await recoverReservedNs5ImproveAnalysis(ref, dependencies));
}

export async function advanceNs5ImproveAnalysis(
  ref: Ns5ImproveCreationRef, dependencies: Ns5ImproveAnalysisTransportDependencies = {},
): Promise<Ns5ImproveAnalysisState> {
  const completion = await readNs5ImproveAnalysisCompletion(ref);
  if (completion) return { status: "completed", completion };
  const ready = await readNs5ImproveCheckpoint(ref);
  if (!ready) return { status: "missing" };
  const observed = await recoverReservedNs5ImproveAnalysis(ref, dependencies);
  if (observed.status !== "missing") return resolveObservation(ref, observed);

  const inputs = await readImproveAnalysisInputs(ref.project, ref.moduleName, IMPROVE_DEFAULT_DIRECTION);
  if (inputs.baseRevision !== ready.evidence.baseId) throw new Error("[improve] NS5 analysis base changed");
  try {
    const reusable = await listReusableImproveAnalysisReceipts(ref.project, ref.moduleName, inputs);
    if (reusable.length) {
      const userId = await (dependencies.userId ?? ensureUserId)();
      if (!userId) throw new Error("[improve] NS5 analysis user is unavailable");
      for (const { runIdentity } of reusable.reverse()) {
        const task = await readImproveAnalysisServerTask(userId, runIdentity.taskPk, runIdentity.messageId, dependencies);
        if (task.status === "failed" || task.status === "paused") continue;
        if (task.status !== "done") return { status: "pending", claim: null, task };
        return { status: "completed", completion: await recordNs5ImproveAnalysisCompletion(ref, {
          source: "reused", inputs, runIdentity,
        }, task) };
      }
    }
    return await resolveObservation(ref, await startReservedNs5ImproveAnalysis(ref, inputs, dependencies));
  } catch (error) {
    const raced = await readNs5ImproveAnalysisCompletion(ref);
    if (raced) return { status: "completed", completion: raced };
    throw error;
  }
}
