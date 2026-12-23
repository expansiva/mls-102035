/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/ontologySettings.ts" enhancement="_blank"/>

/**
 * l4_p4_443 s3: the settings of a module, between the table list and the detail. One model call says who keeps
 * each record and with which steps. The code only checks the form, assembles one journey per keeper and writes
 * the same answer on the plan (`writer`). PURE: the agent reads and writes the files.
 */

import { validateNs5Journeys, formatNs5JourneyGate } from '/_102035_/l2/solution/gates/journeys20/gate.js';
import type { Ns5OntologyV3PlanDraft } from '/_102035_/l2/solution/gates/ontology30/contractsV3.js';
import { ns5FamilyOfV3 } from '/_102035_/l2/solution/gates/ontology30/contractsV3.js';
import {
  NS5_JOURNEY_SCHEMA_VERSION,
  type Ns5JourneyArtifact,
  type Ns5JourneyStep,
  type Ns5ModuleActor,
} from '/_102035_/l2/solution/types.js';

export const NS5_SETTINGS_OPERATIONS = ['see', 'create', 'change', 'retire', 'restore', 'delete'] as const;
export type Ns5SettingsOperation = typeof NS5_SETTINGS_OPERATIONS[number];

/** The step of a journey each operation becomes. Retiring and bringing back are writes of the same record. */
const STEP_OF: Record<Ns5SettingsOperation, Pick<Ns5JourneyStep, 'kind' | 'effect'>> = {
  see: { kind: 'inspect' },
  create: { kind: 'act', effect: 'create' },
  change: { kind: 'act', effect: 'update' },
  retire: { kind: 'act', effect: 'update' },
  restore: { kind: 'act', effect: 'update' },
  delete: { kind: 'act', effect: 'delete' },
};

export type Ns5SettingsTable = NonNullable<Ns5JourneyArtifact['tables']>[number];

/** One record the model decides about. */
export interface Ns5SettingsRecord {
  entityId: string;
  title: string;
  description: string;
  /** A role is a record of the organization; a table is the module's. */
  owner: 'organization' | 'module';
  /** Records of the list that hold a reference to this one. */
  pointedAtBy: string[];
  /** What the business journeys already do with it, one line per step. */
  journeyUse: string[];
}

export interface Ns5SettingsLeftOut {
  entityId: string;
  why: string;
}

export interface Ns5SettingsCheck {
  issues: string[];
  journeys: Ns5JourneyArtifact[];
  leftOut: Ns5SettingsLeftOut[];
}

/** The journeys of the work itself: the ones no step of the generator put in a group. */
export function ns5BusinessJourneys(journeys: readonly Ns5JourneyArtifact[]): Ns5JourneyArtifact[] {
  return journeys.filter(journey => !journey.group);
}

/** A system does not keep a register; when the module has no one else, every actor stays. */
export function ns5SettingsActors(actors: readonly Ns5ModuleActor[]): Ns5ModuleActor[] {
  const people = actors.filter(actor => actor.kind !== 'system');
  return people.length ? people : [...actors];
}

/** Every record of the list but the external, the recalculated, the inbound and the time series. */
export function ns5SettingsRecords(
  plan: Ns5OntologyV3PlanDraft,
  journeys: readonly Ns5JourneyArtifact[],
): Ns5SettingsRecord[] {
  const business = ns5BusinessJourneys(journeys);
  const title = new Map(plan.entities.map(entity => [entity.entityId, entity.title]));
  return plan.entities
    .filter(entity => entity.kind !== 'external' && ns5FamilyOfV3(entity) !== 'ddm'
      && entity.writer !== 'inbound' && entity.storage?.kind !== 'timeSeries')
    .map(entity => ({
      entityId: entity.entityId,
      title: entity.title,
      description: entity.description,
      owner: entity.kind === 'role' ? 'organization' : 'module',
      pointedAtBy: [...new Set(plan.relationships.flatMap(row => {
        const [holder, target] = linkEnds(row);
        return target === entity.entityId && holder !== entity.entityId ? [holder] : [];
      }))].map(id => title.has(id) ? `${id} (${title.get(id)})` : id),
      journeyUse: business.flatMap(journey => journey.business.steps.flatMap(step => {
        const own = step.entity === entity.entityId;
        if (!own && !step.affects?.some(ref => rootOf(ref) === entity.entityId)) return [];
        const effect = step.effect ? ` ${step.effect}` : '';
        const what = own ? `${step.kind}${effect}` : `also changed by ${step.kind}${effect} of ${step.entity}`;
        return [`${journey.journeyId} (${journey.business.actorRef}): ${what}: ${step.title}`];
      })),
    }));
}

