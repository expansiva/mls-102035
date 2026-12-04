/// <mls fileReference="_102035_/l2/agentImproveSolution/helpers/trace.ts" enhancement="_blank" />

/** The line collab-messages writes in the trace of a step whose prompt asked for the provider web search. */
export const IMPROVE_WEB_REQUESTED_LINE = 'x-web-search: requested' as const;

/** Trace lines that say which model answered and what the call asked for. Everything else in the trace stays out. */
const CALL_LINE = /^provider: |^collab-llm fallback used|^reasoning tokens: |^x-tool-strict: |^x-web-search: /u;
const MAX_LINES = 12;
const MAX_LINE_CHARS = 300;

/** True when the trace says the turn asked for web search. */
export function webRequestedIn(trace: readonly string[] | null | undefined): boolean {
  return (trace ?? []).some(line => line === IMPROVE_WEB_REQUESTED_LINE);
}

/**
 * The model-related lines of a step trace, kept in the done anchor because the step is completed with
 * the `input_output` cleaner, which drops the trace. The user id is removed from the provider line.
 */
export function modelTraceLines(trace: readonly string[] | null | undefined): string[] {
  return (trace ?? [])
    .filter(line => CALL_LINE.test(line))
    .map(line => line.replace(/ user:'[^']*'/u, '').slice(0, MAX_LINE_CHARS))
    .slice(0, MAX_LINES);
}
