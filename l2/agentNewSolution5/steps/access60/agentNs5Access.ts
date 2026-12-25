/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/access60/agentNs5Access.ts" enhancement="_blank"/>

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
  NS5_STEP_HOOKS,
  drainWaitingSiblings,
  updateStatus,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Dispatch.js';
import {
  ns5CompileEntry,
  ns5GateEntries,
  ns5InReviewRepair,
  ns5LogAdd,
  ns5LogBegin,
  ns5LogConclude,
  ns5LogStop,
  type Ns5LogEntry,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Log.js';
import { compileNs5Defs, formatNs5CompileFeedback } from '/_102035_/l2/agentNewSolution5/helpers/ns5Compile.js';
import { readNs5OperationBlock } from '/_102035_/l2/solution/operationBlock.js';
import { composeNs5SystemPrompt, readNs5MdmSkill } from '/_102035_/l2/agentNewSolution5/helpers/ns5Skills.js';
import {
  accessFile,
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
  writeDefs,
  writeJson,
  writePipeline,
} from '/_102035_/l2/solution/fs.js';
import { createStrictArtifactTool, unwrapArtifactPayload } from '/_102035_/l2/solution/lib.js';
import {
  isNs5OntologyV3Entity,
  ns5OntologyEdges,
  ns5OntologyEntityIds,
  ns5OntologyEntityViews,
  ns5OntologyV3FieldLines,
  type Ns5OntologyAnyIndex,
  type Ns5OntologyEdgeView,
  type Ns5OntologyEntityViewItem,
} from '/_102035_/l2/solution/ontologyView.js';
import type {
  Ns5CompileRecord,
  Ns5AccessActor,
  Ns5AccessGrant,
  Ns5JourneyArtifact,
  Ns5JourneyIndexArtifact,
  Ns5ModuleArtifact,
  Ns5OntologyAnyEntity,
  Ns5PipelineState,
} from '/_102035_/l2/solution/types.js';
import {
  applyNs5AccessFormNormalizations,
  buildNs5AccessArtifact,
  collectNs5AccessRefCatalog,
  mergeNs5AccessActors,
  ns5AccessKeyedRelationships,
  normalizeNs5AccessPayload,
  type Ns5AccessFormNormalization,
} from '/_102035_/l2/solution/gates/access60/contracts.js';
import { checkJourneyEntityGrants, ENTITY_WITHOUT_GRANT } from '/_102035_/l2/solution/gates/accessEntity/contracts.js';
import {
  formatNs5AccessGate,
  validateNs5Access,
} from '/_102035_/l2/solution/gates/access60/gate.js';
import { closeNs5Access } from '/_102035_/l2/solution/gates/access60/closeAccess.js';
import { runNs5AccessStat } from '/_102035_/l2/solution/gates/accessStat/run.js';
import {
  buildNs5AccessStatHumanPrompt,
  buildNs5AccessStatTool,
  NS5_ACCESS_STAT_SYSTEM_PROMPT,
  parseNs5AccessStatPayload,
} from '/_102035_/l2/solution/gates/accessStat/judge.js';

export function buildNs5AccessTool(
  schema: Record<string, unknown>,
  createTool: (name: string, description: string, artifactSchema: Record<string, unknown>) => mls.msg.LLMTool,
): mls.msg.LLMTool {
  return createTool(
    'submitNs5Access',
    'Submit grants by actorRef with title and description, plus actorPersons (one item per given actor; personEntity is the role entity they are, or ""). Do not emit actors, profiles, authorities, hops, landing or realization. Disclosure names Entity.field. own/assigned anchor on that personEntity; related anchors on the other person.',
    schema,
  );
}

const MAX_REPAIRS = 2;
const MAX_TRANSPORT_RETRIES = 1;

interface AccessArgs {
  planId: string;
  moduleName: string;
  repairAttempt: number;
  transportAttempt: number;
  statAttempt: number;
  gateFeedback: string;
}

export function buildNs5AccessHumanPrompt(input: {
  sourcePrompt: string;
  operationBlock?: string;
  userLanguage: string;
  actors: ReadonlyArray<{ actorId: string; kind: string; title: string; description: string }>;
  journeys: Ns5JourneyArtifact[];
  entities: Ns5OntologyEntityViewItem[];
  relationships: Ns5OntologyEdgeView[];
  gateFeedback?: string;
  previousDraft?: unknown;
}): string {
  const catalog = collectNs5AccessRefCatalog(input.actors, input.entities, input.journeys);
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
    '## Journeys (business)',
    formatJourneys(input.journeys),
    '',
    '## Ontology (entities, fields, party)',
    formatOntology(input.entities),
    '',
    '## Relationships (anchor walk)',
    formatRelationships(input.relationships, input.entities),
    '',
    '## Valid reference ids',
    JSON.stringify({
      actorIds: catalog.actorIds,
      entityIds: catalog.entityIds,
      fieldRefs: catalog.fieldRefs,
      personEntityIds: catalog.personEntityIds,
      journeyActorIds: catalog.journeyActorIds,
    }, null, 2),
    input.gateFeedback ? `## Deterministic repair required\n${input.gateFeedback}` : '',
    input.previousDraft ? `## Current draft; keep unrelated fields\n${JSON.stringify(input.previousDraft, null, 2)}` : '',
  ].filter(Boolean).join('\n');
}

