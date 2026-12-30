/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/write50/write50.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractNs4ClassicJsonObject } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';
import type { NrpModuleArtifacts } from '/_102035_/l2/agentNewReleasePrompt/helpers/compactIndex.js';
import type { NrpWritePayload } from '/_102035_/l2/agentNewReleasePrompt/steps/write50/write50.js';
import { persistNrp, persistNrpWithChange, defsSourceFromSibling, nrpDefsRoundTripError, nrpFileStates, nrpPendingTextMarks, nrpReport, replaceDefsJsonLiteral, changedNrpPaths, candidateRelative, operationStamp, type NrpOperationRecord } from '/_102035_/l2/agentNewReleasePrompt/steps/write50/write50.js';
import { parseNrpInvocation, serializeNrpInvocation } from '/_102035_/l2/agentNewReleasePrompt/helpers/invocation.js';
import { buildImproveRequest } from '/_102035_/l2/solution/improve/request.js';
import { emptyImproveArtifact } from '/_102035_/l2/solution/improve/model.js';
import { setModuleRoot, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import type { Ns5ModuleArtifact } from '/_102035_/l2/solution/types.js';
import { L4_REVISION_SCHEMA, originalL4FileInfo, promoteL4Revision, readSealedL4Candidate, sealL4Revision } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { readReviewEntrySnapshot } from '/_102035_/l2/agentReviewSolution/helpers/entrySnapshot.js';
import { sealModuleLayers } from '/_102035_/l2/solution/candidate/moduleLayers.js';
import { tobeArtifactFileInfo, type Ns5TobeArtifactPath } from '/_102035_/l2/solution/candidate/tobePaths.js';

const TAREFA = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../solution/fixtures/finalize80/tarefas/ontology/Tarefa.defs.ts',
);

void test('p4_81 s3 lists each written file as added, changed or removed', () => {
  assert.deepEqual(nrpFileStates(
    [{ path: 'journeys/criarTarefa.defs.ts', existed: true }, { path: 'journeys/nova.defs.ts', existed: false }],
    ['journeys/antiga.defs.ts'],
  ), [
    { path: 'journeys/criarTarefa.defs.ts', state: 'changed' },
    { path: 'journeys/nova.defs.ts', state: 'added' },
    { path: 'journeys/antiga.defs.ts', state: 'removed' },
  ]);
});

void test('a field change rewrites one defs file and only that field line', () => {
  const source = readFileSync(TAREFA, 'utf8');
  const entity = JSON.parse(extractNs4ClassicJsonObject(source)) as {
    entityId: string;
    record: { fields: { prioridade: { required: boolean } } };
  };
  const before = { entities: [entity], ontologyIndex: { entities: [{ entityId: 'Tarefa' }] } } as unknown as NrpModuleArtifacts;
  const nextEntity = JSON.parse(JSON.stringify(entity)) as typeof entity;
  nextEntity.record.fields.prioridade.required = false;
  const after = { entities: [nextEntity], ontologyIndex: before.ontologyIndex } as unknown as NrpModuleArtifacts;
  assert.deepEqual(changedNrpPaths(before, after), ['ontology/Tarefa.defs.ts']);
  const patched = replaceDefsJsonLiteral(source, nextEntity);
  assert.match(patched, /fileReference="_102035_\/l2\/solution\/fixtures\/finalize80\/tarefas\/ontology\/Tarefa\.defs\.ts"/);
  assert.match(patched, /export const tarefasEntityTarefa/);
  const beforeLines = source.split('\n');
  const afterLines = patched.split('\n');
  const changed = afterLines.filter((line, index) => line !== beforeLines[index]);
  assert.deepEqual(changed, ['        "required": false,']);
  const report = nrpReport({
    moduleName: 'tarefas', project: 1, request: 'Make priority optional.',
    triage: { valid: true, reason: null, clarification: null, artifacts: ['ontology'], targets: ['Tarefa'], intent: 'Optional.', mechanical: [], mechanicalOnly: false, assumptions: [] },
    artifacts: after, applied: [], issues: [], allowWrite: true, modelCalls: 2,
  }, { written: true, reason: null, files: ['ontology/Tarefa.defs.ts'] });
  assert.equal(report.calls, 2);
  assert.equal(report.costUsd, null);
  const checks = report.checks as Array<{ kind: string; result: string }>;
  assert.equal(checks.some(row => row.kind === 'rules' && row.result === 'passed'), true);
  assert.equal(nrpDefsRoundTripError(patched, nextEntity), null);
});

void test('rewritten defs text matches the gated value for remove, replace and a new file', () => {
  const source = readFileSync(TAREFA, 'utf8');
  const entity = JSON.parse(extractNs4ClassicJsonObject(source)) as {
    record: { fields: { details: { fields: Record<string, unknown> }; prioridade: { values: unknown[] } } };
    lifecycleStates: unknown[];
  };
  const droppedField = JSON.parse(JSON.stringify(entity)) as typeof entity;
  delete droppedField.record.fields.details.fields.checklist;
  const fieldText = replaceDefsJsonLiteral(source, droppedField);
  assert.equal(fieldText.includes('undefined'), false);
  assert.equal(fieldText.includes('"checklist"'), false);
  assert.equal(nrpDefsRoundTripError(fieldText, droppedField), null);

  const droppedItem = JSON.parse(JSON.stringify(entity)) as typeof entity;
  droppedItem.lifecycleStates = droppedItem.lifecycleStates.slice(1);
  const listText = replaceDefsJsonLiteral(source, droppedItem);
  assert.equal(nrpDefsRoundTripError(listText, droppedItem), null);

  const changed = JSON.parse(JSON.stringify(entity)) as typeof entity;
  changed.record.fields.prioridade.values = changed.record.fields.prioridade.values.slice(0, 2);
  const valueText = replaceDefsJsonLiteral(source, changed);
  assert.equal(nrpDefsRoundTripError(valueText, changed), null);

  const created = defsSourceFromSibling(source, 'Tarefa', 'Nota', { ...droppedField, entityId: 'Nota' });
  assert.equal(nrpDefsRoundTripError(created, { ...droppedField, entityId: 'Nota' }), null);

  const report = nrpReport({
    moduleName: 'tarefas', project: 1, request: 'Drop labels.',
    triage: {
      valid: true, reason: null, clarification: null, artifacts: ['ontology'], targets: ['Tarefa'],
      intent: 'Remove the field.', mechanicalOnly: true, assumptions: [],
      mechanical: [{ op: 'remove', targetId: 'Tarefa', fieldId: 'details.etiquetas', value: '' }],
    },
    artifacts: {
      module: { sourcePrompt: 'A entidade Tarefa usa etiquetas no detalhe.' },
    } as unknown as NrpModuleArtifacts,
    applied: [], issues: [], allowWrite: true, modelCalls: 1,
  }, { written: true, reason: null, files: [] });
  const notEdited = report.notEdited as Array<{ kind: string; term: string; note: string }>;
  assert.equal(notEdited.length, 1);
  assert.equal(notEdited[0].kind, 'module');
  assert.equal(notEdited[0].term, 'etiquetas');
  assert.equal(notEdited[0].note, 'não editado');
});

