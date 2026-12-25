/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/integration70/agentNs5Integration.ts" enhancement="_blank"/>

import { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { getAllSteps } from '/_102027_/l2/aiAgentHelper.js';
import { readNs5Actors } from '/_102035_/l2/agentNewSolution5/helpers/ns5Actors.js';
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
import {
  NS5_STEP_HOOKS,
  drainWaitingSiblings,
  updateStatus,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Dispatch.js';
import { compileNs5Defs, formatNs5CompileFeedback } from '/_102035_/l2/agentNewSolution5/helpers/ns5Compile.js';
import { readNs5OperationBlock } from '/_102035_/l2/solution/operationBlock.js';
import { formatNs5Siblings, formatSiblingSystems, ns5PlatformEventIds, readNs5SiblingSystems, readNs5Siblings } from '/_102035_/l2/solution/ns5Siblings.js';
import {
  displayPath,
  draftFile,
  integrationFile,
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
  workflowsFile,
  writeDefs,
  writeJson,
  writePipeline,
} from '/_102035_/l2/solution/fs.js';
import { createStrictArtifactTool, unwrapArtifactPayload } from '/_102035_/l2/solution/lib.js';
import { readIntegrationFitSiblings } from '/_102035_/l2/solution/integrationFitRun.js';
import {
  formatIntegrationMapsGuide,
  integrationMapsGateContext,
  integrationMapsGuide,
  type IntegrationMapsGuide,
} from '/_102035_/l2/solution/integrationMapsGuide.js';
import { carriableFieldPaths } from '/_102035_/l2/solution/ontologyPaths.js';
import { optionalFieldsOfEntities } from '/_102035_/l2/solution/integrationFit.js';
import {
  ns5OntologyEntityIds,
  ns5OntologyEntityViews,
  type Ns5OntologyAnyIndex,
  type Ns5OntologyEntityViewItem,
} from '/_102035_/l2/solution/ontologyView.js';
import type {
  Ns5CompileRecord,
  Ns5IntegrationConnection,
  Ns5IntegrationExternalSystem,
  Ns5IntegrationItem,
  Ns5IntegrationPlugin,
  Ns5JourneyArtifact,
  Ns5JourneyIndexArtifact,
  Ns5ModuleArtifact,
  Ns5OntologyAnyEntity,
  Ns5PipelineState,
  Ns5WorkflowsArtifact,
} from '/_102035_/l2/solution/types.js';
import type { Ns5SiblingModule } from '/_102035_/l2/solution/ns5Siblings.js';
import { ns5ConnectionCatalogs } from '/_102035_/l2/solution/helpers/connectionCatalog.js';
import {
  NS5_PLUGIN_CATALOG,
  buildNs5IntegrationArtifact,
  collectNs5IntegrationSignals,
  parseNs5InboundEventRef,
  completeNs5IntegrationPaths,
  dropEmptyOptionalMaps,
  dropOwnEntityReadsFromUsedBy,
  normalizeNs5IntegrationPayload,
  promptMentionsTerm,
} from '/_102035_/l2/solution/gates/integration70/contracts.js';
import {
  formatNs5IntegrationGate,
  validateNs5Integration,
} from '/_102035_/l2/solution/gates/integration70/gate.js';

export function buildNs5IntegrationTool(
  schema: Record<string, unknown>,
  createTool: (name: string, description: string, artifactSchema: Record<string, unknown>) => mls.msg.LLMTool,
): mls.msg.LLMTool {
  return createTool(
    'submitNs5Integration',
    'Submit what enters and leaves the module: inbound events that write entities, outbound events bound to a transition or create, plugins used by a journey step or process task, systems outside the app the module declares, and the connection operations (platform catalog, this module\'s systems or a sibling\'s) it calls or serves. Empty lists are valid only when no structural signal exists.',
    schema,
  );
}

const MAX_REPAIRS = 2;
const MAX_TRANSPORT_RETRIES = 1;
const REQUIRED_STEPS = ['rules40', 'workflows50', 'access60'] as const;
/** One line in the human prompt. Longer stage prose is cut so the list stays scannable. */
const USED_BY_TEXT_MAX = 240;

function clipUsedByText(text: string): string {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  return oneLine.length <= USED_BY_TEXT_MAX ? oneLine : oneLine.slice(0, USED_BY_TEXT_MAX);
}

interface IntegrationArgs {
  planId: string;
  moduleName: string;
  repairAttempt: number;
  transportAttempt: number;
  gateFeedback: string;
}

/**
 * Every ref `usedBy` may name. The gate refuses anything else (`NS5_INTEGRATION_USED_BY`), and the prompt
 * used to promise this list without anyone building it — so the model invented plausible names.
 */
async function readUsedByRefs(moduleName: string): Promise<{ refs: string[]; texts: Record<string, string>; arrivals: string[]; triggerModules: string[] }> {
  const refs: string[] = [];
  const arrivals: string[] = [];
  const triggerModules: string[] = [];
  const texts: Record<string, string> = {};
  const index = await readDefsJson<Ns5JourneyIndexArtifact>(journeyIndexFile(moduleName));
  for (const entry of index?.journeys || []) {
    const journey = await readDefsJson<Ns5JourneyArtifact>(journeyFile(moduleName, entry.journeyId));
    for (const step of journey?.business.steps || []) {
      const ref = `${entry.journeyId}.${step.stepId}`;
      refs.push(ref);
      texts[ref] = clipUsedByText(`${step.title}: ${step.description}`);
    }
  }
  const workflows = await readDefsJson<Ns5WorkflowsArtifact>(workflowsFile(moduleName));
  for (const process of workflows?.processes || []) {
    const trigger = process.trigger?.kind === 'event' && process.trigger.event ? parseNs5InboundEventRef(process.trigger.event) : null;
    if (trigger) {
      arrivals.push(`${process.processId} · ${process.trigger.event}`);
      triggerModules.push(trigger.moduleName);
    }
    for (const task of process.tasks || []) {
      const ref = `${process.processId}.${task.taskId}`;
      refs.push(ref);
      texts[ref] = clipUsedByText(`${task.kind}: ${task.description}`);
    }
  }
  return { refs, texts, arrivals, triggerModules };
}

/**
 * The siblings this module is expected to receive from, by what code can read BEFORE the model writes the arrivals:
 * a sibling the source request names, one whose event triggers a process of this module, and one an arrival of the
 * previous draft comes from. None of them: no `maps` section in the prompt, which stays what it was.
 */
export function ns5IntegrationSiblingsOfInterest(input: {
  sourcePrompt: string;
  registryNames: readonly string[];
  triggerModules?: readonly string[];
  draftInbound?: readonly Ns5IntegrationItem[];
}): string[] {
  const registry = new Set(input.registryNames.filter(Boolean));
  const names = new Set<string>();
  for (const name of registry) if (promptMentionsTerm(input.sourcePrompt, name)) names.add(name);
  for (const name of input.triggerModules || []) if (registry.has(name)) names.add(name);
  for (const item of input.draftInbound || []) {
    if (item.kind === 'event' && item.from && registry.has(item.from)) names.add(item.from);
  }
  return [...names].sort();
}

export function buildNs5IntegrationHumanPrompt(input: {
  sourcePrompt: string;
  operationBlock?: string;
  userLanguage: string;
  actors: ReadonlyArray<{ actorId: string; kind: string; title: string; description: string }>;
  entities: ReadonlyArray<{ entityId: string; writer?: 'journey' | 'crud' | 'inbound'; transitions?: ReadonlyArray<{ transitionId: string }>; externalConnectionId?: string }>;
  /** The ontology of this module: the fields of each record that is not external are listed. */
  records?: readonly Ns5OntologyAnyEntity[];
  /** Every `journeyId.stepId` and `processId.taskId` that exists. `usedBy` may name nothing else. */
  usedByRefs: readonly string[];
  /** Text of each ref (`title: description` or `kind: description`), already clipped. Absent keeps the id-only list. */
  usedByTexts?: Readonly<Record<string, string>>;
  /** `processId · <system>.<operation>` of every process an arrival triggers: the module has to declare what delivers each one. */
  processArrivals?: readonly string[];
  siblings: readonly Ns5SiblingModule[];
  /** `externalSystems` the sibling modules declare in their own L4. A row of `connections` may name them. */
  siblingSystems?: ReadonlyArray<{ moduleName: string; systems: readonly Ns5IntegrationExternalSystem[] }>;
  inboundWriters: string[];
  platformEventIds: string[];
  /** Required fields and published records for the `maps` of an arrival from a sibling. Absent: the prompt has no such section. */
  mapsGuide?: IntegrationMapsGuide | null;
  gateFeedback?: string;
  previousDraft?: unknown;
}): string {
  const signals = collectNs5IntegrationSignals(input.actors, input.sourcePrompt, input.siblings, {
    entities: input.entities,
    siblingSystems: (input.siblingSystems || []).flatMap(item => item.systems),
  });
  const citedSystems = formatCitedSystems(input.entities, input.siblingSystems || []);
  const entityLines = input.entities.length
    ? input.entities.map(entity => {
      const writer = entity.writer && entity.writer !== 'journey' ? ` writer=${entity.writer}` : '';
      const transitions = entity.transitions?.length
        ? ` transitions=${entity.transitions.map(item => item.transitionId).join(',')}`
        : '';
      return `- ${entity.entityId}${writer}${transitions}`;
    }).join('\n')
    : '(none)';
  const fieldLines = (input.records || [])
    .filter(entity => !('kind' in entity && entity.kind === 'external'))
    .map(entity => `- ${entity.entityId}: ${carriableFieldPaths(entity).join(', ') || '(none)'}`);
  return [
    '## Source request',
    input.sourcePrompt,
    input.operationBlock || '',
    '',
    `## userLanguage`,
    input.userLanguage,
    '',
    '## Actors',
    formatActors(input.actors),
    '',
    '## Ontology entities (writer inbound must appear in an inbound entityEffects entry that creates or updates it, or in a serve row of connections that creates or updates it)',
    entityLines,
    '',
    '## Fields of each record (what `carries` can name)',
    fieldLines.join('\n') || '(none)',
    '',
    '## Arrivals the processes wait for (declare the system that delivers each one: externalSystems with that operation as serve, and its row of connections; a catalog connection or a sibling system that already delivers it needs no declaration)',
    input.processArrivals?.length ? input.processArrivals.map(item => `- ${item}`).join('\n') : '(none)',
    '',
    '## usedBy — the only refs that exist (journeyId.stepId and processId.taskId)',
    input.usedByRefs.length
      ? input.usedByRefs.map(ref => {
        const text = input.usedByTexts?.[ref];
        return text ? `- ${ref} · ${clipUsedByText(text)}` : `- ${ref}`;
      }).join('\n')
      : '(none)',
    '',
    formatNs5Siblings(input.siblings) || '## Sibling modules already in this organization\n(none)',
    '',
    '## Available sibling events (outbound already published)',
    input.siblings.some(item => item.events.length)
      ? input.siblings.flatMap(item => item.events.map(event => `- ${item.moduleName}.${event.eventId} on ${event.on}`)).join('\n')
      : '(none — inbound of a sibling event the sibling does not publish is queued as a request)',
    '',
    ...(input.mapsGuide ? [formatIntegrationMapsGuide(input.mapsGuide)] : []),
    '## Platform events (inbound.from = organization)',
    input.platformEventIds.length ? input.platformEventIds.map(id => `- ${id}`).join('\n') : '(none)',
    '',
    '## Entities declared writer inbound (must have an inbound entityEffects entry that creates or updates them, or a serve connection row that creates or updates them)',
    input.inboundWriters.length ? input.inboundWriters.map(id => `- ${id}`).join('\n') : '(none)',
    '',
    '## Plugin catalog',
    NS5_PLUGIN_CATALOG.map(item => `- ${item.pluginId} (terms: ${item.terms.join(', ')})`).join('\n'),
    '',
    '## Connection catalog',
    ns5ConnectionCatalogs().flatMap(catalog => catalog.operations.map(operation =>
      `- ${catalog.connectionId}.${operation.operationId} · ${operation.direction} · ${operation.kind} · ${operation.description}`,
    )).join('\n') || '(none)',
    '',
    '## External systems the sibling modules already declare (use theirs in connections; never declare one again)',
    formatSiblingSystems(input.siblingSystems || []),
    citedSystems,
    '',
    '## Integration signals (why this call ran)',
    signals.length ? JSON.stringify(signals, null, 2) : '(none — this call should not run)',
    input.gateFeedback ? `## Deterministic repair required\n${input.gateFeedback}` : '',
    input.previousDraft ? `## Current draft; keep unrelated fields\n${JSON.stringify(input.previousDraft, null, 2)}` : '',
  ].filter(Boolean).join('\n');
}

export async function beforeNs5IntegrationPromptStep(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  args?: string,
): Promise<mls.msg.AgentIntent[]> {
  if (!context.task) throw new Error('[agentNewSolution5:integration70] task invalid');
  let moduleName = '';
  try {
    const parsed = resolveArgs(context, args || step.prompt);
    moduleName = parsed.moduleName;
    const moduleArtifact = await readModule(moduleName);
    await ns5LogBegin(context, moduleName);
    const actors = await readNs5Actors(moduleName);
    const sourcePrompt = await readSourcePrompt(context, moduleName, moduleArtifact);
    const operationBlock = await readNs5OperationBlock(moduleName);
    const siblings = await readNs5Siblings(moduleName);
    const [rawEntities, siblingRead] = await Promise.all([
      readRawEntities(moduleName),
      readNs5SiblingSystems(siblings),
    ]);
    const siblingSystemGroups = siblingRead.groups.filter(group => group.systems.length);
    const entities = ns5OntologyEntityViews(rawEntities);
    const integrationEntities = entities.map(integrationEntityOf);
    const signals = collectNs5IntegrationSignals(actors, sourcePrompt, siblings, {
      entities: integrationEntities,
      siblingSystems: siblingSystemGroups.flatMap(item => item.systems),
    });
    // A repair asks for a change: the model is called even when the signals are gone.
    if (!parsed.gateFeedback && !signals.length) {
      const pipeline = await requirePipeline(moduleName);
      const { artifactPath, compile } = await persistArtifacts(moduleName, [], [], [], pipeline, true, [], []);
      // Deterministic artifact, no LLM to repair it: a compile error here is a generator defect.
      const pending = siblingEntries(siblingRead.errors);
      if (compile.status === 'errors') {
        pending.push(ns5CompileEntry('integration', artifactPath, compile.errors));
        await approveWithPending(moduleName);
      }
      await ns5LogConclude(context, moduleName, 'integration', pending);
      return [
        ...doneAnchor(context, findMutableParent(context, parentStep), moduleName, [artifactPath]),
        updateStatus(context, parentStep, step, hookSequential, 'completed', `integration70 approved with noIntegrationSignal: ${artifactPath}`),
      ];
    }
    const [usedBy, prompt, schema, previous] = await Promise.all([
      readUsedByRefs(moduleName),
      readAgentText('steps/integration70', 'prompt', '.md'),
      readAgentJson<Record<string, unknown>>('schemas', 'integration.schema', '.json'),
      moduleName ? readJson(draftFile(moduleName, 'integration70')) : Promise.resolve(null),
    ]);
    const siblingSystems = siblingSystemGroups;
    const inboundWriters = entities.filter(entity => entity.writer === 'inbound').map(entity => entity.entityId);
    const mapsGuide = await buildMapsGuide({
      sourcePrompt,
      siblings,
      rawEntities,
      inboundWriters,
      triggerModules: usedBy.triggerModules,
      previous,
    });
    const tool = buildNs5IntegrationTool(schema, createStrictArtifactTool);
    const humanPrompt = buildNs5IntegrationHumanPrompt({
      sourcePrompt,
      operationBlock,
      userLanguage: moduleArtifact.userLanguage,
      actors,
      entities: integrationEntities,
      records: rawEntities,
      siblings,
      siblingSystems,
      usedByRefs: usedBy.refs,
      usedByTexts: usedBy.texts,
      processArrivals: usedBy.arrivals,
      inboundWriters,
      platformEventIds: ns5PlatformEventIds(),
      ...(mapsGuide ? { mapsGuide } : {}),
      gateFeedback: parsed.gateFeedback,
      previousDraft: previous,
    });
    return [promptReady(context, parentStep, hookSequential, args || String(step.prompt || ''), prompt, humanPrompt, tool)];
  } catch (error) {
    const message = errorMessage(error);
    await recordFailure(moduleName, message, ns5ErrorCodes(error));
    const trace = ns5InReviewRepair(step.prompt) ? message : `${message}${await ns5LogStop(context, moduleName, 'integration', message)}`;
    return [
      ...drainWaitingSiblings(context, step, hookSequential, `stopped: ${message}`),
      updateStatus(context, parentStep, step, hookSequential, 'failed', trace),
    ];
  }
}

export async function afterNs5IntegrationPromptStep(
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
    const where = displayPath(integrationFile(moduleName));
    const pending: Ns5LogEntry[] = [];
    let unreadable = false;
    if (!isRecord(payload)) {
      const failure = readPromptFailure(step, 'integration70 returned no usable integration artifact.');
      if (parsed.transportAttempt < MAX_TRANSPORT_RETRIES) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('integration70', moduleName, 'transport', parsed.transportAttempt + 1)),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `integration70 transport retry ${parsed.transportAttempt + 1} scheduled: ${failure}`),
        ];
      }
      if (repair) throw new Error(failure);
      // l4_p4_463: the last readable draft, or nothing entering or leaving; the run goes on.
      unreadable = true;
      const draft = await readJson(draftFile(moduleName, 'integration70'));
      payload = isRecord(draft) ? draft : { inbound: [], outbound: [], plugins: [] };
      pending.push({ item: 'integration', type: 'error', what: isRecord(draft) ? 'problem' : 'missing', where, why: `No readable answer in ${MAX_TRANSPORT_RETRIES + 1} attempts.`, todo: 'l4' });
    }

    const moduleArtifact = await readModule(moduleName);
    const [rawEntities, actors, siblings, coverage] = await Promise.all([
      readRawEntities(moduleName),
      readNs5Actors(moduleName),
      readNs5Siblings(moduleName),
      readCoverage(moduleName),
    ]);
    const entities = ns5OntologyEntityViews(rawEntities);
    const siblingRead = await readNs5SiblingSystems(siblings);
    pending.push(...siblingEntries(siblingRead.errors));
    const siblingSystems = siblingRead.groups.flatMap(item => item.systems);
    const normalized = normalizeNs5IntegrationPayload(payload, siblingSystems);
    const { plugins, connections: normalizedConnections, externalSystems, normalizations } = normalized;
    const { inbound: completedInbound, outbound } = completeNs5IntegrationPaths(normalized.inbound, normalized.outbound, rawEntities, normalizations);
    const inbound = dropEmptyOptionalMaps(
      completedInbound,
      new Set(optionalFieldsOfEntities(rawEntities.map(entity => entity.entityId), rawEntities).map(item => item.field)),
      normalizations,
    );
    const connections = dropOwnEntityReadsFromUsedBy(
      normalizedConnections,
      await readJourneyReadSteps(moduleName),
      entities.map(entity => ({ entityId: entity.entityId, kind: entity.kind, ...(entity.writer ? { writer: entity.writer } : {}) })),
      normalizations,
    );
    const sourcePrompt = await readSourcePrompt(context, moduleName, moduleArtifact);
    let pipeline = await requirePipeline(moduleName);
    pipeline = await writeStepState(pipeline, {
      status: 'running',
      updatedAt: new Date().toISOString(),
    });
    const draftPath = await writeJson(draftFile(moduleName, 'integration70'), {
      inbound,
      outbound,
      plugins,
      ...(connections.length ? { connections } : {}),
      ...(externalSystems.length ? { externalSystems } : {}),
      ...(normalizations.length ? { normalizations } : {}),
    });
    const gate = validateNs5Integration(inbound, outbound, plugins, {
      moduleName,
      actors,
      entities: entities.map(integrationEntityOf),
      registryModuleNames: siblings.map(item => item.moduleName),
      siblings,
      sourcePrompt,
      journeySteps: coverage.journeySteps,
      processTasks: coverage.processTasks,
      platformEventIds: ns5PlatformEventIds(),
      // With one of them unreadable, "this system does not exist" cannot be said.
      siblingSystems: siblingRead.errors.length ? null : siblingSystems,
      ...(await mapsGateContext(inbound, outbound, siblings, rawEntities)),
      // Every row here is being written now: an empty `from` says what the module does without the field.
      whenMissing: { existing: [] },
    }, connections, externalSystems);
    if (!gate.ok) {
      const feedback = formatNs5IntegrationGate(gate.issues);
      if (!unreadable && parsed.repairAttempt < MAX_REPAIRS) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('integration70', moduleName, 'repair', parsed.repairAttempt + 1, { gateFeedback: feedback })),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `integration70 gate scheduled repair ${parsed.repairAttempt + 1}.`),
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
      const rows = { inbound, outbound, plugins, connections, externalSystems };
      pending.push(...ns5GateEntries('integration', gate.issues, where, path => {
        const match = /^(inbound|outbound|plugins|connections|externalSystems)\[(\d+)\]/.exec(path);
        if (!match) return '';
        const row = rows[match[1] as keyof typeof rows][Number(match[2])] as
          { id?: string; pluginId?: string; connectionId?: string; operationId?: string } | undefined;
        return row?.id || row?.pluginId || [row?.connectionId, row?.operationId].filter(Boolean).join('.') || match[2];
      }));
    }

    const { artifactPath, compile } = await persistArtifacts(moduleName, inbound, outbound, plugins, pipeline, false, normalizations, connections, externalSystems);
    if (compile.status === 'errors') {
      const feedback = formatNs5CompileFeedback(compile);
      if (!unreadable && parsed.repairAttempt < MAX_REPAIRS) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('integration70', moduleName, 'repair', parsed.repairAttempt + 1, { gateFeedback: feedback })),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `integration70 compile scheduled repair ${parsed.repairAttempt + 1}.`),
        ];
      }
      if (repair) throw new Error(feedback);
      pending.push(ns5CompileEntry('integration', where, compile.errors));
      await approveWithPending(moduleName);
    }
    await ns5LogConclude(context, moduleName, 'integration', pending);
    return [
      ...doneAnchor(context, mutationParent, moduleName, [artifactPath]),
      updateStatus(context, mutationParent, step, hookSequential, 'completed', `integration70 approved: ${artifactPath}`),
    ];
  } catch (error) {
    const message = errorMessage(error);
    await recordFailure(moduleName, message, ns5ErrorCodes(error));
    const trace = ns5InReviewRepair(step.prompt) ? message : `${message}${await ns5LogStop(context, moduleName, 'integration', message)}`;
    return [
      ...drainWaitingSiblings(context, step, hookSequential, `stopped: ${message}`),
      updateStatus(context, parentStep, step, hookSequential, 'failed', trace),
    ];
  }
}