export async function beforeNs5AccessPromptStep(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  args?: string,
): Promise<mls.msg.AgentIntent[]> {
  if (!context.task) throw new Error('[agentNewSolution5:access60] task invalid');
  let moduleName = '';
  try {
    const parsed = resolveArgs(context, args || step.prompt);
    moduleName = parsed.moduleName;
    const moduleArtifact = await readModule(moduleName);
    await ns5LogBegin(context, moduleName);
    if (parsed.statAttempt >= 1) {
      const [journeys, ontology, actors, draft] = await Promise.all([
        readJourneys(moduleName),
        readOntology(moduleName),
        readNs5Actors(moduleName),
        readJson<{ grants?: Ns5AccessGrant[] }>(draftFile(moduleName, 'access60')),
      ]);
      const humanPrompt = buildNs5AccessStatHumanPrompt({
        userLanguage: moduleArtifact.userLanguage,
        actors,
        grants: draft?.grants || [],
        journeys,
        entities: ontology.entities,
      });
      const tool = buildNs5AccessStatTool(createStrictArtifactTool);
      return [promptReady(
        context,
        parentStep,
        hookSequential,
        args || String(step.prompt || ''),
        NS5_ACCESS_STAT_SYSTEM_PROMPT,
        humanPrompt,
        tool,
      )];
    }
    const [journeys, ontology, actors] = await Promise.all([
      readJourneys(moduleName),
      readOntology(moduleName),
      readNs5Actors(moduleName),
    ]);
    const sourcePrompt = await readSourcePrompt(context, moduleName, moduleArtifact);
    const operationBlock = await readNs5OperationBlock(moduleName);
    const [mdm, prompt, schema, previous] = await Promise.all([
      readNs5MdmSkill(),
      readAgentText('steps/access60', 'prompt', '.md'),
      readAgentJson<Record<string, unknown>>('schemas', 'access.schema', '.json'),
      moduleName ? readJson(draftFile(moduleName, 'access60')) : Promise.resolve(null),
    ]);
    const tool = buildNs5AccessTool(schema, createStrictArtifactTool);
    const humanPrompt = buildNs5AccessHumanPrompt({
      sourcePrompt,
      operationBlock,
      userLanguage: moduleArtifact.userLanguage,
      actors,
      journeys,
      entities: ontology.entities,
      relationships: ontology.relationships,
      gateFeedback: parsed.gateFeedback,
      previousDraft: previous,
    });
    return [promptReady(context, parentStep, hookSequential, args || String(step.prompt || ''), composeNs5SystemPrompt(mdm, prompt), humanPrompt, tool)];
  } catch (error) {
    const message = errorMessage(error);
    await recordFailure(moduleName, message, ns5ErrorCodes(error));
    const trace = ns5InReviewRepair(step.prompt) ? message : `${message}${await ns5LogStop(context, moduleName, 'access', message)}`;
    return [
      ...drainWaitingSiblings(context, step, hookSequential, `stopped: ${message}`),
      updateStatus(context, parentStep, step, hookSequential, 'failed', trace),
    ];
  }
}

