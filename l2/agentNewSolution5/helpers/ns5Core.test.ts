/// <mls fileReference="_102035_/l2/agentNewSolution5/helpers/ns5Core.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import {
  NS5_STEP_DEPENDS_ON,
  NS5_STEP_IDS,
  buildNs5PlannedSteps,
  createEmptyPipeline,
  createNs5RetryStep,
  markNs5Complete,
  markNs5Step,
  messageThreadIdOk,
  moduleTokenOk,
  resolveNs5MessageThreadId,
  nextNs5RunNn,
  ns5CheckFailure,
  ns5CodesField,
  ns5EntryRefusal,
  ns5ErrorCodes,
  ns5IssueCodes,
  ns5OntologyEntitySelector,
  ns5OntologyJudgeSelector,
  ownerStepId,
  parseNs5Invocation,
} from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';

// ns5_52b. The invocation gate: what it refuses never reaches a step, so it never writes in l4/.
void test('ns5EntryRefusal lets a module request through', () => {
  assert.equal(ns5EntryRefusal(parseNs5Invocation('controle de mensalidades de uma academia'), ''), '');
  assert.equal(ns5EntryRefusal(parseNs5Invocation('nova versao /rebuild all teste5'), 'teste5'), '');
});

void test('ns5EntryRefusal refuses an empty request, with or without /rebuild all', () => {
  const empty = ns5EntryRefusal(parseNs5Invocation(''), '');
  assert.match(empty, /Provide the module description/);
  // achado 3: the command line alone used to start a run that invented a module.
  const rebuild = ns5EntryRefusal(parseNs5Invocation('/rebuild all mensalidadesAcademia'), 'mensalidadesAcademia');
  assert.match(rebuild, /below the @@newSolution5 command line/);
  assert.notEqual(rebuild, empty);
});

void test('ns5EntryRefusal keeps the module gates it already had', () => {
  assert.match(ns5EntryRefusal(parseNs5Invocation('texto /rebuild all'), ''), /needs the module name/);
  // `parseNs5Invocation` already lowerCamels the token, so this gate answers a caller that did not.
  assert.match(ns5EntryRefusal({ fast: false, rebuildAll: false, resume: false, module: 'Teste5', prompt: 'texto' }, ''), /lowerCamel/);
  assert.match(ns5EntryRefusal(parseNs5Invocation('texto /module teste5'), 'teste5'), /already exists/);
  assert.match(ns5EntryRefusal(parseNs5Invocation('texto /rebuild all teste5'), ''), /does not exist/);
});

void test('parseNs5Invocation strips flags and keeps the prompt', () => {
  const parsed = parseNs5Invocation('criar o modulo x /fast /module teste5');
  assert.equal(parsed.fast, true);
  assert.equal(parsed.rebuildAll, false);
  assert.equal(parsed.module, 'teste5');
  assert.equal(parsed.prompt, 'criar o modulo x');
});

void test('parseNs5Invocation reads /rebuild all <module>', () => {
  const parsed = parseNs5Invocation('/rebuild all teste5');
  assert.equal(parsed.rebuildAll, true);
  assert.equal(parsed.module, 'teste5');
  assert.equal(parsed.prompt, '');
});

void test('bare /rebuild is not /rebuild all', () => {
  const parsed = parseNs5Invocation('criar o modulo x /rebuild /module teste5');
  assert.equal(parsed.rebuildAll, false);
  assert.match(parsed.prompt, /\/rebuild/);
});

void test('moduleTokenOk accepts lowerCamel only', () => {
  assert.equal(moduleTokenOk('teste5'), true);
  assert.equal(moduleTokenOk('stockControl'), true);
  assert.equal(moduleTokenOk('Teste5'), false);
  assert.equal(moduleTokenOk(''), false);
});

void test('planned tree is thirteen sequential steps with module10 first', () => {
  const steps = buildNs5PlannedSteps('teste5');
  assert.equal(steps.length, 13);
  assert.deepEqual(steps.map(step => step.planning?.planId), [...NS5_STEP_IDS]);
  assert.equal(steps[0].status, 'waiting_human_input');
  assert.deepEqual(steps[0].planning?.dependsOn, []);
  for (const step of steps.slice(1)) {
    assert.equal(step.status, 'waiting_dependency');
    assert.equal(step.planning?.executionMode, 'sequential');
  }
  assert.deepEqual(steps.find(step => step.planning?.planId === 'operation15')?.planning?.dependsOn, [...NS5_STEP_DEPENDS_ON.operation15]);
  assert.deepEqual(steps.find(step => step.planning?.planId === 'journeys20')?.planning?.dependsOn, ['operation15-done']);
  assert.deepEqual(steps.find(step => step.planning?.planId === 'judge35')?.planning?.dependsOn, [...NS5_STEP_DEPENDS_ON.judge35]);
  assert.deepEqual(steps.find(step => step.planning?.planId === 'rules40')?.planning?.dependsOn, [...NS5_STEP_DEPENDS_ON.rules40]);
  assert.deepEqual(steps.find(step => step.planning?.planId === 'access60')?.planning?.dependsOn, [...NS5_STEP_DEPENDS_ON.access60]);
});

