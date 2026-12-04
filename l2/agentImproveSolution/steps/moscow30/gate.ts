/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/moscow30/gate.ts" enhancement="_blank" />

import { isRecord } from '/_102035_/l2/agentImproveSolution/helpers/intents.js';

export const IMPROVE_MAX_SUGGESTIONS = 10;
export const IMPROVE_PRIORITIES = ['must', 'should', 'could', 'wont'] as const;
export const IMPROVE_BASES = ['request', 'essential', 'idea'] as const;
export type ImprovePriority = typeof IMPROVE_PRIORITIES[number];
export type ImproveBasis = typeof IMPROVE_BASES[number];

export interface ImproveSuggestion {
  priority: ImprovePriority;
  title: string;
  value: { gain: string; who: string; example: string };
  basis: ImproveBasis;
  /** A passage of the request, word for word. Empty unless `basis` is `request`. */
  requestQuote: string;
  /** What enters the L4. */
  change: string;
}

/** The three checks of this step, and the refusal of an answer that is not a list of suggestions at all. */
export const IMPROVE_GATE_CODES = ['IMPROVE_TOO_MANY', 'IMPROVE_QUOTE', 'IMPROVE_MUST_BASIS', 'IMPROVE_UNREADABLE'] as const;
export type ImproveGateCode = typeof IMPROVE_GATE_CODES[number];

export interface ImproveGateIssue {
  code: ImproveGateCode;
  message: string;
}

export type ImproveRead = { ok: true; suggestions: ImproveSuggestion[] } | { ok: false; issue: ImproveGateIssue };

function unreadable(message: string): ImproveRead {
  return { ok: false, issue: { code: 'IMPROVE_UNREADABLE', message } };
}

function asText(value: unknown): string | null {
  return typeof value === 'string' ? value.trim() : null;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  return allowed.find(item => item === value) ?? null;
}

/**
 * Reads the tool arguments as typed suggestions; it only narrows types, the three checks come after.
 * A quote on an item whose basis is not `request` is dropped: the quote only means something there.
 */
export function readImproveSuggestions(payload: unknown): ImproveRead {
  if (!isRecord(payload) || !Array.isArray(payload.suggestions)) {
    return unreadable('The answer is not an object with a `suggestions` list.');
  }
  const suggestions: ImproveSuggestion[] = [];
  for (const [index, raw] of payload.suggestions.entries()) {
    const where = `Item ${index + 1}`;
    if (!isRecord(raw) || !isRecord(raw.value)) return unreadable(`${where} is not an object with a \`value\` object.`);
    const priority = oneOf(raw.priority, IMPROVE_PRIORITIES);
    const basis = oneOf(raw.basis, IMPROVE_BASES);
    const title = asText(raw.title);
    const change = asText(raw.change);
    const gain = asText(raw.value.gain);
    const who = asText(raw.value.who);
    const example = asText(raw.value.example);
    const quote = asText(raw.requestQuote);
    if (!priority) return unreadable(`${where}: priority must be one of ${IMPROVE_PRIORITIES.join(', ')}.`);
    if (!basis) return unreadable(`${where}: basis must be one of ${IMPROVE_BASES.join(', ')}.`);
    if (title === null || change === null || gain === null || who === null || example === null || quote === null) {
      return unreadable(`${where}: title, value (gain, who, example), requestQuote and change must all be text.`);
    }
    suggestions.push({
      priority, title, value: { gain, who, example }, basis,
      requestQuote: basis === 'request' ? quote : '', change,
    });
  }
  return { ok: true, suggestions };
}

/** Lower case, one space between words, no space at the ends: the comparison of a quote with the request. */
export function normalizeQuoteText(text: string): string {
  return text.toLowerCase().replace(/\s+/gu, ' ').trim();
}

function label(index: number, item: ImproveSuggestion): string {
  return `Item ${index + 1} ("${item.title}")`;
}

/**
 * The checks of the agent on its own answer, all of them, so one repair fixes everything at once:
 *  1. at most 10 items;
 *  2. `basis: request` needs a `requestQuote` that is in the request (ignoring case and repeated spaces);
 *  3. `must` only with basis `request` or `essential`.
 */
export function checkImproveSuggestions(suggestions: readonly ImproveSuggestion[], sourcePrompt: string): ImproveGateIssue[] {
  const issues: ImproveGateIssue[] = [];
  if (suggestions.length > IMPROVE_MAX_SUGGESTIONS) {
    issues.push({
      code: 'IMPROVE_TOO_MANY',
      message: `The list has ${suggestions.length} items and at most ${IMPROVE_MAX_SUGGESTIONS} are allowed. Keep the ${IMPROVE_MAX_SUGGESTIONS} best, the best first, and drop the rest.`,
    });
  }
  const request = normalizeQuoteText(sourcePrompt);
  suggestions.forEach((item, index) => {
    if (item.basis === 'request') {
      const quote = normalizeQuoteText(item.requestQuote);
      if (!quote) {
        issues.push({
          code: 'IMPROVE_QUOTE',
          message: `${label(index, item)} has basis request but an empty requestQuote. Copy a passage of the request word for word, or change the basis to essential or idea.`,
        });
      } else if (!request.includes(quote)) {
        issues.push({
          code: 'IMPROVE_QUOTE',
          message: `${label(index, item)} has a requestQuote that is not in the request. Copy a passage of the request word for word (case and repeated spaces do not matter), or change the basis to essential or idea.`,
        });
      }
    }
    if (item.priority === 'must' && item.basis === 'idea') {
      issues.push({
        code: 'IMPROVE_MUST_BASIS',
        message: `${label(index, item)} is must with basis idea. A must needs basis request or essential: lower the priority to should or could, or change the basis.`,
      });
    }
  });
  return issues;
}

/** The text the model reads on the repair attempt. */
export function formatImproveGate(issues: readonly ImproveGateIssue[]): string {
  return [
    'The previous answer was refused:',
    ...issues.map(issue => `- ${issue.code}: ${issue.message}`),
    'Answer again with the whole corrected list.',
  ].join('\n');
}
