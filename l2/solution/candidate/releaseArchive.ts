/// <mls fileReference="_102035_/l2/solution/candidate/releaseArchive.ts" enhancement="_blank" />

/**
 * What a module with both definitions keeps of a closed version: one JSON file per version in
 * `l4/<module>/releases/`, `.json` on purpose so that who walks the `.defs.ts` does not find it.
 * An Improve run is not kept there.
 * A release file is written, read back and compared before anything is emptied or deleted.
 * Every path is of the module itself, whatever root `setModuleRoot` points at. A module without both definitions is not touched.
 */

import { readImplementationRecordOf } from '/_102035_/l2/solution/candidate/moduleImplementation.js';
import {
  L4_PLAN_FILES, l4PlanBeforeInfo, l4PlanFileInfo, originalL4FileInfo, readActiveL4Change, readCurrentL4ReleaseId,
  readL4Release, withModuleWriter,
} from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { normalizeTobeArtifactPath } from '/_102035_/l2/solution/candidate/tobePaths.js';
import {
  displayPath, fileExists, readDefsJson, readJson, readSourceText, removeL4Folder, writeSourceText, type Ns5FileInfo,
} from '/_102035_/l2/solution/fs.js';
import { openLines, readClose, recordClose, type Pendencies } from '/_102035_/l2/solution/candidate/closePendencies.js';
import { validateChangeEffort } from '/_102035_/l2/solution/gates/changeEffort/gate.js';
import { readImproveStore } from '/_102035_/l2/solution/improve/store.js';
import type { ImproveSuggestion } from '/_102035_/l2/solution/improve/types.js';
import { readLog } from '/_102035_/l2/solution/log/store.js';
import type { ModuleLog, ModuleLogLayer } from '/_102035_/l2/solution/log/types.js';
import { blankTobePlan, finishTobePlanHeld } from '/_102035_/l2/solution/plan/files.js';
import { BACKEND_PLAN_FILE, FRONTEND_PLAN_FILE, TOBE_BACKEND_PLAN_FILE, TOBE_FRONTEND_PLAN_FILE, type BackendPlanFile, type FrontendPlanFile, type PlanNote, type PlanTask, type PlanTobeFile } from '/_102035_/l2/solution/plan/types.js';
import type { L4DiffItem } from '/_102035_/l2/solution/poolPlan.js';

export const RELEASE_ARCHIVE_SCHEMA_VERSION = '2026-12-24-release-v1' as const;

type TobeName = `${typeof TOBE_FRONTEND_PLAN_FILE}.json` | `${typeof TOBE_BACKEND_PLAN_FILE}.json`;

export interface ReleaseTobe {
  tasks: PlanTask[];
  notes: PlanNote[];
}

export interface ReleaseArchiveFile {
  schemaVersion: typeof RELEASE_ARCHIVE_SCHEMA_VERSION;
  moduleName: string;
  origin: 'version' | 'creation';
  baseId: string;
  /** Null on the creation, as `revisionId`. */
  changeId: string | null;
  revisionId: string | null;
  request: string;
  appliedBy: string;
  appliedAt: string;
  confirmedBy: string;
  confirmedAt: string;
  items: L4DiffItem[];
  tobe: { frontend: ReleaseTobe; backend: ReleaseTobe };
  improve: ImproveSuggestion[];
  /** Each L4 def of the base and the four plan files before the version, by their text. Empty on the creation. */
  before: { defs: Record<string, string>; plan: Record<string, string | null> } | null;
  /** The three module logs at the close; null: the layer had none. Absent in a file written before the logs. */
  logs?: Record<ModuleLogLayer, ModuleLog | null>;
}

export interface ClosedRelease extends Pendencies {
  /** The release files of this close. */
  files: string[];
  /** What could not, or was not meant to, be removed. */
  stayed: string[];
  /** Items whose task has `failed`: it stays in `tobe_`. */
  failed: string[];
  /** Set when the close stopped before `pipeline/`: what to run so that it goes on. */
  repeat?: string;
}

