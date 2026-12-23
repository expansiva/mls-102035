/// <mls fileReference="_102035_/l2/solution/integrationFit.ts" enhancement="_blank"/>

/**
 * The integration fit of one module (l4_p4_284 F1): does what a module needs from its siblings exist in what they publish?
 *
 * PURE ON PURPOSE, like `ontologyView.ts` and `arrivalEffects.ts`: types and data in, data out. No I/O, no `node:*`,
 * no `mls.*`, no clock. The caller reads the L4 of the module and of its siblings, and writes the result.
 * It only produces DATA. Turning a pending need into a warning is the caller's job, and a fit never fails:
 * a missing sibling, a missing event or a missing `maps` is a state of the report, not an error.
 *
 * Two roles, one rule:
 *  - consumer: each inbound event from a sibling needs the required fields of the entities it creates.
 *    `inbound.maps` says where each one comes from in the record the producer publishes (`outbound.on`), and, when the
 *    producer does not have it, what this module does without it (`whenMissing`). The one who adjusts a pending need
 *    is the module that receives: the check never asks the producer for a field.
 *  - producer: the same check, run from the other side, for every sibling inbound that cites an event of this module.
 */

import {
  ns5ArrivalEffects,
} from '/_102035_/l2/solution/arrivalEffects.js';
import { isNs5PluginImplemented } from '/_102035_/l2/solution/gates/integration70/contracts.js';
import { resolvableFieldPaths } from '/_102035_/l2/solution/ontologyPaths.js';
import {
  isNs5OntologyEntityV3,
  type Ns5IntegrationArtifact,
  type Ns5IntegrationItem,
  type Ns5IntegrationPlugin,
  type Ns5OntologyAnyEntity,
  type Ns5OntologyFieldsV3,
} from '/_102035_/l2/solution/types.js';

export const INTEGRATION_FIT_SCHEMA_VERSION = '2026-12-05-integration-fit-v1';

/** `missing`: the sibling has no L4 yet. `noEvent`: it has one, but does not publish the event (with an `on`). */
export type IntegrationFitProducer = 'present' | 'missing' | 'noEvent';
/**
 * `ok`: `maps` names the field and its `from` exists in the published record.
 * `noSource`: `from` is "" with no `whenMissing`, or there is no published record to find `from` in.
 * `staleSource`: the sibling publishes a record and `from` names a path that is not in it (a renamed or dropped field).
 * `notMapped`: the arrival has no `maps`, or `maps` has no row for the field.
 * `noSystem`: a `serve` connection of a system that only a sibling declares.
 * `fixedValue`: the consumer fills the field itself. Only when the row would not be `ok`.
 * `handled`: `from` is "" and `whenMissing` says what the consumer does without the field.
 */
export type IntegrationFitStatus = 'ok' | 'noSource' | 'staleSource' | 'notMapped' | 'noSystem' | 'fixedValue' | 'handled';
/** `confirmed` and `declined` are written by the screen (F2); the check only keeps them. */
export type IntegrationFitState = 'open' | 'ok' | 'confirmed' | 'declined';

export interface IntegrationFitNeed {
  field: string;
  from: string;
  status: IntegrationFitStatus;
  /** `fixedValue`: the value the consumer writes on its own. `handled`: the `how` of its `whenMissing`. */
  value?: string;
  /** `staleSource`: the entity of the record the producer publishes, where `from` was not found. */
  published?: string;
}

export interface IntegrationFitConsumer {
  key: string;
  inboundId: string;
  from: string;
  event: string;
  producer: IntegrationFitProducer;
  needs: IntegrationFitNeed[];
  state: IntegrationFitState;
}

export interface IntegrationFitProducerRow {
  outboundId: string;
  consumers: Array<{ moduleName: string; inboundId: string; unmet: string[] }>;
}

/** `ok`: the platform implements the plugin. `unavailable`: the module asks for one it does not. */
export type IntegrationFitPluginStatus = 'ok' | 'unavailable';

