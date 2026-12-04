/// <mls fileReference="_102035_/l2/agentImproveSolution/helpers/artifacts.ts" enhancement="_blank" />

import {
  accessFile,
  integrationFile,
  journeyFile,
  journeyIndexFile,
  moduleFile,
  ontologyEntityFile,
  ontologyIndexFile,
  readDefsJson,
  readOntologyEntityAny,
  rulesFile,
  workflowsFile,
} from '/_102035_/l2/solution/fs.js';
import { ns5OntologyEntityIds, type Ns5OntologyAnyIndex } from '/_102035_/l2/solution/ontologyView.js';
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

/** The canonical L4 of one module, as the sources wrote it. */
export interface ImproveArtifacts {
  module: Ns5ModuleArtifact;
  journeyIndex: Ns5JourneyIndexArtifact;
  journeys: Ns5JourneyArtifact[];
  ontologyIndex: Ns5OntologyAnyIndex;
  entities: Ns5OntologyAnyEntity[];
  rules: Ns5RulesAny;
  workflows: Ns5WorkflowsArtifact;
  access: Ns5AccessArtifact;
  integration: Ns5IntegrationArtifact;
}

/** Read only. The caller points the module root at the canonical folder before calling. */
export async function loadImproveArtifacts(moduleName: string): Promise<ImproveArtifacts> {
  const module = await readDefsJson<Ns5ModuleArtifact>(moduleFile(moduleName));
  const journeyIndex = await readDefsJson<Ns5JourneyIndexArtifact>(journeyIndexFile(moduleName));
  const ontologyIndex = await readDefsJson<Ns5OntologyAnyIndex>(ontologyIndexFile(moduleName));
  const rules = await readDefsJson<Ns5RulesAny>(rulesFile(moduleName));
  const workflows = await readDefsJson<Ns5WorkflowsArtifact>(workflowsFile(moduleName));
  const access = await readDefsJson<Ns5AccessArtifact>(accessFile(moduleName));
  const integration = await readDefsJson<Ns5IntegrationArtifact>(integrationFile(moduleName));
  if (!module || !journeyIndex || !ontologyIndex || !rules || !workflows || !access || !integration) {
    throw new Error(`Incomplete L4 for ${moduleName}.`);
  }
  const journeys: Ns5JourneyArtifact[] = [];
  for (const entry of journeyIndex.journeys) {
    const journey = await readDefsJson<Ns5JourneyArtifact>(journeyFile(moduleName, entry.journeyId));
    if (!journey) throw new Error(`Missing journey ${entry.journeyId}.`);
    journeys.push(journey);
  }
  const entities: Ns5OntologyAnyEntity[] = [];
  for (const entityId of ns5OntologyEntityIds(ontologyIndex)) {
    const entity = await readOntologyEntityAny(ontologyEntityFile(moduleName, entityId));
    if (!entity) throw new Error(`Missing entity ${entityId}.`);
    entities.push(entity);
  }
  return { module, journeyIndex, journeys, ontologyIndex, entities, rules, workflows, access, integration };
}
