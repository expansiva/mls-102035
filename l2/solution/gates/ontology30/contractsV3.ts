/// <mls fileReference="_102035_/l2/solution/gates/ontology30/contractsV3.ts" enhancement="_blank"/>

/**
 * The v3 side of `ontology30` (ns5_42): the module ontology written ON TOP of the platform ontology
 * (`/_102034_/l4/ontology/mdm.defs.ts`) instead of beside it — a `role` is a papel over an MDM subtype,
 * an `entity` is a table of the module with columns only where there is an index.
 *
 * ADDITIVE ON PURPOSE. `contracts.ts` next door keeps the v2 names and behaviour untouched: the eleven
 * other modules are still recorded in v2 and `replayRealRuns.test.ts` replays their drafts through those
 * exact functions, byte for byte. ns5_43 T7 says the eleven stay v2 until ns5_44 regenerates them, so a
 * v3 rewrite in place would make that task unsatisfiable. v3 therefore gets its own names and its own
 * file; v2 dies in ns5_44, not here.
 *
 * PURE: no `node:*`, no `mls.stor`, no I/O. The agent reads the files and hands the objects in.
 */

import type {
  DataFamilyOntology,
  MdmDefField,
  MdmDefFields,
  MdmOntology,
  MdmPlatformDefField,
  MdmSubtypeName,
  MdmValueTypeName,
} from '/_102034_/l1/mdm/defs/ontologyTypes.js';
import { isEngineOwned } from '/_102034_/l2/mdm/resolveMdmEntity.js';
import { platformOntologyPath } from '/_102035_/l2/solution/lib.js';
import { ns5RegisterCapabilities } from '/_102035_/l2/solution/entityWriter.js';
import { ns5InUsePath, ns5RegisterStepOf } from '/_102035_/l2/solution/gates/ontology30/registerInUse.js';
import { planRegisterTexts, type PlanRegisterTexts } from '/_102035_/l2/solution/plan/registerTexts.js';
import { planRegisterPlatformOf, type PlanRegisterPlatformFieldName } from '/_102035_/l2/solution/plan/registers.js';
import { ns5LowerCamelId } from '/_102035_/l2/solution/lowerCamelId.js';
import {
  collectNs5CitedProcessStages,
  collectNs5CitedTransitions,
  type Ns5CitedProcessStage,
} from '/_102035_/l2/solution/gates/ontology30/contracts.js';
import {
  NS5_ONTOLOGY_SCHEMA_VERSION_V31,
  type Ns5JourneyStep,
  type Ns5OntologyEntityV3,
  type Ns5OntologyFieldOfRecordV3,
  type Ns5OntologyFieldV3,
  type Ns5OntologyFieldsV3,
  type Ns5OntologyIndexRelationshipV3,
  type Ns5OntologyIndexV3,
  type Ns5OntologyRelationshipV3,
  type Ns5OntologyDetail,
  type Ns5OntologyValueV3,
  ns5RegisterStepKind,
} from '/_102035_/l2/solution/types.js';

const MEMBER_ID = /^[a-z][A-Za-z0-9]*$/;
const ENTITY_ID = /^[A-Z][A-Za-z0-9]*$/;

export const NS5_ONTOLOGY_V3_MAX_PARALLEL = 20 as const;

export const NS5_ONTOLOGY_V3_KINDS = ['role', 'entity', 'external'] as const;
/**
 * The family of the data, by nature (ns5_46): `mdm` is the master record of the organization, `tdm` the
 * movement of this module, `ddm` what is recalculated and has no writer. It decides which catalog the
 * fan-out starts from and which catalog the gate checks the capabilities against.
 */
export const NS5_ONTOLOGY_V3_FAMILIES = ['mdm', 'tdm', 'ddm'] as const;
/**
 * Where the rows live. `platform` is the neutral value of a role — the rows are the platform's, not a
 * table of the module — and is why this is a required enum with three values and not an optional pair
 * (an optional single-valued field arrives at a strict provider as "value or null" and is answered by a
 * coin toss; measured in ns5_28).
 */
export const NS5_ONTOLOGY_V3_STORAGE_KINDS = ['platform', 'relational', 'timeSeries'] as const;
/**
 * Neutral `storageKind` of an `external` entity (l4_p4_107 p2c). The rows live in the connection,
 * not in a table of the module. Kept out of `NS5_ONTOLOGY_V3_STORAGE_KINDS` so a table that says
 * this word still falls back to `relational`. The ontology30 gate (p2d) and the plan schema (p2e)
 * are the places that accept this word.
 */
export const NS5_ONTOLOGY_V3_EXTERNAL_STORAGE_KIND = 'external' as const;
export const NS5_ONTOLOGY_V3_CLASSES = ['core', 'event', 'supporting'] as const;
export const NS5_ONTOLOGY_V3_RELATIONSHIP_TYPES = ['oneToOne', 'oneToMany', 'manyToOne', 'manyToMany'] as const;
/** `composition` never reaches the index: the child is embedded in the parent document. */
export const NS5_ONTOLOGY_V3_MODES = ['fk', 'mdmRelationship', 'throughTable', 'composition'] as const;
export const NS5_ONTOLOGY_V3_INDEX_MODES = ['fk', 'mdmRelationship', 'throughTable'] as const;
export const NS5_ONTOLOGY_V3_CARDINALITIES = ['1:1', '1:N', 'N:1', 'N:N'] as const;
export const NS5_ONTOLOGY_V3_WRITERS = ['journey', 'crud', 'inbound'] as const;
/**
 * ns5_47: `time` is gone. A state is reached because somebody moves the row (`actor`) or because a
 * command of the module does (`command`); what follows from the data itself is a `derived` field.
 */
export const NS5_ONTOLOGY_V3_REACHED_BY = ['actor', 'command'] as const;
/** The record grammar the module shares with the platform, plus `enum`, `object` and `record`. */
export const NS5_ONTOLOGY_V3_FIELD_TYPES = [
  'string', 'text', 'integer', 'number', 'money', 'boolean', 'date', 'timestamp', 'uuid',
  'enum', 'object', 'record',
] as const;

export type Ns5OntologyV3Kind = typeof NS5_ONTOLOGY_V3_KINDS[number];
export type Ns5OntologyV3Family = typeof NS5_ONTOLOGY_V3_FAMILIES[number];
export type Ns5OntologyV3StorageKind = typeof NS5_ONTOLOGY_V3_STORAGE_KINDS[number];
export type Ns5OntologyV3Mode = typeof NS5_ONTOLOGY_V3_MODES[number];

/**
 * The family of an entity, whatever the draft carries. The thirteen recorded modules and the
 * hand-written v3 form were written before the family existed: where it is absent it is derived from
 * the kind, so nothing recorded changes verdict (ns5_46 T6). A family the model DID write is kept as it
 * is — the gate is what says a role has to be `mdm`, and a check that can never fire is no check.
 */
export function ns5FamilyOfV3(entity: { kind: string; family?: string }): Ns5OntologyV3Family {
  const declared = entity.family;
  if (declared && (NS5_ONTOLOGY_V3_FAMILIES as readonly string[]).includes(declared)) {
    return declared as Ns5OntologyV3Family;
  }
  return entity.kind === 'role' ? 'mdm' : 'tdm';
}

/** The branch of `details` only this module writes; the platform declares it as `<moduleId>`. */
export const NS5_PLATFORM_NAMESPACE_KEY = '<moduleId>' as const;
/** The placeholder the platform uses for the one branch that varies per record. */
export const NS5_PLATFORM_SUBTYPE_KEY = '<subtype>' as const;

/**
 * What `details.<moduleName>` says when the prompt asked for nothing of the module's own about the
 * record. Fixed text, never an example: an example is read as a suggestion and comes back as a field.
 */
export const NS5_NAMESPACE_EMPTY_DESCRIPTION =
  'Module namespace; the prompt asked for no data of this module about the record.';

// ---------------------------------------------------------------------------
// Plan
// ---------------------------------------------------------------------------

export interface Ns5OntologyV3PlanEntity {
  entityId: string;
  kind: Ns5OntologyV3Kind;
  /**
   * The family of the data, declared by the plan because it is a decision of the whole: which catalog
   * this entity copies from. Derived from `kind` when the draft does not carry it.
   */
  family: Ns5OntologyV3Family;
  /** `role` only; a key of `mdm.subtypes`. */
  subtype?: string;
  /** `entity` only. */
  class?: typeof NS5_ONTOLOGY_V3_CLASSES[number];
  title: string;
  description: string;
  displayField: string;
  writer?: typeof NS5_ONTOLOGY_V3_WRITERS[number];
  /** Sentence of what a table starts with. Absent means no initial data. A role never carries it. */
  initialData?: string;
  /** Days a row of a `timeSeries` table is kept after it is written; absent = kept forever. Never on a role, an external or a relational table. */
  retentionDays?: number;
  /** Derived: `<moduleName>.<entityId>` on a role. */
  roleTag?: string;
  /** Derived: the platform ontology a role copies from. Never the connection of an `external`. */
  source?: string;
  /** `external` only. The connection the entity is read from, by catalog id. */
  connectionId?: string;
  /**
   * On a table: `target` and `table` are derived, `kind` is what the plan declared (`relational` by
   * default). A role and an `external` have no storage of their own.
   */
  storage?: { target: 'moduleDatabase'; table: string; kind: Exclude<Ns5OntologyV3StorageKind, 'platform'>; retentionDays?: number; timeField?: string };
}

export interface Ns5OntologyV3PlanRelationship {
  relationshipId: string;
  from: string;
  to: string;
  type: typeof NS5_ONTOLOGY_V3_RELATIONSHIP_TYPES[number];
  required: boolean;
  mode: Ns5OntologyV3Mode;
  /** `mode: 'mdmRelationship'`: a `type` of `mdm.relationships`. */
  catalogType?: string;
  roles?: string[];
  /** `mode: 'throughTable'`: the entity walked. */
  through?: string;
  /** `mode: 'fk'`: the column, as `Entity.field`. Derived when the model omits it. */
  field?: string;
  path?: string;
  derived?: true;
  description: string;
}

/** Deterministic form changes recorded on the plan draft; not an LLM field. */
export type Ns5OntologyV3NormalizationKind =
  | 'derivedFromPlatform'
  | 'tightened'
  | 'namespaceEmpty'
  /** l4_p4_443: the settings creates the record and no business journey does; the plan says `crud`. */
  | 'writerFromSettings'
  /** ns5_47: `by: ['system']` is not an actor — it is the absence of one, written as an empty list. */
  | 'systemByCollapsed'
  /** ns5_47: a `ddm` row is derived whole, so a `derived[]` item on it has nothing to add. */
  | 'derivedOnDdmIgnored'
  /** ns5_47: a rule a derived field cites is a rule the entity obeys; it joins `rules`. */
  | 'derivedRuleRefsLifted'
  /** ns5_49: a journey cites `Entity.transitionId` and `by` omitted that actor; normalize adds it. */
  | 'transitionByAdded'
  /** ns5_49: a transition cited only by a process stage has no human author; `by` becomes `[]`. */
  | 'transitionOwnedByProcess'
  /** l4_p4_47: a bare displayField names exactly one path under record.fields. */
  | 'displayFieldResolved'
  | 'displayFieldFromRelationship'
  | 'rulePrefixStripped'
  /** l4_p4_420: a field description cites a catalog capability the entity did not declare; it joins `capabilities`. */
  | 'capabilityFromDescription'
  /** l4_p4_420: a link the creating journey locates or inspects first is chosen by the person; `filledBy: "module"` comes off. */
  | 'chosenLinkFilledByPerson'
  /** l4_p4_420: the `status` of a record with a lifecycle is written by its transitions. */
  | 'statusFilledByModule'
  /** l4_p4_421: the module writes who did something, and the plan has no role of that subtype: it is text. */
  | 'recordWithoutRoleToString'
  /** l4_p4_422: a capability, rule or relationship id outside the spelling is joined as lowerCamel. */
  | 'idToLowerCamel'
  /** l4_p4_422: the plan froze a displayField the entity did not create; the code picks one the entity has. */
  | 'displayFieldChosen'
  /** l4_p4_422: a check that is only about form; `detail` starts with the code of the gate it would have failed. */
  | 'formFixed'
  /** l4_p4_435: no repair round left and no `status` column: the code writes it from `lifecycleStates`. */
  | 'statusColumnFromLifecycle'
  /** l4_p4_445: no `status`, and one `enum` column holds the states: it takes the name. */
  | 'statusColumnFromEnum'
  /** l4_p4_464: the code wrote the in-use field of a register, or a capability its step asks for. */
  | 'registerFromSettings'
  /** l4_p4_464: WARNING: what only said "in use" again was sent back once, came again, and was removed. */
  | 'inUseRepeatedRemoved';

export interface Ns5OntologyV3Normalization {
  kind: Ns5OntologyV3NormalizationKind;
  entityId: string;
  detail: string;
}

