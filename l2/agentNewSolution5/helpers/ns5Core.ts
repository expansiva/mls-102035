/// <mls fileReference="_102035_/l2/agentNewSolution5/helpers/ns5Core.ts" enhancement="_blank"/>

import {
  indexedFile,
  listModuleFolders,
  listPipelineJsonShortNames,
  normalizeModuleName,
  pipelineJsonFile,
  readPipeline,
  writePipeline,
} from '/_102035_/l2/solution/fs.js';
import { formatRemovedLevels, removeModule } from '/_102035_/l2/solution/removeModule.js';
import {
  NS5_PIPELINE_SCHEMA_VERSION,
  NS5_STEP_IDS,
  type Ns5Invocation,
  type Ns5PipelineState,
  type Ns5PipelineStepState,
  type Ns5RebuildAllReport,
  type Ns5StepId,
} from '/_102035_/l2/solution/types.js';
import { MESSAGE_THREAD_ID_RE, messageThreadIdOk } from '/_102035_/l2/solution/messageThread.js';

export const NS5_FLOW_ID = 'agentNewSolution5' as const;
export const NS5_FLOW_VERSION = '2026-09-19-ns5-flow-v3' as const;
export const NS5_AGENT_NAME = 'agentNewSolution5' as const;

export { NS5_STEP_IDS };
export type { Ns5StepId };

const REBUILD_ALL_RE = /(^|\s)\/rebuild\s+all(?:\s+([A-Za-z][A-Za-z0-9]*))?(?=\s|$)/i;
const MODULE_RE = /(^|\s)\/module(?:\s+([A-Za-z][A-Za-z0-9]*))?(?=\s|$)/i;
const FAST_RE = /(^|\s)\/fast(?=\s|$)/i;
const RESUME_RE = /(^|\s)\/resume(?:\s+([A-Za-z][A-Za-z0-9]*))?(?=\s|$)/i;

export const NS5_STEP_TITLES: Record<Ns5StepId, string> = {
  module10: 'Module',
  operation15: 'Operation',
  journeys20: 'Journeys',
  ontology30: 'Ontology',
  judge35: 'Journeys · check',
  rules40: 'Rules',
  workflows50: 'Workflows',
  access60: 'Access',
  integration70: 'Integration',
  review72: 'Review',
  assumptions74: 'Assumptions',
  onboarding75: 'Onboarding',
  finalize80: 'Finalize',
};

export const NS5_STEP_DEPENDS_ON: Record<Ns5StepId, readonly string[]> = {
  module10: [],
  operation15: ['module10-done'],
  journeys20: ['operation15-done'],
  workflows50: ['journeys20-done'],
  ontology30: ['workflows50-done'],
  judge35: ['ontology30-done'],
  rules40: ['judge35-done'],
  access60: ['judge35-done'],
  integration70: ['rules40-done', 'workflows50-done', 'access60-done'],
  review72: ['integration70-done'],
  assumptions74: ['review72-done'],
  onboarding75: ['review72-done'],
  finalize80: ['onboarding75-done', 'assumptions74-done'],
};

export interface Ns5ParsedInvocation {
  fast: boolean;
  rebuildAll: boolean;
  /** `/resume <module>`: continue a run that stopped. Not stored: the pipeline keeps the flags of the run. */
  resume: boolean;
  module: string;
  prompt: string;
}

export function isNs5StepId(value: string): value is Ns5StepId {
  return (NS5_STEP_IDS as readonly string[]).includes(value);
}

/**
 * Maps child planIds (repair/transport, ontology fan-out, bindings, finalize) back to the owning
 * step. Done-anchors and reserved clarification ids stay unmatched so they are not dispatched.
 */
export function ownerStepId(planId: string): Ns5StepId | '' {
  if (isNs5StepId(planId)) return planId;
  for (const id of NS5_STEP_IDS) {
    if (planId === `${id}-done` || planId.startsWith(`${id}-clarification`)) continue;
    if (planId.startsWith(`${id}-`)) return id;
  }
  return '';
}

/** Parallel ontology children are scheduled as `entity:<PascalId>` (prompt and/or hook args). */
export function ns5OntologyEntitySelector(value: unknown): string {
  if (typeof value !== 'string') return '';
  const match = /^entity:([A-Z][A-Za-z0-9]*)$/.exec(value.trim());
  return match?.[1] || '';
}

