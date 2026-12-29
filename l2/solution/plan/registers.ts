/// <mls fileReference="_102035_/l2/solution/plan/registers.ts" enhancement="_blank"/>

/**
 * The registers of a module, built by code from its L4: one for each `crud` or `crudDeactivate` step of a
 * settings journey. Both planners call it. The rules of each register are not here: a model writes them.
 * PURE: the L4 comes in as objects.
 */

import { planRegisterKindOf, planSettingsPages, type PlanReadyPage } from '/_102035_/l2/solution/plan/actors.js';
import type { L4PlanSources } from '/_102035_/l2/solution/plan/check.js';
import {
  planRegisterGrants, planRegisterOpen, planRegisterSight,
  type PlanRegisterGrant,
} from '/_102035_/l2/solution/plan/registerAccess.js';
import type {
  PlanRegister,
  PlanRegisterField,
  PlanRegisterInUse,
  PlanRegisterOperationName,
} from '/_102035_/l2/solution/plan/types.js';
import type {
  Ns5JourneyStep,
  Ns5OntologyAnyEntity,
  Ns5OntologyEntityV3,
  Ns5OntologyFieldV3,
  Ns5OntologyFieldsV3,
  Ns5OntologyValueV3,
} from '/_102035_/l2/solution/types.js';

/** Why something of a register does not fit the form yet. It becomes a line of the log; the rest goes on. */
export type PlanRegisterMisfitReason =
  | 'loginPerson'
  | 'contact'
  | 'objectList'
  | 'unsupportedField'
  | 'secretField'
  | 'externalRecord'
  | 'noEntity'
  | 'secondKeeper'
  | 'mdmDelete'
  | 'noDisplay'
  | 'noGrant'
  | 'deniedField'
  | 'hiddenField'
  | 'noReferenceGrant'
  | 'platformField';

export type PlanRegisterPlatformFieldName = 'name' | 'countryCode' | 'status' | 'privacyConsent' | 'legalName';

/**
 * What the platform refuses a person or a company without, as paths inside `details`, and the rule of the
 * type that says it. The status is written by the platform: by it a screen knows who is inactive.
 */
export const PLAN_REGISTER_PLATFORM = {
  Person: {
    rule: 'rule-person-privacy-consent-required-br-eu',
    fields: ['identification.name', 'identification.countryCode', 'identification.status', 'person.privacyConsent'],
  },
  Company: {
    rule: 'rule-company-legal-name-required',
    fields: ['identification.name', 'identification.countryCode', 'identification.status', 'company.legalName'],
  },
} as const;

/** Only for a role the module registers: a person chosen among the users who sign in is never filled in by it. */
export function planRegisterPlatformOf(
  entity: Ns5OntologyEntityV3,
): typeof PLAN_REGISTER_PLATFORM[keyof typeof PLAN_REGISTER_PLATFORM] | null {
  if (entity.kind !== 'role' || (entity.subtype !== 'Person' && entity.subtype !== 'Company')) return null;
  return 'locate.users' in (entity.capabilities ?? {}) ? null : PLAN_REGISTER_PLATFORM[entity.subtype];
}

export interface PlanRegisterMisfit {
  entity: string;
  reason: PlanRegisterMisfitReason;
  /**
   * `<Entity>.<path>`, when one field stays out and the register goes on; absent = the whole register, but for
   * `contact`, where a contact kept as a link has no field and the register goes on.
   */
  field?: string;
  /** The title of that field, as a person knows it. */
  title?: string;
  /** The field that stayed out was required: the line of the log is an `error`, not a `warning`. */
  required?: true;
}

export interface PlanRegisters {
  registers: PlanRegister[];
  misfits: PlanRegisterMisfit[];
}

export interface PlanRegistersInput {
  moduleName: string;
  sources: Pick<L4PlanSources, 'access' | 'journeys' | 'entities'>;
  /** The id of the frontend in the plan. */
  frontend?: string;
  /** Screens already ready: an actor keeps the id of its Settings page. */
  ready?: readonly PlanReadyPage[];
}

