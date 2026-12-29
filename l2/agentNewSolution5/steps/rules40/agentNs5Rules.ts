/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/rules40/agentNs5Rules.ts" enhancement="_blank"/>

import { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { getAllSteps } from '/_102027_/l2/aiAgentHelper.js';
import {
  createNs5RetryStep,
  markNs5Step,
  ns5CheckFailure,
  ns5CodesField,
  ns5ErrorCodes,
  ns5IssueCodes,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import {
  ns5CompileEntry,
  ns5GateEntries,
  ns5InReviewRepair,
  ns5LogBegin,
  ns5LogConclude,
  ns5LogStop,
  type Ns5LogEntry,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Log.js';
import { compileNs5Defs, formatNs5CompileFeedback } from '/_102035_/l2/agentNewSolution5/helpers/ns5Compile.js';
import { readNs5OperationBlock } from '/_102035_/l2/solution/operationBlock.js';
import {
  NS5_STEP_HOOKS,
  drainWaitingSiblings,
  updateStatus,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Dispatch.js';
import {
  displayPath,
  draftFile,
  journeyFile,
  journeyIndexFile,
  moduleFile,
  ontologyEntityFile,
  ontologyIndexFile,
  readAgentJson,
  readAgentText,
  readDefsJson,
  readJson,
  readPipeline,
  rulesFile,
  writeDefs,
  writeJson,
  writePipeline,
} from '/_102035_/l2/solution/fs.js';
import { createStrictArtifactTool, unwrapArtifactPayload } from '/_102035_/l2/solution/lib.js';
import {
  isNs5OntologyV3Entity,
  ns5OntologyEntityIds,
  ns5OntologyEntityViews,
  ns5OntologyV3FieldLines,
  type Ns5OntologyAnyIndex,
  type Ns5OntologyEntityViewItem,
} from '/_102035_/l2/solution/ontologyView.js';
import {
  isNs5OntologyEntityV3,
  type Ns5CompileRecord,
  type Ns5JourneyArtifact,
  type Ns5JourneyIndexArtifact,
  type Ns5ModuleArtifact,
  type Ns5OntologyAnyEntity,
  type Ns5OntologyEntityV3,
  type Ns5PipelineNormalization,
  type Ns5PipelineState,
} from '/_102035_/l2/solution/types.js';
import { collectNs5CitedRulesV3 } from '/_102035_/l2/solution/gates/ontology30/contractsV3.js';
import {
  buildNs5RulesArtifactV2,
  normalizeNs5RulesPayload,
  ns5RulesToolPayload,
  partitionCitedRules,
} from '/_102035_/l2/solution/gates/rules40/contracts.js';
import {
  formatNs5RulesGate,
  validateNs5Rules,
} from '/_102035_/l2/solution/gates/rules40/gate.js';

export function buildNs5RulesTool(
  schema: Record<string, unknown>,
  createTool: (name: string, description: string, artifactSchema: Record<string, unknown>) => mls.msg.LLMTool,
): mls.msg.LLMTool {
  return createTool(
    'submitNs5Rules',
    'Submit the module business-rule catalog: ruleId, description and the entityId each rule governs.',
    schema,
  );
}

const MAX_REPAIRS = 2;
const MAX_TRANSPORT_RETRIES = 1;

interface RulesArgs {
  planId: string;
  moduleName: string;
  repairAttempt: number;
  transportAttempt: number;
  gateFeedback: string;
}

export function buildNs5RulesHumanPrompt(input: {
  sourcePrompt: string;
  operationBlock?: string;
  userLanguage: string;
  journeys: Ns5JourneyArtifact[];
  entities: Ns5OntologyEntityViewItem[];
  /**
   * ns5_43 T2. `pipeline.ontology30.citedRules[]` — every rule id the ontology cited, the platform ones
   * of `mdm.rules` included. Same nature as the `ruleRefs` of a transition: data, not instruction.
   * ns5_67 partitions before the prompt: platform ids are given as data (cite, never restate);
   * only the rest are produced. finalize80 I4 still checks `transitions[].ruleRefs`.
   */
  citedRules?: readonly string[];
  /** Rule ids each entity cites on itself, beside the `ruleRefs` of its transitions. */
  entityRules?: ReadonlyArray<{ entityId: string; rules: readonly string[] }>;
  gateFeedback?: string;
  previousDraft?: unknown;
}): string {
  const citedRuleIds = [...new Set([
    ...input.entities.flatMap(entity => entity.transitions.flatMap(transition => transition.ruleRefs || [])),
    ...(input.entityRules || []).flatMap(row => row.rules),
    ...(input.citedRules || []),
  ])].filter(Boolean);
  const partitioned = partitionCitedRules(citedRuleIds);
  const placeOf = (id: string): string => {
    const places: string[] = [];
    for (const row of input.entityRules || []) {
      if (row.rules.includes(id)) places.push(row.entityId);
    }
    for (const entity of input.entities) {
      for (const transition of entity.transitions) {
        if ((transition.ruleRefs || []).includes(id)) places.push(`${entity.entityId}.${transition.transitionId}`);
      }
    }
    return places.length ? `- ${id}: ${places.join(', ')}` : `- ${id}`;
  };
  return [
    '## Source request',
    input.sourcePrompt,
    input.operationBlock || '',
    '',
    `## userLanguage`,
    input.userLanguage,
    '',
    '## Journeys (business)',
    formatJourneys(input.journeys),
    '',
    '## Ontology (entities, fields, transitions)',
    formatOntology(input.entities),
    partitioned.platform.length
      ? `## platform rules already defined by the platform — cite them, never restate or rename them\n${partitioned.platform.map(id => `- ${id}`).join('\n')}`
      : '',
    partitioned.module.length
      ? `## rules the ontology cited; keep these ids, or name them in \`replaces\`\n${partitioned.module.map(placeOf).join('\n')}`
      : '',
    input.gateFeedback ? `## Deterministic repair required\n${input.gateFeedback}` : '',
    // Shown in the TOOL's shape, not the artifact's: the model is about to submit this back (ns5_45).
    input.previousDraft ? `## Current draft; keep unrelated fields\n${JSON.stringify(ns5RulesToolPayload(input.previousDraft), null, 2)}` : '',
  ].filter(Boolean).join('\n');
}

export async function beforeNs5RulesPromptStep(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  args?: string,
): Promise<mls.msg.AgentIntent[]> {
  if (!context.task) throw new Error('[agentNewSolution5:rules40] task invalid');
  let moduleName = '';
  try {
    const parsed = resolveArgs(context, args || step.prompt);
    moduleName = parsed.moduleName;
    const moduleArtifact = await readModule(moduleName);
    await ns5LogBegin(context, moduleName);
    const [journeys, entities] = await Promise.all([readJourneys(moduleName), readEntities(moduleName)]);
    const rawEntities = await readRawEntities(moduleName);
    // ns5_43 T2: ontology30 records every rule id its entities cited, the platform ones included.
    const citedRules = (await readPipeline(moduleName))?.steps.ontology30?.citedRules || [];
    const sourcePrompt = await readSourcePrompt(context, moduleName, moduleArtifact);
    const operationBlock = await readNs5OperationBlock(moduleName);
    const [prompt, schema, previous] = await Promise.all([
      readAgentText('steps/rules40', 'prompt', '.md'),
      readAgentJson<Record<string, unknown>>('schemas', 'rules.schema', '.json'),
      moduleName ? readJson(draftFile(moduleName, 'rules40')) : Promise.resolve(null),
    ]);
    const tool = buildNs5RulesTool(schema, createStrictArtifactTool);
    const humanPrompt = buildNs5RulesHumanPrompt({
      sourcePrompt,
      operationBlock,
      userLanguage: moduleArtifact.userLanguage,
      journeys,
      entities,
      citedRules,
      entityRules: rawEntities.filter(isNs5OntologyEntityV3).map(entity => ({ entityId: entity.entityId, rules: entity.rules })),
      gateFeedback: parsed.gateFeedback,
      previousDraft: previous,
    });
    return [promptReady(context, parentStep, hookSequential, args || String(step.prompt || ''), prompt, humanPrompt, tool)];
  } catch (error) {
    const message = errorMessage(error);
    await recordFailure(moduleName, message, ns5ErrorCodes(error));
    const trace = ns5InReviewRepair(step.prompt) ? message : `${message}${await ns5LogStop(context, moduleName, 'rules', message)}`;
    return [
      ...drainWaitingSiblings(context, step, hookSequential, `stopped: ${message}`),
      updateStatus(context, parentStep, step, hookSequential, 'failed', trace),
    ];
  }
}

export async function afterNs5RulesPromptStep(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  let moduleName = '';
  try {
    const parsed = resolveArgs(context, step.prompt);
    moduleName = parsed.moduleName;
    const mutationParent = findMutableParent(context, parentStep);
    let payload: unknown = unwrapArtifactPayload(step.interaction?.payload?.[0]);
    const repair = ns5InReviewRepair(step.prompt);
    const where = displayPath(rulesFile(moduleName));
    const pending: Ns5LogEntry[] = [];
    let unreadable = false;
    if (!isRecord(payload)) {
      const failure = readPromptFailure(step, 'rules40 returned no usable rules artifact.');
      if (parsed.transportAttempt < MAX_TRANSPORT_RETRIES) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('rules40', moduleName, 'transport', parsed.transportAttempt + 1)),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `rules40 transport retry ${parsed.transportAttempt + 1} scheduled: ${failure}`),
        ];
      }
      if (repair) throw new Error(failure);
      // l4_p4_463: the last readable draft, or the empty catalog; the run goes on.
      unreadable = true;
      const draft = await readJson(draftFile(moduleName, 'rules40'));
      payload = isRecord(draft) ? draft : { rules: {} };
      pending.push({ item: 'rules', type: 'error', what: isRecord(draft) ? 'problem' : 'missing', where, why: `No readable answer in ${MAX_TRANSPORT_RETRIES + 1} attempts.`, todo: 'l4' });
    }

    // ns5_56: the ids ontology30 cited are read BEFORE the normalize — an id this step received
    // cited is the citator's, so a payload that only changed its case adopts the cited spelling.
    let pipeline = await requirePipeline(moduleName);
    let { rules, duplicateRuleIds, normalizations, governs, replaced, replaces } = normalizeNs5RulesPayload(
      payload,
      pipeline.steps.ontology30?.citedRules || [],
    );
    pipeline = await writeStepState(pipeline, {
      status: 'running',
      updatedAt: new Date().toISOString(),
    });
    const entities = await readRawEntities(moduleName);
    const v3 = entities.filter(isNs5OntologyEntityV3);
    const citedRuleIds = remapNs5RuleIds(collectNs5CitedRulesV3(v3), replaced);
    const entityIds = v3.map(entity => entity.entityId);
    const draftPath = await writeJson(draftFile(moduleName, 'rules40'), {
      rules,
      governs,
      ...(Object.keys(replaces).length ? { replaces } : {}),
    });
    const gate = validateNs5Rules(rules, {
      moduleName,
      duplicateRuleIds,
      ...(v3.length ? { entityIds, governs, citedRuleIds } : {}),
    });
    if (!gate.ok) {
      const feedback = formatNs5RulesGate(gate.issues);
      if (!unreadable && parsed.repairAttempt < MAX_REPAIRS) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('rules40', moduleName, 'repair', parsed.repairAttempt + 1, { gateFeedback: feedback })),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `rules40 gate scheduled repair ${parsed.repairAttempt + 1}.`),
        ];
      }
      if (repair) {
        const codes = ns5IssueCodes(gate.issues);
        await writeStepState(pipeline, {
          status: 'failed',
          updatedAt: new Date().toISOString(),
          error: feedback,
          ...ns5CodesField(codes),
          artifactPaths: [draftPath],
        });
        throw ns5CheckFailure(feedback, codes);
      }
      pending.push(...ns5GateEntries('rules', gate.issues, where, path => /^rules\.([^.]*)/.exec(path)?.[1] || ''));
      // What the catalog cannot be read with stays only in the log.
      rules = Object.fromEntries(Object.entries(rules).filter(([ruleId, text]) => /^[a-z][A-Za-z0-9]*$/.test(ruleId) && text.trim()));
      governs = Object.fromEntries(Object.entries(governs).filter(([ruleId]) => rules[ruleId]));
    }

    const { artifactPath, compile } = await persistArtifacts(
      moduleName,
      rules,
      pipeline,
      normalizations,
      governs,
      entities,
      citedRuleIds,
      replaced,
      replaces,
    );
    if (compile.status === 'errors') {
      const feedback = formatNs5CompileFeedback(compile);
      if (!unreadable && parsed.repairAttempt < MAX_REPAIRS) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('rules40', moduleName, 'repair', parsed.repairAttempt + 1, { gateFeedback: feedback })),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `rules40 compile scheduled repair ${parsed.repairAttempt + 1}.`),
        ];
      }
      if (repair) throw new Error(feedback);
      pending.push(ns5CompileEntry('rules', where, compile.errors));
      await approveWithPending(moduleName);
    }
    await ns5LogConclude(context, moduleName, 'rules', pending);
    return [
      ...doneAnchor(context, mutationParent, moduleName, [artifactPath]),
      updateStatus(context, mutationParent, step, hookSequential, 'completed', `rules40 approved: ${artifactPath}`),
    ];
  } catch (error) {
    const message = errorMessage(error);
    await recordFailure(moduleName, message, ns5ErrorCodes(error));
    const trace = ns5InReviewRepair(step.prompt) ? message : `${message}${await ns5LogStop(context, moduleName, 'rules', message)}`;
    return [
      ...drainWaitingSiblings(context, step, hookSequential, `stopped: ${message}`),
      updateStatus(context, parentStep, step, hookSequential, 'failed', trace),
    ];
  }
}

