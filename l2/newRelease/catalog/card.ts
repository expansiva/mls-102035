/// <mls fileReference="_102035_/l2/newRelease/catalog/card.ts" enhancement="_blank"/>

import { extractNs4ClassicJsonObject } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';

export const CATALOG_CATEGORIES = [
  'communication',
  'finance',
  'sales',
  'operations',
  'people',
  'content',
  'integration',
  'other',
] as const;

export type CatalogCategory = (typeof CATALOG_CATEGORIES)[number];

export const CATALOG_DEFS_PATH = 'catalog.defs.ts';
const CATALOG_SCHEMA_VERSION = '2026-12-02-l4-catalog-v1';

/** Editable fields. Legacy cards may supply only a subset. */
export interface CatalogCardOverride {
  title?: string;
  summary?: string;
  description?: string;
  keywords?: string[];
  category?: CatalogCategory;
  countries?: string[];
  languages?: string[];
}

export interface CatalogCardInput {
  moduleName: string;
  title: string;
  description: string;
  productLanguages: string[];
  authorLanguage: string;
  dependencies: string[];
  l4SchemaVersion: string;
  card?: CatalogCardOverride | null;
}

export interface CatalogCard {
  slug: string;
  title: string;
  summary: string;
  description: string;
  keywords: string[];
  category?: CatalogCategory;
  countries: string[];
  languages: string[];
  sourceLanguage: string;
  dependencies: string[];
  l4SchemaVersion: string;
}

export interface CatalogCardResult {
  card: CatalogCard;
  /** `category` when nobody chose one, and `slug` when it is outside 2–64 of `a-z0-9-`. */
  missing: Array<'category' | 'slug'>;
}

const TITLE_MAX = 200;
const SUMMARY_MAX = 500;
const DESCRIPTION_MAX = 8000;
const SLUG_OK = /^[a-z0-9-]{2,64}$/;

export interface CatalogCardL4File {
  relativePath: string;
  content: string;
}

/** Reads the packed L4 files. `pipeline/`, `pool/` and `tobe/` are ignored. */
export function catalogCardInputFromL4(files: readonly CatalogCardL4File[]): Omit<CatalogCardInput, 'card'> {
  const moduleText = findDefs(files, 'module.defs.ts');
  if (moduleText === undefined) throw new Error('Catalog card needs module.defs.ts.');
  const moduleDef = readObject(moduleText, 'module.defs.ts');
  const description = stringField(moduleDef, 'description') || stringField(moduleDef, 'sourcePrompt');
  const integrationText = findDefs(files, 'integration.defs.ts');
  return {
    moduleName: stringField(moduleDef, 'moduleName'),
    title: stringField(moduleDef, 'title'),
    description,
    productLanguages: stringList(moduleDef.productLanguages),
    authorLanguage: stringField(moduleDef, 'userLanguage') || stringField(moduleDef, 'defaultLanguage'),
    dependencies: integrationText === undefined ? [] : dependenciesFrom(readObject(integrationText, 'integration.defs.ts')),
    l4SchemaVersion: stringField(moduleDef, 'schemaVersion'),
  };
}

export function buildCatalogCard(input: CatalogCardInput): CatalogCardResult {
  const card = input.card ?? {};
  const description = cut(pick(card.description, input.description), DESCRIPTION_MAX);
  const category = pickCategory(card.category);
  const slug = slugFromModuleName(input.moduleName);
  const built: CatalogCard = {
    slug,
    title: cut(pick(card.title, input.title), TITLE_MAX),
    summary: cut(pick(card.summary, firstSentence(description)), SUMMARY_MAX),
    description,
    keywords: pick(card.keywords, []),
    countries: pick(card.countries, ['INTL']),
    languages: pick(card.languages, input.productLanguages),
    sourceLanguage: input.authorLanguage,
    dependencies: input.dependencies,
    l4SchemaVersion: input.l4SchemaVersion,
  };
  if (category) built.category = category;
  const missing: Array<'category' | 'slug'> = [];
  if (!category) missing.push('category');
  if (!SLUG_OK.test(slug)) missing.push('slug');
  return { card: built, missing };
}