void test('removing a details field touches only that field line, and a leftover citation is pending', () => {
  const source = readFileSync(TAREFA, 'utf8');
  const needle = '          "descricao": { "type": "text", "title": "Descrição" },\n';
  const planted = source.replace(needle, `${needle}          "etiquetas": { "type": "text", "title": "Etiquetas" },\n`);
  const entity = JSON.parse(extractNs4ClassicJsonObject(planted)) as {
    record: { fields: { details: { fields: Record<string, unknown> } } };
    lifecycleStates: Array<{ state: string }>;
  };
  delete entity.record.fields.details.fields.etiquetas;
  const patched = replaceDefsJsonLiteral(planted, entity);
  assert.equal(patched, planted.replace('          "etiquetas": { "type": "text", "title": "Etiquetas" },\n', ''));
  assert.equal(nrpDefsRoundTripError(patched, entity), null);

  const droppedState = JSON.parse(JSON.stringify(entity)) as typeof entity;
  droppedState.lifecycleStates = droppedState.lifecycleStates.filter(state => state.state !== 'emAndamento');
  const listText = replaceDefsJsonLiteral(patched, droppedState);
  assert.match(listText, /"state": "aFazer"/);
  assert.match(listText, /"state": "emRevisao"/);
  assert.equal(listText.includes('"state": "emAndamento"'), false);
  assert.equal(listText.includes('{"state":"aFazer"'), false);
  assert.equal(nrpDefsRoundTripError(listText, droppedState), null);

  const pending = nrpPendingTextMarks({
    entities: [],
    journeys: [{ journeyId: 'criarTarefa', business: { steps: [{ entity: 'Tarefa', description: 'Grava a tarefa com etiquetas.' }] } }],
  } as unknown as NrpModuleArtifacts, {
    valid: true, reason: null, clarification: null, artifacts: ['ontology', 'journeys'], targets: ['Tarefa'],
    intent: 'Drop labels.', mechanicalOnly: false, assumptions: [],
    mechanical: [{ op: 'remove', targetId: 'Tarefa', fieldId: 'details.etiquetas', value: '' }],
  });
  assert.equal(pending.length, 1);
  assert.equal(pending[0].file, 'criarTarefa');
  assert.equal(pending[0].term, 'etiquetas');
  const report = nrpReport({
    moduleName: 'tarefas', project: 1, request: 'Drop labels.',
    triage: {
      valid: true, reason: null, clarification: null, artifacts: ['journeys'], targets: ['Tarefa'],
      intent: 'Drop labels.', mechanicalOnly: false, assumptions: [],
      mechanical: [{ op: 'remove', targetId: 'Tarefa', fieldId: 'details.etiquetas', value: '' }],
    },
    artifacts: {
      journeys: [{ journeyId: 'criarTarefa', business: { steps: [{ entity: 'Tarefa', description: 'Grava a tarefa com etiquetas.' }] } }],
    } as unknown as NrpModuleArtifacts,
    applied: [{ mode: 'model', kind: 'journeys', artifact: { files: [] } }],
    issues: [], allowWrite: true, modelCalls: 2,
  }, { written: true, reason: null, files: [] });
  assert.equal((report.pendingTextMarks as unknown[]).length, 1);
});

void test('a set that adds one workflow task rewrites only the new lines', () => {
  const source = readFileSync(join(dirname(TAREFA), '../workflows.defs.ts'), 'utf8');
  const workflows = JSON.parse(extractNs4ClassicJsonObject(source)) as {
    processes: Array<{ processId: string; tasks: Array<Record<string, unknown>> }>;
  };
  const next = JSON.parse(JSON.stringify(workflows)) as typeof workflows;
  const cycle = next.processes.find(process => process.processId === 'cicloTarefa');
  if (!cycle) throw new Error('cicloTarefa is missing from the tarefas fixture.');
  cycle.tasks.push({
    taskId: 'avisarCriador',
    kind: 'alert',
    actorRef: 'membro',
    next: [],
    description: 'Avisa quem criou a tarefa.',
  });
  const patched = replaceDefsJsonLiteral(source, next);
  const inserted = [
    ',',
    '        {',
    '          "taskId": "avisarCriador",',
    '          "kind": "alert",',
    '          "actorRef": "membro",',
    '          "next": [],',
    '          "description": "Avisa quem criou a tarefa."',
    '        }',
  ].join('\n');
  assert.equal(patched.includes(inserted), true);
  assert.equal(patched.replace(inserted, ''), source);
  assert.equal(nrpDefsRoundTripError(patched, next), null);
});

