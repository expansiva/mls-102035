/// <mls fileReference="_102035_/l2/newRelease/widgets/pending/pendingModel.ts" enhancement="_blank" />

import type {
  ModuleLog,
  ModuleLogLayer,
  ModuleLogLine,
  ModuleLogTodo,
} from '../../../solution/log/types.js';

/** A log the screen already read. Absence and a file that cannot be read stay distinct. */
export type PendingLogSource =
  | { status: 'absent' }
  | { status: 'unreadable'; path: string }
  | { status: 'ok'; log: ModuleLog };

/**
 * What the screen knows about the task named by a `running` entry.
 * `unknown` means the task could not be read: the row stays "generating", with that fact marked.
 */
export type PendingTaskState = 'running' | 'ended' | 'unknown';

export interface PresentPendingInput {
  logs: Record<ModuleLogLayer, PendingLogSource>;
  /** Missing `taskId` is `unknown`. */
  tasks?: Readonly<Record<string, PendingTaskState>>;
}

/** What the row asks the person to do. Only `retry` has a button, and equal commands share one. */
export type PendingAction = 'retry' | 'askAgain' | 'adjustRequest' | 'ourDefect';

export interface PendingLineRow {
  kind: 'line';
  id: string;
  layer: ModuleLogLayer;
  type: 'abend' | 'error' | 'warning';
  what: string;
  where: string;
  why: string;
  action: PendingAction;
  command?: string;
  agent: string;
  item: string;
}

/** A `running` entry whose task is still going, or whose task could not be read. */
export interface PendingRunningRow {
  kind: 'running';
  id: string;
  layer: ModuleLogLayer;
  agent: string;
  taskId: string;
  startedAt: string;
  command: string;
  unverified: boolean;
}

/** A `running` entry whose task has already ended. The screen shows it as a fall. */
export interface PendingOrphanRow {
  kind: 'orphan';
  id: string;
  layer: ModuleLogLayer;
  type: 'abend';
  agent: string;
  taskId: string;
  startedAt: string;
  action: PendingAction;
  command?: string;
}

/** A log file that exists and could not be read. Never folded into "nothing open". */
export interface PendingReadErrorRow {
  kind: 'readError';
  id: string;
  layer: ModuleLogLayer;
  path: string;
}

export type PendingRow = PendingLineRow | PendingRunningRow | PendingOrphanRow | PendingReadErrorRow;

export interface PendingRetryGroup {
  command: string;
  rowIds: string[];
}

/**
 * What the module header may say. Copy lives in i18n.
 * No log hides the header. A file that cannot be read wins over a live run.
 * A live run wins over the count. Otherwise the count is zero, one, or many.
 */
export type PendingHeaderDecision =
  | { kind: 'none' }
  | { kind: 'unreadable' }
  | { kind: 'generating' }
  | { kind: 'zero' }
  | { kind: 'one' }
  | { kind: 'many'; count: number };

export interface PendingView {
  /** False when the three files are absent. The header decision is then `none`. */
  hasLog: boolean;
  /** True when every readable log is open with nothing in it, and nothing failed to read. */
  empty: boolean;
  /** `error`, `abend` and orphan runs. `warning` and a live run do not count. */
  count: number;
  rows: PendingRow[];
  retryGroups: PendingRetryGroup[];
  /** A live run, or a run whose task could not be read. */
  generating: boolean;
  header: PendingHeaderDecision;
}

const LAYERS: readonly ModuleLogLayer[] = ['l4', 'l2', 'l1'];

const BAND: Record<Exclude<PendingRow['kind'], 'line'> | PendingLineRow['type'], number> = {
  readError: 0,
  running: 1,
  orphan: 2,
  abend: 2,
  error: 3,
  warning: 4,
};

