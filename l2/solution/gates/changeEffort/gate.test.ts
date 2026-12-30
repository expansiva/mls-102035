import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { CHANGE_EFFORT_SCHEMA_VERSION, type ChangeEffortFile, type EffortAnswer, type EffortMaster } from '/_102035_/l2/solution/poolPlan.js';
import { mergeChangeEffort, validateChangeEffort } from '/_102035_/l2/solution/gates/changeEffort/gate.js';

const l2: EffortMaster = { project: '102020', kind: 'l2', device: 'web' };
const l1: EffortMaster = { project: '102021', kind: 'l1', device: 'web' };

const page = { kind: 'page' as const, id: 'agenda_diaria', path: 'pages/agenda_diaria' };
const usecase = { kind: 'usecase' as const, id: 'registrarAtendimento', path: 'usecases/registrarAtendimento' };

function answer(master: EffortMaster, partial: Partial<EffortAnswer> & Pick<EffortAnswer, 'status'>): EffortAnswer {
  return {
    master,
    item: 'rule:anotacao',
    create: [],
    regenerateDefs: [],
    materialize: [],
    remove: [],
    runAgents: [],
    contract: 'keep',
    ...partial,
  };
}

function file(overrides: Partial<ChangeEffortFile> = {}): ChangeEffortFile {
  const perItem = overrides.perItem ?? [{
    item: 'rule:anotacao',
    answers: [
      answer(l2, { status: 'computed', materialize: [page] }),
      answer(l1, { status: 'computed', regenerateDefs: [page], materialize: [usecase] }),
    ],
  }];
  const merged = overrides.merged ?? mergeChangeEffort(perItem);
  return {
    schemaVersion: CHANGE_EFFORT_SCHEMA_VERSION,
    module: 'agendaClinica',
    base: { baseId: 'base-1', revisionId: 'rev-1', candidateRoot: 'tobe/plan' },
    request: {
      text: 'anotação obrigatória',
      items: [{
        changeId: 'rule:anotacao',
        kind: 'rule',
        op: 'changed',
        entity: 'Consulta',
        source: 'rules/anotacao',
      }],
    },
    masters: [l2, l1],
    perItem,
    merged,
    untouched: { count: 4, sealHash: 'sha256:abc' },
    status: merged.abend.length > 0 ? 'blocked' : (perItem.some(row => row.answers.some(a => a.contract === 'change')) ? 'contract' : 'simple'),
    ...overrides,
  };
}

test('aceita um changeEffort cujo merged é a união das respostas', () => {
  const result = validateChangeEffort(file());
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.file.merged.regenerateDefs, [{ ...page, project: '102021' }]);
  assert.deepEqual(result.file.merged.materialize, [
    { ...page, project: '102020' },
    { ...usecase, project: '102021' },
  ]);
  assert.deepEqual(result.file.merged.abend, []);
  assert.equal(result.file.status, 'simple');
});

test('rejeita merged divergente do recalculado', () => {
  const value = file();
  value.merged = {
    ...value.merged,
    materialize: [{ ...page, project: '102020' }, { ...usecase, project: '102099' }],
  };
  const result = validateChangeEffort(value);
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.deepEqual(result.issues, [{ code: 'merged-mismatch', path: 'merged' }]);
});

test('rejeita status incoerente com merged.abend', () => {
  const perItem = [{
    item: 'rule:anotacao',
    answers: [
      answer(l2, { status: 'abend', abend: { reason: 'nada a manter' } }),
    ],
  }];
  const value = file({
    perItem,
    merged: mergeChangeEffort(perItem),
    status: 'simple',
  });
  const result = validateChangeEffort(value);
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.deepEqual(result.issues, [{ code: 'status', path: 'status' }]);
});

test('dois masters l2 de projetos diferentes devolvendo a mesma página ficam duas unidades', () => {
  const other: EffortMaster = { project: '102099', kind: 'l2', device: 'web' };
  const perItem = [{
    item: 'rule:anotacao',
    answers: [
      answer(l2, { status: 'computed', materialize: [page] }),
      answer(other, { status: 'computed', materialize: [page] }),
    ],
  }];
  const value = file({ masters: [l2, other], perItem });
  const result = validateChangeEffort(value);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.file.merged.materialize, [
    { ...page, project: '102020' },
    { ...page, project: '102099' },
  ]);
});

