/// <mls fileReference="_102035_/l2/solution/improve/initialCheckpoint.ts" enhancement="_blank"/>
import { canonicalPipelineFileForProject, fileExists, readJson, writeJson, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import { readCurrentL4ReleaseId, withModuleWriter } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import type { Ns5PipelineState } from '/_102035_/l2/solution/types.js';
import { improveAutomaticEligibleIds } from '/_102035_/l2/solution/improve/model.js';
import { readImproveStore } from '/_102035_/l2/solution/improve/store.js';
import { readImproveRequestBinding, type ImproveRequestRef } from '/_102035_/l2/solution/improve/round.js';

export interface Ns5ImproveCreationRef { project: number; moduleName: string; ns5TaskPk: string }
export interface Ns5ImproveReadyEvidence { finalizedAt: string; baseId: string; oracleReportPath: string }
export interface Ns5ImproveCheckpoint {
  schemaVersion: 1;
  creation: Ns5ImproveCreationRef;
  evidence: Ns5ImproveReadyEvidence;
  status: 'ready';
}
export type Ns5ImproveLookup =
  | { status: 'missing' }
  | { status: 'found'; checkpoint: Ns5ImproveCheckpoint }
  | { status: 'ambiguous'; checkpoints: Ns5ImproveCheckpoint[] };

function scopeFolder(scope: Pick<Ns5ImproveCreationRef, 'project' | 'moduleName'>): string {
  if (!scope || !Number.isSafeInteger(scope.project) || scope.project <= 0 || typeof scope.moduleName !== 'string'
      || !/^[a-z][A-Za-z0-9]{0,59}$/u.test(scope.moduleName)) throw new Error('[improve] invalid NS5 creation scope');
  return `${scope.moduleName}/pipeline/improve/creation`;
}

export async function checkpointInfo(ref: Ns5ImproveCreationRef): Promise<Ns5FileInfo> {
  const folder = scopeFolder(ref);
  if (typeof ref.ns5TaskPk !== 'string' || !ref.ns5TaskPk || ref.ns5TaskPk.trim() !== ref.ns5TaskPk) {
    throw new Error('[improve] invalid NS5 task PK');
  }
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ref.ns5TaskPk));
  const hex = Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, '0')).join('');
  return { project: ref.project, level: 4, folder, shortName: `ns5-${hex}`, extension: '.json' };
}

export interface Ns5ImproveProducerState {
  creation: Ns5ImproveCreationRef;
  evidence: Ns5ImproveReadyEvidence | null;
}

function validTaskPk(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.trim() === value;
}

/** Attach the real task before publishing the pipeline or any Defs for this creation. */
export function identifyNs5ImproveCreation(pipeline: Ns5PipelineState, taskPk: string | undefined): Ns5PipelineState {
  if (!validTaskPk(taskPk)) throw new Error('[improve] NS5 creation task PK is missing');
  if (pipeline.improveCreation !== undefined) {
    if (pipeline.improveCreation?.taskPk !== taskPk) throw new Error('[improve] NS5 creation task conflicts with its pipeline');
    return pipeline;
  }
  return { ...pipeline, improveCreation: { taskPk } };
}

function producerState(
  scope: Pick<Ns5ImproveCreationRef, 'project' | 'moduleName'>, pipeline: Ns5PipelineState | null,
): Ns5ImproveProducerState | null {
  if (pipeline?.improveCreation === undefined) return null;
  const { project, moduleName } = scope;
  const marker = pipeline.improveCreation;
  if (pipeline.flowId !== 'agentNewSolution5' || pipeline.moduleName !== moduleName || !validTaskPk(marker?.taskPk)
    || (marker.finalizedBaseId !== undefined && (typeof marker.finalizedBaseId !== 'string'
      || !/^[a-zA-Z0-9-]+$/u.test(marker.finalizedBaseId)))) {
    throw new Error('[improve] NS5 creation marker is corrupt');
  }
  const creation = { project, moduleName, ns5TaskPk: marker.taskPk };
  const step = pipeline.steps?.finalize80;
  if (pipeline.status !== 'complete' || step?.status !== 'approved') return { creation, evidence: null };
  if (!marker.finalizedBaseId) throw new Error('[improve] managed NS5 completed without its finalization base');
  const evidence = readyRecord(creation, { finalizedAt: step.updatedAt, baseId: marker.finalizedBaseId,
    oracleReportPath: `l4/${moduleName}/pipeline/finalize-report.json` }).evidence;
  return { creation, evidence };
}

