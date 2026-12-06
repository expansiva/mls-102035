/// <mls fileReference="_102035_/l2/agentIntegrationScan/helpers/batch.ts" enhancement="_blank" />

import type { ScanCursor } from '/_102035_/l2/agentIntegrationScan/helpers/cursor.js';
import { DECISION_LIMITS, SCAN_OPTIONS } from '/_102035_/l2/agentIntegrationScan/helpers/limits.js';
import { pairId, runOf, type ScanData, type ScanPair, type ScanRun } from '/_102035_/l2/agentIntegrationScan/helpers/pairs.js';

/** The case the questions of a batch refer to: ONE need, as one arrival creates it. */
export interface ScanState {
  need: {
    field: string;
    type: string;
    to: string[] | null;
    description: string;
    arrival: { inbound: string; from: string; event: string };
  };
}

export interface ScanQuestion {
  id: string;
  instructions: string;
  options: string[];
}

export interface ScanBatch {
  batchNo: number;
  /** Pair indexes `[from, to)`, all inside one run. */
  from: number;
  to: number;
  run: ScanRun;
  pairs: ScanPair[];
  state: ScanState;
  questions: ScanQuestion[];
  /** The whole user message: only `{ state, questions }`, as JSON. */
  humanPrompt: string;
}

/**
 * Batching, by design:
 *  - a request has ONE `state`, so a batch holds the pairs of ONE need (one run of the pairs file) and the state is that need;
 *  - collab-llm sends the whole state to every part of `partSize` questions, so the state stays small and the offer of
 *    each pair goes in the `instructions` of its own question: offers in the state would be sent about
 *    `batchSize / partSize` times each;
 *  - a batch never crosses a run, never has more than `cursor.batchSize` pairs (itself at most `maxQuestions`), and the
 *    run is cut in order, so the next batch starts exactly where this one ends.
 */
export function planBatch(cursor: ScanCursor, data: ScanData): ScanBatch | null {
  if (cursor.next >= cursor.end) return null;
  const run = runOf(data.runs, cursor.next);
  const size = Math.min(cursor.batchSize, DECISION_LIMITS.maxQuestions);
  const to = Math.min(run.to, cursor.next + size, cursor.end);
  const pairs = data.pairs.slice(cursor.next, to);
  const state = stateOf(run);
  const questions = pairs.map((pair, offset) => questionOf(cursor.next + offset, pair));
  return {
    batchNo: cursor.batchNo,
    from: cursor.next,
    to,
    run,
    pairs,
    state,
    questions,
    humanPrompt: JSON.stringify({ state, questions }),
  };
}

export function stateOf(run: ScanRun): ScanState {
  const { need } = run;
  return {
    need: {
      field: run.needKey,
      type: need.type,
      to: need.to,
      description: need.description,
      arrival: { inbound: need.inbound, from: need.from, event: need.event },
    },
  };
}

/**
 * The sentence the leader's order gives, then the offer this question is about. The wording is data for the model, not
 * text of this code: the escapes keep the source ASCII.
 */
export const QUESTION_SENTENCE = 'O campo oferecido pode preencher o campo necess\u00e1rio?';

export function questionOf(index: number, pair: ScanPair): ScanQuestion {
  const description = pair.offerDescription.trim();
  const instructions = [
    QUESTION_SENTENCE,
    `Campo oferecido: ${pair.offer} (tipo ${pair.offerType}), publicado pelo evento ${pair.offerEvent}.`,
    ...(description ? [`Descri\u00e7\u00e3o do campo oferecido: ${description}`] : []),
  ].join(' ');
  return { id: pairId(index), instructions, options: [...SCAN_OPTIONS] };
}