export interface Ns5OntologyV3PlanDraft {
  moduleName: string;
  businessDomain: string;
  entities: Ns5OntologyV3PlanEntity[];
  relationships: Ns5OntologyV3PlanRelationship[];
  normalizations?: Ns5OntologyV3Normalization[];
}

// ---------------------------------------------------------------------------
// small readers
// ---------------------------------------------------------------------------

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function bool(value: unknown): boolean {
  return value === true;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  const found = text(value);
  return (allowed as readonly string[]).includes(found) ? found as T : fallback;
}

function optionalOneOf<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  const found = text(value);
  return (allowed as readonly string[]).includes(found) ? found as T : undefined;
}

function uncapitalize(name: string): string {
  return name ? name[0].toLowerCase() + name.slice(1) : name;
}

/**
 * A keyed collection, however it arrives. The ARTIFACT keeps string-keyed maps (`record.fields`,
 * `capabilities`, `relationships`) because that is what a reader wants; the TOOL SCHEMA cannot ask for
 * one — a strict tool schema has to declare `additionalProperties: false` on every object, so an open
 * key set is not expressible (`toolSchemaLint.ts:59-65`, and the providers' own strict mode). The tool
 * therefore takes arrays of `{ id, ... }` and this is where they become the map. A map is still read,
 * so a hand-written fixture and a repaired draft both go through unchanged.
 */
function keyed(value: unknown, idKey = 'id'): Record<string, unknown> {
  if (Array.isArray(value)) {
    const out: Record<string, unknown> = {};
    for (const item of value) {
      const raw = record(item);
      const id = text(raw[idKey]) || text(raw.id) || text(raw.fieldId) || text(raw.name);
      if (!id) continue;
      const { [idKey]: _dropped, ...rest } = raw;
      out[id] = rest;
    }
    return out;
  }
  return record(value);
}

// ---------------------------------------------------------------------------
// T2 — the plan
// ---------------------------------------------------------------------------

/**
 * The frozen cross-entity plan, v3. The model writes `entities` and `relationships`; `roleTag`,
 * `storage` and role `source` are derived here and never asked for. An `external` writes `connectionId`.
 */
export function normalizeNs5OntologyPlanV3(value: unknown, moduleName: string): Ns5OntologyV3PlanDraft {
  const root = record(value);
  const normalizations: Ns5OntologyV3Normalization[] = [];
  const entities = list(root.entities)
    .map(item => normalizePlanEntity(item, moduleName, normalizations))
    .filter(entity => entity.entityId);
  const known = new Set(entities.map(entity => entity.entityId));
  const relationships = list(root.relationships)
    .map(item => normalizePlanRelationship(item, known))
    .filter(item => item.relationshipId);
  normalizePlanForm(entities, relationships, normalizations);
  return {
    moduleName: text(root.moduleName) || moduleName,
    businessDomain: text(root.businessDomain),
    entities,
    relationships,
    ...(normalizations.length ? { normalizations } : {}),
  };
}

function normalizePlanEntity(
  value: unknown,
  moduleName: string,
  normalizations: Ns5OntologyV3Normalization[],
): Ns5OntologyV3PlanEntity {
  const raw = record(value);
  const entityId = text(raw.entityId);
  const kind = oneOf(raw.kind, NS5_ONTOLOGY_V3_KINDS, 'entity');
  const family = ns5FamilyOfV3({ kind, family: text(raw.family) });
  if (!text(raw.family)) {
    normalizations.push({ kind: 'derivedFromPlatform', entityId, detail: `family ${family} (derived from kind ${kind})` });
  }
  const base: Ns5OntologyV3PlanEntity = {
    entityId,
    kind,
    family,
    title: text(raw.title) || entityId,
    description: text(raw.description),
    displayField: text(raw.displayField),
  };
  const writer = optionalOneOf(raw.writer, NS5_ONTOLOGY_V3_WRITERS);
  // `journey` is the default and stays out of the artifact, except on a series someone writes: there it says "this series has a writer", which is what tells it from a recalculated one (l4_p4_157).
  const writtenSeries = kind === 'entity' && family === 'tdm' && text(raw.storageKind) === 'timeSeries';
  if (writer && (writer !== 'journey' || writtenSeries)) base.writer = writer;
  // Kept as written so the gate can refuse it on a role, an external or out of range; only a positive integer reaches `storage`.
  if (typeof raw.retentionDays === 'number' && Number.isFinite(raw.retentionDays)) base.retentionDays = raw.retentionDays;
  if (kind === 'external') {
    const connectionId = text(raw.connectionId);
    if (MEMBER_ID.test(connectionId)) {
      base.connectionId = connectionId;
    }
    return base;
  }
  const initialData = text(raw.initialData);
  if (initialData) base.initialData = initialData;
  if (kind === 'role') {
    base.subtype = text(raw.subtype);
    base.roleTag = `${moduleName}.${entityId}`;
    base.source = platformOntologyPath();
    normalizations.push({
      kind: 'derivedFromPlatform',
      entityId,
      detail: `roleTag ${base.roleTag}; source ${base.source}`,
    });
    return base;
  }
  base.class = oneOf(raw.class, NS5_ONTOLOGY_V3_CLASSES, 'core');
  const storageKind = oneOf(raw.storageKind, NS5_ONTOLOGY_V3_STORAGE_KINDS, 'relational');
  base.storage = {
    target: 'moduleDatabase',
    table: `${moduleName}_${entityId}`.toLowerCase(),
    // `platform` is the neutral value of a role; on a table it means nothing was said.
    kind: storageKind === 'platform' ? 'relational' : storageKind,
    ...(Number.isInteger(base.retentionDays) && (base.retentionDays as number) > 0 ? { retentionDays: base.retentionDays as number } : {}),
  };
  normalizations.push({
    kind: 'derivedFromPlatform',
    entityId,
    detail: `storage.table ${base.storage.table}`,
  });
  return base;
}

function normalizePlanRelationship(value: unknown, known: ReadonlySet<string>): Ns5OntologyV3PlanRelationship {
  const raw = record(value);
  const relationshipId = text(raw.relationshipId);
  const from = text(raw.from);
  const to = text(raw.to);
  const mode = oneOf(raw.mode, NS5_ONTOLOGY_V3_MODES, 'fk');
  const out: Ns5OntologyV3PlanRelationship = {
    relationshipId,
    from,
    to,
    type: oneOf(raw.type, NS5_ONTOLOGY_V3_RELATIONSHIP_TYPES, 'manyToOne'),
    required: bool(raw.required),
    mode,
    description: text(raw.description),
  };
  const roles = list(raw.roles).map(text).filter(Boolean);
  if (roles.length) out.roles = roles;
  if (mode === 'mdmRelationship') {
    const catalogType = text(raw.catalogType);
    if (catalogType) out.catalogType = catalogType;
    return out;
  }
  if (mode === 'throughTable') {
    const through = text(raw.through);
    if (through) out.through = through;
    const path = text(raw.path);
    if (path) out.path = path;
    out.derived = true;
    return out;
  }
  if (mode === 'fk') {
    // `field` is the column on the `from` side; derive `Entity.<entity>Id` when it is missing.
    const written = text(raw.field);
    out.field = written || (known.has(from) ? `${from}.${uncapitalize(to)}Id` : '');
    return out;
  }
  return out;
}

// ---------------------------------------------------------------------------
// l4_p4_422 — what is only form: the code writes what the gate would ask for, and records it
// ---------------------------------------------------------------------------

/** A module prefix that differs only in case, `_` or `-` (the model copies the table name) is the module's. */
function moduleSpelledId(id: string, moduleName: string): string {
  const dot = id.indexOf('.');
  const plain = (value: string) => value.replace(/[_\-]/gu, '').toLowerCase();
  return dot > 0 && plain(id.slice(0, dot)) === plain(moduleName) ? `${moduleName}${id.slice(dot)}` : id;
}

/** The plan rows of the table of l4_p4_422. */
function normalizePlanForm(
  entities: Ns5OntologyV3PlanEntity[],
  relationships: Ns5OntologyV3PlanRelationship[],
  normalizations: Ns5OntologyV3Normalization[],
): void {
  const fixed = (entityId: string, detail: string) => normalizations.push({ kind: 'formFixed', entityId, detail });
  for (const entity of entities) {
    if (entity.family === 'ddm' && entity.writer) {
      fixed(entity.entityId, `NS5_ONTOLOGY_DDM_HAS_WRITER: writer ${entity.writer} removed`);
      delete entity.writer;
    }
    if (entity.kind === 'external' && entity.retentionDays !== undefined) {
      fixed(entity.entityId, 'NS5_ONTOLOGY_EXTERNAL_RETENTION: retentionDays removed');
      delete entity.retentionDays;
    }
  }
  const taken = new Set(relationships.map(row => row.relationshipId));
  const renamed: Array<[string, string]> = [];
  for (const row of relationships) {
    const id = ns5LowerCamelId(row.relationshipId);
    if (id === row.relationshipId || taken.has(id)) continue;
    taken.add(id);
    renamed.push([row.relationshipId, id]);
    normalizations.push({ kind: 'idToLowerCamel', entityId: row.from, detail: `relationship ${row.relationshipId} → ${id}` });
    row.relationshipId = id;
  }
  for (const row of relationships) {
    for (const [was, id] of renamed) {
      if (row.path) row.path = row.path.replace(new RegExp(`(?<!\\w)${was.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}(?!\\w)`, 'gu'), id);
    }
  }
}

/** Cardinality seen from this entity, given the plan row. */
export function expectedNs5CardinalityV3(type: string, side: 'from' | 'to'): '1:1' | '1:N' | 'N:1' | 'N:N' {
  if (type === 'oneToOne') return '1:1';
  if (type === 'manyToMany') return 'N:N';
  if (type === 'oneToMany') return side === 'from' ? '1:N' : 'N:1';
  return side === 'from' ? 'N:1' : '1:N';
}

/**
 * The entity rows of the table of l4_p4_422, called before the gate. The rows the normalizer already covers
 * elsewhere (details, external record, namespace text, the id of the relationship) are not repeated here.
 */
function normalizeEntityForm(
  entity: Ns5OntologyEntityV3,
  family: Ns5OntologyV3Family,
  context: Ns5OntologyV3EntityContext,
  normalizations: Ns5OntologyV3Normalization[],
): void {
  const entityId = entity.entityId;
  const fixed = (detail: string) => normalizations.push({ kind: 'formFixed', entityId, detail });
  const joined = (detail: string) => normalizations.push({ kind: 'idToLowerCamel', entityId, detail });

  // capabilities: the spelling of a module id, and the sentence of a catalog id
  if (entity.kind === 'external') {
    if (Object.keys(entity.capabilities).length) {
      fixed('NS5_ONTOLOGY_EXTERNAL_CAPABILITIES: capabilities removed');
      entity.capabilities = {};
    }
  } else {
    const prefix = `${context.moduleName}.`;
    const catalog: Readonly<Record<string, unknown>> | undefined =
      (family === 'mdm' ? context.mdm : family === 'ddm' ? context.ddm : context.tdm)?.capabilities;
    const written = Object.entries(entity.capabilities as Record<string, string>);
    const taken = new Set(written.map(([id]) => id));
    const capabilities: Record<string, string> = {};
    for (const [was, sentence] of written) {
      let id = was;
      const spelled = moduleSpelledId(was, context.moduleName);
      if (spelled.startsWith(prefix)) {
        const next = `${prefix}${ns5LowerCamelId(spelled.slice(prefix.length))}`;
        if (next !== was && !taken.has(next)) {
          id = next;
          taken.add(next);
          joined(`capability ${was} → ${next}`);
        }
      }
      if (sentence) {
        capabilities[id] = sentence;
        continue;
      }
      const entry = catalog?.[id];
      const fromCatalog = typeof entry === 'string' ? entry : text(record(entry).sentence);
      if (fromCatalog) {
        capabilities[id] = fromCatalog;
        fixed(`NS5_ONTOLOGY_CAPABILITY_EMPTY: ${id} took the sentence of the catalog`);
      } else if (id.startsWith(prefix)) {
        fixed(`NS5_ONTOLOGY_CAPABILITY_EMPTY: ${id} removed`);
      } else {
        capabilities[id] = sentence;
      }
    }
    entity.capabilities = capabilities;
  }

  // rules, and the transitions that cite them
  const rules = new Set(entity.rules);
  const renamed = new Map<string, string>();
  for (const id of entity.rules) {
    // A module prefix that stayed is a collision `stripModulePrefixFromRules` left for the gate.
    if (id in context.mdm.rules || id.startsWith('rule-') || id.startsWith(`${context.moduleName}.`)) continue;
    const next = ns5LowerCamelId(id);
    if (next === id || rules.has(next)) continue;
    rules.add(next);
    renamed.set(id, next);
    joined(`rule ${id} → ${next}`);
  }
  if (renamed.size) {
    entity.rules = entity.rules.map(id => renamed.get(id) ?? id);
    if (entity.kind === 'entity' && entity.transitions) {
      entity.transitions = entity.transitions.map(item => item.ruleRefs
        ? { ...item, ruleRefs: item.ruleRefs.map(id => renamed.get(id) ?? id) }
        : item);
    }
  }

  // links: only the plan's, with the plan's cardinality
  const rows = new Map(context.plan.relationships.map(row => [row.relationshipId, row]));
  const links: Record<string, Ns5OntologyRelationshipV3> = {};
  for (const [name, link] of Object.entries(entity.relationships)) {
    const row = rows.get(link.relationshipId);
    const side = row?.from === entityId ? 'from' : row?.to === entityId ? 'to' : undefined;
    if (!row || !side) {
      fixed(`${row ? 'NS5_ONTOLOGY_RELATIONSHIP_SIDE' : 'NS5_ONTOLOGY_RELATIONSHIP_UNKNOWN'}: relationships.${name} (${link.relationshipId}) removed`);
      continue;
    }
    const cardinality = expectedNs5CardinalityV3(row.type, side);
    if (link.cardinality !== cardinality) {
      fixed(`NS5_ONTOLOGY_CARDINALITY_INCOHERENT: ${name} ${link.cardinality} → ${cardinality}`);
    }
    links[name] = { ...link, cardinality };
  }
  entity.relationships = links;

  if (entity.kind === 'entity') normalizeTableForm(entity, family, context, fixed);
}

