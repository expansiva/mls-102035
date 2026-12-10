/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/module10/agentNs5Module.ts" enhancement="_blank"/>

import { identifyNs5ImproveCreation } from '/_102035_/l2/solution/improve/initialCheckpoint.js';
import { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { getAllSteps } from '/_102027_/l2/aiAgentHelper.js';
import { formatNs4E1OrganizationContext } from '/_102035_/l2/solution/helpers/organizationContext.js';
import { formatNs5Siblings, ns5SiblingsFromRegistry } from '/_102035_/l2/solution/ns5Siblings.js';
import {
  NS5_AGENT_NAME,
  createEmptyPipeline,
  createNs5RetryStep,
  existingModuleName,
  markNs5Step,
  ns5CheckFailure,
  ns5CodesField,
  ns5ErrorCodes,
  ns5IssueCodes,
  moduleTokenOk,
  startNs5Pipeline,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import {
  NS5_STEP_HOOKS,
  drainWaitingSiblings,
  ns5StatusMessage,
  updateStatus,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Dispatch.js';
import { compileNs5Defs, formatNs5CompileFeedback } from '/_102035_/l2/agentNewSolution5/helpers/ns5Compile.js';
import { composeNs5SystemPrompt, readNs5MdmSkill } from '/_102035_/l2/agentNewSolution5/helpers/ns5Skills.js';
import {
  draftFile,
  displayPath,
  fileExists,
  moduleFile,
  readAgentJson,
  readAgentText,
  readJson,
  readPipeline,
  readSolutionRegistry,
  writeDefs,
  writeJson,
  writePipeline,
} from '/_102035_/l2/solution/fs.js';
import { createStrictArtifactTool, unwrapArtifactPayload } from '/_102035_/l2/solution/lib.js';
import type {
  Ns5CompileRecord,
  Ns5Invocation,
  Ns5ModuleActor,
  Ns5ModuleArtifact,
  Ns5PipelineState,
  Ns5SystemDecision,
} from '/_102035_/l2/solution/types.js';
import {
  NS5_MODULE_NOT_A_REQUEST,
  NS5_MODULE_SYSTEM_ACTOR_NOTE,
  buildNs5ModuleTool,
  normalizeNs5ModuleArtifact,
  ns5ModuleRequestKind,
} from '/_102035_/l2/agentNewSolution5/steps/module10/contracts.js';
import { formatNs5ModuleGate, validateNs5ModuleArtifact } from '/_102035_/l2/solution/gates/module10/gate.js';

const MAX_REPAIRS = 2;
const MAX_TRANSPORT_RETRIES = 1;

interface ModuleArgs {
  planId: string;
  moduleName: string;
  repairAttempt: number;
  transportAttempt: number;
  gateFeedback: string;
}

export function buildNs5ModuleHumanPrompt(input: {
  sourcePrompt: string;
  fixedModuleName: string;
  organizationContext: string;
  gateFeedback?: string;
  previousDraft?: unknown;
}): string {
  return [
    '## Source request',
    input.sourcePrompt,
    '',
    '## Invocation',
    input.fixedModuleName
      ? `moduleName is fixed by /module: ${input.fixedModuleName}`
      : 'No /module flag. Propose a lowerCamel moduleName.',
    input.organizationContext,
    input.gateFeedback ? `## Deterministic repair required\n${input.gateFeedback}` : '',
    input.previousDraft ? `## Current draft; keep unrelated fields\n${JSON.stringify(input.previousDraft, null, 2)}` : '',
  ].filter(Boolean).join('\n');
}

export async function beforeNs5ModulePromptStep(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  args?: string,
): Promise<mls.msg.AgentIntent[]> {
  if (!context.task) throw new Error('[agentNewSolution5:module10] task invalid');
  let moduleName = '';
  try {
    const parsed = resolveArgs(context, args || step.prompt);
    moduleName = parsed.moduleName;
    const sourcePrompt = await readSourcePrompt(context, moduleName);
    const pipeline = moduleName ? await readPipeline(moduleName) : null;
    const invocation = invocationOf(context, pipeline);
    const fixedModuleName = invocation.module;
    // ns5_55: on a `/rebuild all` the draft on disk answers the *previous* request until this run
    // removes the module — offering it as "current draft" would rebuild what the user asked to
    // replace. Only a repair implies the removal already happened (the gate runs after it). A
    // transport retry does not: it is scheduled before the verdict, so it reads no draft. A
    // transport retry that follows a repair loses the draft too (`repairAttempt` is not carried
    // over); it then regenerates from the source prompt, which is the safe side of the trade.
    const keepPreviousDraft = !invocation.rebuildAll || parsed.repairAttempt > 0;
    const [mdm, prompt, schema, registry, previous] = await Promise.all([
      readNs5MdmSkill(),
      readAgentText('steps/module10', 'prompt', '.md'),
      readAgentJson<Record<string, unknown>>('schemas', 'module.schema', '.json'),
      readSolutionRegistry(),
      moduleName && keepPreviousDraft ? readJson(draftFile(moduleName, 'module10')) : Promise.resolve(null),
    ]);
    const tool = buildNs5ModuleTool(schema, createStrictArtifactTool);
    const humanPrompt = buildNs5ModuleHumanPrompt({
      sourcePrompt,
      fixedModuleName,
      organizationContext: [
        formatNs4E1OrganizationContext(registry),
        formatNs5Siblings(ns5SiblingsFromRegistry(registry, moduleName)),
      ].filter(Boolean).join('\n\n'),
      gateFeedback: parsed.gateFeedback,
      previousDraft: previous,
    });
    return [promptReady(context, parentStep, hookSequential, args || String(step.prompt || ''), composeNs5SystemPrompt(mdm, prompt), humanPrompt, tool)];
  } catch (error) {
    const message = errorMessage(error);
    await recordFailure(moduleName, message, ns5ErrorCodes(error), context.task?.PK);
    return [
      ...drainWaitingSiblings(context, step, hookSequential, `stopped: ${message}`),
      updateStatus(context, parentStep, step, hookSequential, 'failed', message),
    ];
  }
}

export async function afterNs5ModulePromptStep(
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
    const payload = unwrapArtifactPayload(step.interaction?.payload?.[0]);
    if (!isRecord(payload)) {
      const failure = readPromptFailure(step, 'module10 returned no usable module artifact.');
      if (parsed.transportAttempt < MAX_TRANSPORT_RETRIES) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('module10', moduleName, 'transport', parsed.transportAttempt + 1)),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `module10 transport retry ${parsed.transportAttempt + 1} scheduled: ${failure}`),
        ];
      }
      throw new Error(failure);
    }

    const sourcePrompt = await readSourcePrompt(context, moduleName);
    const invocation = invocationOf(context, moduleName ? await readPipeline(moduleName) : null);

    // ns5_52b: the intent gate. It runs before `normalizeNs5ModuleArtifact` and before the first
    // write, so a request that is not a module request leaves no folder in l4/. The remaining steps
    // are drained so the run ends answered, not `failed` eleven steps later.
    // ns5_55: no exemption. `/rebuild all` no longer deletes at the entry hook, so a refusal here
    // leaves the existing module exactly as it was — the removal happens below, after this verdict.
    if (ns5ModuleRequestKind(payload) === 'notAModuleRequest') {
      return [
        ns5StatusMessage(agent, context, NS5_MODULE_NOT_A_REQUEST),
        ...drainWaitingSiblings(context, step, hookSequential, 'stopped: the request does not describe a module.'),
        updateStatus(context, mutationParent, step, hookSequential, 'completed', 'module10 refused: the request does not describe a module. Nothing was written.'),
      ];
    }

    const fixedModuleName = invocation.module;
    const { artifact, actors, i18nWarnings, normalizations, systemDecisions } = normalizeNs5ModuleArtifact(payload, { sourcePrompt, fixedModuleName });
    moduleName = artifact.moduleName;
    if (!moduleTokenOk(moduleName)) throw new Error('moduleName must be lowerCamel.');
    // ns5_55: the rebuild starts here, past the verdict and before the first write — remove the old
    // module and open a new pipeline stamped with `rebuildAll.at`. `ensurePipeline` below then finds
    // that fresh pipeline instead of creating one.
    // p4_20: a repair may find the module.defs.ts an earlier attempt of this same run wrote (compile
    // repair); it is not a module that already existed, so the refusal below does not apply to it.
    const ns5TaskPk = context.task?.PK;
    if (!ns5TaskPk || ns5TaskPk.trim() !== ns5TaskPk) throw new Error('[improve] NS5 creation task PK is missing');
    const previous = await readPipeline(moduleName);
    const sameCreation = previous?.improveCreation?.taskPk === ns5TaskPk;
    if (sameCreation && previous?.steps.module10?.status === 'approved' && fileExists(moduleFile(moduleName))) {
      const artifactPath = displayPath(moduleFile(moduleName));
      return [
        doneAnchor(context, mutationParent, moduleName, artifactPath),
        updateStatus(context, mutationParent, step, hookSequential, 'completed', `module10 approval was already persisted: ${artifactPath}`),
      ];
    }
    const ownCompileRepair = (sameCreation && previous?.steps.module10?.status === 'running')
      || ns5Module10OwnsExistingDefs(parsed.repairAttempt, previous);
    if (invocation.rebuildAll) await startNs5Pipeline(moduleName, sourcePrompt, invocation, true, context.message.threadId, ns5TaskPk);
    await assertModuleWritable(moduleName, invocation.rebuildAll || ownCompileRepair);

    let pipeline = await ensurePipeline(moduleName, sourcePrompt, invocation, ns5TaskPk, context.message.threadId);
    pipeline = await writeStepState(pipeline, 'module10', {
      status: 'running',
      updatedAt: new Date().toISOString(),
    });
    const draftPath = await writeJson(draftFile(moduleName, 'module10'), {
      ...artifact,
      actors,
      ...(normalizations.length ? { normalizations } : {}),
      ...(systemDecisions.length ? { systemDecisions } : {}),
    });
    const gate = validateNs5ModuleArtifact(artifact, { fixedModuleName, actors });
    if (!gate.ok) {
      // The drop of a `kind: system` actor can be what leaves the list without a person. Saying so
      // is the difference between a repair that adds the missing internal actor and one that sends
      // the same external system again.
      const feedback = systemDecisions.length
        ? `${formatNs5ModuleGate(gate.issues)}\n${NS5_MODULE_SYSTEM_ACTOR_NOTE}`
        : formatNs5ModuleGate(gate.issues);
      if (parsed.repairAttempt < MAX_REPAIRS) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('module10', moduleName, 'repair', parsed.repairAttempt + 1, { gateFeedback: feedback })),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `module10 gate scheduled repair ${parsed.repairAttempt + 1}.`),
        ];
      }
      const codes = ns5IssueCodes(gate.issues);
      await writeStepState(pipeline, 'module10', {
        status: 'failed',
        updatedAt: new Date().toISOString(),
        error: feedback,
        ...ns5CodesField(codes),
        artifactPaths: [draftPath],
      });
      throw ns5CheckFailure(feedback, codes);
    }

    const { artifactPath, compile } = await persistArtifact(moduleName, artifact, actors, invocation, normalizations, systemDecisions, pipeline, ownCompileRepair);
    if (compile.status === 'errors') {
      const feedback = formatNs5CompileFeedback(compile);
      if (parsed.repairAttempt < MAX_REPAIRS) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('module10', moduleName, 'repair', parsed.repairAttempt + 1, { gateFeedback: feedback })),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `module10 compile scheduled repair ${parsed.repairAttempt + 1}.`),
        ];
      }
      throw new Error(feedback);
    }
    const warningNote = i18nWarnings.map(item => `\nwarning: ${item}`).join('');
    return [
      doneAnchor(context, mutationParent, moduleName, artifactPath),
      updateStatus(context, mutationParent, step, hookSequential, 'completed', `module10 approved: ${artifactPath}${warningNote}`),
    ];
  } catch (error) {
    const message = errorMessage(error);
    await recordFailure(moduleName, message, ns5ErrorCodes(error), context.task?.PK);
    return [
      ...drainWaitingSiblings(context, step, hookSequential, `stopped: ${message}`),
      updateStatus(context, parentStep, step, hookSequential, 'failed', message),
    ];
  }
}

