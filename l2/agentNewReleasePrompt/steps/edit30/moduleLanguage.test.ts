/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/edit30/moduleLanguage.test.ts" enhancement="_blank" />

/**
 * l4_p4_316 s1: the edit prompt and the repair prompt carry the module language in one shared line, right after Request.
 * Without a language the prompt is byte-identical to a call that omits the parameter.
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { NRP_CANDIDATE_REL } from '/_102035_/l2/agentNewReleasePrompt/helpers/invocation.js';
import { buildNrpRepairHumanPrompt, type NrpGateIssue } from '/_102035_/l2/agentNewReleasePrompt/helpers/releaseGate.js';
import { comprasBase, comprasCursor, comprasMerged } from '/_102035_/l2/agentNewReleasePrompt/steps/gate40/repairCases.test.js';
import { beforeNrpEditStep, createEdit30Step, nrpModuleLanguageLine, buildNrpEditHumanPrompt } from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import { repairHumanPrompt } from '/_102035_/l2/agentNewReleasePrompt/steps/gate40/gate40.js';
import { NRP_ARTIFACT_KINDS, type NrpTriage } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';
import {
  accessFile,
  integrationFile,
  journeyFile,
  journeyIndexFile,
  moduleFile,
  ontologyEntityFile,
  ontologyIndexFile,
  renderDefsSource,
  rulesFile,
  setModuleRoot,
  workflowsFile,
} from '/_102035_/l2/solution/fs.js';
import type { Ns5AccessArtifact } from '/_102035_/l2/solution/types.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(HERE, '../../../agentNewSolution5/steps/access60/fixtures/inscricaoEvento');
const MODULE = 'inscricaoEvento';
const ROOT = `${MODULE}/${NRP_CANDIDATE_REL}`;
const REQUEST = 'Add a journey.';
const TRIAGE: NrpTriage = {
  valid: true, reason: null, clarification: null, artifacts: [...NRP_ARTIFACT_KINDS], targets: [], intent: REQUEST,
  mechanical: [], mechanicalOnly: false, assumptions: [], l3Notice: null,
};

function afterRequest(prompt: string, request: string, language: string): void {
  const line = nrpModuleLanguageLine(language);
  assert.ok(line);
  const block = `Request:\n${request}`;
  const at = prompt.indexOf(block);
  assert.notEqual(at, -1, 'the prompt has the request block');
  assert.equal(prompt.slice(at + block.length, at + block.length + 2 + line.length), `\n\n${line}`);
}

void test('the language line is one source and empty without a language', () => {
  const en = nrpModuleLanguageLine('en');
  assert.match(en, /^Module language: en\. /u);
  assert.match(en, /whatever the language of the request/u);
  assert.equal(nrpModuleLanguageLine('pt-BR').startsWith('Module language: pt-BR.'), true);
  assert.equal(nrpModuleLanguageLine(), '');
  assert.equal(nrpModuleLanguageLine(''), '');
  assert.equal(nrpModuleLanguageLine('  '), '');
  assert.equal(nrpModuleLanguageLine(null), '');
});

void test('the edit prompt of every kind carries the line after Request when the language is given', () => {
  for (const kind of NRP_ARTIFACT_KINDS) {
    const files = [{ id: kind === 'ontology' ? 'Thing' : kind === 'journeys' ? 'seeList' : kind, artifact: { id: kind } }];
    const prompt = buildNrpEditHumanPrompt(REQUEST, TRIAGE, kind, files, [], [], [], null, null, '', 'en');
    afterRequest(prompt, REQUEST, 'en');
  }
});

void test('the repair prompt of every kind carries the line after Request when the language is given', () => {
  const issue: NrpGateIssue = { kind: 'rules', code: 'NS5_X', message: 'x', path: 'rules' };
  for (const kind of NRP_ARTIFACT_KINDS) {
    const catalog = [{ id: kind, artifact: {} }];
    const prompt = buildNrpRepairHumanPrompt(REQUEST, kind, [{ ...issue, kind }], catalog, [kind], null, [], [], '', '', 'en');
    afterRequest(prompt, REQUEST, 'en');
  }
});

void test('another language fills the line; omitted or empty language leaves the prompt as today', () => {
  const files = [{ id: 'rules', artifact: { rules: [] } }];
  const catalog = [{ id: 'rules', artifact: { rules: [] } }];
  const issue: NrpGateIssue = { kind: 'rules', code: 'NS5_X', message: 'x', path: 'rules' };
  const editPt = buildNrpEditHumanPrompt(REQUEST, TRIAGE, 'rules', files, [], [], [], null, null, '', 'pt-BR');
  afterRequest(editPt, REQUEST, 'pt-BR');
  const repairPt = buildNrpRepairHumanPrompt(REQUEST, 'rules', [issue], catalog, ['rules'], null, [], [], '', '', 'pt-BR');
  afterRequest(repairPt, REQUEST, 'pt-BR');
  const editToday = buildNrpEditHumanPrompt(REQUEST, TRIAGE, 'rules', files);
  assert.equal(buildNrpEditHumanPrompt(REQUEST, TRIAGE, 'rules', files, [], [], [], null, null, '', undefined), editToday);
  assert.equal(buildNrpEditHumanPrompt(REQUEST, TRIAGE, 'rules', files, [], [], [], null, null, '', ''), editToday);
  const repairToday = buildNrpRepairHumanPrompt(REQUEST, 'rules', [issue], catalog);
  assert.equal(buildNrpRepairHumanPrompt(REQUEST, 'rules', [issue], catalog, [], null, [], [], '', '', undefined), repairToday);
  assert.equal(buildNrpRepairHumanPrompt(REQUEST, 'rules', [issue], catalog, [], null, [], [], '', '', ''), repairToday);
});

void test('the real repair caller puts the module language on the prompt', () => {
  const base = comprasBase();
  const language = String(base.module.userLanguage);
  assert.ok(language);
  const human = repairHumanPrompt(comprasCursor(comprasMerged(), 'Add a unique key.'), base, []);
  afterRequest(human, 'Add a unique key.', language);
  assert.equal(nrpModuleLanguageLine(language), nrpModuleLanguageLine(language));
});

type Info = Parameters<typeof mls.stor.getKeyToFile>[0];
type Stored = { content: string; status: string; getValueInfo: () => Promise<{ content: string }>; getContent: () => Promise<string> };

function installInscricao(): void {
  const files: Record<string, Stored> = {};
  const keyOf = (info: Info) => [info.project, info.level, info.folder, info.shortName, info.extension].join('|');
  mls.actualProject = 102035;
  mls.stor.getKeyToFile = keyOf as typeof mls.stor.getKeyToFile;
  mls.stor.files = files as unknown as typeof mls.stor.files;
  const read = (file: string) => readFileSync(join(FIXTURE, file), 'utf8');
  const put = (info: Info, content: string) => {
    const file: Stored = { content, status: 'changed', getValueInfo: async () => ({ content: file.content }), getContent: async () => file.content };
    files[keyOf(info)] = file;
  };
  setModuleRoot(MODULE, ROOT);
  put(moduleFile(MODULE), read('module.defs.ts'));
  put(journeyIndexFile(MODULE), read('journeys/index.defs.ts'));
  put(ontologyIndexFile(MODULE), read('ontology/index.defs.ts'));
  for (const name of readdirSync(join(FIXTURE, 'journeys'))) {
    if (name !== 'index.defs.ts') put(journeyFile(MODULE, name.replace('.defs.ts', '')), read(`journeys/${name}`));
  }
  for (const name of readdirSync(join(FIXTURE, 'ontology'))) {
    if (name !== 'index.defs.ts') put(ontologyEntityFile(MODULE, name.replace('.defs.ts', '')), read(`ontology/${name}`));
  }
  const render = (info: Info, name: string, value: unknown, type: string) => put(info, renderDefsSource(info, name, value, type));
  const draft = JSON.parse(read('access60-draft.json')) as { actors: Ns5AccessArtifact['actors']; grants: Ns5AccessArtifact['grants'] };
  render(accessFile(MODULE), `${MODULE}Access`, { schemaVersion: '2026-09-12-ns5-access-v3', moduleName: MODULE, ...draft }, 'Ns5AccessArtifact');
  render(rulesFile(MODULE), `${MODULE}Rules`, { schemaVersion: '2026-09-16-ns5-rules-v2', moduleName: MODULE, rules: {} }, 'Ns5RulesAny');
  render(workflowsFile(MODULE), `${MODULE}Workflows`, { processes: [] }, 'Ns5WorkflowsArtifact');
  render(integrationFile(MODULE), `${MODULE}Integration`, { inbound: [], outbound: [], plugins: [] }, 'Ns5IntegrationArtifact');
  setModuleRoot(MODULE, null);
}

void test('the real edit hook puts the module language on the prompt', async () => {
  installInscricao();
  const first = createEdit30Step(MODULE, REQUEST, { mode: 'model', kind: 'rules', triage: { ...TRIAGE, artifacts: ['rules'] }, rest: [], applied: [] });
  const prepared = await beforeNrpEditStep(
    { message: { orderAt: '1', threadId: 'lang' }, task: { PK: 'lang' } } as unknown as mls.msg.ExecutionContext,
    { type: 'agent', stepId: 1, status: 'running', nextSteps: [] } as unknown as mls.msg.AIAgentStep,
    { ...first, stepId: 5 } as mls.msg.AIAgentStep,
    1,
  );
  const ready = prepared.find((intent): intent is mls.msg.AgentIntentPromptReady => intent.type === 'prompt_ready');
  assert.ok(ready, 'the edit asks for operations');
  afterRequest(String(ready.humanPrompt), REQUEST, 'pt-BR');
  assert.equal(nrpModuleLanguageLine('pt-BR'), nrpModuleLanguageLine('pt-BR'));
});
