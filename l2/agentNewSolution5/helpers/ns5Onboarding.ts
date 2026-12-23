/// <mls fileReference="_102035_/l2/agentNewSolution5/helpers/ns5Onboarding.ts" enhancement="_blank"/>

import { NS5_JOURNEY_SCHEMA_VERSION } from '/_102035_/l2/solution/types.js';
import type { Ns5JourneyArtifact, Ns5JourneyIndexEntry, Ns5JourneyStep } from '/_102035_/l2/solution/types.js';

export interface Ns5OnboardingActor {
  actorId: string;
  kind: string;
  title: string;
  description: string;
}

export interface Ns5OnboardingGrant {
  actorRef: string;
  title: string;
  description: string;
  entityRefs: readonly string[];
}

export interface Ns5OnboardingJourneyStep {
  title: string;
  entity: string;
  kind: string;
  effect?: string;
  description?: string;
}

export interface Ns5OnboardingJourney {
  journeyId: string;
  title: string;
  goal: string;
  actorRef: string;
  steps: readonly Ns5OnboardingJourneyStep[];
  outcome?: { statement: string; evidence: readonly string[] };
}

export interface Ns5OnboardingFieldNode {
  title?: string;
  description?: string;
  filledBy?: string;
  required?: boolean;
  derived?: boolean;
  fields?: Readonly<Record<string, Ns5OnboardingFieldNode>> | readonly Ns5OnboardingFieldNode[];
  fieldId?: string;
  id?: string;
}

export interface Ns5OnboardingEntity {
  entityId: string;
  title: string;
  description: string;
  /** `external` never enters the list. Absent on a table. */
  kind?: string;
  writer?: string;
  /** Capability ids of the ontology entity. */
  capabilities?: readonly string[];
  initialData?: string;
  connectionId?: string;
  fields?: readonly Ns5OnboardingFieldNode[];
  record?: { fields?: Readonly<Record<string, Ns5OnboardingFieldNode>> };
}

export interface Ns5OnboardingRelationship {
  from: string;
  to: string;
  type: string;
  required?: boolean | string;
}

export interface Ns5OnboardingSetting {
  id: string;
  title: string;
  description: string;
  secret: boolean;
}

export interface Ns5OnboardingExternalSystem {
  id: string;
  title: string;
  description: string;
  settings: readonly Ns5OnboardingSetting[];
}

export interface Ns5OnboardingRule {
  id: string;
  text: string;
}

export interface Ns5OnboardingProcess {
  title: string;
  description: string;
}

/** What the list, the prompt and the assembly read. Built from an L4 already on disk. */
export interface Ns5OnboardingModule {
  moduleName: string;
  request: string;
  userLanguage: string;
  operationPart1: string;
  operationPart2: string;
  actors: readonly Ns5OnboardingActor[];
  grants: readonly Ns5OnboardingGrant[];
  journeys: readonly Ns5OnboardingJourney[];
  entities: readonly Ns5OnboardingEntity[];
  entityOrder: readonly string[];
  relationships: readonly Ns5OnboardingRelationship[];
  externalSystems: readonly Ns5OnboardingExternalSystem[];
  rules: readonly Ns5OnboardingRule[];
  processes: readonly Ns5OnboardingProcess[];
}

export interface Ns5OnboardingFillField {
  title: string;
  description: string;
  required: boolean;
}

export interface Ns5OnboardingCandidate {
  actorId: string;
  title: string;
  description: string;
}

/** `explain`: text only. `create`: text plus one `act` that registers the record. */
export type Ns5OnboardingRecordMode = 'explain' | 'create';

/** A record the model decides on: initial, or left out with the reason. */
export interface Ns5OnboardingRecord {
  entityId: string;
  title: string;
  description: string;
  mode: Ns5OnboardingRecordMode;
  /** The business journey that already creates the record, the first one that does. */
  createdBy?: { title: string; actorId: string };
  /** Titles of the records of the module with a required link to this one. */
  neededBy: string[];
  fields: Ns5OnboardingFillField[];
  candidates: Ns5OnboardingCandidate[];
}