void test('an add keeps the rest of the file and the report names every written kind once', () => {
  const source = readFileSync(TAREFA, 'utf8');
  const entity = JSON.parse(extractNs4ClassicJsonObject(source)) as {
    record: { fields: { prioridade: { values: Array<{ value: string; title: string }>; default?: string } } };
  };
  const withValue = JSON.parse(JSON.stringify(entity)) as typeof entity;
  withValue.record.fields.prioridade.values.push({ value: 'urgente', title: 'Urgente' });
  const valueText = replaceDefsJsonLiteral(source, withValue);
  assert.equal(
    valueText.replace(
      /,\n          \{\n            "value": "urgente",\n            "title": "Urgente"\n          \}/u,
      '',
    ),
    source,
  );
  const valueSpan = changedSpan(source, valueText);
  assert.equal(valueSpan.length >= 4 && valueSpan.length <= 6, true);
  assert.equal(nrpDefsRoundTripError(valueText, withValue), null);

  const withDefault = JSON.parse(JSON.stringify(entity)) as typeof entity;
  withDefault.record.fields.prioridade.default = 'media';
  const defaultText = replaceDefsJsonLiteral(source, withDefault);
  assert.equal(defaultText.replace(',\n        "default": "media"', ''), source);
  assert.equal(nrpDefsRoundTripError(defaultText, withDefault), null);

  const indexPath = join(dirname(TAREFA), '../journeys/index.defs.ts');
  const indexSource = readFileSync(indexPath, 'utf8');
  const index = JSON.parse(extractNs4ClassicJsonObject(indexSource)) as { journeys: Array<{ journeyId: string }> };
  const nextIndex = JSON.parse(JSON.stringify(index)) as typeof index;
  nextIndex.journeys.push({ journeyId: 'duplicarTarefa', actorRef: 'gestor', title: 'Duplicar tarefa' } as { journeyId: string });
  const indexText = replaceDefsJsonLiteral(indexSource, nextIndex);
  assert.equal(
    indexText.replace(
      /,\n    \{\n      "journeyId": "duplicarTarefa",\n      "actorRef": "gestor",\n      "title": "Duplicar tarefa"\n    \}/u,
      '',
    ),
    indexSource,
  );
  assert.equal(nrpDefsRoundTripError(indexText, nextIndex), null);

  const rulesPath = join(dirname(TAREFA), '../rules.defs.ts');
  const rulesSource = readFileSync(rulesPath, 'utf8').replace(
    '"rules": []',
    '"rules": {\n    "edicaoNaoMudaSituacao": "A edição não muda a situação."\n  }',
  );
  const rules = JSON.parse(extractNs4ClassicJsonObject(rulesSource)) as { rules: Record<string, string> };
  const nextRules = JSON.parse(JSON.stringify(rules)) as typeof rules;
  nextRules.rules.gestorDuplicaTarefa = 'O gestor pode duplicar uma tarefa.';
  const rulesText = replaceDefsJsonLiteral(rulesSource, nextRules);
  assert.equal(
    rulesText.replace(',\n    "gestorDuplicaTarefa": "O gestor pode duplicar uma tarefa."', ''),
    rulesSource,
  );
  assert.equal(nrpDefsRoundTripError(rulesText, nextRules), null);

  const report = nrpReport({
    moduleName: 'tarefas', project: 1, request: 'Drop labels.',
    triage: {
      valid: true, reason: null, clarification: null, artifacts: ['ontology'], targets: ['Tarefa'],
      intent: 'Drop labels.', mechanicalOnly: false, assumptions: [],
      mechanical: [{ op: 'remove', targetId: 'Tarefa', fieldId: 'details.etiquetas', value: '' }],
    },
    artifacts: { entities: [] } as unknown as NrpModuleArtifacts,
    applied: [
      { mode: 'model', kind: 'journeys', artifact: { files: [] } },
      { mode: 'model', kind: 'journeys', artifact: { files: [] } },
    ],
    issues: [], allowWrite: true, modelCalls: 3,
  }, { written: true, reason: null, files: ['ontology/Tarefa.defs.ts', 'journeys/criarTarefa.defs.ts'] });
  assert.deepEqual(report.changed, ['ontology', 'journeys']);
  assert.deepEqual(report.modelKinds, ['journeys']);

  const optional = nrpReport({
    moduleName: 'tarefas', project: 1, request: 'Make priority optional.',
    triage: {
      valid: true, reason: null, clarification: null, artifacts: ['ontology'], targets: ['Tarefa'],
      intent: 'Make priority optional.', mechanicalOnly: true, assumptions: [],
      mechanical: [{ op: 'setOptional', targetId: 'Tarefa', fieldId: 'prioridade', value: '' }],
    },
    artifacts: { entities: [] } as unknown as NrpModuleArtifacts,
    applied: [],
    issues: [], allowWrite: true, modelCalls: 1,
  }, { written: true, reason: null, files: ['tarefas/tarefas/tobe/plan/ontology/Tarefa.defs.ts'] });
  assert.deepEqual(optional.changed, ['ontology']);

  const three = nrpReport({
    moduleName: 'tarefas', project: 1, request: 'Priority, a rule, and a journey.',
    triage: {
      valid: true, reason: null, clarification: null, artifacts: ['ontology', 'rules', 'journeys'], targets: ['Tarefa'],
      intent: 'Priority, a rule, and a journey.', mechanicalOnly: false, assumptions: [], mechanical: [],
    },
    artifacts: { entities: [] } as unknown as NrpModuleArtifacts,
    applied: [
      { mode: 'model', kind: 'rules', artifact: { files: [] } },
      { mode: 'model', kind: 'journeys', artifact: { files: [] } },
    ],
    issues: [], allowWrite: true, modelCalls: 3,
  }, {
    written: true, reason: null,
    files: [
      'tarefas/tobe/plan/ontology/Tarefa.defs.ts',
      'tarefas/tobe/plan/rules.defs.ts',
      'tarefas/tobe/plan/journeys/criarTarefa.defs.ts',
      'tarefas/pipeline/newReleasePrompt.json',
    ],
  });
  assert.deepEqual(three.changed, ['ontology', 'rules', 'journeys']);
  assert.deepEqual(three.modelKinds, ['rules', 'journeys']);
});

const project = 102035;
const moduleName = 'fixture';
const sha = (source: string) => `sha256:${createHash('sha256').update(source).digest('hex')}`;
const defs = (value: unknown) => `export const fixture = ${JSON.stringify(value)} as const;\n`;

function installRemovalFixture() {
  const previous = (globalThis as any).mls;
  const files: Record<string, any> = {};
  const contents = new Map<string, string>();
  const keyOf = (info: Ns5FileInfo) => `${info.project}:${info.level}:${info.folder || ''}:${info.shortName}${info.extension}`;
  const add = (info: Ns5FileInfo, content = '') => {
    const key = keyOf(info);
    contents.set(key, content);
    return files[key] = {
      ...info, status: 'unchanged', versionRef: '1',
      getContent: async () => contents.get(key) || '',
      getValueInfo: async () => ({ content: contents.get(key) || '' }),
    };
  };
  (globalThis as any).mls = {
    actualProject: project,
    stor: {
      files, getKeyToFile: keyOf, addOrUpdateFile: async (info: Ns5FileInfo) => add(info),
      localStor: {
        setContent: async (file: Ns5FileInfo, value: { content: string }) => { contents.set(keyOf(file), value.content); },
        deleteFile: async (file: Ns5FileInfo) => { contents.delete(keyOf(file)); delete files[keyOf(file)]; },
      },
    },
    editor: { models: {}, getKeyModel: () => '' },
    common: { crc: { crc32: () => 0 } },
  };
  const moduleArt = { schemaVersion: '2026-09-10-ns5-module-v2', moduleName };
  const emptyIndex = { schemaVersion: 'fixture', journeys: [] as Array<{ journeyId: string; actorRef: string; title: string }> };
  const oldIndex = { schemaVersion: 'fixture', journeys: [{ journeyId: 'oldJourney', actorRef: 'actor', title: 'Antiga' }] };
  const oldJourney = { schemaVersion: 'fixture', journeyId: 'oldJourney' };
  const ontologyIndex = { schemaVersion: 'fixture', entities: [] };
  const plain = { schemaVersion: 'fixture' };
  const values: Array<[Ns5TobeArtifactPath, object]> = [
    ['module.defs.ts', moduleArt],
    ['journeys/index.defs.ts', oldIndex],
    ['ontology/index.defs.ts', ontologyIndex],
    ['rules.defs.ts', plain],
    ['workflows.defs.ts', plain],
    ['access.defs.ts', plain],
    ['integration.defs.ts', plain],
  ];
  const sources = values.map(([path, value]) => ({ path, source: defs(value) }));
  const oldSource = defs(oldJourney);
  for (const item of sources) add(originalL4FileInfo(project, moduleName, 'base1', item.path), item.source);
  add(originalL4FileInfo(project, moduleName, 'base1', 'journeys/oldJourney.defs.ts'), oldSource);
  const manifestFiles = Object.fromEntries(sources.map(item => [item.path, sha(item.source)]));
  manifestFiles['journeys/oldJourney.defs.ts'] = sha(oldSource);
  const schemas = Object.fromEntries(values.map(([path, value]) => [path, (value as { schemaVersion: string }).schemaVersion]));
  schemas['journeys/oldJourney.defs.ts'] = 'fixture';
  const json = (folder: string, shortName: string, value: unknown) => add(
    { project, level: 4, folder: `${moduleName}/${folder}`, shortName, extension: '.json' },
    JSON.stringify(value),
  );
  json('pipeline/releases', 'index', { releases: [{ baseId: 'base1' }] });
  json('pipeline/releases/base1', 'manifest', {
    schemaVersion: L4_REVISION_SCHEMA, project, moduleName, baseId: 'base1', files: manifestFiles, schemas,
  });
  const change = {
    schemaVersion: L4_REVISION_SCHEMA, project, moduleName, changeId: 'change1', baseId: 'base1',
    activeRevisionId: 'rev1', requestRevision: 1, resultRevisionId: null,
    sourcePrompt: 'original', updatedAt: '2026-10-07T00:00:00.000Z',
  };
  json('pipeline/changes', 'active', { changeId: change.changeId });
  json('pipeline/changes/change1', 'change', change);
  json('pipeline/changes/change1/requests', 'request-1', { request: 'pedido' });
  for (const item of sources) add(tobeArtifactFileInfo(project, moduleName, item.path, 'tobe'), item.source);
  add(tobeArtifactFileInfo(project, moduleName, 'journeys/oldJourney.defs.ts', 'tobe'), oldSource);
  add(tobeArtifactFileInfo(project, moduleName, 'journeys/oldJourney.defs.ts', 'asis'), oldSource);
  const canonical = `${project}:4:${moduleName}/journeys:oldJourney.defs.ts`;
  const edited = `${project}:4:${moduleName}/tobe/plan/journeys:oldJourney.defs.ts`;
  const payload = {
    moduleName, project, request: 'Remove a jornada antiga.',
    triage: {
      valid: true, reason: null, clarification: null, artifacts: ['journeys'], targets: ['oldJourney'],
      intent: 'Remove a jornada.', mechanical: [], mechanicalOnly: false, assumptions: [],
    },
    artifacts: {
      module: moduleArt, journeyIndex: emptyIndex, journeys: [],
      ontologyIndex, entities: [], rules: plain, workflows: plain, access: plain, integration: plain,
    },
    applied: [], issues: [], allowWrite: true, modelCalls: 1,
  } as unknown as NrpWritePayload;
  return {
    contents, files, keyOf, add, sources, canonical, edited, oldSource, payload,
    restore: () => { setModuleRoot(moduleName, null); (globalThis as any).mls = previous; },
  };
}

