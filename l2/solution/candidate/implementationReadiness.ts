/// <mls fileReference="_102035_/l2/solution/candidate/implementationReadiness.ts" enhancement="_blank" />

import { readClose, type CloseDeps, type Pendencies } from '/_102035_/l2/solution/candidate/closePendencies.js';
import { displayPath, readJson as readStoredJson, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import { l4PlanFileInfo, readSealedL4Candidate } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { validateChangeEffort } from '/_102035_/l2/solution/gates/changeEffort/gate.js';
import { implementationCommands, type L4ImplementationRecord } from '/_102035_/l2/solution/candidate/moduleImplementation.js';
import { TOBE_BACKEND_PLAN_FILE, TOBE_FRONTEND_PLAN_FILE, type PlanTask, type PlanTobeFile } from '/_102035_/l2/solution/plan/types.js';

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

/** Tasks of this layer's `tobe_` that are not `failed`. Absent is none. A file that cannot be read throws, with the path. */
async function unfinishedDefTasks(
  project: number, moduleName: string, level: 1 | 2, read: Reader,
): Promise<string[]> {
  const shortName = level === 2 ? TOBE_FRONTEND_PLAN_FILE : TOBE_BACKEND_PLAN_FILE;
  const info = l4PlanFileInfo(project, moduleName, `${shortName}.json`);
  const indexed = Object.values(mls.stor.files).some(file => !!file && file.project === project && Number(file.level) === 4
    && file.status !== 'deleted' && file.folder === moduleName && file.shortName === shortName && file.extension === '.json');
  if (!indexed) return [];
  const value = await read(info);
  const tasks = value && typeof value === 'object' && !Array.isArray(value) ? (value as PlanTobeFile).tasks : undefined;
  if (!Array.isArray(tasks)) throw new Error(`${displayPath(info)} cannot be read`);
  return tasks.filter((task: PlanTask) => !task.failed).map(task => task.item);
}

/**
 * Defs of one layer are finished when its `tobe_` has no task without `failed`. A task still open repeats and names it.
 * A run that has not ended refuses. It answers no pendencies: right after the defs every `.ts` is still to be written.
 */
async function defsFinished(
  project: number, moduleName: string, level: 1 | 2, read: Reader, deps?: ReadinessDeps,
): Promise<ReadinessVerdict> {
  const reading = await readClose(project, moduleName, [level], deps);
  const [refusal] = reading.refusals;
  if (refusal) return { state: refusal.state, reason: refusal.reason };
  const open = await unfinishedDefTasks(project, moduleName, level, read);
  if (open.length) return { state: 'repeat', reason: `l${level}/${moduleName}: ${open.join(', ')}` };
  return { state: 'done', verified: true };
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
  const { agent, command: line } = command;
  const hasFiles = deps?.hasFiles ?? hasLiveFiles;
  if (agent === 'agentDefsL2' && line === `@@agentDefsL2 ${moduleName}`) return defsFinished(project, moduleName, 2, read, deps);
  if (agent === 'agentDefsL1' && (line === `@@agentDefsL1 ${moduleName} /rebuild` || line === `@@agentDefsL1 ${moduleName} /listed`)) {
    return defsFinished(project, moduleName, 1, read, deps);
  }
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
  // L2 `none` has no materialize phase to wait for.
  if (at < 0) return { state: 'done', verified: false };
  const phase = record.phases.find(item => item.name === `runAgents:${at}`);
  if (!phase || phase.status !== 'done') return { state: 'repeat', reason: 'agentMaterializeL2 is not done yet' };
  return { state: 'done', verified: false };
}
