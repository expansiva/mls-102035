/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/notes25/gate.ts" enhancement="_blank" />

import { isRecord } from '/_102035_/l2/agentImproveSolution/helpers/intents.js';
import { IMPROVE_PRIORITIES, type ImprovePriority } from '/_102035_/l2/solution/improve/types.js';

// The reader of the tool arguments: it types them. What the answer must hold is checked in `subjects.ts`.

export const IMPROVE_NOTES_TOOL = 'submitImproveNotes' as const;

export const IMPROVE_NOTE_OUTCOMES = ['alreadyInL4', 'notL4', 'suggestion'] as const;
export type ImproveNoteOutcome = typeof IMPROVE_NOTE_OUTCOMES[number];

/** `none` is the priority of a subject that is not a suggestion. */
export const IMPROVE_SUBJECT_PRIORITIES = [...IMPROVE_PRIORITIES, 'none'] as const;
export type ImproveSubjectPriority = typeof IMPROVE_SUBJECT_PRIORITIES[number];

export interface ImproveNoteSubject {
  noteIds: string[];
  l4Quote: string;
  requestQuote: string;
  reason: string;
  outcome: ImproveNoteOutcome;
  key: string;
  title: string;
  motivation: string;
  change: string;
  priority: ImproveSubjectPriority;
}

export interface ImproveReviewedSuggestion {
  id: string;
  reason: string;
  stands: boolean;
  priority: ImprovePriority;
}

export interface ImproveNotesAnswer {
  subjects: ImproveNoteSubject[];
  reviewed: ImproveReviewedSuggestion[];
}

export type ImproveNotesRead = ({ ok: true } & ImproveNotesAnswer) | { ok: false; message: string };

function notReadable(message: string): ImproveNotesRead {
  return { ok: false, message };
}

function asText(value: unknown): string | null {
  return typeof value === 'string' ? value.trim() : null;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  return allowed.find(item => item === value) ?? null;
}

export function readImproveNotesAnswer(payload: unknown): ImproveNotesRead {
  if (!isRecord(payload) || !Array.isArray(payload.subjects) || !Array.isArray(payload.reviewed)) {
    return notReadable('The answer is not an object with the `subjects` and `reviewed` lists.');
  }
  const subjects: ImproveNoteSubject[] = [];
  for (const [index, raw] of payload.subjects.entries()) {
    const where = `Subject ${index + 1}`;
    if (!isRecord(raw) || !Array.isArray(raw.noteIds)) return notReadable(`${where} is not an object with a \`noteIds\` list.`);
    const l4Quote = asText(raw.l4Quote);
    const requestQuote = asText(raw.requestQuote);
    const reason = asText(raw.reason);
    const key = asText(raw.key);
    const title = asText(raw.title);
    const motivation = asText(raw.motivation);
    const change = asText(raw.change);
    const outcome = oneOf(raw.outcome, IMPROVE_NOTE_OUTCOMES);
    const priority = oneOf(raw.priority, IMPROVE_SUBJECT_PRIORITIES);
    if (!outcome) return notReadable(`${where}: outcome must be one of ${IMPROVE_NOTE_OUTCOMES.join(', ')}.`);
    if (!priority) return notReadable(`${where}: priority must be one of ${IMPROVE_SUBJECT_PRIORITIES.join(', ')}.`);
    if (l4Quote === null || requestQuote === null || reason === null || key === null
      || title === null || motivation === null || change === null) {
      return notReadable(`${where}: l4Quote, requestQuote, reason, key, title, motivation and change must all be text.`);
    }
    const noteIds = raw.noteIds.filter((id): id is string => typeof id === 'string').map(id => id.trim());
    subjects.push({ noteIds, l4Quote, requestQuote, reason, outcome, key, title, motivation, change, priority });
  }
  const reviewed: ImproveReviewedSuggestion[] = [];
  for (const [index, raw] of payload.reviewed.entries()) {
    const where = `Reviewed ${index + 1}`;
    if (!isRecord(raw)) return notReadable(`${where} is not an object.`);
    const id = asText(raw.id);
    const reason = asText(raw.reason);
    const priority = oneOf(raw.priority, IMPROVE_PRIORITIES);
    if (id === null || reason === null || typeof raw.stands !== 'boolean' || !priority) {
      return notReadable(`${where}: id and reason must be text, stands a boolean and priority one of ${IMPROVE_PRIORITIES.join(', ')}.`);
    }
    reviewed.push({ id, reason, stands: raw.stands, priority });
  }
  return { ok: true, subjects, reviewed };
}
