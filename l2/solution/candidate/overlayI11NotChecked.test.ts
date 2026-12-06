/// <mls fileReference="_102035_/l2/solution/candidate/overlayI11NotChecked.test.ts" enhancement="_blank"/>

/**
 * l4_p4_300b: the oracle of the New Release screen runs without the siblings (the opening reads only the module), so it does not
 * calculate I11: no false warning for lack of data, and the `oracle` coverage says "I11 not checked here". Whoever has the siblings
 * (finalize80) still gives the true I11. The fixtures are the ones of the 300 (`fixtures/i11SiblingOutbound`).
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { validateNs5Overlay } from '/_102035_/l2/solution/candidate/overlayValidation.js';
import type { NewReleaseArtifact, NewReleaseOverlaySources } from '/_102035_/l2/solution/candidate/tobePaths.js';
import { NS5_FINALIZE_I11_INBOUND_PENDING_IN_SIBLING, type Ns5OracleSources } from '/_102035_/l2/solution/gates/finalize80/contracts.js';
import { extractNs4ClassicJsonObject } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';
import type { Ns4SolutionRegistryArtifact } from '/_102035_/l2/solution/helpers/organizationTypes.js';
import type { IntegrationFitModule } from '/_102035_/l2/solution/integrationFit.js';
import { runCandidateOracle, type CandidateModule } from '/_102035_/l2/solution/candidate/moduleVerification.js';
import { runNs5Oracle } from '/_102035_/l2/solution/gates/finalize80/gate.js';
import { ns5SiblingsFromRegistry } from '/_102035_/l2/solution/ns5Siblings.js';
import { ns5OntologyEntityIds, ns5OntologyEntityViews, type Ns5OntologyAnyIndex } from '/_102035_/l2/solution/ontologyView.js';
import { loadNs5Entities, loadNs5OracleSources } from '/_102035_/l2/solution/testing/ns5RealFixtures.test.js';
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

function raw(...parts: string[]): string {
  return readFileSync(new URL(`../fixtures/i11SiblingOutbound/${parts.join('/')}`, import.meta.url), 'utf8');
}

function defs<T>(...parts: string[]): T {
  const json = extractNs4ClassicJsonObject(raw(...parts));
  if (!json) throw new Error(`no JSON object in fixtures/i11SiblingOutbound/${parts.join('/')}`);
  return JSON.parse(json) as T;
}

const registry = defs<Ns4SolutionRegistryArtifact>('organization', 'registry.defs.ts');
const repoHostIntegration = defs<Ns5IntegrationArtifact>('repoHost', 'integration.defs.ts');
const repoHostL4: IntegrationFitModule = { integration: repoHostIntegration, entities: [] };

function artifact<T>(path: NewReleaseArtifact<T>['path'], value: T): NewReleaseArtifact<T> {
  return { path, source: 'asis', value };
}

/** The conteudo candidate (ontology v3) of the project 102047 after the repoHost was promoted. */
function conteudoOverlay(): NewReleaseOverlaySources {
  const journeyIndex = defs<Ns5JourneyIndexArtifact>('conteudo', 'journeys', 'index.defs.ts');
  const ontologyIndex = defs<Ns5OntologyAnyIndex>('conteudo', 'ontology', 'index.defs.ts');
  const journeys = journeyIndex.journeys.map(entry => artifact(
    `journeys/${entry.journeyId}.defs.ts` as const, defs<Ns5JourneyArtifact>('conteudo', 'journeys', `${entry.journeyId}.defs.ts`),
  ));
  const entities = ns5OntologyEntityIds(ontologyIndex).map(id => artifact(
    `ontology/${id}.defs.ts` as const, defs<Ns5OntologyAnyEntity>('conteudo', 'ontology', `${id}.defs.ts`),
  ));
  const module = artifact('module.defs.ts', defs<Ns5ModuleArtifact>('conteudo', 'module.defs.ts'));
  const journeyIndexArtifact = artifact('journeys/index.defs.ts', journeyIndex);
  const ontologyIndexArtifact = artifact('ontology/index.defs.ts', ontologyIndex);
  const rules = artifact('rules.defs.ts', defs<Ns5RulesAny>('conteudo', 'rules.defs.ts'));
  const workflows = artifact('workflows.defs.ts', defs<Ns5WorkflowsArtifact>('conteudo', 'workflows.defs.ts'));
  const access = artifact('access.defs.ts', defs<Ns5AccessArtifact>('conteudo', 'access.defs.ts'));
  const integration = artifact('integration.defs.ts', defs<Ns5IntegrationArtifact>('conteudo', 'integration.defs.ts'));
  return {
    module, journeyIndex: journeyIndexArtifact, journeys, ontologyIndex: ontologyIndexArtifact, entities, rules, workflows, access, integration,
    all: [module, journeyIndexArtifact, ...journeys, ontologyIndexArtifact, ...entities, rules, workflows, access, integration],
  };
}

