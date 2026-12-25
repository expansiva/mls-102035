/// <mls fileReference="_102035_/l2/solution/gates/ontology30/registerInUse.test.ts" enhancement="_blank"/>

import test from 'node:test';
import assert from 'node:assert/strict';
import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { ddm } from '/_102034_/l4/ontology/ddm.defs.js';
import { tdm } from '/_102034_/l4/ontology/tdm.defs.js';
import {
  normalizeNs5OntologyEntityV3,
  normalizeNs5OntologyPlanV3,
  type Ns5OntologyV3Normalization,
} from '/_102035_/l2/solution/gates/ontology30/contractsV3.js';
import { validateNs5OntologyEntityV3 } from '/_102035_/l2/solution/gates/ontology30/gateV3.js';
import { PLAN_REGISTER_PLATFORM } from '/_102035_/l2/solution/plan/registers.js';
import { ns5InUseRepeats, removeNs5InUseRepeats } from '/_102035_/l2/solution/gates/ontology30/registerInUse.js';
import type { Ns5JourneyArtifact, Ns5OntologyEntityV3 } from '/_102035_/l2/solution/types.js';

const plan = normalizeNs5OntologyPlanV3({
  entities: [
    { entityId: 'Machine', kind: 'entity', family: 'tdm', title: 'Machine', description: 'A machine.', displayField: 'name' },
    { entityId: 'Student', kind: 'role', family: 'mdm', subtype: 'Person', title: 'Student', description: 'A student.', displayField: 'details.identification.name' },
    { entityId: 'Supplier', kind: 'role', family: 'mdm', subtype: 'Company', title: 'Supplier', description: 'A supplier.', displayField: 'details.identification.name' },
    { entityId: 'Part', kind: 'role', family: 'mdm', subtype: 'Product', title: 'Part', description: 'A part.', displayField: 'details.identification.name' },
  ],
  relationships: [],
}, 'shop');

const journeys = (entity: string, where: 'module' | 'organization', kind = 'crudDeactivate') => [{
  journeyId: 'settingsManager', group: 'settings',
  business: { actorRef: 'manager', steps: [{
    stepId: `keep${entity}`, kind, entity, title: 'Keep', description: 'Keep.',
    ...(kind === 'crud' ? {} : { deactivate: { where, why: 'w', confirm: 'c' } }),
  }] },
}] as unknown as Ns5JourneyArtifact[];

const context = (rows: Ns5JourneyArtifact[]) => ({ moduleName: 'shop', mdm, tdm, ddm, plan, journeys: rows, userLanguage: 'pt-BR', evidenceText: 'machines and students' });

function build(entityId: string, payload: unknown, rows: Ns5JourneyArtifact[]) {
  const normalizations: Ns5OntologyV3Normalization[] = [];
  const entity = normalizeNs5OntologyEntityV3(payload, entityId, context(rows), normalizations)!;
  return { entity, normalizations };
}
const codes = (entity: Ns5OntologyEntityV3, rows: Ns5JourneyArtifact[]) =>
  validateNs5OntologyEntityV3(entity, plan, context(rows)).issues.map(issue => issue.code);
const fieldAt = (entity: Ns5OntologyEntityV3, path: string) => path.split('.')
  .reduce<any>((node, part) => node?.fields?.[part], entity.record);

const machine = (extra: Record<string, unknown> = {}, rest: Record<string, unknown> = {}) => ({
  record: { fields: { name: { type: 'string', indexed: true, required: true }, ...extra } }, capabilities: {}, ...rest,
});
const student = (own: Record<string, unknown> = {}) => ({
  record: { fields: { details: { type: 'object', fields: {
    identification: { type: 'object', fields: { name: { type: 'string', required: true } } },
    shop: { type: 'object', fields: own },
  } } } }, capabilities: {},
});

