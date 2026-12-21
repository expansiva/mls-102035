/// <mls fileReference="_102035_/l2/agentNewSolution5/helpers/ns5Operation.ts" enhancement="_blank"/>

import { draftFile, readJson } from '/_102035_/l2/solution/fs.js';

const HEADER = '## Client request, described further';
const PRIORITY = 'The client request has priority. The description that follows is a complement, and where they diverge the request wins.';

/** Text placed right after the client request. Empty when the draft is missing or has no part 1. Part 2 and sources never enter. */
export async function readNs5OperationBlock(moduleName: string): Promise<string> {
  const draft = await readJson<unknown>(draftFile(moduleName, 'operation15'));
  const part1 = isRecord(draft) && typeof draft.part1 === 'string' ? draft.part1.trim() : '';
  if (!part1) return '';
  return [HEADER, PRIORITY, '', part1].join('\n');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
