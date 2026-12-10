/// <mls fileReference="_102035_/l2/solution/improve/initialCheckpoint.ts" enhancement="_blank"/>
import { canonicalPipelineFileForProject, fileExists, readJson, writeJson, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import { readCurrentL4ReleaseId, withModuleWriter } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import type { Ns5PipelineState } from '/_102035_/l2/solution/types.js';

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

async function checkpointInfo(ref: Ns5ImproveCreationRef): Promise<Ns5FileInfo> {
  const folder = scopeFolder(ref);
  if (typeof ref.ns5TaskPk !== 'string' || !ref.ns5TaskPk || ref.ns5TaskPk.trim() !== ref.ns5TaskPk) {
    throw new Error('[improve] invalid NS5 task PK');
  }
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ref.ns5TaskPk));
  const hex = Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, '0')).join('');
  return { project: ref.project, level: 4, folder, shortName: `ns5-${hex}`, extension: '.json' };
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
    const existing = await readReady(info);
    if (existing) {
      if (JSON.stringify(existing) !== JSON.stringify(record)) throw new Error('[improve] NS5 readiness receipt conflicts');
      return existing;
    }
    const pipelineInfo = canonicalPipelineFileForProject(project, moduleName);
    const [pipeline, oracle] = await Promise.all([
      readJson<Ns5PipelineState>(pipelineInfo),
      readJson<{ moduleName: string; finalStatus: string }>({ ...pipelineInfo, shortName: 'finalize-report' }),
    ]);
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
