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
}

export interface Ns5OnboardingJourneyStep {
  title: string;
  description?: string;
}

export interface Ns5OnboardingJourney {
  journeyId: string;
  title: string;
  goal: string;
  actorRef: string;
  /** `settings` for the journeys that keep the records; absent is a business journey. */
  group?: 'settings' | 'about';
  steps: readonly Ns5OnboardingJourneyStep[];
  outcome?: { statement: string; evidence: readonly string[] };
}

export interface Ns5OnboardingEntity {
  entityId: string;
  title: string;
  description: string;
  kind?: string;
  connectionId?: string;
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
  externalSystems: readonly Ns5OnboardingExternalSystem[];
  rules: readonly Ns5OnboardingRule[];
  processes: readonly Ns5OnboardingProcess[];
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
  outside: Ns5OnboardingOutside[];
  /** One per internal actor. Empty when only external people use the module. */
  profiles: Ns5OnboardingProfile[];
}

export interface Ns5OnboardingPart {
  title: string;
  text: string;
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
  outside?: Record<string, Ns5OnboardingOutsideText>;
}

export interface Ns5OnboardingBuilt {
  journeys: Ns5JourneyArtifact[];
  indexEntries: Ns5JourneyIndexEntry[];
}

const ABOUT_PARTS = ['purpose', 'people', 'daily', 'limits'] as const;

export function hasOnboardingLimits(module: Ns5OnboardingModule): boolean {
  return module.operationPart2.trim().length > 0;
}

export function buildOnboardingList(module: Ns5OnboardingModule): Ns5OnboardingList {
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
  return { outside, profiles };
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
  const pushJourneys = (heading: string, journeys: readonly Ns5OnboardingJourney[]) => {
    lines.push('', heading);
    for (const journey of journeys) {
      const who = module.actors.find(actor => actor.actorId === journey.actorRef)?.title || journey.actorRef;
      lines.push(`- ${journey.title} (${who}): ${journey.goal}`);
      for (const step of journey.steps) lines.push(`  - ${step.title}${step.description ? `: ${step.description}` : ''}`);
      if (journey.outcome) lines.push(`  - result: ${journey.outcome.statement} (${journey.outcome.evidence.join('; ')})`);
    }
  };
  pushJourneys('## Business journeys', module.journeys.filter(journey => !journey.group));
  const settings = module.journeys.filter(journey => journey.group === 'settings');
  if (settings.length) pushJourneys('## Settings journeys', settings);
  lines.push('', '## Entities');
  for (const entity of module.entities) lines.push(`- ${entity.title}: ${entity.description}`);
  lines.push('', '## Rules');
  for (const rule of module.rules) lines.push(`- ${rule.text}`);
  lines.push('', '## Processes');
  for (const process of module.processes) lines.push(`- ${process.title}: ${process.description}`);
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

/** One journey, `aboutModule`, with `explain` steps only: what has to be brought from outside is at its end. */
export function assembleOnboarding(module: Ns5OnboardingModule, list: Ns5OnboardingList, text: Ns5OnboardingText): Ns5OnboardingBuilt {
  const aboutParts = hasOnboardingLimits(module) ? ABOUT_PARTS : ABOUT_PARTS.filter(name => name !== 'limits');
  const about = text.about;
  const steps: Ns5JourneyStep[] = aboutParts.map(name => {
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
  const evidence = [...about.outcome.evidence];
  for (const setting of list.outside) {
    const written = text.outside?.[setting.key];
    if (written?.evidence) evidence.push(written.evidence);
    steps.push(settingStep(module, setting, written));
  }
  const journeys: Ns5JourneyArtifact[] = [{
    schemaVersion: NS5_JOURNEY_SCHEMA_VERSION,
    journeyId: 'aboutModule',
    group: 'about',
    business: {
      actorRef: fallbackActor(module),
      title: about.title,
      goal: about.goal,
      entry: { mode: 'coldStart' },
      steps,
      outcome: { statement: about.outcome.statement, evidence },
    },
  }];
  return { journeys, indexEntries: journeys.map(indexEntry) };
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

function pascal(value: string): string {
  return value.split(/[^A-Za-z0-9]+/).filter(Boolean).map(word => word.slice(0, 1).toUpperCase() + word.slice(1)).join('');
}

function stepId(prefix: string, value: string): string {
  return `${prefix}${pascal(value)}`;
}