async function persistArtifacts(
  moduleName: string,
  inbound: Ns5IntegrationItem[],
  outbound: Ns5IntegrationItem[],
  plugins: Ns5IntegrationPlugin[],
  pipeline: Ns5PipelineState,
  noIntegrationSignal: boolean,
  normalizations: Array<{ kind: string; inboundId?: string; detail: string }> = [],
  connections: Ns5IntegrationConnection[] = [],
  externalSystems: Ns5IntegrationExternalSystem[] = [],
): Promise<{ artifactPath: string; compile: Ns5CompileRecord }> {
  const artifact = buildNs5IntegrationArtifact(moduleName, inbound, outbound, plugins, connections, externalSystems);
  const artifactPath = await writeDefs(integrationFile(moduleName), `${moduleName}Integration`, artifact, 'Ns5IntegrationArtifact');
  await writeJson(draftFile(moduleName, 'integration70'), {
    ...artifact,
    ...(normalizations.length ? { normalizations } : {}),
  });
  // p4_20: the compiler is the last gate; errors go back to this step's repair, never approved.
  const compile = await compileNs5Defs([integrationFile(moduleName)]);
  await writeStepState(pipeline, {
    status: compile.status === 'errors' ? 'running' : 'approved',
    updatedAt: new Date().toISOString(),
    artifactPaths: [artifactPath],
    compile,
    ...(noIntegrationSignal ? { noIntegrationSignal: true } : {}),
    ...(normalizations.length ? { normalizations } : {}),
    ...(pipeline.invocation.fast ? { autoReason: 'fast' } : {}),
  });
  return { artifactPath, compile };
}

