/// <mls fileReference="_102035_/l2/newRelease/catalog/client.ts" enhancement="_blank"/>

import {
  buildCatalogCard, CATALOG_DEFS_PATH, catalogCardInputFromL4, readCatalogDefinition, renderCatalogDefinition,
  type CatalogCard, type CatalogCardOverride,
} from '/_102035_/l2/newRelease/catalog/card.js';
import { CatalogPackRefusal, packCatalogModule, type CatalogPackFile } from '/_102035_/l2/newRelease/catalog/pack.js';

/**
 * Measured before this file (01/12):
 * - `mls-102033/l2/cbe/driverVm.ts` posts `/exec` and slices an upload with
 *   `splitUpload`: each JSON body stays ≤ 2 MB (`SET_CONTENTS_MAX_BODY_BYTES`),
 *   part text starts at 1.5 MB. `execAction` is private, so this repeats that
 *   request shape (`setContentsPart`: project, uploadId, index, total, data).
 * - The server accepts 4 MB per `/exec` (`cbeExecLimit.ts`) and 3 MB of part
 *   text (`cbeUploads.ts`). The 2 MB client ceiling is the one in use.
 * - `catalogExport` reads those parts as base64 (`assembleUploadBytes(..., 'base64')`).
 */

const EXEC_BODY_MAX = 2 * 1024 * 1024;
const PART_DATA_CHARS = Math.floor(1.5 * 1024 * 1024);
const MAX_UPLOAD_PARTS = 64;
const BASE64_CHUNK_BYTES = 3 * 8192;

export class CatalogExportError extends Error {
  readonly code: string;
  readonly statusCode: number | undefined;