async function readProducerPipeline(info: Ns5FileInfo): Promise<Ns5PipelineState | null> {
  const pipeline = await readJson<Ns5PipelineState>(info);
  if (!pipeline && fileExists(info)) throw new Error('[improve] NS5 creation pipeline is unreadable');
  return pipeline;
}

export async function readNs5ImproveProducerState(
  scope: Pick<Ns5ImproveCreationRef, 'project' | 'moduleName'>,
): Promise<Ns5ImproveProducerState | null> {
  scopeFolder(scope);
  const pipeline = await readProducerPipeline(canonicalPipelineFileForProject(scope.project, scope.moduleName));
  return producerState(scope, pipeline);
}

export async function recoverNs5ImproveReadyFromProducer(ref: Ns5ImproveCreationRef): Promise<Ns5ImproveCheckpoint | null> {
  const producer = await readNs5ImproveProducerState(ref);
  if (!producer) return null;
  if (producer.creation.ns5TaskPk !== ref.ns5TaskPk) throw new Error('[improve] NS5 creation task conflicts with its pipeline');
  return producer.evidence ? recordNs5ImproveReady(ref, producer.evidence) : null;
}

function readyRecord(ref: Ns5ImproveCreationRef, evidence: Ns5ImproveReadyEvidence): Ns5ImproveCheckpoint {
  const { project, moduleName, ns5TaskPk } = ref;
  if (!evidence || typeof evidence.finalizedAt !== 'string' || !Number.isFinite(Date.parse(evidence.finalizedAt))
      || typeof evidence.baseId !== 'string' || !/^[a-zA-Z0-9-]+$/u.test(evidence.baseId)
      || evidence.oracleReportPath !== `l4/${moduleName}/pipeline/finalize-report.json`) {
    throw new Error('[improve] invalid NS5 readiness evidence');
  }
  const { finalizedAt, baseId, oracleReportPath } = evidence;
  return { schemaVersion: 1, creation: { project, moduleName, ns5TaskPk },
    evidence: { finalizedAt, baseId, oracleReportPath }, status: 'ready' };
}

async function readReady(info: Ns5FileInfo): Promise<Ns5ImproveCheckpoint | null> {
  if (!fileExists(info)) return null;
  const raw = await readJson<Ns5ImproveCheckpoint>(info);
  if (!raw || raw.schemaVersion !== 1 || raw.status !== 'ready' || !raw.creation) {
    throw new Error('[improve] NS5 checkpoint is corrupt');
  }
  const expected = await checkpointInfo(raw.creation);
  if (expected.project !== info.project || expected.folder !== info.folder || expected.shortName !== info.shortName) {
    throw new Error('[improve] NS5 checkpoint scope differs');
  }
  return readyRecord(raw.creation, raw.evidence);
}

export async function readNs5ImproveCheckpoint(ref: Ns5ImproveCreationRef): Promise<Ns5ImproveCheckpoint | null> {
  return readReady(await checkpointInfo(ref));
}

export async function findNs5ImproveCheckpoint(scope: Pick<Ns5ImproveCreationRef, 'project' | 'moduleName'>): Promise<Ns5ImproveLookup> {
  const folder = scopeFolder(scope);
  const checkpoints: Ns5ImproveCheckpoint[] = [];
  const names = new Set(Object.values(mls.stor.files).filter(file => file && file.project === scope.project
    && file.level === 4 && file.folder === folder && file.extension === '.json' && file.status !== 'deleted'
    && /^ns5-[a-f0-9]{64}$/u.test(file.shortName)).map(file => file!.shortName));
  for (const shortName of [...names].sort()) {
    const record = await readReady({ project: scope.project, level: 4, folder, shortName, extension: '.json' });
    if (!record) throw new Error('[improve] NS5 checkpoint disappeared during lookup');
    checkpoints.push(record);
  }
  if (!checkpoints.length) return { status: 'missing' };
  return checkpoints.length === 1 ? { status: 'found', checkpoint: checkpoints[0] } : { status: 'ambiguous', checkpoints };
}