void test('l4_p4_503 s4: equal value keeps the module text, a change gains one date, and a sibling copy drops the sibling date', async () => {
  const fixture = installRemovalFixture();
  try {
    const rules = { schemaVersion: 'fixture', note: 'module' };
    const header = '/// <mls fileReference="_102035_/l4/fixture/rules.defs.ts" enhancement="_blank"/>\n\n';
    const body = `export const rules = ${JSON.stringify(rules, null, 2)} as const;\n`;
    const moduleText = `${header}// createdAt: 2020-01-01T00:00:00.000Z\n\n${body}`;
    const live = { project, level: 4 as const, folder: moduleName, shortName: 'rules', extension: '.defs.ts' };
    const edited = { project, level: 4 as const, folder: `${moduleName}/tobe/plan`, shortName: 'rules', extension: '.defs.ts' };
    fixture.add(live, moduleText);
    fixture.add(edited, moduleText.replace('module', 'drift'));
    const sibling = { project, level: 4 as const, folder: `${moduleName}/tobe/plan/journeys`, shortName: 'oldJourney', extension: '.defs.ts' };
    const siblingText = `${header.replace('rules.defs.ts', 'journeys/oldJourney.defs.ts')}// createdAt: 2019-01-01T00:00:00.000Z\n\nexport const oldJourney = ${JSON.stringify({ schemaVersion: 'fixture', journeyId: 'oldJourney' }, null, 2)} as const;\n`;
    fixture.add(sibling, siblingText);
    const old = { schemaVersion: 'fixture', journeyId: 'oldJourney' };
    const created = { schemaVersion: 'fixture', journeyId: 'nova', title: 'Nova' };
    const moduleValue = { ...fixture.payload.artifacts.module, assumptions: [] as string[] };
    const moduleHeader = '/// <mls fileReference="_102035_/l4/fixture/module.defs.ts" enhancement="_blank"/>\n\n';
    const moduleBody = `export const fixtureModule = ${JSON.stringify(moduleValue, null, 2)} as const;\n`;
    const moduleEdited = { project, level: 4 as const, folder: `${moduleName}/tobe/plan`, shortName: 'module', extension: '.defs.ts' };
    fixture.add(moduleEdited, `${moduleHeader}${moduleBody}`);
    fixture.add(
      { project, level: 4 as const, folder: moduleName, shortName: 'module', extension: '.defs.ts' },
      `${moduleHeader}// createdAt: 2018-01-01T00:00:00.000Z\n\n${moduleBody}`,
    );
    const payload = {
      ...fixture.payload,
      artifacts: {
        ...fixture.payload.artifacts,
        module: moduleValue,
        rules,
        journeys: [old, created],
        journeyIndex: {
          schemaVersion: 'fixture',
          journeys: [
            { journeyId: 'oldJourney', actorRef: 'actor', title: 'Antiga' },
            { journeyId: 'nova', actorRef: 'actor', title: 'Nova' },
          ],
        },
      },
    } as NrpWritePayload;
    const written = await persistNrp(payload);
    assert.equal(written.reason, null);
    assert.equal(fixture.contents.get(fixture.keyOf(edited)), moduleText);
    const nova = fixture.contents.get(`${project}:4:${moduleName}/tobe/plan/journeys:nova.defs.ts`) || '';
    assert.equal(nova.includes('2019-01-01'), false);
    assert.equal(nova.split('// createdAt:').length, 2);
    const changedRules = { schemaVersion: 'fixture', note: 'changed' };
    const again = await persistNrp({ ...payload, artifacts: { ...payload.artifacts, rules: changedRules } } as NrpWritePayload);
    assert.equal(again.reason, null);
    const next = fixture.contents.get(fixture.keyOf(edited)) || '';
    assert.notEqual(next, moduleText);
    assert.equal(next.split('// createdAt:').length, 2);
    assert.match(next, /"note": "changed"/);
    const moduleFile = fixture.contents.get(`${project}:4:${moduleName}/tobe/plan:module.defs.ts`) || '';
    assert.equal(moduleFile.split('// createdAt:').length, 2);
  } finally { fixture.restore(); }
});

void test('p4_81 s4b: a request that drops a journey deletes it in the edited version, seals removed, and Apply deletes the canonical', async () => {
  const fixture = installRemovalFixture();
  try {
    const written = await persistNrp(fixture.payload);
    assert.equal(written.reason, null);
    assert.equal(written.fileStates.some(item => item.path === 'journeys/oldJourney.defs.ts' && item.state === 'removed'), true);
    assert.equal(fixture.contents.has(fixture.edited), false);
    assert.equal(fixture.contents.get(fixture.canonical), fixture.oldSource);
    const sealed = await sealL4Revision(project, moduleName, 'rev1');
    assert.equal(sealed.fileStates?.['journeys/oldJourney.defs.ts'], 'removed');
    await sealModuleLayers(project, moduleName, 'base1');
    await promoteL4Revision(project, moduleName, 'change1', sealed.revisionId);
    assert.equal(fixture.contents.has(fixture.canonical), false);
  } finally { fixture.restore(); }
});

void test('p4_81 s4b: a failed delete writes nothing', async () => {
  const fixture = installRemovalFixture();
  try {
    (globalThis as any).mls.stor.localStor.deleteFile = async () => { throw new Error('disk full'); };
    const indexKey = `${project}:4:${moduleName}/tobe/plan/journeys:index.defs.ts`;
    const indexBefore = fixture.contents.get(indexKey);
    const written = await persistNrp(fixture.payload);
    assert.match(written.reason || '', /Could not delete journeys\/oldJourney\.defs\.ts/);
    assert.deepEqual(written.files, []);
    assert.equal(fixture.contents.get(fixture.edited), fixture.oldSource);
    assert.equal(fixture.contents.get(fixture.canonical), fixture.oldSource);
    assert.equal(fixture.contents.get(indexKey), indexBefore);
  } finally { fixture.restore(); }
});