/**
 * p4_20. Attempt 0 already refused a module that existed (`assertModuleWritable` runs before any gate),
 * and a gate repair never writes defs; so in a repair attempt, a module10 that is not approved and
 * a `module.defs.ts` on disk can only come from an earlier attempt of this run. Keyed on the step
 * status, not on `compile`, because each attempt resets the step state to `running`.
 */
export function ns5Module10OwnsExistingDefs(repairAttempt: number, pipeline: Ns5PipelineState | null): boolean {
  return repairAttempt > 0 && pipeline !== null && pipeline.steps.module10?.status !== 'approved';
}

async function persistArtifact(
  moduleName: string,
  artifact: Ns5ModuleArtifact,
  actors: Ns5ModuleActor[],
  invocation: Ns5Invocation,
  normalizations: { kind: string; detail: string }[],
  systemDecisions: Ns5SystemDecision[],
  pipeline: Ns5PipelineState,
  ownCompileRepair = false,
): Promise<{ artifactPath: string; compile: Ns5CompileRecord }> {
  await assertModuleWritable(moduleName, invocation.rebuildAll || ownCompileRepair);
  const artifactPath = await writeDefs(moduleFile(moduleName), `${moduleName}Module`, artifact, 'Ns5ModuleArtifact');
  // p4_20: the compiler is the last gate; errors go back to this step's repair, never approved.
  const compile = await compileNs5Defs([moduleFile(moduleName)]);
  await writeStepState(pipeline, 'module10', {
    status: compile.status === 'errors' ? 'running' : 'approved',
    updatedAt: new Date().toISOString(),
    artifactPaths: [artifactPath],
    compile,
    actors,
    ...(normalizations.length ? { normalizations } : {}),
    ...(systemDecisions.length ? { systemDecisions } : {}),
    ...(invocation.fast ? { autoReason: 'fast' } : {}),
  });
  return { artifactPath, compile };
}