async function readModule(moduleName: string): Promise<Ns5ModuleArtifact> {
  if (!moduleName) throw new Error('integration70 needs a moduleName.');
  const artifact = await readDefsJson<Ns5ModuleArtifact>(moduleFile(moduleName));
  if (!artifact) throw new Error(`module.defs.ts is missing for ${moduleName}; module10 must run first.`);
  const pipeline = await readPipeline(moduleName);
  for (const stepId of REQUIRED_STEPS) {
    if (pipeline?.steps[stepId]?.status !== 'approved') {
      throw new Error(`${stepId} must be approved before integration70 (${moduleName}).`);
    }
  }
  return artifact;
}

function integrationEntityOf(entity: Ns5OntologyEntityViewItem): {
  entityId: string;
  writer?: 'journey' | 'crud' | 'inbound';
  transitions: Array<{ transitionId: string }>;
  externalConnectionId?: string;
} {
  return {
    entityId: entity.entityId,
    ...(entity.writer ? { writer: entity.writer } : {}),
    transitions: entity.transitions.map(item => ({ transitionId: item.transitionId })),
    ...(entity.externalConnectionId ? { externalConnectionId: entity.externalConnectionId } : {}),
  };
}

function formatCitedSystems(
  entities: ReadonlyArray<{ entityId: string; externalConnectionId?: string }>,
  siblingSystems: ReadonlyArray<{ systems: readonly { id: string }[] }>,
): string {
  const catalogIds = new Set(ns5ConnectionCatalogs().map(catalog => catalog.connectionId));
  const siblingIds = new Set(siblingSystems.flatMap(item => item.systems.map(system => system.id)));
  const lines = entities.flatMap(entity => {
    const id = entity.externalConnectionId;
    if (!id) return [];
    const mark = !catalogIds.has(id) && !siblingIds.has(id) ? ' · this module declares it' : '';
    return [`- ${entity.entityId} → ${id}${mark}`];
  });
  return lines.length ? ['## Systems the ontology cites', ...lines].join('\n') : '';
}

