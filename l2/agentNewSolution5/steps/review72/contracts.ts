/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/review72/contracts.ts" enhancement="_blank"/>

// What only NS5 does with a reading: keep its draft and send each finding back to the step that wrote it.
// The reading itself is `solution/reviewReading.ts`.

import {
  isNs5ReviewSent,
  ns5ReviewStaying,
  type Ns5ReviewReading,
  type Ns5ReviewSources,
} from '/_102035_/l2/solution/reviewReading.js';
import type { Ns5ReviewFinding } from '/_102035_/l2/solution/types.js';

/** `pipeline/review72-draft.json`: the answer as it came, and what was taken from it. */
export interface Ns5ReviewDraft extends Ns5ReviewReading {
  response: Record<string, unknown>;
  /** The findings that ask to change a journey with `group`: warnings, whatever else of them was sent. */
  held?: Ns5ReviewFinding[];
}

/** The steps a finding goes back to, in the order of NS5. The first segment of a ref names the step. */
export const NS5_REVIEW_OWNERS = ['journeys20', 'workflows50', 'ontology30', 'rules40', 'access60', 'integration70'] as const;
export type Ns5ReviewOwner = typeof NS5_REVIEW_OWNERS[number];

const OWNER_OF_SPACE: Readonly<Record<string, Ns5ReviewOwner>> = {
  journeys: 'journeys20',
  workflows: 'workflows50',
  ontology: 'ontology30',
  rules: 'rules40',
  access: 'access60',
  integration: 'integration70',
};

/** One owner of a repair round and the findings it has places to change for. */
export interface Ns5ReviewTask {
  owner: Ns5ReviewOwner;
  findings: Ns5ReviewFinding[];
  /** `gateFeedback` of the owner; on ontology30 each entity reads its own. */
  feedback: string;
  /** ontology30 only: the entities to write again. */
  entityFeedback: Record<string, string>;
  /** journeys20 only: the journeys to write again, `[]` for new ones only; the code keeps the others. */
  journeyIds?: string[];
}

const FEEDBACK_HEADER = 'A review of the finished design found the items below. Change only what each item asks; keep everything else as it is.';

function feedbackItem(sources: Ns5ReviewSources, finding: Ns5ReviewFinding, targets: readonly string[], drafted = ''): string {
  // The table an entity writes again is already its `## Current draft`: named here, not repeated (l4_p4_445).
  const staying = ns5ReviewStaying(sources, finding).map(line => line.startsWith(`${drafted} = `) ? drafted : line);
  return [
    `- ${finding.text}`,
    ...(staying.length ? staying.map(line => `  Stays: ${line}`) : ['  Stays: the client request']),
    `  Change (${targets.join(', ')}): ${finding.change}`,
  ].join('\n');
}

/** journeys20 writes only the journeys a finding changes: the answer is partial, and the code keeps the rest. */
function journeysScope(sources: Ns5ReviewSources, journeyIds: readonly string[]): string {
  const kept = sources.journeys.map(journey => journey.journeyId).filter(id => !journeyIds.includes(id));
  return [
    ...(journeyIds.length ? [
      `This repair is partial: answer with only these journeys, each one whole: ${journeyIds.join(', ')}.`,
      'When an item asks for something that no journey has, write a new one.',
    ] : ['This repair is partial: answer with only the new journeys the items ask for, each one whole.']),
    ...(kept.length ? [`Every other journey is kept as it is; do not send it: ${kept.join(', ')}.`] : []),
  ].join(' ');
}

/**
 * A ref to a journey with `group`: journeys20 does not get that journey, so no step of the round changes it.
 */
function isGroupedJourneyRef(sources: Ns5ReviewSources, ref: string): boolean {
  const [space, journeyId] = ref.split('.');
  return space === 'journeys' && sources.journeys.some(journey => journey.journeyId === journeyId && !!journey.group);
}

/** The findings that ask to change a grouped journey: finalize80 warns for each, whatever else of it is sent. */
export function ns5ReviewHeldFindings(sources: Ns5ReviewSources, findings: readonly Ns5ReviewFinding[]): Ns5ReviewFinding[] {
  return findings.filter(finding => isNs5ReviewSent(finding) && finding.changeIn.some(ref => isGroupedJourneyRef(sources, ref)));
}

/** Each finding goes to the owners of `changeIn`; its other refs go along as what stays. */
export function planNs5ReviewTasks(sources: Ns5ReviewSources, findings: readonly Ns5ReviewFinding[]): Ns5ReviewTask[] {
  const tasks = new Map<Ns5ReviewOwner, { findings: Ns5ReviewFinding[]; items: string[]; entities: Map<string, string[]>; journeys: Set<string> }>();
  for (const finding of findings.filter(isNs5ReviewSent)) {
    for (const owner of NS5_REVIEW_OWNERS) {
      const mine = finding.changeIn
        .filter(ref => OWNER_OF_SPACE[ref.split('.')[0]] === owner && !isGroupedJourneyRef(sources, ref));
      if (!mine.length) continue;
      const task = tasks.get(owner) || { findings: [], items: [], entities: new Map<string, string[]>(), journeys: new Set<string>() };
      tasks.set(owner, task);
      task.findings.push(finding);
      // A bare `journeys` asks for a journey that does not exist yet.
      if (owner === 'journeys20') for (const ref of mine) if (ref.includes('.')) task.journeys.add(ref.split('.')[1]);
      if (owner !== 'ontology30') {
        task.items.push(feedbackItem(sources, finding, mine));
        continue;
      }
      for (const entityId of new Set(mine.map(ref => ref.split('.')[1]))) {
        const own = mine.filter(ref => ref.split('.')[1] === entityId);
        const item = feedbackItem(sources, finding, own, `ontology.${entityId}`);
        task.entities.set(entityId, [...(task.entities.get(entityId) || []), item]);
      }
    }
  }
  const text = (items: readonly string[]) => [FEEDBACK_HEADER, ...items].join('\n');
  return NS5_REVIEW_OWNERS.filter(owner => tasks.has(owner)).map(owner => {
    const task = tasks.get(owner)!;
    const journeyIds = [...task.journeys];
    return {
      owner,
      findings: task.findings,
      feedback: task.items.length
        ? text(owner === 'journeys20' ? [journeysScope(sources, journeyIds), ...task.items] : task.items)
        : '',
      entityFeedback: Object.fromEntries([...task.entities].map(([entityId, items]) => [entityId, text(items)])),
      ...(owner === 'journeys20' ? { journeyIds } : {}),
    };
  });
}
