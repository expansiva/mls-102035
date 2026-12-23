/// <mls fileReference="_102035_/l2/solution/plan/sources.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import * as fs from '/_102035_/l2/solution/fs.js';
import { checkBackendPlan, checkFrontendPlan } from '/_102035_/l2/solution/plan/check.js';
import { readL4PlanSources } from '/_102035_/l2/solution/plan/sources.js';

const PROJECT = 109999;
const MODULE = 'townLibrary';

interface StorFile {
  project: number;
  level: number;
  folder: string;
  shortName: string;
  extension: string;
  status: string;
  getValueInfo: () => Promise<{ content: string }>;
  getContent: () => Promise<string>;
}

type Info = Pick<StorFile, 'project' | 'level' | 'folder' | 'shortName' | 'extension'>;

const keyOf = (info: Info): string => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;

const files: Record<string, StorFile> = {};
const read: string[] = [];

(globalThis as unknown as { mls: unknown }).mls = {
  actualProject: PROJECT,
  events: { addEventListener() {}, removeEventListener() {}, dispatch() {} },
  stor: { files, getKeyToFile: keyOf },
};

function infoOf(path: string, extension: string): Info {
  const slash = path.lastIndexOf('/');
  return { project: PROJECT, level: 4, folder: path.slice(0, slash), shortName: path.slice(slash + 1), extension };
}

/** `path` is relative to `l4/`, without the extension. */
function put(path: string, value: unknown, extension = '.defs.ts', source?: string): void {
  const info = infoOf(path, extension);
  const content = source ?? `export const data = ${JSON.stringify(value, null, 2)} as const;\n`;
  files[keyOf(info)] = {
    ...info,
    status: 'changed',
    getValueInfo: async () => {
      read.push(path);
      return { content };
    },
    getContent: async () => content,
  };
}

function remove(path: string): void {
  delete files[keyOf(infoOf(path, '.defs.ts'))];
}

/** A whole module under `root`, with what is not L4 beside it. */
function writeModule(root: string, title = 'Book'): void {
  for (const key of Object.keys(files)) delete files[key];
  read.length = 0;
  put(`${root}/access`, { actors: [{ actorId: 'librarian' }], grants: [] });
  put(`${root}/rules`, { schemaVersion: '2026-09-16-ns5-rules-v2', rules: { lentBookStays: 'A lent book stays.' } });
  put(`${root}/workflows`, { processes: [] });
  put(`${root}/integration`, { inbound: [], outbound: [{ id: 'bookAdded' }], plugins: [] });
  put(`${root}/journeys/index`, { journeys: [{ journeyId: 'keepBooks' }] });
  put(`${root}/journeys/keepBooks`, {
    journeyId: 'keepBooks',
    group: 'settings',
    tables: [{ entity: 'Book', maintenance: 'CRUD' }],
    business: { actorRef: 'librarian', steps: [{ stepId: 'add', kind: 'act', entity: 'Book' }] },
  });
  put(`${root}/ontology/index`, { schemaVersion: '2026-09-17-ns5-ontology-v3.1', entities: [{ entityId: 'Book' }] });
  put(`${root}/ontology/Book`, {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1',
    entityId: 'Book',
    kind: 'entity',
    title,
    record: { fields: { id: { type: 'uuid', derived: true } } },
    capabilities: { create: 'Adds a book.' },
  });
  put(`${root}/improve`, { suggestions: [] });
  put(`${root}/pool/l2/web/menu`, {}, '.json');
  put(`${root}/pipeline/pipeline`, {}, '.json');
}

const rejects = (expected: RegExp): Promise<void> => assert.rejects(readL4PlanSources(MODULE), expected);

void test('a whole module is read, by its indexes, and only the L4', async () => {
  fs.setModuleRoot(MODULE, null);
  writeModule(MODULE);
  const sources = await readL4PlanSources(MODULE);
  assert.deepEqual(sources.access.actors.map(actor => actor.actorId), ['librarian']);
  assert.deepEqual(sources.journeys.map(journey => journey.journeyId), ['keepBooks']);
  assert.deepEqual(sources.entities.map(entity => entity.entityId), ['Book']);
  assert.deepEqual(sources.integration.outbound.map(row => row.id), ['bookAdded']);
  assert.deepEqual(read.filter(path => /improve|pool|pipeline/.test(path)), []);
  // What was read is what the check takes.
  // The group and the tables of a journey come with it: they ask for the `settings` page.
  assert.deepEqual(checkFrontendPlan({ pages: [], withoutScreen: [] }, sources).map(item => item.where), ['Book.create', 'keepBooks.add', 'pages']);
  assert.deepEqual(checkBackendPlan({ frontend: 'web', pages: [], answers: [] }, sources).map(item => item.where), ['answers[event.bookAdded]']);
});

void test('an entity or a journey cited by the index and not on disk is named', async () => {
  fs.setModuleRoot(MODULE, null);
  writeModule(MODULE);
  remove(`${MODULE}/ontology/Book`);
  await rejects(/cannot read l4\/townLibrary\/ontology\/Book\.defs\.ts/);
  writeModule(MODULE);
  remove(`${MODULE}/journeys/keepBooks`);
  await rejects(/journeys\/keepBooks\.defs\.ts/);
});

void test('a file that is missing, broken or without its list is named, never taken as empty', async () => {
  fs.setModuleRoot(MODULE, null);
  for (const name of ['access', 'rules', 'workflows', 'integration', 'journeys/index', 'ontology/index']) {
    writeModule(MODULE);
    remove(`${MODULE}/${name}`);
    await rejects(new RegExp(`cannot read l4/townLibrary/${name}\\.defs\\.ts`));
  }
  writeModule(MODULE);
  put(`${MODULE}/access`, undefined, '.defs.ts', 'export const data = { "actors": [ as const;\n');
  await rejects(/access\.defs\.ts: it is missing or holds no JSON object/);
  writeModule(MODULE);
  put(`${MODULE}/workflows`, {});
  await rejects(/workflows\.defs\.ts: 'processes' is not a list/);
});

void test('a /candidate root is respected', async () => {
  const root = `${MODULE}/candidate`;
  writeModule(root, 'Candidate book');
  fs.setModuleRoot(MODULE, root);
  assert.deepEqual((await readL4PlanSources(MODULE)).entities.map(entity => entity.title), ['Candidate book']);
  remove(`${root}/rules`);
  await rejects(/cannot read l4\/townLibrary\/candidate\/rules\.defs\.ts/);
  fs.setModuleRoot(MODULE, null);
  await rejects(/cannot read l4\/townLibrary\/[a-z]/);
});
