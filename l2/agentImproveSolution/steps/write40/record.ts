/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/write40/record.ts" enhancement="_blank" />

import type { ImproveSuggestion } from '/_102035_/l2/agentImproveSolution/steps/moscow30/gate.js';
import type { ImproveNoteSubject, ImproveReviewedSuggestion } from '/_102035_/l2/agentImproveSolution/steps/notes25/gate.js';
import type { ImproveListedNote, ImproveNoteFailure } from '/_102035_/l2/agentImproveSolution/steps/notes25/subjects.js';
import type { ImprovePracticeAnswer } from '/_102035_/l2/agentImproveSolution/steps/practices27/gate.js';
import { IMPROVE_RUN_SCHEMA_VERSION } from '/_102035_/l2/solution/improve/analysisRun.js';
import { improveIdeaSuggestionId, type ImproveReview } from '/_102035_/l2/solution/improve/model.js';
import type {
  ImproveArtifact,
  ImproveContribution,
  ImproveOrigin,
  ImproveSuggestion as ImproveStoredSuggestion,
} from '/_102035_/l2/solution/improve/types.js';

export {
  IMPROVE_REQUEST_EXTENSION,
  IMPROVE_RUN_FOLDER,
  IMPROVE_RUN_JSON_EXTENSION,
  IMPROVE_RUN_SCHEMA_VERSION,
  deriveImproveRunId,
} from '/_102035_/l2/solution/improve/analysisRun.js';

/** What a reviewed suggestion said before the run. */
export type ImproveReviewedBefore = Pick<ImproveStoredSuggestion,
  'title' | 'motivation' | 'proposedChange' | 'priority' | 'baseRevision' | 'basis'>;

/** The `notes` mode part of a receipt. It is where the origin of each suggestion is kept. */
export interface ImproveRunNotes {
  notes: ImproveListedNote[];
  subjects: ImproveNoteSubject[];
  reviewed: Array<ImproveReviewedSuggestion & { before: ImproveReviewedBefore }>;
  /** Notes that became a `could` by code. */
  fallback: ImproveNoteFailure[];
  /** Subjects with no note behind them: not written. */
  dropped: ImproveNoteSubject[];
  ignoredIds: string[];
  /** Model trace lines of notes25. */
  calls: string[];
}

/** What `<runId>.json` holds: the analysis as it came out of the model steps, nothing derived. */
export interface ImproveRunRecord {
  schemaVersion: typeof IMPROVE_RUN_SCHEMA_VERSION;
  runId: string;
  moduleName: string;
  direction: string;
  userLanguage: string;
  /** The model trace lines of each model step (provider, model, alias, fallback), as the done anchors kept them. */
  modelCalls: { research20: string[]; moscow30: string[] };
  web: {
    /** The research turn asked for web search. */
    requested: boolean;
    /** What the model said about its own answer; the platform reports no usage. Null when it said nothing. */
    usedReportedByModel: boolean | null;
  };
  /** The whole list, in the order the model gave it. */
  suggestions: ImproveSuggestion[];
  /** `notes` mode only; the research and suggestion fields above are then empty. */
  notes?: ImproveRunNotes;
  /** `practices` mode only; the research and suggestion fields above are then empty. */
  practices?: ImproveRunPractices;
}

/** The `practices` mode part of a receipt: every answer, with reason and evidence, and the trace lines. */
export interface ImproveRunPractices {
  producer: 'practices27';
  answers: ImprovePracticeAnswer[];
  calls: string[];
}

/** A line break would split a Must into two lines. Everything else stays as the model wrote it. */
function oneLine(text: string): string {
  return text.replace(/\s*[\r\n]+\s*/gu, ' ').trim();
}

/**
 * The New Release request: one line per Must, in list order, with the `change` and, when there is one, the passage
 * of the request. Should, Could and Wont are left out. No Must gives an empty text: the file is sent as it is, and a
 * sentence saying "no Must" would be sent as a change.
 */
export function buildMustRequest(suggestions: readonly ImproveSuggestion[]): string {
  const lines = suggestions
    .filter(item => item.priority === 'must')
    .map(item => {
      const quote = oneLine(item.requestQuote);
      return quote ? `- ${oneLine(item.change)} [request: "${quote}"]` : `- ${oneLine(item.change)}`;
    });
  return lines.length ? `${lines.join('\n')}\n` : '';
}

/**
 * One idea per suggestion, in list order. The theme key is the one the tool asked for.
 * Priority, basis and the receipt go with the idea.
 * This is not a measured report: no requirement, no target, no cause, no unclassified occurrence.
 * The same record and inputs always return the same list.
 */
export function improveRunObservations(
  record: ImproveRunRecord,
  input: { baseRevision: string; receiptRef: string; seenAt: string },
): ImproveContribution[] {
  return record.suggestions.map(item => {
    const ideaKey = item.key;
    return {
      moduleName: record.moduleName,
      baseRevision: input.baseRevision,
      seenAt: input.seenAt,
      ideaKey,
      title: item.title,
      motivation: item.value.gain,
      priority: item.priority,
      basis: item.basis,
      proposedChange: item.change,
      source: {
        producer: 'moscow30',
        layer: 'L4',
        code: ideaKey,
        authorId: 'agentImproveSolution',
        evidenceRefs: [input.receiptRef],
        proposedChange: item.change,
      },
    };
  });
}

