/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/edit30/sameJsonOrder.test.ts" enhancement="_blank" />

/**
 * The `expected` of an operation is compared with the current value structurally: an object matches with the same keys and
 * values in any order, a list only in the same order. The recorded case is an operation of a real New Release run that
 * was refused only because the keys of `expected` came in another order than the file.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { normalizeNrpEdit, type NrpFileScope } from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

interface Recorded {
  operation: { file: string; op: string; pointer: string; expected: unknown; value: unknown; reason: string };
  currentEntityEffects: unknown[];
}

function recorded(): Recorded {
  return JSON.parse(readFileSync(path.join(HERE, 'fixtures/sameJsonOrder/entityEffectsOrder.json'), 'utf8')) as Recorded;
}

function scopeOf(entityEffects: unknown[]): NrpFileScope {
  const artifact = {
    schemaVersion: '2026-11-20-ns5-integration-v5',
    moduleName: 'sample',
    inbound: [{ id: 'arrived', kind: 'event', from: 'organization', description: 'An item arrived.', entityRefs: ['Item'], entityEffects }],
    outbound: [],
  };
  return { present: ['integration'], creates: [], files: [{ id: 'integration', artifact }] };
}

void test('the recorded refusal: the same entityEffects with the keys in another order now matches', () => {
  const { operation, currentEntityEffects } = recorded();
  const keysOf = (rows: unknown): string[] => (rows as Array<Record<string, unknown>>).map(row => Object.keys(row).join(','));
  assert.notDeepEqual(keysOf(operation.expected), keysOf(currentEntityEffects), 'the fixture must keep the keys in a different order');
  assert.equal(JSON.stringify(operation.expected) === JSON.stringify(currentEntityEffects), false);
  const edited = normalizeNrpEdit('integration', { operations: [operation] }, scopeOf(currentEntityEffects));
  const inbound = (edited.files[0].artifact as { inbound: Array<{ entityEffects: unknown }> }).inbound[0];
  assert.deepEqual(inbound.entityEffects, operation.value);
});

void test('a value that really differs is still refused, with the order of a list still mattering', () => {
  const { operation, currentEntityEffects } = recorded();
  const other = [...currentEntityEffects.slice(0, 1), { entityId: 'Product', effects: ['create'] }];
  assert.throws(
    () => normalizeNrpEdit('integration', { operations: [{ ...operation, expected: other }] }, scopeOf(currentEntityEffects)),
    /expected does not match the current value at \/inbound\/0\/entityEffects/u,
  );
  const reversedList = [...(operation.expected as unknown[])].reverse();
  assert.throws(
    () => normalizeNrpEdit('integration', { operations: [{ ...operation, expected: reversedList }] }, scopeOf(currentEntityEffects)),
    /expected does not match the current value/u,
  );
  assert.throws(
    () => normalizeNrpEdit('integration', { operations: [{ ...operation, expected: [{ entityId: 'StockMovement', effects: ['create'], extra: 1 }, (operation.expected as unknown[])[1]] }] }, scopeOf(currentEntityEffects)),
    /expected does not match the current value/u,
  );
});

void test('remove also takes expected in any key order', () => {
  const file = { effects: ['update'], entityId: 'Product' };
  const scope = scopeOf([{ entityId: 'Product', effects: ['update'] }]);
  const edited = normalizeNrpEdit('integration', {
    operations: [{ file: 'integration', op: 'remove', pointer: '/inbound/0/entityEffects/0', expected: file, value: null, reason: 'drop' }],
  }, scope);
  assert.deepEqual((edited.files[0].artifact as { inbound: Array<{ entityEffects: unknown[] }> }).inbound[0].entityEffects, []);
});
