/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/moscow30/moscow30.ts" enhancement="_blank" />

import {
  IMPROVE_AGENT_NAME,
  parseImproveInvocation,
  serializeImproveInvocation,
  type ImproveInvocation,
} from '/_102035_/l2/agentImproveSolution/helpers/invocation.js';
import { loadImproveArtifacts } from '/_102035_/l2/agentImproveSolution/helpers/artifacts.js';
import { buildImproveContext } from '/_102035_/l2/agentImproveSolution/helpers/context.js';
import {
  doneAnchorStep,
  errorText,
  intentBase,
  isRecord,
  readAnchorResult,
} from '/_102035_/l2/agentImproveSolution/helpers/intents.js';
import {
  IMPROVE_MAX_REPAIRS,
  createImproveRepairStep,
} from '/_102035_/l2/agentImproveSolution/helpers/retryStep.js';
import { modelTraceLines } from '/_102035_/l2/agentImproveSolution/helpers/trace.js';
import {
  checkImproveSuggestions,
  formatImproveGate,
  readImproveSuggestions,
  type ImproveGateIssue,
} from '/_102035_/l2/agentImproveSolution/steps/moscow30/gate.js';
import { createWrite40Step } from '/_102035_/l2/agentImproveSolution/steps/write40/write40.js';
import { moduleFile, readDefsJson, readSourceText, setModuleRoot } from '/_102035_/l2/solution/fs.js';
import { createStrictArtifactTool, unwrapArtifactPayload } from '/_102035_/l2/solution/lib.js';
import type { Ns5ModuleArtifact } from '/_102035_/l2/solution/types.js';

export const IMPROVE_SUGGESTIONS_TOOL = 'submitImproveSuggestions' as const;
export const IMPROVE_MOSCOW_PROMPT_FILE = {
  project: 102035, level: 2, folder: 'agentImproveSolution/steps/moscow30', shortName: 'prompt', extension: '.md',
} as const;
export const IMPROVE_SUGGESTIONS_SCHEMA_FILE = {
  project: 102035, level: 2, folder: 'agentImproveSolution/schemas', shortName: 'suggestions.schema', extension: '.json',
} as const;
/** The refused answer goes back to the model with its first items only: enough to keep what was fine. */
const PREVIOUS_ITEMS_MAX = 12;

/** The arguments of a moscow30 step: the invocation, plus the repair fields on a repair attempt. */
export interface ImproveMoscowArgs {
  invocation: ImproveInvocation;
  repairAttempt: number;
  gateFeedback: string;
  previous: string;
  priorCalls: string[];
}

export function createMoscow30Step(prompt: string): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    nextSteps: [],
    status: 'waiting_human_input',
    agentName: IMPROVE_AGENT_NAME,
    stepTitle: 'Suggest improvements',
    prompt,
    rags: [],
    planning: { planId: 'moscow30', dependsOn: ['research20-done'], executionMode: 'sequential', executionHost: 'client' },
  };
}

export function readMoscowArgs(prompt: unknown, project: number): ImproveMoscowArgs {
  let raw: unknown = prompt;
  if (typeof prompt === 'string') {
    try { raw = JSON.parse(prompt); }
    catch (error) {
      console.error('[agentImproveSolution] moscow30 arguments are not JSON', error);
      throw new Error('moscow30 arguments must be one JSON object.');
    }
  }
  if (!isRecord(raw)) throw new Error('moscow30 arguments must be one JSON object.');
  const { repairAttempt, gateFeedback, previous, priorCalls, ...invocationFields } = raw;
  return {
    invocation: parseImproveInvocation(invocationFields, project),
    repairAttempt: typeof repairAttempt === 'number' && Number.isInteger(repairAttempt) && repairAttempt > 0 ? repairAttempt : 0,
    gateFeedback: typeof gateFeedback === 'string' ? gateFeedback : '',
    previous: typeof previous === 'string' ? previous : '',
    priorCalls: Array.isArray(priorCalls) ? priorCalls.filter((line): line is string => typeof line === 'string') : [],
  };
}

export function buildMoscowHumanPrompt(input: {
  direction: string;
  research: string;
  contextText: string;
  gateFeedback?: string;
  previous?: string;
}): string {
  return [
    '## Direction',
    input.direction,
    '',
    '## Market notes',
    input.research || '(none)',
    '',
    '## Context',
    input.contextText,
    input.gateFeedback ? `\n## Deterministic repair required\n${input.gateFeedback}` : '',
    input.previous ? `\n## Previous answer, first items; keep what was fine\n${input.previous}` : '',
  ].filter(part => part !== '').join('\n');
}

export async function buildImproveSuggestionsTool(): Promise<mls.msg.LLMTool> {
  const raw = await readSourceText(IMPROVE_SUGGESTIONS_SCHEMA_FILE);
  const schema: unknown = JSON.parse(raw);
  if (!isRecord(schema)) throw new Error('The suggestions schema must be an object.');
  return createStrictArtifactTool(
    IMPROVE_SUGGESTIONS_TOOL,
    'Return the suggested improvements of the module, at most 10, the best first.',
    schema,
  );
}

