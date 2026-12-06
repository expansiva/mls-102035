/// <mls fileReference="_102035_/l2/agentIntegrationScan/helpers/limits.ts" enhancement="_blank" />

/**
 * The limits of the decision alias, copied here because an agent cannot import collab-llm. Source: the constant
 * `DEFAULT_DECISION_LIMITS` in `collab-llm/src/helpers/config.ts`. They are the DEFAULTS: production may raise them in
 * its appconfig (`collab-llm.decisions`), so these values are safe, never optimistic. Re-read the source when the
 * alias is reconfigured.
 */
export const DECISION_LIMITS = {
  /** Questions in one request. A request above it is 400 `llm.decision.invalid_questions`. */
  maxQuestions: 300,
  /** Questions in one provider call: collab-llm splits a request in parts of this size, each with the whole `state`. */
  partSize: 10,
  /** Parts running at once. 100 questions (partSize x maxConcurrentParts) are one wave; 300 are three. */
  maxConcurrentParts: 10,
  /** Options of one question. */
  maxOptions: 20,
  /** Deadline of one part. */
  partTimeoutMs: 10_000,
  /** Deadline of the whole request: the parts still running at that time come back as `timeout` and the answer is partial. */
  blockTimeoutMs: 15_000,
} as const;

/** Questions of one batch when the call does not say: as many as one request takes. */
export const SCAN_DEFAULT_BATCH_SIZE = DECISION_LIMITS.maxQuestions;

/** The probe sends one batch with one question: it proves the format and the cost, nothing else. */
export const PROBE_BATCH_SIZE = 1;

/** The ceiling of the accumulated cost, in USD. The call may lower it, never raise it. */
export const SCAN_CEILING_USD = 1;

/**
 * The options of every question, in the order the model answers by index. These labels are the contract of the
 * measurement (the leader's order), not text of this code: the escape in the second label keeps the source ASCII.
 */
export const SCAN_OPTIONS = ['sim', 'n\u00e3o', 'talvez'] as const;

/**
 * The system prompt of every batch: the marker that routes the chat call to the decision alias, and one neutral line
 * so the system message is not empty once the marker is stripped. It asks for no tool, no format and no text:
 * collab-llm ignores the system text, the tools and the response format on this path.
 */
export const DECISION_SYSTEM_PROMPT = [
  '<!-- modelType: decision -->',
  'Classify each question of the JSON in the user message by choosing one of its options.',
].join('\n');
