/// <mls fileReference="_102035_/l2/solution/gates/access60/closeAccess.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { closeNs5Access, NS5_ACCESS_HIDDEN_LEFT, type Ns5ClosedAccess } from '/_102035_/l2/solution/gates/access60/closeAccess.js';
import type { Ns5AccessGateContext } from '/_102035_/l2/solution/gates/access60/gate.js';
import type { Ns5AccessActor, Ns5AccessGrant } from '/_102035_/l2/solution/types.js';

const actor = (actorId: string, extra: Partial<Ns5AccessActor> = {}): Ns5AccessActor =>
  ({ actorId, kind: 'internal', origin: 'named', title: actorId, description: actorId, personEntity: '', ...extra }) as Ns5AccessActor;

const context = (actors: Ns5AccessActor[] = [actor('clerk'), actor('member', { personEntity: 'Member' })]): Ns5AccessGateContext => ({
  moduleName: 'shop',
  actors,
  entities: [
    { entityId: 'Member', party: 'person', fields: [{ fieldId: 'name' }, { fieldId: 'phone' }], writer: 'journey' },
    { entityId: 'Order', party: 'none', fields: [{ fieldId: 'total' }, { fieldId: 'note' }], writer: 'journey' },
    { entityId: 'Stock', party: 'none', fields: [{ fieldId: 'count' }], writer: 'journey' },
  ],
  relationships: [{ relationshipId: 'orderMember', fromEntity: 'Order', toEntity: 'Member', type: 'manyToOne', required: true }],
  journeys: [],
});

const grant = (grantId: string, extra: Partial<Ns5AccessGrant> = {}): Ns5AccessGrant => ({
  grantId, actorRef: 'clerk', title: grantId, description: grantId, entityRefs: ['Order'],
  dataScope: { mode: 'organization', description: 'all of them' },
  disclosure: { mode: 'fullRecord', description: 'all of it' },
  ...extra,
});

/** A grant that is right: it has to come out as it went in. */
const GOOD = grant('keepsMembers', { entityRefs: ['Member'] });
const OWN = grant('ownOrders', { actorRef: 'member', dataScope: { mode: 'own', anchorEntity: 'Member', description: 'mine' } });

const close = (bad: Ns5AccessGrant, ctx = context()): Ns5ClosedAccess => closeNs5Access([GOOD, bad], ctx);
const ids = (result: Ns5ClosedAccess): string[] => result.grants.map(row => row.grantId);

void test('a right set of grants comes out as it went in', () => {
  const result = closeNs5Access([GOOD, OWN], context());
  assert.deepEqual(result.grants, [GOOD, OWN]);
  assert.deepEqual([result.closed, result.issues], [[], []]);
});

void test('a wrong record leaves only that record; with none left the grant leaves', () => {
  for (const [entityRefs, extra] of [
    [['Order', 'order_item'], {}],
    [['Order', 'Ghost'], {}],
    [['Order', 'Stock'], { actorRef: 'member', dataScope: OWN.dataScope }],
  ] as const) {
    const result = close(grant('mixed', { entityRefs: [...entityRefs], ...extra }));
    assert.deepEqual(result.grants.find(row => row.grantId === 'mixed')?.entityRefs, ['Order'], JSON.stringify(entityRefs));
    assert.deepEqual(result.closed.map(row => [row.grantId, row.removed, row.entities]), [['mixed', false, [entityRefs[1]]]]);
  }
  const none = close(grant('ghost', { entityRefs: ['Ghost'] }));
  assert.deepEqual(ids(none), ['keepsMembers']);
  assert.equal(none.closed[0].removed, true);
});

void test('a wrong shown field leaves only the field; a record left with none leaves with it', () => {
  const shown = (allowedFields: string[], entityRefs = ['Order']) => grant('part', {
    entityRefs, disclosure: { mode: 'fieldsOnly', description: 'part', allowedFields },
  });
  for (const wrong of ['Order.ghost', 'not a field', 'Order.']) {
    const result = close(shown(['Order.total', wrong]));
    assert.deepEqual(result.grants.find(row => row.grantId === 'part')?.disclosure.allowedFields, ['Order.total'], wrong);
    assert.deepEqual(result.closed[0].fields, [wrong]);
  }
  // Every shown field of a record was wrong: read as "nothing shown is named", it would show the whole record.
  const lost = close(shown(['Order.total', 'Stock.ghost'], ['Order', 'Stock']));
  assert.deepEqual(lost.grants.find(row => row.grantId === 'part')?.entityRefs, ['Order']);
  assert.deepEqual(ids(close(shown(['Order.ghost']))), ['keepsMembers']);
});