/**
 * The `maps` section of the human prompt, or null when no sibling is expected to send anything (see
 * `ns5IntegrationSiblingsOfInterest`). Only then the L4 of those siblings is read.
 */
async function buildMapsGuide(input: {
  sourcePrompt: string;
  siblings: readonly Ns5SiblingModule[];
  rawEntities: readonly Ns5OntologyAnyEntity[];
  inboundWriters: readonly string[];
  triggerModules: readonly string[];
  previous: unknown;
}): Promise<IntegrationMapsGuide | null> {
  const draftInbound = isRecord(input.previous) && Array.isArray(input.previous.inbound)
    ? input.previous.inbound as Ns5IntegrationItem[]
    : [];
  const interest = ns5IntegrationSiblingsOfInterest({
    sourcePrompt: input.sourcePrompt,
    registryNames: input.siblings.map(item => item.moduleName),
    triggerModules: input.triggerModules,
    draftInbound,
  });
  if (!interest.length) return null;
  const read = await readIntegrationFitSiblings(input.siblings.filter(item => interest.includes(item.moduleName)));
  return integrationMapsGuide({
    entities: input.rawEntities,
    inboundWriters: input.inboundWriters,
    draftInbound,
    interest,
    siblings: read,
  });
}

/** The paths the gate checks `maps` and `carries` against; empty (so the gate checks only the form) when no row has either. */
async function mapsGateContext(
  inbound: readonly Ns5IntegrationItem[],
  outbound: readonly Ns5IntegrationItem[],
  siblings: readonly Ns5SiblingModule[],
  rawEntities: readonly Ns5OntologyAnyEntity[],
): Promise<{ maps?: ReturnType<typeof integrationMapsGateContext> }> {
  const producers = new Set(inbound.filter(item => item.maps && item.from).map(item => item.from as string));
  if (!producers.size && !outbound.some(item => item.carries)) return {};
  const read = producers.size ? await readIntegrationFitSiblings(siblings.filter(item => producers.has(item.moduleName))) : {};
  return { maps: integrationMapsGateContext(rawEntities, read) };
}

