/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/review45/contracts.ts" enhancement="_blank" />

// What gate40, review45, assumptions46 and write50 share about the reading of an edit. No hook lives here.

import { NRP_AGENT_NAME, NRP_CANDIDATE_REL, parseNrpInvocation } from '/_102035_/l2/agentNewReleasePrompt/helpers/invocation.js';
import type { NrpModuleArtifacts } from '/_102035_/l2/agentNewReleasePrompt/helpers/compactIndex.js';
import type { NrpGateIssue } from '/_102035_/l2/agentNewReleasePrompt/helpers/releaseGate.js';
import type { NrpArtifactKind } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';
import { createWrite50Step, sameValue, type NrpWritePayload } from '/_102035_/l2/agentNewReleasePrompt/steps/write50/write50.js';
import { readJson, setModuleRoot, writeJson, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import { ns5LaterRequestsBlock, ns5WithLaterRequest } from '/_102035_/l2/solution/laterRequests.js';
import { readNs5OperationBlock } from '/_102035_/l2/solution/operationBlock.js';
import {
  buildNs5ReviewTool,
  ns5ReviewStaying,
  readNs5ReviewCall,
  resolveNs5ReviewRef,
  type Ns5AssumptionsReading,
  type Ns5ReviewSources,
} from '/_102035_/l2/solution/reviewReading.js';
import { ns5RuleEntries } from '/_102035_/l2/solution/rulesView.js';
import type { Ns5ModuleArtifact, Ns5ModuleAssumption, Ns5PipelineNormalization, Ns5ReviewFinding } from '/_102035_/l2/solution/types.js';

/** A finding of review45. `fromLatest`: the new request is what makes it. */
export type NrpFinding = Ns5ReviewFinding & { fromLatest: boolean };

/** `reading` and `assumptions`: that call failed or its answer was refused. `repair`: the edit that was read is written. */
export type NrpReviewFailure = 'reading' | 'repair' | 'assumptions';

/** What the reading left of this request. Carried to write50: the report and the answer to the person. */
export interface NrpReviewOutcome {
  /** The assumptions of the version written. Absent when none were read: the module keeps the ones it had. */
  assumptions?: Ns5ModuleAssumption[];
  /** Still there about this request: shown to the person. */
  warnings: NrpFinding[];
  /** What went back to the edit. Report only. */
  sent: NrpFinding[];
  /** Neither about a changed item nor made by the new request: there before. Report only. */
  older: NrpFinding[];
  failures?: NrpReviewFailure[];
  reason?: string;
  /** What the code dropped or fixed in the answers. */
  normalizations?: Ns5PipelineNormalization[];
}

/** What review45 found and what became of it, until assumptions46 closes it. */
export interface NrpFound {
  /** The version review45 read: what the repairs start from and what is written when they fail. */
  read: NrpWritePayload;
  /** The findings that go back to the edit, in the order the assumptions call numbers them. */
  sent: NrpFinding[];
  /** Counted, with no place to change or nothing to say there: only warnings. */
  unsent: NrpFinding[];
  older: NrpFinding[];
  normalizations: Ns5PipelineNormalization[];
  /** The kinds whose repair was refused. */
  refused: NrpArtifactKind[];
  failures: NrpReviewFailure[];
  reasons: string[];
}

/** `pipeline/newReleasePrompt-review.json`. On disk so the step prompts of the task stay small. */
export interface NrpReviewFile {
  /** The version the next call reads: what gate40 approved. */
  payload: NrpWritePayload;
  /** Absent until review45 has run. */
  found?: NrpFound;
}

export const NRP_REVIEW_FINDING = 'NRP_REVIEW_FINDING';

/** Appended to the prompt of review72: an edit is read, and what the new request caused has to go back to it. */
export const NRP_FROM_LATEST_PROMPT = 'This reading comes after a change. `fromLatest` is true when the last item of `## Later requests` is what makes the finding: it asks for something the design still does not say, or what it changed no longer agrees with a part that stayed. It is false for what was already there before that request.';

/** The call of review72, with `fromLatest` on each finding. The files are read, never written. */
export async function readNrpReviewCall(): Promise<{ systemPrompt: string; tool: mls.msg.LLMTool }> {
  const call = await readNs5ReviewCall();
  const schema = structuredClone(call.schema) as { $defs?: { finding?: { required: string[]; properties: Record<string, unknown> } } };
  const finding = schema.$defs?.finding;
  if (!finding) throw new Error('The schema of the reading has no finding.');
  finding.required.push('fromLatest');
  finding.properties.fromLatest = { type: 'boolean' };
  return {
    systemPrompt: `${call.systemPrompt.trimEnd()}\n\n${NRP_FROM_LATEST_PROMPT}\n`,
    tool: buildNs5ReviewTool(schema),
  };
}

/**
 * The original request and the later ones, the new one last: what the repair of a finding is given as the request,
 * since a finding may say that the request is what stays.
 */
export function nrpReviewRequests(module: Ns5ModuleArtifact, request: string, at: string): string {
  const { laterRequests } = ns5WithLaterRequest(module, { changeId: '', at, text: request });
  return [module.sourcePrompt, '', ns5LaterRequestsBlock(laterRequests)].join('\n');
}

/** The order the kinds of the findings are repaired in: the one NS5 writes them in. */
const REPAIR_ORDER: readonly NrpArtifactKind[] = ['journeys', 'workflows', 'ontology', 'rules', 'access', 'integration'];

/** Each call of the reading has one retry, for a call that failed or an answer without its list. */
export const NRP_READING_TRANSPORT_RETRIES = 1;

/** What the prompt of a retried call carries beyond the module and the request. */
export interface NrpReadingRetry {
  transportAttempt: number;
  /** Why the answer before had no shape. */
  gateFeedback: string;
}

/** The prompt of a step of the reading: the invocation, and on the retry what `NrpReadingRetry` adds. */
export function parseNrpReadingPrompt(prompt: string, project: number): { moduleName: string; request: string } & NrpReadingRetry {
  const { transportAttempt, gateFeedback, ...invocation } = JSON.parse(prompt) as Record<string, unknown>;
  const { moduleName, request } = parseNrpInvocation(invocation, project);
  return {
    moduleName,
    request,
    transportAttempt: typeof transportAttempt === 'number' ? transportAttempt : 0,
    gateFeedback: typeof gateFeedback === 'string' ? gateFeedback : '',
  };
}

/** The input of a call, with why the answer before was not taken. */
export function nrpReadingPrompt(input: string, gateFeedback: string): string {
  return gateFeedback ? `${input}\n\n## Deterministic repair required\n${gateFeedback}` : input;
}

function agentStep(
  planId: string,
  stepTitle: string,
  moduleName: string,
  request: string,
  retry?: NrpReadingRetry,
): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    nextSteps: [],
    status: 'waiting_human_input',
    agentName: NRP_AGENT_NAME,
    stepTitle: retry ? `${stepTitle} · T${retry.transportAttempt}` : stepTitle,
    prompt: JSON.stringify({ moduleName, request, ...retry }),
    rags: [],
    planning: { planId, dependsOn: ['gate40-done'], executionMode: 'sequential', executionHost: 'client' },
  };
}

