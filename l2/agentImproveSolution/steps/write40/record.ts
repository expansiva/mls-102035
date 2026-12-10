/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/write40/record.ts" enhancement="_blank" />

import type { ImproveSuggestion } from '/_102035_/l2/agentImproveSolution/steps/moscow30/gate.js';
import type { ImproveContribution } from '/_102035_/l2/solution/improve/types.js';

export const IMPROVE_RUN_SCHEMA_VERSION = '2026-12-03-improve-run-v1' as const;
/** The folder of the written results, under `l4/<module>/pipeline`. */
export const IMPROVE_RUN_FOLDER = 'pipeline/improve' as const;
export const IMPROVE_RUN_JSON_EXTENSION = '.json' as const;
/** One compound extension, like `.defs.ts`: the shortName is the runId and never has a dot. */
export const IMPROVE_REQUEST_EXTENSION = '.request.txt' as const;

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

/**
 * The id of one run: the task id with only letters and digits, prefixed by `r`. One `send` is one task, so it is
 * unique per run, and the same task always gives the same id (a re-run overwrites its own two files). The message
 * `orderAt` (`yyyyMMddHHmmss.nnn`, also unique) is the fallback when there is no task. No dot can get in: the
 * runId is a shortName.
 */
export function deriveImproveRunId(taskPk: string | undefined, messageOrderAt: string | undefined): string {
  const fromTask = (taskPk ?? '').replace(/^task\/#?/u, '').replace(/[^A-Za-z0-9]+/gu, '');
  const fromMessage = (messageOrderAt ?? '').replace(/[^A-Za-z0-9]+/gu, '');
  const id = fromTask || fromMessage;
  if (!id) throw new Error('write40 cannot name the run: the task has no id and the message has no orderAt.');
  return `r${id}`.slice(0, 64);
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
 * One observation per suggestion, in list order. The proposal and the receipt evidence the observation.
 * They are not proof of a gap: no priority check, no quote check, no ideaKey, no selection, no write.
 * The same record and inputs always return the same list.
 */
export function improveRunObservations(
  record: ImproveRunRecord,
  input: { baseRevision: string; receiptRef: string; seenAt: string },
): ImproveContribution[] {
  return record.suggestions.map((item, index) => {
    const n = index + 1;
    return {
      moduleName: record.moduleName,
      baseRevision: input.baseRevision,
      seenAt: input.seenAt,
      requirement: 'improve-analysis',
      target: record.runId,
      cause: `observation-${n}`,
      title: item.title,
      motivation: item.value.gain,
      classification: 'unclassified',
      verificationStatus: 'notMeasured',
      source: {
        producer: 'moscow30',
        layer: 'L4',
        code: `${record.runId}/${n}`,
        authorId: 'agentImproveSolution',
        evidenceRefs: [input.receiptRef],
        proposedChange: item.change,
      },
    };
  });
}
