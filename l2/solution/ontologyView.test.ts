/// <mls fileReference="_102035_/l2/solution/ontologyView.test.ts" enhancement="_blank"/>

/**
 * ns5_43 T1–T5. The steps after `ontology30` read the module ontology through `ontologyView.ts`; this is
 * the proof that the reading is the same on both forms and that nothing about the eleven v2 modules moved.
 *
 * The v3 side uses the hand-written `agendaClinica` of ns5_42 (`fixtures/ontology30/agendaClinica-v3`),
 * the v2 side `comandaRestaurante5` — the same files the replay uses, so a fixture that drifts is red here.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import agendaClinicaIndexV3 from '/_102035_/l2/solution/fixtures/ontology30/agendaClinica-v3/index.defs.js';
import agendaClinicaPaciente from '/_102035_/l2/solution/fixtures/ontology30/agendaClinica-v3/Paciente.defs.js';
import agendaClinicaConsulta from '/_102035_/l2/solution/fixtures/ontology30/agendaClinica-v3/Consulta.defs.js';
import { loadNs5Entities, loadNs5OntologyIndex } from '/_102035_/l2/solution/testing/ns5RealFixtures.test.js';
import { resolvableFieldPaths } from '/_102035_/l2/solution/ontologyPaths.js';
import {
  isNs5OntologyV3Entity,
  isNs5OntologyV3Index,
  ns5OntologyEdges,
  ns5OntologyEntityIds,
  ns5OntologyEntityView,
  ns5OntologyEntityViews,
  ns5OntologyV3FieldLines,
  splitNs5EntityRef,
  type Ns5OntologyAnyIndex,
} from '/_102035_/l2/solution/ontologyView.js';
import type { Ns5OntologyEntityV3, Ns5OntologyFieldV3, Ns5OntologyFieldsV3 } from '/_102035_/l2/solution/types.js';

const V3_INDEX = agendaClinicaIndexV3 as unknown as Ns5OntologyAnyIndex;
const PACIENTE = agendaClinicaPaciente as unknown as Ns5OntologyEntityV3;
const CONSULTA = agendaClinicaConsulta as unknown as Ns5OntologyEntityV3;

/** A writable copy of a fixture: a test that adds a field must not change what the next test reads. */
function clone(entity: Ns5OntologyEntityV3): Ns5OntologyEntityV3 {
  return structuredClone(entity);
}

/** The field map of a cloned node, as something a test may write on. The fixture itself is never touched. */
function writable(node: { fields?: Ns5OntologyFieldsV3 }): { fields: Record<string, Ns5OntologyFieldV3> } {
  return node as { fields: Record<string, Ns5OntologyFieldV3> };
}

/** `ontology30 contractsV3 markDerived`, said again here: on a `ddm` every node of the record is derived. */
function markDerivedDeep(fields: Record<string, Ns5OntologyFieldV3>): void {
  for (const field of Object.values(fields)) {
    field.derived = true;
    if (field.fields) markDerivedDeep(writable(field).fields);
  }
}

void test('the index answers with entity ids and edges in both forms', () => {
  assert.equal(isNs5OntologyV3Index(V3_INDEX), true);
  assert.deepEqual(ns5OntologyEntityIds(V3_INDEX), ['Paciente', 'Profissional', 'Consulta']);
  const edges = ns5OntologyEdges(V3_INDEX);
  const consultaPaciente = edges.find(edge => edge.relationshipId === 'consultaPaciente');
  assert.deepEqual(
    { from: consultaPaciente?.fromEntity, to: consultaPaciente?.toEntity, required: consultaPaciente?.required },
    { from: 'Consulta', to: 'Paciente', required: true },
  );

  const v2Index = loadNs5OntologyIndex('comandaRestaurante5');
  assert.equal(isNs5OntologyV3Index(v2Index), false);
  assert.ok(ns5OntologyEntityIds(v2Index).includes('Comanda'));
  for (const edge of ns5OntologyEdges(v2Index)) {
    assert.ok(edge.fromEntity && edge.toEntity, edge.relationshipId);
  }
});

