/// <mls fileReference="_102035_/l2/agentIntegrationScan/helpers/result.ts" enhancement="_blank" />

import { REFUSED_INDEX, type BatchOutcome } from '/_102035_/l2/agentIntegrationScan/helpers/answer.js';
import type { ScanBatch } from '/_102035_/l2/agentIntegrationScan/helpers/batch.js';
import { spentUsd, effectiveCeilingUsd, type ScanCursor } from '/_102035_/l2/agentIntegrationScan/helpers/cursor.js';
import { SCAN_OPTIONS } from '/_102035_/l2/agentIntegrationScan/helpers/limits.js';
import { pairId, pairIndex, type ScanData } from '/_102035_/l2/agentIntegrationScan/helpers/pairs.js';

/** `scan20-b0007-done`: the result step that keeps the answers of batch 7. */
export function batchStepId(batchNo: number): string {
  return `scan20-b${String(batchNo).padStart(4, '0')}-done`;
}
const BATCH_STEP = /^scan20-b(\d{4})-done$/u;

export const FINAL_STEP_ID = 'scan20-done' as const;

/** Rounded so 3,994 rows stay small: four decimals are far below what a triage of yes/no/maybe can use. */
const round4 = (value: number): number => Math.round(value * 10_000) / 10_000;

/** `[pairIndex, optionIndex | REFUSED_INDEX, confidence | null, probabilities | null]` */
export type BatchRow = [number, number, number | null, number[] | null];

/** What a batch result step carries. */
export interface BatchRecord {
  batch: number;
  from: number;
  to: number;
  /** Position of the need in the needs file. */
  need: number;
  /** The rows of the pairs that have an answer, refusals included (index -1). */
  rows: BatchRow[];
  /** Ids of the pairs of this batch that got no answer: their part failed. */
  unanswered: string[];
}

export function batchRecord(batch: ScanBatch, outcome: BatchOutcome): BatchRecord {
  const rows: BatchRow[] = [];
  for (const answer of [...outcome.answered, ...outcome.refused]) {
    const index = pairIndex(answer.id);
    if (index === null) continue;
    rows.push([
      index,
      answer.index === null ? REFUSED_INDEX : answer.index,
      answer.confidence === null ? null : round4(answer.confidence),
      answer.probabilities ? answer.probabilities.map(round4) : null,
    ]);
  }
  rows.sort((a, b) => a[0] - b[0]);
  return {
    batch: batch.batchNo,
    from: batch.from,
    to: batch.to,
    need: batch.run.ref,
    rows,
    unanswered: outcome.unanswered.map(answer => answer.id),
  };
}

export type ScanStatus =
  | 'complete'
  | 'probe_done'
  | 'partial'
  | 'ceiling'
  | 'invalid_response'
  | 'provider_error'
  | 'cost_unreadable'
  | 'internal_error';

export interface ScanStop {
  /** What ended the run. `complete` and `probe_done` are the two that ended as planned. */
  status: ScanStatus;
  detail: string;
  /** The `llm.*` code when the proxy refused the call. */
  errorCode?: string;
  /** The raw text the run stopped on: an answer excerpt or the error lines of the trace. */
  raw?: string | string[];
  /** On `partial`: the batch, the ids that were answered and the ones that were not. */
  partial?: { batch: number; answered: string[]; unanswered: string[] };
  /** On a probe: the call lines of the trace, to read the cost and the model by eye. */
  probe?: { parsed: true; rawAnswer: string; callLines: string[] };
}

function sorted(records: readonly BatchRecord[]): BatchRecord[] {
  return [...records].sort((a, b) => a.batch - b.batch);
}

/** The batch records written by the steps of this task, read back from its tree. A record of a later run wins. */
export function readBatchRecords(steps: readonly mls.msg.AIPayload[]): BatchRecord[] {
  const out: BatchRecord[] = [];
  for (const step of steps) {
    if (step.type !== 'result' || !BATCH_STEP.test(step.planning?.planId ?? '')) continue;
    try {
      const value = JSON.parse(step.result) as BatchRecord;
      if (Array.isArray(value?.rows)) out.push(value);
    } catch (error) {
      console.error(`[agentIntegrationScan] ${step.planning?.planId} is not JSON`, error);
    }
  }
  return sorted(out);
}

export interface FinalInput {
  stop: ScanStop;
  cursor: ScanCursor;
  data: ScanData;
  /** Every batch record of the run, the one just made included. */
  records: readonly BatchRecord[];
}

