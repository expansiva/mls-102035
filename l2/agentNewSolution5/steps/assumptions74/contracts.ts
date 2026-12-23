/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/assumptions74/contracts.ts" enhancement="_blank"/>

// The call, its input and its check are `solution/reviewReading.ts`, which the New Release runs too.

import type { Ns5AssumptionsReading } from '/_102035_/l2/solution/reviewReading.js';

/** `pipeline/assumptions74-draft.json`. finalize80 warns for each `stillOpen`. */
export interface Ns5AssumptionsDraft extends Ns5AssumptionsReading {
  response: Record<string, unknown>;
}
