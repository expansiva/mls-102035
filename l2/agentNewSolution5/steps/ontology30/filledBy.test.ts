/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/filledBy.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import type { MdmOntology } from '/_102034_/l1/mdm/defs/ontologyTypes.js';
import { ddm } from '/_102034_/l4/ontology/ddm.defs.js';
import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { tdm } from '/_102034_/l4/ontology/tdm.defs.js';
import { resolvePlatformEntity } from '/_102034_/l2/mdm/resolveMdmEntity.js';
import {
  formatNs5PlatformStartingPoint,
  normalizeNs5OntologyEntityV3,
  normalizeNs5OntologyPlanV3,
  type Ns5OntologyV3JourneyView,
  type Ns5OntologyV3Normalization,
} from '/_102035_/l2/solution/gates/ontology30/contractsV3.js';
import { entityShapeIssuesV3 } from '/_102035_/l2/solution/gates/ontology30/entityShapeV3.js';
import { validateNs5OntologyEntityV3 } from '/_102035_/l2/solution/gates/ontology30/gateV3.js';
import type { Ns5OntologyRoleV3 } from '/_102035_/l2/solution/types.js';

function build(fields: Record<string, unknown>[]) {
  const plan = normalizeNs5OntologyPlanV3({
    businessDomain: 'Bots',
    entities: [{ entityId: 'Bot', kind: 'entity', class: 'core', storageKind: 'relational', title: 'Bot', description: 'x', displayField: 'name', writer: 'journey' }],
    relationships: [],
  } as never, 'bots');
  return normalizeNs5OntologyEntityV3({
    record: { fields: [{ id: 'name', type: 'string', title: 'Name', indexed: true, filledBy: 'person' }, ...fields] },
    relationships: [], capabilities: [], rules: [], entityId: 'Bot',
  } as never, 'Bot', { moduleName: 'bots', mdm, plan }, [])!;
}

void test('l4_p4_263: filledBy "system" is stored; "person" leaves no key, on a column and inside details', () => {
  const built = build([
    { id: 'number', type: 'integer', title: 'Number', filledBy: 'system' },
    { id: 'note', type: 'text', title: 'Note', filledBy: 'person' },
    { id: 'details', type: 'object', title: 'Details', filledBy: 'person', fields: [
      { id: 'stamp', type: 'timestamp', title: 'Stamp', filledBy: 'system' },
      { id: 'memo', type: 'text', title: 'Memo', filledBy: 'person' },
    ] },
  ]);
  const fields = built.record.fields;
  assert.equal(fields.number?.filledBy, 'system');
  assert.equal('filledBy' in fields.note!, false);
  assert.equal('filledBy' in fields.name!, false);
  assert.equal(fields.details?.fields?.stamp?.filledBy, 'system');
  assert.equal('filledBy' in fields.details!.fields!.memo!, false);
  assert.equal(fields.id?.derived, true);
  assert.equal('filledBy' in fields.id!, false);
  assert.deepEqual(entityShapeIssuesV3(built), []);
});

// --- l4_p4_268: the role follows the filledBy of the platform field --------

/** The platform record with `identification.status` moved from `derived` to `filledBy: "system"` (the runtime's step 2). */
function platformWithFilledBy(): MdmOntology {
  const wide = JSON.parse(JSON.stringify(mdm)) as { groups: { identification: { fields: Record<string, Record<string, unknown>> } } };
  const status = wide.groups.identification.fields.status;
  delete status.derived;
  status.filledBy = 'system';
  return wide as unknown as MdmOntology;
}

function rolePlan() {
  return normalizeNs5OntologyPlanV3({
    businessDomain: 'Clinic',
    entities: [{ entityId: 'Patient', kind: 'role', subtype: 'Person', title: 'Patient', description: 'x', displayField: 'name', writer: 'journey' }],
    relationships: [],
  } as never, 'clinic');
}

function buildRole(platform: MdmOntology, statusMarks: Record<string, unknown>) {
  return normalizeNs5OntologyEntityV3({
    entityId: 'Patient',
    record: { fields: [{ id: 'details', type: 'object', fields: [
      { id: 'identification', type: 'object', fields: [
        { id: 'name', type: 'string', required: true, title: 'Name' },
        { id: 'status', type: 'enum', required: true, title: 'Status', ...statusMarks },
      ] },
    ] }] },
    relationships: [], capabilities: [], rules: [],
  } as never, 'Patient', { moduleName: 'clinic', mdm: platform, plan: rolePlan() }, [])! as Ns5OntologyRoleV3;
}