export interface ConfirmedChange {
  changeId: string;
  revisionId: string;
  confirmedAt: string;
  confirmedBy: string;
}

/** Both definitions: only then is anything closed or cleaned. One without the other is an error that names the missing file. A `tobe_` is not required. */
export function hasL4Plan(project: number, moduleName: string): boolean {
  const atRoot = Object.values(mls.stor.files).filter(file => !!file && file.project === project && Number(file.level) === 4
    && file.status !== 'deleted' && file.folder === moduleName && file.extension === '.json');
  const [screens, server] = [FRONTEND_PLAN_FILE, BACKEND_PLAN_FILE].map(name => atRoot.some(file => file.shortName === name));
  if (screens !== server) throw new Error(`l4/${moduleName}/${screens ? BACKEND_PLAN_FILE : FRONTEND_PLAN_FILE}.json is missing`);
  return screens && server;
}

function liveFilesOf(project: number, level: number, folder: string): mls.stor.IFileInfo[] {
  return Object.values(mls.stor.files as Record<string, mls.stor.IFileInfo | undefined>).filter(
    (file): file is mls.stor.IFileInfo => !!file && file.project === project && Number(file.level) === level
      && file.status !== 'deleted' && (file.folder === folder || String(file.folder || '').startsWith(`${folder}/`)),
  );
}

const infoPath = (file: mls.stor.IFileInfo): string =>
  displayPath({ project: file.project, level: file.level, folder: file.folder, shortName: file.shortName, extension: file.extension });

function jsonAt(project: number, folder: string, shortName: string): Ns5FileInfo {
  return { project, level: 4, folder, shortName, extension: '.json' };
}

async function requiredJson<T>(info: Ns5FileInfo): Promise<T> {
  const value = fileExists(info) ? await readJson<T>(info) : null;
  if (!value) throw new Error(`release.source_unreadable: ${displayPath(info)}`);
  return value;
}

/** The changes under `pipeline/changes/` that were confirmed, oldest first: their folder goes only when closed. */
export async function pendingConfirmedChanges(project: number, moduleName: string): Promise<ConfirmedChange[]> {
  const root = `${moduleName}/pipeline/changes`;
  const markers = liveFilesOf(project, 4, root).filter(file => file.shortName === 'confirmation'
    && file.extension === '.json' && file.folder.split('/').length === root.split('/').length + 1);
  const found: ConfirmedChange[] = [];
  for (const marker of markers) {
    const value = await requiredJson<ConfirmedChange>(jsonAt(project, marker.folder, 'confirmation'));
    if (!value.changeId || !value.revisionId) throw new Error(`release.source_unreadable: ${infoPath(marker)}`);
    found.push(value);
  }
  return found.sort((a, b) => a.confirmedAt.localeCompare(b.confirmedAt));
}

/** Absent is no task. A file that is there and cannot be read is an error with its path. */
async function readTobe(project: number, folder: string, name: TobeName, moduleName: string): Promise<PlanTobeFile> {
  const info = l4PlanFileInfo(project, folder, name);
  if (!fileExists(info)) return blankTobePlan(moduleName);
  const value = await readJson<PlanTobeFile>(info);
  if (!value || !Array.isArray(value.tasks) || !Array.isArray(value.notes)) {
    throw new Error(`release.source_unreadable: ${displayPath(info)}`);
  }
  return value;
}

async function readBothTobe(project: number, folder: string, moduleName: string): Promise<ReleaseArchiveFile['tobe']> {
  const [frontend, backend] = await Promise.all([
    readTobe(project, folder, `${TOBE_FRONTEND_PLAN_FILE}.json`, moduleName),
    readTobe(project, folder, `${TOBE_BACKEND_PLAN_FILE}.json`, moduleName),
  ]);
  return { frontend: { tasks: frontend.tasks, notes: frontend.notes }, backend: { tasks: backend.tasks, notes: backend.notes } };
}

