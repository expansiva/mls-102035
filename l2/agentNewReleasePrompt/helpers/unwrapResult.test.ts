/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/helpers/unwrapResult.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { unwrapNrpResult, type NrpResponseStep } from '/_102035_/l2/agentNewReleasePrompt/helpers/unwrapResult.js';

function capture<T>(run: () => T): { value: T; lines: string[] } {
  const lines: string[] = [];
  const original = console.warn;
  console.warn = (...args: unknown[]) => { lines.push(args.map(String).join(' ')); };
  try { return { value: run(), lines }; } finally { console.warn = original; }
}

void test('only { result: object } is unwrapped, one log line with the step; every other shape comes back as it came', () => {
  for (const step of ['triage', 'edit', 'repair'] as NrpResponseStep[]) {
    const inner = { operations: [], valid: true };
    const done = capture(() => unwrapNrpResult({ result: inner }, step));
    assert.equal(done.value, inner);
    assert.deepEqual(done.lines, [`[agentNewReleasePrompt] ${step} payload unwrapped from result`]);
    const normal = capture(() => unwrapNrpResult(inner, step));
    assert.equal(normal.value, inner);
    assert.deepEqual(normal.lines, [], 'the normal shape is silent');
  }
  const others: unknown[] = [
    { result: { a: 1 }, other: 1 },
    { result: [1] },
    { result: 'x' },
    { result: null },
    { other: { result: {} } },
    [],
    null,
    'text',
    7,
  ];
  for (const value of others) {
    const out = capture(() => unwrapNrpResult(value, 'repair'));
    assert.equal(out.value, value);
    assert.deepEqual(out.lines, []);
  }
});