void test('l4_p4_268: a role inherits filledBy from the platform field and a module cannot take it off', () => {
  const platform = platformWithFilledBy();
  // The module writes the field plainly, or tries to say a person fills it: the platform's mark is restored.
  for (const marks of [{}, { filledBy: 'person' }]) {
    const status = buildRole(platform, marks).record.fields.details!.fields!.identification.fields!.status;
    assert.equal(status.filledBy, 'platform');
    assert.equal('derived' in status, false, 'the platform field is not derived, so the role does not say it is');
  }
  // The restored role is clean for the gate; the same role with the mark taken off is refused, with the same message.
  const gateContext = { moduleName: 'clinic', mdm: platform, tdm, ddm };
  const plan = rolePlan();
  const clean = buildRole(platform, {});
  const codesOf = (entity: Ns5OntologyRoleV3) =>
    validateNs5OntologyEntityV3(entity, plan, gateContext).issues
      .filter(issue => issue.code === 'NS5_ONTOLOGY_PLATFORM_FIELD_LOOSENED');
  assert.deepEqual(codesOf(clean), []);
  // A role field carrying filledBy is a legal shape, and the gate raises nothing the same role over today's platform does not.
  assert.deepEqual(entityShapeIssuesV3(clean), []);
  const issueCodes = (entity: Ns5OntologyRoleV3, context: typeof gateContext) =>
    [...new Set(validateNs5OntologyEntityV3(entity, plan, context).issues.map(issue => issue.code))].sort();
  assert.deepEqual(
    issueCodes(clean, gateContext),
    issueCodes(buildRole(mdm as unknown as MdmOntology, {}), { ...gateContext, mdm: mdm as unknown as MdmOntology }),
  );
  const stripped = JSON.parse(JSON.stringify(clean)) as Ns5OntologyRoleV3;
  delete stripped.record.fields.details!.fields!.identification.fields!.status.filledBy;
  const refused = codesOf(stripped);
  assert.equal(refused.length, 1);
  assert.equal(refused[0].message, 'The engine writes this field; a module cannot make it writable.');
  assert.equal(refused[0].path.endsWith('identification.status.derived'), true);
});

void test('l4_p4_370: a role marked platform over a platform field marked system is not loosened', () => {
  const platform = platformWithFilledBy();
  const role = buildRole(platform, {});
  const status = role.record.fields.details!.fields!.identification.fields!.status;
  assert.equal(platform.groups.identification.fields.status.filledBy, 'system');
  assert.equal(status.filledBy, 'platform');
  const loosened = validateNs5OntologyEntityV3(role, rolePlan(), { moduleName: 'clinic', mdm: platform, tdm, ddm }).issues
    .filter(issue => issue.code === 'NS5_ONTOLOGY_PLATFORM_FIELD_LOOSENED');
  assert.deepEqual(loosened, []);
});

void test('l4_p4_370: a role marked module over a platform field is loosened', () => {
  const platform = platformWithFilledBy();
  const role = buildRole(platform, {});
  role.record.fields.details!.fields!.identification.fields!.status.filledBy = 'module';
  const loosened = validateNs5OntologyEntityV3(role, rolePlan(), { moduleName: 'clinic', mdm: platform, tdm, ddm }).issues
    .filter(issue => issue.code === 'NS5_ONTOLOGY_PLATFORM_FIELD_LOOSENED' && issue.path.endsWith('identification.status.derived'));
  assert.equal(loosened.length, 1);
  assert.equal(loosened[0].message, 'The engine writes this field; a module cannot make it writable.');
});

void test('l4_p4_268: the platform record the model reads shows filledBy next to derived', () => {
  const lines = formatNs5PlatformStartingPoint(resolvePlatformEntity(platformWithFilledBy(), 'Person', 'clinic'), 'Person', platformWithFilledBy())
    .split('\n').map(line => line.trim());
  const status = lines.find(line => line.startsWith('- details.identification.status'))!;
  assert.match(status, /required · filledBy platform\+indexed · /u);
  const subtype = lines.find(line => line.startsWith('- details.identification.subtype'))!;
  assert.match(subtype, /required · filledBy platform\+indexed · /u);
});

