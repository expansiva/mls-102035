/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/access60/agentNs5Access.test.ts" enhancement="_blank"/>

import { readLog } from '/_102035_/l2/solution/log/store.js';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { lintToolSchema } from '/_102025_/l2/toolSchemaLint.js';
import { extractNs4ClassicJsonObject } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';
import { createNs4FlexibleWorkerTool } from '/_102035_/l2/solution/helpers/ns4WorkerTools.js';
import { ownerStepId } from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import {
  ns5OntologyEdges,
  ns5OntologyEntityIds,
  ns5OntologyEntityViews,
  type Ns5OntologyAnyIndex,
} from '/_102035_/l2/solution/ontologyView.js';
import {
  loadNs5Actors,
  loadNs5Defs,
  loadNs5Entities,
  loadNs5FixtureJson,
  loadNs5Journeys,
  loadNs5OntologyIndex,
} from '/_102035_/l2/solution/testing/ns5RealFixtures.test.js';
import type {
  Ns5AccessActor,
  Ns5AccessArtifact,
  Ns5AccessGrant,
  Ns5JourneyArtifact,
  Ns5ModuleActor,
  Ns5OntologyAnyEntity,
} from '/_102035_/l2/solution/types.js';
import { afterNs5AccessPromptStep, buildNs5AccessHumanPrompt, buildNs5AccessTool } from '/_102035_/l2/agentNewSolution5/steps/access60/agentNs5Access.js';
import {
  anchorPath,
  applyNs5AccessFormNormalizations,
  buildNs5AccessArtifact,
  collectNs5AccessRefCatalog,
  isAccessFieldRef,
  mergeNs5AccessActors,
  normalizeNs5AccessPayload,
  type Ns5AccessEntityView,
  type Ns5AccessRelationshipView,
} from '/_102035_/l2/solution/gates/access60/contracts.js';
import {
  formatNs5AccessGate,
  validateNs5Access,
} from '/_102035_/l2/solution/gates/access60/gate.js';
import {
  accessFile,
  draftFile,
  journeyFile,
  journeyIndexFile,
  moduleFile,
  ontologyEntityFile,
  ontologyIndexFile,
  pipelineFile,
  readPipeline,
} from '/_102035_/l2/solution/fs.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function loadSchema(): Record<string, unknown> {
  return JSON.parse(
    readFileSync(path.join(HERE, '../../schemas/access.schema.json'), 'utf8'),
  ) as Record<string, unknown>;
}

function realOrdenDraft() {
  return loadNs5FixtureJson<{
    grants: Ns5AccessGrant[];
  }>('fixtures/access60', 'ordenServicio5-draft.json');
}

function actor(actorId: string, kind: Ns5ModuleActor['kind'] = 'internal'): Ns5ModuleActor {
  return { actorId, kind, origin: 'named', title: actorId, description: actorId };
}

function realOrdenContext() {
  const entities = loadNs5Entities('ordenServicio5');
  const index = loadNs5OntologyIndex('ordenServicio5');
  const journeys = loadNs5Journeys('ordenServicio5');
  return {
    actors: loadNs5Actors('ordenServicio5'),
    entities: entities.map(entity => ({
      entityId: entity.entityId,
      party: entity.party,
      fields: entity.fields.map(field => ({ fieldId: field.fieldId })),
      ...(entity.details ? { details: entity.details } : {}),
      storage: { idField: entity.storage.idField },
      ...(entity.writer && entity.writer !== 'journey' ? { writer: entity.writer } : {}),
    })),
    relationships: index.relationships.map(rel => ({
      relationshipId: rel.relationshipId,
      fromEntity: rel.fromEntity,
      toEntity: rel.toEntity,
      required: rel.required,
    })),
    journeys: journeys.map(journey => ({
      journeyId: journey.journeyId,
      business: { actorRef: journey.business.actorRef },
    })),
  };
}

function entity(
  entityId: string,
  party: Ns5AccessEntityView['party'],
  fields: string[],
  extras: { details?: Record<string, string>; idField?: string; aggregate?: boolean } = {},
): Ns5AccessEntityView {
  return {
    entityId,
    party,
    fields: fields.map(fieldId => ({ fieldId })),
    ...(extras.details ? { details: extras.details } : {}),
    ...(extras.idField ? { storage: { idField: extras.idField } } : {}),
    ...(extras.aggregate ? { aggregate: true } : {}),
  };
}

function rel(relationshipId: string, fromEntity: string, toEntity: string, required = true): Ns5AccessRelationshipView {
  return { relationshipId, fromEntity, toEntity, required };
}

const ORDEN_ACTORS = ['recepcionista', 'tecnico', 'cliente'];

const ORDEN_ENTITIES: Ns5AccessEntityView[] = [
  entity('Customer', 'person', [], { idField: 'customerId' }),
  entity('Device', 'none', [], { idField: 'deviceId' }),
  entity('ServiceOrder', 'none', ['serviceOrderId', 'customerId', 'deviceId', 'orderNumber', 'reportedDefect', 'budgetAmount', 'status'], { idField: 'serviceOrderId' }),
  entity('ServicePart', 'none', ['servicePartId', 'serviceOrderId', 'partDescription', 'internalCost'], { idField: 'servicePartId' }),
  entity('Diagnosis', 'none', ['diagnosisId', 'serviceOrderId', 'customerDiagnosis', 'internalTechnicalNotes'], { idField: 'diagnosisId' }),
  entity('ReceptionPhoto', 'none', ['receptionPhotoId', 'serviceOrderId'], { idField: 'receptionPhotoId' }),
  entity('RepairRecord', 'none', ['repairRecordId', 'serviceOrderId', 'workDone'], { idField: 'repairRecordId' }),
  entity('DeliveryRecord', 'none', ['deliveryRecordId', 'serviceOrderId'], { idField: 'deliveryRecordId' }),
];

const ORDEN_RELATIONSHIPS: Ns5AccessRelationshipView[] = [
  rel('serviceOrderForCustomer', 'ServiceOrder', 'Customer'),
  rel('serviceOrderForDevice', 'ServiceOrder', 'Device'),
  rel('servicePartForOrder', 'ServicePart', 'ServiceOrder'),
  rel('diagnosisForOrder', 'Diagnosis', 'ServiceOrder'),
  rel('photoForOrder', 'ReceptionPhoto', 'ServiceOrder'),
  rel('repairForOrder', 'RepairRecord', 'ServiceOrder'),
  rel('deliveryForOrder', 'DeliveryRecord', 'ServiceOrder'),
];

const ORDEN_JOURNEYS = [
  { journeyId: 'abrirOrdenServicio', business: { actorRef: 'recepcionista' } },
  { journeyId: 'prepararPresupuestoServicio', business: { actorRef: 'tecnico' } },
  { journeyId: 'consultarYDecidirPresupuesto', business: { actorRef: 'cliente' } },
  { journeyId: 'repararAparato', business: { actorRef: 'tecnico' } },
  { journeyId: 'entregarAparato', business: { actorRef: 'recepcionista' } },
];

const COMANDA_ACTORS = ['garcom', 'caixa'];
const COMANDA_ENTITIES: Ns5AccessEntityView[] = [
  entity('Comanda', 'none', ['comandaId', 'status'], { details: { total: 'Sum of active items.' }, idField: 'comandaId' }),
  entity('ItemComanda', 'none', ['itemComandaId'], { idField: 'itemComandaId' }),
  entity('Mesa', 'none', [], { idField: 'mesaId' }),
];
const COMANDA_RELATIONSHIPS: Ns5AccessRelationshipView[] = [
  rel('comandaAtMesa', 'Comanda', 'Mesa'),
  rel('itemOnComanda', 'ItemComanda', 'Comanda'),
];
const COMANDA_JOURNEYS = [
  { journeyId: 'abrirComanda', business: { actorRef: 'garcom' } },
  { journeyId: 'fecharComanda', business: { actorRef: 'caixa' } },
];

function drafts(payload: unknown) {
  return normalizeNs5AccessPayload(payload);
}

function actorsOf(ids: readonly string[], kinds: Record<string, Ns5ModuleActor['kind']> = {}): Ns5ModuleActor[] {
  return ids.map(id => actor(id, kinds[id] || (id === 'cliente' ? 'external' : 'internal')));
}

function gateOf(
  payload: unknown,
  extras: Partial<{
    actors: readonly Ns5AccessActor[];
    entities: Ns5AccessEntityView[];
    relationships: Ns5AccessRelationshipView[];
    journeys: typeof ORDEN_JOURNEYS;
  }> = {},
) {
  const { grants } = drafts(payload);
  return validateNs5Access(grants, {
    actors: extras.actors || actorsOf(ORDEN_ACTORS),
    entities: extras.entities || ORDEN_ENTITIES,
    relationships: extras.relationships || ORDEN_RELATIONSHIPS,
    journeys: extras.journeys || ORDEN_JOURNEYS,
  });
}

void test('access60 disclosure field patterns match the gate field ref', () => {
  const schema = loadSchema() as {
    $defs: {
      disclosure: {
        properties: {
          allowedFields: { items: { pattern: string } };
          deniedFields: { items: { pattern: string } };
        };
      };
    };
  };
  const patterns = [
    schema.$defs.disclosure.properties.allowedFields.items.pattern,
    schema.$defs.disclosure.properties.deniedFields.items.pattern,
  ];
  const accepted = [
    'Comprador',
    'Pedido.status',
    'Comprador.details.identification.name',
    'ContatoFornecedor.details.contactChannel.value',
    'Paciente.details.base.contacts',
  ];
  const rejected = ['comprador.name', 'Pedido.', 'Pedido.Status', 'Pedido..status'];
  for (const pattern of patterns) {
    const re = new RegExp(pattern);
    for (const sample of [...accepted, ...rejected]) {
      const bySchema = re.test(sample);
      assert.equal(isAccessFieldRef(sample), bySchema, `${pattern} ${sample}`);
      assert.equal(bySchema, accepted.includes(sample), sample);
    }
  }
});

