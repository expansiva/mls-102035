/// <mls fileReference="_102035_/l2/solution/gates/rules40/contracts.ts" enhancement="_blank"/>

import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { normalizeModuleName } from '/_102035_/l2/solution/fs.js';
import type { Ns5PipelineNormalization } from '/_102035_/l2/solution/types.js';
import {
  NS5_RULES_SCHEMA_VERSION,
  NS5_RULES_SCHEMA_VERSION_V2,
  type Ns5Rule,
  type Ns5RulesArtifact,
  type Ns5RulesArtifactV2,
} from '/_102035_/l2/solution/types.js';

const MEMBER_ID = /^[a-z][A-Za-z0-9]*$/;
const ENTITY_ID = /^[A-Z][A-Za-z0-9]*$/;

export interface Ns5RulesNormalization {
  /** The catalog in the artifact form: `ruleId` to the one sentence. */
  rules: Record<string, string>;
  /**
   * What the step recorded while converting the payload. `citedIdSpellingAdopted`
   * (ns5_56) and `platformRuleNotRestated` (ns5_67), in the shape every other
   * step records (`{ kind, detail }`): the caller copies it into
   * `pipeline.rules40.normalizations`.
   */
  normalizations: Ns5PipelineNormalization[];
  /**
   * The ids the payload wrote twice. A MAP CANNOT HOLD A DUPLICATE — the second write silently wins —
   * so the collision is reported here and the gate reads it from the context. `keyed()` in
   * `steps/ontology30/contractsV3.ts:175` overwrites in the same way and says nothing; rules40 has a
   * duplicate check to keep (`NS5_RULES_ID_DUPLICATE`), so the evidence has to survive the conversion.
   */
  duplicateRuleIds: string[];
  /**
   * ruleId → the ontology entity this new rule governs, from `entityId` on a list item or
   * `root.governs` on a map payload. Not written into `rules.defs.ts`.
   */
  governs: Record<string, string>;
}

export interface Ns5RulesRefCatalog {
  entityIds: string[];
  fieldRefs: string[];
  transitionRefs: string[];
  journeyIds: string[];
  timeTransitionRefs: string[];
}

export interface Ns5RulesEntityView {
  entityId: string;
  fields: ReadonlyArray<{ fieldId: string }>;
  details?: Record<string, string>;
  storage?: { idField: string };
  transitions: ReadonlyArray<{ transitionId: string; by: string[] | 'system' | 'time' }>;
}

/**
 * ns5_67. Same catalog ontology30 imports (`/_102034_/l4/ontology/mdm.defs.js`).
 * Compared without case and without hyphens/underscores: `ruleForeignNamespaceRefused`
 * is `rule-foreign-namespace-refused`, not a module rule.
 */
export function platformRuleIdOf(id: string): string | undefined {
  if (!id) return undefined;
  const folded = foldRuleId(id);
  for (const platformId of Object.keys(mdm.rules)) {
    if (foldRuleId(platformId) === folded) return platformId;
  }
  return undefined;
}

/** Split cited ids into platform (already owned) vs module (to produce). First-seen order. */
export function partitionCitedRules(cited: readonly string[]): { platform: string[]; module: string[] } {
  const platform: string[] = [];
  const moduleIds: string[] = [];
  const seen = new Set<string>();
  for (const id of cited) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    if (platformRuleIdOf(id)) platform.push(id);
    else moduleIds.push(id);
  }
  return { platform, module: moduleIds };
}

/**
 * Tool payload (an array of `{ ruleId, description }`, the only thing a strict tool schema can ask for)
 * to the artifact form (a map). A payload ALREADY in map form — the previous draft handed back on a
 * repair, or a hand-written catalog — is read unchanged, exactly like `keyed()` does in
 * `steps/ontology30/contractsV3.ts:175`. Local on purpose: `keyed()` keeps the rest of the item as the
 * value (`Record<string, object>`), and a rule's value is the sentence itself.
 *
 * A rule whose id did not survive `memberId` keeps the `''` key so the gate can say NS5_RULES_ID
 * instead of the rule vanishing; two bad ids then collapse onto that one key, which only ever happens
 * on a payload the gate is about to reject anyway.
 */
