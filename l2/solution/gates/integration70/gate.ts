/// <mls fileReference="_102035_/l2/solution/gates/integration70/gate.ts" enhancement="_blank"/>

import { ns5ArrivalEffects, ns5ArrivalWriteEffects } from '/_102035_/l2/solution/arrivalEffects.js';
import type { IntegrationMapsGateContext } from '/_102035_/l2/solution/integrationMapsGuide.js';
import type { Ns5SiblingModule } from '/_102035_/l2/solution/ns5Siblings.js';
import { ns5ConnectionCatalogs, ns5ConnectionOperation } from '/_102035_/l2/solution/helpers/connectionCatalog.js';
import type {
  Ns5IntegrationConnection,
  Ns5IntegrationExternalSystem,
  Ns5IntegrationItem,
  Ns5IntegrationPlugin,
  Ns5IntegrationWhenMissing,
} from '/_102035_/l2/solution/types.js';
import {
  collectNs5IntegrationSignals,
  inboundEventId,
  isNs5ConnectionId,
  isNs5PluginId,
  parseNs5OutboundOn,
  parseNs5UsedBy,
  type Ns5IntegrationActorView,
  type Ns5IntegrationEntityView,
  type Ns5IntegrationJourneyView,
  type Ns5IntegrationProcessView,
} from '/_102035_/l2/solution/gates/integration70/contracts.js';

const MEMBER_ID = /^[a-z][A-Za-z0-9]*$/;
const ENTITY_ID = /^[A-Z][A-Za-z0-9]*$/;
const ITEM_KINDS = new Set(['moduleEndpoint', 'event', 'external']);
const EFFECTS = new Set(['create', 'update', 'transition']);
const INBOUND_ARRIVAL_EFFECTS = ['create', 'update', 'transition'] as const;
const SERVE_ARRIVAL_EFFECTS = ['list', 'read', 'create', 'update', 'remove'] as const;
/** The values of `NS5_WHEN_MISSING_SOURCES`, kept here because the screen loads this gate without the level-1 values. */
const WHEN_MISSING_SOURCES: readonly Ns5IntegrationWhenMissing['source'][] = ['fixed', 'computed', 'person', 'none'];

export interface Ns5IntegrationGateIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  path?: string;
}

export interface Ns5IntegrationGateResult {
  ok: boolean;
  issues: Ns5IntegrationGateIssue[];
}

export interface Ns5IntegrationGateContext {
  moduleName?: string;
  actors: readonly Ns5IntegrationActorView[];
  entities: readonly Ns5IntegrationEntityView[];
  registryModuleNames: readonly string[];
  siblings?: readonly Ns5SiblingModule[];
  sourcePrompt: string;
  journeySteps?: readonly Ns5IntegrationJourneyView[];
  processTasks?: readonly Ns5IntegrationProcessView[];
  platformEventIds?: readonly string[];
  /**
   * `externalSystems` the sibling modules declare in their own L4 (read by the caller, never from a written list).
   * `null`: those files were not read, so checks that need them do not run. Absent or `[]`: they were read and none exist.
   */
  siblingSystems?: readonly Ns5IntegrationExternalSystem[] | null;
  /**
   * Paths of the entities of this module and of the records the siblings publish, for the existence checks of `maps`
   * (`NS5_INTEGRATION_MAPS_FIELD`, `NS5_INTEGRATION_MAPS_FROM`). Absent: only the form of `maps` is checked, as callers
   * that never read the siblings' L4 get no verdict on a path.
   */
  maps?: IntegrationMapsGateContext;
  /**
   * Present: a `maps` row with `from` "" needs `whenMissing`, and a filled one refuses it, except on the rows listed in
   * `existing` (the `inbound` the module had before this change), which only warn. Absent: the caller reads a module that
   * already exists (screen, validation), and every such row only warns.
   */
  whenMissing?: { existing: readonly Ns5IntegrationItem[] };
}

