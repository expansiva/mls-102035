/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/gate40/integrationMaps.test.ts" enhancement="_blank" />

/**
 * l4_p4_284 s6: the integration edit of a New Release shows the two lists of the `maps` of an arrival from a sibling, and
 * gate40 checks the path of `maps` like the NS5 gate. The hooks run for real over a stubbed store holding the L4 of the
 * s1 fixtures (`solution/fixtures/integrationFit/`); no model is called.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { NRP_CANDIDATE_REL } from '/_102035_/l2/agentNewReleasePrompt/helpers/invocation.js';
import type { NrpModuleArtifacts } from '/_102035_/l2/agentNewReleasePrompt/helpers/compactIndex.js';
import { nrpIntegrationMapsSection, readNrpIntegrationMaps } from '/_102035_/l2/agentNewReleasePrompt/helpers/integrationMaps.js';
import { buildNrpRepairHumanPrompt } from '/_102035_/l2/agentNewReleasePrompt/helpers/releaseGate.js';
import {
  NRP_INTEGRATION_SHAPE,
  beforeNrpEditStep,
  buildNrpEditHumanPrompt,
  createEdit30Step,
} from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import { beforeNrpGateStep, createGate40Step, type NrpGateCursor } from '/_102035_/l2/agentNewReleasePrompt/steps/gate40/gate40.js';
import type { NrpArtifactKind, NrpTriage } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';
import type { NrpWritePayload } from '/_102035_/l2/agentNewReleasePrompt/steps/write50/write50.js';
import { setModuleRoot } from '/_102035_/l2/solution/fs.js';
import { NS5_FINALIZE_INTEGRATION_FIT } from '/_102035_/l2/solution/gates/finalize80/contracts.js';
import type { IntegrationFitModule } from '/_102035_/l2/solution/integrationFit.js';
import type { Ns5IntegrationArtifact, Ns5IntegrationItem } from '/_102035_/l2/solution/types.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const MODULES = [
  'comandaRestaurante', 'compras', 'conteudo', 'controleEstoque', 'financeiro', 'mensalidadesAcademia', 'ordenServicio', 'repoHost',
] as const;
type ModuleName = typeof MODULES[number];
const PROJECT = 102035;
const REQUEST = 'Say where each field of the arrivals comes from.';
const SECTION = '## Maps of sibling arrivals';

function load(name: ModuleName): IntegrationFitModule {
  const file = JSON.parse(readFileSync(join(HERE, '../../../solution/fixtures/integrationFit', `${name}.json`), 'utf8'));
  return { integration: file.integration, entities: file.entities };
}

type Info = { project: number; level: number; folder: string; shortName: string; extension: string };
type Stored = { status: string; getValueInfo: () => Promise<{ content: string }>; getContent: () => Promise<string> };

const defs = (name: string, value: unknown) => `export const ${name} = ${JSON.stringify(value)} as const;\n`;

/**
 * The L4 of every fixture module on a stubbed store, plus the candidate copy of `candidate` (the New Release root).
 * `integration` replaces the integration file of the candidate: the base the edit starts from.
 */
function installDisk(candidate: ModuleName, integration?: Ns5IntegrationArtifact, writerInbound: readonly string[] = []): void {
  const files: Record<string, Stored> = {};
  const keyOf = (info: Info) => [info.project, info.level, info.folder, info.shortName, info.extension].join('|');
  mls.actualProject = PROJECT;
  mls.stor.getKeyToFile = keyOf as typeof mls.stor.getKeyToFile;
  mls.stor.files = files as unknown as typeof mls.stor.files;
  const put = (folder: string, shortName: string, content: string) => {
    const info: Info = { project: PROJECT, level: 4, folder, shortName, extension: '.defs.ts' };
    files[keyOf(info)] = { status: 'unchanged', getValueInfo: async () => ({ content }), getContent: async () => content };
  };
  put('organization', 'registry', defs('registry', {
    schemaVersion: 'fixture', level1SchemaVersion: 'fixture', modules: MODULES.map(moduleName => ({ moduleName, roles: [], entities: [], events: [] })),
  }));
  const write = (root: string, name: ModuleName, replaced?: Ns5IntegrationArtifact, inbound: readonly string[] = []) => {
    const module = load(name);
    put(root, 'integration', defs('integration', replaced || module.integration));
    put(`${root}/ontology`, 'index', defs('index', { schemaVersion: 'fixture', entities: module.entities.map(entity => entity.entityId) }));
    for (const entity of module.entities) {
      // The candidate is read by the whole gate, whose finalize80 expects the lists a real entity carries.
      const body = replaced ? { rules: [], ...entity, ...(inbound.includes(entity.entityId) ? { writer: 'inbound' } : {}) } : entity;
      put(`${root}/ontology`, entity.entityId, defs('entity', body));
    }
  };
  for (const name of MODULES) write(name, name);
  const root = `${candidate}/${NRP_CANDIDATE_REL}`;
  write(root, candidate, integration || load(candidate).integration, writerInbound);
  put(root, 'module', defs('module', { schemaVersion: 'fixture', moduleName: candidate, sourcePrompt: '', userLanguage: 'en' }));
  put(`${root}/journeys`, 'index', defs('index', { journeys: [] }));
  put(root, 'rules', defs('rules', { schemaVersion: '2026-09-16-ns5-rules-v2', moduleName: candidate, rules: {} }));
  put(root, 'workflows', defs('workflows', { processes: [] }));
  put(root, 'access', defs('access', { schemaVersion: '2026-09-12-ns5-access-v3', moduleName: candidate, actors: [], grants: [] }));
  for (const name of MODULES) setModuleRoot(name, null);
}

