/// <mls fileReference="_102035_/l2/newRelease/catalog/import.ts" enhancement="_blank"/>

import { createStorFile, deleteFile } from '/_102027_/l2/libStor.js';
import { catalogCardInputFromL4 } from '/_102035_/l2/newRelease/catalog/card.js';
import { unpackCatalogModule } from '/_102035_/l2/newRelease/catalog/unpack.js';
import { fileExists, liveFiles, type Ns5FileInfo, type Ns5LiveFileRecord } from '/_102035_/l2/solution/fs.js';

export const CATALOG_IMPORT_MODULE_EXISTS = 'CATALOG_IMPORT_MODULE_EXISTS';

const COMPOUND_EXTENSIONS = ['.defs.ts', '.test.ts', '.d.ts', '.json', '.ts', '.md', '.less', '.html'];

export interface CatalogImportMeta {
  module: string;
  itemId: string;
  version: string;
  title: string;
}

export interface CatalogOrigin {
  item: string;
  version: string;
  title: string;
  date: string;
}

export interface CatalogImportResult {
  missing: string[];
}

export class CatalogImportRefusal extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'CatalogImportRefusal';
    this.code = code;
  }
}

/** Writes an unpacked catalog module and records where the copy came from. */
export async function importModule(project: number, zip: Uint8Array, meta: CatalogImportMeta): Promise<CatalogImportResult> {
  if (!Number.isInteger(project) || project <= 0) {
    throw new Error('Catalog import needs a positive project id.');
  }
  const unpacked = unpackCatalogModule({ bytes: zip, projectId: project, moduleName: meta.module });
  if (moduleFolders(project).has(meta.module.trim())) {
    throw new CatalogImportRefusal(CATALOG_IMPORT_MODULE_EXISTS, 'Catalog import refused: the module already exists.');
  }
  const card = catalogCardInputFromL4(unpacked.files.map(file => ({ relativePath: file.path, content: file.content })));
  const present = await dependenciesPresent(project);
  const written: mls.stor.IFileInfo[] = [];
  try {
    for (const file of unpacked.files) {
      written.push(await writeOne(project, file.path, file.content));
    }
    const origin: CatalogOrigin = {
      item: meta.itemId,
      version: meta.version,
      title: meta.title,
      date: new Date().toISOString(),
    };
    written.push(await writeOne(
      project,
      `l4/${meta.module.trim()}/pipeline/catalog/origin.json`,
      `${JSON.stringify(origin, null, 2)}\n`,
    ));
  } catch (error) {
    await rollback(written);
    throw error;
  }
  return { missing: card.dependencies.filter(id => !present.has(id)) };
}

async function writeOne(project: number, path: string, content: string): Promise<mls.stor.IFileInfo> {
  const info = fileInfo(project, path);
  try {
    return await createStorFile({ ...info, source: content, status: 'new' }, false, false, false);
  } catch (error) {
    const stored = mls.stor.files[mls.stor.getKeyToFile(info)];
    if (stored) {
      try { await deleteFile(stored); }
      catch (cleanup) {
        console.error('[catalog] import could not remove a file that failed while writing', { path, cleanup });
      }
    }
    throw error;
  }
}

async function rollback(written: mls.stor.IFileInfo[]): Promise<void> {
  for (const file of written) {
    try { await deleteFile(file); }
    catch (error) {
      console.error('[catalog] import rollback failed', { folder: file.folder, shortName: file.shortName, error });
    }
  }
}

async function dependenciesPresent(project: number): Promise<Set<string>> {
  const folders = moduleFolders(project);
  const present = new Set<string>(folders);
  for (const moduleName of folders) {
    const info: Ns5FileInfo = { project, level: 4, folder: moduleName, shortName: 'integration', extension: '.defs.ts' };
    if (!fileExists(info)) continue;
    const file = mls.stor.files[mls.stor.getKeyToFile(info)] as { getContent?: () => Promise<unknown> } | undefined;
    if (!file?.getContent) continue;
    try {
      const content = await file.getContent();
      if (typeof content !== 'string') continue;
      const card = catalogCardInputFromL4([
        { relativePath: 'module.defs.ts', content: 'export const x = { "moduleName": "x", "title": "x" };' },
        { relativePath: 'integration.defs.ts', content },
      ]);
      for (const id of card.dependencies) present.add(id);
    } catch (error) {
      console.error('[catalog] import could not read an integration already in the project', { moduleName, error });
    }
  }
  return present;
}

function moduleFolders(project: number): Set<string> {
  const modules = new Set<string>();
  for (const file of liveFiles(mls.stor.files as Ns5LiveFileRecord)) {
    if (file.project !== project || file.level !== 4 || !file.folder) continue;
    const first = file.folder.split('/')[0];
    if (first && first !== 'organization') modules.add(first);
  }
  return modules;
}

function fileInfo(project: number, path: string): Ns5FileInfo {
  const parts = path.split('/');
  if (parts[0] !== 'l4' || parts.length < 3) {
    throw new Error(`Catalog import refused: path is outside l4/<module>/. (${path})`);
  }
  const fileName = parts[parts.length - 1];
  const extension = COMPOUND_EXTENSIONS.find(candidate => fileName.endsWith(candidate));
  if (!extension || fileName.length === extension.length) {
    throw new Error(`Catalog import refused: file name is outside the stor standard. (${fileName})`);
  }
  return {
    project,
    level: 4,
    folder: parts.slice(1, -1).join('/'),
    shortName: fileName.slice(0, -extension.length),
    extension,
  };
}
