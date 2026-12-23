/// <mls fileReference="_102035_/l2/solution/removeModule.ts" enhancement="_blank"/>

import { ns4Level1Subtypes } from '/_102035_/l2/solution/helpers/level1Catalog.js';
import {
  readNs4L5Config,
  readNs4L5Project,
  writeNs4L5Config,
  writeNs4L5Project,
  writeNs4SolutionRegistry,
} from '/_102035_/l2/solution/helpers/ns4Fs.js';
import type { Ns4SolutionRegistryArtifact } from '/_102035_/l2/solution/helpers/organizationTypes.js';
import { validateNs4SolutionRegistry } from '/_102035_/l2/solution/helpers/registryGate.js';
import {
  collectExactModuleFiles,
  collectTobeIntegrationFilesCiting,
  displayPath,
  hostRemoveDir,
  isProtectedModuleFile,
  MODULE_TREE_LEVELS,
  normalizeModuleName,
  readSolutionRegistry,
  registryFile,
} from '/_102035_/l2/solution/fs.js';

export interface RemoveModuleResult {
  deleted: string[];
  edited: string[];
  skipped: string[];
  /** Live files of the module per tree level, before and after the deletion. Only after a real run. */
  levels?: RemovedLevel[];
  /** The module folders of l1, l2 and l4 were removed; false when the program cannot remove folders. */
  foldersRemoved?: boolean;
}

export interface RemovedLevel {
  level: number;
  found: number;
  left: number;
}

export interface RemoveModuleOpts {
  dryRun?: boolean;
}

/** The files the removal answers for: the module trees and the tobe/integration files that cite it. */
function listModuleRemovalFiles(name: string): mls.stor.IFileInfo[] {
  const byKey = new Map<string, mls.stor.IFileInfo>();
  for (const file of [...collectExactModuleFiles(name), ...collectTobeIntegrationFilesCiting(name)]) {
    byKey.set(mls.stor.getKeyToFile(file), file);
  }
  return [...byKey.values()];
}

function liveRemovableFiles(files: mls.stor.IFileInfo[]): mls.stor.IFileInfo[] {
  return files.filter(file => file.status !== 'deleted' && !isProtectedModuleFile(file));
}

export function formatRemovedLevels(levels: readonly RemovedLevel[], foldersRemoved: boolean): string {
  const counts = levels.map(item => `l${item.level} ${item.found} found, ${item.left} left`).join('; ');
  return `removed: ${counts}; ${foldersRemoved ? 'folders removed' : 'folders not checked (this program cannot remove folders)'}`;
}

/** The levels where the module has a folder of its own. */
const MODULE_FOLDER_LEVELS = [1, 2, 4] as const;

/** Removes the module folders that have no file left; a file the stor does not know keeps its folder and is an error. */
async function removeModuleFolders(name: string): Promise<boolean> {
  const removeDir = hostRemoveDir();
  if (!removeDir) return false;
  const held: string[] = [];
  for (const level of MODULE_FOLDER_LEVELS) held.push(...await removeDir(mls.actualProject || 0, level, name));
  if (held.length) throw new Error(`Module ${name} was not fully removed. ${held.length} file(s) hold its folders: ${held.join(', ')}`);
  return true;
}