function withoutMaps(integration: Ns5IntegrationArtifact): Ns5IntegrationArtifact {
  return { ...integration, inbound: integration.inbound.map(({ maps: _maps, ...rest }) => rest as Ns5IntegrationItem) };
}

/** The financeiro integration with the `from` or the `field` of one row replaced. */
function edited(change: { id: string; field: string; set: { field?: string; from?: string } }): Ns5IntegrationArtifact {
  const { integration } = load('financeiro');
  return {
    ...integration,
    inbound: integration.inbound.map(item => (item.id !== change.id ? item : {
      ...item,
      maps: (item.maps || []).map(row => (row.field === change.field ? { ...row, ...change.set } : row)),
    })),
  };
}

function triageOf(artifacts: NrpArtifactKind[]): NrpTriage {
  return {
    valid: true, reason: null, clarification: null, artifacts, targets: [], intent: REQUEST,
    mechanical: [], mechanicalOnly: false, assumptions: [], l3Notice: null,
  };
}

/** What the model of today writes on a row it adds with an empty `from`. */
function answered(integration: Ns5IntegrationArtifact): Ns5IntegrationArtifact {
  return {
    ...integration,
    inbound: integration.inbound.map(item => (item.maps ? {
      ...item,
      maps: item.maps.map(row => (row.from ? row : { ...row, whenMissing: { source: 'person' as const, how: 'Someone completes it.' } })),
    } : item)),
  };
}

function cursorOf(moduleName: ModuleName, artifacts: NrpArtifactKind[], integration?: Ns5IntegrationArtifact): NrpGateCursor {
  return {
    moduleName,
    request: REQUEST,
    triage: triageOf(artifacts),
    applied: integration
      ? [{ mode: 'model', kind: 'integration', artifact: { files: [{ id: 'integration', artifact: answered(integration) }] } }]
      : [],
    repaired: [],
    modelCalls: 0,
  };
}

const PARENT = { type: 'agent', stepId: 1, status: 'running', nextSteps: [] } as unknown as mls.msg.AIAgentStep;
const CONTEXT = { message: { orderAt: '1', threadId: 'maps' }, task: { PK: 'maps' } } as unknown as mls.msg.ExecutionContext;

async function gate(cursor: NrpGateCursor): Promise<mls.msg.AgentIntent[]> {
  return beforeNrpGateStep(CONTEXT, PARENT, createGate40Step(cursor), 1);
}

function promptOf(intents: mls.msg.AgentIntent[]): string {
  const ready = intents.find((intent): intent is mls.msg.AgentIntentPromptReady => intent.type === 'prompt_ready');
  const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.ok(ready, `the round asks for a repair: ${status?.traceMsg || ''}`);
  return ready.humanPrompt || '';
}

function writeOf(intents: mls.msg.AgentIntent[]): NrpWritePayload {
  const add = intents.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.ok(add, `a step was added: ${status?.traceMsg || ''}`);
  const step = add.step as mls.msg.AIAgentStep;
  assert.equal(step.planning?.planId, 'write50', status?.traceMsg || '');
  return (JSON.parse(String(step.prompt)) as { nrpWrite: NrpWritePayload }).nrpWrite;
}