/** Parallel ontology judge children are `judge:<PascalId>`. */
export function ns5OntologyJudgeSelector(value: unknown): string {
  if (typeof value !== 'string') return '';
  const match = /^judge:([A-Z][A-Za-z0-9]*)$/.exec(value.trim());
  return match?.[1] || '';
}

export function parseNs5Invocation(value: string): Ns5ParsedInvocation {
  const raw = String(value || '');
  const fast = FAST_RE.test(raw);
  const rebuildMatch = REBUILD_ALL_RE.exec(raw);
  const rebuildAll = !!rebuildMatch;
  const moduleMatch = MODULE_RE.exec(raw);
  const moduleFromFlag = moduleMatch?.[2] || '';
  const moduleFromRebuild = rebuildMatch?.[2] || '';
  const resumeMatch = RESUME_RE.exec(raw);
  const resume = !!resumeMatch;
  const module = normalizeModuleName(resumeMatch?.[2] || moduleFromFlag || moduleFromRebuild, '');
  const prompt = raw
    .replace(new RegExp(FAST_RE.source, 'gi'), '$1')
    .replace(new RegExp(MODULE_RE.source, 'gi'), '$1')
    .replace(new RegExp(REBUILD_ALL_RE.source, 'gi'), '$1')
    .replace(new RegExp(RESUME_RE.source, 'gi'), '$1')
    .replace(/\s+/g, ' ')
    .trim();
  return { fast, rebuildAll, resume, module, prompt };
}

export { MESSAGE_THREAD_ID_RE, messageThreadIdOk };

/**
 * Keep the id already on the module; otherwise take the incoming request thread.
 * Rejects a non-token with a reason. Empty / omitted incoming is a no-op.
 */
export function resolveNs5MessageThreadId(
  existing: string | undefined,
  incoming: string | undefined,
): string | undefined {
  if (existing) {
    if (!messageThreadIdOk(existing)) {
      throw new Error(`messageThreadId already stored is not a token (1–100 of A–Z a–z 0–9 _ . -): ${JSON.stringify(existing)}`);
    }
    return existing;
  }
  if (incoming === undefined || incoming === '') return undefined;
  if (!messageThreadIdOk(incoming)) {
    throw new Error(`messageThreadId must be a token of 1–100 characters (A–Z a–z 0–9 _ . -); got ${JSON.stringify(incoming)}`);
  }
  return incoming;
}

export function createEmptyPipeline(
  moduleName: string,
  sourcePrompt: string,
  invocation: Ns5Invocation,
  now = new Date().toISOString(),
  messageThreadId?: string,
): Ns5PipelineState {
  const resolved = resolveNs5MessageThreadId(undefined, messageThreadId);
  return {
    schemaVersion: NS5_PIPELINE_SCHEMA_VERSION,
    flowId: NS5_FLOW_ID,
    moduleName,
    status: 'inProgress',
    steps: {},
    sourcePrompt,
    invocation,
    updatedAt: now,
    ...(resolved ? { messageThreadId: resolved } : {}),
  };
}

export function createNs5AgentStep(
  stepId: Ns5StepId,
  moduleName: string,
): mls.msg.AIAgentStep {
  const dependsOn = [...NS5_STEP_DEPENDS_ON[stepId]];
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: NS5_STEP_TITLES[stepId],
    status: dependsOn.length ? 'waiting_dependency' : 'waiting_human_input',
    nextSteps: [],
    agentName: NS5_AGENT_NAME,
    prompt: JSON.stringify({ planId: stepId, moduleName }),
    rags: [],
    planning: {
      planId: stepId,
      dependsOn,
      executionMode: 'sequential',
      executionHost: 'client',
    },
  };
}

export function buildNs5PlannedSteps(moduleName: string): mls.msg.AIAgentStep[] {
  return NS5_STEP_IDS.map(stepId => createNs5AgentStep(stepId, moduleName));
}

/**
 * ns5_52b. Every deterministic refusal of the invocation in one pure place: the hook only carries
 * the message to the user, and the rules are testable without an ExecutionContext. An empty string
 * means the invocation may start the pipeline. Texts are English (i18n default), like the rest of
 * this block. `existing` is the module folder already on disk, '' when there is none.
 */
