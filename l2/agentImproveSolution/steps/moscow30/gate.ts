/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/moscow30/gate.ts" enhancement="_blank" />

import { isRecord } from '/_102035_/l2/agentImproveSolution/helpers/intents.js';

// No gate lives here any more: the prompt and the description ask for at most 10, the quote is only a field and
// "a must is only what comes from the request" is in the prompt. The result is the judge. An 11th suggestion is kept.
// This file is the reader of the tool arguments: it types them, it does not judge their content.

export const IMPROVE_PRIORITIES = ['must', 'should', 'could', 'wont'] as const;
export const IMPROVE_BASES = ['request', 'essential', 'idea'] as const;
export type ImprovePriority = typeof IMPROVE_PRIORITIES[number];
export type ImproveBasis = typeof IMPROVE_BASES[number];

/** Theme id the tool asks for: lowerCamel, non-empty. The gate checks the shape, not the wording. */
export const IMPROVE_KEY_PATTERN = /^[a-z][a-zA-Z0-9]*$/u;

export interface ImproveSuggestion {
  /** Stable theme id. The same theme keeps the same key across rounds. */
  key: string;
  priority: ImprovePriority;
  title: string;
  value: { gain: string; who: string; example: string };
  basis: ImproveBasis;
  /** A passage of the request, word for word; the schema asks for an empty string unless `basis` is `request`. */
  requestQuote: string;
  /** What enters the L4. */
  change: string;
}

export type ImproveRead = { ok: true; suggestions: ImproveSuggestion[] } | { ok: false; message: string };

function notReadable(message: string): ImproveRead {
  return { ok: false, message };
}

function asText(value: unknown): string | null {
  return typeof value === 'string' ? value.trim() : null;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  return allowed.find(item => item === value) ?? null;
}

/** Reads the tool arguments as typed suggestions: only the format, never the content (the quote is kept as it came). */
export function readImproveSuggestions(payload: unknown): ImproveRead {
  if (!isRecord(payload) || !Array.isArray(payload.suggestions)) {
    return notReadable('The answer is not an object with a `suggestions` list.');
  }
  const suggestions: ImproveSuggestion[] = [];
  const seenKeys = new Set<string>();
  for (const [index, raw] of payload.suggestions.entries()) {
    const where = `Item ${index + 1}`;
    if (!isRecord(raw) || !isRecord(raw.value)) return notReadable(`${where} is not an object with a \`value\` object.`);
    const key = asText(raw.key);
    const priority = oneOf(raw.priority, IMPROVE_PRIORITIES);
    const basis = oneOf(raw.basis, IMPROVE_BASES);
    const title = asText(raw.title);
    const change = asText(raw.change);
    const gain = asText(raw.value.gain);
    const who = asText(raw.value.who);
    const example = asText(raw.value.example);
    const quote = asText(raw.requestQuote);
    if (!key || !IMPROVE_KEY_PATTERN.test(key)) return notReadable(`${where}: key must be lowerCamel and non-empty.`);
    if (seenKeys.has(key)) return notReadable(`${where}: key \`${key}\` is repeated in this round.`);
    seenKeys.add(key);
    if (!priority) return notReadable(`${where}: priority must be one of ${IMPROVE_PRIORITIES.join(', ')}.`);
    if (!basis) return notReadable(`${where}: basis must be one of ${IMPROVE_BASES.join(', ')}.`);
    if (title === null || change === null || gain === null || who === null || example === null || quote === null) {
      return notReadable(`${where}: title, value (gain, who, example), requestQuote and change must all be text.`);
    }
    suggestions.push({ key, priority, title, value: { gain, who, example }, basis, requestQuote: quote, change });
  }
  return { ok: true, suggestions };
}
