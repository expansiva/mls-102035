/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/helpers/shapeCheck.ts" enhancement="_blank" />

import { NS5_ONTOLOGY_V3_FIELD_TYPES } from '/_102035_/l2/solution/gates/ontology30/contractsV3.js';
import { FIELD_V3_KEYS } from '/_102035_/l2/solution/gates/ontology30/entityShapeV3.js';
import { JOURNEY_STEP_KEYS, JOURNEY_STEP_TOLERATED_KEYS } from '/_102035_/l2/solution/candidate/moduleVerification.js';
import {
  isNs5OntologyV3Version,
  type Ns5AccessGrant,
  type Ns5IntegrationConnection,
  type Ns5IntegrationItem,
  type Ns5OntologyFieldV3,
  type Ns5WorkflowFunction,
  type Ns5WorkflowProcess,
  type Ns5WorkflowTask,
  type Ns5WorkflowTrigger,
} from '/_102035_/l2/solution/types.js';
import type { NrpArtifactKind } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';

/**
 * The form check of an edited file (l4_p4_296). It looks only at the fields whose absence, `null` or wrong type makes a gate throw a
 * TypeError (`Cannot read properties of undefined`): the gate catch turns that into `NRP_GATE_FAILED` with the raw message and no path, and
 * the repair then repeats the same error. Here the same defect is named by its path before the gates run. It is not a schema: a field that
 * the gates read without failing (an empty `title`, a missing `kind`, an unknown id) is left to the gates, which already report it as an
 * issue with a code. Pure, no I/O.
 *
 * The second half (l4_p4_301) is what a file carries that no type declares: a key outside the type of its object (`unknownKeys`) and a field
 * `type` outside the union. No gate reads such a key, and the compiler of the module refuses it (TS2353), so the path is named here, with
 * the keys the type allows, before it reaches the L4.
 *
 * Each rule below names the gate line that throws. `gates` = `l2/solution/gates`, `fw` = `finalize80/gate.ts`.
 */

type Row = Record<string, unknown>;
/**
 * `list of entity ids` and `list of text or null` are lists whose items the gate reads without failing (it reports an issue), so only the
 * list itself is checked, or the items that are neither text nor null. `list of text` is a list the gate reads item by item with `.trim`.
 */
type FieldType = 'text' | 'list' | 'list of entity ids' | 'list of text' | 'list of text or null' | 'object';

const WITH_ARTICLE: Record<FieldType, string> = {
  text: 'text',
  list: 'a list',
  'list of entity ids': 'a list of entity ids',
  'list of text': 'a list of text',
  'list of text or null': 'a list of text',
  object: 'an object',
};

/**
 * The keys a type declares. `Record<keyof Type, true>` makes the compiler refuse a key that is not in the type and a key of the type that
 * is missing here, so the list cannot drift from `solution/types.ts`.
 */
function keysOf<Type>(keys: Record<keyof Type, true>): readonly string[] {
  return Object.keys(keys);
}

const PROCESS_KEYS = keysOf<Ns5WorkflowProcess>({ processId: true, title: true, description: true, trigger: true, tasks: true, functions: true, room: true });
const TRIGGER_KEYS = keysOf<Ns5WorkflowTrigger>({ kind: true, schedule: true, event: true, actorRef: true });
const TASK_KEYS = keysOf<Ns5WorkflowTask>({
  taskId: true, kind: true, actorRef: true, journeyRef: true, entityRef: true, effect: true, transitionRef: true, entityEffects: true,
  next: true, description: true, icon: true, wake: true,
});
const FUNCTION_KEYS = keysOf<Ns5WorkflowFunction>({ functionId: true, receives: true, description: true });
const INTEGRATION_ITEM_KEYS = keysOf<Ns5IntegrationItem>({
  id: true, kind: true, from: true, to: true, event: true, writes: true, effect: true, transitionRef: true, entityEffects: true, maps: true,
  on: true, carries: true, description: true, entityRefs: true,
});
const CONNECTION_KEYS = keysOf<Ns5IntegrationConnection>({
  connectionId: true, operationId: true, direction: true, usedBy: true, entityRefs: true, effect: true, entityEffects: true, description: true,
});
const GRANT_KEYS = keysOf<Ns5AccessGrant>({ grantId: true, actorRef: true, title: true, description: true, entityRefs: true, dataScope: true, disclosure: true });
const STEP_KEYS: readonly string[] = [...JOURNEY_STEP_KEYS, ...JOURNEY_STEP_TOLERATED_KEYS];

