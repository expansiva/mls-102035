/// <mls fileReference="_102035_/l2/solution/types.ts" enhancement="_blank"/>

import type { MdmDefField, MdmSubtypeName } from '/_102034_/l1/mdm/defs/ontologyTypes.js';
import type { Ns5ArrivalEntityEffects } from '/_102035_/l2/solution/arrivalEffects.js';

export type { Ns5ArrivalEffect, Ns5ArrivalEntityEffects } from '/_102035_/l2/solution/arrivalEffects.js';

/**
 * p4_20: the read-only view of an artifact type, read only by the `.defs.ts` emitter
 * (`fs.ts` `renderDefsSource`: `as const satisfies Ns5Readonly<T>`). An `as const` literal is
 * read-only all the way down; the Studio compiler (TypeScript 5.0.2) refuses it against a mutable
 * array of `T` (TS1360), 5.9.3 accepts. The value keeps its own `as const` type, so readers of the
 * exported const see no change. The `Ns5*` types themselves stay as they are.
 */
export type Ns5Readonly<T> = T extends readonly (infer U)[]
  ? readonly Ns5Readonly<U>[]
  : T extends object ? { readonly [K in keyof T]: Ns5Readonly<T[K]> } : T;

/** Schema ids for NS5 source artifacts. Bumped when a field is added or removed. */
export const NS5_MODULE_SCHEMA_VERSION = '2026-09-10-ns5-module-v2' as const;
export const NS5_JOURNEY_SCHEMA_VERSION = '2026-09-10-ns5-journey-v1' as const;
export const NS5_ONTOLOGY_SCHEMA_VERSION = '2026-09-11-ns5-ontology-v2' as const;
export const NS5_RULES_SCHEMA_VERSION = '2026-09-10-ns5-rules-v1' as const;
export const NS5_RULES_SCHEMA_VERSION_V2 = '2026-09-16-ns5-rules-v2' as const;
export const NS5_WORKFLOWS_SCHEMA_VERSION = '2026-09-12-ns5-workflows-v2' as const;
/**
 * ns5_48: v3 adds the `alert` stage (a recurring duty of a person). The shape is a superset of v2,
 * so there is ONE artifact interface and the version is a union — the same move ontology30 made with
 * `NS5_ONTOLOGY_SCHEMA_VERSION_V3`. `workflows50` emits v3; the thirteen recorded runs stay v2 and
 * are replayed through `buildNs5WorkflowsArtifact`.
 */
export const NS5_WORKFLOWS_SCHEMA_VERSION_V3 = '2026-09-17-ns5-workflows-v3' as const;
export type Ns5WorkflowsSchemaVersion =
  | typeof NS5_WORKFLOWS_SCHEMA_VERSION
  | typeof NS5_WORKFLOWS_SCHEMA_VERSION_V3;
export const NS5_ACCESS_SCHEMA_VERSION = '2026-09-12-ns5-access-v3' as const;
/** What integration70 writes. v3 adds `connections`. Recorded modules stay on v2. */
export const NS5_INTEGRATION_SCHEMA_VERSION = '2026-11-17-ns5-integration-v3' as const;
/** v4 adds `externalSystems`. Written only by an artifact that declares one; every other artifact stays on v3. */
export const NS5_INTEGRATION_SCHEMA_VERSION_V4 = '2026-11-19-ns5-integration-v4' as const;
/** v5 adds `entityEffects` on an arrival. Written only when one arrival uses that form. */
export const NS5_INTEGRATION_SCHEMA_VERSION_V5 = '2026-11-20-ns5-integration-v5' as const;
export const NS5_INTEGRATION_SCHEMA_VERSIONS = [
  '2026-09-12-ns5-integration-v2',
  NS5_INTEGRATION_SCHEMA_VERSION,
  NS5_INTEGRATION_SCHEMA_VERSION_V4,
  NS5_INTEGRATION_SCHEMA_VERSION_V5,
] as const;

export function isNs5IntegrationSchemaVersion(
  value: unknown,
): value is typeof NS5_INTEGRATION_SCHEMA_VERSIONS[number] {
  return (NS5_INTEGRATION_SCHEMA_VERSIONS as readonly unknown[]).includes(value);
}
export const NS5_INTEGRATION_REQUEST_SCHEMA_VERSION = '2026-09-12-ns5-integration-request-v1' as const;
export const NS5_PIPELINE_SCHEMA_VERSION = '2026-09-10-ns5-pipeline-v1' as const;

/**
 * ns5_49: `workflows50` runs BEFORE `ontology30`. A process stage cites the entity and the transition
 * it makes happen; the ontology then declares them with the stage as owner.
 * ns5_62: `judge35` runs AFTER `ontology30` and BEFORE `rules40`/`access60`. Completeness of the
 * journeys is judged only once the ontology (and the processes) exist. The numeric suffixes are
 * identity, not order — they are frozen so recorded runs keep their step ids.
 */
export const NS5_STEP_IDS = [
  'module10',
  'operation15',
  'journeys20',
  'workflows50',
  'ontology30',
  'judge35',
  'rules40',
  'access60',
  'integration70',
  'review72',
  'assumptions74',
  'onboarding75',
  'finalize80',
] as const;

export type Ns5StepId = typeof NS5_STEP_IDS[number];

export interface Ns5ModuleActor {
  /** journeys20 binds actorRef; access60 copies survivors onto access.defs.ts; finalize80 I3 checks coverage. */
  actorId: string;
  /** journeys20 drops inferred external without an exclusive step; integration70 treats system as a signal. */
  kind: 'internal' | 'external' | 'system';
  /** journeys20 removes inferred external without a private step; module10 only records the origin. */
  origin: 'named' | 'inferred';
  /** Planner / UI; no generator reads this as structure. */
  title: string;
  /** Planner / UI; no generator reads this as structure. */
  description: string;
}

/**
 * access60 actor. `personEntity` is the role record this login is; `''` means this module has
 * none. Optional only so v3 files written before the field still satisfy the type. access60 always
 * writes it. Readers use `personEntity ?? ''`. Absence is not `''` for the gate.
 */
export interface Ns5AccessActor extends Ns5ModuleActor {
  personEntity?: string;
}

/** A decision of the design that the request does not state, for the client to confirm or deny. Writer: assumptions74; on a New Release, assumptions46. */
export interface Ns5ModuleAssumption {
  /** Position in the answer of assumptions74: `a1`, `a2`, in order. */
  id: string;
  /** One sentence in `userLanguage`. */
  text: string;
  /** `research`: the description written by operation15 says it. `design`: only the design does. */
  origin: 'research' | 'design';
  /** The places of the design that say it: `journeys.<journeyId>[.<stepId>]`, `ontology.<Entity>[.<path>]`, `rules.<id>`, `workflows.<id>`, `access.<grantId>`, `integration.<id>`. */
  refs: string[];
}

/** A place where the design contradicts itself or the request, or lacks what a person has to do. Writer: review72, on its draft. */
export interface Ns5ReviewFinding {
  kind: 'contradiction' | 'gap';
  text: string;
  /** Same form as `Ns5ModuleAssumption.refs`. */
  refs: string[];
  /** The refs where the correction is written; the others stay. Empty: the finding goes to no step. */
  changeIn: string[];
  /** What the places of `changeIn` have to say. */
  change: string;
}

