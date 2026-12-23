/// <mls fileReference="_102035_/l2/agentNewSolution5/helpers/ns5OracleSources.ts" enhancement="_blank"/>

// What the integrity oracle of finalize80 reads, from the module on disk. A step that needs the same
// verdict before finalize80 reads it here.

import { ns5PlatformEventIds, readNs5Siblings } from '/_102035_/l2/solution/ns5Siblings.js';
import { readIntegrationFitSiblings } from '/_102035_/l2/solution/integrationFitRun.js';
import {
  accessFile,
  integrationFile,
  journeyFile,
  journeyIndexFile,
  listModuleDefsShortNames,
  moduleFile,
  ontologyEntityFile,
  ontologyIndexFile,
  readDefsJson,
  readPipeline,
  rulesFile,
  workflowsFile,
  type Ns5FileInfo,
} from '/_102035_/l2/solution/fs.js';
import {
  ns5OntologyEntityIds,
  ns5OntologyEntityViews,
  type Ns5OntologyAnyIndex,
} from '/_102035_/l2/solution/ontologyView.js';
import type { Ns5OracleSources } from '/_102035_/l2/solution/gates/finalize80/contracts.js';
import type {
  Ns5AccessArtifact,
  Ns5IntegrationArtifact,
  Ns5JourneyArtifact,
  Ns5JourneyIndexArtifact,
  Ns5ModuleArtifact,
  Ns5OntologyAnyEntity,
  Ns5RulesAny,
  Ns5WorkflowsArtifact,
} from '/_102035_/l2/solution/types.js';

export async function readNs5OracleSources(moduleName: string): Promise<Ns5OracleSources> {
  const moduleArtifact = await readDefsJson<Ns5ModuleArtifact>(moduleFile(moduleName));
  if (!moduleArtifact) throw new Error(`module.defs.ts is missing for ${moduleName}; module10 must run first.`);
  const pipeline = await readPipeline(moduleName);
  const journeyIndex = await readRequired<Ns5JourneyIndexArtifact>(journeyIndexFile(moduleName), 'journey index');
  const journeys: Ns5JourneyArtifact[] = [];
  for (const entry of journeyIndex.journeys) {
    const artifact = await readDefsJson<Ns5JourneyArtifact>(journeyFile(moduleName, entry.journeyId));
    if (!artifact) throw new Error(`journeys/${entry.journeyId}.defs.ts is missing for ${moduleName}.`);
    journeys.push(artifact);
  }
  const ontologyIndex = await readRequired<Ns5OntologyAnyIndex>(ontologyIndexFile(moduleName), 'ontology index');
  const entities: Ns5OntologyAnyEntity[] = [];
  for (const entityId of ns5OntologyEntityIds(ontologyIndex)) {
    const artifact = await readDefsJson<Ns5OntologyAnyEntity>(ontologyEntityFile(moduleName, entityId));
    if (!artifact) throw new Error(`ontology/${entityId}.defs.ts is missing for ${moduleName}.`);
    entities.push(artifact);
  }
  const [rules, workflows, access, integration] = await Promise.all([
    readRequired<Ns5RulesAny>(rulesFile(moduleName), 'rules'),
    readRequired<Ns5WorkflowsArtifact>(workflowsFile(moduleName), 'workflows'),
    readRequired<Ns5AccessArtifact>(accessFile(moduleName), 'access'),
    readRequired<Ns5IntegrationArtifact>(integrationFile(moduleName), 'integration'),
  ]);
  const siblings = await readNs5Siblings(moduleName);
  return {
    module: moduleArtifact,
    journeys,
    journeyIndex,
    entities: ns5OntologyEntityViews(entities),
    ontologyIndex,
    rules,
    workflows,
    access,
    integration,
    journeyDiskFiles: listModuleDefsShortNames(moduleName, 'journeys'),
    ontologyDiskFiles: listModuleDefsShortNames(moduleName, 'ontology'),
    liftedAggregateEntities: pipeline?.steps.ontology30?.liftedAggregateEntities || [],
    siblings,
    // l4_p4_300: what each sibling publishes is read from its own L4, as the integration fit does.
    siblingOutbound: await readIntegrationFitSiblings(siblings),
    platformEventIds: ns5PlatformEventIds(),
  };
}

async function readRequired<T>(file: Ns5FileInfo, label: string): Promise<T> {
  const value = await readDefsJson<T>(file);
  if (!value) throw new Error(`Unable to read approved ${label}.`);
  return value;
}