/** The union of `type` of a field is `NS5_ONTOLOGY_V3_FIELD_TYPES`; the compiler checks the list covers the union and only it. */
const fieldTypesComplete: Exclude<Ns5OntologyFieldV3['type'], typeof NS5_ONTOLOGY_V3_FIELD_TYPES[number]> extends never ? true : never = true;
const fieldTypesOnly: Exclude<typeof NS5_ONTOLOGY_V3_FIELD_TYPES[number], Ns5OntologyFieldV3['type']> extends never ? true : never = true;
void [fieldTypesComplete, fieldTypesOnly];

function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function matches(value: unknown, type: FieldType): boolean {
  if (type === 'text') return typeof value === 'string';
  if (type === 'object') return value !== null && value !== undefined;
  if (!Array.isArray(value)) return false;
  if (type === 'list of text') return value.every(item => typeof item === 'string');
  if (type === 'list of text or null') return value.every(item => item === null || typeof item === 'string');
  return true;
}

function label(type: FieldType): string {
  return type === 'list of text or null' ? 'list of text' : type;
}

/** The collector of one file: every line starts with the path of the field. */
class Found {
  readonly lines: string[] = [];

  /**
   * The field has to be there with the type. `undefined` reads "is required"; `null` or a wrong type reads "must be". `anyType`: the gate
   * only takes the `length` or iterates (a text does both without failing), so `undefined` and `null` are the only defects.
   */
  need(owner: Row, path: string, key: string, type: FieldType, anyType = false): void {
    const value = owner[key];
    if (value === undefined) this.lines.push(`${path}.${key} is required (${label(type)})`);
    else this.typed(value, `${path}.${key}`, type, anyType);
  }

  /** The gate reads the field with a default (`|| []`, `?.`): absent and `null` pass; any other wrong type throws. */
  maybe(owner: Row, path: string, key: string, type: FieldType): void {
    const value = owner[key];
    if (value === undefined || value === null) return;
    this.typed(value, `${path}.${key}`, type, false);
  }

  /** A list of text names the item that is wrong, not only the list. */
  private typed(value: unknown, at: string, type: FieldType, anyType: boolean): void {
    if (value === null || (!anyType && !matches(value, type))) {
      if (Array.isArray(value) && type.startsWith('list of text')) {
        value.forEach((item, index) => {
          if (typeof item !== 'string' && !(item === null && type === 'list of text or null')) this.lines.push(`${at}[${index}] must be text`);
        });
      } else {
        this.lines.push(`${at} must be ${WITH_ARTICLE[type]}`);
      }
    }
  }

  /** A key the type of `owner` does not declare; `typeName` is the interface of `solution/types.ts`. */
  unknownKeys(owner: Row, path: string, allowed: readonly string[], typeName: string): void {
    for (const key of Object.keys(owner)) {
      if (!allowed.includes(key)) this.lines.push(`${path}.${key} is not a field of ${typeName}. Allowed: ${allowed.join(', ')}.`);
    }
  }

  /**
   * Each item of a list the gates walk. `strict`: the gate reads a field of the item and throws on anything that is not an object, so the item
   * has to be one. Otherwise the gate reads the item through optional fields and only `null` makes it throw. `visit` sees the objects.
   */
  each(list: unknown, path: string, strict: boolean, visit: (item: Row, at: string) => void = () => undefined): void {
    if (!Array.isArray(list)) return;
    list.forEach((item, index) => {
      const at = `${path}[${index}]`;
      if (isRow(item)) visit(item, at);
      else if (strict || item === null) this.lines.push(`${at} must be an object`);
    });
  }

  /**
   * A field the gate reads property by property: `undefined` and `null` throw. Anything else that is not an object has no property of its
   * own, so `visit` runs on an empty object and the fields the gate needs are named as missing.
   */
  object(owner: Row, path: string, key: string, visit: (item: Row, at: string) => void): void {
    this.need(owner, path, key, 'object');
    const value = owner[key];
    if (value === undefined || value === null) return;
    visit(isRow(value) ? value : {}, `${path}.${key}`);
  }
}

/**
 * The lines of the form defects of the file `fileId` of `kind`; empty when the file is well formed. `integration`, `workflows`, `access`
 * come as one file each, `journeys` and `ontology` as an `index` file and one file per journey or entity. `rules` has no line here: the
 * top-level shape check of the edit already refuses every `rules` file that would make `rules40/gate.ts:48` throw.
 */
export function nrpShapeIssues(kind: NrpArtifactKind, fileId: string, artifact: unknown): string[] {
  if (!isRow(artifact)) return [];
  const found = new Found();
  if (kind === 'integration') integrationIssues(found, artifact);
  else if (kind === 'workflows') workflowsIssues(found, artifact);
  else if (kind === 'access') accessIssues(found, artifact);
  else if (kind === 'journeys') journeysIssues(found, fileId, artifact);
  else if (kind === 'ontology') ontologyIssues(found, fileId, artifact);
  return found.lines;
}

