/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/edit30/sharedTypes.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { buildNrpEditHumanPrompt, normalizeNrpEdit, type NrpFileScope } from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import type { NrpTriage } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';

const triage = { intent: 'Rename the document.', targets: ['Member'], artifacts: ['ontology'] } as NrpTriage;

const person = {
  id: 'Member',
  artifact: {
    kind: 'role', subtype: 'Person', entityId: 'Member',
    record: { fields: { details: { fields: { identification: { fields: {
      docType: { type: 'enum', title: 'Document', values: ['Cpf'] },
    } } } } } },
  },
};

const scope: NrpFileScope = { present: ['Member'], creates: [], files: [person] };

void test('l4_p4_480 s3: an ontology request carries the project list when a file is a person or company role', () => {
  const place = { id: 'Place', artifact: { kind: 'role', subtype: 'Location', entityId: 'Place' } };
  const table = { id: 'Machine', artifact: { kind: 'entity', entityId: 'Machine' } };
  const prompt = buildNrpEditHumanPrompt('Rename it.', triage, 'ontology', [person, place, table], [], [], [], null, null, '', null, { document: ['CPF', 'PASSPORT'], contact: ['PHONE', 'EMAIL'] });
  assert.match(prompt, /## Types shared by the project\ndocument: CPF, PASSPORT\ncontact: PHONE, EMAIL/);
  assert.equal(buildNrpEditHumanPrompt('Rename it.', triage, 'ontology', [place], [], [], [], null, null, '', null, { document: [], contact: [] }).includes('## Types shared by the project'), false);
  assert.equal(buildNrpEditHumanPrompt('Rename it.', triage, 'ontology', [table], [], [], [], null, null, '', null, { document: ['CPF'], contact: [] }).includes('## Types shared by the project'), false);
  assert.equal(buildNrpEditHumanPrompt('Rename it.', triage, 'ontology', [person]).includes('## Types shared by the project'), false);
  assert.match(buildNrpEditHumanPrompt('Rename it.', triage, 'ontology', [person], [], [], [], null, null, '', null, { document: [], contact: ['EMAIL'] }), /document: \(none yet\)\ncontact: EMAIL/);
});

void test('l4_p4_480 s3: a role the edit changes takes the project spelling; one it leaves does not', () => {
  const shared = { document: ['CPF'], contact: ['PHONE', 'WHATSAPP', 'EMAIL', 'OTHER'] };
  const edited = normalizeNrpEdit('ontology', {
    operations: [{
      file: 'Member', op: 'set', pointer: '/record/fields/details/fields/identification/fields/docType/title',
      expected: 'Document', value: 'Document type', reason: 'clearer title',
    }],
  }, scope, { shared });
  const docType = (edited.files[0].artifact as {
    record: { fields: { details: { fields: { identification: { fields: { docType: { title: string; values: string[] } } } } } } };
  }).record.fields.details.fields.identification.fields.docType;
  assert.equal(docType.title, 'Document type');
  assert.deepEqual(docType.values, ['CPF']);

  const left = normalizeNrpEdit('ontology', { operations: [] }, scope, { shared });
  assert.equal(left.files.length, 0);
});
