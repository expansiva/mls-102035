/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/integration70/mapsGuide.test.ts" enhancement="_blank"/>

/**
 * l4_p4_284 s3: integration70 writes the `maps` of an arrival from a sibling. No model is called: the prompt, the
 * normalize and the gate run on the L4 the s1 fixtures carry (`solution/fixtures/integrationFit/`).
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { lintToolSchema } from '/_102025_/l2/toolSchemaLint.js';
import {
  buildNs5IntegrationHumanPrompt,
  buildNs5IntegrationTool,
  ns5IntegrationSiblingsOfInterest,
} from '/_102035_/l2/agentNewSolution5/steps/integration70/agentNs5Integration.js';
import { normalizeNs5IntegrationPayload } from '/_102035_/l2/solution/gates/integration70/contracts.js';
import { validateNs5Integration } from '/_102035_/l2/solution/gates/integration70/gate.js';
import { createNs4FlexibleWorkerTool } from '/_102035_/l2/solution/helpers/ns4WorkerTools.js';
import { checkIntegrationFit, type IntegrationFitModule } from '/_102035_/l2/solution/integrationFit.js';
import {
  formatIntegrationMapsGuide,
  integrationMapsGateContext,
  integrationMapsGuide,
} from '/_102035_/l2/solution/integrationMapsGuide.js';
import type { Ns5IntegrationItem } from '/_102035_/l2/solution/types.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MODULES = ['comandaRestaurante', 'compras', 'controleEstoque', 'financeiro', 'mensalidadesAcademia', 'ordenServicio'] as const;
type ModuleName = typeof MODULES[number];

function load(name: ModuleName): IntegrationFitModule {
  const file = JSON.parse(readFileSync(path.join(HERE, '../../../solution/fixtures/integrationFit', `${name}.json`), 'utf8'));
  return { integration: file.integration, entities: file.entities };
}

function siblingsOf(name: ModuleName): Record<string, IntegrationFitModule | null> {
  return Object.fromEntries(MODULES.filter(other => other !== name).map(other => [other, load(other)]));
}

function guideOf(name: ModuleName, interest: string[], inboundWriters: string[], draftInbound: Ns5IntegrationItem[] = []) {
  return integrationMapsGuide({
    entities: load(name).entities,
    inboundWriters,
    draftInbound,
    interest,
    siblings: siblingsOf(name),
  });
}

const BASE_INPUT = {
  sourcePrompt: 'x', userLanguage: 'en', actors: [], entities: [], usedByRefs: [], siblings: [], inboundWriters: [], platformEventIds: [],
};

void test('a module with no sibling arrival: the human prompt is byte for byte the one of before (goldens of HEAD 848daa8)', () => {
  const fixture = JSON.parse(readFileSync(path.join(HERE, 'fixtures/humanPromptNoSiblingArrival.json'), 'utf8')) as Record<string, { input: Parameters<typeof buildNs5IntegrationHumanPrompt>[0]; expected: string }>;
  assert.deepEqual(Object.keys(fixture), ['noSiblings', 'siblingsNotNamed']);
  for (const [name, { input, expected }] of Object.entries(fixture)) {
    assert.equal(buildNs5IntegrationHumanPrompt(input), expected, name);
    assert.equal(buildNs5IntegrationHumanPrompt({ ...input, mapsGuide: null }), expected, `${name} with a null guide`);
  }
});

void test('the siblings of interest are the ones the request names, the triggers name and the draft receives from', () => {
  const registryNames = ['comandaRestaurante', 'compras', 'ordenServicio'];
  assert.deepEqual(ns5IntegrationSiblingsOfInterest({ sourcePrompt: 'nothing here', registryNames }), []);
  assert.deepEqual(ns5IntegrationSiblingsOfInterest({ sourcePrompt: 'it comes from compras and from comandaRestaurante.', registryNames }), ['comandaRestaurante', 'compras']);
  assert.deepEqual(ns5IntegrationSiblingsOfInterest({ sourcePrompt: 'comprasX and xcompras only', registryNames }), []);
  assert.deepEqual(ns5IntegrationSiblingsOfInterest({ sourcePrompt: '', registryNames, triggerModules: ['ordenServicio', 'notASibling'] }), ['ordenServicio']);
  const draftInbound = [
    { id: 'a', kind: 'event', from: 'compras', description: 'x', entityRefs: [] },
    { id: 'b', kind: 'event', from: 'organization', description: 'x', entityRefs: [] },
    { id: 'c', kind: 'moduleEndpoint', from: 'ordenServicio', description: 'x', entityRefs: [] },
  ] as Ns5IntegrationItem[];
  assert.deepEqual(ns5IntegrationSiblingsOfInterest({ sourcePrompt: '', registryNames, draftInbound }), ['compras']);
});

void test('the guide of a consumer: its required fields and the records the producers publish', () => {
  const guide = guideOf('financeiro', ['comandaRestaurante', 'ordenServicio'], ['Titulo', 'Pagador']);
  assert.ok(guide);
  const fields = guide.needs.map(need => need.field);
  assert.ok(fields.includes('Titulo.pagadorId') && fields.includes('Titulo.vencimento') && fields.includes('Titulo.details.valor'));
  assert.deepEqual(fields, [...fields].sort());
  assert.equal(fields.some(field => field.startsWith('Pagador.')), false, 'a role gives no need of its own');
  const comanda = guide.records.find(record => record.moduleName === 'comandaRestaurante' && record.event === 'comandaFechada');
  assert.ok(comanda);
  assert.equal(comanda.entityId, 'Tab');
  assert.ok(comanda.paths.includes('Tab.details.total'));
  assert.equal(guide.records.some(record => record.moduleName === 'compras'), false, 'only the siblings of interest');

  const human = buildNs5IntegrationHumanPrompt({ ...BASE_INPUT, mapsGuide: guide });
  assert.match(human, /^## Maps of sibling arrivals /m);
  assert.match(human, /^- Titulo\.pagadorId/m);
  assert.match(human, /^- comandaRestaurante\.comandaFechada · record Tab$/m);
  assert.match(human, /^ {2}paths: .*Tab\.details\.total/m);
  assert.match(human, /`from` is empty when the producer has no such data; never invent\./);
  assert.ok(human.indexOf('## Maps of sibling arrivals') < human.indexOf('## Platform events'));
  assert.ok(human.includes(formatIntegrationMapsGuide(guide)));
});

void test('the guide has no section when nothing is to be filled, and says (none) for a sibling that publishes nothing yet', () => {
  assert.equal(guideOf('financeiro', [], ['Titulo']), null, 'no sibling of interest');
  assert.equal(guideOf('financeiro', ['comandaRestaurante'], []), null, 'no entity an arrival creates');
  const guide = integrationMapsGuide({ entities: load('financeiro').entities, inboundWriters: ['Titulo'], interest: ['comandaRestaurante'], siblings: { comandaRestaurante: null } });
  assert.ok(guide);
  assert.deepEqual(guide.records, []);
  assert.match(formatIntegrationMapsGuide(guide), /\(none\)\n`from` is empty/);
});

void test('an arrival of the previous draft that creates an entity adds its required fields to the list; a role adds none', () => {
  const arrival = (entityId: string) => [{
    id: 'comandaFechada', kind: 'event', from: 'comandaRestaurante', description: 'x', entityRefs: [],
    entityEffects: [{ entityId, effects: ['create', 'update'] }],
  }] as Ns5IntegrationItem[];
  const without = guideOf('financeiro', ['comandaRestaurante'], []);
  const withDraft = guideOf('financeiro', ['comandaRestaurante'], [], arrival('Titulo'));
  assert.equal(without, null, 'no entity an arrival creates');
  assert.ok(withDraft);
  assert.equal(withDraft.needs.some(need => need.field.startsWith('Titulo.')), true);
  assert.equal(guideOf('financeiro', ['comandaRestaurante'], [], arrival('Pagador')), null, 'a role is the MDM record: no need of its own');
});

void test('normalize keeps maps in both forms of the arrival, and leaves none behind when the model sent none', () => {
  const rows = [{ field: ' Titulo.pagadorId ', from: '' }, { field: 'Titulo.vencimento', from: 'Tab.details.total' }];
  const base = { id: 'closed', kind: 'event', from: 'comandaRestaurante', description: 'd' };
  const withEffects = normalizeNs5IntegrationPayload({ inbound: [{ ...base, entityEffects: [{ entityId: 'Titulo', effects: ['create'] }], maps: rows }] });
  assert.deepEqual(withEffects.inbound[0].maps, [{ field: 'Titulo.pagadorId', from: '' }, { field: 'Titulo.vencimento', from: 'Tab.details.total' }]);
  const legacy = normalizeNs5IntegrationPayload({ inbound: [{ ...base, writes: ['Titulo'], effect: 'create', maps: rows }] });
  assert.equal(legacy.inbound[0].maps?.length, 2);
  const noWrites = normalizeNs5IntegrationPayload({ inbound: [{ ...base, maps: rows }] });
  assert.equal(noWrites.inbound[0].maps?.length, 2);
  for (const maps of [undefined, [], 'text', null]) {
    const item = normalizeNs5IntegrationPayload({ inbound: [{ ...base, entityEffects: [], ...(maps === undefined ? {} : { maps }) }] }).inbound[0];
    assert.equal('maps' in item, false, `maps ${JSON.stringify(maps)}`);
  }
  const wrong = normalizeNs5IntegrationPayload({ inbound: [{ ...base, entityEffects: [], maps: [{ field: '', from: 3 }, 'x'] }] }).inbound[0];
  assert.deepEqual(wrong.maps, [{ field: '', from: '' }, { field: '', from: '' }], 'a bad row stays visible for the gate');
});

function gateIssues(consumer: ModuleName, inbound: Ns5IntegrationItem[], withPaths: boolean): string[] {
  const module = load(consumer);
  const siblings = siblingsOf(consumer);
  const result = validateNs5Integration(inbound, module.integration.outbound, [], {
    actors: [],
    entities: module.entities.map(entity => ({ entityId: entity.entityId })),
    registryModuleNames: Object.keys(siblings),
    sourcePrompt: '',
    ...(withPaths ? { maps: integrationMapsGateContext(module.entities, siblings) } : {}),
  }, [], []);
  return result.issues.filter(issue => issue.code.startsWith('NS5_INTEGRATION_MAPS')).map(issue => `${issue.code} ${issue.path}`);
}

void test('the gate accepts the hand-written maps of the four arrivals, with and without the paths', () => {
  for (const consumer of ['financeiro', 'controleEstoque'] as const) {
    const inbound = load(consumer).integration.inbound.filter(item => item.maps);
    assert.ok(inbound.length > 0);
    assert.deepEqual(gateIssues(consumer, inbound, true), [], consumer);
    assert.deepEqual(gateIssues(consumer, inbound, false), [], consumer);
  }
});

void test('the gate accepts an arrival with no maps, whatever the context', () => {
  const inbound = load('financeiro').integration.inbound.map(({ maps: _maps, ...rest }) => rest as Ns5IntegrationItem);
  assert.ok(inbound.length > 0);
  assert.deepEqual(gateIssues('financeiro', inbound, true), []);
  assert.deepEqual(gateIssues('financeiro', inbound, false), []);
});

function arrivalWith(maps: unknown): Ns5IntegrationItem[] {
  const found = load('financeiro').integration.inbound.find(item => item.id === 'comandaFechada');
  assert.ok(found);
  return [{ ...found, maps } as Ns5IntegrationItem];
}

void test('the gate refuses a field that is not a path of an entity of the module, and a from that the producer does not publish', () => {
  const inbound = arrivalWith([
    { field: 'Titulo.noSuchField', from: 'Tab.details.total' },
    { field: 'Nothing.id', from: '' },
    { field: 'Titulo.vencimento', from: 'Tab.details.noSuchField' },
    { field: 'Titulo.pagadorId', from: 'Tab.details.total' },
  ]);
  assert.deepEqual(gateIssues('financeiro', inbound, true), [
    'NS5_INTEGRATION_MAPS_FIELD inbound[0].maps[0].field',
    'NS5_INTEGRATION_MAPS_FIELD inbound[0].maps[1].field',
    'NS5_INTEGRATION_MAPS_FROM inbound[0].maps[2].from',
  ]);
  // Without the paths the entity is still checked, and nothing else gets a verdict.
  assert.deepEqual(gateIssues('financeiro', inbound, false), ['NS5_INTEGRATION_MAPS_FIELD inbound[0].maps[1].field']);
});

void test('the gate message names the code, the path and what to do', () => {
  const module = load('financeiro');
  const siblings = siblingsOf('financeiro');
  const result = validateNs5Integration(arrivalWith([{ field: 'Titulo.vencimento', from: 'Tab.nope' }]), [], [], {
    actors: [], entities: module.entities.map(entity => ({ entityId: entity.entityId })), registryModuleNames: Object.keys(siblings), sourcePrompt: '',
    maps: integrationMapsGateContext(module.entities, siblings),
  }, [], []);
  const issue = result.issues.find(item => item.code === 'NS5_INTEGRATION_MAPS_FROM');
  assert.ok(issue);
  assert.equal(issue.severity, 'error');
  assert.equal(result.ok, false);
  assert.match(issue.message, /Tab\.nope is not a path of the record that comandaRestaurante publishes in comandaFechada/);
  assert.match(issue.message, /"" when the producer has no such data/);
});

void test('a producer that publishes nothing under the event gives no verdict on from; an organization event or a bad shape is refused', () => {
  const missing = arrivalWith([{ field: 'Titulo.vencimento', from: 'Anything.at.all' }]).map(item => ({ ...item, event: 'neverPublished' }));
  assert.deepEqual(gateIssues('financeiro', missing, true), []);
  const organization = arrivalWith([{ field: 'Titulo.vencimento', from: '' }]).map(item => ({ ...item, from: 'organization' }));
  assert.deepEqual(gateIssues('financeiro', organization, true), ['NS5_INTEGRATION_MAPS_SHAPE inbound[0].maps']);
  assert.deepEqual(gateIssues('financeiro', arrivalWith({ field: 'Titulo.vencimento', from: '' }), true), ['NS5_INTEGRATION_MAPS_SHAPE inbound[0].maps']);
  assert.deepEqual(gateIssues('financeiro', arrivalWith([{ field: 'Titulo.vencimento' }, 'x', null]), true), [
    'NS5_INTEGRATION_MAPS_SHAPE inbound[0].maps[0]',
    'NS5_INTEGRATION_MAPS_SHAPE inbound[0].maps[1]',
    'NS5_INTEGRATION_MAPS_SHAPE inbound[0].maps[2]',
  ]);
  assert.deepEqual(gateIssues('financeiro', arrivalWith([{ field: 'Titulo.vencimento', from: '' }, { field: 'Titulo.vencimento', from: '' }]), true), [
    'NS5_INTEGRATION_MAPS_FIELD inbound[0].maps[1].field',
  ]);
});

void test('what the gate accepts is what the fit reads: the arrivals of the fixtures check the same on both', () => {
  const module = load('financeiro');
  const siblings = siblingsOf('financeiro');
  const fit = checkIntegrationFit({ moduleName: 'financeiro', module, siblings, catalogConnectionIds: ['cm', 'platform'] });
  const context = integrationMapsGateContext(module.entities, siblings);
  for (const row of fit.asConsumer.filter(item => item.producer === 'present')) {
    const inbound = module.integration.inbound.find(item => item.id === row.inboundId);
    assert.ok(inbound?.maps);
    for (const map of inbound.maps) {
      if (map.from) assert.ok(context.offers[row.from][row.event].includes(map.from), `${row.key} ${map.from}`);
    }
  }
});

void test('the tool takes maps on an inbound row, strict, optional, both keys required, and the schema stays provider-clean', () => {
  const schema = JSON.parse(readFileSync(path.join(HERE, '../../schemas/integration.schema.json'), 'utf8')) as {
    $defs: { inboundItem: { required: string[]; properties: Record<string, { type?: string; items?: { required: string[]; additionalProperties: boolean; properties: Record<string, unknown> } }> } };
  };
  const inbound = schema.$defs.inboundItem;
  assert.deepEqual(inbound.required, ['id', 'kind', 'from', 'entityEffects', 'description']);
  assert.equal(inbound.properties.maps.type, 'array');
  assert.deepEqual(inbound.properties.maps.items?.required, ['field', 'from']);
  assert.equal(inbound.properties.maps.items?.additionalProperties, false);
  assert.deepEqual(Object.keys(inbound.properties.maps.items?.properties || {}), ['field', 'from']);
  const tool = buildNs5IntegrationTool(schema as unknown as Record<string, unknown>, createNs4FlexibleWorkerTool);
  assert.equal(lintToolSchema(JSON.stringify(tool.function.parameters)), null);
  const pattern = (name: 'field' | 'from') => new RegExp((inbound.properties.maps.items?.properties[name] as { pattern: string }).pattern);
  assert.ok(pattern('field').test('Titulo.details.valor') && !pattern('field').test('Titulo') && !pattern('field').test(''));
  assert.ok(pattern('from').test('') && pattern('from').test('Tab.details.total') && !pattern('from').test('total'));
});

void test('the prompt asks for maps on a sibling arrival, with the rule of from, and names no case', () => {
  const prompt = readFileSync(path.join(HERE, 'prompt.md'), 'utf8');
  assert.match(prompt, /transitionRef\?, maps\?, description/);
  assert.match(prompt, /`from` is\s+empty when the producer has no such data; never invent\./);
  assert.match(prompt, /Maps of sibling arrivals/);
  assert.doesNotMatch(prompt, /comanda|garcom|waiter|stock|stripe|financeiro|pagador|titulo/i);
});
