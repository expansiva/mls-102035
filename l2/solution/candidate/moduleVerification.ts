/// <mls fileReference="_102035_/l2/solution/candidate/moduleVerification.ts" enhancement="_blank" />

/** One candidate check for the Studio screen and the text-order agent. */
import { ns5JourneyDraftOfArtifact } from '/_102035_/l2/solution/gates/journeys20/contracts.js';
import { validateNs5Journeys } from '/_102035_/l2/solution/gates/journeys20/gate.js';
import { validateNs5Rules } from '/_102035_/l2/solution/gates/rules40/gate.js';
import { validateNs5Workflows } from '/_102035_/l2/solution/gates/workflows50/gate.js';
import { validateNs5Access } from '/_102035_/l2/solution/gates/access60/gate.js';
import { validateNs5Integration } from '/_102035_/l2/solution/gates/integration70/gate.js';
import type { IntegrationMapsGateContext } from '/_102035_/l2/solution/integrationMapsGuide.js';
import { runNs5Oracle } from '/_102035_/l2/solution/gates/finalize80/gate.js';
import { collectNs5InboundPending } from '/_102035_/l2/solution/gates/integration70/contracts.js';
import type { Ns5FinalizeReport, Ns5OracleSources } from '/_102035_/l2/solution/gates/finalize80/contracts.js';
import { isNs5OntologyV3Entity, ns5OntologyEdges, ns5OntologyEntityIds, ns5OntologyEntityViews, type Ns5OntologyAnyIndex } from '/_102035_/l2/solution/ontologyView.js';
import { entityShapeIssuesV3 } from '/_102035_/l2/solution/gates/ontology30/entityShapeV3.js';
import { NS5_LIFECYCLE_FORM } from '/_102035_/l2/solution/helpers/ontologyLifecycleForm.js';
import { NS5_STEP_WRITES_FORM } from '/_102035_/l2/solution/helpers/journeyStepForm.js';
import { ns5RuleRecord } from '/_102035_/l2/solution/rulesView.js';
import type {
  Ns5AccessArtifact,
  Ns5IntegrationArtifact,
  Ns5IntegrationExternalSystem,
  Ns5IntegrationItem,
  Ns5JourneyArtifact,
  Ns5JourneyStep,
  Ns5JourneyIndexArtifact,
  Ns5ModuleArtifact,
  Ns5OntologyAnyEntity,
  Ns5OntologyExternalV3,
  Ns5OntologyRoleV3,
  Ns5OntologyTableV3,
  Ns5RulesAny,
  Ns5WorkflowsArtifact,
} from '/_102035_/l2/solution/types.js';

export const CANDIDATE_GATE_KINDS = ['ontology', 'rules', 'journeys', 'access', 'workflows', 'integration'] as const;
export type CandidateGateKind = typeof CANDIDATE_GATE_KINDS[number];
export type CandidateIssueKind = CandidateGateKind | 'coherence';

