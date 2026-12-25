/// <mls fileReference="_102035_/l2/solution/gates/accessEntity/contracts.test.ts" enhancement="_blank"/>
import assert from 'node:assert/strict';
import test from 'node:test';
import { checkEntityGrants, checkJourneyEntityGrants, type EntityGrantRow, type EntityGrantStepRow } from '/_102035_/l2/solution/gates/accessEntity/contracts.js';

const grants: EntityGrantRow[] = [
  { grantId: 'memberOwnConduct', actorId: 'member', entityRefs: ['PersonalConduct'], disclosure: { mode: 'fieldsOnly' } },
  { grantId: 'adminManage', actorId: 'admin', entityRefs: ['Agent', 'PersonalConductChange'], disclosure: { mode: 'fieldsOnly' } },
];

function step(over: Partial<EntityGrantStepRow>): EntityGrantStepRow {
  return { journeyId: 'changeMyConduct', stepId: 's', kind: 'inspect', actorId: 'member', entityId: 'PersonalConduct', effect: '', ...over };
}

test('a step on an entity the actor has a grant for passes', () => {
  assert.deepEqual(checkEntityGrants([step({})], grants, [], []), []);
});

test('a step on an entity no grant of the actor lists is one issue naming actor, entity and step', () => {
  const issues = checkEntityGrants([
    step({ stepId: 'readChanges', entityId: 'PersonalConductChange' }),
    step({ stepId: 'recordChange', kind: 'act', entityId: 'PersonalConductChange' }),
  ], grants, [], []);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].path, 'access.grants');
  assert.match(issues[0].message, /Actor member works on PersonalConductChange in changeMyConduct\.readChanges/);
});

test('a grant of another actor does not cover the entity', () => {
  assert.equal(checkEntityGrants([step({ actorId: 'member', entityId: 'Agent' })], grants, [], []).length, 1);
});

test('a decide step only chooses a branch and needs no grant of its own', () => {
  assert.deepEqual(checkEntityGrants([step({ kind: 'decide', entityId: 'Presupuesto' })], grants, [], []), []);
});

test('an explain step needs no grant; inspect and act on the same entity still do', () => {
  const journey = {
    journeyId: 'explainAccess',
    business: {
      actorRef: 'member',
      steps: [
        { stepId: 'why', kind: 'explain', entity: 'Outside' },
        { stepId: 'look', kind: 'inspect', entity: 'Outside' },
        { stepId: 'do', kind: 'act', entity: 'Outside' },
      ],
    },
  };
  assert.deepEqual(checkJourneyEntityGrants([{
    journeyId: 'onlyExplain',
    business: { actorRef: 'member', steps: [{ stepId: 'why', kind: 'explain', entity: 'Outside' }] },
  }], [], [], []), []);
  const issues = checkJourneyEntityGrants([journey], [], [], []);
  assert.equal(issues.length, 1);
  assert.match(issues[0].message, /explainAccess\.look/);
  assert.equal(issues[0].message.includes('why'), false);
});

test('a step without actor or entity is not charged', () => {
  assert.deepEqual(checkEntityGrants([step({ actorId: '' }), step({ entityId: '' })], grants, [], []), []);
});

const feeGrant = (mode: string, refs: readonly string[]): EntityGrantRow => ({
  grantId: 'clerkFee', actorId: 'clerk', entityRefs: [...refs], disclosure: { mode },
});
const createFee = step({ journeyId: 'openFee', stepId: 'make', kind: 'act', effect: 'create', actorId: 'clerk', entityId: 'Fee' });
const requiredParent = { fromEntity: 'Fee', toEntity: 'Plan', required: true, type: 'manyToOne' };
// the clerk is no record of the module (`personEntity: ''`); an actor without the key is the case tested last
const clerk = [{ actorId: 'clerk', personEntity: '' }];

test('creating a record that requires another record marks when no grant reads that record', () => {
  const issues = checkEntityGrants([createFee], [feeGrant('fieldsOnly', ['Fee'])], [requiredParent], clerk);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].path, 'access.grants');
  assert.equal(issues[0].entityId, 'Plan');
  assert.equal(issues[0].message, 'Actor clerk creates Fee in openFee.make, and Fee requires Plan, but no grant of clerk reads Plan row by row. Add Plan to a grant of clerk (or add a grant) with only the fields needed to choose the record; do not use fullRecord and do not change the journey.');
});