export function validateNs5Integration(
  inbound: Ns5IntegrationItem[],
  outbound: Ns5IntegrationItem[],
  plugins: Ns5IntegrationPlugin[],
  context: Ns5IntegrationGateContext,
  connections: Ns5IntegrationConnection[],
  externalSystems: Ns5IntegrationExternalSystem[],
): Ns5IntegrationGateResult {
  const issues: Ns5IntegrationGateIssue[] = [];
  const entityById = new Map(context.entities.map(entity => [entity.entityId, entity]));
  const entityIds = new Set(context.entities.map(entity => entity.entityId).filter(Boolean));
  const registry = new Set(context.registryModuleNames.filter(Boolean));
  const itemIds = new Set<string>();
  const pluginIds = new Set<string>();
  const connectionPairs = new Set<string>();
  const siblings = context.siblings || [];
  const siblingsLoaded = context.siblingSystems !== null;
  const siblingSystems = context.siblingSystems ?? [];
  const signals = collectNs5IntegrationSignals(context.actors, context.sourcePrompt, siblings, {
    entities: context.entities,
    siblingSystems,
  });
  const systems = [...externalSystems, ...siblingSystems];

  // A connection term only lets the step run (the prompt may say "cm" for centimeters): it never forces an item.
  if (!inbound.length && !outbound.length && !plugins.length && !connections.length && !externalSystems.length && signals.some(signal => signal.kind !== 'connectionTerm')) {
    error(
      issues,
      'NS5_INTEGRATION_SIGNAL_WITHOUT_ITEM',
      'A system actor, plugin-catalog term, connection-catalog term, sibling module or ontology entity that names a system this module declares is present so inbound, outbound, plugins, connections and externalSystems cannot all be empty.',
    );
  }

  inbound.forEach((item, index) => {
    validateInbound(item, `inbound[${index}]`, { entityIds, entityById, registry, itemIds, issues, platformEventIds: context.platformEventIds || [], maps: context.maps, whenMissing: context.whenMissing });
  });
  outbound.forEach((item, index) => {
    validateOutbound(item, `outbound[${index}]`, { entityIds, entityById, registry, itemIds, issues, maps: context.maps });
  });
  plugins.forEach((plugin, index) => {
    validatePlugin(plugin, `plugins[${index}]`, {
      pluginIds,
      issues,
      journeySteps: context.journeySteps || [],
      processTasks: context.processTasks || [],
    });
  });
  validateExternalSystems(externalSystems, siblingSystems, siblingsLoaded, issues);
  connections.forEach((connection, index) => {
    validateConnection(connection, `connections[${index}]`, {
      systems,
      siblingsLoaded,
      connectionPairs,
      entityIds,
      issues,
      journeySteps: context.journeySteps || [],
      processTasks: context.processTasks || [],
    });
  });

  const catalogIds = new Set(ns5ConnectionCatalogs().map(catalog => catalog.connectionId));
  const siblingIds = new Set(siblingSystems.map(system => system.id));
  const declaredIds = new Set(externalSystems.map(system => system.id));
  for (const entity of context.entities) {
    const id = entity.externalConnectionId;
    if (!id) continue;
    if (catalogIds.has(id) || siblingIds.has(id) || declaredIds.has(id)) continue;
    if (!siblingsLoaded) continue;
    error(
      issues,
      'NS5_INTEGRATION_ENTITY_SYSTEM_MISSING',
      `${entity.entityId} cites '${id}', which is not a connection of the platform catalog, not a system a sibling module declares, and not declared here. Declare a system with this id in externalSystems, or use a system that exists.`,
      'externalSystems',
    );
  }

  // An arrival reports a change that already happened outside. It does not rewrite that record.
  // A list or a read of that entity is not a rewrite.
  inbound.forEach((item, index) => {
    const path = Array.isArray(item.entityEffects) ? `inbound[${index}].entityEffects` : `inbound[${index}].writes`;
    refuseArrivalWrite(ns5ArrivalEffects(item, 'inbound'), entityById, issues, path);
  });
  connections.forEach((connection, index) => {
    if (connection.direction !== 'serve') return;
    const path = Array.isArray(connection.entityEffects)
      ? `connections[${index}].entityEffects`
      : `connections[${index}].entityRefs`;
    refuseArrivalWrite(ns5ArrivalEffects(connection, 'serve'), entityById, issues, path);
  });

  for (const entity of context.entities) {
    if (entity.writer !== 'inbound' || !entity.entityId) continue;
    const coveredByInbound = inbound.some(item => ns5ArrivalEffects(item, 'inbound').some(entry => (
      entry.entityId === entity.entityId
      && entry.effects.some(effect => effect === 'create' || effect === 'update' || effect === 'transition')
    )));
    const coveredByServe = connections.some(connection => (
      connection.direction === 'serve'
      && ns5ArrivalEffects(connection, 'serve').some(entry => (
        entry.entityId === entity.entityId
        && (entry.effects.includes('create') || entry.effects.includes('update'))
      ))
    ));
    if (coveredByInbound || coveredByServe) continue;
    error(
      issues,
      'NS5_INTEGRATION_INBOUND_WRITER',
      `Entity ${entity.entityId} declares writer inbound but no inbound.writes names it.`,
      `ontology.${entity.entityId}.writer`,
    );
  }

  return { ok: !issues.some(issue => issue.severity === 'error'), issues };
}

export function formatNs5IntegrationGate(issues: Ns5IntegrationGateIssue[]): string {
  return issues
    .filter(issue => issue.severity === 'error')
    .map(issue => {
      const where = issue.path ? ` ${issue.path}` : '';
      return `${issue.code}${where}: ${issue.message}`;
    })
    .join('\n');
}

