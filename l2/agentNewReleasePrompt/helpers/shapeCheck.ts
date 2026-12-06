/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/helpers/shapeCheck.ts" enhancement="_blank" />

import { isNs5OntologyV3Version } from '/_102035_/l2/solution/types.js';
import type { NrpArtifactKind } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';

/**
 * The form check of an edited file (l4_p4_296). It looks only at the fields whose absence, `null` or wrong type makes a gate throw a
 * TypeError (`Cannot read properties of undefined`): the gate catch turns that into `NRP_GATE_FAILED` with the raw message and no path, and
 * the repair then repeats the same error. Here the same defect is named by its path before the gates run. It is not a schema: a field that
 * the gates read without failing (an empty `title`, a missing `kind`, an unknown id) is left to the gates, which already report it as an
 * issue with a code. Pure, no I/O.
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
    found.need(process, at, 'title', 'text');
    found.need(process, at, 'description', 'text');
    found.object(process, at, 'trigger', (trigger, triggerAt) => {
      if (trigger.kind === 'event') found.maybe(trigger, triggerAt, 'event', 'text');
      if (trigger.kind === 'scheduled') found.maybe(trigger, triggerAt, 'schedule', 'text');
    });
    found.need(process, at, 'tasks', 'list');
    found.each(process.tasks, `${at}.tasks`, true, (task, taskAt) => {
      found.need(task, taskAt, 'description', 'text');
      found.need(task, taskAt, 'next', 'list');
      // The gate reads `entityEffects` only on a mechanical or llm task (`workflows50/gate.ts:339`).
      if (task.kind === 'mechanical' || task.kind === 'llm') {
        found.maybe(task, taskAt, 'entityEffects', 'list');
        found.each(task.entityEffects, `${taskAt}.entityEffects`, true, (entry, entryAt) => found.need(entry, entryAt, 'effects', 'list'));
      }
    });
    found.maybe(process, at, 'functions', 'list');
    found.each(process.functions, `${at}.functions`, false);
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
    found.need(item, at, 'description', 'text');
    found.need(item, at, 'entityRefs', 'list of entity ids', true);
    arrival(item, at);
  });
  found.each(file.outbound, 'integration.outbound', true, (item, at) => {
    found.need(item, at, 'description', 'text');
    found.need(item, at, 'entityRefs', 'list of entity ids');
    found.maybe(item, at, 'on', 'text');
    // `fw:294` reads `entry.entityId` of each entry.
    found.each(item.entityEffects, `${at}.entityEffects`, false);
  });
  found.each(file.plugins, 'integration.plugins', true, (plugin, at) => {
    found.need(plugin, at, 'description', 'text');
    found.need(plugin, at, 'usedBy', 'list of text or null');
  });
  found.each(file.connections, 'integration.connections', false, (connection, at) => {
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
    else if (isRow(field) && isRow(field.fields)) fieldIssues(found, field.fields, `${at}.fields`);
  }
}