/** The overlay of the v2 module `ordenServicio5` with the conteudo inbound from the repoHost, for the v2 branch of the overlay. */
function v2Overlay(): NewReleaseOverlaySources {
  const source = loadNs5OracleSources('ordenServicio5');
  const journeys = source.journeys.map(value => artifact(`journeys/${value.journeyId}.defs.ts` as const, value));
  const entities = loadNs5Entities('ordenServicio5').map(value => artifact(`ontology/${value.entityId}.defs.ts` as const, value));
  const module = artifact('module.defs.ts', source.module);
  const journeyIndex = artifact('journeys/index.defs.ts', source.journeyIndex);
  const ontologyIndex = artifact('ontology/index.defs.ts', source.ontologyIndex);
  const rules = artifact('rules.defs.ts', source.rules);
  const workflows = artifact('workflows.defs.ts', source.workflows);
  const access = artifact('access.defs.ts', source.access);
  const inbound = defs<Ns5IntegrationArtifact>('conteudo', 'integration.defs.ts').inbound;
  const integration = artifact('integration.defs.ts', { ...source.integration, inbound: [...source.integration.inbound, ...inbound] });
  return {
    module, journeyIndex, journeys, ontologyIndex, entities, rules, workflows, access, integration,
    all: [module, journeyIndex, ...journeys, ontologyIndex, ...entities, rules, workflows, access, integration],
  };
}

const CONTEXT = { registryModuleNames: ['conteudo', 'repoHost'], siblingSystems: [] as [] };
const NOT_CHECKED = /^I11 not checked here/;

type Result = Awaited<ReturnType<typeof validateNs5Overlay>>;

function i11(result: Result) {
  return result.issues.filter(issue => issue.code === NS5_FINALIZE_I11_INBOUND_PENDING_IN_SIBLING);
}

function candidateOf(sources: NewReleaseOverlaySources): CandidateModule {
  return {
    module: sources.module.value!,
    journeyIndex: sources.journeyIndex.value!,
    journeys: sources.journeys.map(item => item.value!),
    ontologyIndex: sources.ontologyIndex.value!,
    entities: sources.entities.map(item => item.value!),
    rules: sources.rules.value!,
    workflows: sources.workflows.value!,
    access: sources.access.value!,
    integration: sources.integration.value!,
  };
}

void test('fixture: the registry does not list the repoHost event and the repoHost L4 publishes it', () => {
  const block = registry.modules.find(item => item.moduleName === 'repoHost');
  assert.deepEqual(block?.events || [], []);
  assert.ok(repoHostIntegration.outbound.some(item => item.kind === 'event' && item.event === 'repositoryChanged' && !!item.on));
});

void test('overlay of conteudo (v3, repoHost promoted): no I11 warning, the oracle coverage says I11 was not checked and stays checked', async () => {
  const result = await validateNs5Overlay(conteudoOverlay(), CONTEXT);
  assert.deepEqual(i11(result), []);
  assert.equal(result.issues.some(issue => issue.severity !== 'error' && issue.severity !== 'warning'), false, 'no third severity');
  assert.equal(result.coverage.oracle.status, 'checked');
  assert.match(result.coverage.oracle.reason || '', NOT_CHECKED);
  const withBase = await validateNs5Overlay(conteudoOverlay(), CONTEXT, conteudoOverlay());
  assert.deepEqual(i11(withBase), []);
  assert.match(withBase.coverage.oracle.reason || '', NOT_CHECKED);
});

void test('overlay of a v2 module with an inbound from a sibling: same, no I11 and the note', async () => {
  const result = await validateNs5Overlay(v2Overlay(), CONTEXT);
  assert.deepEqual(i11(result), []);
  assert.equal(result.coverage.oracle.status, 'checked');
  assert.match(result.coverage.oracle.reason || '', NOT_CHECKED);
});

void test('overlay of a module with no inbound from a sibling carries no note', async () => {
  const sources = v2Overlay();
  const plain = loadNs5OracleSources('ordenServicio5').integration;
  sources.integration = { ...sources.integration, value: { ...plain, inbound: plain.inbound.filter(item => item.from === 'organization' || item.kind === 'external') } };
  const result = await validateNs5Overlay(sources, CONTEXT);
  assert.deepEqual(i11(result), []);
  assert.equal(result.coverage.oracle.reason, undefined);
});

void test('oracle without siblings skips I11; with siblings (even none) it is calculated as before', () => {
  const candidate = candidateOf(conteudoOverlay());
  const warnings = (extras?: Parameters<typeof runCandidateOracle>[1]) =>
    (runCandidateOracle(candidate, extras).report?.warnings || []).filter(issue => issue.code === NS5_FINALIZE_I11_INBOUND_PENDING_IN_SIBLING);
  assert.equal(warnings().length, 0, 'siblings unknown');
  assert.equal(warnings({ siblings: [] }).length, 1, 'no sibling loaded: the inbound is queued at the organization');
  assert.equal(warnings({ siblings: ns5SiblingsFromRegistry(registry, 'conteudo') }).length, 1, 'registry events say the repoHost is silent');
});

void test('finalize80 with the siblings still gives the true I11 of an event the sibling does not publish', () => {
  const sources = candidateOf(conteudoOverlay());
  const inbound = sources.integration.inbound.map(item => (
    item.from === 'repoHost' ? { ...item, id: 'repositoryDeleted', event: 'repositoryDeleted' } : item
  ));
  const base = {
    ...sources,
    entities: ns5OntologyEntityViews(sources.entities),
    integration: { ...sources.integration, inbound },
  };
  const siblings = ns5SiblingsFromRegistry(registry, 'conteudo');
  const run = (extra: Partial<Ns5OracleSources>) => runNs5Oracle({ ...base, ...extra })
    .warnings.filter(issue => issue.code === NS5_FINALIZE_I11_INBOUND_PENDING_IN_SIBLING);
  assert.equal(run({}).length, 0, 'no siblings: not calculated');
  const found = run({ siblings, siblingOutbound: { repoHost: repoHostL4 } });
  assert.equal(found.length, 1);
  assert.match(found[0].message, /inbound repositoryDeleted from repoHost is not published by that sibling; queued at l4\/repoHost\/tobe\/integration\//);
});