function validateInbound(
  item: Ns5IntegrationItem,
  path: string,
  ctx: {
    entityIds: Set<string>;
    entityById: Map<string, Ns5IntegrationEntityView>;
    registry: Set<string>;
    itemIds: Set<string>;
    issues: Ns5IntegrationGateIssue[];
    platformEventIds: readonly string[];
    maps?: IntegrationMapsGateContext;
    whenMissing?: Ns5IntegrationGateContext['whenMissing'];
  },
): void {
  validateCommon(item, path, ctx);
  if (item.maps !== undefined) validateMaps(item, path, ctx);
  if (!item.from) {
    error(ctx.issues, 'NS5_INTEGRATION_FROM', 'Inbound items name from.', `${path}.from`);
  } else {
    checkPeer(item, path, 'from', ctx);
  }
  if (item.to) checkPeer(item, path, 'to', ctx);
  if (item.kind === 'external' && item.from && isNs5ConnectionId(item.from)) {
    error(
      ctx.issues,
      'NS5_INTEGRATION_INBOUND_NO_SERVE',
      `${item.id} is an inbound from the connection ${item.from}, which publishes no such event. An arrival from a connection is a serve row of connections (an operation of its catalog).`,
      `${path}.from`,
    );
  }
  if (Array.isArray(item.entityEffects)) {
    validateArrivalEntries(item.entityEffects, path, INBOUND_ARRIVAL_EFFECTS, ctx.entityIds, ctx.issues);
    const transitioning = item.entityEffects.filter(entry => entry.effects.includes('transition'));
    if (transitioning.length === 1) {
      const entityId = transitioning[0].entityId;
      if (!item.transitionRef) {
        error(ctx.issues, 'NS5_INTEGRATION_TRANSITION_REF', 'Inbound effect transition names transitionRef.', `${path}.transitionRef`);
      } else {
        const entity = ctx.entityById.get(entityId);
        if (entity?.transitions && !entity.transitions.some(row => row.transitionId === item.transitionRef)) {
          error(
            ctx.issues,
            'NS5_INTEGRATION_TRANSITION_UNKNOWN',
            `Unknown transition ${entityId}.${item.transitionRef}.`,
            `${path}.transitionRef`,
          );
        }
      }
    }
  } else {
    const hasWrites = (item.writes || []).length > 0;
    if (item.effect) {
      if (!EFFECTS.has(item.effect)) {
        error(ctx.issues, 'NS5_INTEGRATION_EFFECT', "Inbound effect must be 'create', 'update' or 'transition'.", `${path}.effect`);
      }
    } else if (hasWrites) {
      error(ctx.issues, 'NS5_INTEGRATION_EFFECT', "Inbound effect must be 'create', 'update' or 'transition'.", `${path}.effect`);
    }
    if (item.effect === 'transition' && !item.transitionRef) {
      error(ctx.issues, 'NS5_INTEGRATION_TRANSITION_REF', 'Inbound effect transition names transitionRef.', `${path}.transitionRef`);
    }
    if (item.effect === 'transition' && item.transitionRef && item.writes?.[0]) {
      const entity = ctx.entityById.get(item.writes[0]);
      if (entity?.transitions && !entity.transitions.some(row => row.transitionId === item.transitionRef)) {
        error(
          ctx.issues,
          'NS5_INTEGRATION_TRANSITION_UNKNOWN',
          `Unknown transition ${item.writes[0]}.${item.transitionRef}.`,
          `${path}.transitionRef`,
        );
      }
    }
    validateEntityRefs(item.writes || [], `${path}.writes`, ctx.entityIds, ctx.issues);
  }
  if (item.from === 'organization') {
    const eventId = inboundEventId(item);
    if (eventId && ctx.platformEventIds.length && !ctx.platformEventIds.includes(eventId)) {
      error(
        ctx.issues,
        'NS5_INTEGRATION_PLATFORM_EVENT',
        `event ${eventId} is not in the platform catalog.`,
        `${path}.event`,
      );
    }
  }
}

const MAPS_FIELD = /^([A-Z][A-Za-z0-9]*)\.[A-Za-z][A-Za-z0-9.]*$/;

/**
 * The shape of `maps` (l4_p4_284): a list of `{ field, from, whenMissing? }` on an event arrival, `field` a path of an
 * entity of this module that the arrival may fill (required or optional, of an entity it creates or updates), `from` empty
 * or a path of the record the producer publishes, `whenMissing` there when `from` is empty. Whether `maps` is complete is
 * the fit's business and is never an error here; a missing or empty `maps` is not looked at at all.
 * Without `ctx.maps` a path gets no verdict (nor whether the arrival may fill `field`), and a
 * producer that publishes nothing under the event gives no verdict on `from` (the fit reports it).
 */