interface Leaf {
  /** Path inside the record. */
  path: string;
  field: Ns5OntologyFieldV3;
}

interface Built {
  path: string;
  out: PlanRegisterField;
  filled: boolean;
}

export { planRegisterKindOf };

export function planRegisters(input: PlanRegistersInput): PlanRegisters {
  const { moduleName, sources, frontend = 'web', ready = [] } = input;
  const entities = new Map(sources.entities.filter(isV3).map(entity => [entity.entityId, entity]));
  const pages = planSettingsPages(sources.journeys, sources.access.actors, ready);
  const loginPeople = new Set(sources.access.actors.map(actor => actor.personEntity).filter(Boolean));
  const registers: PlanRegister[] = [];
  const misfits: PlanRegisterMisfit[] = [];
  const seen = new Set<string>();
  for (const page of pages) {
    for (const journey of sources.journeys) {
      if (journey.group !== 'settings' || journey.business.actorRef !== page.actorRef) continue;
      for (const step of journey.business.steps) {
        const kind = planRegisterKindOf(step);
        if (!kind) continue;
        const name = step.entity;
        const entity = entities.get(name);
        const refuse = (reason: PlanRegisterMisfitReason): void => { misfits.push({ entity: name, reason }); };
        if (seen.has(name)) { refuse('secondKeeper'); continue; }
        seen.add(name);
        if (!entity) { refuse('noEntity'); continue; }
        if (entity.kind === 'external') { refuse('externalRecord'); continue; }
        if (loginPeople.has(name)) { refuse('loginPerson'); continue; }
        if (entity.kind === 'role' && kind === 'crud') { refuse('mdmDelete'); continue; }
        const grants = sources.access.grants.filter(grant => grant.actorRef === page.actorRef);
        if (!planRegisterOpen(planRegisterGrants(grants, name))) { refuse('noGrant'); continue; }
        const inUse = kind === 'crudDeactivate' ? inUseOf(moduleName, entity, step) : null;
        const built = seenBy(grants, entity, entities, fieldsOf(moduleName, entity, entities, inUse, misfits), misfits);
        const fields = built.filter(row => !row.filled).map(row => row.out);
        const readOnly = built.filter(row => row.filled).map(row => row.out);
        const keyOf = keyFinder(name, built);
        const display = keyOf(entity.displayField);
        if (!display) { refuse('noDisplay'); continue; }
        notePlatform(entity, built, inUse, misfits);
        const operations: PlanRegisterOperationName[] = ['list', 'create', 'update'];
        if (kind === 'crudDeactivate') operations.push('deactivate', 'reactivate');
        else operations.push('delete');
        if (hasReference(fields)) operations.push('options');
        noteContact(entity, entities, misfits);
        const docId = keyOf('details.identification.docId');
        const sku = built.find(row => row.path.split('.').pop() === 'sku')?.out.key;
        registers.push({
          entity: name,
          kind,
          pageId: page.pageId,
          step: `${journey.journeyId}.${step.stepId}`,
          store: entity.kind === 'role'
            ? { in: 'mdm', subtype: entity.subtype, roleTag: entity.roleTag }
            : { in: 'module', table: entity.storage.table },
          display,
          fields,
          readOnly,
          inUse,
          unique: uniqueOf(entity, built, keyOf),
          matchBy: matchByOf(entity, built),
          pointedAtBy: pointedAtBy(name, entities),
          search: searchOf(built, [display, docId, sku]),
          filters: fields.filter(field => field.type === 'enum' || field.type === 'boolean' || field.refersTo)
            .map(field => field.key),
          order: [display],
          rules: [],
          operations: operations.map(operation => ({
            name: operation,
            operationId: `${frontend}.${page.pageId}.${operation}${name}`,
            route: `${moduleName}.${page.pageId}.${operation}${name}`,
          })),
        });
      }
    }
  }
  return { registers, misfits };
}

