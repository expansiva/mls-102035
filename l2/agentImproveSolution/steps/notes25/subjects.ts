/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/notes25/subjects.ts" enhancement="_blank" />

// Pure. What notes25 sends to the model and what the code guarantees about its answer.

import type { ImproveContext } from '/_102035_/l2/agentImproveSolution/helpers/context.js';
import { IMPROVE_KEY_PATTERN } from '/_102035_/l2/agentImproveSolution/steps/moscow30/gate.js';
import type {
  ImproveNotesAnswer,
  ImproveNoteSubject,
  ImproveReviewedSuggestion,
} from '/_102035_/l2/agentImproveSolution/steps/notes25/gate.js';
import type { ImproveNote, ImproveNotesFile, ImproveNotesLayer } from '/_102035_/l2/solution/improve/notes.js';
import type { ImproveArtifact } from '/_102035_/l2/solution/improve/types.js';
import { TOBE_BACKEND_PLAN_FILE, TOBE_FRONTEND_PLAN_FILE, type PlanNote } from '/_102035_/l2/solution/plan/types.js';

/** A note as the model reads it. */
export interface ImproveListedNote extends Pick<ImproveNote,
  'where' | 'subject' | 'l4Names' | 'l4Says' | 'decided' | 'ifWrong' | 'l4ShouldSay' | 'importance'> {
  /** Layer and note number, as `L1:n7`; plan side and position in its `tobe_` file, as `PF:n2` or `PB:n1`. */
  noteId: string;
  /** False when the L4 changed after the note was written. */
  writtenForCurrentL4: boolean;
}

export interface ImproveNotebook {
  layer: ImproveNotesLayer;
  /** Null when the layer has no notebook. */
  file: ImproveNotesFile | null;
}

/** The notes of one `tobe_` file of the module plan: `PF` is the screens, `PB` the server. */
export interface ImprovePlanNotes {
  side: 'PF' | 'PB';
  fileName: `${typeof TOBE_FRONTEND_PLAN_FILE}.json` | `${typeof TOBE_BACKEND_PLAN_FILE}.json`;
  notes: readonly PlanNote[];
}

/** Why a note was left without a destination that holds. */
export type ImproveNoteFailureKind = 'unplaced' | 'quoteNotInL4' | 'incompleteSuggestion';

export interface ImproveNoteFailure {
  noteId: string;
  kind: ImproveNoteFailureKind;
}

export interface ImproveNotesCheck {
  /** Subjects that hold, with the known note ids only. */
  subjects: ImproveNoteSubject[];
  /** Reviews of the listed ids, one per id. */
  reviewed: ImproveReviewedSuggestion[];
  /** Subjects with no known note behind them. */
  dropped: ImproveNoteSubject[];
  /** Note and suggestion ids the answer made up. */
  ignoredIds: string[];
  /** Notes that no subject that holds carries. */
  failures: ImproveNoteFailure[];
  /** What the repair turn is told is missing. Empty when nothing has to be repaired. */
  problems: string[];
}

export interface ImproveNotesSettled extends Omit<ImproveNotesCheck, 'failures' | 'problems'> {
  /** The notes that became a `could` suggestion by code. */
  fallback: ImproveNoteFailure[];
}

