/// <mls fileReference="_102035_/l2/solution/log/types.ts" enhancement="_blank"/>

/**
 * The logs of a module, one per layer, all three in `l4/<module>/`: `log.json` (L4), `log_l2.json` and
 * `log_l1.json`. They stay out of what is published without a login. Each holds only what is open now; with
 * both lists empty, nothing is open.
 */

export const MODULE_LOG_SCHEMA_VERSION = '2026-12-25-log-v1' as const;

export type ModuleLogLayer = 'l4' | 'l2' | 'l1';

/** `warning` does not count as pending; `error` and `abend` do. */
export type ModuleLogLineType = 'warning' | 'error' | 'abend';

/** `again`: ask again; `l4`: change the L4; `generator`: the defect is ours. */
export type ModuleLogTodo = 'again' | 'l4' | 'generator';

/** A run that has started and has not closed yet. */
export interface ModuleLogRunning {
  agent: string;
  command: string;
  /** The task that is generating: tells whether it has already ended. */
  taskId: string;
  startedAt: string;
}

export interface ModuleLogLine {
  /** `<agent>:<item>`: doing it again replaces the line instead of adding one. */
  id: string;
  type: ModuleLogLineType;
  agent: string;
  /** `register:<Entity>`, `page:…`, `operation:…`, `table:…`, `help`, `navigation` or `module`. */
  item: string;
  /** What is missing, in the words of who uses it, in the language of the module. */
  what: string;
  /** The file or the screen. */
  where: string;
  why: string;
  todo: ModuleLogTodo;
  /** Only on `again`: what to send. */
  command?: string;
  /** Items this one depended on. */
  blockedBy?: string[];
  at: string;
}

export interface ModuleLog {
  schemaVersion: typeof MODULE_LOG_SCHEMA_VERSION;
  moduleName: string;
  layer: ModuleLogLayer;
  running: ModuleLogRunning[];
  lines: ModuleLogLine[];
}
