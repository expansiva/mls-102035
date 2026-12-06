/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/suite/diffMatcher.test.ts" enhancement="_blank" />

/** l4_p4_298 s2: the diff reader and the matcher of `diffMatcher.ts`, on small objects (the cases themselves are in `cases.test.ts`). */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  diffModules,
  fileMatches,
  jsonChanges,
  jsonEqual,
  jsonPathExists,
  matchDiff,
  type DiffFile,
  type DiffMatcher,
} from '/_102035_/l2/agentNewReleasePrompt/suite/diffMatcher.js';

const modified = (file: string, ...changes: Array<[string, 'add' | 'remove' | 'change']>): DiffFile => ({
  file, status: 'modified', changes: changes.map(([path, op]) => ({ path, op })),
});

void test('jsonEqual ignores the order of the keys and not the order of a list', () => {
  assert.equal(jsonEqual({ a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2] }, a: 1 }), true);
  assert.equal(jsonEqual([1, 2], [2, 1]), false);
  assert.equal(jsonEqual({ a: 1 }, { a: 1, b: undefined }), false);
  assert.equal(jsonEqual(null, {}), false);
});

void test('jsonChanges: a key that appears or disappears is one entry; a value that differs is a change at the deepest path', () => {
  const before = { title: 'a', record: { fields: { id: { type: 'uuid' }, name: { type: 'string', required: true } } }, gone: 1 };
  const after = { title: 'a', record: { fields: { id: { type: 'uuid' }, name: { type: 'text', required: true }, phone: { type: 'string', title: 'Phone' } } }, extra: [1] };
  assert.deepEqual(jsonChanges(before, after), [
    { path: '/extra', op: 'add' },
    { path: '/gone', op: 'remove' },
    { path: '/record/fields/name/type', op: 'change' },
    { path: '/record/fields/phone', op: 'add' },
  ]);
  assert.deepEqual(jsonChanges({ a: 1 }, { a: 1 }), []);
  assert.deepEqual(jsonChanges({ a: 1 }, [1]), [{ path: '', op: 'change' }]);
  assert.deepEqual(jsonChanges({ 'a/b': 1, 'c~d': 1 }, { 'a/b': 2, 'c~d': 2 }), [{ path: '/a~1b', op: 'change' }, { path: '/c~0d', op: 'change' }]);
});

void test('jsonChanges on lists: one item out or in shifts nothing after it', () => {
  assert.deepEqual(jsonChanges({ l: ['a', 'b', 'c', 'd'] }, { l: ['a', 'c', 'd'] }), [{ path: '/l/1', op: 'remove' }]);
  assert.deepEqual(jsonChanges({ l: ['a', 'b', 'c'] }, { l: ['a', 'x', 'b', 'c'] }), [{ path: '/l/1', op: 'add' }]);
  assert.deepEqual(jsonChanges({ l: [] }, { l: [{ id: 1 }] }), [{ path: '/l/0', op: 'add' }]);
  assert.deepEqual(jsonChanges({ l: [{ id: 1, v: 1 }, { id: 2, v: 1 }] }, { l: [{ id: 1, v: 1 }, { id: 2, v: 2 }, { id: 3, v: 1 }] }), [
    { path: '/l/1/v', op: 'change' },
    { path: '/l/2', op: 'add' },
  ]);
  assert.deepEqual(jsonChanges({ l: ['a', 'b'] }, { l: ['b', 'a'] }), [{ path: '/l/0', op: 'change' }, { path: '/l/1', op: 'change' }]);
});

void test('diffModules: a file that appears, disappears or differs; a file with the same content in another key order is not a change', () => {
  const diff = diffModules(
    { 'a.defs.ts': { x: 1 }, 'b.defs.ts': { x: 1, y: 2 }, 'c.defs.ts': { x: 1 } },
    { 'a.defs.ts': { x: 2 }, 'b.defs.ts': { y: 2, x: 1 }, 'd.defs.ts': { x: 1 } },
  );
  assert.deepEqual(diff, [
    { file: 'a.defs.ts', status: 'modified', changes: [{ path: '/x', op: 'change' }] },
    { file: 'c.defs.ts', status: 'removed', changes: [] },
    { file: 'd.defs.ts', status: 'added', changes: [] },
  ]);
});