async function readLogs(project: number, moduleName: string): Promise<Record<ModuleLogLayer, ModuleLog | null>> {
  return {
    l4: await readLog(project, moduleName, 'l4'),
    l2: await readLog(project, moduleName, 'l2'),
    l1: await readLog(project, moduleName, 'l1'),
  };
}

/** `releases/<prefix>-<n>` files that exist, by number. */
function releaseFiles(project: number, moduleName: string, prefix: 'release'): Array<{ n: number; info: Ns5FileInfo }> {
  const folder = `${moduleName}/releases`;
  const pattern = new RegExp(`^${prefix}-(\\d+)$`, 'u');
  return Object.values(mls.stor.files).flatMap(file => {
    const match = file && file.project === project && Number(file.level) === 4 && file.folder === folder
      && file.extension === '.json' ? pattern.exec(file.shortName) : null;
    return match ? [{ n: Number(match[1]), info: jsonAt(project, folder, file!.shortName) }] : [];
  }).sort((a, b) => a.n - b.n);
}

/** A new number every time: nothing with content, a deleted file included, is written over; an empty one is a failed write. */
async function writeVerified(project: number, moduleName: string, prefix: 'release', text: string): Promise<string> {
  const last = releaseFiles(project, moduleName, prefix).at(-1);
  const empty = !!last && fileExists(last.info) && await readSourceText(last.info) === '';
  const info = empty ? last!.info : jsonAt(project, `${moduleName}/releases`, `${prefix}-${(last?.n ?? 0) + 1}`);
  await writeSourceText(info, text);
  if (await readSourceText(info) !== text) throw new Error(`release.write_not_verified: ${displayPath(info)}`);
  return displayPath(info);
}

async function beforeOf(project: number, moduleName: string, baseId: string): Promise<NonNullable<ReleaseArchiveFile['before']>> {
  const release = await readL4Release(project, moduleName, baseId);
  if (!release) throw new Error(`release.base_missing: ${baseId}`);
  const defs: Record<string, string> = {};
  for (const path of Object.keys(release.files).sort()) {
    defs[path] = await readSourceText(originalL4FileInfo(project, moduleName, baseId, normalizeTobeArtifactPath(path)));
  }
  const saved = await requiredJson<Record<string, unknown>>(l4PlanBeforeInfo(project, moduleName, baseId));
  const plan: Record<string, string | null> = {};
  for (const name of L4_PLAN_FILES) {
    const content = saved[name];
    if (content !== null && typeof content !== 'string') throw new Error(`release.source_unreadable: the plan before ${baseId}`);
    plan[name] = content;
  }
  return { defs, plan };
}

/**
 * The release of this change already on disk, from a close that stopped halfway: what is still there of its sources
 * has to say the same, and each `tobe_` is as kept or already reduced to its tasks with `failed` and no notes.
 * Otherwise a new one is written beside it.
 */
async function archivedRelease(project: number, moduleName: string, change: ConfirmedChange, latest: boolean): Promise<string> {
  for (const { info } of releaseFiles(project, moduleName, 'release').reverse()) {
    if (!fileExists(info)) continue;
    const file = await readJson<ReleaseArchiveFile>(info);
    if (!file || file.changeId !== change.changeId || file.revisionId !== change.revisionId || !file.before) continue;
    let same = true;
    for (const [path, source] of Object.entries(file.before.defs)) {
      const original = originalL4FileInfo(project, moduleName, file.baseId, normalizeTobeArtifactPath(path));
      if (fileExists(original) && await readSourceText(original) !== source) same = false;
    }
    if (latest) {
      const current = await readBothTobe(project, moduleName, moduleName);
      for (const side of ['frontend', 'backend'] as const) {
        const open = current[side];
        const reduced: ReleaseTobe = { tasks: file.tobe[side].tasks.filter(hasFailed), notes: [] };
        if (![file.tobe[side], reduced].some(kept => JSON.stringify(open) === JSON.stringify(kept))) same = false;
      }
    }
    if (same) return displayPath(info);
  }
  return '';
}