async function readRawEntities(moduleName: string): Promise<Ns5OntologyAnyEntity[]> {
  const index = await readDefsJson<Ns5OntologyAnyIndex>(ontologyIndexFile(moduleName));
  if (!index) throw new Error(`ontology/index.defs.ts is missing for ${moduleName}; ontology30 must run first.`);
  const entities: Ns5OntologyAnyEntity[] = [];
  for (const entityId of ns5OntologyEntityIds(index)) {
    const artifact = await readDefsJson<Ns5OntologyAnyEntity>(ontologyEntityFile(moduleName, entityId));
    if (!artifact) throw new Error(`ontology/${entityId}.defs.ts is missing for ${moduleName}.`);
    entities.push(artifact);
  }
  return entities;
}

async function readJourneyReadSteps(moduleName: string): Promise<Array<{ journeyId: string; stepId: string; kind: string; entityId: string }>> {
  const journeyIndex = await readDefsJson<Ns5JourneyIndexArtifact>(journeyIndexFile(moduleName));
  const rows: Array<{ journeyId: string; stepId: string; kind: string; entityId: string }> = [];
  for (const entry of journeyIndex?.journeys || []) {
    const journey = await readDefsJson<Ns5JourneyArtifact>(journeyFile(moduleName, entry.journeyId));
    for (const step of journey?.business.steps || []) {
      rows.push({ journeyId: journey!.journeyId, stepId: step.stepId, kind: step.kind, entityId: step.entity || '' });
    }
  }
  return rows;
}