export interface CandidateModule {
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

export interface CandidateAppliedEdit {
  mode: 'apply' | 'model';
  kind: CandidateGateKind | null;
  artifact: unknown;
}

export interface CandidateGateIssue {
  kind: CandidateIssueKind;
  code: string;
  message: string;
  path: string;
  /** Present when the same kind, code and path already failed before this edit. */
  baseline?: boolean;
}

export interface CandidateOracleResult {
  report: Ns5FinalizeReport | null;
  issues: CandidateGateIssue[];
}

/** Editing version plus applied edits. A full `apply` replaces the module; a `model` edit replaces one kind. */
export function assembleCandidateModule(base: CandidateModule, applied: CandidateAppliedEdit[]): CandidateModule {
  let next = clone(base);
  for (const edit of applied) {
    if (edit.mode === 'apply') {
      next = clone(edit.artifact as CandidateModule);
      continue;
    }
    if (!edit.kind) throw new Error('A model edit needs an artifact kind.');
    next = replaceKind(next, edit.kind, edit.artifact);
  }
  return next;
}

/**
 * Per-kind gates, then finalize80. Ontology v3 entity gates need platform catalogs the text agent does not load,
 * so `ontology` is skipped here. The screen runs those gates in `validateV3Candidate` before this oracle.
 * Optional oracle inputs (`journeyDiskFiles`, `ontologyDiskFiles`, `liftedAggregateEntities`, `siblings`,
 * `platformEventIds`) stay out unless `extras` passes them. Only a new error blocks: see `classifyCandidateIssues`.
 * `integrationMaps` (l4_p4_284) is the paths the integration gate checks the `maps` of an arrival against; absent, only the form is checked.
 * `existingInbound` is the `inbound` before the edit: a `maps` row that is not in it needs `whenMissing` when its `from` is
 * empty. Absent: the artifacts are only being read, and no row is refused for it.
 */
export function verifyCandidateModule(
  artifacts: CandidateModule,
  kinds: readonly CandidateGateKind[],
  siblingSystems: readonly Ns5IntegrationExternalSystem[],
  extras?: CandidateOracleExtras,
  integrationMaps?: IntegrationMapsGateContext,
  existingInbound?: readonly Ns5IntegrationItem[],
): CandidateGateIssue[] {
  const shape = [...malformedEntityShapeIssues(artifacts.entities), ...unknownJourneyStepKeyIssues(artifacts.journeys)];
  if (shape.length) return shape;
  const issues: CandidateGateIssue[] = [];
  for (const kind of kinds) {
    if (kind === 'ontology') continue;
    issues.push(...gateIssuesForKind(artifacts, kind, siblingSystems, integrationMaps, existingInbound));
  }
  issues.push(...runCandidateOracle(artifacts, extras).issues);
  return issues;
}

/** Every property a journey step can carry. A key outside this list is read by no gate and no generator. */
export const JOURNEY_STEP_KEYS = [
  'stepId', 'kind', 'entity', 'affects', 'effect', 'transitionRef', 'title', 'description', 'handoffTo', 'icon', 'decisionRef', 'deactivate',
] as const satisfies readonly (keyof Ns5JourneyStep)[];

/** A key old model answers carry on a step and the journeys normalizer already drops; refusing it would only add friction. */
export const JOURNEY_STEP_TOLERATED_KEYS = ['actorRef'] as const;

/** A step property no gate reads (a second write written under an invented name, for one) is refused with the right form. */
export function unknownJourneyStepKeyIssues(journeys: readonly Ns5JourneyArtifact[]): CandidateGateIssue[] {
  const allowed: readonly string[] = [...JOURNEY_STEP_KEYS, ...JOURNEY_STEP_TOLERATED_KEYS];
  const issues: CandidateGateIssue[] = [];
  for (const journey of journeys) {
    (journey.business?.steps || []).forEach((step, index) => {
      for (const key of Object.keys(step).filter(item => !allowed.includes(item))) {
        issues.push({
          kind: 'journeys',
          code: 'NRP_GATE_FAILED',
          message: `${key} is not a property of a step of ${journey.journeyId}; no gate reads it. Allowed: ${JOURNEY_STEP_KEYS.join(', ')}. ${NS5_STEP_WRITES_FORM}`,
          path: `journeys.${journey.journeyId}.steps[${index}].${key}`,
        });
      }
    });
  }
  return issues;
}

const ENTITY_ARRAY_FIELDS = ['uniqueKeys', 'lifecycleStates', 'transitions'] as const;

/**
 * The ontology view copies these lists, so a value that is not an array would throw there with no entity named.
 * Report it as an ontology issue on the entity, which sends the repair to that entity file.
 */
export function malformedEntityShapeIssues(entities: readonly Ns5OntologyAnyEntity[]): CandidateGateIssue[] {
  const issues: CandidateGateIssue[] = [];
  for (const entity of entities) {
    const source = entity as unknown as Record<string, unknown>;
    if (isNs5OntologyV3Entity(entity)) {
      for (const found of entityShapeIssuesV3(entity)) {
        issues.push({
          kind: 'ontology',
          code: 'NRP_GATE_FAILED',
          message: `${found.message}${found.path === 'lifecycle' ? ` ${NS5_LIFECYCLE_FORM}` : ''}`,
          path: `ontology.${entity.entityId}.${found.path}`,
        });
      }
    }
    for (const field of ENTITY_ARRAY_FIELDS) {
      const value = source[field];
      if (value !== undefined && !Array.isArray(value)) {
        issues.push({
          kind: 'ontology',
          code: 'NRP_GATE_FAILED',
          message: `${field} of ${entity.entityId} must be an array, found ${value === null ? 'null' : typeof value}.`,
          path: `ontology.${entity.entityId}.${field}`,
        });
      }
    }
    const transitions = source.transitions;
    if (Array.isArray(transitions)) {
      transitions.forEach((transition, index) => {
        const row = transition as { from?: unknown } | null;
        if (!row || !Array.isArray(row.from)) {
          issues.push({
            kind: 'ontology',
            code: 'NRP_GATE_FAILED',
            message: `transitions[${index}].from of ${entity.entityId} must be an array of states.`,
            path: `ontology.${entity.entityId}.transitions[${index}].from`,
          });
        }
      });
    }
  }
  return issues;
}

export function candidateIssueKey(issue: CandidateGateIssue): string {
  return `${issue.kind}\u0000${issue.code}\u0000${issue.path}`;
}

/** Marks errors that already existed on the unedited module. Those do not fail the edit. */
export function classifyCandidateIssues(
  baseline: readonly CandidateGateIssue[],
  current: readonly CandidateGateIssue[],
): CandidateGateIssue[] {
  const known = new Set(baseline.map(candidateIssueKey));
  return current.map(issue => known.has(candidateIssueKey(issue)) ? { ...issue, baseline: true } : issue);
}

export function freshCandidateIssues(issues: readonly CandidateGateIssue[]): CandidateGateIssue[] {
  return issues.filter(issue => !issue.baseline);
}

export type CandidateOracleExtras = Pick<Ns5OracleSources,
  'journeyDiskFiles' | 'ontologyDiskFiles' | 'liftedAggregateEntities' | 'siblings' | 'platformEventIds'>;

/**
 * l4_p4_300b: the note an oracle run without siblings carries, so that the missing I11 is not silent. The oracle skips I11 when
 * `siblings` is absent (see `Ns5OracleSources.siblings`). It goes in the `reason` of the `oracle` coverage, which stays `checked`:
 * `NewReleaseValidationIssue` has no info severity (a third value breaks the two-value copies under `l2/newRelease/widgets`),
 * and a note there is neither a warning nor an error. Only when an inbound names a module, the one case I11 would have judged.
 */
export function oracleI11NotCheckedNote(artifacts: CandidateModule, extras?: CandidateOracleExtras): string | undefined {
  if (extras?.siblings) return undefined;
  if (!collectNs5InboundPending(artifacts.integration.inbound, artifacts.module.moduleName, []).length) return undefined;
  return 'I11 not checked here: the sibling modules were not read, so what they publish is unknown. finalize80, the New Release gate and the Integration tab check it with the siblings.';
}

export function runCandidateOracle(artifacts: CandidateModule, extras?: CandidateOracleExtras): CandidateOracleResult {
  try {
    const report = runNs5Oracle({
      module: artifacts.module,
      journeys: artifacts.journeys,
      journeyIndex: artifacts.journeyIndex,
      entities: ns5OntologyEntityViews(artifacts.entities),
      ontologyIndex: artifacts.ontologyIndex,
      rules: artifacts.rules,
      workflows: artifacts.workflows,
      access: artifacts.access,
      integration: artifacts.integration,
      ...extras,
    });
    return {
      report,
      issues: report.errors.map(error => ({
        kind: 'coherence' as const,
        code: error.code,
        message: error.message,
        path: error.path,
      })),
    };
  } catch (error) {
    console.error('[candidate] finalize80 rejected the candidate', error);
    return {
      report: null,
      issues: [{
        kind: 'coherence',
        code: 'NRP_FINALIZE_FAILED',
        message: error instanceof Error ? error.message : String(error),
        path: '$',
      }],
    };
  }
}

export function artifactForOraclePath(path: string): `journeys/${string}.defs.ts` | `ontology/${string}.defs.ts` | 'journeys/index.defs.ts' | 'rules.defs.ts' | 'workflows.defs.ts' | 'access.defs.ts' | 'integration.defs.ts' | 'module' {
  const journey = /^journeys\.([a-z][A-Za-z0-9]*)/u.exec(path);
  if (journey) return `journeys/${journey[1]}.defs.ts`;
  const entity = /^ontology\.([A-Z][A-Za-z0-9]*)/u.exec(path);
  if (entity) return `ontology/${entity[1]}.defs.ts`;
  if (path.startsWith('journeys/index')) return 'journeys/index.defs.ts';
  if (path.startsWith('rules')) return 'rules.defs.ts';
  if (path.startsWith('workflows')) return 'workflows.defs.ts';
  if (path.startsWith('access')) return 'access.defs.ts';
  if (path.startsWith('integration')) return 'integration.defs.ts';
  return 'module';
}

function gateIssuesForKind(
  artifacts: CandidateModule,
  kind: CandidateGateKind,
  siblingSystems: readonly Ns5IntegrationExternalSystem[],
  integrationMaps?: IntegrationMapsGateContext,
  existingInbound?: readonly Ns5IntegrationItem[],
): CandidateGateIssue[] {
  try {
    if (kind === 'rules') {
      return mapIssues(kind, validateNs5Rules(ns5RuleRecord(artifacts.rules), { moduleName: artifacts.module.moduleName }).issues);
    }
    if (kind === 'journeys') {
      const actors = artifacts.access.actors || [];
      return mapIssues(kind, validateNs5Journeys(
        artifacts.journeys.map(ns5JourneyDraftOfArtifact),
        { actors, moduleName: artifacts.module.moduleName },
      ).issues);
    }
    const views = ns5OntologyEntityViews(artifacts.entities);
    if (kind === 'workflows') {
      return mapIssues(kind, validateNs5Workflows(artifacts.workflows.processes, {
        moduleName: artifacts.module.moduleName,
        actorIds: (artifacts.access.actors || []).map(actor => actor.actorId),
        journeys: artifacts.journeys,
        entities: views,
        journeyDecisions: artifacts.workflows.journeyDecisions,
      }).issues);
    }
    if (kind === 'access') {
      return mapIssues(kind, validateNs5Access(artifacts.access.grants, {
        moduleName: artifacts.module.moduleName,
        actors: artifacts.access.actors,
        entities: views,
        relationships: ns5OntologyEdges(artifacts.ontologyIndex),
        journeys: artifacts.journeys,
      }).issues);
    }
    if (kind === 'integration') {
      return mapIssues(kind, validateNs5Integration(
        artifacts.integration.inbound,
        artifacts.integration.outbound,
        artifacts.integration.plugins,
        {
          moduleName: artifacts.module.moduleName,
          actors: artifacts.access.actors || [],
          entities: views,
          registryModuleNames: [artifacts.module.moduleName],
          sourcePrompt: artifacts.module.sourcePrompt || '',
          journeySteps: artifacts.journeys.map(journey => ({
            journeyId: journey.journeyId,
            stepIds: journey.business.steps.map(step => step.stepId),
          })),
          processTasks: artifacts.workflows.processes.map(process => ({
            processId: process.processId,
            taskIds: process.tasks.map(task => task.taskId),
          })),
          siblingSystems,
          ...(integrationMaps ? { maps: integrationMaps } : {}),
          ...(existingInbound ? { whenMissing: { existing: existingInbound } } : {}),
        },
        artifacts.integration.connections || [],
        artifacts.integration.externalSystems || [],
      ).issues);
    }
    return [];
  } catch (error) {
    console.error(`[candidate] ${kind} verification failed`, error);
    return [{
      kind,
      code: 'NRP_GATE_FAILED',
      message: error instanceof Error ? error.message : String(error),
      path: '$',
    }];
  }
}

function mapIssues(
  kind: CandidateGateKind,
  issues: ReadonlyArray<{ severity: 'error' | 'warning'; code: string; message: string; path?: string }>,
): CandidateGateIssue[] {
  return issues
    .filter(issue => issue.severity === 'error')
    .map(issue => ({ kind, code: issue.code, message: issue.message, path: issue.path || '$' }));
}

function replaceKind(artifacts: CandidateModule, kind: CandidateGateKind, slice: unknown): CandidateModule {
  const next = clone(artifacts);
  const root = record(slice, 'Edited artifact');
  if (!Array.isArray(root.files)) throw new Error('A model edit lists files.');
  for (const item of root.files) {
    const file = record(item, 'Edited file');
    const id = file.id;
    if (typeof id !== 'string' || !id) throw new Error('An edited file needs an id.');
    const body = file.artifact;
    if (kind === 'ontology') {
      if (id === 'index') next.ontologyIndex = body as CandidateModule['ontologyIndex'];
      else next.entities = upsert(next.entities, 'entityId', id, body);
    } else if (kind === 'journeys') {
      if (id === 'index') next.journeyIndex = body as CandidateModule['journeyIndex'];
      else next.journeys = upsert(next.journeys, 'journeyId', id, body);
    } else if (kind === 'rules') next.rules = body as CandidateModule['rules'];
    else if (kind === 'access') next.access = body as CandidateModule['access'];
    else if (kind === 'workflows') next.workflows = body as CandidateModule['workflows'];
    else next.integration = body as CandidateModule['integration'];
  }
  if (kind === 'ontology') dropUnlistedEntities(artifacts, next);
  return next;
}

/**
 * l4_p4_305: an ontology edit that takes an entity off the index removes the entity, as write50 does (`droppedIndexIds`). Only the ids the
 * index listed before this edit and the edited index no longer lists leave the candidate. An entity the edit adds with no index line is not
 * touched here: it stays and the gate names it.
 */
function dropUnlistedEntities(before: CandidateModule, next: CandidateModule): void {
  const kept = new Set(ns5OntologyEntityIds(next.ontologyIndex));
  const dropped = new Set(ns5OntologyEntityIds(before.ontologyIndex).filter(id => !kept.has(id)));
  if (dropped.size) next.entities = next.entities.filter(entity => !dropped.has(entity.entityId));
}

function upsert<T>(items: T[], key: keyof T, id: string, body: unknown): T[] {
  const next = items.slice();
  const index = next.findIndex(item => (item as Record<string, unknown>)[key as string] === id);
  if (index < 0) next.push(body as T);
  else next[index] = body as T;
  return next;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label} must be an object.`);
  return value as Record<string, unknown>;
}