export interface Ns5OnboardingOutside {
  key: string;
  systemId: string;
  systemTitle: string;
  settingId: string;
  title: string;
  description: string;
  secret: boolean;
}

/** The profile of an internal actor. A person gets it outside the module, in the organization. */
export interface Ns5OnboardingProfile {
  title: string;
  description: string;
}

export interface Ns5OnboardingList {
  records: Ns5OnboardingRecord[];
  outside: Ns5OnboardingOutside[];
  /** One per internal actor. Empty when only external people use the module. */
  profiles: Ns5OnboardingProfile[];
}

export interface Ns5OnboardingPart {
  title: string;
  text: string;
}

export interface Ns5OnboardingRecordText {
  entityId: string;
  goal: string;
  statement: string;
  evidence: string;
  explainTitle: string;
  explainText: string;
  configuredBy?: string;
  createTitle?: string;
  createText?: string;
}

/** Who puts the people in the module. */
export interface Ns5OnboardingPeopleText {
  goal: string;
  statement: string;
  evidence: string;
  explainTitle: string;
  explainText: string;
}

export interface Ns5OnboardingLeftOut {
  entityId: string;
  why: string;
}

export interface Ns5OnboardingOutsideText {
  title: string;
  text: string;
  evidence: string;
}

export interface Ns5OnboardingText {
  about: {
    title: string;
    goal: string;
    purpose: Ns5OnboardingPart;
    people: Ns5OnboardingPart;
    daily: Ns5OnboardingPart;
    limits?: Ns5OnboardingPart;
    outcome: { statement: string; evidence: string[] };
  };
  gettingStarted?: {
    title: string;
    /** Present when the module has an internal actor. */
    people?: Ns5OnboardingPeopleText;
    /** The initial records, in the order of registering. Absent, with `leftOut`, when the module lists no record. */
    records?: Ns5OnboardingRecordText[];
    leftOut?: Ns5OnboardingLeftOut[];
  };
  outside?: Record<string, Ns5OnboardingOutsideText>;
}

export interface Ns5OnboardingBuilt {
  journeys: Ns5JourneyArtifact[];
  indexEntries: Ns5JourneyIndexEntry[];
}

const ABOUT_PARTS = ['purpose', 'people', 'daily', 'limits'] as const;
const FILLED_ELSEWHERE = new Set(['platform', 'module', 'system']);

export function hasOnboardingLimits(module: Ns5OnboardingModule): boolean {
  return module.operationPart2.trim().length > 0;
}

export function buildOnboardingList(module: Ns5OnboardingModule): Ns5OnboardingList {
  const external = externalIds(module);
  const creators = createdBy(module);
  const records = module.entities
    .filter(entity => entity.kind !== 'external' && !external.has(entity.entityId)
      && entity.writer !== 'inbound' && !recalculated(entity) && !String(entity.initialData || '').trim())
    .map(entity => {
      const creator = creators.get(entity.entityId);
      const candidates = candidatesFor(module, entity.entityId);
      const mode: Ns5OnboardingRecordMode = !creator && entity.writer === 'crud' && candidates.length ? 'create' : 'explain';
      return {
        entityId: entity.entityId,
        title: entity.title,
        description: entity.description,
        mode,
        createdBy: creator,
        neededBy: neededBy(module, entity.entityId, external),
        fields: fillableFields(entity),
        candidates,
      };
    });
  const outside: Ns5OnboardingOutside[] = [];
  for (const system of module.externalSystems) {
    for (const setting of system.settings) {
      outside.push({
        key: `${system.id}.${setting.id}`,
        systemId: system.id,
        systemTitle: system.title,
        settingId: setting.id,
        title: setting.title,
        description: setting.description,
        secret: setting.secret === true,
      });
    }
  }
  const profiles = module.actors
    .filter(actor => actor.kind === 'internal')
    .map(actor => ({ title: actor.title, description: actor.description }));
  return { records, outside, profiles };
}

