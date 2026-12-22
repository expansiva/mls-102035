/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/helpers/invocation.ts" enhancement="_blank" />

export const NRP_AGENT_NAME = 'agentNewReleasePrompt' as const;
export const NRP_CANDIDATE_REL = 'tobe/plan' as const;
/** `improve` text that takes every eligible Must, once per module. */
export const NRP_IMPROVE_MUST = 'must' as const;

export interface NrpImproveRef {
  changeId: string;
  requestRevisionId: string;
  attemptId: string;
}

export interface NrpInvocation {
  project: number;
  moduleName: string;
  request: string;
  requestAttemptId?: string;
  /** User form only. Resolved before any step; never serialized. */
  improve?: string[] | typeof NRP_IMPROVE_MUST;
  improveRef?: NrpImproveRef;
}

const MODULE = /^[a-z][A-Za-z0-9]{0,59}$/u;
const PREFIX = /^@@agentNewReleasePrompt(?:\s+|$)/u;

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function parseNrpInvocation(value: string | unknown, project: number): NrpInvocation {
  if (!Number.isInteger(project) || project <= 0) {
    throw new Error('Select a valid project before editing a module.');
  }
  let raw: unknown = value;
  if (typeof value === 'string') {
    const body = value.trim().replace(PREFIX, '').trim();
    try { raw = JSON.parse(body); }
    catch (error) {
      console.error('[agentNewReleasePrompt] invocation is not JSON', error);
      throw new Error('Provide one valid JSON object after @@agentNewReleasePrompt.');
    }
  }
  if (!record(raw)) throw new Error('Invocation must be one JSON object.');
  const allowed = new Set(['moduleName', 'request', 'requestAttemptId', 'improve', 'improveRef']);
  const unexpected = Object.keys(raw).find(key => !allowed.has(key));
  if (unexpected) throw new Error(`Unexpected field: ${unexpected}.`);
  const moduleName = raw.moduleName;
  if (typeof moduleName !== 'string' || !MODULE.test(moduleName)) throw new Error('moduleName must be lowerCamel.');
  const hasImprove = raw.improve !== undefined;
  const hasRef = raw.improveRef !== undefined;
  if (hasImprove && hasRef) throw new Error('Unexpected field: improveRef.');
  if (hasImprove && raw.request !== undefined) throw new Error('Unexpected field: request.');
  if (hasImprove && raw.requestAttemptId !== undefined) throw new Error('Unexpected field: requestAttemptId.');
  if (hasRef && raw.request === undefined) throw new Error('improveRef requires request.');
  const improve = !hasImprove ? undefined : raw.improve === NRP_IMPROVE_MUST ? NRP_IMPROVE_MUST : readImproveIds(raw.improve);
  const improveRef = hasRef ? readImproveRef(raw.improveRef) : undefined;
  const request = raw.request;
  if (!hasImprove && (typeof request !== 'string' || !request.trim() || request.length > 10_000)) {
    throw new Error('request must be non-empty text of at most 10000 characters.');
  }
  const requestAttemptId = raw.requestAttemptId;
  if (requestAttemptId !== undefined && (typeof requestAttemptId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/u.test(requestAttemptId))) {
    throw new Error('requestAttemptId is not valid.');
  }
  return {
    project,
    moduleName,
    request: hasImprove ? '' : request as string,
    ...(requestAttemptId !== undefined ? { requestAttemptId } : {}),
    ...(improve ? { improve } : {}),
    ...(improveRef ? { improveRef } : {}),
  };
}

const IMPROVE_REF_KEYS = ['changeId', 'requestRevisionId', 'attemptId'] as const;

function readImproveIds(value: unknown): string[] {
  if (!Array.isArray(value)) throw new Error(`improve must be "${NRP_IMPROVE_MUST}" or a list of ids.`);
  if (value.length === 0) throw new Error('improve requires at least one id.');
  if (value.length > 50) throw new Error('improve accepts at most 50 ids.');
  const ids: string[] = [];
  for (const id of value) {
    if (typeof id !== 'string' || id.trim() === '') throw new Error('improve ids must be non-empty.');
    ids.push(id);
  }
  return ids;
}

function readImproveRef(value: unknown): NrpImproveRef {
  if (!record(value)) throw new Error('improveRef must be an object.');
  const unexpected = Object.keys(value).find(key => !IMPROVE_REF_KEYS.includes(key as typeof IMPROVE_REF_KEYS[number]));
  if (unexpected) throw new Error(`Unexpected field: ${unexpected}.`);
  const ref = {} as NrpImproveRef;
  for (const key of IMPROVE_REF_KEYS) {
    const field = value[key];
    if (typeof field !== 'string' || !field.trim()) throw new Error(`improveRef.${key} is required.`);
    ref[key] = field;
  }
  return ref;
}

export function serializeNrpInvocation(invocation: NrpInvocation): string {
  if (invocation.improve) throw new Error('improve is resolved before the steps.');
  const { moduleName, request, requestAttemptId, improveRef } = invocation;
  return JSON.stringify({
    moduleName,
    request,
    ...(requestAttemptId !== undefined ? { requestAttemptId } : {}),
    ...(improveRef ? { improveRef } : {}),
  });
}