void test('l4_p4_268: the id and the version of a role follow the platform record', () => {
  // Today's platform: both are filled by the system.
  const today = buildRole(mdm as unknown as MdmOntology, {}).record.fields;
  for (const key of ['id', 'version']) {
    assert.equal(today[key].filledBy, 'platform', key);
    assert.equal(today[key].derived, undefined, key);
    assert.equal(today[key].required, true, key);
  }
  assert.equal(today.version.writePrecondition, true);
  // The runtime's step 2: the platform says filledBy "system" and no longer derived.
  const wide = JSON.parse(JSON.stringify(mdm)) as { record: { fields: Record<string, Record<string, unknown>> } };
  for (const key of ['id', 'version']) {
    delete wide.record.fields[key].derived;
    wide.record.fields[key].filledBy = 'system';
  }
  const moved = buildRole(wide as unknown as MdmOntology, {}).record.fields;
  for (const key of ['id', 'version']) {
    assert.equal(moved[key].filledBy, 'platform', key);
    assert.equal('derived' in moved[key], false, key);
    assert.equal(moved[key].required, true, key);
  }
  assert.equal(moved.version.writePrecondition, true);
});

function roleOver(subtype: 'Company' | 'Product', entityId: string) {
  const plan = normalizeNs5OntologyPlanV3({
    businessDomain: 'Trade',
    entities: [{ entityId, kind: 'role', subtype, title: entityId, description: 'x', displayField: 'name', writer: 'journey' }],
    relationships: [],
  } as never, 'trade');
  return normalizeNs5OntologyEntityV3({
    entityId,
    record: { fields: [{ id: 'details', type: 'object', fields: [
      { id: 'identification', type: 'object', fields: [
        { id: 'subtype', type: 'enum', required: true, title: 'Subtype' },
        { id: 'status', type: 'enum', required: true, title: 'Status' },
        { id: 'tags', type: 'string', required: true, title: 'Tags' },
      ] },
    ] }] },
    relationships: [], capabilities: [], rules: [],
  } as never, entityId, { moduleName: 'trade', mdm, plan }, [])! as Ns5OntologyRoleV3;
}

void test('l4_p4_370: a role over Company and one over Product copy platform fields as platform; a table keeps module and legacy system', () => {
  for (const [subtype, entityId] of [['Company', 'Supplier'], ['Product', 'Item']] as const) {
    const fields = roleOver(subtype, entityId).record.fields;
    assert.equal(fields.id.filledBy, 'platform', `${subtype} id`);
    assert.equal(fields.version.filledBy, 'platform', `${subtype} version`);
    const identification = fields.details!.fields!.identification.fields!;
    assert.equal(identification.subtype.filledBy, 'platform', `${subtype} subtype`);
    assert.equal(identification.status.filledBy, 'platform', `${subtype} status`);
    assert.equal(identification.tags.filledBy, 'platform', `${subtype} tags`);
  }
  const table = build([
    { id: 'number', type: 'integer', title: 'Number', filledBy: 'module' },
    { id: 'opened', type: 'timestamp', title: 'Opened', filledBy: 'system' },
  ]);
  assert.equal(table.record.fields.number?.filledBy, 'module');
  assert.equal(table.record.fields.opened?.filledBy, 'system');
});

// --- l4_p4_372: a group does not say who fills it ---------------------------

const GROUP_FILLED_BY = 'a group does not say who fills it; each field inside does';

function groupIssues(fields: Record<string, unknown>[]) {
  const plan = normalizeNs5OntologyPlanV3({
    businessDomain: 'Bots',
    entities: [{ entityId: 'Bot', kind: 'entity', class: 'core', storageKind: 'relational', title: 'Bot', description: 'x', displayField: 'name', writer: 'journey' }],
    relationships: [],
  } as never, 'bots');
  const entity = normalizeNs5OntologyEntityV3({
    record: { fields: [{ id: 'name', type: 'string', title: 'Name', indexed: true }, ...fields] },
    relationships: [], capabilities: [], rules: [], entityId: 'Bot',
  } as never, 'Bot', { moduleName: 'bots', mdm, plan }, [])!;
  // l4_p4_422: the normalizer takes the mark out; the gate is read on the form as the model wrote it.
  const marked = structuredClone(entity);
  const mark = (into: Record<string, any>, written: Record<string, unknown>[]) => {
    for (const item of written) {
      const field = into[item.id as string];
      if (!item.fields) continue;
      if (item.filledBy) field.filledBy = item.filledBy;
      mark(field.fields, item.fields as Record<string, unknown>[]);
    }
  };
  mark((marked.record.fields as Record<string, any>), fields);
  return validateNs5OntologyEntityV3(marked, plan, { moduleName: 'bots', mdm, tdm, ddm }).issues
    .filter(issue => issue.code === 'NS5_ONTOLOGY_GROUP_FILLED_BY');
}