async function versionRelease(
  project: number, moduleName: string, change: ConfirmedChange,
): Promise<ReleaseArchiveFile> {
  const folder = `${moduleName}/pipeline/changes/${change.changeId}`;
  const root = `${folder}/revisions/${change.revisionId}/l4`;
  const { baseId } = await requiredJson<{ baseId: string }>(jsonAt(project, folder, 'change'));
  const record = await readImplementationRecordOf(project, moduleName, change.changeId);
  if (!record || record.revisionId !== change.revisionId) throw new Error(`release.source_unreadable: ${folder}/implementation.json`);
  const effort = validateChangeEffort(await requiredJson<unknown>(jsonAt(project, `${root}/pool/l4`, 'changeEffort')));
  if (!effort.ok) throw new Error(`release.source_unreadable: ${root}/pool/l4/changeEffort.json`);
  const improve = await readImproveStore(project, moduleName);
  const entered = new Set(improve.history
    .filter(entry => entry.action === 'implemented' && entry.revisionRef === change.revisionId).map(entry => entry.suggestionId));
  return {
    schemaVersion: RELEASE_ARCHIVE_SCHEMA_VERSION, moduleName, origin: 'version', baseId,
    changeId: change.changeId, revisionId: change.revisionId, request: effort.file.request.text,
    appliedBy: record.acceptedBy, appliedAt: record.acceptedAt,
    confirmedBy: change.confirmedBy, confirmedAt: change.confirmedAt,
    items: effort.file.request.items,
    // Each version keeps the `tobe_` of its own root, the last one included.
    tobe: await readBothTobe(project, root, moduleName),
    improve: improve.suggestions.filter(item => entered.has(item.id)),
    before: await beforeOf(project, moduleName, baseId),
    logs: await readLogs(project, moduleName),
  };
}

const releaseText = (file: ReleaseArchiveFile): string => `${JSON.stringify(file, null, 2)}\n`;

/** A task with `failed` was not done: a close leaves it in `tobe_`, where it is asked again. */
const hasFailed = (task: PlanTask): boolean => !!task.failed;

/**
 * Keeps the tasks with `failed` and deletes a `tobe_` that has none. A note left goes to that layer's notebook.
 * The caller already holds `withModuleWriter`. Returns the items that stayed.
 */
async function emptyTobe(project: number, moduleName: string): Promise<string[]> {
  const failed: string[] = [];
  for (const side of ['l2', 'l1'] as const) {
    const name: TobeName = side === 'l2' ? `${TOBE_FRONTEND_PLAN_FILE}.json` : `${TOBE_BACKEND_PLAN_FILE}.json`;
    const tasks = (await readTobe(project, moduleName, name, moduleName)).tasks.filter(hasFailed);
    failed.push(...tasks.map(task => task.item));
    await finishTobePlanHeld(moduleName, side, tasks);
  }
  return failed;
}

/** A request another module left here is not of this change: it is neither archived nor deleted. */
const isIncomingRequest = (file: mls.stor.IFileInfo): boolean => String(file.folder).split('/')[2] === 'integration';

/**
 * Closes every confirmed version the module still holds: writes all the release files, then empties the two `tobe_`,
 * then deletes `pool/`, `tobe/` and `pipeline/`. Something of `pool/` or `tobe/` that did not leave stops it before
 * `pipeline/`, which keeps what says there is a close to repeat. Null when there is nothing to close or a change is open.
 */