async function editPrompt(moduleName: ModuleName, kind: NrpArtifactKind, request = REQUEST): Promise<string> {
  const step = createEdit30Step(moduleName, request, { mode: 'model', kind, triage: triageOf([kind]), rest: [], applied: [] });
  const intents = await beforeNrpEditStep(CONTEXT, PARENT, step, 1);
  return promptOf(intents);
}

const NEEDS = ['Titulo.details.valor', 'Titulo.origem', 'Titulo.pagadorId', 'Titulo.vencimento'];

void test('the integration edit of a module with arrivals from siblings shows both lists, and the shape sentence stays before them', async () => {
  installDisk('financeiro', withoutMaps(load('financeiro').integration));
  const human = await editPrompt('financeiro', 'integration');
  assert.ok(human.includes(SECTION));
  assert.ok(human.indexOf(NRP_INTEGRATION_SHAPE) < human.indexOf(SECTION));
  assert.ok(human.indexOf(SECTION) < human.indexOf('Files:\n'));
  const lines = human.slice(human.indexOf(SECTION)).split('\n');
  const fieldsOf = (part: string[]) => part.filter(line => /^- [A-Z][A-Za-z]*\.\S+( ·|$)/u.test(line) && !line.includes('record')).map(line => line.slice(2).split(' ')[0]);
  const at = lines.findIndex(line => line.startsWith('Optional fields of the same entities ('));
  assert.ok(at > 0);
  assert.deepEqual(fieldsOf(lines.slice(0, at)), NEEDS, 'the required fields the arrival fills; a role gives none (no Pagador.*)');
  assert.deepEqual(fieldsOf(lines.slice(at)), ['Titulo.details.descricao'], 'optional, and neither derived nor system-filled');
  assert.ok(lines.some(line => line.startsWith('- comandaRestaurante.comandaFechada · record ')));
  assert.ok(lines.some(line => line.startsWith('  paths: ') && line.includes('Tab.details.total')));
  assert.ok(lines.some(line => line.startsWith('  paths: ') && line.includes('MonthlyFee.details.value')));
  assert.ok(lines.includes('`from` is empty when the producer has no such data; never invent.'));
});

void test('the edit of the other kinds never shows the lists', async () => {
  installDisk('financeiro', withoutMaps(load('financeiro').integration));
  assert.equal((await editPrompt('financeiro', 'rules')).includes(SECTION), false);
  assert.equal((await editPrompt('financeiro', 'access')).includes(SECTION), false);
});

void test('a module with no arrival from a sibling of interest gets the prompt of before, byte for byte, and reads no sibling', async () => {
  installDisk('comandaRestaurante');
  const hook = await editPrompt('comandaRestaurante', 'integration');
  const files = [{ id: 'integration', artifact: load('comandaRestaurante').integration }];
  const before = buildNrpEditHumanPrompt(REQUEST, triageOf(['integration']), 'integration', files, [], [], [], null, null, '', 'en');
  assert.equal(hook, before);
  assert.equal(hook.includes(SECTION), false);
  assert.equal(buildNrpEditHumanPrompt(REQUEST, triageOf(['integration']), 'integration', files, [], [], [], null, null, '', 'en'), before);
  const read = await readNrpIntegrationMaps('comandaRestaurante', REQUEST, [{ integration: load('comandaRestaurante').integration, entities: load('comandaRestaurante').entities } as unknown as NrpModuleArtifacts]);
  assert.deepEqual(read.siblings, {});
  assert.equal(read.registry.includes('financeiro') && !read.registry.includes('comandaRestaurante'), true);
});

void test('a request that names a sibling brings the lists to a module that has no arrival from it yet', async () => {
  const { integration } = load('financeiro');
  installDisk('financeiro', { ...integration, inbound: [] }, ['Titulo']);
  assert.equal((await editPrompt('financeiro', 'integration', 'Nothing here.')).includes(SECTION), false);
  const human = await editPrompt('financeiro', 'integration', 'Receive the comanda fechada that comandaRestaurante publishes.');
  assert.ok(human.includes(SECTION));
  assert.ok(human.includes('- comandaRestaurante.comandaFechada · record Tab'));
});

