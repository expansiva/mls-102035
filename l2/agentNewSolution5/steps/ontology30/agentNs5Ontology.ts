/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/agentNs5Ontology.ts" enhancement="_blank"/>

import { normalizeNs5BaseRecords, type Ns5BaseRecordName } from '/_102035_/l2/solution/gates/journeys20/contracts.js';
import { withNs5LifecycleForm } from '/_102035_/l2/solution/helpers/ontologyLifecycleForm.js';
import {
  joinNs5FlatEntity,
  ns5EntityToolDraft,
  selectNs5OntologyOnly,
  type FlatJoinOptions,
} from '/_102035_/l2/solution/helpers/ontologyFlatList.js';
import { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { getAllSteps } from '/_102027_/l2/aiAgentHelper.js';
import { ddm } from '/_102034_/l4/ontology/ddm.defs.js';
import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { tdm } from '/_102034_/l4/ontology/tdm.defs.js';
import { resolvePlatformEntity } from '/_102034_/l2/mdm/resolveMdmEntity.js';
import type { MdmSubtypeName } from '/_102034_/l1/mdm/defs/ontologyTypes.js';
import { readNs5Actors } from '/_102035_/l2/agentNewSolution5/helpers/ns5Actors.js';
import { readNs5OperationBlock } from '/_102035_/l2/solution/operationBlock.js';
import { formatNs5Siblings, readNs5SiblingSystems, readNs5Siblings } from '/_102035_/l2/solution/ns5Siblings.js';
import { ns5ConnectionCatalogs, readNs5ConnectionSources } from '/_102035_/l2/solution/helpers/connectionCatalog.js';
import { formatNs5ExternalCatalogFields } from '/_102035_/l2/solution/helpers/externalCatalogFields.js';
import {
  NS5_AGENT_NAME,
  createNs5RetryStep,
  markNs5Step,
  ns5CheckFailure,
  ns5CodesField,
  ns5ErrorCodes,
  ns5IssueCodes,
  ns5OntologyEntitySelector,
  ns5OntologyJudgeSelector,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import {
  composeNs5SystemPrompt,
  readNs5BaseRecordSkill,
  readNs5MdmSkill,
  readNs5OntologyTableSkill,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Skills.js';
import {
  NS5_STEP_HOOKS,
  drainWaitingSiblings,
  updateStatus,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Dispatch.js';
import {
  ns5CompileEntry,
  ns5GateEntries,
  ns5InReviewRepair,
  ns5LogBegin,
  ns5LogConclude,
  ns5LogStop,
  ns5SiblingEntries,
  type Ns5LogEntry,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Log.js';
import { compileNs5Defs, formatNs5CompileFeedback } from '/_102035_/l2/agentNewSolution5/helpers/ns5Compile.js';
import {
  accessFile,
  draftFile,
  integrationFile,
  journeyFile,
  journeyIndexFile,
  displayPath,
  moduleFile,
  ontologyEntityFile,
  ontologyIndexFile,
  readAgentJson,
  readAgentText,
  readDefsJson,
  readJson,
  readPipeline,
  reconcileModuleDefs,
  workflowsFile,
  writeDefs,
  writeJson,
  writePipeline,
} from '/_102035_/l2/solution/fs.js';
import {
  createStrictArtifactTool,
  unwrapArtifactPayload,
} from '/_102035_/l2/solution/lib.js';
import type {
  Ns5AccessArtifact,
  Ns5CompileRecord,
  Ns5IntegrationArtifact,
  Ns5IntegrationExternalSystem,
  Ns5JourneyArtifact,
  Ns5JourneyIndexArtifact,
  Ns5ModuleActor,
  Ns5ModuleArtifact,
  Ns5OntologyEntityV3,
  Ns5PipelineOpenIssue,
  Ns5PipelineState,
  Ns5WorkflowsArtifact,
} from '/_102035_/l2/solution/types.js';
import {
  applyNs5ModuleDetails,
  collectNs5CitedProcessStages,
  collectNs5CitedTransitions,
  collectNs5PersonalScopeActors,
  formatNs5PersonalScopeActors,
} from '/_102035_/l2/solution/gates/ontology30/contracts.js';
import {
  NS5_ONTOLOGY_V3_MAX_PARALLEL,
  assembleNs5OntologyIndexV3,
  collectNs5CitedCapabilitiesV3,
  collectNs5CitedEntitiesV3,
  collectNs5CitedRulesV3,
  formatNs5FamilyStartingPoint,
  formatNs5PlatformCatalog,
  formatNs5PlatformStartingPoint,
  liftNs5AggregateOnlyEntitiesV3,
  normalizeNs5OntologyEntityV3,
  normalizeNs5OntologyPlanV3,
  ns5FamilyOfV3,
  type Ns5OntologyV3Normalization,
  type Ns5OntologyV3PlanDraft,
} from '/_102035_/l2/solution/gates/ontology30/contractsV3.js';
import {
  formatNs5OntologyV3Gate,
  type Ns5OntologyV3Issue,
  validateNs5OntologyAssemblyV3,
  validateNs5OntologyEntityV3,
  validateNs5OntologyPlanV3,
} from '/_102035_/l2/solution/gates/ontology30/gateV3.js';
import { judgeDraftFile, judgeFindingLines, judgeGateStep, parallelJudgeStep } from '/_102035_/l2/agentNewSolution5/steps/ontology30/ontologyJudge.js';
import {
  applyNs5SettingsWriter,
  checkNs5Settings,
  formatNs5SettingsRecords,
  ns5BusinessJourneys,
  ns5SettingsActors,
  ns5SettingsRecords,
  ns5SettingsToolSchema,
  salvageNs5Settings,
  type Ns5SettingsRecord,
} from '/_102035_/l2/agentNewSolution5/steps/ontology30/ontologySettings.js';
import { ns5RegisterStepOf, removeNs5InUseRepeats } from '/_102035_/l2/solution/gates/ontology30/registerInUse.js';
import { readL5Project } from '/_102035_/l2/solution/lib.js';
import { adoptSharedTypes, formatSharedTypes, readSharedTypes } from '/_102035_/l2/solution/helpers/sharedTypes.js';

export function buildNs5OntologyPlanTool(
  schema: Record<string, unknown>,
  createTool: (name: string, description: string, artifactSchema: Record<string, unknown>) => mls.msg.LLMTool,
): mls.msg.LLMTool {
  return createTool(
    'submitNs5OntologyPlan',
    'Submit the frozen ontology overview: entities (kind, party, mdmSubtype, displayField, mutability, writer, storage), relationships without realization, and moduleDetails for organization-wide aggregates.',
    schema,
  );
}

export function buildNs5OntologyEntityTool(
  schema: Record<string, unknown>,
  createTool: (name: string, description: string, artifactSchema: Record<string, unknown>) => mls.msg.LLMTool,
): mls.msg.LLMTool {
  return createTool(
    'submitNs5Entity',
    'Submit fields, uniqueKeys, calculated details, lifecycle states, allowed transitions and writer (journey, crud or inbound) for one frozen entity.',
    schema,
  );
}

export function buildNs5OntologyBindingsTool(
  schema: Record<string, unknown>,
  createTool: (name: string, description: string, artifactSchema: Record<string, unknown>) => mls.msg.LLMTool,
): mls.msg.LLMTool {
  return createTool(
    'submitNs5RelationshipBindings',
    'Bind every frozen relationship to existing fields. mdm endpoints use exactly the identity field.',
    schema,
  );
}

export function buildNs5OntologyPlanV3Tool(
  schema: Record<string, unknown>,
  createTool: (name: string, description: string, artifactSchema: Record<string, unknown>) => mls.msg.LLMTool,
): mls.msg.LLMTool {
  return createTool(
    'submitNs5OntologyPlan',
    'Submit the frozen ontology overview: entities (role over an MDM subtype, a table of the module, '
    + 'or an external record reached through a connectionId), '
    + 'each with its family and where its rows live, and the relationships between them. '
    + 'Never roleTag, source, or the target and the name of the table: those are derived. '
    + 'On an external entity, source is derived from connectionId.',
    schema,
  );
}

export function buildNs5OntologyEntityV3Tool(
  schema: Record<string, unknown>,
  createTool: (name: string, description: string, artifactSchema: Record<string, unknown>) => mls.msg.LLMTool,
): mls.msg.LLMTool {
  const tool = createTool(
    'submitNs5Entity',
    'Submit one entity: the record as a flat list of fields (columns and details), the links it reads, the capabilities '
    + 'with the sentence of this module, and the rule ids it obeys.',
    schema,
  );
  // The strict mount appends the "none" sentence. The measured entity tool keeps only this description.
  tool.function.description = 'Submit one entity: the record as a flat list of fields (columns and details), the links it reads, the capabilities '
    + 'with the sentence of this module, and the rule ids it obeys.';
  return tool;
}

/**
 * l4_p4_263: `filledBy` is a required choice on every column of a stored table of the module (a `tdm` table). A role copies
 * its columns from the platform, an external record is read from outside, and a `ddm` table has every column calculated:
 * for those three the tool does not offer the key, so the schema of the file loses it before the tool is mounted.
 */
export function ns5EntityToolSchemaFor(
  schema: Record<string, unknown>,
  entity: Pick<Ns5OntologyV3PlanDraft['entities'][number], 'kind' | 'family'>,
): Record<string, unknown> {
  if (entity.kind === 'entity' && ns5FamilyOfV3(entity) !== 'ddm') return schema;
  type FieldVariant = { required?: string[]; properties?: Record<string, unknown> };
  const out = structuredClone(schema) as { $defs?: Record<string, FieldVariant | undefined> };
  // l4_p4_264 / l4_p4_372: a leaf is an enum (it carries `values`) or any other type. A group (`fieldGroup`) has no `filledBy`.
  for (const name of ['fieldPlain', 'fieldEnum']) {
    const field = out.$defs?.[name];
    if (field?.properties) delete field.properties.filledBy;
    if (field?.required) field.required = field.required.filter(item => item !== 'filledBy');
  }
  return out;
}

const MAX_REPAIRS = 2;
const MAX_TRANSPORT_RETRIES = 1;
const MAX_ENTITY_REPAIR_ROUNDS = 2;
const DECIDE_NEEDS_BRANCH = 'NS5_ONTOLOGY_DECIDE_NEEDS_BRANCH';

/**
 * l4_p4_265 s2a. The errors of an invalid entity when `NS5_ONTOLOGY_DECIDE_NEEDS_BRANCH` is the only
 * code among them, else none. That defect lives in the journey (a `decide` whose branches the journey
 * never makes different), so the ontology repair cannot fix it however many rounds it gets: the entity
 * is concluded as it is and judge35 sends the journey back. Any other error keeps the entity invalid.
 */
function decideOnlyErrors(issues: readonly Ns5OntologyV3Issue[]): Ns5OntologyV3Issue[] {
  const errors = issues.filter(issue => issue.severity === 'error');
  return errors.length && errors.every(issue => issue.code === DECIDE_NEEDS_BRANCH) ? errors : [];
}

interface OntologyArgs {
  planId: string;
  moduleName: string;
  stage: 'plan' | 'settings' | 'finalize' | 'judge';
  repairAttempt: number;
  transportAttempt: number;
  entityRepairRound: number;
  gateFeedback: string;
  /** Tables the judge gate opens. Empty on every other stage. */
  entityIds: string[];
  /** ns5_58: the gate issues of each entity of a repair round, keyed by entityId. */
  entityFeedback: Record<string, string>;
}

/** The base records journeys20 named, as they came. Empty on a module recorded before them. */
async function readBaseRecords(moduleName: string): Promise<Ns5BaseRecordName[]> {
  const draft = await readJson<{ baseRecords?: unknown }>(draftFile(moduleName, 'journeys20'));
  return normalizeNs5BaseRecords(draft?.baseRecords);
}

function formatBaseRecords(records: readonly Ns5BaseRecordName[] | undefined): string {
  return records?.length ? ['## Base records', ...records.map(record => `- ${record.name}: ${record.why}`)].join('\n') : '';
}

export function buildNs5OntologyPlanHumanPrompt(input: {
  baseRecords?: Ns5BaseRecordName[];
  sourcePrompt: string;
  operationBlock?: string;
  userLanguage: string;
  actors: Ns5ModuleActor[];
  journeys: Ns5JourneyArtifact[];
  /** ns5_49: workflows50 already ran; its stages name entities this plan must declare. */
  workflows?: Ns5WorkflowsArtifact | null;
  platformCatalog: string;
  siblingsText?: string;
  /** Systems sibling modules declare, with the module that declares each one. */
  siblingSystems?: ReadonlyArray<{ moduleName: string; systems: readonly Ns5IntegrationExternalSystem[] }>;
  gateFeedback?: string;
  previousDraft?: unknown;
}): string {
  return [
    '## Source request',
    input.sourcePrompt,
    input.operationBlock || '',
    '',
    '## userLanguage',
    input.userLanguage,
    '',
    '## Actors',
    formatActors(input.actors),
    '',
    '## Journeys (business)',
    formatJourneys(input.journeys),
    '',
    formatBaseRecords(input.baseRecords),
    '',
    formatNs5PersonalScopeActors(collectNs5PersonalScopeActors(input.actors, input.journeys)),
    '',
    '## Entities the process stages write',
    formatProcessStages(input.workflows, ''),
    '',
    input.siblingsText || '',
    '## Connection catalog',
    formatNs5ConnectionCatalog(input.siblingSystems),
    '',
    input.platformCatalog,
    input.gateFeedback ? `## Deterministic repair required\n${input.gateFeedback}` : '',
    input.previousDraft ? `## Current draft; keep unrelated fields\n${JSON.stringify(input.previousDraft, null, 2)}` : '',
  ].filter(Boolean).join('\n');
}

const SHARED_ROLE_SUBTYPES = new Set(['Person', 'Company']);

/** The project list, only on a person or company role. A table and any other role get nothing. */
export function formatNs5SharedTypes(
  entity: { kind?: string; subtype?: string } | undefined,
  docCodes: readonly string[],
  contactCodes: readonly string[] = [],
): string {
  if (!entity || entity.kind !== 'role' || !entity.subtype || !SHARED_ROLE_SUBTYPES.has(entity.subtype)) return '';
  return formatSharedTypes({ 'document': [...docCodes], contact: [...contactCodes] });
}

/** After the normaliser: enum codes of a role take the spelling of the project list. */
export function ns5EntityWithSharedTypes<T>(entity: T, projectJson: unknown): T {
  return adoptSharedTypes(entity, readSharedTypes(projectJson));
}

/** l4_p4_464: the field of a register that is deactivated already exists; the model does not write another. */
function formatInUse(
  plan: Ns5OntologyV3PlanDraft,
  journeys: Ns5JourneyArtifact[],
  moduleName: string,
  entityId: string,
): string {
  const step = ns5RegisterStepOf(journeys, entityId);
  if (!step || step.kind !== 'crudDeactivate') return '';
  const role = plan.entities.find(item => item.entityId === entityId)?.kind === 'role';
  const field = !role ? '`inUse` (boolean column)'
    : step.deactivate?.where === 'organization' ? '`details.identification.status` (platform field, keep it)'
      : `\`details.${moduleName}.inUse\` (boolean)`;
  return ['## In use',
    `The code writes ${field}: whether the record is in use; the settings screen takes it out of use and brings it back. Do not create another field for this, and activating or deactivating is not a transition nor a state. A situation that the work itself changes is not this and stays.`,
  ].join('\n');
}

export function buildNs5OntologyEntityHumanPrompt(input: {
  sourcePrompt: string;
  operationBlock?: string;
  userLanguage: string;
  actors: Ns5ModuleActor[];
  journeys: Ns5JourneyArtifact[];
  /** ns5_49: the second source of citations; a stage owns the transition it applies. */
  workflows?: Ns5WorkflowsArtifact | null;
  plan: Ns5OntologyV3PlanDraft;
  entityId: string;
  /** The id of the module: with it, a register that is deactivated is told its in-use field. */
  moduleName?: string;
  /** The catalog of the entity's family: the platform record on a role, `tdm`/`ddm` on a table. */
  startingPoint?: string;
  platformCatalog: string;
  /** An external entity of a platform catalog: what the query operations of that connection return (`formatNs5ExternalCatalogFields`). */
  externalCatalogFields?: string;
  gateFeedback?: string;
  previousDraft?: unknown;
  /** `## Types shared by the project`, only for a person or company role. */
  sharedTypes?: string;
}): string {
  const entity = input.plan.entities.find(item => item.entityId === input.entityId);
  const touching = input.plan.relationships.filter(item => item.from === input.entityId || item.to === input.entityId);
  return [
    '## Source request',
    input.sourcePrompt,
    input.operationBlock || '',
    '',
    '## userLanguage',
    input.userLanguage,
    '',
    '## Actors',
    formatActors(input.actors),
    '',
    '## Journeys that touch this entity',
    formatJourneys(input.journeys.filter(journey => journeyTouches(journey, input.entityId))),
    '',
    '## Process stages that touch this entity',
    formatProcessStages(input.workflows, input.entityId),
    '',
    '## Cited transitions this entity must declare',
    formatCitedTransitions(input.journeys, input.workflows, input.entityId),
    '',
    '## Frozen entity',
    JSON.stringify(entity, null, 2),
    '',
    input.moduleName ? formatInUse(input.plan, input.journeys, input.moduleName, input.entityId) : '',
    '',
    '## Links this entity reads (relationshipId is frozen)',
    JSON.stringify(touching, null, 2),
    '',
    '## All entity ids of this module',
    JSON.stringify(input.plan.entities.map(item => ({
      entityId: item.entityId,
      kind: item.kind,
      family: item.family,
      subtype: item.subtype,
      class: item.class,
      connectionId: item.connectionId,
    }))),
    '',
    input.externalCatalogFields || '',
    input.sharedTypes || '',
    input.startingPoint || '',
    // A role's starting point IS the platform record, so the catalog would repeat it. A table now has a
    // starting point of its own and still needs the catalog: the value types it may reuse (`of`) and the
    // subtypes its foreign keys point at live there.
    entity?.kind === 'role' && input.startingPoint ? '' : input.platformCatalog,
    input.gateFeedback ? `## Deterministic repair required\n${input.gateFeedback}` : '',
    input.previousDraft ? `## Current draft; keep unrelated fields\n${JSON.stringify(input.previousDraft, null, 2)}` : '',
  ].filter(Boolean).join('\n');
}

export async function beforeNs5OntologyPromptStep(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  args?: string,
): Promise<mls.msg.AgentIntent[]> {
  if (!context.task) throw new Error('[agentNewSolution5:ontology30] task invalid');
  const judgeId = ns5OntologyJudgeSelector(args) || ns5OntologyJudgeSelector(step.prompt);
  const entityId = judgeId ? '' : ns5OntologyEntitySelector(args) || ns5OntologyEntitySelector(step.prompt);
  let moduleName = '';
  try {
    if (judgeId) {
      const parsed = ns5OntologyChildArgs(context, parentStep.prompt);
      moduleName = parsed.moduleName;
      return [await concludeTableJudge(context, parentStep, step, hookSequential, parsed, judgeId)];
    }
    // The fan-out child prompt is only `entity:<Name>`. The repair text is on the parent step.
    const parsed = entityId ? ns5OntologyChildArgs(context, parentStep.prompt) : resolveArgs(context, args || step.prompt);
    moduleName = parsed.moduleName;
    if (entityId) return [await buildEntityPrompt(context, parentStep, hookSequential, args || String(step.prompt || ''), parsed, entityId)];
    if (parsed.stage !== 'judge') await ns5LogBegin(context, moduleName);
    if (parsed.stage === 'judge') {
      return await openJudgeFan(context, parentStep, step, hookSequential, parsed);
    }
    if (parsed.stage === 'finalize') {
      return await finalizeOntology(context, parentStep, step, hookSequential, parsed);
    }
    if (parsed.stage === 'settings') {
      return await buildSettingsPrompt(context, parentStep, step, hookSequential, args || String(step.prompt || ''), parsed);
    }
    return [await buildPlanPrompt(context, parentStep, hookSequential, args || String(step.prompt || ''), parsed)];
  } catch (error) {
    const message = errorMessage(error);
    if (judgeId || entityId) {
      const named = judgeId || entityId;
      return [updateStatus(context, parentStep, step, hookSequential, 'completed', `Entity ${named} ${judgeId ? 'judge' : 'prompt'} failed; finalizer will repair it. | ${message}`)];
    }
    await recordFailure(moduleName, message, ns5ErrorCodes(error));
    const trace = ns5InReviewRepair(step.prompt) ? message : `${message}${await ns5LogStop(context, moduleName, 'ontology', message)}`;
    return [
      ...drainWaitingSiblings(context, step, hookSequential, `stopped: ${message}`),
      updateStatus(context, parentStep, step, hookSequential, 'failed', trace),
    ];
  }
}

export async function afterNs5OntologyPromptStep(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  args?: string,
): Promise<mls.msg.AgentIntent[]> {
  const entityId = ns5OntologyEntitySelector(args) || ns5OntologyEntitySelector(step.prompt);
  let moduleName = '';
  try {
    const parsed = resolveArgs(context, entityId ? JSON.stringify({ planId: 'ontology30', moduleName: memoryString(context, 'moduleName') }) : step.prompt);
    moduleName = parsed.moduleName;
    const mutationParent = findMutableParent(context, parentStep);
    if (entityId) {
      return await handleEntityResult(context, mutationParent, step, hookSequential, parsed, entityId);
    }
    if (parsed.stage === 'finalize') {
      throw new Error('ontology30 finalize is deterministic and must not call a model.');
    }
    if (parsed.stage === 'settings') {
      return await handleSettingsResult(context, mutationParent, step, hookSequential, parsed);
    }
    return await handlePlanResult(agent, context, mutationParent, step, hookSequential, parsed);
  } catch (error) {
    const message = errorMessage(error);
    if (entityId) {
      return [updateStatus(context, parentStep, step, hookSequential, 'completed', `Entity ${entityId} failed; finalizer will repair it. | ${message}`)];
    }
    await recordFailure(moduleName, message, ns5ErrorCodes(error));
    const trace = ns5InReviewRepair(step.prompt) ? message : `${message}${await ns5LogStop(context, moduleName, 'ontology', message)}`;
    return [
      ...drainWaitingSiblings(context, step, hookSequential, `stopped: ${message}`),
      updateStatus(context, parentStep, step, hookSequential, 'failed', trace),
    ];
  }
}

/** The system prompt of an ontology30 pass. The entity pass keeps the flat-list blocks of the table skill. */
async function ontologySystemPrompt(stepPrompt: string, pass: 'plan' | 'entity' = 'plan'): Promise<string> {
  const [mdmSkill, tableSkill] = await Promise.all([readNs5MdmSkill(), readNs5OntologyTableSkill()]);
  const table = selectNs5OntologyOnly(tableSkill, pass);
  const prompt = pass === 'entity' ? withNs5LifecycleForm(stepPrompt) : stepPrompt;
  return composeNs5SystemPrompt([mdmSkill, table], prompt);
}

async function buildPlanPrompt(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  hookSequential: number,
  args: string,
  parsed: OntologyArgs,
): Promise<mls.msg.AgentIntentPromptReady> {
  const [moduleArtifact, journeys, workflows, prompt, schema, previous, siblings] = await Promise.all([
    readModule(parsed.moduleName),
    readJourneys(parsed.moduleName).then(ns5BusinessJourneys),
    readWorkflows(parsed.moduleName),
    readAgentText('steps/ontology30', 'prompt', '.md'),
    readAgentJson<Record<string, unknown>>('schemas', 'ontology-plan-v3.schema', '.json'),
    readJson(draftFile(parsed.moduleName, 'ontology30-plan')),
    readNs5Siblings(parsed.moduleName),
  ]);
  // Another module's file that cannot be read is left out; finalize writes the warning.
  const siblingSystems = (await readNs5SiblingSystems(siblings)).groups.filter(group => group.systems.length > 0);
  const sourcePrompt = await readSourcePrompt(context, parsed.moduleName, moduleArtifact);
  const operationBlock = await readNs5OperationBlock(parsed.moduleName);
  const tool = buildNs5OntologyPlanV3Tool(schema, createStrictArtifactTool);
  const humanPrompt = buildNs5OntologyPlanHumanPrompt({
    sourcePrompt,
    operationBlock,
    userLanguage: moduleArtifact.userLanguage,
    actors: await readNs5Actors(parsed.moduleName),
    journeys,
    workflows,
    platformCatalog: formatNs5PlatformCatalog(mdm),
    baseRecords: await readBaseRecords(parsed.moduleName),
    siblingsText: formatNs5Siblings(siblings),
    siblingSystems,
    gateFeedback: parsed.gateFeedback,
    previousDraft: previous,
  });
  return promptReady(context, parentStep, hookSequential, args, await ontologySystemPrompt(prompt), humanPrompt, tool);
}

async function buildEntityPrompt(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  hookSequential: number,
  args: string,
  parsed: OntologyArgs,
  entityId: string,
): Promise<mls.msg.AgentIntentPromptReady> {
  const plan = await readPlanDraft(parsed.moduleName);
  const frozen = plan.entities.find(entity => entity.entityId === entityId);
  if (!frozen) {
    throw new Error(`Entity ${entityId} is not present in the ontology30 overview.`);
  }
  const [moduleArtifact, journeys, workflows, prompt, schema, previous] = await Promise.all([
    readModule(parsed.moduleName),
    readJourneys(parsed.moduleName),
    readWorkflows(parsed.moduleName),
    readAgentText('steps/ontology30', 'promptEntity', '.md'),
    readAgentJson<Record<string, unknown>>('schemas', 'ontology-entity-v3.schema', '.json'),
    readJson(entityDraftFile(parsed.moduleName, entityId)),
  ]);
  const sourcePrompt = await readSourcePrompt(context, parsed.moduleName, moduleArtifact);
  const operationBlock = await readNs5OperationBlock(parsed.moduleName);
  const shared = readSharedTypes(await readL5Project());
  const entitySchema = ns5EntityToolSchemaFor(schema, frozen);
  const tool = buildNs5OntologyEntityV3Tool(entitySchema, createStrictArtifactTool);
  const humanPrompt = buildNs5OntologyEntityHumanPrompt({
    sourcePrompt,
    operationBlock,
    userLanguage: moduleArtifact.userLanguage,
    actors: await readNs5Actors(parsed.moduleName),
    journeys,
    workflows,
    plan,
    entityId,
    moduleName: parsed.moduleName,
    startingPoint: startingPointFor(frozen, parsed.moduleName),
    platformCatalog: formatNs5PlatformCatalog(mdm),
    externalCatalogFields: await externalCatalogFieldsFor(frozen),
    gateFeedback: ns5EntityGateFeedback(parsed, entityId),
    previousDraft: flatRepairDraft(previous, entitySchema),
    sharedTypes: formatNs5SharedTypes(frozen, shared['document'], shared.contact),
  });
  return promptReady(context, parentStep, hookSequential, args, await ontologySystemPrompt(prompt, 'entity'), humanPrompt, tool);
}

/**
 * Repair shows the previous entity exactly as the tool of this entity returns it: the model copies what it
 * sees. An answer that did not join is kept as it came, without the nested `fields` the tool does not have.
 */
export function flatRepairDraft(previous: unknown, toolSchema: Record<string, unknown>): unknown {
  if (!isRecord(previous)) return previous;
  if (isRecord(previous.entity)) return ns5EntityToolDraft(previous.entity, toolSchema);
  const flat = previous.flat;
  if (!isRecord(flat)) return previous;
  if (!Array.isArray(flat.fields)) return flat;
  return {
    ...flat,
    fields: flat.fields.map(item => {
      if (!isRecord(item)) return item;
      const copy = { ...item };
      delete copy.fields;
      return copy;
    }),
  };
}

/** The delivered fields of the platform catalog an external entity reads from; empty for any other entity. */
async function externalCatalogFieldsFor(entity: Ns5OntologyV3PlanDraft['entities'][number]): Promise<string> {
  if (entity.kind !== 'external' || !entity.connectionId) return '';
  const sources = await readNs5ConnectionSources([entity.connectionId]);
  return formatNs5ExternalCatalogFields(entity.connectionId, sources[entity.connectionId] || '');
}

/**
 * Every entity starts from the catalog of its family (ns5_46): a role from the platform record of its
 * subtype, a table from `tdm.defs.ts` or `ddm.defs.ts`. Before this, a table started from nothing, and
 * each call of the fan-out invented what a table may do.
 */
function startingPointFor(entity: Ns5OntologyV3PlanDraft['entities'][number], moduleName: string): string | undefined {
  // An external record has no table catalog. tdm/ddm would invent columns the module does not store.
  if (entity.kind === 'external') return undefined;
  const family = ns5FamilyOfV3(entity);
  if (family === 'mdm') {
    if (entity.kind !== 'role' || !entity.subtype) return undefined;
    if (!(entity.subtype in mdm.subtypes)) return undefined;
    const view = resolvePlatformEntity(mdm, entity.subtype as MdmSubtypeName, moduleName);
    return formatNs5PlatformStartingPoint(view, entity.subtype, mdm);
  }
  return formatNs5FamilyStartingPoint(family === 'ddm' ? ddm : tdm, entity);
}

/** Connections and their `call` operations, plus `call` operations of systems a sibling declares. `serve` is chosen later, in integration70. */
function formatNs5ConnectionCatalog(
  siblingSystems: ReadonlyArray<{ moduleName: string; systems: readonly Ns5IntegrationExternalSystem[] }> = [],
): string {
  const lines = ns5ConnectionCatalogs().flatMap(catalog => catalog.operations
    .filter(operation => operation.direction === 'call')
    .map(operation => `- ${catalog.connectionId}.${operation.operationId} · ${operation.direction} · ${operation.kind} · ${operation.description}`));
  const declared = siblingSystems.flatMap(({ moduleName, systems }) => systems.flatMap(system => system.operations
    .filter(operation => operation.direction === 'call')
    .map(operation => `- ${system.id}.${operation.operationId} · call · ${operation.description} · declared by ${moduleName}`)));
  return [...lines, ...declared].join('\n') || '(none)';
}

async function handlePlanResult(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  mutationParent: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  parsed: OntologyArgs,
): Promise<mls.msg.AgentIntent[]> {
  let payload: unknown = unwrapArtifactPayload(step.interaction?.payload?.[0]);
  const where = displayPath(ontologyIndexFile(parsed.moduleName));
  const pending: Ns5LogEntry[] = [];
  let unreadable = false;
  if (!isRecord(payload)) {
    const failure = readPromptFailure(step, 'ontology30 returned no usable plan artifact.');
    if (parsed.transportAttempt < MAX_TRANSPORT_RETRIES) {
      return [
        addStep(context, mutationParent, createNs5RetryStep('ontology30', parsed.moduleName, 'transport', parsed.transportAttempt + 1)),
        updateStatus(context, mutationParent, step, hookSequential, 'completed', `ontology30 transport retry ${parsed.transportAttempt + 1} scheduled: ${failure}`),
      ];
    }
    // l4_p4_463: the last readable list; without one there is no L4 to go on with.
    const draft = await readJson<Ns5OntologyV3PlanDraft>(draftFile(parsed.moduleName, 'ontology30-plan'));
    if (!draft?.entities?.length) throw new Error(failure);
    unreadable = true;
    payload = draft;
    pending.push({ item: 'ontology', type: 'error', what: 'problem', where, why: `No readable answer in ${MAX_TRANSPORT_RETRIES + 1} attempts.`, todo: 'l4' });
  }
  await readModule(parsed.moduleName);
  const journeys = ns5BusinessJourneys(await readJourneys(parsed.moduleName));
  const workflows = await readWorkflows(parsed.moduleName);
  const plan = normalizeNs5OntologyPlanV3(payload as Record<string, unknown>, parsed.moduleName);
  plan.moduleName = parsed.moduleName;
  let pipeline = await requirePipeline(parsed.moduleName);
  pipeline = await writeStepState(pipeline, { status: 'running', updatedAt: new Date().toISOString() });
  await writeJson(draftFile(parsed.moduleName, 'ontology30-plan'), plan);
  const gate = validateNs5OntologyPlanV3(plan, {
    moduleName: parsed.moduleName, mdm, tdm, ddm, journeys, workflows,
  });
  if (!gate.ok) {
    const feedback = formatNs5OntologyV3Gate(gate.issues);
    if (!unreadable && parsed.repairAttempt < MAX_REPAIRS) {
      return [
        addStep(context, mutationParent, createNs5RetryStep('ontology30', parsed.moduleName, 'repair', parsed.repairAttempt + 1, { gateFeedback: feedback })),
        updateStatus(context, mutationParent, step, hookSequential, 'completed', `ontology30 plan gate scheduled repair ${parsed.repairAttempt + 1}.`),
      ];
    }
    pending.push(...ns5GateEntries('ontology', gate.issues, where, path => /^entities\.([A-Za-z0-9]+)/.exec(path)?.[1] || ''));
    // An entity with no usable id, or a second one with the same id, has no file of its own.
    const ids = new Set<string>();
    plan.entities = plan.entities.filter(entity => /^[A-Z][A-Za-z0-9]*$/.test(entity.entityId)
      && !ids.has(entity.entityId) && !!ids.add(entity.entityId));
    plan.relationships = plan.relationships.filter(row => ids.has(row.from) && ids.has(row.to));
    if (!plan.entities.length) {
      const codes = ns5IssueCodes(gate.issues);
      await writeStepState(pipeline, {
        status: 'failed',
        updatedAt: new Date().toISOString(),
        error: feedback,
        ...ns5CodesField(codes),
      });
      throw ns5CheckFailure(feedback, codes);
    }
    await writeJson(draftFile(parsed.moduleName, 'ontology30-plan'), plan);
  }
  // Kept for finalize, which writes the lines of the step.
  if (pending.length) await writeJson(draftFile(parsed.moduleName, PLAN_PENDING_DRAFT), { entries: pending });
  else await removeDraft(draftFile(parsed.moduleName, PLAN_PENDING_DRAFT));
  return [
    addStep(context, mutationParent, settingsStep(parsed.moduleName)),
    updateStatus(context, mutationParent, step, hookSequential, 'completed', `ontology30 overview ready: ${plan.entities.length} entities; settings next.`),
  ];
}

const SETTINGS_DRAFT = 'ontology30-settings';
const PLAN_PENDING_DRAFT = 'ontology30-plan-pending';

export interface Ns5SettingsRequestInput {
  sourcePrompt: string;
  operationBlock?: string;
  userLanguage: string;
  actors: Ns5ModuleActor[];
  /** Every journey on disk; the ones a group marks are left out here. */
  journeys: Ns5JourneyArtifact[];
  /** The frozen table list (`pipeline/ontology30-plan-draft.json`). */
  plan: Ns5OntologyV3PlanDraft;
  /** `steps/ontology30/promptSettings.md`, whole: its comments carry model and effort. */
  systemPrompt: string;
  /** `schemas/ontology-settings.schema.json`. */
  schema: Record<string, unknown>;
  /** `skills/baseRecord.md`, in front of the system prompt. */
  baseRecordSkill?: string;
  /** The base records journeys20 named. */
  baseRecords?: Ns5BaseRecordName[];
  gateFeedback?: string;
  previousDraft?: unknown;
}

export interface Ns5SettingsRequest {
  records: Ns5SettingsRecord[];
  actors: Ns5ModuleActor[];
  systemPrompt: string;
  humanPrompt: string;
  tool: mls.msg.LLMTool;
  /** The alias and effort the system prompt declares. */
  modelType: string;
  reasoningEffort: string;
}

/** The one model call of the settings. `null` when the list has no record to decide about. */
export function buildNs5SettingsRequest(input: Ns5SettingsRequestInput): Ns5SettingsRequest | null {
  const records = ns5SettingsRecords(input.plan, input.journeys);
  if (!records.length) return null;
  const actors = ns5SettingsActors(input.actors);
  const humanPrompt = [
    '## Source request',
    input.sourcePrompt,
    input.operationBlock || '',
    '',
    '## userLanguage',
    input.userLanguage,
    '',
    '## Actors',
    formatActors(actors),
    '',
    '## Journeys (business)',
    formatJourneys(ns5BusinessJourneys(input.journeys)),
    '',
    formatBaseRecords(input.baseRecords),
    '',
    '## Records',
    formatNs5SettingsRecords(records),
    input.gateFeedback ? `## Deterministic repair required\n${input.gateFeedback}` : '',
    input.previousDraft ? `## Current draft; keep unrelated fields\n${JSON.stringify(input.previousDraft, null, 2)}` : '',
  ].filter(Boolean).join('\n');
  const tool = createStrictArtifactTool(
    'submitNs5Settings',
    'Submit the settings of the module: who keeps each record and how it leaves, or why a record is left out.',
    ns5SettingsToolSchema(input.schema, records, actors),
  );
  const marker = (name: string) => new RegExp(`<!--\\s*${name}:\\s*(\\w+)\\s*-->`).exec(input.systemPrompt)?.[1] || '';
  return {
    records,
    actors,
    systemPrompt: composeNs5SystemPrompt(input.baseRecordSkill || '', input.systemPrompt),
    humanPrompt,
    tool,
    modelType: marker('modelType'),
    reasoningEffort: marker('reasoningEffort'),
  };
}

/** The settings call and its retries. Each has a plan id of its own: the plan's retries own `ontology30-repair-N`. */
function settingsStep(
  moduleName: string,
  retry?: { kind: 'repair' | 'transport'; repairAttempt: number; transportAttempt: number; gateFeedback: string },
): mls.msg.AIAgentStep {
  const attempt = retry ? (retry.kind === 'repair' ? retry.repairAttempt : retry.transportAttempt) : 0;
  const suffix = retry ? ` · ${retry.kind === 'repair' ? 'R' : 'T'}${attempt}` : '';
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: `Ontology · settings${suffix}`,
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: NS5_AGENT_NAME,
    // A provider failure comes back to afterPrompt: without the settings the module still goes on.
    onFailure: 'wait_after_prompt',
    prompt: JSON.stringify({
      planId: 'ontology30',
      moduleName,
      stage: 'settings',
      ...(retry ? {
        repairAttempt: retry.repairAttempt,
        transportAttempt: retry.transportAttempt,
        ...(retry.gateFeedback ? { gateFeedback: retry.gateFeedback } : {}),
      } : {}),
    }),
    rags: [],
    planning: {
      planId: retry ? `ontology30-settings-${retry.kind}-${attempt}` : 'ontology30-settings',
      dependsOn: [],
      executionMode: 'sequential',
      executionHost: 'client',
    },
  };
}

async function buildSettingsPrompt(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  args: string,
  parsed: OntologyArgs,
): Promise<mls.msg.AgentIntent[]> {
  const [plan, moduleArtifact, journeys, prompt, schema, previous] = await Promise.all([
    readPlanDraft(parsed.moduleName),
    readModule(parsed.moduleName),
    readJourneys(parsed.moduleName),
    readAgentText('steps/ontology30', 'promptSettings', '.md'),
    readAgentJson<Record<string, unknown>>('schemas', 'ontology-settings.schema', '.json'),
    readJson<{ response?: unknown }>(draftFile(parsed.moduleName, SETTINGS_DRAFT)),
  ]);
  const request = buildNs5SettingsRequest({
    sourcePrompt: await readSourcePrompt(context, parsed.moduleName, moduleArtifact),
    operationBlock: await readNs5OperationBlock(parsed.moduleName),
    userLanguage: moduleArtifact.userLanguage,
    actors: await readNs5Actors(parsed.moduleName),
    journeys,
    plan,
    systemPrompt: prompt,
    schema,
    baseRecordSkill: await readNs5BaseRecordSkill(),
    baseRecords: await readBaseRecords(parsed.moduleName),
    gateFeedback: parsed.gateFeedback,
    previousDraft: parsed.gateFeedback ? previous?.response : undefined,
  });
  if (!request) {
    return concludeSettings(context, findMutableParent(context, parentStep), step, hookSequential, parsed.moduleName, [], 'no record to configure');
  }
  return [promptReady(context, parentStep, hookSequential, args, request.systemPrompt, request.humanPrompt, request.tool)];
}

async function handleSettingsResult(
  context: mls.msg.ExecutionContext,
  mutationParent: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  parsed: OntologyArgs,
): Promise<mls.msg.AgentIntent[]> {
  const retry = (kind: 'repair' | 'transport', gateFeedback: string, trace: string): mls.msg.AgentIntent[] => [
    addStep(context, mutationParent, settingsStep(parsed.moduleName, {
      kind,
      repairAttempt: parsed.repairAttempt + (kind === 'repair' ? 1 : 0),
      transportAttempt: parsed.transportAttempt + (kind === 'transport' ? 1 : 0),
      gateFeedback,
    })),
    updateStatus(context, mutationParent, step, hookSequential, 'completed', trace),
  ];
  const where = displayPath(journeyIndexFile(parsed.moduleName));
  const skip = (reason: string): Promise<mls.msg.AgentIntent[]> => concludeSettings(
    context, mutationParent, step, hookSequential, parsed.moduleName, [],
    `WARNING: skipped, the module has no settings journey: ${reason}`,
    { settings: [{ item: 'settings', type: 'error', what: 'missing', where, why: reason, todo: 'again' }] },
  );

  const payload = unwrapArtifactPayload(step.interaction?.payload?.[0]);
  if (!isRecord(payload)) {
    const failure = readPromptFailure(step, 'ontology30 settings returned no usable artifact.');
    if (parsed.transportAttempt < MAX_TRANSPORT_RETRIES) {
      return retry('transport', parsed.gateFeedback, `ontology30 settings transport retry ${parsed.transportAttempt + 1} scheduled: ${failure}`);
    }
    return skip(failure);
  }
  const plan = await readPlanDraft(parsed.moduleName);
  const settingsContext = {
    records: ns5SettingsRecords(plan, await readJourneys(parsed.moduleName)),
    actors: ns5SettingsActors(await readNs5Actors(parsed.moduleName)),
    moduleName: parsed.moduleName,
  };
  const check = checkNs5Settings(payload, settingsContext);
  await writeJson(draftFile(parsed.moduleName, SETTINGS_DRAFT), {
    response: payload,
    leftOut: check.leftOut,
    journeys: check.journeys,
    ...(check.issues.length ? { issues: check.issues } : {}),
  });
  if (check.issues.length) {
    const feedback = check.issues.join('\n');
    if (parsed.repairAttempt < MAX_REPAIRS) {
      return retry('repair', feedback, `ontology30 settings gate scheduled repair ${parsed.repairAttempt + 1}: ${feedback}`);
    }
    const saved = salvageNs5Settings(payload, settingsContext, (await readModule(parsed.moduleName)).userLanguage);
    if (!saved.readable) return skip(feedback);
    return concludeSettings(context, mutationParent, step, hookSequential, parsed.moduleName, saved.journeys,
      `WARNING: ${saved.problems.length} records left out: ${saved.problems.map(item => item.entityId).join(', ') || '(none)'}`,
      {
        register: saved.problems.map(item => ({
          item: `register:${item.entityId}`, type: 'error', what: 'missing', name: item.entityId, where, why: item.why, todo: 'again',
        })),
      });
  }
  const note = check.journeys.map(journey => `${journey.journeyId} (${journey.business.steps.map(step => step.entity).join(', ')})`).join(', ');
  return concludeSettings(context, mutationParent, step, hookSequential, parsed.moduleName, check.journeys, note || 'nothing to configure');
}

/** The journeys on disk first, then the `writer` on the plan, and only then the detail: it reads both. */
async function concludeSettings(
  context: mls.msg.ExecutionContext,
  mutationParent: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  moduleName: string,
  settings: Ns5JourneyArtifact[],
  note: string,
  lines: { settings?: Ns5LogEntry[]; register?: Ns5LogEntry[] } = {},
): Promise<mls.msg.AgentIntent[]> {
  const plan = await readPlanDraft(moduleName);
  const business = ns5BusinessJourneys(await readJourneys(moduleName));
  const compileErrors = await persistSettingsJourneys(moduleName, settings);
  const settingsLines = [...(lines.settings || [])];
  if (compileErrors) {
    settingsLines.push(ns5CompileEntry('settings', displayPath(journeyIndexFile(moduleName)), compileErrors));
  }
  await ns5LogConclude(context, moduleName, 'settings', settingsLines);
  await ns5LogConclude(context, moduleName, 'register', lines.register || []);
  if (applyNs5SettingsWriter(plan, business, settings)) await writeJson(draftFile(moduleName, 'ontology30-plan'), plan);
  return [
    ...await scheduleOntologyWave(context, mutationParent, plan, 0),
    updateStatus(context, mutationParent, step, hookSequential, 'completed', `ontology30 settings: ${note}; detailing ${plan.entities.length} entities with maxParallel=${NS5_ONTOLOGY_V3_MAX_PARALLEL}.`),
  ];
}

/** These replace the settings journeys on disk; the other journeys and their index lines stay as they are. */
async function persistSettingsJourneys(moduleName: string, settings: Ns5JourneyArtifact[]): Promise<string[] | undefined> {
  const index = await readDefsJson<Ns5JourneyIndexArtifact>(journeyIndexFile(moduleName));
  if (!index) throw new Error(`journeys/index.defs.ts is missing for ${moduleName}; journeys20 must run first.`);
  const others: Ns5JourneyIndexArtifact['journeys'] = [];
  for (const entry of index.journeys) {
    const artifact = await readDefsJson<Ns5JourneyArtifact>(journeyFile(moduleName, entry.journeyId));
    if (artifact?.group !== 'settings') others.push(entry);
  }
  if (others.length === index.journeys.length && !settings.length) return undefined;
  const taken = new Set(others.map(entry => entry.journeyId));
  for (const journey of settings) {
    // A business journey is never overwritten by a settings one of the same name.
    while (taken.has(journey.journeyId)) journey.journeyId = `${journey.journeyId}Records`;
    taken.add(journey.journeyId);
    await writeDefs(journeyFile(moduleName, journey.journeyId), `${journey.journeyId}Journey`, journey, 'Ns5JourneyArtifact');
  }
  const next: Ns5JourneyIndexArtifact = {
    ...index,
    journeys: [...others, ...settings.map(journey => ({
      journeyId: journey.journeyId,
      actorRef: journey.business.actorRef,
      title: journey.business.title,
    }))],
  };
  await writeDefs(journeyIndexFile(moduleName), `${moduleName}JourneyIndex`, next, 'Ns5JourneyIndexArtifact');
  await reconcileModuleDefs(moduleName, 'journeys', next.journeys.map(entry => entry.journeyId));
  const compile = await compileNs5Defs([
    ...settings.map(journey => journeyFile(moduleName, journey.journeyId)),
    journeyIndexFile(moduleName),
  ]);
  // The model only writes strings into these files: a compile error here is a generator defect.
  return compile.status === 'errors' ? compile.errors || [] : undefined;
}

async function handleEntityResult(
  context: mls.msg.ExecutionContext,
  mutationParent: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  parsed: OntologyArgs,
  entityId: string,
): Promise<mls.msg.AgentIntent[]> {
  const plan = await readPlanDraft(parsed.moduleName);
  const payload = unwrapArtifactPayload(step.interaction?.payload?.[0]);
  if (!isRecord(payload)) {
    // The model sent arguments the tool schema refused. The only copy of that refusal is the
    // step trace (collab-llm TOOL_ARGS_SCHEMA); without it the repair round only hears "missing".
    const violations = schemaViolationsFromTrace(step.interaction?.trace);
    await writeJson(entityRejectionFile(parsed.moduleName, entityId), { violations });
    return [updateStatus(context, mutationParent, step, hookSequential, 'completed', `Entity ${entityId} returned no usable payload; finalizer will repair it.`)];
  }
  const moduleArtifact = await readModule(parsed.moduleName);
  const journeys = await readJourneys(parsed.moduleName);
  const workflows = await readWorkflows(parsed.moduleName);
  const frozen = plan.entities.find(entity => entity.entityId === entityId);
  const joined = joinNs5FlatEntity(payload, frozen ? flatJoinOptions(frozen, parsed.moduleName) : {});
  if (!joined.ok || !joined.result) {
    await writeJson(entityDraftFile(parsed.moduleName, entityId), { flat: payload });
    await removeDraft(judgeDraftFile(parsed.moduleName, entityId));
    await writeJson(entityRejectionFile(parsed.moduleName, entityId), { joinIds: joined.ids });
    const ids = joined.ids.join(', ') || '(none)';
    return [updateStatus(context, mutationParent, step, hookSequential, 'completed', `Entity ${entityId} flat list did not join; finalizer will repair it. | ids: ${ids}`)];
  }
  const joinNote = joined.notes.length ? ` | ${joined.notes.join('; ')}` : '';
  const normalizations: Ns5OntologyV3Normalization[] = [];
  const normalized = normalizeNs5OntologyEntityV3(joined.result, entityId, {
    moduleName: parsed.moduleName,
    mdm,
    tdm,
    ddm,
    plan,
    journeys,
    workflows,
    userLanguage: moduleArtifact.userLanguage,
  }, normalizations);
  const entity = normalized
    ? ns5EntityWithSharedTypes(normalized, await readL5Project())
    : normalized;
  if (!entity) {
    return [updateStatus(context, mutationParent, step, hookSequential, 'completed', `Entity ${entityId} is not in the plan; finalizer will repair it.${joinNote}`)];
  }
  await writeJson(entityDraftFile(parsed.moduleName, entityId), { entity, normalizations });
  await removeDraft(judgeDraftFile(parsed.moduleName, entityId));
  await removeDraft(entityRejectionFile(parsed.moduleName, entityId));
  const gate = validateNs5OntologyEntityV3(entity, plan, {
    moduleName: parsed.moduleName,
    mdm,
    tdm,
    ddm,
    journeys,
    workflows,
    evidenceText: await evidenceText(context, parsed.moduleName, moduleArtifact, journeys),
    actors: (await readNs5Actors(parsed.moduleName)).map(actor => actor.actorId),
  });
  if (!gate.ok) {
    return [updateStatus(context, mutationParent, step, hookSequential, 'completed', `Entity ${entityId} gate failed; finalizer will repair it. | ${formatNs5OntologyV3Gate(gate.issues)}${joinNote}`)];
  }
  // A gate that only warns is still a gate: without this the warning would be written nowhere
  // (the failure branch above is the only place the issues were ever formatted) — ns5_57.
  const warnings = gate.issues.filter(issue => issue.severity === 'warning');
  const suffix = warnings.length ? ` | ${formatNs5OntologyV3Gate(warnings)}` : '';
  return [updateStatus(context, mutationParent, step, hookSequential, 'completed', `Entity ${entityId} detail saved.${suffix}${joinNote}`)];
}

export function flatJoinOptions(
  entity: Ns5OntologyV3PlanDraft['entities'][number],
  moduleName: string,
): FlatJoinOptions {
  return {
    kind: entity.kind,
    moduleName,
    subtype: entity.subtype,
    roleBranches: roleBranchesFor(entity, moduleName),
  };
}

/** Branch ids the platform starting point always has, as the probe lists them. */
function roleBranchesFor(
  entity: Ns5OntologyV3PlanDraft['entities'][number],
  moduleName: string,
): string[] | undefined {
  if (entity.kind !== 'role' || !entity.subtype || !(entity.subtype in mdm.subtypes)) return undefined;
  const view = resolvePlatformEntity(mdm, entity.subtype as MdmSubtypeName, moduleName);
  const ids = view.details.map(branch => branch.id);
  if (!ids.includes('general')) ids.push('general');
  if (!ids.includes(moduleName)) ids.push(moduleName);
  return ids;
}

/** Where a module field has to have a trace: the request plus the journey prose. */
async function evidenceText(
  context: mls.msg.ExecutionContext,
  moduleName: string,
  moduleArtifact: Ns5ModuleArtifact,
  journeys: Ns5JourneyArtifact[],
): Promise<string> {
  const sourcePrompt = await readSourcePrompt(context, moduleName, moduleArtifact);
  return [sourcePrompt, formatJourneys(journeys)].join('\n');
}

async function finalizeOntology(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  parsed: OntologyArgs,
): Promise<mls.msg.AgentIntent[]> {
  const mutationParent = findMutableParent(context, parentStep);
  const plan = await readPlanDraft(parsed.moduleName);
  const moduleArtifact = await readModule(parsed.moduleName);
  // In a review repair a failure undoes the repair, as before; else what is missing goes to the log.
  const repair = ns5InReviewRepair(step.prompt);
  const where = displayPath(ontologyIndexFile(parsed.moduleName));
  const pending: Ns5LogEntry[] = [
    ...(await readJson<{ entries?: Ns5LogEntry[] }>(draftFile(parsed.moduleName, PLAN_PENDING_DRAFT)))?.entries || [],
    ...ns5SiblingEntries('ontology', (await readNs5SiblingSystems(await readNs5Siblings(parsed.moduleName))).errors),
  ];
  const missing: string[] = [];
  const [journeys, workflows, actors] = await Promise.all([
    readJourneys(parsed.moduleName),
    readWorkflows(parsed.moduleName),
    readNs5Actors(parsed.moduleName),
  ]);
  const gateContext = await ontologyGateContext(context, parsed.moduleName, moduleArtifact, journeys, workflows, actors);
  const invalid: string[] = [];
  // l4_p4_265 s3: the codes of the entity gates that rejected, for the failure record. A missing draft has none.
  const invalidCodes: string[] = [];
  const entityFeedback: Record<string, string> = {};
  const entities: Ns5OntologyEntityV3[] = [];
  const normalizations: Ns5OntologyV3Normalization[] = [];
  let removedNotice = '';
  const openIssues: Ns5PipelineOpenIssue[] = [];
  // Only the last round of this step's own budget concludes. A round judge35 schedules (round >= 10)
  // is the repair of that very defect: still open there, it fails as before, never approved.
  const lastOwnRound = parsed.entityRepairRound === MAX_ENTITY_REPAIR_ROUNDS;
  for (const planned of plan.entities) {
    const saved = await readJson<{ entity?: Ns5OntologyEntityV3; normalizations?: Ns5OntologyV3Normalization[] }>(
      entityDraftFile(parsed.moduleName, planned.entityId),
    );
    const entity = saved?.entity;
    // What only says "in use" again is sent back once; if it comes again, the code takes it out.
    const repeated = entity && parsed.entityRepairRound > 0 ? removeNs5InUseRepeats(entity, gateContext) : [];
    if (repeated.length) {
      const what = repeated.map(item => `${item.kind} ${item.id}`).join(', ');
      saved!.normalizations = [...(saved!.normalizations || []),
        { kind: 'inUseRepeatedRemoved', entityId: planned.entityId, detail: `WARNING: removed ${what}` }];
      await writeJson(entityDraftFile(parsed.moduleName, planned.entityId), saved);
      removedNotice += ` | WARNING: entity ${planned.entityId}: the code removed ${what}, which only said "in use" again`;
    }
    const gate = entity ? validateNs5OntologyEntityV3(entity, plan, gateContext) : null;
    const decideOnly = entity && gate && !gate.ok && lastOwnRound ? decideOnlyErrors(gate.issues) : [];
    if (decideOnly.length) {
      entities.push(entity!);
      normalizations.push(...(saved?.normalizations || []));
      openIssues.push(...decideOnly.map(issue => ({ code: issue.code, entityId: planned.entityId, message: issue.message })));
      invalidCodes.push(...decideOnly.map(issue => issue.code));
      continue;
    }
    if (!entity || !gate?.ok) {
      // l4_p4_463: with no round left the entity is written as it is; with no draft it leaves the list.
      if (parsed.entityRepairRound >= MAX_ENTITY_REPAIR_ROUNDS && !repair) {
        if (entity && gate) {
          entities.push(entity);
          normalizations.push(...(saved?.normalizations || []));
          pending.push(...ns5GateEntries('ontology', gate.issues, displayPath(ontologyEntityFile(parsed.moduleName, planned.entityId)), () => planned.entityId));
        } else {
          missing.push(planned.entityId);
          pending.push({ item: `ontology:${planned.entityId}`, type: 'error', what: 'missing', name: planned.entityId, where, why: `No readable draft of ${planned.entityId} after the repairs.`, todo: 'l4' });
        }
        continue;
      }
      invalid.push(planned.entityId);
      if (gate) invalidCodes.push(...ns5IssueCodes(gate.issues));
      // ns5_58: without this the repair round reran the entity blind — the model never saw the issue.
      // A missing draft with a schema rejection (l4_p4_40) carries those lines instead of "missing".
      const rejected = entity ? null : await readEntityRejection(parsed.moduleName, planned.entityId);
      entityFeedback[planned.entityId] = gate
        ? formatNs5OntologyV3Gate(gate.issues)
        : rejected?.joinIds
          ? `The flat list could not be joined. Ids: ${rejected.joinIds.join(', ') || '(none)'}`
          : rejected?.violations.length
            ? schemaRejectionFeedback(planned.entityId, rejected.violations)
            : `The draft of ${planned.entityId} is missing; write it again from the frozen plan.`;
      continue;
    }
    entities.push(entity);
    normalizations.push(...(saved?.normalizations || []));
  }
  if (invalid.length && parsed.entityRepairRound < MAX_ENTITY_REPAIR_ROUNDS) {
    return [
      ...await scheduleOntologyWave(context, mutationParent, plan, parsed.entityRepairRound + 1, invalid, await withJudgeFindings(parsed.moduleName, entityFeedback)),
      updateStatus(context, mutationParent, step, hookSequential, 'completed', `${invalid.length} invalid/missing entities; targeted parallel repair started: ${invalid.join(', ')}.`),
    ];
  }
  if (invalid.length) {
    // An entity concluded with the DECIDE open is still open when another one blocks: it is named too.
    const remaining = plan.entities.map(item => item.entityId)
      .filter(entityId => invalid.includes(entityId) || openIssues.some(issue => issue.entityId === entityId));
    throw ns5CheckFailure(
      `ontology30 entities remain invalid after repair: ${remaining.join(', ')}.`,
      ns5IssueCodes(invalidCodes.map(code => ({ code }))),
    );
  }
  if (missing.length) {
    if (!entities.length) throw new Error(`ontology30 has no readable entity: ${missing.join(', ')}.`);
    plan.entities = plan.entities.filter(item => !missing.includes(item.entityId));
    plan.relationships = plan.relationships.filter(row => !missing.includes(row.from) && !missing.includes(row.to));
    await writeJson(draftFile(parsed.moduleName, 'ontology30-plan'), plan);
  }
  // l4_p4_445: before the assembly asks for `status`, a column that already is the state takes that name.
  const renamed: Array<[entityId: string, column: string]> = [];
  for (const entity of entities) {
    const column = renameStatusColumn(entity, normalizations);
    if (column) renamed.push([entity.entityId, column]);
  }
  // l4_p4_422: a displayField the code resolved or picked is the plan's too, so both say the same.
  let displayMoved = false;
  for (const planned of plan.entities) {
    const written = entities.find(entity => entity.entityId === planned.entityId)?.displayField;
    if (!written || written === planned.displayField) continue;
    planned.displayField = written;
    displayMoved = true;
  }
  if (displayMoved) await writeJson(draftFile(parsed.moduleName, 'ontology30-plan'), plan);
  // A panel is not a table: an entity nobody writes, with no lifecycle and no link, is lifted into
  // `module.details` and leaves the ontology (ns5_42 T6, the v3 form of the v2 aggregate lift).
  const lift = liftNs5AggregateOnlyEntitiesV3(plan, entities, journeys, workflows);
  const index = assembleNs5OntologyIndexV3(lift.plan, moduleNamespaceDescription(parsed.moduleName));
  const repairEntities = async (entityIds: string[], feedback: Record<string, string>, cause: string): Promise<mls.msg.AgentIntent[]> => {
    return [
      ...await scheduleOntologyWave(context, mutationParent, lift.plan, parsed.entityRepairRound + 1, entityIds, await withJudgeFindings(parsed.moduleName, feedback)),
      updateStatus(context, mutationParent, step, hookSequential, 'completed', `${entityIds.length} entities ${cause}; targeted parallel repair started: ${entityIds.join(', ')}.`),
    ];
  };
  let assembly = validateNs5OntologyAssemblyV3(index, lift.entities, gateContext);
  let statusNotice = '';
  if (!assembly.ok) {
    // l4_p4_435: some errors of one entity only show on the assembly; they go back to it, same budget.
    const errors = assembly.issues.filter(issue => issue.severity === 'error');
    const assemblyFeedback: Record<string, string> = {};
    let attributed = 0;
    for (const { entityId } of lift.entities) {
      const own = errors.filter(issue => issue.path?.startsWith(`entities.${entityId}.`));
      if (own.length) assemblyFeedback[entityId] = formatNs5OntologyV3Gate(own);
      attributed += own.length;
    }
    const roundLeft = parsed.entityRepairRound < MAX_ENTITY_REPAIR_ROUNDS;
    if (attributed === errors.length && roundLeft) {
      return repairEntities(Object.keys(assemblyFeedback), assemblyFeedback, 'failed the ontology assembly');
    }
    // No round left and only the status column is missing: the states are on the entity, the code writes it.
    if (!roundLeft && errors.every(issue => issue.code === 'NS5_ONTOLOGY_LIFECYCLE_STATUS_COLUMN')) {
      for (const entity of lift.entities) {
        if (!assemblyFeedback[entity.entityId] || entity.kind !== 'entity') continue;
        const unnamed = writeStatusColumn(entity, normalizations);
        statusNotice += ` | entity ${entity.entityId}: the code wrote record.fields.status from lifecycleStates${
          unnamed.length ? `; the name of ${unnamed.join(', ')} is missing (the title is the state code)` : ''}`;
      }
      assembly = validateNs5OntologyAssemblyV3(index, lift.entities, gateContext);
    }
    if (!assembly.ok) {
      if (repair) throw ns5CheckFailure(formatNs5OntologyV3Gate(assembly.issues), ns5IssueCodes(assembly.issues));
      pending.push(...ns5GateEntries('ontology', assembly.issues, where, path => /^entities\.([A-Za-z0-9]+)/.exec(path)?.[1] || ''));
    }
  }
  if (lift.liftedEntityIds.length) {
    await writeJson(draftFile(parsed.moduleName, 'ontology30-plan'), lift.plan);
    await writeDefs(
      moduleFile(parsed.moduleName),
      `${parsed.moduleName}Module`,
      applyNs5ModuleDetails(moduleArtifact, lift.moduleDetails),
      'Ns5ModuleArtifact',
    );
  }
  const pipeline = await requirePipeline(parsed.moduleName);
  // An entity the lift took out of the ontology has no record left to repair.
  const stillOpen = openIssues.filter(issue => lift.entities.some(entity => entity.entityId === issue.entityId));
  const persist = (acceptErrors: boolean) => persistArtifacts(
    parsed.moduleName,
    lift.plan,
    index,
    lift.entities,
    [...normalizations, ...lift.normalizations],
    pipeline,
    journeys,
    lift.liftedEntityIds,
    stillOpen,
    acceptErrors,
  );
  let { artifactPaths, compile } = await persist(false);
  if (compile.status === 'errors') {
    // p4_20: a compile error of an entity file goes to that entity's targeted repair, same budget as
    // the gate. An error outside the entity files (index, lifted module) has no LLM to repair it.
    const errors = compile.errors || [];
    const compileFeedback: Record<string, string> = {};
    for (const entity of lift.entities) {
      const prefix = `${displayPath(ontologyEntityFile(parsed.moduleName, entity.entityId))}: `;
      const lines = errors.filter(line => line.startsWith(prefix));
      if (lines.length) compileFeedback[entity.entityId] = formatNs5CompileFeedback({ ...compile, errors: lines });
    }
    const failedIds = Object.keys(compileFeedback);
    const attributed = errors.filter(line => failedIds.some(id => line.startsWith(`${displayPath(ontologyEntityFile(parsed.moduleName, id))}: `)));
    if (failedIds.length && attributed.length === errors.length && parsed.entityRepairRound < MAX_ENTITY_REPAIR_ROUNDS) {
      return repairEntities(failedIds, compileFeedback, 'failed the Studio compile');
    }
    if (repair) throw new Error(formatNs5CompileFeedback(compile));
    pending.push(ns5CompileEntry('ontology', where, errors));
    ({ artifactPaths } = await persist(true));
  }
  const citedErrors = await renameCitedColumns(parsed.moduleName, renamed);
  if (citedErrors) {
    if (repair) throw new Error(citedErrors.join('\n'));
    pending.push(ns5CompileEntry('ontology', where, citedErrors));
  }
  await ns5LogConclude(context, parsed.moduleName, 'ontology', pending);
  const intents: mls.msg.AgentIntent[] = [];
  if (!hasPlanId(context, 'ontology30-done')) {
    intents.push(doneAnchor(context, mutationParent, parsed.moduleName, artifactPaths));
  }
  const openNotice = stillOpen.map(issue => ` | entity ${issue.entityId} concluded with ${issue.code} for judge35 to repair: ${issue.message}`).join('');
  intents.push(updateStatus(context, mutationParent, step, hookSequential, 'completed', `ontology30 approved: ${artifactPaths.join(', ')}${openNotice}${statusNotice}${removedNotice}`));
  return intents;
}

/**
 * l4_p4_445: the model declared a lifecycle and kept the state in a column of another name. Exactly one `enum`
 * column with the states as its values is the status: it takes the name, with its own titles, and so does
 * whoever cites it on the table. Returns the old name; '' when the table stays as it is.
 */
function renameStatusColumn(entity: Ns5OntologyEntityV3, normalizations: Ns5OntologyV3Normalization[]): string {
  if (entity.kind !== 'entity' || !entity.lifecycleStates?.length || entity.record.fields.status) return '';
  const states = new Set(entity.lifecycleStates.map(item => item.state));
  const same = Object.entries(entity.record.fields).filter(([, field]) => {
    if (field.type !== 'enum' || field.derived || field.collection) return false;
    const codes = new Set((field.values ?? []).map(value => typeof value === 'string' ? value : value.value));
    return codes.size === states.size && [...codes].every(code => states.has(code));
  });
  if (same.length !== 1) return '';
  const column = same[0][0];
  const cite = (id: string) => id === column ? 'status' : id;
  entity.record.fields = Object.fromEntries(Object.entries(entity.record.fields).map(([id, field]) =>
    [cite(id), id === column ? { ...field, indexed: true, filledBy: 'module' as const } : field]));
  entity.displayField = cite(entity.displayField);
  if (entity.uniqueKeys) entity.uniqueKeys = entity.uniqueKeys.map(key => key.map(cite));
  if (entity.transitions) {
    entity.transitions = entity.transitions.map(item => item.payload ? { ...item, payload: item.payload.map(cite) } : item);
  }
  normalizations.push({
    kind: 'statusColumnFromEnum',
    entityId: entity.entityId,
    detail: `record.fields.${column} → record.fields.status: its values are the lifecycleStates ${[...states].join('|')}`,
  });
  return column;
}

/**
 * In a repair, access and integration already exist and cite `Entity.<column>` by the old name: the files, and
 * the drafts `access60` and `integration70` start their own repair from.
 */
async function renameCitedColumns(moduleName: string, renamed: ReadonlyArray<readonly [string, string]>): Promise<string[] | undefined> {
  if (!renamed.length) return undefined;
  const names = new Map(renamed.map(([entityId, column]) => [`${entityId}.${column}`, `${entityId}.status`]));
  let cited = false;
  const cite = (ref: string): string => {
    const name = names.get(ref);
    if (name) cited = true;
    return name ?? ref;
  };
  // Each says whether it changed anything, so a file that cites no renamed column is not written.
  const citeGrants = (access: Pick<Ns5AccessArtifact, 'grants'> | null): boolean => {
    cited = false;
    for (const { disclosure } of access?.grants ?? []) {
      if (disclosure.allowedFields) disclosure.allowedFields = disclosure.allowedFields.map(cite);
      if (disclosure.deniedFields) disclosure.deniedFields = disclosure.deniedFields.map(cite);
    }
    return cited;
  };
  const citeRows = (integration: Pick<Ns5IntegrationArtifact, 'inbound' | 'outbound'> | null): boolean => {
    cited = false;
    for (const item of [...integration?.inbound ?? [], ...integration?.outbound ?? []]) {
      if (item.maps) item.maps = item.maps.map(row => ({ ...row, field: cite(row.field) }));
      if (item.carries) item.carries = item.carries.map(cite);
    }
    return cited;
  };
  const written: Array<ReturnType<typeof accessFile>> = [];
  const access = await readDefsJson<Ns5AccessArtifact>(accessFile(moduleName));
  if (citeGrants(access)) {
    await writeDefs(accessFile(moduleName), `${moduleName}Access`, access, 'Ns5AccessArtifact');
    written.push(accessFile(moduleName));
  }
  const integration = await readDefsJson<Ns5IntegrationArtifact>(integrationFile(moduleName));
  if (citeRows(integration)) {
    await writeDefs(integrationFile(moduleName), `${moduleName}Integration`, integration, 'Ns5IntegrationArtifact');
    written.push(integrationFile(moduleName));
  }
  const accessDraft = await readJson<Ns5AccessArtifact>(draftFile(moduleName, 'access60'));
  if (citeGrants(accessDraft)) await writeJson(draftFile(moduleName, 'access60'), accessDraft);
  const integrationDraft = await readJson<Ns5IntegrationArtifact>(draftFile(moduleName, 'integration70'));
  if (citeRows(integrationDraft)) await writeJson(draftFile(moduleName, 'integration70'), integrationDraft);
  if (!written.length) return undefined;
  const compile = await compileNs5Defs(written);
  return compile.status === 'errors' ? compile.errors || [] : undefined;
}

/**
 * l4_p4_435: one enum value per lifecycle state. A value the entity already titled keeps its name; the
 * others are titled with the state code and are returned: the module language has no name for them.
 */
function writeStatusColumn(
  entity: Extract<Ns5OntologyEntityV3, { kind: 'entity' }>,
  normalizations: Ns5OntologyV3Normalization[],
): string[] {
  const states = (entity.lifecycleStates ?? []).map(item => item.state);
  const previous = entity.record.fields.status;
  const unnamed: string[] = [];
  const values = states.map(state => {
    for (const value of previous?.values ?? []) {
      if (typeof value !== 'string' && value.value === state && value.title) return value;
    }
    unnamed.push(state);
    return { value: state, title: state };
  });
  entity.record.fields = {
    ...entity.record.fields,
    status: { ...(previous ?? { required: true, filledBy: 'module', title: 'status' }), type: 'enum', indexed: true, values: values as [typeof values[number], ...typeof values] },
  };
  normalizations.push({
    kind: 'statusColumnFromLifecycle',
    entityId: entity.entityId,
    detail: `record.fields.status: enum, indexed, values copied from lifecycleStates ${states.join('|')}${
      unnamed.length ? `; title is the state code for ${unnamed.join('|')}` : ''}`,
  });
  return unnamed;
}

async function ontologyGateContext(
  context: mls.msg.ExecutionContext,
  moduleName: string,
  moduleArtifact: Ns5ModuleArtifact,
  journeys: Ns5JourneyArtifact[],
  workflows: Ns5WorkflowsArtifact | null,
  actors: readonly Ns5ModuleActor[],
) {
  return {
    moduleName,
    mdm,
    tdm,
    ddm,
    journeys,
    workflows,
    evidenceText: await evidenceText(context, moduleName, moduleArtifact, journeys),
    actors: actors.map(actor => actor.actorId),
  };
}

/**
 * The entity gate of this step over the entity files as they are now, by entityId: what a later step
 * changed around them is read here. Only error issues, one line each; an entity that passes is absent.
 */
export async function checkNs5OntologyEntityFiles(
  context: mls.msg.ExecutionContext,
  moduleName: string,
): Promise<Record<string, string[]>> {
  const plan = await readPlanDraft(moduleName);
  const [moduleArtifact, journeys, workflows, actors] = await Promise.all([
    readModule(moduleName),
    readJourneys(moduleName),
    readWorkflows(moduleName),
    readNs5Actors(moduleName),
  ]);
  const gateContext = await ontologyGateContext(context, moduleName, moduleArtifact, journeys, workflows, actors);
  const found: Record<string, string[]> = {};
  for (const { entityId } of plan.entities) {
    const entity = await readDefsJson<Ns5OntologyEntityV3>(ontologyEntityFile(moduleName, entityId));
    if (!entity) continue;
    const errors = validateNs5OntologyEntityV3(entity, plan, gateContext).issues.filter(issue => issue.severity === 'error');
    if (errors.length) found[entityId] = errors.map(issue => formatNs5OntologyV3Gate([issue]));
  }
  return found;
}

function entityWaveTitle(repairRound: number): string {
  // Round 20 is the repair the reread asked for (review72).
  if (repairRound >= 20) return 'Ontology · fix (review) {{completed}}/{{total}}';
  if (repairRound >= 10) return 'Detailing {{completed}}/{{total}} ontology entities, failed {{failed}}';
  if (repairRound === 0) return 'Ontology · detail {{completed}}/{{total}}';
  return `Ontology · fix ${repairRound}`;
}

function moduleNamespaceDescription(moduleName: string): string {
  return `Branch details.${moduleName} of the master records this module has a role on; only this module writes it.`;
}

async function persistArtifacts(
  moduleName: string,
  plan: Ns5OntologyV3PlanDraft,
  index: ReturnType<typeof assembleNs5OntologyIndexV3>,
  entities: Ns5OntologyEntityV3[],
  entityNormalizations: Ns5OntologyV3Normalization[],
  pipeline: Ns5PipelineState,
  journeys: Ns5JourneyArtifact[],
  liftedAggregateEntities: string[] = [],
  openIssues: Ns5PipelineOpenIssue[] = [],
  acceptErrors = false,
): Promise<{ artifactPaths: string[]; compile: Ns5CompileRecord }> {
  const artifactPaths: string[] = [];
  for (const entity of entities) {
    artifactPaths.push(
      await writeDefs(
        ontologyEntityFile(moduleName, entity.entityId),
        `${moduleName}Entity${entity.entityId}`,
        entity,
        'Ns5OntologyEntityV3',
      ),
    );
  }
  artifactPaths.push(
    await writeDefs(ontologyIndexFile(moduleName), `${moduleName}OntologyIndex`, index, 'Ns5OntologyIndexV3'),
  );
  // p4_20: the compiler is the last gate; errors go back to the entity repair, never approved.
  const compile = await compileNs5Defs([
    ...entities.map(entity => ontologyEntityFile(moduleName, entity.entityId)),
    ontologyIndexFile(moduleName),
    ...(liftedAggregateEntities.length ? [moduleFile(moduleName)] : []),
  ]);
  if (compile.status === 'errors' && !acceptErrors) {
    await writeStepState(pipeline, { status: 'running', updatedAt: new Date().toISOString(), artifactPaths, compile });
    return { artifactPaths, compile };
  }
  const removedOrphans = await reconcileModuleDefs(moduleName, 'ontology', entities.map(entity => entity.entityId));
  const normalizations = [...(plan.normalizations || []), ...entityNormalizations];
  const citedRules = collectNs5CitedRulesV3(entities);
  const citedCapabilities = collectNs5CitedCapabilitiesV3(entities);
  const cited = collectNs5CitedEntitiesV3(journeys);
  const uncitedEntities = entities.map(entity => entity.entityId).filter(entityId => !cited.has(entityId));
  await writeJson(draftFile(moduleName, 'ontology30'), {
    plan,
    entities,
    relationships: index.relationships,
    removedOrphans,
    liftedAggregateEntities,
    ...(openIssues.length ? { openIssues } : {}),
    ...(normalizations.length ? { normalizations } : {}),
  });
  await writeStepState(pipeline, {
    status: 'approved',
    updatedAt: new Date().toISOString(),
    artifactPaths,
    uncitedEntities,
    liftedAggregateEntities,
    compile,
    ...(openIssues.length ? { openIssues } : {}),
    ...(normalizations.length ? { normalizations } : {}),
    ...(citedRules.length ? { citedRules } : {}),
    ...(citedCapabilities.length ? { citedCapabilities } : {}),
    ...(pipeline.invocation.fast ? { autoReason: 'fast' } : {}),
  });
  return { artifactPaths, compile };
}

/** Own waves (rounds 0, 1, 2) insert a code judge before finalize. Rounds 10 and 20 do not. */
export async function scheduleOntologyWave(
  context: mls.msg.ExecutionContext,
  hostStep: mls.msg.AIAgentStep,
  plan: Ns5OntologyV3PlanDraft,
  round: number,
  entityIds = plan.entities.map(entity => entity.entityId),
  entityFeedback: Record<string, string> = {},
): Promise<mls.msg.AgentIntent[]> {
  const parallel = parallelEntityStep(context, hostStep, NS5_AGENT_NAME, plan, round, entityIds, entityFeedback);
  const waveId = String(parallel.step.planning?.planId || '');
  if (round < 10 && round < MAX_ENTITY_REPAIR_ROUNDS) {
    return [parallel, addStep(context, hostStep, judgeGateStep(plan.moduleName, round, entityIds, [waveId]))];
  }
  return [parallel, addStep(context, hostStep, createFinalizeStep(plan.moduleName, round, [waveId]))];
}

/** The gate waited out the wave. Open the judge fan and the check inside it, then finish. */
async function openJudgeFan(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  parsed: OntologyArgs,
): Promise<mls.msg.AgentIntent[]> {
  const plan = await readPlanDraft(parsed.moduleName);
  const entityIds = parsed.entityIds.filter(entityId => plan.entities.some(entity => entity.entityId === entityId));
  const fan = parallelJudgeStep(context, step, plan, parsed.entityRepairRound, entityIds);
  const fanId = fan.step.type === 'agent' ? String(fan.step.planning?.planId || '') : '';
  return [
    fan,
    // The check sits beside the gate. Inside it, the host would keep the gate open and nest the next waves under it.
    addStep(context, findMutableParent(context, parentStep), createFinalizeStep(parsed.moduleName, parsed.entityRepairRound, [fanId])),
    updateStatus(context, parentStep, step, hookSequential, 'completed', `opened ${entityIds.length} ontology judges`),
  ];
}

async function withJudgeFindings(moduleName: string, feedback: Record<string, string>): Promise<Record<string, string>> {
  const next = { ...feedback };
  for (const entityId of Object.keys(next)) {
    const saved = await readJson<{ findings?: string[] }>(judgeDraftFile(moduleName, entityId));
    const extra = (saved?.findings || []).filter(line => line && !next[entityId].includes(line));
    if (extra.length) next[entityId] = `${next[entityId]}\n${extra.join('\n')}`;
  }
  return next;
}

async function concludeTableJudge(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  parsed: OntologyArgs,
  entityId: string,
): Promise<mls.msg.AgentIntentUpdateStatus> {
  const plan = await readPlanDraft(parsed.moduleName);
  const moduleArtifact = await readModule(parsed.moduleName);
  const [journeys, workflows, actors] = await Promise.all([
    readJourneys(parsed.moduleName),
    readWorkflows(parsed.moduleName),
    readNs5Actors(parsed.moduleName),
  ]);
  const saved = await readJson<{ entity?: Ns5OntologyEntityV3 }>(entityDraftFile(parsed.moduleName, entityId));
  const gateContext = await ontologyGateContext(context, parsed.moduleName, moduleArtifact, journeys, workflows, actors);
  const gate = saved?.entity ? validateNs5OntologyEntityV3(saved.entity, plan, gateContext) : null;
  const findings = gate ? judgeFindingLines(gate.issues.filter(issue => issue.severity === 'error')) : [
    `The draft of ${entityId} is missing; write it again from the frozen plan.`,
  ];
  await writeJson(judgeDraftFile(parsed.moduleName, entityId), { findings });
  const trace = findings.length ? `Entity ${entityId} judge: ${findings.join(' | ')}` : `Entity ${entityId} judge: no finding.`;
  return updateStatus(context, parentStep, step, hookSequential, 'completed', trace);
}

export function parallelEntityStep(
  context: mls.msg.ExecutionContext,
  hostStep: mls.msg.AIAgentStep,
  agentName: string,
  plan: Ns5OntologyV3PlanDraft,
  repairRound: number,
  entityIds = plan.entities.map(entity => entity.entityId),
  entityFeedback: Record<string, string> = {},
): mls.msg.AgentIntentAddStep {
  if (!context.task) throw new Error('[agentNewSolution5:ontology30] task invalid');
  if (!entityIds.length) throw new Error('ontology30 entity fan-out cannot be empty.');
  const planId = `ontology30-entities-${repairRound}`;
  return {
    type: 'add-step',
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task.PK,
    parentStepId: hostStep.stepId,
    step: {
      type: 'agent',
      stepId: 0,
      interaction: {
        input: [{ type: 'system', content: '<!-- modelType: reasoning -->' }],
        cost: 0,
        trace: [`queued ${entityIds.length} ontology30 entities with maxParallel=${NS5_ONTOLOGY_V3_MAX_PARALLEL}`],
        payload: null,
      },
      stepTitle: entityWaveTitle(repairRound),
      status: 'in_progress',
      nextSteps: [],
      agentName,
      onFailure: 'wait_after_prompt',
      prompt: JSON.stringify({
        planId: 'ontology30',
        moduleName: plan.moduleName,
        ...(Object.keys(entityFeedback).length ? { entityFeedback } : {}),
      }),
      rags: [],
      planning: { planId, dependsOn: [], executionMode: 'parallel_dynamic', executionHost: 'client' },
    } as mls.msg.AIAgentStep,
    executionMode: { type: 'parallel', args: entityIds.map(entityId => `entity:${entityId}`), maxParallel: NS5_ONTOLOGY_V3_MAX_PARALLEL },
  };
}

export function createFinalizeStep(moduleName: string, entityRepairRound: number, dependsOn: string[]): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: entityRepairRound >= 10 ? `Finalize ontology · ${entityRepairRound}` : 'Ontology · check',
    status: dependsOn.length ? 'waiting_dependency' : 'waiting_human_input',
    nextSteps: [],
    agentName: NS5_AGENT_NAME,
    prompt: JSON.stringify({ planId: 'ontology30', moduleName, stage: 'finalize', entityRepairRound }),
    rags: [],
    planning: {
      planId: `ontology30-finalize-${entityRepairRound}`,
      dependsOn,
      executionMode: 'sequential',
      executionHost: 'client',
    },
  };
}


async function readModule(moduleName: string): Promise<Ns5ModuleArtifact> {
  if (!moduleName) throw new Error('ontology30 needs a moduleName.');
  const artifact = await readDefsJson<Ns5ModuleArtifact>(moduleFile(moduleName));
  if (!artifact) throw new Error(`module.defs.ts is missing for ${moduleName}; module10 must run first.`);
  const pipeline = await readPipeline(moduleName);
  if (pipeline?.steps.journeys20?.status !== 'approved') {
    throw new Error(`journeys20 must be approved before ontology30 (${moduleName}).`);
  }
  // ns5_49: the ontology honours the entities and transitions the process stages cite, so it waits
  // for workflows50 too.
  if (pipeline?.steps.workflows50?.status !== 'approved') {
    throw new Error(`workflows50 must be approved before ontology30 (${moduleName}).`);
  }
  return artifact;
}

async function readJourneys(moduleName: string): Promise<Ns5JourneyArtifact[]> {
  const index = await readDefsJson<Ns5JourneyIndexArtifact>(journeyIndexFile(moduleName));
  if (!index) throw new Error(`journeys/index.defs.ts is missing for ${moduleName}; journeys20 must run first.`);
  const journeys: Ns5JourneyArtifact[] = [];
  for (const entry of index.journeys) {
    const artifact = await readDefsJson<Ns5JourneyArtifact>(journeyFile(moduleName, entry.journeyId));
    if (artifact) journeys.push(artifact);
  }
  return journeys;
}

/**
 * ns5_49: workflows50 runs before this step, so `workflows.defs.ts` is on disk. It is missing only on
 * a module recorded under flow v1, and then there is simply nothing cited forward — `null`, not a throw.
 */
async function readWorkflows(moduleName: string): Promise<Ns5WorkflowsArtifact | null> {
  return await readDefsJson<Ns5WorkflowsArtifact>(workflowsFile(moduleName));
}

async function readPlanDraft(moduleName: string): Promise<Ns5OntologyV3PlanDraft> {
  const plan = await readJson<Ns5OntologyV3PlanDraft>(draftFile(moduleName, 'ontology30-plan'));
  if (!plan?.entities?.length) throw new Error(`ontology30 plan draft is missing for ${moduleName}.`);
  return plan;
}

/**
 * ns5_52b achado 4: the `entity-` segment keeps an entity called `Plan` off the plan draft
 * (`ontology30-plan-draft.json`), which on a case-insensitive file system (APFS) overwrote it and
 * failed the step with "ontology30 plan draft is missing". Lower-casing the id would make the
 * collision certain on every OS instead.
 */
export function entityDraftFile(moduleName: string, entityId: string) {
  return draftFile(moduleName, `ontology30-entity-${entityId}`);
}

/** Same `draftFile` suffix as the entity draft: `ontology30-entity-<id>-rejected-draft.json`. */
function entityRejectionFile(moduleName: string, entityId: string) {
  return draftFile(moduleName, `ontology30-entity-${entityId}-rejected`);
}

const SCHEMA_VIOLATIONS_HEADING = '## Schema violations';
const MAX_SCHEMA_VIOLATIONS = 20;

/**
 * Lines under `## Schema violations` in the entity step trace. A trace entry is often a JSON
 * string whose own `trace` holds `[provider-failure] {…}` with the heading inside `adminDetail`.
 * No heading means an empty list — the caller still records the rejection.
 */
function schemaViolationsFromTrace(trace: unknown): string[] {
  const texts: string[] = [];
  const visit = (value: unknown): void => {
    if (typeof value === 'string') {
      texts.push(value);
      const parsed = parseMaybeJson(value);
      if (parsed !== value) visit(parsed);
      const marker = '[provider-failure] ';
      const at = value.indexOf(marker);
      if (at >= 0) {
        const failure = parseMaybeJson(value.slice(at + marker.length));
        if (failure !== value.slice(at + marker.length)) visit(failure);
      }
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }
    if (isRecord(value)) {
      if (typeof value.adminDetail === 'string') texts.push(value.adminDetail);
      if ('trace' in value) visit(value.trace);
    }
  };
  visit(trace);
  const found: string[] = [];
  const seen = new Set<string>();
  for (const text of texts) {
    for (const line of schemaViolationLines(text)) {
      if (seen.has(line)) continue;
      seen.add(line);
      found.push(line);
      if (found.length >= MAX_SCHEMA_VIOLATIONS) return found;
    }
  }
  return found;
}

async function readEntityRejection(
  moduleName: string,
  entityId: string,
): Promise<{ violations: string[]; joinIds?: string[] }> {
  const saved = await readJson<{ violations?: unknown; joinIds?: unknown }>(entityRejectionFile(moduleName, entityId));
  const violations = Array.isArray(saved?.violations)
    ? saved.violations.filter((line): line is string => typeof line === 'string' && line.trim().length > 0)
    : [];
  if (!saved || !('joinIds' in saved)) return { violations };
  const joinIds = Array.isArray(saved.joinIds)
    ? saved.joinIds.filter((id): id is string => typeof id === 'string')
    : [];
  return { violations, joinIds };
}

function schemaRejectionFeedback(entityId: string, violations: string[]): string {
  return [
    `The previous submitNs5Entity call for ${entityId} was rejected by the tool schema:`,
    ...violations,
    'Write it again from the frozen plan and send every required property.',
  ].join('\n');
}

function schemaViolationLines(text: string): string[] {
  const at = text.indexOf(SCHEMA_VIOLATIONS_HEADING);
  if (at < 0) return [];
  const lines: string[] = [];
  for (const raw of text.slice(at + SCHEMA_VIOLATIONS_HEADING.length).split('\n')) {
    const line = raw.trim();
    if (!line) {
      if (lines.length) break;
      continue;
    }
    if (!line.startsWith('- ')) break;
    lines.push(line);
    if (lines.length >= MAX_SCHEMA_VIOLATIONS) break;
  }
  return lines;
}

async function removeDraft(fileInfo: ReturnType<typeof draftFile>): Promise<void> {
  const stored = mls.stor.files[mls.stor.getKeyToFile(fileInfo)];
  if (!stored || stored.status === 'deleted') return;
  const { deleteFile } = await import('/_102027_/l2/libStor.js');
  await deleteFile(stored);
}

async function requirePipeline(moduleName: string): Promise<Ns5PipelineState> {
  const pipeline = await readPipeline(moduleName);
  if (!pipeline) throw new Error(`pipeline.json is missing for ${moduleName}.`);
  return pipeline;
}

async function writeStepState(
  pipeline: Ns5PipelineState,
  next: Ns5PipelineState['steps']['ontology30'] & { status: 'running' | 'approved' | 'failed'; updatedAt: string },
): Promise<Ns5PipelineState> {
  const updated = markNs5Step(pipeline, 'ontology30', next);
  await writePipeline(updated);
  return updated;
}

async function recordFailure(moduleName: string, error: string, codes: readonly string[] = []): Promise<void> {
  if (!moduleName) return;
  try {
    const pipeline = await readPipeline(moduleName);
    if (!pipeline) return;
    await writePipeline(markNs5Step(pipeline, 'ontology30', {
      status: 'failed',
      updatedAt: new Date().toISOString(),
      error,
      ...ns5CodesField(codes),
    }));
  } catch { /* task trace remains the fallback */ }
}

async function readSourcePrompt(
  context: mls.msg.ExecutionContext,
  moduleName: string,
  moduleArtifact: Ns5ModuleArtifact,
): Promise<string> {
  if (moduleName) {
    const pipeline = await readPipeline(moduleName);
    if (pipeline?.sourcePrompt) return pipeline.sourcePrompt;
  }
  return moduleArtifact.sourcePrompt || memoryString(context, 'sourcePrompt');
}

function resolveArgs(context: mls.msg.ExecutionContext, value: unknown): OntologyArgs {
  const root = parseRecord(value);
  const stage = text(root.stage);
  return {
    planId: text(root.planId) || 'ontology30',
    moduleName: text(root.moduleName) || memoryString(context, 'moduleName'),
    stage: stage === 'settings' || stage === 'finalize' || stage === 'judge' ? stage : 'plan',
    repairAttempt: integer(root.repairAttempt),
    transportAttempt: integer(root.transportAttempt),
    entityRepairRound: integer(root.entityRepairRound),
    gateFeedback: text(root.gateFeedback),
    entityIds: Array.isArray(root.entityIds) ? root.entityIds.filter((item): item is string => typeof item === 'string' && item.length > 0) : [],
    entityFeedback: textRecord(root.entityFeedback),
  };
}

/**
 * ns5_58: a fan-out child resolves its args from a stub — it must not inherit the host's stage or
 * repair counters. Its gate issues live only on the parent step prompt, so they are carried over.
 */
export function ns5OntologyChildArgs(context: mls.msg.ExecutionContext, hostPrompt: unknown): OntologyArgs {
  const host = resolveArgs(context, hostPrompt);
  return resolveArgs(context, JSON.stringify({ planId: 'ontology30', entityFeedback: host.entityFeedback }));
}

/**
 * ns5_58: the entity fan-out is one step for every entity, so a repair round cannot carry a single
 * feedback string — the issues travel keyed by entityId and each prompt reads only its own.
 */
export function ns5EntityGateFeedback(parsed: Pick<OntologyArgs, 'gateFeedback' | 'entityFeedback'>, entityId: string): string {
  return parsed.entityFeedback[entityId] || parsed.gateFeedback;
}

function formatActors(actors: Ns5ModuleActor[]): string {
  if (!actors.length) return '(none)';
  return actors.map(actor => `- ${actor.actorId} (${actor.kind}, ${actor.origin}): ${actor.title} — ${actor.description}`).join('\n');
}

function formatJourneys(journeys: Ns5JourneyArtifact[]): string {
  if (!journeys.length) return '(none)';
  return journeys.map(journey => [
    `### ${journey.journeyId} (${journey.business.actorRef})`,
    journey.business.title,
    journey.business.goal,
    ...journey.business.steps.map(step => {
      const affects = step.affects?.length ? ` affects=${step.affects.join(',')}` : '';
      const effect = step.effect ? ` effect=${step.effect}` : '';
      const transition = step.effect === 'transition' && step.transitionRef ? ` transitionRef=${step.transitionRef}` : '';
      const decide = step.kind === 'decide' ? ' decide' : '';
      return `- ${step.stepId} ${step.kind} ${step.entity}${affects}${effect}${transition}${decide}: ${step.description}`;
    }),
  ].join('\n')).join('\n\n');
}

/**
 * ns5_49: a transition may be cited by a journey act (a person applies it) or by a process stage
 * (nobody does — the process owns it, and `by` is written as `[]`). Both are listed, tagged.
 */
function formatCitedTransitions(
  journeys: Ns5JourneyArtifact[],
  workflows: Ns5WorkflowsArtifact | null | undefined,
  entityId: string,
): string {
  const lines = collectNs5CitedTransitions(journeys)
    .filter(item => item.entityId === entityId)
    .map(item => `- ${item.transitionId} by ${item.actorRef} (${item.stepId})`);
  const byJourney = new Set(
    collectNs5CitedTransitions(journeys).filter(item => item.entityId === entityId).map(item => item.transitionId),
  );
  for (const stage of collectNs5CitedProcessStages(workflows)) {
    if (stage.entityId !== entityId || stage.effect !== 'transition' || !stage.transitionId) continue;
    if (byJourney.has(stage.transitionId)) continue;
    lines.push(`- ${stage.transitionId} by: (process) (${stage.processId}.${stage.taskId})`);
  }
  return lines.length ? lines.join('\n') : '(none)';
}

/** The `mechanical`/`llm` stages, all of them or only the ones writing `entityId`. */
function formatProcessStages(workflows: Ns5WorkflowsArtifact | null | undefined, entityId: string): string {
  const lines = collectNs5CitedProcessStages(workflows)
    .filter(stage => !entityId || stage.entityId === entityId)
    .map(stage => {
      const transition = stage.effect === 'transition' && stage.transitionId ? ` transitionRef=${stage.transitionId}` : '';
      return `- ${stage.processId}.${stage.taskId} ${stage.entityId} effect=${stage.effect}${transition}`;
    });
  return lines.length ? lines.join('\n') : '(none)';
}

function journeyTouches(journey: Ns5JourneyArtifact, entityId: string): boolean {
  return journey.business.steps.some(step => step.entity === entityId || step.affects?.includes(entityId));
}

function promptReady(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  hookSequential: number,
  args: string,
  systemPrompt: string,
  humanPrompt: string,
  tool: mls.msg.LLMTool,
): mls.msg.AgentIntentPromptReady {
  return {
    type: 'prompt_ready',
    args,
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    hookSequential,
    parentStepId: parentStep.stepId,
    systemPrompt,
    humanPrompt,
    tools: [tool],
    toolChoice: { type: 'function', function: { name: tool.function.name } },
  };
}

function doneAnchor(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  moduleName: string,
  artifactPaths: string[],
): mls.msg.AgentIntentAddStep {
  return addStep(context, parentStep, {
    type: 'result',
    stepId: 0,
    interaction: null,
    stepTitle: 'Ontology done',
    status: 'completed',
    nextSteps: [],
    result: JSON.stringify({ moduleName, artifactPaths, completedStep: 'ontology30', nextStep: 'rules40' }),
    planning: { planId: 'ontology30-done', dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
  } as mls.msg.AIResultStep);
}

function addStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIPayload,
): mls.msg.AgentIntentAddStep {
  return {
    type: 'add-step',
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    parentStepId: parentStep.stepId,
    step,
  };
}

function hasPlanId(context: mls.msg.ExecutionContext, planId: string): boolean {
  return getAllSteps(context.task?.iaCompressed?.nextSteps).some(step => step.planning?.planId === planId);
}

function findMutableParent(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
): mls.msg.AIAgentStep {
  const all = getAllSteps(context.task?.iaCompressed?.nextSteps);
  const current = all.find(item => item.stepId === parentStep.stepId);
  if (isOpenAgent(current)) return current;
  const owner = all.find(candidate => isOpenAgent(candidate)
    && (candidate.nextSteps?.some(child => child.stepId === parentStep.stepId)
      || candidate.interaction?.payload?.some(child => child.stepId === parentStep.stepId)));
  if (isOpenAgent(owner)) return owner;
  const root = context.task?.iaCompressed?.nextSteps?.[0];
  return root?.type === 'agent' ? root : parentStep;
}

function isOpenAgent(step: mls.msg.AIPayload | undefined): step is mls.msg.AIAgentStep {
  return step?.type === 'agent' && step.status !== 'completed' && step.status !== 'failed';
}

function readPromptFailure(step: mls.msg.AIAgentStep, fallback: string): string {
  const payload = step.interaction?.payload?.[0];
  const recordValue = isRecord(payload) ? payload : parseRecord(payload);
  if (typeof recordValue.result === 'string' && recordValue.result.trim()) return recordValue.result.trim();
  return fallback;
}

function parseRecord(value: unknown): Record<string, unknown> {
  const parsed = parseMaybeJson(value);
  return isRecord(parsed) ? parsed : {};
}

function parseMaybeJson(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const clean = value.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(clean); } catch { return value; }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function textRecord(value: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!isRecord(value)) return out;
  for (const [key, item] of Object.entries(value)) {
    const content = text(item);
    if (content) out[key] = content;
  }
  return out;
}

function integer(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : 0;
}

function memoryString(context: mls.msg.ExecutionContext, key: string): string {
  const value = context.task?.iaCompressed?.longMemory?.[key];
  return typeof value === 'string' ? value.trim() : '';
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

NS5_STEP_HOOKS.ontology30 = {
  beforePromptStep: beforeNs5OntologyPromptStep,
  afterPromptStep: afterNs5OntologyPromptStep,
};