void test('fileMatches and jsonPathExists: a star is one name or one segment', () => {
  assert.equal(fileMatches('ontology/*.defs.ts', 'ontology/Vistoria.defs.ts'), true);
  assert.equal(fileMatches('ontology/*.defs.ts', 'ontology/sub/Vistoria.defs.ts'), false);
  assert.equal(fileMatches('ontology/*.defs.ts', 'ontologyX/Vistoria.defs.ts'), false);
  assert.equal(fileMatches('rules.defs.ts', 'rulesXdefs.ts'), false);
  const root = { record: { fields: { a: { type: 'x' }, b: {} } }, list: [{ id: 1 }] };
  assert.equal(jsonPathExists(root, '/record/fields/*/type'), true);
  assert.equal(jsonPathExists(root, '/record/fields/*/missing'), false);
  assert.equal(jsonPathExists(root, '/list/0/id'), true);
  assert.equal(jsonPathExists(root, '/list/1'), false);
  assert.equal(jsonPathExists(root, ''), true);
});

const MATCHER: DiffMatcher = {
  files: [
    { file: 'ontology/Contrato.defs.ts', status: 'modified', paths: [
      { path: '/record/fields/details/fields/*', new: true, exact: true, group: 'field' },
      { path: '/record/fields/*', new: true, exact: true, group: 'field' },
      { path: '/rules', ops: ['add'], optional: true },
    ] },
    { file: 'ontology/*.defs.ts', status: 'added' },
    { file: 'ontology/index.defs.ts', status: 'modified', paths: [{ path: '/entities', ops: ['add'] }] },
    { file: 'journeys/old.defs.ts', status: 'removed', optional: true },
  ],
};

const GOOD_DIFF: DiffFile[] = [
  modified('ontology/Contrato.defs.ts', ['/record/fields/details/fields/phone', 'add']),
  { file: 'ontology/Visit.defs.ts', status: 'added', changes: [] },
  modified('ontology/index.defs.ts', ['/entities/4', 'add']),
];

void test('matchDiff accepts what the matcher allows', () => {
  assert.deepEqual(matchDiff(MATCHER, GOOD_DIFF), { ok: true, violations: [] });
  const withOptional = [...GOOD_DIFF, { file: 'journeys/old.defs.ts', status: 'removed' as const, changes: [] }];
  assert.equal(matchDiff(MATCHER, withOptional).ok, true);
  const withOptionalPath = [modified('ontology/Contrato.defs.ts', ['/record/fields/phone', 'add'], ['/rules/2', 'add']), ...GOOD_DIFF.slice(1)];
  assert.equal(matchDiff(MATCHER, withOptionalPath).ok, true, 'the other member of the group, and an optional path');
});

void test('matchDiff refuses a file that is not in the matcher', () => {
  const result = matchDiff(MATCHER, [...GOOD_DIFF, modified('access.defs.ts', ['/grants/0', 'add'])]);
  assert.equal(result.ok, false);
  assert.deepEqual(result.violations, ['access.defs.ts: modified file is not allowed']);
});

void test('matchDiff refuses a file with the wrong status and a rule that takes more files than it may', () => {
  const removed = matchDiff(MATCHER, [...GOOD_DIFF, { file: 'ontology/Contrato.defs.ts', status: 'removed', changes: [] }]);
  assert.ok(removed.violations.includes('ontology/Contrato.defs.ts: removed is not allowed (allowed: modified, added)'), removed.violations.join('\n'));
  const two = matchDiff(MATCHER, [...GOOD_DIFF, { file: 'ontology/Other.defs.ts', status: 'added', changes: [] }]);
  assert.equal(two.ok, false);
  assert.ok(two.violations.some(line => line.startsWith('ontology/Other.defs.ts: added ontology/*.defs.ts takes at most 1')), two.violations.join('\n'));
  assert.equal(matchDiff({ files: [{ ...MATCHER.files[1], max: 2 }] }, [GOOD_DIFF[1], { file: 'ontology/Other.defs.ts', status: 'added', changes: [] }]).ok, true);
});

