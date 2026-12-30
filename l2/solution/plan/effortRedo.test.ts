/// <mls fileReference="_102035_/l2/solution/plan/effortRedo.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';
import { effortRedoText } from '/_102035_/l2/solution/plan/effortRedo.js';
import type { PlanEffortList } from '/_102035_/l2/solution/plan/types.js';

const screens = (more: Partial<PlanEffortList> = {}): PlanEffortList => ({
  side: 'l2', all: true, items: [{ item: 'page:books', do: 'change', why: 'changed rule:one' }], ...more,
});
const server = (more: Partial<PlanEffortList> = {}): PlanEffortList => ({
  side: 'l1', all: true, items: [{ item: 'server', do: 'change', why: 'changed rule:one' }], ...more,
});

void test('l4_p4_497 s3: the redo line names every screen, the whole server, and sums only when both layers estimate', () => {
  assert.equal(effortRedoText({ l2: screens(), l1: server() }, 'en'), 'Screens: every screen (1). Server: the whole server.');
  assert.equal(
    effortRedoText({ l2: screens(), l1: server() }, 'pt'),
    'Telas: todas as telas (1). Servidor: o servidor inteiro.',
  );
  const both = effortRedoText({
    l2: screens({ estimate: { usd: 2, minutes: 10 } }),
    l1: server({ estimate: { usd: 3, minutes: 5 } }),
  }, 'en');
  assert.match(both, /Screens: every screen \(1\), estimated 2\.00 USD, 10 min/);
  assert.match(both, /Server: the whole server, estimated 3\.00 USD, 5 min/);
  assert.match(both, /estimated 5\.00 USD, 15 min in all/);
  const one = effortRedoText({ l2: screens({ estimate: { usd: 2, minutes: 10 } }), l1: server() }, 'pt');
  assert.match(one, /estimado 2\.00 USD, 10 min/);
  assert.doesNotMatch(one, /ao todo/);
  const listed = effortRedoText({
    l2: { side: 'l2', all: false, items: [{ item: 'page:books', do: 'change', why: '' }], testFile: { path: 'l4/m/tobe/effortTest.json', left: ['page:loans'] } },
    l1: { side: 'l1', all: false, items: [], testFile: { path: 'l4/m/tobe/effortTest.json', left: [] } },
  }, 'en');
  assert.match(listed, /Screens: page:books/);
  assert.match(listed, /Server: nothing/);
  assert.match(listed, /test file l4\/m\/tobe\/effortTest\.json; left out: page:loans/);
  assert.equal(listed.split('test file').length, 2);
});
