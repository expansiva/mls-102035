/// <mls fileReference="_102035_/l2/solution/gates/accessStat/contracts.test.ts" enhancement="_blank"/>
import assert from 'node:assert/strict';
import test from 'node:test';
import { applyNs5AccessStat, type Ns5AccessStatItem } from '/_102035_/l2/solution/gates/accessStat/contracts.js';
import { mensalidadesAcademiaAccess } from '/_102035_/l2/solution/fixtures/finalize80/mensalidadesAcademia-access.defs.js';
import type { Ns5AccessGrant, Ns5JourneyArtifact } from '/_102035_/l2/solution/types.js';

const ACTOR = 'manager';
const PANEL = 'Panel';
const STAT = 'Stat';

function grant(over: Partial<Ns5AccessGrant> & Pick<Ns5AccessGrant, 'grantId' | 'entityRefs'>): Ns5AccessGrant {
  return {
    actorRef: ACTOR,
    title: 'See the panel',
    description: 'Sees the panel.',
    dataScope: { mode: 'organization', description: 'The whole organization.' },
    disclosure: { mode: 'fullRecord', description: 'The full record.' },
    ...over,
  };
}

function journey(actorRef: string, steps: { stepId: string; entity: string }[]): Ns5JourneyArtifact {
  return {
    schemaVersion: '2026-09-10-ns5-journey-v1',
    journeyId: 'review',
    business: {
      actorRef,
      title: 'Review',
      goal: 'See a total.',
      entry: { mode: 'coldStart' },
      steps: steps.map(step => ({
        stepId: step.stepId,
        kind: 'inspect' as const,
        entity: step.entity,
        title: step.stepId,
        description: `Shows ${step.entity}.`,
      })),
      outcome: { statement: 'Seen.', evidence: [] },
    },
  };
}

function item(over: Partial<Ns5AccessStatItem> = {}): Ns5AccessStatItem {
  return {
    actorRef: ACTOR,
    entityRef: STAT,
    stepRef: 'review.seePanel',
    title: 'Panel total',
    description: 'The actor sees the total of the panel.',
    ...over,
  };
}

function base() {
  const grants = [grant({ grantId: 'managerPanel', entityRefs: [PANEL] })];
  return {
    actorIds: [ACTOR],
    entityIds: [PANEL, STAT],
    journeys: [journey(ACTOR, [{ stepId: 'seePanel', entity: PANEL }])],
    grants,
  };
}

test('no items returns the same grant list', () => {
  const input = base();
  const result = applyNs5AccessStat({ ...input, items: [] });
  assert.equal(result.grants, input.grants);
  assert.deepEqual(result.added, []);
  assert.deepEqual(result.discarded, []);
});

test('a valid item adds one aggregate grant and copies the output scope', () => {
  const input = base();
  const result = applyNs5AccessStat({ ...input, items: [item()] });
  assert.equal(result.added.length, 1);
  assert.equal(result.grants.length, 2);
  assert.equal(result.grants[0], input.grants[0]);
  const added = result.added[0];
  assert.equal(added.grantId, 'managerEstatisticaStat');
  assert.equal(added.disclosure.mode, 'aggregateOnly');
  assert.equal(added.disclosure.description, item().description);
  assert.equal(added.description, item().description);
  assert.deepEqual(added.entityRefs, [STAT]);
  assert.deepEqual(added.dataScope, input.grants[0].dataScope);
  assert.notEqual(added.dataScope, input.grants[0].dataScope);
  assert.deepEqual(result.discarded, []);
});

test('unknown actor is discarded and grants stay the same', () => {
  const input = base();
  const result = applyNs5AccessStat({ ...input, items: [item({ actorRef: 'stranger' })] });
  assert.equal(result.discarded[0].code, 'NS5_ACCESS_STAT_ACTOR_UNKNOWN');
  assert.equal(result.grants, input.grants);
});

test('unknown entity is discarded and grants stay the same', () => {
  const input = base();
  const result = applyNs5AccessStat({ ...input, items: [item({ entityRef: 'Missing' })] });
  assert.equal(result.discarded[0].code, 'NS5_ACCESS_STAT_ENTITY_UNKNOWN');
  assert.equal(result.grants, input.grants);
});

test('a step that is not of the actor is discarded', () => {
  const input = base();
  const result = applyNs5AccessStat({ ...input, items: [item({ stepRef: 'review.other' })] });
  assert.equal(result.discarded[0].code, 'NS5_ACCESS_STAT_STEP_NOT_OF_ACTOR');
  assert.equal(result.grants, input.grants);
});

test('an output entity with no grant is discarded', () => {
  const input = base();
  input.journeys = [journey(ACTOR, [{ stepId: 'seePanel', entity: 'Other' }])];
  const result = applyNs5AccessStat({ ...input, items: [item()] });
  assert.equal(result.discarded[0].code, 'NS5_ACCESS_STAT_OUTPUT_UNCOVERED');
  assert.equal(result.grants, input.grants);
});