void test('a wrong person of an actor empties it, and the grants that depended on it leave', () => {
  for (const personEntity of ['Ghost', 'Stock']) {
    const result = closeNs5Access([GOOD, OWN], context([actor('clerk'), actor('member', { personEntity })]));
    assert.deepEqual(ids(result), ['keepsMembers'], personEntity);
    assert.equal(result.actors[1].personEntity, '');
  }
});

void test('every other refusal of a grant takes the whole grant', () => {
  const cases: Record<string, Ns5AccessGrant> = {
    'denied field that resolves to nothing': grant('x', { disclosure: { mode: 'fieldsOnly', description: 'd', deniedFields: ['Order.note', 'Order.ghost'] } }),
    'custom with no description': grant('x', { dataScope: { mode: 'custom', description: '' } }),
    'scope with no description': grant('x', { dataScope: { mode: 'organization', description: '' } }),
    'disclosure with no description': grant('x', { disclosure: { mode: 'fullRecord', description: '' } }),
    'unknown scope': grant('x', { dataScope: { mode: 'everything' as never, description: 'd' } }),
    'no anchor': grant('x', { actorRef: 'member', dataScope: { mode: 'own', description: 'mine' } }),
    'own with no person': grant('x', { dataScope: { mode: 'own', anchorEntity: 'Member', description: 'mine' } }),
    'unknown actor': grant('x', { actorRef: 'ghost' }),
    'wrong id': grant('X bad'),
    'no records': grant('x', { entityRefs: [] }),
  };
  for (const [what, bad] of Object.entries(cases)) {
    const result = close(bad);
    assert.deepEqual(ids(result), ['keepsMembers'], what);
    assert.equal(result.closed[0].removed, true, what);
  }
  const twice = closeNs5Access([GOOD, grant('same'), grant('same', { entityRefs: ['Stock'] })], context());
  assert.deepEqual(ids(twice), ['keepsMembers']);
});

void test('an external actor with no person, or outside own, has nothing', () => {
  const external = context([actor('clerk'), actor('buyer', { kind: 'external' })]);
  assert.deepEqual(ids(close(grant('x', { actorRef: 'buyer' }), external)), ['keepsMembers']);
  const known = context([actor('clerk'), actor('buyer', { kind: 'external', personEntity: 'Member' })]);
  assert.deepEqual(ids(close(grant('x', { actorRef: 'buyer' }), known)), ['keepsMembers']);
});

void test('a title or a description that is empty stays; what is only missing gives access to nobody', () => {
  const result = close(grant('untitled', { title: '', description: '' }));
  assert.deepEqual(ids(result), ['keepsMembers', 'untitled']);
  assert.deepEqual(result.issues.map(issue => issue.code).sort(),
    ['NS5_ACCESS_ACTOR_NO_GRANT', 'NS5_ACCESS_GRANT_DESCRIPTION', 'NS5_ACCESS_GRANT_TITLE']);
});

void test('with nothing valid, nothing is left', () => {
  assert.deepEqual(closeNs5Access([grant('x', { actorRef: 'ghost' })], context()).grants, []);
});

const shows = (grantId: string, allowedFields: string[], extra: Partial<Ns5AccessGrant> = {}): Ns5AccessGrant =>
  grant(grantId, { disclosure: { mode: 'fieldsOnly', description: 'part', allowedFields }, ...extra });

const hides = (grantId: string, deniedFields: string[], extra: Partial<Ns5AccessGrant> = {}): Ns5AccessGrant =>
  grant(grantId, { disclosure: { mode: 'fieldsOnly', description: 'part', deniedFields }, ...extra });

/**
 * What no cut may do: give a record, a shown field or a scope the grant did not have, empty a list that
 * restricted, or leave visible a field some grant of the actor hid.
 */