void test('a new journey is created without reporting its expected absence as a read error', async () => {
  const fixture = installRemovalFixture();
  const originalError = console.error;
  const errors: unknown[][] = [];
  console.error = (...args: unknown[]) => { errors.push(args); };
  try {
    const payload = structuredClone(fixture.payload);
    payload.artifacts.journeyIndex = { schemaVersion: 'fixture', journeys: [
      { journeyId: 'oldJourney', actorRef: 'actor', title: 'Antiga' },
      { journeyId: 'newJourney', actorRef: 'actor', title: 'Nova' },
    ] } as typeof payload.artifacts.journeyIndex;
    payload.artifacts.journeys = [
      { schemaVersion: 'fixture', journeyId: 'oldJourney' },
      { schemaVersion: 'fixture', journeyId: 'newJourney' },
    ] as typeof payload.artifacts.journeys;
    payload.artifacts.rules = { schemaVersion: 'fixture', updated: true } as typeof payload.artifacts.rules;
    const result = await persistNrp(payload);
    assert.equal(result.reason, null);
    assert.equal(result.fileStates.some(item => item.path === 'journeys/newJourney.defs.ts' && item.state === 'added'), true);
    assert.equal(result.fileStates.some(item => item.path === 'rules.defs.ts' && item.state === 'changed'), true);
    assert.equal(errors.some(args => String(args[0]).includes('write50 read failed')), false);
  } finally {
    console.error = originalError;
    fixture.restore();
  }
});

void test('l4_p4_230: persistNrp keeps an old businessHash and writes a new journey without one', async () => {
  const fixture = installRemovalFixture();
  const business = { actorRef: 'actor', title: 'Nova', goal: 'g', entry: { kind: 'menu' }, steps: [], outcome: { statement: 's', evidence: [] } };
  try {
    const payload = structuredClone(fixture.payload);
    payload.artifacts.journeyIndex = { schemaVersion: 'fixture', journeys: [
      { journeyId: 'oldJourney', actorRef: 'actor', title: 'Antiga' },
      { journeyId: 'newJourney', actorRef: 'actor', title: 'Nova' },
    ] } as typeof payload.artifacts.journeyIndex;
    payload.artifacts.journeys = [
      { schemaVersion: 'fixture', journeyId: 'oldJourney', business, businessHash: 'sha256:stale' },
      { schemaVersion: 'fixture', journeyId: 'newJourney', business },
    ] as unknown as typeof payload.artifacts.journeys;
    const result = await persistNrp(payload);
    assert.equal(result.reason, null);
    const storedOf = (id: string) => {
      const key = [...fixture.contents.keys()].find(item => item.endsWith(`${id}.defs.ts`) && item.includes('/tobe/plan/'));
      return JSON.parse(extractNs4ClassicJsonObject(fixture.contents.get(key!)!)!);
    };
    assert.equal(storedOf('oldJourney').businessHash, 'sha256:stale');
    assert.equal('businessHash' in storedOf('newJourney'), false);
  } finally { fixture.restore(); }
  const sibling = '/// <mls fileReference="_1_/l4/m/journeys/registerBot.defs.ts" enhancement="_blank"/>\nexport const registerBotJourney = {\n} as const;\nexport type RegisterBotJourneyType = typeof registerBotJourney;\n';
  const created = defsSourceFromSibling(sibling, 'registerBot', 'changeBotAccessKey', { journeyId: 'changeBotAccessKey' });
  assert.match(created, /export type ChangeBotAccessKeyJourneyType = typeof changeBotAccessKeyJourney;/);
  assert.equal(/registerBot|RegisterBot/.test(created), false);
});

void test('the summary carries the model reasons of the edit and the code notes, not the triage predictions', async () => {
  const fixture = installRemovalFixture();
  try {
    const payload = structuredClone(fixture.payload);
    payload.artifacts.module = { ...payload.artifacts.module, userLanguage: 'pt' } as typeof payload.artifacts.module;
    payload.artifacts.rules = { schemaVersion: 'fixture', rules: [{ ruleId: 'fechaComanda' }] } as typeof payload.artifacts.rules;
    payload.triage = { ...payload.triage, assumptions: ['a tela é uma jornada nova e separada'], l3Notice: null };
    payload.applied = [...payload.applied, { mode: 'model', kind: 'rules', artifact: { files: [] }, reasons: ['estende a regra existente'] }];
    payload.notes = ['o campo aparece para o garçom'];
    const result = await persistNrp(payload, '20261102141739.1001');
    assert.match(result.summary, /Adicionada: fechaComanda/);
    assert.match(result.summary, /Assumi: o campo aparece para o garçom; estende a regra existente/);
    assert.equal(result.summary.includes('jornada nova'), false, 'a triage prediction is not shown');
  } finally { fixture.restore(); }
});

void test('candidateRelative keeps a plan-root file and a nested file', () => {
  const root = { project: 1, level: 4 as const, folder: 'comanda/tobe/plan', shortName: 'rules', extension: '.defs.ts' };
  const nested = { project: 1, level: 4 as const, folder: 'comanda/tobe/plan/ontology', shortName: 'Mesa', extension: '.defs.ts' };
  assert.equal(candidateRelative(root, 'comanda'), 'rules.defs.ts');
  assert.equal(candidateRelative(nested, 'comanda'), 'ontology/Mesa.defs.ts');
  assert.equal(operationStamp(new Date('2026-11-02T14:17:39.000Z'), '20261102141739.1001'), '20261102141739-20261102141739-1001');
});

void test('a written request stores the pt summary and the operation json paths', async () => {
  const fixture = installRemovalFixture();
  try {
    const payload = structuredClone(fixture.payload);
    payload.artifacts.module = { ...payload.artifacts.module, userLanguage: 'pt' } as typeof payload.artifacts.module;
    payload.artifacts.rules = { schemaVersion: 'fixture', rules: [{ ruleId: 'fechaComanda' }] } as typeof payload.artifacts.rules;
    payload.request = 'Fecha a comanda.';
    const result = await persistNrp(payload, '20261102141739.1001');
    assert.equal(result.reason, null);
    assert.match(result.summary, /Adicionada: fechaComanda/);
    assert.match(result.summary, /Removida: oldJourney/);
    assert.equal(result.summary.includes('alterado'), false);
    assert.equal(result.summary.includes('Assumi'), false, 'nothing assumed, no assumption line');
    const opKey = [...fixture.contents.keys()].find(key => key.includes('/tobe/operations:'));
    assert.ok(opKey);
    const record = JSON.parse(fixture.contents.get(opKey || '') || '') as NrpOperationRecord;
    assert.equal(record.source, 'prompt');
    assert.equal(record.request, 'Fecha a comanda.');
    assert.equal(record.taskId, '20261102141739.1001');
    assert.equal(record.changes.some(change => change.file === 'rules.defs.ts'), true);
    assert.match(opKey || '', /tobe\/operations:\d{14}-20261102141739-1001\.json$/u);
    const reportKey = [...fixture.contents.keys()].find(key => key.endsWith(':newReleasePrompt.json'));
    const report = JSON.parse(fixture.contents.get(reportKey || '') || '') as { summary?: string };
    assert.equal(report.summary, result.summary);
  } finally { fixture.restore(); }
});

