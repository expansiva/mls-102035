/// <mls fileReference="_102035_/l2/agentIntegrationScan/helpers/cursor.ts" enhancement="_blank" />

import type { ScanInvocation, ScanMode } from '/_102035_/l2/agentIntegrationScan/helpers/invocation.js';
import { SCAN_CEILING_USD } from '/_102035_/l2/agentIntegrationScan/helpers/limits.js';

/**
 * One call to the model, in the order of the run: `[batch, from, to, inputTokens, outputTokens, usd]`.
 * `from` and `to` are pair indexes (`to` excluded). Tokens are null when the trace did not give them.
 */
export type ScanCall = [number, number, number, number | null, number | null, number];

/**
 * What the next step needs to go on. It travels in `step.prompt`, and the task keeps that text of every finished step, so
 * it stays small: the answers are NOT here, each batch writes them in its own result step.
 */
export interface ScanCursor {
  v: 1;
  mode: ScanMode;
  ceilingUsd: number;
  batchSize: number;
  /** First pair of this run. */
  start: number;
  /** One past the last pair of this run: `start + 1` in a probe, the number of pairs in a scan. */
  end: number;
  /** Pairs in the file. */
  total: number;
  /** Index of the next pair to ask. The run is resumed from here. */
  next: number;
  /** Number of the next batch, from 1. */
  batchNo: number;
  /** Spent by earlier runs, from the invocation. */
  spentBeforeUsd: number;
  /** Questions the model refused so far (`index: null`, `refused: true`): kept and counted, they do not stop the run. */
  refused: number;
  calls: ScanCall[];
}

export function initialCursor(invocation: ScanInvocation, total: number): ScanCursor {
  if (invocation.from >= total) throw new Error(`from ${invocation.from} is outside the ${total} pairs.`);
  return {
    v: 1,
    mode: invocation.mode,
    ceilingUsd: invocation.ceilingUsd,
    batchSize: invocation.batchSize,
    start: invocation.from,
    end: invocation.mode === 'probe' ? invocation.from + 1 : total,
    total,
    next: invocation.from,
    batchNo: 1,
    spentBeforeUsd: invocation.spentUsd,
    refused: 0,
    calls: [],
  };
}

export function serializeCursor(cursor: ScanCursor): string {
  return JSON.stringify(cursor);
}

function isInt(value: unknown, min: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min;
}

export function parseCursor(text: string): ScanCursor {
  let raw: unknown;
  try { raw = JSON.parse(text); }
  catch (error) {
    console.error('[agentIntegrationScan] the cursor is not JSON', error);
    throw new Error('The step prompt is not a scan cursor.');
  }
  const c = raw as Partial<ScanCursor> | null;
  const ok = !!c && typeof c === 'object' && c.v === 1 && (c.mode === 'probe' || c.mode === 'scan')
    && typeof c.ceilingUsd === 'number' && c.ceilingUsd > 0
    && isInt(c.batchSize, 1) && isInt(c.start, 0) && isInt(c.end, 1) && isInt(c.total, 1) && isInt(c.next, 0)
    && isInt(c.batchNo, 1) && typeof c.spentBeforeUsd === 'number' && c.spentBeforeUsd >= 0 && isInt(c.refused, 0)
    && Array.isArray(c.calls) && c.start <= c.next && c.next <= c.end && c.end <= c.total;
  if (!ok) throw new Error('The scan cursor has an invalid shape.');
  return c as ScanCursor;
}

/** The ceiling that holds: the cursor's, and never above the hard ceiling, whatever the cursor says. */
export function effectiveCeilingUsd(cursor: ScanCursor): number {
  return Math.min(cursor.ceilingUsd, SCAN_CEILING_USD);
}

const round6 = (value: number): number => Math.round(value * 1_000_000) / 1_000_000;

/** Spent so far, earlier runs included. */
export function spentUsd(cursor: ScanCursor): number {
  return round6(cursor.spentBeforeUsd + cursor.calls.reduce((sum, call) => sum + call[5], 0));
}

export type CeilingStop = { stop: false } | { stop: true; why: 'spent' | 'projected'; spentUsd: number; ceilingUsd: number; lastBatchUsd: number };

/**
 * Whether the next batch may be sent. It may not when the spent amount already reached the ceiling, nor when it would
 * pass it if the next batch cost what the last one did: the check runs BEFORE the send, so the ceiling is not
 * crossed by one batch more.
 */
export function ceilingCheck(cursor: ScanCursor): CeilingStop {
  const ceilingUsd = effectiveCeilingUsd(cursor);
  const spent = spentUsd(cursor);
  const lastBatchUsd = cursor.calls.length ? cursor.calls[cursor.calls.length - 1][5] : 0;
  if (spent >= ceilingUsd) return { stop: true, why: 'spent', spentUsd: spent, ceilingUsd, lastBatchUsd };
  if (spent + lastBatchUsd > ceilingUsd) return { stop: true, why: 'projected', spentUsd: spent, ceilingUsd, lastBatchUsd };
  return { stop: false };
}
