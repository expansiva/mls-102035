/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/write40/write40.ts" enhancement="_blank" />

import { IMPROVE_AGENT_NAME, parseImproveInvocation } from '/_102035_/l2/agentImproveSolution/helpers/invocation.js';
import { doneAnchorStep, errorText, intentBase, isRecord, readAnchorResult } from '/_102035_/l2/agentImproveSolution/helpers/intents.js';
import { readImproveSuggestions } from '/_102035_/l2/agentImproveSolution/steps/moscow30/gate.js';
import {
  IMPROVE_REQUEST_EXTENSION,
  IMPROVE_RUN_FOLDER,
  IMPROVE_RUN_JSON_EXTENSION,
  IMPROVE_RUN_SCHEMA_VERSION,
  buildMustRequest,
  deriveImproveRunId,
  type ImproveRunRecord,
} from '/_102035_/l2/agentImproveSolution/steps/write40/record.js';
import { displayPath, normalizeModuleName, writeJson, writeSourceText, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';

export function createWrite40Step(prompt: string): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    nextSteps: [],
    status: 'waiting_human_input',
    agentName: IMPROVE_AGENT_NAME,
    stepTitle: 'Write the suggestions',
    prompt,
    rags: [],
    planning: { planId: 'write40', dependsOn: ['moscow30-done'], executionMode: 'sequential', executionHost: 'client' },
  };
}

/**
 * The two files of a run, in `l4/<module>/pipeline/improve`. The folder is the canonical one whatever root
 * `setModuleRoot` points at (the agent never writes a candidate), and the shortName is the runId.
 */
export function improveRunFiles(project: number, moduleName: string, runId: string): { json: Ns5FileInfo; request: Ns5FileInfo } {
  const folder = `${normalizeModuleName(moduleName)}/${IMPROVE_RUN_FOLDER}`;
  return {
    json: { project, level: 4, folder, shortName: runId, extension: IMPROVE_RUN_JSON_EXTENSION },
    request: { project, level: 4, folder, shortName: runId, extension: IMPROVE_REQUEST_EXTENSION },
  };
}

function textList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((line): line is string => typeof line === 'string') : [];
}

/** Writes the analysis and the Must request. Runs in the before hook: the step has no model, so it has no after hook. */
export async function beforeImproveWriteStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const base = intentBase(context, parentStep);
  try {
    const project = mls.actualProject || 0;
    const invocation = parseImproveInvocation(String(step.prompt || ''), project);
    const suggested = readAnchorResult(context, 'moscow30-done');
    const research = readAnchorResult(context, 'research20-done');
    if (!suggested || !research) throw new Error('write40 needs the moscow30-done and research20-done anchors and one is missing or unreadable.');
    const read = readImproveSuggestions(suggested);
    if (!read.ok) throw new Error(`The moscow30-done anchor does not hold a list of suggestions: ${read.issue.message}`);
    const web = isRecord(research.web) ? research.web : {};

    const runId = deriveImproveRunId(context.task?.PK, context.message.orderAt);
    const record: ImproveRunRecord = {
      schemaVersion: IMPROVE_RUN_SCHEMA_VERSION,
      runId,
      moduleName: invocation.moduleName,
      direction: invocation.direction,
      userLanguage: typeof suggested.userLanguage === 'string' ? suggested.userLanguage : '',
      modelCalls: { research20: textList(research.calls), moscow30: textList(suggested.calls) },
      web: {
        requested: web.requested === true,
        usedReportedByModel: typeof web.usedReportedByModel === 'boolean' ? web.usedReportedByModel : null,
      },
      repairAttempts: typeof suggested.repairAttempts === 'number' ? suggested.repairAttempts : 0,
      suggestions: read.suggestions,
    };
    const request = buildMustRequest(read.suggestions);
    const files = improveRunFiles(project, invocation.moduleName, runId);
    const jsonPath = await writeJson(files.json, record);
    await writeSourceText(files.request, request);
    const requestPath = displayPath(files.request);
    const musts = request ? request.trimEnd().split('\n').length : 0;

    return [
      {
        type: 'add-step', ...base, step: doneAnchorStep('write40-done', 'Suggestions written', {
          moduleName: invocation.moduleName, runId, files: { json: jsonPath, request: requestPath },
          suggestions: read.suggestions.length, musts,
        }),
      },
      {
        type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'completed', cleaner: 'input_output',
        traceMsg: `write40: ${read.suggestions.length} suggestions, ${musts} must; wrote ${jsonPath} and ${requestPath}.`,
      },
    ];
  } catch (error) {
    console.error('[agentImproveSolution] write40 failed', error);
    return [{
      type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'failed', cleaner: 'input_output',
      traceMsg: errorText(error),
    }];
  }
}
