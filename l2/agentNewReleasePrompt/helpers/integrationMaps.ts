/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/helpers/integrationMaps.ts" enhancement="_blank" />

/**
 * l4_p4_284 s6: what the New Release shows the model, and what its gate checks, about the `maps` of an arrival from a sibling.
 * The rule is the one of `integration70`: the lists come from `solution/integrationMapsGuide.ts` and the paths from
 * `solution/integrationFit.ts`. Only the reading is here: the L4 of the siblings is read ONCE per hook (`readNrpIntegrationMaps`)
 * and everything after it is pure, so the prompt builders and the gate issues stay synchronous.
 *
 * The siblings of interest are what the candidate itself says (an arrival from a sibling it already declares, or a sibling the
 * request names): a New Release has the integration file in hand, unlike the first generation.
 */

import type { NrpModuleArtifacts } from '/_102035_/l2/agentNewReleasePrompt/helpers/compactIndex.js';
import { promptMentionsTerm } from '/_102035_/l2/solution/gates/integration70/contracts.js';
import type { IntegrationFitModule } from '/_102035_/l2/solution/integrationFit.js';
import { readIntegrationFitSiblings } from '/_102035_/l2/solution/integrationFitRun.js';
import {
  formatIntegrationMapsGuide,
  integrationMapsGateContext,
  integrationMapsGuide,
  type IntegrationMapsGateContext,
} from '/_102035_/l2/solution/integrationMapsGuide.js';
import { readNs5Siblings } from '/_102035_/l2/solution/ns5Siblings.js';
import { ns5OntologyEntityViews } from '/_102035_/l2/solution/ontologyView.js';

/** The L4 of the siblings a hook needs, by module name (`null`: the sibling has none yet). */
export type NrpMapsSiblings = Readonly<Record<string, IntegrationFitModule | null>>;

export interface NrpIntegrationMapsRead {
  /** Every sibling of the registry, by name. */
  registry: readonly string[];
  siblings: NrpMapsSiblings;
}

function inboundOf(artifacts: NrpModuleArtifacts) {
  return artifacts.integration?.inbound || [];
}

/** Siblings an arrival of the candidate comes from, and siblings the request names. Sorted, no repeats. */
function interestOf(artifacts: NrpModuleArtifacts, request: string, registry: readonly string[]): string[] {
  const known = new Set(registry);
  const names = new Set<string>();
  for (const name of registry) if (promptMentionsTerm(request, name)) names.add(name);
  for (const item of inboundOf(artifacts)) {
    if (item.kind === 'event' && item.from && known.has(item.from)) names.add(item.from);
  }
  return [...names].sort();
}

/** Producers whose published record a `maps` of the candidate is checked against. */
function citedProducers(artifacts: NrpModuleArtifacts, registry: readonly string[]): string[] {
  const known = new Set(registry);
  return inboundOf(artifacts)
    .filter(item => item.maps !== undefined && item.kind === 'event' && !!item.from && known.has(item.from))
    .map(item => item.from as string);
}

/**
 * Reads the registry and the L4 of each sibling that any of `artifacts` cares about: the ones it receives from or the
 * request names (for the prompt) and the ones its `maps` cite (for the gate). `readIntegrationFitSiblings` never throws.
 */
export async function readNrpIntegrationMaps(
  moduleName: string,
  request: string,
  artifacts: readonly NrpModuleArtifacts[],
): Promise<NrpIntegrationMapsRead> {
  const modules = await readNs5Siblings(moduleName);
  const registry = modules.map(sibling => sibling.moduleName);
  const wanted = new Set<string>();
  for (const item of artifacts) {
    for (const name of [...interestOf(item, request, registry), ...citedProducers(item, registry)]) wanted.add(name);
  }
  const siblings = wanted.size ? await readIntegrationFitSiblings(modules.filter(sibling => wanted.has(sibling.moduleName))) : {};
  return { registry, siblings };
}

/**
 * The paths the gate checks the `maps` and the `carries` of `artifacts` against, or undefined when nothing was read or no
 * row has either: the gate then checks only the form, as it does everywhere else.
 */
export function nrpIntegrationMapsGateContext(
  artifacts: NrpModuleArtifacts,
  read: NrpIntegrationMapsRead | undefined,
): IntegrationMapsGateContext | undefined {
  const carries = (artifacts.integration?.outbound || []).some(item => item.carries !== undefined);
  if (!read || (!carries && !inboundOf(artifacts).some(item => item.maps !== undefined))) return undefined;
  return integrationMapsGateContext(artifacts.entities, read.siblings);
}

/**
 * The section of the human prompt with the two lists, or '' when the module has no arrival from a sibling of interest or
 * nothing is left to fill: the prompt is then exactly what it was before.
 */
export function nrpIntegrationMapsSection(
  artifacts: NrpModuleArtifacts,
  request: string,
  read: NrpIntegrationMapsRead | undefined,
): string {
  if (!read) return '';
  const interest = interestOf(artifacts, request, read.registry);
  if (!interest.length) return '';
  const guide = integrationMapsGuide({
    entities: artifacts.entities,
    inboundWriters: ns5OntologyEntityViews(artifacts.entities).filter(entity => entity.writer === 'inbound').map(entity => entity.entityId),
    draftInbound: inboundOf(artifacts),
    interest,
    siblings: read.siblings,
  });
  return guide ? formatIntegrationMapsGuide(guide) : '';
}
