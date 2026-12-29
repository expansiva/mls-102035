/// <mls fileReference="_102035_/l2/solution/plan/effort.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';
import { planChangeEffort } from '/_102035_/l2/solution/plan/effort.js';
import type { L4DiffItem } from '/_102035_/l2/solution/poolPlan.js';

void test('l4_p4_490 s2: a rule task and a field task name the defs they change', () => {
  const items: L4DiffItem[] = [
    { changeId: 'rule:one', kind: 'rule', op: 'added', entity: '', source: '' },
    { changeId: 'field:Loan.note', kind: 'field', op: 'changed', entity: 'Loan', source: '' },
  ];
  const file = planChangeEffort({
    moduleName: 'townLibrary',
    frontend: 'web',
    base: { baseId: 'b', revisionId: 'r', candidateRoot: 'tobe/plan' },
    requestText: '',
    masters: [{ project: '102021', kind: 'l1', device: 'web' }],
    items,
    screenTasks: [],
    serverTasks: [
      { item: 'rule:one', do: 'create', why: 'added rule:one' },
      { item: 'field:Loan.note', do: 'change', why: 'changed field:Loan.note' },
    ],
    touched: { 'rule:one': 'added rule:one', 'field:Loan.note': 'changed field:Loan.note' },
    openFailed: new Set(),
  });
  const units = file.perItem.map(row => [row.item, row.answers[0].create, row.answers[0].regenerateDefs]);
  assert.deepEqual(units, [
    ['rule:one', [{ kind: 'usecase', id: 'one', path: 'l4/townLibrary/rules.defs.ts' }], []],
    ['field:Loan.note', [], [{ kind: 'usecase', id: 'Loan.note', path: 'l4/townLibrary/ontology/Loan.defs.ts' }]],
  ]);
});
