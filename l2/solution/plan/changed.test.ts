/// <mls fileReference="_102035_/l2/solution/plan/changed.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { changedPlanActions } from '/_102035_/l2/solution/plan/changed.js';
import type { PlanAction, PlanPageDraft } from '/_102035_/l2/solution/plan/types.js';

const act = (actionId: string, kind: PlanAction['kind'], from: string): PlanAction =>
  ({ actionId, kind, from: [from], steps: ['buy.look'], informs: [] });

const page = (): PlanPageDraft => ({
  pageId: 'orders', label: 'Orders', explain: { short: 'What to buy.', more: 'How.' }, icon: 'truck', actors: ['librarian'],
  shows: [
    { entity: 'Supplier', fields: ['Supplier.name'] },
    { entity: 'Book', fields: ['Book.title'] },
  ],
  does: [act('seeSuppliers', 'see', 'vendor.listSuppliers'), act('seeBooks', 'see', 'Book.count'), act('addBook', 'do', 'Book.create')],
});

const entitiesOf = (from: string): string[] => from === 'vendor.listSuppliers' ? ['Supplier'] : [from.split('.')[0]];

const changed = (change: (after: PlanPageDraft) => void): string[] => {
  const after = page();
  change(after);
  return changedPlanActions([page()], [after], 'web', entitiesOf);
};

void test('a see action changes with what its page shows of the entity it brings, also one of another system', () => {
  assert.deepEqual(changed(() => {}), []);
  assert.deepEqual(changed(after => { after.shows[1].fields.push('Book.id'); }), ['web.orders.seeBooks']);
  assert.deepEqual(changed(after => { after.shows[0].fields = []; }), ['web.orders.seeSuppliers']);
});

void test('a new action and a change of its steps, order or detail are changes; a removal and the look of the page are not', () => {
  assert.deepEqual(changed(after => { after.does.push(act('fixBook', 'do', 'Book.update')); }), ['web.orders.fixBook']);
  // The steps say who does it.
  assert.deepEqual(changed(after => { after.does[2].steps = ['sell.add']; }), ['web.orders.addBook']);
  assert.deepEqual(changed(after => { after.does[1].order = ['Book.title']; after.does[2].detail = 'Only open ones.'; }), ['web.orders.seeBooks', 'web.orders.addBook']);
  assert.deepEqual(changed(after => {
    after.does.pop();
    after.label = 'Buy';
    after.icon = 'box';
    after.actors = ['reader'];
    after.explain = { short: 'Else.', more: 'Else.' };
  }), []);
});

void test('what a proposed plan carries empty is the same as absent', () => {
  assert.deepEqual(changed(after => {
    after.does[0].detail = '';
    after.does[0].order = [];
  }), []);
  const informing = (what?: string): PlanPageDraft => ({
    ...page(), does: [{ ...act('seeBooks', 'see', 'Book.count'), informs: [{ ...(what === undefined ? {} : { what }), field: 'Book.title', required: false }] }],
  });
  assert.deepEqual(changedPlanActions([informing()], [informing('')], 'web', entitiesOf), []);
});
