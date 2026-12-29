/// <mls fileReference="_102035_/l2/solution/candidate/implementationReadiness.ts" enhancement="_blank" />

import { readClose, type CloseDeps, type Pendencies } from '/_102035_/l2/solution/candidate/closePendencies.js';
import { readJson as readStoredJson, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import { readSealedL4Candidate } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { validateChangeEffort } from '/_102035_/l2/solution/gates/changeEffort/gate.js';
import { implementationCommands, type L4ImplementationRecord } from '/_102035_/l2/solution/candidate/moduleImplementation.js';

export type ReadinessVerdict =
  /** `pendencies`: of a materialization phase; what is missing does not refuse it. */
  | { state: 'done'; verified: boolean; pendencies?: Pendencies }
  | { state: 'repeat'; reason: string }
  | { state: 'failed'; reason: string };

export interface ReadinessInput {
  project: number;
  moduleName: string;
  record: L4ImplementationRecord;
  index: number;
}

export interface ReadinessDeps extends CloseDeps {
  readJson?: (info: Ns5FileInfo) => Promise<unknown | null>;
  readSealed?: typeof readSealedL4Candidate;
  /** Whether the index holds any live file under `l<level>/<folder>/`. */
  hasFiles?: (project: number, level: 1 | 2, folder: string) => boolean;
}

type Reader = (info: Ns5FileInfo) => Promise<unknown | null>;

function fileOf(project: number, level: 1 | 2 | 4, folder: string, shortName: string): Ns5FileInfo {
  return { project, level, folder, shortName, extension: '.json' };
}

function hasLiveFiles(project: number, level: 1 | 2, folder: string): boolean {
  return Object.values(mls.stor.files).some(file => !!file && file.project === project && file.level === level
    && file.status !== 'deleted' && (file.folder === folder || file.folder.startsWith(`${folder}/`)));
}

/** On layer 1, `pipeline/redoAffected` counts as the defs agent's folder. */
function agentFolderLive(project: number, level: 1 | 2, moduleName: string): boolean {
  const folders = [`${moduleName}/pipeline/agentDefsL${level}`];
  if (level === 1) folders.push(`${moduleName}/pipeline/redoAffected`);
  return folders.some(folder => hasLiveFiles(project, level, folder));
}

/**
 * A layer of a module is finished: `l<level>/<module>/` holds a live file outside `pipeline/`, the Improve notebook
 * aside, and the defs agent of that layer left no folder. It is what says that the layer's tasks were done.
 */
export function moduleLayerFinished(project: number, level: 1 | 2, moduleName: string): boolean {
  return !agentFolderLive(project, level, moduleName) && hasProductFiles(project, level, moduleName);
}

/** The layer has product files and the folder of its defs agent is still there: what was done of it cannot be told. */
export function moduleLayerHalfDone(project: number, level: 1 | 2, moduleName: string): boolean {
  return agentFolderLive(project, level, moduleName) && hasProductFiles(project, level, moduleName);
}

function hasProductFiles(project: number, level: 1 | 2, moduleName: string): boolean {
  const pipeline = `${moduleName}/pipeline`;
  return Object.values(mls.stor.files).some(file => !!file && file.project === project && file.level === level
    && file.status !== 'deleted' && (file.folder === moduleName || file.folder.startsWith(`${moduleName}/`))
    && file.folder !== pipeline && !file.folder.startsWith(`${pipeline}/`)
    && !(file.folder === moduleName && file.shortName === 'improve' && file.extension === '.defs.ts'));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' && value ? value : 'failed';
}

/** `null` when `raw` is at or after the application's `acceptedAt`. */
function writtenAfter(file: string, raw: unknown, acceptedAt: string): ReadinessVerdict | null {
  if (typeof raw !== 'string' || !raw || Number.isNaN(Date.parse(raw))) {
    return { state: 'failed', reason: `stale: ${file} has no date` };
  }
  if (Date.parse(raw) < Date.parse(acceptedAt)) {
    return {
      state: 'failed',
      reason: `stale: ${file} written ${raw} before the application ${acceptedAt}; the phase did not run or failed before writing`,
    };
  }
  return null;
}

export async function effortCommandsOfL2Master(
  project: number,
  moduleName: string,
  record: L4ImplementationRecord,
  deps?: ReadinessDeps,
): Promise<string[]> {
  const read = deps?.readJson ?? readStoredJson;
  const value = await read(fileOf(
    project, 4,
    `${moduleName}/pipeline/changes/${record.changeId}/revisions/${record.revisionId}/l4/pool/l4`,
    'changeEffort',
  ));
  const checked = validateChangeEffort(value);
  if (!checked.ok || checked.file.module !== moduleName) return [];
  const commands: string[] = [];
  for (const row of checked.file.perItem) {
    for (const answer of row.answers) {
      if (answer.master.kind !== 'l2') continue;
      for (const agent of answer.runAgents) commands.push(agent.command);
    }
  }
  return commands;
}

export async function implementationReadiness(input: ReadinessInput, deps?: ReadinessDeps): Promise<ReadinessVerdict> {
  const { project, moduleName, record, index } = input;
  if (record.commandList !== 2 || record.initial) return { state: 'done', verified: false };
  if (Number.isNaN(Date.parse(record.acceptedAt))) return { state: 'failed', reason: 'stale: acceptedAt' };
  const command = implementationCommands(record, project, moduleName)[index];
  if (!command) return { state: 'failed', reason: 'implementation.invalid_phase' };
  const read = deps?.readJson ?? readStoredJson;
  const readSealed = deps?.readSealed ?? readSealedL4Candidate;
  const { agent, command: line } = command;
  const acceptedAt = record.acceptedAt;
  const hasFiles = deps?.hasFiles ?? hasLiveFiles;
  // An agent removes its folder in `pipeline/` only when it finished whole. Nothing there proves it ran: not verified.
  const unlessCleaned = (level: 1 | 2, owner: string, judge: () => Promise<ReadinessVerdict>): Promise<ReadinessVerdict> =>
    hasFiles(project, level, `${moduleName}/pipeline/${owner}`) ? judge() : Promise.resolve({ state: 'done', verified: false });
  if (agent === 'agentDefsL2' && line === `@@agentDefsL2 ${moduleName}`) return unlessCleaned(2, 'agentDefsL2', () => defsL2(project, moduleName, record, read, readSealed, acceptedAt));
  if (agent === 'agentDefsL1' && line === `@@agentDefsL1 ${moduleName} /redoAffected`) return redoAffected(project, moduleName, read, hasFiles, deps);
  // Materialization: with the run folder there the task did not reach its end; without it the code answers.
  const materialized = async (level: 1 | 2): Promise<ReadinessVerdict> => {
    const folder = `${moduleName}/pipeline/agentMaterializeL${level}`;
    if (hasFiles(project, level, folder)) return { state: 'repeat', reason: `l${level}/${folder}/ is still there: it is generating or it stopped; run ${line}` };
    const reading = await readClose(project, moduleName, [level], deps);
    const [refusal] = reading.refusals;
    if (refusal) return { state: refusal.state, reason: refusal.reason };
    // Complete code does not prove that a run happened after this application.
    return { state: 'done', verified: false, pendencies: { pending: reading.pending, lines: reading.lines } };
  };
  if (agent === 'agentMaterializeL1' && line === `@@agentMaterializeL1 ${JSON.stringify({ scope: moduleName })}`) return materialized(1);
  if (agent === 'agentMaterializeL2' && line === `@@agentMaterializeL2 ${moduleName}`) return materialized(2);
  return mergedAgent(project, moduleName, record, line, deps);
}

async function defsL2(
  project: number,
  moduleName: string,
  record: L4ImplementationRecord,
  read: Reader,
  readSealed: typeof readSealedL4Candidate,
  acceptedAt: string,
): Promise<ReadinessVerdict> {
  const folder = `${moduleName}/pipeline/agentDefsL2`;
  const pipeline = await read(fileOf(project, 2, folder, 'pipeline'));
  if (!isRecord(pipeline)) return { state: 'repeat', reason: 'agentDefsL2 pipeline is missing' };
  const stale = writtenAfter('pipeline.json', pipeline.updatedAt, acceptedAt);
  if (stale) return stale;
  const step = isRecord(pipeline.steps) && isRecord(pipeline.steps.finalize80) ? pipeline.steps.finalize80 : undefined;
  const status = pipeline.status;
  if (status === 'inProgress' || status === 'awaitingStep') return { state: 'repeat', reason: String(status) };
  if (status === 'failed' || step?.status === 'failed') {
    return { state: 'failed', reason: text(pipeline.diagnostic ?? step?.diagnostic) };
  }
  if (status !== 'complete' || step?.status !== 'approved') return { state: 'repeat', reason: 'agentDefsL2 is not approved' };
  const sealed = await readSealed(project, moduleName, record.changeId, record.revisionId);
  if (!sealed) return { state: 'failed', reason: 'implementation.revision_missing' };
  const inputJson = await read(fileOf(project, 2, folder, 'input'));
  const sources = isRecord(inputJson) && Array.isArray(inputJson.sources) ? inputJson.sources : [];
  const prefix = `l4/${moduleName}/`;
  const pool = `${prefix}pool/`;
  const seen = new Set<string>();
  for (const source of sources) {
    if (!isRecord(source) || typeof source.path !== 'string') return { state: 'failed', reason: 'l4_stale_defs: source' };
    if (source.path.startsWith(pool)) continue;
    if (!source.path.startsWith(prefix)) return { state: 'failed', reason: `l4_stale_defs: ${source.path}` };
    const key = source.path.slice(prefix.length);
    if (sealed.manifest.files[key] !== source.sha256) return { state: 'failed', reason: `l4_stale_defs: ${source.path}` };
    seen.add(key);
  }
  for (const key of Object.keys(sealed.manifest.files)) {
    if (!seen.has(key)) return { state: 'failed', reason: `l4_stale_defs: ${key}` };
  }
  return { state: 'done', verified: true };
}

/** A file under `pipeline/redoAffected` means the command has not finished. Without the folder, layer 1 answers, as materialization does. */
async function redoAffected(
  project: number,
  moduleName: string,
  read: Reader,
  hasFiles: (project: number, level: 1 | 2, folder: string) => boolean,
  deps?: ReadinessDeps,
): Promise<ReadinessVerdict> {
  const folder = `${moduleName}/pipeline/redoAffected`;
  if (hasFiles(project, 1, folder)) {
    const run = await read(fileOf(project, 1, folder, 'run'));
    // `missing` is the list of what the command could not do, each with its name and cause.
    const missing = (isRecord(run) && Array.isArray(run.missing) ? run.missing : [])
      .filter(isRecord).map(item => `${String(item.name ?? '')}: ${String(item.cause ?? '')}`);
    const detail = missing.length ? `; missing ${missing.join('; ')}` : '';
    return { state: 'repeat', reason: `l1/${folder}/ is still there${detail}` };
  }
  const reading = await readClose(project, moduleName, [1], deps);
  const [refusal] = reading.refusals;
  if (refusal) return { state: refusal.state, reason: refusal.reason };
  // No `pendencies`: a `.ts` not written yet is of the next phase.
  return { state: 'done', verified: false };
}

async function mergedAgent(
  project: number,
  moduleName: string,
  record: L4ImplementationRecord,
  line: string,
  deps?: ReadinessDeps,
): Promise<ReadinessVerdict> {
  const fromEffort = await effortCommandsOfL2Master(project, moduleName, record, deps);
  const listed = record.merged.runAgents.some(agent => agent.command === line);
  if (!fromEffort.includes(line) || !listed) return { state: 'failed', reason: 'review.implementation.error.missingCommand' };
  const commands = implementationCommands(record, project, moduleName);
  const at = commands.findIndex(item => item.agent === 'agentMaterializeL2');
  const phase = record.phases.find(item => item.name === `runAgents:${at}`);
  if (!phase || phase.status !== 'done') return { state: 'repeat', reason: 'agentMaterializeL2 is not done yet' };
  return { state: 'done', verified: false };
}
