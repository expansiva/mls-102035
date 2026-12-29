/// <mls fileReference="_102035_/l2/solution/helpers/sharedTypes.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import type { MdmDefField } from '/_102034_/l1/mdm/defs/ontologyTypes.js';
import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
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
  assert.deepEqual(readSharedTypes({ sharedTypes: { contact: [] } }), { document: [], contact: FOUR });
  assert.deepEqual(readSharedTypes({ sharedTypes: { contact: [3] } }).contact, FOUR);
  const filled = mergeSharedTypes({ sharedTypes: { document: ['CPF'], contact: [] } }, [role('Member', ['CPF'])]);
  assert.equal(filled.changed, true);
  assert.deepEqual((filled.projectJson.sharedTypes as { contact: string[] }).contact, FOUR);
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

function personContacts(contacts: Record<string, unknown>): Record<string, unknown> {
  return {
    entityId: 'Person',
    kind: 'role',
    record: { fields: { details: { fields: { base: { fields: { contacts } } } } } },
  };
}

function contactsOf(entity: Record<string, unknown>): {
  title?: string;
  description?: string;
  of?: string;
  fields: {
    type: { type: string; required?: boolean; title?: string; description?: string; values: unknown[] };
    value: { type: string; required?: boolean; maxLength?: number; title?: string; description?: string; indexedIn?: string };
    label: { type: string; description?: string };
  };
} {
  let cursor: Record<string, unknown> = entity;
  for (const key of ['record', 'fields', 'details', 'fields', 'base', 'fields', 'contacts']) {
    cursor = cursor[key] as Record<string, unknown>;
  }
  return cursor as ReturnType<typeof contactsOf>;
}

test('adoptSharedTypes: a role with contacts and only of receives the three Contact fields', () => {
  const roleEntity = personContacts({ of: 'Contact', collection: true, title: 'Contacts', description: 'Kept' });
  const adopted = adoptSharedTypes(roleEntity, { document: [], contact: ['PHONE', 'EMAIL'] });
  const contacts = contactsOf(adopted);
  assert.equal(contacts.of, 'Contact');
  assert.equal(contacts.title, 'Contacts');
  assert.equal(contacts.description, 'Kept');
  assert.equal(contacts.fields.type.type, 'enum');
  assert.equal(contacts.fields.type.required, true);
  assert.match(contacts.fields.type.description ?? '', /project list/);
  assert.deepEqual(contacts.fields.type.values, [{ value: 'PHONE', title: 'PHONE' }, { value: 'EMAIL', title: 'EMAIL' }]);
  assert.equal(contacts.fields.value.type, 'string');
  assert.equal(contacts.fields.value.required, true);
  assert.equal(contacts.fields.value.maxLength, 254);
  assert.equal(contacts.fields.label.type, 'string');
  assert.equal(roleEntity !== adopted, true);
  assert.equal(adoptSharedTypes(adopted, { document: [], contact: ['PHONE', 'EMAIL'] }), adopted);
});

test('adoptSharedTypes: two of the four contact codes come out as four, with the titles given', () => {
  const roleEntity = personContacts({
    fields: {
      type: {
        type: 'string',
        title: 'Kind',
        description: 'Which contact',
        values: [{ value: 'phone', title: 'Telephone' }, { value: 'EMAIL', title: 'Mail' }],
      },
      value: { type: 'string', title: 'Address', description: 'As sent' },
    },
  });
  const contacts = contactsOf(adoptSharedTypes(roleEntity, { document: [], contact: FOUR }));
  assert.equal(contacts.fields.type.title, 'Kind');
  assert.equal(contacts.fields.type.description, 'Which contact');
  assert.deepEqual(contacts.fields.type.values, [
    { value: 'PHONE', title: 'Telephone' },
    { value: 'WHATSAPP', title: 'WHATSAPP' },
    { value: 'EMAIL', title: 'Mail' },
    { value: 'OTHER', title: 'OTHER' },
  ]);
  assert.equal(contacts.fields.value.title, 'Address');
  assert.equal(contacts.fields.value.description, 'As sent');
  assert.equal(contacts.fields.value.maxLength, 254);
  assert.equal(contacts.fields.label.type, 'string');
  assert.match(contacts.fields.label.description ?? '', /Short label/);
});