async function readCoverage(moduleName: string): Promise<{
  journeySteps: Array<{ journeyId: string; stepIds: string[] }>;
  processTasks: Array<{ processId: string; taskIds: string[] }>;
}> {
  const journeyIndex = await readDefsJson<Ns5JourneyIndexArtifact>(journeyIndexFile(moduleName));
  const journeySteps: Array<{ journeyId: string; stepIds: string[] }> = [];
  for (const entry of journeyIndex?.journeys || []) {
    const journey = await readDefsJson<Ns5JourneyArtifact>(journeyFile(moduleName, entry.journeyId));
    if (!journey) continue;
    journeySteps.push({
      journeyId: journey.journeyId,
      stepIds: journey.business.steps.map(step => step.stepId).filter(Boolean),
    });
  }
  const workflows = await readDefsJson<Ns5WorkflowsArtifact>(workflowsFile(moduleName));
  const processTasks = (workflows?.processes || []).map(process => ({
    processId: process.processId,
    taskIds: process.tasks.map(task => task.taskId).filter(Boolean),
    trigger: { kind: process.trigger.kind, ...(process.trigger.event ? { event: process.trigger.event } : {}) },
  }));
  return { journeySteps, processTasks };
}

/** The step spent its retries: it is approved, and what is missing is in the log. */
async function approveWithPending(moduleName: string): Promise<void> {
  const pipeline = await requirePipeline(moduleName);
  const state = pipeline.steps.integration70;
  if (state) await writeStepState(pipeline, { ...state, status: 'approved', updatedAt: new Date().toISOString() });
}