/**
 * Every v3 entity a rule governs cites it, also when the ontology already cited it on another one, and that
 * citation stays (l4_p4_427). v2 entities are left untouched.
 */
export function citeNs5NewRulesOnV3Entities(
  entities: readonly Ns5OntologyAnyEntity[],
  governs: Readonly<Record<string, string>>,
): Ns5OntologyEntityV3[] {
  const byId = new Map<string, Ns5OntologyAnyEntity>();
  for (const entity of entities) byId.set(entity.entityId, entity);
  const changed = new Map<string, Ns5OntologyEntityV3>();
  for (const [ruleId, entityId] of Object.entries(governs)) {
    const entity = changed.get(entityId) || byId.get(entityId);
    if (!entity || !isNs5OntologyEntityV3(entity)) continue;
    if (entity.rules.includes(ruleId)) continue;
    const next = { ...entity, rules: [...entity.rules, ruleId] };
    changed.set(entityId, next);
    byId.set(entityId, next);
  }
  return [...changed.values()];
}

/** First-seen order. A replaced id becomes the id that stayed; a repeat of that id is dropped. */
export function remapNs5RuleIds(ids: readonly string[], replaced: Readonly<Record<string, string>>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    const next = replaced[id] || id;
    if (!next || seen.has(next)) continue;
    seen.add(next);
    out.push(next);
  }
  return out;
}

