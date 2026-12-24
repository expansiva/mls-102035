/// <mls fileReference="_102035_/l2/agentModuleChain/view.ts" enhancement="_blank" />

/** Fills the `ModuleView` of `next.ts` from the module on disk, with the functions that already judge each thing. It writes nothing. */

import type { ImplementationItem, L1Defs, Materialization, ModuleView, OpenChange } from '/_102035_/l2/agentModuleChain/next.js';
import { candidateRead } from '/_102035_/l2/solution/candidate/candidateGateway.js';
import { outputRevisionIdForRun } from '/_102035_/l2/solution/candidate/candidateWorkerGate.js';
import { implementationReadiness, moduleLayerFinished, type ReadinessVerdict } from '/_102035_/l2/solution/candidate/implementationReadiness.js';
import {
  implementationCommands, L4_IMPLEMENTATION_SCHEMA, readL4Implementation, type L4ImplementationRecord,
} from '/_102035_/l2/solution/candidate/moduleImplementation.js';
import { readActiveL4Change, readCurrentL4ReleaseId } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { checkCreationRelease, hasL4Plan, hasProductTs, pendingConfirmedChanges } from '/_102035_/l2/solution/candidate/releaseArchive.js';
import { fileExists, moduleFileForProject, preserveModuleRoots, readJson, setModuleRoot, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import { automaticMustIds } from '/_102035_/l2/solution/improve/commandRequest.js';
import { readImproveNotes } from '/_102035_/l2/solution/improve/notes.js';
import { readImproveStore } from '/_102035_/l2/solution/improve/store.js';

export interface ViewDependencies {
  /** The local store of review results. */
  candidate?: typeof candidateRead;
}

type Layer = 1 | 2;

function filesUnder(project: number, level: number, folder: string): mls.stor.IFileInfo[] {
  return Object.values(mls.stor.files as Record<string, mls.stor.IFileInfo | undefined>).filter(
    (file): file is mls.stor.IFileInfo => !!file && file.project === project && Number(file.level) === level
      && file.status !== 'deleted' && (file.folder === folder || String(file.folder || '').startsWith(`${folder}/`)),
  );
}

function jsonAt(project: number, level: 1 | 2 | 4, folder: string, shortName: string): Ns5FileInfo {
  return { project, level, folder, shortName, extension: '.json' };
}

async function openChange(project: number, moduleName: string, deps: ViewDependencies): Promise<OpenChange | null> {
  const change = await readActiveL4Change(project, moduleName);
  if (!change) return null;
  const record = await readL4Implementation(project, moduleName);
  if (record) return { state: 'applied', commands: await implementationItems(project, moduleName, record) };
  const active = change.activeRevisionId;
  if (!active) return { state: 'stopped', reason: 'the open change has no active revision' };
  if (change.resultRevisionId === active) return { state: 'adopted' };
  const candidate = await (deps.candidate ?? candidateRead)({ project, moduleName });
  const result = 'result' in candidate ? candidate.result : undefined;
  if (candidate.pointer?.changeId !== change.changeId || !result || result.resultRevisionId !== active) return { state: 'toReview' };
  const output = outputRevisionIdForRun({ candidateResult: { ...result } as unknown as Record<string, unknown> });
  if (result.manifest.status !== 'completed' || !output) {
    return { state: 'stopped', reason: `the review of the active revision did not complete (${result.manifest.status})` };
  }
  const outputRoot = `pipeline/changes/${change.changeId}/revisions/${output}/l4`;
  const hasEffort = fileExists(jsonAt(project, 4, `${moduleName}/${outputRoot}/pool/l4`, 'changeEffort'));
  return { state: 'reviewed', outputRoot, hasEffort };
}

async function implementationItems(project: number, moduleName: string, record: L4ImplementationRecord): Promise<ImplementationItem[]> {
  const items: ImplementationItem[] = [];
  for (const [index, ref] of implementationCommands(record, project, moduleName).entries()) {
    const phase = record.phases.find(item => item.name === `runAgents:${index}`)?.status ?? null;
    const readiness: ReadinessVerdict = phase === 'done' ? { state: 'done', verified: true }
      : await implementationReadiness({ project, moduleName, record, index });
    items.push({ ref, phase, readiness });
  }
  return items;
}

/**
 * Outside an application there is no record: the same rules of each file are asked with a record accepted at `since`,
 * whose list has the materialization commands of a module.
 */
async function materializationVerdict(
  project: number, moduleName: string, pick: 'l2' | 'l1' | 'smoke', since = new Date(0).toISOString(),
): Promise<ReadinessVerdict> {
  const record: L4ImplementationRecord = {
    schemaVersion: L4_IMPLEMENTATION_SCHEMA, changeId: '', revisionId: '', acceptedBy: '', acceptedAt: since, hashes: {},
    merged: { create: [], regenerateDefs: [{ project: String(project), kind: 'page', id: moduleName, path: '' }], remove: [], materialize: [], runAgents: [], abend: [] },
    commandList: 2, phases: [],
  };
  const agent = pick === 'l2' ? 'agentMaterializeL2' : pick === 'l1' ? 'agentMaterializeL1' : 'cli';
  const index = implementationCommands(record, project, moduleName).findIndex(item => item.agent === agent);
  return implementationReadiness({ project, moduleName, record, index });
}

/** A layer is materialized when it has a product `.ts` and its materialization left no folder. */
function layerMaterialized(project: number, level: Layer, moduleName: string): boolean | 'absent' {
  if (filesUnder(project, level, `${moduleName}/pipeline/agentMaterializeL${level}`).length) return false;
  return hasProductTs(project, level, moduleName) ? true : 'absent';
}

async function l2Materialized(project: number, moduleName: string): Promise<Materialization> {
  const state = layerMaterialized(project, 2, moduleName);
  if (state === true) return 'finished';
  if (state === 'absent') return { state: 'repeat', reason: 'l2 is not materialized' };
  return materializationVerdict(project, moduleName, 'l2');
}

async function l1Materialized(project: number, moduleName: string): Promise<ModuleView['l1Materialized']> {
  const state = layerMaterialized(project, 1, moduleName);
  if (state === true) return 'finished';
  if (state === 'absent') {
    const missing: ReadinessVerdict = { state: 'repeat', reason: 'l1 is not materialized' };
    return { materialize: missing, smoke: missing };
  }
  const report = await readJson<{ createdAt?: string; smoke?: { code?: string } }>(
    jsonAt(project, 1, `${moduleName}/pipeline/agentMaterializeL1`, 'report'));
  // A report that says the smoke is old asks for a smoke newer than the report.
  const since = report?.smoke?.code === 'SMOKE_STALE' ? report.createdAt : undefined;
  return {
    materialize: await materializationVerdict(project, moduleName, 'l1'),
    smoke: await materializationVerdict(project, moduleName, 'smoke', since),
  };
}

async function l1Defs(project: number, moduleName: string): Promise<L1Defs> {
  const folder = `${moduleName}/pipeline/agentDefsL1`;
  const stages = await readJson<{ stages?: L1Defs['stages'] }>(jsonAt(project, 1, folder, 'stages'));
  const stage4 = await readJson<{ notGenerated?: L1Defs['notGenerated'] }>(jsonAt(project, 1, folder, 'stage4'));
  return {
    finished: moduleLayerFinished(project, 1, moduleName),
    stages: stages?.stages ?? null,
    assembly: fileExists({ project, level: 1, folder: `${moduleName}/layer_1_external`, shortName: 'assembly', extension: '.defs.ts' }),
    notGenerated: stage4?.notGenerated ?? [],
  };
}

async function hasNotebook(project: number, moduleName: string): Promise<boolean> {
  for (const layer of [1, 2] as const) {
    if ((await readImproveNotes(project, moduleName, layer))?.notes.length) return true;
  }
  return false;
}

/** A release that is not the creation's: a New Release asked by ids leaves no automatic mark in the history. */
async function hasVersionRelease(project: number, moduleName: string): Promise<boolean> {
  const folder = `${moduleName}/releases`;
  for (const file of filesUnder(project, 4, folder)) {
    if (file.folder !== folder || file.extension !== '.json' || !/^release-\d+$/u.test(file.shortName)) continue;
    const release = await readJson<{ origin?: string }>(jsonAt(project, 4, folder, file.shortName));
    if (release && release.origin !== 'creation') return true;
  }
  return false;
}

async function automaticTurn(project: number, moduleName: string): Promise<{ automaticUsed: boolean; hasEligibleMust: boolean }> {
  const artifact = await readImproveStore(project, moduleName);
  const automaticUsed = artifact.history.some(entry => entry.action === 'selected' && entry.origin === 'automatic')
    || await hasVersionRelease(project, moduleName);
  if (automaticUsed || !artifact.suggestions.length) return { automaticUsed, hasEligibleMust: false };
  const base = (await readCurrentL4ReleaseId(project, moduleName)).trim();
  return { automaticUsed, hasEligibleMust: automaticMustIds(artifact, base).ok };
}

export async function readModuleView(
  project: number, moduleName: string, request?: string, deps: ViewDependencies = {},
): Promise<ModuleView> {
  return preserveModuleRoots(async () => {
    // An agent that ran before may have left the module pointed at a candidate.
    setModuleRoot(moduleName, null);
    const empty: ModuleView = {
      project, moduleName, request, hasModuleDefs: false, pendingConfirmed: [], change: null, creation: null,
      l2DefsFinished: false, l1Defs: { finished: false, stages: null, assembly: false, notGenerated: [] },
      hasNotebook: false, materialized: false, automaticUsed: false, hasEligibleMust: false,
      l2Materialized: 'finished', l1Materialized: 'finished',
    };
    if (!fileExists(moduleFileForProject(project, moduleName))) return empty;
    const planned = hasL4Plan(project, moduleName);
    const l2DefsFinished = moduleLayerFinished(project, 2, moduleName);
    const defs1 = await l1Defs(project, moduleName);
    const layersReady = l2DefsFinished && defs1.finished;
    return {
      ...empty,
      hasModuleDefs: true,
      // Only a module with the plan files closes a version.
      pendingConfirmed: planned ? await pendingConfirmedChanges(project, moduleName) : [],
      change: await openChange(project, moduleName, deps),
      creation: planned ? await checkCreationRelease(project, moduleName) : null,
      l2DefsFinished,
      l1Defs: defs1,
      materialized: hasProductTs(project, 1, moduleName) || hasProductTs(project, 2, moduleName),
      ...(layersReady ? {
        hasNotebook: await hasNotebook(project, moduleName),
        ...await automaticTurn(project, moduleName),
        l2Materialized: await l2Materialized(project, moduleName),
        l1Materialized: await l1Materialized(project, moduleName),
      } : {}),
    };
  });
}