function isV3(entity: Ns5OntologyAnyEntity): entity is Ns5OntologyEntityV3 {
  return 'record' in entity && !!entity.record?.fields;
}

/** A contact kept as a link or as a capability has no field: it is said once for the register all the same. */
function noteContact(
  entity: Ns5OntologyEntityV3,
  entities: ReadonlyMap<string, Ns5OntologyEntityV3>,
  misfits: PlanRegisterMisfit[],
): void {
  const links = Object.values(entity.relationships).filter(link => {
    const target = entities.get(link.to);
    return link.via === 'HasContact'
      && (link.to === 'ContactChannel' || (target?.kind === 'role' && target.subtype === 'ContactChannel'));
  });
  if (!links.length && !('link.contact' in (entity.capabilities ?? {}))) return;
  const required = links.some(link => link.required === true) ? { required: true as const } : {};
  const said = misfits.find(row => row.entity === entity.entityId && row.reason === 'contact');
  if (said) Object.assign(said, required);
  else misfits.push({ entity: entity.entityId, reason: 'contact', ...required });
}

/**
 * What the access of the keeper leaves of a register. A field only seen that is hidden just goes; a field to
 * fill in goes when it is denied, and stays, said, when a list only forgot it. A field that points at another
 * record needs the same access to that record, and to the field that names it: a list of names is access too.
 */
function seenBy(
  grants: readonly PlanRegisterGrant[],
  entity: Ns5OntologyEntityV3,
  entities: ReadonlyMap<string, Ns5OntologyEntityV3>,
  built: readonly Built[],
  misfits: PlanRegisterMisfit[],
): Built[] {
  const own = planRegisterGrants(grants, entity.entityId);
  const see = (field: PlanRegisterField, filled: boolean): PlanRegisterField | undefined => {
    const say = (reason: PlanRegisterMisfitReason, required: boolean): void => {
      if (filled) return;
      misfits.push({
        entity: entity.entityId, reason, field: field.field, title: field.title,
        ...(required ? { required: true as const } : {}),
      });
    };
    let sight = planRegisterSight(own, entity.entityId, field.field);
    if (sight === 'denied') { say('deniedField', field.required); return undefined; }
    if (field.fields) {
      // Inside an object, what is under it decides.
      const inside = field.fields.flatMap(child => see(child, filled) ?? []);
      return inside.length ? { ...field, fields: inside } : undefined;
    }
    if (sight === 'hidden' && filled) return undefined;
    const target = field.refersTo ? entities.get(field.refersTo.entity) : undefined;
    if (target) {
      const counting = planRegisterGrants(grants, target.entityId);
      const name = planRegisterSight(counting, target.entityId, `${target.entityId}.${target.displayField}`);
      if (!planRegisterOpen(counting) || name === 'denied') { say('noReferenceGrant', field.required); return undefined; }
      if (name === 'hidden') {
        // Only seen, it goes: the name would come in the labels.
        if (filled) return undefined;
        sight = name;
      }
    }
    if (sight === 'hidden') say('hiddenField', false);
    return field;
  };
  return built.flatMap(row => {
    const out = see(row.out, row.filled);
    return out ? [{ ...row, out }] : [];
  });
}

/**
 * A register without one of the fields the platform requires is refused by the server: an error. The status
 * is not one: without it nothing is refused, the screen only does not show who is inactive. A field the
 * access denies keeps its own line, as an error: the cause is in the L4.
 */
function notePlatform(
  entity: Ns5OntologyEntityV3,
  built: readonly Built[],
  inUse: PlanRegisterInUse | null,
  misfits: PlanRegisterMisfit[],
): void {
  for (const path of planRegisterPlatformOf(entity)?.fields ?? []) {
    const inside = `details.${path}`;
    const field = `${entity.entityId}.${inside}`;
    if (path === 'identification.status' || built.some(row => row.path === inside) || inUse?.field === field) continue;
    const under = misfits.filter(row => row.entity === entity.entityId
      && (row.field === field || row.field?.startsWith(`${field}.`)));
    for (const row of under) misfits.splice(misfits.indexOf(row), 1);
    const denied = under.find(row => row.reason === 'deniedField');
    misfits.push({
      entity: entity.entityId, reason: denied ? 'deniedField' : 'platformField', field,
      title: under.find(row => row.field === field)?.title ?? path.split('.').pop()!, required: true,
    });
  }
}

