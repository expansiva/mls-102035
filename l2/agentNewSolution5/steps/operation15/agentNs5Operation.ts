/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/operation15/agentNs5Operation.ts" enhancement="_blank"/>

import { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { getAllSteps } from '/_102027_/l2/aiAgentHelper.js';
import {
  createNs5RetryStep,
  markNs5Step,
  ns5ErrorCodes,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import { compileNs5Defs, formatNs5CompileFeedback } from '/_102035_/l2/agentNewSolution5/helpers/ns5Compile.js';
import {
  NS5_STEP_HOOKS,
  drainWaitingSiblings,
  updateStatus,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Dispatch.js';
import {
  ns5CompileEntry,
  ns5LogBegin,
  ns5LogConclude,
  ns5LogStop,
  type Ns5LogEntry,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Log.js';
import { composeNs5SystemPrompt } from '/_102035_/l2/agentNewSolution5/helpers/ns5Skills.js';
import {
  displayPath,
  draftFile,
  moduleFile,
  pipelineJsonFile,
  readAgentJson,
  readAgentText,
  readDefsJson,
  readPipeline,
  readSourceText,
  writeDefs,
  writeJson,
  writePipeline,
  writeSourceText,
  type Ns5FileInfo,
} from '/_102035_/l2/solution/fs.js';
import { createStrictArtifactTool, unwrapArtifactPayload } from '/_102035_/l2/solution/lib.js';
import type { Ns5CompileRecord, Ns5ModuleArtifact, Ns5PipelineState } from '/_102035_/l2/solution/types.js';

const MAX_REPAIRS = 2;
const MAX_TRANSPORT_RETRIES = 1;
const CLIENT_REQUEST = '{{CLIENT_REQUEST}}';
const NO_PART1 = 'operation15 returned no part 1';

export const NS5_OPERATION_HUMAN_PROMPT = 'Answer through the tool submitNs5Operation.';

interface OperationArgs {
  planId: string;
  moduleName: string;
  repairAttempt: number;
  transportAttempt: number;
  gateFeedback: string;
}

export interface Ns5OperationSource {
  title: string;
  url: string;
}

export interface Ns5OperationDraft {
  part1: string;
  part2: string;
  sources: Ns5OperationSource[];
  request: string;
  trace: string[];
}

export function buildNs5OperationTool(
  schema: Record<string, unknown>,
  createTool: (name: string, description: string, artifactSchema: Record<string, unknown>) => mls.msg.LLMTool,
): mls.msg.LLMTool {
  return createTool(
    'submitNs5Operation',
    'Submit how the client request works (part1), what the market would add (part2), and the sources.',
    schema,
  );
}

/** `prompt.md` with the client request in a quote block where `{{CLIENT_REQUEST}}` stood. */
export function buildNs5OperationSystemPrompt(prompt: string, request: string): string {
  if (!prompt.includes(CLIENT_REQUEST)) throw new Error('operation15 prompt is missing {{CLIENT_REQUEST}}.');
  const quoted = request.split('\n').map(line => `> ${line}`.trimEnd()).join('\n');
  const filled = prompt.replaceAll(CLIENT_REQUEST, quoted);
  if (filled.includes(CLIENT_REQUEST)) throw new Error('operation15 prompt still contains {{CLIENT_REQUEST}}.');
  return composeNs5SystemPrompt([], filled);
}

export function buildNs5OperationHumanPrompt(gateFeedback?: string): string {
  return gateFeedback
    ? `${NS5_OPERATION_HUMAN_PROMPT}\n\n## Deterministic repair required\n${gateFeedback}`
    : NS5_OPERATION_HUMAN_PROMPT;
}

/** Shape problems. An empty part 1 is one of them. An empty `sources` list is not. */
export function operationFormIssues(payload: Record<string, unknown>): string[] {
  const issues: string[] = [];
  if (typeof payload.part1 !== 'string' || payload.part1.trim() === '') issues.push(NO_PART1);
  if (typeof payload.part2 !== 'string') issues.push('part2 must be a string');
  if (!Array.isArray(payload.sources)) {
    issues.push('sources must be a list');
  } else {
    payload.sources.forEach((item, index) => {
      if (!isRecord(item) || typeof item.title !== 'string' || typeof item.url !== 'string') {
        issues.push(`sources[${index}] must have string title and url`);
      }
    });
  }
  return issues;
}

export function renderNs5OperationMarkdown(draft: Pick<Ns5OperationDraft, 'part1' | 'part2' | 'sources'>): string {
  const sources = draft.sources.length
    ? draft.sources.map(source => `- ${source.title}: ${source.url}`).join('\n')
    : '(none)';
  return [
    '### Part 1: how the request works',
    '',
    draft.part1.trim(),
    '',
    '### Part 2: what the market would have in addition',
    '',
    draft.part2.trim(),
    '',
    '## Sources',
    '',
    sources,
    '',
  ].join('\n');
}

export async function beforeNs5OperationPromptStep(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  args?: string,
): Promise<mls.msg.AgentIntent[]> {
  if (!context.task) throw new Error('[agentNewSolution5:operation15] task invalid');
  let moduleName = '';
  try {
    const parsed = resolveArgs(context, args || step.prompt);
    moduleName = parsed.moduleName;
    await requireModule10(moduleName);
    await ns5LogBegin(context, moduleName);
    const sourcePrompt = await readSourcePrompt(context, moduleName);
    const [prompt, schema] = await Promise.all([
      readAgentText('steps/operation15', 'prompt', '.md'),
      readAgentJson<Record<string, unknown>>('schemas', 'operation.schema', '.json'),
    ]);
    const tool = buildNs5OperationTool(schema, createStrictArtifactTool);
    return [promptReady(
      context,
      parentStep,
      hookSequential,
      args || String(step.prompt || ''),
      buildNs5OperationSystemPrompt(prompt, sourcePrompt),
      buildNs5OperationHumanPrompt(parsed.gateFeedback),
      tool,
    )];
  } catch (error) {
    return failStep(context, parentStep, step, hookSequential, moduleName, error);
  }
}

export async function afterNs5OperationPromptStep(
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
      const failure = readPromptFailure(step, 'operation15 returned no usable operation artifact.');
      if (parsed.transportAttempt < MAX_TRANSPORT_RETRIES) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('operation15', moduleName, 'transport', parsed.transportAttempt + 1)),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `operation15 transport retry ${parsed.transportAttempt + 1} scheduled: ${failure}`),
        ];
      }
      await requireModule10(moduleName);
      return approveSkipped(context, mutationParent, step, hookSequential, moduleName, failure);
    }

    await requireModule10(moduleName);
    const request = await readSourcePrompt(context, moduleName);
    const trace = traceLines(step);
    const issues = operationFormIssues(payload);
    let pipeline = await requirePipeline(moduleName);
    pipeline = await writeStepState(pipeline, {
      status: 'running',
      updatedAt: new Date().toISOString(),
    });
    const draft = draftFromPayload(payload, request, trace);
    const draftPath = await writeJson(draftFile(moduleName, 'operation15'), draft);
    if (issues.length > 0) {
      const feedback = issues.join('\n');
      if (parsed.repairAttempt < MAX_REPAIRS) {
        return [
          addStep(context, mutationParent, createNs5RetryStep('operation15', moduleName, 'repair', parsed.repairAttempt + 1, { gateFeedback: feedback })),
          updateStatus(context, mutationParent, step, hookSequential, 'completed', `operation15 form scheduled repair ${parsed.repairAttempt + 1}.`),
        ];
      }
      return approveSkipped(context, mutationParent, step, hookSequential, moduleName, feedback);
    }

    const markdownFile = operationMarkdownFile(moduleName);
    await writeSourceText(markdownFile, renderNs5OperationMarkdown(draft));
    const markdownPath = displayPath(markdownFile);
    const { modulePath, compile } = await writeModuleResearch(moduleName, draft);
    if (compile.status === 'errors') {
      // The text before is back on disk: the module goes on without the research.
      return approveSkipped(context, mutationParent, step, hookSequential, moduleName, formatNs5CompileFeedback(compile),
        ns5CompileEntry('operation', modulePath, compile.errors));
    }
    await ns5LogConclude(context, moduleName, 'operation');
    const artifactPaths = [draftPath, markdownPath, modulePath];
    await writeStepState(pipeline, {
      status: 'approved',
      updatedAt: new Date().toISOString(),
      artifactPaths,
      compile,
      ...(pipeline.invocation.fast ? { autoReason: 'fast' } : {}),
    });
    const warning = draft.sources.length === 0 ? ' warning: operation15 returned no sources' : '';
    return [
      doneAnchor(context, mutationParent, moduleName, artifactPaths),
      updateStatus(context, mutationParent, step, hookSequential, 'completed', `operation15 approved: ${markdownPath}${warning}`),
    ];
  } catch (error) {
    return failStep(context, parentStep, step, hookSequential, moduleName, error);
  }
}

