/// <mls fileReference="_102035_/l2/agentPlannerL4/helpers/plApply.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { parsePlInvocation } from '/_102035_/l2/agentPlannerL4/helpers/plCore.js';
import { plApplyText } from '/_102035_/l2/agentPlannerL4/helpers/plApply.js';

void test('l4_p4_164: /apply is its own mode of the invocation and plans nothing else', () => {
  const parsed = parsePlInvocation('@@agentPlannerL4 telegram /apply');
  assert.equal(parsed.apply, true);
  assert.equal(parsed.module, 'telegram');
  assert.equal(parsed.candidate, '');
  assert.equal(parsePlInvocation('@@agentPlannerL4 telegram /candidate').apply, false);
  assert.equal(parsePlInvocation('@@agentPlannerL4 telegram').apply, false);
});

void test('l4_p4_164: /apply answers applied or refused with the reason, and refuses a module that does not exist', async () => {
  const previous = (globalThis as any).mls;
  (globalThis as any).mls = { actualProject: 102035, stor: { files: {
    k: { project: 102035, level: 4, folder: 'telegram', shortName: 'module', extension: '.defs.ts', status: 'unchanged' },
  } } };
  const applyOk = async (_project: number, moduleName: string, acceptedBy: string) => ({ changeId: 'c1', revisionId: 'r1', baseId: 'b1', acceptedBy, pendingCommands: 0, completed: true, moduleName } as never);
  try {
    const applied = await plApplyText('telegram', { ownerId: 'owner-1', localUserId: () => 'local-1', apply: applyOk, approveImprove: async () => 'none' });
    assert.match(applied, /^applied: \{"moduleName":"telegram".*"acceptedBy":"owner-1"/);
    const refused = await plApplyText('telegram', {
      ownerId: 'owner-1',
      approveImprove: async () => 'none',
      apply: async () => { throw new Error('l4.implementation_blocked'); },
    });
    assert.equal(refused, 'refused: l4.implementation_blocked');
    assert.match(await plApplyText('semModulo', { ownerId: 'x' }), /^refused: module "semModulo" does not exist/);
  } finally { (globalThis as any).mls = previous; }
});

void test('l4_p4_164: who accepts is the owner of the command, else the local user id, else nobody (refused, nothing applied)', async () => {
  const previous = (globalThis as any).mls;
  (globalThis as any).mls = { actualProject: 102035, stor: { files: {
    k: { project: 102035, level: 4, folder: 'telegram', shortName: 'module', extension: '.defs.ts', status: 'unchanged' },
  } } };
  const calls: string[] = [];
  const apply = async (_project: number, moduleName: string, acceptedBy: string) => { calls.push(acceptedBy); return { changeId: 'c', revisionId: 'r', baseId: 'b', acceptedBy, pendingCommands: 0, completed: true, moduleName } as never; };
  try {
    const skip = async () => 'none' as const;
    assert.match(await plApplyText('telegram', { ownerId: 'dono', localUserId: () => 'local', apply, approveImprove: skip }), /"acceptedBy":"dono"/);
    assert.match(await plApplyText('telegram', { localUserId: () => 'local', apply, approveImprove: skip }), /"acceptedBy":"local"/);
    const none = await plApplyText('telegram', { localUserId: () => null, apply, approveImprove: skip });
    assert.match(none, /^refused: it was not possible to know who accepts/);
    assert.deepEqual(calls, ['dono', 'local']);
  } finally { (globalThis as any).mls = previous; }
});

void test('l4_p4_374: /apply with no improve round still applies, in the same order', async () => {
  const previous = (globalThis as any).mls;
  (globalThis as any).mls = { actualProject: 102035, stor: {
    files: { k: { project: 102035, level: 4, folder: 'telegram', shortName: 'module', extension: '.defs.ts', status: 'unchanged' } },
    getKeyToFile: () => 'missing',
  } };
  const order: string[] = [];
  try {
    const text = await plApplyText('telegram', {
      ownerId: 'owner-1',
      approveImprove: async () => { order.push('approve'); return 'none'; },
      apply: async (_project, moduleName, acceptedBy) => {
        order.push('apply');
        return { changeId: 'c', revisionId: 'r', baseId: 'b', acceptedBy, pendingCommands: 0, completed: true, moduleName } as never;
      },
    });
    assert.match(text, /^applied: /);
    assert.deepEqual(order, ['approve', 'apply']);
  } finally { (globalThis as any).mls = previous; }
});

void test('l4_p4_374: a rejected improve verdict refuses /apply before apply runs', async () => {
  const previous = (globalThis as any).mls;
  (globalThis as any).mls = { actualProject: 102035, stor: { files: {
    k: { project: 102035, level: 4, folder: 'telegram', shortName: 'module', extension: '.defs.ts', status: 'unchanged' },
  } } };
  let applied = 0;
  try {
    const text = await plApplyText('telegram', {
      ownerId: 'owner-1',
      approveImprove: async () => { throw new Error('apply.improve_rejected: the round verdict rejects its suggestions'); },
      apply: async () => { applied++; return {} as never; },
    });
    assert.equal(text, 'refused: apply.improve_rejected: the round verdict rejects its suggestions');
    assert.equal(applied, 0);
  } finally { (globalThis as any).mls = previous; }
});

void test('l4_p4_492 s3: /apply names the server redo from the version tobe and still applies', async () => {
  const previous = (globalThis as any).mls;
  const tobe = JSON.stringify({ tasks: [
    { item: 'operation:web.rentals.close', do: 'create', why: 'new' },
    { item: 'table:Rental', do: 'change', why: 'same' },
    { item: 'register:Member', do: 'remove', why: 'gone' },
  ] });
  const key = (info: { folder: string; shortName: string; extension: string }) => `${info.folder}/${info.shortName}${info.extension}`;
  const file = (folder: string, shortName: string, extension: string, content: string) => ({ project: 102035, level: 4, folder, shortName, extension, status: 'unchanged', getContent: async () => content });
  (globalThis as any).mls = { actualProject: 102035, stor: { files: {
    [key({ folder: 'telegram', shortName: 'module', extension: '.defs.ts' })]: file('telegram', 'module', '.defs.ts', 'export const data = { "userLanguage": "pt-BR" } as const;\n'),
    [key({ folder: 'telegram/pipeline/changes/c1/revisions/r1/l4', shortName: 'tobe_backend', extension: '.json' })]: file('telegram/pipeline/changes/c1/revisions/r1/l4', 'tobe_backend', '.json', tobe),
  }, getKeyToFile: key } };
  try {
    const text = await plApplyText('telegram', {
      ownerId: 'owner-1',
      approveImprove: async () => 'none',
      apply: async (_project, moduleName, acceptedBy) => ({ changeId: 'c1', revisionId: 'r1', baseId: 'b', acceptedBy, pendingCommands: 1, completed: false, moduleName } as never),
    });
    assert.match(text, /^applied: \{/);
    assert.match(text, / o servidor será refeito inteiro: create operation:web\.rentals\.close, remove register:Member\.$/);
  } finally { (globalThis as any).mls = previous; }
});
