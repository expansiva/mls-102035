/// <mls fileReference="_102035_/l2/solution/gates/accessStat/contracts.ts" enhancement="_blank"/>

import type { Ns5AccessDataScope, Ns5AccessGrant, Ns5JourneyArtifact } from '/_102035_/l2/solution/types.js';

export interface Ns5AccessStatItem {
  actorRef: string;
  entityRef: string;
  /** `journeyId.stepId` of the step that shows the statistic. */
  stepRef: string;
  title: string;
  description: string;
}

export const NS5_ACCESS_STAT_DISCARD_CODES = [
  'NS5_ACCESS_STAT_ACTOR_UNKNOWN',
  'NS5_ACCESS_STAT_ENTITY_UNKNOWN',
  'NS5_ACCESS_STAT_STEP_NOT_OF_ACTOR',
  'NS5_ACCESS_STAT_OUTPUT_UNCOVERED',
  'NS5_ACCESS_STAT_ALREADY_COVERED',
  'NS5_ACCESS_STAT_GRANT_ID_DUPLICATE',
  'NS5_ACCESS_STAT_GATE_REFUSED',
] as const;

export type Ns5AccessStatDiscardCode = typeof NS5_ACCESS_STAT_DISCARD_CODES[number];

export interface Ns5AccessStatDiscard {
  item: Ns5AccessStatItem;
  code: Ns5AccessStatDiscardCode;
  reason: string;
}

export interface Ns5AccessStatInput {
  items: readonly Ns5AccessStatItem[];
  actorIds: readonly string[];
  entityIds: readonly string[];
  journeys: readonly Ns5JourneyArtifact[];
  grants: readonly Ns5AccessGrant[];
  checkGrant?: (all: readonly Ns5AccessGrant[]) => readonly string[];
}

export interface Ns5AccessStatResult {
  grants: readonly Ns5AccessGrant[];
  added: readonly Ns5AccessGrant[];
  discarded: readonly Ns5AccessStatDiscard[];
}

/** Narrower first. `custom` is prose and sits in the middle because it has no anchor. */
const SCOPE_RANK: Record<Ns5AccessDataScope['mode'], number> = {
  own: 0,
  assigned: 1,
  related: 2,
  custom: 3,
  organization: 4,
  public: 5,
};

function stepOfActor(journeys: readonly Ns5JourneyArtifact[], actorRef: string, stepRef: string) {
  for (const journey of journeys) {
    if (journey.business.actorRef !== actorRef) continue;
    for (const step of journey.business.steps) {
      if (`${journey.journeyId}.${step.stepId}` === stepRef) return step;
    }
  }
  return undefined;
}

function covers(grant: Ns5AccessGrant, actorRef: string, entityRef: string): boolean {
  return grant.actorRef === actorRef && grant.entityRefs.includes(entityRef);
}

function narrowestCovering(grants: readonly Ns5AccessGrant[], actorRef: string, entityRef: string): Ns5AccessGrant | undefined {
  let chosen: Ns5AccessGrant | undefined;
  for (const grant of grants) {
    if (!covers(grant, actorRef, entityRef)) continue;
    if (!chosen || SCOPE_RANK[grant.dataScope.mode] < SCOPE_RANK[chosen.dataScope.mode]) chosen = grant;
  }
  return chosen;
}

function cloneScope(scope: Ns5AccessDataScope): Ns5AccessDataScope {
  return structuredClone(scope);
}

export function applyNs5AccessStat(input: Ns5AccessStatInput): Ns5AccessStatResult {
  const added: Ns5AccessGrant[] = [];
  const discarded: Ns5AccessStatDiscard[] = [];
  const working: Ns5AccessGrant[] = [...input.grants];

  for (const item of input.items) {
    const refuse = (code: Ns5AccessStatDiscardCode, reason: string) => {
      discarded.push({ item, code, reason });
    };
    if (!input.actorIds.includes(item.actorRef)) {
      refuse('NS5_ACCESS_STAT_ACTOR_UNKNOWN', `Actor ${item.actorRef} is not a known actor.`);
      continue;
    }
    if (!input.entityIds.includes(item.entityRef)) {
      refuse('NS5_ACCESS_STAT_ENTITY_UNKNOWN', `Entity ${item.entityRef} is not a known entity.`);
      continue;
    }
    const step = stepOfActor(input.journeys, item.actorRef, item.stepRef);
    if (!step) {
      refuse('NS5_ACCESS_STAT_STEP_NOT_OF_ACTOR', `Step ${item.stepRef} is not a step of actor ${item.actorRef}.`);
      continue;
    }
    const outputEntity = step.entity;
    const source = narrowestCovering(working, item.actorRef, outputEntity);
    if (!source) {
      refuse('NS5_ACCESS_STAT_OUTPUT_UNCOVERED', `No grant of actor ${item.actorRef} covers output entity ${outputEntity}.`);
      continue;
    }
    if (working.some(grant => covers(grant, item.actorRef, item.entityRef))) {
      refuse('NS5_ACCESS_STAT_ALREADY_COVERED', `Actor ${item.actorRef} already covers entity ${item.entityRef}.`);
      continue;
    }
    const grantId = `${item.actorRef}Estatistica${item.entityRef}`;
    if (working.some(grant => grant.grantId === grantId)) {
      refuse('NS5_ACCESS_STAT_GRANT_ID_DUPLICATE', `Grant ${grantId} already exists.`);
      continue;
    }
    const candidate: Ns5AccessGrant = {
      grantId,
      actorRef: item.actorRef,
      title: item.title,
      description: item.description,
      entityRefs: [item.entityRef],
      dataScope: cloneScope(source.dataScope),
      disclosure: { mode: 'aggregateOnly', description: item.description },
    };
    if (input.checkGrant) {
      const messages = input.checkGrant([...working, candidate]);
      if (messages.length > 0) {
        refuse('NS5_ACCESS_STAT_GATE_REFUSED', `Grant ${grantId} was refused: ${messages.join(' ')}`);
        continue;
      }
    }
    added.push(candidate);
    working.push(candidate);
  }

  return {
    grants: added.length === 0 ? input.grants : working,
    added,
    discarded,
  };
}