void test('the builders add the section only for the integration kind, and nothing when it is empty', () => {
  const section = `${SECTION} (x)\nlist`;
  const edit = buildNrpEditHumanPrompt('r', triageOf(['integration']), 'integration', [{ id: 'integration', artifact: {} }], [], [], [], null, null, section);
  assert.ok(edit.includes(`${NRP_INTEGRATION_SHAPE}\n\n${section}`));
  assert.equal(buildNrpEditHumanPrompt('r', triageOf(['rules']), 'rules', [{ id: 'rules', artifact: {} }], [], [], [], null, null, section).includes(SECTION), false);
  const issue = { kind: 'integration' as const, code: 'NS5_INTEGRATION_MAPS_FROM', path: 'inbound[0].maps[0].from', message: 'm' };
  const catalog = [{ id: 'integration', artifact: {} }];
  const repair = buildNrpRepairHumanPrompt('r', 'integration', [issue], catalog, ['integration'], null, [], [], section);
  assert.ok(repair.includes(section));
  assert.ok(repair.indexOf(section) < repair.indexOf('Files:\n'));
  assert.equal(buildNrpRepairHumanPrompt('r', 'integration', [issue], catalog, ['integration'], null, [], [], ''), buildNrpRepairHumanPrompt('r', 'integration', [issue], catalog, ['integration']));
  const other = { ...issue, kind: 'rules' as const };
  assert.equal(buildNrpRepairHumanPrompt('r', 'rules', [other], catalog, [], null, [], [], section).includes(SECTION), false);
});

void test('a from that the producer does not publish is refused: a fresh NS5_INTEGRATION_MAPS_FROM, a repair of the integration file, and the repair prompt shows the lists', async () => {
  installDisk('financeiro', withoutMaps(load('financeiro').integration));
  const bad = edited({ id: 'comandaFechada', field: 'Titulo.details.valor', set: { from: 'Comanda.total' } });
  const human = promptOf(await gate(cursorOf('financeiro', ['integration'], bad)));
  const index = bad.inbound[0].maps?.findIndex(row => row.field === 'Titulo.details.valor');
  assert.match(human, new RegExp(`NS5_INTEGRATION_MAPS_FROM file: integration pointer: /inbound/0/maps/${index}/from: maps from Comanda\\.total is not a path of the record that comandaRestaurante publishes in comandaFechada`));
  assert.match(human, /^Kind: integration/u);
  assert.ok(human.includes(SECTION));
  assert.ok(human.includes('  paths: ') && human.includes('Tab.details.total'));
  for (const field of NEEDS) assert.ok(human.includes(`- ${field}`), field);
});

void test('a field that is not a path of an entity of the module is refused with NS5_INTEGRATION_MAPS_FIELD', async () => {
  installDisk('financeiro', withoutMaps(load('financeiro').integration));
  const bad = edited({ id: 'comandaFechada', field: 'Titulo.details.valor', set: { field: 'Titulo.nope' } });
  const index = bad.inbound[0].maps?.findIndex(row => row.field === 'Titulo.nope');
  const human = promptOf(await gate(cursorOf('financeiro', ['integration'], bad)));
  assert.match(human, new RegExp(`NS5_INTEGRATION_MAPS_FIELD file: integration pointer: /inbound/0/maps/${index}/field: maps field Titulo\\.nope is not a path of Titulo\\.`));
  assert.ok(human.includes(SECTION));
});

void test('the hand-written maps pass with no issue, and the fit with pending needs is not an issue: the gate writes, with the fit apart', async () => {
  installDisk('financeiro', withoutMaps(load('financeiro').integration));
  const write = writeOf(await gate(cursorOf('financeiro', ['integration'], load('financeiro').integration)));
  assert.deepEqual(write.issues.filter(issue => !issue.baseline), []);
  assert.equal(write.issues.some(issue => issue.code.startsWith('NS5_INTEGRATION_MAPS') || issue.code === NS5_FINALIZE_INTEGRATION_FIT), false);
  assert.ok(write.integrationFit && write.integrationFit.warnings.length > 0, 'the fit has pending needs and reports them as warnings');
  assert.ok(write.integrationFit.warnings.every(warning => warning.code === NS5_FINALIZE_INTEGRATION_FIT));
});

void test('a bad path already in the module before the edit is a baseline, not a fresh issue', async () => {
  const bad = edited({ id: 'comandaFechada', field: 'Titulo.details.valor', set: { from: 'Comanda.total' } });
  installDisk('financeiro', bad);
  const write = writeOf(await gate(cursorOf('financeiro', ['integration'], bad)));
  assert.deepEqual(write.issues.filter(issue => !issue.baseline), []);
  assert.ok(write.issues.some(issue => issue.code === 'NS5_INTEGRATION_MAPS_FROM' && issue.baseline === true));
});