/** One plugin the module declares. Absent from the report when the module declares none. */
export interface IntegrationFitPlugin {
  pluginId: string;
  usedBy: string[];
  status: IntegrationFitPluginStatus;
  /** `ok` when the platform has it. `declined` is "continue without it", kept like an arrival. Otherwise `open`. */
  state: IntegrationFitState;
}

export interface IntegrationFitReport {
  schemaVersion: typeof INTEGRATION_FIT_SCHEMA_VERSION;
  moduleName: string;
  asConsumer: IntegrationFitConsumer[];
  asProducer: IntegrationFitProducerRow[];
  /** Omitted when the module declares no plugin, so a report without one stays as it is today. */
  plugins?: IntegrationFitPlugin[];
}

/** What the check reads of one module: its integration artifact and its ontology entities. */
export interface IntegrationFitModule {
  integration: Ns5IntegrationArtifact;
  entities: readonly Ns5OntologyAnyEntity[];
}

/** A row of the report written before (`asConsumer`); only what the preservation of `state` reads. */
export interface IntegrationFitPrevious {
  key: string;
  state: IntegrationFitState;
  needs: ReadonlyArray<{ field: string; status: IntegrationFitStatus }>;
}

export interface IntegrationFitInput {
  moduleName: string;
  module: IntegrationFitModule;
  /** Every sibling module: its L4, or `null` when the sibling is known and has no L4 yet. A name absent here is not a sibling. */
  siblings: Readonly<Record<string, IntegrationFitModule | null>>;
  /** `connectionId` of the closed platform catalogs (`ns5ConnectionCatalogs()`), which a module never declares. */
  catalogConnectionIds?: readonly string[];
  /** `asConsumer` of the report written before, to keep `confirmed` and `declined` by `key`. */
  previous?: readonly IntegrationFitPrevious[];
  /** `plugins` of the report written before, to keep a `declined` plugin while it stays unavailable. */
  previousPlugins?: readonly IntegrationFitPlugin[];
  /**
   * Whether the platform implements a plugin. Defaults to the catalog reader.
   * A test passes its own so one plugin can be implemented without editing the catalog.
   */
  isPluginImplemented?: (pluginId: string) => boolean;
  /**
   * Values the consumer already fills: by consumer module, by `consumes` (`<producer>.<event>`), by field.
   * The consumer side looks up this module; the producer side looks up the sibling that consumes.
   * Absent: the report is the one written before this input existed.
   */
  fixedValues?: Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, string>>>>>>;
}

interface OfferView {
  producer: IntegrationFitProducer;
  /** The entity of `outbound.on`; "" when the producer publishes nothing under that event. */
  entityId: string;
  /** `<Entity>.<path>` of what the published record offers, in declaration order: `carries`, or everything it holds. */
  paths: ReadonlySet<string>;
}

/** One field an arrival has to fill: `<Entity>.<path>` and the description the ontology gives it. */
export interface IntegrationFitNeedSpec {
  field: string;
  description: string;
}
type NeedSpec = IntegrationFitNeedSpec;

function byText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function eventOf(item: Ns5IntegrationItem): string {
  return item.event || item.id;
}

/** The event id of an integration row: `event`, or the `id` when the row names none. */
export const integrationEventOf = eventOf;

function entityIdOfOn(on: string): string {
  const dot = on.indexOf('.');
  return dot < 0 ? on : on.slice(0, dot);
}

/**
 * The leaf fields an arrival may write: not `id` nor `version`, not `derived`, with no `filledBy`. The required needs read
 * the flags of the leaf alone; the list of every fillable field also leaves out what is under a `derived` group.
 */
function walkFillable(
  fields: Ns5OntologyFieldsV3 | undefined,
  parent: string,
  entityId: string,
  requiredOnly: boolean,
  out: NeedSpec[],
): void {
  for (const [id, field] of Object.entries(fields ?? {})) {
    const path = parent ? `${parent}.${id}` : id;
    if (field.fields && (requiredOnly || !field.derived)) walkFillable(field.fields, path, entityId, requiredOnly, out);
    if (!parent && (id === 'id' || id === 'version')) continue;
    if (field.type === 'object') continue;
    if ((requiredOnly && !field.required) || field.derived || field.filledBy) continue;
    out.push({ field: `${entityId}.${path}`, description: (field.description || '').trim() });
  }
}