/** access: `access60/gate.ts:92,95,103,106,115,118,190,193,326,373`, `fw:108,269-280`, `accessEntity/contracts.ts:37`. */
function accessIssues(found: Found, file: Row): void {
  found.need(file, 'access', 'actors', 'list');
  found.each(file.actors, 'access.actors', false);
  found.each(file.grants, 'access.grants', true, (grant, at) => {
    found.unknownKeys(grant, at, GRANT_KEYS, 'Ns5AccessGrant');
    found.need(grant, at, 'title', 'text');
    found.need(grant, at, 'description', 'text');
    found.need(grant, at, 'entityRefs', 'list of entity ids');
    found.object(grant, at, 'dataScope', (scope, scopeAt) => found.need(scope, scopeAt, 'description', 'text'));
    found.object(grant, at, 'disclosure', (disclosure, disclosureAt) => {
      found.need(disclosure, disclosureAt, 'description', 'text');
      found.maybe(disclosure, disclosureAt, 'allowedFields', 'list of text');
      found.maybe(disclosure, disclosureAt, 'deniedFields', 'list of text or null');
    });
  });
}

/** workflows: `workflows50/gate.ts:90,91,95,107,170,273,339,346,429,500`, `fw:203,233,256,731`. */
function workflowsIssues(found: Found, file: Row): void {
  found.maybe(file, 'workflows', 'journeyDecisions', 'list');
  found.each(file.journeyDecisions, 'workflows.journeyDecisions', false);
  found.each(file.processes, 'workflows.processes', true, (process, at) => {
    found.unknownKeys(process, at, PROCESS_KEYS, 'Ns5WorkflowProcess');
    found.need(process, at, 'title', 'text');
    found.need(process, at, 'description', 'text');
    found.object(process, at, 'trigger', (trigger, triggerAt) => {
      found.unknownKeys(trigger, triggerAt, TRIGGER_KEYS, 'Ns5WorkflowTrigger');
      if (trigger.kind === 'event') found.maybe(trigger, triggerAt, 'event', 'text');
      if (trigger.kind === 'scheduled') found.maybe(trigger, triggerAt, 'schedule', 'text');
    });
    found.need(process, at, 'tasks', 'list');
    found.each(process.tasks, `${at}.tasks`, true, (task, taskAt) => {
      found.unknownKeys(task, taskAt, TASK_KEYS, 'Ns5WorkflowTask');
      found.need(task, taskAt, 'description', 'text');
      found.need(task, taskAt, 'next', 'list');
      // The gate reads `entityEffects` only on a mechanical or llm task (`workflows50/gate.ts:339`).
      if (task.kind === 'mechanical' || task.kind === 'llm') {
        found.maybe(task, taskAt, 'entityEffects', 'list');
        found.each(task.entityEffects, `${taskAt}.entityEffects`, true, (entry, entryAt) => found.need(entry, entryAt, 'effects', 'list'));
      }
    });
    found.maybe(process, at, 'functions', 'list');
    found.each(process.functions, `${at}.functions`, false, (fn, fnAt) => found.unknownKeys(fn, fnAt, FUNCTION_KEYS, 'Ns5WorkflowFunction'));
  });
}

