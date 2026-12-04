/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/helpers/repairReferences.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NRP_REFERENCE_TABLE,
  nrpNewIdsLine,
  nrpReferenceIdLines,
  nrpReferenceRow,
  nrpRepairReferenceLines,
} from '/_102035_/l2/agentNewReleasePrompt/helpers/repairReferences.js';
import { buildNrpRepairHumanPrompt, nrpIssueOwner, type NrpGateIssue } from '/_102035_/l2/agentNewReleasePrompt/helpers/releaseGate.js';
import { comprasMerged } from '/_102035_/l2/agentNewReleasePrompt/steps/gate40/repairCases.test.js';

function issue(code: string, path: string, message: string, extra: Partial<NrpGateIssue> = {}): NrpGateIssue {
  return { kind: 'coherence', code, path, message, ...extra };
}

/** One error per table entry, with the path the gate gives it and the kind that owns the path. */
const CASES: Array<{ name: string; issue: NrpGateIssue; owner: 'ontology' | 'integration' | 'journeys' | 'workflows' | 'access'; cited: string; label: string }> = [
  { name: 'I4 rule', issue: issue('NS5_FINALIZE_I4', 'ontology.A.transitions[0].ruleRefs[0]', 'Unknown rule r1.'), owner: 'ontology', cited: 'rules', label: 'Rule' },
  { name: 'I1 entity in a journey', issue: issue('NS5_FINALIZE_I1', 'journeys.j.steps[0].entity', 'Unknown entity E.'), owner: 'journeys', cited: 'ontology', label: 'Entity' },
  { name: 'I12 entity in a connection', issue: issue('NS5_FINALIZE_I12', 'integration.connections[0].entityRefs[0]', 'Unknown entity E.'), owner: 'integration', cited: 'ontology', label: 'Entity' },
  { name: 'I12 transition', issue: issue('NS5_FINALIZE_I12', 'integration.outbound[0].on', 'Unknown transition E.t.'), owner: 'integration', cited: 'ontology', label: 'Transition' },
  { name: 'I1 actor', issue: issue('NS5_FINALIZE_I1', 'journeys.j.actorRef', 'Unknown actor a.'), owner: 'journeys', cited: 'access', label: 'Actor' },
  { name: 'I1 journey', issue: issue('NS5_FINALIZE_I1', 'workflows.processes[0].tasks[0].journeyRef', 'Unknown journey j.'), owner: 'workflows', cited: 'journeys', label: 'Journey' },
  { name: 'I12 step', issue: issue('NS5_FINALIZE_I12', 'integration.connections[0].usedBy[0]', 'Unknown step j.s.'), owner: 'integration', cited: 'journeys', label: 'Step' },
  { name: 'I12 task', issue: issue('NS5_FINALIZE_I12', 'integration.plugins[0].usedBy[0]', 'Unknown task p.t.'), owner: 'integration', cited: 'workflows', label: 'Task' },
  { name: 'I1 inbound event', issue: issue('NS5_FINALIZE_I1', 'workflows.processes[0].trigger.event', 'Unknown inbound event m.e.'), owner: 'workflows', cited: 'integration', label: 'Inbound event' },
];

void test('every table entry maps its error to the kind that declares the id', () => {
  for (const item of CASES) {
    const row = nrpReferenceRow(item.issue);
    assert.ok(row, item.name);
    assert.equal(nrpIssueOwner(item.issue), item.owner, `${item.name}: the owner of the path`);
    assert.equal(row.cited, item.cited, item.name);
    assert.equal(row.label, item.label, item.name);
  }
  const covered = new Set(CASES.map(item => nrpReferenceRow(item.issue)));
  assert.equal(covered.size, NRP_REFERENCE_TABLE.length, 'a table row has no case');
});

void test('an error that is not a reference to an id of another file has no row', () => {
  const others: NrpGateIssue[] = [
    issue('NS5_FINALIZE_I9', 'ontology.A.uniqueKeys[0][0]', 'Unknown field f.'),
    issue('NS5_FINALIZE_I1', 'ontology.A.transitions[0].from', 'Unknown lifecycle state s.'),
    issue('NS5_FINALIZE_I1', 'journeys.j.steps[0].transitionRef', 'Unknown transition t on E. Declare it on the entity file.'),
    issue('NS5_FINALIZE_I12', 'integration.inbound[0].event', 'event e is not in the platform catalog.'),
    issue('NS5_FINALIZE_I12', 'integration.outbound[0].on', 'outbound.on must be Entity.transitionId or Entity.create.'),
    issue('NS5_FINALIZE_I4', 'ontology.A.rules[0]', 'Something else about rule r1.'),
    issue('NS5_FINALIZE_I2', 'journeys.j', 'Unknown rule r1.'),
    issue('NS5_JOURNEY_TWIN', 'journeys', 'Journeys a, b are twins: same actor (x).'),
  ];
  for (const item of others) assert.equal(nrpReferenceRow(item), null, `${item.code} ${item.message}`);
});