/**
 * One idea per practice that fits. The key is the practice name. Priority is always `could`: a practice is never
 * mandatory and never enters the automatic request. The reason is today, matters and effect.
 * The same record and inputs always return the same list.
 */
export function improvePracticesObservations(
  record: ImproveRunRecord,
  input: { baseRevision: string; receiptRef: string; seenAt: string },
): ImproveContribution[] {
  return (record.practices?.answers ?? []).filter(item => item.fits).map(item => {
    const motivation = [item.today, item.matters, item.effect].filter(part => part !== '').join(' ');
    return {
      moduleName: record.moduleName,
      baseRevision: input.baseRevision,
      seenAt: input.seenAt,
      ideaKey: item.practice,
      title: item.title,
      motivation,
      priority: 'could',
      basis: 'idea',
      proposedChange: item.change,
      source: {
        producer: 'practices27',
        layer: 'L4',
        code: item.practice,
        authorId: 'agentImproveSolution',
        evidenceRefs: [input.receiptRef],
        proposedChange: item.change,
      },
    };
  });
}

export interface ImproveNotesWrites {
  contributions: ImproveContribution[];
  reviews: ImproveReview[];
  /** Keys of suggested subjects that fell on a suggestion someone already decided: not written. */
  decidedKeys: string[];
}

/** The layer and `where` of each layer note behind a subject, without repetition, in the order of the notes. A plan note is of no layer. */
function originsOf(notes: readonly ImproveListedNote[], noteIds: readonly string[]): ImproveOrigin[] {
  const wanted = new Set(noteIds);
  const origins = new Map<string, ImproveOrigin>();
  for (const note of notes) {
    if (!wanted.has(note.noteId) || note.noteId.startsWith('P')) continue;
    const layer = note.noteId.startsWith('L1:') ? 1 : 2;
    origins.set(`${layer}:${note.where}`, { layer, where: note.where });
  }
  return [...origins.values()];
}

/**
 * What a `notes` run writes, from its receipt: one idea per suggested subject, then the reviews that change something.
 * A suggestion with any history entry was touched by someone and is left alone. When a subject and a review aim at
 * the same suggestion, the subject wins. A review changes the suggestion only, never the report behind it.
 */
export function improveNotesWrites(
  moduleName: string,
  notes: ImproveRunNotes,
  artifact: ImproveArtifact,
  input: { baseRevision: string; receiptRef: string; seenAt: string },
): ImproveNotesWrites {
  const touched = new Set(artifact.history.map(entry => entry.suggestionId));
  const claimed = new Set<string>();
  const contributions: ImproveContribution[] = [];
  const reviews: ImproveReview[] = [];
  const decidedKeys = new Set<string>();
  const run = { moduleName, baseRevision: input.baseRevision, seenAt: input.seenAt };
  for (const subject of notes.subjects) {
    if (subject.outcome !== 'suggestion' || subject.priority === 'none') continue;
    const id = improveIdeaSuggestionId(moduleName, subject.key);
    claimed.add(id);
    if (touched.has(id)) {
      decidedKeys.add(subject.key);
      continue;
    }
    const origins = originsOf(notes.notes, subject.noteIds);
    contributions.push({
      ...run,
      ...(origins.length ? { origins } : {}),
      ideaKey: subject.key,
      title: subject.title,
      motivation: subject.motivation,
      priority: subject.priority,
      ...(subject.requestQuote ? { basis: 'request' as const } : {}),
      proposedChange: subject.change,
      source: {
        producer: 'notes25',
        layer: 'L4',
        code: subject.key,
        authorId: 'agentImproveSolution',
        evidenceRefs: [input.receiptRef],
        proposedChange: subject.change,
      },
    });
  }
  for (const review of notes.reviewed) {
    const { id, before } = review;
    if (claimed.has(id)) continue;
    const priority = review.stands ? review.priority : 'wont';
    // One that stands moves to the current base, or an old `must` would never reach a request.
    if (review.stands && priority === before.priority && input.baseRevision === before.baseRevision) continue;
    reviews.push({
      id,
      priority,
      baseRevision: input.baseRevision,
      ...(review.stands ? {} : { motivation: review.reason }),
    });
  }
  return { contributions, reviews, decidedKeys: [...decidedKeys] };
}

/**
 * Ids of the suggestions of this run that the artifact does not hold as written. A review of a suggestion with history
 * is not applied by design, so it is not expected.
 */
export function improveNotesNotRecorded(writes: ImproveNotesWrites, artifact: ImproveArtifact): string[] {
  const stored = new Map(artifact.suggestions.map(item => [item.id, item]));
  const touched = new Set(artifact.history.map(entry => entry.suggestionId));
  // Two subjects with one key are one suggestion, and the last one is what stays.
  const ideas = new Map(writes.contributions.map(item => [
    improveIdeaSuggestionId(item.moduleName, item.ideaKey ?? ''), item.proposedChange,
  ]));
  const missing = [...ideas].filter(([id, change]) => stored.get(id)?.proposedChange !== change).map(([id]) => id);
  for (const review of writes.reviews) {
    if (touched.has(review.id)) continue;
    const item = stored.get(review.id);
    if (!item || item.priority !== review.priority || item.baseRevision !== review.baseRevision
      || (review.motivation !== undefined && item.motivation !== review.motivation)) missing.push(review.id);
  }
  return missing;
}
