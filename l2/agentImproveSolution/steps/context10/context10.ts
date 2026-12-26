/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/context10/context10.ts" enhancement="_blank" />

import { parseImproveInvocation, serializeImproveInvocation } from '/_102035_/l2/agentImproveSolution/helpers/invocation.js';
import { loadImproveArtifacts } from '/_102035_/l2/agentImproveSolution/helpers/artifacts.js';
import {
  IMPROVE_CONTEXT_MAX_CHARS,
  buildImproveContext,
  improveSectionChars,
} from '/_102035_/l2/agentImproveSolution/helpers/context.js';
import { loadImproveNotes } from '/_102035_/l2/agentImproveSolution/helpers/notebooks.js';
import { improveNoteMarks } from '/_102035_/l2/agentImproveSolution/steps/notes25/subjects.js';
import { createNotes25Step } from '/_102035_/l2/agentImproveSolution/steps/notes25/notes25.js';
import { createPractices27Step } from '/_102035_/l2/agentImproveSolution/steps/practices27/practices27.js';
import { createResearch20Step } from '/_102035_/l2/agentImproveSolution/steps/research20/research20.js';
import { setModuleRoot } from '/_102035_/l2/solution/fs.js';
import { fingerprintImproveAnalysis, type ImproveAnalysisInputs } from '/_102035_/l2/solution/improve/analysisInputs.js';

/**
 * What the step keeps in the task record: the measure, not the context. The context holds the whole L4
 * and can pass the size a task item allows, so the step that needs it builds it again with
 * `buildImproveContext` from the same canonical files.
 */
export interface ImproveContextResult {
  moduleName: string;
  direction: string;
  userLanguage: string;
  chars: number;
  limit: number;
  entitiesSummarized: boolean;
  counts: { entities: number; journeys: number };
  sectionChars: Record<string, number>;
  /** Absent when the loaded artifacts predate the improve store. The digest is not the prompt. */
  analysisInputs?: ImproveAnalysisInputs;
  /** `notes` mode only: the notes of the layer notebooks the run is about. */
  noteIds?: string[];
}

export async function beforeImproveContextStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const base = {
    messageId: context.message.orderAt, threadId: context.message.threadId,
    taskId: context.task?.PK || '', parentStepId: parentStep.stepId,
  };
  try {
    const project = mls.actualProject || 0;
    const invocation = parseImproveInvocation(String(step.prompt || ''), project);
    setModuleRoot(invocation.moduleName, null);
    const artifacts = await loadImproveArtifacts(invocation.moduleName);
    const built = buildImproveContext(artifacts, { direction: invocation.direction });
    const analysisInputs = artifacts.baseRevision && artifacts.improveArtifact
      ? await fingerprintImproveAnalysis(
        artifacts.baseRevision,
        invocation.direction,
        artifacts.improveArtifact,
        artifacts.confirmedIntent,
      )
      : undefined;
    const noteIds = invocation.mode === 'notes'
      ? improveNoteMarks(await loadImproveNotes(project, invocation.moduleName, artifacts.baseRevision ?? ''))
      : undefined;
    const result: ImproveContextResult = {
      moduleName: invocation.moduleName,
      direction: invocation.direction,
      userLanguage: built.context.userLanguage,
      chars: built.chars,
      limit: IMPROVE_CONTEXT_MAX_CHARS,
      entitiesSummarized: built.context.entitiesSummarized,
      counts: { entities: artifacts.entities.length, journeys: artifacts.journeys.length },
      sectionChars: improveSectionChars(built.context),
      ...(analysisInputs ? { analysisInputs } : {}),
      ...(noteIds ? { noteIds } : {}),
    };
    const nextStep = invocation.mode === 'notes'
      ? createNotes25Step
      : invocation.mode === 'practices'
        ? createPractices27Step
        : createResearch20Step;
    return [
      {
        type: 'add-step', ...base, step: {
          type: 'result', stepId: 0, status: 'completed', interaction: null, nextSteps: [],
          stepTitle: 'Context ready',
          result: JSON.stringify(result),
          planning: { planId: 'context10-done', dependsOn: [], executionMode: 'manual_later', executionHost: 'client' },
        } as mls.msg.AIResultStep,
      },
      { type: 'add-step', ...base, step: nextStep(serializeImproveInvocation(invocation)) },
      {
        type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'completed',
        cleaner: 'input_output',
        traceMsg: `context10: ${built.chars} chars, ${result.counts.journeys} journeys, ${result.counts.entities} entities`
          + `${result.entitiesSummarized ? ' (entities summarized)' : ''}.`,
      },
    ];
  } catch (error) {
    console.error('[agentImproveSolution] context10 failed', error);
    return [{
      type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'failed',
      cleaner: 'input_output',
      traceMsg: error instanceof Error ? error.message : String(error),
    }];
  }
}
