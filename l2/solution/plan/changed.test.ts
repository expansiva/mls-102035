/// <mls fileReference="_102035_/l2/solution/plan/changed.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { changedPlanActions } from '/_102035_/l2/solution/plan/changed.js';
import type { PlanAction, PlanPageDraft } from '/_102035_/l2/solution/plan/types.js';

const act = (actionId: string, kind: PlanAction['kind'], from: string): PlanAction =>
  ({ actionId, kind, act: actionId, actors: [], from: [from], steps: [], informs: [], expects: 'Shown.' });

const page = (): PlanPageDraft => ({
  pageId: 'orders', label: 'Orders', description: 'What to buy.', icon: 'truck', actors: ['librarian'], help: [],
  shows: [
    { what: 'The suppliers', entity: 'Supplier', fields: ['Supplier.name'] },
    { what: 'The books', entity: 'Book', fields: ['Book.title'] },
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

void test('a new action and a change of who does it are changes; a removal and the look of the page are not', () => {
  assert.deepEqual(changed(after => { after.does.push(act('fixBook', 'do', 'Book.update')); }), ['web.orders.fixBook']);
  assert.deepEqual(changed(after => { after.actors = ['reader']; }), ['web.orders.seeSuppliers', 'web.orders.seeBooks', 'web.orders.addBook']);
  assert.deepEqual(changed(after => { after.does.pop(); after.label = 'Buy'; after.icon = 'box'; after.description = 'Else.'; }), []);
  assert.deepEqual(changed(after => { after.help = ['gettingStartedBooks']; }), []);
});
