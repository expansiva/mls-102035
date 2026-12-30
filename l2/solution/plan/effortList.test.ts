/// <mls fileReference="_102035_/l2/solution/plan/effortList.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import * as fs from '/_102035_/l2/solution/fs.js';
import {
  effortWhy,
  readEffortList,
  readEffortTest,
  readEffortVersion,
  writeEffortList,
} from '/_102035_/l2/solution/plan/effortList.js';
import {
  BACKEND_PLAN_SCHEMA_VERSION,
  FRONTEND_PLAN_SCHEMA_VERSION,
  TOBE_PLAN_SCHEMA_VERSION,
  type PlanEffortList,
} from '/_102035_/l2/solution/plan/types.js';

const PROJECT = 109999;
const MODULE = 'toolClub';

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

function storFile(info: Info, content: string): void {
  const file: StorFile = {
    ...info,
    status: 'changed',
    content,
    getValueInfo: async () => ({ content: file.content }),
    getContent: async () => file.content,
  };
  files[keyOf(info)] = file;
}

(globalThis as unknown as { mls: unknown }).mls = {
  actualProject: PROJECT,
  events: { addEventListener() {}, removeEventListener() {}, dispatch() {}, fireFileAction() {} },
  stor: {
    files,
    getKeyToFile: keyOf,
    addOrUpdateFile: async (info: Info) => { storFile(info, ''); return files[keyOf(info)]; },
    localStor: {
      setContent: async (file: StorFile, value: { content: string }) => { file.content = value.content; },
      deleteFile: async () => {},
    },
  },
};

function put(path: string, content: unknown): void {
  const slash = path.lastIndexOf('/');
  const name = path.slice(slash + 1);
  const dot = name.indexOf('.');
  storFile(
    { project: PROJECT, level: 4, folder: path.slice(0, slash), shortName: name.slice(0, dot), extension: name.slice(dot) },
    typeof content === 'string' ? content : JSON.stringify(content),
  );
}

function reset(): void {
  for (const key of Object.keys(files)) delete files[key];
  fs.setModuleRoot(MODULE, null);
}

const changes = [{ changeId: 'rule:open', op: 'changed' as const, kind: 'rule' as const, entity: 'Tool', source: 'rules.defs.ts' }];

function putVersion(root: string): void {
  put(`${root}/frontend_web.json`, {
    schemaVersion: FRONTEND_PLAN_SCHEMA_VERSION, moduleName: MODULE, frontend: 'web', pages: [], withoutScreen: [],
  });
  put(`${root}/backend.json`, {
    schemaVersion: BACKEND_PLAN_SCHEMA_VERSION, moduleName: MODULE, operations: [], tables: [],
  });
  put(`${root}/tobe_frontend_web.json`, { schemaVersion: TOBE_PLAN_SCHEMA_VERSION, moduleName: MODULE, tasks: [], notes: [] });
  put(`${root}/tobe_backend.json`, { schemaVersion: TOBE_PLAN_SCHEMA_VERSION, moduleName: MODULE, tasks: [], notes: [] });
  put(`${root}/pool/l1/web/l4diff.json`, { items: changes });
}

test('a versão traz os quatro arquivos e o why de todas as mudanças', async () => {
  reset();
  putVersion(MODULE);
  const version = await readEffortVersion(MODULE);
  assert.equal(version.frontend?.frontend, 'web');
  assert.equal(version.backend?.moduleName, MODULE);
  assert.deepEqual(version.tobeFrontend?.tasks, []);
  assert.deepEqual(version.tobeBackend?.tasks, []);
  assert.deepEqual(version.changes, changes);
  assert.equal(effortWhy(version.changes), 'changed rule:open');
});

test('effortTest ausente é null; na versão continua no módulo', async () => {
  reset();
  const root = `${MODULE}/pipeline/changes/c1/revisions/r1/l4`;
  fs.setModuleRoot(MODULE, root);
  putVersion(root);
  assert.equal(await readEffortTest(MODULE), null);
  put(`${MODULE}/tobe/effortTest.json`, { l2: ['page:loans'], l1: [] });
  assert.deepEqual(await readEffortTest(MODULE), { l2: ['page:loans'], l1: [] });
  const version = await readEffortVersion(MODULE);
  assert.equal(version.frontend?.frontend, 'web');
});

test('effortTest ilegível ou sem chave diz qual, no idioma do módulo', async () => {
  reset();
  put(`${MODULE}/module.defs.ts`, 'export const data = { "userLanguage": "pt" } as const;\n');
  put(`${MODULE}/tobe/effortTest.json`, '{');
  await assert.rejects(readEffortTest(MODULE), /não dá para ler l4\/toolClub\/tobe\/effortTest\.json/);
  put(`${MODULE}/tobe/effortTest.json`, { l2: ['page:loans'] });
  await assert.rejects(readEffortTest(MODULE), /falta 'l1' em effortTest\.json/);
});

test('effortList.json só confere a forma', async () => {
  reset();
  const list: PlanEffortList = {
    side: 'l2',
    all: false,
    items: [{ item: 'page:loans', do: 'change', why: 'changed rule:open' }],
    estimate: { usd: 1, minutes: 5 },
    testFile: { path: 'l4/toolClub/tobe/effortTest.json', left: ['page:other'] },
  };
  await writeEffortList(MODULE, list);
  assert.deepEqual(await readEffortList(MODULE, 'l2'), list);
  put(`${MODULE}/pool/l2/effortList.json`, { side: 'l2', all: true, items: [{ item: 'page:loans', do: 'keep', why: '' }] });
  await assert.rejects(readEffortList(MODULE, 'l2'), /no valid 'do'/);
});