/** [who holds the reference, who is pointed at]. A composed child and a walked link point at nothing of their own. */
function linkEnds(row: Ns5OntologyV3PlanDraft['relationships'][number]): [string, string] {
  if (row.mode === 'composition' || row.mode === 'throughTable') return ['', ''];
  const owner = row.mode === 'fk' ? rootOf(row.field || '') : '';
  if (owner === row.from) return [row.from, row.to];
  if (owner === row.to) return [row.to, row.from];
  return row.type === 'oneToMany' ? [row.to, row.from] : [row.from, row.to];
}

export function formatNs5SettingsRecords(records: readonly Ns5SettingsRecord[]): string {
  return records.map(record => [
    `### ${record.entityId}: ${record.title}`,
    record.owner === 'organization' ? 'A record of the organization.' : 'A table of the module.',
    record.description,
    `Pointed at by: ${record.pointedAtBy.join(', ') || '(none)'}`,
    record.journeyUse.length
      ? ['What the business journeys do with it:', ...record.journeyUse.map(line => `- ${line}`)].join('\n')
      : 'What the business journeys do with it: (nothing)',
  ].filter(Boolean).join('\n')).join('\n\n');
}

/** The schema of the file with the ids of this module as closed lists. */
export function ns5SettingsToolSchema(
  schema: Record<string, unknown>,
  records: readonly Ns5SettingsRecord[],
  actors: readonly Ns5ModuleActor[],
): Record<string, unknown> {
  type Def = { properties: Record<string, Record<string, unknown>> };
  const out = structuredClone(schema) as { $defs: Record<'record' | 'leftOut' | 'journey', Def> };
  const entityIds = records.map(record => record.entityId);
  const actorIds = actors.map(actor => actor.actorId);
  out.$defs.record.properties.entityId.enum = entityIds;
  out.$defs.leftOut.properties.entityId.enum = entityIds;
  out.$defs.record.properties.actorRef.enum = actorIds;
  out.$defs.journey.properties.actorRef.enum = actorIds;
  return out as unknown as Record<string, unknown>;
}

/**
 * Form only: each record once, in `records` or in `leftOut`; each table with a see step, then create, change, and delete or
 * retire, or the operation in `without` with its reason; who retires also restores, by the same rule. Which of
 * them fits a record is the model's choice. No issue means `journeys` can be written.
 */