export function createReview45Step(moduleName: string, request: string, retry?: NrpReadingRetry): mls.msg.AIAgentStep {
  return agentStep('review45', 'Read the edited version', moduleName, request, retry);
}

export function createAssumptions46Step(moduleName: string, request: string, retry?: NrpReadingRetry): mls.msg.AIAgentStep {
  return agentStep('assumptions46', 'Update the assumptions', moduleName, request, retry);
}

export function nrpReviewFile(project: number, moduleName: string): Ns5FileInfo {
  return { project, level: 4, folder: `${moduleName}/pipeline`, shortName: 'newReleasePrompt-review', extension: '.json' };
}

export async function writeNrpReviewFile(project: number, moduleName: string, value: NrpReviewFile): Promise<void> {
  await writeJson(nrpReviewFile(project, moduleName), value);
}

export async function readNrpReviewFile(project: number, moduleName: string, request: string): Promise<NrpReviewFile> {
  const value = await readJson<NrpReviewFile>(nrpReviewFile(project, moduleName));
  if (!value?.payload || value.payload.request !== request) {
    throw new Error(`The reading of ${moduleName} has no approved edit for this request.`);
  }
  return value;
}

/** The edited L4 as the reading takes it, the new request already among the later ones. */
export function nrpReviewSources(
  moduleName: string,
  artifacts: NrpModuleArtifacts,
  request: string,
  at: string,
  operationBlock: string,
): Ns5ReviewSources {
  const module = ns5WithLaterRequest(artifacts.module, { changeId: '', at, text: request });
  return {
    moduleName,
    request: module.sourcePrompt,
    ...(module.laterRequests ? { laterRequests: module.laterRequests } : {}),
    operationBlock,
    userLanguage: module.userLanguage,
    journeys: artifacts.journeys,
    entities: artifacts.entities,
    rules: ns5RuleEntries(artifacts.rules),
    processes: artifacts.workflows.processes,
    access: artifacts.access,
    integration: artifacts.integration,
  };
}

