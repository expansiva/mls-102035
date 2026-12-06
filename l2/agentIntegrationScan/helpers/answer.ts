/// <mls fileReference="_102035_/l2/agentIntegrationScan/helpers/answer.ts" enhancement="_blank" />

import type { ScanBatch } from '/_102035_/l2/agentIntegrationScan/helpers/batch.js';
import { SCAN_OPTIONS } from '/_102035_/l2/agentIntegrationScan/helpers/limits.js';
import { pairIndex } from '/_102035_/l2/agentIntegrationScan/helpers/pairs.js';

/** What a refused question carries as index in the rows. */
export const REFUSED_INDEX = -1 as const;

/** The answer of one question, as `/v1/decisions` gives it (`mapAnswer` in collab-llm). */
export interface DecisionAnswer {
  id: string;
  /** The chosen option, or null for a refusal or a failed part. */
  index: number | null;
  confidence: number | null;
  /** One number per option, in option order. */
  probabilities: number[] | null;
  refused: boolean;
  /** `timeout`, `provider` or `rate_limited` when the part of this question failed. */
  error: string | null;
}

export interface ParsedDecision {
  partial: boolean;
  answers: DecisionAnswer[];
}

export type DecisionFailureCode = 'unparsable' | 'no_answers' | 'bad_answer' | 'ids_differ';

/** The answer does not have the format. It carries the raw text so the run stops with something to read. */
export class DecisionResponseError extends Error {
  constructor(readonly code: DecisionFailureCode, message: string, readonly raw: string) {
    super(message);
    this.name = 'DecisionResponseError';
  }
}

/** The part of the raw answer worth keeping in a result: the answer can be large and the result is not. */
export const RAW_EXCERPT_CHARS = 2_000;

export function rawExcerpt(value: unknown): string {
  const text = typeof value === 'string' ? value : safeStringify(value);
  return text.length > RAW_EXCERPT_CHARS ? `${text.slice(0, RAW_EXCERPT_CHARS)}...[${text.length} characters]` : text;
}