export function normalizeNs5RulesPayload(
  value: unknown,
  citedRuleIds: readonly string[] = [],
): Ns5RulesNormalization {
  const root = record(value);
  // ns5_56: an id this step RECEIVED cited belongs to whoever cited it. A module was cited a camelCase
  // rule id and the model wrote it back with one letter's case changed; finalize80 I4 compares
  // exact strings, so that one letter failed the module. Only case: a genuinely different id is a
  // new rule (or an I4 error), not a typo to fix here. MEMBER_ID keeps a kebab platform id from
  // lending its spelling; ns5_67 then discards a restatement of that id.
  const citedByCase = new Map<string, string>();
  for (const cited of citedRuleIds) {
    if (!cited || !MEMBER_ID.test(cited)) continue;
    const key = cited.toLowerCase();
    if (!citedByCase.has(key)) citedByCase.set(key, cited);
  }
  const rules: Record<string, string> = {};
  const duplicateRuleIds: string[] = [];
  const normalizations: Ns5PipelineNormalization[] = [];
  const itemGoverns: Record<string, string> = {};
  const fromList = Array.isArray(root.rules);
  for (const rule of rulePairs(root.rules)) {
    if (!rule.ruleId && !rule.description) continue;
    let ruleId = rule.ruleId;
    const platformId = ruleId ? platformRuleIdOf(ruleId) : undefined;
    if (platformId) {
      normalizations.push({ kind: 'platformRuleNotRestated', detail: `${ruleId} -> ${platformId}` });
      continue;
    }
    const cited = ruleId ? citedByCase.get(ruleId.toLowerCase()) : undefined;
    if (cited && cited !== ruleId) {
      normalizations.push({ kind: 'citedIdSpellingAdopted', detail: `${ruleId} -> ${cited}` });
      ruleId = cited;
    }
    if (ruleId && Object.prototype.hasOwnProperty.call(rules, ruleId)) {
      // l4_p4_425 s3: the same id with the same sentence is one rule written twice.
      if (rules[ruleId] === rule.description) {
        normalizations.push({ kind: 'repeatedRuleDropped', detail: `${ruleId} was written twice with the same sentence.` });
        if (fromList && !itemGoverns[ruleId] && rule.entityId && ENTITY_ID.test(rule.entityId)) itemGoverns[ruleId] = rule.entityId;
        continue;
      }
      if (!duplicateRuleIds.includes(ruleId)) duplicateRuleIds.push(ruleId);
    }
    rules[ruleId] = rule.description;
    if (fromList && rule.entityId && ENTITY_ID.test(rule.entityId)) itemGoverns[ruleId] = rule.entityId;
  }
  const governs: Record<string, string> = {};
  if (fromList) {
    for (const ruleId of Object.keys(rules)) {
      if (itemGoverns[ruleId]) governs[ruleId] = itemGoverns[ruleId];
    }
  } else {
    const map = record(root.governs);
    for (const ruleId of Object.keys(rules)) {
      const entityId = text(map[ruleId]);
      if (entityId && ENTITY_ID.test(entityId)) governs[ruleId] = entityId;
    }
  }
  return { rules, duplicateRuleIds, normalizations, governs };
}

function foldRuleId(id: string): string {
  return id.replace(/[-_]/g, '').toLowerCase();
}

/**
 * A saved draft as the TOOL would take it back: a list of `{ ruleId, description }`, without the
 * `schemaVersion` the artifact carries and the strict tool schema does not accept. The repair prompt
 * shows the previous draft and then asks the model to submit it again with the fix, so what it is shown
 * has to be submittable — since ns5_45 the draft on disk is the artifact, i.e. a map.
 */
export function ns5RulesToolPayload(draft: unknown): { rules: Array<Ns5Rule & { entityId: string }> } {
  const { rules, governs } = normalizeNs5RulesPayload(draft);
  return {
    rules: Object.entries(rules).map(([ruleId, description]) => ({
      ruleId,
      description,
      entityId: governs[ruleId] || '',
    })),
  };
}

/**
 * The v1 artifact. `rules40` emits v2; this renders a RECORDED run in the form it was recorded in, which
 * is what keeps the thirteen `fixtures/*-rules.defs.ts` a byte-for-byte replay (`replayRealRuns.test.ts`).
 */