/** The same replacement on `rules` and on `transitions[].ruleRefs`, before a new citation is added. */
export function applyNs5ReplacedRuleIds(
  entities: readonly Ns5OntologyAnyEntity[],
  replaced: Readonly<Record<string, string>>,
): Ns5OntologyAnyEntity[] {
  if (!Object.keys(replaced).length) return [...entities];
  return entities.map(entity => {
    if (!isNs5OntologyEntityV3(entity)) return entity;
    const rules = remapNs5RuleIds(entity.rules, replaced);
    const previous = entity.transitions ?? [];
    const transitions = previous.map(transition => {
      if (!transition.ruleRefs?.length) return transition;
      const ruleRefs = remapNs5RuleIds(transition.ruleRefs, replaced);
      const same = ruleRefs.length === transition.ruleRefs.length
        && ruleRefs.every((id, index) => id === transition.ruleRefs?.[index]);
      return same ? transition : { ...transition, ruleRefs };
    });
    const rulesSame = rules.length === entity.rules.length && rules.every((id, index) => id === entity.rules[index]);
    const transitionsSame = transitions.length === previous.length && transitions.every((transition, index) => transition === previous[index]);
    if (rulesSame && transitionsSame) return entity;
    // A role or a table without states has no `transitions` key, and does not gain one.
    return { ...entity, rules, ...(entity.transitions ? { transitions } : {}) };
  });
}