void test('access60 tool schema is provider-clean', () => {
  const tool = buildNs5AccessTool(loadSchema(), createNs4FlexibleWorkerTool);
  assert.equal(tool.function.name, 'submitNs5Access');
  assert.equal(lintToolSchema(JSON.stringify(tool.function.parameters)), null);
});

void test('real ordenServicio5 access draft keeps cliente own with structured disclosure', () => {
  const fixture = realOrdenDraft();
  assert.equal(fixture.grants.length, 4);
  assert.ok(fixture.grants.every(grant => grant.title && grant.description));
  const cliente = loadNs5Actors('ordenServicio5').find(item => item.actorId === 'cliente');
  assert.equal(cliente?.kind, 'external');
  const ownGrants = fixture.grants.filter(grant => grant.actorRef === 'cliente');
  assert.equal(ownGrants.length, 1);
  assert.equal(ownGrants[0].dataScope.mode, 'own');
  assert.equal(ownGrants[0].dataScope.anchorEntity, 'Cliente');
  assert.ok(ownGrants[0].disclosure.deniedFields?.includes('Presupuesto.piezasNecesarias'));
  assert.equal('hops' in ownGrants[0].dataScope, false);
  const source = JSON.stringify(fixture);
  assert.doesNotMatch(source, /landingIntent|allowedInformation|deniedInformation|journeyStepRefs|sourceRefs/);
  const gate = validateNs5Access(fixture.grants, realOrdenContext());
  assert.equal(gate.ok, true, gate.issues.map(issue => `${issue.code}: ${issue.message}`).join('\n'));
});

void test('crud entity without an internal grant is NS5_ACCESS_CRUD_WITHOUT_INTERNAL_GRANT', () => {
  const plano = entity('Plano', 'none', ['id', 'valor'], { idField: 'id' });
  plano.writer = 'crud';
  const aluno = entity('Aluno', 'person', [], { idField: 'id' });
  const payload = {
    grants: [
      {
        grantId: 'recepcaoMatriculas',
        actorRef: 'recepcao',
        title: 'Enroll',
        description: 'Enroll students.',
        entityRefs: ['Aluno'],
        dataScope: { mode: 'organization', description: 'All students.' },
        disclosure: { mode: 'fullRecord', description: 'Enrollment record.' },
      },
      {
        grantId: 'alunoProprio',
        actorRef: 'aluno',
        title: 'Own',
        description: 'Own record.',
        entityRefs: ['Aluno', 'Plano'],
        dataScope: { mode: 'own', anchorEntity: 'Aluno', description: 'Own student record.' },
        disclosure: { mode: 'fullRecord', description: 'Own record.' },
      },
    ],
  };
  const missing = gateOf(payload, {
    actors: [actor('recepcao'), actor('aluno', 'external')],
    entities: [plano, aluno],
    relationships: [rel('alunoPlano', 'Aluno', 'Plano')],
    journeys: [
      { journeyId: 'matricular', business: { actorRef: 'recepcao' } },
      { journeyId: 'verProprio', business: { actorRef: 'aluno' } },
    ],
  });
  assert.equal(missing.ok, false);
  assert.ok(missing.issues.some(issue => issue.code === 'NS5_ACCESS_CRUD_WITHOUT_INTERNAL_GRANT' && /Plano/.test(issue.message)));

  const withInternal = gateOf({
    ...payload,
    grants: [
      { ...payload.grants[0], entityRefs: ['Aluno', 'Plano'] },
      { ...payload.grants[1], entityRefs: ['Aluno'] },
    ],
  }, {
    actors: [actor('recepcao'), actor('aluno', 'external')],
    entities: [plano, aluno],
    relationships: [rel('alunoPlano', 'Aluno', 'Plano')],
    journeys: [
      { journeyId: 'matricular', business: { actorRef: 'recepcao' } },
      { journeyId: 'verProprio', business: { actorRef: 'aluno' } },
    ],
  });
  assert.equal(withInternal.ok, true, withInternal.issues.map(issue => `${issue.code}: ${issue.message}`).join('\n'));
});

void test('l4_p4_414: a crud entity that a journey writes passes with the grant of its actor', () => {
  const catalog = entity('Catalog', 'none', ['id', 'label'], { idField: 'id' });
  catalog.writer = 'crud';
  const journeys = [{
    journeyId: 'keepRecords',
    business: { actorRef: 'keeper', steps: [{ stepId: 'register', kind: 'act', entity: 'Catalog', effect: 'create' }] },
  }];
  const gate = gateOf({
    grants: [{
      grantId: 'keeperCatalog',
      actorRef: 'keeper',
      title: 'Catalog',
      description: 'Keep the catalog.',
      entityRefs: ['Catalog'],
      dataScope: { mode: 'organization', description: 'All records.' },
      disclosure: { mode: 'fullRecord', description: 'The record.' },
    }],
  }, { actors: [actor('keeper')], entities: [catalog], relationships: [], journeys });
  assert.equal(gate.ok, true, gate.issues.map(issue => `${issue.code}: ${issue.message}`).join('\n'));
});

void test('two internal organization actors pass without an anchor', () => {
  const payload = {
    grants: [
      {
        grantId: 'garcomOpen',
        actorRef: 'garcom',
        title: 'Open',
        description: 'Open a tab.',
        entityRefs: ['Comanda', 'Mesa'],
        dataScope: { mode: 'organization', description: 'Restaurant tabs.' },
        disclosure: { mode: 'fullRecord', description: 'Operational record.' },
      },
      {
        grantId: 'caixaClose',
        actorRef: 'caixa',
        title: 'Close',
        description: 'Close a tab.',
        entityRefs: ['Comanda'],
        dataScope: { mode: 'organization', description: 'Restaurant tabs.' },
        disclosure: { mode: 'fullRecord', description: 'Operational record.' },
      },
    ],
  };
  const gate = gateOf(payload, {
    actors: actorsOf(COMANDA_ACTORS),
    entities: COMANDA_ENTITIES,
    relationships: COMANDA_RELATIONSHIPS,
    journeys: COMANDA_JOURNEYS,
  });
  assert.equal(gate.ok, true, gate.issues.map(issue => `${issue.code}: ${issue.message}`).join('\n'));
  const { grants } = drafts(payload);
  assert.equal(grants[0].dataScope.anchorEntity, undefined);
});

void test('anchorPath walks required relationships and does not persist hops', () => {
  assert.deepEqual(anchorPath('Customer', 'Customer', ORDEN_RELATIONSHIPS), []);
  const orderPath = anchorPath('ServiceOrder', 'Customer', ORDEN_RELATIONSHIPS);
  assert.deepEqual(orderPath, [{
    fromEntity: 'ServiceOrder',
    toEntity: 'Customer',
    relationshipId: 'serviceOrderForCustomer',
  }]);
  const partPath = anchorPath('ServicePart', 'Customer', ORDEN_RELATIONSHIPS);
  assert.ok(partPath);
  assert.equal(partPath.length, 2);
  assert.equal(partPath[0].fromEntity, 'ServicePart');
  assert.equal(partPath[partPath.length - 1].toEntity, 'Customer');
  assert.equal(anchorPath('Comanda', 'Customer', ORDEN_RELATIONSHIPS), null);
  const optionalOnly = [rel('weak', 'ServicePart', 'Customer', false)];
  assert.equal(anchorPath('ServicePart', 'Customer', optionalOnly), null);
});

void test('own without reachable person anchor fails', () => {
  const fixture = realOrdenDraft();
  const { grants } = drafts(fixture);
  const broken = grants.map(grant => grant.grantId === 'clienteConsultaYrespondePresupuesto'
    ? { ...grant, dataScope: { ...grant.dataScope, anchorEntity: undefined } }
    : grant);
  const missing = validateNs5Access(broken, realOrdenContext());
  assert.equal(missing.ok, false);
  assert.ok(missing.issues.some(issue => issue.code === 'NS5_ACCESS_ANCHOR_REQUIRED'));

  const notPerson = grants.map(grant => grant.grantId === 'clienteConsultaYrespondePresupuesto'
    ? { ...grant, dataScope: { ...grant.dataScope, anchorEntity: 'OrdenServicio' } }
    : grant);
  const party = validateNs5Access(notPerson, realOrdenContext());
  assert.equal(party.ok, false);
  assert.ok(party.issues.some(issue => issue.code === 'NS5_ACCESS_ANCHOR_NOT_PERSON'));

  const ctx = realOrdenContext();
  const unreachable = grants.map(grant => grant.grantId === 'clienteConsultaYrespondePresupuesto'
    ? { ...grant, entityRefs: ['OrdenServicio', 'Comanda'] }
    : grant);
  const walk = validateNs5Access(unreachable, {
    ...ctx,
    entities: [...ctx.entities, entity('Comanda', 'none', ['comandaId'])],
  });
  assert.equal(walk.ok, false);
  assert.ok(walk.issues.some(issue => issue.code === 'NS5_ACCESS_ANCHOR_UNREACHABLE'));
});

