/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/moscow30/moscow30.ts" enhancement="_blank" />

import {
  IMPROVE_AGENT_NAME,
  parseImproveInvocation,
  serializeImproveInvocation,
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
import { modelTraceLines } from '/_102035_/l2/agentImproveSolution/helpers/trace.js';
import { readImproveSuggestions } from '/_102035_/l2/agentImproveSolution/steps/moscow30/gate.js';
import { createWrite40Step } from '/_102035_/l2/agentImproveSolution/steps/write40/write40.js';
import { moduleFile, readDefsJson, readSourceText, setModuleRoot } from '/_102035_/l2/solution/fs.js';
import { assertImproveAnalysisInputs, fingerprintImproveAnalysis } from '/_102035_/l2/solution/improve/analysisInputs.js';
import { createStrictArtifactTool, unwrapArtifactPayload } from '/_102035_/l2/solution/lib.js';
import type { Ns5ModuleArtifact } from '/_102035_/l2/solution/types.js';

export const IMPROVE_SUGGESTIONS_TOOL = 'submitImproveSuggestions' as const;
export const IMPROVE_MOSCOW_PROMPT_FILE = {
  project: 102035, level: 2, folder: 'agentImproveSolution/steps/moscow30', shortName: 'prompt', extension: '.md',
} as const;
export const IMPROVE_SUGGESTIONS_SCHEMA_FILE = {
  project: 102035, level: 2, folder: 'agentImproveSolution/schemas', shortName: 'suggestions.schema', extension: '.json',
} as const;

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

export function buildMoscowHumanPrompt(input: {
  direction: string;
  research: string;
  contextText: string;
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
    const invocation = parseImproveInvocation(step.prompt, mls.actualProject || 0);
    setModuleRoot(invocation.moduleName, null);
    // The context is not in the task record (see the `contextRule` of the flow): it is built again from the canonical files.
    const artifacts = await loadImproveArtifacts(invocation.moduleName);
    await assertImproveAnalysisInputs(readAnchorResult(context, 'context10-done'), async () => {
      if (!artifacts.baseRevision || !artifacts.improveArtifact) {
        throw new Error('moscow30 is missing the base revision or the improve artifact needed to check analysis inputs.');
      }
      return fingerprintImproveAnalysis(artifacts.baseRevision, invocation.direction, artifacts.improveArtifact, artifacts.confirmedIntent);
    });
    const built = buildImproveContext(artifacts, { direction: invocation.direction });
    const [systemPrompt, tool] = await Promise.all([readSourceText(IMPROVE_MOSCOW_PROMPT_FILE), buildImproveSuggestionsTool()]);
    return [{
      type: 'prompt_ready', ...base, hookSequential, args: String(step.prompt || ''),
      systemPrompt,
      humanPrompt: buildMoscowHumanPrompt({
        direction: invocation.direction,
        research: researchText(context),
        contextText: built.text,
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
    const invocation = parseImproveInvocation(step.prompt, mls.actualProject || 0);
    setModuleRoot(invocation.moduleName, null);
    const module = await readDefsJson<Ns5ModuleArtifact>(moduleFile(invocation.moduleName));
    if (!module) throw new Error(`Module ${invocation.moduleName} was not found.`);

    const read = readImproveSuggestions(unwrapArtifactPayload(step.interaction?.payload?.[0]));
    if (!read.ok) return [failed(base, step, hookSequential, `moscow30: ${read.message}`)];
    return [
      {
        type: 'add-step', ...base, step: doneAnchorStep('moscow30-done', 'Suggestions done', {
          moduleName: invocation.moduleName,
          direction: invocation.direction,
          userLanguage: module.userLanguage,
          suggestions: read.suggestions,
          calls: modelTraceLines(step.interaction?.trace),
        }),
      },
      { type: 'add-step', ...base, step: createWrite40Step(serializeImproveInvocation(invocation)) },
      {
        type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'completed', cleaner: 'input_output',
        traceMsg: `moscow30: ${read.suggestions.length} suggestions.`,
      },
    ];
  } catch (error) {
    console.error('[agentImproveSolution] moscow30 failed after the model', error);
    return [failed(base, step, hookSequential, errorText(error))];
  }
}

function failed(
  base: ReturnType<typeof intentBase>,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  traceMsg: string,
): mls.msg.AgentIntentUpdateStatus {
  return { type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'failed', cleaner: 'input', traceMsg };
}
