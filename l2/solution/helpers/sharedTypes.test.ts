/// <mls fileReference="_102035_/l2/solution/helpers/sharedTypes.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  adoptSharedTypes,
  DEFAULT_CONTACT_TYPES,
  mergeSharedTypes,
  readSharedTypes,
  sharedTypeCode,
} from '/_102035_/l2/solution/helpers/sharedTypes.js';

const FOUR = [...DEFAULT_CONTACT_TYPES];

test('readSharedTypes: missing key, non-text items, contact filled only when absent', () => {
  assert.deepEqual(readSharedTypes({}), { document: [], contact: FOUR });
  assert.deepEqual(readSharedTypes(null), { document: [], contact: FOUR });
  assert.deepEqual(readSharedTypes({ sharedTypes: 'nope' }), { document: [], contact: FOUR });
  assert.deepEqual(
    readSharedTypes({ sharedTypes: { document: ['CPF', 1, 'CNPJ'], contact: ['EMAIL', false] }, other: true }),
    { document: ['CPF', 'CNPJ'], contact: ['EMAIL'] },
  );
  assert.deepEqual(readSharedTypes({ sharedTypes: { document: ['X'] } }).contact, FOUR);
  assert.deepEqual(readSharedTypes({ sharedTypes: { contact: [] } }), { document: [], contact: [] });
});

test('sharedTypeCode: list spelling, then capitals', () => {
  const list = ['CPF', 'CNPJ'];
  assert.equal(sharedTypeCode('cpf', list), 'CPF');
  assert.equal(sharedTypeCode('Cpf', list), 'CPF');
  assert.equal(sharedTypeCode('CPF', list), 'CPF');
  assert.equal(sharedTypeCode('cédula', ['CEDULA']), 'CEDULA');
  assert.equal(sharedTypeCode('Passport', []), 'PASSPORT');
  assert.equal(sharedTypeCode('NationalId', []), 'NATIONAL_ID');
  assert.equal(sharedTypeCode('drivers-license', []), 'DRIVERS_LICENSE');
  assert.equal(sharedTypeCode('drivers_license', ['DRIVERS-LICENSE']), 'DRIVERS-LICENSE');
});

function role(entityId: string, values: unknown[]): Record<string, unknown> {
  return {
    entityId,
    kind: 'role',
    title: entityId,
    record: {
      fields: {
        details: {
          fields: {
            identification: {
              fields: {
                docType: { type: 'enum', title: 'Document type', description: 'Which document', values },
              },
            },
          },
        },
      },
    },
  };
}

test('adoptSharedTypes: role enum only, titles stay, duplicates drop, other entities are the same object', () => {
  const table = { entityId: 'Visit', kind: 'entity', record: { fields: {} } };
  assert.equal(adoptSharedTypes(table, { document: ['CPF'], contact: FOUR }), table);

  const already = role('Member', [{ value: 'CPF', title: 'Cadastro', description: 'Local' }]);
  assert.equal(adoptSharedTypes(already, { document: ['CPF'], contact: FOUR }), already);

  const mixed = role('Guest', [
    { value: 'Cpf', title: 'Cadastro de pessoa', description: 'Kept' },
    { value: 'CPF', title: 'Again', description: 'Dropped' },
    'cnpj',
  ]);
  const adopted = adoptSharedTypes(mixed, { document: ['CPF', 'CNPJ'], contact: FOUR });
  const docType = docTypeOf(adopted);
  assert.deepEqual(docType.values, [
    { value: 'CPF', title: 'Cadastro de pessoa', description: 'Kept' },
    'CNPJ',
  ]);
  assert.equal(docType.title, 'Document type');
  assert.equal(docType.description, 'Which document');
  assert.equal(mixed !== adopted, true);
  const kept = docTypeOf(mixed).values[0] as ({ value: string });
  assert.equal(kept.value, 'Cpf');
});

test('adoptSharedTypes: a code the format cannot hold stays as it came', () => {
  const only = role('Foreigner', [{ value: 'паспорт', title: 'Passport' }]);
  assert.equal(adoptSharedTypes(only, { document: ['CPF'], contact: FOUR }), only);

  const mixed = role('Visitor', ['паспорт', '护照', 'cpf']);
  assert.deepEqual(docTypeOf(adoptSharedTypes(mixed, { document: ['CPF'], contact: FOUR })).values, ['паспорт', '护照', 'CPF']);
});

function docTypeOf(entity: Record<string, unknown>): { title: string; description: string; values: ({ value: string } | string)[] } {
  let cursor: Record<string, unknown> = entity;
  for (const key of ['record', 'fields', 'details', 'fields', 'identification', 'fields', 'docType']) {
    cursor = cursor[key] as Record<string, unknown>;
  }
  return cursor as ({ title: string; description: string; values: ({ value: string } | string)[] });
}

test('mergeSharedTypes: append missing document codes, keep order and unknown keys, write contact when absent', () => {
  const passport = role('Traveler', ['Passport']);
  const again = role('Citizen', ['PASSPORT']);
  const first = mergeSharedTypes({ projectType: 'client', note: 1 }, [passport, again]);
  assert.equal(first.changed, true);
  assert.equal(first.projectJson.projectType, 'client');
  assert.equal(first.projectJson.note, 1);
  assert.deepEqual(first.projectJson.sharedTypes, { document: ['PASSPORT'], contact: FOUR });

  const ordered = mergeSharedTypes(
    { sharedTypes: { document: ['CNPJ', 'CPF'], extra: true }, keep: 'yes' },
    [role('One', ['cpf']), role('Two', [{ value: 'Passport', title: 'Pass' }]), role('Three', ['CNPJ'])],
  );
  assert.equal(ordered.changed, true);
  const shared = ordered.projectJson.sharedTypes as Record<string, unknown>;
  assert.deepEqual(shared.document, ['CNPJ', 'CPF', 'PASSPORT']);
  assert.deepEqual(shared.contact, FOUR);
  assert.equal(shared.extra, true);
  assert.equal(ordered.projectJson.keep, 'yes');

  const untouched = mergeSharedTypes(
    { sharedTypes: { document: ['PASSPORT', 'CPF'], contact: ['EMAIL'], extra: 2 }, flag: true },
    [role('One', ['Passport']), role('Two', ['cpf'])],
  );
  assert.equal(untouched.changed, false);
  assert.deepEqual(untouched.projectJson.sharedTypes, { document: ['PASSPORT', 'CPF'], contact: ['EMAIL'], extra: 2 });
  assert.equal(untouched.projectJson.flag, true);

  const table = { entityId: 'Visit', kind: 'entity' };
  const noTypes = mergeSharedTypes({ sharedTypes: { mystery: 1 } }, [table]);
  assert.equal(noTypes.changed, false);
  assert.deepEqual(noTypes.projectJson, { sharedTypes: { mystery: 1 } });

  const person = {
    entityId: 'Person',
    kind: 'role',
    record: { fields: { details: { fields: { base: { fields: { contacts: { type: 'object', collection: true } } } } } } },
  };
  const contactsOnly = mergeSharedTypes({ other: 'stay' }, [person]);
  assert.equal(contactsOnly.changed, true);
  assert.deepEqual(contactsOnly.projectJson, {
    other: 'stay',
    sharedTypes: { document: [], contact: FOUR },
  });
});