export async function archiveAppliedVersions(project: number, moduleName: string): Promise<ClosedRelease | null> {
  if (!hasL4Plan(project, moduleName)) return null;
  return withModuleWriter(project, moduleName, async () => {
    if (await readActiveL4Change(project, moduleName)) return null;
    const changes = await pendingConfirmedChanges(project, moduleName);
    if (!changes.length) return null;
    const open = openLines(Object.values(await readLogs(project, moduleName)));
    const pendencies: Pendencies = { pending: open.length, lines: open };
    const files: string[] = [];
    for (const [at, change] of changes.entries()) {
      const latest = at === changes.length - 1;
      files.push(await archivedRelease(project, moduleName, change, latest)
        || await writeVerified(project, moduleName, 'release', releaseText(await versionRelease(project, moduleName, change))));
    }
    const failed = await emptyTobe(project, moduleName);
    const stayed = await removeL4Folder(project, `${moduleName}/pool`);
    stayed.push(...await removeL4Folder(project, `${moduleName}/tobe`, { keep: isIncomingRequest }));
    const incoming = liveFilesOf(project, 4, `${moduleName}/tobe`).filter(isIncomingRequest).map(infoPath);
    if (stayed.length) {
      return { files, stayed: [...stayed, ...incoming], failed, ...pendencies, repeat: `@@agentPlannerL4 ${moduleName} /implemented /confirm` };
    }
    stayed.push(...incoming);
    // The confirmations are what says there is something to close: they go last.
    stayed.push(...await removeL4Folder(project, `${moduleName}/pipeline`, { last: file => file.shortName === 'confirmation' }));
    return { files, stayed, failed, ...pendencies };
  });
}

/** A version already in `releases/`, whole; '' when there is none. A write cut short does not count. */
async function releasedFile(project: number, moduleName: string): Promise<string> {
  for (const { info } of releaseFiles(project, moduleName, 'release')) {
    if (fileExists(info) && await readJson<ReleaseArchiveFile>(info)) return displayPath(info);
  }
  return '';
}

export interface CreationCheck extends Pendencies {
  /** No version in `releases/` yet, or a note left in a `tobe_` by a close that stopped. */
  open: boolean;
  /** What refuses the close: a task without `failed`, and in a layer of the plan a run that has not ended or no defs. */
  missing: string[];
  /** Items whose task has `failed`. */
  failed: string[];
}

/** The layers of a creation: the screen one when the plan has a page, the server one when it has an operation or a table. */
async function creationLevels(project: number, moduleName: string): Promise<Array<1 | 2>> {
  const [screens, server] = await Promise.all([
    requiredJson<FrontendPlanFile>(l4PlanFileInfo(project, moduleName, `${FRONTEND_PLAN_FILE}.json`)),
    requiredJson<BackendPlanFile>(l4PlanFileInfo(project, moduleName, `${BACKEND_PLAN_FILE}.json`)),
  ]);
  const layers: Array<1 | 2> = [];
  if (screens.pages.length) layers.push(2);
  if (server.operations.length || server.tables.length) layers.push(1);
  return layers;
}