function safeStringify(value: unknown): string {
  try { return JSON.stringify(value) ?? String(value); }
  catch { return String(value); }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** Text between a leading and a trailing fence line, with or without `json` after the opening fence. */
export function stripFence(text: string): string {
  const trimmed = text.trim();
  const lines = trimmed.split('\n');
  if (lines.length > 1 && lines[0].startsWith('```') && lines[lines.length - 1].trim().endsWith('```')) {
    return lines.slice(1, -1).join('\n').trim();
  }
  return trimmed;
}

/**
 * Finds `{ answers, partial? }` in what collab-messages hands to the after hook. The real shape, from the source: the
 * message text is parsed as a step; it has no `type`, so the engine marks it `status: 'failed'` and `type: 'result'`
 * with `result: 'Error, step type not recognized'` and leaves `answers` and `partial` on the same object. So `answers` is
 * read first and `status` and `result` are never an outcome. The other shapes (text, fence, `flexible`, a whole chat
 * completion) are read too, so a host that unwraps it differently does not break the run.
 */
export function unwrapDecisionPayload(value: unknown, depth = 0): Record<string, unknown> {
  const raw = rawExcerpt(value);
  if (depth > 3) throw new DecisionResponseError('no_answers', 'The answer nests deeper than expected.', raw);
  if (typeof value === 'string') {
    let parsed: unknown;
    try { parsed = JSON.parse(stripFence(value)); }
    catch (error) {
      throw new DecisionResponseError('unparsable', `The answer text is not JSON: ${error instanceof Error ? error.message : String(error)}`, raw);
    }
    return unwrapDecisionPayload(parsed, depth + 1);
  }
  if (!isRecord(value)) throw new DecisionResponseError('no_answers', 'The answer is not a JSON object.', raw);
  if (Array.isArray(value.answers)) return value;
  if (value.type === 'flexible' && value.result !== undefined) return unwrapDecisionPayload(value.result, depth + 1);
  const choices = value.choices;
  if (Array.isArray(choices) && isRecord(choices[0]) && isRecord(choices[0].message)) {
    return unwrapDecisionPayload(choices[0].message.content, depth + 1);
  }
  throw new DecisionResponseError('no_answers', 'The answer has no "answers" list.', raw);
}

function badAnswer(message: string, item: unknown): DecisionResponseError {
  return new DecisionResponseError('bad_answer', message, rawExcerpt(item));
}

function readAnswer(item: unknown, optionCount: number): DecisionAnswer {
  if (!isRecord(item) || typeof item.id !== 'string') throw badAnswer('An answer has no id.', item);
  const id = item.id;
  const index = item.index;
  if (index !== null && index !== undefined && (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= optionCount)) {
    throw badAnswer(`The answer ${id} has an index outside the ${optionCount} options.`, item);
  }
  const confidence = item.confidence;
  if (confidence !== undefined && (typeof confidence !== 'number' || !Number.isFinite(confidence))) {
    throw badAnswer(`The answer ${id} has a confidence that is not a number.`, item);
  }
  const probabilities = item.probabilities;
  if (probabilities !== undefined && (!Array.isArray(probabilities) || probabilities.length !== optionCount
    || probabilities.some(p => typeof p !== 'number' || !Number.isFinite(p)))) {
    throw badAnswer(`The answer ${id} has probabilities that do not match the ${optionCount} options.`, item);
  }
  const refused = item.refused === true;
  const error = typeof item.error === 'string' ? item.error : null;
  if ((index === null || index === undefined) && !refused && error === null) {
    throw badAnswer(`The answer ${id} has no index, and neither a refusal nor an error to explain it.`, item);
  }
  return {
    id,
    index: typeof index === 'number' ? index : null,
    confidence: typeof confidence === 'number' ? confidence : null,
    probabilities: Array.isArray(probabilities) ? probabilities as number[] : null,
    refused,
    error,
  };
}

/** Reads and checks the answer of a batch. Throws `DecisionResponseError` with the raw text on any deviation. */
export function parseDecisionResponse(value: unknown, optionCount: number = SCAN_OPTIONS.length): ParsedDecision {
  const body = unwrapDecisionPayload(value);
  const list = body.answers as unknown[];
  const answers = list.map(item => readAnswer(item, optionCount));
  const partial = body.partial === true || answers.some(answer => answer.error !== null);
  return { partial, answers };
}

/** The answers of a batch, matched to its questions. */
export interface BatchOutcome {
  /** Answered with an option. */
  answered: DecisionAnswer[];
  /** The model refused the question: a final answer, kept in the rows as `REFUSED_INDEX`. */
  refused: DecisionAnswer[];
  /** The part of the question failed: no answer. */
  unanswered: DecisionAnswer[];
}

/** The ids must be exactly the ids of the batch, once each: anything else is not an answer to this batch. */
export function reconcileAnswers(parsed: ParsedDecision, batch: ScanBatch): BatchOutcome {
  const expected = new Set(batch.questions.map(question => question.id));
  const seen = new Set<string>();
  for (const answer of parsed.answers) {
    if (!expected.has(answer.id)) {
      throw new DecisionResponseError('ids_differ', `The answer ${answer.id} is not a question of batch ${batch.batchNo}.`, rawExcerpt(parsed.answers));
    }
    if (seen.has(answer.id)) {
      throw new DecisionResponseError('ids_differ', `The answer ${answer.id} comes twice.`, rawExcerpt(parsed.answers));
    }
    seen.add(answer.id);
  }
  if (seen.size !== expected.size) {
    const missing = [...expected].filter(id => !seen.has(id));
    throw new DecisionResponseError('ids_differ', `${missing.length} question(s) of batch ${batch.batchNo} have no answer: ${missing.slice(0, 5).join(', ')}.`, rawExcerpt(parsed.answers));
  }
  const outcome: BatchOutcome = { answered: [], refused: [], unanswered: [] };
  for (const answer of parsed.answers) {
    if (answer.error !== null) outcome.unanswered.push(answer);
    else if (answer.index === null) outcome.refused.push(answer);
    else outcome.answered.push(answer);
  }
  return outcome;
}

/** Index of the first pair among the given answers, or null when there is none. */
export function firstPairIndex(answers: readonly DecisionAnswer[]): number | null {
  const indexes = answers.map(answer => pairIndex(answer.id)).filter((value): value is number => value !== null);
  return indexes.length ? Math.min(...indexes) : null;
}
