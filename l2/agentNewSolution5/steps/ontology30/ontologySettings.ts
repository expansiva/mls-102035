/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/ontologySettings.ts" enhancement="_blank"/>

/**
 * l4_p4_443 s3: the settings of a module, between the table list and the detail. One model call says who keeps
 * each record and how it leaves. The code only checks the form, assembles one journey per keeper and writes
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

export const NS5_SETTINGS_KINDS = ['crud', 'crudDeactivate'] as const;
export type Ns5SettingsKind = typeof NS5_SETTINGS_KINDS[number];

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

/**
 * Every record of the list but the external, the recalculated, the inbound, the time series and the contact
 * channel: a phone or an e-mail is a link of the person in the MDM, not a register of its own.
 */
export function ns5SettingsRecords(
  plan: Ns5OntologyV3PlanDraft,
  journeys: readonly Ns5JourneyArtifact[],
): Ns5SettingsRecord[] {
  const business = ns5BusinessJourneys(journeys);
  const title = new Map(plan.entities.map(entity => [entity.entityId, entity.title]));
  // Contact is part of the person or the company that holds it: it is neither a record nor who points at one.
  const contacts = new Set(plan.entities
    .filter(entity => entity.kind === 'role' && entity.subtype === 'ContactChannel')
    .map(entity => entity.entityId));
  return plan.entities
    .filter(entity => entity.kind !== 'external' && ns5FamilyOfV3(entity) !== 'ddm'
      && entity.writer !== 'inbound' && entity.storage?.kind !== 'timeSeries' && !contacts.has(entity.entityId))
    .map(entity => ({
      entityId: entity.entityId,
      title: entity.title,
      description: entity.description,
      owner: entity.kind === 'role' ? 'organization' : 'module',
      pointedAtBy: [...new Set(plan.relationships.flatMap(row => {
        const [holder, target] = linkEnds(row);
        return target === entity.entityId && holder !== entity.entityId && !contacts.has(holder) ? [holder] : [];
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
 * Form only: each record once, in `records` or in `leftOut`; who keeps it, how it leaves and, when it is taken
 * out of use, where, why and what the person reads. The only other check is infrastructure: a record of the
 * organization is never deleted, and a table of the module stops being used only here. No issue means
 * `journeys` can be written, one step per record.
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

  const owners = new Map(context.records.map(record => [record.entityId, record.owner]));
  const kept = new Map<string, Ns5JourneyStep[]>();
  for (const item of records) {
    const row = isRecord(item) ? item : {};
    const entityId = text(row.entityId);
    if (!listed('records', entityId)) continue;
    const where = `records.${entityId}`;
    const actorRef = text(row.actorRef);
    if (!actorIds.has(actorRef)) issues.push(`${where}: actorRef ${actorRef || '(empty)'} is not an actor of the input.`);
    const kind = NS5_SETTINGS_KINDS.find(item => item === row.kind);
    if (!kind) { issues.push(`${where}: kind is crud or crudDeactivate.`); continue; }
    const title = text(row.title);
    const description = text(row.description);
    if (!title || !description) issues.push(`${where}: write the title and the description.`);

    const owner = owners.get(entityId);
    const step: Ns5JourneyStep = { stepId: `keep${entityId}`, kind, entity: entityId, title, description };
    if (kind === 'crud') {
      if (isRecord(row.deactivate)) issues.push(`${where}: crud has no \`deactivate\`.`);
      if (owner === 'organization') issues.push(`${where}: a record of the organization is never deleted, another module may be using it; it is crudDeactivate.`);
    } else {
      const out = isRecord(row.deactivate) ? row.deactivate : {};
      const scope = out.where === 'module' || out.where === 'organization' ? out.where : undefined;
      const why = text(out.why);
      const confirm = text(out.confirm);
      if (!scope || !why || !confirm) issues.push(`${where}: crudDeactivate has \`deactivate\` with \`where\`, \`why\` and \`confirm\`.`);
      else {
        if (owner === 'module' && scope !== 'module') issues.push(`${where}: a table of the module stops being used in \`module\`.`);
        step.deactivate = { where: scope, why, confirm };
      }
    }
    kept.set(actorRef, [...(kept.get(actorRef) || []), step]);
  }

  for (const entityId of expected) {
    const count = times.get(entityId) || 0;
    if (!count) issues.push(`${entityId} is missing: it goes in \`records\` or in \`leftOut\`.`);
    if (count > 1) issues.push(`${entityId} appears ${count} times; it goes once, in \`records\` or in \`leftOut\`.`);
  }

  const built: Ns5JourneyArtifact[] = [];
  for (const [actorRef, steps] of kept) {
    if (!actorIds.has(actorRef)) continue;
    const said = journeys.find(item => isRecord(item) && text(item.actorRef) === actorRef);
    if (!isRecord(said)) {
      issues.push(`journeys: write one item for ${actorRef}, who keeps ${steps.map(step => step.entity).join(', ')}.`);
      continue;
    }
    built.push({
      schemaVersion: NS5_JOURNEY_SCHEMA_VERSION,
      journeyId: `settings${actorRef.charAt(0).toUpperCase()}${actorRef.slice(1)}`,
      group: 'settings',
      business: {
        actorRef,
        title: text(said.title),
        goal: text(said.goal),
        entry: { mode: 'coldStart' },
        steps,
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

type Ns5SettingsContext = Parameters<typeof checkNs5Settings>[1];

const DEFAULT_JOURNEY_TEXT = {
  en: { title: 'Registers', goal: 'Keep the registers of the module.', statement: 'The registers are up to date.', evidence: 'Records saved' },
  pt: { title: 'Cadastros', goal: 'Manter os cadastros do módulo.', statement: 'Os cadastros estão atualizados.', evidence: 'Registros salvos' },
  es: { title: 'Catálogos', goal: 'Mantener los catálogos del módulo.', statement: 'Los catálogos están al día.', evidence: 'Registros guardados' },
};

/**
 * l4_p4_463: an answer still refused after the repairs. Each record is checked on its own: the ones that pass
 * are kept and an empty text of the journey gets the standard one. `readable` is false with no three lists.
 */
export function salvageNs5Settings(
  value: unknown,
  context: Ns5SettingsContext,
  userLanguage: string,
): { readable: boolean; journeys: Ns5JourneyArtifact[]; problems: Array<{ entityId: string; why: string }> } {
  const root = isRecord(value) ? value : {};
  const { records, leftOut, journeys } = root;
  if (!Array.isArray(records) || !Array.isArray(leftOut) || !Array.isArray(journeys)) {
    return { readable: false, journeys: [], problems: [] };
  }
  const tag = userLanguage.trim().toLowerCase().split('-')[0];
  const fallback = DEFAULT_JOURNEY_TEXT[tag === 'pt' || tag === 'es' ? tag : 'en'];
  const texts = context.actors.map(actor => {
    const said = journeys.find(item => isRecord(item) && text(item.actorRef) === actor.actorId);
    const row = isRecord(said) ? said : {};
    const evidence = (Array.isArray(row.evidence) ? row.evidence : []).map(text).filter(Boolean);
    return {
      actorRef: actor.actorId,
      title: text(row.title) || fallback.title,
      goal: text(row.goal) || fallback.goal,
      statement: text(row.statement) || fallback.statement,
      evidence: evidence.length ? evidence : [fallback.evidence],
    };
  });
  const rowsOf = (list: unknown[], entityId: string) => list.filter(item => isRecord(item) && text(item.entityId) === entityId);
  const problems: Array<{ entityId: string; why: string }> = [];
  const passed: Ns5SettingsRecord[] = [];
  for (const record of context.records) {
    const check = checkNs5Settings(
      { records: rowsOf(records, record.entityId), leftOut: rowsOf(leftOut, record.entityId), journeys: texts },
      { ...context, records: [record] },
    );
    if (check.issues.length) problems.push({ entityId: record.entityId, why: check.issues.join('\n') });
    else passed.push(record);
  }
  const kept = checkNs5Settings({
    records: passed.flatMap(record => rowsOf(records, record.entityId)),
    leftOut: passed.flatMap(record => rowsOf(leftOut, record.entityId)),
    journeys: texts,
  }, { ...context, records: passed });
  // Each record passed alone; what the whole still refuses is said for each of them, and none is written.
  if (kept.issues.length) {
    problems.push(...passed.map(record => ({ entityId: record.entityId, why: kept.issues.join('\n') })));
    return { readable: true, journeys: [], problems };
  }
  return { readable: true, journeys: kept.journeys, problems };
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
  // Who creates a record is the `entity` of an act create or of a register step; `affects` changes it.
  const createdBy = (journeys: readonly Ns5JourneyArtifact[]) => new Set(journeys.flatMap(journey =>
    journey.business.steps.filter(step => (step.kind === 'act' && step.effect === 'create') || step.kind === 'crud' || step.kind === 'crudDeactivate')
      .map(step => step.entity)));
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

function rootOf(ref: string): string {
  return ref.split('.')[0];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}
