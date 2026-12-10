/// <mls fileReference="_102035_/l2/solution/improve/analysisCommand.ts" enhancement="_blank" />

export const IMPROVE_AGENT_NAME = 'agentImproveSolution' as const;
export const IMPROVE_DEFAULT_DIRECTION = 'make the module complete' as const;

/** Canonical lowercase UUID v4, the form `crypto.randomUUID()` returns. */
const RESERVATION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;

export function isImproveAnalysisReservationId(value: unknown): value is string {
  return typeof value === 'string' && RESERVATION_ID.test(value);
}

export interface ImproveAnalysisCommandInput {
  moduleName: string;
  direction: string;
  analysisReservationId?: string;
}

export function serializeImproveAnalysisCommand(input: ImproveAnalysisCommandInput): string {
  return JSON.stringify({
    moduleName: input.moduleName,
    direction: input.direction,
    ...(input.analysisReservationId !== undefined
      ? { analysisReservationId: input.analysisReservationId }
      : {}),
  });
}

export function buildReservedImproveAnalysisCommand(
  input: ImproveAnalysisCommandInput & { analysisReservationId: string },
): string {
  if (!isImproveAnalysisReservationId(input.analysisReservationId)) {
    throw new Error('analysisReservationId must be a canonical lowercase UUID v4.');
  }
  return `@@${IMPROVE_AGENT_NAME} ${serializeImproveAnalysisCommand(input)}`;
}