export function buildOnboardingInput(module: Ns5OnboardingModule, list: Ns5OnboardingList): string {
  const lines: string[] = [];
  lines.push('## Request', module.request, '', '## Language', module.userLanguage);
  if (hasOnboardingLimits(module)) lines.push('', '## Not in this module', module.operationPart2.trim());
  lines.push('', '## People');
  for (const actor of module.actors) lines.push(`- ${actor.actorId} (${actor.title}): ${actor.description}`);
  lines.push('', '## Access');
  for (const grant of module.grants) lines.push(`- ${grant.title} [${grant.actorRef}]: ${grant.description}`);
  if (list.profiles.length) {
    const profiles = list.profiles
      .map(profile => `${profile.title} (${profile.description.trim().replace(/\.+$/, '')})`)
      .join('; ');
    lines.push('', '## People who use the module', `Access is given outside this module, in the organization: its administrator puts the person in a team that has the profile of this module, and takes the person out of the team to remove the access. The profiles are: ${profiles}.`);
  }
  lines.push('', '## Business journeys');
  for (const journey of module.journeys) {
    lines.push(`- ${journey.title}: ${journey.goal}`);
    for (const step of journey.steps) lines.push(`  - ${step.title}${step.description ? `: ${step.description}` : ''}`);
    if (journey.outcome) lines.push(`  - result: ${journey.outcome.statement} (${journey.outcome.evidence.join('; ')})`);
  }
  lines.push('', '## Entities');
  for (const entity of module.entities) lines.push(`- ${entity.title}: ${entity.description}`);
  lines.push('', '## Rules');
  for (const rule of module.rules) lines.push(`- ${rule.text}`);
  lines.push('', '## Processes');
  for (const process of module.processes) lines.push(`- ${process.title}: ${process.description}`);
  lines.push('', '## Records of the module');
  if (!list.records.length) lines.push('(none)');
  for (const record of list.records) {
    lines.push(`- ${record.entityId} (${record.title}): ${record.description}`);
    if (record.createdBy) lines.push(`  - already registered by a journey: ${record.createdBy.title} (${record.createdBy.actorId})`);
    else if (record.mode === 'create') lines.push('  - registered in onboarding');
    else lines.push('  - explained only');
    if (record.neededBy.length) lines.push(`  - needed by: ${record.neededBy.join(', ')}`);
    for (const field of record.fields) {
      lines.push(`  - ${field.title} (${field.required ? 'required' : 'optional'})${field.description ? `: ${field.description}` : ''}`);
    }
    if (record.mode === 'create') {
      const who = record.candidates.map(candidate => candidate.actorId).join(', ') || '(none)';
      lines.push(`  - candidates: ${who}`);
    }
  }
  lines.push('', '## Outside settings');
  if (!list.outside.length) lines.push('(none)');
  for (const setting of list.outside) {
    lines.push(`- ${setting.key} ${setting.systemTitle} / ${setting.title}: ${setting.description}${setting.secret ? ' (secret)' : ''}`);
  }
  return lines.join('\n');
}