test('an aggregateOnly grant on the required record still marks', () => {
  const issues = checkEntityGrants(
    [createFee],
    [feeGrant('fieldsOnly', ['Fee']), feeGrant('aggregateOnly', ['Plan'])],
    [requiredParent],
    clerk,
  );
  assert.equal(issues.length, 1);
  assert.equal(issues[0].entityId, 'Plan');
});

test('a fieldsOnly grant on the required record does not mark', () => {
  assert.deepEqual(checkEntityGrants(
    [createFee],
    [feeGrant('fieldsOnly', ['Fee']), feeGrant('fieldsOnly', ['Plan'])],
    [requiredParent],
    clerk,
  ), []);
});

test('the required record is the actor person, so it does not mark', () => {
  assert.deepEqual(checkEntityGrants(
    [createFee],
    [feeGrant('fieldsOnly', ['Fee'])],
    [requiredParent],
    [{ actorId: 'clerk', personEntity: 'Plan' }],
  ), []);
});

test('a relationship that is not required does not mark', () => {
  assert.deepEqual(checkEntityGrants(
    [createFee],
    [feeGrant('fieldsOnly', ['Fee'])],
    [{ ...requiredParent, required: false }],
    clerk,
  ), []);
});

test('an act step that updates does not mark the required record', () => {
  assert.deepEqual(checkEntityGrants(
    [step({ ...createFee, effect: 'update' })],
    [feeGrant('fieldsOnly', ['Fee'])],
    [requiredParent],
    clerk,
  ), []);
});

test('an act step whose named entity is covered only by aggregateOnly does not mark', () => {
  assert.deepEqual(checkEntityGrants(
    [createFee],
    [feeGrant('aggregateOnly', ['Fee'])],
    [],
    clerk,
  ), []);
});

test('oneToMany arriving at the created record marks the one side once', () => {
  const issues = checkEntityGrants(
    [createFee, step({ ...createFee, stepId: 'makeAgain' })],
    [feeGrant('fieldsOnly', ['Fee'])],
    [{ fromEntity: 'Plan', toEntity: 'Fee', required: true, type: 'oneToMany' }],
    clerk,
  );
  assert.equal(issues.length, 1);
  assert.match(issues[0].message, /openFee\.make/);
});

test('a required record the old rule already marked is not repeated', () => {
  const issues = checkEntityGrants(
    [
      step({ journeyId: 'openFee', stepId: 'look', kind: 'inspect', actorId: 'clerk', entityId: 'Plan', effect: '' }),
      createFee,
    ],
    [],
    [requiredParent],
    clerk,
  );
  assert.equal(issues.length, 2);
  assert.match(issues[0].message, /works on Plan/);
  assert.match(issues[1].message, /works on Fee/);
  assert.equal(issues.some(issue => issue.message.includes('reads Plan row by row')), false);
});

test('an actor without the personEntity key is unknown, so the new rule is off; with personEntity empty it marks', () => {
  const withoutKey = [{ actorId: 'clerk' }];
  assert.deepEqual(checkEntityGrants([createFee], [feeGrant('fieldsOnly', ['Fee'])], [requiredParent], withoutKey), []);
  const emptyPerson = checkEntityGrants([createFee], [feeGrant('fieldsOnly', ['Fee'])], [requiredParent], [{ actorId: 'clerk', personEntity: '' }]);
  assert.equal(emptyPerson.length, 1);
  assert.equal(emptyPerson[0].entityId, 'Plan');
});

void test('p4_464 a register step needs a grant of the whole organization; another step does not', () => {
  const grant = (dataScope: string, mode = 'fullRecord') => ({ grantId: 'g', actorId: 'clerk', entityRefs: ['Fee'], disclosure: { mode }, dataScope: { mode: dataScope } });
  const keep = { journeyId: 'settingsClerk', stepId: 'keepFee', kind: 'crud', actorId: 'clerk', entityId: 'Fee', effect: '' };
  assert.deepEqual(checkEntityGrants([keep], [grant('organization')], [], []), []);
  for (const grants of [[grant('own')], [grant('organization'), grant('own')], [grant('organization', 'aggregateOnly')], []]) {
    const issues = checkEntityGrants([keep], grants, [], []);
    assert.deepEqual(issues.map(issue => [issue.actorId, issue.entityId]), [['clerk', 'Fee']]);
    assert.match(issues[0].message, /dataScope\.mode "organization"/);
  }
  assert.deepEqual(checkEntityGrants([{ ...keep, kind: 'see' }], [grant('own')], [], []), []);
});