/** The sources of the version a call reads, with the description of operation15. */
export async function readNrpReviewSources(moduleName: string, request: string, payload: NrpWritePayload): Promise<Ns5ReviewSources> {
  // The description of operation15 was written beside the module, not in the version in editing.
  setModuleRoot(moduleName, null);
  const operationBlock = await readNs5OperationBlock(moduleName);
  setModuleRoot(moduleName, `${moduleName}/${NRP_CANDIDATE_REL}`);
  return nrpReviewSources(moduleName, payload.artifacts, request, new Date().toISOString(), operationBlock);
}

/** The item a ref names in one version of the L4. Undefined when that version has nothing by the name. */
function refItem(sources: Ns5ReviewSources, ref: string): { node: unknown } | undefined {
  const target = resolveNs5ReviewRef(sources, ref);
  if (!('node' in target)) return undefined;
  const [space, entityId, ...path] = ref.split('.');
  const entity = space === 'ontology' && path.length ? sources.entities.find(item => item.entityId === entityId) : undefined;
  if (!entity || target.node !== entity) return { node: target.node };
  // A field named without what is above it resolves to its whole entity: the item is the field.
  for (const full of [`record.fields.${path.join('.fields.')}`, `fields.${path.join('.')}`]) {
    const field = resolveNs5ReviewRef(sources, `ontology.${entityId}.${full}`);
    if ('node' in field && field.node !== entity) return { node: field.node };
  }
  return { node: entity };
}

/**
 * A finding counts when one of the items it names is new or has other content after this request, or when the new
 * request is what makes it (`fromLatest`: what it removed cannot be named, and what stayed did not change).
 * Any other was there before.
 */
export function splitNrpFindings(
  findings: readonly NrpFinding[],
  before: Ns5ReviewSources,
  after: Ns5ReviewSources,
): { counted: NrpFinding[]; older: NrpFinding[] } {
  const changed = (ref: string): boolean => {
    const now = refItem(after, ref);
    const was = refItem(before, ref);
    return !!now && (!was || !sameValue(was.node, now.node));
  };
  const counted: NrpFinding[] = [];
  const older: NrpFinding[] = [];
  for (const finding of findings) (finding.fromLatest || finding.refs.some(changed) ? counted : older).push(finding);
  return { counted, older };
}

