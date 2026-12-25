/// <mls fileReference="_102035_/l2/solution/log/store.ts" enhancement="_blank"/>

/**
 * Reading and writing of the three module logs, all in `l4/<module>/`: `log.json`, `log_l2.json` and `log_l1.json`.
 *
 * Every write takes `withModuleWriter` and rereads under that lock, so parallel steps do not lose lines; for the
 * same reason these functions must not be called from inside `withModuleWriter`.
 * `readLog` returns null for a missing file. A file that is unreadable or has another schemaVersion, moduleName
 * or layer throws and is not rewritten.
 * Paths ignore `setModuleRoot`.
 *
 * `what`, `where`, `why` and `command` never carry a secret, personal data or a piece of a model request.
 */

import { withModuleWriter } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import {
  displayPath,
  fileExists,
  readDefsJson,
  readSourceText,
  writeSourceText,
  type Ns5FileInfo,
} from '/_102035_/l2/solution/fs.js';
import {
  MODULE_LOG_SCHEMA_VERSION,
  type ModuleLog,
  type ModuleLogLayer,
  type ModuleLogLine,
  type ModuleLogLineType,
  type ModuleLogRunning,
} from '/_102035_/l2/solution/log/types.js';
import type { Ns5ModuleArtifact } from '/_102035_/l2/solution/types.js';

const FILE_NAMES: Record<ModuleLogLayer, string> = { l4: 'log', l2: 'log_l2', l1: 'log_l1' };
const SEVERITY: Record<ModuleLogLineType, number> = { warning: 0, error: 1, abend: 2 };

/** Item of the `abend` line: a run that stopped is of no page, table or register. */
export const MODULE_LOG_RUN_ITEM = 'run';

interface AbendTexts {
  what: string;
  why: (run: ModuleLogRunning) => string;
}

const ABEND_TEXTS: Readonly<Record<'en' | 'pt' | 'es', AbendTexts>> = {
  en: {
    what: 'A run stopped before it finished.',
    why: run => `Task ${run.taskId}, started at ${run.startedAt}, did not close.`,
  },
  pt: {
    what: 'Uma execução parou antes de terminar.',
    why: run => `A tarefa ${run.taskId}, iniciada em ${run.startedAt}, não foi encerrada.`,
  },
  es: {
    what: 'Una ejecución se detuvo antes de terminar.',
    why: run => `La tarea ${run.taskId}, iniciada en ${run.startedAt}, no se cerró.`,
  },
};

/** A line as the caller gives it; `id` and `at` are written here. */
export type ModuleLogEntry = Omit<ModuleLogLine, 'id' | 'at'>;

export interface OpenLogInput {
  project: number;
  moduleName: string;
  layer: ModuleLogLayer;
  agent: string;
  command: string;
  taskId: string;
  /** Items whose lines of this agent leave: the ones to be redone and the ones the plan no longer has. */
  clear: 'all' | string[];
  /** Agents of the same layer whose lines and `running` leave: only who deletes the whole layer. */
  otherAgents?: string[];
}

export function moduleLogFile(project: number, moduleName: string, layer: ModuleLogLayer): Ns5FileInfo {
  return { project, level: 4, folder: moduleName, shortName: FILE_NAMES[layer], extension: '.json' };
}

export async function readLog(project: number, moduleName: string, layer: ModuleLogLayer): Promise<ModuleLog | null> {
  const info = moduleLogFile(project, moduleName, layer);
  if (!fileExists(info)) return null;
  const source = await readSourceText(info);
  // A file with nothing in it holds no line to lose: it reads as absent, and the next write replaces it.
  if (!source.trim()) {
    console.warn(`[moduleLog] log file is blank, read as absent: ${displayPath(info)}`);
    return null;
  }
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch (error) {
    throw new Error(`[moduleLog] log file is unreadable: ${displayPath(info)}`, { cause: error });
  }
  return assertStoredLog(value, moduleName, layer, displayPath(info));
}

/**
 * Starts a run: removes the lines named by `clear` and writes the `running` entry.
 * An entry another agent left open in another task becomes an `abend` line, added after the cleaning. The one
 * the starting agent itself left is only removed, with the `abend` another agent may have recorded of it: it is
 * running again, whatever the `clear`.
 */
export async function openLog(input: OpenLogInput): Promise<ModuleLog> {
  const { project, moduleName, layer, agent, command, taskId, clear } = input;
  const others = new Set(input.otherAgents ?? []);
  return updateLog(project, moduleName, layer, async log => {
    const at = new Date().toISOString();
    const kept = log.lines.filter(line => !others.has(line.agent) && !(line.agent === agent
      && (clear === 'all' || line.item === MODULE_LOG_RUN_ITEM || clear.includes(line.item))));
    const running = log.running.filter(run => !others.has(run.agent));
    const where = displayPath(moduleLogFile(project, moduleName, layer));
    const stopped = running.filter(run => run.taskId !== taskId && run.agent !== agent);
    const texts = stopped.length ? await abendTexts(project, moduleName) : ABEND_TEXTS.en;
    const abends = stopped.map(run => abendLine(run, texts, where, at));
    return {
      ...log,
      running: [
        ...running.filter(run => run.taskId === taskId && run.agent !== agent),
        { agent, command, taskId, startedAt: at },
      ],
      lines: putLines(kept, abends),
    };
  });
}

/**
 * Writes lines. A line replaces the stored one of the same agent and item; two of them in the same call become
 * one, with both `why`.
 * `what`, `where`, `why` and `command` never carry a secret, personal data or a piece of a model request.
 */
