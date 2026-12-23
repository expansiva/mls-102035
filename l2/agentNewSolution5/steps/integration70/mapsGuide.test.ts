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
import { dropEmptyOptionalMaps, normalizeNs5IntegrationPayload } from '/_102035_/l2/solution/gates/integration70/contracts.js';
import { validateNs5Integration } from '/_102035_/l2/solution/gates/integration70/gate.js';
import { createNs4FlexibleWorkerTool } from '/_102035_/l2/solution/helpers/ns4WorkerTools.js';
import { checkIntegrationFit, requiredNeedsOfEntities, type IntegrationFitModule } from '/_102035_/l2/solution/integrationFit.js';
import {
  formatIntegrationMapsGuide,
  integrationMapsGateContext,
  integrationMapsGuide,
} from '/_102035_/l2/solution/integrationMapsGuide.js';
import { NS5_WHEN_MISSING_SOURCES, type Ns5IntegrationItem, type Ns5OntologyAnyEntity } from '/_102035_/l2/solution/types.js';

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
  return result.issues.filter(issue => issue.severity === 'error' && issue.code.startsWith('NS5_INTEGRATION_MAPS')).map(issue => `${issue.code} ${issue.path}`);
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
  assert.deepEqual(Object.keys(inbound.properties.maps.items?.properties || {}), ['field', 'from', 'whenMissing']);
  const whenMissing = inbound.properties.maps.items?.properties.whenMissing as { required: string[]; additionalProperties: boolean; properties: { source: { enum: string[] } } };
  assert.deepEqual(whenMissing.required, ['source', 'how']);
  assert.equal(whenMissing.additionalProperties, false);
  assert.deepEqual(whenMissing.properties.source.enum, [...NS5_WHEN_MISSING_SOURCES]);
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
  assert.match(prompt, /When `from` is filled, leave `whenMissing` out\./);
  assert.doesNotMatch(prompt, /comanda|garcom|waiter|stock|stripe|financeiro|pagador|titulo/i);
});

const NOT_OF_ARRIVAL = /is not a field of this arrival: id, version, derived, filledBy \(platform or module\) and role fields are filled by the platform/;

void test('l4_p4_370: any filledBy drops the field from the arrival needs; an unmarked required field stays', () => {
  const fields: Record<string, { type: 'string'; required: true; title: string; filledBy?: 'platform' | 'module' | 'system' }> = {
    aberto: { type: 'string', required: true, title: 'Aberto' },
    numero: { type: 'string', required: true, title: 'Número', filledBy: 'module' },
    status: { type: 'string', required: true, title: 'Status', filledBy: 'platform' },
    carimbo: { type: 'string', required: true, title: 'Carimbo', filledBy: 'system' },
  };
  const entity = {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1',
    moduleName: 'buyer',
    entityId: 'Item',
    kind: 'table',
    title: 'Item',
    description: '',
    displayField: 'aberto',
    record: { fields },
    relationships: {},
    capabilities: {},
    rules: [],
  } as Ns5OntologyAnyEntity;
  assert.deepEqual(
    requiredNeedsOfEntities(['Item'], [entity]).map(need => need.field),
    ['Item.aberto'],
  );
});

/** The controleEstoque arrival of the fixture with the two rows the model added in the second measurement (id and version). */
function stockArrivalWithSystemRows(): Ns5IntegrationItem[] {
  const [found] = load('controleEstoque').integration.inbound;
  assert.ok(found?.maps);
  return [{
    ...found,
    maps: [
      { field: 'StockMovement.id', from: 'Recebimento.id' },
      { field: 'StockMovement.version', from: 'Recebimento.version' },
      ...found.maps,
    ],
  }];
}