function validateMaps(
  item: Ns5IntegrationItem,
  path: string,
  ctx: {
    entityIds: Set<string>;
    issues: Ns5IntegrationGateIssue[];
    maps?: IntegrationMapsGateContext;
    whenMissing?: Ns5IntegrationGateContext['whenMissing'];
  },
): void {
  const where = `${path}.maps`;
  const { issues } = ctx;
  if (!Array.isArray(item.maps)) {
    error(issues, 'NS5_INTEGRATION_MAPS_SHAPE', 'maps is a list of { field, from } rows.', where);
    return;
  }
  if (item.kind !== 'event' || !item.from || item.from === 'organization') {
    error(issues, 'NS5_INTEGRATION_MAPS_SHAPE', 'maps belongs to an inbound event from a sibling module, and to nothing else.', where);
    return;
  }
  const offer = ctx.maps?.offers[item.from]?.[inboundEventId(item)];
  // With the context, a `field` has to be one the arrival fills: a field of an entity it creates or updates.
  const arrivalFields = ctx.maps
    ? new Set(
        ns5ArrivalEffects(item, 'inbound')
          .filter(entry => entry.effects.includes('create') || entry.effects.includes('update'))
          .flatMap(entry => ctx.maps?.fillable[entry.entityId] || []),
      )
    : null;
  const usable = arrivalFields ? ` Fields this arrival fills: ${[...arrivalFields].join(', ') || '(none)'}.` : '';
  const seen = new Set<string>();
  item.maps.forEach((row: unknown, index: number) => {
    const at = `${where}[${index}]`;
    const value = row && typeof row === 'object' && !Array.isArray(row) ? row as { field?: unknown; from?: unknown; whenMissing?: unknown } : null;
    if (!value || typeof value.field !== 'string' || typeof value.from !== 'string') {
      error(issues, 'NS5_INTEGRATION_MAPS_SHAPE', 'A maps row is { field, from }, both text; from is "" when the producer has no such data.', at);
      return;
    }
    const entity = MAPS_FIELD.exec(value.field)?.[1];
    if (!entity || !ctx.entityIds.has(entity)) {
      error(issues, 'NS5_INTEGRATION_MAPS_FIELD', `maps field ${value.field || '(empty)'} is not <Entity>.<path> of an entity of this module.`, `${at}.field`);
    } else if (ctx.maps && !(ctx.maps.entityPaths[entity] || []).includes(value.field)) {
      error(issues, 'NS5_INTEGRATION_MAPS_FIELD', `maps field ${value.field} is not a path of ${entity}.${usable}`, `${at}.field`);
    } else if (seen.has(value.field)) {
      error(issues, 'NS5_INTEGRATION_MAPS_FIELD', `maps field ${value.field} is listed twice.`, `${at}.field`);
    } else if (arrivalFields && !arrivalFields.has(value.field)) {
      error(
        issues,
        'NS5_INTEGRATION_MAPS_FIELD',
        `maps field ${value.field} is not a field of this arrival: id, version, derived, filledBy (platform or module) and role fields are filled by the platform. Use a field of an entity the arrival creates or updates.${usable}`,
        `${at}.field`,
      );
    }
    seen.add(value.field);
    if (value.from && offer && !offer.includes(value.from)) {
      error(
        issues,
        'NS5_INTEGRATION_MAPS_FROM',
        `maps from ${value.from} is not a path of the record that ${item.from} publishes in ${inboundEventId(item)}. Use a listed path, or "" when the producer has no such data.`,
        `${at}.from`,
      );
    }
    validateWhenMissing(item.id, { field: value.field, from: value.from, whenMissing: value.whenMissing }, `${at}.whenMissing`, ctx);
  });
}

/** `whenMissing` goes with an empty `from`, and only with it. A row the module already had is a warning. */
function validateWhenMissing(
  inboundId: string,
  row: { field: string; from: string; whenMissing?: unknown },
  path: string,
  ctx: { issues: Ns5IntegrationGateIssue[]; maps?: IntegrationMapsGateContext; whenMissing?: Ns5IntegrationGateContext['whenMissing'] },
): void {
  const given = row.whenMissing;
  // An optional field with an empty `from` says nothing: the code removes the row, and there is nothing to ask.
  const entityId = row.field.slice(0, row.field.indexOf('.'));
  if (!row.from && ctx.maps?.optional[entityId]?.includes(row.field)) return;
  const value = given && typeof given === 'object' ? given as { source?: unknown; how?: unknown } : null;
  const wellFormed = !!value
    && (WHEN_MISSING_SOURCES as readonly unknown[]).includes(value.source)
    && typeof value.how === 'string' && !!value.how.trim();
  let message = '';
  if (given !== undefined && !wellFormed) {
    message = `whenMissing of ${row.field} is { source, how }: source is ${WHEN_MISSING_SOURCES.join(', ')}; how is one sentence.`;
  } else if (!row.from && given === undefined) {
    message = `maps field ${row.field} has an empty from and no whenMissing: say what this module does without it, { source, how }, source being ${WHEN_MISSING_SOURCES.join(', ')}.`;
  } else if (row.from && given !== undefined) {
    message = `maps field ${row.field} has a from: leave whenMissing out.`;
  }
  if (!message) return;
  const existed = ctx.whenMissing?.existing.some(item => item.id === inboundId && (item.maps || []).some(before => (
    before.field === row.field
    && before.from === row.from
    && before.whenMissing?.source === value?.source
    && before.whenMissing?.how === value?.how
  )));
  const report = ctx.whenMissing && !existed ? error : warning;
  report(ctx.issues, 'NS5_INTEGRATION_MAPS_WHEN_MISSING', message, path);
}