function normalizeTableForm(
  entity: Ns5OntologyEntityV3 & { kind: 'entity' },
  family: Ns5OntologyV3Family,
  context: Ns5OntologyV3EntityContext,
  fixed: (detail: string) => void,
): void {
  const fields = { ...entity.record.fields } as Record<string, FieldDraftV3>;
  const details: Record<string, FieldDraftV3> = { ...(fields.details?.fields ?? {}) };
  // the key of an fk is the column the plan declared
  const planned = new Set(context.plan.entities.map(item => item.entityId));
  const own = `${entity.entityId}.`;
  for (const row of context.plan.relationships) {
    if (row.mode !== 'fk' || !row.field?.startsWith(own)) continue;
    const id = row.field.slice(own.length);
    if (!id || id.includes('.') || id in fields || !planned.has(row.to)) continue;
    const inside = details[id];
    delete details[id];
    fields[id] = {
      ...(inside?.title ? { title: inside.title } : {}),
      ...(inside?.description ? { description: inside.description } : {}),
      type: 'record',
      to: [row.to],
      indexed: true,
      ...(row.required ? { required: true } : {}),
      ...(family === 'ddm' ? { derived: true } : {}),
    };
    fixed(`NS5_ONTOLOGY_FK_FIELD_UNRESOLVED: column ${id} created for ${row.relationshipId}`);
  }
  for (const [id, field] of Object.entries(fields)) {
    if (id === 'id' || id === 'version' || id === 'details') continue;
    if (field.type === 'object') {
      if (id in details) continue;
      const { indexed: _indexed, ...moved } = field;
      details[id] = moved;
      delete fields[id];
      fixed(`NS5_ONTOLOGY_COLUMN_IS_OBJECT: ${id} moved into details`);
    } else if (field.indexed !== true) {
      fields[id] = { ...field, indexed: true };
      fixed(`NS5_ONTOLOGY_COLUMN_WITHOUT_INDEX: ${id} indexed`);
    }
  }
  if (fields.details) fields.details = { ...fields.details, fields: details };
  const groups = (items: Record<string, FieldDraftV3>, prefix: string) => {
    for (const [id, field] of Object.entries(items)) {
      if (!field.fields) continue;
      if (field.filledBy !== undefined) {
        delete field.filledBy;
        fixed(`NS5_ONTOLOGY_GROUP_FILLED_BY: ${prefix}${id}.filledBy removed`);
      }
      groups(field.fields as Record<string, FieldDraftV3>, `${prefix}${id}.`);
    }
  };
  groups(fields, '');
  entity.record = { fields: closeFields(fields) };
  if (entity.storage.timeField !== undefined && entity.storage.kind !== 'timeSeries') {
    const { timeField, ...storage } = entity.storage;
    entity.storage = storage;
    fixed(`NS5_ONTOLOGY_TIMEFIELD_NOT_TIMESERIES: timeField ${timeField} removed`);
  }
  if (family === 'ddm' && entity.uniqueKeys?.length) {
    delete entity.uniqueKeys;
    fixed('NS5_ONTOLOGY_DDM_UNIQUE_KEY: uniqueKeys removed');
  }
}

/**
 * The plan freezes `displayField` before any field exists, and the entity repair cannot change it. When the
 * entity did not create it, the code picks: the same field id elsewhere in the record, the first required and
 * unique text, the first required text, the sequence number. None of them: the gate says so.
 */
function chooseDisplayField(
  entity: Ns5OntologyEntityV3,
  normalizations: Ns5OntologyV3Normalization[],
): void {
  if (!entity.displayField || ns5ResolvableFieldIdsV3(entity).includes(entity.displayField)) return;
  const scalars = (fields: Ns5OntologyFieldsV3, prefix = ''): Array<[string, Ns5OntologyFieldV3]> =>
    Object.entries(fields).flatMap(([id, field]): Array<[string, Ns5OntologyFieldV3]> => {
      if (field.collection || (!prefix && (id === 'id' || id === 'version'))) return [];
      return field.fields ? scalars(field.fields, `${prefix}${id}.`) : field.type === 'object' ? [] : [[`${prefix}${id}`, field]];
    });
  const candidates = scalars(entity.record.fields);
  const name = entity.displayField.split('.').pop() as string;
  const requiredText = ([, field]: [string, Ns5OntologyFieldV3]) =>
    !!field.required && (field.type === 'string' || field.type === 'text');
  const uniqueKeys = 'uniqueKeys' in entity ? entity.uniqueKeys ?? [] : [];
  const sequence = () => candidates.find(([, field]) => field.description?.includes('sequence.next'))
    ?? ('sequence.next' in entity.capabilities
      ? candidates.find(([path]) => /(number|numero|sequence)$/iu.test(path))
      : undefined);
  const chosen = candidates.find(([path]) => path === name || path.endsWith(`.${name}`))
    ?? candidates.find(item => requiredText(item)
      && (!!item[1].unique || uniqueKeys.some(key => key.length === 1 && key[0] === item[0])))
    ?? candidates.find(requiredText)
    ?? sequence();
  if (!chosen) return;
  normalizations.push({ kind: 'displayFieldChosen', entityId: entity.entityId, detail: `${entity.displayField} → ${chosen[0]}` });
  entity.displayField = chosen[0];
}

// ---------------------------------------------------------------------------
// T3 / T4 — the entity
// ---------------------------------------------------------------------------

/**
 * l4_p4_264: a field as the readers below build it, from what the model wrote. `Ns5OntologyFieldsV3` says an
 * enum carries `values`; the tool schema (`ontology-entity-v3.schema.json`) refuses an enum without them before
 * this code runs, so the form is closed in ONE place, `closeFields`, and not field by field.
 */
type FieldDraftV3 = Omit<Ns5OntologyFieldV3, 'fields'> & { fields?: Readonly<Record<string, FieldDraftV3>> };

function closeFields(fields: Readonly<Record<string, FieldDraftV3>>): Ns5OntologyFieldsV3 {
  return fields as Ns5OntologyFieldsV3;
}

/**
 * ns5_47 — one value of the row nobody writes: it is computed when the row is read, from this same row
 * or from rows linked to it. It is NOT a lifecycle state: `status` keeps only what an actor or a
 * command puts there. `description` states the condition, in the user language, and what it reads.
 * The model writes this list on the entity; it is folded into the record here.
 */
export interface Ns5OntologyV3DerivedItem {
  id: string;
  type: Ns5OntologyFieldV3['type'];
  title: string;
  description: string;
  ruleRefs: string[];
  /** l4_p4_264: the closed domain of a derived `enum`; the tool schema requires it there. */
  values?: Ns5OntologyValueV3[];
}

/** Journeys, in the only shape the citation walk reads. */
export type Ns5OntologyV3JourneyView = {
  business: {
    actorRef?: string;
    steps: ReadonlyArray<{
      kind: string;
      entity: string;
      stepId?: string;
      effect?: Ns5JourneyStep['effect'];
      transitionRef?: string;
      deactivate?: Ns5JourneyStep['deactivate'];
    }>;
  };
};

export interface Ns5OntologyV3EntityContext {
  moduleName: string;
  mdm: MdmOntology;
  /** The table catalogs. Without the one of the entity's family no capability is added from a description. */
  tdm?: DataFamilyOntology;
  ddm?: DataFamilyOntology;
  plan: Ns5OntologyV3PlanDraft;
  /** ns5_49: who cited each transition. A journey act gives it an actor; a process stage owns it. */
  journeys?: readonly Ns5OntologyV3JourneyView[];
  /** The language of what the code itself writes on a record; none is English. */
  userLanguage?: string;
  /** ns5_49: workflows50 runs before this step; its mechanical/llm stages declare what to honour. */
  workflows?: { processes: ReadonlyArray<{ processId?: string; tasks: ReadonlyArray<{ taskId?: string; kind: string; entityRef?: string; effect?: 'create' | 'update' | 'transition'; transitionRef?: string }> }> } | null;
}

/**
 * One entity, in the form the file is written in. The model writes the tree, the links it reads, the
 * capabilities and the rules; everything the platform already knows is filled in here.
 */
export function normalizeNs5OntologyEntityV3(
  value: unknown,
  entityId: string,
  context: Ns5OntologyV3EntityContext,
  normalizations: Ns5OntologyV3Normalization[] = [],
): Ns5OntologyEntityV3 | null {
  const frozen = context.plan.entities.find(item => item.entityId === entityId);
  if (!frozen) return null;
  const raw = record(value);
  const relationships = normalizeEntityRelationships(raw.relationships, entityId, context, normalizations);
  const capabilities = normalizeCapabilities(raw.capabilities);
  const family = ns5FamilyOfV3(frozen);
  // A `ddm` row is derived whole (`normalizeTableRecord` marks every field), so a `derived[]` item on it
  // would only repeat what the family already says: it is dropped, on the record, not in silence.
  const derivedItems = family === 'ddm' ? [] : normalizeDerivedItems(raw.derived);
  if (family === 'ddm') {
    for (const item of normalizeDerivedItems(raw.derived)) {
      normalizations.push({ kind: 'derivedOnDdmIgnored', entityId, detail: `derived.${item.id}` });
    }
  }
  const written = stripModulePrefixFromRules(list(raw.rules).map(text).filter(Boolean), entityId, context.moduleName, normalizations);
  const cited = derivedItems.flatMap(item => item.ruleRefs).filter(id => !written.includes(id));
  if (cited.length) {
    normalizations.push({ kind: 'derivedRuleRefsLifted', entityId, detail: `rules += ${[...new Set(cited)].join(', ')}` });
  }
  const rules = [...written, ...new Set(cited)];
  const common = {
    schemaVersion: NS5_ONTOLOGY_SCHEMA_VERSION_V31,
    moduleName: context.moduleName,
    entityId,
    title: frozen.title,
    description: frozen.description,
    displayField: frozen.displayField,
    relationships,
    capabilities,
    rules,
    ...(frozen.writer ? { writer: frozen.writer } : {}),
  };
  const uniqueKeys = list(raw.uniqueKeys)
    .map(item => list(Array.isArray(item) ? item : record(item).fields).map(text).filter(Boolean))
    .filter(item => item.length > 0);
  const lifecycleStates = normalizeLifecycleStates(raw.lifecycleStates);
  const initialState = typeof raw.initialState === 'string' ? raw.initialState.trim() : '';
  const transitions = applyCitedTransitionOwners(
    normalizeTransitions(raw.transitions, entityId, normalizations),
    entityId,
    context,
    normalizations,
  );

  const built: Ns5OntologyEntityV3 = frozen.kind === 'role'
    ? {
      ...common,
      kind: 'role',
      subtype: frozen.subtype as MdmSubtypeName,
      roleTag: frozen.roleTag ?? `${context.moduleName}.${entityId}`,
      source: frozen.source ?? platformOntologyPath(),
      record: { fields: normalizeRoleRecord(raw.record, entityId, frozen.subtype as MdmSubtypeName, context, normalizations, derivedItems) },
      ...(uniqueKeys.length ? { uniqueKeys } : {}),
    }
    : frozen.kind === 'external'
    ? {
      ...common,
      kind: 'external',
      connectionId: frozen.connectionId ?? '',
      record: { fields: normalizeExternalRecord(raw.record) },
    }
    : {
      ...common,
      kind: 'entity',
      class: frozen.class ?? 'core',
      storage: {
        ...(frozen.storage ?? { target: 'moduleDatabase', table: `${context.moduleName}_${entityId}`.toLowerCase(), kind: 'relational' }),
        // The entity step names the field that is the time of the fact (l4_p4_158); kept as written so the gate can judge it.
        ...(text(raw.timeField) ? { timeField: text(raw.timeField) } : {}),
      },
      record: { fields: normalizeTableRecord(raw.record, entityId, family, normalizations, derivedItems) },
      ...(frozen.initialData ? { initialData: frozen.initialData } : {}),
      ...(uniqueKeys.length ? { uniqueKeys } : {}),
      ...(lifecycleStates.length ? { lifecycleStates } : {}),
      ...(initialState ? { initialState } : {}),
      ...(transitions.length ? { transitions } : {}),
    };
  normalizeEntityForm(built, family, context, normalizations);
  resolveBareDisplayField(built, frozen.displayField, normalizations);
  chooseDisplayField(built, normalizations);
  addCitedCapabilities(built, family, context, normalizations);
  clearChosenLinks(built, context, normalizations);
  fillStatusByModule(built, normalizations);
  writeUnplannedRecordAsString(built, context, normalizations);
  requireKeyedLinks(built, normalizations);
  writeRegisterSupport(built, family, context, normalizations);
  return built;
}

