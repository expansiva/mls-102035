/// <mls fileReference="_102035_/l2/solution/integrationMapsGuide.ts" enhancement="_blank"/>

/**
 * What `integration70` shows the model, and what its gate checks, about the `maps` of an arrival from a sibling
 * (l4_p4_284 F1). PURE ON PURPOSE, like `integrationFit.ts`: data in, data out, no I/O, no `node:*`, no `mls.*`.
 *
 * Prompt, gate and the fit read ONE rule: the required fields come from `requiredNeedsOfEntities` and the published
 * record from `publishedRecordOf`, both in `integrationFit.ts`. The prompt is built before the model has written the
 * arrival, so the entities it creates are not known yet: they are the entities declared `writer: inbound` plus the ones
 * that an arrival of the previous draft already creates.
 */

import { ns5ArrivalEffects } from '/_102035_/l2/solution/arrivalEffects.js';
import {
  fillableFieldsOfEntities,
  integrationEventOf,
  optionalFieldsOfEntities,
  publishedRecordOf,
  requiredNeedsOfEntities,
  type IntegrationFitModule,
  type IntegrationFitNeedSpec,
} from '/_102035_/l2/solution/integrationFit.js';
import { resolvableFieldPaths } from '/_102035_/l2/solution/ontologyPaths.js';
import type { Ns5IntegrationItem, Ns5OntologyAnyEntity } from '/_102035_/l2/solution/types.js';

const OPTIONAL_LINE = 'Optional fields of the same entities (write a row only when the arrival brings the value and a person needs it to recognize the record or to act on it; never write whenMissing for these):';

/** One line in the human prompt. A longer description is cut so the list stays scannable. */
const NEED_TEXT_MAX = 160;

export interface IntegrationMapsGuide {
  /** Required fields of the entities an arrival creates, by `field`. */
  needs: IntegrationFitNeedSpec[];
  /** Fields of the same entities a person fills or reads and nothing requires: not calculated, not system-filled. */
  optional: IntegrationFitNeedSpec[];
  /** The record each sibling event publishes (`outbound.on`) and every path of it, by module and event. */
  records: Array<{ moduleName: string; event: string; entityId: string; paths: string[] }>;
}

function byText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * The lists of the prompt, or null when there is nothing to show: no sibling of interest, or no field to fill.
 * `interest` are siblings the module is expected to receive from; `siblings` has the L4 of each one read (null: none yet).
 */
export function integrationMapsGuide(input: {
  entities: readonly Ns5OntologyAnyEntity[];
  /** Ids of the entities declared `writer: inbound`. */
  inboundWriters: readonly string[];
  /** `inbound` of the previous draft: an arrival from a sibling that creates an entity adds it to the list. */
  draftInbound?: readonly Ns5IntegrationItem[];
  interest: readonly string[];
  siblings: Readonly<Record<string, IntegrationFitModule | null>>;
}): IntegrationMapsGuide | null {
  const names = [...new Set(input.interest)]
    .filter(name => Object.prototype.hasOwnProperty.call(input.siblings, name))
    .sort(byText);
  if (!names.length) return null;
  const created = [...input.inboundWriters];
  for (const item of input.draftInbound || []) {
    if (item.kind !== 'event' || !item.from || !names.includes(item.from)) continue;
    for (const entry of ns5ArrivalEffects(item, 'inbound')) if (entry.effects.includes('create')) created.push(entry.entityId);
  }
  const needs = requiredNeedsOfEntities(created, input.entities);
  const optional = optionalFieldsOfEntities(created, input.entities);
  if (!needs.length && !optional.length) return null;
  const records: IntegrationMapsGuide['records'] = [];
  for (const moduleName of names) {
    const module = input.siblings[moduleName];
    if (!module) continue;
    const events = [...new Set((module.integration.outbound || [])
      .filter(item => item.kind === 'event' && !!item.on)
      .map(integrationEventOf))].sort(byText);
    for (const event of events) {
      const record = publishedRecordOf(module, event);
      if (record) records.push({ moduleName, event, entityId: record.entityId, paths: record.paths });
    }
  }
  return { needs, optional, records };
}