export async function afterNs5AccessPromptStep(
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
    if (parsed.statAttempt >= 1) {
      return finishStatisticsJudge(context, mutationParent, step, hookSequential, moduleName);
    }
    let payload: unknown = unwrapArtifactPayload(step.interaction?.payload?.[0]);
    const repair = ns5InReviewRepair(step.prompt);
    const where = displayPath(accessFile(moduleName));
    const pending: Ns5LogEntry[] = [];
    let unreadable = false;
    if (!isRecord(payload)) {
      const failure = readPromptFailure(step, 'access60 returned no usable access artifact.');
      if (parsed.transportAttempt < MAX_TRANSPORT_RETRIES) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('access60', moduleName, 'transport', parsed.transportAttempt + 1)),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `access60 transport retry ${parsed.transportAttempt + 1} scheduled: ${failure}`),
        ];
      }
      // l4_p4_463: the last readable draft; without one there is no L4 to go on with.
      const draft = repair ? null : await readJson<{ grants?: unknown[] }>(draftFile(moduleName, 'access60'));
      if (!draft?.grants?.length) throw new Error(failure);
      unreadable = true;
      payload = draft;
      pending.push({ item: 'access', type: 'error', what: 'problem', where, why: `No readable answer in ${MAX_TRANSPORT_RETRIES + 1} attempts.`, todo: 'l4' });
    }

    const { grants: rawGrants, actorPersons } = normalizeNs5AccessPayload(payload as Record<string, unknown>);
    await readModule(moduleName);
    const [journeys, ontology, pipelineActors] = await Promise.all([
      readJourneys(moduleName),
      readOntology(moduleName),
      readNs5Actors(moduleName),
    ]);
    const merged = mergeNs5AccessActors(pipelineActors, actorPersons);
    const { grants: formGrants, normalizations: formNormalizations } = applyNs5AccessFormNormalizations(
      rawGrants,
      ontology.entities,
      merged.actors,
    );
    const normalizations = [...merged.normalizations, ...formNormalizations];
    // What is written: the grants as answered, or closed when the attempts are over and some are refused.
    let grants = formGrants;
    let pipeline = await requirePipeline(moduleName);
    pipeline = await writeStepState(pipeline, {
      status: 'running',
      updatedAt: new Date().toISOString(),
    });
    const draftPath = await writeJson(draftFile(moduleName, 'access60'), { grants, normalizations });
    const gateContext = {
      moduleName,
      actors: merged.actors,
      entities: ontology.entities,
      relationships: ontology.relationships,
      journeys,
    };
    const gate = validateNs5Access(grants, gateContext);
    // l4_p4_265 s1: the I3 that finalize80 keeps as a net runs here too, where the repair is.
    const missingGrants = checkJourneyEntityGrants(journeys, grants, ontology.relationships, merged.actors);
    const grantIssues = missingGrants
      .map(issue => `${ENTITY_WITHOUT_GRANT} ${issue.path}: ${issue.message}`);
    if (!gate.ok || grantIssues.length) {
      const feedback = [...(gate.ok ? [] : [formatNs5AccessGate(gate.issues)]), ...grantIssues].join('\n');
      if (!unreadable && parsed.repairAttempt < MAX_REPAIRS) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('access60', moduleName, 'repair', parsed.repairAttempt + 1, { gateFeedback: feedback })),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `access60 gate scheduled repair ${parsed.repairAttempt + 1}.`),
        ];
      }
      if (repair) {
        const codes = [...ns5IssueCodes(gate.issues), ...(grantIssues.length ? [ENTITY_WITHOUT_GRANT] : [])];
        await writeStepState(pipeline, {
          status: 'failed',
          updatedAt: new Date().toISOString(),
          error: feedback,
          ...ns5CodesField(codes),
          artifactPaths: [draftPath],
        });
        throw ns5CheckFailure(feedback, codes);
      }
      // A defect in access closes, it never opens (l4_p4_463).
      const closed = closeNs5Access(grants, gateContext);
      if (!closed.grants.length) throw new Error(`No valid grant is left.\n${feedback}`);
      grants = closed.grants;
      merged.actors = closed.actors;
      const actorTitle = new Map(merged.actors.map(actor => [actor.actorId, actor.title]));
      const entityTitle = new Map(ontology.entities.map(entity => [entity.entityId, entity.source?.title || entity.entityId]));
      pending.push(...closed.closed.map((row): Ns5LogEntry => ({
        item: `access:${row.grantId}`,
        type: 'error',
        what: 'accessClosed',
        name: `${actorTitle.get(row.actorRef) || row.actorRef}: ${[...row.entities.map(id => entityTitle.get(id) || id), ...row.fields].join(', ')}`,
        where,
        why: `${row.removed ? 'grant removed' : 'grant cut'}: ${row.codes.join(', ')}`,
        todo: 'l4',
      })));
      pending.push(...ns5GateEntries('access', closed.issues, where, path => {
        const index = /^grants\[(\d+)\]/.exec(path)?.[1];
        return index === undefined ? '' : grants[Number(index)]?.grantId || index;
      }));
      pending.push(...ns5GateEntries('access', checkJourneyEntityGrants(journeys, grants, ontology.relationships, merged.actors)
        .map(issue => ({ ...issue, severity: 'error', code: ENTITY_WITHOUT_GRANT })), where, path => path));
    }

    const { compile } = await persistArtifacts(moduleName, merged.actors, grants, pipeline, normalizations, { approve: false });
    if (compile.status === 'errors') {
      const feedback = formatNs5CompileFeedback(compile);
      if (!unreadable && parsed.repairAttempt < MAX_REPAIRS) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('access60', moduleName, 'repair', parsed.repairAttempt + 1, { gateFeedback: feedback })),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `access60 compile scheduled repair ${parsed.repairAttempt + 1}.`),
        ];
      }
      if (repair) throw new Error(feedback);
      pending.push(ns5CompileEntry('access', where, compile.errors));
    }
    await ns5LogConclude(context, moduleName, 'access', pending);
    if (pending.length) {
      // With something already pending the statistics judge does not run over it, and the log says so.
      await ns5LogAdd(moduleName, 'access', [{
        item: 'access:statistics', type: 'warning', what: 'unchecked', where,
        why: 'the statistics judge does not run while the grants have pending items', todo: 'again',
      }]);
      pipeline = await requirePipeline(moduleName);
      const state = pipeline.steps.access60;
      if (state) await writeStepState(pipeline, { ...state, status: 'approved', updatedAt: new Date().toISOString() });
      return [
        ...doneAnchor(context, mutationParent, moduleName, [where]),
        updateStatus(context, mutationParent, step, hookSequential, 'completed', `access60 approved: ${where}`),
      ];
    }
    await writeJson(draftFile(moduleName, 'access60'), { grants, normalizations, actors: merged.actors });
    return [
      addStep(context, mutationParent, createNs5RetryStep('access60', moduleName, 'stat', 1)),
      updateStatus(context, mutationParent, step, hookSequential, 'completed', 'access60 scheduled the statistics judge.'),
    ];
  } catch (error) {
    const message = errorMessage(error);
    await recordFailure(moduleName, message, ns5ErrorCodes(error));
    const trace = ns5InReviewRepair(step.prompt) ? message : `${message}${await ns5LogStop(context, moduleName, 'access', message)}`;
    return [
      ...drainWaitingSiblings(context, step, hookSequential, `stopped: ${message}`),
      updateStatus(context, parentStep, step, hookSequential, 'failed', trace),
    ];
  }
}