/**
 * l4_p4_464 s4: what a register step needs of its record is written by code: the in-use field of a
 * `crudDeactivate`, in its fixed place, the capabilities of the kind and, on a person or a company, what the
 * platform refuses the record without (s6).
 */
function writeRegisterSupport(
  entity: Ns5OntologyEntityV3,
  family: Ns5OntologyV3Family,
  context: Ns5OntologyV3EntityContext,
  normalizations: Ns5OntologyV3Normalization[],
): void {
  const step = ns5RegisterStepOf(context.journeys ?? [], entity.entityId);
  if (!step || entity.kind === 'external') return;
  const wrote = (detail: string) => normalizations.push({ kind: 'registerFromSettings', entityId: entity.entityId, detail });
  writePlatformFields(entity, context, wrote);
  const path = ns5InUsePath(entity, context);
  const texts = planRegisterTexts(context.userLanguage ?? '');
  const mark: FieldDraftV3 = {
    type: 'boolean', filledBy: 'module', default: true, title: texts.inUseTitle, description: texts.inUseDescription,
  };
  if (path && entity.kind === 'entity') {
    entity.record = { fields: closeFields({ ...entity.record.fields, inUse: { ...mark, indexed: true } }) };
    wrote(`record.fields.${path}`);
  } else if (path && entity.kind === 'role') {
    const details = entity.record.fields.details!;
    const [, branch, id] = path.split('.');
    const group = details.fields![branch];
    // "In use" of the organization is the platform's own field: it is only copied when the model dropped it.
    const field = id === 'status'
      ? group.fields?.status ?? closeFields({ status: fromPlatform(context.mdm.groups.identification.fields?.status) }).status
      : closeFields({ mark }).mark;
    const empty = group.description === NS5_NAMESPACE_EMPTY_DESCRIPTION;
    entity.record = { fields: { ...entity.record.fields, details: { ...details, fields: { ...details.fields, [branch]: {
      ...group,
      ...(empty ? { description: context.mdm.groups['<moduleId>'].description } : {}),
      fields: { ...group.fields, [id]: field },
    } } } } };
    wrote(`record.fields.${path}`);
  }
  const catalog = (family === 'mdm' ? context.mdm : context.tdm)?.capabilities;
  const capabilities: Record<string, string | undefined> = { ...entity.capabilities };
  for (const id of ns5RegisterCapabilities(step, entity.kind === 'role')) {
    if (id in capabilities) continue;
    const entry = catalog?.[id];
    capabilities[id] = (typeof entry === 'string' ? entry : text(record(entry).sentence)) || step.kind;
    wrote(`capabilities += ${id}`);
  }
  entity.capabilities = capabilities;
}

/**
 * A person or a company the module registers carries what the platform requires, taken from its catalog. A
 * field the model wrote stays as written; the consent is completed with the required fields of its type. The
 * country never starts with the default of the platform, which is one country.
 */
function writePlatformFields(
  entity: Ns5OntologyEntityV3,
  context: Ns5OntologyV3EntityContext,
  wrote: (detail: string) => void,
): void {
  const required = planRegisterPlatformOf(entity);
  if (!required || entity.kind !== 'role') return;
  const texts = planRegisterTexts(context.userLanguage ?? '');
  const tag = (context.userLanguage ?? '').trim().toLowerCase().split('-')[0];
  const language = tag === 'pt' ? 'pt-BR' : tag === 'es' ? 'es' : 'en';
  const details = entity.record.fields.details!;
  const branches = { ...details.fields };
  for (const path of required.fields) {
    const [branch, id] = path.split('.') as [string, PlanRegisterPlatformFieldName];
    const platform: MdmPlatformDefField | undefined = branch === 'identification'
      ? context.mdm.groups.identification.fields?.[id]
      : context.mdm.subtypes[entity.subtype].fields[id];
    const group = branches[branch]!;
    let field = group.fields?.[id];
    const at = `record.fields.details.${path}`;
    if (!field) {
      const { default: _country, ...draft } = fromPlatform(platform);
      field = closeFields({ [id]: {
        ...draft,
        title: platform?.titles?.[language] ?? texts.platformFields[id].title,
        description: texts.platformFields[id].description,
      } })[id];
      wrote(at);
    }
    if (id === 'countryCode' && field.default !== undefined) {
      const { default: _country, ...rest } = field;
      field = rest;
      wrote(`${at}.default removed`);
    }
    if (field.of) {
      const type = context.mdm.types[field.of as MdmValueTypeName];
      const missing = Object.entries(type).filter(([name, inner]) => inner.required && !field!.fields?.[name]);
      if (missing.length) {
        const drafts = missing.map(([name, inner]) => [name, {
          ...fromPlatform(inner), title: texts.consentFields[name as keyof typeof texts.consentFields] ?? name,
        }] as const);
        field = { ...field, fields: { ...field.fields, ...closeFields(Object.fromEntries(drafts)) } };
        wrote(`${at}.fields += ${missing.map(([name]) => name).join(', ')}`);
      }
    }
    if (id === 'privacyConsent') field = consentAsKept(field, texts, at, wrote);
    branches[branch] = { ...group, fields: { ...group.fields, [id]: field } };
  }
  entity.record = { fields: { ...entity.record.fields, details: { ...details, fields: branches } } };
  if (required.rule in context.mdm.rules && !entity.rules.includes(required.rule)) {
    entity.rules = [...entity.rules, required.rule];
    wrote(`rules += ${required.rule}`);
  }
}

/** How a consent is obtained: the examples of the platform, in a list to choose from. */
const CONSENT_CHANNELS = ['web-signup', 'paper-form', 'whatsapp', 'verbal'] as const;

/**
 * Nobody types a version or a way from memory without help: the way is a list, the version says whose it is,
 * and none of the three starts filled in (a default would be a consent nobody checked).
 */
function consentAsKept<Field extends Ns5OntologyFieldV3>(
  consent: Field,
  texts: PlanRegisterTexts,
  at: string,
  wrote: (detail: string) => void,
): Field {
  const inner: Record<string, Ns5OntologyFieldOfRecordV3> = { ...consent.fields };
  for (const name of ['consentedAt', 'consentVersion', 'channel'] as const) {
    const field = inner[name];
    if (!field) continue;
    if (field.default !== undefined) {
      const { default: _filled, ...rest } = field;
      inner[name] = rest as Ns5OntologyFieldOfRecordV3;
      wrote(`${at}.fields.${name}.default removed`);
    }
  }
  const channel = inner.channel;
  if (channel && !channel.values?.length) {
    const values = CONSENT_CHANNELS.map(value => ({ value, title: texts.consentChannels[value] }));
    inner.channel = { ...channel, values } as Ns5OntologyFieldOfRecordV3;
    wrote(`${at}.fields.channel.values`);
  }
  return consent.fields ? { ...consent, fields: inner } : consent;
}

/**
 * l4_p4_427: the link of the side that holds a required key is required, whatever sentence came in
 * `requiredWhen`. A condition over a key that may be empty stays as written.
 */
function requireKeyedLinks(entity: Ns5OntologyEntityV3, normalizations: Ns5OntologyV3Normalization[]): void {
  const own = `${entity.entityId}.`;
  const fields = new Map(fieldsWithPath(entity.record.fields));
  for (const [name, link] of Object.entries(entity.relationships)) {
    if (link.required === true || link.mode !== 'fk' || !link.via.startsWith(own)) continue;
    if (fields.get(link.via.slice(own.length))?.required !== true) continue;
    entity.relationships = { ...entity.relationships, [name]: { ...link, required: true } };
    normalizations.push({ kind: 'formFixed', entityId: entity.entityId, detail: `relationships.${name}.required: true, the key ${link.via} is required` });
  }
}

/** Every field of a record with its dotted path, groups included. */
function fieldsWithPath(fields: Ns5OntologyFieldsV3, prefix = ''): Array<[string, Ns5OntologyFieldV3]> {
  return Object.entries(fields).flatMap(([id, field]): Array<[string, Ns5OntologyFieldV3]> => {
    const path = `${prefix}${id}`;
    return [[path, field], ...(field.fields ? fieldsWithPath(field.fields, `${path}.`) : [])];
  });
}

/**
 * l4_p4_420: a description that says a value comes from a catalog capability (a dotted id of the entity's
 * family) needs that capability declared: L1 only writes a function for a declared one. The sentence is the
 * field description. An external record declares none.
 */
function addCitedCapabilities(
  entity: Ns5OntologyEntityV3,
  family: Ns5OntologyV3Family,
  context: Ns5OntologyV3EntityContext,
  normalizations: Ns5OntologyV3Normalization[],
): void {
  if (entity.kind === 'external') return;
  const catalog = family === 'mdm' ? context.mdm : family === 'ddm' ? context.ddm : context.tdm;
  if (!catalog) return;
  // The ids are words and dots; a longer id that starts or ends with this one is not a citation of it.
  const cited = Object.keys(catalog.capabilities)
    .filter(id => id.includes('.'))
    .map(id => ({ id, pattern: new RegExp(`(?<![\\w.])${id.split('.').join('\\.')}(?!\\w|\\.\\w)`) }));
  const capabilities: Record<string, string | undefined> = { ...entity.capabilities };
  for (const [path, field] of fieldsWithPath(entity.record.fields)) {
    const description = field.description;
    if (!description) continue;
    for (const { id, pattern } of cited) {
      if (id in capabilities || !pattern.test(description)) continue;
      capabilities[id] = description;
      normalizations.push({ kind: 'capabilityFromDescription', entityId: entity.entityId, detail: `capabilities += ${id} (${path})` });
    }
  }
  entity.capabilities = capabilities;
}

/**
 * l4_p4_420: a link to a record the person has located or has open (`inspect`, l4_p4_445), in the journey
 * that creates this one and before the act, is her choice. Left as `module` the field drops out of the input
 * of the route.
 */
function clearChosenLinks(
  entity: Ns5OntologyEntityV3,
  context: Ns5OntologyV3EntityContext,
  normalizations: Ns5OntologyV3Normalization[],
): void {
  const chosen = new Set<string>();
  for (const journey of context.journeys ?? []) {
    const located: string[] = [];
    // In a register the person chooses the links to the other records she keeps or has open there.
    if (journey.business.steps.some(step => ns5RegisterStepKind(step) && step.entity === entity.entityId)) {
      for (const step of journey.business.steps) {
        if (step.entity !== entity.entityId && (ns5RegisterStepKind(step) || step.kind === 'locate' || step.kind === 'inspect')) chosen.add(step.entity);
      }
    }
    for (const step of journey.business.steps) {
      if (step.kind === 'locate' || step.kind === 'inspect') located.push(step.entity);
      if (step.kind === 'act' && step.effect === 'create' && step.entity === entity.entityId) {
        for (const id of located) chosen.add(id);
      }
    }
  }
  if (!chosen.size) return;
  for (const [path, field] of fieldsWithPath(entity.record.fields)) {
    if (field.type !== 'record' || field.filledBy !== 'module' || field.derived) continue;
    if (!field.to?.some(id => chosen.has(id))) continue;
    delete field.filledBy;
    normalizations.push({ kind: 'chosenLinkFilledByPerson', entityId: entity.entityId, detail: `${path}.filledBy` });
  }
}

/** l4_p4_420: only a transition changes the state of a record with a lifecycle, so the module writes `status`. */
function fillStatusByModule(entity: Ns5OntologyEntityV3, normalizations: Ns5OntologyV3Normalization[]): void {
  if (entity.kind !== 'entity' || !entity.lifecycleStates?.length) return;
  const status = entity.record.fields.status;
  if (!status || status.filledBy === 'module') return;
  status.filledBy = 'module';
  normalizations.push({ kind: 'statusFilledByModule', entityId: entity.entityId, detail: 'status.filledBy' });
}

/**
 * l4_p4_421: a `record` the module fills, pointing at a platform subtype the plan declares neither as an entity
 * nor as the subtype of a role, can never resolve: the repair of an entity does not reopen the plan. It is kept
 * as the text the module writes.
 */