void test('startNs5Pipeline stamps rebuildAll { deleted, edited, at } after removeModule', () => {
  const source = readFileSync(fileURLToPath(new URL('./ns5Core.ts', import.meta.url)), 'utf8');
  assert.match(source, /removeModule\(moduleName\)/);
  assert.match(source, /pipeline\.rebuildAll = rebuildReport/);
  assert.match(source, /deleted: result\.deleted, edited: result\.edited/);
});

// ns5_55 (c): the entry hook still opens the pipeline for a new module — what it stopped doing is
// deleting (and writing) on `/rebuild all`, which now happens in module10, after the verdict.
void test('the entry hook does not start the pipeline on /rebuild all', () => {
  const source = readFileSync(fileURLToPath(new URL('../agentNewSolution5.ts', import.meta.url)), 'utf8');
  assert.match(source, /if \(moduleName && !invocation\.rebuildAll\) await startNs5Pipeline\(moduleName, invocation\.prompt, flags, false, context\.message\.threadId\)/);
  assert.equal(source.includes('startNs5Pipeline(moduleName, invocation.prompt, flags, invocation.rebuildAll)'), false);
  // the invocation the hook does not persist is the one module10 reads from memory
  assert.match(source, /rebuildAll: 'true'/);
});

void test('empty pipeline starts inProgress with empty steps', () => {
  const pipeline = createEmptyPipeline('teste5', 'criar o modulo x', { fast: true, module: 'teste5', rebuildAll: false }, '2026-09-10T00:00:00.000Z');
  assert.equal(pipeline.status, 'inProgress');
  assert.equal(pipeline.awaitingStep, undefined);
  assert.deepEqual(pipeline.steps, {});
  assert.equal(pipeline.schemaVersion, '2026-09-10-ns5-pipeline-v1');
  assert.equal(pipeline.flowId, 'agentNewSolution5');
  assert.equal(pipeline.messageThreadId, undefined);
});

void test('createEmptyPipeline stores a valid messageThreadId', () => {
  const pipeline = createEmptyPipeline(
    'teste5',
    'criar o modulo x',
    { fast: true, module: 'teste5', rebuildAll: false },
    '2026-09-10T00:00:00.000Z',
    'thr_abc-1.2',
  );
  assert.equal(pipeline.messageThreadId, 'thr_abc-1.2');
});

void test('createEmptyPipeline refuses an invalid messageThreadId with a reason', () => {
  assert.throws(
    () => createEmptyPipeline('teste5', 'criar', { fast: false, module: 'teste5', rebuildAll: false }, undefined, 'not a token'),
    /messageThreadId must be a token/,
  );
  const empty = createEmptyPipeline('teste5', 'criar', { fast: false, module: 'teste5', rebuildAll: false }, undefined, '');
  assert.equal(empty.messageThreadId, undefined);
});

void test('resolveNs5MessageThreadId keeps the stored id on rebuild', () => {
  assert.equal(messageThreadIdOk('t_1'), true);
  assert.equal(messageThreadIdOk('has space'), false);
  assert.equal(resolveNs5MessageThreadId('old.thread-1', 'new.thread-2'), 'old.thread-1');
  assert.equal(resolveNs5MessageThreadId(undefined, 'new.thread-2'), 'new.thread-2');
  assert.throws(() => resolveNs5MessageThreadId(undefined, 'bad id'), /must be a token/);
});

void test('startNs5Pipeline reads the stored messageThreadId before removeModule', () => {
  const source = readFileSync(fileURLToPath(new URL('./ns5Core.ts', import.meta.url)), 'utf8');
  const fn = source.slice(source.indexOf('export async function startNs5Pipeline'));
  const body = fn.slice(0, fn.indexOf('\nexport function moduleTokenOk'));
  const readAt = body.indexOf('readPipeline(moduleName)');
  const removeAt = body.indexOf('removeModule(moduleName)');
  assert.ok(readAt !== -1 && readAt < removeAt, 'rebuild must keep the existing thread before deleting the module');
  assert.match(body, /resolveNs5MessageThreadId\(keptThreadId, messageThreadId\)/);
});