void test('fieldsOnly without field lists fails; unknown and details refs are checked', () => {
  const fixture = realOrdenDraft();
  const { grants } = drafts(fixture);
  const emptyFields = grants.map(grant => grant.grantId === 'clienteConsultaYrespondePresupuesto'
    ? { ...grant, disclosure: { mode: 'fieldsOnly' as const, description: grant.disclosure.description } }
    : grant);
  const empty = validateNs5Access(emptyFields, realOrdenContext());
  assert.equal(empty.ok, false);
  assert.ok(empty.issues.some(issue => issue.code === 'NS5_ACCESS_DISCLOSURE_FIELDS'));

  const unknown = grants.map(grant => grant.grantId === 'clienteConsultaYrespondePresupuesto'
    ? { ...grant, disclosure: { ...grant.disclosure, deniedFields: ['PiezaNecesaria.ghostCost'] } }
    : grant);
  const missing = validateNs5Access(unknown, realOrdenContext());
  assert.equal(missing.ok, false);
  assert.ok(missing.issues.some(issue => issue.code === 'NS5_ACCESS_FIELD_UNKNOWN'));

  const detailsGrant: Ns5AccessGrant = {
    grantId: 'caixaClose',
    actorRef: 'caixa',
    title: 'Close',
    description: 'Close a tab.',
    entityRefs: ['Comanda'],
    dataScope: { mode: 'organization', description: 'Close.' },
    disclosure: {
      mode: 'fieldsOnly',
      allowedFields: ['Comanda.details.total', 'Mesa.mesaId'],
      description: 'Total and table identity.',
    },
  };
  const details = validateNs5Access(
    [detailsGrant],
    {
      actors: actorsOf(['caixa']),
      entities: COMANDA_ENTITIES,
      relationships: COMANDA_RELATIONSHIPS,
      journeys: [{ journeyId: 'fecharComanda', business: { actorRef: 'caixa' } }],
    },
  );
  assert.equal(details.ok, true, details.issues.map(issue => `${issue.code}: ${issue.message}`).join('\n'));
});

void test('external organization grants fail', () => {
  const fixture = realOrdenDraft();
  const { grants } = drafts(fixture);
  const leaked = grants.map(grant => grant.grantId === 'clienteConsultaYrespondePresupuesto'
    ? { ...grant, dataScope: { mode: 'organization' as const, description: grant.dataScope.description } }
    : grant);
  const external = validateNs5Access(leaked, realOrdenContext());
  assert.equal(external.ok, false);
  assert.ok(external.issues.some(issue => issue.code === 'NS5_ACCESS_EXTERNAL_OWN'));
});

void test('actor without grant fails', () => {
  const fixture = realOrdenDraft();
  const { grants } = drafts(fixture);
  const dropped = grants.filter(grant => grant.actorRef !== 'cliente');
  const noGrant = validateNs5Access(dropped, realOrdenContext());
  assert.equal(noGrant.ok, false);
  assert.ok(noGrant.issues.some(issue => issue.code === 'NS5_ACCESS_ACTOR_NO_GRANT'));
  const feedback = formatNs5AccessGate(noGrant.issues);
  assert.match(feedback, /NS5_ACCESS_ACTOR_NO_GRANT/);
});

void test('journey actor without a grant fails', () => {
  const fixture = realOrdenDraft();
  const { grants } = drafts(fixture);
  const ctx = realOrdenContext();
  const noCliente = validateNs5Access(
    grants.filter(grant => grant.actorRef !== 'cliente'),
    { ...ctx, actors: ctx.actors.filter(item => item.actorId !== 'cliente') },
  );
  assert.equal(noCliente.ok, false);
  assert.ok(noCliente.issues.some(issue => issue.code === 'NS5_ACCESS_JOURNEY_ACTOR'));
  assert.match(formatNs5AccessGate(noCliente.issues), /NS5_ACCESS_JOURNEY_ACTOR/);
});

void test('unknown refs, duplicate grantIds and missing title fail', () => {
  const fixture = realOrdenDraft();
  const { grants } = drafts(fixture);
  const dupId = [...grants, { ...grants[0] }];
  const dup = validateNs5Access(dupId, realOrdenContext());
  assert.equal(dup.ok, false);
  assert.ok(dup.issues.some(issue => issue.code === 'NS5_ACCESS_GRANT_ID_DUPLICATE'));

  const ghost = grants.map(grant => grant.grantId === 'recepcionGestionaRecepcionYentrega'
    ? { ...grant, entityRefs: ['Ghost'], actorRef: 'ghost' }
    : grant);
  const unknown = validateNs5Access(ghost, realOrdenContext());
  assert.equal(unknown.ok, false);
  assert.ok(unknown.issues.some(issue => issue.code === 'NS5_ACCESS_GRANT_ACTOR'));
  assert.ok(unknown.issues.some(issue => issue.code === 'NS5_ACCESS_GRANT_ENTITY_UNKNOWN'));

  const noTitle = grants.map(grant => grant.grantId === 'recepcionGestionaRecepcionYentrega'
    ? { ...grant, title: '' }
    : grant);
  const title = validateNs5Access(noTitle, realOrdenContext());
  assert.equal(title.ok, false);
  assert.ok(title.issues.some(issue => issue.code === 'NS5_ACCESS_GRANT_TITLE'));
});

void test('normalize maps title onto the grant and drops empty field lists', () => {
  const { grants } = drafts({
    grants: [{
      id: 'clienteConsultaYrespondePresupuesto',
      actorRef: 'cliente',
      title: 'Consult',
      description: 'Own orders.',
      entityRefs: ['ServiceOrder', 'ServiceOrder', ''],
      dataScope: { mode: 'own', anchorEntity: 'Customer', description: 'Own.' },
      disclosure: { mode: 'fieldsOnly', allowedFields: [], deniedFields: ['ServicePart.internalCost'], description: 'Limited.' },
    }],
  });
  assert.equal(grants[0].grantId, 'clienteConsultaYrespondePresupuesto');
  assert.equal(grants[0].title, 'Consult');
  assert.equal(grants[0].description, 'Own orders.');
  assert.deepEqual(grants[0].entityRefs, ['ServiceOrder']);
  assert.equal(grants[0].disclosure.allowedFields, undefined);
  assert.deepEqual(grants[0].disclosure.deniedFields, ['ServicePart.internalCost']);
  assert.equal('authorityRef' in grants[0], false);
});

void test('buildNs5AccessArtifact keeps schemaVersion and does not store hops', () => {
  const fixture = realOrdenDraft();
  const { grants } = drafts(fixture);
  const artifact = buildNs5AccessArtifact('ordenServicio5', loadNs5Actors('ordenServicio5'), grants);
  assert.equal(artifact.schemaVersion, '2026-09-12-ns5-access-v3');
  assert.equal('authorities' in artifact, false);
  assert.equal(artifact.moduleName, 'ordenServicio5');
  const cliente = artifact.grants.find(grant => grant.grantId === 'clienteConsultaYrespondePresupuesto');
  assert.equal(cliente?.dataScope.anchorEntity, 'Cliente');
  assert.equal(JSON.stringify(artifact).includes('"hops"'), false);
});

void test('ownerStepId maps access60 repair planIds', () => {
  assert.equal(ownerStepId('access60'), 'access60');
  assert.equal(ownerStepId('access60-repair-1'), 'access60');
  assert.equal(ownerStepId('access60-done'), '');
});