function writeUnplannedRecordAsString(
  entity: Ns5OntologyEntityV3,
  context: Ns5OntologyV3EntityContext,
  normalizations: Ns5OntologyV3Normalization[],
): void {
  const planned = new Set(context.plan.entities.flatMap(item => [item.entityId, ...(item.kind === 'role' && item.subtype ? [item.subtype] : [])]));
  for (const [path, field] of fieldsWithPath(entity.record.fields)) {
    if (field.type !== 'record' || field.filledBy !== 'module' || !field.to?.length) continue;
    if (!field.to.every(id => id in context.mdm.subtypes && !planned.has(id))) continue;
    normalizations.push({ kind: 'recordWithoutRoleToString', entityId: entity.entityId, detail: `${path}: record to ${field.to.join(', ')} -> string` });
    field.type = 'string';
    delete field.to;
  }
}

/**
 * `<module>.<ruleId>` is the same rule with the module in front (the platform writes its catalog ids that
 * way, and the model copies the habit). The id of a rule of this module is lowerCamel, so the prefix is
 * derivable and is taken off. If the bare id would repeat another id of the list, the written one stays
 * and the gate says so.
 */
function stripModulePrefixFromRules(
  ids: readonly string[],
  entityId: string,
  moduleName: string,
  normalizations: Ns5OntologyV3Normalization[],
): string[] {
  const prefix = `${moduleName}.`;
  const taken = new Set(ids.filter(id => !moduleSpelledId(id, moduleName).startsWith(prefix)));
  return ids.map(id => {
    const spelled = moduleSpelledId(id, moduleName);
    if (!spelled.startsWith(prefix)) return id;
    const bare = spelled.slice(prefix.length);
    if (!bare || taken.has(bare)) return id;
    taken.add(bare);
    normalizations.push({ kind: 'rulePrefixStripped', entityId, detail: `${id} → ${bare}` });
    return bare;
  });
}

/**
 * A bare name the plan froze (`descricao`) is the path when exactly one `record.fields` path ends in
 * `.<name>`. A dotted path that misses, or zero or many candidates, stays for the gate. When the name is
 * instead the name of a fk relationship of this entity (`tool` for `AgentTool.toolId`), it is the one
 * column that holds that fk, if that column exists in `record.fields` (l4_p4_108).
 */
function resolveBareDisplayField(
  entity: Ns5OntologyEntityV3,
  frozenDisplayField: string,
  normalizations: Ns5OntologyV3Normalization[],
): void {
  if (frozenDisplayField.includes('.')) return;
  const paths = ns5ResolvableFieldIdsV3(entity);
  if (paths.includes(frozenDisplayField)) return;
  const matches = paths.filter(path => path.endsWith(`.${frozenDisplayField}`));
  if (matches.length === 0) {
    const column = fkColumnOfRelationship(entity, frozenDisplayField, paths);
    if (column) {
      entity.displayField = column;
      normalizations.push({
        kind: 'displayFieldFromRelationship',
        entityId: entity.entityId,
        detail: `${frozenDisplayField} → ${column}`,
      });
    }
    return;
  }
  if (matches.length !== 1) return;
  entity.displayField = matches[0];
  normalizations.push({
    kind: 'displayFieldResolved',
    entityId: entity.entityId,
    detail: `${frozenDisplayField} → ${matches[0]}`,
  });
}

/** The one column of `entity` that holds the fk the relationship `name` stands for, or '' (none, or ambiguous). */
function fkColumnOfRelationship(entity: Ns5OntologyEntityV3, name: string, paths: readonly string[]): string {
  const rows = Object.entries(entity.relationships ?? {})
    .filter(([key, row]) => (key === name || row.relationshipId === name) && row.mode === 'fk');
  const columns = new Set<string>();
  for (const [, row] of rows) {
    const via = (row as { via?: string }).via ?? '';
    const prefix = `${entity.entityId}.`;
    if (!via.startsWith(prefix)) continue;
    const column = via.slice(prefix.length);
    if (paths.includes(column)) columns.add(column);
  }
  return columns.size === 1 ? [...columns][0] : '';
}

/** The `derived[]` the model wrote, read tolerantly. Items without an id are dropped. */
function normalizeDerivedItems(value: unknown): Ns5OntologyV3DerivedItem[] {
  return list(value).map(item => {
    const raw = record(item);
    const values = normalizeValues(raw.values);
    return {
      id: text(raw.id),
      type: oneOf(raw.type, NS5_ONTOLOGY_V3_FIELD_TYPES, 'string') as Ns5OntologyFieldV3['type'],
      title: text(raw.title),
      description: text(raw.description),
      ruleRefs: list(raw.ruleRefs).map(text).filter(Boolean),
      ...(values.length ? { values } : {}),
    };
  }).filter(item => item.id);
}

/**
 * Fold the derived items into the one document branch that holds them — `details` on a table, the module
 * namespace on a role — as ordinary fields carrying `derived: true`. Nothing downstream then
 * has to know about a second list: the gate, the screen and the emitter all walk `record.fields`.
 */
function foldDerived(
  into: Record<string, FieldDraftV3>,
  items: readonly Ns5OntologyV3DerivedItem[],
  entityId: string,
  path: string,
  normalizations: Ns5OntologyV3Normalization[],
): void {
  for (const item of items) {
    const field: FieldDraftV3 = { type: item.type, derived: true };
    if (item.title) field.title = item.title;
    if (item.description) field.description = item.description;
    if (item.values?.length) field.values = item.values;
    into[item.id] = field;
    normalizations.push({ kind: 'derivedFromPlatform', entityId, detail: `${path}.${item.id}.derived (derived[])` });
  }
}

function normalizeLifecycleStates(value: unknown): NonNullable<Ns5OntologyEntityV3['lifecycleStates']>[number][] {
  return list(value).map(item => {
    const raw = record(item);
    return {
      state: text(raw.state),
      reachedBy: oneOf(raw.reachedBy, NS5_ONTOLOGY_V3_REACHED_BY, 'actor'),
    };
  }).filter(item => item.state);
}

/**
 * ns5_47: `by` is a list of actor ids and nothing else. `system` — as the scalar the v2 grammar had, or
 * as a one-item list — is not an actor but the absence of one, and collapses to `[]`. `time` does NOT
 * collapse: a move nobody makes is not a transition at all, so it is kept as written and the assembly
 * gate says, in one message, that the condition belongs in `derived[]`.
 */
function normalizeTransitions(
  value: unknown,
  entityId: string,
  normalizations: Ns5OntologyV3Normalization[],
): NonNullable<Ns5OntologyEntityV3['transitions']> {
  return list(value).map(item => {
    const raw = record(item);
    const written = raw.by === 'system' || raw.by === 'time'
      ? [raw.by as string]
      : list(raw.by).map(text).filter(Boolean);
    const transitionId = text(raw.transitionId);
    const by = written.length === 1 && written[0] === 'system' ? [] : written;
    if (by.length !== written.length && transitionId) {
      normalizations.push({ kind: 'systemByCollapsed', entityId, detail: `transitions.${transitionId}.by` });
    }
    const ruleRefs = list(raw.ruleRefs).map(text).filter(Boolean);
    const hasPayload = Object.prototype.hasOwnProperty.call(raw, 'payload');
    const payload = list(raw.payload).map(text).filter(Boolean);
    return {
      transitionId,
      from: list(raw.from).map(text).filter(Boolean),
      to: text(raw.to),
      by,
      description: text(raw.description),
      ...(hasPayload ? { payload } : {}),
      ...(ruleRefs.length ? { ruleRefs } : {}),
    };
  }).filter(item => item.transitionId);
}

/**
 * ns5_49: the two citations decide who a transition belongs to.
 * - a journey `act` with `effect: transition` names an actor: that actor joins `by` (the v2
 *   `addCitedTransitionActors`, ported);
 * - a `mechanical`/`llm` stage of workflows50 names no person: a transition cited ONLY that way is
 *   owned by the process and `by` becomes `[]`.
 * A transition nobody cites is left exactly as the model wrote it.
 */
function applyCitedTransitionOwners(
  transitions: NonNullable<Ns5OntologyEntityV3['transitions']>,
  entityId: string,
  context: Ns5OntologyV3EntityContext,
  normalizations: Ns5OntologyV3Normalization[],
): NonNullable<Ns5OntologyEntityV3['transitions']> {
  const byJourney = collectNs5CitedTransitions(
    (context.journeys || []).map(journey => ({ business: { actorRef: journey.business.actorRef, steps: journey.business.steps } })),
  ).filter(item => item.entityId.split('.')[0] === entityId);
  const byProcess: Ns5CitedProcessStage[] = collectNs5CitedProcessStages(context.workflows)
    .filter(item => item.entityId === entityId && item.effect === 'transition' && item.transitionId);
  if (!byJourney.length && !byProcess.length) return transitions;
  return transitions.map(transition => {
    const actors = [...new Set(
      byJourney.filter(item => item.transitionId === transition.transitionId).map(item => item.actorRef).filter(Boolean),
    )];
    if (actors.length) {
      const missing = actors.filter(actor => !transition.by.includes(actor));
      if (!missing.length) return transition;
      normalizations.push({
        kind: 'transitionByAdded',
        entityId,
        detail: `by added ${missing.join(', ')} on ${transition.transitionId} (cited transitionRef).`,
      });
      return { ...transition, by: [...transition.by, ...missing] };
    }
    const owner = byProcess.find(item => item.transitionId === transition.transitionId);
    if (!owner || !transition.by.length) return transition;
    normalizations.push({
      kind: 'transitionOwnedByProcess',
      entityId,
      detail: `by emptied on ${transition.transitionId}; cited only by ${owner.processId}.${owner.taskId}.`,
    });
    return { ...transition, by: [] };
  });
}

function normalizeCapabilities(value: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [id, entry] of Object.entries(keyed(value))) {
    const written = typeof entry === 'string' ? entry.trim() : text(record(entry).sentence);
    if (id) out[id] = written; // without a sentence: `normalizeEntityForm` fills it or takes it out
  }
  return out;
}

// --- the record of a table -------------------------------------------------

/**
 * A table of the module: `id`, `version`, the indexed columns, and one `details` document with the rest.
 * `id` and `version` are derived here and never asked for; a `record` column is indexed by derivation
 * (a foreign key nobody can filter by is not a foreign key).
 *
 * On a `ddm` table every field is `derived` by definition — nobody writes a summary — so the flag is
 * written here instead of being asked for and then refused (ns5_46 T2).
 */
/** Fields the module sees of a record that lives outside it. No id, version or details are invented. */
function normalizeExternalRecord(value: unknown): Ns5OntologyFieldsV3 {
  const written = keyed(record(value).fields);
  const out: Record<string, FieldDraftV3> = {};
  for (const [id, raw] of Object.entries(written)) out[id] = normalizeField(raw);
  return closeFields(out);
}

function normalizeTableRecord(
  value: unknown,
  entityId: string,
  family: Ns5OntologyV3Family,
  normalizations: Ns5OntologyV3Normalization[],
  derivedItems: readonly Ns5OntologyV3DerivedItem[] = [],
): Ns5OntologyFieldsV3 {
  const written = keyed(record(value).fields);
  const out: Record<string, FieldDraftV3> = {
    id: { type: 'uuid', required: true, derived: true, indexed: true, title: 'Id' },
    version: { type: 'integer', required: true, derived: true },
  };
  normalizations.push({ kind: 'derivedFromPlatform', entityId, detail: 'record.fields.id, record.fields.version' });
  let details: FieldDraftV3 | undefined;
  for (const [id, raw] of Object.entries(written)) {
    if (id === 'id' || id === 'version') continue;
    const field = normalizeField(raw);
    if (id === 'details') {
      details = { ...field, type: 'object', required: true };
      continue;
    }
    if (field.type === 'record' && field.indexed !== true) {
      field.indexed = true;
      normalizations.push({ kind: 'derivedFromPlatform', entityId, detail: `record.fields.${id}.indexed (foreign key)` });
    }
    out[id] = field;
  }
  out.details = details ?? { type: 'object', required: true, fields: {} };
  if (derivedItems.length) {
    const fields: Record<string, FieldDraftV3> = { ...(out.details.fields ?? {}) };
    foldDerived(fields, derivedItems, entityId, 'record.fields.details.fields', normalizations);
    out.details = { ...out.details, fields };
  }
  // A document nobody stores is not required. A ddm row is written by the engine, so it stays required.
  if (family !== 'ddm') releaseUnstoredRequired(out.details);
  if (family === 'ddm') markDerived(out, entityId, 'record.fields', normalizations);
  return closeFields(out);
}

/**
 * A document (`details`, or the module namespace of a role) with nothing to store loses `required`, empty included.
 * A group inside it does the same only when every part is calculated: an inner object without parts (a value type
 * `of`, a free object) holds what is written in it, and a `derived` one is calculated whatever its parts say.
 */