async function assertModuleWritable(moduleName: string, rebuildAll: boolean): Promise<void> {
  if (rebuildAll) return;
  if (fileExists(moduleFile(moduleName))) {
    throw new Error(`Module "${moduleName}" already exists. To regenerate, use "@@newSolution5 ${moduleName} /rebuild all". Nothing was changed.`);
  }
  const collision = existingModuleName(moduleName);
  if (!collision) return;
  const existing = await readPipeline(collision);
  if (existing?.flowId === 'agentNewSolution5') return;
  throw new Error(`Module "${collision}" already exists. To regenerate, use "@@newSolution5 ${collision} /rebuild all". Nothing was changed.`);
}

async function ensurePipeline(
  moduleName: string,
  sourcePrompt: string,
  invocation: Ns5Invocation,
  ns5TaskPk: string,
  messageThreadId: string,
): Promise<Ns5PipelineState> {
  const existing = await readPipeline(moduleName);
  const pipeline = existing
    ? existing.moduleName === moduleName ? existing : { ...existing, moduleName, sourcePrompt: existing.sourcePrompt || sourcePrompt }
    : createEmptyPipeline(moduleName, sourcePrompt, { ...invocation, module: moduleName }, undefined, messageThreadId);
  const managed = identifyNs5ImproveCreation(pipeline, ns5TaskPk);
  if (managed === existing) return managed;
  await writePipeline(managed);
  const stored = await readPipeline(moduleName);
  if (stored?.moduleName !== moduleName || stored.improveCreation?.taskPk !== ns5TaskPk) {
    throw new Error('[improve] NS5 creation pipeline write could not be verified');
  }
  return stored;
}

