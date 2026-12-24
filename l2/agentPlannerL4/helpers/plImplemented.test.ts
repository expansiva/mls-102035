/// <mls fileReference="_102035_/l2/agentPlannerL4/helpers/plImplemented.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { parsePlInvocation } from '/_102035_/l2/agentPlannerL4/helpers/plCore.js';
import { plImplementedText, type PlImplementedDependencies } from '/_102035_/l2/agentPlannerL4/helpers/plImplemented.js';
import { implementationReadiness, type ReadinessVerdict } from '/_102035_/l2/solution/candidate/implementationReadiness.js';
import type { Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import type { L4ImplementationPhase, L4ImplementationRecord } from '/_102035_/l2/solution/candidate/moduleImplementation.js';

function withModule<T>(work: () => Promise<T>): Promise<T> {
  const previous = (globalThis as any).mls;
  (globalThis as any).mls = { actualProject: 102035, stor: { files: {
    k: { project: 102035, level: 4, folder: 'telegram', shortName: 'module', extension: '.defs.ts', status: 'unchanged' },
  } } };
  return work().finally(() => { (globalThis as any).mls = previous; });
}

const merged = { create: [], regenerateDefs: [], materialize: [{ project: '102021', kind: 'entity', id: 'x', path: 'p' }], remove: [], runAgents: [], abend: [] };
const record = (phases: L4ImplementationPhase[] = []): L4ImplementationRecord => ({
  schemaVersion: '2026-10-08-nr-module-implementation-v1', changeId: 'c1', revisionId: 'r1', acceptedBy: 'u', acceptedAt: '2026-12-19T00:00:00.000Z',
  hashes: {}, merged: merged as never, phases,
});
const done = (index: number): L4ImplementationPhase => ({ name: `runAgents:${index}`, agent: 'a', command: 'c', attempt: 1, taskId: 't', threadId: 'th', messageId: 'm', status: 'done', startedAt: 's' });

function deps(current: L4ImplementationRecord | null, calls: string[]): PlImplementedDependencies {
  return {
    ownerId: 'dono', now: () => 'T', project: 102035,
    read: async () => current,
    active: async () => ({ changeId: 'c1', baseId: 'b1', activeRevisionId: 'r1' }) as never,
    diff: async () => [{ path: 'l1/x', status: 'changed', level: 1 }] as never,
    write: (async (_p: number, _m: string, work: (rec: L4ImplementationRecord, save: (phase: L4ImplementationPhase) => Promise<void>) => Promise<unknown>) =>
      work(current!, async phase => { calls.push(`save:${phase.name}:${phase.status}:${phase.report}`); current!.phases.push(phase); })) as never,
    compact: (async () => { calls.push('compact'); }) as never,
    complete: (async (_p: number, _m: string, _c: string, _r: string, by: string) => { calls.push(`complete:${by}`); }) as never,
    closeImprove: (async () => { calls.push('closeImprove'); }) as never,
  };
}

void test('l4_p4_177: /implemented and /confirm are their own mode of the invocation', () => {
  const parsed = parsePlInvocation('@@agentPlannerL4 telegram /implemented /confirm');
  assert.equal(parsed.implemented, true);
  assert.equal(parsed.confirm, true);
  assert.equal(parsed.module, 'telegram');
  const listed = parsePlInvocation('@@agentPlannerL4 telegram /implemented');
  assert.equal(listed.implemented, true);
  assert.equal(listed.confirm, false);
  assert.equal(parsePlInvocation('@@agentPlannerL4 telegram /apply').implemented, false);
});

void test('l4_p4_177: without /confirm it lists the pending commands and writes nothing', () => withModule(async () => {
  const calls: string[] = [];
  const text = await plImplementedText('telegram', false, deps(record([done(0)]), calls));
  assert.match(text, /^pending: \{"moduleName":"telegram","changeId":"c1","commands":\[\{"index":1,/);
  assert.match(text, /@@agentPlannerL4 telegram \/implemented \/confirm/);
  assert.deepEqual(calls, []);
}));

void test('l4_p4_177: /confirm records each pending command as done by the operator, then compact, complete, in the screen order', () => withModule(async () => {
  const calls: string[] = [];
  const current = record([done(0)]);
  const text = await plImplementedText('telegram', true, deps(current, calls));
  assert.match(text, /^implemented: \{"moduleName":"telegram".*"confirmedBy":"dono".*"completed":true/);
  const saves = calls.filter(call => call.startsWith('save:'));
  assert.equal(saves.length, 4);
  assert.match(saves[0], /^save:runAgents:1:done:recorded by command \(dono\)/);
  assert.deepEqual(calls.filter(call => !call.startsWith('save:')), ['compact', 'complete:dono', 'closeImprove']);
  assert.ok(calls.indexOf('compact') > calls.lastIndexOf(saves[saves.length - 1]));
  assert.deepEqual(current.phases.find(phase => phase.name === 'runAgents:1')?.changedDefs, [{ path: 'l1/x', status: 'changed', level: 1 }]);
}));

void test('l4_p4_177: refusals: no applied change, no commands, an unresolved phase, nobody to confirm, a module that does not exist', () => withModule(async () => {
  assert.equal(await plImplementedText('telegram', true, deps(null, [])), 'refused: l4.implemented_no_applied_change');
  const none = record(); none.merged = { ...merged, materialize: [] } as never;
  assert.equal(await plImplementedText('telegram', true, deps(none, [])), 'refused: l4.implemented_nothing_pending');
  const failed = record([{ ...done(0), status: 'failed' }]);
  assert.match(await plImplementedText('telegram', true, deps(failed, [])), /^refused: l4\.implemented_phase_unresolved: runAgents:0 is failed/);
  const calls: string[] = [];
  const noOwner = { ...deps(record(), calls), ownerId: '', localUserId: () => null };
  assert.match(await plImplementedText('telegram', true, noOwner), /^refused: it was not possible to know who confirms/);
  assert.deepEqual(calls, []);
  assert.match(await plImplementedText('semModulo', true, deps(record(), [])), /^refused: module "semModulo" does not exist/);
}));

const live = (phases: L4ImplementationPhase[] = [], runAgents: L4ImplementationRecord['merged']['runAgents'] = []): L4ImplementationRecord => ({
  ...record(phases),
  commandList: 2,
  merged: { ...merged, runAgents } as never,
});

function withReadiness(current: L4ImplementationRecord, calls: string[], answers: Record<number, ReadinessVerdict>): PlImplementedDependencies {
  return {
    ...deps(current, calls),
    readiness: async ({ index }) => {
      calls.push(`readiness:${index}`);
      return answers[index] ?? { state: 'done', verified: true };
    },
  };
}

void test('p4_375 s3b: /confirm records a verified command list and says the pipeline file proved it', () => withModule(async () => {
  const calls: string[] = [];
  const current = live();
  const text = await plImplementedText('telegram', true, withReadiness(current, calls, {}));
  assert.match(text, /^implemented: \{"moduleName":"telegram".*"completed":true/);
  const saves = calls.filter(call => call.startsWith('save:'));
  assert.equal(saves.length, 8);
  assert.ok(saves.every(save => save.endsWith(':verified by the pipeline file')));
  assert.deepEqual(calls.filter(call => call.startsWith('readiness:')), ['readiness:0', 'readiness:1', 'readiness:2', 'readiness:3', 'readiness:4', 'readiness:5', 'readiness:6', 'readiness:7']);
  assert.deepEqual(calls.filter(call => !call.startsWith('save:') && !call.startsWith('readiness:')), ['compact', 'complete:dono', 'closeImprove']);
}));

void test('p4_375 s3b: a repeat refuses with the index, the command and the reason, and writes nothing', () => withModule(async () => {
  const calls: string[] = [];
  const text = await plImplementedText('telegram', true, withReadiness(live(), calls, { 1: { state: 'repeat', reason: 'stage still open' } }));
  assert.equal(text, 'refused: l4.implemented_not_ready: runAgents:1 agentDefsL1 @@agentDefsL1 telegram /stage newRelease is repeat: stage still open');
  assert.deepEqual(calls.filter(call => !call.startsWith('readiness:')), []);
  assert.deepEqual(calls.filter(call => call.startsWith('readiness:')), ['readiness:0', 'readiness:1']);
}));

void test('p4_375 s3b: a failed verdict refuses the same way and writes nothing', () => withModule(async () => {
  const calls: string[] = [];
  const text = await plImplementedText('telegram', true, withReadiness(live(), calls, { 0: { state: 'failed', reason: 'defs broke' } }));
  assert.equal(text, 'refused: l4.implemented_not_ready: runAgents:0 agentDefsL2 @@agentDefsL2 telegram is failed: defs broke');
  assert.deepEqual(calls.filter(call => !call.startsWith('readiness:')), []);
}));

void test('p4_375 s3b: an old record keeps the declaration and the real verifier has nothing to read', () => withModule(async () => {
  const calls: string[] = [];
  const current = record([done(0)]);
  const text = await plImplementedText('telegram', true, deps(current, calls));
  assert.match(text, /^implemented: \{"moduleName":"telegram".*"completed":true/);
  const saves = calls.filter(call => call.startsWith('save:'));
  assert.equal(saves.length, 4);
  assert.match(saves[0], /^save:runAgents:1:done:recorded by command \(dono\): the operator declared this command run$/);
  assert.deepEqual(calls.filter(call => !call.startsWith('save:')), ['compact', 'complete:dono', 'closeImprove']);
}));

void test('p4_375 s3b: an agentAddLanguage that is not verified by a file is still recorded as a declaration', () => withModule(async () => {
  const calls: string[] = [];
  const runAgents = [{ agent: 'agentAddLanguage', command: '@@agentAddLanguage telegram en' }];
  const current = live([0, 1, 2, 3, 4, 5, 6, 7].map(done), runAgents);
  const text = await plImplementedText('telegram', true, withReadiness(current, calls, { 8: { state: 'done', verified: false } }));
  assert.match(text, /^implemented:/);
  assert.deepEqual(calls.filter(call => call.startsWith('save:')), [
    'save:runAgents:8:done:recorded by command (dono): the operator declared this command run',
  ]);
  assert.deepEqual(calls.filter(call => call.startsWith('readiness:')), ['readiness:8']);
}));

void test('p4_377 s2: /confirm refuses when phase 8 is not done, including a smoke block on phase 5', () => withModule(async () => {
  const moduleName = 'telegram';
  const project = 102035;
  const report = { project, moduleName, status: 'partial', open: [] as unknown[], smoke: { code: 'SMOKE_STALE' }, createdAt: '2026-12-19T00:00:00.000Z' };
  const files: Record<string, unknown> = {
    [`1:${moduleName}/pipeline/agentMaterializeL1/report.json`]: report,
  };
  const readJson = async (info: Ns5FileInfo) => {
    const key = `${info.level}:${info.folder}/${info.shortName}${info.extension}`;
    return key in files ? files[key]! : null;
  };
  // Both materializers left something in their folders: neither cleaned up.
  const hasFiles = (_project: number, _level: number, folder: string) => folder.includes('/agentMaterialize');
  const earlier = [0, 1, 2, 3].map(done);
  const calls: string[] = [];
  const stale = await plImplementedText('telegram', true, {
    ...deps(live(earlier), calls),
    readiness: input => implementationReadiness(input, { readJson, hasFiles }),
  });
  assert.match(stale, /^refused: l4\.implemented_not_ready: runAgents:5 agentMaterializeL2/);
  assert.deepEqual(calls.filter(call => call.startsWith('save:')), []);

  files[`1:${moduleName}/pipeline/agentMaterializeL1/report.json`] = { ...report, smoke: { code: 'SMOKE_BLOCKED' } };
  const blocked = await plImplementedText('telegram', true, {
    ...deps(live(earlier), []),
    readiness: input => implementationReadiness(input, { readJson, hasFiles }),
  });
  assert.match(blocked, /^refused: l4\.implemented_not_ready: runAgents:4 agentMaterializeL1 @@agentMaterializeL1 \{"scope":"telegram"\} is failed: partial: 0 open unit\(s\): SMOKE_BLOCKED$/);
}));

void test('p4_448: with every agent folder gone, /confirm completes and says how many phases had no receipt', () => withModule(async () => {
  const calls: string[] = [];
  const current = live();
  const text = await plImplementedText('telegram', true, { ...deps(current, calls), readiness: implementationReadiness });
  assert.match(text, /^implemented: \{"moduleName":"telegram".*"completed":true,"changedDefs":1,"phasesWithoutReceipt":8\}$/u);
  const saves = calls.filter(call => call.startsWith('save:'));
  assert.equal(saves.length, 8);
  assert.ok(saves.every(save => save.endsWith(':recorded by command (dono): the operator declared this command run')));
  assert.deepEqual(calls.filter(call => !call.startsWith('save:')), ['compact', 'complete:dono', 'closeImprove']);
}));