/** integration: `integration70/gate.ts:88-111,399,438,453,456,534,546,549,586-623,645,687,704`, `integration70/contracts.ts:386,392`, `fw:223,290,664-704`. */
function integrationIssues(found: Found, file: Row): void {
  found.need(file, 'integration', 'plugins', 'list');
  found.maybe(file, 'integration', 'connections', 'list');
  found.maybe(file, 'integration', 'externalSystems', 'list');
  // An arrival entry: `entry.effects` is read for its `length` and iterated (`integration70/gate.ts:704`, `arrivalEffects.ts:42`).
  const arrival = (item: Row, at: string): void => {
    found.each(item.entityEffects, `${at}.entityEffects`, true, (entry, entryAt) => found.need(entry, entryAt, 'effects', 'list', true));
  };
  found.each(file.inbound, 'integration.inbound', true, (item, at) => {
    found.unknownKeys(item, at, INTEGRATION_ITEM_KEYS, 'Ns5IntegrationItem');
    found.need(item, at, 'description', 'text');
    found.need(item, at, 'entityRefs', 'list of entity ids', true);
    arrival(item, at);
  });
  found.each(file.outbound, 'integration.outbound', true, (item, at) => {
    found.unknownKeys(item, at, INTEGRATION_ITEM_KEYS, 'Ns5IntegrationItem');
    found.need(item, at, 'description', 'text');
    found.need(item, at, 'entityRefs', 'list of entity ids');
    found.maybe(item, at, 'on', 'text');
    found.maybe(item, at, 'carries', 'list of text');
    // `fw:294` reads `entry.entityId` of each entry.
    found.each(item.entityEffects, `${at}.entityEffects`, false);
  });
  found.each(file.plugins, 'integration.plugins', true, (plugin, at) => {
    found.need(plugin, at, 'description', 'text');
    found.need(plugin, at, 'usedBy', 'list of text or null');
  });
  found.each(file.connections, 'integration.connections', false, (connection, at) => {
    found.unknownKeys(connection, at, CONNECTION_KEYS, 'Ns5IntegrationConnection');
    if (connection.direction === 'call') found.need(connection, at, 'usedBy', 'list of text or null');
    found.maybe(connection, at, 'entityRefs', 'list of entity ids');
    found.maybe(connection, at, 'entityEffects', 'list');
    arrival(connection, at);
  });
  found.each(file.externalSystems, 'integration.externalSystems', true, (system, at) => {
    found.need(system, at, 'settings', 'list');
    found.each(system.settings, `${at}.settings`, false);
    found.need(system, at, 'operations', 'list');
    found.each(system.operations, `${at}.operations`, false);
  });
}

/** journeys: `journeys20/gate.ts:66-111,165`, `moduleVerification.ts:121,122,303`, `fw:125,135-138`. */
function journeysIssues(found: Found, fileId: string, file: Row): void {
  const path = `journeys.${fileId}`;
  if (fileId === 'index') {
    found.each(file.journeys, `${path}.journeys`, false);
    return;
  }
  found.object(file, path, 'business', (business, at) => {
    found.need(business, at, 'title', 'text');
    found.need(business, at, 'goal', 'text');
    found.need(business, at, 'entry', 'object');
    found.object(business, at, 'outcome', (outcome, outcomeAt) => {
      found.need(outcome, outcomeAt, 'statement', 'text');
      found.need(outcome, outcomeAt, 'evidence', 'list of text');
    });
    found.need(business, at, 'steps', 'list');
    found.each(business.steps, `${at}.steps`, false, (step, stepAt) => {
      found.unknownKeys(step, stepAt, STEP_KEYS, 'Ns5JourneyStep');
      found.need(step, stepAt, 'title', 'text');
      found.need(step, stepAt, 'description', 'text');
      found.maybe(step, stepAt, 'entity', 'text');
      found.maybe(step, stepAt, 'affects', 'list of text');
    });
  });
}

/** ontology (the form v3 the New Release writes): `ontologyPaths.ts:59,76`, `ontologyView.ts:137,144,145,273`, `fw:184,430`, `rules40/contracts.ts:152`. */
function ontologyIssues(found: Found, fileId: string, file: Row): void {
  const path = `ontology.${fileId}`;
  if (!isNs5OntologyV3Version(file.schemaVersion)) return;
  if (fileId === 'index') {
    found.need(file, path, 'entities', 'list');
    found.each(file.entities, `${path}.entities`, false);
    found.need(file, path, 'relationships', 'list');
    found.each(file.relationships, `${path}.relationships`, false);
    return;
  }
  found.object(file, path, 'record', (record, at) => {
    found.object(record, at, 'fields', (fields, fieldsAt) => fieldIssues(found, fields, fieldsAt));
  });
  found.need(file, path, 'rules', 'list of text or null');
  found.each(file.lifecycleStates, `${path}.lifecycleStates`, false);
}

/** `record.fields` is a map of field objects, and a field may hold its own `fields` map; only a `null` field makes the walk throw. */
function fieldIssues(found: Found, fields: Row, path: string): void {
  for (const [id, field] of Object.entries(fields)) {
    const at = `${path}.${id}`;
    if (field === null || field === undefined) found.lines.push(`${at} must be an object`);
    else if (isRow(field)) {
      found.unknownKeys(field, at, FIELD_V3_KEYS, 'Ns5OntologyFieldV3');
      const type = field.type;
      if (type !== undefined && !(NS5_ONTOLOGY_V3_FIELD_TYPES as readonly unknown[]).includes(type)) {
        found.lines.push(`${at}.type ${JSON.stringify(type)} is not a field type. Allowed: ${NS5_ONTOLOGY_V3_FIELD_TYPES.join(', ')}.`);
      }
      if (isRow(field.fields)) fieldIssues(found, field.fields, `${at}.fields`);
    }
  }
}