export function ns5EntryRefusal(invocation: Ns5ParsedInvocation, existing: string): string {
  if (invocation.resume) return resumeEntryRefusal(invocation, existing);
  if (!invocation.prompt) {
    // A bare `/rebuild all <module>` used to pass this gate: the pipeline then ran with the command
    // line as its only source and invented a module (ns5_52b, achado 3).
    return invocation.rebuildAll
      ? 'Write the request in the message body, below the @@newSolution5 command line. /rebuild all rebuilds from the request you write now, not from the previous one.'
      : 'Provide the module description after @@newSolution5.';
  }
  if (invocation.rebuildAll && !invocation.module) {
    return 'Pass /rebuild all <lowerCamel>. /rebuild all needs the module name.';
  }
  if (invocation.module && !moduleTokenOk(invocation.module)) {
    return 'Module name must be lowerCamel (example: stockControl).';
  }
  if (existing && !invocation.rebuildAll) {
    return `Module "${existing}" already exists. To regenerate, use "@@newSolution5 ${existing} /rebuild all". Nothing was changed.`;
  }
  if (invocation.rebuildAll && !existing) {
    return `Module "${invocation.module}" does not exist. /rebuild all refuses to create a module that is not there.`;
  }
  return '';
}

/** What `/resume` refuses before reading the pipeline; `ns5ResumeRefusal` answers for what is in it. */
function resumeEntryRefusal(invocation: Ns5ParsedInvocation, existing: string): string {
  if (invocation.rebuildAll) return '/resume and /rebuild all do not go together. Nothing was changed.';
  if (invocation.prompt) {
    return '/resume takes no request text: the run keeps the request it started with. Use "@@newSolution5 /resume <module>". Nothing was changed.';
  }
  if (!invocation.module) return 'Pass /resume <lowerCamel>. /resume needs the module name.';
  if (!moduleTokenOk(invocation.module)) return 'Module name must be lowerCamel (example: stockControl).';
  if (!existing) return `Module "${invocation.module}" does not exist. /resume continues a run that stopped. Nothing was changed.`;
  return '';
}

/**
 * l4_p4_426. The steps a resume runs, in order: every step not approved and every step that depends on
 * one of them, directly or not. `NS5_STEP_IDS` is in dependency order, so one pass closes the set.
 */
export function ns5ResumeRunSteps(pipeline: Ns5PipelineState): Ns5StepId[] {
  const run = new Set<string>();
  for (const stepId of NS5_STEP_IDS) {
    const approved = pipeline.steps[stepId]?.status === 'approved';
    if (!approved || NS5_STEP_DEPENDS_ON[stepId].some(anchor => run.has(anchor.replace(/-done$/, '')))) run.add(stepId);
  }
  return NS5_STEP_IDS.filter(stepId => run.has(stepId));
}

export function ns5ResumeRefusal(moduleName: string, pipeline: Ns5PipelineState | null): string {
  if (!pipeline || pipeline.flowId !== NS5_FLOW_ID || pipeline.schemaVersion !== NS5_PIPELINE_SCHEMA_VERSION) {
    return `Module "${moduleName}" has no NS5 pipeline.json to resume. Nothing was changed.`;
  }
  if (pipeline.status === 'complete') return `Module "${moduleName}" is complete: there is nothing to resume. Nothing was changed.`;
  if (pipeline.steps.module10?.status !== 'approved') {
    return `Module "${moduleName}" stopped before module10 was approved. Use "@@newSolution5 <request> /rebuild all ${moduleName}". Nothing was changed.`;
  }
  if (!ns5ResumeRunSteps(pipeline).length) return `Every step of "${moduleName}" is approved: there is nothing to resume. Nothing was changed.`;
  return '';
}

/**
 * Prepares the disk for a resume, or refuses without writing. The steps that run lose their state (an
 * approved one would ignore the new write) and their drafts, except a failed step, whose draft goes back
 * to the model as the current one. The review repair round never goes on: its draft goes with review72.
 */
