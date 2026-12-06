/// <mls fileReference="_102035_/l2/agentIntegrationScan/agentIntegrationScan.test.ts" enhancement="_blank" />

// No model is called here: the agent entry, and the rules this agent keeps on its own code.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import test from 'node:test';
import { afterPromptStep, beforePromptImplicit, beforePromptStep, createAgent } from '/_102035_/l2/agentIntegrationScan/agentIntegrationScan.js';
import { DECISION_SYSTEM_PROMPT } from '/_102035_/l2/agentIntegrationScan/helpers/limits.js';
import { AGENT_DIR, META, context, installScanHost, rootStep } from '/_102035_/l2/agentIntegrationScan/fixtures/nodejsScanHost.js';

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const sources = (): string[] => walk(AGENT_DIR).filter(file => file.endsWith('.ts'));
const isTestOrFixture = (file: string): boolean => file.endsWith('.test.ts') || relative(AGENT_DIR, file).startsWith('fixtures');

void test('the agent is private, of project 102035, and runs without a root model call', () => {
  const agent = createAgent();
  assert.equal(agent.agentName, 'agentIntegrationScan');
  assert.equal(agent.agentProject, 102035);
  assert.equal(agent.agentFolder, 'agentIntegrationScan');
  assert.equal(agent.visibility, 'private');
});

void test('the call plants the entry step with the normalized invocation, and a bad call is answered with a status only', async () => {
  const ok = await beforePromptImplicit(META, context(), '@@agentIntegrationScan {"mode":"probe"}');
  const message = ok[0] as mls.msg.AgentIntentAddMessageAI;
  assert.equal(message.skipRootLLM, true);
  const entry = (ok[1] as mls.msg.AgentIntentAddStep).step as mls.msg.AIAgentStep;
  assert.equal(entry.planning?.planId, 'entry10');
  assert.deepEqual(JSON.parse(entry.prompt ?? ''), { mode: 'probe', ceilingUsd: 1, batchSize: 1, from: 0, spentUsd: 0 });

  for (const bad of ['@@agentIntegrationScan', '@@agentIntegrationScan {"mode":"scan","ceilingUsd":3}', '{"mode":"x"}']) {
    const intents = await beforePromptImplicit(META, context(), bad);
    const result = (intents[1] as mls.msg.AgentIntentAddStep).step as mls.msg.AIResultStep;
    assert.equal(result.type, 'result');
    assert.equal(result.planning?.planId, 'status');
    assert.ok(result.result.length > 10);
  }
});

void test('a step the agent does not know fails, and only scan20 has an after hook', async () => {
  installScanHost();
  const unknown = { ...rootStep(), stepId: 5, planning: { planId: 'other', dependsOn: [], executionMode: 'sequential', executionHost: 'client' } } as mls.msg.AIAgentStep;
  const intents = await beforePromptStep(META, context(), rootStep(), unknown, 1);
  assert.equal((intents[0] as mls.msg.AgentIntentUpdateStatus).status, 'failed');
  assert.deepEqual(await afterPromptStep(META, context(), rootStep(), unknown, 1), []);
});

void test('the system prompt is the decision marker on line 1, one marker, and asks for no tool', () => {
  assert.equal(DECISION_SYSTEM_PROMPT.split('\n')[0], '<!-- modelType: decision -->');
  assert.equal([...DECISION_SYSTEM_PROMPT.matchAll(/<!--/gu)].length, 1);
  assert.doesNotMatch(DECISION_SYSTEM_PROMPT, /tool|function|schema|x-tool-strict|x-web-search|reasoningEffort/iu);
});

void test('the code of the agent imports nothing from another agent, and no file has a path of the local control folder', () => {
  const own = '/_102035_/l2/agentIntegrationScan/';
  const offenders: string[] = [];
  for (const file of sources()) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(/(?:from\s*|import\s*\(\s*)['"](\/_\d+_\/l2\/[^'"]+)['"]/gu)) {
      const path = match[1];
      const agent = path.split('/')[3] ?? '';
      if (path.startsWith(own)) continue;
      if (/^agent/u.test(agent) || agent === 'newRelease' || agent === 'ensaio') offenders.push(`${relative(AGENT_DIR, file)}: ${path}`);
    }
    if (/(?:\.\/)?todo\/[A-Za-z0-9._/-]+\.md/u.test(text) || /\/(?:Users|home)\/[A-Za-z0-9._-]+\//u.test(text)) offenders.push(`${relative(AGENT_DIR, file)}: a local path`);
  }
  assert.deepEqual(offenders, []);
});

void test('the code the agent ships runs in the browser too: no node module outside the tests and the fixtures', () => {
  const offenders = sources().filter(file => !isTestOrFixture(file) && /from\s+['"]node:|require\s*\(/u.test(readFileSync(file, 'utf8')));
  assert.deepEqual(offenders.map(file => relative(AGENT_DIR, file)), []);
});

void test('the text of the code and of the tests is English: ASCII only, no accent', () => {
  const offenders = sources().filter(file => [...readFileSync(file, 'utf8')].some(char => char.charCodeAt(0) > 127));
  assert.deepEqual(offenders.map(file => relative(AGENT_DIR, file)), []);
});

void test('every file name of the agent has no extra dot before the extension', () => {
  const offenders = walk(AGENT_DIR)
    .map(file => relative(AGENT_DIR, file).split('/').pop() ?? '')
    .filter(name => !/^[A-Za-z0-9]+(?:\.test)?\.(?:ts|json|md)$/u.test(name));
  assert.deepEqual(offenders, []);
});