/** Tool result schema. Every property is required. `limits` exists only when part 2 is present. */
export function buildOnboardingSchema(module: Ns5OnboardingModule, list: Ns5OnboardingList): Record<string, unknown> {
  const part = {
    type: 'object',
    additionalProperties: false,
    required: ['title', 'text'],
    properties: { title: { type: 'string' }, text: { type: 'string' } },
  };
  const aboutParts = hasOnboardingLimits(module) ? ABOUT_PARTS : ABOUT_PARTS.filter(name => name !== 'limits');
  const aboutProperties: Record<string, unknown> = {
    title: { type: 'string' },
    goal: { type: 'string' },
    outcome: {
      type: 'object',
      additionalProperties: false,
      required: ['statement', 'evidence'],
      properties: {
        statement: { type: 'string' },
        evidence: { type: 'array', minItems: 1, items: { type: 'string' } },
      },
    },
  };
  for (const name of aboutParts) aboutProperties[name] = part;
  const properties: Record<string, unknown> = {
    about: {
      type: 'object',
      additionalProperties: false,
      required: ['title', 'goal', ...aboutParts, 'outcome'],
      properties: aboutProperties,
    },
  };
  const required = ['about'];
  if (list.records.length || list.profiles.length) {
    const startedProperties: Record<string, unknown> = { title: { type: 'string' } };
    if (list.profiles.length) startedProperties.people = peopleSchema();
    if (list.records.length) {
      const entityIds = list.records.map(record => record.entityId);
      startedProperties.records = { type: 'array', items: { anyOf: list.records.map(recordSchema) } };
      startedProperties.leftOut = {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['entityId', 'why'],
          properties: { entityId: { type: 'string', enum: entityIds }, why: { type: 'string' } },
        },
      };
    }
    properties.gettingStarted = {
      type: 'object',
      additionalProperties: false,
      required: Object.keys(startedProperties),
      properties: startedProperties,
    };
    required.push('gettingStarted');
  }
  if (list.outside.length) {
    const outsideProperties: Record<string, unknown> = {};
    const outsideItem = {
      type: 'object',
      additionalProperties: false,
      required: ['title', 'text', 'evidence'],
      properties: { title: { type: 'string' }, text: { type: 'string' }, evidence: { type: 'string' } },
    };
    for (const setting of list.outside) outsideProperties[setting.key] = outsideItem;
    properties.outside = {
      type: 'object',
      additionalProperties: false,
      required: list.outside.map(setting => setting.key),
      properties: outsideProperties,
    };
    required.push('outside');
  }
  return { type: 'object', additionalProperties: false, required, properties };
}

function peopleSchema(): Record<string, unknown> {
  const keys = ['goal', 'statement', 'evidence', 'explainTitle', 'explainText'];
  return {
    type: 'object',
    additionalProperties: false,
    required: keys,
    properties: Object.fromEntries(keys.map(key => [key, { type: 'string' }])),
  };
}

/** One alternative per record, told apart by `entityId`: only a record registered here asks who and how. */
function recordSchema(record: Ns5OnboardingRecord): Record<string, unknown> {
  const required = ['entityId', 'goal', 'statement', 'evidence', 'explainTitle', 'explainText'];
  const properties: Record<string, unknown> = {
    entityId: { type: 'string', enum: [record.entityId] },
    goal: { type: 'string' },
    statement: { type: 'string' },
    evidence: { type: 'string' },
    explainTitle: { type: 'string' },
    explainText: { type: 'string' },
  };
  if (record.mode === 'create') {
    required.push('configuredBy', 'createTitle', 'createText');
    properties.configuredBy = { type: 'string', enum: record.candidates.map(candidate => candidate.actorId) };
    properties.createTitle = { type: 'string' };
    properties.createText = { type: 'string' };
  }
  return { type: 'object', additionalProperties: false, required, properties };
}

/** Every record of the list is in exactly one of `records` and `leftOut`. The schema cannot say it. */
export function onboardingCoverageIssues(list: Ns5OnboardingList, text: Ns5OnboardingText): string[] {
  if (!list.records.length) return [];
  const times = new Map<string, number>(list.records.map(record => [record.entityId, 0]));
  const issues: string[] = [];
  const answered = [...(text.gettingStarted?.records || []), ...(text.gettingStarted?.leftOut || [])];
  for (const { entityId } of answered) {
    const before = times.get(entityId);
    if (before === undefined) issues.push(`gettingStarted: ${entityId} is not a record of the module.`);
    else times.set(entityId, before + 1);
  }
  for (const [entityId, count] of times) {
    if (count === 0) issues.push(`gettingStarted: ${entityId} is in neither records nor leftOut. Each record of the module goes in exactly one of them.`);
    if (count > 1) issues.push(`gettingStarted: ${entityId} appears ${count} times in records and leftOut. Each record of the module goes in exactly one of them, once.`);
  }
  return issues;
}