export interface Ns5ModuleArtifact {
  /** Gate of module10; later steps refuse a different version. */
  schemaVersion: typeof NS5_MODULE_SCHEMA_VERSION;
  /** Folder name; every later step and the registry key off this. */
  moduleName: string;
  /** Planner / UI; no generator reads this as structure. */
  title: string;
  /** Phrases catalogue and later prompts write user-facing text in this language. */
  userLanguage: string;
  /** module10 gate; defaultLanguage must be in this list. */
  productLanguages: string[];
  /** Fallback language when a phrase is missing. */
  defaultLanguage: string;
  /** Resume and /rebuild all recover the original request from here. */
  sourcePrompt: string;
  /** Organization-wide aggregates; ontology30 writes this at the end of the fan-out. */
  details?: Record<string, Ns5OntologyDetail>;
  /** assumptions74, over the finished L4. Empty is valid; absent on a module no review has read. */
  assumptions?: Ns5ModuleAssumption[];
  /** New Release: each request written after `sourcePrompt`, oldest first. Only a module with `assumptions` keeps them. */
  laterRequests?: Ns5ModuleLaterRequest[];
  /** What operation15 found on the internet about this kind of module, whole. A complement: `sourcePrompt` wins. */
  research?: {
    /** How the request works, as understood; `(assumption)` marks what the request does not say. */
    description: string;
    /** What the market usually has and the request did NOT ask for. Not part of this module. */
    notRequested: string;
    sources: { title: string; url: string }[];
  };
}

export interface Ns5ModuleLaterRequest {
  /** The L4 change that wrote it. */
  changeId: string;
  /** ISO 8601. */
  at: string;
  /** The request as the New Release received it. */
  text: string;
}

export interface Ns5JourneyStep {
  /** Identity of the step; I6 names a handoff by this id. */
  stepId: string;
  /**
   * journeys20 gate; finalize80 maps act/decide onto ontology transitions.
   * `explain` only explains: it reads and writes nothing. Its description is the
   * intention (what the person needs to understand), not the final text.
   */
  kind: 'locate' | 'inspect' | 'act' | 'decide' | 'handoff' | 'explain' | 'crud' | 'crudDeactivate';
  /** ontology30 must declare this UpperCamel id; finalize80 checks it exists. */
  entity: string;
  /** ontology30 must declare each extra entity the step also changes. */
  affects?: string[];
  /**
   * Required on `kind: act`. `create` opens the record (or attaches, when mdm);
   * `transition` applies `transitionRef`; `update` writes fields without a state change;
   * `delete` removes the record and asks the table for the `delete` capability.
   * Process tasks and integration arrivals keep their own unions (no `delete`).
   * Readers: I2, master backend, master frontend.
   */
  effect?: 'create' | 'update' | 'transition' | 'delete';
  /**
   * Required iff `effect === 'transition'`. Ontology `transitionId` of `entity` (lowerCamel).
   * Readers: I2, master backend, master frontend.
   */
  transitionRef?: string;
  /** Planner / UI. */
  title: string;
  /** Planner / UI. */
  description: string;
  /** workflows50 requires a process covering this handoff; must be an actorId. */
  handoffTo?: string;
  /** Optional Lucide name (`lucide-static` catalog). Presentation only; absent keeps the screen default. */
  icon?: string;
  /**
   * On a branch step, the `stepId` of the `kind: 'decide'` step this branch belongs to.
   * A later step without `decisionRef` is the continuation. journeys20 rejects an unknown or non-decide target.
   */
  decisionRef?: string;
  /**
   * Always on `kind: crudDeactivate`, never on `crud`. `module`: only this module stops using the record;
   * `organization`: it stops for everyone. `confirm` is what the person reads before confirming.
   */
  deactivate?: { where: 'module' | 'organization'; why: string; confirm: string };
}

/** The kind of a register step of a settings journey, or nothing for any other step. */
export function ns5RegisterStepKind(step: { kind?: unknown }): 'crud' | 'crudDeactivate' | undefined {
  return step.kind === 'crud' || step.kind === 'crudDeactivate' ? step.kind : undefined;
}

/** Set by code. Absent means a business journey. */
export type Ns5JourneyGroup = 'settings' | 'about';

export const NS5_JOURNEY_TABLE_OPERATIONS = ['see', 'create', 'change', 'retire', 'restore', 'delete'] as const;
export type Ns5JourneyTableOperation = typeof NS5_JOURNEY_TABLE_OPERATIONS[number];

/** One operation a settings table does not do, and why. */
export interface Ns5JourneyTableWithout {
  operation: Ns5JourneyTableOperation;
  why: string;
}

/** One table a settings journey keeps. `maintenance` is the CRUD mark. */
export interface Ns5JourneySettingsTable {
  entity: string;
  maintenance: 'CRUD';
  without?: Ns5JourneyTableWithout[];
}

/** What normalize keeps so the gate can refuse a bad table instead of dropping it. */
export interface Ns5JourneySettingsTableDraft {
  entity: string;
  maintenance: string;
  without?: { operation: string; why: string }[];
}

export interface Ns5JourneyArtifact {
  /** Gate of journeys20. */
  schemaVersion: typeof NS5_JOURNEY_SCHEMA_VERSION;
  /** Index order, workflows50.journeyRef. */
  journeyId: string;
  /** Absent on a business journey. `settings` carries `tables`. */
  group?: Ns5JourneyGroup;
  /** Present iff `group` is `settings`. */
  tables?: Ns5JourneySettingsTable[];
  business: {
    /** Must be an actorId from the pipeline (then access.defs.ts). */
    actorRef: string;
    /** Planner / UI. */
    title: string;
    /** Planner / UI. */
    goal: string;
    /** Optional Lucide name (`lucide-static` catalog). Presentation only; absent keeps the screen default. */
    icon?: string;
    entry: {
      /** journeys20 gate; no screen meaning. */
      mode: 'coldStart' | 'contextOrLookup' | 'fromNotification';
    };
    /** ontology30 collects entity names; finalize80 is the oracle for act/decide. */
    steps: Ns5JourneyStep[];
    outcome: {
      /** Planner / UI. */
      statement: string;
      /** Planner / UI. */
      evidence: string[];
    };
  };
  /** Legacy, no reader, not written. */
  businessHash?: string;
}

export interface Ns5SystemDecision {
  /** dropInferredActor<Actor> after journeys20. */
  decisionId: string;
  /** Mechanical choice. */
  chosen: string;
  /** Visible alternative; not offered as a widget. */
  alternatives: string[];
  decidedBy: 'system';
}

export interface Ns5JourneyIndexEntry {
  /** File name under journeys/. */
  journeyId: string;
  /** Must be an actorId that survived inferred-actor drop. */
  actorRef: string;
  /** Planner / UI. */
  title: string;
}

export interface Ns5JourneyIndexArtifact {
  /** Gate of journeys20; same version as each journey file. */
  schemaVersion: typeof NS5_JOURNEY_SCHEMA_VERSION;
  /** Folder. */
  moduleName: string;
  /** Declaration order; ontology30 and access60 read this list. */
  journeys: Ns5JourneyIndexEntry[];
  /** journeys20 records dropInferredActor<Actor> here. */
  systemDecisions: Ns5SystemDecision[];
}