  constructor(code: string, message: string, statusCode?: number) {
    super(message);
    this.name = 'CatalogExportError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface CatalogProposedCard extends Omit<CatalogCard, 'dependencies'> {
  dependencies: { references: string[] };
}

export interface CatalogExportRecord {
  requestId: string;
  status: string;
  exportedAt: string;
  /** sha256 of the package bytes. */
  snapshot: string;
  /** L4 release identity. Older export records omit it. */
  releaseId?: string;
  itemId?: string;
  /** Card sent to the catalog. Older export records omit it. */
  proposed?: CatalogProposedCard;
}

export interface CatalogModuleSource {
  files: CatalogPackFile[];
  releaseId: string;
  generationChangeOpen: boolean;
  exports: CatalogExportRecord[];
}

export interface CatalogExecResponse {
  ok: boolean;
  status: number;
  body: unknown;
}

export interface CatalogExportDeps {
  load(project: number, moduleName: string): Promise<CatalogModuleSource>;
  save(project: number, moduleName: string, lines: CatalogExportRecord[]): Promise<void>;
  postExec(body: Record<string, unknown>): Promise<CatalogExecResponse>;
  now(): Date;
  randomUUID(): string;
}

export async function catalogExport(
  project: number,
  moduleName: string,
  deps: CatalogExportDeps = defaultCatalogExportDeps,
): Promise<CatalogExportRecord & { releaseId: string }> {
  const source = await deps.load(project, moduleName);
  const packed = packCatalogModule({
    projectId: project,
    moduleName,
    files: source.files,
    generationChangeOpen: source.generationChangeOpen,
  });
  const definition = source.files.find(file => file.relativePath === CATALOG_DEFS_PATH);
  if (!definition) {
    throw new CatalogExportError('catalog.missing', 'Fill in and save the catalog card in the General tab.');
  }
  const built = buildCatalogCard({
    ...catalogCardInputFromL4(source.files),
    card: readCatalogDefinition(definition.content, moduleName),
  });
  if (built.missing.length > 0) {
    throw new CatalogExportError('catalog.missing', `Catalog card is missing: ${built.missing.join(', ')}.`);
  }

  const exportedAt = deps.now().toISOString();
  const uploadId = deps.randomUUID();
  const encoded = bytesToBase64(packed.bytes);
  const parts = splitUpload(project, uploadId, encoded);
  if (!parts) {
    throw new CatalogExportError('catalog.package_too_large', 'The package does not fit in the upload parts.');
  }
  for (let index = 0; index < parts.length; index++) {
    const posted = await deps.postExec({
      action: 'setContentsPart',
      project,
      uploadId,
      index,
      total: parts.length,
      data: parts[index],
    });
    if (!accepted(posted)) throw errorFrom(posted);
  }

  const itemId = lastApprovedItemId(source.exports);
  const proposed: CatalogProposedCard = { ...built.card, dependencies: { references: built.card.dependencies } };
  const call: Record<string, unknown> = {
    action: 'catalogExport',
    project,
    module: moduleName,
    uploadId,
    proposed,
    exportedAt,
  };
  if (itemId) call.itemId = itemId;
  const result = await deps.postExec(call);
  if (!accepted(result)) throw errorFrom(result);

  const record = result.body as Record<string, unknown>;
  const requestId = typeof record.id === 'string' ? record.id : typeof record.requestId === 'string' ? record.requestId : '';
  const status = typeof record.status === 'string' ? record.status : '';
  if (!requestId || !status) {
    throw new CatalogExportError('catalog.invalid_body', 'The catalog export response has no request id or status.', result.status);
  }
  const line = {
    requestId, status, exportedAt, snapshot: await sha256Hex(packed.bytes), releaseId: source.releaseId, proposed,
    ...(itemId ? { itemId } : {}),
  };
  await deps.save(project, moduleName, [...source.exports, line]);
  return line;
}

function accepted(response: CatalogExecResponse): boolean {
  if (!response.ok || response.status < 200 || response.status >= 300) return false;
  const body = response.body;
  if (!body || typeof body !== 'object') return true;
  const statusCode = (body as { statusCode?: unknown }).statusCode;
  return typeof statusCode !== 'number' || (statusCode >= 200 && statusCode < 300);
}

function errorFrom(response: CatalogExecResponse): CatalogExportError {
  const body = response.body && typeof response.body === 'object' ? response.body as Record<string, unknown> : {};
  const code = typeof body.code === 'string' && body.code ? body.code : `HTTP_${response.status}`;
  const message = typeof body.msg === 'string' && body.msg
    ? body.msg
    : typeof body.error === 'string' && body.error
      ? body.error
      : `Catalog export failed with HTTP ${response.status}.`;
  return new CatalogExportError(code, message, response.status);
}

function lastApprovedItemId(lines: readonly CatalogExportRecord[]): string | undefined {
  for (let index = lines.length - 1; index >= 0; index--) {
    const line = lines[index];
    if (line?.status === 'approved' && line.itemId) return line.itemId;
  }
  return undefined;
}

function splitUpload(project: number, uploadId: string, text: string): string[] | null {
  const parts: string[] = [];
  let at = 0;
  while (at < text.length) {
    let size = Math.min(PART_DATA_CHARS, text.length - at);
    let data = text.slice(at, at + size);
    while (requestBytes({ action: 'setContentsPart', project, uploadId, index: parts.length, total: MAX_UPLOAD_PARTS, data }) > EXEC_BODY_MAX) {
      if (size <= 1) return null;
      size = Math.max(1, Math.floor(size * 3 / 4));
      data = text.slice(at, at + size);
    }
    parts.push(data);
    at += data.length;
    if (parts.length > MAX_UPLOAD_PARTS) return null;
  }
  return parts;
}

function requestBytes(body: unknown): number {
  return new TextEncoder().encode(JSON.stringify(body)).length;
}

function bytesToBase64(bytes: Uint8Array): string {
  let encoded = '';
  for (let offset = 0; offset < bytes.length; offset += BASE64_CHUNK_BYTES) {
    const slice = bytes.subarray(offset, offset + BASE64_CHUNK_BYTES);
    let binary = '';
    for (let index = 0; index < slice.length; index++) binary += String.fromCharCode(slice[index]!);
    encoded += btoa(binary);
  }
  return encoded;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

const defaultCatalogExportDeps: CatalogExportDeps = {
  load: loadCatalogModule,
  save: saveCatalogExports,
  postExec,
  now: () => new Date(),
  randomUUID: () => crypto.randomUUID(),
};

async function postExec(body: Record<string, unknown>): Promise<CatalogExecResponse> {
  const response = await fetch('/exec', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  let parsed: unknown = null;
  try {
    parsed = await response.json();
  } catch {
    parsed = null;
  }
  return { ok: response.ok, status: response.status, body: parsed };
}

async function loadCatalogModule(project: number, moduleName: string): Promise<CatalogModuleSource> {
  const { readJson, readSourceText } = await import('/_102035_/l2/solution/fs.js');
  const { readL4Implementation } = await import('/_102035_/l2/solution/candidate/moduleImplementation.js');
  const { readCurrentL4ReleaseId, withModuleWriter } = await import('/_102035_/l2/solution/candidate/moduleRevision.js');
  return withModuleWriter(project, moduleName, async () => {
    if (await readL4Implementation(project, moduleName)) throw new CatalogPackRefusal();
    const files: CatalogPackFile[] = [];
    const stor = (globalThis as { mls?: { stor?: { files?: Record<string, StorFile | undefined> } } }).mls?.stor?.files ?? {};
    for (const file of Object.values(stor)) {
      if (!file || file.project !== project || file.level !== 4 || file.status === 'deleted') continue;
      if (file.folder !== moduleName && !file.folder.startsWith(`${moduleName}/`)) continue;
      const nested = file.folder === moduleName ? '' : `${file.folder.slice(moduleName.length + 1)}/`;
      if (nested.split('/').some(folder => folder === 'pipeline' || folder === 'pool' || folder === 'tobe')) continue;
      const relativePath = `${nested}${file.shortName}${file.extension}`;
      if (relativePath === 'improve.defs.ts') continue;
      files.push({
        relativePath,
        content: await readSourceText(file),
      });
    }
    const stored = await readJson<CatalogExportRecord[]>(catalogJson(project, moduleName, 'exports'));
    return {
      files,
      releaseId: await readCurrentL4ReleaseId(project, moduleName),
      generationChangeOpen: false,
      exports: Array.isArray(stored) ? stored : [],
    };
  });
}

export async function loadCatalogCard(project: number, moduleName: string) {
  const { fileExists, readJson, readSourceText } = await import('/_102035_/l2/solution/fs.js');
  const file = catalogDefsFile(project, moduleName);
  if (fileExists(file)) {
    const card = readCatalogDefinition(await readSourceText(file), moduleName);
    return { draft: card, savedCategory: card.category };
  }
  const draft = await readJson<CatalogCardOverride>(catalogJson(project, moduleName, 'card'));
  return { draft: draft ?? {}, savedCategory: undefined };
}

export async function saveCatalogCard(project: number, moduleName: string, card: CatalogCard): Promise<void> {
  const { writeSourceText } = await import('/_102035_/l2/solution/fs.js');
  const { withModuleWriter } = await import('/_102035_/l2/solution/candidate/moduleRevision.js');
  await withModuleWriter(project, moduleName, () =>
    writeSourceText(catalogDefsFile(project, moduleName), renderCatalogDefinition(project, moduleName, card)));
}

function catalogDefsFile(project: number, folder: string) {
  return { project, level: 4 as const, folder, shortName: 'catalog', extension: '.defs.ts' };
}

async function saveCatalogExports(project: number, moduleName: string, lines: CatalogExportRecord[]): Promise<void> {
  const { writeJson } = await import('/_102035_/l2/solution/fs.js');
  await writeJson(catalogJson(project, moduleName, 'exports'), lines);
}

function catalogJson(project: number, moduleName: string, shortName: string) {
  return { project, level: 4 as const, folder: `${moduleName}/pipeline/catalog`, shortName, extension: '.json' };
}

interface StorFile {
  project: number;
  level: number;
  folder: string;
  shortName: string;
  extension: string;
  status?: string;
}