/**
 * The research goes into `module.defs.ts`, whole, so it outlives `pipeline/`. No NS5 prompt reads it
 * there: the steps keep reading the draft (`readNs5OperationBlock`). Text the compiler rejects is put
 * back and the step is skipped: there is no value for the LLM to repair.
 */
async function writeModuleResearch(
  moduleName: string,
  draft: Ns5OperationDraft,
): Promise<{ modulePath: string; compile: Ns5CompileRecord }> {
  const file = moduleFile(moduleName);
  const moduleArtifact = await readDefsJson<Ns5ModuleArtifact>(file);
  if (!moduleArtifact) throw new Error(`module.defs.ts is missing for ${moduleName}; module10 must run first.`);
  const before = await readSourceText(file);
  const researched: Ns5ModuleArtifact = {
    ...moduleArtifact,
    research: { description: draft.part1, notRequested: draft.part2, sources: draft.sources },
  };
  const modulePath = await writeDefs(file, `${moduleName}Module`, researched, 'Ns5ModuleArtifact');
  const compile = await compileNs5Defs([file]);
  if (compile.status === 'errors') {
    await writeSourceText(file, before);
    await compileNs5Defs([file]);
  }
  return { modulePath, compile };
}

function draftFromPayload(payload: Record<string, unknown>, request: string, trace: string[]): Ns5OperationDraft {
  return {
    part1: typeof payload.part1 === 'string' ? payload.part1 : '',
    part2: typeof payload.part2 === 'string' ? payload.part2 : '',
    sources: normalizeSources(payload.sources),
    request,
    trace,
  };
}