/** A plan note marked `readByImprove` is left out; the others keep the position of the file. The plan notes come after the layers'. The plan is made again when the L4 changes, so they are of the current one. */
export function listImproveNotes(
  notebooks: readonly ImproveNotebook[],
  currentRevision: string,
  plans: readonly ImprovePlanNotes[] = [],
): ImproveListedNote[] {
  const layerNotes = notebooks.flatMap(({ layer, file }) => (file?.notes ?? [])
    .filter(note => note.importance !== 'none')
    .map(note => ({
      noteId: `L${layer}:${note.id}`,
      writtenForCurrentL4: note.l4Revision === currentRevision,
      where: note.where,
      subject: note.subject,
      l4Names: note.l4Names,
      l4Says: note.l4Says,
      decided: note.decided,
      ifWrong: note.ifWrong,
      l4ShouldSay: note.l4ShouldSay,
      importance: note.importance,
    })));
  const planNotes = plans.flatMap(({ side, fileName, notes }) => notes
    .map((note, index) => ({ note, index }))
    .filter(({ note }) => !note.readByImprove && note.importance !== 'none')
    .map(({ note, index }): ImproveListedNote => ({
      noteId: `${side}:n${index + 1}`,
      writtenForCurrentL4: true,
      where: note.item ?? fileName,
      subject: note.subject,
      l4Names: note.l4Names,
      l4Says: note.l4Says,
      decided: note.decided,
      ifWrong: note.ifWrong,
      l4ShouldSay: note.l4ShouldSay,
      importance: note.importance,
    })));
  return [...layerNotes, ...planNotes];
}

/** A plan note is named by its position, which another plan uses again: this tells its text apart (FNV-1a). */
function planNoteHash(note: ImproveListedNote): string {
  let hash = 0x811c9dc5;
  for (const char of JSON.stringify(note)) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193);
  return (hash >>> 0).toString(36);
}

/** What context10 keeps of each note: the id, and for a plan note its text too. */
export function improveNoteMarks(notes: readonly ImproveListedNote[]): string[] {
  return notes.map(note => note.noteId.startsWith('P') ? `${note.noteId}@${planNoteHash(note)}` : note.noteId);
}

/** Open suggestions nobody touched: proposed, not `wont` and with no history entry. */
export function improveSuggestionsToReview(artifact: ImproveArtifact): string[] {
  const touched = new Set(artifact.history.map(entry => entry.suggestionId));
  return artifact.suggestions
    .filter(item => item.status === 'proposed' && item.priority !== 'wont' && !touched.has(item.id))
    .map(item => item.id);
}

export function buildNotesHumanPrompt(input: {
  notes: readonly ImproveListedNote[];
  reviewIds: readonly string[];
  contextText: string;
}): string {
  return [
    '## Notes',
    JSON.stringify(input.notes),
    '',
    '## Open suggestions to review',
    input.reviewIds.join('\n') || '(none)',
    '',
    '## Context',
    input.contextText,
  ].join('\n');
}

/** The one repair turn: the same input, the answer given and what it lacks. */
export function buildNotesRepairPrompt(humanPrompt: string, answer: ImproveNotesAnswer, problems: readonly string[]): string {
  return [
    humanPrompt,
    '',
    '## Your previous answer',
    JSON.stringify({ subjects: answer.subjects, reviewed: answer.reviewed }),
    '',
    '## What is missing',
    ...problems.map(problem => `- ${problem}`),
    '',
    'Answer again, whole.',
  ].join('\n');
}

