/// <mls fileReference="_102035_/l2/solution/integrationFitRun.ts" enhancement="_blank"/>

/**
 * l4_p4_284 F1: the reading side of the integration fit. `integrationFit.ts` is pure; this file reads what it needs
 * (the L4 of each sibling and the report written before) and runs it, for the finalize80 and for the New Release gate.
 *
 * It never throws: a fit is data about the module, not a gate. A read that fails is logged and the run goes on without a fit.
 */

import {
  canonicalIntegrationFitFileForProject,
  indexedFile,
  integrationFile,
  ontologyEntityFile,
  ontologyIndexFile,
  readDefsJson,
  readJson,
  writeJson,
  type Ns5FileInfo,
} from '/_102035_/l2/solution/fs.js';
import { shouldWriteIntegrationFit } from '/_102035_/l2/solution/gates/finalize80/integrationFitWarnings.js';
import { ns5ConnectionCatalogs } from '/_102035_/l2/solution/helpers/connectionCatalog.js';
import {
  checkIntegrationFit,
  type IntegrationFitModule,
  type IntegrationFitPrevious,
  type IntegrationFitReport,
} from '/_102035_/l2/solution/integrationFit.js';
import { readIntegrationFitFixedValues } from '/_102035_/l2/solution/integrationFitFixedValues.js';
import { readNs5Siblings, type Ns5SiblingModule } from '/_102035_/l2/solution/ns5Siblings.js';
import { ns5OntologyEntityIds, type Ns5OntologyAnyIndex } from '/_102035_/l2/solution/ontologyView.js';
import type { Ns5IntegrationArtifact, Ns5OntologyAnyEntity } from '/_102035_/l2/solution/types.js';

/**
 * Every sibling of the registry, with the L4 it wrote (integration and ontology entities), or `null` when it has none.
 * A sibling whose files cannot be read is `null` too: the fit reads it as "no L4 yet".
 */
export async function readIntegrationFitSiblings(
  siblings: readonly Ns5SiblingModule[],
): Promise<Record<string, IntegrationFitModule | null>> {
  const rows = await Promise.all(siblings.map(async sibling => [sibling.moduleName, await readSiblingModule(sibling.moduleName)] as const));
  return Object.fromEntries(rows);
}

async function readSiblingModule(moduleName: string): Promise<IntegrationFitModule | null> {
  try {
    const file = integrationFile(moduleName);
    const indexed = indexedFile(file);
    if (!indexed || indexed.status === 'deleted') return null;
    const integration = await readDefsJson<Ns5IntegrationArtifact>(file);
    if (!integration) return null;
    const index = await readDefsJson<Ns5OntologyAnyIndex>(ontologyIndexFile(moduleName));
    const entities: Ns5OntologyAnyEntity[] = [];
    for (const entityId of index ? ns5OntologyEntityIds(index) : []) {
      const entity = await readDefsJson<Ns5OntologyAnyEntity>(ontologyEntityFile(moduleName, entityId));
      if (entity) entities.push(entity);
    }
    return { integration, entities };
  } catch (error) {
    console.error(`[integrationFit] the L4 of sibling ${moduleName} could not be read`, error);
    return null;
  }
}

async function readStoredFit(files: readonly Ns5FileInfo[]): Promise<Partial<IntegrationFitReport> | null> {
  for (const file of files) {
    const before = await readJson<Partial<IntegrationFitReport>>(file);
    if (before && Array.isArray(before.asConsumer)) return before;
  }
  return null;
}

/**
 * What the next check keeps from a report already written: arrival decisions, and plugin decisions from the same file.
 * Empty when the file is not a fit report.
 */
export function integrationFitPreviousInput(stored: Partial<IntegrationFitReport> | null): {
  previous?: IntegrationFitPrevious[];
  previousPlugins?: IntegrationFitReport['plugins'];
} {
  if (!stored || !Array.isArray(stored.asConsumer)) return {};
  return {
    previous: stored.asConsumer,
    ...(Array.isArray(stored.plugins) && stored.plugins.length ? { previousPlugins: stored.plugins } : {}),
  };
}

/** `asConsumer` of the first report that exists, to keep `confirmed` and `declined`; null when none was written before. */
export async function readIntegrationFitPrevious(files: readonly Ns5FileInfo[]): Promise<IntegrationFitPrevious[] | null> {
  const stored = await readStoredFit(files);
  return stored?.asConsumer ?? null;
}

export interface IntegrationFitRun {
  fit: IntegrationFitReport;
  /** The report of a run before existed: its `state` was preserved, and it is rewritten even when empty now. */
  previous: IntegrationFitPrevious[] | null;
}

/**
 * The fit of `moduleName` against its registry siblings, or null when it could not be run (logged, never thrown).
 * `previousFiles` are tried in order; the first that exists gives `previous`.
 */
export async function runIntegrationFit(input: {
  moduleName: string;
  module: IntegrationFitModule;
  siblings: readonly Ns5SiblingModule[];
  previousFiles: readonly Ns5FileInfo[];
}): Promise<IntegrationFitRun | null> {
  try {
    const siblings = await readIntegrationFitSiblings(input.siblings);
    const stored = await readStoredFit(input.previousFiles);
    const carried = integrationFitPreviousInput(stored);
    const previous = stored ? (stored.asConsumer ?? null) : null;
    const fixedValues = await readIntegrationFitFixedValues([
      input.moduleName,
      ...input.siblings.map(sibling => sibling.moduleName),
    ]);
    const fit = checkIntegrationFit({
      moduleName: input.moduleName,
      module: input.module,
      siblings,
      catalogConnectionIds: ns5ConnectionCatalogs().map(catalog => catalog.connectionId),
      ...carried,
      ...(Object.keys(fixedValues).length ? { fixedValues } : {}),
    });
    return { fit, previous };
  } catch (error) {
    console.error(`[integrationFit] the fit of ${input.moduleName} could not be run`, error);
    return null;
  }
}

/**
 * l4_p4_340: rewrite the canonical `pipeline/integrationFit.json` from the L4 on disk (this module and its siblings).
 * `previous` is that same file, so a `declined` or `confirmed` decision stays while the pending needs are the same.
 * A fit that cannot be run is logged with the module name and the reason, and does not fail the caller.
 */
export async function refreshCanonicalIntegrationFit(project: number, moduleName: string): Promise<void> {
  try {
    const module = await readSiblingModule(moduleName);
    if (!module) return;
    const file = canonicalIntegrationFitFileForProject(project, moduleName);
    const fitRun = await runIntegrationFit({
      moduleName,
      module,
      siblings: await readNs5Siblings(moduleName),
      previousFiles: [file],
    });
    if (fitRun && shouldWriteIntegrationFit(fitRun.fit, fitRun.previous)) {
      await writeJson(file, fitRun.fit);
    }
  } catch (error) {
    console.error(`[integrationFit] the fit of ${moduleName} could not be run`, error);
  }
}
