/// <mls fileReference="_102035_/l2/solution/plan/files.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import * as fs from '/_102035_/l2/solution/fs.js';
import * as plan from '/_102035_/l2/solution/plan/files.js';
import {
  BACKEND_PLAN_SCHEMA_VERSION,
  FRONTEND_PLAN_SCHEMA_VERSION,
  type FrontendPlanFile,
  type TobeBackendFile,
  type TobeFrontendFile,
} from '/_102035_/l2/solution/plan/types.js';

const PROJECT = 109999;
const MODULE = 'townLibrary';

interface StorFile {
  project: number;
  level: number;
  folder: string;
  shortName: string;
  extension: string;
  status: string;
  content: string;
  getValueInfo: () => Promise<{ content: string }>;
  getContent: () => Promise<string>;
}

type Info = Pick<StorFile, 'project' | 'level' | 'folder' | 'shortName' | 'extension'>;

const keyOf = (info: Info): string => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;

const files: Record<string, StorFile> = {};
const deleted: string[] = [];

function storFile(info: Info, content: string): StorFile {
  const file: StorFile = {
    ...info,
    status: 'changed',
    content,
    getValueInfo: async () => ({ content: file.content }),
    getContent: async () => file.content,
  };
  files[keyOf(info)] = file;
  return file;
}

(globalThis as unknown as { mls: unknown }).mls = {
  actualProject: PROJECT,
  events: { addEventListener() {}, removeEventListener() {}, dispatch() {}, fireFileAction() {} },
  stor: {
    files,
    getKeyToFile: keyOf,
    addOrUpdateFile: async (info: Info) => storFile(info, ''),
    localStor: {
      setContent: async (file: StorFile, value: { content: string }) => {
        file.content = value.content;
      },
      deleteFile: async (file: StorFile) => {
        deleted.push(`${file.folder}/${file.shortName}${file.extension}`);
        delete files[keyOf(file)];
      },
    },
  },
};

function reset(): void {
  for (const key of Object.keys(files)) delete files[key];
  deleted.length = 0;
  fs.setModuleRoot(MODULE, null);
}

const has = (path: string): boolean => Object.keys(files).includes(`${PROJECT}_4_${path}`);

function put(shortName: string, content: string, folder = MODULE): void {
  storFile({ project: PROJECT, level: 4, folder, shortName, extension: '.json' }, content);
}

function page(pageId: string) {
  return {
    pageId,
    label: pageId,
    description: 'A page.',
    icon: 'book',
    actors: ['librarian'],
    shows: [],
    does: [],
    help: [],
    contract: `l2/${MODULE}/web/contracts/${pageId}.defs.ts`,
  };
}

function tobeFrontend(): TobeFrontendFile {
  return {
    schemaVersion: FRONTEND_PLAN_SCHEMA_VERSION,
    moduleName: MODULE,
    frontend: 'web',
    pages: [{ ...page('loans'), mark: 'new' }, { ...page('books'), mark: 'new' }],
    withoutScreen: [{ from: 'Book.delete', why: 'Kept on record.' }],
  };
}

function tobeBackend(): TobeBackendFile {
  return {
    schemaVersion: BACKEND_PLAN_SCHEMA_VERSION,
    moduleName: MODULE,
    answers: [{ answerId: 'web.loans.lend', kind: 'do', answer: 'can', basis: [], does: 'Lends.', refuses: [], reads: [], writes: ['Loan'], mark: 'new' }],
    tables: [{ entity: 'Loan', mark: 'new' }],
  };
}

void test('each of the four files goes and comes back as written', async () => {
  reset();
  const ready: FrontendPlanFile = { ...tobeFrontend(), pages: [page('loans')] };
  await plan.writeFrontendPlan(ready);
  await plan.writeTobeFrontendPlan(tobeFrontend());
  await plan.writeBackendPlan({ schemaVersion: BACKEND_PLAN_SCHEMA_VERSION, moduleName: MODULE, answers: [], tables: [{ entity: 'Loan' }] });
  await plan.writeTobeBackendPlan(tobeBackend());

  assert.deepEqual(await plan.readFrontendPlan(MODULE), ready);
  assert.deepEqual(await plan.readTobeFrontendPlan(MODULE), tobeFrontend());
  assert.deepEqual((await plan.readBackendPlan(MODULE))?.tables, [{ entity: 'Loan' }]);
  assert.deepEqual(await plan.readTobeBackendPlan(MODULE), tobeBackend());
  for (const name of ['frontend', 'tobe_frontend', 'backend', 'tobe_backend']) assert.equal(has(`${MODULE}/${name}.json`), true);
});

void test('a file that is not there is null; one that cannot be read is an error with its name', async () => {
  reset();
  assert.equal(await plan.readTobeFrontendPlan(MODULE), null);
  const broken: [string, RegExp][] = [
    ['', /cannot read l4\/townLibrary\/tobe_frontend\.json/],
    ['{ "pages": [', /tobe_frontend\.json/],
    ['{}', /schemaVersion/],
    [JSON.stringify({ ...tobeFrontend(), pages: {} }), /'pages' is not a list/],
    [JSON.stringify({ ...tobeFrontend(), pages: [page('loans')] }), /'loans' has no valid mark/],
    [JSON.stringify({ ...tobeFrontend(), pages: [{ mark: 'new' }] }), /without 'pageId'/],
  ];
  for (const [content, expected] of broken) {
    put('tobe_frontend', content);
    await assert.rejects(plan.readTobeFrontendPlan(MODULE), expected);
  }
});