function normalizeSources(value: unknown): Ns5OperationSource[] {
  if (!Array.isArray(value)) return [];
  const sources: Ns5OperationSource[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.title !== 'string' || typeof item.url !== 'string') continue;
    sources.push({ title: item.title, url: item.url });
  }
  return sources;
}

function operationMarkdownFile(moduleName: string): Ns5FileInfo {
  return { ...pipelineJsonFile(moduleName, 'operation'), extension: '.md' };
}

function traceLines(step: mls.msg.AIAgentStep): string[] {
  const trace = step.interaction?.trace;
  if (!Array.isArray(trace)) return [];
  return trace.filter((line): line is string => typeof line === 'string');
}

async function failStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  moduleName: string,
  error: unknown,
): Promise<mls.msg.AgentIntent[]> {
  const message = errorMessage(error);
  let trace = message;
  try {
    await recordFailure(moduleName, message, ns5ErrorCodes(error));
  } catch (writeError) {
    trace = `${message} (pipeline write failed: ${errorMessage(writeError)})`;
  }
  trace = `${trace}${await ns5LogStop(context, moduleName, 'operation', message)}`;
  return [
    ...drainWaitingSiblings(context, step, hookSequential, `stopped: ${message}`),
    updateStatus(context, parentStep, step, hookSequential, 'failed', trace),
  ];
}

