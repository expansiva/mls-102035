/// <mls fileReference="_102035_/l2/agentModuleChain/agentModuleChain.ts" enhancement="_102027_/l2/enhancementAgent" />

/**
 * The conductor: no model. One step per command: it reads the module, takes the next command of `next.ts`, runs that
 * agent to its end in its own task, checks it and goes on. It repairs, repeats and deletes nothing.
 */

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { nextStep, type ModuleView } from '/_102035_/l2/agentModuleChain/next.js';
import { readModuleView } from '/_102035_/l2/agentModuleChain/view.js';
import { existingModuleName, moduleTokenOk } from '/_102035_/l2/agentPlannerL4/helpers/plCore.js';
import { implementationReadiness } from '/_102035_/l2/solution/candidate/implementationReadiness.js';
import {
  readL4Implementation, recordL4ImplementationPhase, type L4ImplementationRecord,
} from '/_102035_/l2/solution/candidate/moduleImplementation.js';
import { diffModuleLayers } from '/_102035_/l2/solution/candidate/moduleLayers.js';
import { readActiveL4Change } from '/_102035_/l2/solution/candidate/moduleRevision.js';

export const CHAIN_AGENT_NAME = 'agentModuleChain' as const;

/** Two tasks created in the same second can get the same identifier on the server. */
export const WAIT_BEFORE_COMMAND_MS = 2000;

/** What the conductor reads of the task of an agent it ran. */
export interface ChildRun {
  taskId: string;
  threadId: string;
  messageId: string;
  status: string;
  log: string;
  cost: number;
  results: string[];
}

/** One command the chain ran. */
export interface ChainRecord {
  command: string;
  task: string;
  cost: number;
  ms: number;
}

interface ChainArgs {
  moduleName: string;
  request?: string;
  steps: ChainRecord[];
  /** What the last agent answered: said when its command changed nothing. */
  said?: string[];
}

export interface ChainDependencies {
  runChild?: (context: mls.msg.ExecutionContext, command: string) => Promise<ChildRun>;
  wait?: (ms: number) => Promise<void>;
  view?: typeof readModuleView;
  readiness?: typeof implementationReadiness;
  diff?: typeof diffModuleLayers;
}