export interface Ns5OntologyDetail {
  /** Typed JSON column and screen formatting. */
  type: Ns5OntologyField['type'];
  /** Planner / UI; rules may cite details.<name>. */
  description: string;
}

export interface Ns5OntologyEnumValue {
  /** Stable English lowerCamel code; status.enum.value covers lifecycleStates[].state. */
  value: string;
  /** Screen select/badge label in userLanguage. */
  title: string;
}

export interface Ns5OntologyFieldConstraints {
  /** Inclusive lower bound; number, integer or money. */
  min?: number;
  /** Inclusive upper bound; number, integer or money. */
  max?: number;
  /** string or text only. */
  maxLength?: number;
  /** money or number only. */
  precision?: number;
}

export interface Ns5OntologyField {
  /** Grants and rules name Entidade.campo using this id. */
  fieldId: string;
  /** Planner / UI. */
  title: string;
  /** Backend storage and grant field resolution. */
  type: 'uuid' | 'string' | 'text' | 'number' | 'integer' | 'boolean' | 'money' | 'date' | 'datetime' | 'json';
  /** Backend required-on-write; ontology30 gate. */
  required: boolean;
  /** Simple uniqueness; DDL unique index. Never the identity field. */
  unique?: boolean;
  /** Closed domain; value is the code, title is the screen label. */
  enum?: Ns5OntologyEnumValue[];
  /** Intrinsic to the type (day 1..31, percent 0..100). Never a business policy. */
  constraints?: Ns5OntologyFieldConstraints;
  /** Planner / UI. */
  description: string;
}

export interface Ns5OntologyEntityArtifact {
  /** Gate of ontology30. */
  schemaVersion: typeof NS5_ONTOLOGY_SCHEMA_VERSION;
  /** Folder / storage.mdmType prefix. */
  moduleName: string;
  /** File name, relationship endpoints, grant entityRefs. */
  entityId: string;
  /** Planner / UI. */
  title: string;
  /** Planner / UI. */
  description: string;
  /** ontology30 gate vs storage.target; mdm has no lifecycle. */
  kind: 'core' | 'event' | 'supporting' | 'mdm' | 'valueObject';
  /** access60 own-anchor search; registry role inference. */
  party: 'person' | 'organization' | 'none';
  /** Required on kind mdm; must be a level-1 subtype. */
  mdmSubtype?: string;
  /** Resolvable field (own or level-1 identification/base). */
  displayField: string;
  /** Namespace-only on mdm; identity lives in storage.idField. */
  fields: Ns5OntologyField[];
  /** kind mdm only: level-1 fields this role uses (selection, tightened domain); stores nothing in the module. Readers: f2_04b screen, access60 (ns5_35), masters. */
  fieldsBase?: Ns5OntologyField[];
  /** Composite uniqueness; fieldIds of this entity, never idField. finalize80 I9. */
  uniqueKeys?: string[][];
  /** Calculated values; typed JSON column; rules may cite details.<name>. */
  details?: Record<string, Ns5OntologyDetail>;
  /** finalize80 reachability; a screen may only request a declared transition. */
  lifecycleStates: Array<{
    state: string;
    reachedBy: 'actor' | 'command' | 'time';
  }>;
  /** finalize80 maps journey act/decide onto these; ruleRefs cite rules.defs.ts. */
  transitions: Array<{
    transitionId: string;
    from: string[];
    to: string;
    by: string[] | 'system' | 'time';
    description: string;
    /** Optional citations; finalize80 I4 checks each id exists in rules.defs.ts. */
    ruleRefs?: string[];
  }>;
  storage: {
    /** Must match kind (mdm => mdm). */
    target: 'moduleDatabase' | 'mdm' | 'external';
    /** mdm is organization. */
    scope: string;
    /** Identity field; outside fields[] on mdm. */
    idField: string;
    /** '<mod>.<Entity>' on mdm, consumed by the registry. */
    mdmType?: string;
  };
  /** appendOnly entities have no lifecycle; E-like backends skip update/delete. */
  mutability?: 'appendOnly';
  /**
   * How this entity is written. Omitted = `journey` (an `act` writes it as `entity` or `affects`).
   * `crud` = reference catalog nobody creates in a journey (no lifecycle); master
   * frontend emits a data grid, master backend emits CRUD usecases.
   * `inbound` = created/updated by an integration inbound item; integration70 requires
   * a matching `inbound.writes` row. ontology30 normalize drops `crud`/`inbound` when
   * an act already writes the entity. ontology30 / access60 / finalize80 I10.
   * Replaces `maintenance?: 'crud'` (ns5_31).
   */
  writer?: 'journey' | 'crud' | 'inbound';
}

export interface Ns5OntologyRelationship {
  /** Index identity. */
  relationshipId: string;
  /** Must be an entityId in this index. */
  fromEntity: string;
  /** Must be an entityId in this index. */
  toEntity: string;
  /** Structural type of the link. */
  type: string;
  /** Ontology screen edge label; master frontend. One sentence, userLanguage. */
  description: string;
  /** access60 own-anchor walk follows required edges. */
  required: boolean;
  persistence: {
    mode: 'moduleReference' | 'crossStoreReference' | 'mdmRelationship' | 'externalReference';
  };
  realization: {
    kind: string;
    ownerEntity: string;
    from: { entityId: string; fieldIds: string[] };
    to: { entityId: string; fieldIds: string[] };
  };
}

export interface Ns5OntologyIndexArtifact {
  /** Gate of ontology30 bindings. */
  schemaVersion: typeof NS5_ONTOLOGY_SCHEMA_VERSION;
  /** Folder / registry. */
  moduleName: string;
  /** Planner / UI. */
  businessDomain: string;
  /** Order of entity files; finalize80 coverage. */
  entities: string[];
  /** n15 field endpoints; access60 anchorPath. */
  relationships: Ns5OntologyRelationship[];
  /** ontology30: platform-service candidates (attachments/comments). Omitted when none. */
  systemDecisions?: Ns5SystemDecision[];
}

// ===========================================================================
// Ontology v3 (ns5_39). ADDITIVE: `Ns5OntologyEntityArtifact` above stays the
// v2 form the eleven other modules and `ontology30` still use. v3 is the form
// written by hand for `agendaClinica` — a module ontology written ON TOP of the
// platform ontology (`/_102034_/l4/ontology/mdm.defs.ts`) instead of beside it:
// a `role` is a papel over an MDM subtype, an `entity` is a table of the module.
//
// The field grammar is the platform's `MdmDefField`, reused rather than
// redeclared, so there is ONE field form on both sides. Three widenings, each
// because the module legitimately says something the platform cannot:
//   `to`     platform: `readonly MdmSubtypeName[]`; a module points at its own
//            entities too (`Consulta.defs.ts:33` — `to: ["Paciente"]`).
//   `values` platform: `readonly string[]`; a module labels its domain in the
//            user language (`Paciente.defs.ts:122-131` — `{value, title}`).
//   `fields` recurses into the widened field, not the platform one.
// `of` is NOT widened: it stays `MdmValueTypeName`, which is what makes the
// compiler check every reusable type a module cites.
// ===========================================================================