function validateOutbound(
  item: Ns5IntegrationItem,
  path: string,
  ctx: {
    entityIds: Set<string>;
    entityById: Map<string, Ns5IntegrationEntityView>;
    registry: Set<string>;
    itemIds: Set<string>;
    issues: Ns5IntegrationGateIssue[];
    maps?: IntegrationMapsGateContext;
  },
): void {
  validateCommon(item, path, ctx);
  if (item.carries !== undefined) validateCarries(item, path, ctx);
  if (item.writes !== undefined) {
    error(
      ctx.issues,
      'NS5_INTEGRATION_OUTBOUND_WRITES',
      'An outbound row records nothing: writes belongs to an inbound row. What the event publishes is the entity of on, named in entityRefs; new data to publish is a field of that entity, in the ontology. Remove writes from this row and put no other key in its place. Only when the row is in fact an arrival does it go to inbound, with entityEffects.',
      `${path}.writes`,
    );
  }
  if (!item.to) {
    error(ctx.issues, 'NS5_INTEGRATION_TO', 'Outbound items name to.', `${path}.to`);
  } else {
    checkPeer(item, path, 'to', ctx);
  }
  if (item.from) checkPeer(item, path, 'from', ctx);
  if (!item.event) {
    error(ctx.issues, 'NS5_INTEGRATION_EVENT', 'Outbound items name event.', `${path}.event`);
  }
  const parsed = parseNs5OutboundOn(item.on || '');
  if (!parsed) {
    error(ctx.issues, 'NS5_INTEGRATION_ON', 'outbound.on must be Entity.transitionId or Entity.create.', `${path}.on`);
  } else if (!ctx.entityIds.has(parsed.entityId)) {
    error(ctx.issues, 'NS5_INTEGRATION_ENTITY_UNKNOWN', `Unknown entity ${parsed.entityId}.`, `${path}.on`);
  } else if (parsed.transitionId !== 'create') {
    const entity = ctx.entityById.get(parsed.entityId);
    const ids = new Set((entity?.transitions || []).map(row => row.transitionId));
    if (entity?.transitions && !ids.has(parsed.transitionId)) {
      error(
        ctx.issues,
        'NS5_INTEGRATION_ON',
        `Unknown transition ${parsed.entityId}.${parsed.transitionId}.`,
        `${path}.on`,
      );
    }
  }
  validateEntityRefs(item.entityRefs, path, ctx.entityIds, ctx.issues);
}

/**
 * `carries` of an outbound event (l4_p4_415): a list, never empty, of `<Entity>.<path>` of the record of `on`.
 * Without `ctx.maps` only the entity of each path is checked.
 */
function validateCarries(
  item: Ns5IntegrationItem,
  path: string,
  ctx: { issues: Ns5IntegrationGateIssue[]; maps?: IntegrationMapsGateContext },
): void {
  const where = `${path}.carries`;
  const carries: unknown = item.carries;
  if (!Array.isArray(carries) || !carries.length) {
    error(ctx.issues, 'NS5_INTEGRATION_CARRIES', 'carries lists at least one <Entity>.<path> of the record of on; leave it out for none.', where);
    return;
  }
  const entityId = parseNs5OutboundOn(item.on || '')?.entityId;
  // A row whose `on` is not readable is refused for that, and its paths have no record to be checked against.
  if (!entityId) return;
  const held = ctx.maps?.entityPaths[entityId];
  carries.forEach((value: unknown, index: number) => {
    const ok = typeof value === 'string' && value.startsWith(`${entityId}.`) && (!held || held.includes(value));
    if (ok) return;
    const paths = held ? ` Paths of ${entityId}: ${held.join(', ')}.` : '';
    error(ctx.issues, 'NS5_INTEGRATION_CARRIES', `carries ${String(value)} is not a path of ${entityId}, the record of on.${paths} Correct each path; do not take out a value the event should bring.`, `${where}[${index}]`);
  });
}

function validateCommon(
  item: Ns5IntegrationItem,
  path: string,
  ctx: { itemIds: Set<string>; issues: Ns5IntegrationGateIssue[] },
): void {
  const { issues } = ctx;
  if (!MEMBER_ID.test(item.id)) {
    error(issues, 'NS5_INTEGRATION_ID', 'id must be lowerCamel.', `${path}.id`);
  }
  if (item.id && ctx.itemIds.has(item.id)) {
    error(issues, 'NS5_INTEGRATION_ID_DUPLICATE', `Duplicate integration id ${item.id}.`, `${path}.id`);
  }
  if (item.id) ctx.itemIds.add(item.id);
  if (!ITEM_KINDS.has(item.kind)) {
    error(issues, 'NS5_INTEGRATION_KIND', 'kind must be moduleEndpoint, event or external.', `${path}.kind`);
  }
  if (!item.description.trim()) {
    error(issues, 'NS5_INTEGRATION_DESCRIPTION', 'Description is required.', `${path}.description`);
  }
}

function checkPeer(
  item: Ns5IntegrationItem,
  path: string,
  field: 'from' | 'to',
  ctx: { registry: Set<string>; issues: Ns5IntegrationGateIssue[] },
): void {
  const value = item[field];
  if (!value) return;
  if (!MEMBER_ID.test(value)) {
    error(ctx.issues, 'NS5_INTEGRATION_PEER_ID', `${field} must be lowerCamel.`, `${path}.${field}`);
    return;
  }
  if (item.kind === 'external') return;
  if (value === 'organization' || value === 'any') return;
  if (ctx.registry.has(value)) return;
  warning(
    ctx.issues,
    'NS5_INTEGRATION_UNKNOWN_MODULE',
    `${field} ${value} is not a module in the solution registry (unknownModule).`,
    `${path}.${field}`,
  );
}