export function presentPending(input: PresentPendingInput): PendingView {
  const tasks = input.tasks ?? {};
  const rows: PendingRow[] = [];
  let hasLog = false;
  let sawContent = false;

  for (const layer of LAYERS) {
    const source = input.logs[layer];
    if (source.status === 'absent') continue;
    hasLog = true;
    if (source.status === 'unreadable') {
      rows.push({ kind: 'readError', id: `read:${layer}`, layer, path: source.path });
      continue;
    }
    const log = source.log;
    for (const run of log.running) {
      const state = tasks[run.taskId] ?? 'unknown';
      const id = `running:${layer}:${run.agent}:${run.taskId}`;
      if (state === 'ended') {
        sawContent = true;
        const command = run.command.trim();
        rows.push({
          kind: 'orphan',
          id,
          layer,
          type: 'abend',
          agent: run.agent,
          taskId: run.taskId,
          startedAt: run.startedAt,
          action: command ? 'retry' : 'askAgain',
          ...(command ? { command } : {}),
        });
      } else {
        rows.push({
          kind: 'running',
          id,
          layer,
          agent: run.agent,
          taskId: run.taskId,
          startedAt: run.startedAt,
          command: run.command,
          unverified: state === 'unknown',
        });
      }
    }
    for (const line of log.lines) {
      sawContent = true;
      rows.push(lineRow(layer, line));
    }
  }

  rows.sort((left, right) => band(left) - band(right) || layerIndex(left.layer) - layerIndex(right.layer));

  const count = rows.reduce((total, row) => total + (countsAsPending(row) ? 1 : 0), 0);
  const unreadable = rows.some(row => row.kind === 'readError');
  const generating = rows.some(row => row.kind === 'running');
  const view = {
    hasLog,
    empty: hasLog && !unreadable && !sawContent && !generating,
    count,
    rows,
    retryGroups: retryGroups(rows),
    generating,
  };

  return { ...view, header: pendingHeaderDecision(view) };
}

/** Header priority: no log, then unreadable, then generating, then count 0 / 1 / N. */
export function pendingHeaderDecision(
  view: Pick<PendingView, 'hasLog' | 'generating' | 'count' | 'rows'>,
): PendingHeaderDecision {
  if (!view.hasLog) return { kind: 'none' };
  if (view.rows.some(row => row.kind === 'readError')) return { kind: 'unreadable' };
  if (view.generating) return { kind: 'generating' };
  if (view.count <= 0) return { kind: 'zero' };
  if (view.count === 1) return { kind: 'one' };
  return { kind: 'many', count: view.count };
}

function lineRow(layer: ModuleLogLayer, line: ModuleLogLine): PendingLineRow {
  const command = line.todo === 'again' ? line.command?.trim() ?? '' : '';
  return {
    kind: 'line',
    id: `${layer}:${line.id}`,
    layer,
    type: line.type,
    what: line.what,
    where: line.where,
    why: line.why,
    action: actionOf(line.todo, command),
    ...(command ? { command } : {}),
    agent: line.agent,
    item: line.item,
  };
}

function actionOf(todo: ModuleLogTodo, command: string): PendingAction {
  if (todo === 'l4') return 'adjustRequest';
  if (todo === 'generator') return 'ourDefect';
  return command ? 'retry' : 'askAgain';
}

function countsAsPending(row: PendingRow): boolean {
  return row.kind === 'orphan' || (row.kind === 'line' && row.type !== 'warning');
}

function band(row: PendingRow): number {
  if (row.kind === 'line') return BAND[row.type];
  return BAND[row.kind];
}

function layerIndex(layer: ModuleLogLayer): number {
  return LAYERS.indexOf(layer);
}

function retryGroups(rows: readonly PendingRow[]): PendingRetryGroup[] {
  const groups = new Map<string, string[]>();
  for (const row of rows) {
    if ((row.kind !== 'line' && row.kind !== 'orphan') || row.action !== 'retry' || !row.command) continue;
    const ids = groups.get(row.command) ?? [];
    ids.push(row.id);
    groups.set(row.command, ids);
  }
  return [...groups.entries()].map(([command, rowIds]) => ({ command, rowIds }));
}
