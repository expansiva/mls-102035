/// <mls fileReference="_102035_/l2/solution/gates/accessEntity/contracts.ts" enhancement="_blank"/>

import { planRegisterGrants, planRegisterOpen } from '/_102035_/l2/solution/plan/registerAccess.js';
import { ns5RegisterStepKind } from '/_102035_/l2/solution/types.js';

/** A journey step as this check reads it. */
export interface EntityGrantStepRow {
  journeyId: string;
  stepId: string;
  /** `decide` only chooses a branch; `explain` only explains. Neither reads nor acts. */
  kind: string;
  actorId: string;
  entityId: string;
  /** `create` | `update` | `transition` | `delete` on an `act` step. Empty when the step has none. Only `create` asks for the parent grant. */
  effect: string;
}

export interface EntityGrantRow {
  grantId: string;
  actorId: string;
  entityRefs: readonly string[];
  disclosure: { mode: string };
  /** Asked only of a register step, which needs the whole organization. */
  dataScope?: { mode: string };
}

/** One ontology edge, as `ns5OntologyEdges` already spells it. */
export interface EntityGrantEdge {
  fromEntity: string;
  toEntity: string;
  required: boolean;
  type: string;
}

/** One actor. `personEntity` is the record that actor already is; `''` is an actor that is no record, a missing key is unknown. */
export interface EntityGrantActor {
  actorId: string;
  personEntity?: string;
}

export interface EntityGrantIssue {
  actorId: string;
  entityId: string;
  /** Where the repair goes: the grants of the module. */
  path: string;
  message: string;
}

/** The text a repair matches: the grant that is missing is added to the access file. */
export const ENTITY_WITHOUT_GRANT = 'ENTITY_WITHOUT_GRANT';

function pairKey(actorId: string, entityId: string): string {
  return `${actorId}\u0000${entityId}`;
}

/**
 * P is the "one" side of a required link whose "many" side is E.
 * `manyToOne` leaves E (`from` is many, `to` is one). `oneToMany` arrives at E (`to` is many, `from` is one).
 */
function requiredOneSides(entityId: string, edges: readonly EntityGrantEdge[]): string[] {
  const parents: string[] = [];
  for (const edge of edges) {
    if (!edge.required) continue;
    if (edge.type === 'manyToOne' && edge.fromEntity === entityId && edge.toEntity) parents.push(edge.toEntity);
    else if (edge.type === 'oneToMany' && edge.toEntity === entityId && edge.fromEntity) parents.push(edge.fromEntity);
  }
  return parents;
}

/**
 * Every actor that reads or acts on an entity in a journey needs a grant of that actor whose `entityRefs` has it.
 * One issue per actor and entity, naming the first step that needs it.
 * A register step needs the access the plan builds a register with (l4_p4_464): the same function says it.
 * `decide` and `explain` do not read or act, so they need no grant.
 * An `act` with `effect: 'create'`, or a register step, also needs a row-by-row grant on each required "one" side, unless that side is the actor's own person.
 * `aggregateOnly` still covers the entity the step names. It does not cover a required "one" side.
 */