export async function checkCreationRelease(project: number, moduleName: string): Promise<CreationCheck> {
  const tobe = await readBothTobe(project, moduleName, moduleName);
  const tasks = [...tobe.frontend.tasks, ...tobe.backend.tasks];
  const levels = await creationLevels(project, moduleName);
  const reading = await readClose(project, moduleName, levels);
  const missing: string[] = ([
    [2, tobe.frontend, `@@agentDefsL2 ${moduleName}`], [1, tobe.backend, `@@agentDefsL1 ${moduleName} /rebuild`],
  ] as const).flatMap(([level, side, command]) => {
    const items = side.tasks.filter(task => !task.failed).map(task => task.item);
    return items.length ? [`l${level}/${moduleName}: ${items.join(', ')} (run ${command})`] : [];
  });
  for (const level of levels) {
    missing.push(...reading.refusals.filter(refusal => refusal.level === level).map(refusal => refusal.reason));
    for (const [agent, command] of [
      // With no option the server defs design one route: `/stage` is what goes on from where it stopped.
      [`agentDefsL${level}`, level === 2 ? `@@agentDefsL2 ${moduleName}` : `@@agentDefsL1 ${moduleName} /stage`],
      [`agentMaterializeL${level}`, level === 2 ? `@@agentMaterializeL2 ${moduleName}` : `@@agentMaterializeL1 ${JSON.stringify({ scope: moduleName })}`],
    ]) {
      const folder = `${moduleName}/pipeline/${agent}`;
      if (liveFilesOf(project, level, folder).length) missing.push(`l${level}/${folder}/ is still there: it is generating or it stopped; run ${command}`);
    }
  }
  const released = await releasedFile(project, moduleName);
  return {
    open: !released || !!tobe.frontend.notes.length || !!tobe.backend.notes.length,
    missing,
    failed: tasks.filter(task => task.failed).map(task => task.item),
    pending: reading.pending,
    lines: reading.lines,
  };
}

/**
 * The version of the creation: what the two `tobe_` still hold goes to a release file; a task with `failed` stays.
 * A `tobe_` with nothing left is deleted. `stayed` lists what is in the `pipeline/` folders.
 */
export async function archiveCreationRelease(project: number, moduleName: string, by: string, at: string): Promise<ClosedRelease> {
  const ready = async (): Promise<void> => {
    const check = await checkCreationRelease(project, moduleName);
    if (!hasL4Plan(project, moduleName) || await readActiveL4Change(project, moduleName) || !check.open || check.missing.length) {
      throw new Error('release.creation_not_ready');
    }
  };
  await ready();
  // Before the lock: writing a log takes it.
  const pendencies = await recordClose(project, moduleName, await creationLevels(project, moduleName));
  return withModuleWriter(project, moduleName, async () => {
    await ready();
    const module = await readDefsJson<{ sourcePrompt?: string }>(
      { project, level: 4, folder: moduleName, shortName: 'module', extension: '.defs.ts' });
    if (!module) throw new Error(`release.source_unreadable: l4/${moduleName}/module.defs.ts`);
    // A repeat after the version was written only finishes the `tobe_`.
    const path = await releasedFile(project, moduleName) || await writeVerified(project, moduleName, 'release', releaseText({
      schemaVersion: RELEASE_ARCHIVE_SCHEMA_VERSION, moduleName, origin: 'creation',
      baseId: await readCurrentL4ReleaseId(project, moduleName), changeId: null, revisionId: null,
      request: module.sourcePrompt ?? '', appliedBy: '', appliedAt: '', confirmedBy: by, confirmedAt: at,
      items: [], tobe: await readBothTobe(project, moduleName, moduleName), improve: [], before: null,
      logs: await readLogs(project, moduleName),
    }));
    const failed = await emptyTobe(project, moduleName);
    const stayed = ([4, 2, 1] as const).flatMap(level => liveFilesOf(project, level, `${moduleName}/pipeline`).map(infoPath));
    return { files: [path], stayed, failed, ...pendencies };
  });
}

/**
 * An Improve run with no Must is not kept: `pipeline/improve/` leaves, the receipt last, and `pipeline/` when empty.
 * Nothing is written under `releases/`.
 */
export async function removeClosedImproveRun(project: number, moduleName: string, receipt: Ns5FileInfo): Promise<{ stayed: string[] }> {
  return withModuleWriter(project, moduleName, async () => {
    const pipeline = `${moduleName}/pipeline`;
    // The receipt goes last: while it is there a repeated step closes the run again.
    const stayed = await removeL4Folder(project, `${pipeline}/improve`,
      { last: file => file.shortName === receipt.shortName && file.extension === receipt.extension });
    if (!stayed.length && !liveFilesOf(project, 4, pipeline).length) stayed.push(...await removeL4Folder(project, pipeline));
    return { stayed };
  });
}