void test('a v3 role is read as the papel over an MDM record that v2 called kind mdm', () => {
  const view = ns5OntologyEntityView(PACIENTE);
  assert.equal(view.kind, 'role');
  assert.equal(view.writerKind, 'mdm');
  assert.equal(view.party, 'person');
  assert.equal(view.mdmSubtype, 'Person');
  assert.equal(view.idField, 'id');
  assert.deepEqual([...view.columnIds], ['id', 'version']);
  // The module namespace of `agendaClinica` on Paciente is declared and empty: the papel stores nothing.
  assert.deepEqual([...view.writtenFieldIds], []);

  // ns5_54 T2(c): a derived leaf of the namespace is written by the engine, so it is not a written field.
  const withDerived = clone(PACIENTE);
  writable(withDerived.record.fields.details!.fields!.agendaClinica!).fields = {
    lastVisitAt: { type: 'timestamp', derived: true, title: 'Última visita' },
    preferredContact: { type: 'string', title: 'Contato preferido' },
  };
  assert.deepEqual([...ns5OntologyEntityView(withDerived).writtenFieldIds], ['preferredContact']);
  assert.deepEqual([...(view.paths ?? [])], resolvableFieldPaths(PACIENTE));
  assert.ok(view.paths!.includes('Paciente.details.identification.name'));
  assert.deepEqual([...view.fields], []);
});

void test('a v3 table keeps its columns, its class and what the module writes', () => {
  const view = ns5OntologyEntityView(CONSULTA);
  assert.equal(view.kind, 'entity');
  assert.equal(view.writerKind, 'core');
  assert.equal(view.party, 'none');
  assert.equal(view.mdmSubtype, undefined);
  assert.deepEqual([...view.columnIds], ['id', 'version', 'pacienteId', 'profissionalId', 'scheduledAt', 'status']);
  assert.ok(view.writtenFieldIds.includes('pacienteId'));
  assert.ok(!view.writtenFieldIds.includes('version'));
  assert.ok(view.writtenFieldIds.includes('details.attendanceNote'));
  assert.ok(view.transitions.length > 0);

  // ns5_54 T2(a): `id` is derived by the platform, and a derived column or `details` branch is written by
  // the engine — none of the three is a field this module writes; what somebody types still is.
  assert.ok(!view.writtenFieldIds.includes('id'));
  const withDerived = clone(CONSULTA);
  writable(withDerived.record).fields.occupancyRate = { type: 'number', derived: true, title: 'Ocupação' };
  writable(withDerived.record.fields.details!).fields.averageDelay = { type: 'integer', derived: true, title: 'Atraso médio' };
  const derivedView = ns5OntologyEntityView(withDerived);
  assert.ok(!derivedView.writtenFieldIds.includes('occupancyRate'));
  assert.ok(!derivedView.writtenFieldIds.includes('details.averageDelay'));
  assert.ok(derivedView.writtenFieldIds.includes('details.attendanceNote'));
});

void test('a v3 view preserves transition payload without adding it to legacy transitions', () => {
  const consulta = clone(CONSULTA);
  consulta.transitions = consulta.transitions!.map((transition, index) => index === 0
    ? { ...transition, payload: [] }
    : index === 1 ? { ...transition, payload: ['details.attendanceNote'] } : transition);
  const transitions = ns5OntologyEntityView(consulta).transitions;
  assert.deepEqual(transitions.map(item => item.payload), [[], ['details.attendanceNote'], undefined]);
});

/**
 * ns5_54 T2(b). A `ddm` is derived whole — `ontology30 contractsV3 markDerived` flags every field of the
 * record and every field inside its document — so it writes nothing, and finalize80 I10 has no writer to
 * ask for. `markDerivedDeep` here is that same rule, applied to a real table.
 */
void test('a v3 table whose record is derived whole (ddm) writes nothing', () => {
  const painel = clone(CONSULTA);
  markDerivedDeep(writable(painel.record).fields);
  const view = ns5OntologyEntityView(painel);
  assert.deepEqual([...view.writtenFieldIds], []);
  // Nothing else about the entity moved: the columns are still the columns.
  assert.deepEqual([...view.columnIds], [...ns5OntologyEntityView(CONSULTA).columnIds]);
});

