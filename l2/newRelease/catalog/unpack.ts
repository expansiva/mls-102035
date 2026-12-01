/// <mls fileReference="_102035_/l2/newRelease/catalog/unpack.ts" enhancement="_blank"/>

import { decodeStoredZip } from '/_102035_/l2/agentExportSolution/helpers/storedZip.js';

export const CATALOG_UNPACK_INVALID_ZIP = 'CATALOG_UNPACK_INVALID_ZIP';
export const CATALOG_UNPACK_PATH_OUTSIDE = 'CATALOG_UNPACK_PATH_OUTSIDE';
export const CATALOG_UNPACK_MARKER_LEFT = 'CATALOG_UNPACK_MARKER_LEFT';
export const CATALOG_UNPACK_INVALID_NAME = 'CATALOG_UNPACK_INVALID_NAME';

const MODULE_NAME = /^[a-z][A-Za-z0-9]{0,59}$/u;
const LOCAL_HEADER = 0x04034b50;
const MARKER = '_{project}_';
const decoder = new TextDecoder();

export interface CatalogUnpackFile {
  path: string;
  content: string;
}

export interface CatalogUnpackInput {
  bytes: Uint8Array;
  projectId: number;
  moduleName: string;
}

export interface CatalogUnpackResult {
  files: CatalogUnpackFile[];
}

export class CatalogUnpackRefusal extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'CatalogUnpackRefusal';
    this.code = code;
  }
}

/**
 * Files from a catalog zip, with the `{project}` marker set to the destination
 * and the module name changed only where it is a key.
 */
export function unpackCatalogModule(input: CatalogUnpackInput): CatalogUnpackResult {
  if (!Number.isInteger(input.projectId) || input.projectId <= 0) {
    throw new Error('Catalog unpack needs a positive project id.');
  }
  const moduleName = input.moduleName.trim();
  if (!MODULE_NAME.test(moduleName)) {
    throw new CatalogUnpackRefusal(CATALOG_UNPACK_INVALID_NAME, 'Catalog import refused: invalid module name.');
  }
  const entries = readZip(input.bytes);
  const sourceModule = moduleFromPaths(entries.map(entry => entry.path));
  const connectionOperations = connectionOperationPairs(entries, sourceModule);
  const files = entries.map(entry => {
    const relative = entry.path.slice(`l4/${sourceModule}/`.length);
    const content = renameKeys(decoder.decode(entry.content), sourceModule, moduleName, input.projectId, connectionOperations);
    const path = `l4/${moduleName}/${relative}`;
    if (content.includes(MARKER) || path.includes(MARKER)) {
      throw new CatalogUnpackRefusal(CATALOG_UNPACK_MARKER_LEFT, 'Catalog import refused: a project marker is left.');
    }
    return { path, content };
  });
  return { files };
}

function readZip(bytes: Uint8Array): Array<{ path: string; content: Uint8Array }> {
  if (bytes.length < 4 || readU32(bytes, 0) !== LOCAL_HEADER) {
    throw new CatalogUnpackRefusal(CATALOG_UNPACK_INVALID_ZIP, 'Catalog import refused: invalid zip.');
  }
  const entries = decodeStoredZip(bytes);
  if (entries.length === 0) {
    throw new CatalogUnpackRefusal(CATALOG_UNPACK_INVALID_ZIP, 'Catalog import refused: invalid zip.');
  }
  return entries;
}

function moduleFromPaths(paths: string[]): string {
  let source = '';
  for (const raw of paths) {
    const path = raw.replace(/\\/g, '/');
    const match = /^l4\/([^/]+)\/(.+)$/u.exec(path);
    if (!match || match[2].split('/').includes('..') || match[2].endsWith('/')) {
      throw new CatalogUnpackRefusal(CATALOG_UNPACK_PATH_OUTSIDE, 'Catalog import refused: a file is outside l4/<module>/.');
    }
    if (!source) source = match[1];
    if (match[1] !== source) {
      throw new CatalogUnpackRefusal(CATALOG_UNPACK_PATH_OUTSIDE, 'Catalog import refused: a file is outside l4/<module>/.');
    }
  }
  return source;
}

const CONNECTION_THEN_OPERATION = /"connectionId"\s*:\s*"([^"]+)"\s*,\s*"operationId"\s*:\s*"([^"]+)"/gu;
const OPERATION_THEN_CONNECTION = /"operationId"\s*:\s*"([^"]+)"\s*,\s*"connectionId"\s*:\s*"([^"]+)"/gu;

/** `<connectionId>.<operationId>` declared in the package. Those strings are not module ids. */
function connectionOperationPairs(entries: Array<{ path: string; content: Uint8Array }>, sourceModule: string): Set<string> {
  const integration = entries.find(entry => entry.path === `l4/${sourceModule}/integration.defs.ts`);
  const pairs = new Set<string>();
  if (!integration) return pairs;
  const text = decoder.decode(integration.content);
  for (const match of text.matchAll(CONNECTION_THEN_OPERATION)) pairs.add(`${match[1]}.${match[2]}`);
  for (const match of text.matchAll(OPERATION_THEN_CONNECTION)) pairs.add(`${match[2]}.${match[1]}`);
  return pairs;
}

/** Positional keys only. A substring of the module name in prose, fields or external ids stays. */
function renameKeys(text: string, source: string, target: string, projectId: number, connectionOperations: Set<string>): string {
  const sourcePattern = escapeRegExp(source);
  const sourcePascal = pascal(source);
  const targetPascal = pascal(target);
  let out = text.replaceAll(`${MARKER}/l4/${source}/`, `_${projectId}_/l4/${target}/`);
  out = out.replace(new RegExp(`"moduleName"\\s*:\\s*"${sourcePattern}"`, 'gu'), `"moduleName": "${target}"`);
  out = out.replace(new RegExp(`"table"\\s*:\\s*"${sourcePattern}_`, 'gu'), `"table": "${target}_`);
  out = out.replace(new RegExp(`"(${sourcePattern}\\.[A-Za-z][A-Za-z0-9]*)"`, 'gu'), (quoted, pair: string) => (
    connectionOperations.has(pair) ? quoted : `"${target}${pair.slice(source.length)}"`
  ));
  out = out.replace(new RegExp(`export const ${sourcePattern}(?=[A-Z])`, 'gu'), `export const ${target}`);
  out = out.replace(new RegExp(`export default ${sourcePattern}(?=[A-Z])`, 'gu'), `export default ${target}`);
  out = out.replace(new RegExp(`typeof ${sourcePattern}(?=[A-Z])`, 'gu'), `typeof ${target}`);
  out = out.replace(new RegExp(`export type ${escapeRegExp(sourcePascal)}(?=[A-Z])`, 'gu'), `export type ${targetPascal}`);
  return out;
}

function pascal(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

function readU32(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24);
}