export function createAgent(dependencies: ChainDependencies = {}): IAgentAsync {
  return {
    agentName: CHAIN_AGENT_NAME,
    agentProject: 102035,
    agentFolder: 'agentModuleChain',
    agentDescription: 'Take a module from the request to the close, one agent after another.',
    visibility: 'public',
    beforePromptImplicit,
    beforePromptStep: (_agent, context, parentStep, step, hookSequential) => chainStep(dependencies, context, parentStep, step, hookSequential),
  };
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function parseArgs(userPrompt: string): ChainArgs {
  const value = JSON.parse(userPrompt || '{}') as { moduleName?: unknown; request?: unknown };
  const moduleName = typeof value.moduleName === 'string' ? value.moduleName.trim() : '';
  if (!moduleTokenOk(moduleName)) throw new Error('moduleName must be a lowerCamel module name');
  if (value.request !== undefined && typeof value.request !== 'string') throw new Error('request must be a text');
  return { moduleName: existingModuleName(moduleName) || moduleName, ...(value.request ? { request: value.request } : {}), steps: [] };
}

function agentStep(args: ChainArgs): mls.msg.AIAgentStep {
  const n = args.steps.length + 1;
  return {
    type: 'agent', stepId: 0, interaction: null, nextSteps: [], stepTitle: `Chain ${n}`,
    status: n === 1 ? 'waiting_human_input' : 'waiting_dependency',
    agentName: CHAIN_AGENT_NAME, prompt: JSON.stringify(args), rags: [],
    planning: { planId: `c${n}`, dependsOn: n === 1 ? [] : [`c${n - 1}`], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
}

function resultStep(planId: string, title: string, result: string): mls.msg.AIResultStep {
  return {
    type: 'result', stepId: 0, interaction: null, nextSteps: [], status: 'completed', stepTitle: title, result,
    planning: { planId, dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIResultStep;
}

async function beforePromptImplicit(
  agent: IAgentMeta, context: mls.msg.ExecutionContext, userPrompt: string,
): Promise<mls.msg.AgentIntent[]> {
  let args: ChainArgs | null = null;
  let refusal = '';
  try {
    args = parseArgs(userPrompt);
  } catch (error) {
    console.error('[agentModuleChain] entry refused', error);
    refusal = `refused: ${errorText(error)}`;
  }
  const addMessage: mls.msg.AgentIntentAddMessageAI = {
    type: 'add-message-ai', skipRootLLM: true,
    request: {
      action: 'addMessageAI', agentName: agent.agentName,
      inputAI: [
        { type: 'system', content: 'agentModuleChain: no model.' },
        { type: 'human', content: args ? args.moduleName : refusal },
      ],
      taskTitle: args ? `Chain ${args.moduleName}` : 'Chain refused',
      threadId: context.message.threadId,
      userMessage: context.message.content,
      longTermMemory: { flowName: CHAIN_AGENT_NAME },
    },
  };
  return [addMessage, {
    type: 'add-step', messageId: '', threadId: context.message.threadId, taskId: '', parentStepId: 1,
    step: args ? agentStep(args) : resultStep('status', 'Status', refusal),
  }];
}

let childSequence = 0;

function childContext(context: mls.msg.ExecutionContext, content: string): mls.msg.ExecutionContext {
  let createAt = '';
  // The orchestration keys its AbortController by `createAt`: it must differ from the caller's.
  while (!createAt || createAt === context.message.createAt) {
    createAt = `${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}.${1000 + (++childSequence)}`;
  }
  return {
    task: undefined, isTest: context.isTest,
    message: {
      threadId: context.message.threadId,
      senderId: context.message.senderId || context.task?.owner || '',
      createAt, orderAt: '', content,
    },
  } as mls.msg.ExecutionContext;
}

interface StepNode {
  type?: string;
  result?: unknown;
  nextSteps?: StepNode[] | null;
  interaction?: { cost?: number; payload?: StepNode[] | null } | null;
}

/** The status, cost and result texts of a task. */
export function summarizeChild(context: mls.msg.ExecutionContext): ChildRun {
  const task = context.task as (mls.msg.TaskData & { last_update_log?: string; messageid_created?: string }) | undefined;
  const results: string[] = [];
  let cost = 0;
  const walk = (steps: StepNode[] | null | undefined): void => {
    for (const step of steps ?? []) {
      cost += Number(step.interaction?.cost) || 0;
      if (step.type === 'result') results.push(String(step.result));
      walk(step.nextSteps);
      walk(step.interaction?.payload);
    }
  };
  walk(task?.iaCompressed?.nextSteps as StepNode[] | undefined);
  return {
    taskId: task?.PK ?? '', threadId: context.message.threadId, messageId: task?.messageid_created ?? '',
    status: String(task?.status ?? ''), log: String(task?.last_update_log ?? ''), cost, results,
  };
}

/** `@@newSolution5` names `agentNewSolution5`, as the chat reads it. */
function agentNameOf(command: string): string {
  const name = /^@@([a-zA-Z][a-zA-Z0-9]*)/u.exec(command)?.[1] ?? '';
  return name.startsWith('agent') ? name : `agent${name.slice(0, 1).toUpperCase()}${name.slice(1)}`;
}

async function runAgent(context: mls.msg.ExecutionContext, command: string): Promise<ChildRun> {
  const { executeBeforePrompt, loadAgent } = await import('/_102027_/l2/aiAgentOrchestration.js');
  const agent = await loadAgent(agentNameOf(command));
  if (!agent) throw new Error(`invalid agent ${agentNameOf(command)}`);
  const child = childContext(context, command);
  await executeBeforePrompt(agent, child);
  return summarizeChild(child);
}

/** Records a phase of the accepted application, as the screen does after its agent ran. */
async function recordPhase(
  dependencies: ChainDependencies, project: number, moduleName: string, index: number,
  command: { agent: string; command: string }, run: Pick<ChildRun, 'taskId' | 'threadId' | 'messageId'>, startedAt: string,
): Promise<void> {
  const record: L4ImplementationRecord | null = await readL4Implementation(project, moduleName);
  if (!record) return;
  const verdict = await (dependencies.readiness ?? implementationReadiness)({ project, moduleName, record, index });
  if (verdict.state !== 'done') return;
  const change = await readActiveL4Change(project, moduleName);
  const changedDefs = record.initial || !change ? undefined
    : (await (dependencies.diff ?? diffModuleLayers)(project, moduleName, change.baseId)).map(({ path, status, level }) => ({ path, status, level }));
  await recordL4ImplementationPhase(project, moduleName, {
    name: `runAgents:${index}`, agent: command.agent, command: command.command, attempt: 1,
    taskId: run.taskId, threadId: run.threadId, messageId: run.messageId, status: 'done',
    startedAt, endedAt: new Date().toISOString(), ...(changedDefs ? { changedDefs } : {}),
  });
}

/** The smoke is run by the shell: its phase is recorded when its file proves it, before anything removes that file. */
async function viewAfterSmoke(dependencies: ChainDependencies, project: number, args: ChainArgs): Promise<ModuleView> {
  const read = () => (dependencies.view ?? readModuleView)(project, args.moduleName, args.request);
  const view = await read();
  if (view.change?.state !== 'applied') return view;
  const index = view.change.commands.findIndex(item => item.phase !== 'done');
  const item = view.change.commands[index];
  if (!item || item.ref.agent !== 'cli' || item.phase !== null || item.readiness.state !== 'done' || !item.readiness.verified) return view;
  await recordPhase(dependencies, project, args.moduleName, index, item.ref, { taskId: '', threadId: '', messageId: '' }, new Date().toISOString());
  return read();
}

interface Outcome {
  /** The command this step ran, when it ran one. */
  record?: ChainRecord;
  said?: string[];
  /** Set on the last step: `done:`, `system:`, `refused:` or `failed:`. */
  end?: string;
}

const totalCost = (steps: readonly ChainRecord[]): number => Math.round(steps.reduce((sum, step) => sum + step.cost, 0) * 1e6) / 1e6;

function ending(prefix: 'done' | 'system' | 'refused' | 'failed', args: ChainArgs, steps: ChainRecord[], data: Record<string, unknown>): string {
  return `${prefix}: ${JSON.stringify({ moduleName: args.moduleName, ...data, totalCost: totalCost(steps), steps })}`;
}

async function advance(dependencies: ChainDependencies, context: mls.msg.ExecutionContext, args: ChainArgs): Promise<Outcome> {
  const project = Number(mls.actualProject || 0);
  const view = await viewAfterSmoke(dependencies, project, args);
  const step = nextStep(view, args.steps.map(item => item.command));
  if (step.kind === 'done') return { end: ending('done', args, args.steps, { failed: step.failed }) };
  if (step.kind === 'refused') {
    return { end: ending('refused', args, args.steps, { reason: step.reason, ...(args.said?.length ? { said: args.said } : {}) }) };
  }
  if (step.system) return { end: ending('system', args, args.steps, { system: true, command: step.command }) };

  await (dependencies.wait ?? (ms => new Promise<void>(resolve => setTimeout(resolve, ms))))(WAIT_BEFORE_COMMAND_MS);
  const startedAt = new Date().toISOString();
  const started = Date.now();
  const record: ChainRecord = { command: step.command, task: '', cost: 0, ms: 0 };
  const stop = (reason: string): Outcome => ({
    record, end: ending('failed', args, [...args.steps, record], { agent: step.agent, command: step.command, reason }),
  });
  try {
    const run = await (dependencies.runChild ?? runAgent)(context, step.command);
    Object.assign(record, { task: run.taskId, cost: run.cost, ms: Date.now() - started });
    if (run.taskId && run.taskId === context.task?.PK) return stop('the task of the agent has the identifier of the task of the chain');
    // A close that left something behind answers `implemented:` with `repeat` or `releaseNotClosed`.
    const bad = run.results.find(result => /^(refused|failed):/u.test(result)
      || /^implemented: .*"(repeat|releaseNotClosed)":/su.test(result));
    if (bad) return stop(bad);
    if (run.status !== 'done') return stop(`the task ended "${run.status}": ${run.log || run.results.join('; ')}`);
    if (view.change?.state === 'applied') {
      const index = view.change.commands.findIndex(item => item.phase !== 'done' && item.ref.command === step.command);
      if (index >= 0) await recordPhase(dependencies, project, args.moduleName, index, view.change.commands[index].ref, run, startedAt);
    }
    return { record, said: run.results };
  } catch (error) {
    // A cost or step limit of the command line ends the whole run.
    if (error instanceof Error && error.name === 'LimitAbort') throw error;
    console.error(`[agentModuleChain] ${step.command}`, error);
    record.ms = Date.now() - started;
    return stop(errorText(error));
  }
}

async function chainStep(
  dependencies: ChainDependencies,
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const base = {
    messageId: context.message.orderAt, threadId: context.message.threadId,
    taskId: context.task?.PK || '', parentStepId: parentStep.stepId,
  };
  const add = (payload: mls.msg.AIPayload): mls.msg.AgentIntentAddStep => ({ type: 'add-step', ...base, step: payload });
  const completed = (traceMsg: string): mls.msg.AgentIntentUpdateStatus => ({
    type: 'update-status', ...base, stepId: step.stepId, hookSequential, status: 'completed', traceMsg,
  });
  // The root has no planning of the chain.
  if (!step.planning?.planId) return [completed('Root bootstrap completed without LLM.')];
  let args: ChainArgs | null = null;
  let outcome: Outcome;
  try {
    args = JSON.parse(step.prompt || '') as ChainArgs;
    outcome = await advance(dependencies, context, args);
  } catch (error) {
    if (error instanceof Error && error.name === 'LimitAbort') throw error;
    console.error('[agentModuleChain] the module could not be read', error);
    outcome = { end: `failed: ${JSON.stringify({ moduleName: args?.moduleName, reason: errorText(error), steps: args?.steps ?? [] })}` };
  }
  const n = (args?.steps.length ?? 0) + 1;
  const intents: mls.msg.AgentIntent[] = [];
  if (outcome.record) intents.push(add(resultStep(`r${n}`, `Command ${n}`, `step ${n}: ${JSON.stringify(outcome.record)}`)));
  if (outcome.end) intents.push(add(resultStep('end', 'Chain', outcome.end)));
  else if (args && outcome.record) intents.push(add(agentStep({ ...args, steps: [...args.steps, outcome.record], said: outcome.said })));
  intents.push(completed(outcome.end ? outcome.end.slice(0, 200) : `ran ${outcome.record?.command}`));
  return intents;
}
