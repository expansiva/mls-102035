/// <mls fileReference="_102035_/l2/agentIntegrationScan/helpers/invocation.ts" enhancement="_blank" />

import { DECISION_LIMITS, PROBE_BATCH_SIZE, SCAN_CEILING_USD, SCAN_DEFAULT_BATCH_SIZE } from '/_102035_/l2/agentIntegrationScan/helpers/limits.js';

export const SCAN_AGENT_NAME = 'agentIntegrationScan' as const;

export type ScanMode = 'probe' | 'scan';

export interface ScanInvocation {
  /** `probe`: one batch with one question. `scan`: every pair from `from` on. */
  mode: ScanMode;
  /** Ceiling of the accumulated cost in USD, at most `SCAN_CEILING_USD`. */
  ceilingUsd: number;
  /** Questions per batch. Always `PROBE_BATCH_SIZE` in a probe. */
  batchSize: number;
  /** Index of the first pair (0-based, the number in the pair id). A re-run after a stop starts from the `resumeFrom` of the result. */
  from: number;
  /** What earlier runs already spent, so the ceiling holds across a resumed run. */
  spentUsd: number;
}

const PREFIX = /^@@agentIntegrationScan(?:\s+|$)/u;
const ALLOWED = new Set(['mode', 'ceilingUsd', 'batchSize', 'from', 'spentUsd']);

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** Reads `@@agentIntegrationScan {"mode":"probe"|"scan", ...}`. Every refusal says why; nothing is clamped silently. */
export function parseScanInvocation(value: string | unknown): ScanInvocation {
  let raw: unknown = value;
  if (typeof value === 'string') {
    const body = value.trim().replace(PREFIX, '').trim();
    try { raw = JSON.parse(body); }
    catch (error) {
      console.error('[agentIntegrationScan] invocation is not JSON', error);
      throw new Error('Provide one valid JSON object after @@agentIntegrationScan.');
    }
  }
  if (!record(raw)) throw new Error('Invocation must be one JSON object.');
  const unexpected = Object.keys(raw).find(key => !ALLOWED.has(key));
  if (unexpected) throw new Error(`Unexpected field: ${unexpected}.`);

  const mode = raw.mode;
  if (mode !== 'probe' && mode !== 'scan') throw new Error('mode must be "probe" or "scan".');

  const ceiling = raw.ceilingUsd ?? SCAN_CEILING_USD;
  if (typeof ceiling !== 'number' || !Number.isFinite(ceiling) || ceiling <= 0) throw new Error('ceilingUsd must be a number above 0.');
  if (ceiling > SCAN_CEILING_USD) throw new Error(`ceilingUsd cannot be raised above ${SCAN_CEILING_USD}.`);

  let batchSize: number = SCAN_DEFAULT_BATCH_SIZE;
  if (raw.batchSize !== undefined) {
    const given = raw.batchSize;
    if (typeof given !== 'number' || !Number.isInteger(given) || given < 1 || given > DECISION_LIMITS.maxQuestions) {
      throw new Error(`batchSize must be an integer from 1 to ${DECISION_LIMITS.maxQuestions}.`);
    }
    batchSize = given;
  }
  if (mode === 'probe') batchSize = PROBE_BATCH_SIZE;

  const from = raw.from ?? 0;
  if (typeof from !== 'number' || !Number.isInteger(from) || from < 0) throw new Error('from must be an integer from 0.');

  const spent = raw.spentUsd ?? 0;
  if (typeof spent !== 'number' || !Number.isFinite(spent) || spent < 0) throw new Error('spentUsd must be a number from 0.');

  return { mode, ceilingUsd: ceiling, batchSize, from, spentUsd: spent };
}

export function serializeScanInvocation(invocation: ScanInvocation): string {
  return JSON.stringify({
    mode: invocation.mode, ceilingUsd: invocation.ceilingUsd, batchSize: invocation.batchSize,
    from: invocation.from, spentUsd: invocation.spentUsd,
  });
}