void test('the gate refuses a maps row whose field is id or version: NS5_INTEGRATION_MAPS_FIELD, one fresh issue per row, the other rows pass', () => {
  assert.deepEqual(gateIssues('controleEstoque', stockArrivalWithSystemRows(), true), [
    'NS5_INTEGRATION_MAPS_FIELD inbound[0].maps[0].field',
    'NS5_INTEGRATION_MAPS_FIELD inbound[0].maps[1].field',
  ]);
  const module = load('controleEstoque');
  const siblings = siblingsOf('controleEstoque');
  const result = validateNs5Integration(stockArrivalWithSystemRows(), [], [], {
    actors: [], entities: module.entities.map(entity => ({ entityId: entity.entityId })), registryModuleNames: Object.keys(siblings), sourcePrompt: '',
    maps: integrationMapsGateContext(module.entities, siblings),
  }, [], []);
  const issue = result.issues.find(item => item.code === 'NS5_INTEGRATION_MAPS_FIELD');
  assert.ok(issue);
  assert.equal(issue.severity, 'error');
  assert.equal(result.ok, false);
  assert.match(issue.message, /maps field StockMovement\.id/);
  assert.match(issue.message, NOT_OF_ARRIVAL);
});

void test('the gate refuses a field that is derived, filledBy system or of a role, and keeps accepting the needs', () => {
  const rows = (fields: string[]) => arrivalWith([...fields.map(field => ({ field, from: '' })), { field: 'Titulo.vencimento', from: '' }]);
  const refused = ['Titulo.numero', 'Titulo.details.saldo', 'Titulo.id', 'Pagador.details.identification.name'];
  assert.deepEqual(gateIssues('financeiro', rows(refused), true), refused.map((_, index) => `NS5_INTEGRATION_MAPS_FIELD inbound[0].maps[${index}].field`));
  assert.deepEqual(gateIssues('financeiro', arrivalWith([{ field: 'Titulo.vencimento', from: '' }]), true), []);
});

void test('a maps row names a field of an entity the arrival creates or updates', () => {
  const [found] = load('financeiro').integration.inbound.filter(item => item.id === 'comandaFechada');
  const updateOnly = { ...found, entityEffects: [{ entityId: 'Titulo', effects: ['update'] }], maps: [{ field: 'Titulo.vencimento', from: '' }] } as Ns5IntegrationItem;
  assert.deepEqual(gateIssues('financeiro', [updateOnly], true), []);
  const transitionOnly = { ...found, entityEffects: [{ entityId: 'Titulo', effects: ['transition'] }], transitionRef: 'x', maps: [{ field: 'Titulo.vencimento', from: '' }] } as Ns5IntegrationItem;
  assert.deepEqual(gateIssues('financeiro', [transitionOnly], true), ['NS5_INTEGRATION_MAPS_FIELD inbound[0].maps[0].field']);
  const legacy = { ...found, entityEffects: undefined, writes: ['Titulo'], effect: 'create', maps: [{ field: 'Titulo.vencimento', from: '' }] } as Ns5IntegrationItem;
  assert.deepEqual(gateIssues('financeiro', [legacy], true), [], 'the legacy form (writes + effect) creates too');
});

void test('without the context the gate stays on the form: a system field passes, and no or empty maps is never an error', () => {
  assert.deepEqual(gateIssues('controleEstoque', stockArrivalWithSystemRows(), false), []);
  assert.deepEqual(gateIssues('financeiro', arrivalWith([{ field: 'Pagador.details.identification.name', from: '' }]), false), []);
  assert.deepEqual(gateIssues('financeiro', arrivalWith([]), true), []);
  const [found] = stockArrivalWithSystemRows();
  const { maps: _maps, ...noMaps } = found;
  assert.deepEqual(gateIssues('controleEstoque', [noMaps as Ns5IntegrationItem], true), []);
});

void test('the context lists every field an arrival may fill: the needs of the fit and the optional ones', () => {
  const module = load('financeiro');
  const context = integrationMapsGateContext(module.entities, siblingsOf('financeiro'));
  const guide = guideOf('financeiro', ['comandaRestaurante'], ['Titulo', 'Pagador']);
  assert.ok(guide);
  for (const need of guide.needs) assert.ok(context.fillable.Titulo.includes(need.field), need.field);
  const needed = new Set(guide.needs.map(need => need.field));
  assert.ok(context.fillable.Titulo.some(field => !needed.has(field)), 'an optional field is there');
  assert.deepEqual(context.fillable.Pagador, [], 'a role gives no field');
  assert.equal(context.fillable.Titulo.some(field => field === 'Titulo.id' || field === 'Titulo.version' || field === 'Titulo.numero'), false);
});

