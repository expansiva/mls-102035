/// <mls fileReference="_102035_/l2/ensaio/tarefasImplementacao.test.ts" enhancement="_blank" />

/**
 * l4_p4_96, second scenario: the implementation phases on a module generated in full (`tarefas`), after the
 * promotion of an accepted rule-only change. The planners are not run here (that is the `controleEstoque`
 * scenario); the state starts at the accepted effort. Every phase that runs is the REAL agent, no model call.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { planNewReleaseL2 } from '/_102020_/l2/agentNewReleaseL2/helpers/plan.js';
import * as agentMaterializeL1 from '/_102021_/l2/agentMaterializeL1/agentMaterializeL1.js';
import * as agentM12Controllers from '/_102021_/l2/agentMaterializeL1/steps/controllers30/agentM12Controllers.js';
import * as agentM12Domain from '/_102021_/l2/agentMaterializeL1/steps/domain10/agentM12Domain.js';
import * as agentM12Finalize from '/_102021_/l2/agentMaterializeL1/steps/finalize80/agentM12Finalize.js';
import * as agentM12Persistence from '/_102021_/l2/agentMaterializeL1/steps/persistence20/agentM12Persistence.js';
import * as agentM12Register from '/_102021_/l2/agentMaterializeL1/steps/register70/agentM12Register.js';
import * as agentM12RequestService from '/_102021_/l2/agentMaterializeL1/steps/requests50/agentM12RequestService.js';
import * as agentM12Requests from '/_102021_/l2/agentMaterializeL1/steps/requests50/agentM12Requests.js';
import * as agentM12SeedRowUnit from '/_102021_/l2/agentMaterializeL1/steps/seedRows25/agentM12SeedRowUnit.js';
import * as agentM12SeedRows from '/_102021_/l2/agentMaterializeL1/steps/seedRows25/agentM12SeedRows.js';
import * as agentM12Tests from '/_102021_/l2/agentMaterializeL1/steps/tests60/agentM12Tests.js';
import * as agentM12TestsPage from '/_102021_/l2/agentMaterializeL1/steps/tests60/agentM12TestsPage.js';
import * as agentM12UsecaseUnit from '/_102021_/l2/agentMaterializeL1/steps/usecases40/agentM12UsecaseUnit.js';
import * as agentM12Usecases from '/_102021_/l2/agentMaterializeL1/steps/usecases40/agentM12Usecases.js';
import * as agentM12UsesFromCode from '/_102021_/l2/agentMaterializeL1/steps/usesFromCode/agentM12UsesFromCode.js';
import * as agentM12WorkflowUnit from '/_102021_/l2/agentMaterializeL1/steps/workflows45/agentM12WorkflowUnit.js';
import * as agentM12Workflows from '/_102021_/l2/agentMaterializeL1/steps/workflows45/agentM12Workflows.js';
import { createRecordedLlm } from '/_102035_/l2/solution/testing/recordedLlm.js';
import { installAgentResources } from './agentResources.js';
import { runUntilDone } from './hostSimulado.js';
import { installMlsStub } from '../../../test/mlsStub.js';

import { FIXTURE, MODULE, PROJECT, installTarefasOn } from './tarefasStor.js';

function installTarefas() {
  installMlsStub({ actualProject: PROJECT });
  return installTarefasOn();
}

void test('tarefas, rule only: the fixture is the generated module and the accepted effort', () => {
  const stor = installTarefas();
  try {
    const texts = stor.texts();
    assert.equal(Object.keys(texts).filter(path => path.startsWith('l4/tarefas/')).length, 53 + 1, 'l4: 53 files and the accepted effort');
    assert.equal(Object.keys(texts).filter(path => path.startsWith('l1/tarefas/')).length, 252);
    for (const path of ['l4/tarefas/pool/l2/web/menu.json', 'l4/tarefas/pool/l2/web/backend.json', 'l4/tarefas/pool/l2/web/effort.json', 'l4/tarefas/pool/l1/web/needs.json']) {
      assert.ok(texts[path], `${path} is one of the four files the initial generation leaves`);
    }
    assert.match(texts['l4/tarefas/rules.defs.ts'], /"nomeListaUnico"/u);
  } finally { stor.restore(); }
});

void test('tarefas, rule only: the REAL agentMaterializeL1 runs its ten steps in the fan-out host and finishes done, with no model call', async () => {
  const stor = installTarefas();
  try {
    await installAgentResources(102021, 'agentMaterializeL1');
    const asked: string[] = [];
    const llm = createRecordedLlm({ mode: 'record', call: async request => { asked.push(request.humanPrompt.slice(0, 40)); return '{}'; }, store: { read: () => null, write: () => undefined } });
    const command = '@@agentMaterializeL1 ' + JSON.stringify({ scope: MODULE });
    const context = { message: { threadId: 'thread-ensaio', senderId: 'ensaio', content: command, createAt: 'm1', orderAt: '' }, isTest: true } as mls.msg.ExecutionContext;
    const result = await runUntilDone(agentMaterializeL1, context, {}, [
      agentM12Controllers, agentM12Domain, agentM12Finalize, agentM12Persistence, agentM12Register, agentM12RequestService, agentM12Requests, agentM12SeedRowUnit, agentM12SeedRows, agentM12Tests, agentM12TestsPage, agentM12UsecaseUnit, agentM12Usecases, agentM12UsesFromCode, agentM12WorkflowUnit, agentM12Workflows
    ], llm);
    assert.equal(context.task?.status, 'done');
    assert.deepEqual(result.executedPlans.map(plan => plan.replace(`-${MODULE}`, '')),
      ['domain10', 'persistence20', 'seedRows25', 'usecases40', 'workflows45', 'requests50', 'usesFromCode', 'controllers30', 'tests60', 'register70', 'finalize80']);
    assert.deepEqual(asked, [], 'the module is already materialized: nothing asks the model');
  } finally { stor.restore(); }
});

void test('tarefas, rule only: the L2 plan of the REAL effort has the page to materialize; the same effort without the L2 page is "nothing to apply"', () => {
  const effort = JSON.parse(readFileSync(new URL('changeEffortSoRegra.json', FIXTURE), 'utf8')) as { perItem: Array<{ answers: Array<{ master: { kind: string }; materialize: unknown[] }> }>; merged: { materialize: Array<{ project: string }> } };
  const plan = planNewReleaseL2(effort, '102020');
  assert.ok(plan.ok, JSON.stringify(plan));
  assert.deepEqual(plan.ok && { mode: plan.mode, pages: plan.pages }, { mode: 'materialize', pages: ['listas_tarefas'] });
  const l1Only = structuredClone(effort);
  for (const answer of l1Only.perItem[0].answers) if (answer.master.kind === 'l2') answer.materialize = [];
  l1Only.merged.materialize = l1Only.merged.materialize.filter(unit => unit.project !== '102020');
  const refused = planNewReleaseL2(l1Only, '102020');
  assert.deepEqual(refused, { ok: false, reason: 'nothing to apply' });
});
