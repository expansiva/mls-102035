/// <mls fileReference="_102035_/l2/agentImproveSolution/steps/practices27/practices27.ts" enhancement="_blank" />

// The step of `practices` mode. One model call, no repair. It writes no file: the result stays in `practices27-done`.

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
import { modelTraceLines } from '/_102035_/l2/agentImproveSolution/helpers/trace.js';
import {
  IMPROVE_PRACTICES_TOOL,
  readImprovePracticesAnswer,
  type ImprovePracticeAnswer,
} from '/_102035_/l2/agentImproveSolution/steps/practices27/gate.js';
import { createWrite40Step } from '/_102035_/l2/agentImproveSolution/steps/write40/write40.js';
import { readSourceText, setModuleRoot } from '/_102035_/l2/solution/fs.js';
import { assertImproveAnalysisInputs, readImproveAnalysisInputs } from '/_102035_/l2/solution/improve/analysisInputs.js';
import { createStrictArtifactTool, unwrapArtifactPayload } from '/_102035_/l2/solution/lib.js';

export const IMPROVE_PRACTICES_PROMPT_FILE = {
  project: 102035, level: 2, folder: 'agentImproveSolution/steps/practices27', shortName: 'prompt', extension: '.md',
} as const;
export const IMPROVE_PRACTICES_SCHEMA_FILE = {
  project: 102035, level: 2, folder: 'agentImproveSolution/schemas', shortName: 'practices.schema', extension: '.json',
} as const;

const PRACTICE_FILE = {
  project: 102035, level: 2, folder: 'agentImproveSolution/practices', extension: '.md',
} as const;

/** What the `practices27-done` anchor holds. `producer` names this step. */
export interface ImprovePracticesResult {
  moduleName: string;
  userLanguage: string;
  producer: 'practices27';
  answers: ImprovePracticeAnswer[];
  calls: string[];
}

export function createPractices27Step(prompt: string): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    nextSteps: [],
    status: 'waiting_human_input',
    agentName: IMPROVE_AGENT_NAME,
    stepTitle: 'Read the practices',
    prompt,
    rags: [],
    planning: { planId: 'practices27', dependsOn: ['context10-done'], executionMode: 'sequential', executionHost: 'client' },
  };
}

/** Names of the `.md` files in `practices/`, same index `readSourceText` reads, alphabetical. */
export function listImprovePracticeNames(): string[] {
  const names: string[] = [];
  for (const file of Object.values(mls.stor.files) as Array<{
    project?: number; level?: number; folder?: string; shortName?: string; extension?: string; status?: string;
  }>) {
    if (!file || file.status === 'deleted') continue;
    if (file.project !== PRACTICE_FILE.project || file.level !== PRACTICE_FILE.level) continue;
    if (file.extension !== PRACTICE_FILE.extension || file.folder !== PRACTICE_FILE.folder) continue;
    if (file.shortName) names.push(String(file.shortName));
  }
  return names.sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
}

async function practiceTexts(names: readonly string[]): Promise<string> {
  const parts: string[] = [];
  for (const name of names) {
    const raw = await readSourceText({ ...PRACTICE_FILE, shortName: name });
    const body = raw.replace(/^<!-- mls fileReference[\s\S]*?-->\n/u, '');
    parts.push(`${name}\n${body.trimEnd()}`);
  }
  return parts.join('\n\n');
}

function schemaWithPractices(schemaText: string, names: readonly string[]): Record<string, unknown> {
  const schema: unknown = JSON.parse(schemaText);
  if (!isRecord(schema)) throw new Error('The practices schema must be an object.');
  const properties = isRecord(schema.properties) ? schema.properties : null;
  const answers = properties && isRecord(properties.answers) ? properties.answers : null;
  const items = answers && isRecord(answers.items) ? answers.items : null;
  const itemProps = items && isRecord(items.properties) ? items.properties : null;
  const practice = itemProps && isRecord(itemProps.practice) ? itemProps.practice : null;
  if (!practice) throw new Error('The practices schema has no practice field.');
  practice.enum = [...names];
  return schema;
}