void test('l4_p4_372: a marked group is refused, including one nested inside details', () => {
  const refused = groupIssues([
    { id: 'details', type: 'object', title: 'Details', filledBy: 'module', fields: [
      { id: 'options', type: 'object', title: 'Options', filledBy: 'module', fields: [
        { id: 'label', type: 'string', title: 'Label', filledBy: 'person' },
      ] },
    ] },
  ]);
  assert.equal(refused.length, 2);
  assert.deepEqual(refused.map(issue => issue.message), [GROUP_FILLED_BY, GROUP_FILLED_BY]);
  assert.deepEqual(refused.map(issue => issue.path), [
    'entities.Bot.record.fields.details',
    'entities.Bot.record.fields.details.fields.options',
  ]);
});

void test('l4_p4_372: an unmarked group with marked leaves passes', () => {
  const plan = normalizeNs5OntologyPlanV3({
    businessDomain: 'Bots',
    entities: [{ entityId: 'Bot', kind: 'entity', class: 'core', storageKind: 'relational', title: 'Bot', description: 'x', displayField: 'name', writer: 'journey' }],
    relationships: [],
  } as never, 'bots');
  const entity = normalizeNs5OntologyEntityV3({
    record: { fields: [
      { id: 'name', type: 'string', title: 'Name', indexed: true },
      { id: 'details', type: 'object', title: 'Details', fields: [
        { id: 'stamp', type: 'timestamp', title: 'Stamp', filledBy: 'module' },
        { id: 'memo', type: 'text', title: 'Memo', filledBy: 'person' },
      ] },
    ] },
    relationships: [], capabilities: [], rules: [], entityId: 'Bot',
  } as never, 'Bot', { moduleName: 'bots', mdm, plan }, [])!;
  assert.equal(entity.record.fields.details?.filledBy, undefined);
  assert.equal(entity.record.fields.details?.fields?.stamp?.filledBy, 'module');
  assert.equal('filledBy' in entity.record.fields.details!.fields!.memo!, false);
  assert.deepEqual(groupIssues([
    { id: 'details', type: 'object', title: 'Details', fields: [
      { id: 'stamp', type: 'timestamp', title: 'Stamp', filledBy: 'module' },
      { id: 'memo', type: 'text', title: 'Memo', filledBy: 'person' },
    ] },
  ]), []);
});

void test('l4_p4_372: an older entity whose groups carry no mark passes', () => {
  assert.deepEqual(groupIssues([
    { id: 'opened', type: 'timestamp', title: 'Opened', filledBy: 'system' },
    { id: 'details', type: 'object', title: 'Details', fields: [
      { id: 'note', type: 'text', title: 'Note' },
    ] },
  ]), []);
});

// --- l4_p4_420 s1: what the code normalizes on an entity ---------------------

function depotEntry(input: {
  fields: Record<string, unknown>[];
  journeys?: Ns5OntologyV3JourneyView[];
  lifecycleStates?: Array<{ state: string; reachedBy: 'actor' }>;
  capabilities?: Array<{ id: string; sentence: string }>;
}) {
  const plan = normalizeNs5OntologyPlanV3({
    businessDomain: 'Depot',
    entities: [{ entityId: 'CrateEntry', kind: 'entity', class: 'core', storageKind: 'relational', title: 'Entry', description: 'x', displayField: 'label', writer: 'journey' }],
    relationships: [],
  } as never, 'depot');
  const normalizations: Ns5OntologyV3Normalization[] = [];
  const entity = normalizeNs5OntologyEntityV3({
    entityId: 'CrateEntry',
    record: { fields: [{ id: 'label', type: 'string', title: 'Label', indexed: true }, ...input.fields] },
    relationships: [], capabilities: input.capabilities ?? [], rules: [],
    ...(input.lifecycleStates ? { lifecycleStates: input.lifecycleStates } : {}),
  } as never, 'CrateEntry', { moduleName: 'depot', mdm, tdm, ddm, plan, journeys: input.journeys }, normalizations)!;
  // The root columns every table gets from the platform are recorded too; they are not what is read here.
  return { entity, normalizations: normalizations.filter(item => item.kind !== 'derivedFromPlatform') };
}

