/// <mls fileReference="_102035_/l2/solution/gates/accessStat/run.test.ts" enhancement="_blank"/>
import assert from 'node:assert/strict';
import test from 'node:test';
import { runNs5AccessStat } from '/_102035_/l2/solution/gates/accessStat/run.js';
import { mensalidadesAcademiaAccess } from '/_102035_/l2/solution/fixtures/finalize80/mensalidadesAcademia-access.defs.js';
import type { Ns5AccessActor, Ns5AccessGrant, Ns5JourneyArtifact } from '/_102035_/l2/solution/types.js';
import type { Ns5OntologyEdgeView, Ns5OntologyEntityViewItem } from '/_102035_/l2/solution/ontologyView.js';

function entity(entityId: string, party = 'none'): Ns5OntologyEntityViewItem {
  return {
    entityId,
    party,
    kind: 'entity',
    writer: 'journey',
    fields: [],
  } as Ns5OntologyEntityViewItem;
}

function edge(fromEntity: string, toEntity: string, required: boolean): Ns5OntologyEdgeView {
  return { relationshipId: `${fromEntity}${toEntity}`, fromEntity, toEntity, required, type: 'manyToOne' };
}

function journey(actorRef: string, entity: string): Ns5JourneyArtifact {
  return {
    schemaVersion: '2026-09-10-ns5-journey-v1',
    journeyId: 'review',
    business: {
      actorRef,
      title: 'Review',
      goal: 'See a total.',
      entry: { mode: 'coldStart' },
      steps: [{
        stepId: 'seePanel',
        kind: 'inspect',
        entity,
        title: 'See',
        description: 'Shows the panel.',
      }],
      outcome: { statement: 'Seen.', evidence: [] },
    },
  };
}

function actor(actorId: string, personEntity?: string): Ns5AccessActor {
  return {
    actorId,
    kind: 'internal',
    origin: 'named',
    title: actorId,
    description: 'An actor.',
    ...(personEntity === undefined ? {} : { personEntity }),
  };
}

function grant(over: Partial<Ns5AccessGrant> & Pick<Ns5AccessGrant, 'grantId' | 'entityRefs' | 'dataScope'>): Ns5AccessGrant {
  return {
    actorRef: 'manager',
    title: 'See the panel',
    description: 'Sees the panel.',
    disclosure: { mode: 'fullRecord', description: 'The full record.' },
    ...over,
  };
}

test('a valid fixture item passes the real gate and is added', () => {
  const access = mensalidadesAcademiaAccess;
  const entityIds = [...new Set(access.grants.flatMap(row => row.entityRefs)), 'Payment'];
  const grants = access.grants.map(row => ({ ...row, entityRefs: [...row.entityRefs] }));
  const result = runNs5AccessStat({
    moduleName: access.moduleName,
    actors: access.actors.map(row => ({ ...row })),
    entities: entityIds.map(id => entity(id, id === 'Aluno' ? 'person' : 'none')),
    relationships: [edge('Matricula', 'Aluno', true)],
    journeys: [journey('gerencia', 'Mensalidade')],
    grants,
    items: [{
      actorRef: 'gerencia',
      entityRef: 'Payment',
      stepRef: 'review.seePanel',
      title: 'Payment total',
      description: 'The actor sees the payment total.',
    }],
  });
  assert.equal(result.discarded.length, 0);
  assert.equal(result.added.length, 1);
  assert.equal(result.added[0].grantId, 'gerenciaEstatisticaPayment');
  assert.equal(result.added[0].disclosure.mode, 'aggregateOnly');
  assert.equal(result.grants[0], grants[0]);
  assert.equal(result.grants.at(-1), result.added[0]);
});

test('an own scope that cannot reach the statistic entity is refused', () => {
  const grants = [grant({
    grantId: 'managerPanel',
    entityRefs: ['Panel'],
    dataScope: { mode: 'own', description: 'Own rows.', anchorEntity: 'Student' },
  })];
  const input = {
    moduleName: 'sample',
    actors: [actor('manager', 'Student')],
    entities: [entity('Student', 'person'), entity('Panel'), entity('Stat')],
    relationships: [edge('Panel', 'Student', true)],
    journeys: [journey('manager', 'Panel')],
    grants,
    items: [{
      actorRef: 'manager',
      entityRef: 'Stat',
      stepRef: 'review.seePanel',
      title: 'Stat total',
      description: 'The actor sees the total.',
    }],
  };
  const result = runNs5AccessStat(input);
  assert.equal(result.discarded[0].code, 'NS5_ACCESS_STAT_GATE_REFUSED');
  assert.match(result.discarded[0].reason, /NS5_ACCESS_ANCHOR_UNREACHABLE/);
  assert.equal(result.grants, grants);
  assert.deepEqual(result.added, []);
});

test('an old gate problem does not refuse a good grant', () => {
  const grants = [grant({
    grantId: 'managerPanel',
    entityRefs: ['Panel', 'Ghost'],
    dataScope: { mode: 'organization', description: 'The whole organization.' },
  })];
  const result = runNs5AccessStat({
    moduleName: 'sample',
    actors: [actor('manager')],
    entities: [entity('Panel'), entity('Stat')],
    relationships: [],
    journeys: [journey('manager', 'Panel')],
    grants,
    items: [{
      actorRef: 'manager',
      entityRef: 'Stat',
      stepRef: 'review.seePanel',
      title: 'Stat total',
      description: 'The actor sees the total.',
    }],
  });
  assert.equal(result.discarded.length, 0);
  assert.equal(result.added.length, 1);
  assert.equal(result.added[0].grantId, 'managerEstatisticaStat');
  assert.equal(result.added[0].dataScope.mode, 'organization');
});