/** Where "in use" lives. A table of the module is always only of the module. */
function inUseOf(moduleName: string, entity: Ns5OntologyEntityV3, step: Ns5JourneyStep): PlanRegisterInUse {
  const name = entity.entityId;
  if (entity.kind !== 'role') return { field: `${name}.inUse`, on: true, off: false, where: 'module' };
  if (step.deactivate?.where === 'organization') {
    return { field: `${name}.details.identification.status`, on: 'Active', off: 'Inactive', where: 'organization' };
  }
  return { field: `${name}.details.${moduleName}.inUse`, on: true, off: false, where: 'module' };
}

/** What `fields` and `readOnly` never carry: identity, and the in-use field. */
function skipped(moduleName: string, entity: Ns5OntologyEntityV3, path: string, inUse: PlanRegisterInUse | null): boolean {
  if (path === 'id' || path === 'version') return true;
  // A record of the MDM that stops for everyone has no mark of the module.
  if (entity.kind === 'role' && path === `details.${moduleName}.inUse`) return true;
  if (path === 'details.identification.tags' || path === 'details.identification.subtype') return true;
  // The country says which document and law apply to a person or a company; the L1 writes the organization's on the others.
  if (entity.kind === 'role' && path === 'details.identification.countryCode'
    && entity.subtype !== 'Person' && entity.subtype !== 'Company') return true;
  return !!inUse && inUse.field === `${entity.entityId}.${path}`;
}

/** `details`, and on a role its branches, only group: what is inside them belongs to the record. */
function leaves(entity: Ns5OntologyEntityV3, fields: Ns5OntologyFieldsV3, prefix: string): Leaf[] {
  return Object.entries(fields).flatMap(([name, field]): Leaf[] => {
    const path = prefix ? `${prefix}.${name}` : name;
    const groups = path === 'details' || (entity.kind === 'role' && prefix === 'details' && !!field.owner);
    if (groups) return leaves(entity, field.fields ?? {}, path);
    return [{ path, field }];
  });
}

function fieldsOf(
  moduleName: string,
  entity: Ns5OntologyEntityV3,
  entities: ReadonlyMap<string, Ns5OntologyEntityV3>,
  inUse: PlanRegisterInUse | null,
  misfits: PlanRegisterMisfit[],
): Built[] {
  const found = leaves(entity, entity.record.fields, '')
    .filter(leaf => !leaf.field.derived && !skipped(moduleName, entity, leaf.path, inUse));
  const keys = keysOf(moduleName, found.map(leaf => leaf.path));
  return found.flatMap((leaf, index): Built[] => {
    const key = keys[index];
    const out = fieldOf(entity, entities, leaf.path, key, leaf.field);
    if (!out) return [];
    if ('reason' in out) {
      // What the platform or the module writes and does not fit is only not shown; a contact is said anyway.
      if (!leaf.field.filledBy || out.reason === 'contact') {
        misfits.push({
          entity: entity.entityId,
          reason: out.reason,
          field: `${entity.entityId}.${leaf.path}`,
          title: leaf.field.title ?? leaf.path.split('.').pop()!,
          ...(leaf.field.required === true ? { required: true as const } : {}),
        });
      }
      return [];
    }
    return [{ path: leaf.path, out, filled: !!leaf.field.filledBy }];
  });
}

/**
 * The last name of the path; when two fields share it, the path together (`identificationName`), without the
 * grouping names, or whole when that still repeats.
 */
function keysOf(moduleName: string, paths: readonly string[]): string[] {
  const unique = (keys: string[], next: (path: string) => string): string[] =>
    keys.map((key, index) => keys.indexOf(key) === keys.lastIndexOf(key) ? key : next(paths[index]));
  const last = paths.map(path => path.split('.').pop()!);
  const short = unique(last, path => camel(path.split('.').filter(part => part !== 'details' && part !== moduleName)));
  return unique(short, path => camel(path.split('.')));
}

