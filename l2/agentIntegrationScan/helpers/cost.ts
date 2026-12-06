/// <mls fileReference="_102035_/l2/agentIntegrationScan/helpers/cost.ts" enhancement="_blank" />

/**
 * What a chat step cost, as collab-messages records it on the interaction of the step (`ai_chat.ts`, `pushProxyTrace`):
 *  - `interaction.cost`: USD charged, summed with `toFixed(4)`, so a cost below US$ 0.00005 is 0;
 *  - one trace line per call: `provider: ... inputTokens:N outputTokens:N totalTokens:N cost:$0.0000 llmTime: ...`
 *    (the tokens are exact; a call without a charge writes `..., cost: undefined, ...` and has no tokens).
 * The usage the proxy returns (`prompt_tokens`, `completion_tokens`, `cost_charged`) is not on the step: the trace is.
 */
export interface StepCost {
  /** Null when no trace line gave tokens. */
  inputTokens: number | null;
  outputTokens: number | null;
  usd: number;
  /** Where `usd` came from: the interaction cost, the cost in the trace lines, or nowhere (0). */
  usdFrom: 'interaction' | 'trace' | 'none';
  /** The provider lines of the trace, without the user, for the record. */
  lines: string[];
}

const PROVIDER_LINE = /^provider: /u;
const TOKENS = /inputTokens:(\d+) outputTokens:(\d+)/u;
const COST = /cost:\$(\d+(?:\.\d+)?)/u;
const MAX_LINES = 6;

export function readStepCost(interaction: { cost?: unknown; trace?: unknown } | null | undefined): StepCost {
  const trace = Array.isArray(interaction?.trace) ? (interaction.trace as unknown[]).filter((line): line is string => typeof line === 'string') : [];
  const lines = trace.filter(line => PROVIDER_LINE.test(line));
  let input = 0;
  let output = 0;
  let withTokens = 0;
  let traceUsd = 0;
  for (const line of lines) {
    const tokens = TOKENS.exec(line);
    if (tokens) {
      input += Number(tokens[1]);
      output += Number(tokens[2]);
      withTokens += 1;
    }
    const cost = COST.exec(line);
    if (cost) traceUsd += Number(cost[1]);
  }
  const interactionUsd = typeof interaction?.cost === 'number' && Number.isFinite(interaction.cost) && interaction.cost > 0 ? interaction.cost : 0;
  const usd = interactionUsd > 0 ? interactionUsd : traceUsd;
  return {
    inputTokens: withTokens ? input : null,
    outputTokens: withTokens ? output : null,
    usd: Math.round(usd * 1_000_000) / 1_000_000,
    usdFrom: interactionUsd > 0 ? 'interaction' : traceUsd > 0 ? 'trace' : 'none',
    lines: lines.map(line => line.replace(/ user:'[^']*'/u, '').slice(0, 300)).slice(0, MAX_LINES),
  };
}

/** True when the step gave neither tokens nor a charge: the cost of the batch is unknown, not zero. */
export function costUnreadable(cost: StepCost): boolean {
  return cost.inputTokens === null && cost.usd === 0;
}

/** The error text of a failed model call, from the trace: the lines collab-messages writes when the proxy call fails. */
export function errorTraceLines(trace: readonly string[] | null | undefined): string[] {
  return (trace ?? []).filter(line => typeof line === 'string' && /^Error |Error invoking|Error executing|Error parsing|^fist 100|^last 100/u.test(line)).slice(0, 8);
}

/** The first `llm.*` error code in the lines, such as `llm.decision.invalid_prompt` or `llm.model.alias_not_found`. */
export function llmErrorCode(lines: readonly string[]): string | null {
  for (const line of lines) {
    const match = /\bllm\.[a-z_]+(?:\.[a-z_]+)+/u.exec(line);
    if (match) return match[0];
  }
  return null;
}
