/// <mls fileReference="_102035_/l2/newRelease/helpers/pendingRetry.ts" enhancement="_blank" />

/**
 * Closed chain from `implementationCommands` (command list 2 and the initial plan).
 * `cli`, the smoke line and `agentNewReleaseL1` stay out: a stored command is not a shell and not the old L1 path.
 */
export const PENDING_CHAIN_AGENTS = [
  'agentPlannerL4',
  'agentDefsL2',
  'agentDefsL1',
  'agentMaterializeL2',
  'agentMaterializeL1',
  'agentNewReleaseL2',
] as const;

export type PendingChainAgent = typeof PENDING_CHAIN_AGENTS[number];

const AGENTS = new Set<string>(PENDING_CHAIN_AGENTS);

export function isPendingChainAgent(agent: string): agent is PendingChainAgent {
  return AGENTS.has(agent);
}

const MODULE = /^[a-z][A-Za-z0-9]*$/;

const DEFS_L1 = /^(\S+) (\/rebuild|\/stage newRelease|\/stage 5|\/stage 6|\/stage)$/;

/**
 * Payload for `runNewReleaseCommand` when the stored line may be sent again.
 * Null when the agent is outside the chain, the module is not the one on screen,
 * or the text is not an exact chain command (extra suffix, confirmation, shell, extra JSON).
 */
export function pendingRetryPayload(command: string, agent: string, moduleName: string): string | null {
  if (!isPendingChainAgent(agent) || !MODULE.test(moduleName)) return null;
  const prefix = `@@${agent} `;
  if (!command.startsWith(prefix)) return null;
  const payload = command.slice(prefix.length);
  if (payload !== payload.trim() || /[\n\r;&|$`\\<>]/.test(payload)) return null;
  const found = moduleIn(agent, payload);
  if (found !== moduleName) return null;
  return payload;
}

function moduleIn(agent: PendingChainAgent, payload: string): string | null {
  if (agent === 'agentDefsL1') {
    const match = DEFS_L1.exec(payload);
    return match && MODULE.test(match[1]) ? match[1] : null;
  }
  if (agent === 'agentMaterializeL1') return materializeModule(payload);
  return MODULE.test(payload) ? payload : null;
}

/** Module name alone, or canonical `{"scope":"<module>"}`. `report` is no longer a chain command. */
function materializeModule(payload: string): string | null {
  if (MODULE.test(payload)) return payload;
  let value: unknown;
  try { value = JSON.parse(payload); }
  catch { return null; }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const body = value as { scope?: unknown };
  const keys = Object.keys(body);
  if (keys.length !== 1 || keys[0] !== 'scope') return null;
  if (typeof body.scope !== 'string' || !MODULE.test(body.scope)) return null;
  return JSON.stringify({ scope: body.scope }) === payload ? body.scope : null;
}