export function assembleOnboarding(module: Ns5OnboardingModule, list: Ns5OnboardingList, text: Ns5OnboardingText): Ns5OnboardingBuilt {
  const aboutParts = hasOnboardingLimits(module) ? ABOUT_PARTS : ABOUT_PARTS.filter(name => name !== 'limits');
  if (list.records.length && !text.gettingStarted) throw new Error('onboarding: gettingStarted text is missing');
  if (list.profiles.length && !text.gettingStarted?.people) throw new Error('onboarding: gettingStarted.people text is missing');
  // The model chooses the initial records and their order.
  const chosen = (text.gettingStarted?.records || []).map(written => {
    const record = list.records.find(item => item.entityId === written.entityId);
    if (!record) throw new Error(`onboarding: ${written.entityId} is not a record of the list`);
    return { record, written };
  });
  const aboutActorId = actorOf(module, chosen[0]?.record, chosen[0]?.written);
  const about = text.about;
  const aboutSteps: Ns5JourneyStep[] = aboutParts.map(name => {
    const part = about[name];
    if (!part) throw new Error(`onboarding: about.${name} is missing`);
    return {
      stepId: name,
      kind: 'explain',
      entity: aboutEntity(module),
      title: part.title,
      description: part.text,
    };
  });
  const journeys: Ns5JourneyArtifact[] = [{
    schemaVersion: NS5_JOURNEY_SCHEMA_VERSION,
    journeyId: 'aboutModule',
    business: {
      actorRef: aboutActorId,
      title: about.title,
      goal: about.goal,
      entry: { mode: 'coldStart' },
      steps: aboutSteps,
      outcome: about.outcome,
    },
  }];
  // Right after `about`: who puts the people in comes before any record.
  if (list.profiles.length) journeys.push(peopleJourney(module, text.gettingStarted!.title, text.gettingStarted!.people!, aboutActorId));
  const placed = new Set<string>();
  if (!chosen.length) {
    for (const setting of list.outside) {
      placed.add(setting.key);
      const written = text.outside?.[setting.key];
      if (written?.evidence) journeys[0].business.outcome.evidence.push(written.evidence);
      journeys[0].business.steps.push(settingStep(module, setting, written));
    }
    return { journeys, indexEntries: journeys.map(indexEntry) };
  }
  const started = text.gettingStarted!;
  const records = chosen.map(item => item.record);
  chosen.forEach(({ record, written }, index) => {
    const steps: Ns5JourneyStep[] = [];
    const evidence: string[] = [];
    const queue = settingsFor(module, list, records, index);
    for (const setting of queue) {
      if (placed.has(setting.key)) continue;
      placed.add(setting.key);
      const settingText = text.outside?.[setting.key];
      if (settingText?.evidence) evidence.push(settingText.evidence);
      steps.push({ ...settingStep(module, setting, settingText), entity: record.entityId });
    }
    if (written.evidence) evidence.push(written.evidence);
    steps.push({
      stepId: stepId('explain', record.entityId),
      kind: 'explain',
      entity: record.entityId,
      title: written.explainTitle || record.title,
      description: written.explainText || record.description,
    });
    if (record.mode === 'create') {
      steps.push({
        stepId: stepId('create', record.entityId),
        kind: 'act',
        entity: record.entityId,
        effect: 'create',
        title: written.createTitle || record.title,
        description: written.createText || record.description,
      });
    }
    journeys.push({
      schemaVersion: NS5_JOURNEY_SCHEMA_VERSION,
      journeyId: `gettingStarted${pascal(record.entityId)}`,
      business: {
        actorRef: actorOf(module, record, written),
        title: `${started.title}: ${record.title}`,
        goal: written.goal,
        entry: { mode: 'coldStart' },
        steps,
        outcome: { statement: written.statement, evidence },
      },
    });
  });
  return { journeys, indexEntries: journeys.map(indexEntry) };
}

