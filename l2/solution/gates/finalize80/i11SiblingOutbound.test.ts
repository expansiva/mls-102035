/// <mls fileReference="_102035_/l2/solution/gates/finalize80/i11SiblingOutbound.test.ts" enhancement="_blank"/>

/**
 * l4_p4_300: I11 reads what a sibling publishes from the sibling's own L4 (`outbound`), not from the registry `events`,
 * which only the NS5 writes. The fixtures are copies of `l4/conteudo`, `l4/repoHost/integration.defs.ts` and
 * `l4/organization/registry.defs.ts` of the project 102047 after the repoHost was promoted.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { collectNs5InboundPending } from '/_102035_/l2/solution/gates/integration70/contracts.js';
import {
  NS5_FINALIZE_I11_INBOUND_PENDING_IN_SIBLING,
  type Ns5OracleSources,
} from '/_102035_/l2/solution/gates/finalize80/contracts.js';
import { ns5SiblingsWithPublishedEvents, runNs5Oracle } from '/_102035_/l2/solution/gates/finalize80/gate.js';
import { extractNs4ClassicJsonObject } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';
import type { Ns4SolutionRegistryArtifact } from '/_102035_/l2/solution/helpers/organizationTypes.js';
import type { IntegrationFitModule } from '/_102035_/l2/solution/integrationFit.js';
import { ns5SiblingsFromRegistry, type Ns5SiblingModule } from '/_102035_/l2/solution/ns5Siblings.js';
import { ns5OntologyEntityIds, ns5OntologyEntityViews, type Ns5OntologyAnyIndex } from '/_102035_/l2/solution/ontologyView.js';
import type {
  Ns5AccessArtifact,
  Ns5IntegrationArtifact,
  Ns5JourneyArtifact,
  Ns5JourneyIndexArtifact,
  Ns5ModuleArtifact,
  Ns5OntologyAnyEntity,
  Ns5RulesAny,
  Ns5WorkflowsArtifact,
} from '/_102035_/l2/solution/types.js';

function defs<T>(...parts: string[]): T {
  const source = readFileSync(new URL(`../../fixtures/i11SiblingOutbound/${parts.join('/')}`, import.meta.url), 'utf8');
  const json = extractNs4ClassicJsonObject(source);
  if (!json) throw new Error(`no JSON object in fixtures/i11SiblingOutbound/${parts.join('/')}`);
  return JSON.parse(json) as T;
}

const registry = defs<Ns4SolutionRegistryArtifact>('organization', 'registry.defs.ts');
const repoHostIntegration = defs<Ns5IntegrationArtifact>('repoHost', 'integration.defs.ts');
const repoHostL4: IntegrationFitModule = { integration: repoHostIntegration, entities: [] };

/** The conteudo candidate: the registry says repoHost publishes nothing, as after a New Release that never wrote it. */
function conteudoSources(withOutbound: boolean): Ns5OracleSources {
  const journeyIndex = defs<Ns5JourneyIndexArtifact>('conteudo', 'journeys', 'index.defs.ts');
  const ontologyIndex = defs<Ns5OntologyAnyIndex>('conteudo', 'ontology', 'index.defs.ts');
  const entities = ns5OntologyEntityIds(ontologyIndex).map(id => defs<Ns5OntologyAnyEntity>('conteudo', 'ontology', `${id}.defs.ts`));
  return {
    module: defs<Ns5ModuleArtifact>('conteudo', 'module.defs.ts'),
    journeys: journeyIndex.journeys.map(entry => defs<Ns5JourneyArtifact>('conteudo', 'journeys', `${entry.journeyId}.defs.ts`)),
    journeyIndex,
    entities: ns5OntologyEntityViews(entities),
    ontologyIndex,
    rules: defs<Ns5RulesAny>('conteudo', 'rules.defs.ts'),
    workflows: defs<Ns5WorkflowsArtifact>('conteudo', 'workflows.defs.ts'),
    access: defs<Ns5AccessArtifact>('conteudo', 'access.defs.ts'),
    integration: defs<Ns5IntegrationArtifact>('conteudo', 'integration.defs.ts'),
    siblings: ns5SiblingsFromRegistry(registry, 'conteudo'),
    ...(withOutbound ? { siblingOutbound: { repoHost: repoHostL4 } } : {}),
  };
}