function closesOnly(input: Ns5AccessGrant[], result: Ns5ClosedAccess): void {
  for (const after of result.grants) {
    const before = input.find(row => row.grantId === after.grantId && row.actorRef === after.actorRef)!;
    assert.ok(after.entityRefs.length && after.entityRefs.every(id => before.entityRefs.includes(id)), after.grantId);
    assert.deepEqual(after.dataScope, before.dataScope);
    assert.equal(after.disclosure.mode, before.disclosure.mode);
    assert.deepEqual(after.disclosure.deniedFields, before.disclosure.deniedFields);
    const allowed = before.disclosure.allowedFields || [];
    assert.ok((after.disclosure.allowedFields || []).every(ref => allowed.includes(ref)), after.grantId);
    if (allowed.length) assert.ok(after.disclosure.allowedFields!.length, `${after.grantId} empty list reads as no restriction`);
  }
  for (const before of input) {
    for (const ref of before.disclosure.deniedFields || []) {
      const record = ref.split('.')[0];
      const reaching = result.grants.filter(row => row.actorRef === before.actorRef && row.entityRefs.includes(record));
      if (reaching.length) {
        assert.ok(reaching.some(row => row.disclosure.deniedFields?.includes(ref)), `${ref} is visible again to ${before.actorRef}`);
      }
    }
  }
}

const run = (input: Ns5AccessGrant[], ctx = context()): Ns5ClosedAccess => {
  const result = closeNs5Access(input, ctx);
  closesOnly(input, result);
  return result;
};

void test('a shown list whose only field is wrong takes the grant, with or without hidden fields', () => {
  for (const extra of [undefined, ['Order.note']]) {
    const bad = grant('part', {
      disclosure: { mode: 'fieldsOnly', description: 'part', allowedFields: ['Order.ghost'], ...(extra ? { deniedFields: extra } : {}) },
    });
    const result = run([GOOD, bad]);
    assert.deepEqual(ids(result), ['keepsMembers'], JSON.stringify(extra));
  }
  assert.deepEqual(run([GOOD, shows('part', ['Order.total', 'Order.ghost'])]).grants[1].disclosure.allowedFields, ['Order.total']);
});

void test('a list of records that empties takes the grant', () => {
  assert.deepEqual(ids(run([GOOD, grant('part', { entityRefs: ['Ghost', 'Other'] })])), ['keepsMembers']);
});

void test('a wrong person leaves the actor with no person and only its organization grants', () => {
  const ctx = context([actor('clerk'), actor('member', { personEntity: 'Ghost' })]);
  const input = [GOOD, OWN,
    grant('mine', { actorRef: 'member', dataScope: { mode: 'custom', description: 'the ones of the person' } }),
    grant('open', { actorRef: 'member', entityRefs: ['Stock'] }),
    grant('window', { actorRef: 'member', entityRefs: ['Stock'], dataScope: { mode: 'public', description: 'all' } }),
  ];
  const result = run(input, ctx);
  assert.deepEqual(ids(result), ['keepsMembers', 'open']);
  assert.equal(Object.hasOwn(result.actors[1], 'personEntity'), true);
  assert.equal(result.actors[1].personEntity, '');
});

void test('a record that leaves with hidden fields leaves every grant of that actor', () => {
  const hidden = hides('hidesNote', ['Order.note'], { dataScope: { mode: 'organization', description: '' } });
  const full = grant('full', { entityRefs: ['Order', 'Stock'] });
  const only = grant('orders');
  const other = grant('ofMember', { actorRef: 'member' });
  for (const input of [[GOOD, hidden, full, only, other], [other, only, full, hidden, GOOD]]) {
    const result = run(input);
    assert.deepEqual(ids(result).sort(), ['full', 'keepsMembers', 'ofMember']);
    assert.deepEqual(result.grants.find(row => row.grantId === 'full')?.entityRefs, ['Stock']);
    assert.deepEqual(result.closed.find(row => row.grantId === 'full')?.codes, [NS5_ACCESS_HIDDEN_LEFT]);
  }
  // The same when only one record of the grant leaves.
  const part = run([GOOD, hides('two', ['Order.note'], { entityRefs: ['Order', 'Ghost'] }), full]);
  assert.deepEqual(part.grants.find(row => row.grantId === 'full')?.entityRefs, ['Order', 'Stock']);
  const lost = run([GOOD, hides('two', ['Order.note'], { entityRefs: ['Order', 'Stock'], actorRef: 'member', dataScope: OWN.dataScope }), grant('fromMember', { actorRef: 'member', entityRefs: ['Stock', 'Order'] })]);
  assert.deepEqual(lost.grants.find(row => row.grantId === 'fromMember')?.entityRefs, ['Order']);
});