void test('parseNs5Invocation allows a prompt without /module', () => {
  const parsed = parseNs5Invocation('criar o modulo x /fast');
  assert.equal(parsed.fast, true);
  assert.equal(parsed.module, '');
  assert.equal(parsed.prompt, 'criar o modulo x');
});

void test('ownerStepId and retry step keep the owning module10 hook', () => {
  assert.equal(ownerStepId('module10-repair-2'), 'module10');
  const retry = createNs5RetryStep('module10', 'teste5', 'repair', 1, { gateFeedback: 'NS5_MODULE_INTERNAL_ACTOR: missing' });
  assert.equal(retry.planning?.planId, 'module10-repair-1');
  assert.match(String(retry.prompt), /"planId":"module10"/);
  assert.match(String(retry.prompt), /gateFeedback/);
});

void test('ownerStepId maps ontology fan-out children and leaves done-anchors unmatched', () => {
  assert.equal(ownerStepId('ontology30-entities-0'), 'ontology30');
  assert.equal(ownerStepId('ontology30-bindings'), 'ontology30');
  assert.equal(ownerStepId('ontology30-finalize-1'), 'ontology30');
  assert.equal(ownerStepId('ontology30-done'), '');
  assert.equal(ownerStepId('ontology30-clarification'), '');
  assert.equal(ownerStepId('judge35-revalidate-1'), 'judge35');
  assert.equal(ownerStepId('judge35-done'), '');
  assert.equal(ns5OntologyEntitySelector('entity:ItemCardapio'), 'ItemCardapio');
  assert.equal(ns5OntologyEntitySelector('{"planId":"ontology30"}'), '');
  assert.equal(ns5OntologyJudgeSelector('judge:ItemCardapio'), 'ItemCardapio');
  assert.equal(ns5OntologyJudgeSelector('entity:ItemCardapio'), '');
});

void test('nextNs5RunNn and markNs5Complete close the pipeline', () => {
  assert.equal(nextNs5RunNn([]), '01');
  assert.equal(nextNs5RunNn(['run02_newsolution5', 'pipeline']), '03');
  const pipeline = createEmptyPipeline('teste5', 'criar o modulo x', { fast: true, module: 'teste5', rebuildAll: false }, '2026-09-10T00:00:00.000Z');
  const complete = markNs5Complete(pipeline, '2026-09-10T03:00:00.000Z');
  assert.equal(complete.status, 'complete');
});

void test('markNs5Step refuses to overwrite approved', () => {
  const pipeline = createEmptyPipeline('teste5', 'criar o modulo x', { fast: true, module: 'teste5', rebuildAll: false }, '2026-09-10T00:00:00.000Z');
  const approved = markNs5Step(pipeline, 'module10', {
    status: 'approved',
    updatedAt: '2026-09-10T01:00:00.000Z',
    artifactPaths: ['l4/teste5/module.defs.ts'],
    autoReason: 'fast',
  });
  const afterFail = markNs5Step(approved, 'module10', {
    status: 'failed',
    updatedAt: '2026-09-10T02:00:00.000Z',
    error: 'late',
  });
  assert.equal(afterFail.steps.module10?.status, 'approved');
  assert.equal(afterFail.steps.module10?.error, undefined);
});

// l4_p4_265 s3: the codes of a failed check.
void test('ns5IssueCodes keeps the codes of the errors, once each in order; a warning is not a failure', () => {
  assert.deepEqual(ns5IssueCodes([
    { severity: 'error', code: 'B' },
    { severity: 'warning', code: 'W' },
    { severity: 'error', code: 'A' },
    { severity: 'error', code: 'B' },
    { code: 'C' },
  ]), ['B', 'A', 'C']);
  assert.deepEqual(ns5IssueCodes([{ severity: 'warning', code: 'W' }]), []);
});

void test('ns5CodesField is absent when there is no code, never an empty list', () => {
  assert.deepEqual(ns5CodesField([]), {});
  assert.deepEqual(ns5CodesField(undefined), {});
  assert.deepEqual(ns5CodesField(['A']), { codes: ['A'] });
});

void test('ns5CheckFailure carries the codes with the message untouched; with no code it is a plain Error', () => {
  const coded = ns5CheckFailure('boom', ['A']);
  assert.equal(coded.message, 'boom');
  assert.deepEqual(ns5ErrorCodes(coded), ['A']);
  assert.deepEqual(ns5ErrorCodes(ns5CheckFailure('boom', [])), []);
  assert.deepEqual(ns5ErrorCodes(new Error('boom')), []);
  assert.deepEqual(ns5ErrorCodes('boom'), []);
});
