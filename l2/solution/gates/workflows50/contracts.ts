/// <mls fileReference="_102035_/l2/solution/gates/workflows50/contracts.ts" enhancement="_blank"/>

import { normalizeModuleName } from '/_102035_/l2/solution/fs.js';
import { lucideIconName } from '/_102035_/l2/solution/lucideIcons.js';
import { ns5ArrivalEffects } from '/_102035_/l2/solution/arrivalEffects.js';
import { splitNs5EntityRef } from '/_102035_/l2/solution/ontologyView.js';
import { ns5LowerCamelId } from '/_102035_/l2/solution/lowerCamelId.js';
import {
  NS5_WORKFLOWS_SCHEMA_VERSION,
  NS5_WORKFLOWS_SCHEMA_VERSION_V3,
  type Ns5JourneyDecision,
  type Ns5SystemDecision,
  type Ns5WorkflowProcess,
  type Ns5WorkflowTask,
  type Ns5WorkflowTrigger,
  type Ns5WorkflowsArtifact,
} from '/_102035_/l2/solution/types.js';

const MEMBER_ID = /^[a-z][A-Za-z0-9]*$/;
const ENTITY_ID = /^[A-Z][A-Za-z0-9]*$/;
const EVENT_TRANSITION = /^([A-Z][A-Za-z0-9]*)\.([a-z][A-Za-z0-9]*)$/;
const TASK_KINDS = new Set(['human', 'mechanical', 'llm', 'wait', 'alert']);
const EFFECTS = new Set(['create', 'update', 'transition']);
const ROOMS = new Set(['exclusive', 'person', 'group']);
const WAKE_MODES = new Set(['none', 'periodic']);
/** Deterministic extract of time/event phrases from sourcePrompt. Not in the prompt. Accents are folded first. */
const TIME_EVENT_MARKER = /\b(?:todo|cada|quando|automaticamente|a cada|mensal|diario)\b/;

export const NS5_WORKFLOW_DROP_UNKNOWN_ICON = 'dropUnknownIcon' as const;

/** l4_p4_425 s3: what is only form, written by the code. */
export const NS5_WORKFLOW_DROP_ALERT_REF = 'dropAlertRef' as const;
export const NS5_WORKFLOW_COPY_FIRST_EFFECT = 'copyFirstEntityEffect' as const;
export const NS5_WORKFLOW_ID_TO_LOWER_CAMEL = 'idToLowerCamel' as const;

/** Same shape as journeys20 `draft.normalizations[]`. None of these is a gate error. */
export interface Ns5WorkflowsFormNormalization {
  kind: typeof NS5_WORKFLOW_DROP_UNKNOWN_ICON
    | typeof NS5_WORKFLOW_DROP_ALERT_REF
    | typeof NS5_WORKFLOW_COPY_FIRST_EFFECT
    | typeof NS5_WORKFLOW_ID_TO_LOWER_CAMEL;
  processId: string;
  taskId: string;
  detail: string;
}

export interface Ns5WorkflowsNormalization {
  processes: Ns5WorkflowProcess[];
  journeyDecisions: Ns5JourneyDecision[];
  systemDecisions: Ns5SystemDecision[];
  normalizations: Ns5WorkflowsFormNormalization[];
}

export interface Ns5WorkflowsJourneyView {
  journeyId: string;
  business: {
    actorRef: string;
    steps: ReadonlyArray<{
      stepId: string;
      kind: string;
      entity: string;
      affects?: string[];
      effect?: string;
      transitionRef?: string;
      handoffTo?: string;
      title?: string;
      description?: string;
    }>;
  };
}

export interface Ns5WorkflowsEntityView {
  entityId: string;
  transitions: ReadonlyArray<{ transitionId: string; by: string[] | 'system' | 'time' }>;
}

export interface Ns5ProcessSignal {
  kind: 'handoff' | 'foreignBy' | 'crossActorDecide' | 'systemBy' | 'timeBy';
  journeyId?: string;
  stepId?: string;
  entityId?: string;
  transitionId?: string;
}

export interface Ns5HandoffRef {
  journeyId: string;
  stepId: string;
  handoffTo: string;
}

