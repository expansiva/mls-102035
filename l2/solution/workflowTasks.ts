/// <mls fileReference="_102035_/l2/solution/workflowTasks.ts" enhancement="_blank"/>

/**
 * One reading of the tasks in a workflows file.
 * The file on disk is a flat task. This reader returns a union by `kind` and refuses a missing
 * required field instead of filling it. Pure: types and this reading only.
 */

import type { Ns5ArrivalEffect, Ns5ArrivalEntityEffects } from '/_102035_/l2/solution/arrivalEffects.js';
import { NS5_WORKFLOWS_SCHEMA_VERSION_V3 } from '/_102035_/l2/solution/types.js';

export const NS5_WORKFLOW_TASKS_SCHEMA_VERSION = NS5_WORKFLOWS_SCHEMA_VERSION_V3;

const TASK_EFFECTS = ['create', 'update', 'transition'] as const;
const ARRIVAL_EFFECTS: readonly Ns5ArrivalEffect[] = ['create', 'update', 'transition', 'list', 'read', 'remove'];

export type Ns5WorkflowTaskEffect = typeof TASK_EFFECTS[number];

interface Ns5WorkflowTaskShared {
  taskId: string;
  next: string[];
  description: string;
  icon?: string;
}

export interface Ns5HumanWorkflowTask extends Ns5WorkflowTaskShared {
  kind: 'human';
  actorRef: string;
  journeyRef: string;
}

export interface Ns5AlertWorkflowTask extends Ns5WorkflowTaskShared {
  kind: 'alert';
  actorRef: string;
}

export interface Ns5AutomaticWorkflowTask extends Ns5WorkflowTaskShared {
  kind: 'mechanical' | 'llm';
  entityEffects: [Ns5ArrivalEntityEffects, ...Ns5ArrivalEntityEffects[]];
  entityRef: string;
  effect: Ns5WorkflowTaskEffect;
  transitionRef?: string;
  actorRef?: string;
}

export interface Ns5WaitWorkflowTask extends Ns5WorkflowTaskShared {
  kind: 'wait';
  wake: { mode: 'none' } | { mode: 'periodic'; every: string };
}

export type Ns5WorkflowTaskView =
  | Ns5HumanWorkflowTask
  | Ns5AlertWorkflowTask
  | Ns5AutomaticWorkflowTask
  | Ns5WaitWorkflowTask;

/** How a process starts, one variant per `kind` with only its own field (the rule `Ns5WorkflowTrigger` writes in its comment). */
export type Ns5WorkflowTriggerView =
  | { kind: 'manual'; actorRef: string }
  | { kind: 'scheduled'; schedule: string }
  | { kind: 'event'; event: string };

export interface Ns5WorkflowFunctionView {
  functionId: string;
  description: string;
  receives?: string;
}

/** One row per journey; `processId` only when the journey is in a process. */
export type Ns5JourneyDecisionView =
  | { journeyId: string; inProcess: false }
  | { journeyId: string; inProcess: true; processId: string };

export interface Ns5WorkflowTasksProcess {
  processId: string;
  title: string;
  description: string;
  trigger: Ns5WorkflowTriggerView;
  tasks: Ns5WorkflowTaskView[];
  functions?: Ns5WorkflowFunctionView[];
  room?: 'exclusive' | 'person' | 'group';
}

export interface Ns5WorkflowTasksFile {
  schemaVersion: typeof NS5_WORKFLOW_TASKS_SCHEMA_VERSION;
  moduleName: string;
  processes: Ns5WorkflowTasksProcess[];
  journeyDecisions: Ns5JourneyDecisionView[];
}

export interface Ns5WorkflowTaskProblem {
  path: string;
  message: string;
}

export type Ns5WorkflowTasksRead =
  | { ok: true; file: Ns5WorkflowTasksFile }
  | { ok: false; problems: Ns5WorkflowTaskProblem[] };

const OWN_FIELDS: Record<Ns5WorkflowTaskView['kind'], readonly string[]> = {
  human: ['actorRef', 'journeyRef'],
  alert: ['actorRef'],
  mechanical: ['actorRef', 'entityRef', 'effect', 'transitionRef', 'entityEffects'],
  llm: ['actorRef', 'entityRef', 'effect', 'transitionRef', 'entityEffects'],
  wait: ['wake'],
};
const SHARED_FIELDS = ['taskId', 'kind', 'next', 'description', 'icon'];