export async function recordNs5ImproveReady(ref: Ns5ImproveCreationRef, evidence: Ns5ImproveReadyEvidence): Promise<Ns5ImproveCheckpoint> {
  const info = await checkpointInfo(ref);
  const { project, moduleName } = ref;
  const record = readyRecord(ref, evidence);
  return withModuleWriter(project, moduleName, async () => {
    const pipelineInfo = canonicalPipelineFileForProject(project, moduleName);
    const pipeline = await readProducerPipeline(pipelineInfo);
    const producer = producerState(ref, pipeline);
    if (producer && (producer.creation.ns5TaskPk !== ref.ns5TaskPk || !producer.evidence
      || JSON.stringify(producer.evidence) !== JSON.stringify(record.evidence))) {
      throw new Error('[improve] NS5 readiness differs from the managed producer');
    }
    const existing = await readReady(info);
    if (existing) {
      if (JSON.stringify(existing) !== JSON.stringify(record)) throw new Error('[improve] NS5 readiness receipt conflicts');
      return existing;
    }
    const oracle = await readJson<{ moduleName: string; finalStatus: string }>({ ...pipelineInfo, shortName: 'finalize-report' });
    if (pipeline?.flowId !== 'agentNewSolution5' || pipeline.moduleName !== moduleName || pipeline.status !== 'complete'
        || pipeline.steps?.finalize80?.status !== 'approved' || pipeline.steps.finalize80.updatedAt !== record.evidence.finalizedAt
        || oracle?.moduleName !== moduleName || oracle.finalStatus !== 'passed'
        || await readCurrentL4ReleaseId(project, moduleName) !== record.evidence.baseId) {
      throw new Error('[improve] NS5 readiness requires verified L4 finalization');
    }
    await writeJson(info, record);
    const stored = await readReady(info);
    if (!stored || JSON.stringify(stored) !== JSON.stringify(record)) throw new Error('[improve] NS5 receipt write could not be verified');
    return stored;
  });
}

export interface Ns5ImproveTaskTerminal {
  task: { PK?: string; owner?: string; status?: string; messageid_created?: string };
  results: readonly string[];
}

export interface Ns5ImproveClaim {
  status: 'reserved' | 'skipped';
  origin: 'automatic';
  selectedIds: string[];
  ns5MessageId: string;
  ns5ActorId?: string;
}

export interface Ns5ImproveCheckpointProgress {
  checkpoint: Ns5ImproveCheckpoint;
  claim: Ns5ImproveClaim | null;
  requestRef: ImproveRequestRef | null;
}

function progressInfos(info: Ns5FileInfo) {
  const folder = `${info.folder}/${info.shortName}`;
  return { claim: { ...info, folder, shortName: 'claim' }, request: { ...info, folder, shortName: 'request' } };
}

function sameImproveRef(a: ImproveRequestRef, b: ImproveRequestRef): boolean {
  return a.project === b.project && a.moduleName === b.moduleName && a.changeId === b.changeId
    && a.requestRevisionId === b.requestRevisionId;
}

async function verifyNs5Request(progress: Ns5ImproveCheckpointProgress, requestRef: ImproveRequestRef): Promise<void> {
  const { checkpoint, claim } = progress;
  if (!requestRef || claim?.status !== 'reserved' || requestRef.project !== checkpoint.creation.project
      || requestRef.moduleName !== checkpoint.creation.moduleName) throw new Error('[improve] NS5 request scope conflicts');
  const binding = await readImproveRequestBinding(requestRef);
  if (!binding || binding.baseRevision !== checkpoint.evidence.baseId || binding.origin !== 'automatic'
      || JSON.stringify([...binding.selectedIds].sort()) !== JSON.stringify(claim.selectedIds)) {
    throw new Error('[improve] NS5 request does not match its automatic reservation');
  }
}