void test('only the edit of the integration file runs the path check: another kind keeps the form check alone', async () => {
  installDisk('financeiro', withoutMaps(load('financeiro').integration));
  const bad = edited({ id: 'comandaFechada', field: 'Titulo.details.valor', set: { from: 'Comanda.total' } });
  const write = writeOf(await gate(cursorOf('financeiro', ['rules'], bad)));
  assert.equal(write.issues.some(issue => issue.code === 'NS5_INTEGRATION_MAPS_FROM'), false);
});

void test('a second round: the maps repaired by the model pass, the wrong first edit stays in the history only', async () => {
  installDisk('financeiro', withoutMaps(load('financeiro').integration));
  const wrong = edited({ id: 'comandaFechada', field: 'Titulo.details.valor', set: { from: 'Comanda.total' } });
  const cursor = cursorOf('financeiro', ['integration'], wrong);
  cursor.applied.push({ mode: 'model', kind: 'integration', artifact: { files: [{ id: 'integration', artifact: answered(load('financeiro').integration) }] } });
  const write = writeOf(await gate(cursor));
  assert.deepEqual(write.issues.filter(issue => !issue.baseline), []);
});

void test('the section of the helper is empty with nothing read, and for a module without a sibling of interest', () => {
  const artifacts = { entities: load('financeiro').entities, integration: load('financeiro').integration } as unknown as Parameters<typeof nrpIntegrationMapsSection>[0];
  assert.equal(nrpIntegrationMapsSection(artifacts, REQUEST, undefined), '');
  assert.equal(nrpIntegrationMapsSection(artifacts, REQUEST, { registry: [], siblings: {} }), '');
  assert.equal(nrpIntegrationMapsSection(artifacts, REQUEST, { registry: ['comandaRestaurante'], siblings: {} }), '', 'nothing read: no record to list, so no section is the safe answer');
});

/** The controleEstoque integration with `id` and `version` rows added to the arrival, as the model did in the second measurement. */
function stockWithSystemRows(): Ns5IntegrationArtifact {
  const { integration } = load('controleEstoque');
  return {
    ...integration,
    inbound: integration.inbound.map(item => ({
      ...item,
      maps: [
        { field: 'StockMovement.id', from: 'Recebimento.id' },
        { field: 'StockMovement.version', from: 'Recebimento.version' },
        ...(item.maps || []),
      ],
    })),
  };
}

void test('a maps row of id or version is refused: a fresh NS5_INTEGRATION_MAPS_FIELD, a repair of the integration file, and the repair prompt shows the lists', async () => {
  installDisk('controleEstoque', withoutMaps(load('controleEstoque').integration), ['StockMovement']);
  const human = promptOf(await gate(cursorOf('controleEstoque', ['integration'], stockWithSystemRows())));
  assert.match(human, /^Kind: integration/u);
  for (const index of [0, 1]) {
    assert.match(human, new RegExp(`NS5_INTEGRATION_MAPS_FIELD file: integration pointer: /inbound/0/maps/${index}/field: maps field StockMovement\\.(id|version) is not a field of this arrival: id, version, derived, filledBy \\(platform or module\\) and role fields are filled by the platform`));
  }
  assert.equal((human.match(/NS5_INTEGRATION_MAPS_FIELD/g) || []).length, 2, 'only the two system rows');
  assert.ok(human.includes(SECTION));
  assert.ok(human.includes('- StockMovement.details.quantity'));
  assert.ok(human.includes('Recebimento.details.quantidadeRecebida'));
});

void test('the hand-written maps of controleEstoque pass with no fresh issue, and a field that is derived, filledBy system or of a role is refused at gate40', async () => {
  installDisk('controleEstoque', withoutMaps(load('controleEstoque').integration), ['StockMovement']);
  const write = writeOf(await gate(cursorOf('controleEstoque', ['integration'], load('controleEstoque').integration)));
  assert.deepEqual(write.issues.filter(issue => !issue.baseline), []);
  assert.equal(write.issues.some(issue => issue.code.startsWith('NS5_INTEGRATION_MAPS')), false);

  installDisk('financeiro', withoutMaps(load('financeiro').integration));
  for (const field of ['Titulo.numero', 'Titulo.details.saldo', 'Pagador.details.identification.name']) {
    const bad = edited({ id: 'comandaFechada', field: 'Titulo.details.valor', set: { field } });
    const human = promptOf(await gate(cursorOf('financeiro', ['integration'], bad)));
    assert.match(human, new RegExp(`NS5_INTEGRATION_MAPS_FIELD file: integration pointer: /inbound/0/maps/\\d+/field: maps field ${field.replace(/\./g, '\\.')} is not a field of this arrival`), field);
  }
});