function countLevels(found: mls.stor.IFileInfo[], left: mls.stor.IFileInfo[]): RemovedLevel[] {
  return MODULE_TREE_LEVELS.map(level => ({
    level,
    found: found.filter(file => Number(file.level) === level).length,
    left: left.filter(file => Number(file.level) === level).length,
  }));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function moduleEntryName(item: unknown): string {
  if (typeof item === 'string') return item.trim();
  if (!isRecord(item)) return '';
  for (const field of ['moduleName', 'moduleId', 'name'] as const) {
    const value = item[field];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function sameModule(name: string, moduleName: string): boolean {
  return !!name && normalizeModuleName(name) === normalizeModuleName(moduleName);
}

function routeKeyBelongsTo(key: string, moduleName: string): boolean {
  const normalized = normalizeModuleName(moduleName);
  return key === normalized || key.startsWith(`${normalized}.`);
}

function pathCitesModule(path: string, moduleName: string): boolean {
  const prefix = `/${normalizeModuleName(moduleName)}`;
  return path === prefix || path.startsWith(`${prefix}/`);
}

function entryCitesModulePath(item: unknown, moduleName: string): boolean {
  if (typeof item === 'string') return pathCitesModule(item, moduleName) || routeKeyBelongsTo(item, moduleName);
  if (!isRecord(item)) return false;
  if (sameModule(moduleEntryName(item), moduleName)) return true;
  for (const field of ['href', 'basePath'] as const) {
    const value = item[field];
    if (typeof value === 'string' && pathCitesModule(value, moduleName)) return true;
  }
  return false;
}

function stripNode(value: unknown, moduleName: string, key: string): { value: unknown; changed: boolean } {
  if (Array.isArray(value)) {
    if (key === 'modules' || key === 'persistenceModules') {
      const kept: unknown[] = [];
      let changed = false;
      for (const item of value) {
        if (sameModule(moduleEntryName(item), moduleName)) {
          changed = true;
          continue;
        }
        const inner = stripNode(item, moduleName, '');
        kept.push(inner.value);
        if (inner.changed) changed = true;
      }
      return { value: changed ? kept : value, changed };
    }
    if (key === 'routeKeys') {
      const kept = value.filter(item => typeof item !== 'string' || !routeKeyBelongsTo(item, moduleName));
      const changed = kept.length !== value.length;
      return { value: changed ? kept : value, changed };
    }
    if (key === 'navigation' || key === 'headerLinks') {
      const kept: unknown[] = [];
      let changed = false;
      for (const item of value) {
        if (entryCitesModulePath(item, moduleName)) {
          changed = true;
          continue;
        }
        const inner = stripNode(item, moduleName, '');
        kept.push(inner.value);
        if (inner.changed) changed = true;
      }
      return { value: changed ? kept : value, changed };
    }
    let changed = false;
    const next = value.map(item => {
      const inner = stripNode(item, moduleName, '');
      if (inner.changed) changed = true;
      return inner.value;
    });
    return { value: changed ? next : value, changed };
  }
  if (isRecord(value)) {
    let changed = false;
    const next: Record<string, unknown> = {};
    for (const [childKey, child] of Object.entries(value)) {
      const inner = stripNode(child, moduleName, childKey);
      next[childKey] = inner.value;
      if (inner.changed) changed = true;
    }
    return { value: changed ? next : value, changed };
  }
  return { value, changed: false };
}

/** Project/config JSON: drop the module entry, nested `<mod>.*` routeKeys, and menus that name it. */
export function stripModuleFromJson(
  json: Record<string, unknown>,
  moduleName: string,
): { value: Record<string, unknown>; changed: boolean } {
  const stripped = stripNode(json, moduleName, '');
  return {
    value: isRecord(stripped.value) ? stripped.value : json,
    changed: stripped.changed,
  };
}

export function stripModuleFromRegistry(
  registry: Ns4SolutionRegistryArtifact,
  moduleName: string,
): { value: Ns4SolutionRegistryArtifact; changed: boolean } {
  const name = normalizeModuleName(moduleName);
  const modules = registry.modules.filter(block => !sameModule(block.moduleName, name));
  if (modules.length === registry.modules.length) return { value: registry, changed: false };
  return { value: { ...registry, modules }, changed: true };
}

export async function removeModule(moduleName: string, opts?: RemoveModuleOpts): Promise<RemoveModuleResult> {
  const raw = String(moduleName || '').trim();
  if (!raw) return { deleted: [], edited: [], skipped: ['(empty)'] };
  const name = normalizeModuleName(raw);

  const allFiles = listModuleRemovalFiles(name);
  const deleted: string[] = [];
  const skipped: string[] = [];
  for (const file of allFiles) {
    if (isProtectedModuleFile(file)) skipped.push(displayPath(file));
    else deleted.push(displayPath(file));
  }
  deleted.sort();
  skipped.sort();

  const edited: string[] = [];
  const projectJson = await readNs4L5Project();
  const nextProject = projectJson ? stripModuleFromJson(projectJson, name) : null;
  if (nextProject?.changed) edited.push('l5/project.json');

  const configJson = await readNs4L5Config();
  const nextConfig = configJson ? stripModuleFromJson(configJson, name) : null;
  if (nextConfig?.changed) edited.push('l5/config.json');

  const registry = await readSolutionRegistry();
  let nextRegistry: Ns4SolutionRegistryArtifact | null = null;
  if (registry) {
    const stripped = stripModuleFromRegistry(registry, name);
    if (stripped.changed) {
      const gate = validateNs4SolutionRegistry(stripped.value, ns4Level1Subtypes());
      if (!gate.ok) {
        throw new Error(`Solution registry write rejected: ${gate.issues.map(issue => `${issue.code}: ${issue.message}`).join('; ')}`);
      }
      nextRegistry = stripped.value;
      edited.push(displayPath(registryFile()));
    }
  }
  edited.sort();

  const nothing = !deleted.length && !edited.length;
  if (opts?.dryRun) return { deleted, edited, skipped: nothing && !skipped.length ? [name] : skipped };
  // l4_p4_439 s1: an empty folder has no file, so the folders go even when there is nothing else to remove.
  if (nothing) {
    const foldersRemoved = await removeModuleFolders(name);
    return { deleted, edited, skipped: skipped.length ? skipped : [name], levels: countLevels([], []), foldersRemoved };
  }

  const found = liveRemovableFiles(allFiles);
  const failures = new Map<string, string>();
  if (deleted.length) {
    const { deleteFile } = await import('/_102027_/l2/libStor.js');
    for (const file of allFiles) {
      if (isProtectedModuleFile(file)) continue;
      try {
        await deleteFile(file);
      } catch (error) {
        failures.set(displayPath(file), error instanceof Error ? error.message : String(error));
      }
    }
  }
  // l4_p4_439 s1: the deletion is checked before anything is written.
  const left = liveRemovableFiles(listModuleRemovalFiles(name));
  if (left.length) {
    const paths = left.map(file => displayPath(file)).sort()
      .map(path => failures.has(path) ? `${path} (${failures.get(path)})` : path);
    throw new Error(`Module ${name} was not fully removed. ${left.length} file(s) left: ${paths.join(', ')}`);
  }
  const foldersRemoved = await removeModuleFolders(name);
  const levels = countLevels(found, left);
  if (nextProject?.changed) await writeNs4L5Project(nextProject.value);
  if (nextConfig?.changed) await writeNs4L5Config(nextConfig.value);
  if (nextRegistry) await writeNs4SolutionRegistry(nextRegistry);
  return { deleted, edited, skipped, levels, foldersRemoved };
}