export async function resumeNs5Pipeline(
  moduleName: string,
  now = new Date().toISOString(),
): Promise<{ refusal: string; pipeline?: undefined } | { refusal?: undefined; pipeline: Ns5PipelineState }> {
  const current = await readPipeline(moduleName);
  const refusal = ns5ResumeRefusal(moduleName, current);
  if (refusal || !current) return { refusal };
  const run = ns5ResumeRunSteps(current);
  const failed = new Set(run.filter(stepId => current.steps[stepId]?.status === 'failed'));
  // Drafts first: if this stops halfway, the pipeline still says which step failed.
  for (const shortName of listPipelineJsonShortNames(moduleName)) {
    if (!shortName.endsWith('-draft')) continue;
    const owner = run.find(stepId => shortName.startsWith(`${stepId}-`));
    if (!owner || (failed.has(owner) && shortName !== 'review72-repair-draft')) continue;
    const file = indexedFile(pipelineJsonFile(moduleName, shortName));
    if (!file) continue;
    const { deleteFile } = await import('/_102027_/l2/libStor.js');
    await deleteFile(file);
  }
  const steps = { ...current.steps };
  for (const stepId of run) delete steps[stepId];
  const pipeline: Ns5PipelineState = {
    ...current,
    status: 'inProgress',
    awaitingStep: undefined,
    steps,
    resumedFrom: [...(current.resumedFrom || []), { step: run[0], at: now }],
    updatedAt: now,
  };
  await writePipeline(pipeline);
  return { pipeline };
}

/**
 * The task of a resume: a step for each one with no state in the resumed pipeline, then the done-anchor,
 * already completed, of each one kept. A step whose anchors are all there is born ready: nothing else
 * would start it. The anchors come last because the host closes the root, and the task with it, as soon
 * as every child it has is completed.
 */
export function buildNs5ResumeSteps(pipeline: Ns5PipelineState): mls.msg.AIPayload[] {
  const kept = NS5_STEP_IDS.filter(stepId => pipeline.steps[stepId]);
  const anchors = new Set(kept.map(stepId => `${stepId}-done`));
  const agents = buildNs5PlannedSteps(pipeline.moduleName)
    .filter((_step, index) => !pipeline.steps[NS5_STEP_IDS[index]])
    .map(step => step.planning!.dependsOn.every(anchor => anchors.has(anchor))
      ? { ...step, status: 'waiting_human_input' as const }
      : step);
  return [...agents, ...kept.map(stepId => ({
    type: 'result',
    stepId: 0,
    interaction: null,
    stepTitle: `${NS5_STEP_TITLES[stepId]} done`,
    status: 'completed',
    nextSteps: [],
    result: JSON.stringify({ moduleName: pipeline.moduleName, artifactPaths: pipeline.steps[stepId]?.artifactPaths || [], completedStep: stepId }),
    planning: { planId: `${stepId}-done`, dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
  } as mls.msg.AIResultStep))];
}

export function existingModuleName(moduleName: string): string {
  const wanted = moduleName.toLowerCase();
  for (const name of listModuleFolders()) {
    if (name.toLowerCase() === wanted) return name;
  }
  return '';
}

export async function startNs5Pipeline(
  moduleName: string,
  sourcePrompt: string,
  invocation: Ns5Invocation,
  rebuildAll: boolean,
  messageThreadId?: string,
): Promise<Ns5PipelineState & { removalNote?: string }> {
  let removalNote = '';
  let rebuildReport: Ns5RebuildAllReport | undefined;
  let keptThreadId: string | undefined;
  if (rebuildAll) {
    const existing = await readPipeline(moduleName);
    keptThreadId = existing?.messageThreadId;
    const result = await removeModule(moduleName);
    if (result.levels) removalNote = formatRemovedLevels(result.levels, !!result.foldersRemoved);
    rebuildReport = { deleted: result.deleted, edited: result.edited, at: new Date().toISOString() };
  }
  const pipeline = createEmptyPipeline(
    moduleName,
    sourcePrompt,
    invocation,
    rebuildReport?.at,
    resolveNs5MessageThreadId(keptThreadId, messageThreadId),
  );
  if (rebuildReport) pipeline.rebuildAll = rebuildReport;
  await writePipeline(pipeline);
  return removalNote ? { ...pipeline, removalNote } : pipeline;
}

export function moduleTokenOk(moduleName: string): boolean {
  return /^[a-z][A-Za-z0-9]*$/.test(moduleName);
}

export function createNs5RetryStep(
  stepId: Ns5StepId,
  moduleName: string,
  kind: 'repair' | 'transport' | 'stat',
  attempt: number,
  extra: Record<string, unknown> = {},
): mls.msg.AIAgentStep {
  const planId = `${stepId}-${kind}-${attempt}`;
  const suffix = kind === 'repair' ? `R${attempt}` : kind === 'transport' ? `T${attempt}` : `J${attempt}`;
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: `${NS5_STEP_TITLES[stepId]} · ${suffix}`,
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: NS5_AGENT_NAME,
    prompt: JSON.stringify({ planId: stepId, moduleName, [`${kind}Attempt`]: attempt, ...extra }),
    rags: [],
    planning: {
      planId,
      dependsOn: [],
      executionMode: 'sequential',
      executionHost: 'client',
    },
  };
}