/** Another module's file that cannot be read is not this module's failure. */
function siblingEntries(errors: ReadonlyArray<{ path: string; message: string }>): Ns5LogEntry[] {
  return errors.map(error => ({
    item: `integration:sibling:${error.path.split('/')[1]}`, type: 'warning', what: 'sibling', name: error.path.split('/')[1],
    where: error.path, why: error.message, todo: 'l4',
  }));
}

async function requirePipeline(moduleName: string): Promise<Ns5PipelineState> {
  const pipeline = await readPipeline(moduleName);
  if (!pipeline) throw new Error(`pipeline.json is missing for ${moduleName}.`);
  return pipeline;
}

async function writeStepState(
  pipeline: Ns5PipelineState,
  next: Ns5PipelineState['steps']['integration70'] & { status: 'running' | 'approved' | 'failed'; updatedAt: string },
): Promise<Ns5PipelineState> {
  const updated = markNs5Step(pipeline, 'integration70', next);
  await writePipeline(updated);
  return updated;
}

async function recordFailure(moduleName: string, error: string, codes: readonly string[] = []): Promise<void> {
  if (!moduleName) return;
  try {
    const pipeline = await readPipeline(moduleName);
    if (!pipeline) return;
    await writePipeline(markNs5Step(pipeline, 'integration70', {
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

function resolveArgs(context: mls.msg.ExecutionContext, value: unknown): IntegrationArgs {
  const root = parseRecord(value);
  const moduleName = text(root.moduleName) || memoryString(context, 'moduleName');
  return {
    planId: text(root.planId) || 'integration70',
    moduleName,
    repairAttempt: integer(root.repairAttempt),
    transportAttempt: integer(root.transportAttempt),
    gateFeedback: text(root.gateFeedback),
  };
}

function formatActors(actors: ReadonlyArray<{ actorId: string; kind: string; title: string; description: string }>): string {
  if (!actors.length) return '(none)';
  return actors.map(actor => `- ${actor.actorId} (${actor.kind}): ${actor.title} — ${actor.description}`).join('\n');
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
  if (hasPlanId(context, 'integration70-done')) return [];
  return [addStep(context, parentStep, {
    type: 'result',
    stepId: 0,
    interaction: null,
    stepTitle: 'Integration done',
    status: 'completed',
    nextSteps: [],
    result: JSON.stringify({ moduleName, artifactPaths, completedStep: 'integration70', nextStep: 'finalize80' }),
    planning: { planId: 'integration70-done', dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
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

NS5_STEP_HOOKS.integration70 = {
  beforePromptStep: beforeNs5IntegrationPromptStep,
  afterPromptStep: afterNs5IntegrationPromptStep,
};