void test('a tobe with no items is deleted, the ready file is not', async () => {
  reset();
  await plan.writeTobeBackendPlan({ ...tobeBackend(), answers: [], tables: [] });
  assert.deepEqual(Object.keys(files), []);
  await plan.writeFrontendPlan({ ...tobeFrontend(), pages: [] });
  await plan.writeTobeFrontendPlan(tobeFrontend());
  await plan.writeTobeFrontendPlan({ ...tobeFrontend(), pages: [] });
  assert.equal(has(`${MODULE}/tobe_frontend.json`), false);
  await plan.writeTobeBackendPlan({ ...tobeBackend(), answers: [] });
  assert.equal(has(`${MODULE}/tobe_backend.json`), true);
  await plan.writeTobeBackendPlan({ ...tobeBackend(), answers: [], tables: [] });
  assert.equal(has(`${MODULE}/tobe_backend.json`), false);
  assert.deepEqual(deleted, [`${MODULE}/tobe_frontend.json`, `${MODULE}/tobe_backend.json`]);
  assert.equal(has(`${MODULE}/frontend.json`), true);
});

const why = [{ from: 'Book.delete', why: 'Kept on record.' }];
const onlyPlan = (order: string[], withoutScreen = why): TobeFrontendFile =>
  ({ ...tobeFrontend(), pages: [], withoutScreen, order });

void test('with no screen to generate, a new menu order or withoutScreen goes straight to the ready file', async () => {
  reset();
  await plan.writeFrontendPlan({ ...tobeFrontend(), pages: [page('loans'), page('books')], withoutScreen: why });
  const ready = files[`${PROJECT}_4_${MODULE}/frontend.json`];
  const before = ready.content;
  await plan.writeTobeFrontendPlan(onlyPlan(['loans', 'books']));
  assert.equal(ready.content, before);

  await plan.writeTobeFrontendPlan(onlyPlan(['books', 'loans']));
  assert.deepEqual((await plan.readFrontendPlan(MODULE))?.pages, [page('books'), page('loans')]);

  const other = [{ from: 'Book.delete', why: 'A new reason.' }];
  await plan.writeTobeFrontendPlan(onlyPlan(['books', 'loans'], other));
  assert.deepEqual((await plan.readFrontendPlan(MODULE))?.withoutScreen, other);
  assert.equal(has(`${MODULE}/tobe_frontend.json`), false);
});

void test('a plan with no screen and no ready file is an error, not a silent loss', async () => {
  reset();
  await assert.rejects(plan.writeTobeFrontendPlan(onlyPlan([])), /no screen and there is no l4\/townLibrary\/frontend\.json/);
  assert.deepEqual(Object.keys(files), []);
});

void test('notes go to the ready file with a moved page, and with a plan that has no screen', async () => {
  reset();
  const note = (subject: string) => ({ subject, l4Names: [], l4Says: 'Nothing.', decided: 'Kept.', ifWrong: 'Little.', l4ShouldSay: 'More.', importance: 'could' as const });
  await plan.writeTobeFrontendPlan({ ...tobeFrontend(), notes: [note('first')] });
  await plan.movePlanItemToReady(MODULE, { list: 'pages', id: 'loans' });
  assert.deepEqual((await plan.readFrontendPlan(MODULE))?.notes, [note('first')]);
  await plan.movePlanItemToReady(MODULE, { list: 'pages', id: 'books' });
  assert.deepEqual((await plan.readFrontendPlan(MODULE))?.notes, [note('first')]);

  await plan.writeTobeFrontendPlan({ ...onlyPlan(['books', 'loans']), notes: [note('later')] });
  assert.deepEqual((await plan.readFrontendPlan(MODULE))?.notes, [note('later')]);
});

void test('the planned menu order holds in the ready file, also for a new page', async () => {
  reset();
  await plan.writeFrontendPlan({ ...tobeFrontend(), pages: [page('books')] });
  await plan.writeTobeFrontendPlan({ ...tobeFrontend(), pages: [{ ...page('loans'), mark: 'new' }], order: ['loans', 'books'] });
  await plan.movePlanItemToReady(MODULE, { list: 'pages', id: 'loans' });
  assert.deepEqual((await plan.readFrontendPlan(MODULE))?.pages, [page('loans'), page('books')]);

  put('tobe_frontend', JSON.stringify({ ...tobeFrontend(), order: 'loans' }));
  await assert.rejects(plan.readTobeFrontendPlan(MODULE), /'order' is not a list/);
});