export const NS5_ONTOLOGY_SCHEMA_VERSION_V3 = '2026-09-15-ns5-ontology-v3' as const;
/**
 * v3.1 (ns5_47): what nobody writes is a `derived` field of the row (`description` says the condition), not a
 * lifecycle state; `time` is therefore gone from `reachedBy` and from `by`. The v3 artifacts already
 * recorded stay readable — the form only lost a way of saying something, so every reader accepts both
 * versions through `isNs5OntologyV3Version` and only the generator emits v3.1.
 */
export const NS5_ONTOLOGY_SCHEMA_VERSION_V31 = '2026-09-17-ns5-ontology-v3.1' as const;

export type Ns5OntologySchemaVersionV3 =
  | typeof NS5_ONTOLOGY_SCHEMA_VERSION_V3
  | typeof NS5_ONTOLOGY_SCHEMA_VERSION_V31;

/** Every reader of the v3 form asks this, never an equality against one constant. */
export function isNs5OntologyV3Version(value: unknown): value is Ns5OntologySchemaVersionV3 {
  return value === NS5_ONTOLOGY_SCHEMA_VERSION_V3 || value === NS5_ONTOLOGY_SCHEMA_VERSION_V31;
}

/** Closed-domain value of a v3 field: the bare code, or the code plus its label. */
export type Ns5OntologyValueV3 = string | { value: string; title?: string; description?: string };

/** One field of a v3 record. The platform grammar, widened where a module needs it (see above). */
export interface Ns5OntologyFieldV3 extends Omit<MdmDefField, 'to' | 'values' | 'fields' | 'groups' | 'filledBy'> {
  /** MDM subtypes AND entity ids of this module. */
  to?: readonly string[];
  values?: readonly Ns5OntologyValueV3[];
  fields?: Ns5OntologyFieldsV3;
  /**
   * Only on a branch of `details`: who writes it. `platform` = the MDM record,
   * `organization` = the promoted layer, `module` = `details.<moduleName>`.
   */
  owner?: 'platform' | 'organization' | 'module';
  /** Only on a branch: the key set is not closed here (declared elsewhere). */
  open?: true;
  /**
   * A real password: used only inside the call; never returned (l4_p4_187). Absent = not a password.
   * Never together with `display`, never on the id or a derived field.
   */
  secret?: true;
  /**
   * When the screen shows the value and whether the server returns it (l4_p4_236). Never together with `secret`.
   * `onRequest`: the screen shows it hidden, with a button; the server uses it and returns it when asked.
   * `never`: after it is stored the screen only accepts a new value; the server uses it and never returns it.
   */
  display?: 'onRequest' | 'never';
  /**
   * Who writes a stored value (l4_p4_370).
   * `platform`: the platform writes it.
   * `module`: the module's own flow writes it, and the user never sends it.
   * `system`: legacy, written before 2026-12-18. Only read, never produced.
   * Absent: a person fills it.
   * `derived` = calculated when the row is read, never stored.
   */
  filledBy?: 'platform' | 'module' | 'system';
  /**
   * Decimal places a `number` or `money` value keeps (l4_p4_478). Integer from 0 to 18.
   * Absent = not declared. Not a platform field.
   */
  precision?: number;
}

/**
 * l4_p4_264: a field of `type: 'enum'` carries `values`, at least one, at every level (a column, a `role`, a nested `details`).
 * The interface above stays the shape every reader takes; this is the form a record of fields is written in.
 */
export type Ns5OntologyFieldOfRecordV3 = Ns5OntologyFieldV3 & (
  | { type: 'enum'; values: readonly [Ns5OntologyValueV3, ...Ns5OntologyValueV3[]] }
  | { type: Exclude<Ns5OntologyFieldV3['type'], 'enum'> }
);

export type Ns5OntologyFieldsV3 = Readonly<Record<string, Ns5OntologyFieldOfRecordV3>>;

/** One named link of an entity. `relationshipId` is the row of the module index that carries it. */
export interface Ns5OntologyRelationshipV3 {
  /** Must exist in `index.defs.ts`; that index is the source, this is the reading copy. */
  relationshipId: string;
  /** Entity id of this module, or an MDM subtype. */
  to: string;
  /**
   * `mode: 'fk'` — the column that holds it; `mode: 'throughTable'` — the table walked;
   * absent mode — the MDM relationship type of `mdm.relationships[].type`.
   */
  via: string;
  mode?: 'fk' | 'throughTable';
  /** Which end of the catalog link this entity sits on, when it is not the `from`. */
  direction?: 'from' | 'to';
  /** Role of `mdm_relationship.role`, single or many. */
  role?: string;
  roles?: readonly string[];
  cardinality: '1:1' | '1:N' | 'N:1' | 'N:N';
  /** `true`, or the condition in the user language ("quando menor de 18 anos"). */
  required?: boolean | string;
  /** Walked, never stored. */
  derived?: true;
  /** Only on `throughTable`: the walk, as written. */
  path?: string;
  /** Planner / screen. */
  title: string;
  description?: string;
  /** Narrows the far end, field → accepted values. */
  target?: Readonly<Record<string, readonly string[]>>;
}

/** What a `role` and a table share. Exported so `nsArtifactFieldRatchet.test.ts` can reach its keys. */
export interface Ns5OntologyEntityV3Base<Cap extends string = string, Rule extends string = string> {
  /** Gate: the v3 form. */
  schemaVersion: Ns5OntologySchemaVersionV3;
  moduleName: string;
  /** File name, relationship endpoints, grant entityRefs. */
  entityId: string;
  title: string;
  description: string;
  /** Path a screen shows to recognise the record: `details.identification.name`, `scheduledAt`. */
  displayField: string;
  /** `{ id, version, details }` on a role; plus the indexed columns on an entity. */
  record: { fields: Ns5OntologyFieldsV3 };
  /** Composite uniqueness, by field id. */
  uniqueKeys?: readonly (readonly string[])[];
  /** ns5_47: only what somebody moves. A condition over data is a `derived` field of the row. */
  lifecycleStates?: readonly { state: string; reachedBy: 'actor' | 'command' }[];
  /** The state a new record is written in. Required when more than one state has no entering transition; read by `ns5InitialState`. */
  initialState?: string;
  transitions?: readonly {
    transitionId: string;
    from: readonly string[];
    to: string;
    /** Actor ids of the module; empty when a process owns the move. */
    by: readonly string[];
    description: string;
    /** Record paths the transition command consumes; an explicit empty list means identity only. */
    payload?: readonly string[];
    ruleRefs?: readonly string[];
  }[];
  relationships: Readonly<Record<string, Ns5OntologyRelationshipV3>>;
  /**
   * id → one sentence. A platform id of `mdm.capabilities`, or `<moduleName>.<id>`.
   * Optional per key because an entity picks from the catalog; that `Cap` is an upper bound and not a
   * requirement. Assigning a `const` here therefore does NOT reject an invented id (no excess-property
   * check off a fresh literal) — a reader that wants that proof asserts `Exclude<keyof …, Cap>` is
   * `never`, as `resolveMdmEntity.test.ts` does.
   */
  capabilities: { readonly [K in Cap]?: string };
  /** Ids of `mdm.rules` ∪ `ruleId` of the module `rules.defs.ts`. */
  rules: readonly Rule[];
  /** How the entity is written, when it is not a journey. */
  writer?: 'journey' | 'crud' | 'inbound';
}

