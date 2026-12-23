/// <mls fileReference="_102035_/l2/solution/plan/actors.ts" enhancement="_blank"/>

/** Who does an action of the plan. PURE: the journeys come in as objects. */

import type { Ns5JourneyArtifact } from '/_102035_/l2/solution/types.js';

/**
 * The actors of the journeys whose steps are cited as `<journeyId>.<stepId>`, in the order of the steps,
 * each one once. A step no journey has brings nobody: the check is who refuses it.
 */
export function planActionActors(steps: readonly string[], journeys: readonly Ns5JourneyArtifact[]): string[] {
  const actorOf = new Map(journeys.flatMap(journey => journey.business.steps
    .map((step): [string, string] => [`${journey.journeyId}.${step.stepId}`, journey.business.actorRef])));
  return [...new Set(steps.flatMap(step => actorOf.get(step) ?? []))];
}