async function requireModule10(moduleName: string): Promise<void> {
  if (!moduleName) throw new Error('operation15 needs a moduleName.');
  const pipeline = await readPipeline(moduleName);
  if (!pipeline) throw new Error(`pipeline.json is missing for ${moduleName}; module10 must run first.`);
  if (pipeline.steps.module10?.status !== 'approved') {
    throw new Error(`module10 must be approved before operation15 (${moduleName}).`);
  }
}

async function requirePipeline(moduleName: string): Promise<Ns5PipelineState> {
  const pipeline = await readPipeline(moduleName);
  if (!pipeline) throw new Error(`pipeline.json is missing for ${moduleName}.`);
  return pipeline;
}

function renderNs5OperationSkipMarkdown(reason: string): string {
  return ['## Operation skipped', '', reason.trim(), ''].join('\n');
}

async function approveSkipped(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  moduleName: string,
  reason: string,
  line?: Ns5LogEntry,
): Promise<mls.msg.AgentIntent[]> {
  const markdownFile = operationMarkdownFile(moduleName);
  await writeSourceText(markdownFile, renderNs5OperationSkipMarkdown(reason));
  await writeSourceText(draftFile(moduleName, 'operation15'), '');
  const markdownPath = displayPath(markdownFile);
  const pipeline = await requirePipeline(moduleName);
  await writeStepState(pipeline, {
    status: 'approved',
    updatedAt: new Date().toISOString(),
    artifactPaths: [markdownPath],
    skipReason: reason,
  });
  await ns5LogConclude(context, moduleName, 'operation', [line ?? {
    item: 'operation', type: 'warning', what: 'unchecked', where: markdownPath, why: reason, todo: 'again',
  }]);
  return [
    doneAnchor(context, parentStep, moduleName, [markdownPath]),
    updateStatus(context, parentStep, step, hookSequential, 'completed', `operation15 skipped: ${reason}`),
  ];
}

async function writeStepState(
  pipeline: Ns5PipelineState,
  next: { status: 'running' | 'approved' | 'failed'; updatedAt: string; error?: string; artifactPaths?: string[]; autoReason?: string; skipReason?: string; compile?: Ns5CompileRecord },
): Promise<Ns5PipelineState> {
  const updated = markNs5Step(pipeline, 'operation15', next);
  await writePipeline(updated);
  return updated;
}

async function recordFailure(moduleName: string, error: string, codes: readonly string[] = []): Promise<void> {
  if (!moduleName) return;
  const pipeline = await readPipeline(moduleName);
  if (!pipeline) return;
  await writePipeline(markNs5Step(pipeline, 'operation15', {
    status: 'failed',
    updatedAt: new Date().toISOString(),
    error,
    ...(codes.length ? { codes: [...codes] } : {}),
  }));
}

async function readSourcePrompt(context: mls.msg.ExecutionContext, moduleName: string): Promise<string> {
  if (moduleName) {
    const pipeline = await readPipeline(moduleName);
    if (pipeline?.sourcePrompt) return pipeline.sourcePrompt;
  }
  const fromMemory = memoryString(context, 'sourcePrompt');
  if (!fromMemory) throw new Error(`operation15 has no source prompt for ${moduleName || '(missing module)'}.`);
  return fromMemory;
}

function resolveArgs(context: mls.msg.ExecutionContext, value: unknown): OperationArgs {
  const root = parseRecord(value);
  const moduleName = text(root.moduleName) || memoryString(context, 'moduleName');
  return {
    planId: text(root.planId) || 'operation15',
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
  artifactPaths: string[],
): mls.msg.AgentIntentAddStep {
  return addStep(context, parentStep, {
    type: 'result',
    stepId: 0,
    interaction: null,
    stepTitle: 'Operation done',
    status: 'completed',
    nextSteps: [],
    result: JSON.stringify({ moduleName, artifactPaths, completedStep: 'operation15', nextStep: 'journeys20' }),
    planning: { planId: 'operation15-done', dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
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

NS5_STEP_HOOKS.operation15 = {
  beforePromptStep: beforeNs5OperationPromptStep,
  afterPromptStep: afterNs5OperationPromptStep,
};