void test('a /candidate root is respected', async () => {
  reset();
  const root = `${MODULE}/candidate`;
  fs.setModuleRoot(MODULE, root);
  await plan.writeTobeFrontendPlan(tobeFrontend());
  assert.equal(has(`${root}/tobe_frontend.json`), true);
  assert.equal(has(`${MODULE}/tobe_frontend.json`), false);
  assert.equal(plan.usesL4Files(MODULE), true);
  fs.setModuleRoot(MODULE, null);
  assert.equal(await plan.readTobeFrontendPlan(MODULE), null);
});

void test('usesL4Files: any of the four, or no menu in the pool', () => {
  reset();
  assert.equal(plan.usesL4Files(MODULE), true);
  put('menu', '{}', `${MODULE}/pool/l2/web`);
  assert.equal(plan.usesL4Files(MODULE), false);
  for (const name of ['frontend', 'tobe_frontend', 'backend', 'tobe_backend']) {
    put(name, '{}');
    assert.equal(plan.usesL4Files(MODULE), true, name);
    files[`${PROJECT}_4_${MODULE}/${name}.json`].status = 'deleted';
    assert.equal(plan.usesL4Files(MODULE), false, name);
  }
});

void test('moving a page takes it to the ready file, without mark or blocked', async () => {
  reset();
  await plan.writeTobeFrontendPlan(tobeFrontend());
  await plan.blockPlanItem(MODULE, { list: 'pages', id: 'loans' }, 'first try failed');
  await plan.movePlanItemToReady(MODULE, { list: 'pages', id: 'loans' });

  const ready = await plan.readFrontendPlan(MODULE);
  assert.deepEqual(ready?.pages, [page('loans')]);
  assert.deepEqual(ready?.withoutScreen, tobeFrontend().withoutScreen);
  assert.deepEqual((await plan.readTobeFrontendPlan(MODULE))?.pages, [{ ...page('books'), mark: 'new' }]);

  await plan.movePlanItemToReady(MODULE, { list: 'pages', id: 'books' });
  assert.deepEqual((await plan.readFrontendPlan(MODULE))?.pages, [page('loans'), page('books')]);
  assert.equal(await plan.readTobeFrontendPlan(MODULE), null);
});

void test('a removal takes the item out of the ready file', async () => {
  reset();
  await plan.writeFrontendPlan({ ...tobeFrontend(), pages: [page('loans'), page('books')] });
  await plan.writeTobeFrontendPlan({ ...tobeFrontend(), pages: [{ pageId: 'loans', mark: 'remove', why: 'Gone.' }] });
  await plan.movePlanItemToReady(MODULE, { list: 'pages', id: 'loans' });
  assert.deepEqual((await plan.readFrontendPlan(MODULE))?.pages, [page('books')]);
  assert.equal(await plan.readTobeFrontendPlan(MODULE), null);
});

void test('answers and tables move one at a time', async () => {
  reset();
  await plan.writeTobeBackendPlan(tobeBackend());
  await plan.movePlanItemToReady(MODULE, { list: 'answers', id: 'web.loans.lend' });
  assert.deepEqual((await plan.readBackendPlan(MODULE))?.answers.map(row => row.answerId), ['web.loans.lend']);
  assert.equal(JSON.stringify(await plan.readBackendPlan(MODULE)).includes('"mark"'), false);
  assert.deepEqual((await plan.readTobeBackendPlan(MODULE))?.answers, []);
  await plan.movePlanItemToReady(MODULE, { list: 'tables', id: 'Loan' });
  assert.deepEqual((await plan.readBackendPlan(MODULE))?.tables, [{ entity: 'Loan' }]);
  assert.equal(await plan.readTobeBackendPlan(MODULE), null);
});

void test('blocked keeps the item pending with the reason; what is not pending is named', async () => {
  reset();
  await plan.writeTobeBackendPlan(tobeBackend());
  await plan.blockPlanItem(MODULE, { list: 'tables', id: 'Loan' }, ' no column type ');
  assert.deepEqual((await plan.readTobeBackendPlan(MODULE))?.tables, [{ entity: 'Loan', mark: 'new', blocked: 'no column type' }]);
  await assert.rejects(plan.blockPlanItem(MODULE, { list: 'tables', id: 'Loan' }, '  '), /needs a reason/);
  await assert.rejects(plan.blockPlanItem(MODULE, { list: 'answers', id: 'web.x.y' }, 'r'), /'web\.x\.y' is not pending/);
  await assert.rejects(plan.movePlanItemToReady(MODULE, { list: 'pages', id: 'loans' }), /not pending in l4\/townLibrary\/tobe_frontend\.json/);
  assert.equal(await plan.readBackendPlan(MODULE), null);
});

void test('the why of a mark is read back in the tobe and does not enter the ready file', async () => {
  reset();
  await plan.writeTobeFrontendPlan({ ...tobeFrontend(), pages: [{ ...page('loans'), mark: 'change', why: 'changed rule:oneLoan' }] });
  assert.equal(((await plan.readTobeFrontendPlan(MODULE))?.pages[0] as { why?: string }).why, 'changed rule:oneLoan');
  await plan.movePlanItemToReady(MODULE, { list: 'pages', id: 'loans' });
  assert.deepEqual((await plan.readFrontendPlan(MODULE))?.pages, [page('loans')]);
});
