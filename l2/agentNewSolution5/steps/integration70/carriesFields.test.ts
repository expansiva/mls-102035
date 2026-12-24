/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/integration70/carriesFields.test.ts" enhancement="_blank"/>

/**
 * l4_p4_456 s2: integration70 reads the fields of each record, the ones `carries` can name.
 * No model is called; the two modules are invented.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { buildNs5IntegrationHumanPrompt } from '/_102035_/l2/agentNewSolution5/steps/integration70/agentNs5Integration.js';
import type { Ns5OntologyAnyEntity } from '/_102035_/l2/solution/types.js';

const entity = (entityId: string, kind: string, fields: Record<string, unknown>): Ns5OntologyAnyEntity =>
  ({ schemaVersion: '2026-09-17-ns5-ontology-v3.1', entityId, kind, record: { fields } }) as unknown as Ns5OntologyAnyEntity;

const id = { type: 'uuid' };
const BOAT_CLUB = [
  entity('Berth', 'entity', {
    id,
    details: { type: 'object', fields: { pier: { type: 'string' }, gateKey: { type: 'string', secret: true }, vault: { type: 'object', secret: true, fields: { code: { type: 'string' } } } } },
  }),
  entity('TideTable', 'external', { id, height: { type: 'number' } }),
];
const SEED_BANK = [entity('Accession', 'entity', { id, species: { type: 'string' } })];

const CASES = [
  { records: BOAT_CLUB, lines: '- Berth: Berth.id, Berth.details, Berth.details.pier' },
  { records: SEED_BANK, lines: '- Accession: Accession.id, Accession.species' },
];

void test('l4_p4_456: before and after in the human prompt of two invented modules', () => {
  for (const { records, lines } of CASES) {
    const input = {
      sourcePrompt: 'x', userLanguage: 'en', actors: [], usedByRefs: [], siblings: [], inboundWriters: [], platformEventIds: [],
      entities: records.map(item => ({ entityId: item.entityId })),
    };
    const after = buildNs5IntegrationHumanPrompt({ ...input, records });
    const section = `## Fields of each record (what \`carries\` can name)\n${lines}\n`;
    assert.ok(after.includes(`- ${records[records.length - 1].entityId}\n${section}## Arrivals the processes wait for`), after);
    // What the model read before: the names of the entities and no field.
    const before = after.replace(section, '');
    assert.doesNotMatch(before, /\.id\b/u);
    assert.equal(before, buildNs5IntegrationHumanPrompt(input).replace('## Fields of each record (what `carries` can name)\n(none)\n', ''));
    assert.doesNotMatch(after, /gateKey|vault|TideTable\./u);
  }
});