async function persistArtifacts(
  moduleName: string,
  actors: readonly Ns5AccessActor[],
  grants: Ns5AccessGrant[],
  pipeline: Ns5PipelineState,
  normalizations: Ns5AccessFormNormalization[] = [],
  options: { approve?: boolean; statJudge?: NonNullable<Ns5PipelineState['steps']['access60']>['statJudge'] } = {},
): Promise<{ artifactPath: string; compile: Ns5CompileRecord }> {
  const artifact = buildNs5AccessArtifact(moduleName, actors, grants);
  const artifactPath = await writeDefs(accessFile(moduleName), `${moduleName}Access`, artifact, 'Ns5AccessArtifact');
  await writeJson(draftFile(moduleName, 'access60'), {
    ...artifact,
    ...(normalizations.length ? { normalizations } : {}),
  });
  // p4_20: the compiler is the last gate; errors go back to this step's repair, never approved.
  const compile = await compileNs5Defs([accessFile(moduleName)]);
  const approve = options.approve !== false && compile.status !== 'errors';
  await writeStepState(pipeline, {
    status: approve ? 'approved' : 'running',
    updatedAt: new Date().toISOString(),
    artifactPaths: [artifactPath],
    compile,
    ...(normalizations.length ? { normalizations } : {}),
    ...(pipeline.invocation.fast ? { autoReason: 'fast' } : {}),
    ...(options.statJudge ? { statJudge: options.statJudge } : {}),
  });
  return { artifactPath, compile };
}

