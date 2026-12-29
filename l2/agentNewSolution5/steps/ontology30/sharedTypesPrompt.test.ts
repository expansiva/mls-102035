/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/sharedTypesPrompt.test.ts" enhancement="_blank"/>

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeNs5OntologyPlanV3 } from '/_102035_/l2/solution/gates/ontology30/contractsV3.js';
import {
  buildNs5OntologyEntityHumanPrompt,
  formatNs5SharedTypes,
  ns5EntityWithSharedTypes,
} from '/_102035_/l2/agentNewSolution5/steps/ontology30/agentNs5Ontology.js';

const plan = normalizeNs5OntologyPlanV3({
  entities: [
    { entityId: 'Student', kind: 'role', family: 'mdm', subtype: 'Person', title: 'Student', description: 'A student.', displayField: 'details.identification.name' },
    { entityId: 'Vendor', kind: 'role', family: 'mdm', subtype: 'Company', title: 'Vendor', description: 'A vendor.', displayField: 'details.identification.name' },
    { entityId: 'Place', kind: 'role', family: 'mdm', subtype: 'Location', title: 'Place', description: 'A place.', displayField: 'details.identification.name' },
    { entityId: 'Machine', kind: 'entity', family: 'tdm', title: 'Machine', description: 'A machine.', displayField: 'name' },
  ],
  relationships: [],
}, 'shop');

const ask = (entityId: string, sharedTypes = '') => buildNs5OntologyEntityHumanPrompt({
  sourcePrompt: 'x', userLanguage: 'en', actors: [], journeys: [], plan, entityId, platformCatalog: '## Platform catalog', sharedTypes,
});

test('the request carries the project list on a person or company role, and not on a table', () => {
  const listed = formatNs5SharedTypes(plan.entities.find(item => item.entityId === 'Student'), ['CPF', 'PASSPORT'], ['PHONE', 'EMAIL']);
  assert.equal(listed, '## Types shared by the project\ndocument: CPF, PASSPORT\ncontact: PHONE, EMAIL');
  assert.match(ask('Student', listed), /## Types shared by the project\ndocument: CPF, PASSPORT\ncontact: PHONE, EMAIL/);
  assert.match(ask('Vendor', formatNs5SharedTypes(plan.entities.find(item => item.entityId === 'Vendor'), [])), /document: \(none yet\)\ncontact: \(none yet\)/);
  assert.equal(formatNs5SharedTypes(plan.entities.find(item => item.entityId === 'Place'), ['CPF']), '');
  assert.equal(formatNs5SharedTypes(plan.entities.find(item => item.entityId === 'Machine'), ['CPF']), '');
  assert.doesNotMatch(ask('Machine'), /## Types shared by the project/);
  assert.doesNotMatch(ask('Place'), /## Types shared by the project/);
});

test('an answer that says Cpf leaves as CPF', async () => {
  const role = {
    kind: 'role',
    record: {
      fields: {
        details: {
          fields: {
            identification: {
              fields: {
                docType: { type: 'enum', title: 'Document type', description: 'Which document', values: [{ value: 'Cpf', title: 'Cadastro' }] },
              },
            },
          },
        },
      },
    },
  };
  const adopted = await ns5EntityWithSharedTypes(role, { sharedTypes: { document: ['CPF'] } });
  const docType = adopted.record.fields.details.fields.identification.fields.docType;
  assert.equal(docType.values[0].value, 'CPF');
  assert.equal(docType.title, 'Document type');
});

test('the choice code accepts an underscore after the first letter', () => {
  const schema = JSON.parse(readFileSync(new URL('../../schemas/ontology-entity-v3.schema.json', import.meta.url), 'utf8')) as {
    $defs: { value: { properties: { value: { pattern: string } } } };
  };
  const pattern = new RegExp(schema.$defs.value.properties.value.pattern);
  assert.equal(pattern.test('NATIONAL_ID'), true);
  assert.equal(pattern.test('_CPF'), false);
});
