/// <mls fileReference="_102035_/l2/solution/taskResults.ts" enhancement="_blank" />
import type { AIPayload, TaskData } from '/_102036_/l2/shared/interfaces.js';

/** Canonical result/clarification payloads, including nested agent interactions. */
export function taskResultTexts(task: TaskData): string[] {
  const output: string[] = [];
  function visit(steps: AIPayload[]) {
    for (const step of steps) {
      if (step.type === 'result') output.push(step.result);
      if (step.type === 'clarification') output.push(step.json || step.stepTitle || '');
      visit(step.nextSteps || []);
      visit(step.interaction?.payload || []);
    }
  }
  visit(task.iaCompressed?.nextSteps || []);
  return [...new Set(output)];
}
