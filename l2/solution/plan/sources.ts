/// <mls fileReference="_102035_/l2/solution/plan/sources.ts" enhancement="_blank"/>

/**
 * The L4 of one module as the plan check reads it, one reading for both planners. Every path follows
 * `moduleFolder`, so a `/candidate` root is respected. A file that is missing or cannot be read is an error
 * with its name, never an empty list. Suggestions, the pool and the pipeline are not L4 and are not read.
 */

import {
  accessFile,
  displayPath,
  integrationFile,
  journeyFile,
  journeyIndexFile,
  ontologyEntityFile,
  ontologyIndexFile,
  readDefsJson,
  rulesFile,
  workflowsFile,
  type Ns5FileInfo,
} from '/_102035_/l2/solution/fs.js';
import { ns5OntologyEntityIds, type Ns5OntologyAnyIndex } from '/_102035_/l2/solution/ontologyView.js';
import type { L4PlanSources } from '/_102035_/l2/solution/plan/check.js';
import type {
  Ns5AccessArtifact,
  Ns5IntegrationArtifact,
  Ns5JourneyArtifact,
  Ns5JourneyIndexArtifact,
  Ns5OntologyAnyEntity,
  Ns5RulesAny,
  Ns5WorkflowsArtifact,
} from '/_102035_/l2/solution/types.js';

export async function readL4PlanSources(moduleName: string): Promise<L4PlanSources> {
  if (!moduleName) throw new Error('[l4Plan] readL4PlanSources needs a moduleName.');
  const [access, rules, journeys, ontologyIndex, workflows, integration] = await Promise.all([
    readRequired<Ns5AccessArtifact>(accessFile(moduleName), ['actors', 'grants']),
    readRequired<Ns5RulesAny>(rulesFile(moduleName), [], ['rules']),
    readPlanJourneys(moduleName),
    readRequired<Ns5OntologyAnyIndex>(ontologyIndexFile(moduleName), ['entities']),
    readRequired<Ns5WorkflowsArtifact>(workflowsFile(moduleName), ['processes']),
    readRequired<Ns5IntegrationArtifact>(integrationFile(moduleName), ['inbound', 'outbound', 'plugins']),
  ]);
  const entities = await Promise.all(ns5OntologyEntityIds(ontologyIndex).map(entityId =>
    readRequired<Ns5OntologyAnyEntity>(ontologyEntityFile(moduleName, entityId), [], ['entityId'])));
  return { access, rules, journeys, entities, workflows, integration };
}

/** The journeys of the module, in the order of their index. */
export async function readPlanJourneys(moduleName: string): Promise<Ns5JourneyArtifact[]> {
  const index = await readRequired<Ns5JourneyIndexArtifact>(journeyIndexFile(moduleName), ['journeys']);
  return Promise.all(index.journeys.map(row =>
    readRequired<Ns5JourneyArtifact>(journeyFile(moduleName, row.journeyId), ['business.steps'])));
}

/** `lists` must be lists and `present` must be there: without them the file was not read. */
async function readRequired<T>(info: Ns5FileInfo, lists: readonly string[], present: readonly string[] = []): Promise<T> {
  const value = await readDefsJson<T>(info);
  if (value === null) throw unreadable(info, 'it is missing or holds no JSON object');
  for (const path of lists) {
    if (!Array.isArray(at(value, path))) throw unreadable(info, `'${path}' is not a list`);
  }
  for (const path of present) {
    if (!at(value, path)) throw unreadable(info, `'${path}' is missing`);
  }
  return value;
}

function at(value: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>(
    (node, key) => node && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined,
    value,
  );
}

function unreadable(info: Ns5FileInfo, why: string): Error {
  return new Error(`[l4Plan] cannot read ${displayPath(info)}: ${why}.`);
}