/**
 * The fields the arrival has to fill: required, not `derived`, with no `filledBy` (`platform`, `module` or legacy `system`), leaf of each entity it creates.
 * Only an ontology v3 entity is read; an older flat entity gives no need.
 * A `role` the arrival creates gives no need of its own: it is the MDM record, and what points at it is the foreign
 * key of a sibling entity, which is already a need. (Known gap: an arrival that creates ONLY a role has no person need.)
 */
function requiredNeeds(inbound: Ns5IntegrationItem, entities: readonly Ns5OntologyAnyEntity[]): NeedSpec[] {
  const created = ns5ArrivalEffects(inbound, 'inbound')
    .filter(entry => entry.effects.includes('create'))
    .map(entry => entry.entityId);
  return requiredNeedsOfEntities(created, entities);
}

/**
 * The same rule for a list of entity ids, with no arrival in hand: `integration70` has to show these fields before
 * the model has written the arrival, so the prompt, the gate and the fit read one rule.
 */
export function requiredNeedsOfEntities(entityIds: readonly string[], entities: readonly Ns5OntologyAnyEntity[]): NeedSpec[] {
  return fillableOfEntities(entityIds, entities, true);
}

/** Every field an arrival may fill in these entities, required or optional: what a `maps` row may name. */
export function fillableFieldsOfEntities(entityIds: readonly string[], entities: readonly Ns5OntologyAnyEntity[]): NeedSpec[] {
  return fillableOfEntities(entityIds, entities, false);
}

/** The fields an arrival may fill and nothing requires. A role gives none. */
export function optionalFieldsOfEntities(entityIds: readonly string[], entities: readonly Ns5OntologyAnyEntity[]): NeedSpec[] {
  const required = new Set(requiredNeedsOfEntities(entityIds, entities).map(need => need.field));
  return fillableFieldsOfEntities(entityIds, entities).filter(item => !required.has(item.field));
}

function fillableOfEntities(entityIds: readonly string[], entities: readonly Ns5OntologyAnyEntity[], requiredOnly: boolean): NeedSpec[] {
  const out: NeedSpec[] = [];
  const seen = new Set<string>();
  for (const entityId of entityIds) {
    if (seen.has(entityId)) continue;
    seen.add(entityId);
    const entity = entities.find(item => item.entityId === entityId);
    if (!entity || !isNs5OntologyEntityV3(entity) || entity.kind === 'role') continue;
    walkFillable(entity.record.fields, '', entity.entityId, requiredOnly, out);
  }
  const unique = new Map<string, NeedSpec>();
  for (const need of out) if (!unique.has(need.field)) unique.set(need.field, need);
  return [...unique.values()].sort((a, b) => byText(a.field, b.field));
}

function offerOf(module: IntegrationFitModule | null, event: string): OfferView {
  if (!module) return { producer: 'missing', entityId: '', paths: new Set() };
  const outbound = (module.integration.outbound || []).find(item => item.kind === 'event' && !!item.on && eventOf(item) === event);
  if (!outbound || !outbound.on) return { producer: 'noEvent', entityId: '', paths: new Set() };
  const entityId = entityIdOfOn(outbound.on);
  const entity = module.entities.find(item => item.entityId === entityId);
  const held = entity ? resolvableFieldPaths(entity).filter(ref => ref !== entityId) : [];
  // A carried group carries what is under it.
  const carries = outbound.carries;
  const paths = new Set(carries?.length ? held.filter(ref => carries.some(path => ref === path || ref.startsWith(`${path}.`))) : held);
  return { producer: 'present', entityId, paths };
}

/**
 * What `module` publishes under `event`: the entity of `outbound.on` and the `<Entity>.<path>` of that record that
 * `carries` lists, or every one when the row lists none (the set a `from` is checked against), or null when the module
 * has no such event. Same reading the fit uses.
 */
export function publishedRecordOf(
  module: IntegrationFitModule | null,
  event: string,
): { entityId: string; paths: string[] } | null {
  const offer = offerOf(module, event);
  return offer.producer === 'present' ? { entityId: offer.entityId, paths: [...offer.paths] } : null;
}

