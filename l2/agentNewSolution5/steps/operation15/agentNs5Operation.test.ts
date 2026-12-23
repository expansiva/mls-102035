/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/operation15/agentNs5Operation.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { createAgent } from '/_102035_/l2/agentNewSolution5/agentNewSolution5.js';
import { researchLines } from '/_102035_/l2/agentNewSolution5/steps/operation15/agentNs5Operation.js';
import { NS5_STEP_HOOKS } from '/_102035_/l2/agentNewSolution5/helpers/ns5Dispatch.js';
import { readNs5OperationBlock } from '/_102035_/l2/solution/operationBlock.js';
import { createEmptyPipeline } from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import { buildNs5JourneysHumanPrompt } from '/_102035_/l2/agentNewSolution5/steps/journeys20/agentNs5Journeys.js';
import {
  draftFile,
  moduleFile,
  pipelineFile,
  readDefsJson,
  readJson,
  readPipeline,
  readSourceText,
  renderDefsSource,
} from '/_102035_/l2/solution/fs.js';
import { parseNs4ClassicDefsSource } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';
import { createStrictArtifactTool } from '/_102035_/l2/solution/lib.js';
import {
  NS5_FINALIZE_OPERATION_SKIPPED,
  buildNs5FinalizeReport,
  withOperationSkipWarning,
} from '/_102035_/l2/solution/gates/finalize80/contracts.js';
import { lintToolSchema } from '/_102025_/l2/toolSchemaLint.js';
import {
  NS5_OPERATION_HUMAN_PROMPT,
  afterNs5OperationPromptStep,
  buildNs5OperationHumanPrompt,
  buildNs5OperationSystemPrompt,
  buildNs5OperationTool,
  operationFormIssues,
  type Ns5OperationDraft,
} from '/_102035_/l2/agentNewSolution5/steps/operation15/agentNs5Operation.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REQUEST = 'The clerk records the payment when the customer asks.';
const MODULE = 'sampleModule';
const MODULE_ARTIFACT = { moduleName: MODULE, title: 'Sample', sourcePrompt: REQUEST };

function loadSchema(): Record<string, unknown> {
  return JSON.parse(readFileSync(path.join(HERE, '../../schemas/operation.schema.json'), 'utf8')) as Record<string, unknown>;
}

function goodPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    part1: 'The clerk opens the record and closes it when the customer pays.',
    part2: 'A receipt archive.',
    sources: [{ title: 'Market desk', url: 'https://example.com/desk' }],
    ...overrides,
  };
}