/**
 * The effect entries of an automatic task, by the one derivation the L4 writes into the type:
 * `entityEffects` when present; otherwise the one entry `{ entityId: entityRef, effects: [effect] }`; otherwise none.
 * Lenient on purpose (it validates nothing): the reader and `ns5WrittenOutsideJourneys` both derive through it.
 */
export function ns5AutomaticTaskEntries(task: {
  entityRef?: string;
  effect?: string;
  entityEffects?: readonly Ns5ArrivalEntityEffects[];
}): Ns5ArrivalEntityEffects[] {
  if (task.entityEffects && task.entityEffects.length > 0) return [...task.entityEffects];
  if (task.entityRef && task.effect && ARRIVAL_EFFECTS.includes(task.effect as Ns5ArrivalEffect)) {
    return [{ entityId: task.entityRef, effects: [task.effect as Ns5ArrivalEffect] }];
  }
  return [];
}

/** Read the workflows file. A bad version or a bad task comes back as problems, never as a blank. */
export function readNs5WorkflowTasks(value: unknown): Ns5WorkflowTasksRead {
  const problems: Ns5WorkflowTaskProblem[] = [];
  const root = record(value);
  if (!root) {
    return { ok: false, problems: [{ path: '', message: 'workflows file is not an object' }] };
  }
  const version = root.schemaVersion;
  if (version !== NS5_WORKFLOW_TASKS_SCHEMA_VERSION) {
    const named = typeof version === 'string' ? version : JSON.stringify(version);
    return {
      ok: false,
      problems: [{
        path: 'schemaVersion',
        message: `schemaVersion "${named}" is not the workflows file this reader accepts`,
      }],
    };
  }
  const moduleName = requiredText(root.moduleName, 'moduleName', problems);
  if (!Array.isArray(root.processes)) {
    problems.push({ path: 'processes', message: 'processes is missing' });
  }
  const journeyDecisions: Ns5JourneyDecisionView[] = [];
  if (!Array.isArray(root.journeyDecisions)) {
    problems.push({ path: 'journeyDecisions', message: 'journeyDecisions is missing' });
  } else {
    root.journeyDecisions.forEach((item, index) => {
      const decision = readJourneyDecision(item, `journeyDecisions[${index}]`, problems);
      if (decision) journeyDecisions.push(decision);
    });
  }
  const processes: Ns5WorkflowTasksProcess[] = [];
  if (Array.isArray(root.processes)) {
    root.processes.forEach((item, index) => {
      const process = readProcess(item, `processes[${index}]`, problems);
      if (process) processes.push(process);
    });
  }
  if (problems.length || moduleName === undefined) {
    return { ok: false, problems };
  }
  return {
    ok: true,
    file: {
      schemaVersion: NS5_WORKFLOW_TASKS_SCHEMA_VERSION,
      moduleName,
      processes,
      journeyDecisions,
    },
  };
}

function readProcess(
  value: unknown,
  path: string,
  problems: Ns5WorkflowTaskProblem[],
): Ns5WorkflowTasksProcess | undefined {
  const source = record(value);
  if (!source) {
    problems.push({ path, message: 'process is not an object' });
    return undefined;
  }
  const before = problems.length;
  const processId = requiredText(source.processId, `${path}.processId`, problems);
  const title = requiredText(source.title, `${path}.title`, problems);
  const description = requiredText(source.description, `${path}.description`, problems);
  const trigger = readTrigger(source.trigger, `${path}.trigger`, problems);
  if (!Array.isArray(source.tasks)) {
    problems.push({ path: `${path}.tasks`, message: 'tasks is missing' });
  }
  const tasks: Ns5WorkflowTaskView[] = [];
  if (Array.isArray(source.tasks)) {
    source.tasks.forEach((item, index) => {
      const task = readTask(item, `${path}.tasks[${index}]`, problems);
      if (task) tasks.push(task);
    });
  }
  const room = source.room;
  if (room !== undefined && room !== 'exclusive' && room !== 'person' && room !== 'group') {
    problems.push({ path: `${path}.room`, message: 'room is not exclusive, person or group' });
  }
  let functions: Ns5WorkflowFunctionView[] | undefined;
  if (source.functions !== undefined) {
    if (!Array.isArray(source.functions)) {
      problems.push({ path: `${path}.functions`, message: 'functions is not a list' });
    } else {
      functions = [];
      source.functions.forEach((item, index) => {
        const fn = readFunction(item, `${path}.functions[${index}]`, problems);
        if (fn && functions) functions.push(fn);
      });
    }
  }
  if (problems.length > before || processId === undefined || title === undefined || description === undefined || !trigger) {
    return undefined;
  }
  return {
    processId,
    title,
    description,
    trigger,
    tasks,
    ...(functions ? { functions } : {}),
    ...(room === 'exclusive' || room === 'person' || room === 'group' ? { room } : {}),
  };
}

