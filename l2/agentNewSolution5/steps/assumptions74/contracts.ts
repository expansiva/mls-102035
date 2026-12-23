/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/assumptions74/contracts.ts" enhancement="_blank"/>

import {
  buildNs5ReviewInput,
  keepNs5ReviewRefs,
  type Ns5ReviewSources,
} from '/_102035_/l2/agentNewSolution5/steps/review72/contracts.js';
import type { Ns5ModuleAssumption, Ns5PipelineNormalization, Ns5ReviewFinding } from '/_102035_/l2/solution/types.js';

export interface Ns5AssumptionsReading {
  assumptions: Ns5ModuleAssumption[];
  /** The items sent back that the design still does not solve. */
  stillOpen: Ns5ReviewFinding[];
  normalizations: Ns5PipelineNormalization[];
}

/** `pipeline/assumptions74-draft.json`. finalize80 warns for each `stillOpen`. */
export interface Ns5AssumptionsDraft extends Ns5AssumptionsReading {
  response: Record<string, unknown>;
}

/** The input of review72, read again from the repaired files, and the items that were sent back, numbered from 1. */
export function buildNs5AssumptionsInput(sources: Ns5ReviewSources, sent: readonly Ns5ReviewFinding[]): string {
  return [
    buildNs5ReviewInput(sources),
    '',
    '## Items that were sent back',
    ...(sent.length ? sent.map((item, index) => `${index + 1}. ${item.text} | ${item.change}`) : ['(none)']),
  ].join('\n');
}

/** Only an answer with no list at all has an issue: what names nothing is dropped and recorded. */
export function checkNs5Assumptions(
  sources: Ns5ReviewSources,
  sent: readonly Ns5ReviewFinding[],
  payload: Record<string, unknown>,
): Ns5AssumptionsReading & { issues: string[] } {
  const assumptions: Ns5ModuleAssumption[] = [];
  const stillOpen: Ns5ReviewFinding[] = [];
  const normalizations: Ns5PipelineNormalization[] = [];
  if (!Array.isArray(payload.assumptions)) return { assumptions, stillOpen, normalizations, issues: ['assumptions must be a list'] };
  payload.assumptions.forEach((item: unknown, index) => {
    const path = `assumptions[${index}]`;
    const row: Record<string, unknown> = item && typeof item === 'object' && !Array.isArray(item) ? item as Record<string, unknown> : {};
    const text = typeof row.text === 'string' ? row.text.trim() : '';
    if (!text) {
      normalizations.push({ kind: 'dropReviewItem', detail: `${path} dropped: it has no text.` });
      return;
    }
    const origin = row.origin === 'research' ? 'research' : 'design';
    if (row.origin !== origin) normalizations.push({ kind: 'assumptionOrigin', detail: `${path}.origin read as ${origin}.` });
    const refs = keepNs5ReviewRefs(sources, row.refs, `${path}.refs`, normalizations);
    assumptions.push({ id: `a${assumptions.length + 1}`, text, origin, refs });
  });
  for (const value of Array.isArray(payload.stillOpen) ? payload.stillOpen : []) {
    const finding = typeof value === 'number' ? sent[value - 1] : undefined;
    if (!finding) normalizations.push({ kind: 'dropStillOpen', detail: `stillOpen ${String(value)} is not an item that was sent back.` });
    else if (!stillOpen.includes(finding)) stillOpen.push(finding);
  }
  return { assumptions, stillOpen, normalizations, issues: [] };
}