function i11(sources: Ns5OracleSources) {
  return runNs5Oracle(sources).warnings.filter(issue => issue.code === NS5_FINALIZE_I11_INBOUND_PENDING_IN_SIBLING);
}

void test('fixture: the registry of the project does not list the repoHost event, and the repoHost publishes it', () => {
  const block = registry.modules.find(item => item.moduleName === 'repoHost');
  assert.deepEqual(block?.events || [], []);
  assert.ok(repoHostIntegration.outbound.some(item => item.kind === 'event' && item.event === 'repositoryChanged' && !!item.on));
  assert.ok(conteudoSources(false).integration.inbound.some(item => item.from === 'repoHost' && item.event === 'repositoryChanged'));
});

void test('conteudo with the repoHost already promoted: I11 reads the real outbound and gives no warning', () => {
  const before = i11(conteudoSources(false));
  assert.equal(before.length, 1, 'without the sibling L4 the registry gives the false warning (the bug)');
  assert.match(before[0].message, /repositoryChanged from repoHost is not published/);
  assert.equal(i11(conteudoSources(true)).length, 0);
});

void test('an inbound of an event the sibling does not publish still gives I11, aimed at that sibling', () => {
  const sources = conteudoSources(true);
  const inbound = sources.integration.inbound.map(item => (
    item.from === 'repoHost' ? { ...item, id: 'repositoryDeleted', event: 'repositoryDeleted' } : item
  ));
  sources.integration = { ...sources.integration, inbound };
  const warnings = i11(sources);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0].message, /inbound repositoryDeleted from repoHost is not published by that sibling; queued at l4\/repoHost\/tobe\/integration\//);
  const pending = collectNs5InboundPending(
    inbound,
    'conteudo',
    ns5SiblingsWithPublishedEvents(sources.siblings || [], sources.siblingOutbound),
  );
  assert.deepEqual(pending.map(item => [item.targetModule, item.eventId]), [['repoHost', 'repositoryDeleted']]);
});

void test('ns5SiblingsWithPublishedEvents: the real outbound replaces the registry events; no readable L4 keeps them', () => {
  const sibling = (moduleName: string, ...events: string[]): Ns5SiblingModule => ({
    moduleName, roles: [], entities: [], events: events.map(eventId => ({ eventId, on: 'Thing.create' })),
  });
  const l4 = (outbound: Ns5IntegrationArtifact['outbound']): IntegrationFitModule => ({
    integration: { ...repoHostIntegration, outbound },
    entities: [],
  });
  const row = (over: Partial<Ns5IntegrationArtifact['outbound'][number]>): Ns5IntegrationArtifact['outbound'][number] => ({
    id: 'x', kind: 'event', to: 'any', on: 'Thing.create', description: 'd', entityRefs: [], ...over,
  });
  const out = ns5SiblingsWithPublishedEvents(
    [sibling('a', 'stale'), sibling('b', 'kept'), sibling('c', 'kept'), sibling('d')],
    {
      a: l4([row({ id: 'byId' }), row({ id: 'other', event: 'byEvent' }), row({ id: 'noOn', on: '' }), row({ id: 'endpoint', kind: 'moduleEndpoint' })]),
      b: null,
      d: l4([]),
    },
  );
  assert.deepEqual(out.map(item => item.events.map(event => event.eventId)), [['byId', 'byEvent'], ['kept'], ['kept'], []]);
  assert.deepEqual(ns5SiblingsWithPublishedEvents([sibling('a', 'kept')], undefined), [sibling('a', 'kept')]);
});