void test('afterPrompt applies form normalizations before the gate and records them on the draft', () => {
  const source = readFileSync(path.join(HERE, 'agentNs5Access.ts'), 'utf8');
  const body = source.slice(source.indexOf('export async function afterNs5AccessPromptStep'));
  const mergeAt = body.indexOf('mergeNs5AccessActors');
  const formAt = body.indexOf('applyNs5AccessFormNormalizations');
  const gateAt = body.indexOf('validateNs5Access');
  assert.ok(mergeAt >= 0 && formAt > mergeAt && gateAt > formAt);
  assert.match(body, /actors: merged\.actors/);
  assert.match(body, /persistArtifacts\(moduleName, merged\.actors/);
  const persist = source.slice(source.indexOf('async function persistArtifacts'));
  assert.match(persist, /normalizations/);
  assert.match(persist, /writeStepState/);
});

void test('human prompt carries source request, actors, journeys, fields, party and required relationships', () => {
  const customer = {
    schemaVersion: '2026-09-11-ns5-ontology-v2',
    moduleName: 'ordenServicio5',
    entityId: 'Customer',
    title: 'Customer',
    description: 'Person who owns orders.',
    kind: 'mdm',
    party: 'person',
    displayField: 'name',
    fields: [],
    lifecycleStates: [],
    transitions: [],
    storage: { target: 'mdm', scope: 'organization', idField: 'customerId' },
  } as Ns5OntologyEntityArtifact;
  const serviceOrder = {
    schemaVersion: '2026-09-11-ns5-ontology-v2',
    moduleName: 'ordenServicio5',
    entityId: 'ServiceOrder',
    title: 'Service order',
    description: 'Repair order.',
    kind: 'core',
    party: 'none',
    displayField: 'orderNumber',
    fields: [
      { fieldId: 'status', title: 'Status', type: 'string', required: true, description: 'Current state.' },
      { fieldId: 'budgetAmount', title: 'Budget', type: 'money', required: false, description: 'Customer budget.' },
    ],
    details: { ageDays: { type: 'integer', description: 'Days since opening.' } },
    lifecycleStates: [{ state: 'opened', reachedBy: 'actor' }],
    transitions: [],
    storage: { target: 'moduleDatabase', scope: 'module', idField: 'serviceOrderId' },
  } as Ns5OntologyEntityArtifact;
  const journey = {
    schemaVersion: '2026-09-10-ns5-journey-v1',
    journeyId: 'consultarYDecidirPresupuesto',
    business: {
      actorRef: 'cliente',
      title: 'Decide',
      goal: 'Approve or reject.',
      entry: { mode: 'fromNotification' },
      steps: [
        { stepId: 'decideBudget', kind: 'decide', entity: 'ServiceOrder', title: 'Decide', description: 'The customer decides.' },
      ],
      outcome: { statement: 'Decided.', evidence: ['Decided.'] },
    },
    businessHash: 'sha256:0',
  } as Ns5JourneyArtifact;
  const human = buildNs5AccessHumanPrompt({
    sourcePrompt: 'modulo de ordenes. perfiles internos y un cliente externo.',
    userLanguage: 'es',
    actors: [
      { actorId: 'cliente', kind: 'external', title: 'Cliente', description: 'External customer.' },
      { actorId: 'tecnico', kind: 'internal', title: 'Tecnico', description: 'Technician.' },
    ],
    journeys: [journey],
    entities: ns5OntologyEntityViews([customer, serviceOrder]),
    relationships: [{
      relationshipId: 'serviceOrderForCustomer',
      fromEntity: 'ServiceOrder',
      toEntity: 'Customer',
      type: 'manyToOne',
      required: true,
      persistence: { mode: 'crossStoreReference' },
      realization: {
        kind: 'fieldReference',
        ownerEntity: 'ServiceOrder',
        from: { entityId: 'ServiceOrder', fieldIds: ['customerId'] },
        to: { entityId: 'Customer', fieldIds: ['customerId'] },
      },
    }],
  });
  assert.match(human, /Source request/);
  assert.match(human, /cliente \(external\)/);
  assert.match(human, /consultarYDecidirPresupuesto \(cliente\)/);
  assert.match(human, /party=person/);
  assert.match(human, /ServiceOrder\.status/);
  assert.match(human, /ServiceOrder\.details\.ageDays/);
  assert.match(human, /serviceOrderForCustomer: ServiceOrder -> Customer/);
  const catalog = collectNs5AccessRefCatalog(
    [{ actorId: 'cliente' }],
    [customer, serviceOrder],
    [journey],
  );
  assert.ok(catalog.personEntityIds.includes('Customer'));
  assert.ok(catalog.fieldRefs.includes('Customer.customerId'));
  assert.ok(catalog.fieldRefs.includes('ServiceOrder.details.ageDays'));
});

void test('access60 prompt has no domain examples and keeps structured disclosure', () => {
  const prompt = readFileSync(path.join(HERE, 'prompt.md'), 'utf8');
  assert.match(prompt, /submitNs5Access/);
  assert.match(prompt, /deniedFields/);
  assert.match(prompt, /anchorEntity/);
  assert.match(prompt, /writer: 'crud'/);
  assert.match(prompt, /internal/);
  assert.match(prompt, /placeholders — use only ids that exist in the module/);
  assert.match(prompt, /proper/);
  assert.doesNotMatch(prompt, /## Authorities/);
  assert.doesNotMatch(prompt, /authorityRef|authorityId/);
  assert.match(prompt, /2026-09-12-ns5-access-v3/);
  assert.match(prompt, /actorPersons/);
  assert.doesNotMatch(prompt, /ns5-access-v3\.1/);
  assert.doesNotMatch(prompt, /comanda|garcom|waiter|stock|quantity|descuento|presupuesto|recepcionista/i);
  const required = loadSchema().required as string[];
  assert.ok(required.includes('actorPersons'));
  const schema = JSON.stringify(loadSchema());
  assert.doesNotMatch(schema, /landingIntent|allowedInformation|deniedInformation|journeyStepRefs/);
});

const LIVE_ACCESS_MODULES = ['comandaRestaurante5', 'ordenServicio5', 'mensalidadesAcademia'] as const;

function liveAccess(moduleName: typeof LIVE_ACCESS_MODULES[number]): Ns5AccessArtifact {
  return loadNs5Defs<Ns5AccessArtifact>('fixtures/access60/live', `${moduleName}-access.defs.ts`);
}

function liveEntityViews(moduleName: typeof LIVE_ACCESS_MODULES[number]): Ns5AccessEntityView[] {
  const all = loadNs5FixtureJson<Record<string, Ns5AccessEntityView[]>>(
    'fixtures/access60/live',
    'entity-views.json',
  );
  return all[moduleName];
}

void test('live access of the three modules: fieldsOnly without restriction becomes fullRecord and stray anchors drop', () => {
  const views = loadNs5FixtureJson<Record<string, Ns5AccessEntityView[]>>(
    'fixtures/access60/live',
    'entity-views.json',
  );
  for (const moduleName of LIVE_ACCESS_MODULES) {
    const artifact = liveAccess(moduleName);
    const { grants, normalizations } = applyNs5AccessFormNormalizations(artifact.grants, views[moduleName], artifact.actors);
    const droppedAnchors = normalizations.filter(item => item.kind === 'dropAnchorEntity');
    const promoted = normalizations.filter(item => item.kind === 'disclosureFullRecord');
    assert.ok(
      droppedAnchors.length + promoted.length > 0,
      `${moduleName} expected at least one form normalization`,
    );
    for (const grant of grants) {
      if (grant.disclosure.mode === 'fieldsOnly' || grant.disclosure.mode === 'summaryOnly') {
        assert.ok(
          (grant.disclosure.allowedFields && grant.disclosure.allowedFields.length)
          || (grant.disclosure.deniedFields && grant.disclosure.deniedFields.length),
          `${moduleName} ${grant.grantId} limited disclosure kept empty lists`,
        );
      } else {
        assert.equal(grant.disclosure.allowedFields, undefined, `${moduleName} ${grant.grantId}`);
        assert.equal(grant.disclosure.deniedFields, undefined, `${moduleName} ${grant.grantId}`);
      }
      if (grant.dataScope.mode === 'own' || grant.dataScope.mode === 'assigned' || grant.dataScope.mode === 'related') {
        assert.ok(grant.dataScope.anchorEntity, `${moduleName} ${grant.grantId} lost person anchor`);
      } else {
        assert.equal(grant.dataScope.anchorEntity, undefined, `${moduleName} ${grant.grantId} kept stray anchor`);
      }
    }
    const relationships = loadNs5FixtureJson<Record<string, Ns5AccessRelationshipView[]>>(
      'fixtures/access60/live',
      'relationships.json',
    )[moduleName];
    const actors = artifact.actors;
    const gate = validateNs5Access(grants, {
      actors,
      entities: views[moduleName],
      relationships,
      journeys: actors.map(item => ({
        journeyId: item.actorId,
        business: { actorRef: item.actorId },
      })),
    });
    assert.equal(
      gate.ok,
      true,
      `${moduleName}: ${gate.issues.map(issue => `${issue.code}: ${issue.message}`).join('\n')}`,
    );
  }
  const academia = liveAccess('mensalidadesAcademia');
  const { grants: academiaGrants } = applyNs5AccessFormNormalizations(
    academia.grants,
    liveEntityViews('mensalidadesAcademia'),
    academia.actors,
  );
  const own = academiaGrants.find(grant => grant.grantId === 'alunoCancelarPropriaMatricula');
  assert.equal(own?.disclosure.mode, 'fieldsOnly');
  assert.equal(own?.dataScope.anchorEntity, 'Aluno');
  assert.ok(academiaGrants.filter(grant => grant.disclosure.mode === 'fullRecord').length >= 4);
});

void test('aggregateOnly over only aggregate entities becomes fullRecord', () => {
  const painel = entity('PainelRecebiveis', 'none', ['total'], { aggregate: true });
  const linhas = entity('Recebivel', 'none', ['valor']);
  const actors = actorsOf(['gerente']);
  const aggregateOnly = (grantId: string, entityRefs: string[]): Ns5AccessGrant => ({
    grantId,
    actorRef: 'gerente',
    title: 'Painel',
    description: 'Totals.',
    entityRefs,
    dataScope: { mode: 'organization', description: 'The organization.' },
    disclosure: {
      mode: 'aggregateOnly',
      description: 'Totals only.',
      allowedFields: ['PainelRecebiveis.total'],
      deniedFields: ['PainelRecebiveis.total'],
    },
  });

  const onlyAggregate = applyNs5AccessFormNormalizations(
    [aggregateOnly('gerentePainel', ['PainelRecebiveis'])],
    [painel, linhas],
    actors,
  );
  assert.equal(onlyAggregate.grants[0].disclosure.mode, 'fullRecord');
  assert.equal(onlyAggregate.grants[0].disclosure.allowedFields, undefined);
  assert.equal(onlyAggregate.grants[0].disclosure.deniedFields, undefined);
  assert.ok(onlyAggregate.normalizations.some(item => item.kind === 'disclosureFullRecord' && item.grantId === 'gerentePainel'));

  const linesOnly = applyNs5AccessFormNormalizations(
    [aggregateOnly('gerenteLinhas', ['Recebivel'])],
    [painel, linhas],
    actors,
  );
  assert.equal(linesOnly.grants[0].disclosure.mode, 'aggregateOnly');
  assert.deepEqual(linesOnly.grants[0].disclosure.allowedFields, ['PainelRecebiveis.total']);
  assert.equal(linesOnly.normalizations.some(item => item.kind === 'disclosureFullRecord'), false);

  const mixed = applyNs5AccessFormNormalizations(
    [aggregateOnly('gerenteMisto', ['PainelRecebiveis', 'Recebivel'])],
    [painel, linhas],
    actors,
  );
  assert.equal(mixed.grants[0].disclosure.mode, 'aggregateOnly');
  assert.equal(mixed.normalizations.some(item => item.kind === 'disclosureFullRecord'), false);
});

void test('fieldsOnly covering every resolvable field fails the gate unless normalized to fullRecord', () => {
  const entities = [entity('Pagamento', 'none', ['id', 'valor', 'comanda', 'recebidoEm'], { idField: 'id' })];
  const grant: Ns5AccessGrant = {
    grantId: 'caixaRegistraPagamento',
    actorRef: 'caixa',
    title: 'Close',
    description: 'Close.',
    entityRefs: ['Pagamento'],
    dataScope: { mode: 'organization', description: 'Payments.' },
    disclosure: {
      mode: 'fieldsOnly',
      description: 'All payment fields.',
      allowedFields: ['Pagamento.id', 'Pagamento.valor', 'Pagamento.comanda', 'Pagamento.recebidoEm'],
    },
  };
  const ctx = {
    actors: actorsOf(['caixa']),
    entities,
    relationships: [] as Ns5AccessRelationshipView[],
    journeys: [{ journeyId: 'fecharComanda', business: { actorRef: 'caixa' } }],
  };
  const raw = validateNs5Access([grant], ctx);
  assert.equal(raw.ok, false);
  assert.ok(raw.issues.some(issue => issue.code === 'NS5_ACCESS_DISCLOSURE_FIELDS'));
  const { grants, normalizations } = applyNs5AccessFormNormalizations([grant], entities, ctx.actors);
  assert.equal(grants[0].disclosure.mode, 'fullRecord');
  assert.equal(grants[0].disclosure.allowedFields, undefined);
  assert.ok(normalizations.some(item => item.kind === 'disclosureFullRecord'));
  const after = validateNs5Access(grants, ctx);
  assert.equal(after.ok, true, after.issues.map(issue => `${issue.code}: ${issue.message}`).join('\n'));
});

void test('l4_p4_424: custom whose actor person is reachable from every entity passes with a warning', () => {
  const colaborador = entity('Colaborador', 'person', [], { idField: 'colaboradorId' });
  const despesa = entity('Despesa', 'none', ['despesaId', 'colaboradorId'], { idField: 'despesaId' });
  const payload = {
    grants: [{
      grantId: 'colaboradorProprias',
      actorRef: 'colaborador',
      title: 'Own expenses',
      description: 'Sees own expenses.',
      entityRefs: ['Despesa'],
      dataScope: { mode: 'custom', description: 'próprias despesas' },
      disclosure: { mode: 'fullRecord', description: 'Expense record.' },
    }],
  };
  const gate = gateOf(payload, {
    actors: [{ ...actor('colaborador'), personEntity: 'Colaborador' }],
    entities: [colaborador, despesa],
    relationships: [rel('despesaOfColaborador', 'Despesa', 'Colaborador')],
    journeys: [{ journeyId: 'lancarDespesa', business: { actorRef: 'colaborador' } }],
  });
  assert.equal(gate.ok, true, gate.issues.map(issue => `${issue.code}: ${issue.message}`).join('\n'));
  assert.ok(gate.issues.some(issue => issue.severity === 'warning'
    && issue.code === 'NS5_ACCESS_CUSTOM_HAS_ANCHOR' && /anchorEntity Colaborador/.test(issue.message)));
});

void test('l4_p4_424: custom of mine-or-unassigned passes without a warning; own on an unreachable anchor stays an error', () => {
  const cliente = entity('Cliente', 'person', [], { idField: 'id' });
  const tecnico = entity('Tecnico', 'person', [], { idField: 'id' });
  const orden = entity('Orden', 'none', ['id', 'clienteId', 'tecnicoId'], { idField: 'id' });
  const pieza = entity('Pieza', 'none', ['id', 'ordenId'], { idField: 'id' });
  const context = {
    actors: [{ ...actor('tecnico'), personEntity: 'Tecnico' }],
    entities: [cliente, tecnico, orden, pieza],
    relationships: [
      rel('cliente', 'Orden', 'Cliente'),
      { ...rel('tecnico', 'Orden', 'Tecnico'), required: false },
      rel('piezas', 'Pieza', 'Orden'),
    ],
    journeys: [{ journeyId: 'reparar', business: { actorRef: 'tecnico' } }],
  };
  const grant = {
    grantId: 'trabajoTecnico',
    actorRef: 'tecnico',
    title: 'Trabajo',
    description: 'El tecnico trabaja en sus ordenes o las disponibles.',
    entityRefs: ['Orden', 'Pieza'],
    disclosure: { mode: 'fullRecord', description: 'The record.' },
  };
  const custom = gateOf({
    grants: [{ ...grant, dataScope: { mode: 'custom', description: 'Del tecnico o sin tecnico.' } }],
  }, context);
  assert.equal(custom.ok, true, custom.issues.map(issue => `${issue.code}: ${issue.message}`).join('\n'));
  assert.equal(custom.issues.some(issue => issue.code === 'NS5_ACCESS_CUSTOM_HAS_ANCHOR'), false);
  const own = gateOf({
    grants: [{ ...grant, dataScope: { mode: 'own', anchorEntity: 'Tecnico', description: 'Del tecnico.' } }],
    // Without the link to the technician nothing reaches them (l4_p4_425: an empty-able link does).
  }, { ...context, relationships: [context.relationships[0], context.relationships[2]] });
  assert.equal(own.ok, false);
  assert.ok(own.issues.some(issue => issue.severity === 'error' && issue.code === 'NS5_ACCESS_ANCHOR_UNREACHABLE'));
});

void test('l4_p4_424: an external actor with a custom scope is still refused', () => {
  const cliente = entity('Cliente', 'person', [], { idField: 'id' });
  const orden = entity('Orden', 'none', ['id', 'clienteId'], { idField: 'id' });
  const gate = gateOf({
    grants: [{
      grantId: 'portalCliente',
      actorRef: 'cliente',
      title: 'Portal',
      description: 'El cliente ve sus ordenes.',
      entityRefs: ['Orden'],
      dataScope: { mode: 'custom', description: 'Sus ordenes.' },
      disclosure: { mode: 'fullRecord', description: 'The record.' },
    }],
  }, {
    actors: [{ ...actor('cliente'), kind: 'external', personEntity: 'Cliente' }],
    entities: [cliente, orden],
    relationships: [rel('cliente', 'Orden', 'Cliente')],
    journeys: [{ journeyId: 'consultar', business: { actorRef: 'cliente' } }],
  });
  assert.equal(gate.ok, false);
  assert.ok(gate.issues.some(issue => issue.severity === 'error' && issue.code === 'NS5_ACCESS_EXTERNAL_OWN'));
});

void test('l4_p4_336: custom that cites an actor with empty personEntity is not CUSTOM_HAS_ANCHOR', () => {
  const pessoa = entity('PessoaRegistro', 'person', [], { idField: 'pessoaId' });
  const item = entity('ItemSetor', 'none', ['itemId', 'pessoaId'], { idField: 'itemId' });
  const gate = gateOf({
    grants: [{
      grantId: 'setorItens',
      actorRef: 'setor',
      title: 'Setor',
      description: 'Setor sees the linked records.',
      entityRefs: ['ItemSetor'],
      dataScope: { mode: 'custom', description: 'records linked to setor' },
      disclosure: { mode: 'fullRecord', description: 'The record.' },
    }],
  }, {
    actors: [{ ...actor('setor'), personEntity: '' }],
    entities: [pessoa, item],
    relationships: [rel('itemOfPessoa', 'ItemSetor', 'PessoaRegistro')],
    journeys: [{ journeyId: 'verItens', business: { actorRef: 'setor' } }],
  });
  assert.equal(gate.issues.some(issue => issue.code === 'NS5_ACCESS_CUSTOM_HAS_ANCHOR'), false);
});

void test('l4_p4_336: custom that cites an actor without the personEntity key is not CUSTOM_HAS_ANCHOR', () => {
  const pessoa = entity('PessoaRegistro', 'person', [], { idField: 'pessoaId' });
  const item = entity('ItemSetor', 'none', ['itemId', 'pessoaId'], { idField: 'itemId' });
  const gate = gateOf({
    grants: [{
      grantId: 'setorItens',
      actorRef: 'setor',
      title: 'Setor',
      description: 'Setor sees the linked records.',
      entityRefs: ['ItemSetor'],
      dataScope: { mode: 'custom', description: 'records linked to setor' },
      disclosure: { mode: 'fullRecord', description: 'The record.' },
    }],
  }, {
    actors: [actor('setor')],
    entities: [pessoa, item],
    relationships: [rel('itemOfPessoa', 'ItemSetor', 'PessoaRegistro')],
    journeys: [{ journeyId: 'verItens', business: { actorRef: 'setor' } }],
  });
  assert.equal(gate.issues.some(issue => issue.code === 'NS5_ACCESS_CUSTOM_HAS_ANCHOR'), false);
});

void test('l4_p4_336: related without a person is OWN_WITHOUT_PERSON; with a person or without the key it is not', () => {
  const pessoa = entity('PessoaRegistro', 'person', [], { idField: 'pessoaId' });
  const item = entity('ItemSetor', 'none', ['itemId', 'pessoaId'], { idField: 'itemId' });
  const grant = {
    grantId: 'setorRelacionados',
    actorRef: 'setor',
    title: 'Linked',
    description: 'Records linked to the person.',
    entityRefs: ['ItemSetor'],
    dataScope: { mode: 'related', anchorEntity: 'PessoaRegistro', description: 'Level-1 link.' },
    disclosure: { mode: 'fullRecord', description: 'The record.' },
  };
  const base = {
    entities: [pessoa, item],
    relationships: [rel('itemOfPessoa', 'ItemSetor', 'PessoaRegistro')],
    journeys: [{ journeyId: 'verItens', business: { actorRef: 'setor' } }],
  };
  const empty = gateOf({ grants: [grant] }, {
    ...base,
    actors: [{ ...actor('setor'), personEntity: '' }],
  });
  assert.ok(empty.issues.some(issue => issue.code === 'NS5_ACCESS_OWN_WITHOUT_PERSON'));
  assert.match(
    empty.issues.find(issue => issue.code === 'NS5_ACCESS_OWN_WITHOUT_PERSON')?.message || '',
    /keeps personEntity "" and takes organization or custom/,
  );

  const withPerson = gateOf({ grants: [grant] }, {
    ...base,
    actors: [{ ...actor('setor'), personEntity: 'PessoaRegistro' }],
  });
  assert.equal(withPerson.issues.some(issue => issue.code === 'NS5_ACCESS_OWN_WITHOUT_PERSON'), false);

  const missingKey = gateOf({ grants: [grant] }, {
    ...base,
    actors: [actor('setor')],
  });
  assert.equal(missingKey.issues.some(issue => issue.code === 'NS5_ACCESS_OWN_WITHOUT_PERSON'), false);
});

void test('custom without any person is NS5_ACCESS_CUSTOM_WITHOUT_PERSON warning', () => {
  const payload = {
    grants: [{
      grantId: 'caixaClose',
      actorRef: 'caixa',
      title: 'Close',
      description: 'Close a tab.',
      entityRefs: ['Comanda'],
      dataScope: { mode: 'custom', description: 'Tabs of the shift.' },
      disclosure: { mode: 'fullRecord', description: 'Operational record.' },
    }],
  };
  const gate = gateOf(payload, {
    actors: actorsOf(['caixa']),
    entities: COMANDA_ENTITIES,
    relationships: COMANDA_RELATIONSHIPS,
    journeys: [{ journeyId: 'fecharComanda', business: { actorRef: 'caixa' } }],
  });
  assert.equal(gate.ok, true, gate.issues.map(issue => `${issue.code}: ${issue.message}`).join('\n'));
  assert.ok(gate.issues.some(issue => issue.code === 'NS5_ACCESS_CUSTOM_WITHOUT_PERSON' && issue.severity === 'warning'));
  assert.doesNotMatch(formatNs5AccessGate(gate.issues), /NS5_ACCESS_CUSTOM_WITHOUT_PERSON/);
});

void test('reembolso own and frota assigned and MemberOf related pass', () => {
  const colaborador = entity('Colaborador', 'person', [], { idField: 'colaboradorId' });
  const gestor = entity('Gestor', 'person', [], { idField: 'gestorId' });
  const despesa = entity('Despesa', 'none', ['despesaId', 'colaboradorId'], { idField: 'despesaId' });
  const motorista = entity('Motorista', 'person', [], { idField: 'motoristaId' });
  const veiculo = entity('Veiculo', 'none', ['veiculoId', 'motoristaId'], { idField: 'veiculoId' });
  const ownRelated = gateOf({
    grants: [
      {
        grantId: 'colaboradorOwn',
        actorRef: 'colaborador',
        title: 'Own',
        description: 'Own expenses.',
        entityRefs: ['Despesa'],
        dataScope: { mode: 'own', anchorEntity: 'Colaborador', description: 'Own expenses.' },
        disclosure: { mode: 'fullRecord', description: 'Expense record.' },
      },
      {
        grantId: 'gestorRelated',
        actorRef: 'gestor',
        title: 'Team',
        description: 'Team expenses.',
        entityRefs: ['Despesa'],
        dataScope: { mode: 'related', anchorEntity: 'Gestor', description: 'MemberOf team.' },
        disclosure: { mode: 'fullRecord', description: 'Expense record.' },
      },
    ],
  }, {
    actors: actorsOf(['colaborador', 'gestor']),
    entities: [colaborador, gestor, despesa],
    relationships: [
      rel('despesaOfColaborador', 'Despesa', 'Colaborador'),
      rel('colaboradorMemberOf', 'Colaborador', 'Gestor'),
    ],
    journeys: [
      { journeyId: 'lancarDespesa', business: { actorRef: 'colaborador' } },
      { journeyId: 'aprovarDespesa', business: { actorRef: 'gestor' } },
    ],
  });
  assert.equal(ownRelated.ok, true, ownRelated.issues.map(issue => `${issue.code}: ${issue.message}`).join('\n'));

  const assigned = gateOf({
    grants: [{
      grantId: 'motoristaAssigned',
      actorRef: 'motorista',
      title: 'Assigned',
      description: 'Vehicles assigned to the driver.',
      entityRefs: ['Veiculo'],
      dataScope: { mode: 'assigned', anchorEntity: 'Motorista', description: 'Direct FK motoristaId.' },
      disclosure: { mode: 'fullRecord', description: 'Vehicle record.' },
    }],
  }, {
    actors: actorsOf(['motorista']),
    entities: [motorista, veiculo],
    relationships: [rel('veiculoAssignedToMotorista', 'Veiculo', 'Motorista')],
    journeys: [{ journeyId: 'registrarUso', business: { actorRef: 'motorista' } }],
  });
  assert.equal(assigned.ok, true, assigned.issues.map(issue => `${issue.code}: ${issue.message}`).join('\n'));
});

void test('custom that does not cite the actor stays custom when a person is reachable', () => {
  const colaborador = entity('Colaborador', 'person', [], { idField: 'colaboradorId' });
  const despesa = entity('Despesa', 'none', ['despesaId', 'colaboradorId'], { idField: 'despesaId' });
  const gate = gateOf({
    grants: [{
      grantId: 'financeiroStatus',
      actorRef: 'financeiro',
      title: 'By status',
      description: 'Filter by approval status.',
      entityRefs: ['Despesa'],
      dataScope: { mode: 'custom', description: 'Approved expenses of the period.' },
      disclosure: { mode: 'fullRecord', description: 'Expense record.' },
    }],
  }, {
    actors: actorsOf(['financeiro']),
    entities: [colaborador, despesa],
    relationships: [rel('despesaOfColaborador', 'Despesa', 'Colaborador')],
    journeys: [{ journeyId: 'pagarDespesa', business: { actorRef: 'financeiro' } }],
  });
  assert.equal(gate.ok, true, gate.issues.map(issue => `${issue.code}: ${issue.message}`).join('\n'));
  assert.equal(gate.issues.some(issue => issue.code === 'NS5_ACCESS_CUSTOM_HAS_ANCHOR'), false);
});

const AGENDA_FIXTURE = path.join(HERE, 'fixtures/ns5_69-agendaClinica');

function readBench<T>(file: string): T {
  const json = extractNs4ClassicJsonObject(readFileSync(file, 'utf8'));
  if (!json) throw new Error(`no json in ${file}`);
  return JSON.parse(json) as T;
}

function frozenAgendaAccess(): Ns5AccessArtifact {
  return readBench<Ns5AccessArtifact>(path.join(HERE, 'fixtures/ns5_69-agendaClinica-access.defs.ts'));
}

function agendaBenchContext() {
  const index = readBench<Ns5OntologyAnyIndex>(path.join(AGENDA_FIXTURE, 'ontology/index.defs.ts'));
  const entityIds = ns5OntologyEntityIds(index);
  const entities = ns5OntologyEntityViews(entityIds.map(entityId => (
    readBench<Ns5OntologyAnyEntity>(path.join(AGENDA_FIXTURE, 'ontology', `${entityId}.defs.ts`))
  )));
  const journeyIndex = readBench<{ journeys: Array<{ journeyId: string }> }>(path.join(AGENDA_FIXTURE, 'journeys/index.defs.ts'));
  const journeys = journeyIndex.journeys.map(entry => (
    readBench<Ns5JourneyArtifact>(path.join(AGENDA_FIXTURE, 'journeys', `${entry.journeyId}.defs.ts`))
  ));
  return {
    entities: entities.map(entity => ({
      entityId: entity.entityId,
      party: entity.party,
      kind: entity.kind,
      fields: entity.fields.map(field => ({ fieldId: field.fieldId })),
      ...(entity.writer && entity.writer !== 'journey' ? { writer: entity.writer } : {}),
      storage: { idField: entity.idField },
      ...(entity.paths ? { paths: entity.paths } : {}),
    })),
    relationships: ns5OntologyEdges(index),
    journeys: journeys.map(journey => ({
      journeyId: journey.journeyId,
      business: {
        actorRef: journey.business.actorRef,
        steps: journey.business.steps,
      },
    })),
  };
}

void test('ns5_69: v3 without personEntity reads as empty string and an unknown actorRef is dropped', () => {
  const parsed = normalizeNs5AccessPayload({
    schemaVersion: '2026-09-12-ns5-access-v3',
    grants: [],
  });
  assert.deepEqual(parsed.actorPersons, []);
  const missing = mergeNs5AccessActors([actor('profissional')], parsed.actorPersons);
  assert.equal(missing.actors[0].personEntity, '');
  assert.equal(missing.normalizations[0]?.kind, 'personEntityMissing');

  const declared = normalizeNs5AccessPayload({
    actorPersons: [
      { actorRef: 'profissional', personEntity: 'Profissional' },
      { actorRef: 'ghost', personEntity: 'Paciente' },
      { actorRef: 'recepcionista' },
    ],
    grants: [],
  });
  assert.equal(declared.actorPersons.find(item => item.actorRef === 'recepcionista')?.personEntity, '');
  const merged = mergeNs5AccessActors(
    [actor('profissional'), actor('recepcionista')],
    declared.actorPersons,
  );
  assert.deepEqual(merged.actors.map(item => item.actorId), ['profissional', 'recepcionista']);
  assert.equal(merged.actors[0].personEntity, 'Profissional');
  assert.equal(merged.actors[1].personEntity, '');
  assert.equal(merged.normalizations.some(item => item.kind === 'personEntityMissing'), false);
});

void test('ns5_69: agendaClinica own anchors move to the actor person; related and organization stay', () => {
  const frozen = readFileSync(path.join(HERE, 'fixtures/ns5_69-agendaClinica-access.defs.ts'), 'utf8');
  assert.match(frozen, /profissionalAgendaDiaria[\s\S]*?"anchorEntity": "Paciente"/);
  assert.match(frozen, /profissionalPacientesDaAgenda[\s\S]*?"anchorEntity": "Paciente"/);
  const artifact = frozenAgendaAccess();
  const actors: Ns5AccessActor[] = [
    ...artifact.actors.map(item => ({
      ...item,
      personEntity: item.actorId === 'recepcionista' ? 'Recepcionista' : 'Profissional',
    })),
    {
      actorId: 'auditor',
      kind: 'internal',
      origin: 'named',
      title: 'Auditor',
      description: 'Reads the organization.',
      personEntity: '',
    },
  ];
  const related: Ns5AccessGrant = {
    grantId: 'profissionalPacientesRelacionados',
    actorRef: 'profissional',
    title: 'Related patients',
    description: 'Patients related to the professional, not the professional record.',
    entityRefs: ['Paciente'],
    dataScope: { mode: 'related', anchorEntity: 'Paciente', description: 'The other person.' },
    disclosure: { mode: 'fullRecord', description: 'Patient record.' },
  };
  const organization: Ns5AccessGrant = {
    grantId: 'auditorOrganizacao',
    actorRef: 'auditor',
    title: 'Organization',
    description: 'The whole clinic.',
    entityRefs: ['Consulta'],
    dataScope: { mode: 'organization', description: 'Every appointment.' },
    disclosure: { mode: 'fullRecord', description: 'Appointment record.' },
  };
  const { grants, normalizations } = applyNs5AccessFormNormalizations(
    [...artifact.grants, related, organization],
    [],
    actors,
  );
  const moved = normalizations.filter(item => item.kind === 'anchorFromActor');
  assert.deepEqual(moved.map(item => [item.grantId, item.from, item.to]), [
    ['profissionalAgendaDiaria', 'Paciente', 'Profissional'],
    ['profissionalPacientesDaAgenda', 'Paciente', 'Profissional'],
  ]);
  assert.equal(grants.find(item => item.grantId === 'profissionalAgendaDiaria')?.dataScope.anchorEntity, 'Profissional');
  assert.equal(grants.find(item => item.grantId === 'profissionalPacientesDaAgenda')?.dataScope.anchorEntity, 'Profissional');
  assert.equal(grants.find(item => item.grantId === 'profissionalProprioCadastro')?.dataScope.anchorEntity, 'Profissional');
  assert.equal(grants.find(item => item.grantId === 'recepcionistaProprioCadastro')?.dataScope.anchorEntity, 'Recepcionista');
  assert.deepEqual(grants.find(item => item.grantId === related.grantId), related);
  assert.deepEqual(grants.find(item => item.grantId === organization.grantId), organization);
  for (const grantId of ['recepcionistaCadastroPacientes', 'recepcionistaAgendaConsultas', 'recepcionistaLocalizarProfissionais']) {
    assert.deepEqual(
      grants.find(item => item.grantId === grantId),
      artifact.grants.find(item => item.grantId === grantId),
      grantId,
    );
  }
});

void test('ns5_69: NS5_ACCESS_PERSON_UNKNOWN', () => {
  const gate = gateOf({
    grants: [{
      grantId: 'tecnicoProprio',
      actorRef: 'tecnico',
      title: 'Own',
      description: 'Own work.',
      entityRefs: ['ServiceOrder'],
      dataScope: { mode: 'organization', description: 'The shop.' },
      disclosure: { mode: 'fullRecord', description: 'The order.' },
    }],
  }, {
    actors: [{ ...actor('tecnico'), personEntity: 'Ghost' }],
  });
  assert.equal(gate.ok, false);
  assert.ok(gate.issues.some(issue => issue.code === 'NS5_ACCESS_PERSON_UNKNOWN'));
});

void test('ns5_69: NS5_ACCESS_PERSON_NOT_PERSON', () => {
  const gate = gateOf({
    grants: [{
      grantId: 'tecnicoProprio',
      actorRef: 'tecnico',
      title: 'Own',
      description: 'Own work.',
      entityRefs: ['ServiceOrder'],
      dataScope: { mode: 'organization', description: 'The shop.' },
      disclosure: { mode: 'fullRecord', description: 'The order.' },
    }],
  }, {
    actors: [{ ...actor('tecnico'), personEntity: 'ServiceOrder' }],
  });
  assert.equal(gate.ok, false);
  assert.ok(gate.issues.some(issue => issue.code === 'NS5_ACCESS_PERSON_NOT_PERSON'));
});

void test('ns5_69: NS5_ACCESS_EXTERNAL_PERSON_REQUIRED', () => {
  const without = gateOf({
    grants: [{
      grantId: 'clienteOwn',
      actorRef: 'cliente',
      title: 'Own',
      description: 'Own orders.',
      entityRefs: ['ServiceOrder'],
      dataScope: { mode: 'own', anchorEntity: 'Customer', description: 'Own orders.' },
      disclosure: { mode: 'fullRecord', description: 'The order.' },
    }],
  }, {
    actors: [{ ...actor('cliente', 'external'), personEntity: '' }],
    journeys: [{ journeyId: 'consultar', business: { actorRef: 'cliente' } }],
  });
  assert.equal(without.ok, false);
  assert.ok(without.issues.some(issue => issue.code === 'NS5_ACCESS_EXTERNAL_PERSON_REQUIRED'));

  const withPerson = gateOf({
    grants: [{
      grantId: 'clienteOwn',
      actorRef: 'cliente',
      title: 'Own',
      description: 'Own orders.',
      entityRefs: ['ServiceOrder'],
      dataScope: { mode: 'own', anchorEntity: 'Customer', description: 'Own orders.' },
      disclosure: { mode: 'fullRecord', description: 'The order.' },
    }],
  }, {
    actors: [{ ...actor('cliente', 'external'), personEntity: 'Customer' }],
    journeys: [{ journeyId: 'consultar', business: { actorRef: 'cliente' } }],
  });
  assert.equal(withPerson.ok, true, withPerson.issues.map(issue => `${issue.code}: ${issue.message}`).join('\n'));
});

void test('ns5_69: NS5_ACCESS_OWN_WITHOUT_PERSON', () => {
  const gate = gateOf({
    grants: [{
      grantId: 'tecnicoOwn',
      actorRef: 'tecnico',
      title: 'Own',
      description: 'Own work.',
      entityRefs: ['ServiceOrder'],
      dataScope: { mode: 'own', anchorEntity: 'Customer', description: 'Own orders.' },
      disclosure: { mode: 'fullRecord', description: 'The order.' },
    }],
  }, {
    actors: [{ ...actor('tecnico'), personEntity: '' }],
    journeys: [{ journeyId: 'reparar', business: { actorRef: 'tecnico' } }],
  });
  assert.equal(gate.ok, false);
  assert.ok(gate.issues.some(issue => issue.code === 'NS5_ACCESS_OWN_WITHOUT_PERSON'));
});

void test('ns5_69: Paciente reaches Profissional through Consulta on the real agenda fixture', () => {
  const artifact = frozenAgendaAccess();
  const actors: Ns5AccessActor[] = artifact.actors.map(item => ({
    ...item,
    personEntity: item.actorId === 'recepcionista' ? 'Recepcionista' : 'Profissional',
  }));
  const ctx = agendaBenchContext();
  const { grants } = applyNs5AccessFormNormalizations(artifact.grants, ctx.entities, actors);
  assert.equal(grants.find(item => item.grantId === 'profissionalPacientesDaAgenda')?.dataScope.anchorEntity, 'Profissional');
  const walked = anchorPath('Paciente', 'Profissional', ctx.relationships);
  assert.deepEqual(walked?.map(hop => hop.toEntity), ['Consulta', 'Profissional']);
  const gate = validateNs5Access(grants, {
    moduleName: 'agendaClinica',
    actors,
    entities: ctx.entities,
    relationships: ctx.relationships,
    journeys: ctx.journeys,
  });
  const unreachable = gate.issues.filter(issue => issue.code === 'NS5_ACCESS_ANCHOR_UNREACHABLE');
  assert.deepEqual(unreachable, [], gate.issues.map(issue => `${issue.code} ${issue.path}: ${issue.message}`).join('\n'));
  assert.equal(gate.ok, true, gate.issues.map(issue => `${issue.code} ${issue.path}: ${issue.message}`).join('\n'));
});

// l4_p4_265 s1: the I3 (ENTITY_WITHOUT_GRANT) runs where the repair is. The files below are the inscricaoEvento
// of the rebuildAll batch (mls-102047@3cbdfb78): its access draft gave `publico` no grant over Evento, finalize80
// stopped on I3, and nothing could repair it there. `pipeline.json` is that file cut to what access60 reads.
const INSCRICAO_FIXTURE = path.join(HERE, 'fixtures/inscricaoEvento');

function readInscricao(file: string): string {
  return readFileSync(path.join(INSCRICAO_FIXTURE, file), 'utf8');
}

function installInscricaoStor(moduleName: string): void {
  type Stored = { content: string; status: string; getValueInfo: () => Promise<{ content: string }>; getContent: () => Promise<string> };
  const files: Record<string, Stored> = {};
  const keyOf = (info: { project?: number; level?: number; folder?: string; shortName?: string; extension?: string }) =>
    [info.project, info.level, info.folder, info.shortName, info.extension].join('|');
  mls.stor.getKeyToFile = keyOf as typeof mls.stor.getKeyToFile;
  mls.stor.files = files as unknown as typeof mls.stor.files;
  // l4_p4_463: the step writes log.json, a file that is not there before the run.
  mls.stor.addOrUpdateFile = (async (info: Parameters<typeof keyOf>[0]) => {
    const file = { ...info, content: '' as unknown, status: 'new', getValueInfo: async () => ({ content: file.content }), getContent: async () => file.content };
    (files as Record<string, unknown>)[keyOf(info)] = file;
    return file;
  }) as unknown as typeof mls.stor.addOrUpdateFile;
  mls.stor.localStor = {
    async setContent(file, payload) { (file as unknown as Stored).content = String(payload?.content ?? ''); },
  } as typeof mls.stor.localStor;
  const put = (info: Parameters<typeof keyOf>[0], content: string) => {
    const file: Stored = { content, status: 'changed', getValueInfo: async () => ({ content: file.content }), getContent: async () => file.content };
    files[keyOf(info)] = file;
  };
  put(moduleFile(moduleName), readInscricao('module.defs.ts'));
  put(pipelineFile(moduleName), readInscricao('pipeline.json'));
  put(draftFile(moduleName, 'access60'), '');
  put(accessFile(moduleName), '');
  put(journeyIndexFile(moduleName), readInscricao('journeys/index.defs.ts'));
  put(ontologyIndexFile(moduleName), readInscricao('ontology/index.defs.ts'));
  for (const name of readdirSync(path.join(INSCRICAO_FIXTURE, 'journeys'))) {
    if (name !== 'index.defs.ts') put(journeyFile(moduleName, name.replace('.defs.ts', '')), readInscricao(`journeys/${name}`));
  }
  for (const name of readdirSync(path.join(INSCRICAO_FIXTURE, 'ontology'))) {
    if (name !== 'index.defs.ts') put(ontologyEntityFile(moduleName, name.replace('.defs.ts', '')), readInscricao(`ontology/${name}`));
  }
}

async function runInscricaoAccess(grants: unknown, repairAttempt = 0, payload?: unknown): Promise<{ intents: mls.msg.AgentIntent[]; retry: { prompt?: string } | undefined }> {
  const moduleName = 'inscricaoEvento';
  installInscricaoStor(moduleName);
  const draft = JSON.parse(readInscricao('access60-draft.json')) as { actors: Array<{ actorId: string; personEntity: string }> };
  const parent = { type: 'agent', stepId: 1, status: 'running', nextSteps: [] } as mls.msg.AIAgentStep;
  const context = {
    message: { orderAt: '1', threadId: 'inscricao-i3' },
    task: { PK: 'inscricao-i3', iaCompressed: { longMemory: { moduleName }, nextSteps: [parent] } },
  } as mls.msg.ExecutionContext;
  const step = {
    type: 'agent',
    stepId: 2,
    status: 'running',
    prompt: JSON.stringify({ planId: 'access60', moduleName, repairAttempt, transportAttempt: 1 }),
    interaction: {
      payload: [payload ?? { grants, actorPersons: draft.actors.map(item => ({ actorRef: item.actorId, personEntity: item.personEntity })) }],
    },
  } as unknown as mls.msg.AIAgentStep;
  const intents = await afterNs5AccessPromptStep({} as never, context, parent, step, 1);
  const added = intents.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.type === 'agent');
  return { intents, retry: added?.step as { prompt?: string } | undefined };
}

void test('l4_p4_265 s1: the inscricaoEvento access draft of the batch schedules a repair carrying ENTITY_WITHOUT_GRANT', async () => {
  const draft = JSON.parse(readInscricao('access60-draft.json')) as { grants: unknown };
  const report = JSON.parse(readInscricao('finalize-report.json')) as { errors: Array<{ code: string }> };
  assert.deepEqual(report.errors.map(item => item.code), ['ENTITY_WITHOUT_GRANT']);
  const { intents, retry } = await runInscricaoAccess(draft.grants);
  assert.ok(retry, 'a repair step is scheduled');
  const args = JSON.parse(retry.prompt || '{}') as { repairAttempt: number; gateFeedback: string };
  assert.equal(args.repairAttempt, 1);
  assert.match(args.gateFeedback, /^ENTITY_WITHOUT_GRANT access\.grants: Actor publico works on Evento in inscreverSeEmEvento\.acessarEvento/);
  // l4_p4_337: the Inscricao the public creates requires a RegistrationEmail that is not its person (Participant): a second line.
  const feedbackLines = args.gateFeedback.split('\n');
  assert.equal(feedbackLines.length, 2, 'the access gate itself has nothing to say on this draft');
  assert.match(feedbackLines[1], /^ENTITY_WITHOUT_GRANT access\.grants: Actor publico creates Inscricao in .*Inscricao requires RegistrationEmail, but no grant of publico reads RegistrationEmail row by row/);
  const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.status, 'completed');
  assert.match(String(status?.traceMsg), /scheduled repair 1/);
});

