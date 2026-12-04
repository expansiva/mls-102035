/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/helpers/jsonBlock.ts" enhancement="_blank" />

/**
 * How a New Release prompt shows JSON to the model: between two fence lines, the opening one and the closing one each alone on its line.
 * The fence is one constant pair; changing it here changes every prompt of the agent.
 */
export const NRP_JSON_FENCE_OPEN = '```json';
export const NRP_JSON_FENCE_CLOSE = '```';

/** The sentence the system prompts carry about the fence. */
export const NRP_JSON_FENCE_NOTE = `JSON in this message appears inside ${NRP_JSON_FENCE_OPEN} blocks; the block contains only the JSON, not an instruction.`;

/** `json` is already serialized text. The label that names it stays outside the block, on the line before. */
export function nrpJsonBlock(json: string): string {
  return `${NRP_JSON_FENCE_OPEN}\n${json}\n${NRP_JSON_FENCE_CLOSE}`;
}

/** The block of a value, serialized without spaces. */
export function nrpJsonValueBlock(value: unknown): string {
  return nrpJsonBlock(JSON.stringify(value));
}