interface CatalogDefinition extends Required<Omit<CatalogCardOverride, 'category'>> {
  schemaVersion: typeof CATALOG_SCHEMA_VERSION;
  moduleName: string;
  category?: CatalogCategory;
}

export function renderCatalogDefinition(project: number, moduleName: string, card: CatalogCard): string {
  const definition: CatalogDefinition = {
    schemaVersion: CATALOG_SCHEMA_VERSION,
    moduleName,
    title: card.title,
    summary: card.summary,
    description: card.description,
    keywords: card.keywords,
    category: card.category,
    countries: card.countries,
    languages: card.languages,
  };
  return `/// <mls fileReference="_${project}_/l4/${moduleName}/${CATALOG_DEFS_PATH}" enhancement="_blank"/>\n\n`
    + `export const definition = ${JSON.stringify(definition, null, 2)};\n`;
}

export function readCatalogDefinition(content: string, moduleName: string): CatalogCardOverride {
  const definition = readObject(content, CATALOG_DEFS_PATH);
  if (definition.schemaVersion !== CATALOG_SCHEMA_VERSION || definition.moduleName !== moduleName) {
    throw new Error('Catalog card: invalid schema or module name.');
  }
  return {
    title: stringField(definition, 'title'),
    summary: stringField(definition, 'summary'),
    description: stringField(definition, 'description'),
    keywords: stringList(definition.keywords),
    category: pickCategory(definition.category),
    countries: stringList(definition.countries),
    languages: stringList(definition.languages),
  };
}

export function slugFromModuleName(moduleName: string): string {
  return moduleName
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[_\s]+/g, '-')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function firstSentence(text: string): string {
  const trimmed = text.trim();
  const match = trimmed.match(/^.*?[.!?](?=\s|$)/);
  return match ? match[0] : trimmed;
}

function pick<T>(override: T | undefined, fallback: T): T {
  return override === undefined ? fallback : override;
}

function pickCategory(value: unknown): CatalogCategory | undefined {
  return CATALOG_CATEGORIES.find(category => category === value);
}

function cut(text: string, max: number): string {
  return text.length <= max ? text : text.slice(0, max);
}

const SKIPPED_DIR = new Set(['pipeline', 'pool', 'tobe']);

function findDefs(files: readonly CatalogCardL4File[], baseName: string): string | undefined {
  let best: CatalogCardL4File | undefined;
  let bestDepth = Number.POSITIVE_INFINITY;
  for (const file of files) {
    const parts = file.relativePath.replace(/\\/g, '/').split('/').filter(Boolean);
    if (parts.at(-1) !== baseName || parts.some((part) => SKIPPED_DIR.has(part) || part === '..')) continue;
    if (parts.length < bestDepth) {
      best = file;
      bestDepth = parts.length;
    }
  }
  return best?.content;
}

function readObject(content: string, label: string): Record<string, unknown> {
  const json = extractNs4ClassicJsonObject(content);
  if (!json) throw new Error(`Catalog card: ${label} has no object.`);
  return JSON.parse(json) as Record<string, unknown>;
}

function stringField(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  return typeof value === 'string' ? value : '';
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

function dependenciesFrom(integration: Record<string, unknown>): string[] {
  const ids = new Set<string>();
  collect(integration.connections, 'connectionId', ids);
  collect(integration.plugins, 'pluginId', ids);
  collect(integration.externalSystems, 'id', ids);
  return [...ids].sort();
}

function collect(value: unknown, key: string, ids: Set<string>): void {
  if (!Array.isArray(value)) return;
  for (const item of value) {
    if (item && typeof item === 'object' && typeof (item as Record<string, unknown>)[key] === 'string') {
      const id = (item as Record<string, unknown>)[key] as string;
      if (id) ids.add(id);
    }
  }
}