export function checkNs5Settings(
  value: unknown,
  context: { records: readonly Ns5SettingsRecord[]; actors: readonly Ns5ModuleActor[]; moduleName: string },
): Ns5SettingsCheck {
  const root = isRecord(value) ? value : {};
  const { records, leftOut, journeys } = root;
  if (!Array.isArray(records) || !Array.isArray(leftOut) || !Array.isArray(journeys)) {
    return { issues: ['The answer has the three lists `records`, `leftOut` and `journeys`.'], journeys: [], leftOut: [] };
  }
  const issues: string[] = [];
  const expected = new Set(context.records.map(record => record.entityId));
  const actorIds = new Set(context.actors.map(actor => actor.actorId));
  const times = new Map<string, number>();
  const listed = (where: string, entityId: string): boolean => {
    if (!expected.has(entityId)) {
      issues.push(`${where}: ${entityId || '(empty)'} is not a record of the input.`);
      return false;
    }
    times.set(entityId, (times.get(entityId) || 0) + 1);
    return true;
  };

  const out: Ns5SettingsLeftOut[] = leftOut.map(item => {
    const row = isRecord(item) ? item : {};
    const entry = { entityId: text(row.entityId), why: text(row.why) };
    if (listed('leftOut', entry.entityId) && !entry.why) issues.push(`leftOut.${entry.entityId}: write the reason.`);
    return entry;
  });

  const kept = new Map<string, { steps: Ns5JourneyStep[]; tables: Ns5SettingsTable[] }>();
  for (const item of records) {
    const row = isRecord(item) ? item : {};
    const entityId = text(row.entityId);
    if (!listed('records', entityId)) continue;
    const where = `records.${entityId}`;
    const actorRef = text(row.actorRef);
    if (!actorIds.has(actorRef)) issues.push(`${where}: actorRef ${actorRef || '(empty)'} is not an actor of the input.`);

    const done = new Set<Ns5SettingsOperation>();
    const steps: Ns5JourneyStep[] = [];
    for (const raw of Array.isArray(row.steps) ? row.steps : []) {
      const step = isRecord(raw) ? raw : {};
      const operation = operationOf(step.operation);
      if (!operation) { issues.push(`${where}: ${text(step.operation) || '(empty)'} is not an operation.`); continue; }
      if (done.has(operation)) { issues.push(`${where}: ${operation} has more than one step; write one.`); continue; }
      done.add(operation);
      steps.push({
        stepId: `${operation}${entityId}`,
        ...STEP_OF[operation],
        entity: entityId,
        title: text(step.title),
        description: text(step.description),
      });
    }
    if (!steps.length) issues.push(`${where}: a record kept here has at least one step; otherwise it goes in \`leftOut\` with the reason.`);

    const without: Array<{ operation: Ns5SettingsOperation; why: string }> = [];
    for (const raw of Array.isArray(row.without) ? row.without : []) {
      const entry = isRecord(raw) ? raw : {};
      const operation = operationOf(entry.operation);
      const why = text(entry.why);
      if (!operation) issues.push(`${where}.without: ${text(entry.operation) || '(empty)'} is not an operation.`);
      else if (operation === 'see') issues.push(`${where}.without.see: seeing is never left out; write its step.`);
      else if (done.has(operation)) issues.push(`${where}: ${operation} has a step and is also in \`without\`; keep one of them.`);
      else if (!why) issues.push(`${where}.without.${operation}: write the reason.`);
      else if (!without.some(other => other.operation === operation)) without.push({ operation, why });
    }

    const said = (operation: Ns5SettingsOperation) => done.has(operation) || without.some(item => item.operation === operation);
    const missing: string[] = (['create', 'change'] as const).filter(operation => !said(operation));
    if (!done.has('see')) missing.unshift('see');
    if (!said('retire') && !said('delete')) missing.push('retire or delete');
    if (done.has('retire') && !said('restore')) missing.push('restore');
    if (missing.length) {
      issues.push(`${where}: missing ${missing.join(', ')}. Write a step for each, or list it in \`without\` with the reason.`);
    }

    const keeper = kept.get(actorRef) || { steps: [], tables: [] };
    kept.set(actorRef, keeper);
    keeper.steps.push(...steps);
    keeper.tables.push({ entity: entityId, maintenance: 'CRUD', ...(without.length ? { without } : {}) });
  }

  for (const entityId of expected) {
    const count = times.get(entityId) || 0;
    if (!count) issues.push(`${entityId} is missing: it goes in \`records\` or in \`leftOut\`.`);
    if (count > 1) issues.push(`${entityId} appears ${count} times; it goes once, in \`records\` or in \`leftOut\`.`);
  }

  const built: Ns5JourneyArtifact[] = [];
  for (const [actorRef, keeper] of kept) {
    if (!actorIds.has(actorRef)) continue;
    const said = journeys.find(item => isRecord(item) && text(item.actorRef) === actorRef);
    if (!isRecord(said)) {
      issues.push(`journeys: write one item for ${actorRef}, who keeps ${keeper.tables.map(table => table.entity).join(', ')}.`);
      continue;
    }
    built.push({
      schemaVersion: NS5_JOURNEY_SCHEMA_VERSION,
      journeyId: `settings${actorRef.charAt(0).toUpperCase()}${actorRef.slice(1)}`,
      group: 'settings',
      tables: keeper.tables,
      business: {
        actorRef,
        title: text(said.title),
        goal: text(said.goal),
        entry: { mode: 'coldStart' },
        steps: keeper.steps,
        outcome: {
          statement: text(said.statement),
          evidence: (Array.isArray(said.evidence) ? said.evidence : []).map(text).filter(Boolean),
        },
      },
    });
  }
  // The empty texts and the rest of the journey form are the journeys20 gate's. Only over a clean answer:
  // a record already refused above would be refused twice.
  if (!issues.length && built.length) {
    const gate = validateNs5Journeys(built, { actors: context.actors, moduleName: context.moduleName });
    if (!gate.ok) {
      issues.push(formatNs5JourneyGate(gate.issues)
        .replace(/journeys\[(\d+)\]/g, (match, index) => `journeys.${built[Number(index)]?.business.actorRef || match}`));
    }
  }
  return { issues, journeys: built, leftOut: out };
}

/**
 * The `writer` follows the settings: a record the settings creates and no business journey creates is `crud`
 * on the plan. Nothing else moves: a record outside the settings keeps the value of the list.
 */
export function applyNs5SettingsWriter(
  plan: Ns5OntologyV3PlanDraft,
  business: readonly Ns5JourneyArtifact[],
  settings: readonly Ns5JourneyArtifact[],
): boolean {
  // Who creates a record is the `entity` of an act create, as contractsV3 and the onboarding read it; `affects` changes it.
  const createdBy = (journeys: readonly Ns5JourneyArtifact[]) => new Set(journeys.flatMap(journey =>
    journey.business.steps.filter(step => step.kind === 'act' && step.effect === 'create').map(step => step.entity)));
  const bySettings = createdBy(settings);
  const byBusiness = createdBy(business);
  let changed = false;
  for (const entity of plan.entities) {
    if (!bySettings.has(entity.entityId) || byBusiness.has(entity.entityId) || entity.writer === 'crud') continue;
    entity.writer = 'crud';
    (plan.normalizations ||= []).push({
      kind: 'writerFromSettings',
      entityId: entity.entityId,
      detail: 'writer crud: the settings creates it and no business journey does',
    });
    changed = true;
  }
  return changed;
}

function operationOf(value: unknown): Ns5SettingsOperation | undefined {
  return NS5_SETTINGS_OPERATIONS.find(operation => operation === value);
}

function rootOf(ref: string): string {
  return ref.split('.')[0];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}