void test('an optional field of the created entity is accepted in maps', () => {
  const module = load('financeiro');
  const context = integrationMapsGateContext(module.entities, siblingsOf('financeiro'));
  const needed = new Set(requiredNeedsOfEntities(['Titulo'], module.entities).map(need => need.field));
  const optional = context.fillable.Titulo.find(field => !needed.has(field));
  assert.ok(optional);
  assert.deepEqual(gateIssues('financeiro', arrivalWith([{ field: optional, from: '' }]), true), []);
});

/** The gate as integration70 runs it (nothing existed before) or as a release runs it (`existing`). */
function whenMissingIssues(maps: unknown, existing?: readonly Ns5IntegrationItem[]): string[] {
  const module = load('financeiro');
  const siblings = siblingsOf('financeiro');
  const result = validateNs5Integration(arrivalWith(maps), [], [], {
    actors: [], entities: module.entities.map(entity => ({ entityId: entity.entityId })), registryModuleNames: Object.keys(siblings), sourcePrompt: '',
    ...(existing ? { whenMissing: { existing } } : {}),
  }, [], []);
  return result.issues.filter(issue => issue.code === 'NS5_INTEGRATION_MAPS_WHEN_MISSING').map(issue => `${issue.severity} ${issue.path}`);
}

const HOW = { source: 'person', how: 'Someone completes it.' };

void test('whenMissing is required on an empty from and refused on a filled one, in generation', () => {
  const at = 'inbound[0].maps[0].whenMissing';
  assert.deepEqual(whenMissingIssues([{ field: 'Titulo.vencimento', from: '' }], []), [`error ${at}`]);
  assert.deepEqual(whenMissingIssues([{ field: 'Titulo.vencimento', from: '', whenMissing: HOW }], []), []);
  assert.deepEqual(whenMissingIssues([{ field: 'Titulo.vencimento', from: 'Tab.closedAt' }], []), []);
  assert.deepEqual(whenMissingIssues([{ field: 'Titulo.vencimento', from: 'Tab.closedAt', whenMissing: HOW }], []), [`error ${at}`]);
  assert.deepEqual(whenMissingIssues([{ field: 'Titulo.vencimento', from: '', whenMissing: { source: 'other', how: 'x' } }], []), [`error ${at}`]);
  assert.deepEqual(whenMissingIssues([{ field: 'Titulo.vencimento', from: '', whenMissing: { source: 'none', how: ' ' } }], []), [`error ${at}`]);
});

void test('a row the module already had only warns; a row that is added or rewritten is refused', () => {
  const old = arrivalWith([{ field: 'Titulo.vencimento', from: '' }, { field: 'Titulo.pagadorId', from: 'Tab.customerId' }]);
  const at = (index: number) => `inbound[0].maps[${index}].whenMissing`;
  assert.deepEqual(whenMissingIssues(old[0].maps, old), [`warning ${at(0)}`]);
  assert.deepEqual(whenMissingIssues(old[0].maps), [`warning ${at(0)}`], 'a reader of the module refuses nothing');
  assert.deepEqual(whenMissingIssues([old[0].maps![0], { field: 'Titulo.pagadorId', from: '' }], old), [`warning ${at(0)}`, `error ${at(1)}`]);
  assert.deepEqual(whenMissingIssues([{ field: 'Titulo.details.valor', from: '' }], old), [`error ${at(0)}`]);
});

void test('normalize keeps whenMissing, and a row without it stays { field, from }', () => {
  const [found] = arrivalWith([{ field: 'Titulo.vencimento', from: '', whenMissing: HOW }, { field: 'Titulo.pagadorId', from: 'Tab.customerId', whenMissing: null }]);
  assert.deepEqual(normalizeNs5IntegrationPayload({ inbound: [found] }).inbound[0].maps, [
    { field: 'Titulo.vencimento', from: '', whenMissing: HOW },
    { field: 'Titulo.pagadorId', from: 'Tab.customerId' },
  ]);
});