function changedSpan(before: string, after: string): string[] {
  const left = before.split('\n');
  const right = after.split('\n');
  let start = 0;
  while (start < left.length && start < right.length && left[start] === right[start]) start += 1;
  let endLeft = left.length - 1;
  let endRight = right.length - 1;
  while (endLeft >= start && endRight >= start && left[endLeft] === right[endRight]) {
    endLeft -= 1;
    endRight -= 1;
  }
  return right.slice(start, endRight + 1);
}

void test('l4_p4_102: an edit that changes no artifact writes nothing and tells the user (never written with zero files)', async () => {
  const fixture = installRemovalFixture();
  try {
    const payload = structuredClone(fixture.payload);
    payload.artifacts.module = { ...payload.artifacts.module, userLanguage: 'pt' } as typeof payload.artifacts.module;
    payload.artifacts.journeyIndex = { schemaVersion: 'fixture', journeys: [{ journeyId: 'oldJourney', actorRef: 'actor', title: 'Antiga' }] } as unknown as typeof payload.artifacts.journeyIndex;
    payload.artifacts.journeys = [{ schemaVersion: 'fixture', journeyId: 'oldJourney' }] as unknown as typeof payload.artifacts.journeys;
    payload.applied = [{ mode: 'model', kind: 'journeys', artifact: { files: [] }, reasons: ['o pedido já é atendido por oldJourney'] }];
    const keysBefore = [...fixture.contents.keys()].sort();
    const result = await persistNrp(payload, '20261104000000.1001');
    assert.deepEqual(result.files, []);
    assert.deepEqual(result.fileStates, []);
    assert.equal(result.reason, 'No artifact changed. Nothing was written.');
    assert.match(result.summary, /^Nada foi alterado: o pedido não mudou nenhum artefato\.\nAssumi: o pedido já é atendido por oldJourney\nReformule o pedido com mais detalhes\.$/u);
    assert.deepEqual([...fixture.contents.keys()].sort(), keysBefore, 'no file, not even the report, is created');
  } finally { fixture.restore(); }
});

// l4_p4_162: members that leave a container are cut by sequence; the result always parses and keeps the right ones.
function defsOf(value: unknown): string {
  return `/// <mls fileReference="_102035_/l2/x/x.defs.ts" enhancement="_blank"/>\n\nexport const x = ${JSON.stringify(value, null, 2)} as const;\n\nexport default x;\n`;
}

function keepKeys(keys: string[], keep: string[]): Record<string, unknown> {
  return Object.fromEntries(keep.map(key => [key, { id: key, list: [1, 2] }]));
}

void test('l4_p4_162: keys that leave an object by sequence still write valid JSON', () => {
  const keys = ['a', 'b', 'c', 'd', 'e'];
  const current = keepKeys(keys, keys);
  const cases: Record<string, string[]> = {
    'the last two': ['a', 'b', 'c'],
    'the last three': ['a', 'b'],
    'all of them': [],
    'one in the middle and the last': ['a', 'c', 'd'],
    'two neighbors in the middle': ['a', 'd', 'e'],
    'the first two': ['c', 'd', 'e'],
    'the last one': ['a', 'b', 'c', 'd'],
    'the first and the last': ['b', 'c', 'd'],
  };
  for (const [name, keep] of Object.entries(cases)) {
    const next = keepKeys(keys, keep);
    const text = replaceDefsJsonLiteral(defsOf(current), next);
    assert.equal(nrpDefsRoundTripError(text, next), null, name);
    assert.deepEqual(Object.keys(JSON.parse(/export const x = ([\s\S]*?) as const;/u.exec(text)![1])), keep, name);
  }
});

void test('l4_p4_162: items that leave a list by sequence still write valid JSON', () => {
  const items = [0, 1, 2, 3, 4].map(n => ({ id: `i${n}` }));
  const cases: Record<string, number[]> = {
    'the last two': [0, 1, 2],
    'the last three': [0, 1],
    'all of them': [],
    'one in the middle and the last': [0, 2, 3],
    'two neighbors in the middle': [0, 3, 4],
    'the last one': [0, 1, 2, 3],
    'the first two': [2, 3, 4],
  };
  for (const [name, keep] of Object.entries(cases)) {
    const current = { title: 't', items, after: { ok: true } };
    const next = { title: 't', items: keep.map(index => items[index]), after: { ok: true } };
    const text = replaceDefsJsonLiteral(defsOf(current), next);
    assert.equal(nrpDefsRoundTripError(text, next), null, `list: ${name}`);
    const tail = { items: [...items], title: 't' };
    const atEnd = replaceDefsJsonLiteral(defsOf({ title: 't', items }), { title: 't', items: keep.map(index => tail.items[index]) });
    assert.equal(nrpDefsRoundTripError(atEnd, { title: 't', items: keep.map(index => items[index]) }), null, `list at the end: ${name}`);
  }
});

// l4_p4_163: asked in text with no screen, the agent prepares the change and leaves the revision sealed.
function installTextOnlyFixture() {
  const fixture = installRemovalFixture();
  const drop = (predicate: (key: string) => boolean) => {
    for (const key of [...fixture.contents.keys()].filter(predicate)) { fixture.contents.delete(key); delete fixture.files[key]; }
  };
  // The screen did nothing: no base captured, no change, no edited version. Only the module as it is now.
  drop(key => key.includes(`${moduleName}/pipeline/`) || key.includes(`${moduleName}/tobe/`));
  for (const item of fixture.sources) fixture.add(tobeArtifactFileInfo(project, moduleName, item.path as Ns5TobeArtifactPath, 'asis'), item.source);
  fixture.add(tobeArtifactFileInfo(project, moduleName, 'journeys/oldJourney.defs.ts', 'asis'), fixture.oldSource);
  return fixture;
}

void test('l4_p4_163: a request in text with no screen leaves the base, the change and a sealed revision, like the screen', async () => {
  const fixture = installTextOnlyFixture();
  try {
    const before = Object.fromEntries(fixture.sources.map(item => [item.path, item.source]));
    const result = await persistNrpWithChange(fixture.payload, 'task1');
    assert.equal(result.reason, null);
    assert.ok(result.changeId && result.revisionId);
    // the change is the active one, with the sealed revision as its active revision
    const active = JSON.parse(fixture.contents.get(`${project}:4:${moduleName}/pipeline/changes:active.json`) || '{}');
    assert.equal(active.changeId, result.changeId);
    const change = JSON.parse(fixture.contents.get(`${project}:4:${moduleName}/pipeline/changes/${result.changeId}:change.json`) || '{}');
    assert.equal(change.activeRevisionId, result.revisionId);
    // the captured base is the module as it was, file by file
    const baseId = change.baseId as string;
    for (const [path, source] of Object.entries(before)) {
      assert.equal(fixture.contents.get(keyOfOriginal(baseId, path)), source, `base ${path}`);
    }
    assert.equal(fixture.contents.get(keyOfOriginal(baseId, 'journeys/oldJourney.defs.ts')), fixture.oldSource);
    // the sealed revision is the candidate: the old journey is gone, and it is sealed as removed
    const sealed = await readSealedL4Candidate(project, moduleName, result.changeId!, result.revisionId!);
    assert.equal(sealed?.manifest.fileStates?.['journeys/oldJourney.defs.ts'], 'removed');
    // the request text is recorded with the change
    assert.match(Array.from(fixture.contents.entries()).filter(([key]) => key.includes('/requests:request-')).map(([, value]) => value).join(' '), /Remove a jornada antiga/);
    // the canonical module is untouched until someone applies the revision
    assert.equal(fixture.contents.get(fixture.canonical), fixture.oldSource);
  } finally { fixture.restore(); }
});