void test('the line lists the ids the cited file declares, in alphabetical order, only for a kind that cannot edit it', () => {
  const artifacts = comprasMerged();
  const rule = issue('NS5_FINALIZE_I4', 'ontology.SolicitacaoCompra.rules[4]', 'Unknown rule nova.');
  const lines = nrpReferenceIdLines(artifacts, [rule], 'ontology');
  assert.equal(lines.length, 1);
  assert.equal(
    lines[0],
    'Rule ids declared in rules (not editable here): autorizacaoRequerFornecedorCadastrado, autorizacaoRequerOpcao, fornecedorProdutoUnico, maxTresOpcoesPorSolicitacao, pedidoDeSolicitacaoAutorizada, precoPositivo, quantidadePositiva, recebimentoPedidoEmAberto, recebimentoQuantidadeValida, rejeicaoRequerMotivo, solicitacaoCompleta',
  );
  // The rules repair edits that file: nothing to list.
  assert.deepEqual(nrpReferenceIdLines(artifacts, [{ ...rule, kind: 'rules', path: 'rules.r' }], 'rules'), []);
  // An error already present before the edit is not repaired, so it lists nothing.
  assert.deepEqual(nrpReferenceIdLines(artifacts, [{ ...rule, baseline: true }], 'ontology'), []);
  // An error owned by another kind adds nothing to this repair.
  assert.deepEqual(nrpReferenceIdLines(artifacts, [rule], 'journeys'), []);
  // The cited file declares no id: no line.
  const empty = comprasMerged();
  (empty.rules as { rules: Record<string, string> }).rules = {};
  assert.deepEqual(nrpReferenceIdLines(empty, [rule], 'ontology'), []);
});

void test('one line per cited id type, ids of other types read from their own files', () => {
  const artifacts = comprasMerged();
  const issues = [
    issue('NS5_FINALIZE_I12', 'integration.connections[0].usedBy[0]', 'Unknown task x.y.'),
    issue('NS5_FINALIZE_I12', 'integration.connections[1].usedBy[0]', 'Unknown task x.z.'),
    issue('NS5_FINALIZE_I12', 'integration.connections[2].entityRefs[0]', 'Unknown entity Nada.'),
    issue('NS5_FINALIZE_I12', 'integration.plugins[0].usedBy[0]', 'Unknown step a.b.'),
  ];
  const lines = nrpReferenceIdLines(artifacts, issues, 'integration');
  assert.equal(lines.length, 3);
  const byLabel = new Map(lines.map(line => [line.split(' ids declared in ')[0], line]));
  const taskIds = artifacts.workflows.processes.flatMap(process => process.tasks.map(task => `${process.processId}.${task.taskId}`)).sort();
  assert.equal(byLabel.get('Task'), `Task ids declared in workflows (not editable here): ${taskIds.join(', ')}`);
  const stepIds = artifacts.journeys.flatMap(journey => journey.business.steps.map(step => `${journey.journeyId}.${step.stepId}`)).sort();
  assert.equal(byLabel.get('Step'), `Step ids declared in journeys (not editable here): ${stepIds.join(', ')}`);
  const entityIds = artifacts.entities.map(entity => entity.entityId).sort();
  assert.equal(byLabel.get('Entity'), `Entity ids declared in ontology (not editable here): ${entityIds.join(', ')}`);
  assert.ok(taskIds.length > 0 && stepIds.length > 0 && entityIds.length > 0);
});

void test('every table entry lists ids from the fixture module, and none lists an empty id', () => {
  const artifacts = comprasMerged();
  for (const row of NRP_REFERENCE_TABLE) {
    const ids = row.ids(artifacts);
    for (const id of ids) assert.ok(id && !id.startsWith('.') && !id.endsWith('.'), `${row.label}: ${id}`);
  }
  assert.ok(NRP_REFERENCE_TABLE.find(row => row.label === 'Actor')?.ids(artifacts).length);
  assert.ok(NRP_REFERENCE_TABLE.find(row => row.label === 'Transition')?.ids(artifacts).includes('SolicitacaoCompra.autorizar'));
});

void test('the new ids line names each id, its kind and the file that declares it', () => {
  assert.deepEqual(nrpNewIdsLine([]), []);
  assert.deepEqual(
    nrpNewIdsLine([
      { id: 'autorizacaoRequerFornecedorCadastrado', kind: 'rule', owner: 'rules' },
      { id: 'vincularFornecedor', kind: 'transition', owner: 'ontology' },
    ]),
    ['New ids fixed by the triage (use exactly these): autorizacaoRequerFornecedorCadastrado — rule, declared in rules; vincularFornecedor — transition, declared in ontology'],
  );
});

void test('the prompt carries the lines right after the allowed files, one part each, and only then', () => {
  const rule = issue('NS5_FINALIZE_I4', 'ontology.A.rules[0]', 'Unknown rule nova.');
  const catalog = [{ id: 'index', artifact: { entities: [] } }, { id: 'A', artifact: { entityId: 'A' } }];
  const lines = nrpRepairReferenceLines(comprasMerged(), [rule], 'ontology', [{ id: 'nova', kind: 'rule', owner: 'rules' }]);
  assert.equal(lines.length, 2);
  const plain = buildNrpRepairHumanPrompt('Request.', 'ontology', [rule], catalog, ['A', 'index']);
  const withLines = buildNrpRepairHumanPrompt('Request.', 'ontology', [rule], catalog, ['A', 'index'], null, [], lines);
  assert.equal(withLines, plain.replace('Allowed files: A, index', `Allowed files: A, index\n\n${lines.join('\n\n')}`));
  assert.equal(buildNrpRepairHumanPrompt('Request.', 'ontology', [rule], catalog, ['A', 'index'], null, [], []), plain);
});