async function finishStatisticsJudge(
  context: mls.msg.ExecutionContext,
  mutationParent: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  moduleName: string,
): Promise<mls.msg.AgentIntent[]> {
  const draft = await readJson<{
    grants?: Ns5AccessGrant[];
    actors?: Ns5AccessActor[];
    normalizations?: Ns5AccessFormNormalization[];
  }>(draftFile(moduleName, 'access60'));
  const grants = draft?.grants || [];
  const actors = draft?.actors?.length
    ? draft.actors
    : (await readNs5Actors(moduleName)).map(actor => ({ ...actor, personEntity: '' }));
  const normalizations = draft?.normalizations || [];
  let pipeline = await requirePipeline(moduleName);
  const payload = unwrapArtifactPayload(step.interaction?.payload?.[0]);
  const usable = isRecord(payload) && Array.isArray(payload.items);
  if (!usable) {
    const failure = readPromptFailure(step, 'access60 statistics judge returned no usable payload.');
    const { artifactPath } = await persistArtifacts(moduleName, actors, grants, pipeline, normalizations, {
      statJudge: { added: [], discarded: [], error: failure },
    });
    await ns5LogAdd(moduleName, 'access', [{ item: 'access:statistics', type: 'warning', what: 'unchecked', where: artifactPath, why: failure, todo: 'again' }]);
    return [
      ...doneAnchor(context, mutationParent, moduleName, [artifactPath]),
      updateStatus(context, mutationParent, step, hookSequential, 'completed', `access60 approved: ${artifactPath}`),
    ];
  }
  const [journeys, ontology] = await Promise.all([
    readJourneys(moduleName),
    readOntology(moduleName),
  ]);
  const result = runNs5AccessStat({
    items: parseNs5AccessStatPayload(payload),
    actors,
    entities: ontology.entities,
    relationships: ontology.relationships,
    journeys,
    grants,
    moduleName,
  });
  const discarded = result.discarded.map(entry => ({
    code: entry.code,
    actorRef: entry.item.actorRef,
    entityRef: entry.item.entityRef,
    stepRef: entry.item.stepRef,
    reason: entry.reason,
  }));
  const statJudge = {
    added: result.added.map(grant => grant.grantId),
    discarded,
  };
  let persisted = await persistArtifacts(moduleName, actors, [...result.grants], pipeline, normalizations, {
    approve: false,
    statJudge,
  });
  if (persisted.compile.status === 'errors') {
    pipeline = await requirePipeline(moduleName);
    persisted = await persistArtifacts(moduleName, actors, grants, pipeline, normalizations, {
      statJudge: {
        added: [],
        discarded,
        error: formatNs5CompileFeedback(persisted.compile),
      },
    });
  } else {
    pipeline = await requirePipeline(moduleName);
    await writeStepState(pipeline, {
      status: 'approved',
      updatedAt: new Date().toISOString(),
      artifactPaths: [persisted.artifactPath],
      compile: persisted.compile,
      ...(normalizations.length ? { normalizations } : {}),
      ...(pipeline.invocation.fast ? { autoReason: 'fast' } : {}),
      statJudge,
    });
  }
  return [
    ...doneAnchor(context, mutationParent, moduleName, [persisted.artifactPath]),
    updateStatus(context, mutationParent, step, hookSequential, 'completed', `access60 approved: ${persisted.artifactPath}`),
  ];
}