test('a table of the module takes the inUse column and the capabilities of its kind', () => {
  const rows = journeys('Machine', 'module');
  const { entity } = build('Machine', machine(), rows);
  assert.deepEqual(fieldAt(entity, 'inUse'), { type: 'boolean', filledBy: 'module', default: true, title: 'Em uso', description: 'Se o registro está em uso. Quem muda é a tela de Configurações.', indexed: true });
  assert.deepEqual(Object.keys(entity.capabilities), ['create', 'update']);
  assert.ok(Object.values(entity.capabilities).every(sentence => sentence.length > 20));
  // What the code writes brings no error of its own.
  assert.deepEqual(validateNs5OntologyEntityV3(entity, plan, context(rows)).issues.filter(issue => issue.severity === 'error'), []);
  const crud = journeys('Machine', 'module', 'crud');
  const erased = build('Machine', machine(), crud).entity;
  assert.equal(fieldAt(erased, 'inUse'), undefined);
  assert.deepEqual(Object.keys(erased.capabilities), ['create', 'update', 'delete']);
});

test('a role takes details.<module>.inUse when only the module stops using it', () => {
  const rows = journeys('Student', 'module');
  const { entity } = build('Student', student(), rows);
  assert.equal(fieldAt(entity, 'details.shop.inUse').filledBy, 'module');
  assert.deepEqual(Object.keys(entity.capabilities), ['register.createOrAttach', 'edit.platformFields', 'edit.moduleNamespace']);
  assert.ok(!codes(entity, rows).includes('NS5_ONTOLOGY_NAMESPACE_WITHOUT_TRACE'));
  assert.deepEqual(validateNs5OntologyEntityV3(entity, plan, context(rows)).issues.filter(issue => issue.severity === 'error'), []);
});

test('a role that stops for everyone keeps the platform status and takes no mark of the module', () => {
  const rows = journeys('Student', 'organization');
  const { entity } = build('Student', student(), rows);
  assert.equal(fieldAt(entity, 'details.identification.status').filledBy, 'platform');
  assert.equal(fieldAt(entity, 'details.shop.inUse'), undefined);
  assert.ok(entity.capabilities.inactivate);
  const second = build('Student', student({ inUse: { type: 'boolean' } }), rows).entity;
  assert.deepEqual(ns5InUseRepeats(second, context(rows)), [{ kind: 'field', id: 'details.shop.inUse' }]);
});

test('a module with no register step is left as it was', () => {
  const { entity, normalizations } = build('Machine', machine({ active: { type: 'boolean', indexed: true } }), []);
  assert.equal(fieldAt(entity, 'inUse'), undefined);
  assert.deepEqual(entity.capabilities, {});
  assert.ok(!normalizations.some(item => item.kind === 'registerFromSettings'));
  assert.ok(!codes(entity, []).includes('NS5_ONTOLOGY_IN_USE_REPEATED'));
});

test('a second in-use field, state or transition goes back with the reason, and the code can take it out', () => {
  const rows = journeys('Machine', 'module');
  const { entity } = build('Machine', machine(
    { emUso: { type: 'boolean', indexed: true }, status: { type: 'enum', indexed: true, values: ['available', 'rented', 'inactive'] } },
    {
      lifecycleStates: [{ state: 'available', reachedBy: 'actor' }, { state: 'rented', reachedBy: 'actor' }, { state: 'inactive', reachedBy: 'actor' }],
      transitions: [
        { transitionId: 'rent', from: ['available'], to: 'rented', by: ['manager'], description: 'Rent.' },
        { transitionId: 'deactivate', from: ['available'], to: 'inactive', by: ['manager'], description: 'Out.' },
        { transitionId: 'reactivate', from: ['inactive'], to: 'available', by: ['manager'], description: 'Back.' },
      ],
    },
  ), rows);
  const issues = validateNs5OntologyEntityV3(entity, plan, context(rows)).issues.filter(issue => issue.code === 'NS5_ONTOLOGY_IN_USE_REPEATED');
  assert.deepEqual(issues.map(issue => issue.path!.replace('entities.Machine.', '')),
    ['record.fields.emUso', 'lifecycleStates.inactive', 'transitions.deactivate', 'transitions.reactivate']);
  assert.match(issues[0].message, /'inUse', which the code writes/);
  removeNs5InUseRepeats(entity, context(rows));
  assert.deepEqual(ns5InUseRepeats(entity, context(rows)), []);
  assert.equal(fieldAt(entity, 'emUso'), undefined);
  assert.deepEqual(fieldAt(entity, 'status').values, ['available', 'rented']);
  assert.equal(entity.kind === 'entity' && entity.transitions!.map(item => item.transitionId).join(), 'rent');
});

