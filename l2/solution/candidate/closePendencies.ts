/// <mls fileReference="_102035_/l2/solution/candidate/closePendencies.ts" enhancement="_blank" />

/**
 * What the close of a module (`/implemented /confirm` and the screen) finds in each layer: what still refuses it
 * (a run that has not ended, no defs) and what stays pending. A missing part refuses nothing: the lines of the logs
 * count it, and one no log tells becomes an `error` line in the L4 log.
 * `recordClose` writes the log, so it must not be called from inside `withModuleWriter`.
 */

import { moduleGaps as l1Gaps, type ModuleGap } from '/_102021_/l2/helpers/moduleGaps.js';
import { moduleGaps as l2Gaps } from '/_102020_/l2/helpers/moduleGaps.js';
import { readDefsJson } from '/_102035_/l2/solution/fs.js';
import { readLog, replaceLogLines, type ModuleLogEntry } from '/_102035_/l2/solution/log/store.js';
import type { ModuleLog, ModuleLogLayer, ModuleLogLine } from '/_102035_/l2/solution/log/types.js';
import type { Ns5ModuleArtifact } from '/_102035_/l2/solution/types.js';

export type CloseLevel = 1 | 2;

export interface CloseDeps {
  /** What the layer that owns the code says it still lacks. */
  moduleGaps?: (project: number, level: CloseLevel, moduleName: string) => Promise<ModuleGap[] | null>;
  readLog?: typeof readLog;
}

export interface Pendencies {
  /** `error` and `abend` lines: the logs and what the close adds to them. */
  pending: number;
  lines: ModuleLogLine[];
}

export interface CloseRefusal {
  level: CloseLevel;
  state: 'repeat' | 'failed';
  reason: string;
}

export interface CloseReading extends Pendencies {
  refusals: CloseRefusal[];
  /** Per layer that has defs: what no log tells. */
  unlogged: Array<{ level: CloseLevel; entries: ModuleLogEntry[] }>;
}

/** The author of the lines the close writes, one per layer: each close replaces its own. */
const closeAgent = (level: CloseLevel): string => `closeCheckL${level}`;

const WHAT: Readonly<Record<'en' | 'pt' | 'es', (names: string) => string>> = {
  en: names => `Left incomplete: ${names}.`,
  pt: names => `Ficou incompleto: ${names}.`,
  es: names => `Quedó incompleto: ${names}.`,
};

async function askGaps(project: number, level: CloseLevel, moduleName: string, deps: CloseDeps): Promise<ModuleGap[] | null> {
  const ask = deps.moduleGaps
    ?? ((asked: number, layer: CloseLevel, name: string) => (layer === 1 ? l1Gaps : l2Gaps)({ project: asked, module: name }));
  try {
    return await ask(project, level, moduleName);
  } catch (error) {
    throw new Error(`l${level}/${moduleName}/: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
}

async function languageOf(project: number, moduleName: string): Promise<keyof typeof WHAT> {
  const info = { project, level: 4 as const, folder: moduleName, shortName: 'module', extension: '.defs.ts' };
  let language = '';
  try {
    language = (await readDefsJson<Ns5ModuleArtifact>(info))?.userLanguage ?? '';
  } catch (error) {
    console.warn(`[closePendencies] ${moduleName}/module.defs.ts could not be read; the line goes in English.`, error);
  }
  const tag = language.trim().toLowerCase().split('-')[0];
  return tag === 'pt' || tag === 'es' ? tag : 'en';
}

async function entriesOf(
  project: number, level: CloseLevel, moduleName: string, gaps: ModuleGap[],
): Promise<ModuleLogEntry[]> {
  if (!gaps.length) return [];
  const what = WHAT[await languageOf(project, moduleName)];
  const byItem = new Map<string, ModuleGap[]>();
  for (const gap of gaps) {
    byItem.set(gap.item, [...byItem.get(gap.item) ?? [], gap]);
  }
  return [...byItem].map(([item, rows]) => ({
    type: 'error', agent: closeAgent(level), item, what: what(rows.map(gap => gap.name).join(', ')), where: rows[0].path,
    why: rows.map(gap => `${gap.name}: ${gap.reason}`).join('\n'), todo: 'generator',
  }));
}

export const openLines = (logs: ReadonlyArray<ModuleLog | null>): ModuleLogLine[] =>
  logs.flatMap(log => log?.lines.filter(line => line.type !== 'warning') ?? []);

/** Reads only. A log or an answer that cannot be read throws, with the path. */
export async function readClose(
  project: number, moduleName: string, levels: readonly CloseLevel[], deps: CloseDeps = {},
): Promise<CloseReading> {
  const read = deps.readLog ?? readLog;
  const logs = new Map<ModuleLogLayer, ModuleLog | null>();
  for (const layer of ['l4', 'l2', 'l1'] as const) logs.set(layer, await read(project, moduleName, layer));
  const own = new Set(levels.map(closeAgent));
  const written = openLines([...logs.values()]).filter(line => !own.has(line.agent));
  const refusals: CloseRefusal[] = [];
  const unlogged: CloseReading['unlogged'] = [];
  for (const level of levels) {
    for (const run of logs.get(`l${level}`)?.running ?? []) {
      const again = run.command ? `run ${run.command}` : 'sending the command again is not enough';
      refusals.push({ level, state: 'repeat', reason: `l${level} of ${moduleName}: ${run.agent} (task ${run.taskId}) is generating or stopped; ${again}` });
    }
    const gaps = await askGaps(project, level, moduleName, deps);
    if (gaps === null) {
      refusals.push({ level, state: 'failed', reason: `l${level}/${moduleName}/ has no defs` });
      continue;
    }
    const told = [...openLines([logs.get('l4') ?? null]), ...openLines([logs.get(`l${level}`) ?? null])]
      .filter(line => !own.has(line.agent));
    const silent = gaps.filter(gap => !told.some(line => line.item === gap.item));
    unlogged.push({ level, entries: await entriesOf(project, level, moduleName, silent) });
  }
  const at = new Date().toISOString();
  const added = unlogged.flatMap(row => row.entries.map(entry => ({ ...entry, id: `${entry.agent}:${entry.item}`, at })));
  const lines = [...written, ...added];
  return { refusals, unlogged, pending: lines.length, lines };
}

/** Writes in the L4 log what no log tells, in place of what an earlier close wrote of the same layer. */
export async function recordClose(
  project: number, moduleName: string, levels: readonly CloseLevel[], deps: CloseDeps = {},
): Promise<Pendencies> {
  const reading = await readClose(project, moduleName, levels, deps);
  for (const { level, entries } of reading.unlogged) {
    await replaceLogLines(project, moduleName, 'l4', closeAgent(level), '', entries);
  }
  return { pending: reading.pending, lines: reading.lines };
}
