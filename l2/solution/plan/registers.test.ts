/// <mls fileReference="_102035_/l2/solution/plan/registers.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { planRegisters, type PlanRegisters } from '/_102035_/l2/solution/plan/registers.js';
import { planRegisterTexts } from '/_102035_/l2/solution/plan/registerTexts.js';
import { REGISTER_ERROR_CODES } from '/_102035_/l2/solution/plan/types.js';
import type {
  Ns5AccessActor,
  Ns5AccessArtifact,
  Ns5JourneyArtifact,
  Ns5JourneyStep,
  Ns5OntologyEntityV3,
} from '/_102035_/l2/solution/types.js';

type Raw = Record<string, unknown>;

const root = { id: { type: 'uuid', filledBy: 'platform' }, version: { type: 'integer', filledBy: 'platform' } };

const table = (entityId: string, fields: Raw, extra: Raw = {}): Ns5OntologyEntityV3 => ({
  entityId, kind: 'entity', displayField: 'name', relationships: {},
  storage: { target: 'moduleDatabase', table: `shop_${entityId.toLowerCase()}` },
  record: { fields: { ...root, ...fields } }, ...extra,
}) as unknown as Ns5OntologyEntityV3;

const role = (entityId: string, branch: Raw, extra: Raw = {}): Ns5OntologyEntityV3 => ({
  entityId, kind: 'role', subtype: 'Person', roleTag: `shop.${entityId}`,
  displayField: 'details.identification.name', relationships: {},
  record: { fields: { ...root, details: { type: 'object', fields: {
    identification: { type: 'object', owner: 'platform', fields: {
      subtype: { type: 'enum', filledBy: 'platform', values: ['Person'] },
      name: { type: 'string', required: true, maxLength: 200, title: 'Name' },
      status: { type: 'enum', filledBy: 'platform', values: ['Active', 'Inactive'] },
      tags: { type: 'string', collection: true, filledBy: 'platform' },
      docType: { type: 'enum', values: [{ value: 'CPF', title: 'CPF' }] },
      docId: { type: 'string' },
    } },
    shop: { type: 'object', owner: 'module', fields: branch },
  } } } }, ...extra,
}) as unknown as Ns5OntologyEntityV3;

const PLAN_FIELDS: Raw = {
  name: { type: 'string', required: true, title: 'Name' },
  period: { type: 'enum', values: [{ value: 'month', title: 'Monthly' }, 'year'] },
  emUso: { type: 'boolean' },
  inUse: { type: 'boolean' },
  total: { type: 'money', derived: true },
  number: { type: 'integer', filledBy: 'module' },
  details: { type: 'object', fields: {
    price: { type: 'money', required: true, min: 0.01 },
    day: { type: 'integer', min: 1, max: 31, default: 5 },
    since: { type: 'date' },
    note: { type: 'text', pattern: '^.+$' },
    colors: { type: 'string', collection: true },
    address: { type: 'object', fields: { street: { type: 'string', required: true } } },
    items: { type: 'object', collection: true, fields: { label: { type: 'string' } } },
    password: { type: 'string', secret: true },
    name: { type: 'string' },
  } },
};

const link = (to: string, via: string, direction: 'from' | 'to') => ({ to, via, mode: 'fk', direction });

const PLAN = table('Plan', PLAN_FIELDS, {
  uniqueKeys: [['name', 'period']],
  relationships: { enrollments: link('Enrollment', 'Enrollment.planId', 'to') },
});
const ENROLLMENT = table('Enrollment', { name: { type: 'string' }, planId: { type: 'record', to: ['Plan'] } }, {
  relationships: { plan: link('Plan', 'Enrollment.planId', 'from') },
});
const STUDENT = role('Student', {
  inUse: { type: 'boolean', filledBy: 'module' },
  contacts: { type: 'object', collection: true, of: 'ContactSummary' },
});
const TEACHER = role('Teacher', {});

