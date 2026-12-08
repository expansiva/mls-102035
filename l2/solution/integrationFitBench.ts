/// <mls fileReference="_102035_/l2/solution/integrationFitBench.ts" enhancement="_blank"/>
/**
 * Bench fora da suíte (l4_p4_340 s2). Lê o L4 e o report do L1 no disco e imprime
 * o `pipeline/integrationFit.json` canônico que `refreshCanonicalIntegrationFit` gravaria.
 * Uso (cwd: mls-102035):
 *   pnpm exec tsx l2/solution/integrationFitBench.ts [módulo...]
 *   pnpm exec tsx l2/solution/integrationFitBench.ts --write [módulo...]
 * Sem nomes, percorre as pastas de `mls-102047/l4` menos `organization`.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { shouldWriteIntegrationFit } from '/_102035_/l2/solution/gates/finalize80/integrationFitWarnings.js';
import { ns5ConnectionCatalogs } from '/_102035_/l2/solution/helpers/connectionCatalog.js';
import { parseNs4ClassicDefsSource } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';
import type { Ns4SolutionRegistryArtifact } from '/_102035_/l2/solution/helpers/organizationTypes.js';
import {
  checkIntegrationFit,
  type IntegrationFitModule,
  type IntegrationFitReport,
} from '/_102035_/l2/solution/integrationFit.js';
import { fixedValuesByConsumes } from '/_102035_/l2/solution/integrationFitFixedValues.js';
import { integrationFitPreviousInput } from '/_102035_/l2/solution/integrationFitRun.js';
import { ns5SiblingsFromRegistry } from '/_102035_/l2/solution/ns5Siblings.js';
import { ns5OntologyEntityIds, type Ns5OntologyAnyIndex } from '/_102035_/l2/solution/ontologyView.js';
import type { Ns5IntegrationArtifact, Ns5OntologyAnyEntity } from '/_102035_/l2/solution/types.js';

const here = dirname(fileURLToPath(import.meta.url));
const mlsBase = join(here, '..', '..', '..');

/** The report written before exists and does not open: the module is skipped, not rewritten. */
export class IntegrationFitPreviousUnreadable extends Error {
  constructor(readonly moduleName: string, readonly reason: string) {
    super(`the integrationFit.json of ${moduleName} exists and cannot be read: ${reason}`);
  }
}

