/// <mls fileReference="_102035_/l2/newRelease/catalog/client.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { renderCatalogDefinition } from '/_102035_/l2/newRelease/catalog/card.js';
import test from 'node:test';

import {
  CatalogExportError,
  catalogExport,
  type CatalogExecResponse,
  type CatalogExportDeps,
  type CatalogExportRecord,
  type CatalogModuleSource,
} from '/_102035_/l2/newRelease/catalog/client.js';

const MODULE_DEFS = `/// <mls fileReference="_102047_/l4/sample/sampleModule.defs.ts" enhancement="_blank"/>

import type { Ns5ModuleArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const sampleModule = {
  "moduleName": "fieldDesk",
  "title": "Field desk",
  "description": "Tracks visits.",
  "productLanguages": ["en"],
  "userLanguage": "en",
  "schemaVersion": "2026-09-10-ns5"
} as const satisfies Ns5Readonly<Ns5ModuleArtifact>;

export default sampleModule;
`;

const card = {
  slug: 'ignored',
  title: 'Desk visits',
  summary: 'See all visits.',
  description: 'A description with braces {like this} and accents.',
  keywords: ['desk', 'visits'],
  category: 'operations' as const,
  countries: ['BR'],
  languages: ['pt-BR'],
  sourceLanguage: 'ignored',
  dependencies: ['ignored'],
  l4SchemaVersion: 'ignored',
};
const INTEGRATION = 'export const definition = {"connections": [{"connectionId": "directory"}, {"connectionId": "accounting"}]};';

function source(exports: CatalogExportRecord[] = []): CatalogModuleSource {
  return {
    files: [
      { relativePath: 'module.defs.ts', content: MODULE_DEFS },
      { relativePath: 'integration.defs.ts', content: INTEGRATION },
      { relativePath: 'catalog.defs.ts', content: renderCatalogDefinition(102099, 'fieldDesk', card) },
    ],
    releaseId: 'snap-current',
    generationChangeOpen: false,
    exports,
  };
}

function harness(behavior: (body: Record<string, unknown>) => CatalogExecResponse | 'fail') {
  const posts: Record<string, unknown>[] = [];
  let saved: CatalogExportRecord[] | undefined;
  const deps: CatalogExportDeps = {
    load: async () => source([{
      requestId: 'old',
      status: 'approved',
      exportedAt: '2026-01-01T00:00:00.000Z',
      snapshot: 'abc',
      itemId: 'item-7',
    }]),
    save: async (_project, _moduleName, lines) => {
      saved = lines;
    },
    postExec: async body => {
      posts.push(body);
      const result = behavior(body);
      if (result === 'fail') {
        return { ok: false, status: 422, body: { statusCode: 422, code: 'CATALOG_SLUG_TAKEN', msg: 'slug is taken' } };
      }
      return result;
    },
    now: () => new Date('2026-12-01T15:04:05.000Z'),
    randomUUID: () => '11111111-1111-4111-8111-111111111111',
  };
  return { deps, posts, saved: () => saved };
}

test('an accepted export writes the line and sends the last approved item', async () => {
  const run = harness(() => ({ ok: true, status: 201, body: { statusCode: 201, id: 'req-9', status: 'pending' } }));
  const line = await catalogExport(102099, 'fieldDesk', run.deps);
  const proposed = {
    ...card,
    slug: 'field-desk',
    sourceLanguage: 'en',
    dependencies: { references: ['accounting', 'directory'] },
    l4SchemaVersion: '2026-09-10-ns5',
  };
  assert.deepEqual(line, {
    requestId: 'req-9',
    status: 'pending',
    exportedAt: '2026-12-01T15:04:05.000Z',
    snapshot: createHash('sha256').update(Buffer.from(String(run.posts[0]?.data), 'base64')).digest('hex'),
    releaseId: 'snap-current',
    itemId: 'item-7',
    proposed,
  });
  assert.match(line.snapshot, /^[0-9a-f]{64}$/);
  assert.deepEqual(run.saved()?.at(-1), line);
  assert.equal(run.saved()?.[0]?.releaseId, undefined);
  assert.equal(run.saved()?.[0]?.proposed, undefined);
  const actions = run.posts.map(body => body.action);
  assert.deepEqual(actions, ['setContentsPart', 'catalogExport']);
  const call = run.posts[1]!;
  assert.equal(call.uploadId, '11111111-1111-4111-8111-111111111111');
  assert.equal(call.module, 'fieldDesk');
  assert.equal(call.itemId, 'item-7');
  assert.equal(call.exportedAt, '2026-12-01T15:04:05.000Z');
  assert.deepEqual(call.proposed, proposed);
  const part = run.posts[0]!;
  assert.equal(part.total, 1);
  assert.equal(part.index, 0);
  assert.equal(typeof part.data, 'string');
});

test('a server refusal writes nothing and returns its code and message', async () => {
  const run = harness(body => (body.action === 'catalogExport' ? 'fail' : { ok: true, status: 200, body: { statusCode: 200, msg: 'ok' } }));
  await assert.rejects(
    () => catalogExport(102099, 'fieldDesk', run.deps),
    (error: unknown) => {
      assert.ok(error instanceof CatalogExportError);
      assert.equal(error.code, 'CATALOG_SLUG_TAKEN');
      assert.equal(error.message, 'slug is taken');
      assert.equal(error.statusCode, 422);
      return true;
    },
  );
  assert.equal(run.saved(), undefined);
});

test('a missing catalog definition or category blocks all /exec calls', async () => {
  const run = harness(() => { throw new Error('should not post'); });
  run.deps.load = async () => ({
    ...source(),
    files: [...source().files.filter(file => file.relativePath !== 'catalog.defs.ts'),
      { relativePath: 'pipeline/catalog/card.json', content: '{"category":"other"}' }],
  });
  await assert.rejects(catalogExport(102099, 'fieldDesk', run.deps), {
    code: 'catalog.missing', message: /General tab/,
  });
  run.deps.load = async () => ({
    ...source(),
    files: source().files.map(file => file.relativePath !== 'catalog.defs.ts' ? file : {
      ...file, content: renderCatalogDefinition(102099, 'fieldDesk', { ...card, category: undefined }),
    }),
  });
  await assert.rejects(catalogExport(102099, 'fieldDesk', run.deps), {
    code: 'catalog.missing', message: /category/,
  });
  assert.deepEqual(run.posts, []);
  assert.equal(run.saved(), undefined);
});