const step = (stepId: string, kind: Ns5JourneyStep['kind'], entity: string,
  where: 'module' | 'organization' = 'module'): Ns5JourneyStep => ({
  stepId, kind, entity, title: stepId, description: stepId,
  ...(kind === 'crudDeactivate' ? { deactivate: { where, why: 'history', confirm: 'Sure?' } } : {}),
});

const settings = (actorRef: string, steps: Ns5JourneyStep[]): Ns5JourneyArtifact =>
  ({ journeyId: `settings${actorRef}`, group: 'settings', business: { actorRef, steps } }) as unknown as Ns5JourneyArtifact;

const access = (actors: { actorId: string; personEntity?: string }[]): Ns5AccessArtifact =>
  ({ actors: actors as Ns5AccessActor[], grants: [] }) as unknown as Ns5AccessArtifact;

function build(journeys: Ns5JourneyArtifact[], entities: Ns5OntologyEntityV3[],
  actors: { actorId: string; personEntity?: string }[] = [{ actorId: 'manager' }, { actorId: 'clerk' }]): PlanRegisters {
  return planRegisters({ moduleName: 'shop', sources: { access: access(actors), journeys, entities } });
}

const only = (result: PlanRegisters) => {
  assert.equal(result.registers.length, 1, JSON.stringify(result.misfits));
  return result.registers[0];
};

