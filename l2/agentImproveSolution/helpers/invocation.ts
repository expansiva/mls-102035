/// <mls fileReference="_102035_/l2/agentImproveSolution/helpers/invocation.ts" enhancement="_blank" />

import {
  IMPROVE_AGENT_NAME,
  IMPROVE_DEFAULT_DIRECTION,
  isImproveAnalysisReservationId,
  serializeImproveAnalysisCommand,
  type ImproveAnalysisCommandInput,
} from '/_102035_/l2/solution/improve/analysisCommand.js';

export { IMPROVE_AGENT_NAME, IMPROVE_DEFAULT_DIRECTION };
export const IMPROVE_DIRECTION_MAX = 2_000;

export interface ImproveInvocation extends ImproveAnalysisCommandInput {
  project: number;
  /** The free-text direction; `IMPROVE_DEFAULT_DIRECTION` when the invocation gives none. */
  direction: string;
}

const MODULE = /^[a-z][A-Za-z0-9]{0,59}$/u;
const PREFIX = /^@@agentImproveSolution(?:\s+|$)/u;

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function parseImproveInvocation(value: string | unknown, project: number): ImproveInvocation {
  if (!Number.isInteger(project) || project <= 0) {
    throw new Error('Select a valid project before improving a module.');
  }
  let raw: unknown = value;
  if (typeof value === 'string') {
    const body = value.trim().replace(PREFIX, '').trim();
    try { raw = JSON.parse(body); }
    catch (error) {
      console.error('[agentImproveSolution] invocation is not JSON', error);
      throw new Error('Provide one valid JSON object after @@agentImproveSolution.');
    }
  }
  if (!record(raw)) throw new Error('Invocation must be one JSON object.');
  const allowed = new Set(['moduleName', 'direction', 'analysisReservationId']);
  const unexpected = Object.keys(raw).find(key => !allowed.has(key));
  if (unexpected) throw new Error(`Unexpected field: ${unexpected}.`);
  const moduleName = raw.moduleName;
  if (typeof moduleName !== 'string' || !MODULE.test(moduleName)) throw new Error('moduleName must be lowerCamel.');
  const given = raw.direction;
  if (given !== undefined && typeof given !== 'string') throw new Error('direction must be text.');
  const direction = (given ?? '').trim();
  if (direction.length > IMPROVE_DIRECTION_MAX) {
    throw new Error(`direction must be at most ${IMPROVE_DIRECTION_MAX} characters.`);
  }
  let analysisReservationId: string | undefined;
  if (raw.analysisReservationId !== undefined) {
    if (!isImproveAnalysisReservationId(raw.analysisReservationId)) {
      throw new Error('analysisReservationId must be a canonical lowercase UUID v4.');
    }
    analysisReservationId = raw.analysisReservationId;
  }
  return {
    project,
    moduleName,
    direction: direction || IMPROVE_DEFAULT_DIRECTION,
    ...(analysisReservationId !== undefined ? { analysisReservationId } : {}),
  };
}

export function serializeImproveInvocation(invocation: ImproveInvocation): string {
  return serializeImproveAnalysisCommand(invocation);
}