test('aceita journey e step no item do changeEffort', () => {
  const items = [
    {
      changeId: 'journey:duplicarTarefa',
      kind: 'journey' as const,
      op: 'added' as const,
      entity: '',
      source: 'journeys/duplicarTarefa.defs.ts',
    },
    {
      changeId: 'step:duplicarTarefa/duplicar',
      kind: 'step' as const,
      op: 'added' as const,
      entity: 'Tarefa',
      source: 'journeys/duplicarTarefa.defs.ts',
    },
  ];
  const perItem = items.map(item => ({
    item: item.changeId,
    answers: [
      answer(l2, { item: item.changeId, status: 'computed' as const }),
      answer(l1, { item: item.changeId, status: 'computed' as const }),
    ],
  }));
  const result = validateChangeEffort(file({
    request: { text: 'jornada nova', items },
    perItem,
    merged: mergeChangeEffort(perItem),
  }));
  assert.equal(result.ok, true, result.ok ? '' : JSON.stringify(result.issues));
});

test('aceita um changeEffort blocked cujo item é artifact', () => {
  const changeId = 'artifact:journeys/atendimento.defs.ts';
  const perItem = [{
    item: changeId,
    answers: [
      answer(l2, { item: changeId, status: 'abend', abend: { reason: 'tipo fora da v1' } }),
      answer(l1, { item: changeId, status: 'abend', abend: { reason: 'tipo fora da v1' } }),
    ],
  }];
  const value = file({
    request: {
      text: 'jornada alterada',
      items: [{
        changeId,
        kind: 'artifact',
        op: 'changed',
        entity: '',
        source: 'journeys/atendimento.defs.ts',
      }],
    },
    perItem,
  });
  const result = validateChangeEffort(value);
  assert.equal(result.ok, true, result.ok ? '' : JSON.stringify(result.issues));
  if (!result.ok) return;
  assert.equal(result.file.status, 'blocked');
  assert.equal(result.file.request.items[0]?.kind, 'artifact');
  assert.equal(result.file.request.items[0]?.entity, '');
  assert.equal(result.file.merged.abend.length, 2);
});

test('merge soma create e remove e o status vira contract quando um master diz change', () => {
  const created = { kind: 'page' as const, id: 'nova', path: 'pages/nova' };
  const dropped = { kind: 'page' as const, id: 'velha', path: 'pages/velha' };
  const perItem = [{
    item: 'rule:anotacao',
    answers: [
      answer(l2, { status: 'computed', create: [created], contract: 'change' }),
      answer(l1, { status: 'computed', remove: [dropped] }),
    ],
  }];
  const merged = mergeChangeEffort(perItem);
  assert.deepEqual(merged.create, [{ ...created, project: '102020' }]);
  assert.deepEqual(merged.remove, [{ ...dropped, project: '102021' }]);
  const result = validateChangeEffort(file({ perItem, merged, status: 'contract' }));
  assert.equal(result.ok, true, result.ok ? '' : JSON.stringify(result.issues));
  if (!result.ok) return;
  assert.equal(result.file.status, 'contract');
});

test('remove vence regenerateDefs e materialize da mesma unidade', () => {
  const workflow = { kind: 'workflow' as const, id: 'resumoDiario', path: 'workflows/resumoDiario' };
  const perItem = [
    {
      item: 'rule:resumo',
      answers: [answer(l1, { item: 'rule:resumo', status: 'computed', remove: [workflow] })],
    },
    {
      item: 'workflow:resumo',
      answers: [answer(l1, {
        item: 'workflow:resumo',
        status: 'computed',
        regenerateDefs: [workflow],
        materialize: [workflow],
      })],
    },
  ];
  const merged = mergeChangeEffort(perItem);
  assert.deepEqual(merged.remove, [{ ...workflow, project: '102021' }]);
  assert.deepEqual(merged.regenerateDefs, []);
  assert.deepEqual(merged.materialize, []);
});