function journey(...steps: Ns5OntologyV3JourneyView['business']['steps']): Ns5OntologyV3JourneyView {
  return { business: { actorRef: 'keeper', steps } };
}

const CRATE_LINK = { id: 'crateId', type: 'record', to: ['Crate'], title: 'Crate', filledBy: 'module' };

void test('l4_p4_420: a catalog capability a field cites and the entity does not declare is added, with the description', () => {
  const sentence = 'Running number of the entry, given by sequence.next.';
  const { entity, normalizations } = depotEntry({
    fields: [
      { id: 'number', type: 'integer', title: 'Number', filledBy: 'module', description: sentence },
      { id: 'details', type: 'object', title: 'Details', fields: [
        { id: 'code', type: 'string', title: 'Code', description: 'Another number from sequence.next' },
      ] },
    ],
  });
  assert.equal(entity.capabilities['sequence.next'], sentence);
  assert.deepEqual(normalizations.filter(item => item.kind === 'capabilityFromDescription').map(item => item.detail),
    ['capabilities += sequence.next (number)']);
});

void test('l4_p4_420: a declared capability keeps its sentence, and a longer or unknown id is not a citation', () => {
  const declared = depotEntry({
    fields: [{ id: 'number', type: 'integer', title: 'Number', description: 'From sequence.next.' }],
    capabilities: [{ id: 'sequence.next', sentence: 'Numbers the entry.' }],
  });
  assert.equal(declared.entity.capabilities['sequence.next'], 'Numbers the entry.');
  const other = depotEntry({
    fields: [{ id: 'number', type: 'integer', title: 'Number', indexed: true, description: 'See my.sequence.next, sequence.nextValue, sequence.next.old and depot.count.' }],
  });
  assert.deepEqual(other.entity.capabilities, {});
  assert.deepEqual(other.normalizations, []);
});

void test('l4_p4_420: a link located before the act that creates the record is filled by the person', () => {
  const { entity, normalizations } = depotEntry({
    fields: [CRATE_LINK],
    journeys: [journey(
      { kind: 'locate', entity: 'Crate' },
      { kind: 'inspect', entity: 'Crate' },
      { kind: 'act', entity: 'CrateEntry', effect: 'create' },
    )],
  });
  assert.equal('filledBy' in entity.record.fields.crateId!, false);
  assert.deepEqual(normalizations.filter(item => item.kind === 'chosenLinkFilledByPerson').map(item => item.detail), ['crateId.filledBy']);
});

void test('l4_p4_445: a link to the record the person has open before the act that creates is filled by her', () => {
  const { entity, normalizations } = depotEntry({
    fields: [CRATE_LINK],
    journeys: [journey(
      { kind: 'inspect', entity: 'Crate' },
      { kind: 'act', entity: 'CrateEntry', effect: 'create' },
    )],
  });
  assert.equal('filledBy' in entity.record.fields.crateId!, false);
  assert.deepEqual(normalizations.filter(item => item.kind === 'chosenLinkFilledByPerson').map(item => item.detail), ['crateId.filledBy']);
});

void test('l4_p4_420: a link from the session, with no locate or inspect before the act, stays filled by the module', () => {
  const cases: Ns5OntologyV3JourneyView[][] = [
    [journey({ kind: 'act', entity: 'CrateEntry', effect: 'create' })],
    [journey({ kind: 'act', entity: 'CrateEntry', effect: 'create' }, { kind: 'locate', entity: 'Crate' })],
    [journey({ kind: 'locate', entity: 'Shelf' }, { kind: 'act', entity: 'CrateEntry', effect: 'create' })],
    [journey({ kind: 'locate', entity: 'Crate' }, { kind: 'act', entity: 'CrateEntry', effect: 'update' })],
    [journey({ kind: 'act', entity: 'CrateEntry', effect: 'create' }, { kind: 'inspect', entity: 'Crate' })],
    [journey({ kind: 'inspect', entity: 'Shelf' }, { kind: 'act', entity: 'CrateEntry', effect: 'create' })],
    [journey({ kind: 'inspect', entity: 'Crate' }, { kind: 'act', entity: 'CrateEntry', effect: 'update' })],
  ];
  for (const journeys of cases) {
    const { entity, normalizations } = depotEntry({ fields: [CRATE_LINK], journeys });
    assert.equal(entity.record.fields.crateId?.filledBy, 'module');
    assert.deepEqual(normalizations, []);
  }
});