function releaseUnstoredRequired(root: FieldDraftV3): void {
  releaseUnstoredGroups(root);
  if (root.type === 'object' && root.required === true && Object.values(root.fields ?? {}).every(storesNothing)) {
    delete root.required;
  }
}

function releaseUnstoredGroups(field: FieldDraftV3): void {
  for (const child of Object.values(field.fields ?? {})) {
    releaseUnstoredGroups(child);
    if (child.type === 'object' && child.required === true && storesNothing(child)) delete child.required;
  }
}

function storesNothing(field: FieldDraftV3): boolean {
  if (field.derived === true) return true;
  const parts = Object.values(field.fields ?? {});
  return field.type === 'object' && parts.length > 0 && parts.every(storesNothing);
}

/** Every field of a derived table, and every field inside its document, is written by the engine. */
function markDerived(
  fields: Record<string, FieldDraftV3>,
  entityId: string,
  path: string,
  normalizations: Ns5OntologyV3Normalization[],
): void {
  for (const [id, field] of Object.entries(fields)) {
    if (field.derived !== true) {
      field.derived = true;
      normalizations.push({ kind: 'derivedFromPlatform', entityId, detail: `${path}.${id}.derived (ddm)` });
    }
    if (field.fields) markDerived(field.fields, entityId, `${path}.${id}.fields`, normalizations);
  }
}

// --- the record of a role --------------------------------------------------

/**
 * A papel over an MDM record: the platform record, minus what the module does not use, plus the module
 * namespace. The five branches are materialised in the order the platform declares them, so the form of
 * a role does not depend on what the model happened to write; what the module says about a kept field
 * (title, description, a narrower domain) wins, and everything the platform already knows is copied.
 */
function normalizeRoleRecord(
  value: unknown,
  entityId: string,
  subtype: MdmSubtypeName,
  context: Ns5OntologyV3EntityContext,
  normalizations: Ns5OntologyV3Normalization[],
  derivedItems: readonly Ns5OntologyV3DerivedItem[] = [],
): Ns5OntologyFieldsV3 {
  const { mdm, moduleName } = context;
  const written = keyed(record(value).fields);
  const writtenDetails = keyed(record(written.details).fields);
  const platformId = mdm.record.fields.id;
  const platformVersion = mdm.record.fields.version;
  const out: Record<string, FieldDraftV3> = {
    id: { ...fromPlatform(platformId), required: true },
    version: { ...fromPlatform(platformVersion), required: true },
  };
  normalizations.push({ kind: 'derivedFromPlatform', entityId, detail: 'record.fields.id, record.fields.version' });

  const branches: Record<string, FieldDraftV3> = {};
  const order = mdm.record.fields.details?.groups ?? Object.keys(mdm.groups);
  for (const declared of order) {
    const key = declared === NS5_PLATFORM_SUBTYPE_KEY
      ? uncapitalize(subtype)
      : declared === NS5_PLATFORM_NAMESPACE_KEY ? moduleName : declared;
    const group = declared === NS5_PLATFORM_SUBTYPE_KEY ? undefined : mdm.groups[declared];
    const platformFields: MdmDefFields | undefined = declared === NS5_PLATFORM_SUBTYPE_KEY
      ? mdm.subtypes[subtype].fields
      : group?.fields;
    const mine = record(writtenDetails[key]);
    const isNamespace = key === moduleName;
    const branch: FieldDraftV3 = {
      type: 'object',
      owner: isNamespace ? 'module' : (group?.owner ?? 'platform'),
    };
    const description = text(mine.description)
      || (declared === NS5_PLATFORM_SUBTYPE_KEY ? mdm.subtypes[subtype].description : group?.description ?? '');
    if (group?.open && !isNamespace) branch.open = true;
    const kept = keyed(mine.fields);
    const fields: Record<string, FieldDraftV3> = {};
    for (const [id, raw] of Object.entries(kept)) {
      const platformField = platformFields?.[id];
      const field = normalizeField(raw);
      if (isNamespace || !platformField) {
        fields[id] = field;
        continue;
      }
      fields[id] = mergeWithPlatform(field, platformField, `${entityId}.details.${key}.${id}`, normalizations, entityId);
    }
    // The module namespace is the only branch of a role the module writes, so a derived field of a role
    // lands here — and a namespace that holds one is not empty.
    if (isNamespace && derivedItems.length) {
      foldDerived(fields, derivedItems, entityId, `record.fields.details.${key}.fields`, normalizations);
    }
    if (isNamespace && !Object.keys(fields).length) {
      branch.fields = {};
      branch.description = NS5_NAMESPACE_EMPTY_DESCRIPTION;
      normalizations.push({ kind: 'namespaceEmpty', entityId, detail: `details.${key}` });
      branches[key] = branch;
      continue;
    }
    if (branch.open && !Object.keys(fields).length) {
      if (description) branch.description = description;
      branches[key] = branch;
      continue;
    }
    branch.fields = fields;
    if (description) branch.description = description;
    // The platform `details` of a role stays required. Only the module namespace follows the table rule.
    if (isNamespace) releaseUnstoredRequired(branch);
    branches[key] = branch;
  }

  out.details = {
    type: 'object',
    required: true,
    description: text(record(written.details).description) || mdm.record.fields.details?.description,
    fields: branches,
  };
  return closeFields(out);
}

/** The platform definition of a field, as a v3 field: no widening, only what the platform says. */
function fromPlatform(field: MdmDefField | undefined): FieldDraftV3 {
  if (!field) return { type: 'string' };
  const out: FieldDraftV3 = { type: field.type };
  if (field.required) out.required = true;
  if (field.nullable) out.nullable = true;
  if (field.collection) out.collection = true;
  if (field.of) out.of = field.of;
  if (field.to) out.to = field.to;
  if (field.unique) out.unique = true;
  if (field.indexed) out.indexed = true;
  if (field.derived) out.derived = true;
  if (field.filledBy) out.filledBy = 'platform';
  if (field.writePrecondition) out.writePrecondition = true;
  if (field.values?.length) out.values = field.values;
  if (field.pattern) out.pattern = field.pattern;
  if (field.maxLength !== undefined) out.maxLength = field.maxLength;
  if (field.min !== undefined) out.min = field.min;
  if (field.max !== undefined) out.max = field.max;
  if (field.default !== undefined) out.default = field.default;
  if (field.title) out.title = field.title;
  if (field.description) out.description = field.description;
  return out;
}

/**
 * What the module wrote about a field the platform owns, over what the platform says. The module may
 * only TIGHTEN: `required` false to true, a subset of `values`, a stricter `pattern` or `maxLength`.
 * Structure (`type`, `collection`, `of`, `derived`, `filledBy`, `writePrecondition`, `indexed`, `unique`) is the platform's and is
 * restored whatever the model wrote — a module cannot make a derived field writable by omitting a flag.
 * The one exception: a platform `string` that this module gives its own values is stored as `enum`.
 * A platform `filledBy` (today the word `system`) is restored as `platform`.
 */
function mergeWithPlatform(
  mine: FieldDraftV3,
  platform: MdmDefField,
  path: string,
  normalizations: Ns5OntologyV3Normalization[],
  entityId: string,
): FieldDraftV3 {
  const out: FieldDraftV3 = { ...fromPlatform(platform) };
  if (mine.title) out.title = mine.title;
  if (mine.description) out.description = mine.description;
  if (mine.required) out.required = true;
  if (mine.default !== undefined) out.default = mine.default;
  if (mine.pattern) out.pattern = mine.pattern;
  if (mine.maxLength !== undefined) out.maxLength = mine.maxLength;
  if (mine.min !== undefined) out.min = mine.min;
  if (mine.max !== undefined) out.max = mine.max;
  const precision = decimalPlaces(out.type, mine.precision);
  if (precision !== undefined) out.precision = precision;
  if (mine.to) out.to = mine.to;
  if (mine.fields) out.fields = mine.fields;
  const wider = new Set((platform.values ?? []).map(String));
  const outside = wider.size > 0
    && (mine.values ?? []).some(item => !wider.has(typeof item === 'string' ? item : item.value));
  if (outside) {
    normalizations.push({ kind: 'formFixed', entityId, detail: `NS5_ONTOLOGY_PLATFORM_FIELD_LOOSENED: ${path}.values back to the platform domain` });
  } else if (mine.values?.length) {
    out.values = mine.values;
    if (platform.type === 'string') out.type = 'enum';
    const narrower = mine.values.length < wider.size
      && mine.values.every(item => wider.has(typeof item === 'string' ? item : item.value));
    if (narrower) {
      normalizations.push({ kind: 'tightened', entityId, detail: `${path}.values` });
    }
  }
  if (mine.required && platform.required !== true) {
    normalizations.push({ kind: 'tightened', entityId, detail: `${path}.required` });
  }
  if (mine.pattern && mine.pattern !== platform.pattern) {
    normalizations.push({ kind: 'tightened', entityId, detail: `${path}.pattern` });
  }
  return out;
}

/** Integer 0..18, and only on `number` or `money`. Anything else is not declared. */
function decimalPlaces(type: string, value: unknown): number | undefined {
  if (type !== 'number' && type !== 'money') return undefined;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 18) return undefined;
  return value;
}

/** One field as written by the model, read tolerantly. Recurses into `fields`. */
function normalizeField(value: unknown): FieldDraftV3 {
  const raw = record(value);
  const out: FieldDraftV3 = {
    type: oneOf(raw.type, NS5_ONTOLOGY_V3_FIELD_TYPES, 'string') as Ns5OntologyFieldV3['type'],
  };
  if (bool(raw.required)) out.required = true;
  if (bool(raw.nullable)) out.nullable = true;
  if (bool(raw.collection)) out.collection = true;
  if (bool(raw.unique)) out.unique = true;
  if (bool(raw.indexed)) out.indexed = true;
  if (bool(raw.derived)) out.derived = true;
  // l4_p4_370: `module`, `platform` and legacy `system` are stored as they came.
  // `"person"` says a person fills it and leaves no key. The tool never offers `platform` or `system`.
  if (raw.filledBy === 'module' || raw.filledBy === 'platform' || raw.filledBy === 'system') {
    out.filledBy = raw.filledBy;
  }
  if (bool(raw.open)) out.open = true;
  if (bool(raw.secret)) out.secret = true;
  if (raw.display === 'onRequest' || raw.display === 'never') out.display = raw.display;
  const of = text(raw.of);
  if (of) out.of = of as Ns5OntologyFieldV3['of'];
  const to = list(raw.to).map(text).filter(Boolean);
  if (to.length) out.to = to;
  const values = normalizeValues(raw.values);
  if (values.length) out.values = values;
  const title = text(raw.title);
  if (title) out.title = title;
  const description = text(raw.description);
  if (description) out.description = description;
  const pattern = text(raw.pattern);
  if (pattern) out.pattern = pattern;
  if (typeof raw.maxLength === 'number') out.maxLength = raw.maxLength;
  if (typeof raw.min === 'number') out.min = raw.min;
  if (typeof raw.max === 'number') out.max = raw.max;
  const precision = decimalPlaces(out.type, raw.precision);
  if (precision !== undefined) out.precision = precision;
  if (typeof raw.default === 'string' || typeof raw.default === 'number' || typeof raw.default === 'boolean') {
    out.default = raw.default;
  }
  const nested = keyed(raw.fields);
  if (Object.keys(nested).length) {
    const fields: Record<string, FieldDraftV3> = {};
    for (const [id, child] of Object.entries(nested)) fields[id] = normalizeField(child);
    out.fields = fields;
  }
  return out;
}

function normalizeValues(value: unknown): Ns5OntologyValueV3[] {
  return list(value).map(item => {
    if (typeof item === 'string') return item.trim();
    const raw = record(item);
    const code = text(raw.value);
    if (!code) return '';
    const title = text(raw.title);
    const description = text(raw.description);
    return {
      value: code,
      ...(title ? { title } : {}),
      ...(description ? { description } : {}),
    };
  }).filter(item => (typeof item === 'string' ? item.length > 0 : true)) as Ns5OntologyValueV3[];
}

// --- the links an entity reads ---------------------------------------------

/**
 * The links of one entity. `via` and `path` are the plan's and the catalog's, not the model's: the index
 * is the source and the entity is the reading copy, so a disagreement cannot be introduced by hand.
 */