function validatePlugin(
  plugin: Ns5IntegrationPlugin,
  path: string,
  ctx: {
    pluginIds: Set<string>;
    issues: Ns5IntegrationGateIssue[];
    journeySteps: readonly Ns5IntegrationJourneyView[];
    processTasks: readonly Ns5IntegrationProcessView[];
  },
): void {
  const { issues } = ctx;
  if (!MEMBER_ID.test(plugin.pluginId)) {
    error(issues, 'NS5_INTEGRATION_PLUGIN_ID', 'pluginId must be lowerCamel.', `${path}.pluginId`);
  }
  if (plugin.pluginId && ctx.pluginIds.has(plugin.pluginId)) {
    error(issues, 'NS5_INTEGRATION_PLUGIN_DUPLICATE', `Duplicate pluginId ${plugin.pluginId}.`, `${path}.pluginId`);
  }
  if (plugin.pluginId) ctx.pluginIds.add(plugin.pluginId);
  if (plugin.pluginId && !isNs5PluginId(plugin.pluginId)) {
    error(
      issues,
      'NS5_INTEGRATION_PLUGIN_UNKNOWN',
      `pluginId ${plugin.pluginId} is not in the plugin catalog.`,
      `${path}.pluginId`,
    );
  }
  if (!plugin.description.trim()) {
    error(issues, 'NS5_INTEGRATION_DESCRIPTION', 'Plugin description is required.', `${path}.description`);
  }
  if (!plugin.usedBy.length) {
    error(issues, 'NS5_INTEGRATION_USED_BY', 'plugins.usedBy names a journey.step or process.task.', `${path}.usedBy`);
  }
  plugin.usedBy.forEach((ref, position) => {
    const parsed = parseNs5UsedBy(ref);
    const refPath = `${path}.usedBy[${position}]`;
    if (!parsed) {
      error(issues, 'NS5_INTEGRATION_USED_BY', 'usedBy must be journeyId.stepId or processId.taskId.', refPath);
      return;
    }
    const journey = ctx.journeySteps.find(item => item.journeyId === parsed.ownerId);
    if (journey) {
      if (!journey.stepIds.includes(parsed.memberId)) {
        error(issues, 'NS5_INTEGRATION_USED_BY', `Unknown step ${ref}.`, refPath);
      }
      return;
    }
    const process = ctx.processTasks.find(item => item.processId === parsed.ownerId);
    if (process) {
      if (!process.taskIds.includes(parsed.memberId)) {
        error(issues, 'NS5_INTEGRATION_USED_BY', `Unknown task ${ref}.`, refPath);
      }
      return;
    }
    if (ctx.journeySteps.length || ctx.processTasks.length) {
      error(issues, 'NS5_INTEGRATION_USED_BY', `Unknown journey or process ${parsed.ownerId}.`, refPath);
    }
  });
}

function validateConnection(
  connection: Ns5IntegrationConnection,
  path: string,
  ctx: {
    systems: readonly Ns5IntegrationExternalSystem[];
    siblingsLoaded: boolean;
    connectionPairs: Set<string>;
    entityIds: Set<string>;
    issues: Ns5IntegrationGateIssue[];
    journeySteps: readonly Ns5IntegrationJourneyView[];
    processTasks: readonly Ns5IntegrationProcessView[];
  },
): void {
  const { issues } = ctx;
  const operation = ns5ConnectionOperation(connection.connectionId, connection.operationId, ctx.systems);
  const resolvedHere = !connection.connectionId
    || ns5ConnectionCatalogs().some(catalog => catalog.connectionId === connection.connectionId)
    || ctx.systems.some(system => system.id === connection.connectionId);
  if (!operation && (ctx.siblingsLoaded || resolvedHere)) {
    error(
      issues,
      'NS5_INTEGRATION_CONNECTION_UNKNOWN',
      `Connection ${connection.connectionId || '(missing)'}.${connection.operationId || '(missing)'} is neither in the platform catalogs nor an operation of a declared system.`,
      path,
    );
  }
  const pair = `${connection.connectionId}|${connection.operationId}`;
  if (connection.connectionId && connection.operationId && ctx.connectionPairs.has(pair)) {
    error(
      issues,
      'NS5_INTEGRATION_CONNECTION_DUPLICATE',
      `Duplicate connection ${connection.connectionId}.${connection.operationId}.`,
      path,
    );
  }
  if (connection.connectionId && connection.operationId) ctx.connectionPairs.add(pair);
  if (connection.direction === 'serve' && Array.isArray(connection.entityEffects)) {
    validateArrivalEntries(connection.entityEffects, path, SERVE_ARRIVAL_EFFECTS, ctx.entityIds, issues);
  } else {
    const entityRefs = connection.entityRefs || [];
    if ((entityRefs.length > 0) !== Boolean(connection.effect)) {
      error(
        issues,
        'NS5_INTEGRATION_CONNECTION_EFFECT',
        'entityRefs and effect are named together.',
        path,
      );
    }
    entityRefs.forEach((entityId, position) => {
      if (!ctx.entityIds.has(entityId)) {
        error(
          issues,
          'NS5_INTEGRATION_CONNECTION_ENTITY',
          `Unknown entity ${entityId}.`,
          `${path}.entityRefs[${position}]`,
        );
      }
    });
  }
  if (connection.direction !== 'call') return;
  if (!connection.usedBy.length) {
    error(issues, 'NS5_INTEGRATION_CONNECTION_USED_BY', 'call connections name usedBy as a journey.step or process.task.', `${path}.usedBy`);
  }
  connection.usedBy.forEach((ref, position) => {
    const parsed = parseNs5UsedBy(ref);
    const refPath = `${path}.usedBy[${position}]`;
    if (!parsed) {
      error(issues, 'NS5_INTEGRATION_CONNECTION_USED_BY', 'usedBy must be journeyId.stepId or processId.taskId.', refPath);
      return;
    }
    const journey = ctx.journeySteps.find(item => item.journeyId === parsed.ownerId);
    if (journey) {
      if (!journey.stepIds.includes(parsed.memberId)) {
        error(issues, 'NS5_INTEGRATION_CONNECTION_USED_BY', `Unknown step ${ref}.`, refPath);
      }
      return;
    }
    const process = ctx.processTasks.find(item => item.processId === parsed.ownerId);
    if (process) {
      if (!process.taskIds.includes(parsed.memberId)) {
        error(issues, 'NS5_INTEGRATION_CONNECTION_USED_BY', `Unknown task ${ref}.`, refPath);
      }
      return;
    }
    if (ctx.journeySteps.length || ctx.processTasks.length) {
      error(issues, 'NS5_INTEGRATION_CONNECTION_USED_BY', `Unknown journey or process ${parsed.ownerId}.`, refPath);
    }
  });
}