export function nextNs5RunNn(existingShortNames: readonly string[]): string {
  const re = /^run(\d+)_newsolution5$/;
  let max = 0;
  for (const name of existingShortNames) {
    const match = re.exec(name);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return String(max + 1).padStart(2, '0');
}

export function markNs5Complete(pipeline: Ns5PipelineState, now = new Date().toISOString()): Ns5PipelineState {
  if (pipeline.status === 'failed') return pipeline;
  return {
    ...pipeline,
    status: 'complete',
    awaitingStep: undefined,
    updatedAt: now,
  };
}

/**
 * l4_p4_265 s3: the codes of the issues that failed a check, once each in order of appearance. A warning
 * does not fail anything, so only `error` issues (or issues with no severity) count.
 */
export function ns5IssueCodes(issues: ReadonlyArray<{ code: string; severity?: string }>): string[] {
  const codes: string[] = [];
  for (const issue of issues) {
    if (issue.severity && issue.severity !== 'error') continue;
    if (issue.code && !codes.includes(issue.code)) codes.push(issue.code);
  }
  return codes;
}

/** `{ codes }` for a step state, or nothing: the field is absent when no check failed, never `[]`. */
export function ns5CodesField(codes: readonly string[] | undefined): { codes?: string[] } {
  return codes?.length ? { codes: [...codes] } : {};
}

/** A step failure that carries the codes of the check that caused it; the message is the caller's, untouched. */
export class Ns5CheckFailure extends Error {
  readonly codes: string[];

  constructor(message: string, codes: readonly string[]) {
    super(message);
    this.name = 'Ns5CheckFailure';
    this.codes = [...codes];
  }
}

/** The error a step throws for a failed check: plain when there is no code to carry. */
export function ns5CheckFailure(message: string, codes: readonly string[] | undefined): Error {
  return codes?.length ? new Ns5CheckFailure(message, codes) : new Error(message);
}

/** The codes a thrown error carries; empty for any other error. */
export function ns5ErrorCodes(error: unknown): string[] {
  return error instanceof Ns5CheckFailure ? error.codes : [];
}

export function markNs5Step(
  pipeline: Ns5PipelineState,
  stepId: Ns5StepId,
  next: Ns5PipelineStepState,
): Ns5PipelineState {
  const current = pipeline.steps[stepId];
  if (current?.status === 'approved') {
    return { ...pipeline, updatedAt: next.updatedAt };
  }
  const failed = next.status === 'failed';
  const approved = next.status === 'approved';
  return {
    ...pipeline,
    steps: { ...pipeline.steps, [stepId]: next },
    updatedAt: next.updatedAt,
    ...(failed ? { status: 'failed' as const, awaitingStep: undefined } : {}),
    ...(approved && pipeline.awaitingStep === stepId
      ? { status: 'inProgress' as const, awaitingStep: undefined }
      : {}),
  };
}

const stepWrites = new Map<string, Promise<unknown>>();

/**
 * For steps that run side by side (assumptions74 and onboarding75): one write after the other, each over
 * what is on disk, so neither drops the state of the other.
 */
export function writeNs5StepState(
  moduleName: string,
  stepId: Ns5StepId,
  next: Ns5PipelineStepState,
): Promise<Ns5PipelineState> {
  const write = async (): Promise<Ns5PipelineState> => {
    const pipeline = await readPipeline(moduleName);
    if (!pipeline) throw new Error(`pipeline.json is missing for ${moduleName}.`);
    const updated = markNs5Step(pipeline, stepId, next);
    await writePipeline(updated);
    return updated;
  };
  const queued = (stepWrites.get(moduleName) || Promise.resolve()).then(write, write);
  stepWrites.set(moduleName, queued);
  return queued;
}
