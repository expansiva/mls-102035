/// <mls fileReference="_102035_/l2/agentPlannerL4/steps/l4files/markedFiles.ts" enhancement="_blank"/>

/**
 * TEMPORARY, until l4_p4_444 s3 rewrites the conversation: the marked `tobe_` files this conversation still
 * writes and reads between rounds. It is not the form of the plan files of `solution/plan/`.
 */

import { displayPath, fileExists, indexedFile, readSourceText, writeJson, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import { tobeBackendPlanFile, tobeFrontendPlanFile } from '/_102035_/l2/solution/plan/files.js';
import type {
  BackendPlanDraft,
  BackendPlanFile,
  MarkedBackendPlan,
  MarkedFrontendPlan,
} from '/_102035_/l2/solution/plan/types.js';

export async function readMarkedFrontend(moduleName: string): Promise<MarkedFrontendPlan | null> {
  return read<MarkedFrontendPlan>(tobeFrontendPlanFile(moduleName));
}

export async function readMarkedBackend(moduleName: string): Promise<MarkedBackendPlan | null> {
  return read<MarkedBackendPlan>(tobeBackendPlanFile(moduleName));
}

export async function writeMarkedFrontend(plan: MarkedFrontendPlan): Promise<void> {
  await write(tobeFrontendPlanFile(plan.moduleName), plan, plan.pages.length);
}

export async function writeMarkedBackend(plan: MarkedBackendPlan): Promise<void> {
  await write(tobeBackendPlanFile(plan.moduleName), plan, plan.answers.length + plan.tables.length);
}

/** The operations of the definition as the answers this conversation compares with: each one a `can`. */
export function readyAnswers(ready: BackendPlanFile | null): BackendPlanDraft | null {
  if (!ready) return null;
  return {
    answers: ready.operations.map(({ operationId, ...rest }) => ({ answerId: operationId, ...rest, answer: 'can' as const })),
    tables: ready.tables,
  };
}

async function read<T>(info: Ns5FileInfo): Promise<T | null> {
  if (!fileExists(info)) return null;
  const source = await readSourceText(info);
  try {
    return JSON.parse(source) as T;
  } catch (error) {
    throw new Error(`[l4files] cannot read ${displayPath(info)}: ${error instanceof Error ? error.message : String(error)}.`);
  }
}

async function write(info: Ns5FileInfo, plan: unknown, items: number): Promise<void> {
  if (items > 0) {
    await writeJson(info, plan);
    return;
  }
  const file = indexedFile(info);
  if (!file || file.status === 'deleted') return;
  const { deleteFile } = await import('/_102027_/l2/libStor.js');
  await deleteFile(file);
}