test('a lifecycle of nothing but in use and out of use goes whole', () => {
  const rows = journeys('Machine', 'module');
  const { entity } = build('Machine', machine(
    { status: { type: 'enum', indexed: true, values: ['active', 'inactive'] } },
    {
      lifecycleStates: [{ state: 'active', reachedBy: 'actor' }, { state: 'inactive', reachedBy: 'actor' }],
      transitions: [{ transitionId: 'deactivateMachine', from: ['active'], to: 'inactive', by: ['manager'], description: 'Out.' }],
    },
  ), rows);
  removeNs5InUseRepeats(entity, context(rows));
  assert.equal(fieldAt(entity, 'status'), undefined);
  assert.ok(entity.kind === 'entity' && !entity.lifecycleStates && !entity.transitions);
});

test('a mark of use that names the module says it again; one that names something else is data of the record', () => {
  const rows = journeys('Machine', 'module');
  const repeated = (name: string) => ns5InUseRepeats(
    build('Machine', machine({ [name]: { type: 'boolean' } }), rows).entity, { ...context(rows), moduleName: 'bookShop' },
  ).map(item => item.id);
  for (const name of ['activeInShop', 'ativoNoBook', 'activeInBookShop', 'enabledInModule', 'ativo_no_modulo']) {
    assert.deepEqual(repeated(name), [name], name);
  }
  for (const name of ['activeInSports', 'activeShop', 'soldInShop']) assert.deepEqual(repeated(name), [], name);
});

const role = (branches: Record<string, unknown> = {}, capabilities: Record<string, string> = {}) => ({
  record: { fields: { details: { type: 'object', fields: branches } } }, capabilities,
});
const inside = (entity: Ns5OntologyEntityV3, path: string) => fieldAt(entity, `details.${path}`);
const errors = (entity: Ns5OntologyEntityV3, rows: Ns5JourneyArtifact[]) =>
  validateNs5OntologyEntityV3(entity, plan, context(rows)).issues.filter(issue => issue.severity === 'error');
const PERSON_RULE = 'rule-person-privacy-consent-required-br-eu';

test('a registered person carries what the platform requires, from its catalog', () => {
  const rows = journeys('Student', 'module');
  const { entity } = build('Student', role({ identification: { type: 'object', fields: {
    name: { type: 'string', required: true, title: 'Nome do aluno' },
    countryCode: { type: 'string', default: 'US' },
  } } }), rows);
  assert.equal(inside(entity, 'identification.name').title, 'Nome do aluno');
  assert.equal(inside(entity, 'identification.name').description?.startsWith('Exigido pela plataforma'), false);
  assert.equal(inside(entity, 'identification.countryCode').default, undefined);
  assert.equal(inside(entity, 'identification.status').filledBy, 'platform');
  assert.match(inside(entity, 'identification.status').description, /^Exigido pela plataforma: /);
  const consent = inside(entity, 'person.privacyConsent');
  assert.deepEqual([consent.type, consent.of, consent.required, consent.filledBy, consent.title],
    ['object', 'PrivacyConsent', undefined, undefined, 'Consentimento de privacidade']);
  assert.match(consent.description, /^Exigido pela plataforma: /);
  assert.deepEqual(Object.keys(consent.fields), ['consentedAt', 'consentVersion', 'channel']);
  assert.ok(Object.values<any>(consent.fields).every(field => field.required === true && field.title && field.default === undefined));
  assert.equal(consent.fields.consentVersion.title, 'Versão da política de privacidade da organização');
  assert.deepEqual(consent.fields.channel.values, [{ value: 'web-signup', title: 'Cadastro na web' },
    { value: 'paper-form', title: 'Papel assinado' }, { value: 'whatsapp', title: 'WhatsApp' }, { value: 'verbal', title: 'Verbal' }]);
  assert.ok(entity.rules.includes(PERSON_RULE));
  assert.deepEqual(errors(entity, rows), []);
  // Built again from what it gave, nothing changes.
  const again = build('Student', { ...entity, record: entity.record }, rows);
  assert.deepEqual(again.entity.record, entity.record);
  assert.deepEqual(again.entity.rules, entity.rules);
});

