/// <mls fileReference="_102035_/l2/agentIntegrationScan/fixtures/nodejsScanHost.ts" enhancement="_blank" />

// Test host of the agent: an in-memory `mls.stor` that holds the two data files, and a driver that plays the engine
// (it runs the hooks, keeps the task tree, and answers each batch the way a fake model is told to). No model, no network.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { afterPromptStep, beforePromptImplicit, beforePromptStep } from '/_102035_/l2/agentIntegrationScan/agentIntegrationScan.js';

export const AGENT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
export const META = { agentName: 'agentIntegrationScan' } as IAgentMeta;

type Info = { project: number; level: number; folder: string; shortName: string; extension: string };
type Stored = Info & { status: string; versionRef: string; getValueInfo: () => Promise<{ content: string }>; getContent: () => Promise<string> };

const keyOf = (info: Info): string => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;
const texts: Record<string, string> = {};

function fixtureText(name: string): string {
  texts[name] ??= readFileSync(join(AGENT_DIR, 'fixtures', `${name}.json`), 'utf8');
  return texts[name];
}

/** Installs the host. `omit` leaves a data file out, to test the refusal of a missing file. */
export function installScanHost(omit: string[] = []): void {
  const files: Record<string, Stored> = {};
  for (const name of ['pares', 'necessidades']) {
    if (omit.includes(name)) continue;
    const info: Info = { project: 102035, level: 2, folder: 'agentIntegrationScan/fixtures', shortName: name, extension: '.json' };
    const content = fixtureText(name);
    files[keyOf(info)] = { ...info, status: 'changed', versionRef: '1', getValueInfo: async () => ({ content }), getContent: async () => content };
  }
  (globalThis as unknown as { mls: unknown }).mls = { actualProject: 102035, stor: { files, getKeyToFile: keyOf } };
}

export function fixtureList<T>(name: 'pares' | 'necessidades'): T[] {
  return JSON.parse(fixtureText(name)) as T[];
}

export function context(task?: mls.msg.TaskData): mls.msg.ExecutionContext {
  return { message: { threadId: 'thread', orderAt: 'order', content: '' }, task, isTest: true } as unknown as mls.msg.ExecutionContext;
}

