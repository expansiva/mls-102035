/// <mls fileReference="_102035_/l2/solution/gates/accessStat/run.ts" enhancement="_blank"/>

import type {
  Ns5AccessActor,
  Ns5AccessGrant,
  Ns5JourneyArtifact,
} from '/_102035_/l2/solution/types.js';
import type { Ns5OntologyEdgeView, Ns5OntologyEntityViewItem } from '/_102035_/l2/solution/ontologyView.js';
import { ENTITY_WITHOUT_GRANT, checkJourneyEntityGrants } from '/_102035_/l2/solution/gates/accessEntity/contracts.js';
import { formatNs5AccessGate, validateNs5Access } from '/_102035_/l2/solution/gates/access60/gate.js';
import {
  applyNs5AccessStat,
  type Ns5AccessStatItem,
  type Ns5AccessStatResult,
} from '/_102035_/l2/solution/gates/accessStat/contracts.js';

export interface Ns5AccessStatRunInput {
  items: readonly Ns5AccessStatItem[];
  actors: readonly Ns5AccessActor[];
  entities: readonly Ns5OntologyEntityViewItem[];
  relationships: readonly Ns5OntologyEdgeView[];
  journeys: readonly Ns5JourneyArtifact[];
  grants: readonly Ns5AccessGrant[];
  moduleName: string;
}

function gateMessages(input: Ns5AccessStatRunInput, grants: readonly Ns5AccessGrant[]): string[] {
  const gate = validateNs5Access([...grants], {
    moduleName: input.moduleName,
    actors: input.actors,
    entities: input.entities,
    relationships: input.relationships,
    journeys: input.journeys,
  });
  const formatted = formatNs5AccessGate(gate.issues);
  const gateLines = formatted ? formatted.split('\n') : [];
  const journeyLines = checkJourneyEntityGrants(input.journeys, grants, input.relationships, input.actors)
    .map(issue => `${ENTITY_WITHOUT_GRANT} ${issue.path}: ${issue.message}`);
  return [...gateLines, ...journeyLines];
}

/** Applies statistic grants and refuses one only for messages the real access gate did not already report. */
export function runNs5AccessStat(input: Ns5AccessStatRunInput): Ns5AccessStatResult {
  const baseline = new Set(gateMessages(input, input.grants));
  return applyNs5AccessStat({
    items: input.items,
    actorIds: input.actors.map(actor => actor.actorId),
    entityIds: input.entities.map(entity => entity.entityId),
    journeys: input.journeys,
    grants: input.grants,
    checkGrant: all => gateMessages(input, all).filter(line => !baseline.has(line)),
  });
}
