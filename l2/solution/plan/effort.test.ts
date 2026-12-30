/// <mls fileReference="_102035_/l2/solution/plan/effort.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';
import { planChangeEffort } from '/_102035_/l2/solution/plan/effort.js';
import type { L4DiffItem } from '/_102035_/l2/solution/poolPlan.js';

void test('l4_p4_497 s2: every task sits under the first change; a rule or a field is not a unit', () => {
  const items: L4DiffItem[] = [
    { changeId: 'entity:Loan', kind: 'entity', op: 'changed', entity: 'Loan', source: '' },
    { changeId: 'rule:one', kind: 'rule', op: 'added', entity: '', source: '' },
  ];
  const input = {
    moduleName: 'townLibrary',
    frontend: 'web',
    base: { baseId: 'b', revisionId: 'r', candidateRoot: 'tobe/plan' },
    requestText: '',
    masters: [
      { project: '102020', kind: 'l2' as const, device: 'web' },
      { project: '102021', kind: 'l1' as const, device: 'web' },
    ],
    items,
    screenTasks: [{ item: 'page:loans', do: 'change' as const, why: 'changed in the plan' }],
    serverTasks: [{ item: 'operation:web.loans.lend', do: 'remove' as const, why: 'left the plan' }],
    openFailed: new Set<string>(),
  };
  const file = planChangeEffort(input);
  assert.deepEqual(file.perItem.map(row => row.item), ['entity:Loan']);
  assert.deepEqual(file.perItem[0].answers.map(row => [row.item, row.regenerateDefs, row.remove]), [
    ['entity:Loan', [{ kind: 'page', id: 'loans', path: 'l2/townLibrary/web/contracts/loans.defs.ts' }], []],
    ['entity:Loan', [], [{ kind: 'usecase', id: 'web.loans.lend', path: 'l4/townLibrary/backend.json' }]],
  ]);
  const server = planChangeEffort({
    ...input,
    screenTasks: [],
    serverTasks: [{ item: 'server', do: 'change', why: 'changed rule:one' }],
  });
  assert.deepEqual(server.perItem[0].answers[0].regenerateDefs, [
    { kind: 'shared', id: 'server', path: 'l4/townLibrary/backend.json' },
  ]);
  assert.throws(() => planChangeEffort({
    ...input,
    screenTasks: [],
    serverTasks: [{ item: 'rule:one', do: 'create', why: 'added rule:one' }],
  }), /not of a page/);
});