const TRIGGER_OWN_FIELD = { manual: 'actorRef', scheduled: 'schedule', event: 'event' } as const;

function readTrigger(
  value: unknown,
  path: string,
  problems: Ns5WorkflowTaskProblem[],
): Ns5WorkflowTriggerView | undefined {
  const source = record(value);
  if (!source) {
    problems.push({ path, message: 'trigger is missing' });
    return undefined;
  }
  const kind = source.kind;
  if (kind !== 'manual' && kind !== 'scheduled' && kind !== 'event') {
    problems.push({ path: `${path}.kind`, message: 'kind is not manual, scheduled or event' });
    return undefined;
  }
  const before = problems.length;
  for (const key of Object.keys(source)) {
    if (key === 'kind' || key === TRIGGER_OWN_FIELD[kind] || source[key] === undefined) continue;
    problems.push({ path: `${path}.${key}`, message: `${key} is not a field of a ${kind} trigger` });
  }
  const own = requiredText(source[TRIGGER_OWN_FIELD[kind]], `${path}.${TRIGGER_OWN_FIELD[kind]}`, problems);
  if (problems.length > before || own === undefined) return undefined;
  if (kind === 'manual') return { kind, actorRef: own };
  if (kind === 'scheduled') return { kind, schedule: own };
  return { kind, event: own };
}

function readFunction(
  value: unknown,
  path: string,
  problems: Ns5WorkflowTaskProblem[],
): Ns5WorkflowFunctionView | undefined {
  const source = record(value);
  if (!source) {
    problems.push({ path, message: 'function is not an object' });
    return undefined;
  }
  const before = problems.length;
  for (const key of Object.keys(source)) {
    if (key === 'functionId' || key === 'description' || key === 'receives' || source[key] === undefined) continue;
    problems.push({ path: `${path}.${key}`, message: `${key} is not a field of a function` });
  }
  const functionId = requiredText(source.functionId, `${path}.functionId`, problems);
  const description = requiredText(source.description, `${path}.description`, problems);
  const receives = source.receives === undefined ? undefined : requiredText(source.receives, `${path}.receives`, problems);
  if (problems.length > before || functionId === undefined || description === undefined) return undefined;
  return { functionId, description, ...(receives ? { receives } : {}) };
}

function readJourneyDecision(
  value: unknown,
  path: string,
  problems: Ns5WorkflowTaskProblem[],
): Ns5JourneyDecisionView | undefined {
  const source = record(value);
  if (!source) {
    problems.push({ path, message: 'journey decision is not an object' });
    return undefined;
  }
  const before = problems.length;
  for (const key of Object.keys(source)) {
    if (key === 'journeyId' || key === 'inProcess' || key === 'processId' || source[key] === undefined) continue;
    problems.push({ path: `${path}.${key}`, message: `${key} is not a field of a journey decision` });
  }
  const journeyId = requiredText(source.journeyId, `${path}.journeyId`, problems);
  if (typeof source.inProcess !== 'boolean') {
    problems.push({ path: `${path}.inProcess`, message: 'inProcess is missing' });
    return undefined;
  }
  if (!source.inProcess) {
    if (source.processId !== undefined) {
      problems.push({ path: `${path}.processId`, message: 'processId is not a field of a decision with inProcess false' });
    }
    if (problems.length > before || journeyId === undefined) return undefined;
    return { journeyId, inProcess: false };
  }
  const processId = requiredText(source.processId, `${path}.processId`, problems);
  if (problems.length > before || journeyId === undefined || processId === undefined) return undefined;
  return { journeyId, inProcess: true, processId };
}

