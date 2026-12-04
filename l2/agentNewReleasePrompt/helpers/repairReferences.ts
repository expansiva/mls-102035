/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/helpers/repairReferences.ts" enhancement="_blank" />

import type { NrpModuleArtifacts } from '/_102035_/l2/agentNewReleasePrompt/helpers/compactIndex.js';
import { nrpFreshIssues, nrpIssueOwner, type NrpGateIssue } from '/_102035_/l2/agentNewReleasePrompt/helpers/releaseGate.js';
import type { NrpArtifactKind, NrpNewId } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';
import { ns5RuleEntries } from '/_102035_/l2/solution/rulesView.js';

/**
 * A finalize80 error that names an id some other kind of file declares.
 * `code` is the gate code, `unknown` the start of its message, `cited` the kind whose file declares the id.
 * The repair of the error owner cannot edit that file, so its prompt lists the ids the file declares.
 */
export interface NrpReferenceRow {
  codes: readonly string[];
  unknown: string;
  cited: NrpArtifactKind;
  /** What the ids are, as the line says it: `<label> ids declared in <cited> (not editable here): ...`. */
  label: string;
  ids: (artifacts: NrpModuleArtifacts) => string[];
}

interface TransitionHolder {
  entityId: string;
  transitions?: Array<{ transitionId?: string }>;
}

export const NRP_REFERENCE_TABLE: readonly NrpReferenceRow[] = [
  {
    codes: ['NS5_FINALIZE_I4'], unknown: 'Unknown rule ', cited: 'rules', label: 'Rule',
    ids: artifacts => ns5RuleEntries(artifacts.rules).map(rule => rule.ruleId),
  },
  {
    codes: ['NS5_FINALIZE_I1', 'NS5_FINALIZE_I12'], unknown: 'Unknown entity ', cited: 'ontology', label: 'Entity',
    ids: artifacts => artifacts.entities.map(entity => entity.entityId),
  },
  {
    codes: ['NS5_FINALIZE_I12'], unknown: 'Unknown transition ', cited: 'ontology', label: 'Transition',
    ids: artifacts => artifacts.entities.flatMap(entity => {
      const holder = entity as unknown as TransitionHolder;
      return (holder.transitions || []).map(transition => `${holder.entityId}.${transition.transitionId || ''}`);
    }),
  },
  {
    codes: ['NS5_FINALIZE_I1'], unknown: 'Unknown actor ', cited: 'access', label: 'Actor',
    ids: artifacts => artifacts.access.actors.map(actor => actor.actorId),
  },
  {
    codes: ['NS5_FINALIZE_I1'], unknown: 'Unknown journey ', cited: 'journeys', label: 'Journey',
    ids: artifacts => artifacts.journeys.map(journey => journey.journeyId),
  },
  {
    codes: ['NS5_FINALIZE_I12'], unknown: 'Unknown step ', cited: 'journeys', label: 'Step',
    ids: artifacts => artifacts.journeys.flatMap(journey => journey.business.steps.map(step => `${journey.journeyId}.${step.stepId}`)),
  },
  {
    codes: ['NS5_FINALIZE_I12'], unknown: 'Unknown task ', cited: 'workflows', label: 'Task',
    ids: artifacts => artifacts.workflows.processes.flatMap(process => process.tasks.map(task => `${process.processId}.${task.taskId}`)),
  },
  {
    codes: ['NS5_FINALIZE_I1'], unknown: 'Unknown inbound event ', cited: 'integration', label: 'Inbound event',
    ids: artifacts => [
      ...artifacts.integration.inbound.map(item => `${item.from || ''}.${item.event || item.id}`),
      ...(artifacts.integration.connections || [])
        .filter(connection => connection.direction === 'serve')
        .map(connection => `${connection.connectionId}.${connection.operationId}`),
    ],
  },
];

/** The table row an error belongs to, or null when the error does not cite an id of another kind of file. */
export function nrpReferenceRow(issue: NrpGateIssue): NrpReferenceRow | null {
  return NRP_REFERENCE_TABLE.find(row => row.codes.includes(issue.code) && issue.message.startsWith(row.unknown)) || null;
}

/** One line per cited id type: the ids the other kind's file declares, ordered, so the repair cites one that exists. */
export function nrpReferenceIdLines(
  artifacts: NrpModuleArtifacts,
  issues: readonly NrpGateIssue[],
  repairKind: NrpArtifactKind,
): string[] {
  const cited = new Set<NrpReferenceRow>();
  for (const issue of nrpFreshIssues(issues)) {
    if (nrpIssueOwner(issue) !== repairKind) continue;
    const row = nrpReferenceRow(issue);
    if (row && row.cited !== repairKind) cited.add(row);
  }
  const lines: string[] = [];
  for (const row of NRP_REFERENCE_TABLE) {
    if (!cited.has(row)) continue;
    const ids = [...new Set(row.ids(artifacts).filter(Boolean))].sort();
    if (ids.length) lines.push(`${row.label} ids declared in ${row.cited} (not editable here): ${ids.join(', ')}`);
  }
  return lines;
}

/** The ids the triage fixed for this change, so the repair uses them as they are. Empty when the change creates none. */
export function nrpNewIdsLine(newIds: readonly NrpNewId[]): string[] {
  if (!newIds.length) return [];
  const items = newIds.map(item => `${item.id} — ${item.kind}, declared in ${item.owner}`);
  return [`New ids fixed by the triage (use exactly these): ${items.join('; ')}`];
}

/** The lines the repair prompt carries after the allowed files. */
export function nrpRepairReferenceLines(
  artifacts: NrpModuleArtifacts,
  issues: readonly NrpGateIssue[],
  repairKind: NrpArtifactKind,
  newIds: readonly NrpNewId[],
): string[] {
  return [...nrpReferenceIdLines(artifacts, issues, repairKind), ...nrpNewIdsLine(newIds)];
}