void test('operation15 prompt declares the four markers and the required sentences', () => {
  const source = readFileSync(path.join(HERE, 'prompt.md'), 'utf8');
  assert.match(source, /<!-- modelType: agent_high -->/);
  assert.match(source, /<!-- reasoningEffort: high -->/);
  assert.match(source, /<!-- x-web-search: true -->/);
  assert.match(source, /<!-- x-tool-strict: true -->/);
  assert.match(source, /Search the internet/);
  assert.match(source, /Answer in the language of the client's request/);
  assert.match(source, /submitNs5Operation/);
});

void test('operation15 puts the request where the marker stood and leaves no marker', () => {
  const source = readFileSync(path.join(HERE, 'prompt.md'), 'utf8');
  const prompt = buildNs5OperationSystemPrompt(source, `Line one\n${REQUEST}`);
  assert.match(prompt, /> Line one/);
  assert.match(prompt, /> The clerk records the payment when the customer asks\./);
  assert.equal(prompt.includes('{{CLIENT_REQUEST}}'), false);
  assert.equal(buildNs5OperationHumanPrompt(), NS5_OPERATION_HUMAN_PROMPT);
});

void test('operation15 schema accepts a good answer', () => {
  const schema = loadSchema();
  const tool = buildNs5OperationTool(schema, createStrictArtifactTool);
  assert.equal(tool.function.name, 'submitNs5Operation');
  assert.equal(lintToolSchema(JSON.stringify(tool.function.parameters)), null);
  assert.deepEqual(operationFormIssues(goodPayload()), []);
});

function installStor(moduleName: string, sourcePrompt: string): void {
  type Stored = { content: string; status: string; project: number; level: number; folder: string; shortName: string; extension: string; getValueInfo: () => Promise<{ content: string }>; getContent: () => Promise<string> };
  const files: Record<string, Stored> = {};
  const keyOf = (info: { project?: number; level?: number; folder?: string; shortName?: string; extension?: string }) =>
    [info.project, info.level, info.folder, info.shortName, info.extension].join('|');
  mls.stor.getKeyToFile = keyOf as typeof mls.stor.getKeyToFile;
  mls.stor.files = files as unknown as typeof mls.stor.files;
  mls.stor.localStor = {
    async setContent(file, payloadValue) { (file as unknown as Stored).content = String(payloadValue?.content ?? ''); },
  } as typeof mls.stor.localStor;
  const put = (info: { project: number; level: number; folder: string; shortName: string; extension: string }, content: string) => {
    const file = { content, status: 'changed', ...info } as Stored;
    file.getValueInfo = async () => ({ content: file.content });
    file.getContent = async () => file.content;
    files[keyOf(info)] = file;
  };
  const pipeline = createEmptyPipeline(moduleName, sourcePrompt, { fast: false, module: moduleName, rebuildAll: false });
  pipeline.steps.module10 = { status: 'approved', updatedAt: '2026-12-20T00:00:00.000Z' };
  put(pipelineFile(moduleName), `${JSON.stringify(pipeline, null, 2)}\n`);
  put(moduleFile(moduleName), renderDefsSource(moduleFile(moduleName), `${moduleName}Module`, MODULE_ARTIFACT, 'Ns5ModuleArtifact'));
  put(draftFile(moduleName, 'operation15'), '');
  const markdown = { ...pipelineFile(moduleName), shortName: 'operation', extension: '.md' };
  put(markdown, '');
}

async function runAfter(body: unknown, promptExtra: Record<string, unknown> = {}): Promise<mls.msg.AgentIntent[]> {
  installStor(MODULE, REQUEST);
  const parent = { type: 'agent', stepId: 1, status: 'running', nextSteps: [] } as mls.msg.AIAgentStep;
  const context = {
    message: { orderAt: '1', threadId: 'operation-1' },
    task: { PK: 'operation-1', iaCompressed: { longMemory: { moduleName: MODULE }, nextSteps: [parent] } },
  } as mls.msg.ExecutionContext;
  const step = {
    type: 'agent',
    stepId: 2,
    status: 'running',
    prompt: JSON.stringify({ planId: 'operation15', moduleName: MODULE, ...promptExtra }),
    interaction: { payload: [body], trace: ['provider: agent', 'x-web-search: requested'] },
  } as unknown as mls.msg.AIAgentStep;
  return afterNs5OperationPromptStep({} as never, context, parent, step, 1);
}

void test('operation15 form repair is scheduled and does not approve', async () => {
  createAgent();
  assert.ok(NS5_STEP_HOOKS.operation15?.afterPromptStep);
  const intents = await runAfter(goodPayload({ sources: ['not-an-object'] }));
  const added = intents.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  const retry = JSON.parse(String(added?.step && 'prompt' in added.step ? added.step.prompt : '{}')) as { repairAttempt?: number; gateFeedback?: string };
  assert.equal(retry.repairAttempt, 1);
  assert.match(String(retry.gateFeedback), /sources\[0\] must have string title and url/);
  const pipeline = await readPipeline(MODULE);
  assert.notEqual(pipeline?.steps.operation15?.status, 'approved');
  assert.equal('actors' in (pipeline?.steps.operation15 || {}), false);
});

function panelReadsDone(status: string, steps: { status: string }[]): boolean {
  const failed = new Set(['failed', 'unavailable', 'rejected']);
  if (status === 'failed' || steps.some(step => failed.has(step.status))) return false;
  return status === 'complete' && steps.every(step => step.status === 'approved');
}

async function assertSkipped(intents: mls.msg.AgentIntent[], reason: RegExp): Promise<void> {
  const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.status, 'completed');
  assert.match(String(status?.traceMsg), /operation15 skipped/);
  assert.match(String(status?.traceMsg), reason);
  const done = intents.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  assert.equal(done?.step.planning?.planId, 'operation15-done');
  const pipeline = await readPipeline(MODULE);
  assert.equal(pipeline?.steps.operation15?.status, 'approved');
  assert.match(String(pipeline?.steps.operation15?.skipReason), reason);
  assert.equal(pipeline?.status === 'failed', false);
  assert.equal('actors' in (pipeline?.steps.operation15 || {}), false);
  const stored = await readJson<Ns5OperationDraft>(draftFile(MODULE, 'operation15'));
  assert.equal(stored, null);
  assert.equal(await readNs5OperationBlock(MODULE), '');
  const today = buildNs5JourneysHumanPrompt({ sourcePrompt: REQUEST, userLanguage: 'en', actors: [] });
  assert.equal(buildNs5JourneysHumanPrompt({ sourcePrompt: REQUEST, userLanguage: 'en', actors: [], operationBlock: '' }), today);
  const markdown = await readSourceText({ ...pipelineFile(MODULE), shortName: 'operation', extension: '.md' });
  assert.match(markdown, /## Operation skipped/);
  assert.match(markdown, reason);
  const steps = Object.values(pipeline?.steps || {}).map(step => ({ status: step?.status || '' }));
  assert.equal(panelReadsDone('complete', steps), true);
}

void test('operation15 call failure skips, releases journeys20, and leaves today\'s human prompt', async () => {
  const intents = await runAfter('no tool result', { transportAttempt: 1 });
  await assertSkipped(intents, /no usable operation artifact/);
});

void test('operation15 empty part 1 skips after repair', async () => {
  const intents = await runAfter(goodPayload({ part1: '   ' }), { repairAttempt: 2 });
  await assertSkipped(intents, /operation15 returned no part 1/);
});

void test('finalize80 warning for a skipped operation15 does not fail, and the panel still reads done', () => {
  const counts = { actors: 1, journeys: 1, entities: 1, rules: 0, processes: 0, grants: 0 };
  const passed = buildNs5FinalizeReport('sampleModule', [], [], counts);
  const same = withOperationSkipWarning(passed, '  ');
  assert.equal(same, passed);
  const warned = withOperationSkipWarning(passed, 'operation15 returned no part 1');
  assert.equal(warned.finalStatus, 'passed');
  assert.equal(warned.errors.length, 0);
  const issue = warned.warnings.find(item => item.code === NS5_FINALIZE_OPERATION_SKIPPED);
  assert.equal(issue?.message, 'operation15 returned no part 1');
  assert.equal(issue?.path, 'steps.operation15');
  assert.equal(panelReadsDone('complete', [
    { status: 'approved' },
    { status: 'approved' },
  ]), true);
});

void test('operation15 empty sources approve with a warning and keep the trace', async () => {
  const intents = await runAfter(goodPayload({ sources: [] }));
  const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.status, 'completed');
  assert.match(String(status?.traceMsg), /operation15 approved/);
  assert.match(String(status?.traceMsg), /warning: operation15 returned no sources/);
  const done = intents.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  assert.equal(done?.step.planning?.planId, 'operation15-done');
  const pipeline = await readPipeline(MODULE);
  assert.equal(pipeline?.steps.operation15?.status, 'approved');
  assert.equal('actors' in (pipeline?.steps.operation15 || {}), false);
  const stored = await readJson<Ns5OperationDraft>(draftFile(MODULE, 'operation15'));
  assert.equal(stored?.part1.includes('clerk opens'), true);
  assert.equal(stored?.part2, 'A receipt archive.');
  assert.deepEqual(stored?.sources, []);
  assert.equal(stored?.request, REQUEST);
  assert.deepEqual(stored?.trace, ['provider: agent', 'x-web-search: requested']);
  const markdown = await readSourceText({ ...pipelineFile(MODULE), shortName: 'operation', extension: '.md' });
  assert.match(markdown, /### Part 1: how the request works/);
  assert.match(markdown, /### Part 2: what the market would have in addition/);
  assert.match(markdown, /## Sources/);
  assert.match(markdown, /\(none\)/);
});

void test('operation15 writes the research into module.defs.ts, whole', async () => {
  const part1 = '  First line (assumption).\n\n- "quoted" `tick` ${x} */ \\ end\n';
  const part2 = `${'long text '.repeat(2000)}\n`;
  const sources = [{ title: 'Market desk', url: 'https://example.com/desk?a=1&b=2' }];
  await runAfter(goodPayload({ part1, part2, sources }));
  assert.deepEqual(await readDefsJson(moduleFile(MODULE)), {
    ...MODULE_ARTIFACT,
    research: { description: researchLines(part1), notRequested: researchLines(part2), sources },
  });
  const step = (await readPipeline(MODULE))?.steps.operation15;
  assert.ok(step?.compile, 'the compile is recorded');
  assert.ok(step?.artifactPaths?.some(item => item.endsWith('module.defs.ts')));
});

void test('a skipped operation15 leaves module.defs.ts without research', async () => {
  await runAfter('no tool result', { transportAttempt: 1 });
  assert.deepEqual(await readDefsJson(moduleFile(MODULE)), MODULE_ARTIFACT);
});

void test('the research is kept one sentence per line, with nothing lost, and reads back the same', () => {
  const file = fileURLToPath(new URL('../../../solution/fixtures/operation15/research.json', import.meta.url));
  const real = JSON.parse(readFileSync(file, 'utf8')) as { part1: string; part2: string; sources: { title: string; url: string }[] };
  const research = { description: researchLines(real.part1), notRequested: researchLines(real.part2), sources: real.sources };
  const plain = (text: string) => text.replace(/\s+/g, ' ').trim();
  assert.equal(plain(research.description.join(' ')), plain(real.part1));
  assert.equal(plain(research.notRequested.join(' ')), plain(real.part2));
  assert.equal([...research.description, ...research.notRequested].some(item => /[\r\n]/.test(item)), false);
  assert.ok(research.description.length > real.part1.split('\n').length);
  assert.ok(research.description.includes(''));
  assert.ok(Math.max(...research.description.map(item => item.length)) <= 400);
  const source = renderDefsSource(moduleFile('cantina'), 'cantinaModule', { research }, 'Ns5ModuleArtifact');
  assert.equal(source.includes('`'), false);
  assert.ok(real.sources.every(item => source.includes(`"url": "${item.url}"`)));
  assert.deepEqual(parseNs4ClassicDefsSource<{ research: typeof research }>(source)?.research, research);
});

void test('a sentence break is punctuation followed by space and a capital letter, and nothing else', () => {
  assert.deepEqual(
    researchLines('Custa 1.5 ou mais (assumption). Veja www.exemplo.com.br/a.B? Sim! não quebra aqui. É o fim.\n\nOutro: etc. e tal'),
    ['Custa 1.5 ou mais (assumption).', 'Veja www.exemplo.com.br/a.B?', 'Sim! não quebra aqui.', 'É o fim.', '', 'Outro: etc. e tal'],
  );
  assert.deepEqual(researchLines('  '), []);
});