export function checkEntityGrants(
  steps: readonly EntityGrantStepRow[],
  grants: readonly EntityGrantRow[],
  edges: readonly EntityGrantEdge[],
  actors: readonly EntityGrantActor[],
): EntityGrantIssue[] {
  const covered = new Set<string>();
  const readable = new Set<string>();
  for (const grant of grants) {
    for (const entityId of grant.entityRefs) {
      const key = pairKey(grant.actorId, entityId);
      covered.add(key);
      if (grant.disclosure.mode !== 'aggregateOnly') readable.add(key);
    }
  }
  // An actor of a file written before `personEntity` omits the key: its person is unknown, so the new rule stays off for it.
  const personOf = new Map<string, string>();
  for (const actor of actors) {
    if (actor.actorId && Object.prototype.hasOwnProperty.call(actor, 'personEntity')) {
      personOf.set(actor.actorId, typeof actor.personEntity === 'string' ? actor.personEntity.trim() : '');
    }
  }
  const issues: EntityGrantIssue[] = [];
  const seen = new Set<string>();
  for (const step of steps) {
    if (!step.actorId || !step.entityId || step.kind === 'decide' || step.kind === 'explain') continue;
    const key = pairKey(step.actorId, step.entityId);
    const ofActor = () => grants.filter(grant => grant.actorId === step.actorId);
    if (ns5RegisterStepKind(step) && !seen.has(key)
      && !planRegisterOpen(planRegisterGrants(ofActor(), step.entityId))) {
      seen.add(key);
      issues.push({
        actorId: step.actorId,
        entityId: step.entityId,
        path: 'access.grants',
        message: `Actor ${step.actorId} keeps the records of ${step.entityId} in ${step.journeyId}.${step.stepId}, so its access to ${step.entityId} is of the whole organization: a grant of ${step.actorId} with ${step.entityId} in entityRefs, dataScope.mode "organization" and records shown (not aggregateOnly nor summaryOnly), and none of a narrower scope. Fix the grants of ${step.actorId}; do not change the journey.`,
      });
    }
    if (!covered.has(key) && !seen.has(key)) {
      seen.add(key);
      issues.push({
        actorId: step.actorId,
        entityId: step.entityId,
        path: 'access.grants',
        message: `Actor ${step.actorId} works on ${step.entityId} in ${step.journeyId}.${step.stepId}, but no grant of ${step.actorId} lists ${step.entityId} in entityRefs. Add ${step.entityId} to a grant of ${step.actorId} (or add a grant); do not change the journey.`,
      });
    }
    // A register step also creates the record.
    const creates = (step.kind === 'act' && step.effect === 'create') || !!ns5RegisterStepKind(step);
    if (!creates || !personOf.has(step.actorId)) continue;
    for (const parentId of requiredOneSides(step.entityId, edges)) {
      if (personOf.get(step.actorId) === parentId) continue;
      const parentKey = pairKey(step.actorId, parentId);
      if (readable.has(parentKey) || seen.has(parentKey)) continue;
      seen.add(parentKey);
      issues.push({
        actorId: step.actorId,
        entityId: parentId,
        path: 'access.grants',
        message: `Actor ${step.actorId} creates ${step.entityId} in ${step.journeyId}.${step.stepId}, and ${step.entityId} requires ${parentId}, but no grant of ${step.actorId} reads ${parentId} row by row. Add ${parentId} to a grant of ${step.actorId} (or add a grant) with only the fields needed to choose the record; do not use fullRecord and do not change the journey.`,
      });
    }
  }
  return issues;
}

/**
 * The same check over the journeys of a module and its grants, as finalize80 and access60 read them:
 * the actor of a journey is its `business.actorRef`, the entity of a step is `step.entity`.
 */
export function checkJourneyEntityGrants(
  journeys: ReadonlyArray<{
    journeyId: string;
    business: { actorRef?: string; steps: ReadonlyArray<{ stepId: string; kind: string; entity?: string; effect?: string }> };
  }>,
  grants: ReadonlyArray<{ grantId: string; actorRef: string; entityRefs: readonly string[]; disclosure: { mode: string }; dataScope?: { mode: string } }>,
  edges: readonly EntityGrantEdge[],
  actors: readonly EntityGrantActor[],
): EntityGrantIssue[] {
  const steps = journeys.flatMap(journey => journey.business.steps.map(step => ({
    journeyId: journey.journeyId,
    stepId: step.stepId,
    kind: step.kind,
    actorId: journey.business.actorRef || '',
    entityId: step.entity || '',
    effect: step.effect || '',
  })));
  return checkEntityGrants(
    steps,
    grants.map(grant => ({
      grantId: grant.grantId,
      actorId: grant.actorRef,
      entityRefs: grant.entityRefs,
      disclosure: { mode: grant.disclosure.mode },
      dataScope: grant.dataScope,
    })),
    edges,
    actors,
  );
}