/** The section of the human prompt. */
export function formatIntegrationMapsGuide(guide: IntegrationMapsGuide): string {
  const clip = (text: string): string => {
    const line = text.replace(/\s+/g, ' ').trim();
    return line.length <= NEED_TEXT_MAX ? line : line.slice(0, NEED_TEXT_MAX);
  };
  const fieldLine = (item: IntegrationFitNeedSpec): string => (item.description ? `- ${item.field} · ${clip(item.description)}` : `- ${item.field}`);
  return [
    '## Maps of sibling arrivals (each inbound event from a sibling carries `maps`: one { field, from } row for each required field below that its entities fill)',
    'Required fields of the entities an arrival creates (`field`, exactly as listed):',
    ...(guide.needs.length ? guide.needs.map(fieldLine) : ['(none)']),
    ...(guide.optional.length ? [OPTIONAL_LINE, ...guide.optional.map(fieldLine)] : []),
    'Records the siblings publish (`from` is a path of the record of that event, exactly as listed):',
    ...(guide.records.length
      ? guide.records.flatMap(record => [`- ${record.moduleName}.${record.event} · record ${record.entityId}`, `  paths: ${record.paths.join(', ')}`])
      : ['(none)']),
    '`from` is empty when the producer has no such data; never invent.',
  ].join('\n');
}

/**
 * What the gate of `integration70` needs to check `maps`: the paths of each entity of this module, the fields an arrival
 * has to fill, and the paths of the record each sibling publishes under each event. A producer that publishes nothing under an event has no entry.
 */
export interface IntegrationMapsGateContext {
  /** `<Entity>.<path>` of every node of each entity, without the root. */
  entityPaths: Readonly<Record<string, readonly string[]>>;
  /** Producer module, then event: `<Entity>.<path>` of the record it publishes. */
  offers: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
  /**
   * Per entity of this module: the `<Entity>.<path>` an arrival may fill (`fillableFieldsOfEntities`), required or not.
   * A `maps` row names a field of an entity the arrival creates or updates, so its `field` is checked against the union
   * of these lists. Which of them are required is the business of the fit.
   */
  fillable: Readonly<Record<string, readonly string[]>>;
  /** Per entity of this module: the fillable ones nothing requires. A row of one with `from` "" says nothing. */
  optional: Readonly<Record<string, readonly string[]>>;
}

export function integrationMapsGateContext(
  entities: readonly Ns5OntologyAnyEntity[],
  siblings: Readonly<Record<string, IntegrationFitModule | null>>,
): IntegrationMapsGateContext {
  const entityPaths: Record<string, string[]> = {};
  const fillable: Record<string, string[]> = {};
  const optional: Record<string, string[]> = {};
  for (const entity of entities) {
    entityPaths[entity.entityId] = resolvableFieldPaths(entity).filter(ref => ref !== entity.entityId);
    fillable[entity.entityId] = fillableFieldsOfEntities([entity.entityId], entities).map(item => item.field);
    optional[entity.entityId] = optionalFieldsOfEntities([entity.entityId], entities).map(item => item.field);
  }
  const offers: Record<string, Record<string, string[]>> = {};
  for (const [moduleName, module] of Object.entries(siblings)) {
    if (!module) continue;
    const byEvent: Record<string, string[]> = {};
    for (const item of module.integration.outbound || []) {
      if (item.kind !== 'event' || !item.on) continue;
      const event = integrationEventOf(item);
      const record = publishedRecordOf(module, event);
      if (record) byEvent[event] = record.paths;
    }
    offers[moduleName] = byEvent;
  }
  return { entityPaths, offers, fillable, optional };
}