function normalizeEntityRelationships(
  value: unknown,
  entityId: string,
  context: Ns5OntologyV3EntityContext,
  normalizations: Ns5OntologyV3Normalization[],
): Record<string, Ns5OntologyRelationshipV3> {
  const out: Record<string, Ns5OntologyRelationshipV3> = {};
  const rows = new Map(context.plan.relationships.map(row => [row.relationshipId, row]));
  for (const [name, raw] of Object.entries(keyed(value, 'name'))) {
    const mine = record(raw);
    let relationshipId = text(mine.relationshipId);
    if (!rows.has(relationshipId) && rows.has(ns5LowerCamelId(relationshipId))) {
      normalizations.push({ kind: 'idToLowerCamel', entityId, detail: `relationship ${relationshipId} → ${ns5LowerCamelId(relationshipId)}` });
      relationshipId = ns5LowerCamelId(relationshipId);
    }
    const row = rows.get(relationshipId);
    const to = text(mine.to);
    const link: Ns5OntologyRelationshipV3 = {
      relationshipId,
      to,
      via: text(mine.via),
      cardinality: oneOf(mine.cardinality, NS5_ONTOLOGY_V3_CARDINALITIES, 'N:1'),
      title: text(mine.title) || name,
    };
    const description = text(mine.description);
    if (description) link.description = description;
    if (row) {
      if (row.mode === 'fk') {
        link.mode = 'fk';
        link.via = row.field || link.via;
      } else if (row.mode === 'throughTable') {
        link.mode = 'throughTable';
        link.via = row.through || link.via;
        if (row.path) link.path = row.path;
        link.derived = true;
      } else if (row.mode === 'mdmRelationship') {
        link.via = row.catalogType || link.via;
        if (row.roles?.length) link.roles = row.roles;
      }
      if (row.to === entityId && row.from !== entityId) link.direction = 'to';
      if (row.required) link.required = true;
    }
    // The tool cannot ask for `boolean | string`, so it asks for `requiredWhen` in the user language;
    // a hand-written fixture still says `required`.
    const requiredWhen = text(mine.requiredWhen) || (typeof mine.required === 'string' ? text(mine.required) : '');
    if (requiredWhen) link.required = requiredWhen;
    else if (mine.required === true) link.required = true;
    // l4_p4_427: the side without the key never says `required`. The key is where `via` says, never `direction`.
    if (link.mode === 'fk' && link.via.includes('.') && !link.via.startsWith(`${entityId}.`)) delete link.required;
    const role = text(mine.role);
    if (role && !link.roles) link.role = role;
    const target = record(mine.target);
    if (Object.keys(target).length) {
      const narrowed: Record<string, readonly string[]> = {};
      for (const [field, allowed] of Object.entries(target)) {
        const values = list(allowed).map(text).filter(Boolean);
        if (values.length) narrowed[field] = values;
      }
      if (Object.keys(narrowed).length) link.target = narrowed;
    }
    if (relationshipId) out[name] = link;
  }
  return out;
}

// ---------------------------------------------------------------------------
// T5 — the index
// ---------------------------------------------------------------------------

/**
 * The canonical list of entities and links. `composition` rows never reach it: the child lives inside
 * the parent document, so there is nothing to walk.
 */
export function assembleNs5OntologyIndexV3(
  plan: Ns5OntologyV3PlanDraft,
  moduleNamespaceDescription: string,
): Ns5OntologyIndexV3 {
  const relationships: Ns5OntologyIndexRelationshipV3[] = plan.relationships
    .filter(row => row.mode !== 'composition')
    .map(row => {
      const out: Ns5OntologyIndexRelationshipV3 = {
        relationshipId: row.relationshipId,
        from: row.from,
        to: row.to,
        type: row.type,
        required: row.required,
        mode: row.mode as typeof NS5_ONTOLOGY_V3_INDEX_MODES[number],
        description: row.description,
      };
      if (row.mode === 'fk' && row.field) out.field = row.field;
      if (row.mode === 'mdmRelationship' && row.catalogType) out.catalogType = row.catalogType;
      if (row.mode === 'throughTable' && row.through) out.through = row.through;
      if (row.roles?.length) out.roles = row.roles;
      if (row.path) out.path = row.path;
      if (row.derived) out.derived = true;
      return out;
    });
  return {
    schemaVersion: NS5_ONTOLOGY_SCHEMA_VERSION_V31,
    moduleName: plan.moduleName,
    businessDomain: plan.businessDomain,
    platformOntology: platformOntologyPath(),
    moduleNamespace: { key: plan.moduleName, description: moduleNamespaceDescription },
    entities: plan.entities.map(entity => ({
      entityId: entity.entityId,
      kind: entity.kind,
      ...(entity.kind === 'role'
        ? { subtype: entity.subtype as MdmSubtypeName }
        : entity.kind === 'external'
          ? {}
          : { class: entity.class }),
    })),
    relationships,
  };
}

// ---------------------------------------------------------------------------
// T6 — readers this step itself uses
// ---------------------------------------------------------------------------

/** Entities a journey names, as the write target or in `affects`. Same contract as the v2 reader. */
export function collectNs5CitedEntitiesV3(
  journeys: ReadonlyArray<{ business: { steps: ReadonlyArray<{ entity: string; affects?: string[] }> } }>,
): Set<string> {
  const cited = new Set<string>();
  for (const journey of journeys) {
    for (const step of journey.business.steps) {
      if (step.entity) cited.add(step.entity.split('.')[0]);
      for (const affect of step.affects || []) {
        if (affect) cited.add(affect.split('.')[0]);
      }
    }
  }
  return cited;
}

/**
 * The field ids `displayField` and `uniqueKeys` may name on ONE entity: every path of `record.fields`,
 * relative to the entity (`details.identification.name`, `scheduledAt`). This is the same walk as
 * `resolvableFieldPaths` in `solution/ontologyPaths.ts`, without the entity prefix — that helper answers
 * the disclosure question (`<Entity>.<path>`), this one the internal question.
 */
export function ns5ResolvableFieldIdsV3(entity: Ns5OntologyEntityV3): string[] {
  const out: string[] = [];
  walk(entity.record.fields, '');
  return out;

  function walk(fields: Ns5OntologyFieldsV3 | undefined, parent: string): void {
    for (const [id, field] of Object.entries(fields ?? {})) {
      const path = parent ? `${parent}.${id}` : id;
      out.push(path);
      if (field.fields) walk(field.fields, path);
    }
  }
}

/**
 * l4_p4_60 — every path the platform record of a role offers, walking `of: <ValueType>` into its fields:
 * `details.identification.countryCode`, `details.person.privacyConsent.consentVersion`, … The index columns
 * of `identification` also answer by their bare id (`countryCode`), which is how an fk names a column.
 * `general` and the module namespace are open, so they are not listed here.
 */
export function ns5RolePlatformPathsV3(mdm: MdmOntology, subtype: MdmSubtypeName): string[] {
  const out = Object.keys(mdm.groups.identification?.fields ?? {});
  for (const declared of mdm.record.fields.details?.groups ?? Object.keys(mdm.groups)) {
    if (declared === NS5_PLATFORM_NAMESPACE_KEY || mdm.groups[declared]?.open) continue;
    const key = declared === NS5_PLATFORM_SUBTYPE_KEY ? uncapitalize(subtype) : declared;
    const fields = declared === NS5_PLATFORM_SUBTYPE_KEY ? mdm.subtypes[subtype]?.fields : mdm.groups[declared]?.fields;
    walk(fields, `details.${key}`, 0);
  }
  return out;

  function walk(fields: MdmDefFields | undefined, parent: string, depth: number): void {
    if (depth > 4) return;
    for (const [id, field] of Object.entries(fields ?? {})) {
      const path = `${parent}.${id}`;
      out.push(path);
      walk(field.fields ?? (field.of ? mdm.types[field.of] : undefined), path, depth + 1);
    }
  }
}

/** l4_p4_60 — the path of an fk `field` resolves on a role: a platform path, or one under `general` or the namespace. */
export function ns5RolePathResolvesV3(mdm: MdmOntology, subtype: MdmSubtypeName, moduleName: string, path: string): boolean {
  if (path.startsWith(`details.${moduleName}.`)) return true;
  for (const [declared, group] of Object.entries(mdm.groups)) {
    if (group.open && declared !== NS5_PLATFORM_NAMESPACE_KEY && path.startsWith(`details.${declared}.`)) return true;
  }
  return ns5RolePlatformPathsV3(mdm, subtype).includes(path);
}

/** The columns of a table: every top-level field other than `details`. `uniqueKeys` may only use these. */
export function ns5ColumnIdsV3(entity: Ns5OntologyEntityV3): string[] {
  return Object.keys(entity.record.fields).filter(id => id !== 'details');
}

/** Every rule id the entities cited, platform and module together, in first-seen order. */
export function collectNs5CitedRulesV3(entities: ReadonlyArray<Ns5OntologyEntityV3>): string[] {
  return collectIds(entities.flatMap(entity => [
    ...entity.rules,
    ...(entity.transitions ?? []).flatMap(transition => transition.ruleRefs ?? []),
  ]));
}

/** Every capability id the entities cited. */
export function collectNs5CitedCapabilitiesV3(entities: ReadonlyArray<Ns5OntologyEntityV3>): string[] {
  return collectIds(entities.flatMap(entity => Object.keys(entity.capabilities)));
}