function fixedByField(
  fixedValues: IntegrationFitInput['fixedValues'],
  consumer: string,
  consumes: string,
): Readonly<Record<string, string>> | undefined {
  return fixedValues?.[consumer]?.[consumes];
}

function fixedOf(byField: Readonly<Record<string, string>> | undefined, field: string): string | undefined {
  if (!byField || !Object.prototype.hasOwnProperty.call(byField, field)) return undefined;
  return byField[field];
}

/** `ok`, `fixedValue` and `handled` are met: not pending, no warning, not an unmet field of the producer. */
export function isIntegrationFitMet(status: IntegrationFitStatus): boolean {
  return status === 'ok' || status === 'fixedValue' || status === 'handled';
}

function judgeNeeds(
  inbound: Ns5IntegrationItem,
  entities: readonly Ns5OntologyAnyEntity[],
  offer: OfferView,
  fixedByField: Readonly<Record<string, string>> | undefined,
): IntegrationFitNeed[] {
  const maps = inbound.maps;
  return requiredNeeds(inbound, entities).map((need): IntegrationFitNeed => {
    const row = maps ? maps.find(item => item.field === need.field) : undefined;
    const from = row ? (row.from || '').trim() : '';
    if (from && offer.paths.has(from)) return { field: need.field, from, status: 'ok' };
    const value = fixedOf(fixedByField, need.field);
    if (value !== undefined) return { field: need.field, from, status: 'fixedValue', value };
    if (!row) return { field: need.field, from: '', status: 'notMapped' };
    const how = from ? '' : (row.whenMissing?.how || '').trim();
    if (how) return { field: need.field, from, status: 'handled', value: how };
    if (from && offer.producer === 'present') return { field: need.field, from, status: 'staleSource', published: offer.entityId };
    return { field: need.field, from, status: 'noSource' };
  });
}

function pendingSignature(needs: ReadonlyArray<{ field: string; status: IntegrationFitStatus }>): string {
  return needs
    .filter(need => !isIntegrationFitMet(need.status))
    .map(need => `${need.field}:${need.status}`)
    .sort(byText)
    .join('|');
}

function stateOf(
  key: string,
  needs: readonly IntegrationFitNeed[],
  previous: ReadonlyMap<string, IntegrationFitPrevious>,
): IntegrationFitState {
  if (needs.every(need => isIntegrationFitMet(need.status))) return 'ok';
  const before = previous.get(key);
  if (
    before
    && (before.state === 'confirmed' || before.state === 'declined')
    && pendingSignature(before.needs) === pendingSignature(needs)
  ) return before.state;
  return 'open';
}

/** The systems a module declares in its own integration artifact. */
function declaredSystemIds(module: IntegrationFitModule): Set<string> {
  return new Set((module.integration.externalSystems || []).map(system => system.id));
}

function noSystemRows(
  input: IntegrationFitInput,
  previous: ReadonlyMap<string, IntegrationFitPrevious>,
): IntegrationFitConsumer[] {
  const own = declaredSystemIds(input.module);
  const catalog = new Set(input.catalogConnectionIds || []);
  const siblingNames = Object.keys(input.siblings).sort(byText);
  const rows = new Map<string, IntegrationFitConsumer>();
  for (const connection of input.module.integration.connections || []) {
    if (connection.direction !== 'serve') continue;
    const { connectionId, operationId } = connection;
    if (own.has(connectionId) || catalog.has(connectionId)) continue;
    const declarer = siblingNames.find(name => {
      const sibling = input.siblings[name];
      return !!sibling && declaredSystemIds(sibling).has(connectionId);
    });
    if (!declarer) continue;
    const key = `${connectionId}.${operationId}`;
    if (rows.has(key)) continue;
    const needs: IntegrationFitNeed[] = [{ field: key, from: '', status: 'noSystem' }];
    rows.set(key, {
      key,
      inboundId: key,
      from: declarer,
      event: operationId,
      producer: 'present',
      needs,
      state: stateOf(key, needs, previous),
    });
  }
  return [...rows.values()];
}