/** The notes research20 kept. Its anchor is what unlocked this step, so a missing one is a defect, not an empty research. */
function researchText(context: mls.msg.ExecutionContext): string {
  const anchor = readAnchorResult(context, 'research20-done');
  if (!anchor || typeof anchor.research !== 'string') throw new Error('moscow30 needs the research20-done anchor and it is missing or unreadable.');
  return anchor.research;
}

export async function beforeImproveMoscowStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const base = intentBase(context, parentStep);
  try {
    const args = readMoscowArgs(step.prompt, mls.actualProject || 0);
    const { invocation } = args;
    setModuleRoot(invocation.moduleName, null);
    // The context is not in the task record (see the `contextRule` of the flow): it is built again from the canonical files.
    const artifacts = await loadImproveArtifacts(invocation.moduleName);
    const built = buildImproveContext(artifacts, { direction: invocation.direction });
    const [systemPrompt, tool] = await Promise.all([readSourceText(IMPROVE_MOSCOW_PROMPT_FILE), buildImproveSuggestionsTool()]);
    return [{
      type: 'prompt_ready', ...base, hookSequential, args: String(step.prompt || ''),
      systemPrompt,
      humanPrompt: buildMoscowHumanPrompt({
        direction: invocation.direction,
        research: researchText(context),
        contextText: built.text,
        gateFeedback: args.gateFeedback,
        previous: args.previous,
      }),
      tools: [tool],
      toolChoice: { type: 'function', function: { name: tool.function.name } },
    }];
  } catch (error) {
    console.error('[agentImproveSolution] moscow30 failed before the model', error);
    return [failed(base, step, hookSequential, errorText(error))];
  }
}

export async function afterImproveMoscowStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const base = intentBase(context, parentStep);
  try {
    const args = readMoscowArgs(step.prompt, mls.actualProject || 0);
    const { invocation } = args;
    setModuleRoot(invocation.moduleName, null);
    const module = await readDefsJson<Ns5ModuleArtifact>(moduleFile(invocation.moduleName));
    if (!module?.sourcePrompt) throw new Error(`Module ${invocation.moduleName} has no request to compare with.`);

    const payload = unwrapArtifactPayload(step.interaction?.payload?.[0]);
    const read = readImproveSuggestions(payload);
    const issues: ImproveGateIssue[] = read.ok ? checkImproveSuggestions(read.suggestions, module.sourcePrompt) : [read.issue];

    if (read.ok && issues.length === 0) {
      return [
        {
          type: 'add-step', ...base, step: doneAnchorStep('moscow30-done', 'Suggestions done', {
            moduleName: invocation.moduleName,
            direction: invocation.direction,
            userLanguage: module.userLanguage,
            repairAttempts: args.repairAttempt,
            suggestions: read.suggestions,
            calls: [...args.priorCalls, ...modelTraceLines(step.interaction?.trace)],
          }),
        },
        { type: 'add-step', ...base, step: createWrite40Step(serializeImproveInvocation(invocation)) },
        {
          type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'completed', cleaner: 'input_output',
          traceMsg: `moscow30 approved: ${read.suggestions.length} suggestions, ${args.repairAttempt} repair(s).`,
        },
      ];
    }

    const feedback = formatImproveGate(issues);
    if (args.repairAttempt < IMPROVE_MAX_REPAIRS) {
      return [
        {
          type: 'add-step', ...base, step: createImproveRepairStep('moscow30', {
            moduleName: invocation.moduleName,
            direction: invocation.direction,
            repairAttempt: args.repairAttempt + 1,
            gateFeedback: feedback,
            previous: previousItems(payload),
            priorCalls: [...args.priorCalls, ...modelTraceLines(step.interaction?.trace)],
          }, 'Suggest improvements'),
        },
        {
          // The whole context is this step's input and the repair step has its own: drop it, keep the refused answer.
          type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'completed', cleaner: 'input',
          traceMsg: `moscow30 refused (${issues.map(issue => issue.code).join(', ')}); repair ${args.repairAttempt + 1} scheduled.`,
        },
      ];
    }
    return [failed(base, step, hookSequential, `moscow30 refused after ${IMPROVE_MAX_REPAIRS} repair(s).\n${feedback}`)];
  } catch (error) {
    console.error('[agentImproveSolution] moscow30 failed after the model', error);
    return [failed(base, step, hookSequential, errorText(error))];
  }
}

/** The first items of the refused answer as JSON text; empty when the answer had no list. */
function previousItems(payload: unknown): string {
  if (!isRecord(payload) || !Array.isArray(payload.suggestions)) return '';
  return JSON.stringify(payload.suggestions.slice(0, PREVIOUS_ITEMS_MAX));
}

function failed(
  base: ReturnType<typeof intentBase>,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  traceMsg: string,
): mls.msg.AgentIntentUpdateStatus {
  return { type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'failed', cleaner: 'input', traceMsg };
}