/** The places of one kind a finding asks to change. */
function targetsOf(finding: Ns5ReviewFinding, kind: NrpArtifactKind): string[] {
  return finding.changeIn.filter(ref => ref.split('.')[0] === kind);
}

/** The kinds the findings go back to. Empty when no finding has a place to change. */
export function nrpReviewKinds(findings: readonly Ns5ReviewFinding[]): NrpArtifactKind[] {
  return REPAIR_ORDER.filter(kind => findings.some(finding => targetsOf(finding, kind).length));
}

/** The findings of one kind as the repair of gate40 reads an error. The path is no JSON pointer on purpose. */
export function nrpReviewIssues(findings: readonly Ns5ReviewFinding[], kind: NrpArtifactKind): NrpGateIssue[] {
  return findings.flatMap(finding => {
    const targets = targetsOf(finding, kind);
    if (!targets.length) return [];
    return [{
      kind,
      code: NRP_REVIEW_FINDING,
      path: targets[0].split('.').join('/'),
      message: `${finding.text} Change (${targets.join(', ')}): ${finding.change}`,
    }];
  });
}

/**
 * The places that stay, with their content, for the findings of one kind. It goes apart from the issues: the files a
 * repair may touch are the ones the issues cite.
 */
export function nrpReviewStayingLines(sources: Ns5ReviewSources, findings: readonly Ns5ReviewFinding[], kind: NrpArtifactKind): string[] {
  const staying = findings.filter(finding => targetsOf(finding, kind).length).flatMap(finding => ns5ReviewStaying(sources, finding));
  return staying.length ? [['What stays as it is, for the findings above (reference only):', ...new Set(staying)].join('\n')] : [];
}

/** What write50 receives once the assumptions call answered, or failed with `reason`. */
export function nrpReviewOutcome(found: NrpFound, assumed: Ns5AssumptionsReading | { reason: string }): NrpReviewOutcome {
  const read = 'assumptions' in assumed ? assumed : null;
  const failures: NrpReviewFailure[] = [...found.failures, ...(read ? [] : ['assumptions' as const])];
  // A sent finding stays a warning when nothing read the version, when the repairs were dropped or its own was refused.
  const open = !read || found.failures.includes('repair')
    ? found.sent
    : found.sent.filter(finding => read.stillOpen.includes(finding) || nrpReviewKinds([finding]).some(kind => found.refused.includes(kind)));
  const reason = [...found.reasons, ...('reason' in assumed ? [assumed.reason] : [])].join(' ');
  const normalizations = [...found.normalizations, ...(read?.normalizations || [])];
  return {
    ...(read ? { assumptions: read.assumptions } : {}),
    warnings: [...open, ...found.unsent],
    sent: found.sent,
    older: found.older,
    ...(failures.length ? { failures, reason } : {}),
    ...(normalizations.length ? { normalizations } : {}),
  };
}

/**
 * The end of every reading: the assumptions call over `payload`. When its step cannot be left on disk, `payload` is
 * written as it is: nothing refuses the request.
 */
export async function nrpToAssumptions(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  payload: NrpWritePayload,
  found: NrpFound,
  note: string,
): Promise<mls.msg.AgentIntent[]> {
  const base = {
    messageId: context.message.orderAt, threadId: context.message.threadId,
    taskId: context.task?.PK || '', parentStepId: parentStep.stepId,
  };
  let next: mls.msg.AIAgentStep;
  try {
    await writeNrpReviewFile(payload.project, payload.moduleName, { payload, found });
    next = createAssumptions46Step(payload.moduleName, payload.request);
  } catch (error) {
    console.error('[agentNewReleasePrompt] could not keep the reading for the assumptions call', error);
    const reason = error instanceof Error ? error.message : String(error);
    next = createWrite50Step({ ...payload, review: nrpReviewOutcome(found, { reason }) });
  }
  return [
    { type: 'add-step', ...base, step: next },
    { type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'completed', cleaner: 'input_output', traceMsg: note },
  ];
}