export function normalizeNs5WorkflowsPayload(
  value: unknown,
  options?: { journeyIds?: readonly string[] },
): Ns5WorkflowsNormalization {
  const root = record(value);
  const dropped: Ns5SystemDecision[] = [];
  const normalizations: Ns5WorkflowsFormNormalization[] = [];
  const rawProcesses = list(root.processes).map(item => normalizeProcess(item, dropped, normalizations)).filter(process => process.processId || process.tasks.length);
  const processes = rawProcesses.map(process => dropDuplicateTasks(process, dropped));
  joinFunctionIds(processes, normalizations);
  return {
    processes,
    journeyDecisions: completeJourneyDecisions(list(root.journeyDecisions).map(normalizeDecision), processes, options?.journeyIds),
    systemDecisions: dropped,
    normalizations,
  };
}

/** v2. Kept for the thirteen recorded runs the replay renders in the form they were recorded in. */
export function buildNs5WorkflowsArtifact(
  moduleName: string,
  processes: Ns5WorkflowProcess[],
  journeyDecisions: Ns5JourneyDecision[] = [],
  systemDecisions: Ns5SystemDecision[] = [],
): Ns5WorkflowsArtifact {
  return {
    schemaVersion: NS5_WORKFLOWS_SCHEMA_VERSION,
    moduleName,
    processes,
    journeyDecisions,
    ...(systemDecisions.length ? { systemDecisions } : {}),
  };
}

/** v3 (ns5_48). What the step writes from now on: the only form that may carry an `alert` stage. */
export function buildNs5WorkflowsArtifactV3(
  moduleName: string,
  processes: Ns5WorkflowProcess[],
  journeyDecisions: Ns5JourneyDecision[] = [],
  systemDecisions: Ns5SystemDecision[] = [],
): Ns5WorkflowsArtifact {
  return {
    schemaVersion: NS5_WORKFLOWS_SCHEMA_VERSION_V3,
    moduleName,
    processes,
    journeyDecisions,
    ...(systemDecisions.length ? { systemDecisions } : {}),
  };
}

export function collectNs5TimeEventPhrases(sourcePrompt: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of sourcePrompt.split(/(?<=[.!?;\n])\s+/)) {
    const phrase = raw.trim();
    if (!phrase || !TIME_EVENT_MARKER.test(foldAccents(phrase))) continue;
    const key = foldAccents(phrase);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(phrase);
  }
  return out;
}