export async function readNs5ImproveProgress(ref: Ns5ImproveCreationRef): Promise<Ns5ImproveCheckpointProgress | null> {
  const info = await checkpointInfo(ref);
  const checkpoint = await readReady(info);
  const infos = progressInfos(info);
  const hasClaim = fileExists(infos.claim);
  const hasRequest = fileExists(infos.request);
  if (!checkpoint) {
    if (hasClaim || hasRequest) throw new Error('[improve] NS5 progress without ready receipt');
    return null;
  }
  const claim = hasClaim ? await readJson<Ns5ImproveClaim>(infos.claim) : null;
  if (hasClaim && (!claim || claim.origin !== 'automatic' || (claim.status !== 'reserved' && claim.status !== 'skipped')
      || typeof claim.ns5MessageId !== 'string' || !claim.ns5MessageId.includes('/')
      || (claim.ns5ActorId !== undefined && (typeof claim.ns5ActorId !== 'string'
        || !claim.ns5ActorId || claim.ns5ActorId.trim() !== claim.ns5ActorId))
      || !Array.isArray(claim.selectedIds) || claim.selectedIds.some(id => typeof id !== 'string' || !id.trim())
      || new Set(claim.selectedIds).size !== claim.selectedIds.length
      || (claim.selectedIds.length === 0) !== (claim.status === 'skipped'))) {
    throw new Error('[improve] NS5 reservation is corrupt');
  }
  const requestRef = hasRequest ? await readJson<ImproveRequestRef>(infos.request) : null;
  const result = { checkpoint, claim, requestRef };
  if (hasRequest) {
    if (!requestRef) throw new Error('[improve] NS5 request binding is corrupt');
    await verifyNs5Request(result, requestRef);
  }
  return result;
}

function observedNs5Message(ref: Ns5ImproveCreationRef, oracleReportPath: string, observed: Ns5ImproveTaskTerminal): string {
  const task = observed?.task;
  const message = task?.messageid_created;
  if (task?.status !== 'done' || task.PK !== ref.ns5TaskPk || typeof message !== 'string' || !message.includes('/')
      || !Array.isArray(observed.results) || !observed.results.every(value => typeof value === 'string')
      || !observed.results.some(value => {
        try {
          const row = JSON.parse(value);
          return row?.moduleName === ref.moduleName && row.completedStep === 'finalize80'
            && Array.isArray(row.artifactPaths) && row.artifactPaths.includes(oracleReportPath);
        } catch { return false; }
      })) throw new Error('[improve] NS5 task completion could not be verified');
  return message;
}

export async function claimNs5ImproveCheckpoint(
  ref: Ns5ImproveCreationRef, observed: Ns5ImproveTaskTerminal,
): Promise<{ claimed: boolean; progress: Ns5ImproveCheckpointProgress }> {
  const info = await checkpointInfo(ref);
  const { project, moduleName } = ref;
  return withModuleWriter(project, moduleName, async () => {
    const prior = await readNs5ImproveProgress(ref);
    if (!prior) throw new Error('[improve] NS5 readiness receipt is missing');
    const ns5MessageId = observedNs5Message(ref, prior.checkpoint.evidence.oracleReportPath, observed);
    const owner = observed.task.owner;
    const ns5ActorId = typeof owner === 'string' && owner && owner.trim() === owner ? owner : undefined;
    const { readNs5ImproveAnalysisCompletion } = await import('/_102035_/l2/solution/improve/analysisProgress.js');
    if (!await readNs5ImproveAnalysisCompletion(ref)) throw new Error('[improve] NS5 analysis completion is required');
    if (prior.claim) {
      if (prior.claim.ns5MessageId !== ns5MessageId) throw new Error('[improve] NS5 task message conflicts');
      if (prior.claim.ns5ActorId && ns5ActorId && prior.claim.ns5ActorId !== ns5ActorId) {
        throw new Error('[improve] NS5 task actor conflicts');
      }
      if (prior.claim.status === 'reserved' && !prior.claim.ns5ActorId && ns5ActorId) {
        const claim = { ...prior.claim, ns5ActorId };
        await writeJson(progressInfos(info).claim, claim);
        const progress = await readNs5ImproveProgress(ref);
        if (!progress || JSON.stringify(progress.claim) !== JSON.stringify(claim)) throw new Error('[improve] NS5 task actor write could not be verified');
        return { claimed: false, progress };
      }
      return { claimed: false, progress: prior };
    }
    if (await readCurrentL4ReleaseId(project, moduleName) !== prior.checkpoint.evidence.baseId) {
      throw new Error('[improve] NS5 creation base changed');
    }
    const artifact = await readImproveStore(project, moduleName);
    const eligible = new Set(improveAutomaticEligibleIds(artifact));
    const selectedIds = artifact.suggestions.filter(suggestion => eligible.has(suggestion.id)
      && suggestion.baseRevision === prior.checkpoint.evidence.baseId).map(suggestion => suggestion.id).sort();
    const claim: Ns5ImproveClaim = { status: selectedIds.length ? 'reserved' : 'skipped', origin: 'automatic', selectedIds, ns5MessageId, ...(ns5ActorId ? { ns5ActorId } : {}) };
    await writeJson(progressInfos(info).claim, claim);
    const progress = await readNs5ImproveProgress(ref);
    if (!progress || JSON.stringify(progress.claim) !== JSON.stringify(claim)) throw new Error('[improve] NS5 reservation write could not be verified');
    return { claimed: claim.status === 'reserved', progress };
  });
}

