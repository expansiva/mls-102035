/// <mls fileReference="_102035_/l2/solution/helpers/withActualProject.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { withActualProject } from '/_102035_/l2/solution/helpers/withActualProject.js';

function withHost<T>(host: object, work: () => Promise<T>): Promise<T> {
  const previous = (globalThis as any).mls;
  (globalThis as any).mls = host;
  return work().finally(() => { (globalThis as any).mls = previous; });
}

/** The browser: `actualProject` is read-only (a getter); only `setActualProject` changes it. */
function browserHost(start: number, calls: unknown[]): object {
  let current = start;
  return {
    get actualProject() { return current; },
    setActualProject(value: number) { calls.push(value); current = value; },
  };
}

/** The collabmsg host: a plain object, no `setActualProject`. */
function plainHost(start: number): { actualProject: number } {
  return { actualProject: start };
}

void test('l4_p4_199: in the browser (read-only actualProject) the project is switched with setActualProject and put back', async () => {
  const calls: unknown[] = [];
  const host = browserHost(102035, calls);
  await withHost(host, async () => {
    const seen = await withActualProject(102047, async () => (globalThis as any).mls.actualProject);
    assert.equal(seen, 102047);
    assert.equal((globalThis as any).mls.actualProject, 102035);
  });
  assert.deepEqual(calls, [102047, 102035]);
});

void test('l4_p4_199: in the collabmsg host (plain object, no setActualProject) the project is written directly and put back', async () => {
  const host = plainHost(102035);
  await withHost(host, async () => {
    const seen = await withActualProject(102047, async () => host.actualProject);
    assert.equal(seen, 102047);
  });
  assert.equal(host.actualProject, 102035);
});

void test('l4_p4_199: the project is put back when the work throws; the same project switches nothing', async () => {
  const calls: unknown[] = [];
  const host = browserHost(102035, calls);
  await withHost(host, async () => {
    await assert.rejects(withActualProject(102047, async () => { throw new Error('boom'); }), /boom/u);
    assert.equal((globalThis as any).mls.actualProject, 102035);
    await withActualProject(102035, async () => undefined);
  });
  assert.deepEqual(calls, [102047, 102035]);
});