async function writeStepState(
  pipeline: Ns5PipelineState,
  stepId: 'module10',
  next: Ns5PipelineState['steps']['module10'] & { status: 'running' | 'approved' | 'failed'; updatedAt: string },
): Promise<Ns5PipelineState> {
  const updated = markNs5Step(pipeline, stepId, next);
  await writePipeline(updated);
  return updated;
}

async function recordFailure(moduleName: string, error: string, codes: readonly string[] = [], ns5TaskPk?: string): Promise<void> {
  if (!moduleName) return;
  try {
    const pipeline = await readPipeline(moduleName);
    if (!pipeline || (pipeline.improveCreation && pipeline.improveCreation.taskPk !== ns5TaskPk)) return;
    await writePipeline(markNs5Step(pipeline, 'module10', {
      status: 'failed',
      updatedAt: new Date().toISOString(),
      error,
      ...ns5CodesField(codes),
    }));
  } catch { /* task trace remains the fallback */ }
}

/**
 * ns5_55. Since the entry hook stopped deleting on `/rebuild all`, the `pipeline.json` on disk is
 * the *previous* run's until module10 approves. Rebuilding from it would regenerate the previous
 * request (and report `rebuildAll: false`), so while a rebuild is in flight the invocation and the
 * request come from the context memory the entry hook filled.
 */
