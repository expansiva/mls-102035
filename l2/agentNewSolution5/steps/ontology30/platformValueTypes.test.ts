/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/platformValueTypes.test.ts" enhancement="_blank"/>

/**
 * l4_p4_456 s1: the starting point of a role also says what a default is and what the value types hold.
 * No model is called; the two modules are invented.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { resolvePlatformEntity } from '/_102034_/l2/mdm/resolveMdmEntity.js';
import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { tdm } from '/_102034_/l4/ontology/tdm.defs.js';
import { ddm } from '/_102034_/l4/ontology/ddm.defs.js';
import type { MdmDefField, MdmOntology, MdmSubtypeName } from '/_102034_/l1/mdm/defs/ontologyTypes.js';
import { buildNs5OntologyEntityHumanPrompt } from '/_102035_/l2/agentNewSolution5/steps/ontology30/agentNs5Ontology.js';
import {
  formatNs5PlatformCatalog,
  formatNs5PlatformStartingPoint,
  normalizeNs5OntologyEntityV3,
  normalizeNs5OntologyPlanV3,
} from '/_102035_/l2/solution/gates/ontology30/contractsV3.js';
import { validateNs5OntologyEntityV3 } from '/_102035_/l2/solution/gates/ontology30/gateV3.js';
import { joinNs5FlatEntity } from '/_102035_/l2/solution/helpers/ontologyFlatList.js';

const HEADING = '### Inside the value types of this record';
const MODULES = [['boatClub', 'Skipper', 'Person'], ['seedBank', 'Vault', 'Location']] as const;
const platform = mdm as unknown as MdmOntology;

const startingPoint = (catalog: MdmOntology, subtype: MdmSubtypeName, moduleName = 'sample'): string =>
  formatNs5PlatformStartingPoint(resolvePlatformEntity(catalog, subtype, moduleName), subtype, catalog);

/** The lines of one type in the section, without the indentation. */
function typeLines(text: string, name: string): string[] {
  const lines = (text.split(`${HEADING}\n`)[1] ?? '').split('\n### ')[0].split('\n');
  const start = lines.indexOf(`- ${name}`);
  if (start < 0) return [];
  const rest = lines.slice(start + 1);
  const end = rest.findIndex(line => !line.startsWith(' '));
  return rest.slice(0, end < 0 ? rest.length : end).map(line => line.trim());
}

void test('l4_p4_456: a Person record says what is inside its consent and which value a default is', () => {
  const text = startingPoint(platform, 'Person');
  const consent = typeLines(text, 'PrivacyConsent');
  for (const id of ['consentedAt', 'consentVersion', 'channel']) {
    assert.match(consent.find(line => line.startsWith(`- ${id} `)) ?? '', / · required/u, id);
  }
  assert.match(text, /details\.identification\.countryCode · string · optional · the platform fills it with US when nobody sends it · /u);
  assert.match(typeLines(text, 'Address').join('\n'), /- countryCode · string · required · default: US · /u);
  assert.ok(typeLines(text, 'GeoPoint').includes('- lat · number · required'), 'a type cited by a cited type');
  assert.equal(text.split('\n- Address\n').length, 2, 'each type once');
});

void test('l4_p4_456: Company and Location carry the address; a type only the platform fills is left out', () => {
  for (const subtype of ['Company', 'Location'] as const) {
    const text = startingPoint(platform, subtype);
    assert.ok(typeLines(text, 'Address').some(line => line.startsWith('- line1 · string · required')), subtype);
    assert.equal(typeLines(text, 'ContactSummary').length, 0, subtype);
    assert.doesNotMatch(text, /\n- ContactSummary\n/u, subtype);
  }
});

void test('l4_p4_456: another default and a new type come from the catalog alone', () => {
  const other = JSON.parse(JSON.stringify(mdm)) as {
    groups: { identification: { fields: Record<string, { default?: string }> } };
    types: Record<string, Record<string, Record<string, unknown>>>;
    subtypes: { Person: { fields: Record<string, unknown> } };
  };
  other.groups.identification.fields.countryCode.default = 'PT';
  other.types.Address.countryCode.default = 'PT';
  other.types.Badge = { color: { type: 'enum', required: true, values: ['red', 'blue'], default: 'red' }, note: { type: 'string', default: 'none' } };
  other.subtypes.Person.fields.badge = { type: 'object', of: 'Badge' };
  const text = startingPoint(other as unknown as MdmOntology, 'Person');
  assert.match(text, /countryCode · string · optional · the platform fills it with PT when nobody sends it/u);
  assert.match(typeLines(text, 'Address').join('\n'), /- countryCode · string · required · default: PT · /u);
  assert.doesNotMatch(text, /with US |default: US/u);
  assert.deepEqual(typeLines(text, 'Badge'), [
    '- color · enum · required · default: red · values: red|blue',
    '- note · string · optional · default: none',
  ]);
});

