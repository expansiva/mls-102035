/// <mls fileReference="_102035_/l2/solution/gates/ontology30/registerInUse.ts" enhancement="_blank"/>

/**
 * l4_p4_464 s4: "in use" of a `crudDeactivate` register is one field, written by code in a fixed place. Here:
 * where it lives, and what in an entity only says it again (a second field, a state, a transition). A situation
 * that the work itself changes is not this and stays. PURE.
 */

import { ns5RegisterStepKind } from '/_102035_/l2/solution/types.js';
import type { Ns5OntologyEntityV3, Ns5OntologyFieldV3, Ns5OntologyFieldsV3 } from '/_102035_/l2/solution/types.js';

/** A journey as this file reads it. */
export interface Ns5InUseJourney {
  business: {
    steps: ReadonlyArray<{
      kind: string;
      entity: string;
      transitionRef?: string;
      deactivate?: { where: 'module' | 'organization' };
    }>;
  };
}

export interface Ns5InUseContext {
  moduleName: string;
  journeys?: ReadonlyArray<Ns5InUseJourney>;
  workflows?: { processes: ReadonlyArray<{ tasks: ReadonlyArray<{ transitionRef?: string }> }> } | null;
}

export interface Ns5InUseRepeat {
  kind: 'field' | 'state' | 'transition';
  /** Field path, state or transitionId. */
  id: string;
}

const ON = ['active', 'ativo', 'activo', 'inuse', 'emuso', 'enuso', 'enabled'];
const OFF = ['inactive', 'inativo', 'inactivo', 'notinuse', 'outofuse', 'disabled', 'deactivated', 'desativado', 'desactivado', 'foradeuso', 'forauso', 'fueradeuso'];
const FIELD_NAMES = new Set([...ON, ...OFF, 'isactive', 'isinactive', 'isinuse', 'isenabled', 'isdisabled', 'estaativo']);
const VERBS = ['activate', 'deactivate', 'reactivate', 'inactivate', 'ativar', 'desativar', 'reativar', 'inativar', 'activar', 'desactivar', 'reactivar'];

const plain = (value: string): string => value.toLowerCase().replace(/[_\-]/gu, '');
const isUse = (value: string): boolean => ON.includes(plain(value)) || OFF.includes(plain(value));
const isOff = (value: string): boolean => OFF.includes(plain(value));

/** The register step of a record; a record has one in the whole module. */
export function ns5RegisterStepOf(journeys: ReadonlyArray<Ns5InUseJourney>, entityId: string) {
  return journeys.flatMap(journey => journey.business.steps)
    .find(step => step.entity === entityId && !!ns5RegisterStepKind(step));
}

/** The path of "in use" inside the record of a `crudDeactivate`; null for any other record. */
export function ns5InUsePath(entity: Ns5OntologyEntityV3, context: Ns5InUseContext): string | null {
  const step = ns5RegisterStepOf(context.journeys ?? [], entity.entityId);
  if (!step || ns5RegisterStepKind(step) !== 'crudDeactivate' || entity.kind === 'external') return null;
  if (entity.kind !== 'role') return 'inUse';
  return step.deactivate?.where === 'organization'
    ? 'details.identification.status'
    : `details.${context.moduleName}.inUse`;
}

/** The fields the module itself writes: the whole table, or its branch of the organization record. */
function ownFields(entity: Ns5OntologyEntityV3, moduleName: string): [Ns5OntologyFieldsV3 | undefined, string] {
  return entity.kind === 'role'
    ? [entity.record.fields.details?.fields?.[moduleName]?.fields, `details.${moduleName}.`]
    : [entity.record.fields, ''];
}

/** `activeInShop` in `bookShop`: a word of use, "in" and a piece of the name of the module itself, or "module". */
function saysUseInModule(name: string, moduleName: string): boolean {
  const pieces = [moduleName, ...moduleName.split(/(?=[A-Z])/u), 'module', 'modulo', 'módulo'].map(plain).filter(Boolean);
  const said = plain(name);
  return ON.some(word => ['in', 'no', 'na', 'en'].some(link => pieces.some(piece => said === `${word}${link}${piece}`)));
}

function saysUse(name: string, field: Ns5OntologyFieldV3, moduleName: string): boolean {
  if (field.type === 'boolean') return FIELD_NAMES.has(plain(name)) || saysUseInModule(name, moduleName);
  const codes = (field.values ?? []).map(value => typeof value === 'string' ? value : value.value);
  return field.type === 'enum' && codes.length > 1 && codes.every(isUse);
}