function readTask(
  value: unknown,
  path: string,
  problems: Ns5WorkflowTaskProblem[],
): Ns5WorkflowTaskView | undefined {
  const source = record(value);
  if (!source) {
    problems.push({ path, message: 'task is not an object' });
    return undefined;
  }
  const kind = source.kind;
  if (kind !== 'human' && kind !== 'alert' && kind !== 'mechanical' && kind !== 'llm' && kind !== 'wait') {
    problems.push({ path: `${path}.kind`, message: 'kind is missing' });
    return undefined;
  }
  const before = problems.length;
  refuseForeign(source, kind, path, problems);
  const shared = readShared(source, path, problems);
  if (kind === 'human') {
    const actorRef = requiredText(source.actorRef, `${path}.actorRef`, problems);
    const journeyRef = requiredText(source.journeyRef, `${path}.journeyRef`, problems);
    if (problems.length > before || !shared || actorRef === undefined || journeyRef === undefined) return undefined;
    return { ...shared, kind, actorRef, journeyRef };
  }
  if (kind === 'alert') {
    const actorRef = requiredText(source.actorRef, `${path}.actorRef`, problems);
    if (problems.length > before || !shared || actorRef === undefined) return undefined;
    return { ...shared, kind, actorRef };
  }
  if (kind === 'wait') {
    const wake = readWake(source.wake, path, problems);
    if (problems.length > before || !shared || !wake) return undefined;
    return { ...shared, kind, wake };
  }
  const automatic = readAutomatic(source, path, problems);
  if (problems.length > before || !shared || !automatic) return undefined;
  return { ...shared, kind, ...automatic };
}

function readShared(
  source: Record<string, unknown>,
  path: string,
  problems: Ns5WorkflowTaskProblem[],
): Ns5WorkflowTaskShared | undefined {
  const taskId = requiredText(source.taskId, `${path}.taskId`, problems);
  const description = requiredText(source.description, `${path}.description`, problems);
  const next = readNext(source.next, `${path}.next`, problems);
  let icon: string | undefined;
  if (source.icon !== undefined) {
    icon = requiredText(source.icon, `${path}.icon`, problems);
  }
  if (taskId === undefined || description === undefined || !next) return undefined;
  return { taskId, description, next, ...(icon ? { icon } : {}) };
}

function readAutomatic(
  source: Record<string, unknown>,
  path: string,
  problems: Ns5WorkflowTaskProblem[],
): Omit<Ns5AutomaticWorkflowTask, 'kind' | keyof Ns5WorkflowTaskShared> | undefined {
  const written = source.entityEffects;
  let entries: Ns5ArrivalEntityEffects[] | undefined;
  if (written !== undefined) {
    entries = readEntityEffects(written, `${path}.entityEffects`, problems);
  }
  const entityRef = source.entityRef === undefined ? undefined : requiredText(source.entityRef, `${path}.entityRef`, problems);
  const effect = source.effect === undefined ? undefined : readTaskEffect(source.effect, `${path}.effect`, problems);
  if (entries && entries.length === 0) {
    problems.push({ path: `${path}.entityEffects`, message: 'entityEffects is empty' });
  }
  const first = entries?.[0];
  if (!entries) {
    if (source.entityRef === undefined) problems.push({ path: `${path}.entityRef`, message: 'entityRef is missing' });
    if (source.effect === undefined) problems.push({ path: `${path}.effect`, message: 'effect is missing' });
  }
  const derivedRef = entityRef || first?.entityId;
  const derivedEffect = effect || firstWriteEffect(first);
  if (entries && entries.length > 0) {
    if (entityRef !== undefined && entityRef !== first?.entityId) {
      problems.push({ path: `${path}.entityRef`, message: 'entityRef differs from the first entityEffects entry' });
    }
    if (effect !== undefined && !first?.effects.includes(effect)) {
      problems.push({ path: `${path}.effect`, message: 'effect is not among the effects of the first entityEffects entry' });
    }
    if (derivedEffect === undefined && source.effect === undefined) {
      problems.push({ path: `${path}.effect`, message: 'effect is missing' });
    }
  }
  const resolvedEffects = ns5AutomaticTaskEntries({ entityEffects: entries, entityRef: derivedRef, effect: derivedEffect });
  const hasTransition = resolvedEffects?.some(entry => entry.effects.includes('transition')) ?? false;
  const transitionRef = source.transitionRef === undefined
    ? undefined
    : requiredText(source.transitionRef, `${path}.transitionRef`, problems);
  if (hasTransition && transitionRef === undefined) {
    problems.push({ path: `${path}.transitionRef`, message: 'transitionRef is missing' });
  }
  const actorRef = source.actorRef === undefined ? undefined : requiredText(source.actorRef, `${path}.actorRef`, problems);
  if (!resolvedEffects || resolvedEffects.length === 0 || derivedRef === undefined || derivedEffect === undefined) return undefined;
  const [head, ...rest] = resolvedEffects;
  if (!head) return undefined;
  return {
    entityEffects: [head, ...rest],
    entityRef: derivedRef,
    effect: derivedEffect,
    ...(transitionRef ? { transitionRef } : {}),
    ...(actorRef ? { actorRef } : {}),
  };
}

