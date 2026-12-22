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

export interface Ns5OnboardingRecord {
  entityId: string;
  title: string;
  description: string;
  mode: Ns5OnboardingRecordMode;
  /** Set when a business journey already creates the record. The journey actor, not a model choice. */
  createdByActorId?: string;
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

export interface Ns5OnboardingList {
  records: Ns5OnboardingRecord[];
  outside: Ns5OnboardingOutside[];
  /**
   * Required by another record of the module, requires none itself, and nothing in the L4 registers it:
   * no `crud` with `create` or `register.*`, no journey that creates it. Named here so the step can trace it.
   * The list does not invent a write.
   */
  excluded: string[];
}

export interface Ns5OnboardingPart {
  title: string;
  text: string;
}

export interface Ns5OnboardingRecordText {
  goal: string;
  statement: string;
  evidence: string;
  explainTitle: string;
  explainText: string;
  configuredBy?: string;
  createTitle?: string;
  createText?: string;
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
    records?: Record<string, Ns5OnboardingRecordText>;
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
  const eligible = module.entities.filter(entity => {
    if (entity.kind === 'external' || external.has(entity.entityId)) return false;
    if (entity.writer === 'inbound') return false;
    if (String(entity.initialData || '').trim()) return false;
    if (registeredByCrud(entity)) return true;
    return requiredByOther(module, entity.entityId, external) && !requiresOwn(module, entity.entityId, external);
  });
  const excluded = eligible
    .filter(entity => !registeredByCrud(entity) && !creators.has(entity.entityId))
    .map(entity => entity.entityId);
  const kept = eligible.filter(entity => !excluded.includes(entity.entityId));
  const order = orderRecords(module, kept.map(entity => entity.entityId));
  const byId = new Map(kept.map(entity => [entity.entityId, entity]));
  const records = order.map(entityId => {
    const entity = byId.get(entityId)!;
    const creator = creators.get(entityId);
    const mode: Ns5OnboardingRecordMode = !creator && entity.writer === 'crud' && candidatesFor(module, entityId).length
      ? 'create'
      : 'explain';
    return {
      entityId,
      title: entity.title,
      description: entity.description,
      mode,
      createdByActorId: creator,
      fields: fillableFields(entity),
      candidates: candidatesFor(module, entityId),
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
  return { records, outside, excluded };
}

export function buildOnboardingInput(module: Ns5OnboardingModule, list: Ns5OnboardingList): string {
  const lines: string[] = [];
  lines.push('## Request', module.request, '', '## Language', module.userLanguage);
  if (hasOnboardingLimits(module)) lines.push('', '## Not in this module', module.operationPart2.trim());
  lines.push('', '## People');
  for (const actor of module.actors) lines.push(`- ${actor.actorId} (${actor.title}): ${actor.description}`);
  lines.push('', '## Access');
  for (const grant of module.grants) lines.push(`- ${grant.title} [${grant.actorRef}]: ${grant.description}`);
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
  lines.push('', '## Initial records');
  if (!list.records.length) lines.push('(none)');
  for (const record of list.records) {
    lines.push(`- ${record.title}: ${record.description}`);
    if (record.createdByActorId) lines.push('  - already registered by a journey');
    else if (record.mode === 'create') lines.push('  - registered in onboarding');
    else lines.push('  - explained only');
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
  if (list.records.length) {
    const recordProperties: Record<string, unknown> = {};
    for (const record of list.records) {
      const recordRequired = ['goal', 'statement', 'evidence', 'explainTitle', 'explainText'];
      const recordPropertiesOf: Record<string, unknown> = {
        goal: { type: 'string' },
        statement: { type: 'string' },
        evidence: { type: 'string' },
        explainTitle: { type: 'string' },
        explainText: { type: 'string' },
      };
      if (record.mode === 'create') {
        const actors = record.candidates.map(candidate => candidate.actorId);
        recordRequired.push('configuredBy', 'createTitle', 'createText');
        recordPropertiesOf.configuredBy = { type: 'string', enum: actors };
        recordPropertiesOf.createTitle = { type: 'string' };
        recordPropertiesOf.createText = { type: 'string' };
      }
      recordProperties[record.entityId] = {
        type: 'object',
        additionalProperties: false,
        required: recordRequired,
        properties: recordPropertiesOf,
      };
    }
    properties.gettingStarted = {
      type: 'object',
      additionalProperties: false,
      required: ['title', 'records'],
      properties: {
        title: { type: 'string' },
        records: {
          type: 'object',
          additionalProperties: false,
          required: list.records.map(record => record.entityId),
          properties: recordProperties,
        },
      },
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

export function assembleOnboarding(module: Ns5OnboardingModule, list: Ns5OnboardingList, text: Ns5OnboardingText): Ns5OnboardingBuilt {
  const aboutParts = hasOnboardingLimits(module) ? ABOUT_PARTS : ABOUT_PARTS.filter(name => name !== 'limits');
  const aboutActorId = actorOf(module, list, text, list.records[0]);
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
  const placed = new Set<string>();
  if (!list.records.length) {
    for (const setting of list.outside) {
      placed.add(setting.key);
      const written = text.outside?.[setting.key];
      if (written?.evidence) journeys[0].business.outcome.evidence.push(written.evidence);
      journeys[0].business.steps.push(settingStep(module, setting, written));
    }
    return { journeys, indexEntries: journeys.map(indexEntry) };
  }
  const started = text.gettingStarted;
  if (!started) throw new Error('onboarding: gettingStarted text is missing');
  list.records.forEach((record, index) => {
    const written = started.records?.[record.entityId];
    if (!written) throw new Error(`onboarding: text for ${record.entityId} is missing`);
    const steps: Ns5JourneyStep[] = [];
    const evidence: string[] = [];
    const queue = settingsFor(module, list, record, index);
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
        actorRef: actorOf(module, list, text, record),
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

function settingsFor(
  module: Ns5OnboardingModule,
  list: Ns5OnboardingList,
  record: Ns5OnboardingRecord,
  index: number,
): Ns5OnboardingOutside[] {
  const own = list.outside.filter(setting => recordNeedsSystem(module, record.entityId, setting.systemId));
  if (index !== 0) return own;
  const orphans = list.outside.filter(setting => !list.records.some(item => recordNeedsSystem(module, item.entityId, setting.systemId)));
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
  list: Ns5OnboardingList,
  text: Ns5OnboardingText,
  record: Ns5OnboardingRecord | undefined,
): string {
  if (!record) return fallbackActor(module, list);
  if (record.createdByActorId) return record.createdByActorId;
  if (record.mode === 'create') {
    const chosen = text.gettingStarted?.records?.[record.entityId]?.configuredBy;
    if (chosen && record.candidates.some(candidate => candidate.actorId === chosen)) return chosen;
    return record.candidates[0]?.actorId || fallbackActor(module, list);
  }
  return record.candidates[0]?.actorId || fallbackActor(module, list);
}

function indexEntry(journey: Ns5JourneyArtifact): Ns5JourneyIndexEntry {
  return { journeyId: journey.journeyId, actorRef: journey.business.actorRef, title: journey.business.title };
}

function fallbackActor(module: Ns5OnboardingModule, list: Ns5OnboardingList): string {
  return list.records[0]?.candidates[0]?.actorId
    || module.actors.find(actor => actor.kind === 'internal')?.actorId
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

function createdBy(module: Ns5OnboardingModule): Map<string, string> {
  const found = new Map<string, string>();
  for (const journey of module.journeys) {
    for (const step of journey.steps) {
      if (step.kind === 'act' && step.effect === 'create' && step.entity && !found.has(step.entity)) {
        found.set(step.entity, journey.actorRef);
      }
    }
  }
  return found;
}

/** `writer: 'crud'` registers only with `create` or `register.*`: the same test the L2 makes for its form. */
function registeredByCrud(entity: Ns5OnboardingEntity): boolean {
  return entity.writer === 'crud'
    && (entity.capabilities || []).some(id => id === 'create' || id.startsWith('register.'));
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

function requiresOwn(module: Ns5OnboardingModule, entityId: string, external: Set<string>): boolean {
  return module.relationships.some(link => linkEnds(link, external)?.dependent === entityId);
}

function requiredByOther(module: Ns5OnboardingModule, entityId: string, external: Set<string>): boolean {
  return module.relationships.some(link => linkEnds(link, external)?.needed === entityId);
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

function orderRecords(module: Ns5OnboardingModule, ids: string[]): string[] {
  const present = new Set(ids);
  const external = externalIds(module);
  const after = new Map<string, string[]>();
  for (const id of ids) after.set(id, []);
  for (const link of module.relationships) {
    const ends = linkEnds(link, external);
    if (!ends || !present.has(ends.needed) || !present.has(ends.dependent)) continue;
    after.get(ends.needed)!.push(ends.dependent);
  }
  const seenInJourneys = new Map<string, number>();
  module.journeys.forEach(journey => {
    for (const step of journey.steps) {
      if (present.has(step.entity) && !seenInJourneys.has(step.entity)) seenInJourneys.set(step.entity, seenInJourneys.size);
    }
  });
  const indexAt = new Map(module.entityOrder.map((id, index) => [id, index]));
  const rank = (id: string) => seenInJourneys.get(id) ?? 100000 + (indexAt.get(id) ?? 100000);
  const incoming = new Map<string, number>();
  for (const id of ids) incoming.set(id, 0);
  for (const targets of after.values()) for (const target of targets) incoming.set(target, (incoming.get(target) || 0) + 1);
  const ready = ids.filter(id => incoming.get(id) === 0).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  const ordered: string[] = [];
  while (ready.length) {
    const id = ready.shift()!;
    ordered.push(id);
    for (const target of after.get(id) || []) {
      const left = (incoming.get(target) || 0) - 1;
      incoming.set(target, left);
      if (left === 0) {
        ready.push(target);
        ready.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
      }
    }
  }
  for (const id of [...ids].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))) {
    if (!ordered.includes(id)) ordered.push(id);
  }
  return ordered;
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
