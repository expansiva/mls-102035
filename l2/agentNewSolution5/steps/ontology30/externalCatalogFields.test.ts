/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/externalCatalogFields.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { buildNs5OntologyEntityHumanPrompt } from '/_102035_/l2/agentNewSolution5/steps/ontology30/agentNs5Ontology.js';
import { parseCatalogOutputFieldDetails, parseCatalogOutputFields } from '/_102035_/l2/solution/gates/externalEntity/contracts.js';
import { formatNs5ExternalCatalogFields } from '/_102035_/l2/solution/helpers/externalCatalogFields.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CM_SOURCE = readFileSync(path.join(HERE, '../../../../../mls-102034/l2/shared/contracts/connections/cm.ts'), 'utf8');

void test('l4_p4_251: the parser that checks the delivery also gives the type and the optional mark, with the same names in the same order', () => {
  const names = parseCatalogOutputFields(CM_SOURCE);
  const details = parseCatalogOutputFieldDetails(CM_SOURCE);
  assert.deepEqual(Object.keys(details), Object.keys(names));
  for (const [type, fields] of Object.entries(details)) assert.deepEqual(fields.map(field => field.name), names[type]);
  const card = details.CmAgentCard;
  assert.deepEqual(card.find(field => field.name === 'agentId'), { name: 'agentId', type: 'string', optional: false });
  assert.deepEqual(card.find(field => field.name === 'enabled'), { name: 'enabled', type: 'boolean', optional: false });
  assert.deepEqual(card.find(field => field.name === 'responsibleUserId'), { name: 'responsibleUserId', type: 'string', optional: true });
});

void test('l4_p4_251: the prompt of an external entity of the cm carries what listAgents and readAgent return', () => {
  const externalCatalogFields = formatNs5ExternalCatalogFields('cm', CM_SOURCE);
  const plan = {
    entities: [
      { entityId: 'Agent', kind: 'external', connectionId: 'cm' },
      { entityId: 'Item', kind: 'entity', family: 'tdm', class: 'core' },
    ],
    relationships: [],
  };
  const common = { sourcePrompt: 'p', userLanguage: 'en', actors: [], journeys: [], plan: plan as never, platformCatalog: '' };
  const prompt = buildNs5OntologyEntityHumanPrompt({ ...common, entityId: 'Agent', externalCatalogFields });
  assert.match(prompt, /## What the outside system delivers \(connection cm\)/);
  assert.match(prompt, /- cm\.listAgents · .*\n {2}returns: .*agentId \(string\).*enabled \(boolean\).*responsibleUserId \(string, optional\)/);
  assert.match(prompt, /- cm\.readAgent · .*\n {2}returns: .*agentId \(string\).*enabled \(boolean\).*responsibleUserId \(string, optional\)/);
  // A command is not listed: only the operations that read.
  assert.doesNotMatch(prompt, /cm\.updateAgent/);
  // An entity that is not external gets the same prompt as before: the section is not there.
  const own = buildNs5OntologyEntityHumanPrompt({ ...common, entityId: 'Item' });
  assert.doesNotMatch(own, /What the outside system delivers/);
  assert.equal(own, buildNs5OntologyEntityHumanPrompt({ ...common, entityId: 'Item', externalCatalogFields: '' }));
});

void test('l4_p4_251: no catalog, no source, or no query that returns fields gives no section', () => {
  assert.equal(formatNs5ExternalCatalogFields('notACatalog', CM_SOURCE), '');
  assert.equal(formatNs5ExternalCatalogFields('cm', '  '), '');
});