/** The compact, self-contained result of the run: one JSON text, read by the supervisor from the task. */
export function buildFinalResult(input: FinalInput): Record<string, unknown> {
  const { stop, cursor, data } = input;
  const needRefs = new Map<number, number>();
  const needs: Array<{ key: string; inbound: string; from: string; event: string }> = [];
  const offerRefs = new Map<string, number>();
  const offers: Array<[string, string]> = [];
  const rows: Array<[number, number, number, number, number | null, number[] | null, 0 | 1]> = [];
  const unanswered: string[] = [];
  const byPair = new Map<number, BatchRow>();
  for (const record of input.records) {
    for (const row of record.rows) byPair.set(row[0], row);
    for (const id of record.unanswered) unanswered.push(id);
  }
  for (const [index, row] of [...byPair.entries()].sort((a, b) => a[0] - b[0])) {
    const pair = data.pairs[index];
    const run = data.runs.find(item => index >= item.from && index < item.to);
    if (!pair || !run) continue;
    let needRef = needRefs.get(run.ref);
    if (needRef === undefined) {
      needRef = needs.length;
      needRefs.set(run.ref, needRef);
      needs.push({ key: run.needKey, inbound: run.need.inbound, from: run.need.from, event: run.need.event });
    }
    const offerKey = `${pair.offer}|${pair.offerEvent}`;
    let offerRef = offerRefs.get(offerKey);
    if (offerRef === undefined) {
      offerRef = offers.length;
      offerRefs.set(offerKey, offerRef);
      offers.push([pair.offer, pair.offerEvent]);
    }
    rows.push([index, needRef, offerRef, row[1], row[2], row[3], pair.declared ? 1 : 0]);
  }

  const counts = { answered: 0, refused: 0, unanswered: unanswered.length, byOption: Object.fromEntries(SCAN_OPTIONS.map(option => [option, 0])) as Record<string, number> };
  for (const row of rows) {
    if (row[3] === REFUSED_INDEX) counts.refused += 1;
    else {
      counts.answered += 1;
      counts.byOption[SCAN_OPTIONS[row[3]]] += 1;
    }
  }

  const missing = expectedBatches(cursor).filter(batch => !input.records.some(record => record.batch === batch));
  const spent = spentUsd(cursor);
  return {
    schema: 'integration-scan/1',
    status: stop.status,
    stop,
    mode: cursor.mode,
    range: { start: cursor.start, next: cursor.next, end: cursor.end, total: cursor.total },
    /** Where to start a re-run: the first pair with no answer when a stop left some, else where the run ended. */
    resumeFrom: unanswered.length ? Math.min(...unanswered.map(id => pairIndex(id) ?? cursor.next)) : cursor.next,
    classificacao: {
      idFormat: `${pairId(0)}: "p" + the 4-digit index of the pair in the pairs file (0-based)`,
      options: [...SCAN_OPTIONS],
      refusedIndex: REFUSED_INDEX,
      columns: ['pair', 'need', 'offer', 'index', 'confidence', 'probabilities', 'declared'],
      needs,
      offers,
      rows,
      /** Batches the run called the model for and that have no rows here: the call that stopped the run, or a record the task did not give back. */
      batchesWithoutRows: missing,
    },
    counts,
    unanswered,
    custo: {
      ceilingUsd: effectiveCeilingUsd(cursor),
      spentBeforeUsd: cursor.spentBeforeUsd,
      spentUsd: spent,
      precision: 'collab-messages records the cost with 4 decimals; tokens are exact',
      total: {
        batches: cursor.calls.length,
        questions: cursor.calls.reduce((sum, call) => sum + (call[2] - call[1]), 0),
        inputTokens: sumKnown(cursor.calls.map(call => call[3])),
        outputTokens: sumKnown(cursor.calls.map(call => call[4])),
        usd: Math.round((spent - cursor.spentBeforeUsd) * 1_000_000) / 1_000_000,
      },
      columns: ['batch', 'from', 'to', 'inputTokens', 'outputTokens', 'usd'],
      batches: cursor.calls,
    },
  };
}

function sumKnown(values: ReadonlyArray<number | null>): number | null {
  const known = values.filter((value): value is number => value !== null);
  return known.length ? known.reduce((sum, value) => sum + value, 0) : null;
}

/** The batch numbers this run made (the cursor knows how many calls it made). */
function expectedBatches(cursor: ScanCursor): number[] {
  return cursor.calls.map(call => call[0]);
}