void test('l4_p4_163: a request with a change already active (the screen prepared it) writes as before, with no second seal', async () => {
  const fixture = installRemovalFixture();
  try {
    // The screen saved this request before the agent. The stored text matches, so the screen seals afterwards.
    const proposedChange = fixture.payload.request.replace('jornada ', 'jornada   ');
    const artifact = emptyImproveArtifact(moduleName);
    artifact.suggestions.push({
      id: 'sug:remove',
      reportIds: [],
      proposedChange,
      title: 'must',
      motivation: 'must',
      priority: 'must',
      status: 'proposed',
      baseRevision: 'base1',
    });
    artifact.history.push({
      id: 'hist:sug:remove',
      suggestionId: 'sug:remove',
      action: 'selected',
      occurredAt: '2026-12-10T01:00:00Z',
      actorId: 'human.1',
      revisionRef: 'base1',
      origin: 'human',
      baseRevision: 'base1',
    });
    const built = buildImproveRequest({
      moduleName,
      artifact,
      expectedBaseRevision: 'base1',
      currentBaseRevision: 'base1',
      selectedIds: ['sug:remove'],
    });
    assert.ok(built.ok && built.request);
    assert.equal(built.request.endsWith('\n'), true);
    assert.equal(built.request.includes('jornada   antiga'), true);
    assert.equal(built.request, `- ${proposedChange}\n`);
    const serialized = serializeNrpInvocation({ project, moduleName, request: built.request });
    const fromText = parseNrpInvocation(`@@agentNewReleasePrompt ${serialized}`, project);
    const fromObject = parseNrpInvocation({ moduleName, request: built.request }, project);
    assert.equal(fromText.request, built.request);
    assert.equal(fromObject.request, built.request);
    assert.throws(() => parseNrpInvocation({ moduleName, request: ' \t ' }, project), /non-empty/);
    const requestKey = `${project}:4:${moduleName}/pipeline/changes/change1/requests:request-1.json`;
    const stored = JSON.stringify({ request: built.request });
    fixture.contents.set(requestKey, stored);
    const taskId = '20261102141739.1001';
    const result = await persistNrpWithChange({ ...fixture.payload, request: fromText.request }, taskId);
    assert.equal(result.reason, null);
    assert.equal(result.changeId, undefined);
    assert.equal(result.revisionId, undefined);
    assert.equal(JSON.parse(fixture.contents.get(`${project}:4:${moduleName}/pipeline/changes/change1:change.json`) || '{}').activeRevisionId, 'rev1');
    assert.equal(fixture.contents.get(requestKey), stored);
    const opKey = [...fixture.contents.keys()].find(key => key.includes('/tobe/operations:'));
    const record = JSON.parse(fixture.contents.get(opKey || '') || '') as NrpOperationRecord;
    assert.equal(record.request, built.request);
    assert.equal(record.taskId, taskId);
    const reportKey = [...fixture.contents.keys()].find(key => key.endsWith(':newReleasePrompt.json'));
    const report = JSON.parse(fixture.contents.get(reportKey || '') || '') as { request?: string };
    assert.equal(report.request, built.request);
  } finally { fixture.restore(); }
});

void test('l4_p4_241: a command on an active change seals after the write, so review sees the plan bytes', async () => {
  const fixture = installRemovalFixture();
  try {
    const result = await persistNrpWithChange(fixture.payload, 'task241');
    assert.equal(result.reason, null);
    assert.equal(result.changeId, 'change1');
    const change = JSON.parse(fixture.contents.get(`${project}:4:${moduleName}/pipeline/changes/change1:change.json`) || '{}');
    assert.equal(change.activeRevisionId, result.revisionId);
    assert.notEqual(change.activeRevisionId, 'rev1');
    const snapshot = await readReviewEntrySnapshot({
      project, moduleName, baseId: 'base1',
      originalL4Path: `${moduleName}/pipeline/releases/base1`,
      temporaryL4Path: `${moduleName}/tobe/plan`,
      request: fixture.payload.request,
    });
    assert.equal(snapshot.revisionId, result.revisionId);
    assert.equal(snapshot.candidateHashes['journeys/oldJourney.defs.ts'], undefined);
  } finally { fixture.restore(); }
});

void test('l4_p4_163: a request that fails in the middle leaves no change and no edited version', async () => {
  const fixture = installTextOnlyFixture();
  try {
    const original = (globalThis as any).mls.stor.localStor.deleteFile;
    let failed = false;
    // the disk fails once, in the delete the request asks for; the cleanup that follows works
    (globalThis as any).mls.stor.localStor.deleteFile = async (file: Ns5FileInfo) => {
      if (!failed) { failed = true; throw new Error('disk full'); }
      return original(file);
    };
    const result = await persistNrpWithChange(fixture.payload, 'task3');
    assert.match(result.reason || '', /Could not delete journeys\/oldJourney\.defs\.ts/);
    assert.deepEqual(result.files, []);
    const active = JSON.parse(fixture.contents.get(`${project}:4:${moduleName}/pipeline/changes:active.json`) || '{}');
    assert.equal(active.changeId || '', '');
    assert.equal([...fixture.contents.keys()].some(key => key.includes(`${moduleName}/tobe/plan`)), false, 'no edited version left');
  } finally { fixture.restore(); }
});

// l4_p4_417: the module keeps the requests accepted after the one it was generated from.
const moduleKey = `${project}:4:${moduleName}/tobe/plan:module.defs.ts`;
const moduleOf = (source: string) => JSON.parse(extractNs4ClassicJsonObject(source)) as Ns5ModuleArtifact;

function installModuleFixture(extra: Partial<Ns5ModuleArtifact>) {
  const fixture = installRemovalFixture();
  const moduleArt = { schemaVersion: '2026-09-10-ns5-module-v2', moduleName, sourcePrompt: 'original', ...extra };
  for (const area of ['tobe', 'asis'] as const) {
    fixture.add(tobeArtifactFileInfo(project, moduleName, 'module.defs.ts', area), defs(moduleArt));
  }
  return { ...fixture, moduleSource: defs(moduleArt), payload: { ...fixture.payload, artifacts: { ...fixture.payload.artifacts, module: moduleArt as Ns5ModuleArtifact } } };
}

void test('l4_p4_417 s1: a module without assumptions is written as before, with no new field', async () => {
  const fixture = installModuleFixture({});
  try {
    const result = await persistNrpWithChange(fixture.payload, 'task417');
    assert.equal(result.reason, null);
    assert.equal(fixture.contents.get(moduleKey), fixture.moduleSource);
    assert.equal(result.files.some(file => file.endsWith('module.defs.ts')), false);
  } finally { fixture.restore(); }
});

