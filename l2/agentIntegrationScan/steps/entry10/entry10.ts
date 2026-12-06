/// <mls fileReference="_102035_/l2/agentIntegrationScan/steps/entry10/entry10.ts" enhancement="_blank" />

import { initialCursor } from '/_102035_/l2/agentIntegrationScan/helpers/cursor.js';
import { parseScanInvocation } from '/_102035_/l2/agentIntegrationScan/helpers/invocation.js';
import { completed, errorText, intentBase, resultStep } from '/_102035_/l2/agentIntegrationScan/helpers/intents.js';
import { SCAN_OPTIONS } from '/_102035_/l2/agentIntegrationScan/helpers/limits.js';
import { loadScanData } from '/_102035_/l2/agentIntegrationScan/helpers/pairs.js';
import { createScan20Step } from '/_102035_/l2/agentIntegrationScan/steps/scan20/scan20.js';

/** Checks the invocation and the two data files, writes the plan in the `entry10-done` anchor and plants the first batch. No model. */
export async function beforeScanEntryStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const base = intentBase(context, parentStep);
  try {
    const invocation = parseScanInvocation(String(step.prompt || ''));
    const data = await loadScanData();
    const cursor = initialCursor(invocation, data.pairs.length);
    const runsInRange = data.runs.filter(run => run.to > cursor.start && run.from < cursor.end);
    return [
      {
        type: 'add-step', ...base,
        step: resultStep('entry10-done', 'Entry verified', {
          mode: cursor.mode,
          ceilingUsd: cursor.ceilingUsd,
          batchSize: cursor.batchSize,
          pairs: { total: cursor.total, start: cursor.start, end: cursor.end },
          needs: data.needs.length,
          runsInRange: runsInRange.length,
          options: [...SCAN_OPTIONS],
          spentBeforeUsd: cursor.spentBeforeUsd,
          nextStep: 'scan20',
        }),
      },
      { type: 'add-step', ...base, step: createScan20Step(cursor) },
      completed(base, step, hookSequential, `entry10: ${cursor.mode}, pairs ${cursor.start} to ${cursor.end} of ${cursor.total}, ceiling ${cursor.ceilingUsd} USD.`),
    ];
  } catch (error) {
    console.error('[agentIntegrationScan] entry10 failed', error);
    return [{
      type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'failed', cleaner: 'input_output',
      traceMsg: errorText(error),
    }];
  }
}
