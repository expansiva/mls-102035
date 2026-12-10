/// <mls fileReference="_102035_/l2/newRelease/catalog/pack.ts" enhancement="_blank"/>

import { encodeStoredZip, type ZipEntry } from '/_102035_/l2/agentExportSolution/helpers/storedZip.js';

/** An accepted implementation is still open, so the current version is not the one to share. */
export const CATALOG_GENERATION_CHANGE_OPEN = 'CATALOG_GENERATION_CHANGE_OPEN';

const EXCLUDED_DIR = /(^|\/)(pipeline|pool|tobe)(\/|$)/;

export interface CatalogPackFile {
  relativePath: string;
  content: string;
}

export interface CatalogPackInput {
  projectId: number;
  moduleName: string;
  files: CatalogPackFile[];
  /** True when an accepted change is still being generated. */
  generationChangeOpen: boolean;
}

export interface CatalogPackResult {
  entries: ZipEntry[];
  bytes: Uint8Array;
}

export class CatalogPackRefusal extends Error {
  readonly code = CATALOG_GENERATION_CHANGE_OPEN;

  constructor() {
    super('Catalog export refused: a generation change is still open.');
    this.name = 'CatalogPackRefusal';
  }
}

/** Meaning files of `l4/<module>/`, with the project id turned into the `{project}` marker. */
export function packCatalogModule(input: CatalogPackInput): CatalogPackResult {
  if (input.generationChangeOpen) throw new CatalogPackRefusal();
  if (!Number.isInteger(input.projectId) || input.projectId <= 0) {
    throw new Error('Catalog pack needs a positive project id.');
  }
  const moduleName = input.moduleName.trim();
  if (!moduleName || moduleName.includes('/') || moduleName.includes('\\')) {
    throw new Error('Catalog pack needs a module name.');
  }

  const entries: ZipEntry[] = [];
  for (const file of input.files) {
    const relative = file.relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!relative || relative.split('/').includes('..') || EXCLUDED_DIR.test(relative)) continue;
    if (relative === 'improve.defs.ts') continue;
    entries.push({
      path: markProject(`l4/${moduleName}/${relative}`, input.projectId),
      content: markProject(file.content, input.projectId),
    });
  }
  return { entries, bytes: encodeStoredZip(entries) };
}

/** Only the origin project becomes the marker. Another project's `_102034_/l4/` stays. */
function markProject(text: string, projectId: number): string {
  return text.replaceAll(`_${projectId}_/l4/`, '_{project}_/l4/');
}