test('an entity the actor already covers is discarded', () => {
  const input = base();
  input.grants = [grant({ grantId: 'managerBoth', entityRefs: [PANEL, STAT] })];
  const result = applyNs5AccessStat({ ...input, items: [item()] });
  assert.equal(result.discarded[0].code, 'NS5_ACCESS_STAT_ALREADY_COVERED');
  assert.equal(result.grants, input.grants);
});

test('a duplicate grant id is discarded when the entity is not already covered', () => {
  const input = base();
  input.grants = [
    grant({ grantId: 'managerPanel', entityRefs: [PANEL] }),
    grant({ grantId: 'managerEstatisticaStat', entityRefs: ['Other'] }),
  ];
  input.entityIds = [PANEL, STAT, 'Other'];
  const result = applyNs5AccessStat({ ...input, items: [item()] });
  assert.equal(result.discarded[0].code, 'NS5_ACCESS_STAT_GRANT_ID_DUPLICATE');
  assert.equal(result.grants, input.grants);
});

test('own scope keeps the anchor entity', () => {
  const input = base();
  input.grants = [grant({
    grantId: 'managerOwn',
    entityRefs: [PANEL],
    dataScope: { mode: 'own', description: 'Own rows.', anchorEntity: 'Student' },
  })];
  const result = applyNs5AccessStat({ ...input, items: [item()] });
  assert.equal(result.added[0].dataScope.mode, 'own');
  assert.equal(result.added[0].dataScope.anchorEntity, 'Student');
  assert.equal(input.grants[0].dataScope.anchorEntity, 'Student');
});

test('the narrower scope wins when two grants cover the output entity', () => {
  const input = base();
  input.grants = [
    grant({ grantId: 'managerOrg', entityRefs: [PANEL], dataScope: { mode: 'organization', description: 'All.' } }),
    grant({ grantId: 'managerOwn', entityRefs: [PANEL], dataScope: { mode: 'own', description: 'Own.', anchorEntity: 'Student' } }),
  ];
  const result = applyNs5AccessStat({ ...input, items: [item()] });
  assert.equal(result.added[0].dataScope.mode, 'own');
  assert.equal(result.added[0].dataScope.anchorEntity, 'Student');
});

test('a second item for the same actor and entity is already covered', () => {
  const input = base();
  const result = applyNs5AccessStat({ ...input, items: [item(), item({ title: 'Again' })] });
  assert.equal(result.added.length, 1);
  assert.equal(result.discarded[0].code, 'NS5_ACCESS_STAT_ALREADY_COVERED');
});

test('a refusing check adds nothing', () => {
  const input = base();
  const result = applyNs5AccessStat({
    ...input,
    items: [item()],
    checkGrant: () => ['scope is too wide'],
  });
  assert.equal(result.discarded[0].code, 'NS5_ACCESS_STAT_GATE_REFUSED');
  assert.match(result.discarded[0].reason, /scope is too wide/);
  assert.equal(result.grants, input.grants);
  assert.deepEqual(result.added, []);
});

test('mensalidades fixture adds one aggregate grant for a new entity on the fee step', () => {
  // The fixture names the fee Mensalidade and has no grant gerenciaAdministracaoAcademia.
  // The first organization grant that covers Mensalidade is gerenciaGeraMensalidades.
  const source = mensalidadesAcademiaAccess.grants.find(row => row.grantId === 'gerenciaGeraMensalidades');
  assert.ok(source);
  const grants = mensalidadesAcademiaAccess.grants.map(row => ({ ...row, entityRefs: [...row.entityRefs] }));
  const journeys: Ns5JourneyArtifact[] = [journey('gerencia', [{ stepId: 'verMensalidade', entity: 'Mensalidade' }])];
  const before = grants.map(row => row.grantId);
  const result = applyNs5AccessStat({
    items: [item({
      actorRef: 'gerencia',
      entityRef: 'Payment',
      stepRef: 'review.verMensalidade',
      title: 'Payment total',
      description: 'The actor sees the payment total.',
    })],
    actorIds: mensalidadesAcademiaAccess.actors.map(actor => actor.actorId),
    entityIds: ['Mensalidade', 'Payment', 'Plano', 'Matricula', 'Aluno', 'Pagamento'],
    journeys,
    grants,
  });
  assert.equal(result.added.length, 1);
  assert.equal(result.grants.length, grants.length + 1);
  assert.equal(result.added[0].grantId, 'gerenciaEstatisticaPayment');
  assert.equal(result.added[0].disclosure.mode, 'aggregateOnly');
  assert.deepEqual(result.added[0].dataScope, source.dataScope);
  assert.deepEqual(result.grants.slice(0, grants.length).map(row => row.grantId), before);
  assert.equal(result.grants[0].description, grants[0].description);
});