/** A papel of this module over an MDM record. Stores nothing but `details.<moduleName>`. */
export interface Ns5OntologyRoleV3<Cap extends string = string, Rule extends string = string>
  extends Ns5OntologyEntityV3Base<Cap, Rule> {
  kind: 'role';
  /** The MDM subtype the papel sits on; must be a key of `mdm.subtypes`. */
  subtype: MdmSubtypeName;
  /** `<moduleName>.<entityId>`; what `attachRole` writes into `identification.tags`. */
  roleTag: string;
  /** The platform ontology this papel copies from. */
  source: string;
}

/** A table of the module. */
export interface Ns5OntologyTableV3<Cap extends string = string, Rule extends string = string>
  extends Ns5OntologyEntityV3Base<Cap, Rule> {
  kind: 'entity';
  class: 'core' | 'event' | 'supporting';
  /**
   * `kind` is the family's storage (ns5_46): `relational` is one Postgres table of the module,
   * `timeSeries` a series chunked by time. Optional because the hand-written v3 form predates it and a
   * table without it is read as `relational`.
   */
  storage: {
    target: 'moduleDatabase';
    table: string;
    kind?: 'relational' | 'timeSeries';
    /** Days a row is kept after it is written; absent = kept forever. */
    retentionDays?: number;
    /** Field of this entity that holds the time of the fact each row records; the series is ordered, keyed and expired by it. Absent = the time the row was written. */
    timeField?: string;
  };
  /** What the table starts with in every database, in one sentence (e.g. 'all ISO 3166-1 countries'); absent = no initial data. Test data is not initialData. */
  initialData?: string;
}

/**
 * A record that lives outside this module, identified by a connection catalog id.
 * No local table. Part of `Ns5OntologyEntityV3` (l4_p4_107 part 2).
 */
export interface Ns5OntologyExternalV3<Cap extends string = string, Rule extends string = string>
  extends Ns5OntologyEntityV3Base<Cap, Rule> {
  kind: 'external';
  /** Connection catalog id (the same name as in `integration.defs.ts`). */
  connectionId: string;
}

export type Ns5OntologyEntityV3<Cap extends string = string, Rule extends string = string> =
  | Ns5OntologyRoleV3<Cap, Rule>
  | Ns5OntologyTableV3<Cap, Rule>
  | Ns5OntologyExternalV3<Cap, Rule>;

/** One row of the v3 index: the canonical list of entities. */
export interface Ns5OntologyIndexEntityV3 {
  entityId: string;
  kind: 'role' | 'entity' | 'external';
  /** On `role` only. */
  subtype?: MdmSubtypeName;
  /** On `entity` only. */
  class?: 'core' | 'event' | 'supporting';
}

/** One row of the v3 index: the canonical list of links. The entities repeat these for reading. */
export interface Ns5OntologyIndexRelationshipV3 {
  relationshipId: string;
  from: string;
  to: string;
  type: 'oneToOne' | 'oneToMany' | 'manyToOne' | 'manyToMany';
  required: boolean;
  mode: 'fk' | 'mdmRelationship' | 'throughTable';
  /** `mode: 'fk'`: the column, as `Entity.field`. */
  field?: string;
  /** `mode: 'mdmRelationship'`: a `type` of `mdm.relationships`. */
  catalogType?: string;
  /** `mode: 'throughTable'`: the entity walked. */
  through?: string;
  roles?: readonly string[];
  path?: string;
  derived?: true;
  description: string;
}

export interface Ns5OntologyIndexV3 {
  schemaVersion: Ns5OntologySchemaVersionV3;
  moduleName: string;
  businessDomain: string;
  /** Path of the platform ontology this module is written on top of. */
  platformOntology: string;
  /** The branch of `details` only this module writes. */
  moduleNamespace: { key: string; description: string };
  entities: readonly Ns5OntologyIndexEntityV3[];
  relationships: readonly Ns5OntologyIndexRelationshipV3[];
}

/** What a reader gets from an ontology entity file, whichever form it is in. Discriminate on `schemaVersion`. */
export type Ns5OntologyAnyEntity = Ns5OntologyEntityArtifact | Ns5OntologyEntityV3;

/** The discriminator every reader of a written entity uses; accepts v3 and v3.1 alike (ns5_47). */
export function isNs5OntologyEntityV3(entity: Ns5OntologyAnyEntity): entity is Ns5OntologyEntityV3 {
  return isNs5OntologyV3Version(entity.schemaVersion);
}

export interface Ns5Rule {
  /** Cited by transitions.ruleRefs and later screens/endpoints. */
  ruleId: string;
  /** The only copy of the rule text. */
  description: string;
}

export interface Ns5RulesArtifact {
  /** Gate of rules40. */
  schemaVersion: typeof NS5_RULES_SCHEMA_VERSION;
  /** Folder. */
  moduleName: string;
  /** Catalog of {ruleId, description}; I4 checks cited ruleRefs exist. */
  rules: Ns5Rule[];
}

/**
 * The same catalog as a MAP, aligned with `mls-102034/l4/ontology/mdm.defs.ts`, whose `rules` and
 * `capabilities` are both `Record<id, sentence>` — one id, one sentence, no place to put a second.
 * `rules40` emits this form; the v1 array above stays valid and is still what the recorded runs hold.
 * Read either form through `solution/rulesView.ts`, never by branching on the field.
 *
 * The TOOL still asks for `[{ ruleId, description }]`: a strict tool schema must declare
 * `additionalProperties: false` on every object, so an open key set is not expressible
 * (`steps/ontology30/contractsV3.ts:175` says the same of `record.fields` and `capabilities`).
 * Array to map is the normalize's job.
 */
export interface Ns5RulesArtifactV2 {
  /** Discriminates the two forms. */
  schemaVersion: typeof NS5_RULES_SCHEMA_VERSION_V2;
  /** Folder. */
  moduleName: string;
  /** `ruleId` to the one business sentence; I4 checks cited ruleRefs exist. */
  rules: Readonly<Record<string, string>>;
}

/** What a reader gets from `rules.defs.ts`, whichever form it is in. Discriminate on `schemaVersion`. */
export type Ns5RulesAny = Ns5RulesArtifact | Ns5RulesArtifactV2;

export interface Ns5WorkflowTrigger {
  /** Gate: scheduled needs schedule, event needs event, manual needs actorRef. */
  kind: 'scheduled' | 'event' | 'manual';
  /** Required iff kind === 'scheduled'. Prose ("every month, day 1"). Backend job. */
  schedule?: string;
  /** Required iff kind === 'event'. '<Entity>.<transitionId>' of this module (inbound '<mod>.<eventId>' is ns5_31). */
  event?: string;
  /** Required iff kind === 'manual'. */
  actorRef?: string;
}

