/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/research20/research20.ts" enhancement="_blank" />

import {
  IMPROVE_AGENT_NAME,
  parseImproveInvocation,
  serializeImproveInvocation,
  type ImproveInvocation,
} from '/_102035_/l2/agentImproveSolution/helpers/invocation.js';
import { doneAnchorStep, errorText, intentBase, isRecord, readAnchorResult } from '/_102035_/l2/agentImproveSolution/helpers/intents.js';
import { modelTraceLines, webRequestedIn } from '/_102035_/l2/agentImproveSolution/helpers/trace.js';
import { createMoscow30Step } from '/_102035_/l2/agentImproveSolution/steps/moscow30/moscow30.js';
import { moduleFile, readDefsJson, readSourceText, setModuleRoot } from '/_102035_/l2/solution/fs.js';
import { ns5LaterRequestsBlock } from '/_102035_/l2/solution/laterRequests.js';
import { assertImproveAnalysisInputs, readImproveAnalysisInputs } from '/_102035_/l2/solution/improve/analysisInputs.js';
import type { Ns5ModuleArtifact, Ns5ModuleLaterRequest } from '/_102035_/l2/solution/types.js';

export const IMPROVE_RESEARCH_PROMPT_FILE = {
  project: 102035, level: 2, folder: 'agentImproveSolution/steps/research20', shortName: 'prompt', extension: '.md',
} as const;

/** What research20 keeps for the next step, in the `research20-done` anchor. */
export interface ImproveResearchResult {
  moduleName: string;
  /** Working notes in English. */
  research: string;
  web: {
    /** The turn asked for web search (the trace says so). */
    requested: boolean;
    /**
     * What the model said about its own answer: true when it used live web results. The platform does not report
     * it, so this is a statement of the model and null when it did not make one.
     */
    usedReportedByModel: boolean | null;
  };
  /** Which model answered and what the call asked for: the trace lines, since the step is cleaned. */
  calls: string[];
}

export function createResearch20Step(prompt: string): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    nextSteps: [],
    status: 'waiting_human_input',
    agentName: IMPROVE_AGENT_NAME,
    stepTitle: 'Research the market',
    prompt,
    rags: [],
    planning: { planId: 'research20', dependsOn: ['context10-done'], executionMode: 'sequential', executionHost: 'client' },
  };
}

export function buildResearchHumanPrompt(input: {
  sourcePrompt: string;
  laterRequests?: readonly Ns5ModuleLaterRequest[];
  direction: string;
}): string {
  const later = ns5LaterRequestsBlock(input.laterRequests);
  return ['## Request', input.sourcePrompt, ...(later ? ['', later] : []), '', '## Direction', input.direction].join('\n');
}

async function readModule(invocation: ImproveInvocation): Promise<Ns5ModuleArtifact> {
  setModuleRoot(invocation.moduleName, null);
  const module = await readDefsJson<Ns5ModuleArtifact>(moduleFile(invocation.moduleName));
  if (!module?.sourcePrompt) throw new Error(`Module ${invocation.moduleName} has no request to research.`);
  return module;
}

export async function beforeImproveResearchStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const base = intentBase(context, parentStep);
  try {
    const invocation = parseImproveInvocation(String(step.prompt || ''), mls.actualProject || 0);
    const module = await readModule(invocation);
    await assertImproveAnalysisInputs(readAnchorResult(context, 'context10-done'), () => readImproveAnalysisInputs(invocation.project, invocation.moduleName, invocation.direction));
    const systemPrompt = await readSourceText(IMPROVE_RESEARCH_PROMPT_FILE);
    return [{
      type: 'prompt_ready', ...base, hookSequential, args: String(step.prompt || ''),
      systemPrompt,
      humanPrompt: buildResearchHumanPrompt({
        sourcePrompt: module.sourcePrompt, laterRequests: module.laterRequests, direction: invocation.direction,
      }),
    }];
  } catch (error) {
    console.error('[agentImproveSolution] research20 failed before the model', error);
    return [failed(base, step, hookSequential, errorText(error))];
  }
}

/** The notes and the web flag from the answer; null when the answer has no notes. */
export function readResearchAnswer(payload: unknown): { research: string; webUsed: boolean | null } | null {
  if (!isRecord(payload) || typeof payload.result !== 'string') return null;
  const research = payload.result.trim();
  if (!research) return null;
  return { research, webUsed: typeof payload.webUsed === 'boolean' ? payload.webUsed : null };
}

export async function afterImproveResearchStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const base = intentBase(context, parentStep);
  try {
    const invocation = parseImproveInvocation(String(step.prompt || ''), mls.actualProject || 0);
    const answer = readResearchAnswer(step.interaction?.payload?.[0]);
    if (!answer) throw new Error('research20 returned no notes.');
    const result: ImproveResearchResult = {
      moduleName: invocation.moduleName,
      research: answer.research,
      web: { requested: webRequestedIn(step.interaction?.trace), usedReportedByModel: answer.webUsed },
      calls: modelTraceLines(step.interaction?.trace),
    };
    const used = result.web.usedReportedByModel === null ? 'not stated' : result.web.usedReportedByModel ? 'yes' : 'no';
    return [
      { type: 'add-step', ...base, step: doneAnchorStep('research20-done', 'Research done', { ...result }) },
      { type: 'add-step', ...base, step: createMoscow30Step(serializeImproveInvocation(invocation)) },
      {
        type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'completed',
        cleaner: 'input_output',
        traceMsg: `research20: web requested ${result.web.requested ? 'yes' : 'no'}, used by the model's own report ${used}; ${answer.research.length} characters.`,
      },
    ];
  } catch (error) {
    console.error('[agentImproveSolution] research20 failed after the model', error);
    return [failed(base, step, hookSequential, errorText(error))];
  }
}

function failed(
  base: ReturnType<typeof intentBase>,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  traceMsg: string,
): mls.msg.AgentIntentUpdateStatus {
  return { type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'failed', traceMsg };
}