/** Shape of the systems this module declares. The same id may not repeat a platform catalog or a sibling's system. */
function validateExternalSystems(
  systems: readonly Ns5IntegrationExternalSystem[],
  siblingSystems: readonly Ns5IntegrationExternalSystem[],
  siblingsLoaded: boolean,
  issues: Ns5IntegrationGateIssue[],
): void {
  const platformIds = new Set(ns5ConnectionCatalogs().map(catalog => catalog.connectionId));
  const siblingIds = new Set(siblingSystems.map(system => system.id));
  const systemIds = new Set<string>();
  systems.forEach((system, index) => {
    const path = `externalSystems[${index}]`;
    if (!MEMBER_ID.test(system.id)) {
      error(issues, 'NS5_INTEGRATION_SYSTEM_ID', 'external system ids must be lowerCamel.', `${path}.id`);
    } else if (platformIds.has(system.id)) {
      error(issues, 'NS5_INTEGRATION_SYSTEM_ID', `${system.id} is a connection of the platform catalog; a module cannot declare it again.`, `${path}.id`);
    } else if (siblingsLoaded && siblingIds.has(system.id)) {
      error(issues, 'NS5_INTEGRATION_SYSTEM_ID', `${system.id} is already declared by a sibling module; use that system, do not declare it again.`, `${path}.id`);
    } else if (systemIds.has(system.id)) {
      error(issues, 'NS5_INTEGRATION_SYSTEM_ID', `Duplicate external system ${system.id}.`, `${path}.id`);
    }
    systemIds.add(system.id);
    if (!system.title) error(issues, 'NS5_INTEGRATION_SYSTEM_TEXT', 'An external system names its title.', `${path}.title`);
    if (!system.description) error(issues, 'NS5_INTEGRATION_SYSTEM_TEXT', 'An external system describes what it is and what the module uses it for.', `${path}.description`);
    const settingIds = new Set<string>();
    system.settings.forEach((setting, position) => {
      const settingPath = `${path}.settings[${position}]`;
      if (!MEMBER_ID.test(setting.id)) {
        error(issues, 'NS5_INTEGRATION_SYSTEM_SETTING', 'setting ids must be lowerCamel.', `${settingPath}.id`);
      } else if (settingIds.has(setting.id)) {
        error(issues, 'NS5_INTEGRATION_SYSTEM_SETTING', `Duplicate setting ${setting.id} in ${system.id}.`, `${settingPath}.id`);
      }
      settingIds.add(setting.id);
      if (!setting.title || !setting.description) {
        error(issues, 'NS5_INTEGRATION_SYSTEM_TEXT', 'A setting names its title and describes what the admin fills in.', settingPath);
      }
      if (typeof setting.secret !== 'boolean') {
        error(issues, 'NS5_INTEGRATION_SYSTEM_SETTING', 'A setting says whether it is secret (true or false).', `${settingPath}.secret`);
      }
      // l4_p4_198: the platform makes a generated value, so it is a secret and nobody types it.
      if (setting.generated !== undefined && (setting.generated !== true || setting.secret !== true)) {
        error(issues, 'NS5_INTEGRATION_SYSTEM_SETTING', 'A setting is `generated: true` only when it is also `secret: true`.', `${settingPath}.generated`);
      }
    });
    const operationIds = new Set<string>();
    system.operations.forEach((operation, position) => {
      const operationPath = `${path}.operations[${position}]`;
      if (!MEMBER_ID.test(operation.operationId)) {
        error(issues, 'NS5_INTEGRATION_SYSTEM_OPERATION', 'operation ids must be lowerCamel.', `${operationPath}.operationId`);
      } else if (operationIds.has(operation.operationId)) {
        error(issues, 'NS5_INTEGRATION_SYSTEM_OPERATION', `Duplicate operation ${operation.operationId} in ${system.id}.`, `${operationPath}.operationId`);
      }
      operationIds.add(operation.operationId);
      if (operation.direction !== 'call' && operation.direction !== 'serve') {
        error(issues, 'NS5_INTEGRATION_SYSTEM_OPERATION', "An operation direction is 'call' or 'serve'.", `${operationPath}.direction`);
      }
      if (!operation.description) {
        error(issues, 'NS5_INTEGRATION_SYSTEM_TEXT', 'An operation describes what is asked or what arrives.', `${operationPath}.description`);
      }
    });
  });
}