test('adoptSharedTypes: a role without contacts stays the same object', () => {
  const plain = { entityId: 'Place', kind: 'role', record: { fields: { details: { fields: {} } } } };
  assert.equal(adoptSharedTypes(plain, { document: ['CPF'], contact: FOUR }), plain);
});

test('adoptSharedTypes: a missing label on contacts is filled in', () => {
  const roleEntity = personContacts({
    fields: {
      type: { type: 'enum', values: ['PHONE'] },
      value: { type: 'string', required: true },
    },
  });
  const contacts = contactsOf(adoptSharedTypes(roleEntity, { document: [], contact: ['PHONE'] }));
  assert.equal(contacts.fields.label.type, 'string');
  assert.equal(typeof contacts.fields.label.description, 'string');
});

const CONTACT_INDEX = 'mdm_tag:Contact.{type}';

/** Puts the mark on the imported platform type and puts back whatever was there, including on failure. */
function withContactIndex(check: () => void): void {
  const field: MdmDefField = mdm.types.Contact.value;
  const had = Object.hasOwn(field, 'indexedIn');
  const previous = field.indexedIn;
  try {
    check();
  } finally {
    if (had) field.indexedIn = previous;
    else delete field.indexedIn;
  }
}

test('adoptSharedTypes: a role with contacts copies indexedIn onto value and nothing else changes', () => {
  const source = { of: 'Contact', collection: true, title: 'Contacts', description: 'Kept' };
  const shared = { document: [] as string[], contact: ['PHONE', 'EMAIL'] };
  withContactIndex(() => {
    const field: MdmDefField = mdm.types.Contact.value;
    delete field.indexedIn;
    const plain = JSON.stringify(adoptSharedTypes(personContacts(source), shared));
    field.indexedIn = CONTACT_INDEX;
    const marked = adoptSharedTypes(personContacts(source), shared);
    const contacts = contactsOf(marked);
    assert.equal(contacts.fields.value.indexedIn, CONTACT_INDEX);
    delete contacts.fields.value.indexedIn;
    assert.equal(JSON.stringify(marked), plain);
  });
});

test('adoptSharedTypes: a wrong indexedIn on value returns to the platform, and a missing one comes back', () => {
  withContactIndex(() => {
    const field: MdmDefField = mdm.types.Contact.value;
    field.indexedIn = CONTACT_INDEX;
    const wrong = personContacts({
      fields: {
        type: { type: 'string', title: 'Kind' },
        value: { type: 'string', title: 'Address', description: 'As sent', indexedIn: 'other-table' },
      },
    });
    const replaced = contactsOf(adoptSharedTypes(wrong, { document: [], contact: ['PHONE'] }));
    assert.equal(replaced.fields.value.indexedIn, CONTACT_INDEX);
    assert.equal(replaced.fields.value.title, 'Address');
    assert.equal(replaced.fields.value.description, 'As sent');
    const erased = personContacts({
      fields: {
        type: { type: 'string' },
        value: { type: 'string', title: 'Address' },
      },
    });
    assert.equal(contactsOf(adoptSharedTypes(erased, { document: [], contact: ['PHONE'] })).fields.value.indexedIn, CONTACT_INDEX);
  });
});

test('adoptSharedTypes: a role without contacts and a table stay the same object while the mark is on', () => {
  withContactIndex(() => {
    const field: MdmDefField = mdm.types.Contact.value;
    field.indexedIn = CONTACT_INDEX;
    const plain = { entityId: 'Place', kind: 'role', record: { fields: { details: { fields: {} } } } };
    assert.equal(adoptSharedTypes(plain, { document: ['CPF'], contact: FOUR }), plain);
    const table = {
      entityId: 'Visit',
      kind: 'entity',
      record: { fields: { details: { fields: { base: { fields: { contacts: { type: 'object' } } } } } } },
    };
    assert.equal(adoptSharedTypes(table, { document: [], contact: FOUR }), table);
  });
});