function foldAccents(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * The step asks the model only when the request or the journeys give a reason: a process signal, a time
 * or event phrase (pt/es words), or (l4_p4_109) a connection of the catalog named in the request: the
 * arrival it delivers may be what starts a process, whatever the language of the request.
 */
export function ns5WorkflowsNeedsLlm(
  signals: readonly Ns5ProcessSignal[],
  phrases: readonly string[],
  connectionHits: readonly unknown[] = [],
): boolean {
  return signals.length > 0 || phrases.length > 0 || connectionHits.length > 0;
}

export function parseNs5TriggerEvent(event: string): { entityId: string; transitionId: string } | null {
  const match = EVENT_TRANSITION.exec(event.trim());
  if (!match) return null;
  return { entityId: match[1], transitionId: match[2] };
}

export function collectNs5ProcessSignals(
  journeys: readonly Ns5WorkflowsJourneyView[],
  entities: readonly Ns5WorkflowsEntityView[],
): Ns5ProcessSignal[] {
  const signals: Ns5ProcessSignal[] = [];
  const seen = new Set<string>();
  const add = (signal: Ns5ProcessSignal) => {
    const key = [
      signal.kind,
      signal.journeyId || '',
      signal.stepId || '',
      signal.entityId || '',
      signal.transitionId || '',
    ].join('|');
    if (seen.has(key)) return;
    seen.add(key);
    signals.push(signal);
  };

  for (const journey of journeys) {
    for (const step of journey.business.steps) {
      if (step.kind === 'handoff') {
        add({ kind: 'handoff', journeyId: journey.journeyId, stepId: step.stepId });
      }
    }
  }

  for (const entity of entities) {
    const byActors = new Set<string>();
    for (const transition of entity.transitions) {
      // v3 writes a transition that belongs to no person as `by: []`: the system (l4_p4_167).
      const noPerson = Array.isArray(transition.by) && transition.by.length === 0;
      if ((transition.by === 'system' || noPerson) && transition.transitionId) {
        add({ kind: 'systemBy', entityId: entity.entityId, transitionId: transition.transitionId });
      } else if (transition.by === 'time' && transition.transitionId) {
        add({ kind: 'timeBy', entityId: entity.entityId, transitionId: transition.transitionId });
      }
      if (!Array.isArray(transition.by)) continue;
      for (const actor of transition.by) {
        if (actor) byActors.add(actor);
      }
    }
    if (byActors.size < 2) continue;
    for (const transition of entity.transitions) {
      if (!Array.isArray(transition.by) || !transition.by.length || !transition.transitionId) continue;
      add({ kind: 'foreignBy', entityId: entity.entityId, transitionId: transition.transitionId });
    }
  }

  const actorsByEntity = new Map<string, Set<string>>();
  for (const journey of journeys) {
    const actor = journey.business.actorRef;
    if (!actor) continue;
    for (const step of journey.business.steps) {
      // ns5_43 T1: `affects` may name an embedded child (`Entity.details.items`); the actor
      // touches the entity that owns it, so the signal is indexed by the root.
      const entitiesTouched = [step.entity, ...(step.affects || [])]
        .filter(Boolean)
        .map(ref => splitNs5EntityRef(ref).root);
      for (const entityId of entitiesTouched) {
        const actors = actorsByEntity.get(entityId) || new Set<string>();
        actors.add(actor);
        actorsByEntity.set(entityId, actors);
      }
    }
  }
  for (const journey of journeys) {
    for (const step of journey.business.steps) {
      if (step.kind !== 'decide' || !step.entity) continue;
      const actors = actorsByEntity.get(step.entity);
      if (!actors || actors.size < 2) continue;
      add({
        kind: 'crossActorDecide',
        journeyId: journey.journeyId,
        stepId: step.stepId,
        entityId: step.entity,
      });
    }
  }

  return signals;
}

export function collectNs5Handoffs(journeys: readonly Ns5WorkflowsJourneyView[]): Ns5HandoffRef[] {
  const out: Ns5HandoffRef[] = [];
  for (const journey of journeys) {
    for (const step of journey.business.steps) {
      if (step.kind !== 'handoff' || !step.stepId) continue;
      out.push({
        journeyId: journey.journeyId,
        stepId: step.stepId,
        handoffTo: step.handoffTo || '',
      });
    }
  }
  return out;
}

/**
 * ns5_49: the entity ids a journey names. `step.entity` may point into an embedded child
 * (`Entity.details.items`); only the root is an entity id.
 */
export function collectNs5JourneyEntityIds(journeys: readonly Ns5WorkflowsJourneyView[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const journey of journeys) {
    for (const step of journey.business.steps) {
      for (const ref of [step.entity, ...(step.affects || [])]) {
        if (!ref) continue;
        const root = splitNs5EntityRef(ref).root;
        if (!root || seen.has(root)) continue;
        seen.add(root);
        out.push(root);
      }
    }
  }
  return out;
}

/**
 * ns5_49: `Entity.transitionId` cited by a journey act. Before the reorder these came from the
 * ontology; the ontology now runs after this step, so the journeys are the only source.
 */
export function collectNs5JourneyTransitionRefs(journeys: readonly Ns5WorkflowsJourneyView[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const journey of journeys) {
    for (const step of journey.business.steps) {
      if (step.kind !== 'act' || step.effect !== 'transition' || !step.transitionRef || !step.entity) continue;
      const ref = `${splitNs5EntityRef(step.entity).root}.${step.transitionRef}`;
      if (seen.has(ref)) continue;
      seen.add(ref);
      out.push(ref);
    }
  }
  return out;
}

export function collectNs5WorkflowsRefCatalog(
  journeys: readonly Ns5WorkflowsJourneyView[],
  actorIds: readonly string[],
  entities: readonly Ns5WorkflowsEntityView[],
): {
  actorIds: string[];
  journeyIds: string[];
  entityIds: string[];
  transitionRefs: string[];
  handoffs: Ns5HandoffRef[];
} {
  const journeyIds: string[] = [];
  for (const journey of journeys) {
    if (journey.journeyId) journeyIds.push(journey.journeyId);
  }
  // ns5_49: the journeys are the floor of the catalog. `entities` is empty in the flow v2 order and
  // carries the recorded v2 runs, where the ontology already existed; both sources are unioned.
  const entityIds: string[] = collectNs5JourneyEntityIds(journeys);
  const transitionRefs: string[] = collectNs5JourneyTransitionRefs(journeys);
  for (const entity of entities) {
    if (entity.entityId && !entityIds.includes(entity.entityId)) entityIds.push(entity.entityId);
    for (const transition of entity.transitions) {
      if (!transition.transitionId) continue;
      const ref = `${entity.entityId}.${transition.transitionId}`;
      if (!transitionRefs.includes(ref)) transitionRefs.push(ref);
    }
  }
  return {
    actorIds: actorIds.filter(Boolean),
    journeyIds,
    entityIds,
    transitionRefs,
    handoffs: collectNs5Handoffs(journeys),
  };
}

function normalizeProcess(
  value: unknown,
  dropped: Ns5SystemDecision[],
  normalizations: Ns5WorkflowsFormNormalization[],
): Ns5WorkflowProcess {
  const source = record(value);
  const processId = memberId(text(source.processId) || text(source.id), '');
  const tasks = list(source.tasks).map(item => normalizeTask(item, dropped, processId, normalizations)).filter(task => task.taskId || task.description);
  const room = text(source.room);
  const process: Ns5WorkflowProcess = {
    processId,
    title: text(source.title),
    description: text(source.description),
    trigger: normalizeTrigger(source.trigger),
    tasks,
    ...(ROOMS.has(room) ? { room: room as NonNullable<Ns5WorkflowProcess['room']> } : {}),
  };
  if (Array.isArray(source.functions)) {
    process.functions = list(source.functions).map(item => {
      const fn = record(item);
      const receives = text(fn.receives);
      return { functionId: text(fn.functionId), description: text(fn.description), ...(receives ? { receives } : {}) };
    });
  }
  return process;
}

function normalizeTrigger(value: unknown): Ns5WorkflowTrigger {
  const source = record(value);
  const kind = text(source.kind);
  if (kind === 'scheduled') return { kind: 'scheduled', schedule: text(source.schedule) };
  if (kind === 'event') return { kind: 'event', event: text(source.event) };
  const actorRef = memberId(text(source.actorRef), '');
  return actorRef ? { kind: 'manual', actorRef } : { kind: 'manual' };
}

function normalizeTask(
  value: unknown,
  dropped: Ns5SystemDecision[],
  processId: string,
  normalizations: Ns5WorkflowsFormNormalization[],
): Ns5WorkflowTask {
  const source = record(value);
  const kind = text(source.kind);
  const resolved = TASK_KINDS.has(kind) ? kind as Ns5WorkflowTask['kind'] : 'human';
  const actorRef = memberId(text(source.actorRef), '');
  const journeyRef = memberId(text(source.journeyRef), '');
  const acts = resolved === 'mechanical' || resolved === 'llm';
  // `entityEffects` (read by the same ns5ArrivalEffects an arrival uses): the first entry is the record's entity; entityRef and effect come from it when absent.
  const entityEffects = acts && Array.isArray(source.entityEffects)
    ? ns5ArrivalEffects({ entityEffects: list(source.entityEffects).map(item => ({ entityId: entityId(text(record(item).entityId)), effects: strings(record(item).effects) })) }, 'serve')
    : undefined;
  const firstEntry = entityEffects?.[0];
  let entityRef = entityId(text(source.entityRef)) || (firstEntry ? firstEntry.entityId : '');
  const firstEffect = firstEntry?.effects.find(item => EFFECTS.has(item)) ?? '';
  let effect = text(source.effect) || firstEffect;
  const transitionRef = memberId(text(source.transitionRef), '');
  const taskId = memberId(text(source.taskId) || text(source.id), '');
  const icon = optionalIcon(source.icon, processId, taskId, normalizations);
  if (firstEntry?.entityId && firstEffect) {
    const agrees = firstEntry.effects.some(item => item === effect);
    if (entityRef !== firstEntry.entityId || !agrees) {
      entityRef = firstEntry.entityId;
      if (!agrees) effect = firstEffect;
      normalizations.push({
        kind: NS5_WORKFLOW_COPY_FIRST_EFFECT,
        processId,
        taskId,
        detail: `entityRef and effect are ${entityRef} and ${effect}, as the first entityEffects entry.`,
      });
    }
  }
  if (resolved === 'alert' && (journeyRef || entityRef)) {
    normalizations.push({
      kind: NS5_WORKFLOW_DROP_ALERT_REF,
      processId,
      taskId,
      detail: `${[journeyRef, entityRef].filter(Boolean).join(', ')} removed; an alert carries no journey or entity.`,
    });
  }
  const task: Ns5WorkflowTask = {
    taskId,
    kind: resolved,
    ...((resolved === 'human' || resolved === 'alert') && actorRef ? { actorRef } : {}),
    ...(resolved === 'human' && journeyRef ? { journeyRef } : {}),
    ...((resolved === 'mechanical' || resolved === 'llm') && actorRef ? { actorRef } : {}),
    ...((resolved === 'mechanical' || resolved === 'llm') && entityRef ? { entityRef } : {}),
    ...((resolved === 'mechanical' || resolved === 'llm') && EFFECTS.has(effect)
      ? { effect: effect as NonNullable<Ns5WorkflowTask['effect']> }
      : {}),
    ...((resolved === 'mechanical' || resolved === 'llm') && transitionRef ? { transitionRef } : {}),
    ...(entityEffects ? { entityEffects } : {}),
    next: unique(strings(source.next).map(item => memberId(item, '')).filter(Boolean)),
    description: text(source.description),
    ...(icon ? { icon } : {}),
  };
  const wake = normalizeWake(source.wake);
  if (wake) {
    if (resolved === 'wait') task.wake = wake;
    else {
      dropped.push({
        decisionId: `dropWakeOffWait${capitalize(task.taskId || 'anonymous')}`,
        chosen: 'drop',
        alternatives: ['keep', 'drop'],
        decidedBy: 'system',
      });
    }
  }
  return task;
}

/** A function id out of lowerCamel is joined, unless another function already has the joined one. */
function joinFunctionIds(processes: Ns5WorkflowProcess[], normalizations: Ns5WorkflowsFormNormalization[]): void {
  const taken = new Set(processes.flatMap(process => (process.functions ?? []).map(fn => fn.functionId)));
  for (const process of processes) {
    process.functions?.forEach(fn => {
      const id = ns5LowerCamelId(fn.functionId);
      if (id === fn.functionId || taken.has(id)) return;
      taken.add(id);
      normalizations.push({
        kind: NS5_WORKFLOW_ID_TO_LOWER_CAMEL,
        processId: process.processId,
        taskId: '',
        detail: `function ${fn.functionId} → ${id}`,
      });
      fn.functionId = id;
    });
  }
}

/** `null` and blank become absent. A name outside the Lucide catalog is dropped and recorded. */
function optionalIcon(
  value: unknown,
  processId: string,
  taskId: string,
  normalizations: Ns5WorkflowsFormNormalization[],
): string | undefined {
  if (value == null) return undefined;
  const name = text(value);
  if (!name) return undefined;
  const catalogName = lucideIconName(name);
  if (catalogName) return catalogName;
  normalizations.push({
    kind: NS5_WORKFLOW_DROP_UNKNOWN_ICON,
    processId,
    taskId,
    detail: `icon ${name} is not in the Lucide catalog; dropped.`,
  });
  return undefined;
}

/** Keeps a wake the gate can still reject: a periodic wake may arrive without a valid `every`. */
function normalizeWake(value: unknown): Ns5WorkflowTask['wake'] | undefined {
  const source = record(value);
  const mode = text(source.mode);
  if (!WAKE_MODES.has(mode)) return undefined;
  if (mode === 'none') return { mode: 'none' };
  const every = text(source.every);
  return every ? { mode: 'periodic', every } : { mode: 'periodic' };
}

function normalizeDecision(value: unknown): Ns5JourneyDecision {
  const source = record(value);
  const journeyId = memberId(text(source.journeyId), '');
  const processId = memberId(text(source.processId), '');
  const inProcess = source.inProcess === true;
  if (inProcess) return processId ? { journeyId, inProcess: true, processId } : { journeyId, inProcess: true };
  return { journeyId, inProcess: false };
}

function completeJourneyDecisions(
  raw: Ns5JourneyDecision[],
  processes: readonly Ns5WorkflowProcess[],
  journeyIds?: readonly string[],
): Ns5JourneyDecision[] {
  const byId = new Map<string, Ns5JourneyDecision>();
  for (const decision of raw) {
    if (!decision.journeyId || byId.has(decision.journeyId)) continue;
    byId.set(decision.journeyId, decision);
  }
  const ids = journeyIds?.length ? [...journeyIds] : [...byId.keys()];
  const processIds = new Set(processes.map(process => process.processId).filter(Boolean));
  return ids.filter(Boolean).map(journeyId => {
    const existing = byId.get(journeyId);
    if (!existing) return { journeyId, inProcess: false };
    if (!existing.inProcess) return { journeyId, inProcess: false };
    const processId = existing.processId && processIds.has(existing.processId) ? existing.processId : existing.processId;
    return processId ? { journeyId, inProcess: true, processId } : { journeyId, inProcess: true };
  });
}

function dropDuplicateTasks(process: Ns5WorkflowProcess, dropped: Ns5SystemDecision[]): Ns5WorkflowProcess {
  const kept: Ns5WorkflowTask[] = [];
  const seen = new Set<string>();
  const removed = new Map<string, string[]>();
  for (const task of process.tasks) {
    const key = duplicateKey(task);
    if (key && seen.has(key)) {
      if (task.taskId) removed.set(task.taskId, task.next);
      dropped.push({
        decisionId: `dropDuplicateTask${capitalize(task.taskId || 'anonymous')}`,
        chosen: 'drop',
        alternatives: ['keep', 'drop'],
        decidedBy: 'system',
      });
      continue;
    }
    if (key) seen.add(key);
    kept.push(task);
  }
  if (!removed.size) return { ...process, tasks: kept };
  const tasks = kept.map(task => ({
    ...task,
    next: spliceRemoved(task.next, removed),
  }));
  return { ...process, tasks };
}

function duplicateKey(task: Ns5WorkflowTask): string | null {
  if (task.kind === 'human' && task.journeyRef) return `human|${task.journeyRef}|${task.effect || ''}`;
  if ((task.kind === 'mechanical' || task.kind === 'llm') && task.entityRef) {
    return `${task.kind}|${task.entityRef}|${task.effect || ''}`;
  }
  return null;
}

function spliceRemoved(next: readonly string[], removed: Map<string, string[]>): string[] {
  const expand = (id: string, visiting: Set<string>): string[] => {
    if (!removed.has(id)) return [id];
    if (visiting.has(id)) return [];
    visiting.add(id);
    return (removed.get(id) || []).flatMap(item => expand(item, visiting));
  };
  return unique(next.flatMap(id => expand(id, new Set())));
}

function capitalize(value: string): string {
  return value ? value[0].toUpperCase() + value.slice(1) : value;
}

function memberId(value: string, fallback: string): string {
  const trimmed = (value || '').trim();
  if (MEMBER_ID.test(trimmed)) return trimmed;
  const id = normalizeModuleName(trimmed || fallback, fallback);
  return MEMBER_ID.test(id) ? id : fallback;
}

function entityId(value: string): string {
  return ENTITY_ID.test(value.trim()) ? value.trim() : '';
}

function unique(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    if (!value || seen.has(value)) continue;
    seen.add(value);
    out.push(value);
  }
  return out;
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function strings(value: unknown): string[] {
  return list(value).map(text).filter(Boolean);
}