export async function addLogLines(
  project: number, moduleName: string, layer: ModuleLogLayer, entries: ModuleLogEntry[],
): Promise<ModuleLog> {
  return updateLog(project, moduleName, layer, log => {
    const at = new Date().toISOString();
    const merged = new Map<string, ModuleLogLine>();
    for (const entry of entries) {
      const line: ModuleLogLine = { ...entry, id: lineId(entry.agent, entry.item), at };
      const previous = merged.get(line.id);
      merged.set(line.id, previous ? joinLines(previous, line) : line);
    }
    return { ...log, lines: putLines(log.lines, [...merged.values()]) };
  });
}

/**
 * The lines of `agent` whose item starts with `prefix` become `entries`: what is no longer true leaves, without
 * a run to open. Nothing is written when there is no such line and none comes.
 */
export async function replaceLogLines(
  project: number, moduleName: string, layer: ModuleLogLayer, agent: string, prefix: string, entries: ModuleLogEntry[],
): Promise<void> {
  const replaced = (line: ModuleLogLine): boolean => line.agent === agent && line.item.startsWith(prefix);
  if (!entries.length && !(await readLog(project, moduleName, layer))?.lines.some(replaced)) return;
  await updateLog(project, moduleName, layer, log => ({ ...log, lines: log.lines.filter(line => !replaced(line)) }));
  if (entries.length) await addLogLines(project, moduleName, layer, entries);
}

/** Ends the run of this task. The lines stay. */
export async function closeLog(
  project: number, moduleName: string, layer: ModuleLogLayer, taskId: string,
): Promise<ModuleLog> {
  return updateLog(project, moduleName, layer, log => (
    { ...log, running: log.running.filter(run => run.taskId !== taskId) }
  ));
}

/** What is pending: `error` and `abend`. A missing log counts nothing. */
export function logPendingCount(logs: ReadonlyArray<ModuleLog | null>): number {
  return logs.reduce((total, log) => total + (log?.lines.filter(line => line.type !== 'warning').length ?? 0), 0);
}

async function updateLog(
  project: number, moduleName: string, layer: ModuleLogLayer, change: (log: ModuleLog) => ModuleLog | Promise<ModuleLog>,
): Promise<ModuleLog> {
  return withModuleWriter(project, moduleName, async () => {
    const current = await readLog(project, moduleName, layer)
      ?? { schemaVersion: MODULE_LOG_SCHEMA_VERSION, moduleName, layer, running: [], lines: [] };
    const next = await change(current);
    const info = moduleLogFile(project, moduleName, layer);
    const source = `${JSON.stringify(next, null, 2)}\n`;
    await writeSourceText(info, source);
    if (await readSourceText(info) !== source) throw new Error(`[moduleLog] log write could not be verified: ${displayPath(info)}`);
    return next;
  });
}

function lineId(agent: string, item: string): string {
  return `${agent}:${item}`;
}

/** The stored lines with the new ones in place of those of the same id. */
function putLines(lines: ModuleLogLine[], added: ModuleLogLine[]): ModuleLogLine[] {
  const ids = new Set(added.map(line => line.id));
  return [...lines.filter(line => !ids.has(line.id)), ...added];
}

/** The worse of the two gives the line; no `why` and no `blockedBy` is lost. */
function joinLines(first: ModuleLogLine, second: ModuleLogLine): ModuleLogLine {
  const worse = SEVERITY[second.type] > SEVERITY[first.type] ? second : first;
  const blockedBy = [...new Set([...first.blockedBy ?? [], ...second.blockedBy ?? []])];
  return {
    ...worse,
    why: first.why === second.why ? first.why : `${first.why}\n${second.why}`,
    ...(blockedBy.length ? { blockedBy } : {}),
  };
}

/** In the language of the module; English when it has none or cannot be read. */
async function abendTexts(project: number, moduleName: string): Promise<AbendTexts> {
  const info: Ns5FileInfo = { project, level: 4, folder: moduleName, shortName: 'module', extension: '.defs.ts' };
  let language = '';
  try {
    language = (await readDefsJson<Ns5ModuleArtifact>(info))?.userLanguage ?? '';
  } catch (error) {
    console.warn(`[moduleLog] ${displayPath(info)} could not be read; the abend line goes in English.`, error);
  }
  const tag = language.trim().toLowerCase().split('-')[0];
  return tag === 'pt' || tag === 'es' ? ABEND_TEXTS[tag] : ABEND_TEXTS.en;
}

function abendLine(run: ModuleLogRunning, texts: AbendTexts, where: string, at: string): ModuleLogLine {
  return {
    id: lineId(run.agent, MODULE_LOG_RUN_ITEM),
    type: 'abend',
    agent: run.agent,
    item: MODULE_LOG_RUN_ITEM,
    what: texts.what,
    where,
    why: texts.why(run),
    todo: 'again',
    // An empty command says that sending it again is not enough: the line offers none.
    ...(run.command ? { command: run.command } : {}),
    at,
  };
}

function assertStoredLog(value: unknown, moduleName: string, layer: ModuleLogLayer, path: string): ModuleLog {
  const log = value as Partial<ModuleLog> | null;
  if (log?.schemaVersion !== MODULE_LOG_SCHEMA_VERSION) throw new Error(`[moduleLog] log schemaVersion does not match: ${path}`);
  if (log.moduleName !== moduleName) throw new Error(`[moduleLog] log moduleName does not match: ${path}`);
  const isObject = (item: unknown): boolean => !!item && typeof item === 'object';
  if (log.layer !== layer || !Array.isArray(log.running) || !log.running.every(isObject)
    || !Array.isArray(log.lines) || !log.lines.every(isObject)) {
    throw new Error(`[moduleLog] log file is partial: ${path}`);
  }
  return log as ModuleLog;
}