export interface Ns5WorkflowTask {
  /** Graph node id. Unique in the process. */
  taskId: string;
  /**
   * Gate: no neutral value; every stage is one of these. `alert` (v3, ns5_48) is a recurring duty
   * of a person: the schedule is on `trigger`, the instruction is the `description`, and it carries
   * neither journeyRef nor entityRef.
   */
  kind: 'human' | 'mechanical' | 'llm' | 'wait' | 'alert';
  /** Required on human and on alert. */
  actorRef?: string;
  /** Required on human, forbidden on alert. The journey the person runs, never a screen step. */
  journeyRef?: string;
  /** Required on mechanical|llm. Entity the stage acts on. */
  entityRef?: string;
  /** Required on mechanical|llm. Same form as act.effect (ns5_28). */
  effect?: 'create' | 'update' | 'transition';
  /** Required iff effect === 'transition'. Ontology transitionId; by is system or the actor. */
  transitionRef?: string;
  /**
   * mechanical|llm: what the stage does to each entity, when one `effect` is not enough (the first write of a
   * choice creates, the next ones update). Read by `ns5ArrivalEffects`, like an arrival. The first entry is the entity of
   * the record: `entityRef` and `effect` are derived from it when absent and must agree with it when present.
   */
  entityEffects?: Ns5ArrivalEntityEffects[];
  /** Acyclic unless a wait is on the cycle. */
  next: string[];
  /** Planner / UI. Wait: the pause (time or event) in prose. */
  description: string;
  /** Optional Lucide name (`lucide-static` catalog). Presentation only; absent keeps the screen default. */
  icon?: string;
  /**
   * Whether the process routine asks to be woken while this stage waits (plan §6). Only on kind 'wait'.
   * The routine decides what to do; waking is not a message to a person. Optional only for recorded
   * artifacts; absent → 'none'. `every` is an ISO 8601 duration (PT1H, P1D), required iff mode === 'periodic'.
   */
  wake?: { mode: 'none' | 'periodic'; every?: string };
}

export interface Ns5WorkflowFunction {
  /** lowerCamel; unique within the module. */
  functionId: string;
  /** `<connectionId>.<operationId>` of the `serve` row of the integration this function answers; at most one function per operation. */
  receives?: string;
  /** Prose: who calls it (screen, harness, schedule), what it validates, writes, notifies and returns, and what happens on a repeated call. */
  description: string;
}

export interface Ns5WorkflowProcess {
  /** Index identity. */
  processId: string;
  /** Planner / UI. */
  title: string;
  /** Planner / UI. */
  description: string;
  /** How the process starts. Tela da Fase 2, harness, backend job. */
  trigger: Ns5WorkflowTrigger;
  /** finalize80 I6: every journey handoff appears as a human journeyRef. */
  tasks: Ns5WorkflowTask[];
  /** The functions the L1 workflow service implements for this process. Optional only for artifacts saved before functions existed. */
  functions?: Ns5WorkflowFunction[];
  /**
   * Default room of an occurrence, chosen by the module (plan §§5, 9). 'exclusive': one room per occurrence;
   * 'person': the room of the person who owns the occurrence, and only that person enters; 'group': only the
   * members of the group enter. The cm resolves the concrete room and refuses an actor outside the audience.
   * Optional only for artifacts recorded before this spec; readers treat it as absent → 'exclusive'.
   */
  room?: 'exclusive' | 'person' | 'group';
}

export interface Ns5JourneyDecision {
  /** Must exist in the journey index. Tela da Fase 2 shows why a journey stayed out. */
  journeyId: string;
  /** One decision per journey in the same LLM call. */
  inProcess: boolean;
  /** Required iff inProcess. */
  processId?: string;
}

export interface Ns5WorkflowsArtifact {
  /** Gate of workflows50. Empty processes is valid. v2 recorded on disk stays readable. */
  schemaVersion: Ns5WorkflowsSchemaVersion;
  /** Folder. */
  moduleName: string;
  /** Orchestration only; not the entity FSM. */
  processes: Ns5WorkflowProcess[];
  /** One row per journey; the screen lists who is in a process. */
  journeyDecisions: Ns5JourneyDecision[];
  /** workflows50 normalize: dropped duplicate stages. */
  systemDecisions?: Ns5SystemDecision[];
}

export interface Ns5AccessDataScope {
  /** own|assigned|related require anchorEntity. Other modes drop it before the gate. */
  mode: 'own' | 'assigned' | 'related' | 'public' | 'organization' | 'custom';
  /** party:person entity reachable from each entityRef. The path is derived, not stored. */
  anchorEntity?: string;
  /** Prose for custom; backend does not parse it. */
  description: string;
}

export interface Ns5AccessDisclosure {
  /** fieldsOnly|summaryOnly require a proper (not the full resolvable set) allowedFields or deniedFields list. */
  mode: 'fullRecord' | 'fieldsOnly' | 'summaryOnly' | 'aggregateOnly';
  /** Entity.field the backend includes. */
  allowedFields?: string[];
  /** Entity.field the backend strips. */
  deniedFields?: string[];
  /** Prose; backend does not parse it. */
  description: string;
}

export interface Ns5AccessGrant {
  /** Index identity. Unique. */
  grantId: string;
  /** Must be an actorId from access.actors. */
  actorRef: string;
  /** Access matrix screen. */
  title: string;
  /** Access matrix screen. */
  description: string;
  /** Must be entityIds. */
  entityRefs: string[];
  dataScope: Ns5AccessDataScope;
  disclosure: Ns5AccessDisclosure;
}

export interface Ns5AccessArtifact {
  /** Gate of access60. */
  schemaVersion: typeof NS5_ACCESS_SCHEMA_VERSION;
  /** Folder. */
  moduleName: string;
  /** Pipeline actors plus personEntity. The LLM does not emit this list; access60 merges actorPersons onto it. */
  actors: Ns5AccessActor[];
  /** The grant is the capability. Backend applies scope and disclosure from these rows. */
  grants: Ns5AccessGrant[];
}

/** Where the value of a field the producer does not send comes from. */
export const NS5_WHEN_MISSING_SOURCES = ['fixed', 'computed', 'person', 'none'] as const;

/** What the receiving module does without a field the producer does not send. */
export interface Ns5IntegrationWhenMissing {
  /** A value the module always writes, one calculated from what arrived, one a person completes later, or none. */
  source: typeof NS5_WHEN_MISSING_SOURCES[number];
  /** One sentence: which value, from what, who completes it and in which journey, or how the record begins. */
  how: string;
}

/** One row of `maps`: where one field of this module comes from when a sibling event arrives. */
export interface Ns5IntegrationMapRow {
  /** `<Entity>.<path>` of this module that the arrival fills (a field of an entity it creates or updates). */
  field: string;
  /** `<ProducerEntity>.<path>` in the record the producer publishes (`outbound.on`), or "" when the producer has no such data. */
  from: string;
  /** Present when `from` is "", and only then. Modules written before it have none. */
  whenMissing?: Ns5IntegrationWhenMissing;
}