export function rootStep(): mls.msg.AIAgentStep {
  return {
    type: 'agent', stepId: 1, interaction: null, nextSteps: [], status: 'in_progress',
    agentName: 'agentIntegrationScan', stepTitle: 'Root', prompt: '', rags: [],
    planning: { planId: 'root', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  };
}

export interface FakeQuestion { id: string; instructions: string; options: string[] }
export interface FakeAnswer {
  index: number | null;
  confidence?: number;
  probabilities?: number[];
  refused?: boolean;
  error?: string;
}

export interface FakeModel {
  /** The answer of one question. Default: option 0 with a confidence and probabilities. */
  answer?: (question: FakeQuestion, batchNo: number) => FakeAnswer;
  /** The USD the step reports in `interaction.cost`, per batch. Default 0.0004. */
  usd?: (batchNo: number, questions: number) => number;
  /** The provider line of the trace. Default: tokens in proportion to the questions and the same cost. */
  traceLine?: (batchNo: number, questions: number, usd: number) => string | null;
  /** Marks the whole answer partial and fails the questions of the batch the function returns true for. */
  partialWhen?: (batchNo: number) => boolean;
  /** Replaces the payload altogether. */
  rawPayload?: (batchNo: number, text: string) => unknown;
  /** A failed call: the trace lines, with no payload and the status the engine gives. */
  failWith?: (batchNo: number) => string[] | null;
}

/** The step payload the engine really leaves for a chat answer with no `type` (see `unwrapDecisionPayload`). */
export function enginePayload(content: { answers: unknown[]; partial?: boolean }): Record<string, unknown> {
  return { ...content, type: 'result', status: 'failed', result: 'Error, step type not recognized', stepId: 7, interaction: null, nextSteps: null };
}

export function defaultAnswer(question: FakeQuestion): FakeAnswer {
  return { index: 0, confidence: 0.9876543, probabilities: [0.91234567, 0.05123456, 0.03642] };
}

function answersFor(model: FakeModel, humanPrompt: string, batchNo: number, partial: boolean): { answers: unknown[]; partial?: boolean } {
  const { questions } = JSON.parse(humanPrompt) as { questions: FakeQuestion[] };
  const answers = questions.map((question, position) => {
    if (partial && position % 3 === 0) return { id: question.id, index: null, error: 'timeout' };
    const given = (model.answer ?? defaultAnswer)(question, batchNo);
    if (given.index === null) return { id: question.id, index: null, ...(given.refused ? { refused: true } : {}), ...(given.error ? { error: given.error } : {}) };
    return { id: question.id, index: given.index, ...(given.confidence !== undefined ? { confidence: given.confidence } : {}), ...(given.probabilities ? { probabilities: given.probabilities } : {}) };
  });
  return { answers, ...(partial ? { partial: true } : {}) };
}

export interface ChainRun {
  prompts: Array<{ system?: string; human: string; tools: unknown; toolChoice: unknown; args: string }>;
  /** Every step the hooks added, in order. */
  added: mls.msg.AIPayload[];
  final: Record<string, unknown> | null;
  finalText: string | null;
  traceMsgs: string[];
  failed: string[];
}

/** Runs the agent end to end on the fake model. */
export async function runChain(invocation: string, model: FakeModel = {}, maxSteps = 200): Promise<ChainRun> {
  installScanHost();
  const root = rootStep();
  const task = { PK: 'task', iaCompressed: { nextSteps: [root], longMemory: {}, queueBackEnd: [], queueFrontEnd: [] } } as unknown as mls.msg.TaskData;
  const run: ChainRun = { prompts: [], added: [], final: null, finalText: null, traceMsgs: [], failed: [] };
  let nextId = 10;
  const plant = (intents: mls.msg.AgentIntent[]): mls.msg.AIAgentStep | null => {
    let next: mls.msg.AIAgentStep | null = null;
    for (const intent of intents) {
      if (intent.type === 'add-step') {
        const step = { ...intent.step, stepId: nextId++ } as mls.msg.AIPayload;
        root.nextSteps = [...(root.nextSteps ?? []), step];
        run.added.push(step);
        if (step.type === 'result' && step.planning?.planId === 'scan20-done') { run.finalText = step.result; run.final = JSON.parse(step.result) as Record<string, unknown>; }
        if (step.type === 'agent') next = step;
      } else if (intent.type === 'update-status') {
        if (intent.traceMsg) run.traceMsgs.push(intent.traceMsg);
        if (intent.status === 'failed') run.failed.push(intent.traceMsg ?? '');
      }
    }
    return next;
  };

  const entryIntents = await beforePromptImplicit(META, context(task), invocation);
  let step: mls.msg.AIAgentStep | null = plant(entryIntents);
  for (let guard = 0; step && guard < maxSteps; guard += 1) {
    const current: mls.msg.AIAgentStep = step;
    const before = await beforePromptStep(META, context(task), root, current, guard + 1);
    const ready = before.find(intent => intent.type === 'prompt_ready') as mls.msg.AgentIntentPromptReady | undefined;
    if (!ready) { step = plant(before); continue; }
    run.prompts.push({ system: ready.systemPrompt, human: ready.humanPrompt, tools: ready.tools, toolChoice: ready.toolChoice, args: ready.args });
    const batchNo = run.prompts.length;
    const questions = (JSON.parse(ready.humanPrompt) as { questions: unknown[] }).questions.length;
    const failure = model.failWith?.(batchNo) ?? null;
    const usd = model.usd ? model.usd(batchNo, questions) : 0.0004;
    const trace = [`starting provider: collab-llm model: decision user:'u1'`];
    let payload: unknown;
    let status: mls.msg.AIStepStatus = 'waiting_after_prompt';
    if (failure) {
      trace.push(...failure);
      status = 'waiting_after_prompt_with_error' as mls.msg.AIStepStatus;
    } else {
      const partial = model.partialWhen?.(batchNo) ?? false;
      const content = answersFor(model, ready.humanPrompt, batchNo, partial);
      payload = model.rawPayload ? model.rawPayload(batchNo, JSON.stringify(content)) : enginePayload(content);
      const line = model.traceLine
        ? model.traceLine(batchNo, questions, usd)
        : `provider: collab-llm model:typesafe/jev alias:decision user:'u1' inputTokens:${questions * 100} outputTokens:${questions * 3} totalTokens:${questions * 103} cost:$${usd.toFixed(4)} llmTime: 00:01`;
      if (line) trace.push(line);
    }
    const answered: mls.msg.AIAgentStep = {
      ...current, status,
      interaction: { input: [], cost: failure ? 0 : usd, trace, payload: payload === undefined ? null : [payload as mls.msg.AIPayload] },
    };
    const after = await afterPromptStep(META, context(task), root, answered, guard + 1);
    step = plant(after);
  }
  return run;
}