test('blocked vence contract', () => {
  const perItem = [{
    item: 'rule:anotacao',
    answers: [
      answer(l2, { status: 'computed', contract: 'change' }),
      answer(l1, { status: 'abend', abend: { reason: 'fora' } }),
    ],
  }];
  const result = validateChangeEffort(file({ perItem }));
  assert.equal(result.ok, true, result.ok ? '' : JSON.stringify(result.issues));
  if (!result.ok) return;
  assert.equal(result.file.status, 'blocked');
});

test('a fixture dourada agendaClinica regra anotação passa no gate', () => {
  const fixture = fileURLToPath(new URL(
    '../../fixtures/changeEffort/agendaClinica-regra-anotacao/changeEffort.json',
    import.meta.url,
  ));
  const result = validateChangeEffort(JSON.parse(readFileSync(fixture, 'utf8')));
  assert.equal(result.ok, true, result.ok ? '' : JSON.stringify(result.issues));
  if (!result.ok) return;
  assert.equal(result.file.status, 'simple');
  assert.deepEqual(result.file.merged.regenerateDefs, []);
  assert.deepEqual(result.file.merged.runAgents, []);
  assert.deepEqual(result.file.merged.materialize.map((unit) => `${unit.project}:${unit.kind}:${unit.id}`), [
    '102020:page:agenda_diaria',
    '102021:entity:consulta',
    '102021:request:agenda_diaria',
    '102021:usecase:registrarAtendimento',
  ]);
});

test('l4_p4_121: a unidade externalConnection (um def: declaração e adaptador) é aceita; um kind inventado é recusado', () => {
  const connection = { kind: 'externalConnection' as const, id: 'repoHost', path: 'l1/codeReview/layer_1_external/connections/repoHost.defs.ts' };
  const perItem = [{
    item: 'externalSystem:repoHost',
    answers: [answer(l1, { item: 'externalSystem:repoHost', status: 'computed', regenerateDefs: [connection], materialize: [connection] })],
  }];
  const merged = mergeChangeEffort(perItem);
  assert.deepEqual(merged.regenerateDefs, [{ ...connection, project: '102021' }]);
  const result = validateChangeEffort(file({
    perItem,
    merged,
    request: {
      text: 'declare o sistema',
      items: [{ changeId: 'externalSystem:repoHost', kind: 'externalSystem', op: 'added', entity: '', source: 'integration.defs.ts' }],
    },
  }));
  assert.equal(result.ok, true, result.ok ? '' : JSON.stringify(result.issues));
  const bogus = { ...connection, kind: 'externalConnexion' as 'page' };
  const refused = validateChangeEffort(file({
    perItem: [{ item: 'rule:anotacao', answers: [answer(l1, { status: 'computed', materialize: [bogus] })] }],
  }));
  assert.equal(refused.ok, false);
  assert.equal(!refused.ok && refused.issues.some(issue => issue.code === 'schema' && /\.kind$/.test(issue.path)), true);
});

test('lists ausente passa e não volta; presente volta com a forma', () => {
  const plain = validateChangeEffort(file());
  assert.equal(plain.ok, true);
  if (!plain.ok) return;
  assert.equal(plain.file.lists, undefined);
  const lists = {
    l2: { side: 'l2' as const, all: true, items: [{ item: 'page:agenda_diaria', do: 'change' as const, why: 'changed rule:anotacao' }] },
    l1: { side: 'l1' as const, all: false, items: [] },
  };
  const kept = validateChangeEffort(file({ lists }));
  assert.equal(kept.ok, true, kept.ok ? '' : JSON.stringify(kept.issues));
  if (!kept.ok) return;
  assert.deepEqual(kept.file.lists, lists);
  const refused = validateChangeEffort(file({ lists: { l2: { side: 'l2', all: true, items: [] }, l1: { side: 'l2', all: true, items: [] } } }));
  assert.equal(refused.ok, false);
  if (refused.ok) return;
  assert.equal(refused.issues.some(issue => issue.path === 'lists.l1'), true);
});