void test('l4_p4_456: before and after in the entity prompt of two invented modules', () => {
  for (const [moduleName, entityId, subtype] of MODULES) {
    const plan = normalizeNs5OntologyPlanV3({
      businessDomain: 'x',
      entities: [{ entityId, kind: 'role', subtype, title: entityId, description: 'x', displayField: 'details.identification.name', writer: 'journey' }],
      relationships: [],
    }, moduleName);
    const after = buildNs5OntologyEntityHumanPrompt({
      sourcePrompt: 'x', userLanguage: 'en', actors: [], journeys: [], plan, entityId,
      startingPoint: startingPoint(platform, subtype, moduleName),
      platformCatalog: formatNs5PlatformCatalog(platform),
    });
    const [head, section] = after.split(`\n\n${HEADING}\n`);
    assert.match(section, /^- Address\n {2}- type · enum · required · values: /mu, moduleName);
    const rest = section.slice(section.indexOf('\n\n### Relationship types'));
    // What the model read before: no section, and the default without its value.
    const before = `${head}${rest}`.replace(/fills it with \S+ when/gu, 'fills it when');
    assert.doesNotMatch(before, /consentVersion · |line1 · |with US/u, moduleName);
    assert.match(before, /countryCode · string · optional · the platform fills it when nobody sends it/u, moduleName);
  }
});

void test('l4_p4_486: the catalog shows indexedIn on the value line and, without it, the line of today', () => {
  const field: MdmDefField = mdm.types.Contact.value;
  const had = Object.hasOwn(field, 'indexedIn');
  const previous = field.indexedIn;
  const today = '- value · string · required · The contact itself, stored as sent.';
  try {
    delete field.indexedIn;
    const plain = typeLines(startingPoint(platform, 'Person'), 'Contact');
    assert.equal(plain.find(line => line.startsWith('- value ')), today);
    field.indexedIn = 'mdm_tag:Contact.{type}';
    const marked = typeLines(startingPoint(platform, 'Person'), 'Contact');
    assert.equal(
      marked.find(line => line.startsWith('- value ')),
      '- value · string · required · indexedIn mdm_tag:Contact.{type} · The contact itself, stored as sent.',
    );
    assert.deepEqual(marked.filter(line => !line.startsWith('- value ')), plain.filter(line => !line.startsWith('- value ')));
  } finally {
    if (had) field.indexedIn = previous;
    else delete field.indexedIn;
  }
});

void test('l4_p4_456: an answer that lists the inner fields passes the normalisation and the gate and reaches the def', () => {
  const plan = normalizeNs5OntologyPlanV3({
    businessDomain: 'x',
    entities: [{ entityId: 'Skipper', kind: 'role', subtype: 'Person', title: 'Skipper', description: 'x', displayField: 'details.identification.name', writer: 'journey' }],
    relationships: [],
  }, 'boatClub');
  const leaf = (id: string, type: string) => ({ type, id, required: false, filledBy: 'person' });
  const joined = joinNs5FlatEntity({
    entityId: 'Skipper', relationships: [], capabilities: [], rules: [],
    fields: [
      leaf('details.identification.name', 'string'),
      { type: 'object', id: 'details.person.privacyConsent', required: false, of: 'PrivacyConsent' },
      leaf('details.person.privacyConsent.consentedAt', 'timestamp'),
      leaf('details.person.privacyConsent.consentVersion', 'string'),
      leaf('details.person.privacyConsent.channel', 'string'),
    ],
  }, { kind: 'role', moduleName: 'boatClub', subtype: 'Person', roleBranches: ['identification', 'base', 'person', 'general', 'boatClub'] });
  assert.equal(joined.ok, true, joined.ids.join(','));
  const built = normalizeNs5OntologyEntityV3(joined.result, 'Skipper', { moduleName: 'boatClub', mdm: platform, plan }, [])!;
  const consent = built.record.fields.details?.fields?.person.fields?.privacyConsent.fields;
  assert.deepEqual(Object.keys(consent ?? {}), ['consentedAt', 'consentVersion', 'channel']);
  const gate = validateNs5OntologyEntityV3(built, plan, { moduleName: 'boatClub', mdm: platform, tdm, ddm });
  assert.deepEqual(gate.issues.filter(issue => issue.severity === 'error'), []);
});
