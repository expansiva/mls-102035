/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/gate40/repairPrompt.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { stripNrpFences } from '/_102035_/l2/agentNewReleasePrompt/helpers/fenceStrip.test.js';
import { nrpModuleLanguageLine } from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import { repairHumanPrompt } from '/_102035_/l2/agentNewReleasePrompt/steps/gate40/gate40.js';
import {
  comprasBase,
  comprasCursor,
  comprasMerged,
  comprasTriage,
  comprasWithUniqueKeyError,
  repairCases,
} from '/_102035_/l2/agentNewReleasePrompt/steps/gate40/repairCases.test.js';

const HERE = dirname(fileURLToPath(import.meta.url));

interface Recorded {
  request: string;
  human: string;
  ruleIdsLine: string;
}

const RECORDED = JSON.parse(readFileSync(join(HERE, 'fixtures/recordedRepair.json'), 'utf8')) as Recorded;
const GOLDEN = JSON.parse(readFileSync(join(HERE, 'fixtures/repairPromptGolden.json'), 'utf8')) as Record<string, string>;

const RULE_IDS_LINE = 'Rule ids declared in rules (not editable here): autorizacaoRequerFornecedorCadastrado, autorizacaoRequerOpcao, fornecedorProdutoUnico, maxTresOpcoesPorSolicitacao, pedidoDeSolicitacaoAutorizada, precoPositivo, quantidadePositiva, recebimentoPedidoEmAberto, recebimentoQuantidadeValida, rejeicaoRequerMotivo, solicitacaoCompleta';

/** The model receives the prompt without blank lines; the recorded prompt is that text. */
function asSent(prompt: string): string {
  return prompt.replace(/\n{2,}/gu, '\n');
}

/** Variant B of the A/B run: the recorded prompt with one more line right after the `Allowed files:` line. */
function withLineAfterAllowed(human: string, line: string): string {
  const lines = human.split('\n');
  const at = lines.findIndex(text => text.startsWith('Allowed files: '));
  assert.notEqual(at, -1);
  lines.splice(at + 1, 0, line);
  return lines.join('\n');
}

void test('the recorded fixture is the one line variant B added', () => {
  assert.equal(RECORDED.ruleIdsLine, RULE_IDS_LINE);
  assert.equal(RECORDED.human.includes('\n\n'), false);
  assert.equal(RECORDED.human.split('\n').filter(text => text.startsWith('Rule ids declared')).length, 0);
});

void test('the recorded second repair of the compras run gets the rule ids line of variant B, byte for byte', () => {
  const cursor = comprasCursor(comprasMerged(), RECORDED.request);
  const human = repairHumanPrompt(cursor, comprasBase(), []);
  assert.match(human, /NS5_FINALIZE_I4 ontology\.SolicitacaoCompra\.transitions\[1\]\.ruleRefs\[1\]: Unknown rule autorizacaoExigeFornecedorCadastrado\./u);
  assert.match(human, /NS5_FINALIZE_I4 ontology\.SolicitacaoCompra\.rules\[4\]: Unknown rule autorizacaoExigeFornecedorCadastrado\./u);
  assert.equal(asSent(human), withLineAfterAllowed(RECORDED.human, RECORDED.ruleIdsLine));
  const allowed = 'Allowed files: Fornecedor, SolicitacaoCompra, OpcaoFornecedor, PedidoCompra, index';
  assert.ok(human.includes(`${allowed}\n\n${RULE_IDS_LINE}\n\nFiles:\n`), 'the line sits right after the allowed files');
  assert.equal(human.split('\n').filter(text => text.startsWith('Rule ids declared')).join(''), RULE_IDS_LINE);
});

void test('the ids the triage fixed come after the declared ids', () => {
  const newIds = [{ id: 'autorizacaoRequerFornecedorCadastrado', kind: 'rule' as const, owner: 'rules' as const }];
  const cursor = comprasCursor(comprasMerged(), RECORDED.request, comprasTriage({ newIds }));
  const human = repairHumanPrompt(cursor, comprasBase(), []);
  const newLine = 'New ids fixed by the triage (use exactly these): autorizacaoRequerFornecedorCadastrado — rule, declared in rules';
  assert.equal(asSent(human), withLineAfterAllowed(RECORDED.human, `${RECORDED.ruleIdsLine}\n${newLine}`));
});

void test('an empty newIds list changes nothing', () => {
  const plain = repairHumanPrompt(comprasCursor(comprasMerged(), RECORDED.request), comprasBase(), []);
  const empty = repairHumanPrompt(comprasCursor(comprasMerged(), RECORDED.request, comprasTriage({ newIds: [] })), comprasBase(), []);
  assert.equal(empty, plain);
});

void test('the new ids line stands alone when no error cites another file, and the rest of the prompt is as it was', () => {
  const newIds = [{ id: 'nova', kind: 'rule' as const, owner: 'rules' as const }];
  const cursor = comprasCursor(comprasWithUniqueKeyError(), 'Add a unique key.', comprasTriage({ newIds }));
  const human = repairHumanPrompt(cursor, comprasBase(), []);
  const line = 'New ids fixed by the triage (use exactly these): nova — rule, declared in rules';
  const allowed = 'Allowed files: Fornecedor, SolicitacaoCompra, OpcaoFornecedor, PedidoCompra, index';
  assert.equal(human, GOLDEN.gateOntologyUniqueKey.replace(allowed, `${allowed}\n\n${line}`));
  assert.equal(human.includes('ids declared in'), false);
});

void test('without an error that cites another file and without new ids the repair prompt is what it was', () => {
  const now = repairCases((cursor, base, siblings) => repairHumanPrompt(cursor, base, siblings));
  assert.deepEqual(Object.keys(now).sort(), Object.keys(GOLDEN).sort());
  for (const name of Object.keys(GOLDEN)) assert.equal(now[name], GOLDEN[name], name);
});

/** The beforeFence photos predate the module-language line; drop that line only, keep the files as they were. */
function withoutLanguageLine(prompt: string): string {
  const line = nrpModuleLanguageLine('pt-BR');
  return prompt.replace(`\n\n${line}`, '').replace(`\n${line}`, '');
}

void test('without the two fence lines of each block the repair prompts are byte for byte the ones before the JSON blocks of l4_p4_279', () => {
  const before = JSON.parse(readFileSync(join(HERE, 'fixtures/beforeFence/repairPromptGolden.json'), 'utf8')) as Record<string, string>;
  assert.deepEqual(Object.keys(before).sort(), Object.keys(GOLDEN).sort());
  for (const name of Object.keys(before)) {
    assert.notEqual(withoutLanguageLine(GOLDEN[name]), before[name], `${name} now has its blocks`);
    assert.equal(stripNrpFences(withoutLanguageLine(GOLDEN[name])), before[name], name);
  }
  const recorded = JSON.parse(readFileSync(join(HERE, 'fixtures/beforeFence/recordedRepair.json'), 'utf8')) as Recorded;
  assert.equal(stripNrpFences(withoutLanguageLine(RECORDED.human)), recorded.human);
});
