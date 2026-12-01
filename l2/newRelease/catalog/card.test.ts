/// <mls fileReference="_102035_/l2/newRelease/catalog/card.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { buildCatalogCard, catalogCardInputFromL4, type CatalogCardInput } from '/_102035_/l2/newRelease/catalog/card.js';

const BASE: CatalogCardInput = {
  moduleName: 'fieldDesk',
  title: 'Field desk',
  description: 'Tracks visits. Later sentences stay in the description.',
  productLanguages: ['en', 'pt-BR'],
  authorLanguage: 'pt-BR',
  dependencies: ['billing'],
  l4SchemaVersion: '2026-09-10-ns5',
};

test('defaults fill the card and category is the only gap', () => {
  const built = buildCatalogCard(BASE);
  assert.deepEqual(built.missing, ['category']);
  assert.equal(built.card.category, undefined);
  assert.equal(built.card.slug, 'field-desk');
  assert.equal(built.card.title, 'Field desk');
  assert.equal(built.card.description, BASE.description);
  assert.equal(built.card.summary, 'Tracks visits.');
  assert.deepEqual(built.card.languages, ['en', 'pt-BR']);
  assert.equal(built.card.sourceLanguage, 'pt-BR');
  assert.deepEqual(built.card.dependencies, ['billing']);
  assert.equal(built.card.l4SchemaVersion, '2026-09-10-ns5');
  assert.deepEqual(built.card.countries, ['INTL']);
  assert.deepEqual(built.card.keywords, []);
});

test('card.json wins field by field and a chosen category clears the gap', () => {
  const built = buildCatalogCard({
    ...BASE,
    card: {
      slug: 'desk',
      title: 'Desk',
      category: 'operations',
      keywords: ['visit'],
    },
  });
  assert.deepEqual(built.missing, []);
  assert.equal(built.card.slug, 'desk');
  assert.equal(built.card.title, 'Desk');
  assert.equal(built.card.category, 'operations');
  assert.deepEqual(built.card.keywords, ['visit']);
  assert.equal(built.card.description, BASE.description);
  assert.equal(built.card.summary, 'Tracks visits.');
  assert.deepEqual(built.card.countries, ['INTL']);
  assert.equal(built.card.sourceLanguage, 'pt-BR');
});

function defsFile(exportName: string, typeNames: string, satisfies: string, body: string): string {
  return `/// <mls fileReference="_102047_/l4/sample/${exportName}.defs.ts" enhancement="_blank"/>\n\n`
    + `import type { ${typeNames} } from '/_102035_/l2/solution/types.js';\n\n`
    + `export const ${exportName} = {\n${body}\n} as const satisfies ${satisfies};\n\n`
    + `export default ${exportName};\n`;
}

function moduleDefs(body: string): string {
  return defsFile('sampleModule', 'Ns5ModuleArtifact, Ns5Readonly', 'Ns5Readonly<Ns5ModuleArtifact>', body);
}

function integrationDefs(body: string): string {
  return defsFile('sampleIntegration', 'Ns5IntegrationArtifact, Ns5Readonly', 'Ns5Readonly<Ns5IntegrationArtifact>', body);
}

test('reads description when the module has one, and sourcePrompt when it does not', () => {
  const shared = `
    "moduleName": "fieldDesk",
    "title": "Field desk",
    "productLanguages": ["en", "pt-BR"],
    "defaultLanguage": "en",
    "schemaVersion": "2026-09-10-ns5",
    "sourcePrompt": "He said \\"hi\\" and it's { ok }."`;
  const withDescription = catalogCardInputFromL4([
    { relativePath: 'module.defs.ts', content: moduleDefs(`${shared},\n    "description": "The written description.",\n    "userLanguage": "pt-BR"`) },
    { relativePath: 'pipeline/module.defs.ts', content: moduleDefs(`"moduleName": "other", "title": "Other", "description": "Ignored."`) },
  ]);
  assert.equal(withDescription.description, 'The written description.');
  assert.equal(withDescription.title, 'Field desk');
  assert.equal(withDescription.moduleName, 'fieldDesk');
  assert.deepEqual(withDescription.productLanguages, ['en', 'pt-BR']);
  assert.equal(withDescription.authorLanguage, 'pt-BR');
  assert.equal(withDescription.l4SchemaVersion, '2026-09-10-ns5');
  assert.deepEqual(withDescription.dependencies, []);

  const fromPrompt = catalogCardInputFromL4([
    { relativePath: 'l4/fieldDesk/module.defs.ts', content: moduleDefs(shared) },
  ]);
  assert.equal(fromPrompt.description, `He said "hi" and it's { ok }.`);
  assert.equal(fromPrompt.authorLanguage, 'en');
});

test('dependencies come from connections, plugins and external systems, once and sorted', () => {
  const integration = integrationDefs(`
    "connections": [{ "connectionId": "telegram" }, { "connectionId": "cm" }, { "connectionId": "cm" }],
    "plugins": [{ "pluginId": "stripe" }],
    "externalSystems": [{ "id": "telegram" }, { "id": "billing" }]`);
  const input = catalogCardInputFromL4([
    { relativePath: 'module.defs.ts', content: moduleDefs(`"moduleName": "fieldDesk", "title": "Field", "sourcePrompt": "Hi."`) },
    { relativePath: 'integration.defs.ts', content: integration },
    { relativePath: 'pipeline/integration.defs.ts', content: `export const hidden = { "connections": [{ "connectionId": "secret" }] };` },
  ]);
  assert.deepEqual(input.dependencies, ['billing', 'cm', 'stripe', 'telegram']);
});

test('a long prompt is cut to 8000 and an invalid slug is missing', () => {
  const prompt = 'a'.repeat(9000);
  const input = catalogCardInputFromL4([
    {
      relativePath: 'module.defs.ts',
      content: moduleDefs(`"moduleName": "A", "title": "${'t'.repeat(250)}", "sourcePrompt": "${prompt}"`),
    },
  ]);
  const built = buildCatalogCard(input);
  assert.equal(input.description.length, 9000);
  assert.equal(built.card.description.length, 8000);
  assert.equal(built.card.description, 'a'.repeat(8000));
  assert.equal(built.card.summary.length, 500);
  assert.equal(built.card.title.length, 200);
  assert.deepEqual(built.missing, ['category', 'slug']);
});