void test('l4_p4_265 s1: with the missing grant added the same draft is approved, no repair', async () => {
  const draft = JSON.parse(readInscricao('access60-draft.json')) as { grants: Array<{ actorRef: string; entityRefs: string[] }> };
  // l4_p4_337: RegistrationEmail is added too (the Inscricao the public creates requires it), in memory only.
  const fixed = draft.grants.map(grant => grant.actorRef === 'publico' ? { ...grant, entityRefs: [...grant.entityRefs, 'Evento', 'RegistrationEmail'] } : grant);
  const { intents, retry } = await runInscricaoAccess(fixed);
  // l4_p4_271 s2b: a green gate schedules the statistics judge before approval.
  const prompt = JSON.parse(retry?.prompt || '{}') as { statAttempt?: number };
  assert.equal(prompt.statAttempt, 1);
  const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.match(String(status?.traceMsg), /scheduled the statistics judge/);
  assert.equal((await readPipeline('inscricaoEvento'))?.steps.access60?.status, 'running');
});

// l4_p4_265 s3: a failed step records the codes of the check that failed, next to the message.
void test('l4_p4_463: access60 exhausted on the I3 writes the grants, is approved and says it in the log', async () => {
  const draft = JSON.parse(readInscricao('access60-draft.json')) as { grants: unknown };
  const { intents, retry } = await runInscricaoAccess(draft.grants, 2);
  assert.equal(retry, undefined, 'no repair is left');
  const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.status, 'completed', status?.traceMsg);
  assert.equal((await readPipeline('inscricaoEvento'))?.steps.access60?.status, 'approved');
  const log = await readLog(mls.actualProject || 0, 'inscricaoEvento', 'l4');
  assert.ok(log?.lines.some(line => line.type === 'error' && line.item.startsWith('access') && line.why.includes('ENTITY_WITHOUT_GRANT')), JSON.stringify(log?.lines));
});

