/// <mls fileReference="_102035_/l2/solution/helpers/ns4OptionalNeutralResume.test.ts" enhancement="_blank" />

// l4_p4_246 s3: a fresh process. This file never mounts a tool (no createNs4FlexibleWorkerTool call), so
// the read below is what a resumed session does with a payload saved by another one.
import assert from 'node:assert/strict';
import test from 'node:test';
import { unwrapNs4FlexibleWorkerPayload } from '/_102035_/l2/solution/helpers/ns4WorkerTools.js';

void test('a saved payload read with no tool mounted loses the added none and keeps the domain none', () => {
  const saved = JSON.stringify({
    type: 'flexible',
    result: {
      of: 'none',
      class: 'none',
      effect: 'none',
      subtype: 'none',
      mode: 'none',
      display: 'normal',
      kept: { of: 'Address', effect: 'create', class: 'core' },
      fields: [{ of: 'none', display: 'onRequest' }],
    },
  });
  assert.deepEqual(unwrapNs4FlexibleWorkerPayload(saved), {
    mode: 'none',
    display: 'normal',
    kept: { of: 'Address', effect: 'create', class: 'core' },
    fields: [{ display: 'onRequest' }],
  });
});

void test('the same payload read as raw tool arguments (resumed worker) is cleaned too', () => {
  const raw = { tool_calls: [{ function: { arguments: JSON.stringify({ type: 'flexible', result: { effect: 'none', id: 'x' } }) } }] };
  assert.deepEqual(unwrapNs4FlexibleWorkerPayload(raw), { id: 'x' });
});
