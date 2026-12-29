/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/finalize80/sharedTypes.test.ts" enhancement="_blank"/>

import test from 'node:test';
import assert from 'node:assert/strict';
import { l5ProjectAfterSharedTypes } from '/_102035_/l2/agentNewSolution5/steps/finalize80/agentNs5Finalize.js';

function role(values: string[], contacts = false): Record<string, unknown> {
  return {
    kind: 'role',
    record: {
      fields: {
        details: {
          fields: {
            identification: {
              fields: {
                docType: { type: 'enum', values },
              },
            },
            ...(contacts ? { base: { fields: { contacts: { type: 'object' } } } } : {}),
          },
        },
      },
    },
  };
}

test('the end writes the new type and keeps the rest of the file', async () => {
  const before = {
    appEnv: 'presentation',
    projectType: 'client',
    modules: [{ moduleName: 'shop' }],
    sharedTypes: { document: ['PASSPORT'], contact: ['EMAIL'], note: 'kept' },
  };
  const written = await l5ProjectAfterSharedTypes(before, [role(['Cpf'])]);
  assert.equal(written.changed, true);
  assert.deepEqual(written.projectJson.sharedTypes, {
    document: ['PASSPORT', 'CPF'],
    contact: ['EMAIL'],
    note: 'kept',
  });
  assert.equal(written.projectJson.appEnv, 'presentation');
  assert.deepEqual(written.projectJson.modules, [{ moduleName: 'shop' }]);
});

test('rebuilding the module does not drop a type already on the list', async () => {
  const before = {
    modules: [],
    sharedTypes: { document: ['CPF', 'CNPJ'], contact: ['PHONE', 'WHATSAPP', 'EMAIL', 'OTHER'] },
  };
  const written = await l5ProjectAfterSharedTypes(before, [role(['CPF'], true)]);
  assert.equal(written.changed, false);
  assert.deepEqual((written.projectJson.sharedTypes as { document: string[] }).document, ['CPF', 'CNPJ']);
});