void test('l4_p4_265 s3: a failure with no check behind it (no access draft from the model) records no codes', async () => {
  const { intents } = await runInscricaoAccess(undefined, 2, 'no artifact');
  const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status' && intent.status === 'failed');
  assert.ok(status, 'the step fails');
  const state = (await readPipeline('inscricaoEvento'))?.steps.access60;
  assert.equal(state?.status, 'failed');
  assert.equal('codes' in (state || {}), false, 'no codes field, not even an empty one');
});

void test('access human prompt appends part 1 after the request and stays byte-identical without it', () => {
  const sourcePrompt = 'The clerk records the payment when the customer asks.';
  const part1 = 'The clerk closes the record when the customer pays.';
  const part2 = 'A loyalty balance the market would add.';
  const base = {
    sourcePrompt,
    userLanguage: 'en',
    actors: [],
    journeys: [],
    entities: [],
    relationships: [],
  };
  const today = buildNs5AccessHumanPrompt(base);
  assert.equal(buildNs5AccessHumanPrompt({ ...base, operationBlock: '' }), today);
  const block = ['## Client request, described further', '', part1].join('\n');
  const human = buildNs5AccessHumanPrompt({ ...base, operationBlock: block });
  assert.ok(human.indexOf(part1) > human.indexOf(sourcePrompt));
  assert.equal(human.includes(part2), false);
});