void test('registers.ts and registerTexts.ts stay pure', () => {
  for (const file of ['./registers.ts', './registerTexts.ts']) {
    const source = readFileSync(new URL(file, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.equal(/from 'node:|solution\/fs\.js|\bmls\./.test(source), false, file);
  }
});

void test('a table register: what is filled, what is only seen, keys, filters and operations', () => {
  const result = build([settings('manager', [step('keepPlan', 'crudDeactivate', 'Plan')])], [PLAN, ENROLLMENT]);
  const register = only(result);
  assert.equal(register.pageId, 'settings');
  assert.equal(register.step, 'settingsmanager.keepPlan');
  assert.deepEqual(register.store, { in: 'module', table: 'shop_plan' });
  assert.deepEqual(register.inUse, { field: 'Plan.inUse', on: true, off: false, where: 'module' });
  assert.deepEqual(register.fields.map(field => field.field.slice('Plan.'.length)), ['name', 'period', 'emUso',
    'details.price', 'details.day', 'details.since', 'details.note', 'details.colors', 'details.address', 'details.name']);
  assert.deepEqual(register.readOnly.map(field => field.field), ['Plan.number']);
  assert.deepEqual(register.filters, ['period', 'emUso']);
  assert.deepEqual(register.unique, [[register.display, 'period']]);
  assert.deepEqual(register.order, [register.display]);
  assert.deepEqual(register.pointedAtBy, [{ entity: 'Enrollment', field: 'Enrollment.planId' }]);
  assert.deepEqual(register.operations.map(row => row.name), ['list', 'create', 'update', 'deactivate', 'reactivate']);
  assert.equal(register.operations[0].operationId, 'web.settings.listPlan');
  assert.equal(register.operations[0].route, 'shop.settings.listPlan');
  assert.deepEqual(register.rules, []);
  assert.deepEqual(result.misfits, [
    { entity: 'Plan', reason: 'objectList', field: 'Plan.details.items', title: 'items' },
    { entity: 'Plan', reason: 'secretField', field: 'Plan.details.password', title: 'password' },
  ]);
});

void test('every part of a field comes from the ontology', () => {
  const register = only(build([settings('manager', [step('keepPlan', 'crud', 'Plan')])], [PLAN]));
  const at = (path: string) => register.fields.find(field => field.field === `Plan.${path}`)!;
  assert.deepEqual(at('period').values, [{ value: 'month', title: 'Monthly' }, { value: 'year', title: 'year' }]);
  assert.deepEqual(at('details.price'), {
    key: 'price', field: 'Plan.details.price', title: 'price', type: 'money', required: true, min: 0.01,
  });
  assert.equal(at('details.day').max, 31);
  assert.equal(at('details.day').default, 5);
  assert.equal(at('details.note').pattern, '^.+$');
  assert.equal(at('details.colors').list, true);
  assert.deepEqual(at('details.address').fields?.map(field => [field.key, field.required]), [['street', true]]);
  assert.equal(register.inUse, null);
  assert.deepEqual(register.operations.map(row => row.name), ['list', 'create', 'update', 'delete']);
});

void test('two fields with the same name take the path in the key', () => {
  const register = only(build([settings('manager', [step('keepPlan', 'crud', 'Plan')])], [PLAN]));
  const keyAt = (path: string) => register.fields.find(field => field.field === `Plan.${path}`)?.key;
  assert.deepEqual([keyAt('name'), keyAt('details.name'), keyAt('details.price')], ['name', 'detailsName', 'price']);
  const keys = register.fields.map(field => field.key);
  assert.equal(new Set(keys).size, keys.length, keys.join(','));
});

void test('a reference of a fk relationship brings a choice and `options`', () => {
  const register = only(build([settings('clerk', [step('keepEnrollment', 'crud', 'Enrollment')])], [PLAN, ENROLLMENT]));
  assert.deepEqual(register.fields.find(field => field.key === 'planId')?.refersTo, { entity: 'Plan', display: 'name' });
  assert.deepEqual(register.filters, ['planId']);
  assert.equal(register.operations.at(-1)?.name, 'options');
});

void test('a role of the MDM: the two places of "in use", and how to know it already exists', () => {
  const inModule = only(build([settings('clerk', [step('keepStudent', 'crudDeactivate', 'Student')])], [STUDENT]));
  assert.deepEqual(inModule.store, { in: 'mdm', subtype: 'Person', roleTag: 'shop.Student' });
  assert.deepEqual(inModule.inUse, { field: 'Student.details.shop.inUse', on: true, off: false, where: 'module' });
  assert.equal(inModule.display, 'name');
  assert.deepEqual(inModule.fields.map(field => field.key), ['name', 'docType', 'docId']);
  assert.deepEqual(inModule.readOnly.map(field => field.key), ['status']);
  assert.deepEqual(inModule.matchBy, [['docType', 'docId']]);
  assert.deepEqual(inModule.search, ['name', 'docId']);

  const inOrganization = only(build(
    [settings('clerk', [step('keepStudent', 'crudDeactivate', 'Student', 'organization')])], [STUDENT]));
  assert.deepEqual(inOrganization.inUse, {
    field: 'Student.details.identification.status', on: 'Active', off: 'Inactive', where: 'organization',
  });
  assert.deepEqual(inOrganization.readOnly, []);
});

void test('a contact stays out of the register and is said', () => {
  const result = build([settings('clerk', [step('keepStudent', 'crudDeactivate', 'Student')])], [STUDENT]);
  assert.deepEqual(result.misfits, [{ entity: 'Student', reason: 'contact', field: 'Student.details.shop.contacts', title: 'contacts' }]);
});

void test('what does not fit the form is listed and the rest goes on', () => {
  const result = build([
    settings('manager', [
      step('keepTeacher', 'crudDeactivate', 'Teacher'),
      step('eraseStudent', 'crud', 'Student'),
      step('keepGhost', 'crud', 'Ghost'),
      step('keepPlan', 'crud', 'Plan'),
    ]),
    settings('clerk', [step('keepPlanToo', 'crud', 'Plan')]),
  ], [TEACHER, STUDENT, PLAN], [{ actorId: 'manager' }, { actorId: 'clerk' }, { actorId: 'teacher', personEntity: 'Teacher' }]);
  assert.deepEqual(result.registers.map(register => [register.entity, register.pageId]), [['Plan', 'settingsManager']]);
  assert.deepEqual(result.misfits.filter(misfit => !misfit.field), [
    { entity: 'Teacher', reason: 'loginPerson' },
    { entity: 'Student', reason: 'mdmDelete' },
    { entity: 'Ghost', reason: 'noEntity' },
    { entity: 'Plan', reason: 'secondKeeper' },
  ]);
});

void test('a module of the older form has no register', () => {
  const old = { ...settings('manager', []), tables: [{ entity: 'Plan', maintenance: 'CRUD' }] } as Ns5JourneyArtifact;
  assert.deepEqual(build([old], [PLAN]), { registers: [], misfits: [] });
});

void test('every language has every sentence, and an unknown one reads in English', () => {
  for (const language of ['en', 'pt-BR', 'es']) {
    const texts = planRegisterTexts(language);
    assert.deepEqual(Object.keys(texts.errors), [...REGISTER_ERROR_CODES], language);
    assert.ok(Object.values(texts.misfits).every(Boolean) && texts.confirmDelete && texts.settingsLabel && texts.consentRequired && texts.inactiveInOrganization, language);
  }
  assert.equal(planRegisterTexts('fr'), planRegisterTexts('en'));
  assert.notEqual(planRegisterTexts('pt-BR'), planRegisterTexts('en'));
});

const consent = (extra: Raw = {}): Raw => ({ type: 'object', of: 'PrivacyConsent', required: true, fields: {
  consentedAt: { type: 'timestamp', required: true },
  recordedBy: { type: 'string', filledBy: 'platform' },
}, ...extra });

void test('a reusable type goes in by its fields; without them, or as a list, it stays out and says if it was required', () => {
  const result = build([settings('manager', [step('keepPlan', 'crud', 'Plan')])], [table('Plan', {
    name: { type: 'string', required: true },
    privacy: consent(),
    opaque: { type: 'object', of: 'PrivacyConsent', required: true },
    many: consent({ collection: true, required: false }),
  })]);
  const register = only(result);
  assert.deepEqual(register.fields.map(field => field.key), ['name', 'privacy']);
  assert.deepEqual(register.fields[1].fields?.map(field => field.key), ['consentedAt']);
  assert.deepEqual(result.misfits, [
    { entity: 'Plan', reason: 'unsupportedField', field: 'Plan.opaque', title: 'opaque', required: true },
    { entity: 'Plan', reason: 'objectList', field: 'Plan.many', title: 'many' },
  ]);
});

void test('the search takes only text, and an internal number or an empty object is not shown', () => {
  const result = build([settings('manager', [step('keepPlan', 'crud', 'Plan')])], [table('Plan', {
    period: { type: 'enum', values: ['month'] },
    ownerId: { type: 'uuid', filledBy: 'platform' },
    stamp: { type: 'object', fields: { by: { type: 'string', filledBy: 'module' } } },
  }, { displayField: 'period' })]);
  const register = only(result);
  assert.equal(register.display, 'period');
  assert.deepEqual(register.search, []);
  assert.deepEqual(register.readOnly, []);
  assert.deepEqual(register.fields.map(field => field.key), ['period']);
  assert.deepEqual(result.misfits, []);
});

void test('a `sku` of the module identifies nothing in the organization; the one of the platform does', () => {
  const ofModule = only(build([settings('clerk', [step('keepStudent', 'crudDeactivate', 'Student')])],
    [role('Student', { sku: { type: 'string' } })]));
  assert.deepEqual(ofModule.matchBy, [['docType', 'docId']]);
  const item = {
    ...role('Item', {}),
    record: { fields: { ...root, details: { type: 'object', fields: {
      identification: { type: 'object', owner: 'platform', fields: { name: { type: 'string' }, sku: { type: 'string' } } },
    } } } },
  } as unknown as Ns5OntologyEntityV3;
  assert.deepEqual(only(build([settings('clerk', [step('keepItem', 'crudDeactivate', 'Item')])], [item])).matchBy, [['sku']]);
});


test('the country is asked only of a person or a company', () => {
  const place = (subtype: string) => role('Place', {}, { subtype });
  const withCountry = (entity: Ns5OntologyEntityV3) => {
    const identification = entity.record.fields.details.fields!.identification;
    Object.assign(identification.fields!, { countryCode: { type: 'string', required: true, maxLength: 2, default: 'US' } });
    return entity;
  };
  for (const [subtype, asked] of [['Person', true], ['Company', true], ['Product', false], ['Location', false]] as const) {
    const out = planRegisters({
      moduleName: 'shop',
      sources: {
        access: { actors: [{ actorId: 'manager' } as unknown as Ns5AccessActor] } as unknown as Ns5AccessArtifact,
        journeys: [{
          journeyId: 'settingsManager', group: 'settings',
          business: { actorRef: 'manager', steps: [step('keepPlace', 'crudDeactivate', 'Place')] },
        } as unknown as Ns5JourneyArtifact],
        entities: [withCountry(place(subtype))],
      },
    });
    const [register] = out.registers;
    const country = [...register.fields, ...register.readOnly].find(field => field.key === 'countryCode');
    assert.equal(!!country, asked, subtype);
    // Still required, and with no country of the platform filled in; another default stays.
    if (country) assert.deepEqual([country.required, 'default' in country], [true, false], subtype);
    assert.deepEqual(out.misfits, [], subtype);
  }
});

test('a contact kept only as a link or a capability is said once for the register', () => {
  const channel = role('PatientContact', {}, { subtype: 'ContactChannel' });
  const said = (extra: Raw, branch: Raw = {}) => planRegisters({
    moduleName: 'shop',
    sources: {
      access: { actors: [{ actorId: 'manager' } as unknown as Ns5AccessActor] } as unknown as Ns5AccessArtifact,
      journeys: [{
        journeyId: 'settingsManager', group: 'settings',
        business: { actorRef: 'manager', steps: [step('keepPatient', 'crudDeactivate', 'Patient')] },
      } as unknown as Ns5JourneyArtifact],
      entities: [role('Patient', branch, { capabilities: {}, ...extra }), channel],
    },
  }).misfits;
  const has = (to: string, required?: boolean) => ({ relationships: { contact: { to, via: 'HasContact', mode: 'mdmRelationship', required } } });
  const one = [{ entity: 'Patient', reason: 'contact' }];
  assert.deepEqual(said(has('ContactChannel')), one);
  assert.deepEqual(said(has('PatientContact', true)), [{ ...one[0], required: true }]);
  assert.deepEqual(said({ capabilities: { 'link.contact': 'Links a phone.' } }), one);
  assert.deepEqual(said(has('Patient')), []);
  assert.deepEqual(said({}), []);
  const both = said({ ...has('ContactChannel', true), capabilities: { 'link.contact': 'Links a phone.' } },
    { phones: { type: 'object', of: 'ContactSummary' } });
  assert.deepEqual(both, [{ entity: 'Patient', reason: 'contact', field: 'Patient.details.shop.phones', title: 'phones', required: true }]);
});

test('a field that points by its own `to` stops a delete too, with no relationship', () => {
  const ref = (...to: string[]): Raw => ({ type: 'record', to });
  const notes = table('Note', {
    planRef: ref('Plan'),
    other: ref('Teacher'),
    extra: { type: 'object', fields: { planRef: ref('Plan') } },
    lines: { type: 'object', collection: true, fields: { planRef: ref('Plan') } },
    any: ref('Teacher', 'Plan'),
    copied: { ...ref('Plan'), derived: true },
    totals: { type: 'object', derived: true, fields: { planRef: ref('Plan') } },
  });
  const outside = table('Feed', { planRef: ref('Plan') }, { kind: 'external' });
  const result = build([settings('manager', [step('keepPlan', 'crudDeactivate', 'Plan')])],
    [PLAN, ENROLLMENT, notes, outside]);
  assert.deepEqual(only(result).pointedAtBy, ['Enrollment.planId', 'Note.any', 'Note.extra.planRef',
    'Note.lines.planRef', 'Note.planRef'].map(field => ({ entity: field.split('.')[0], field })));
});