export interface Ns5IntegrationItem {
  /** Index identity. Unique across inbound and outbound. */
  id: string;
  /** Gate vs registry / plugin catalogue / platform events. */
  kind: 'moduleEndpoint' | 'event' | 'external';
  /** Inbound source: sibling module, `organization` (platform catalog), or external system. */
  from?: string;
  /** Outbound destination: sibling module, `any`, or external system. */
  to?: string;
  /** Event id this row receives (inbound) or publishes (outbound). Defaults to `id`. */
  event?: string;
  /**
   * Inbound: entities of this module the arrival creates/updates.
   * Counts as a writer (ontology30 WITHOUT_WRITER, access60, I10) and as `trigger.event`.
   */
  writes?: string[];
  /** Inbound: what the arrival does to `writes`. Present when `writes` is non-empty. */
  effect?: 'create' | 'update' | 'transition';
  /** Inbound, required iff one entry transitions. */
  transitionRef?: string;
  /**
   * v5 arrival: one or more effects per entity. When this array is present, `writes` and `effect` are absent.
   */
  entityEffects?: Ns5ArrivalEntityEffects[];
  /** Inbound from a sibling: where each field this arrival needs comes from in the producer's published record. */
  maps?: Ns5IntegrationMapRow[];
  /**
   * Outbound: when this module publishes. `Entity.transitionId` or `Entity.create`.
   * Payload is the entity record at that moment (not declared in l4). I12 checks it exists.
   */
  on?: string;
  /**
   * Outbound: `<Entity>.<path>` of the record of `on` that another module may count on. Never empty.
   * Absent: the whole record, as in the modules written before it.
   */
  carries?: string[];
  /** Planner / UI. Cites `inbound.id` when the rule maps a sibling payload. */
  description: string;
  /** Outbound (and inbound leftover): entity ids this row touches. */
  entityRefs: string[];
}

export interface Ns5IntegrationPlugin {
  /** Must be in the platform plugin catalogue. */
  pluginId: string;
  /** Planner / UI. */
  description: string;
  /** `journeyId.stepId` or `processId.taskId` that uses the plugin. I12. */
  usedBy: string[];
}

/** One closed-catalog connection operation this module calls or serves. */
export interface Ns5IntegrationConnection {
  connectionId: string;
  operationId: string;
  /** Filled from the catalog by normalize; never asked of the model. */
  direction: 'call' | 'serve';
  /** call: `journeyId.stepId` or `processId.taskId`. serve: prose of what the arrival does. */
  usedBy: string[];
  entityRefs?: string[];
  effect?: 'list' | 'read' | 'create' | 'update' | 'remove';
  /** v5 serve arrival. Absent on a call, and absent when the row still uses `entityRefs` and `effect`. */
  entityEffects?: Ns5ArrivalEntityEffects[];
  description: string;
}

/** A system outside the app that this module talks to. Declared by the module; the platform knows none of it. */
export interface Ns5IntegrationExternalSystem {
  /** lowerCamel, unique in the project. It is the `connectionId` of the rows of `connections`. */
  id: string;
  title: string;
  /** What the system is and what the module uses it for. Intent, in the user language. */
  description: string;
  /** What an admin fills in on the configuration page of the module. Empty is valid. */
  settings: Array<{
    /** lowerCamel, unique in the system. */
    id: string;
    title: string;
    description: string;
    /** true: never shown again after it is saved (an access key). */
    secret: boolean;
    /** Only with `secret: true`: the platform makes the value the first time it is needed and keeps it; nobody types it (l4_p4_198). Absent = the admin gives it. */
    generated?: true;
  }>;
  /** What the module asks of the system (call) and what the system tells the module (serve). */
  operations: Array<{
    /** lowerCamel, unique in the system. */
    operationId: string;
    direction: 'call' | 'serve';
    /** Intent, not a script: what is asked or what arrives. */
    description: string;
  }>;
}

/** Queued request that a sibling (or a predicted module) publish an event. */
export interface Ns5IntegrationRequestArtifact {
  schemaVersion: typeof NS5_INTEGRATION_REQUEST_SCHEMA_VERSION;
  requestedBy: string;
  eventId: string;
  on?: string;
  entityRefs: string[];
  description: string;
  status: 'requested';
  /** Organization inbox: the predicted module that should publish. */
  to?: string;
}

export interface Ns5IntegrationArtifact {
  /** Gate of integration70. Empty lists are valid. */
  schemaVersion: typeof NS5_INTEGRATION_SCHEMA_VERSIONS[number];
  /** Folder. */
  moduleName: string;
  /** What this module receives. */
  inbound: Ns5IntegrationItem[];
  /** What this module publishes. */
  outbound: Ns5IntegrationItem[];
  /** Platform plugins this module uses. */
  plugins: Ns5IntegrationPlugin[];
  /** Closed-catalog connection operations. Optional so existing defs keep compiling; builders omit it when empty. */
  connections?: Ns5IntegrationConnection[];
  /** Systems outside the app declared by this module (v4). Omitted when none. */
  externalSystems?: Ns5IntegrationExternalSystem[];
}

export type Ns5PipelineStatus = 'inProgress' | 'awaitingStep' | 'complete' | 'failed';

/** Form change recorded on `pipeline.json` `steps.<step>`. Shape is step-specific. */
export interface Ns5PipelineNormalization {
  kind: string;
  detail: string;
  entityId?: string;
  grantId?: string;
  journeyId?: string;
  stepId?: string;
  inboundId?: string;
  /** access60 `anchorFromActor`: the anchor the model wrote. */
  from?: string;
  /** access60 `anchorFromActor`: the actor's personEntity. */
  to?: string;
}

export interface Ns5PipelineLiftedField {
  entityId: string;
  detail: string;
}

/**
 * p4_20: the Studio compile of the `.defs.ts` a step wrote, recorded on `steps.<step>.compile`.
 * `unavailable` is the absence of `mls.l2.typescript` (or of a model/dependency to compile): a state,
 * never a clean compile. Reader: finalize80 (`ns5CompileBlockers`), which runs the oracle only when
 * every writing step recorded `clean`.
 */
export interface Ns5CompileRecord {
  status: 'clean' | 'errors' | 'unavailable';
  /** How many `.defs.ts` the step asked the compiler about. */
  files: number;
  /** `errors`: one line per diagnostic, prefixed by the display path of the file. */
  errors?: string[];
  /** `unavailable`: why nothing was compiled. */
  reason?: string;
}

/**
 * An issue a step concluded with because the repair belongs to an earlier step. The `code` is the gate's.
 * Writer: ontology30 (`NS5_ONTOLOGY_DECIDE_NEEDS_BRANCH` left open by the last own repair round).
 * Reader: judge35, which sends it to the journey repair.
 */
export interface Ns5PipelineOpenIssue {
  code: string;
  entityId: string;
  message: string;
}