/** One `explain` step: the module has no screen that gives access. Read by an internal actor. */
function peopleJourney(
  module: Ns5OnboardingModule,
  startedTitle: string,
  written: Ns5OnboardingPeopleText,
  aboutActorId: string,
): Ns5JourneyArtifact {
  const internal = module.actors.some(actor => actor.actorId === aboutActorId && actor.kind === 'internal');
  return {
    schemaVersion: NS5_JOURNEY_SCHEMA_VERSION,
    journeyId: 'gettingStartedPeople',
    business: {
      actorRef: internal ? aboutActorId : fallbackActor(module),
      title: `${startedTitle}: ${written.explainTitle}`,
      goal: written.goal,
      entry: { mode: 'coldStart' },
      steps: [{
        stepId: 'explainPeople',
        kind: 'explain',
        entity: aboutEntity(module),
        title: written.explainTitle,
        description: written.explainText,
      }],
      outcome: { statement: written.statement, evidence: [written.evidence] },
    },
  };
}

function settingsFor(
  module: Ns5OnboardingModule,
  list: Ns5OnboardingList,
  records: readonly Ns5OnboardingRecord[],
  index: number,
): Ns5OnboardingOutside[] {
  const own = list.outside.filter(setting => recordNeedsSystem(module, records[index].entityId, setting.systemId));
  if (index !== 0) return own;
  const orphans = list.outside.filter(setting => !records.some(item => recordNeedsSystem(module, item.entityId, setting.systemId)));
  return [...orphans, ...own.filter(setting => !orphans.includes(setting))];
}

function settingStep(
  module: Ns5OnboardingModule,
  setting: Ns5OnboardingOutside,
  written: Ns5OnboardingOutsideText | undefined,
): Ns5JourneyStep {
  return {
    stepId: stepId('explain', setting.key),
    kind: 'explain',
    entity: aboutEntity(module),
    title: written?.title || setting.title,
    description: written?.text || setting.description,
  };
}

function actorOf(
  module: Ns5OnboardingModule,
  record: Ns5OnboardingRecord | undefined,
  written: Ns5OnboardingRecordText | undefined,
): string {
  if (!record) return fallbackActor(module);
  if (record.createdBy) return record.createdBy.actorId;
  const chosen = written?.configuredBy;
  if (record.mode === 'create' && chosen && record.candidates.some(candidate => candidate.actorId === chosen)) return chosen;
  return record.candidates[0]?.actorId || fallbackActor(module);
}

function indexEntry(journey: Ns5JourneyArtifact): Ns5JourneyIndexEntry {
  return { journeyId: journey.journeyId, actorRef: journey.business.actorRef, title: journey.business.title };
}

function fallbackActor(module: Ns5OnboardingModule): string {
  return module.actors.find(actor => actor.kind === 'internal')?.actorId
    || module.journeys[0]?.actorRef
    || module.actors[0]?.actorId
    || '';
}

function aboutEntity(module: Ns5OnboardingModule): string {
  const external = externalIds(module);
  return module.entityOrder.find(id => !external.has(id)) || module.entities.find(entity => entity.kind !== 'external')?.entityId || '';
}

function externalIds(module: Ns5OnboardingModule): Set<string> {
  return new Set(module.entities.filter(entity => entity.kind === 'external' || entity.connectionId).map(entity => entity.entityId));
}

function createdBy(module: Ns5OnboardingModule): Map<string, { title: string; actorId: string }> {
  const found = new Map<string, { title: string; actorId: string }>();
  for (const journey of module.journeys) {
    for (const step of journey.steps) {
      if (step.kind === 'act' && step.effect === 'create' && step.entity && !found.has(step.entity)) {
        found.set(step.entity, { title: journey.title, actorId: journey.actorRef });
      }
    }
  }
  return found;
}