function consumerRows(
  input: IntegrationFitInput,
  previous: ReadonlyMap<string, IntegrationFitPrevious>,
): IntegrationFitConsumer[] {
  const rows: IntegrationFitConsumer[] = [];
  for (const inbound of input.module.integration.inbound || []) {
    const from = inbound.from;
    if (inbound.kind !== 'event' || !from || !Object.prototype.hasOwnProperty.call(input.siblings, from)) continue;
    const event = eventOf(inbound);
    const sibling = input.siblings[from];
    const offer = offerOf(sibling, event);
    const needs = judgeNeeds(
      inbound, input.module.entities, offer,
      fixedByField(input.fixedValues, input.moduleName, `${from}.${event}`),
    );
    const key = `${from}.${event}`;
    rows.push({ key, inboundId: inbound.id, from, event, producer: offer.producer, needs, state: stateOf(key, needs, previous) });
  }
  return rows;
}

function producerRows(input: IntegrationFitInput): IntegrationFitProducerRow[] {
  const siblingNames = Object.keys(input.siblings).sort(byText);
  const rows: IntegrationFitProducerRow[] = [];
  for (const outbound of input.module.integration.outbound || []) {
    if (outbound.kind !== 'event') continue;
    const event = eventOf(outbound);
    const offer = offerOf(input.module, event);
    const consumers: IntegrationFitProducerRow['consumers'] = [];
    for (const name of siblingNames) {
      const sibling = input.siblings[name];
      if (!sibling) continue;
      const inbounds = (sibling.integration.inbound || [])
        .filter(item => item.kind === 'event' && item.from === input.moduleName && eventOf(item) === event)
        .sort((a, b) => byText(a.id, b.id));
      for (const inbound of inbounds) {
        const needs = judgeNeeds(
          inbound, sibling.entities, offer,
          fixedByField(input.fixedValues, name, `${input.moduleName}.${event}`),
        );
        consumers.push({
          moduleName: name,
          inboundId: inbound.id,
          unmet: needs.filter(need => !isIntegrationFitMet(need.status)).map(need => need.field),
        });
      }
    }
    rows.push({ outboundId: outbound.id, consumers });
  }
  return rows.sort((a, b) => byText(a.outboundId, b.outboundId));
}

function pluginRows(
  declared: readonly Ns5IntegrationPlugin[] | undefined,
  implemented: (pluginId: string) => boolean,
  previous: readonly IntegrationFitPlugin[] | undefined,
): IntegrationFitPlugin[] {
  const before = new Map((previous || []).map(row => [row.pluginId, row] as const));
  return (declared || [])
    .filter(plugin => plugin.pluginId)
    .map((plugin): IntegrationFitPlugin => {
      const status: IntegrationFitPluginStatus = implemented(plugin.pluginId) ? 'ok' : 'unavailable';
      const prior = before.get(plugin.pluginId);
      const state: IntegrationFitState = status === 'ok'
        ? 'ok'
        : prior?.state === 'declined' && prior.status === 'unavailable'
          ? 'declined'
          : 'open';
      return { pluginId: plugin.pluginId, usedBy: [...plugin.usedBy], status, state };
    })
    .sort((a, b) => byText(a.pluginId, b.pluginId));
}

/**
 * The integration fit of `input.moduleName`. Deterministic: no clock, rows by `key` / `outboundId`, needs by `field`.
 * `previous` keeps a `confirmed` or `declined` state by `key` while the set of pending needs is the same.
 */
export function checkIntegrationFit(input: IntegrationFitInput): IntegrationFitReport {
  const previous = new Map((input.previous || []).map(row => [row.key, row] as const));
  const asConsumer = [...consumerRows(input, previous), ...noSystemRows(input, previous)]
    .sort((a, b) => byText(a.key, b.key));
  const plugins = pluginRows(
    input.module.integration.plugins,
    input.isPluginImplemented ?? isNs5PluginImplemented,
    input.previousPlugins,
  );
  return {
    schemaVersion: INTEGRATION_FIT_SCHEMA_VERSION,
    moduleName: input.moduleName,
    asConsumer,
    asProducer: producerRows(input),
    ...(plugins.length ? { plugins } : {}),
  };
}