function rebuildAllInFlight(context: mls.msg.ExecutionContext): boolean {
  return memoryString(context, 'rebuildAll') === 'true';
}

async function readSourcePrompt(context: mls.msg.ExecutionContext, moduleName: string): Promise<string> {
  if (moduleName && !rebuildAllInFlight(context)) {
    const pipeline = await readPipeline(moduleName);
    if (pipeline?.sourcePrompt) return pipeline.sourcePrompt;
  }
  return memoryString(context, 'sourcePrompt');
}

function invocationOf(context: mls.msg.ExecutionContext, pipeline: Ns5PipelineState | null): Ns5Invocation {
  const memory: Ns5Invocation = {
    fast: memoryString(context, 'fastMode') === 'true',
    module: memoryString(context, 'moduleName'),
    rebuildAll: rebuildAllInFlight(context),
  };
  if (memory.rebuildAll) return memory;
  if (pipeline?.invocation) return pipeline.invocation;
  return memory;
}

function resolveArgs(context: mls.msg.ExecutionContext, value: unknown): ModuleArgs {
  const root = parseRecord(value);
  const moduleName = text(root.moduleName) || memoryString(context, 'moduleName');
  return {
    planId: text(root.planId) || 'module10',
    moduleName,
    repairAttempt: integer(root.repairAttempt),
    transportAttempt: integer(root.transportAttempt),
    gateFeedback: text(root.gateFeedback),
  };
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
  artifactPath: string,
): mls.msg.AgentIntentAddStep {
  return addStep(context, parentStep, {
    type: 'result',
    stepId: 0,
    interaction: null,
    stepTitle: 'Module done',
    status: 'completed',
    nextSteps: [],
    result: JSON.stringify({ moduleName, artifactPath, completedStep: 'module10', nextStep: 'journeys20' }),
    planning: { planId: 'module10-done', dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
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

NS5_STEP_HOOKS.module10 = {
  beforePromptStep: beforeNs5ModulePromptStep,
  afterPromptStep: afterNs5ModulePromptStep,
};