function carriesIssues(carries: unknown, withPaths = true): string[] {
  const module = load('comandaRestaurante');
  const [first] = module.integration.outbound;
  assert.ok(first);
  const result = validateNs5Integration([], [{ ...first, carries } as Ns5IntegrationItem], [], {
    actors: [], entities: module.entities.map(entity => ({ entityId: entity.entityId })), registryModuleNames: [], sourcePrompt: '',
    ...(withPaths ? { maps: integrationMapsGateContext(module.entities, {}) } : {}),
  }, [], []);
  return result.issues.filter(issue => issue.code === 'NS5_INTEGRATION_CARRIES').map(issue => `${issue.severity} ${issue.path}`);
}

void test('the gate checks that carries lists fields of the record of on, and never an empty list', () => {
  assert.deepEqual(carriesIssues(undefined), []);
  assert.deepEqual(carriesIssues(['Tab.id', 'Tab.details.total']), []);
  assert.deepEqual(carriesIssues([]), ['error outbound[0].carries']);
  assert.deepEqual(carriesIssues(['Tab.id', 'Tab.noSuchField', 'TabItem.id']), ['error outbound[0].carries[1]', 'error outbound[0].carries[2]']);
  assert.deepEqual(carriesIssues(['Tab.noSuchField'], false), []);
  assert.deepEqual(carriesIssues(['TabItem.id'], false), ['error outbound[0].carries[0]']);
});

void test('normalize keeps carries, an empty list included, and a row without it has none', () => {
  const [first] = load('comandaRestaurante').integration.outbound;
  const read = (carries: unknown) => normalizeNs5IntegrationPayload({ outbound: [{ ...first, carries }] }).outbound[0];
  assert.deepEqual(read(['Tab.id', 'Tab.id']).carries, ['Tab.id']);
  assert.deepEqual(read([]).carries, []);
  assert.equal('carries' in read(undefined), false);
});

void test('the tool takes carries on an outbound row, optional, and the prompt says what it lists', () => {
  const schema = JSON.parse(readFileSync(path.join(HERE, '../../schemas/integration.schema.json'), 'utf8')) as {
    $defs: { outboundItem: { required: string[]; properties: { carries: { type: string; minItems: number } } } };
  };
  assert.equal(schema.$defs.outboundItem.required.includes('carries'), false);
  assert.equal(schema.$defs.outboundItem.properties.carries.minItems, 1);
  const prompt = readFileSync(path.join(HERE, 'prompt.md'), 'utf8');
  assert.match(prompt, /`carries` lists the fields of that record that another module may count on/);
  assert.doesNotMatch(prompt, /payload of an event is not declared/);
});

void test('the guide lists, after the required fields, the optional ones a person fills or reads', () => {
  const leaf = (title: string, extra: Record<string, unknown> = {}) => ({ type: 'string', title, ...extra });
  const entity = {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1', moduleName: 'buyer', entityId: 'Item', kind: 'table', title: 'Item', description: '',
    displayField: 'code', relationships: {}, capabilities: {}, rules: [],
    record: { fields: {
      id: leaf('Id'), code: leaf('Code', { required: true }), note: leaf('Note', { description: `  A   note ${'x'.repeat(200)}` }),
      stamp: leaf('Stamp', { filledBy: 'platform' }), number: leaf('Number', { filledBy: 'module' }), total: leaf('Total', { derived: true }),
      details: { type: 'object', title: 'Details', fields: { place: leaf('Place') } },
      summary: { type: 'object', title: 'Summary', derived: true, fields: { count: leaf('Count') } },
    } },
  } as unknown as Ns5OntologyAnyEntity;
  const guide = integrationMapsGuide({ entities: [entity], inboundWriters: ['Item'], interest: ['seller'], siblings: { seller: null } });
  assert.ok(guide);
  assert.deepEqual(guide.optional.map(item => item.field), ['Item.details.place', 'Item.note']);
  const lines = formatIntegrationMapsGuide(guide).split('\n');
  const at = lines.indexOf('Optional fields of the same entities (write a row only when the arrival brings the value and a person needs it to recognize the record or to act on it; never write whenMissing for these):');
  assert.ok(at > lines.indexOf('- Item.code'));
  assert.deepEqual(lines.slice(at + 1, at + 3), ['- Item.details.place', `- Item.note · ${`A note ${'x'.repeat(200)}`.slice(0, 160)}`]);
  assert.match(lines[at + 3], /^Records the siblings publish/);
  assert.equal(formatIntegrationMapsGuide({ ...guide, optional: [] }).includes('Optional fields'), false);
});