function rewriteCitedRules(pipeline: Ns5PipelineState, replaced: Readonly<Record<string, string>>): Ns5PipelineState {
  const ontology = pipeline.steps.ontology30;
  const cited = ontology?.citedRules;
  if (!ontology || !cited?.length || !Object.keys(replaced).length) return pipeline;
  return {
    ...pipeline,
    steps: { ...pipeline.steps, ontology30: { ...ontology, citedRules: remapNs5RuleIds(cited, replaced) } },
  };
}

async function persistArtifacts(
  moduleName: string,
  rules: Record<string, string>,
  pipeline: Ns5PipelineState,
  normalizations: readonly Ns5PipelineNormalization[],
  governs: Record<string, string>,
  entities: readonly Ns5OntologyAnyEntity[],
  citedRuleIds: readonly string[],
  replaced: Readonly<Record<string, string>> = {},
  replaces: Readonly<Record<string, string[]>> = {},
): Promise<{ artifactPath: string; compile: Ns5CompileRecord }> {
  const artifact = buildNs5RulesArtifactV2(moduleName, rules);
  const artifactPath = await writeDefs(rulesFile(moduleName), `${moduleName}Rules`, artifact, 'Ns5RulesArtifactV2');
  await writeJson(draftFile(moduleName, 'rules40'), {
    ...artifact,
    governs,
    ...(Object.keys(replaces).length ? { replaces } : {}),
  });
  const swapped = applyNs5ReplacedRuleIds(entities, replaced);
  const rewritten = citeNs5NewRulesOnV3Entities(swapped, governs);
  const byId = new Map(swapped.map(entity => [entity.entityId, entity]));
  for (const entity of rewritten) byId.set(entity.entityId, entity);
  const original = new Map(entities.map(entity => [entity.entityId, entity]));
  const toWrite = [...byId.values()].filter(entity => entity !== original.get(entity.entityId) && isNs5OntologyEntityV3(entity));
  pipeline = rewriteCitedRules(pipeline, replaced);
  const entityPaths: string[] = [];
  for (const entity of toWrite) {
    entityPaths.push(await writeDefs(
      ontologyEntityFile(moduleName, entity.entityId),
      `${moduleName}Entity${entity.entityId}`,
      entity,
      'Ns5OntologyEntityV3',
    ));
  }
  // p4_20: the compiler is the last gate; errors go back to this step's repair, never approved.
  const compile = await compileNs5Defs([rulesFile(moduleName), ...toWrite.map(entity => ontologyEntityFile(moduleName, entity.entityId))]);
  await writeStepState(pipeline, {
    status: compile.status === 'errors' ? 'running' : 'approved',
    updatedAt: new Date().toISOString(),
    artifactPaths: [artifactPath, ...entityPaths],
    compile,
    ...(normalizations.length ? { normalizations: [...normalizations] } : {}),
    ...(pipeline.invocation.fast ? { autoReason: 'fast' } : {}),
  });
  return { artifactPath, compile };
}