function validateEntityRefs(
  entityRefs: readonly string[],
  path: string,
  entityIds: Set<string>,
  issues: Ns5IntegrationGateIssue[],
): void {
  entityRefs.forEach((entityId, position) => {
    const refPath = path.endsWith('writes') ? `${path}[${position}]` : `${path}.entityRefs[${position}]`;
    if (!ENTITY_ID.test(entityId)) {
      error(issues, 'NS5_INTEGRATION_ENTITY_ID', 'entity ids must be UpperCamel.', refPath);
    } else if (!entityIds.has(entityId)) {
      error(issues, 'NS5_INTEGRATION_ENTITY_UNKNOWN', `Unknown entity ${entityId}.`, refPath);
    }
  });
}

function refuseArrivalWrite(
  entries: ReturnType<typeof ns5ArrivalEffects>,
  entityById: Map<string, Ns5IntegrationEntityView>,
  issues: Ns5IntegrationGateIssue[],
  path: string,
): void {
  for (const entry of entries) {
    if (!ns5ArrivalWriteEffects(entry).length) continue;
    const entity = entityById.get(entry.entityId);
    if (!entity?.externalConnectionId) continue;
    error(
      issues,
      'NS5_INTEGRATION_ARRIVAL_WRITES_EXTERNAL',
      `${entity.entityId} lives outside the module on '${entity.externalConnectionId}'. The module does not store a row of it. An arrival says it already changed out there; the module does not rewrite it.`,
      path,
    );
  }
}

function validateArrivalEntries(
  entries: ReadonlyArray<{ entityId: string; effects: readonly string[] }>,
  path: string,
  vocabulary: readonly string[],
  entityIds: Set<string>,
  issues: Ns5IntegrationGateIssue[],
): void {
  const allowed = new Set<string>(vocabulary);
  const accepted = vocabulary.join(', ');
  const seen = new Set<string>();
  let transitions = 0;
  entries.forEach((entry, index) => {
    const entryPath = `${path}.entityEffects[${index}]`;
    if (!entry.entityId || !ENTITY_ID.test(entry.entityId) || !entityIds.has(entry.entityId)) {
      error(
        issues,
        'NS5_INTEGRATION_ARRIVAL_ENTRY',
        `Unknown entity ${entry.entityId || '(missing)'}. Accepted effects: ${accepted}.`,
        entryPath,
      );
    }
    if (entry.entityId && seen.has(entry.entityId)) {
      error(
        issues,
        'NS5_INTEGRATION_ARRIVAL_ENTRY',
        `Entity ${entry.entityId} is repeated. An arrival names each entity once. Accepted effects: ${accepted}.`,
        entryPath,
      );
    }
    if (entry.entityId) seen.add(entry.entityId);
    if (!entry.effects.length) {
      error(
        issues,
        'NS5_INTEGRATION_ARRIVAL_ENTRY',
        `Entry ${entry.entityId || '(missing)'} names no effect. Accepted effects: ${accepted}.`,
        `${entryPath}.effects`,
      );
    }
    for (const effect of entry.effects) {
      if (!allowed.has(effect)) {
        error(
          issues,
          'NS5_INTEGRATION_ARRIVAL_ENTRY',
          `Effect '${effect}' is outside the arrival vocabulary. Accepted effects: ${accepted}.`,
          `${entryPath}.effects`,
        );
      }
    }
    if (entry.effects.includes('transition')) transitions += 1;
  });
  if (transitions > 1) {
    error(
      issues,
      'NS5_INTEGRATION_TRANSITION_REF',
      'An arrival transitions at most one entity. More than one entry names transition.',
      `${path}.entityEffects`,
    );
  }
}

function error(issues: Ns5IntegrationGateIssue[], code: string, message: string, path?: string): void {
  issues.push({ severity: 'error', code, message, ...(path ? { path } : {}) });
}

function warning(issues: Ns5IntegrationGateIssue[], code: string, message: string, path?: string): void {
  issues.push({ severity: 'warning', code, message, ...(path ? { path } : {}) });
}