void test('l4_p4_417 s1: a written request goes to laterRequests, in order, and sourcePrompt stays', async () => {
  const earlier = { changeId: 'change0', at: '2026-01-02T03:04:05.000Z', text: 'pedido anterior' };
  const fixture = installModuleFixture({ assumptions: [], laterRequests: [earlier] });
  try {
    const result = await persistNrpWithChange(fixture.payload, 'task417');
    assert.equal(result.reason, null);
    const written = moduleOf(fixture.contents.get(moduleKey)!);
    assert.equal(written.sourcePrompt, 'original');
    assert.equal(written.laterRequests?.length, 2);
    assert.deepEqual(written.laterRequests?.[0], earlier);
    const added = written.laterRequests![1];
    assert.equal(added.changeId, 'change1');
    assert.equal(added.text, fixture.payload.request);
    assert.equal(new Date(added.at).toISOString(), added.at);
    assert.equal(result.files.some(file => file.endsWith('tobe/plan/module.defs.ts')), true);
    // It is a record, not an artifact change: no summary state for the module file.
    assert.equal(result.fileStates.some(item => item.path === 'module.defs.ts'), false);
    // Apply takes the field to the module with the file.
    await sealModuleLayers(project, moduleName, 'base1');
    await promoteL4Revision(project, moduleName, 'change1', result.revisionId!);
    const applied = fixture.contents.get(`${project}:4:${moduleName}:module.defs.ts`)!;
    assert.deepEqual(moduleOf(applied).laterRequests, written.laterRequests);
  } finally { fixture.restore(); }
});

void test('l4_p4_417 s1: a request that writes nothing is not recorded', async () => {
  const fixture = installModuleFixture({ assumptions: [] });
  try {
    fixture.payload.artifacts.journeyIndex = diskJourneyIndex(fixture);
    fixture.payload.artifacts.journeys = [{ schemaVersion: 'fixture', journeyId: 'oldJourney' }] as unknown as NrpModuleArtifacts['journeys'];
    const result = await persistNrp(fixture.payload, 'task417', 'change1');
    assert.deepEqual(result.files, []);
    assert.equal(fixture.contents.get(moduleKey), fixture.moduleSource);
  } finally { fixture.restore(); }
});

function diskJourneyIndex(fixture: ReturnType<typeof installRemovalFixture>): NrpModuleArtifacts['journeyIndex'] {
  const source = fixture.contents.get(`${project}:4:${moduleName}/tobe/plan/journeys:index.defs.ts`)!;
  return JSON.parse(extractNs4ClassicJsonObject(source)) as NrpModuleArtifacts['journeyIndex'];
}

function keyOfOriginal(baseId: string, path: string): string {
  const info = originalL4FileInfo(project, moduleName, baseId, path as Ns5TobeArtifactPath);
  return `${info.project}:${info.level}:${info.folder || ''}:${info.shortName}${info.extension}`;
}

void test('l4_p4_177: a request while an accepted implementation owns the active change is refused, as the screen does, and writes nothing', async () => {
  const fixture = installRemovalFixture();
  try {
    const { writeJson } = await import('/_102035_/l2/solution/fs.js');
    await writeJson({ project, level: 4, folder: `${moduleName}/pipeline/changes/change1`, shortName: 'implementation', extension: '.json' },
      { changeId: 'change1', revisionId: 'rev1', acceptedAt: 'now', phases: [] });
    const before = [...fixture.contents.entries()];
    await assert.rejects(persistNrpWithChange(fixture.payload, 'task3'), /new-release\.application_active/);
    assert.deepEqual([...fixture.contents.entries()], before);
  } finally { fixture.restore(); }
});

void test('l4_p4_284: persistNrp writes integrationFit.json in the edited version when the fit says so, and the warnings reach the report only', async () => {
  const fixture = installRemovalFixture();
  try {
    const payload = structuredClone(fixture.payload);
    payload.artifacts.rules = { schemaVersion: 'fixture', updated: true } as typeof payload.artifacts.rules;
    const fit = {
      schemaVersion: '2026-12-05-integration-fit-v1', moduleName, asProducer: [],
      asConsumer: [{
        key: 'compras.entradaEstoqueRegistrada', inboundId: 'entradaEstoqueRegistrada', from: 'compras',
        event: 'entradaEstoqueRegistrada', producer: 'present', state: 'open',
        needs: [{ field: 'StockMovement.productId', from: '', status: 'noSource' }],
      }],
    };
    const warnings = [{
      checkId: 'I11', code: 'NS5_FINALIZE_INTEGRATION_FIT', path: 'integration.inbound.entradaEstoqueRegistrada',
      message: 'compras.entradaEstoqueRegistrada StockMovement.productId: noSource.',
    }];
    payload.integrationFit = { fit, warnings, write: true } as unknown as NonNullable<typeof payload.integrationFit>;
    const result = await persistNrp(payload);
    assert.equal(result.reason, null);
    const key = `${project}:4:${moduleName}/tobe/plan/pipeline:integrationFit.json`;
    assert.deepEqual(JSON.parse(fixture.contents.get(key) || 'null'), fit);
    assert.equal(fixture.contents.has(`${project}:4:${moduleName}/pipeline:integrationFit.json`), false);
    assert.equal(result.fileStates.some(item => item.path.includes('integrationFit')), false, 'not a plan artifact: the sealed files do not change');
    const report = nrpReport(payload, { written: true, reason: null, files: result.files }, '');
    assert.deepEqual(report.integrationFitWarnings, warnings);
    assert.deepEqual(report.freshIssues, []);
    assert.equal(report.written, true);
  } finally { fixture.restore(); }
});

void test('l4_p4_284: with no fit to write, the files and the report are what they were', async () => {
  const base = installRemovalFixture();
  let without: { files: string[]; report: string };
  try {
    const payload = structuredClone(base.payload);
    payload.artifacts.rules = { schemaVersion: 'fixture', updated: true } as typeof payload.artifacts.rules;
    const result = await persistNrp(payload);
    without = { files: result.files.map(file => file.replace(/\d{14}-[^.]*/u, 'stamp')), report: JSON.stringify(nrpReport(payload, { written: true, reason: null, files: result.files }, '')) };
  } finally { base.restore(); }
  const quiet = installRemovalFixture();
  try {
    const payload = structuredClone(quiet.payload);
    payload.artifacts.rules = { schemaVersion: 'fixture', updated: true } as typeof payload.artifacts.rules;
    const empty = { schemaVersion: '2026-12-05-integration-fit-v1', moduleName, asConsumer: [], asProducer: [] };
    payload.integrationFit = { fit: empty, warnings: [], write: false } as unknown as NonNullable<typeof payload.integrationFit>;
    const result = await persistNrp(payload);
    assert.equal(quiet.contents.has(`${project}:4:${moduleName}/tobe/plan/pipeline:integrationFit.json`), false);
    assert.deepEqual(result.files.map(file => file.replace(/\d{14}-[^.]*/u, 'stamp')), without.files);
    assert.equal(JSON.stringify(nrpReport(payload, { written: true, reason: null, files: result.files }, '')), without.report);
    assert.equal('integrationFitWarnings' in nrpReport(payload, { written: true, reason: null, files: result.files }, ''), false);
  } finally { quiet.restore(); }
});