async function readModule(moduleName: string): Promise<Ns5ModuleArtifact> {
  if (!moduleName) throw new Error('rules40 needs a moduleName.');
  const artifact = await readDefsJson<Ns5ModuleArtifact>(moduleFile(moduleName));
  if (!artifact) throw new Error(`module.defs.ts is missing for ${moduleName}; module10 must run first.`);
  const pipeline = await readPipeline(moduleName);
  if (pipeline?.steps.ontology30?.status !== 'approved') {
    throw new Error(`ontology30 must be approved before rules40 (${moduleName}).`);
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

async function readRawEntities(moduleName: string): Promise<Ns5OntologyAnyEntity[]> {
  const index = await readDefsJson<Ns5OntologyAnyIndex>(ontologyIndexFile(moduleName));
  if (!index) return [];
  const entities: Ns5OntologyAnyEntity[] = [];
  for (const entityId of ns5OntologyEntityIds(index)) {
    const artifact = await readDefsJson<Ns5OntologyAnyEntity>(ontologyEntityFile(moduleName, entityId));
    if (!artifact) throw new Error(`ontology/${entityId}.defs.ts is missing for ${moduleName}.`);
    entities.push(artifact);
  }
  return entities;
}

async function readEntities(moduleName: string): Promise<Ns5OntologyEntityViewItem[]> {
  const index = await readDefsJson<Ns5OntologyAnyIndex>(ontologyIndexFile(moduleName));
  if (!index) throw new Error(`ontology/index.defs.ts is missing for ${moduleName}; ontology30 must run first.`);
  const entities = await readRawEntities(moduleName);
  return ns5OntologyEntityViews(entities);
}

/** The step spent its retries: it is approved, and what is missing is in the log. */
async function approveWithPending(moduleName: string): Promise<void> {
  const pipeline = await requirePipeline(moduleName);
  const state = pipeline.steps.rules40;
  if (state) await writeStepState(pipeline, { ...state, status: 'approved', updatedAt: new Date().toISOString() });
}

async function requirePipeline(moduleName: string): Promise<Ns5PipelineState> {
  const pipeline = await readPipeline(moduleName);
  if (!pipeline) throw new Error(`pipeline.json is missing for ${moduleName}.`);
  return pipeline;
}

async function writeStepState(
  pipeline: Ns5PipelineState,
  next: Ns5PipelineState['steps']['rules40'] & { status: 'running' | 'approved' | 'failed'; updatedAt: string },
): Promise<Ns5PipelineState> {
  const updated = markNs5Step(pipeline, 'rules40', next);
  await writePipeline(updated);
  return updated;
}

async function recordFailure(moduleName: string, error: string, codes: readonly string[] = []): Promise<void> {
  if (!moduleName) return;
  try {
    const pipeline = await readPipeline(moduleName);
    if (!pipeline) return;
    await writePipeline(markNs5Step(pipeline, 'rules40', {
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

function resolveArgs(context: mls.msg.ExecutionContext, value: unknown): RulesArgs {
  const root = parseRecord(value);
  const moduleName = text(root.moduleName) || memoryString(context, 'moduleName');
  return {
    planId: text(root.planId) || 'rules40',
    moduleName,
    repairAttempt: integer(root.repairAttempt),
    transportAttempt: integer(root.transportAttempt),
    gateFeedback: text(root.gateFeedback),
  };
}

function formatJourneys(journeys: Ns5JourneyArtifact[]): string {
  if (!journeys.length) return '(none)';
  return journeys.map(journey => [
    `### ${journey.journeyId} (${journey.business.actorRef})`,
    journey.business.title,
    journey.business.goal,
    ...journey.business.steps.map(step => {
      const affects = step.affects?.length ? ` affects=${step.affects.join(',')}` : '';
      return `- ${step.stepId} ${step.kind} ${step.entity}${affects}: ${step.description}`;
    }),
  ].join('\n')).join('\n\n');
}

function formatOntology(views: Ns5OntologyEntityViewItem[]): string {
  if (!views.length) return '(none)';
  return views.map(view => {
    const entity = view.source;
    const transitions = view.transitions.map(transition => {
      const by = Array.isArray(transition.by) ? transition.by.join(',') : transition.by;
      return `- ${view.entityId}.${transition.transitionId} ${transition.from.join('|')} -> ${transition.to} by=${by}: ${transition.description}`;
    });
    // ns5_43 T2: a v3 entity has no flat `fields` — its data is the platform record, printed as paths.
    if (isNs5OntologyV3Entity(entity)) {
      const lines = ns5OntologyV3FieldLines(entity);
      return [
        `### ${view.entityId} (${view.kind})`,
        view.description,
        'Fields:',
        ...(lines.length ? lines : ['- (none)']),
        ...(transitions.length ? ['Transitions:', ...transitions] : ['Transitions:', '- (none)']),
      ].join('\n');
    }
    const fields = entity.fields.map(field =>
      `- ${entity.entityId}.${field.fieldId} (${field.type}${field.required ? ', required' : ''}): ${field.description}`,
    );
    if (entity.storage?.idField && !entity.fields.some(field => field.fieldId === entity.storage.idField)) {
      fields.unshift(`- ${entity.entityId}.${entity.storage.idField} (identity)`);
    }
    const details = entity.details
      ? Object.entries(entity.details).map(([name, description]) => `- ${entity.entityId}.details.${name}: ${description}`)
      : [];
    return [
      `### ${entity.entityId} (${entity.kind})`,
      entity.description,
      'Fields:',
      ...(fields.length ? fields : ['- (none)']),
      ...(details.length ? ['Details:', ...details] : []),
      ...(transitions.length ? ['Transitions:', ...transitions] : ['Transitions:', '- (none)']),
    ].join('\n');
  }).join('\n\n');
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
): mls.msg.AgentIntentAddStep[] {
  // A repair scheduled by review72 runs the step again, and plan ids are unique in the task.
  if (hasPlanId(context, 'rules40-done')) return [];
  return [addStep(context, parentStep, {
    type: 'result',
    stepId: 0,
    interaction: null,
    stepTitle: 'Rules done',
    status: 'completed',
    nextSteps: [],
    result: JSON.stringify({ moduleName, artifactPaths, completedStep: 'rules40', nextStep: 'integration70' }),
    planning: { planId: 'rules40-done', dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
  } as mls.msg.AIResultStep)];
}

function hasPlanId(context: mls.msg.ExecutionContext, planId: string): boolean {
  return getAllSteps(context.task?.iaCompressed?.nextSteps).some(step => step.planning?.planId === planId);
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

NS5_STEP_HOOKS.rules40 = {
  beforePromptStep: beforeNs5RulesPromptStep,
  afterPromptStep: afterNs5RulesPromptStep,
};
