/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/edit30/integrationMaps.test.ts" enhancement="_blank"/>

/**
 * l4_p4_284 s3: the integration edit of a New Release accepts `maps` on an arrival from a sibling, as a JSON value (the
 * form of l4_p4_279), and its prompt says what `maps` is. No model is called: the operations are the ones the model sends.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  NRP_INTEGRATION_SHAPE,
  buildNrpEditHumanPrompt,
  normalizeNrpEdit,
  type NrpFileScope,
} from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import type { NrpTriage } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';
import { validateNs5Integration } from '/_102035_/l2/solution/gates/integration70/gate.js';
import type { Ns5IntegrationArtifact, Ns5IntegrationItem } from '/_102035_/l2/solution/types.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function fixture(name: string): { integration: Ns5IntegrationArtifact; entities: Array<{ entityId: string }> } {
  return JSON.parse(readFileSync(path.join(HERE, '../../../solution/fixtures/integrationFit', `${name}.json`), 'utf8'));
}

/** The integration file of financeiro as it was before anyone wrote `maps`. */
function withoutMaps(): Record<string, unknown> {
  const { integration } = fixture('financeiro');
  return {
    ...integration,
    inbound: integration.inbound.map(({ maps: _maps, ...rest }) => rest),
  };
}

function scope(artifact: Record<string, unknown>): NrpFileScope {
  return { present: ['integration'], creates: [], files: [{ id: 'integration', artifact }] };
}

const MAPS = [
  { field: 'Titulo.pagadorId', from: '' },
  { field: 'Titulo.vencimento', from: '' },
  { field: 'Titulo.details.valor', from: 'Tab.details.total' },
];

function op(partial: Record<string, unknown>): Record<string, unknown> {
  return { file: 'integration', op: 'add', pointer: '/inbound/0/maps', expected: null, value: MAPS, reason: 'say where each field comes from', ...partial };
}

const triage: NrpTriage = {
  valid: true, reason: null, clarification: null, artifacts: ['integration'], targets: ['comandaFechada'], intent: 'Say where each field comes from.',
  mechanical: [], mechanicalOnly: false, assumptions: [], l3Notice: null,
};

void test('the integration edit accepts maps on an inbound row, written as a JSON value, and keeps the rest of the file', () => {
  const before = withoutMaps();
  const edited = normalizeNrpEdit('integration', { operations: [op({})] }, scope(before));
  assert.equal(edited.files.length, 1);
  const artifact = edited.files[0].artifact as { inbound: Ns5IntegrationItem[]; schemaVersion: string };
  assert.deepEqual(artifact.inbound[0].maps, MAPS);
  assert.deepEqual(artifact.inbound.slice(1), (before.inbound as Ns5IntegrationItem[]).slice(1));
  assert.equal(artifact.schemaVersion, (before as { schemaVersion: string }).schemaVersion);
});

void test('a row of maps is changed by a pointer into the list, and maps is removed as any other key', () => {
  const withMaps = { ...withoutMaps(), inbound: (withoutMaps().inbound as Ns5IntegrationItem[]).map((item, index) => (index === 0 ? { ...item, maps: MAPS } : item)) };
  const changed = normalizeNrpEdit('integration', {
    operations: [op({ op: 'set', pointer: '/inbound/0/maps/0/from', expected: '', value: 'Tab.details.total' })],
  }, scope(withMaps));
  assert.equal((changed.files[0].artifact as { inbound: Ns5IntegrationItem[] }).inbound[0].maps?.[0].from, 'Tab.details.total');
  const removed = normalizeNrpEdit('integration', {
    operations: [op({ op: 'remove', pointer: '/inbound/0/maps', expected: MAPS, value: null })],
  }, scope(withMaps));
  assert.equal('maps' in (removed.files[0].artifact as { inbound: Ns5IntegrationItem[] }).inbound[0], false);
});

void test('the edited file passes the gate of the integration, and a maps that is not a list does not', () => {
  const module = fixture('financeiro');
  const run = (artifact: unknown) => {
    const { inbound, outbound } = artifact as { inbound: Ns5IntegrationItem[]; outbound: Ns5IntegrationItem[] };
    return validateNs5Integration(inbound, outbound, [], {
      actors: [], entities: module.entities.map(entity => ({ entityId: entity.entityId })),
      registryModuleNames: ['comandaRestaurante', 'mensalidadesAcademia', 'ordenServicio'], sourcePrompt: '',
    }, [], []).issues.filter(issue => issue.severity === 'error' && issue.code.startsWith('NS5_INTEGRATION_MAPS'));
  };
  const ok = normalizeNrpEdit('integration', { operations: [op({})] }, scope(withoutMaps()));
  assert.deepEqual(run(ok.files[0].artifact), []);
  const wrong = normalizeNrpEdit('integration', { operations: [op({ value: { field: 'Titulo.vencimento', from: '' } })] }, scope(withoutMaps()));
  assert.deepEqual(run(wrong.files[0].artifact).map(issue => issue.code), ['NS5_INTEGRATION_MAPS_SHAPE']);
});

void test('the integration edit prompt says what maps is, in one sentence of the shape, and the other kinds do not', () => {
  assert.match(NRP_INTEGRATION_SHAPE, /An inbound event from a sibling module may carry maps: a list of \{ field, from \} rows/);
  assert.match(NRP_INTEGRATION_SHAPE, /from is an empty string when the producer has no such data\./);
  assert.match(NRP_INTEGRATION_SHAPE, /When `from` is filled, leave `whenMissing` out\./);
  const prompt = buildNrpEditHumanPrompt('Say where each field comes from.', triage, 'integration', [{ id: 'integration', artifact: { inbound: [], outbound: [] } }]);
  assert.equal(prompt.includes(NRP_INTEGRATION_SHAPE), true);
  assert.equal(buildNrpEditHumanPrompt('x', triage, 'rules', [{ id: 'rules', artifact: {} }]).includes(NRP_INTEGRATION_SHAPE), false);
  assert.doesNotMatch(NRP_INTEGRATION_SHAPE, /comanda|financeiro|titulo|pagador|stock|tab\b/i);
});