function fieldOf(
  entity: Ns5OntologyEntityV3,
  entities: ReadonlyMap<string, Ns5OntologyEntityV3>,
  path: string,
  key: string,
  field: Ns5OntologyFieldV3,
): PlanRegisterField | { reason: PlanRegisterMisfitReason } | undefined {
  // A reusable type goes in by its `fields`, when the ontology brings them and it is one value.
  if (field.of && /^Contact/.test(field.of)) return { reason: 'contact' };
  if (field.of && !field.fields) return { reason: 'unsupportedField' };
  if (field.secret || field.display === 'never') return { reason: 'secretField' };
  const composed = field.type === 'object' || !!field.of;
  if (composed && field.collection) return { reason: 'objectList' };
  if (composed && !field.fields) return { reason: 'unsupportedField' };
  const refersTo = referenceOf(entity, entities, path, field);
  // `record` holds the id of another record: without a register to choose from, nobody can type it.
  // Filled by the system, it is only an internal number: it stays out, with nothing to say.
  if (!refersTo && (field.type === 'record' || field.type === 'uuid')) {
    return field.filledBy ? undefined : { reason: 'unsupportedField' };
  }
  let inside: PlanRegisterField[] | undefined;
  if (composed) {
    inside = [];
    for (const [name, child] of Object.entries(field.fields ?? {})) {
      // Inside what a person fills, what the system writes is not asked.
      if (child.derived || (child.filledBy && !field.filledBy)) continue;
      const built = fieldOf(entity, entities, `${path}.${name}`, name, child);
      if (!built) continue;
      if ('reason' in built) return built;
      inside.push(built);
    }
    if (!inside.length) return undefined;
  }
  return {
    key,
    field: `${entity.entityId}.${path}`,
    title: field.title ?? key,
    type: field.type,
    required: field.required === true,
    ...(field.collection ? { list: true as const } : {}),
    ...(field.values ? { values: field.values.map(valueOf) } : {}),
    ...(field.min === undefined ? {} : { min: field.min }),
    ...(field.max === undefined ? {} : { max: field.max }),
    ...(field.precision === undefined ? {} : { precision: field.precision }),
    ...(field.maxLength === undefined ? {} : { maxLength: field.maxLength }),
    ...(field.pattern === undefined ? {} : { pattern: field.pattern }),
    // The default of the platform is one country: a screen must not start with it.
    ...(field.default === undefined || path === 'details.identification.countryCode' ? {} : { default: field.default }),
    // The screen starts with the moment the record is added and the person may change it; the server writes
    // it only when it comes empty. Never written in the L4.
    ...(entity.kind === 'role' && path === 'details.person.privacyConsent.consentedAt' ? { default: 'now' } : {}),
    ...(refersTo ? { refersTo } : {}),
    ...(inside ? { fields: inside } : {}),
  };
}

/** The platform owns the branch of `details` the path is in: only what it owns identifies a record there. */
function ofPlatform(entity: Ns5OntologyEntityV3, path: string): boolean {
  const branch = path.split('.')[1];
  return path.startsWith('details.') && entity.record.fields.details?.fields?.[branch]?.owner === 'platform';
}

/** MDM only: document (type and number), or `sku`, as the platform keeps them. */
function matchByOf(entity: Ns5OntologyEntityV3, built: readonly Built[]): string[][] {
  if (entity.kind !== 'role') return [];
  const platform = built.filter(row => ofPlatform(entity, row.path));
  const key = (name: string): string | undefined => platform.find(row => row.path.split('.').pop() === name)?.out.key;
  const docType = key('docType');
  const docId = key('docId');
  if (docType && docId) return [[docType, docId]];
  const sku = key('sku');
  return sku ? [[sku]] : [];
}

