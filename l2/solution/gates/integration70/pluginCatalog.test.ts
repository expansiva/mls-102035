/// <mls fileReference="_102035_/l2/solution/gates/integration70/pluginCatalog.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  NS5_PLUGIN_CATALOG,
  NS5_PLUGIN_IDS,
  isNs5PluginId,
  isNs5PluginImplemented,
} from '/_102035_/l2/solution/gates/integration70/contracts.js';

void test('plugin implementation reader is false for the catalog and for an unknown id', () => {
  assert.equal(isNs5PluginImplemented('stripe'), false);
  assert.equal(isNs5PluginImplemented('cardPayment'), false);
  assert.equal(isNs5PluginImplemented('notInCatalog'), false);
});

void test('plugin ids, membership and terms stay the closed catalog', () => {
  assert.deepEqual([...NS5_PLUGIN_IDS], ['stripe', 'cardPayment']);
  assert.equal(isNs5PluginId('stripe'), true);
  assert.equal(isNs5PluginId('cardPayment'), true);
  assert.equal(isNs5PluginId('notInCatalog'), false);
  assert.deepEqual(NS5_PLUGIN_CATALOG.map(item => ({ pluginId: item.pluginId, terms: [...item.terms] })), [
    { pluginId: 'stripe', terms: ['stripe'] },
    { pluginId: 'cardPayment', terms: ['cardPayment', 'card payment'] },
  ]);
});

void test('the NS5 plugin catalog line is still id and terms only', () => {
  const line = NS5_PLUGIN_CATALOG.map(item => `- ${item.pluginId} (terms: ${item.terms.join(', ')})`).join('\n');
  assert.equal(line, '- stripe (terms: stripe)\n- cardPayment (terms: cardPayment, card payment)');
  assert.equal(line.includes('implemented'), false);
});