void test('l4_p4_420: the status of a record with a lifecycle is filled by the module, and only there', () => {
  const status = { id: 'status', type: 'enum', title: 'Status', indexed: true, values: ['open', 'closed'] };
  const moved = depotEntry({
    fields: [status],
    lifecycleStates: [{ state: 'open', reachedBy: 'actor' }, { state: 'closed', reachedBy: 'actor' }],
  });
  assert.equal(moved.entity.record.fields.status?.filledBy, 'module');
  assert.deepEqual(moved.normalizations.map(item => item.kind), ['statusFilledByModule']);
  const still = depotEntry({ fields: [status] });
  assert.equal('filledBy' in still.entity.record.fields.status!, false);
  assert.deepEqual(still.normalizations, []);
});

// --- l4_p4_421 s1b: who did something, in a plan with and without a person role ---------------

const CLOSED_BY = { id: 'closedById', type: 'record', to: ['Person'], title: 'Closed by', indexed: true, filledBy: 'module' };

/** A table of the module, normalized and judged against a plan with or without a role over Person. */
function closingEntry(fields: unknown[], personRole: boolean) {
  const plan = normalizeNs5OntologyPlanV3({
    businessDomain: 'Depot',
    entities: [
      { entityId: 'CrateEntry', kind: 'entity', class: 'core', storageKind: 'relational', title: 'Entry', description: 'x', displayField: 'label', writer: 'journey' },
      ...(personRole ? [{ entityId: 'Keeper', kind: 'role', subtype: 'Person', storageKind: 'platform', title: 'Keeper', description: 'x', displayField: 'details.identification.name', writer: 'crud' }] : []),
    ],
    relationships: [],
  } as never, 'depot');
  const normalizations: Ns5OntologyV3Normalization[] = [];
  const entity = normalizeNs5OntologyEntityV3({
    entityId: 'CrateEntry',
    record: { fields: [{ id: 'label', type: 'string', title: 'Label', indexed: true }, ...fields] },
    relationships: [], capabilities: [], rules: [],
  } as never, 'CrateEntry', { moduleName: 'depot', mdm, tdm, ddm, plan }, normalizations)!;
  const targets = validateNs5OntologyEntityV3(entity, plan, { moduleName: 'depot', mdm, tdm, ddm })
    .issues.filter(issue => issue.code === 'NS5_ONTOLOGY_RECORD_TARGET_UNKNOWN').map(issue => issue.message);
  return { field: entity.record.fields.closedById!, targets, kinds: normalizations.map(item => item.kind).filter(kind => kind === 'recordWithoutRoleToString') };
}

void test('l4_p4_421: with no person role in the plan, who did it is the text the module writes', () => {
  const { field, targets, kinds } = closingEntry([CLOSED_BY], false);
  assert.equal(field.type, 'string');
  assert.equal('to' in field, false);
  assert.equal(field.filledBy, 'module');
  assert.deepEqual(kinds, ['recordWithoutRoleToString']);
  assert.deepEqual(targets, []);
});

void test('l4_p4_421: with a person role in the plan the record stays, and the gate lists the valid targets', () => {
  const { field, targets, kinds } = closingEntry([CLOSED_BY], true);
  assert.equal(field.type, 'record');
  assert.deepEqual(kinds, []);
  assert.equal(targets.length, 1);
  assert.match(targets[0]!, /entities of the plan: CrateEntry, Keeper\./);
  assert.deepEqual(closingEntry([{ ...CLOSED_BY, to: ['Keeper'] }], true).targets, []);
});

void test('l4_p4_421: a target that is no platform subtype, or that the person fills, is still an error', () => {
  for (const field of [{ ...CLOSED_BY, to: ['Cashier'] }, { ...CLOSED_BY, filledBy: 'person' }]) {
    const { field: kept, targets, kinds } = closingEntry([field], false);
    assert.equal(kept.type, 'record');
    assert.deepEqual(kinds, []);
    assert.equal(targets.length, 1);
    assert.match(targets[0]!, /entities of the plan: CrateEntry\./);
  }
});