async function readInput(invocation: ImproveInvocation, context: mls.msg.ExecutionContext): Promise<{ userLanguage: string; humanPrompt: string; names: string[] }> {
  const { project, moduleName, direction } = invocation;
  setModuleRoot(moduleName, null);
  const artifacts = await loadImproveArtifacts(moduleName);
  if (!artifacts.baseRevision || !artifacts.improveArtifact) {
    throw new Error('practices27 is missing the base revision or the improve artifact.');
  }
  await assertImproveAnalysisInputs(
    readAnchorResult(context, 'context10-done'),
    () => readImproveAnalysisInputs(project, moduleName, direction),
  );
  const names = listImprovePracticeNames();
  if (names.length === 0) throw new Error('The practices folder is empty.');
  const built = buildImproveContext(artifacts, { direction });
  const practices = await practiceTexts(names);
  return {
    userLanguage: built.context.userLanguage,
    names,
    humanPrompt: `## Practices\n\n${practices}\n\n## Context\n${built.text}`,
  };
}

function failed(
  base: ReturnType<typeof intentBase>,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  traceMsg: string,
): mls.msg.AgentIntentUpdateStatus {
  return { type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'failed', cleaner: 'input', traceMsg };
}

export async function beforeImprovePracticesStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const base = intentBase(context, parentStep);
  try {
    const invocation = parseImproveInvocation(step.prompt, mls.actualProject || 0);
    if (invocation.mode !== 'practices') throw new Error('practices27 runs only in practices mode.');
    const input = await readInput(invocation, context);
    const [systemPrompt, schemaText] = await Promise.all([
      readSourceText(IMPROVE_PRACTICES_PROMPT_FILE), readSourceText(IMPROVE_PRACTICES_SCHEMA_FILE),
    ]);
    const tool = createStrictArtifactTool(
      IMPROVE_PRACTICES_TOOL,
      'Return which practices fit the module.',
      schemaWithPractices(schemaText, input.names),
    );
    return [{
      type: 'prompt_ready', ...base, hookSequential, args: String(step.prompt || ''),
      systemPrompt, humanPrompt: input.humanPrompt,
      tools: [tool],
      toolChoice: { type: 'function', function: { name: tool.function.name } },
    }];
  } catch (error) {
    console.error('[agentImproveSolution] practices27 failed before the model', error);
    return [failed(base, step, hookSequential, errorText(error))];
  }
}

export async function afterImprovePracticesStep(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const base = intentBase(context, parentStep);
  try {
    const invocation = parseImproveInvocation(step.prompt, mls.actualProject || 0);
    if (invocation.mode !== 'practices') throw new Error('practices27 runs only in practices mode.');
    const input = await readInput(invocation, context);
    const read = readImprovePracticesAnswer(unwrapArtifactPayload(step.interaction?.payload?.[0]), input.names);
    if (!read.ok) return [failed(base, step, hookSequential, `practices27: ${read.message}`)];
    const result: ImprovePracticesResult = {
      moduleName: invocation.moduleName,
      userLanguage: input.userLanguage,
      producer: 'practices27',
      answers: read.answers,
      calls: modelTraceLines(step.interaction?.trace),
    };
    return [
      { type: 'add-step', ...base, step: doneAnchorStep('practices27-done', 'Practices done', { ...result }) },
      { type: 'add-step', ...base, step: createWrite40Step(serializeImproveInvocation(invocation), 'practices27-done') },
      {
        type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'completed', cleaner: 'input_output',
        traceMsg: `practices27: ${read.answers.filter(item => item.fits).length} fit, ${read.answers.length} answered.`,
      },
    ];
  } catch (error) {
    console.error('[agentImproveSolution] practices27 failed after the model', error);
    return [failed(base, step, hookSequential, errorText(error))];
  }
}