void test('a v2 entity is read exactly as it is written, with no v3 marks', () => {
  const comanda = loadNs5Entities('comandaRestaurante5').find(entity => entity.entityId === 'Comanda')!;
  assert.equal(isNs5OntologyV3Entity(comanda), false);
  const view = ns5OntologyEntityView(comanda);
  assert.equal(view.paths, undefined);
  assert.equal(view.writerKind, view.kind);
  assert.deepEqual(view.fields, (comanda as { fields: unknown }).fields);
  assert.deepEqual([...view.fieldRefs], resolvableFieldPaths(comanda));
  assert.deepEqual(
    [...view.writtenFieldIds],
    (comanda as { fields: Array<{ fieldId: string }> }).fields.map(field => field.fieldId),
  );
});

void test('the v3 prompt lines name every node of the record, branches included', () => {
  const lines = ns5OntologyV3FieldLines(PACIENTE);
  assert.ok(lines.some(line => line.startsWith('- id (uuid')));
  assert.ok(lines.some(line => line.startsWith('- details (object')));
  assert.ok(lines.some(line => line.startsWith('- details.identification.name (string, required)')));
  assert.ok(lines.some(line => line.startsWith('- details.base.contacts (object[]')));
  // One line per resolvable path, minus the entity root that `resolvableFieldPaths` prepends.
  assert.equal(lines.length, resolvableFieldPaths(PACIENTE).length - 1);
});

void test('a reference splits into the entity that owns it and the path inside it', () => {
  assert.deepEqual(splitNs5EntityRef('PedidoCompra'), { root: 'PedidoCompra', path: '' });
  assert.deepEqual(splitNs5EntityRef('PedidoCompra.details.itens'), { root: 'PedidoCompra', path: 'details.itens' });
  assert.deepEqual(splitNs5EntityRef('  Consulta.status '), { root: 'Consulta', path: 'status' });
  assert.deepEqual(splitNs5EntityRef(''), { root: '', path: '' });
});

void test('the eleven recorded modules are all still v2 (ns5_43 T7 keeps them there)', () => {
  const views = ns5OntologyEntityViews(loadNs5Entities('ordenServicio5'));
  assert.ok(views.length > 0);
  assert.ok(views.every(view => view.paths === undefined));
});

void test('aggregate is true only when a v3 entity declares an aggregate.* capability', () => {
  assert.equal(ns5OntologyEntityView(CONSULTA).aggregate, false);

  const panel = clone(CONSULTA);
  (panel as { capabilities: Record<string, string> }).capabilities = {
    ...panel.capabilities,
    'aggregate.byWindow': 'totals over a window',
  };
  assert.equal(ns5OntologyEntityView(panel).aggregate, true);

  const v2 = ns5OntologyEntityViews(loadNs5Entities('ordenServicio5'));
  assert.ok(v2.length > 0);
  assert.ok(v2.every(view => view.aggregate === false));
});

void test('l4_p4_370: a module field counts as written by the module; platform and system do not', () => {
  const table = clone(CONSULTA);
  writable(table.record).fields.numero = { type: 'string', required: true, title: 'Número', filledBy: 'module' };
  writable(table.record).fields.statusPlataforma = { type: 'string', title: 'Status', filledBy: 'platform' };
  writable(table.record).fields.carimbo = { type: 'string', title: 'Carimbo', filledBy: 'system' };
  writable(table.record.fields.details!).fields.situacao = { type: 'string', title: 'Situação', filledBy: 'module' };
  const ids = ns5OntologyEntityView(table).writtenFieldIds;
  assert.ok(ids.includes('numero'));
  assert.ok(ids.includes('details.situacao'));
  assert.ok(!ids.includes('statusPlataforma'));
  assert.ok(!ids.includes('carimbo'));
  assert.ok(ids.includes('pacienteId'));
});

test('an external entity has no written fields: this module does not write the row (l4_p4_107 p2f)', () => {
  const external = {
    schemaVersion: '2026-09-15-ns5-ontology-v3', moduleName: 'agents',
    entityId: 'Agente', kind: 'external', title: 'Agente', description: 'Agente do cm', displayField: 'name',
    connectionId: 'cm',
    record: { fields: { name: { type: 'string', required: true } } },
    relationships: [], capabilities: {}, rules: [],
  } as unknown as Ns5OntologyEntityV3;
  const view = ns5OntologyEntityView(external);
  assert.equal(view.writerKind, 'external');
  assert.deepEqual([...view.writtenFieldIds], []);
});
