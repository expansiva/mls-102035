/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/helpers/unwrapResult.ts" enhancement="_blank"/>

/** The model answers of the New Release agent that go through the same reader. */
export type NrpResponseStep = 'triage' | 'edit' | 'repair';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * The model sometimes returns `{ result: { … } }` instead of the object itself (seen in the edit, l4_p4_210, and in the
 * triage, l4_p4_211). Only that exact shape is read as the root: `result` is the only key and it is an object.
 * Any other shape is returned as it came and refused by the reader of each step with its own message.
 * Single place for the triage, the edit and the repair; leaves one log line each time so the occurrence stays measurable.
 */
export function unwrapNrpResult(value: unknown, step: NrpResponseStep): unknown {
  if (!isRecord(value)) return value;
  const keys = Object.keys(value);
  if (keys.length !== 1 || keys[0] !== 'result') return value;
  const inner = value.result;
  if (!isRecord(inner)) return value;
  console.warn(`[agentNewReleasePrompt] ${step} payload unwrapped from result`);
  return inner;
}
