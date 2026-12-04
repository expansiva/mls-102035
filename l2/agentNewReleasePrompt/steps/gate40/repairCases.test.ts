/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/gate40/repairCases.test.ts" enhancement="_blank" />

// Test support: the module of the recorded run and the repair prompts of cases that must not change.
// `repairCases` is called with the repair prompt builder under test; the golden file holds what the code before l4_p4_275 P2 built.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NrpModuleArtifacts } from '/_102035_/l2/agentNewReleasePrompt/helpers/compactIndex.js';
import { buildNrpRepairHumanPrompt, type NrpGateIssue } from '/_102035_/l2/agentNewReleasePrompt/helpers/releaseGate.js';
import type { NrpGateCursor } from '/_102035_/l2/agentNewReleasePrompt/steps/gate40/gate40.js';
import type { NrpTriage } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';

const HERE = dirname(fileURLToPath(import.meta.url));

export type RepairPromptOf = (
  cursor: NrpGateCursor,
  baseArtifacts: NrpModuleArtifacts,
  siblingSystems: readonly never[],
) => string;

interface ComprasFixture {
  base: NrpModuleArtifacts;
  recorded: { ontologyIndex: unknown; solicitacaoCompra: unknown };
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function fixture(): ComprasFixture {
  return JSON.parse(readFileSync(join(HERE, 'fixtures/comprasRepair.json'), 'utf8')) as ComprasFixture;
}

/** The module the recorded run started from (the promoted `tobe/plan` of the compras module). */
export function comprasBase(): NrpModuleArtifacts {
  return fixture().base;
}

/** The module after the two edits of the recorded run: the entity cites a rule id the rules file does not declare. */
export function comprasMerged(): NrpModuleArtifacts {
  const data = fixture();
  const merged = clone(data.base);
  merged.ontologyIndex = clone(data.recorded.ontologyIndex) as NrpModuleArtifacts['ontologyIndex'];
  const at = merged.entities.findIndex(entity => entity.entityId === 'SolicitacaoCompra');
  merged.entities[at] = clone(data.recorded.solicitacaoCompra) as NrpModuleArtifacts['entities'][number];
  (merged.rules as { rules: Record<string, string> }).rules.autorizacaoRequerFornecedorCadastrado =
    'Authorizing with an option that has no supplier requires the supplier to be registered first.';
  return merged;
}

/** The merged module with every cited rule declared and one unique key on a field the entity does not have. */
export function comprasWithUniqueKeyError(): NrpModuleArtifacts {
  const merged = comprasMerged();
  (merged.rules as { rules: Record<string, string> }).rules.autorizacaoExigeFornecedorCadastrado = 'The id the entity cites is declared, so no error cites another file.';
  const at = merged.entities.findIndex(entity => entity.entityId === 'SolicitacaoCompra');
  (merged.entities[at] as unknown as { uniqueKeys: string[][] }).uniqueKeys = [['campoQueNaoExiste']];
  return merged;
}

export const COMPRAS_TARGETS = ['Fornecedor', 'SolicitacaoCompra', 'OpcaoFornecedor', 'PedidoCompra'];

export function comprasTriage(extra: Partial<NrpTriage> = {}): NrpTriage {
  return {
    valid: true, reason: null, clarification: null, artifacts: ['ontology', 'rules'], targets: COMPRAS_TARGETS,
    intent: 'Make the supplier optional.', mechanical: [], mechanicalOnly: false, assumptions: [], ...extra,
  };
}

export function comprasCursor(
  merged: NrpModuleArtifacts,
  request: string,
  triage: NrpTriage = comprasTriage(),
  repaired: NrpGateCursor['repaired'] = [],
): NrpGateCursor {
  return {
    moduleName: 'compras', request, triage, repaired, modelCalls: 1,
    applied: [{ mode: 'apply', kind: null, artifact: merged }],
  };
}

/** Cases whose errors do not cite a file of another type. Their prompt must stay as it was. */
export function repairCases(repairPromptOf: RepairPromptOf): Record<string, string> {
  const base = comprasBase();
  const cases: Record<string, string> = {};

  const badRule = comprasMerged();
  (badRule.rules as { rules: Record<string, string> }).rules.BadId = '';
  cases.gateRulesId = repairPromptOf(comprasCursor(badRule, 'Add a rule.', comprasTriage({ artifacts: ['rules'], targets: [] })), base, []);

  const badKey = comprasWithUniqueKeyError();
  cases.gateOntologyUniqueKey = repairPromptOf(comprasCursor(badKey, 'Add a unique key.'), base, []);

  const earlier = [{ kind: 'ontology' as const, keys: ['earlier'], lines: ['NS5_FINALIZE_I9 ontology.Produto.uniqueKeys[0][0]: Unknown field x.'] }];
  cases.gateOntologyUniqueKeyAfterRepair = repairPromptOf(comprasCursor(badKey, 'Add a unique key.', comprasTriage(), earlier), base, []);

  const twin: NrpGateIssue = { kind: 'coherence', code: 'NS5_JOURNEY_TWIN', message: 'Journeys a, b are twins: same actor (gestor).', path: 'journeys' };
  const stepKind: NrpGateIssue = { kind: 'journeys', code: 'NS5_JOURNEY_STEP_KIND', message: 'Unknown step kind view.', path: 'journeys[0].steps[2].kind' };
  const catalog = [
    { id: 'index', artifact: { journeys: [{ journeyId: 'a' }, { journeyId: 'b' }] } },
    { id: 'a', artifact: { journeyId: 'a' } },
    { id: 'b', artifact: { journeyId: 'b' } },
  ];
  cases.builderTwin = buildNrpRepairHumanPrompt('Duplicate a task.', 'journeys', [twin, stepKind], catalog, ['a', 'index'], { rule: 'Shape rule.', file: catalog[1] }, ['NS5_X earlier']);
  cases.builderPlain = buildNrpRepairHumanPrompt('Duplicate a task.', 'journeys', [stepKind], catalog);
  return cases;
}