/** A recalculated table (`ddm`): the gate marks every field of it `derived`, so nobody registers it. */
function recalculated(entity: Ns5OnboardingEntity): boolean {
  if (entity.kind !== 'entity') return false;
  const fields = Object.values(entity.record?.fields || {});
  return fields.length > 0 && fields.every(field => field.derived === true);
}

/** A required link counts only when both ends are records of this module. */
function linkEnds(link: Ns5OnboardingRelationship, external: Set<string>): { dependent: string; needed: string } | undefined {
  if (link.required !== true) return undefined;
  const dependent = link.type === 'manyToOne' ? link.from : link.type === 'oneToMany' ? link.to : '';
  const needed = link.type === 'manyToOne' ? link.to : link.type === 'oneToMany' ? link.from : '';
  if (!dependent || !needed || dependent === needed) return undefined;
  if (external.has(dependent) || external.has(needed)) return undefined;
  return { dependent, needed };
}

function neededBy(module: Ns5OnboardingModule, entityId: string, external: Set<string>): string[] {
  const dependents = new Set(module.relationships
    .map(link => linkEnds(link, external))
    .filter(ends => ends?.needed === entityId)
    .map(ends => ends!.dependent));
  return module.entities.filter(entity => dependents.has(entity.entityId)).map(entity => entity.title);
}

function candidatesFor(module: Ns5OnboardingModule, entityId: string): Ns5OnboardingCandidate[] {
  const internal = new Set(module.actors.filter(actor => actor.kind === 'internal').map(actor => actor.actorId));
  const seen = new Set<string>();
  const found: Ns5OnboardingCandidate[] = [];
  for (const grant of module.grants) {
    if (!internal.has(grant.actorRef) || seen.has(grant.actorRef)) continue;
    if (!grant.entityRefs.includes(entityId)) continue;
    seen.add(grant.actorRef);
    const actor = module.actors.find(item => item.actorId === grant.actorRef);
    found.push({ actorId: grant.actorRef, title: actor?.title || grant.actorRef, description: actor?.description || '' });
  }
  return found;
}

function fillableFields(entity: Ns5OnboardingEntity): Ns5OnboardingFillField[] {
  const out: Ns5OnboardingFillField[] = [];
  const root = entity.record?.fields || entity.fields;
  if (root) walkFields(root, out);
  return out;
}

function walkFields(node: Readonly<Record<string, Ns5OnboardingFieldNode>> | readonly Ns5OnboardingFieldNode[], out: Ns5OnboardingFillField[]): void {
  const entries = Array.isArray(node)
    ? node.map(field => [String(field.fieldId || field.id || ''), field] as const)
    : Object.entries(node);
  for (const [id, field] of entries) {
    if (!field || typeof field !== 'object') continue;
    if (field.derived || id === 'id' || id === 'version' || FILLED_ELSEWHERE.has(field.filledBy || '')) continue;
    if (field.fields && hasChild(field.fields)) {
      walkFields(field.fields, out);
      continue;
    }
    if (!field.title) continue;
    out.push({ title: field.title, description: field.description || '', required: field.required === true });
  }
}

function hasChild(fields: NonNullable<Ns5OnboardingFieldNode['fields']>): boolean {
  return Array.isArray(fields) ? fields.length > 0 : Object.keys(fields).length > 0;
}

function recordNeedsSystem(module: Ns5OnboardingModule, recordId: string, systemId: string): boolean {
  const external = new Set(module.entities.filter(entity => entity.connectionId === systemId).map(entity => entity.entityId));
  if (!external.size) return false;
  return module.relationships.some(link => {
    if (link.required !== true) return false;
    if (link.type === 'manyToOne' && link.from === recordId && external.has(link.to)) return true;
    if (link.type === 'oneToMany' && link.to === recordId && external.has(link.from)) return true;
    return false;
  });
}

function pascal(value: string): string {
  return value.split(/[^A-Za-z0-9]+/).filter(Boolean).map(word => word.slice(0, 1).toUpperCase() + word.slice(1)).join('');
}

function stepId(prefix: string, value: string): string {
  return `${prefix}${pascal(value)}`;
}