test('a consent written without what is inside it is completed and keeps its description', () => {
  const rows = journeys('Student', 'organization');
  const { entity } = build('Student', role({ person: { type: 'object', fields: {
    privacyConsent: { type: 'object', of: 'PrivacyConsent', description: 'Termo assinado na recepção.' },
  } } }), rows);
  const consent = inside(entity, 'person.privacyConsent');
  assert.equal(consent.description, 'Termo assinado na recepção.');
  assert.deepEqual(Object.keys(consent.fields), ['consentedAt', 'consentVersion', 'channel']);
  assert.equal(inside(entity, 'identification.countryCode').default, undefined);
  assert.deepEqual(errors(entity, rows), []);
});

test('a registered company carries its legal name and no consent', () => {
  const rows = journeys('Supplier', 'module');
  const { entity } = build('Supplier', role(), rows);
  assert.equal(inside(entity, 'company.legalName').required, true);
  assert.equal(inside(entity, 'company.legalName').title, 'Razão social');
  assert.equal(inside(entity, 'company.privacyConsent'), undefined);
  assert.ok(entity.rules.includes('rule-company-legal-name-required'));
  assert.deepEqual(errors(entity, rows), []);
});

test('the platform fields go only on a person or a company the module registers', () => {
  const part = build('Part', role(), journeys('Part', 'module')).entity;
  assert.equal(inside(part, 'identification.countryCode'), undefined);
  const table = build('Machine', machine(), journeys('Machine', 'module')).entity;
  assert.equal(fieldAt(table, 'details.identification'), undefined);
  // Chosen among the users who sign in: the module never registers the person.
  const user = build('Student', role({}, { 'locate.users': 'Chosen among the users.' }), journeys('Student', 'module')).entity;
  assert.equal(inside(user, 'person.privacyConsent'), undefined);
  assert.ok(!user.rules.includes(PERSON_RULE));
  const none = build('Student', role(), []);
  assert.equal(inside(none.entity, 'identification.countryCode'), undefined);
  assert.ok(!none.normalizations.some(item => item.kind === 'registerFromSettings'));
});

test('every required field of a person and a company is written by the code or said why not', () => {
  const excepted: Record<string, string> = {
    'company.companyKind': 'the platform writes LegalEntity',
    'base.aliases': 'the server takes an empty list',
    'base.addresses': 'the server takes an empty list',
  };
  for (const subtype of ['Person', 'Company'] as const) {
    const catalog: Record<string, any> = {
      identification: mdm.groups.identification.fields,
      base: mdm.groups.base?.fields ?? {},
      [subtype.toLowerCase()]: mdm.subtypes[subtype].fields,
    };
    const listed: readonly string[] = PLAN_REGISTER_PLATFORM[subtype].fields;
    for (const path of listed) assert.ok(catalog[path.split('.')[0]]?.[path.split('.')[1]], path);
    const required = Object.entries(catalog).flatMap(([branch, fields]) => Object.entries<any>(fields)
      .filter(([, field]) => field.required && !field.filledBy).map(([id]) => `${branch}.${id}`));
    for (const path of required) assert.ok(listed.includes(path) || excepted[path], `${subtype}: ${path}`);
    assert.ok(mdm.rules[PLAN_REGISTER_PLATFORM[subtype].rule]);
  }
});

test('the list of ways of a consent is in the three languages, and the list of the model stays', () => {
  const rows = journeys('Student', 'module');
  for (const [userLanguage, paper] of [['en', 'Signed paper form'], ['es', 'Papel firmado']]) {
    const entity = normalizeNs5OntologyEntityV3(role(), 'Student', { ...context(rows), userLanguage }, [])!;
    assert.equal(inside(entity, 'person.privacyConsent').fields.channel.values[1].title, paper);
  }
  const own = build('Student', role({ person: { type: 'object', fields: { privacyConsent: { type: 'object', of: 'PrivacyConsent', fields: {
    channel: { type: 'string', required: true, values: ['site'] }, consentVersion: { type: 'string', required: true, default: '1' },
  } } } } }), rows).entity;
  const consent = inside(own, 'person.privacyConsent').fields;
  assert.deepEqual(consent.channel.values, ['site']);
  assert.equal(consent.consentVersion.default, undefined);
  assert.equal(consent.consentedAt.default, undefined);
});

