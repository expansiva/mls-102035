/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/practices27/gate.ts" enhancement="_blank" />

import { isRecord } from '/_102035_/l2/agentImproveSolution/helpers/intents.js';

// The reader of the tool arguments. An unknown or repeated practice does not enter.
// A known practice with no answer, or a fit with an empty required text, fails the step.

export const IMPROVE_PRACTICES_TOOL = 'submitImprovePractices' as const;

export interface ImprovePracticeAnswer {
  practice: string;
  fits: boolean;
  evidence: string;
  reason: string;
  title: string;
  today: string;
  matters: string;
  effect: string;
  change: string;
}

export type ImprovePracticesRead = { ok: true; answers: ImprovePracticeAnswer[] } | { ok: false; message: string };

const TEXT_FIELDS = ['evidence', 'reason', 'title', 'today', 'matters', 'effect', 'change'] as const;
const REQUIRED_WHEN_FITS = ['title', 'today', 'matters', 'change'] as const;

function fail(message: string): ImprovePracticesRead {
  return { ok: false, message };
}

/**
 * With `known`, keeps the first answer of each named practice, in that order, and requires every one.
 * Without `known`, checks only the shape and the required texts, so an older receipt still reads
 * after another practice file appears.
 */
export function readImprovePracticesAnswer(payload: unknown, known?: readonly string[]): ImprovePracticesRead {
  if (!isRecord(payload) || !Array.isArray(payload.answers)) {
    return fail('The answer is not an object with an `answers` list.');
  }
  const kept = new Map<string, ImprovePracticeAnswer>();
  for (const [index, raw] of payload.answers.entries()) {
    const where = `Answer ${index + 1}`;
    if (!isRecord(raw)) return fail(`${where} is not an object.`);
    const practice = typeof raw.practice === 'string' ? raw.practice.trim() : null;
    if (!practice || typeof raw.fits !== 'boolean') {
      return fail(`${where}: practice must be text and fits a boolean.`);
    }
    const texts = {} as Record<typeof TEXT_FIELDS[number], string>;
    for (const field of TEXT_FIELDS) {
      const value = raw[field];
      if (typeof value !== 'string') return fail(`${where}: ${field} must be text.`);
      texts[field] = value.trim();
    }
    if (kept.has(practice)) continue;
    if (known && !known.includes(practice)) continue;
    kept.set(practice, { practice, fits: raw.fits, ...texts });
  }
  const answers: ImprovePracticeAnswer[] = [];
  const ordered = known ?? [...kept.keys()];
  for (const practice of ordered) {
    const answer = kept.get(practice);
    if (!answer) return fail(`Practice ${practice} has no answer.`);
    if (answer.fits && REQUIRED_WHEN_FITS.some(field => answer[field] === '')) {
      return fail(`Practice ${practice} fits and is missing title, today, matters or change.`);
    }
    answers.push(answer);
  }
  return { ok: true, answers };
}