void test('a system row already in the module before the edit is a baseline, and the other kinds keep the form check alone', async () => {
  const bad = stockWithSystemRows();
  installDisk('controleEstoque', bad, ['StockMovement']);
  const write = writeOf(await gate(cursorOf('controleEstoque', ['integration'], bad)));
  assert.deepEqual(write.issues.filter(issue => !issue.baseline), []);
  assert.ok(write.issues.some(issue => issue.code === 'NS5_INTEGRATION_MAPS_FIELD' && issue.baseline === true));

  installDisk('controleEstoque', withoutMaps(load('controleEstoque').integration), ['StockMovement']);
  const other = writeOf(await gate(cursorOf('controleEstoque', ['rules'], bad)));
  assert.equal(other.issues.some(issue => issue.code === 'NS5_INTEGRATION_MAPS_FIELD'), false);
});

void test('a row the release adds with an empty from and no whenMissing is refused; the ones the module already had are not', async () => {
  const { integration } = load('financeiro');
  installDisk('financeiro', withoutMaps(integration));
  const added = cursorOf('financeiro', ['integration']);
  added.applied.push({ mode: 'model', kind: 'integration', artifact: { files: [{ id: 'integration', artifact: integration }] } });
  const human = promptOf(await gate(added));
  assert.match(human, /NS5_INTEGRATION_MAPS_WHEN_MISSING file: integration pointer: \/inbound\/0\/maps\/\d+\/whenMissing: maps field Titulo\.\w+ has an empty from and no whenMissing/u);

  installDisk('financeiro', integration);
  const kept = cursorOf('financeiro', ['integration']);
  kept.applied.push({ mode: 'model', kind: 'integration', artifact: { files: [{ id: 'integration', artifact: integration }] } });
  const write = writeOf(await gate(kept));
  assert.deepEqual(write.issues.filter(issue => !issue.baseline), []);
  assert.equal(write.issues.some(issue => issue.code === 'NS5_INTEGRATION_MAPS_WHEN_MISSING'), false, 'a warning is not an issue of the gate');
});

void test('a row the release adds on an optional field with an empty from is removed, noted, and costs no repair', async () => {
  const { integration } = load('financeiro');
  installDisk('financeiro', withoutMaps(integration));
  const added = answered(integration);
  const optionalRow = { field: 'Titulo.details.descricao', from: '', whenMissing: { source: 'fixed' as const, how: 'Always the same text.' } };
  const edit: Ns5IntegrationArtifact = {
    ...added,
    inbound: added.inbound.map(item => (item.id === 'comandaFechada' ? { ...item, maps: [...(item.maps || []), optionalRow] } : item)),
  };
  const cursor = cursorOf('financeiro', ['integration']);
  cursor.applied.push({ mode: 'model', kind: 'integration', artifact: { files: [{ id: 'integration', artifact: edit }] } });
  const write = writeOf(await gate(cursor));
  assert.deepEqual(write.issues.filter(issue => !issue.baseline), []);
  const written = write.artifacts.integration.inbound.find(item => item.id === 'comandaFechada');
  assert.equal(written?.maps?.some(row => row.field === optionalRow.field), false);
  assert.equal(written?.maps?.length, added.inbound.find(item => item.id === 'comandaFechada')?.maps?.length);
  assert.ok(write.notes?.some(note => note.includes('Titulo.details.descricao') && note.includes('comandaFechada') && note.includes('fixed: Always the same text.')), String(write.notes));
});

void test('l4_p4_427: a short path the edit wrote in carries or maps is completed, as integration70 does', async () => {
  installDisk('financeiro');
  const change = edited({ id: 'comandaFechada', field: 'Titulo.details.valor', set: { field: 'Titulo.valor' } });
  const written: Ns5IntegrationArtifact = {
    ...change,
    outbound: [{ id: 'tituloAberto', kind: 'event', to: 'any', event: 'tituloAberto', on: 'Titulo.create', carries: ['Titulo.id', 'Titulo.valor'], entityRefs: ['Titulo'], description: 'x' }],
  };
  const payload = writeOf(await gate(cursorOf('financeiro', ['integration'], written)));
  const integration = payload.artifacts.integration as Ns5IntegrationArtifact;
  assert.deepEqual(integration.outbound[0].carries, ['Titulo.id', 'Titulo.details.valor']);
  const fields = integration.inbound.find(item => item.id === 'comandaFechada')?.maps?.map(row => row.field) || [];
  assert.ok(fields.includes('Titulo.details.valor') && !fields.includes('Titulo.valor'));
});
