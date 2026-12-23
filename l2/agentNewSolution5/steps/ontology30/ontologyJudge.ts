/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/ontology30/ontologyJudge.ts" enhancement="_blank"/>

import type { Ns5OntologyV3PlanDraft } from '/_102035_/l2/solution/gates/ontology30/contractsV3.js';
import { draftFile } from '/_102035_/l2/solution/fs.js';
import { NS5_AGENT_NAME } from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import { formatNs5OntologyV3Gate, type Ns5OntologyV3Issue } from '/_102035_/l2/solution/gates/ontology30/gateV3.js';
import { NS5_ONTOLOGY_V3_MAX_PARALLEL } from '/_102035_/l2/solution/gates/ontology30/contractsV3.js';

/** Parallel judge children are `judge:<PascalId>`. Rounds 10 and 20 never schedule one. */
export function judgeDraftFile(moduleName: string, entityId: string) {
  return draftFile(moduleName, `ontology30-judge-${entityId}`);
}

export function judgeFindingLines(issues: readonly Ns5OntologyV3Issue[]): string[] {
  return formatNs5OntologyV3Gate(issues).split('\n').map(line => line.trim()).filter(Boolean);
}

/**
 * Sequential gate. It waits for the entity wave, then its beforePrompt opens the fan inside it.
 * No model, no parallel mode: a waiting parallel step would arm its children at once.
 */
export function judgeGateStep(
  moduleName: string,
  round: number,
  entityIds: readonly string[],
  dependsOn: string[],
): mls.msg.AIAgentStep {
  const judgeNumber = round + 1;
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: judgeNumber === 1 ? 'Ontology · judge' : `Ontology · judge ${judgeNumber}`,
    status: 'waiting_dependency',
    nextSteps: [],
    agentName: NS5_AGENT_NAME,
    prompt: JSON.stringify({
      planId: 'ontology30',
      moduleName,
      stage: 'judge',
      entityRepairRound: round,
      entityIds: [...entityIds],
    }),
    rags: [],
    planning: {
      planId: `ontology30-judge-${judgeNumber}`,
      dependsOn,
      executionMode: 'sequential',
      executionHost: 'client',
    },
  };
}

/**
 * The fan opened inside the gate. `round` is the wave that just finished (0 detail, 1 fix 1).
 * The title counts. No judge after fix 2.
 */
export function parallelJudgeStep(
  context: mls.msg.ExecutionContext,
  hostStep: mls.msg.AIAgentStep,
  plan: Ns5OntologyV3PlanDraft,
  round: number,
  entityIds: readonly string[],
): mls.msg.AgentIntentAddStep {
  if (!context.task) throw new Error('[agentNewSolution5:ontology30] task invalid');
  if (!entityIds.length) throw new Error('ontology30 judge fan-out cannot be empty.');
  const judgeNumber = round + 1;
  // Its own name: with the gate's plan id the check would unlock as soon as the gate finished.
  const planId = `ontology30-judge-${judgeNumber}-tables`;
  return {
    type: 'add-step',
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task.PK,
    parentStepId: hostStep.stepId,
    step: {
      type: 'agent',
      stepId: 0,
      interaction: {
        input: [{ type: 'system', content: '<!-- modelType: reasoning -->' }],
        cost: 0,
        trace: [`queued ${entityIds.length} ontology30 judges`],
        payload: null,
      },
      stepTitle: judgeNumber === 1
        ? 'Ontology · judge {{completed}}/{{total}}'
        : `Ontology · judge ${judgeNumber} {{completed}}/{{total}}`,
      status: 'in_progress',
      nextSteps: [],
      agentName: NS5_AGENT_NAME,
      prompt: JSON.stringify({ planId: 'ontology30', moduleName: plan.moduleName, stage: 'judge' }),
      rags: [],
      planning: { planId, dependsOn: [], executionMode: 'parallel_dynamic', executionHost: 'client' },
    } as mls.msg.AIAgentStep,
    executionMode: { type: 'parallel', args: entityIds.map(entityId => `judge:${entityId}`), maxParallel: NS5_ONTOLOGY_V3_MAX_PARALLEL },
  };
}