async function readModule(moduleName: string): Promise<Ns5ModuleArtifact> {
  if (!moduleName) throw new Error('access60 needs a moduleName.');
  const artifact = await readDefsJson<Ns5ModuleArtifact>(moduleFile(moduleName));
  if (!artifact) throw new Error(`module.defs.ts is missing for ${moduleName}; module10 must run first.`);
  const pipeline = await readPipeline(moduleName);
  if (pipeline?.steps.ontology30?.status !== 'approved') {
    throw new Error(`ontology30 must be approved before access60 (${moduleName}).`);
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

async function readOntology(moduleName: string): Promise<{
  entities: Ns5OntologyEntityViewItem[];
  relationships: Ns5OntologyEdgeView[];
}> {
  const index = await readDefsJson<Ns5OntologyAnyIndex>(ontologyIndexFile(moduleName));
  if (!index) throw new Error(`ontology/index.defs.ts is missing for ${moduleName}; ontology30 must run first.`);
  const entities: Ns5OntologyAnyEntity[] = [];
  for (const entityId of ns5OntologyEntityIds(index)) {
    const artifact = await readDefsJson<Ns5OntologyAnyEntity>(ontologyEntityFile(moduleName, entityId));
    if (!artifact) throw new Error(`ontology/${entityId}.defs.ts is missing for ${moduleName}.`);
    entities.push(artifact);
  }
  return { entities: ns5OntologyEntityViews(entities), relationships: ns5OntologyEdges(index) };
}

async function requirePipeline(moduleName: string): Promise<Ns5PipelineState> {
  const pipeline = await readPipeline(moduleName);
  if (!pipeline) throw new Error(`pipeline.json is missing for ${moduleName}.`);
  return pipeline;
}

async function writeStepState(
  pipeline: Ns5PipelineState,
  next: Ns5PipelineState['steps']['access60'] & { status: 'running' | 'approved' | 'failed'; updatedAt: string },
): Promise<Ns5PipelineState> {
  const updated = markNs5Step(pipeline, 'access60', next);
  await writePipeline(updated);
  return updated;
}

async function recordFailure(moduleName: string, error: string, codes: readonly string[] = []): Promise<void> {
  if (!moduleName) return;
  try {
    const pipeline = await readPipeline(moduleName);
    if (!pipeline) return;
    await writePipeline(markNs5Step(pipeline, 'access60', {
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

function resolveArgs(context: mls.msg.ExecutionContext, value: unknown): AccessArgs {
  const root = parseRecord(value);
  const moduleName = text(root.moduleName) || memoryString(context, 'moduleName');
  return {
    planId: text(root.planId) || 'access60',
    moduleName,
    repairAttempt: integer(root.repairAttempt),
    transportAttempt: integer(root.transportAttempt),
    statAttempt: integer(root.statAttempt),
    gateFeedback: text(root.gateFeedback),
  };
}

function formatActors(actors: ReadonlyArray<{ actorId: string; kind: string; title: string; description: string }>): string {
  if (!actors.length) return '(none)';
  return actors.map(actor => `- ${actor.actorId} (${actor.kind}): ${actor.title} — ${actor.description}`).join('\n');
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
    // ns5_43 T3: a v3 entity resolves a tree, so the prompt names the paths a grant may disclose.
    if (isNs5OntologyV3Entity(entity)) {
      const lines = ns5OntologyV3FieldLines(entity).map(line => `- ${view.entityId}.${line.slice(2)}`);
      return [
        `### ${view.entityId} (${view.kind}, party=${view.party}${view.writer && view.writer !== 'journey' ? `, writer=${view.writer}` : ''})`,
        view.description,
        'Fields:',
        ...(lines.length ? lines : ['- (none)']),
      ].join('\n');
    }
    const fields = entity.fields.map(field =>
      `- ${entity.entityId}.${field.fieldId} (${field.type}${field.required ? ', required' : ''}): ${field.description}`,
    );
    if (entity.storage?.idField && !entity.fields.some(field => field.fieldId === entity.storage.idField)) {
      fields.unshift(`- ${entity.entityId}.${entity.storage.idField} (identity)`);
    }
    const details = entity.details
      ? Object.entries(entity.details).map(([name, detail]) => `- ${entity.entityId}.details.${name} (${detail.type}): ${detail.description}`)
      : [];
    return [
      `### ${entity.entityId} (${entity.kind}, party=${entity.party}${entity.writer && entity.writer !== 'journey' ? `, writer=${entity.writer}` : ''})`,
      entity.description,
      'Fields:',
      ...(fields.length ? fields : ['- (none)']),
      ...(details.length ? ['Details:', ...details] : []),
    ].join('\n');
  }).join('\n\n');
}

function formatRelationships(relationships: Ns5OntologyEdgeView[], entities: Ns5OntologyEntityViewItem[]): string {
  if (!relationships.length) return '(none)';
  return ns5AccessKeyedRelationships(relationships, entities).map(item => {
    const empty = item.required ? '' : item.keyedFrom ? `, never empty on ${item.keyedFrom}` : ', may be empty';
    return `- ${item.relationshipId}: ${item.fromEntity} -> ${item.toEntity} (${item.type}${empty})`;
  }).join('\n');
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
  if (hasPlanId(context, 'access60-done')) return [];
  return [addStep(context, parentStep, {
    type: 'result',
    stepId: 0,
    interaction: null,
    stepTitle: 'Access done',
    status: 'completed',
    nextSteps: [],
    result: JSON.stringify({ moduleName, artifactPaths, completedStep: 'access60', nextStep: 'integration70' }),
    planning: { planId: 'access60-done', dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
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

NS5_STEP_HOOKS.access60 = {
  beforePromptStep: beforeNs5AccessPromptStep,
  afterPromptStep: afterNs5AccessPromptStep,
};