function collectIds(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

/**
 * Rule ids the module has to write itself: what is cited and is not in the platform catalog.
 * `rules40` receives this list as data (ns5_43 T2 wires it; here it is only recorded).
 */
export function collectNs5ModuleRuleIdsV3(
  entities: ReadonlyArray<Ns5OntologyEntityV3>,
  mdm: MdmOntology,
): string[] {
  return collectNs5CitedRulesV3(entities).filter(id => !(id in mdm.rules));
}

/** A journey step, as the lift reads it. */
export interface Ns5V3JourneyView {
  business: { steps: ReadonlyArray<{ kind: string; entity: string; affects?: string[] }> };
}

export interface Ns5V3LiftResult {
  plan: Ns5OntologyV3PlanDraft;
  entities: Ns5OntologyEntityV3[];
  /** Aggregates absorbed into `module.details`; the caller writes them with `applyNs5ModuleDetails`. */
  moduleDetails: Record<string, Ns5OntologyDetail>;
  liftedEntityIds: string[];
  normalizations: Ns5OntologyV3Normalization[];
}

/**
 * A panel is not a table. A module `entity` that nobody writes, that has no lifecycle, that no link
 * touches and whose only columns are the two the engine writes is a screen panel: its `details` are
 * aggregates of the module, not a record. They are lifted into `module.details` and the entity leaves
 * the ontology — the same decision the v2 `liftNs5AggregateOnlyEntities` makes, over the v3 form.
 *
 * `moduleDetails` is DERIVED here, never asked for: the v3 plan tool has no such field.
 */
export function liftNs5AggregateOnlyEntitiesV3(
  plan: Ns5OntologyV3PlanDraft,
  entities: ReadonlyArray<Ns5OntologyEntityV3>,
  journeys: ReadonlyArray<Ns5V3JourneyView>,
  workflows?: Ns5OntologyV3EntityContext['workflows'],
): Ns5V3LiftResult {
  const written = new Set<string>();
  for (const journey of journeys) {
    for (const step of journey.business.steps) {
      if (ns5RegisterStepKind(step) && step.entity) written.add(step.entity.split('.')[0]);
      if (step.kind !== 'act') continue;
      if (step.entity) written.add(step.entity.split('.')[0]);
      for (const affect of step.affects ?? []) if (affect) written.add(affect.split('.')[0]);
    }
  }
  // ns5_49: a process stage is a writer too. Without this an entity only a `mechanical`/`llm` stage
  // writes would be read as a panel and lifted out of the ontology.
  for (const stage of collectNs5CitedProcessStages(workflows)) written.add(stage.entityId);
  const linked = new Set<string>();
  for (const row of plan.relationships) {
    linked.add(row.from);
    linked.add(row.to);
  }
  const moduleDetails: Record<string, Ns5OntologyDetail> = {};
  const liftedEntityIds: string[] = [];
  const normalizations: Ns5OntologyV3Normalization[] = [];
  const kept: Ns5OntologyEntityV3[] = [];

  for (const entity of entities) {
    if (!isAggregateOnlyV3(entity, written, linked)) {
      kept.push(entity);
      continue;
    }
    const leaves = Object.entries(entity.record.fields.details?.fields ?? {});
    for (const [id, field] of leaves) {
      moduleDetails[id] = {
        type: (field.type === 'object' || field.type === 'record' ? 'json' : field.type) as Ns5OntologyDetail['type'],
        description: field.description || field.title || id,
      };
    }
    liftedEntityIds.push(entity.entityId);
    normalizations.push({
      kind: 'derivedFromPlatform',
      entityId: entity.entityId,
      detail: `lifted into module.details: ${leaves.map(([id]) => id).join(', ')}`,
    });
  }
  if (!liftedEntityIds.length) {
    return { plan, entities: [...entities], moduleDetails: {}, liftedEntityIds, normalizations };
  }
  const lifted = new Set(liftedEntityIds);
  return {
    plan: {
      ...plan,
      entities: plan.entities.filter(entity => !lifted.has(entity.entityId)),
      relationships: plan.relationships,
      normalizations: [...(plan.normalizations ?? []), ...normalizations],
    },
    entities: kept,
    moduleDetails,
    liftedEntityIds,
    normalizations,
  };
}

function isAggregateOnlyV3(
  entity: Ns5OntologyEntityV3,
  written: ReadonlySet<string>,
  linked: ReadonlySet<string>,
): boolean {
  if (entity.kind !== 'entity') return false;
  if (written.has(entity.entityId) || linked.has(entity.entityId)) return false;
  if (entity.lifecycleStates?.length || entity.transitions?.length) return false;
  if (entity.writer && entity.writer !== 'journey') return false;
  const columns = Object.keys(entity.record.fields).filter(id => id !== 'details');
  if (columns.some(id => id !== 'id' && id !== 'version')) return false;
  return Object.keys(entity.record.fields.details?.fields ?? {}).length > 0;
}

// ---------------------------------------------------------------------------
// T2 / T3 — the platform, projected into the prompt
// ---------------------------------------------------------------------------

/**
 * The level-1 catalog as one line per item: subtypes, reusable types and relationship types with their
 * roles. This replaces `formatNs4Level1CatalogPrompt(level1Catalog())` on the v3 path — the catalog is
 * `mdm.defs.ts` itself, not the fifteen `l4/organization/ontology` files (ns5_43 T6 deletes those).
 *
 * `NS5_KEPT_UNTIL_LAST_USER`: kept by the platform until its last user changes; not offered to a module.
 */
const NS5_KEPT_UNTIL_LAST_USER = ['ContactChannel', 'HasContact'] as const;

export function formatNs5PlatformCatalog(mdm: MdmOntology): string {
  const kept = NS5_KEPT_UNTIL_LAST_USER as readonly string[];
  const lines: string[] = ['## Platform catalog (level 1)', ''];
  lines.push('### Subtypes (a role sits on exactly one)');
  for (const [name, definition] of Object.entries(mdm.subtypes)) {
    if (kept.includes(name)) continue;
    const fields = Object.keys(definition.fields).join(', ');
    lines.push(`- ${name} · ${definition.description} · own fields: ${fields || '(none)'}`);
  }
  lines.push('', '### Reusable value types (`of`)');
  for (const [name, fields] of Object.entries(mdm.types)) {
    lines.push(`- ${name} · ${Object.keys(fields).join(', ')}`);
  }
  lines.push('', '### Relationship types (`mode: mdmRelationship`, `catalogType`)');
  for (const entry of mdm.relationships) {
    if (kept.includes(entry.type)) continue;
    const to = entry.to.filter(name => !kept.includes(name));
    const roles = entry.roles.length ? ` · roles: ${entry.roles.join('|')}` : ' · no role';
    lines.push(`- ${entry.type} · ${entry.from.join('|')} -> ${to.join('|')}${roles} · ${entry.description}`);
  }
  return lines.join('\n');
}

/** A node of the tree `resolvePlatformEntity` returns, as this file reads it (no import of the view type). */
export interface Ns5PlatformNodeView {
  id: string;
  path: string;
  title: string;
  type: string;
  required: boolean;
  collection: boolean;
  derived: boolean;
  /** Same three words as the platform field type: `platform`, `module`, or legacy `system`. */
  filledBy?: 'platform' | 'module' | 'system';
  indexed: boolean;
  /** Target of an index that lives in another table, when the platform field declares one. */
  indexedIn?: string;
  unique: boolean;
  of?: string;
  values?: readonly { value: string; title: string }[];
  owner?: 'platform' | 'organization' | 'module';
  open?: true;
  description?: string;
  children?: Ns5PlatformNodeView[];
}

export interface Ns5PlatformTreeView {
  entityId: string;
  title: string;
  description: string;
  displayField: string;
  columns: Ns5PlatformNodeView[];
  details: Ns5PlatformNodeView[];
  relationships: ReadonlyArray<{
    name: string;
    via: string;
    title: string;
    to: readonly string[];
    side: 'from' | 'to' | 'both';
    roles?: readonly string[];
    description?: string;
  }>;
  capabilities: ReadonlyArray<{ id: string; sentence: string; platform?: string }>;
  rules: ReadonlyArray<{ id: string; text: string; platform?: string }>;
}

/**
 * The platform record of a subtype as the starting point of a role: one line per field
 * (`path · type · required · derived/filledBy/indexed · description`), then the links, the capabilities with
 * their platform status and the rules. Any `filledBy` on this tree prints as `filledBy platform`.
 * A required field with a `default` in the catalog prints as optional, with the value the platform fills
 * (l4_p4_414). After the branches come the fields inside each value type (`of`) the module writes.
 * Compact on purpose — the model has to read it whole.
 */
export function formatNs5PlatformStartingPoint(view: Ns5PlatformTreeView, subtype: string, mdm: MdmOntology): string {
  const kept = NS5_KEPT_UNTIL_LAST_USER as readonly string[];
  const filled = platformDefaultPaths(mdm, subtype as MdmSubtypeName);
  const line = (node: Ns5PlatformNodeView): string => fieldLine(
    node.values ? { ...node, values: node.values.filter(item => !kept.includes(item.value)) } : node,
    filled.get(node.path),
  );
  const lines: string[] = [`## Starting point (platform record for ${subtype})`, ''];
  lines.push(`displayField: ${view.displayField}`, '');
  lines.push('### Columns of the record');
  for (const node of view.columns) lines.push(`- ${line(node)}`);
  lines.push('', '### details (the document, branch by branch)');
  for (const branch of view.details) {
    const owner = branch.owner ? ` · owner ${branch.owner}` : '';
    const open = branch.open ? ' · open (declared elsewhere, you read it)' : '';
    lines.push(`- ${branch.path}${owner}${open}${branch.description ? ` · ${branch.description}` : ''}`);
    for (const child of branch.children ?? []) {
      lines.push(`  - ${line(child)}`);
      for (const grandchild of child.children ?? []) lines.push(`    - ${line(grandchild)}`);
    }
  }
  lines.push(...formatValueTypes(view, mdm));
  lines.push('', '### Relationship types this subtype takes part in');
  for (const link of view.relationships) {
    if (kept.includes(link.via)) continue;
    const to = link.to.filter(name => !kept.includes(name));
    const roles = link.roles?.length ? ` · roles: ${link.roles.join('|')}` : '';
    lines.push(`- ${link.via} · ${link.side} · to ${to.join('|')}${roles} · ${link.title}`);
  }
  lines.push('', '### Capabilities of the catalog (pick by id; write your own sentence)');
  for (const capability of view.capabilities) {
    lines.push(`- ${capability.id} · ${capability.sentence}`);
  }
  lines.push('', '### Rules of the catalog (cite by id)');
  for (const rule of view.rules) lines.push(`- ${rule.id} · ${rule.text}`);
  return lines.join('\n');
}

/**
 * The catalog of a family as the starting point of a TABLE — the same compact projection a role gets
 * from the platform record, so the fan-out reads one form and not two (ns5_46 T4).
 *
 * `evidence` is NOT printed: it is where the status was measured, for whoever reviews the catalog, and
 * it would cost the prompt a file and a line per capability with nothing to do with the module. The
 * status itself is printed, because a model has to know what it may lean on.
 */
export function formatNs5FamilyStartingPoint(
  catalog: DataFamilyOntology,
  entity: Pick<Ns5OntologyV3PlanEntity, 'entityId' | 'storage'>,
): string {
  const lines: string[] = [`## Starting point (the ${catalog.family} catalog — ${catalog.title})`, ''];
  lines.push(catalog.description, '');
  if (entity.storage) {
    lines.push(`This entity: family ${catalog.family} · storage ${entity.storage.kind} · table ${entity.storage.table}`, '');
  }
  lines.push(`### The record of a ${catalog.family} table`);
  for (const [id, field] of Object.entries(catalog.record.fields)) {
    lines.push(`- ${catalogFieldLine(id, field)}`);
    // One level deep: the document of a derived table declares what goes inside it.
    for (const [childId, child] of Object.entries(field.fields ?? {})) {
      lines.push(`  - ${catalogFieldLine(childId, child)}`);
    }
  }
  lines.push('', '### How a table of this family is written');
  for (const line of catalog.recommendations) lines.push(`- ${line}`);
  lines.push('', '### Capabilities of the catalog (pick by id; write your own sentence)');
  for (const [id, capability] of Object.entries(catalog.capabilities)) {
    lines.push(`- ${id} · ${capability.source} · ${capability.sentence} · platform: ${capability.platform}`);
  }
  lines.push('', '### Where the rows live');
  for (const [id, sentence] of Object.entries(catalog.storage)) lines.push(`- ${id} · ${sentence}`);
  lines.push('', '### What the engine does differently today');
  for (const [id, sentence] of Object.entries(catalog.knownDivergences)) lines.push(`- ${id} · ${sentence}`);
  return lines.join('\n');
}

function catalogFieldLine(id: string, field: MdmDefField): string {
  const parts = [id, field.collection ? `${field.type}[]` : field.type];
  parts.push(field.required ? 'required' : 'optional');
  const marks: string[] = [];
  if (field.derived) marks.push('derived');
  if (field.filledBy) marks.push('filledBy platform');
  if (field.indexed) marks.push('indexed');
  if (field.unique) marks.push('unique');
  if (marks.length) parts.push(marks.join('+'));
  if (field.values?.length) parts.push(`values: ${field.values.join('|')}`);
  if (field.description) parts.push(field.description);
  return parts.join(' · ');
}

/**
 * The fields inside the value types this record cites by `of`, and inside the types those cite, each type
 * once. A field the platform fills is not followed: the module writes nothing in its type.
 */
function formatValueTypes(view: Ns5PlatformTreeView, mdm: MdmOntology): string[] {
  const names = new Set<MdmValueTypeName>();
  const lines: string[] = [];
  cite([...view.columns, ...view.details]);
  // A `Set` also visits what is added while it is read.
  for (const name of names) {
    lines.push(`- ${name}`);
    write(mdm.types[name], '  ');
  }
  return lines.length ? ['', '### Inside the value types of this record', ...lines] : [];

  function cite(nodes: readonly Ns5PlatformNodeView[]): void {
    for (const node of nodes) {
      if (isEngineOwned(node)) continue;
      if (node.of && node.of in mdm.types) names.add(node.of as MdmValueTypeName);
      cite(node.children ?? []);
    }
  }

  function write(fields: MdmDefFields, indent: string): void {
    for (const [id, field] of Object.entries(fields)) {
      const node = valueTypeNode(id, field);
      // The platform fills the default of a record field only: inside a value type it is the catalog's.
      lines.push(`${indent}- ${fieldLine(node, field.default, false)}`);
      cite([node]);
      if (field.fields) write(field.fields, `${indent}  `);
    }
  }
}

function valueTypeNode(id: string, field: MdmDefField): Ns5PlatformNodeView {
  return {
    id,
    path: id,
    title: id,
    type: field.type,
    required: field.required === true,
    collection: field.collection === true,
    derived: field.derived === true,
    filledBy: field.filledBy,
    indexed: field.indexed === true,
    indexedIn: field.indexedIn,
    unique: field.unique === true,
    of: field.of,
    values: field.values?.map(value => ({ value, title: value })),
    description: field.description,
  };
}

/** The `default` of each path of the platform record: the resolved view does not carry it. */
function platformDefaultPaths(mdm: MdmOntology, subtype: MdmSubtypeName): Map<string, MdmDefField['default']> {
  const out = new Map<string, MdmDefField['default']>();
  walk(mdm.record.fields, '');
  for (const [key, group] of Object.entries(mdm.groups)) walk(group.fields, `details.${key}`);
  walk(mdm.subtypes[subtype]?.fields, `details.${uncapitalize(subtype)}`);
  return out;

  function walk(fields: MdmDefFields | undefined, parent: string): void {
    for (const [id, field] of Object.entries(fields ?? {})) {
      const path = parent ? `${parent}.${id}` : id;
      if (field.default !== undefined) out.set(path, field.default);
      walk(field.fields, path);
    }
  }
}

function fieldLine(node: Ns5PlatformNodeView, defaultValue: MdmDefField['default'], platformFills = true): string {
  const parts = [node.path, node.collection ? `${node.type}[]` : node.type];
  if (platformFills && node.required && defaultValue !== undefined) parts.push(`optional · the platform fills it with ${defaultValue} when nobody sends it`);
  else {
    parts.push(node.required ? 'required' : 'optional');
    if (defaultValue !== undefined) parts.push(`default: ${defaultValue}`);
  }
  const marks: string[] = [];
  if (node.derived) marks.push('derived');
  if (node.filledBy) marks.push('filledBy platform');
  if (node.indexed) marks.push('indexed');
  if (node.indexedIn) marks.push(`indexedIn ${node.indexedIn}`);
  if (node.unique) marks.push('unique');
  if (node.of) marks.push(`of ${node.of}`);
  if (marks.length) parts.push(marks.join('+'));
  if (node.values?.length) parts.push(`values: ${node.values.map(item => item.value).join('|')}`);
  if (node.description) parts.push(node.description);
  return parts.join(' · ');
}

export { MEMBER_ID as NS5_V3_MEMBER_ID, ENTITY_ID as NS5_V3_ENTITY_ID };