export function buildNs5RulesArtifact(moduleName: string, rules: Ns5Rule[]): Ns5RulesArtifact {
  return {
    schemaVersion: NS5_RULES_SCHEMA_VERSION,
    moduleName,
    rules,
  };
}

/** What rules40 writes: the catalog as a map, like `mdm.defs.ts`. */
export function buildNs5RulesArtifactV2(
  moduleName: string,
  rules: Record<string, string>,
): Ns5RulesArtifactV2 {
  return {
    schemaVersion: NS5_RULES_SCHEMA_VERSION_V2,
    moduleName,
    rules,
  };
}

export function collectNs5RulesRefCatalog(
  entities: readonly Ns5RulesEntityView[],
  journeys: ReadonlyArray<{ journeyId: string }>,
): Ns5RulesRefCatalog {
  const entityIds: string[] = [];
  const fieldRefs: string[] = [];
  const transitionRefs: string[] = [];
  const timeTransitionRefs: string[] = [];
  for (const entity of entities) {
    if (entity.entityId) entityIds.push(entity.entityId);
    const seenFields = new Set<string>();
    const addField = (fieldId: string) => {
      if (!fieldId || seenFields.has(fieldId)) return;
      seenFields.add(fieldId);
      fieldRefs.push(`${entity.entityId}.${fieldId}`);
    };
    for (const field of entity.fields) addField(field.fieldId);
    if (entity.storage?.idField) addField(entity.storage.idField);
    if (entity.details) {
      for (const name of Object.keys(entity.details)) {
        if (!name) continue;
        fieldRefs.push(`${entity.entityId}.details.${name}`);
      }
    }
    for (const transition of entity.transitions) {
      if (!transition.transitionId) continue;
      const ref = `${entity.entityId}.${transition.transitionId}`;
      transitionRefs.push(ref);
      if (transition.by === 'time') timeTransitionRefs.push(ref);
    }
  }
  return {
    entityIds,
    fieldRefs,
    transitionRefs,
    journeyIds: journeys.map(journey => journey.journeyId).filter(Boolean),
    timeTransitionRefs,
  };
}

export function ns5FieldRefExists(ref: string, entity: Ns5RulesEntityView): boolean {
  const parsed = splitFieldRef(ref);
  if (!parsed || parsed.entityId !== entity.entityId) return false;
  if (parsed.detailsName) return Boolean(entity.details && parsed.detailsName in entity.details);
  if (entity.fields.some(field => field.fieldId === parsed.fieldId)) return true;
  if (entity.storage?.idField === parsed.fieldId) return true;
  return Boolean(entity.details && parsed.fieldId in entity.details);
}

export function splitFieldRef(ref: string): { entityId: string; fieldId: string; detailsName: string } | null {
  const details = /^([A-Z][A-Za-z0-9]*)\.details\.([a-z][A-Za-z0-9]*)$/.exec(ref);
  if (details) return { entityId: details[1], fieldId: details[2], detailsName: details[2] };
  const field = /^([A-Z][A-Za-z0-9]*)\.([a-z][A-Za-z0-9]*)$/.exec(ref);
  if (field) return { entityId: field[1], fieldId: field[2], detailsName: '' };
  return null;
}

export function splitTransitionRef(ref: string): { entityId: string; transitionId: string } | null {
  const match = /^([A-Z][A-Za-z0-9]*)\.([a-z][A-Za-z0-9]*)$/.exec(ref);
  return match ? { entityId: match[1], transitionId: match[2] } : null;
}

/** The payload's rules as ordered pairs, whether it came as an array of items or already as a map. */
function rulePairs(value: unknown): Array<Ns5Rule & { entityId: string }> {
  if (Array.isArray(value)) return value.map(normalizeRule);
  return Object.entries(record(value)).map(([ruleId, description]) => ({
    ruleId: memberId(text(ruleId), ''),
    description: text(description),
    entityId: '',
  }));
}

function normalizeRule(value: unknown): Ns5Rule & { entityId: string } {
  const source = record(value);
  return {
    ruleId: memberId(text(source.ruleId) || text(source.id), ''),
    description: text(source.description),
    entityId: text(source.entityId),
  };
}

function memberId(value: string, fallback: string): string {
  const id = normalizeModuleName(value || fallback, fallback);
  return MEMBER_ID.test(id) ? id : fallback;
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}