/** The typed text only searches text: a list of values would be searched by its code, not by what is shown. */
function searchOf(built: readonly Built[], keys: readonly (string | undefined)[]): string[] {
  const text = new Set(built.filter(row => row.out.type === 'string' || row.out.type === 'text').map(row => row.out.key));
  return [...new Set(keys.filter((key): key is string => !!key && text.has(key)))];
}

function valueOf(value: Ns5OntologyValueV3): { value: string; title: string } {
  if (typeof value === 'string') return { value, title: value };
  return { value: value.value, title: value.title ?? value.value };
}

/** A field points at another record of the module by a `fk` relationship, or by its own `to`. */
function referenceOf(
  entity: Ns5OntologyEntityV3,
  entities: ReadonlyMap<string, Ns5OntologyEntityV3>,
  path: string,
  field: Ns5OntologyFieldV3,
): PlanRegisterField['refersTo'] | undefined {
  const via = `${entity.entityId}.${path}`;
  const link = Object.values(entity.relationships)
    .find(row => row.mode === 'fk' && row.direction !== 'to' && row.via === via);
  const target = entities.get(link?.to ?? (field.to?.length === 1 ? field.to[0] : ''));
  if (!target) return undefined;
  return { entity: target.entityId, display: target.displayField.split('.').pop()! };
}

function keyFinder(entityId: string, built: readonly Built[]): (path: string) => string | undefined {
  return path => built.find(row => row.path === path || row.out.field === `${entityId}.${path}`)?.out.key;
}

function uniqueOf(
  entity: Ns5OntologyEntityV3,
  built: readonly Built[],
  keyOf: (path: string) => string | undefined,
): string[][] {
  const declared = (entity.uniqueKeys ?? []).flatMap(group => {
    const keys = group.map(id => keyOf(id) ?? built.find(row => row.path.split('.').pop() === id)?.out.key);
    return keys.every((key): key is string => !!key) ? [keys] : [];
  });
  const marked = leaves(entity, entity.record.fields, '')
    .filter(leaf => leaf.field.unique)
    .flatMap(leaf => keyOf(leaf.path) ?? [])
    .filter(key => !declared.some(group => group.length === 1 && group[0] === key));
  return [...declared, ...marked.map(key => [key])];
}

/** Who holds the id of a record of this entity: what stops a delete. */
function pointedAtBy(
  name: string,
  entities: ReadonlyMap<string, Ns5OntologyEntityV3>,
): { entity: string; field: string }[] {
  const found = new Map<string, { entity: string; field: string }>();
  for (const entity of entities.values()) {
    for (const link of Object.values(entity.relationships)) {
      if (link.mode !== 'fk') continue;
      const holder = link.via.split('.')[0];
      const target = link.direction === 'to' ? entity.entityId : link.to;
      if (target === name && entities.has(holder)) found.set(link.via, { entity: holder, field: link.via });
    }
    // A field may point by its own `to` with no relationship; an id already said by one is said once.
    if (entity.kind === 'external') continue;
    for (const path of pointing(entity.record.fields, name, '')) {
      const field = `${entity.entityId}.${path}`;
      found.set(field, { entity: entity.entityId, field });
    }
  }
  return [...found.values()].sort((a, b) => a.field.localeCompare(b.field));
}

/** The paths, at any depth and inside lists too, of the fields that are written and point at `name`. */
function pointing(fields: Ns5OntologyFieldsV3, name: string, prefix: string): string[] {
  return Object.entries(fields).flatMap(([key, field]): string[] => {
    if (field.derived) return [];
    const path = prefix ? `${prefix}.${key}` : key;
    return [...(field.to?.includes(name) ? [path] : []), ...pointing(field.fields ?? {}, name, path)];
  });
}

function hasReference(fields: readonly PlanRegisterField[]): boolean {
  return fields.some(field => !!field.refersTo || hasReference(field.fields ?? []));
}

function camel(parts: readonly string[]): string {
  return parts.map((part, index) => index ? part.charAt(0).toUpperCase() + part.slice(1) : part).join('');
}
