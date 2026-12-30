/// <mls fileReference="_102035_/l2/solution/improve/notes.ts" enhancement="_blank"/>

/**
 * The Improve notebook of one layer: `l<layer>/<module>/improve.defs.ts`.
 *
 * Each layer writes down what the L4 left vague and what it decided; only the Improve agent brings
 * the layers together, and it deletes the notebooks after recording them. No `.ts` sits next to the file,
 * which has no import and no type. No content check, no limit and no merging by subject happens here.
 * `readImproveNotes` returns null for a missing file. A file that is unreadable or has another
 * schemaVersion or moduleName throws and is not rewritten.
 * `replaceImproveNotes` takes `withModuleWriter`, rereads under that lock and writes once.
 * `replaceImproveNotesHeld` is that write for a caller that already holds the lock. The lock is not reentrant.
 * Paths ignore `setModuleRoot`.
 */

import { readCurrentL4ReleaseId, withModuleWriter } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { displayPath, fileExists, readSourceText, writeSourceText, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import { extractNs4ClassicJsonObject, ns4ClassicDefsSource } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';

export const IMPROVE_NOTES_SCHEMA_VERSION = '2026-12-22-improve-notes-v1';
export type ImproveNotesLayer = 1 | 2;
/** `none` lets a layer keep its own units consistent with each other; the Improve agent ignores it. */
export type ImproveNoteImportance = 'must' | 'should' | 'could' | 'none';

const IMPORTANCES: readonly ImproveNoteImportance[] = ['must', 'should', 'could', 'none'];

/** What the LLM (or the layer code) writes. */
export interface ImproveNoteDraft {
  /** Short name of the matter, in English: the key used to bring notes together. */
  subject: string;
  /** L4 entities, fields, rules or journeys the note is about; may be empty. */
  l4Names: string[];
  /** What the L4 says about it, or that it says nothing. */
  l4Says: string;
  /** What was done, or that it could not be done. */
  decided: string;
  /** What happens to the person if the decision is wrong. */
  ifWrong: string;
  /** What the L4 should say. */
  l4ShouldSay: string;
  /** `none` lets a layer keep its own units consistent with each other; the Improve agent ignores it. */
  importance: ImproveNoteImportance;
}

/** What the code adds. */
export interface ImproveNote extends ImproveNoteDraft {
  /** `n<number>`, never reused in the file, not even after the note is removed. */
  id: string;
  /** When the note was written (ISO 8601). */
  at: string;
  /** Who wrote the note. Together with `where`, it identifies what a new write replaces. */
  producer: string;
  /** Layer text: the use case, the page, the route. The writer chooses the form and keeps it. */
  where: string;
  /** Whether the text came from the model or from the layer code. */
  origin: 'model' | 'code';
  /** The L4 release the note was written against. */
  l4Revision: string;
}

export interface ImproveNotesFile {
  /** Version of this file format. */
  schemaVersion: typeof IMPROVE_NOTES_SCHEMA_VERSION;
  /** Module the notes belong to. */
  moduleName: string;
  /** Highest note number ever given in this file. */
  lastId: number;
  /** The notes of this layer. */
  notes: ImproveNote[];
}

/** All the notes one producer has for one `where`; an empty list only removes. */
export interface ImproveNotesUnit {
  where: string;
  /** Default: `model`. */
  origin?: ImproveNote['origin'];
  notes: ImproveNoteDraft[];
}

export interface ImproveNoteRefusal {
  where: string;
  note: ImproveNoteDraft;
  reason: 'missing subject' | 'missing decided' | 'unknown importance';
}

export interface ImproveNotesReplaceResult {
  path: string;
  /** Number of notes written by this call. */
  added: number;
  /** Number of notes of the same producer and `where` that left. */
  removed: number;
  refused: ImproveNoteRefusal[];
}

export function improveNotesInfo(project: number, moduleName: string, layer: ImproveNotesLayer): Ns5FileInfo {
  return { project, level: layer, folder: moduleName, shortName: 'improve', extension: '.defs.ts' };
}

export async function readImproveNotes(
  project: number,
  moduleName: string,
  layer: ImproveNotesLayer,
): Promise<ImproveNotesFile | null> {
  const info = improveNotesInfo(project, moduleName, layer);
  if (!fileExists(info)) return null;
  const source = await readSourceText(info);
  let value: unknown;
  try {
    value = JSON.parse(extractNs4ClassicJsonObject(source) || source);
  } catch (error) {
    throw new Error(`[improve] notes file is unreadable: ${displayPath(info)}`, { cause: error });
  }
  return assertStoredNotes(value, moduleName, displayPath(info));
}

export async function replaceImproveNotes(
  project: number,
  moduleName: string,
  layer: ImproveNotesLayer,
  input: { producer: string; units: ImproveNotesUnit[] },
): Promise<ImproveNotesReplaceResult> {
  return withModuleWriter(project, moduleName, () => replaceImproveNotesHeld(project, moduleName, layer, input));
}

/** The write of `replaceImproveNotes`, for a caller that already holds `withModuleWriter`. */
export async function replaceImproveNotesHeld(
  project: number,
  moduleName: string,
  layer: ImproveNotesLayer,
  input: { producer: string; units: ImproveNotesUnit[] },
): Promise<ImproveNotesReplaceResult> {
  const current = await readImproveNotes(project, moduleName, layer);
  const previous = current?.notes ?? [];
  const replaced = new Set(input.units.map(unit => unit.where));
  const notes = previous.filter(note => note.producer !== input.producer || !replaced.has(note.where));
  const removed = previous.length - notes.length;
  const accepted: Array<{ unit: ImproveNotesUnit; draft: ImproveNoteDraft }> = [];
  const refused: ImproveNoteRefusal[] = [];
  for (const unit of input.units) {
    for (const draft of unit.notes) {
      const reason = refusalReason(draft);
      if (reason) refused.push({ where: unit.where, note: draft, reason });
      else accepted.push({ unit, draft });
    }
  }
  // A call that only removes must not depend on the L4.
  const l4Revision = accepted.length ? await readCurrentL4ReleaseId(project, moduleName) : '';
  const at = new Date().toISOString();
  let lastId = current?.lastId ?? 0;
  for (const { unit, draft } of accepted) {
    lastId++;
    notes.push({
      id: `n${lastId}`,
      at,
      producer: input.producer,
      where: unit.where,
      origin: unit.origin ?? 'model',
      l4Revision,
      subject: draft.subject,
      l4Names: Array.isArray(draft.l4Names) ? draft.l4Names : [],
      l4Says: textOrEmpty(draft.l4Says),
      decided: draft.decided,
      ifWrong: textOrEmpty(draft.ifWrong),
      l4ShouldSay: textOrEmpty(draft.l4ShouldSay),
      importance: draft.importance,
    });
  }
  const file: ImproveNotesFile = { schemaVersion: IMPROVE_NOTES_SCHEMA_VERSION, moduleName, lastId, notes };
  const info = improveNotesInfo(project, moduleName, layer);
  const source = ns4ClassicDefsSource({ ...info, folder: info.folder || '' }, 'improve', file);
  await writeSourceText(info, source);
  if (await readSourceText(info) !== source) throw new Error(`[improve] notes write could not be verified: ${displayPath(info)}`);
  return { path: displayPath(info), added: accepted.length, removed, refused };
}

/** The draft comes from a model: any value may be missing at run time. */
function refusalReason(draft: ImproveNoteDraft | null | undefined): ImproveNoteRefusal['reason'] | null {
  if (typeof draft?.subject !== 'string' || !draft.subject.trim()) return 'missing subject';
  if (typeof draft.decided !== 'string' || !draft.decided.trim()) return 'missing decided';
  if (!IMPORTANCES.includes(draft.importance)) return 'unknown importance';
  return null;
}

function textOrEmpty(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function assertStoredNotes(value: unknown, moduleName: string, path: string): ImproveNotesFile {
  const file = value as Partial<ImproveNotesFile> | null;
  if (file?.schemaVersion !== IMPROVE_NOTES_SCHEMA_VERSION) {
    throw new Error(`[improve] notes schemaVersion does not match: ${path}`);
  }
  if (file.moduleName !== moduleName) throw new Error(`[improve] notes moduleName does not match: ${path}`);
  if (!Number.isInteger(file.lastId) || !Array.isArray(file.notes)
    || file.notes.some(note => !note || typeof note !== 'object')) {
    throw new Error(`[improve] notes file is partial: ${path}`);
  }
  return file as ImproveNotesFile;
}
