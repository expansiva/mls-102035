/// <mls fileReference="_102035_/l2/newRelease/catalog/pack.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { decodeStoredZip } from '/_102035_/l2/agentExportSolution/helpers/storedZip.js';
import {
  CATALOG_GENERATION_CHANGE_OPEN,
  CatalogPackRefusal,
  packCatalogModule,
  type CatalogPackFile,
} from '/_102035_/l2/newRelease/catalog/pack.js';

const FILES: CatalogPackFile[] = [
  {
    relativePath: 'module.defs.ts',
    content: '/// <mls fileReference="_102099_/l4/sample/module.defs.ts" enhancement="_blank"/>\nexport {}\n',
  },
  { relativePath: 'rules/keep.defs.ts', content: 'kept\n' },
  { relativePath: 'pipeline/catalog/card.json', content: '{"slug":"no"}\n' },
  { relativePath: 'pipeline/runs/1.json', content: 'history\n' },
  { relativePath: 'pool/l2/web/menu.json', content: 'pool\n' },
  { relativePath: 'tobe/plan/draft.defs.ts', content: 'draft\n' },
  { relativePath: 'notes/pipeline.txt', content: 'name only\n' },
];

test('the pack drops pipeline, pool and tobe and rewrites the project marker', () => {
  const packed = packCatalogModule({
    projectId: 102099,
    moduleName: 'sample',
    files: FILES,
    generationChangeOpen: false,
  });
  const decoded = decodeStoredZip(packed.bytes);
  const paths = decoded.map(file => file.path).sort();
  assert.deepEqual(paths, [
    'l4/sample/module.defs.ts',
    'l4/sample/notes/pipeline.txt',
    'l4/sample/rules/keep.defs.ts',
  ]);
  const text = decoded.map(file => new TextDecoder().decode(file.content)).join('\n');
  assert.equal(text.includes('_{project}_/l4/'), true);
  assert.equal(/_\d+_\/l4\//.test(text), false);
  assert.equal(paths.some(path => /_\d+_\/l4\//.test(path)), false);
});

test('the same input produces the same bytes', () => {
  const input = {
    projectId: 102099,
    moduleName: 'sample',
    files: [...FILES].reverse(),
    generationChangeOpen: false,
  };
  const first = packCatalogModule(input);
  const second = packCatalogModule(input);
  assert.deepEqual(first.bytes, second.bytes);
});

test('only the origin project becomes the marker', () => {
  const packed = packCatalogModule({
    projectId: 102099,
    moduleName: 'sample',
    files: [
      {
        relativePath: 'ontology/index.defs.ts',
        content: [
          '/// <mls fileReference="_102099_/l4/sample/ontology/index.defs.ts" enhancement="_blank"/>',
          '"platformOntology": "/_102034_/l4/ontology/mdm.defs.ts"',
          '"self": "/_102099_/l4/sample/module.defs.ts"',
        ].join('\n'),
      },
    ],
    generationChangeOpen: false,
  });
  const decoded = decodeStoredZip(packed.bytes);
  const text = new TextDecoder().decode(decoded[0].content);
  assert.equal(text.includes('/_102034_/l4/ontology/mdm.defs.ts'), true);
  assert.equal(text.includes('_{project}_/l4/sample/ontology/index.defs.ts'), true);
  assert.equal(text.includes('_{project}_/l4/sample/module.defs.ts'), true);
  assert.equal(text.includes('_102099_/l4/'), false);
  assert.equal(decoded[0].path.includes('_102034_'), false);
});

test('a pack that includes improve keeps business definitions and drops decisions, authors and evidence', () => {
  const packed = packCatalogModule({
    projectId: 102099,
    moduleName: 'sample',
    files: [
      ...FILES,
      {
        relativePath: 'improve.defs.ts',
        content: [
          'status: "selected"',
          'actorId: "ada"',
          'evidenceRefs: ["pipeline/run-1"]',
          'action: "dismissed"',
        ].join('\n'),
      },
    ],
    generationChangeOpen: false,
  });
  const decoded = decodeStoredZip(packed.bytes);
  const paths = decoded.map(file => file.path).sort();
  const text = decoded.map(file => new TextDecoder().decode(file.content)).join('\n');
  assert.deepEqual(paths, [
    'l4/sample/module.defs.ts',
    'l4/sample/notes/pipeline.txt',
    'l4/sample/rules/keep.defs.ts',
  ]);
  assert.equal(text.includes('export {}'), true);
  assert.equal(text.includes('kept'), true);
  assert.equal(text.includes('actorId'), false);
  assert.equal(text.includes('evidenceRefs'), false);
  assert.equal(text.includes('dismissed'), false);
  assert.equal(text.includes('selected'), false);
});

test('an open generation change is refused with its own code', () => {
  assert.throws(
    () => packCatalogModule({
      projectId: 102099,
      moduleName: 'sample',
      files: FILES,
      generationChangeOpen: true,
    }),
    (error: unknown) => {
      assert.ok(error instanceof CatalogPackRefusal);
      assert.equal(error.code, CATALOG_GENERATION_CHANGE_OPEN);
      return true;
    },
  );
});
