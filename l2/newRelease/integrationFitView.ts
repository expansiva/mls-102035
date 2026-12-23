/// <mls fileReference="_102035_/l2/newRelease/integrationFitView.ts" enhancement="_blank" />

import { readActiveL4Change } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { listedPlanFiles } from '/_102035_/l2/solution/candidate/tobeCompletion.js';
import type { NewReleaseOverlaySources, Ns5TobeManifest } from '/_102035_/l2/solution/candidate/tobePaths.js';
import { canonicalIntegrationFitFileForProject, indexedFile, readDefsJson, readJson, readSourceText, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import { sha256Ns4 } from '/_102035_/l2/solution/helpers/e2/contracts.js';
import { ns5ConnectionCatalogs } from '/_102035_/l2/solution/helpers/connectionCatalog.js';
import type { Ns4SolutionRegistryArtifact } from '/_102035_/l2/solution/helpers/organizationTypes.js';
import {
  checkIntegrationFit, isIntegrationFitMet, publishedRecordOf,
  type IntegrationFitConsumer, type IntegrationFitModule, type IntegrationFitNeed, type IntegrationFitReport,
} from '/_102035_/l2/solution/integrationFit.js';
import { readIntegrationFitFixedValues } from '/_102035_/l2/solution/integrationFitFixedValues.js';
import { integrationFitPreviousInput } from '/_102035_/l2/solution/integrationFitRun.js';
import { ns5OntologyEntityIds, type Ns5OntologyAnyIndex } from '/_102035_/l2/solution/ontologyView.js';
import type { Ns5IntegrationArtifact, Ns5OntologyAnyEntity } from '/_102035_/l2/solution/types.js';
import { siblingsFromRegistry } from '/_102035_/l2/newRelease/integrationRequests.js';
import { tobeManifestFileInfo } from '/_102035_/l2/newRelease/tobe.js';

export const INTEGRATION_FIT_UI_SCHEMA_VERSION = '2026-12-05-integration-fit-ui-v1';

export interface IntegrationFitUiRecord {
  schemaVersion: typeof INTEGRATION_FIT_UI_SCHEMA_VERSION;
  rows: Record<string, { producer: string; event: string; offerHash: string; at: string }>;
}

type AdjustmentReason = 'noSystem' | 'missing' | 'noEvent' | 'notMapped' | 'noSource' | 'staleSource';

export type IntegrationFitRowView = {
  id: string;
  key: string;
  inboundId: string;
  producer: string;
  event: string;
  field: string;
  from: string;
  offerHash: string;
  /** `staleSource`: the entity of the published record where `from` was not found. */
  published?: string;
} & (
  | { state: 'ok' }
  | { state: 'fixedValue'; value: string }
  | { state: 'handled'; value: string }
  | { state: 'declined'; action: { kind: 'undo' } }
  | { state: 'targetBusy'; target: string }
  | { state: 'remap'; action: { kind: 'remap'; request: string } }
  | { state: 'needsAdjust'; reason: AdjustmentReason; action: { kind: 'adjust'; moduleName: string; request: string } }
  | { state: 'needsAdjust'; reason: AdjustmentReason }
);

export function integrationFitUiFileForProject(project: number, moduleName: string) {
  return { ...canonicalIntegrationFitFileForProject(project, moduleName), shortName: 'integrationFitUi' };
}

export async function hasRealDraft(project: number, moduleName: string): Promise<boolean> {
  const active = await readActiveL4Change(project, moduleName);
  if (!active || active.promotedRevisionId) return false;

  const manifest = await readJson<Pick<Ns5TobeManifest, 'changes'>>(tobeManifestFileInfo(project, moduleName));
  if (Array.isArray(manifest?.changes) && manifest.changes.length > 0) return true;

  const planRoot = `${moduleName}/tobe/plan`;
  for (const file of listedPlanFiles(project, moduleName)) {
    if (file.extension !== '.defs.ts') continue;
    const promoted = { ...file, folder: moduleName + file.folder!.slice(planRoot.length) };
    const indexed = indexedFile(promoted);
    if (!indexed || indexed.status === 'deleted') return true;
    const [draftSource, promotedSource] = await Promise.all([readSourceText(file), readSourceText(promoted)]);
    if (draftSource !== promotedSource) return true;
  }
  return false;
}

export async function offerHash(producer: IntegrationFitModule | null, event: string): Promise<string> {
  const offer = publishedRecordOf(producer, event);
  if (!offer) return 'none';
  const digest = await sha256Ns4({ entityId: offer.entityId, paths: offer.paths.sort() });
  return digest.slice('sha256:'.length);
}

/** The request of a New Release of the module that receives: review its own `maps`. It asks nothing of the producer. */
function remapRequest(inboundId: string, producer: string, need: IntegrationFitNeed, language: string): string {
  const { field, from, status } = need;
  const portuguese = language.trim().toLowerCase().split('-')[0] === 'pt';
  if (status === 'staleSource') {
    return portuguese
      ? `Revise os maps do evento de entrada "${inboundId}" de "${producer}": o campo ${field} aponta ${from}, que não está no registro que "${producer}" publica agora. Mapeie-o a partir de um campo publicado; se não houver, deixe from vazio e diga em whenMissing o que este módulo faz sem ele.`
      : `Review the maps of the arrival "${inboundId}" from "${producer}": the field ${field} names ${from}, which is not in the record that "${producer}" publishes now. Map it from a field that is published; if there is none, leave from empty and say in whenMissing what this module does without it.`;
  }
  return portuguese
    ? `Revise os maps do evento de entrada "${inboundId}" de "${producer}": o campo ${field} está sem origem. Mapeie-o a partir dos dados que "${producer}" publica agora, se estiverem disponíveis; se não estiverem, diga em whenMissing o que este módulo faz sem ele.`
    : `Review the maps of the arrival "${inboundId}" from "${producer}": the field ${field} has no source; map it from the data that "${producer}" publishes now, if it has it; if it does not, say in whenMissing what this module does without it.`;
}

/** Computes the display state using only the fit and the current facts for this consumer. `receiver` is the module that adjusts. */
export function integrationFitRowView(
  consumer: IntegrationFitConsumer,
  need: IntegrationFitNeed,
  facts: { receiver: string; offerHash: string; busyTargets: ReadonlySet<string>; record?: IntegrationFitUiRecord | null; language: string },
): IntegrationFitRowView {
  const { key, inboundId, from: producer, event } = consumer;
  const { field, from, status, published } = need;
  const id = `${key}|${field}`;
  const base = { id, key, inboundId, producer, event, field, from, offerHash: facts.offerHash, ...(published ? { published } : {}) };

  if (status === 'ok') return { ...base, state: 'ok' };
  if (status === 'fixedValue' || status === 'handled') return { ...base, state: status, value: need.value ?? '' };
  if (consumer.state === 'declined' || consumer.state === 'confirmed') {
    return { ...base, state: 'declined', action: { kind: 'undo' } };
  }
  const target = facts.receiver;
  if (facts.busyTargets.has(target)) return { ...base, state: 'targetBusy', target };
  const recorded = facts.record?.rows[id];
  if (recorded && recorded.offerHash !== facts.offerHash) {
    return { ...base, state: 'remap', action: { kind: 'remap', request: remapRequest(inboundId, producer, need, facts.language) } };
  }
  const reason = status === 'noSystem' || consumer.producer === 'present' ? status : consumer.producer;
  // With the record of the producer in hand, the receiver can act on the row from here.
  if (reason === 'noSource' || reason === 'staleSource') {
    return { ...base, state: 'needsAdjust', reason, action: { kind: 'adjust', moduleName: target, request: remapRequest(inboundId, producer, need, facts.language) } };
  }
  return { ...base, state: 'needsAdjust', reason };
}

async function readPromotedSibling(project: number, moduleName: string): Promise<IntegrationFitModule | null> {
  const file: Ns5FileInfo = { project, level: 4, folder: moduleName, shortName: 'integration', extension: '.defs.ts' };
  try {
    const indexed = indexedFile(file);
    if (!indexed || indexed.status === 'deleted') return null;
    const integration = await readDefsJson<Ns5IntegrationArtifact>(file);
    if (!integration) return null;
    const ontology = { ...file, folder: `${moduleName}/ontology` };
    const index = await readDefsJson<Ns5OntologyAnyIndex>({ ...ontology, shortName: 'index' });
    const entities: Ns5OntologyAnyEntity[] = [];
    for (const entityId of index ? ns5OntologyEntityIds(index) : []) {
      const entity = await readDefsJson<Ns5OntologyAnyEntity>({ ...ontology, shortName: entityId });
      if (entity) entities.push(entity);
    }
    return { integration, entities };
  } catch (error) {
    console.error(`[integrationFit] the L4 of sibling ${moduleName} in project ${project} could not be read`, error);
    return null;
  }
}

async function readPromotedSiblings(project: number, moduleName: string): Promise<Record<string, IntegrationFitModule | null>> {
  const registry = await readDefsJson<Ns4SolutionRegistryArtifact>({
    project, level: 4, folder: 'organization', shortName: 'registry', extension: '.defs.ts',
  });
  const rows = await Promise.all(siblingsFromRegistry(registry, moduleName).map(async sibling =>
    [sibling.moduleName, await readPromotedSibling(project, sibling.moduleName)] as const,
  ));
  return Object.fromEntries(rows);
}

export async function readIntegrationFitView(input: {
  project: number;
  moduleName: string;
  sources: Pick<NewReleaseOverlaySources, 'integration' | 'entities'>;
  language?: string;
}): Promise<{ report: IntegrationFitReport; rows: IntegrationFitRowView[] } | null> {
  const { project, moduleName, sources, language = 'en' } = input;
  const integration = sources.integration.value;
  if (!integration) return null;

  const [siblings, previous, stored] = await Promise.all([
    readPromotedSiblings(project, moduleName),
    readJson<Partial<IntegrationFitReport>>(canonicalIntegrationFitFileForProject(project, moduleName)),
    readJson<IntegrationFitUiRecord>(integrationFitUiFileForProject(project, moduleName)),
  ]);
  const record = stored?.schemaVersion === INTEGRATION_FIT_UI_SCHEMA_VERSION && stored.rows ? stored : null;
  const entities = sources.entities.flatMap(item => item.value ? [item.value] : []);
  const fixedValues = await readIntegrationFitFixedValues([moduleName, ...Object.keys(siblings)], project);
  const report = checkIntegrationFit({
    moduleName, module: { integration, entities }, siblings, ...integrationFitPreviousInput(previous), fixedValues,
    catalogConnectionIds: ns5ConnectionCatalogs().map(catalog => catalog.connectionId),
  });

  // The one who adjusts a pending need is the module that receives: this one.
  const pending = report.asConsumer.some(consumer => consumer.state !== 'declined' && consumer.state !== 'confirmed'
    && consumer.needs.some(need => !isIntegrationFitMet(need.status)));
  const busyTargets = new Set(pending && await hasRealDraft(project, moduleName) ? [moduleName] : []);
  const rows = await Promise.all(report.asConsumer.map(async consumer => {
    const hash = await offerHash(siblings[consumer.from] ?? null, consumer.event);
    return consumer.needs.map(need => integrationFitRowView(consumer, need, { receiver: moduleName, offerHash: hash, busyTargets, record, language }));
  }));
  return { report, rows: rows.flat() };
}