export interface Ns5PipelineStepState {
  /** Monotonic: approved is never overwritten by running/failed. */
  status: 'running' | 'approved' | 'failed';
  updatedAt: string;
  artifactPaths?: string[];
  error?: string;
  /**
   * Set with `error` when a check rejected the step (`NS5_...`, `ENTITY_WITHOUT_GRANT`, the gate's own codes):
   * the codes of the last check that failed, once each, so an analysis of the failures reads them instead of
   * parsing `error`. Absent when no check failed (infrastructure, an unusable model payload); never `[]`.
   */
  codes?: string[];
  /** Set when /fast auto-approves; later steps and the supervisor read this. */
  autoReason?: string;
  /**
   * operation15, review72, assumptions74 and onboarding75: the step was approved without a usable answer (`l4_p4_388`, `l4_p4_414`, `l4_p4_419`, `l4_p4_402`).
   * Absent when the step produced a draft. There is no separate status: readers that
   * treat `approved` as done keep doing so. finalize80 copies this into a warning.
   */
  skipReason?: string;
  /** review72: why the checks of finalize80 could not run before it (`l4_p4_425`). finalize80 copies this into a warning. */
  checksSkipped?: string;
  /** journeys20: count of decide steps in the module. Zero is valid. */
  decideStepCount?: number;
  /**
   * module10: actors the normalize removed because they are external systems, not people
   * (`dropSystemActor<Actor>`). An external system the request names is a plugin or an inbound of
   * integration70, never an actor. The clarification/maintenance screen of Fase 2 reads this to
   * show what the step decided without asking.
   */
  systemDecisions?: Ns5SystemDecision[];
  /** ontology30: entityIds no journey cites. Supporting/valueObject may be legitimate. */
  uncitedEntities?: string[];
  /**
   * ontology30: entity ids `liftNs5AggregateOnlyEntities` absorbed into `module.details`.
   * finalize80 I1 accepts a journey `entity`/`affects` that names one of these when
   * `module.details` still has the corresponding aggregate keys.
   */
  liftedAggregateEntities?: string[];
  /**
   * Form changes this step applied (pt→pt-BR, dropCrud, liftedFields, …).
   * Same records as the step draft `normalizations[]`. Fase 2 reads this.
   */
  normalizations?: Ns5PipelineNormalization[];
  /**
   * ontology30: extra fields discarded when a panel entity was lifted
   * (`normalizations[].kind === 'liftedFields'`).
   */
  liftedFields?: Ns5PipelineLiftedField[];
  /**
   * ontology30 v3: rule ids the entities cited, platform and module together. `rules40` receives the
   * module ones as data and has to produce them (ns5_42 T7 records it; ns5_43 T2 wires the reading).
   */
  citedRules?: string[];
  /** ontology30 v3: capability ids the entities cited, catalog and module together. */
  citedCapabilities?: string[];
  /** module10: actors born by the step. Later steps read them via `readNs5Actors`. */
  actors?: Ns5ModuleActor[];
  /** journeys20: actorIds dropped as inferred-external without an exclusive step. */
  droppedActors?: string[];
  /** workflows50: true when processes is [] because there is no handoff, no cross-actor decide and no time/event phrase in the prompt. */
  noProcessSignal?: boolean;
  /** integration70: true when inbound/outbound/plugins are [] because no system actor and no plugin-catalog term. */
  noIntegrationSignal?: boolean;
  /** judge35: true when the deterministic candidate list was empty and the step approved without an LLM call. */
  noJudgeSignal?: boolean;
  /** judge35: `transitionUnjustified` verdicts recorded for the human; the transition is not deleted. */
  warnings?: string[];
  /** p4_20: Studio compile of the `.defs.ts` this step wrote. Reader: finalize80. */
  compile?: Ns5CompileRecord;
  /**
   * ontology30: issues the step was approved with because only the journey can fix them (l4_p4_265 s2a).
   * Absent when there is none. A hint, not a verdict: the step state stays `approved` and is not
   * rewritten by a later finalize, so a reader re-runs the check instead of trusting this list.
   */
  openIssues?: Ns5PipelineOpenIssue[];
  /**
   * access60 statistics judge (l4_p4_271). `added` lists the grantIds kept.
   * Absent until that phase has run.
   */
  statJudge?: {
    added: string[];
    discarded: { code: string; actorRef: string; entityRef: string; stepRef: string; reason: string }[];
    error?: string;
  };
}

export interface Ns5Invocation {
  /** /fast skips reserved clarification anchors. */
  fast: boolean;
  /** /module value when given; module10 proposes lowerCamel otherwise. */
  module: string;
  /** /rebuild all of that module (l1/l2/l4/l5 trees plus l5 json / registry). */
  rebuildAll: boolean;
}

export interface Ns5RebuildAllReport {
  /** Display paths unlinked under l1/l2/l4/l5/<module>/. */
  deleted: string[];
  /** Display paths rewritten (l5 jsons and the organization registry). */
  edited: string[];
  at: string;
}

/** Mailbox of the module pool: one folder per owner (`l4/<module>/pool/<box>/`). */
export type PoolBox = 'l1' | 'l2' | 'l4';

/** Implement = do it; estimate = simulate the change and answer the cost. */
export type PoolMode = 'implement' | 'estimate';

/** What the owner did with the message it processed. */
export type PoolOutcome = 'delivered' | 'processed' | 'disputed';

/**
 * One processed pool message, appended to `pipeline.json`. Readers: the pool screen (p4_04) and
 * L4 itself (round counting). Helpers in `/_102035_/l2/solution/pool.js`.
 */
export interface PoolTraceLine {
  /** ISO timestamp of the trace. */
  at: string;
  /** Display path of the message file, e.g. `l4/<module>/pool/l2/<stamp>_<thread>_<round>.json`. */
  file: string;
  from: PoolBox;
  to: PoolBox;
  thread: string;
  round: number;
  mode: PoolMode;
  outcome: PoolOutcome;
}

export interface Ns5PipelineState {
  /** Gate of the skeleton; later steps refuse a different version. */
  schemaVersion: typeof NS5_PIPELINE_SCHEMA_VERSION;
  /** Must be agentNewSolution5. */
  flowId: 'agentNewSolution5';
  /** Folder this pipeline belongs to. */
  moduleName: string;
  /** Supervisor reads awaitingStep when status is awaitingStep. */
  status: Ns5PipelineStatus;
  /** First unimplemented step id; supervisor proof for ns5_01. */
  awaitingStep?: Ns5StepId;
  /** Per-step checkpoint; empty at create. */
  steps: Partial<Record<Ns5StepId, Ns5PipelineStepState>>;
  /** Original user prompt after flags are stripped. */
  sourcePrompt: string;
  /** Flags used for this run. */
  invocation: Ns5Invocation;
  /**
   * Thread of the request that created the module (`context.message.threadId`).
   * One per module: `/rebuild all` keeps the value already stored. Token `^[A-Za-z0-9_.-]{1,100}$`.
   */
  messageThreadId?: string;
  /** The original NS5 task and the B0 sealed with successful finalization. Absent on legacy pipelines. */
  improveCreation?: { taskPk: string; finalizedBaseId?: string };
  /** Set when this pipeline was created by /rebuild all. */
  rebuildAll?: Ns5RebuildAllReport;
  /**
   * One entry per `/resume` (l4_p4_426): the first step it ran. A run that has one mixes what was written
   * before and after the stop, maybe by two generators. finalize80 copies it into the run summary.
   */
  resumedFrom?: Array<{ step: Ns5StepId; at: string }>;
  /** Pool trace, appended by `tracePool`. Absent in pipelines written before the pool existed. */
  pool?: PoolTraceLine[];
  /**
   * What `agentPlannerL4` entry10 added to `l5/config.json` (reader: that step).
   * Tokens like `workspaceDependencies:+102021`. Absent when nothing was missing.
   */
  l5Adjusted?: string[];
  updatedAt: string;
}

export type {
  MdmPlatformCatalogArtifact,
  MdmPlatformService,
  Ns4Level1AllowedRelationship,
  Ns4Level1EntityArtifact,
  Ns4Level1Field,
  Ns4Level1IndexArtifact,
  Ns4Level1RelationshipRef,
  Ns4Level1Subtype,
} from '/_102034_/l1/mdm/defs/level1Types.js';
export {
  NS4_LEVEL1_SCHEMA_VERSION,
  NS4_LEVEL1_SUBTYPE_VALUES,
} from '/_102035_/l2/solution/helpers/organizationTypes.js';
