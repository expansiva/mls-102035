/// <mls fileReference="_102035_/l2/agentImproveSolution/helpers/invocation.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  IMPROVE_DEFAULT_DIRECTION,
  IMPROVE_DIRECTION_MAX,
  parseImproveInvocation,
  serializeImproveInvocation,
} from '/_102035_/l2/agentImproveSolution/helpers/invocation.js';

const PROJECT = 102047;

void test('a missing or blank direction means the default direction', () => {
  assert.equal(parseImproveInvocation('{"moduleName":"stockControl"}', PROJECT).direction, IMPROVE_DEFAULT_DIRECTION);
  assert.equal(
    parseImproveInvocation('@@agentImproveSolution {"moduleName":"stockControl","direction":"  "}', PROJECT).direction,
    IMPROVE_DEFAULT_DIRECTION,
  );
  assert.equal(IMPROVE_DEFAULT_DIRECTION, 'make the module complete');
});

void test('a given direction is kept, trimmed, and survives serialize and parse', () => {
  const invocation = parseImproveInvocation('{"moduleName":"stockControl","direction":" more like the market leaders "}', PROJECT);
  assert.equal(invocation.direction, 'more like the market leaders');
  assert.equal(invocation.project, PROJECT);
  const again = parseImproveInvocation(serializeImproveInvocation(invocation), PROJECT);
  assert.deepEqual(again, invocation);
});

void test('an invalid invocation is refused before any work', () => {
  const refused = (value: unknown, project = PROJECT): void => {
    assert.throws(() => parseImproveInvocation(value, project));
  };
  refused('not json');
  refused('[]');
  refused('{}');
  refused('{"moduleName":"Stock"}');
  refused('{"moduleName":"stockControl","request":"x"}');
  refused('{"moduleName":"stockControl","direction":3}');
  refused(JSON.stringify({ moduleName: 'stockControl', direction: 'x'.repeat(IMPROVE_DIRECTION_MAX + 1) }));
  refused('{"moduleName":"stockControl"}', 0);
});