function readEntityEffects(
  value: unknown,
  path: string,
  problems: Ns5WorkflowTaskProblem[],
): Ns5ArrivalEntityEffects[] | undefined {
  if (!Array.isArray(value)) {
    problems.push({ path, message: 'entityEffects is not a list' });
    return undefined;
  }
  const entries: Ns5ArrivalEntityEffects[] = [];
  let failed = false;
  value.forEach((item, index) => {
    const source = record(item);
    const entryPath = `${path}[${index}]`;
    if (!source) {
      problems.push({ path: entryPath, message: 'entityEffects entry is not an object' });
      failed = true;
      return;
    }
    const entityId = requiredText(source.entityId, `${entryPath}.entityId`, problems);
    const effects = readArrivalEffects(source.effects, `${entryPath}.effects`, problems);
    if (entityId === undefined || !effects) {
      failed = true;
      return;
    }
    entries.push({ entityId, effects });
  });
  return failed ? undefined : entries;
}

function readArrivalEffects(
  value: unknown,
  path: string,
  problems: Ns5WorkflowTaskProblem[],
): Ns5ArrivalEffect[] | undefined {
  if (!Array.isArray(value) || value.length === 0) {
    problems.push({ path, message: 'effects is missing' });
    return undefined;
  }
  const effects: Ns5ArrivalEffect[] = [];
  let failed = false;
  value.forEach((item, index) => {
    if (typeof item !== 'string' || !ARRIVAL_EFFECTS.includes(item as Ns5ArrivalEffect)) {
      problems.push({ path: `${path}[${index}]`, message: 'effect is not create, update, transition, list, read or remove' });
      failed = true;
      return;
    }
    effects.push(item as Ns5ArrivalEffect);
  });
  return failed ? undefined : effects;
}

function firstWriteEffect(entry: Ns5ArrivalEntityEffects | undefined): Ns5WorkflowTaskEffect | undefined {
  const found = entry?.effects.find((effect): effect is Ns5WorkflowTaskEffect =>
    TASK_EFFECTS.includes(effect as Ns5WorkflowTaskEffect));
  return found;
}

function readTaskEffect(
  value: unknown,
  path: string,
  problems: Ns5WorkflowTaskProblem[],
): Ns5WorkflowTaskEffect | undefined {
  if (typeof value === 'string' && TASK_EFFECTS.includes(value as Ns5WorkflowTaskEffect)) {
    return value as Ns5WorkflowTaskEffect;
  }
  problems.push({ path, message: 'effect is not create, update or transition' });
  return undefined;
}

function readWake(
  value: unknown,
  path: string,
  problems: Ns5WorkflowTaskProblem[],
): Ns5WaitWorkflowTask['wake'] | undefined {
  if (value === undefined) return { mode: 'none' };
  const source = record(value);
  if (!source) {
    problems.push({ path: `${path}.wake`, message: 'wake is not an object' });
    return undefined;
  }
  if (source.mode === 'none') return { mode: 'none' };
  if (source.mode === 'periodic') {
    const every = requiredText(source.every, `${path}.wake.every`, problems);
    return every ? { mode: 'periodic', every } : undefined;
  }
  problems.push({ path: `${path}.wake.mode`, message: 'wake.mode is not none or periodic' });
  return undefined;
}

function readNext(
  value: unknown,
  path: string,
  problems: Ns5WorkflowTaskProblem[],
): string[] | undefined {
  if (!Array.isArray(value)) {
    problems.push({ path, message: 'next is missing' });
    return undefined;
  }
  const next: string[] = [];
  let failed = false;
  value.forEach((item, index) => {
    const text = requiredText(item, `${path}[${index}]`, problems);
    if (text === undefined) failed = true;
    else next.push(text);
  });
  return failed ? undefined : next;
}

function refuseForeign(
  source: Record<string, unknown>,
  kind: Ns5WorkflowTaskView['kind'],
  path: string,
  problems: Ns5WorkflowTaskProblem[],
): void {
  const allowed = new Set([...SHARED_FIELDS, ...OWN_FIELDS[kind]]);
  for (const key of Object.keys(source)) {
    if (allowed.has(key) || source[key] === undefined) continue;
    problems.push({ path: `${path}.${key}`, message: `${key} is not a field of a ${kind} task` });
  }
}

function requiredText(value: unknown, path: string, problems: Ns5WorkflowTaskProblem[]): string | undefined {
  if (typeof value === 'string' && value.trim() !== '') return value;
  problems.push({ path, message: `${path.split('.').pop()} is missing` });
  return undefined;
}

function record(value: unknown): Record<string, unknown> | undefined {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return undefined;
  return value as Record<string, unknown>;
}