export async function bindNs5ImproveRequest(ref: Ns5ImproveCreationRef, requestRef: ImproveRequestRef): Promise<Ns5ImproveCheckpointProgress> {
  const info = await checkpointInfo(ref);
  return withModuleWriter(ref.project, ref.moduleName, async () => {
    const progress = await readNs5ImproveProgress(ref);
    if (!progress) throw new Error('[improve] NS5 readiness receipt is missing');
    await verifyNs5Request(progress, requestRef);
    if (progress.requestRef) {
      if (!sameImproveRef(progress.requestRef, requestRef)) throw new Error('[improve] NS5 request binding conflicts');
      return progress;
    }
    const { project, moduleName, changeId, requestRevisionId } = requestRef;
    await writeJson(progressInfos(info).request, { project, moduleName, changeId, requestRevisionId });
    const stored = await readNs5ImproveProgress(ref);
    if (!stored?.requestRef || !sameImproveRef(stored.requestRef, requestRef)) throw new Error('[improve] NS5 request write could not be verified');
    return stored;
  });
}

export async function recordNs5ImproveReadyFromTask(
  scope: Pick<Ns5ImproveCreationRef, 'project' | 'moduleName'>, observed: Ns5ImproveTaskTerminal,
): Promise<Ns5ImproveCheckpoint> {
  scopeFolder(scope);
  const { project, moduleName } = scope;
  const ns5TaskPk = observed?.task?.PK;
  if (typeof ns5TaskPk !== 'string' || !ns5TaskPk.trim()) throw new Error('[improve] NS5 task PK is missing');
  const ref = { project, moduleName, ns5TaskPk };
  const oracleReportPath = `l4/${moduleName}/pipeline/finalize-report.json`;
  observedNs5Message(ref, oracleReportPath, observed);
  const producer = await readNs5ImproveProducerState(ref);
  if (producer) {
    if (producer.creation.ns5TaskPk !== ns5TaskPk || !producer.evidence) throw new Error('[improve] NS5 producer completion is pending or conflicts');
    return recordNs5ImproveReady(ref, producer.evidence);
  }
  const existing = await readNs5ImproveCheckpoint(ref);
  if (existing) return existing;
  const pipeline = await readJson<Ns5PipelineState>(canonicalPipelineFileForProject(project, moduleName));
  const finalizedAt = pipeline?.steps?.finalize80?.updatedAt;
  if (!finalizedAt) throw new Error('[improve] NS5 finalization date is missing');
  const baseId = await readCurrentL4ReleaseId(project, moduleName);
  return recordNs5ImproveReady(ref, { finalizedAt, baseId, oracleReportPath });
}
