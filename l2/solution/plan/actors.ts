/// <mls fileReference="_102035_/l2/solution/plan/actors.ts" enhancement="_blank"/>

/** Who does an action of the plan, and whose is each screen of Settings. PURE: the journeys come in as objects. */

import {
  PLAN_SETTINGS_PAGE_ID,
  type PlanPageDraft,
  type PlanPageRegister,
  type PlanRegisterKind,
} from '/_102035_/l2/solution/plan/types.js';
import type { Ns5AccessActor, Ns5JourneyArtifact, Ns5JourneyStep } from '/_102035_/l2/solution/types.js';

/**
 * The actors of the journeys whose steps are cited as `<journeyId>.<stepId>`, in the order of the steps,
 * each one once. A step no journey has brings nobody: the check is who refuses it.
 */
export function planActionActors(steps: readonly string[], journeys: readonly Ns5JourneyArtifact[]): string[] {
  const actorOf = new Map(journeys.flatMap(journey => journey.business.steps
    .map((step): [string, string] => [`${journey.journeyId}.${step.stepId}`, journey.business.actorRef])));
  return [...new Set(steps.flatMap(step => actorOf.get(step) ?? []))];
}

export function planRegisterKindOf(step: Pick<Ns5JourneyStep, 'kind'>): PlanRegisterKind | undefined {
  return step.kind === 'crud' || step.kind === 'crudDeactivate' ? step.kind : undefined;
}

/** A screen of Settings the plan has to have: one for each actor who has a settings journey. */
export interface PlanSettingsPage {
  pageId: string;
  actorRef: string;
  /** The tables of the settings journeys of the actor and the records of their register steps, each one once. */
  tables: string[];
}

/** What tells whose a ready screen of Settings is. */
export type PlanReadyPage = Pick<PlanPageDraft, 'pageId' | 'does' | 'registers'> & Partial<Pick<PlanPageDraft, 'actors'>>;

/** `settings<Actor>`, the name the settings journey of an actor has too: the id when two or more have Settings. */
export function planSettingsPageId(actorRef: string): string {
  return `${PLAN_SETTINGS_PAGE_ID}${actorRef.charAt(0).toUpperCase()}${actorRef.slice(1)}`;
}

/**
 * The actor of a screen of Settings, told by what it has and not by its id: the one of the settings journeys of
 * the steps its actions cite and of its registers. A screen whose registers left the journeys is told by its
 * `actors`, when it is one. Nothing when it has neither, or steps of more than one actor.
 */
export function planSettingsActor(
  page: {
    does: readonly Pick<PlanPageDraft['does'][number], 'steps'>[];
    registers?: readonly Pick<PlanPageRegister, 'entity'>[];
    actors?: readonly string[];
  },
  journeys: readonly Ns5JourneyArtifact[],
): string | undefined {
  const settings = journeys.filter(journey => journey.group === 'settings');
  const registerSteps = (page.registers ?? []).flatMap(({ entity }) => settings
    .flatMap(journey => journey.business.steps
      .filter(step => step.entity === entity && planRegisterKindOf(step))
      .map(step => `${journey.journeyId}.${step.stepId}`))
    .slice(0, 1));
  const actors = planActionActors([...page.does.flatMap(action => action.steps), ...registerSteps], settings);
  if (!actors.length && page.registers?.length && page.actors?.length === 1) return page.actors[0];
  return actors.length === 1 ? actors[0] : undefined;
}

/**
 * The screens of Settings, in the order of the actors of the access. With one actor the id is `settings`; with
 * more, `settings<Actor>`. An actor who already has a screen in `ready` keeps its id.
 */
export function planSettingsPages(
  journeys: readonly Ns5JourneyArtifact[],
  actors: readonly Pick<Ns5AccessActor, 'actorId'>[],
  ready: readonly PlanReadyPage[] = [],
): PlanSettingsPage[] {
  const tables = new Map<string, Set<string>>();
  for (const journey of journeys) {
    if (journey.group !== 'settings') continue;
    const kept = tables.get(journey.business.actorRef) ?? new Set<string>();
    for (const table of journey.tables ?? []) kept.add(table.entity);
    for (const step of journey.business.steps) if (planRegisterKindOf(step)) kept.add(step.entity);
    tables.set(journey.business.actorRef, kept);
  }
  // An actor the access does not have still asks for its screen, after the others.
  const order = actors.map(actor => actor.actorId);
  const at = (actorRef: string): number => order.includes(actorRef) ? order.indexOf(actorRef) : order.length;
  const kept = new Map<string, string>();
  for (const page of ready) {
    const actorRef = planSettingsActor(page, journeys);
    if (actorRef && !kept.has(actorRef)) kept.set(actorRef, page.pageId);
  }
  return [...tables.keys()].sort((a, b) => at(a) - at(b)).map(actorRef => ({
    pageId: kept.get(actorRef) ?? (tables.size > 1 ? planSettingsPageId(actorRef) : PLAN_SETTINGS_PAGE_ID),
    actorRef,
    tables: [...tables.get(actorRef)!],
  }));
}
