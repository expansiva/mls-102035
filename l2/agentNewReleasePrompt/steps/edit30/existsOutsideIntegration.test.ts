/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/edit30/existsOutsideIntegration.test.ts" enhancement="_blank" />

// l4_p4_297: an id the triage cites that is already declared in integration (an arrival, an event, a connection, a plugin,
// an external system) is not a new entity. The recorded case is the controleEstoque resend of l4_p4_289: the triage targets were
// entradaEstoqueRegistrada (the inbound id), StockMovement and movementType, and the ontology prompt listed the inbound id in Creates.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { NrpModuleArtifacts } from '/_102035_/l2/agentNewReleasePrompt/helpers/compactIndex.js';
import { nrpJsonValueBlock } from '/_102035_/l2/agentNewReleasePrompt/helpers/jsonBlock.js';
import { buildNrpEditHumanPrompt, nrpFileScope } from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import type { NrpTriage } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** The controleEstoque artifacts as the L4 held them at the resend (copied from the module's .defs.ts files). */
function controleEstoque(): NrpModuleArtifacts {
  const base = JSON.parse(readFileSync(path.join(HERE, 'fixtures/existsOutsideIntegration/controleEstoque.json'), 'utf8')) as Record<string, unknown>;
  return { ...base, journeyIndex: { journeys: [] }, journeys: [] } as unknown as NrpModuleArtifacts;
}

function triageOf(targets: string[]): NrpTriage {
  return {
    valid: true, reason: null, clarification: null, artifacts: ['ontology'], targets, intent: 'The arrival creates a stock movement.',
    mechanical: [], mechanicalOnly: false, assumptions: [], l3Notice: null,
  };
}

function promptOf(artifacts: NrpModuleArtifacts, targets: string[]): { human: string; creates: string[]; present: string[] } {
  const triage = triageOf(targets);
  const scope = nrpFileScope(artifacts, 'ontology', triage, [], []);
  const human = buildNrpEditHumanPrompt('request', triage, 'ontology', scope.files, [], scope.creates);
  return { human, creates: scope.creates, present: scope.present };
}

function createsBlock(human: string): string {
  const start = human.indexOf('Creates:\n');
  assert.ok(start >= 0, 'Creates is in the prompt');
  return human.slice(start, human.indexOf('\n\n', start));
}

void test('recorded controleEstoque resend: the inbound id is not in Creates and StockMovement stays an allowed file', () => {
  const { human, creates, present } = promptOf(controleEstoque(), ['entradaEstoqueRegistrada', 'StockMovement', 'movementType']);
  assert.deepEqual(creates, []);
  assert.equal(createsBlock(human), `Creates:\n${nrpJsonValueBlock([])}`);
  assert.ok(present.includes('StockMovement'), 'StockMovement is an allowed file');
  assert.match(human, /Allowed files:\n(?:.*\n)*?StockMovement — named by triage/u);
});

void test('an id declared in integration (inbound, event, outbound, connection, plugin, external system) is not a new file', () => {
  const artifacts = controleEstoque();
  artifacts.integration = {
    ...artifacts.integration,
    inbound: [{ id: 'arrivalId', kind: 'event', event: 'arrivalEvent', from: 'compras', description: 'in', entityRefs: [] }],
    outbound: [{ id: 'sentId', kind: 'event', event: 'sentEvent', to: 'any', description: 'out', entityRefs: [] }],
    plugins: [{ pluginId: 'mailPlugin', description: 'mail', usedBy: [] }],
    connections: [{ connectionId: 'catalogConn', operationId: 'op', direction: 'call', usedBy: [], description: 'call' }],
    externalSystems: [{ id: 'erpSystem', title: 'ERP', description: 'erp', settings: [], operations: [] }],
  } as unknown as NrpModuleArtifacts['integration'];
  const ids = ['arrivalId', 'arrivalEvent', 'sentId', 'sentEvent', 'mailPlugin', 'catalogConn', 'erpSystem'];
  for (const id of ids) assert.deepEqual(promptOf(artifacts, [id]).creates, [], id);
});

void test('an id that exists nowhere still goes to Creates, with the integration ids next to it', () => {
  const { human, creates } = promptOf(controleEstoque(), ['entradaEstoqueRegistrada', 'ghostEntity', 'StockMovement']);
  assert.deepEqual(creates, ['ghostEntity']);
  assert.equal(createsBlock(human), `Creates:\n${nrpJsonValueBlock(['ghostEntity'])}`);
});