void test('matchDiff refuses a path outside the allowed ones, an op that is not allowed, and a change under a new key sibling', () => {
  const extraPath = matchDiff(MATCHER, [modified('ontology/Contrato.defs.ts', ['/record/fields/details/fields/phone', 'add'], ['/title', 'change']), ...GOOD_DIFF.slice(1)]);
  assert.deepEqual(extraPath.violations, ['ontology/Contrato.defs.ts: change /title is not allowed']);
  const removedField = matchDiff(MATCHER, [modified('ontology/Contrato.defs.ts', ['/record/fields/details/fields/phone', 'add'], ['/rules/0', 'remove']), ...GOOD_DIFF.slice(1)]);
  assert.deepEqual(removedField.violations, ['ontology/Contrato.defs.ts: remove /rules/0 is not allowed'], 'rules may only grow');
  const deeper = matchDiff(MATCHER, [modified('ontology/Contrato.defs.ts', ['/record/fields/status/filledBy', 'add']), ...GOOD_DIFF.slice(1)]);
  assert.equal(deeper.ok, false, 'an exact rule is not a prefix: a key added inside an existing field is not a new field');
  const changedField = matchDiff(MATCHER, [modified('ontology/Contrato.defs.ts', ['/record/fields/details/fields/phone', 'add'], ['/record/fields/id/type', 'change']), ...GOOD_DIFF.slice(1)]);
  assert.equal(changedField.ok, false);
});

void test('matchDiff: the prefix is by segment, so /rules does not accept /rulesX', () => {
  const matcher: DiffMatcher = { files: [{ file: 'a.defs.ts', status: 'modified', paths: [{ path: '/rules', ops: ['add'] }] }] };
  assert.equal(matchDiff(matcher, [modified('a.defs.ts', ['/rules/3', 'add'])]).ok, true);
  assert.equal(matchDiff(matcher, [modified('a.defs.ts', ['/rulesX', 'add'])]).ok, false);
  assert.equal(matchDiff(matcher, [modified('a.defs.ts', ['/rules', 'add'])]).ok, true, 'the key itself');
});

void test('matchDiff refuses a result that leaves out a required file, a required path or a whole group', () => {
  const noIndex = matchDiff(MATCHER, GOOD_DIFF.slice(0, 2));
  assert.deepEqual(noIndex.violations, ['modified ontology/index.defs.ts: required and missing']);
  const noAdded = matchDiff(MATCHER, [GOOD_DIFF[0], GOOD_DIFF[2]]);
  assert.deepEqual(noAdded.violations, ['added ontology/*.defs.ts: required and missing']);
  const noField = matchDiff(MATCHER, [modified('ontology/Contrato.defs.ts', ['/rules/2', 'add']), ...GOOD_DIFF.slice(1)]);
  assert.deepEqual(noField.violations, ['ontology/Contrato.defs.ts: none of the paths of group field changed (/record/fields/details/fields/*, /record/fields/*)']);
  const empty = matchDiff({ files: [{ file: 'a.defs.ts', status: 'modified', paths: [{ path: '/x', ops: ['change'] }] }] }, [modified('a.defs.ts', ['/y', 'change'])]);
  assert.deepEqual(empty.violations, ['a.defs.ts: change /y is not allowed', 'a.defs.ts: /x is required and was not changed']);
  assert.equal(matchDiff(MATCHER, []).ok, false);
});

void test('matchDiff: a file group asks for one of its files, and a modified file with no paths allows no change', () => {
  const matcher: DiffMatcher = { files: [
    { file: 'a.defs.ts', status: 'modified', group: 'cite', paths: [{ path: '/rules', ops: ['add'] }] },
    { file: 'b.defs.ts', status: 'modified', group: 'cite', paths: [{ path: '/rules', ops: ['add'] }] },
  ] };
  assert.equal(matchDiff(matcher, [modified('b.defs.ts', ['/rules/1', 'add'])]).ok, true);
  assert.deepEqual(matchDiff(matcher, []).violations, ['none of the files of group cite changed (modified a.defs.ts; modified b.defs.ts)']);
  const bare: DiffMatcher = { files: [{ file: 'a.defs.ts', status: 'modified' }] };
  assert.deepEqual(matchDiff(bare, [modified('a.defs.ts', ['/x', 'change'])]).violations, ['a.defs.ts: change /x is not allowed']);
});
