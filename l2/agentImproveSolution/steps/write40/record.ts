/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/write40/record.ts" enhancement="_blank" />

import type { ImproveSuggestion } from '/_102035_/l2/agentImproveSolution/steps/moscow30/gate.js';
import { IMPROVE_RUN_SCHEMA_VERSION } from '/_102035_/l2/solution/improve/analysisRun.js';
import type { ImproveContribution } from '/_102035_/l2/solution/improve/types.js';

export {
  IMPROVE_REQUEST_EXTENSION,
  IMPROVE_RUN_FOLDER,
  IMPROVE_RUN_JSON_EXTENSION,
  IMPROVE_RUN_SCHEMA_VERSION,
  deriveImproveRunId,
} from '/_102035_/l2/solution/improve/analysisRun.js';

/** What `<runId>.json` holds: the analysis as it came out of the two model steps, nothing derived. */
export interface ImproveRunRecord {
  schemaVersion: typeof IMPROVE_RUN_SCHEMA_VERSION;
  runId: string;
  moduleName: string;
  direction: string;
  userLanguage: string;
  /** The model trace lines of each model step (provider, model, alias, fallback), as the done anchors kept them. */
  modelCalls: { research20: string[]; moscow30: string[] };
  web: {
    /** The research turn asked for web search. */
    requested: boolean;
    /** What the model said about its own answer; the platform reports no usage. Null when it said nothing. */
    usedReportedByModel: boolean | null;
  };
  /** The whole list, in the order the model gave it. */
  suggestions: ImproveSuggestion[];
}

/** A line break would split a Must into two lines. Everything else stays as the model wrote it. */
function oneLine(text: string): string {
  return text.replace(/\s*[\r\n]+\s*/gu, ' ').trim();
}

/**
 * The New Release request: one line per Must, in list order, with the `change` and, when there is one, the passage
 * of the request. Should, Could and Wont are left out. No Must gives an empty text: the file is sent as it is, and a
 * sentence saying "no Must" would be sent as a change.
 */
export function buildMustRequest(suggestions: readonly ImproveSuggestion[]): string {
  const lines = suggestions
    .filter(item => item.priority === 'must')
    .map(item => {
      const quote = oneLine(item.requestQuote);
      return quote ? `- ${oneLine(item.change)} [request: "${quote}"]` : `- ${oneLine(item.change)}`;
    });
  return lines.length ? `${lines.join('\n')}\n` : '';
}

/**
 * Stable theme id until the tool asks for `key` (s3). Same title, same key; the idea path then keeps one suggestion.
 */
function ideaKeyFromTitle(title: string): string {
  const words = title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]+/g);
  if (!words?.length) return 'item';
  return words.map((word, index) => index === 0 ? word : word.charAt(0).toUpperCase() + word.slice(1)).join('');
}

/**
 * One idea per suggestion, in list order. Priority, basis and the receipt go with the idea.
 * This is not a measured report: no requirement, no target, no cause, no unclassified occurrence.
 * The same record and inputs always return the same list.
 */
export function improveRunObservations(
  record: ImproveRunRecord,
  input: { baseRevision: string; receiptRef: string; seenAt: string },
): ImproveContribution[] {
  return record.suggestions.map(item => {
    const ideaKey = ideaKeyFromTitle(item.title);
    return {
      moduleName: record.moduleName,
      baseRevision: input.baseRevision,
      seenAt: input.seenAt,
      ideaKey,
      title: item.title,
      motivation: item.value.gain,
      priority: item.priority,
      basis: item.basis,
      proposedChange: item.change,
      source: {
        producer: 'moscow30',
        layer: 'L4',
        code: ideaKey,
        authorId: 'agentImproveSolution',
        evidenceRefs: [input.receiptRef],
        proposedChange: item.change,
      },
    };
  });
}