/** Quotes, escaping backslashes and repeated white space do not count when a quote is looked up. */
export function normalizeImproveQuote(text: string): string {
  return text
    .replace(/\\[nrt]/gu, ' ')
    .replace(/[\\"'`\u2018\u2019\u201c\u201d\u00ab\u00bb]/gu, '')
    .replace(/\s+/gu, ' ')
    .trim();
}

/** The text an `l4Quote` is looked up in: the context sent, without `improve`, the request and the direction. */
export function improveL4Text(context: ImproveContext): string {
  const { improve: _improve, sourcePrompt: _request, laterRequests: _later, direction: _direction, module, ...l4 } = context;
  const { sourcePrompt: _moduleRequest, ...moduleL4 } = module;
  return normalizeImproveQuote(JSON.stringify({ ...l4, module: moduleL4 }));
}

function subjectDefect(subject: ImproveNoteSubject, l4Text: string, keys: Set<string>): { kind: ImproveNoteFailureKind; text: string } | null {
  if (subject.outcome === 'alreadyInL4') {
    const quote = normalizeImproveQuote(subject.l4Quote);
    return quote && l4Text.includes(quote)
      ? null
      : { kind: 'quoteNotInL4', text: 'l4Quote is not a passage of the L4' };
  }
  if (subject.outcome !== 'suggestion') return null;
  const lacks: string[] = [];
  if (!IMPROVE_KEY_PATTERN.test(subject.key)) lacks.push('a lowerCamel key');
  else if (keys.has(subject.key)) lacks.push(`a key of its own (\`${subject.key}\` is already used)`);
  if (!subject.title) lacks.push('a title');
  if (!subject.change) lacks.push('a change');
  if (subject.priority === 'none') lacks.push('a priority');
  if (lacks.length) return { kind: 'incompleteSuggestion', text: `the suggestion lacks ${lacks.join(', ')}` };
  keys.add(subject.key);
  return null;
}

export function checkImproveNotes(answer: ImproveNotesAnswer, input: {
  notes: readonly ImproveListedNote[];
  reviewIds: readonly string[];
  /** From `improveL4Text`. */
  l4Text: string;
}): ImproveNotesCheck {
  const known = new Set(input.notes.map(note => note.noteId));
  const placed = new Set<string>();
  const failed = new Map<string, ImproveNoteFailureKind>();
  const keys = new Set<string>();
  const subjects: ImproveNoteSubject[] = [];
  const dropped: ImproveNoteSubject[] = [];
  const ignoredIds: string[] = [];
  const problems: string[] = [];
  for (const subject of answer.subjects) {
    const noteIds = [...new Set(subject.noteIds.filter(id => known.has(id)))];
    ignoredIds.push(...subject.noteIds.filter(id => !known.has(id)));
    if (!noteIds.length) {
      dropped.push(subject);
      continue;
    }
    const defect = subjectDefect(subject, input.l4Text, keys);
    if (defect) {
      problems.push(`Subject of ${noteIds.join(', ')}: ${defect.text}.`);
      for (const id of noteIds) if (!failed.has(id)) failed.set(id, defect.kind);
      continue;
    }
    for (const id of noteIds) placed.add(id);
    subjects.push({ ...subject, noteIds });
  }
  const failures: ImproveNoteFailure[] = [];
  for (const { noteId } of input.notes) {
    if (placed.has(noteId)) continue;
    const kind = failed.get(noteId) ?? 'unplaced';
    if (kind === 'unplaced') problems.push(`Note ${noteId} is in no subject.`);
    failures.push({ noteId, kind });
  }
  const listed = new Set(input.reviewIds);
  const reviewed = new Map<string, ImproveReviewedSuggestion>();
  for (const item of answer.reviewed) {
    if (!listed.has(item.id)) ignoredIds.push(item.id);
    else if (!reviewed.has(item.id)) reviewed.set(item.id, item);
  }
  return { subjects, reviewed: [...reviewed.values()], dropped, ignoredIds, failures, problems };
}

/** After the last answer: each note without a destination becomes a `could` with its own text. Never a `must`. */
export function settleImproveNotes(check: ImproveNotesCheck, notes: readonly ImproveListedNote[]): ImproveNotesSettled {
  const byId = new Map(notes.map(note => [note.noteId, note]));
  const fallbackSubjects = check.failures.map(({ noteId }): ImproveNoteSubject => {
    const note = byId.get(noteId);
    if (!note) throw new Error(`notes25 has no note ${noteId}.`);
    return {
      noteIds: [noteId],
      l4Quote: '',
      requestQuote: '',
      reason: '',
      outcome: 'suggestion',
      // A note number is never reused inside one notebook, so with the layer the key is stable and belongs to this note only.
      // A position in a plan is reused by the next plan, so the key of a plan note also carries its text.
      key: `note${noteId.replace(':', '')}${noteId.startsWith('P') ? planNoteHash(note) : ''}`,
      title: note.subject.trim(),
      motivation: note.ifWrong.trim(),
      change: note.l4ShouldSay.trim() || note.decided.trim(),
      priority: 'could',
    };
  });
  return {
    subjects: [...check.subjects, ...fallbackSubjects],
    reviewed: check.reviewed,
    dropped: check.dropped,
    ignoredIds: check.ignoredIds,
    fallback: check.failures,
  };
}