void test('the guide appears for an arrival whose entities have only optional fields, with (none) as the required part', () => {
  const leaf = (title: string) => ({ type: 'string', title });
  const entity = {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1', moduleName: 'buyer', entityId: 'Item', kind: 'table', title: 'Item', description: '',
    displayField: 'note', relationships: {}, capabilities: {}, rules: [], record: { fields: { id: leaf('Id'), note: leaf('Note') } },
  } as unknown as Ns5OntologyAnyEntity;
  const guide = integrationMapsGuide({ entities: [entity], inboundWriters: ['Item'], interest: ['seller'], siblings: { seller: null } });
  assert.ok(guide);
  assert.deepEqual(guide.needs, []);
  const lines = formatIntegrationMapsGuide(guide).split('\n');
  assert.deepEqual(lines.slice(1, 3), ['Required fields of the entities an arrival creates (`field`, exactly as listed):', '(none)']);
  assert.match(lines[3], /^Optional fields of the same entities \(/);
  assert.equal(lines[4], '- Item.note');
});

void test('a maps row of an optional field with an empty from is removed and recorded, and the gate does not complain', () => {
  const module = load('financeiro');
  const context = integrationMapsGateContext(module.entities, siblingsOf('financeiro'));
  const [optional] = context.optional.Titulo;
  assert.ok(optional);
  const [found] = arrivalWith([
    { field: optional, from: '' },
    { field: 'Titulo.vencimento', from: '', whenMissing: HOW },
    { field: 'Titulo.details.valor', from: 'Tab.details.total' },
  ]);
  const normalizations: Parameters<typeof dropEmptyOptionalMaps>[2] = [];
  const [kept] = dropEmptyOptionalMaps([found], new Set(context.optional.Titulo), normalizations);
  assert.deepEqual(kept.maps?.map(row => row.field), ['Titulo.vencimento', 'Titulo.details.valor']);
  assert.deepEqual(normalizations.map(item => [item.kind, item.inboundId, item.field]), [['dropEmptyOptionalMapsRow', 'comandaFechada', optional]]);
  // What a removed row said in whenMissing stays in the record.
  assert.equal('whenMissing' in normalizations[0], false);
  const said: Parameters<typeof dropEmptyOptionalMaps>[2] = [];
  dropEmptyOptionalMaps(arrivalWith([{ field: optional, from: '', whenMissing: HOW }]), new Set(context.optional.Titulo), said);
  assert.deepEqual(said[0].whenMissing, HOW);
  assert.match(said[0].detail, /It said whenMissing person: Someone completes it\./);
  // A required field stays, and so does a row the module already had; a maps left empty is no maps.
  const required = arrivalWith([{ field: 'Titulo.vencimento', from: '' }]);
  assert.equal(dropEmptyOptionalMaps(required, new Set(context.optional.Titulo), []), required);
  const old = arrivalWith([{ field: optional, from: '' }]);
  assert.equal(dropEmptyOptionalMaps(old, new Set(context.optional.Titulo), [], old), old);
  assert.equal('maps' in dropEmptyOptionalMaps(old, new Set(context.optional.Titulo), [])[0], false);
  // The gate says nothing about such a row, in generation too.
  const result = validateNs5Integration(old, [], [], {
    actors: [], entities: module.entities.map(entity => ({ entityId: entity.entityId })), registryModuleNames: Object.keys(siblingsOf('financeiro')),
    sourcePrompt: '', maps: context, whenMissing: { existing: [] },
  }, [], []);
  assert.deepEqual(result.issues.filter(issue => issue.code.startsWith('NS5_INTEGRATION_MAPS')), []);
});