function repeatedFields(fields: Ns5OntologyFieldsV3, prefix: string, kept: string, moduleName: string): string[] {
  return Object.entries(fields).flatMap(([name, field]) => {
    const path = `${prefix}${name}`;
    if (path === kept) return [];
    if (field.fields) return repeatedFields(field.fields, `${path}.`, kept, moduleName);
    return !field.derived && saysUse(name, field, moduleName) ? [path] : [];
  });
}

export function ns5InUseRepeats(entity: Ns5OntologyEntityV3, context: Ns5InUseContext): Ns5InUseRepeat[] {
  const kept = ns5InUsePath(entity, context);
  if (!kept) return [];
  const [fields, prefix] = ownFields(entity, context.moduleName);
  const out: Ns5InUseRepeat[] = repeatedFields(fields ?? {}, prefix, kept, context.moduleName).map(id => ({ kind: 'field', id }));
  if (entity.kind !== 'entity') return out;
  // What a journey of work or a process cites stays: it moves the record for a reason of its own.
  const cited = new Set([
    ...(context.journeys ?? []).flatMap(journey => journey.business.steps.map(step => step.transitionRef)),
    ...(context.workflows?.processes ?? []).flatMap(process => process.tasks.map(task => task.transitionRef)),
  ].flatMap(ref => ref ? [ref.split('.').pop()!] : []));
  const transitions = entity.transitions ?? [];
  const reached = new Set(transitions.filter(item => cited.has(item.transitionId)).map(item => item.to));
  const states = (entity.lifecycleStates ?? []).map(item => item.state);
  // A lifecycle of nothing but "in use" and "out of use" goes whole; in a work lifecycle, only "out of use".
  const onlyUse = states.length > 0 && states.every(isUse) && !reached.size;
  const gone = new Set(states.filter(state => onlyUse || (isOff(state) && !reached.has(state))));
  out.push(...[...gone].map(id => ({ kind: 'state' as const, id })));
  const own = plain(entity.entityId);
  out.push(...transitions
    .filter(item => !cited.has(item.transitionId) && (onlyUse || gone.has(item.to)
      || VERBS.some(verb => plain(item.transitionId) === verb || plain(item.transitionId) === `${verb}${own}`)))
    .map(item => ({ kind: 'transition' as const, id: item.transitionId })));
  return out;
}

/** Takes the repeats out of the entity, in place. */
export function removeNs5InUseRepeats(entity: Ns5OntologyEntityV3, context: Ns5InUseContext): Ns5InUseRepeat[] {
  const repeats = ns5InUseRepeats(entity, context);
  if (!repeats.length) return repeats;
  const ids = (kind: Ns5InUseRepeat['kind']) => new Set(repeats.filter(item => item.kind === kind).map(item => item.id));
  const gone = ids('field');
  const states = ids('state');
  const moves = ids('transition');
  const prune = (fields: Ns5OntologyFieldsV3, prefix: string): Ns5OntologyFieldsV3 => Object.fromEntries(
    Object.entries(fields).flatMap(([name, field]) => gone.has(`${prefix}${name}`) ? [] : [[
      name, field.fields ? { ...field, fields: prune(field.fields, `${prefix}${name}.`) } : field,
    ]]),
  ) as Ns5OntologyFieldsV3;
  entity.record = { fields: prune(entity.record.fields, '') };
  if (entity.uniqueKeys) entity.uniqueKeys = entity.uniqueKeys.filter(key => !key.some(id => gone.has(id)));
  if (entity.kind !== 'entity') return repeats;
  if (entity.transitions) {
    entity.transitions = entity.transitions
      .filter(item => !moves.has(item.transitionId))
      .map(item => ({ ...item, from: item.from.filter(state => !states.has(state)) }))
      .filter(item => item.from.length);
    if (!entity.transitions.length) delete entity.transitions;
  }
  if (!states.size) return repeats;
  if (entity.initialState && states.has(entity.initialState)) delete entity.initialState;
  entity.lifecycleStates = (entity.lifecycleStates ?? []).filter(item => !states.has(item.state));
  const status = entity.record.fields.status;
  const values = (status?.values ?? []).filter(value => !states.has(typeof value === 'string' ? value : value.value));
  const fields = { ...entity.record.fields } as Record<string, Ns5OntologyFieldV3>;
  if (!entity.lifecycleStates.length) {
    // The column only held those states.
    delete entity.lifecycleStates;
    delete entity.initialState;
    if (status && !values.length) delete fields.status;
  } else if (status && values.length) {
    fields.status = { ...status, values } as Ns5OntologyFieldV3;
  }
  entity.record = { fields: fields as Ns5OntologyFieldsV3 };
  return repeats;
}