export function integrationFitJsonText(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function readDefs<T>(file: string): T | null {
  if (!existsSync(file)) return null;
  return parseNs4ClassicDefsSource<T>(readFileSync(file, 'utf8'));
}

function readModule(l4Root: string, moduleName: string): IntegrationFitModule | null {
  const integration = readDefs<Ns5IntegrationArtifact>(join(l4Root, moduleName, 'integration.defs.ts'));
  if (!integration) return null;
  const index = readDefs<Ns5OntologyAnyIndex>(join(l4Root, moduleName, 'ontology', 'index.defs.ts'));
  const entities: Ns5OntologyAnyEntity[] = [];
  for (const entityId of index ? ns5OntologyEntityIds(index) : []) {
    const entity = readDefs<Ns5OntologyAnyEntity>(join(l4Root, moduleName, 'ontology', `${entityId}.defs.ts`));
    if (entity) entities.push(entity);
  }
  return { integration, entities };
}

function readFixedValues(l1Root: string, moduleNames: readonly string[]): Record<string, Record<string, Record<string, string>>> {
  const out: Record<string, Record<string, Record<string, string>>> = {};
  for (const moduleName of moduleNames) {
    const file = join(l1Root, moduleName, 'pipeline', 'agentDefsL1', 'report.json');
    if (!existsSync(file)) continue;
    let report: unknown;
    try {
      const raw = readFileSync(file, 'utf8');
      if (!raw.trim()) continue;
      report = JSON.parse(raw);
    } catch (error) {
      console.error(`[integrationFit] the L1 report of ${moduleName} could not be read`, error);
      continue;
    }
    if (!report || typeof report !== 'object') {
      console.error(`[integrationFit] the L1 report of ${moduleName} could not be read`);
      continue;
    }
    if (!Object.prototype.hasOwnProperty.call(report, 'arrivalValues')) continue;
    const values = fixedValuesByConsumes(report);
    if (!values) {
      console.error(`[integrationFit] the L1 report of ${moduleName} has arrivalValues that is not a list`);
      continue;
    }
    if (Object.keys(values).length > 0) out[moduleName] = values;
  }
  return out;
}

/** The canonical file text, or null when `shouldWriteIntegrationFit` would skip it. Throws `IntegrationFitPreviousUnreadable` when the file written before does not open. */
export function canonicalIntegrationFitText(roots: { l4Root: string; l1Root: string }, moduleName: string): string | null {
  const module = readModule(roots.l4Root, moduleName);
  if (!module) return null;
  const registry = readDefs<Ns4SolutionRegistryArtifact>(join(roots.l4Root, 'organization', 'registry.defs.ts'));
  const siblings = ns5SiblingsFromRegistry(registry, moduleName);
  const siblingModules: Record<string, IntegrationFitModule | null> = {};
  for (const sibling of siblings) siblingModules[sibling.moduleName] = readModule(roots.l4Root, sibling.moduleName);
  const previousFile = join(roots.l4Root, moduleName, 'pipeline', 'integrationFit.json');
  let stored: Partial<IntegrationFitReport> | null = null;
  if (existsSync(previousFile)) {
    try {
      const parsed = JSON.parse(readFileSync(previousFile, 'utf8')) as Partial<IntegrationFitReport>;
      if (parsed && Array.isArray(parsed.asConsumer)) stored = parsed;
    } catch (error) {
      // a report that exists but cannot be read may hold a decision of the person: never write over it
      throw new IntegrationFitPreviousUnreadable(moduleName, error instanceof Error ? error.message : String(error));
    }
  }
  const carried = integrationFitPreviousInput(stored);
  const previous = stored ? (stored.asConsumer ?? null) : null;
  const fixedValues = readFixedValues(roots.l1Root, [moduleName, ...siblings.map(sibling => sibling.moduleName)]);
  const fit = checkIntegrationFit({
    moduleName,
    module,
    siblings: siblingModules,
    catalogConnectionIds: ns5ConnectionCatalogs().map(catalog => catalog.connectionId),
    ...carried,
    ...(Object.keys(fixedValues).length ? { fixedValues } : {}),
  });
  if (!shouldWriteIntegrationFit(fit, previous)) return null;
  return integrationFitJsonText(fit);
}

function moduleNames(l4Root: string, named: readonly string[]): string[] {
  if (named.length) return [...named].sort();
  return readdirSync(l4Root, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && entry.name !== 'organization')
    .map(entry => entry.name)
    .sort();
}

function printPlan(moduleName: string, text: string | null): void {
  if (!text) {
    console.log(`${moduleName}\tnenhum arquivo`);
    return;
  }
  const fit = JSON.parse(text) as IntegrationFitReport;
  const states = fit.asConsumer.map(row => `${row.key}=${row.state}`).join(',') || '-';
  const plugins = fit.plugins?.length ? fit.plugins.map(row => row.pluginId).join(',') : '-';
  console.log(`${moduleName}\tl4/${moduleName}/pipeline/integrationFit.json\t${states}\tplugins:${plugins}`);
}

function main(): void {
  const args = process.argv.slice(2);
  const write = args.includes('--write');
  const named = args.filter(arg => arg !== '--write');
  const l4Root = join(mlsBase, 'mls-102047', 'l4');
  const l1Root = join(mlsBase, 'mls-102047', 'l1');
  for (const moduleName of moduleNames(l4Root, named)) {
    let text: string | null;
    try {
      text = canonicalIntegrationFitText({ l4Root, l1Root }, moduleName);
    } catch (error) {
      if (!(error instanceof IntegrationFitPreviousUnreadable)) throw error;
      console.error(`[integrationFit] ${moduleName}: ${error.message}`);
      console.log(`${moduleName}\tpulado (o integrationFit.json anterior não abre; nada gravado)`);
      continue;
    }
    printPlan(moduleName, text);
    if (write && text) {
      const file = join(l4Root, moduleName, 'pipeline', 'integrationFit.json');
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, text);
    }
  }
}

const invoked = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (invoked) main();
