/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/helpers/fenceStrip.test.ts" enhancement="_blank" />

// Test support (no tests of its own): the prompts as they were before the JSON blocks of l4_p4_279 s2.
// `stripNrpFences` takes the two fence lines of every block away and puts a JSON that was inline back on its label line.

import { NRP_JSON_FENCE_CLOSE, NRP_JSON_FENCE_OPEN } from '/_102035_/l2/agentNewReleasePrompt/helpers/jsonBlock.js';

/** The labels that held their JSON on the same line before the blocks: the targets, the creates and each marked text. */
const INLINE_LABEL = /^(Targets:|Creates:|.* — adjust the text so it does not cite [^:\n]*:)$/u;

export function stripNrpFences(prompt: string): string {
  const lines = prompt.split('\n');
  const out: string[] = [];
  for (let at = 0; at < lines.length; at += 1) {
    if (lines[at] !== NRP_JSON_FENCE_OPEN) {
      out.push(lines[at]);
      continue;
    }
    const json = lines[at + 1];
    if (json === undefined || lines[at + 2] !== NRP_JSON_FENCE_CLOSE) throw new Error(`The block opened at line ${at + 1} is not one line of JSON followed by the closing line.`);
    const last = out.length - 1;
    if (last >= 0 && INLINE_LABEL.test(out[last])) out[last] = `${out[last]} ${json}`;
    else out.push(json);
    at += 2;
  }
  return out.join('\n');
}
