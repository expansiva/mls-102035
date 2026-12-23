/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/module10/agentNs5Module.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { providerEdgeCases } from '/_102035_/l2/solution/testing/providerEdgeCases.js';
import { lintToolSchema } from '/_102025_/l2/toolSchemaLint.js';
import { createNs4FlexibleWorkerTool } from '/_102035_/l2/solution/helpers/ns4WorkerTools.js';
import { ownerStepId } from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import { loadNs5FixtureJson, NS5_REAL_MODULES } from '/_102035_/l2/solution/testing/ns5RealFixtures.test.js';
import { NS5_MODULE_SCHEMA_VERSION, type Ns5ModuleArtifact } from '/_102035_/l2/solution/types.js';
import { buildNs5ModuleHumanPrompt } from '/_102035_/l2/agentNewSolution5/steps/module10/agentNs5Module.js';
import {
  NS5_MODULE_SYSTEM_ACTOR_DROP_CHOICE,
  NS5_MODULE_SYSTEM_ACTOR_KEEP_CHOICE,
  buildNs5ModuleTool,
  normalizeNs5ModuleArtifact,
  ns5DropSystemActorDecisionId,
  ns5ModuleRequestKind,
} from '/_102035_/l2/agentNewSolution5/steps/module10/contracts.js';
import { validateNs5ModuleArtifact } from '/_102035_/l2/solution/gates/module10/gate.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function loadSchema(): Record<string, unknown> {
  return JSON.parse(
    readFileSync(path.join(HERE, '../../schemas/module.schema.json'), 'utf8'),
  ) as Record<string, unknown>;
}

const SOURCE = 'modulo comandaRestaurante, portugues. perfis: garcom e caixa.';

function validPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schemaVersion: NS5_MODULE_SCHEMA_VERSION,
    moduleName: 'comandaRestaurante5',
    title: 'Floor orders',
    userLanguage: 'pt-BR',
    productLanguages: ['pt-BR'],
    defaultLanguage: 'pt-BR',
    sourcePrompt: SOURCE,
    actors: [
      {
        actorId: 'garcom',
        kind: 'internal',
        origin: 'named',
        title: 'Waiter',
        description: 'Opens the table order and launches items.',
      },
      {
        actorId: 'caixa',
        kind: 'internal',
        origin: 'named',
        title: 'Cashier',
        description: 'Closes the order and frees the table.',
      },
    ],
    scope: { inScope: ['Table orders'], outOfScope: ['Payroll'] },
    ...overrides,
  };
}

void test('module10 tool schema is provider-clean', () => {
  const tool = buildNs5ModuleTool(loadSchema(), createNs4FlexibleWorkerTool);
  assert.equal(tool.function.name, 'submitNs5Module');
  assert.equal(lintToolSchema(JSON.stringify(tool.function.parameters)), null);
});

void test('real module10 drafts of both runs pass the gate', () => {
  for (const moduleName of NS5_REAL_MODULES) {
    const draft = loadNs5FixtureJson<Ns5ModuleArtifact>('fixtures/module10', `${moduleName}-draft.json`);
    const { artifact, actors } = normalizeNs5ModuleArtifact(draft, {
      sourcePrompt: draft.sourcePrompt,
      fixedModuleName: moduleName,
    });
    const gate = validateNs5ModuleArtifact(artifact, { fixedModuleName: moduleName, actors });
    assert.equal(gate.ok, true, `${moduleName}: ${gate.issues.map(issue => issue.code).join(', ')}`);
    assert.equal(actors.every(actor => actor.origin === 'named'), true, moduleName);
    assert.ok(actors.some(actor => actor.kind === 'internal'), moduleName);
    assert.equal('actors' in artifact, false, moduleName);
    assert.equal('scope' in artifact, false, moduleName);
  }
});

// ns5_52b: the intent gate. The three prompts of the run are answered by the model; what this file
// proves is that the verdict is read, that it never lands on the artifact, and that the step refuses
// before its first write.
void test('module10 tool asks for requestKind', () => {
  const schema = loadSchema();
  const required = (schema.required as string[]) || [];
  assert.ok(required.includes('requestKind'));
  const properties = schema.properties as Record<string, { enum?: string[] }>;
  assert.deepEqual(properties.requestKind?.enum, ['moduleRequest', 'notAModuleRequest']);
});

void test('ns5ModuleRequestKind reads the verdict and keeps older payloads working', () => {
  assert.equal(ns5ModuleRequestKind(validPayload({ requestKind: 'notAModuleRequest' })), 'notAModuleRequest');
  assert.equal(ns5ModuleRequestKind(validPayload({ requestKind: 'moduleRequest' })), 'moduleRequest');
  // A draft recorded before this gate (every fixture) still runs.
  assert.equal(ns5ModuleRequestKind(validPayload()), 'moduleRequest');
  assert.equal(ns5ModuleRequestKind(undefined), 'moduleRequest');
});

void test('the verdict never reaches the artifact', () => {
  const { artifact } = normalizeNs5ModuleArtifact(validPayload({ requestKind: 'moduleRequest' }), {
    sourcePrompt: SOURCE,
    fixedModuleName: 'comandaRestaurante5',
  });
  assert.equal('requestKind' in artifact, false);
});

void test('module10 refuses a non-module request before it writes anything', () => {
  const source = readFileSync(path.join(HERE, 'agentNs5Module.ts'), 'utf8');
  const after = source.slice(source.indexOf('export async function afterNs5ModulePromptStep'));
  const body = after.slice(0, after.indexOf('\nexport async function', 1));
  const gate = body.indexOf("ns5ModuleRequestKind(payload) === 'notAModuleRequest'");
  assert.notEqual(gate, -1, 'the intent gate is gone');
  // ns5_55: `startNs5Pipeline(` is the deletion. It is in this list because the verdict must run
  // before the module is removed, not after.
  for (const write of ['startNs5Pipeline(', 'ensurePipeline(', 'writeJson(', 'writeDefs(', 'writePipeline(']) {
    const at = body.indexOf(write);
    if (at === -1) continue;
    assert.ok(gate < at, `${write} runs before the intent gate`);
  }
  assert.ok(body.indexOf('NS5_MODULE_NOT_A_REQUEST') > gate, 'the user is not told why nothing was created');
});

// ns5_55 (a): `/rebuild all` + a text that is not a module request must be refused with the module
// still on disk. That holds only while the verdict has no exemption and the entry hook deletes
// nothing — the two halves of the reorder.
void test('the intent gate has no /rebuild all exemption', () => {
  const source = readFileSync(path.join(HERE, 'agentNs5Module.ts'), 'utf8');
  const after = source.slice(source.indexOf('export async function afterNs5ModulePromptStep'));
  const body = after.slice(0, after.indexOf('\nexport async function', 1));
  assert.equal(body.includes("!invocation.rebuildAll && ns5ModuleRequestKind"), false);
  assert.match(body, /if \(ns5ModuleRequestKind\(payload\) === 'notAModuleRequest'\)/);
});

// ns5_55 (b): the good half. Past the verdict, the rebuild removes the module and opens a fresh
// pipeline (`startNs5Pipeline` stamps `rebuildAll.at` — see ns5Core.test.ts), before any write.
void test('module10 starts the rebuild after the verdict and before the first write', () => {
  const source = readFileSync(path.join(HERE, 'agentNs5Module.ts'), 'utf8');
  const after = source.slice(source.indexOf('export async function afterNs5ModulePromptStep'));
  const body = after.slice(0, after.indexOf('\nexport async function', 1));
  const start = body.indexOf('startNs5Pipeline(moduleName, sourcePrompt, invocation, true, context.message.threadId)');
  assert.notEqual(start, -1, 'module10 no longer starts the rebuild');
  assert.ok(start < body.indexOf('ensurePipeline('), 'the rebuild starts after the pipeline it should replace');
  assert.ok(start < body.indexOf('writeJson('), 'the draft is written before the removal');
});

// ns5_55: while the rebuild is in flight the module on disk is the previous run's, so its
// pipeline.json must not decide the invocation nor the request being rebuilt.
void test('a rebuild in flight reads its invocation and prompt from the context, not from the old pipeline', () => {
  const source = readFileSync(path.join(HERE, 'agentNs5Module.ts'), 'utf8');
  assert.match(source, /function rebuildAllInFlight\(context: mls\.msg\.ExecutionContext\): boolean/);
  const read = source.slice(source.indexOf('async function readSourcePrompt'));
  assert.match(read.slice(0, read.indexOf('\n}')), /!rebuildAllInFlight\(context\)/);
  const invocation = source.slice(source.indexOf('function invocationOf'));
  const body = invocation.slice(0, invocation.indexOf('\n}'));
  assert.ok(body.indexOf('if (memory.rebuildAll) return memory;') < body.indexOf('pipeline?.invocation'));
});

// ns5_55: same reason, for the draft. The transport retry is scheduled *before* the verdict, so on a
// rebuild it still sees the previous module's draft — only a repair runs past the removal.
void test('a rebuild does not offer the previous run draft as the current one', () => {
  const source = readFileSync(path.join(HERE, 'agentNs5Module.ts'), 'utf8');
  const before = source.slice(source.indexOf('export async function beforeNs5ModulePromptStep'));
  const body = before.slice(0, before.indexOf('\nexport async function', 1));
  assert.match(body, /const keepPreviousDraft = !invocation\.rebuildAll \|\| parsed\.repairAttempt > 0;/);
  assert.match(body, /moduleName && keepPreviousDraft \? readJson\(draftFile/);
});

void test('normalize rewrites pt to pt-BR and leaves en alone', () => {
  const portuguese = normalizeNs5ModuleArtifact(validPayload({
    userLanguage: 'pt',
    productLanguages: ['pt'],
    defaultLanguage: 'pt',
  }), { sourcePrompt: SOURCE, fixedModuleName: 'comandaRestaurante5' });
  assert.equal(portuguese.artifact.userLanguage, 'pt-BR');
  assert.deepEqual(portuguese.artifact.productLanguages, ['pt-BR']);
  assert.equal(portuguese.artifact.defaultLanguage, 'pt-BR');
  assert.ok(portuguese.normalizations.some(item => item.kind === 'ptToPtBR'));
  const mixed = normalizeNs5ModuleArtifact(validPayload({
    userLanguage: 'pt',
    productLanguages: ['pt', 'pt-BR'],
    defaultLanguage: 'pt',
  }), { sourcePrompt: SOURCE, fixedModuleName: 'comandaRestaurante5' });
  assert.deepEqual(mixed.artifact.productLanguages, ['pt-BR']);
  const english = normalizeNs5ModuleArtifact(validPayload({
    userLanguage: 'en',
    productLanguages: ['en'],
    defaultLanguage: 'en',
    sourcePrompt: 'module in english. profiles: waiter and cashier.',
  }), { sourcePrompt: 'module in english. profiles: waiter and cashier.', fixedModuleName: 'hiringPipeline' });
  assert.equal(english.artifact.userLanguage, 'en');
  assert.deepEqual(english.artifact.productLanguages, ['en']);
  assert.equal(english.normalizations.some(item => item.kind === 'ptToPtBR'), false);
});

void test('persistArtifact writes language normalizations on pipeline.json module10', () => {
  const source = readFileSync(path.join(HERE, 'agentNs5Module.ts'), 'utf8');
  const persist = source.slice(source.indexOf('async function persistArtifact'));
  assert.match(persist, /normalizations/);
  assert.match(persist, /writeStepState/);
});

void test('normalize + gate accept a valid payload', () => {
  const { artifact, actors, i18nWarnings } = normalizeNs5ModuleArtifact(validPayload(), {
    sourcePrompt: SOURCE,
    fixedModuleName: 'comandaRestaurante5',
  });
  assert.equal(i18nWarnings.length, 0);
  const gate = validateNs5ModuleArtifact(artifact, { fixedModuleName: 'comandaRestaurante5', actors });
  assert.equal(gate.ok, true, gate.issues.map(issue => `${issue.code}: ${issue.message}`).join('\n'));
  assert.equal(artifact.schemaVersion, NS5_MODULE_SCHEMA_VERSION);
  assert.equal(artifact.sourcePrompt, SOURCE);
});

void test('gate rejects a module with no internal actor', () => {
  const { artifact, actors } = normalizeNs5ModuleArtifact(validPayload({
    actors: [{
      actorId: 'cliente',
      kind: 'external',
      origin: 'inferred',
      title: 'Customer',
      description: 'Pays at the table.',
    }],
  }), { sourcePrompt: SOURCE });
  const gate = validateNs5ModuleArtifact(artifact, { actors });
  assert.equal(gate.ok, false);
  assert.ok(gate.issues.some(issue => issue.code === 'NS5_MODULE_INTERNAL_ACTOR'));
});

void test('gate rejects a default language outside productLanguages', () => {
  const { artifact, actors } = normalizeNs5ModuleArtifact(validPayload({
    productLanguages: ['pt-BR'],
    defaultLanguage: 'pt-BR',
  }), { sourcePrompt: SOURCE });
  const broken: Ns5ModuleArtifact = { ...artifact, defaultLanguage: 'en' };
  const gate = validateNs5ModuleArtifact(broken, { actors });
  assert.equal(gate.ok, false);
  assert.ok(gate.issues.some(issue => issue.code === 'NS5_MODULE_DEFAULT_LANGUAGE'));
});

void test('gate rejects a duplicate actor id', () => {
  const { artifact, actors } = normalizeNs5ModuleArtifact(validPayload({
    actors: [
      {
        actorId: 'garcom',
        kind: 'internal',
        origin: 'named',
        title: 'Waiter',
        description: 'Opens orders.',
      },
      {
        actorId: 'garcom',
        kind: 'internal',
        origin: 'named',
        title: 'Waiter two',
        description: 'Also opens orders.',
      },
    ],
  }), { sourcePrompt: SOURCE });
  const gate = validateNs5ModuleArtifact(artifact, { actors });
  assert.equal(gate.ok, false);
  assert.ok(gate.issues.some(issue => issue.code === 'NS5_MODULE_ACTOR_DUPLICATE'));
});

void test('gate rejects a moduleName that does not match /module', () => {
  const { artifact } = normalizeNs5ModuleArtifact(validPayload({ moduleName: 'otherModule' }), {
    sourcePrompt: SOURCE,
    fixedModuleName: 'comandaRestaurante5',
  });
  assert.equal(artifact.moduleName, 'comandaRestaurante5');
  const unfixed = normalizeNs5ModuleArtifact(validPayload({ moduleName: 'otherModule' }), { sourcePrompt: SOURCE });
  const gate = validateNs5ModuleArtifact(unfixed.artifact, {
    fixedModuleName: 'comandaRestaurante5',
    actors: unfixed.actors,
  });
  assert.equal(gate.ok, false);
  assert.ok(gate.issues.some(issue => issue.code === 'NS5_MODULE_NAME_MISMATCH'));
});

/**
 * ns5_53 T1 / P-1. The prompt tells the model not to list an external system. When it does anyway,
 * the actor is removed here rather than three steps later: an actor that no journey performs and no
 * grant covers is two finalize80 I3 errors, and the external system is already modelled by
 * integration70 as a plugin or an inbound.
 */
void test('a kind: system actor is dropped and recorded in systemDecisions (ns5_53)', () => {
  const { actors, systemDecisions } = normalizeNs5ModuleArtifact(validPayload({
    actors: [
      {
        actorId: 'caixa',
        kind: 'internal',
        origin: 'named',
        title: 'Cashier',
        description: 'Receives the payments.',
      },
      {
        actorId: 'stripe',
        kind: 'system',
        origin: 'named',
        title: 'Stripe',
        description: 'Processes the card payment.',
      },
    ],
  }), { sourcePrompt: SOURCE });
  assert.deepEqual(actors.map(actor => actor.actorId), ['caixa']);
  assert.equal(systemDecisions.length, 1);
  assert.equal(systemDecisions[0].decisionId, ns5DropSystemActorDecisionId('stripe'));
  assert.equal(systemDecisions[0].decisionId, 'dropSystemActorStripe');
  assert.equal(systemDecisions[0].chosen, NS5_MODULE_SYSTEM_ACTOR_DROP_CHOICE);
  assert.deepEqual(systemDecisions[0].alternatives, [NS5_MODULE_SYSTEM_ACTOR_KEEP_CHOICE]);
  assert.equal(systemDecisions[0].decidedBy, 'system');
});

void test('a payload with no system actor records no decision (ns5_53)', () => {
  const { actors, systemDecisions } = normalizeNs5ModuleArtifact(validPayload(), { sourcePrompt: SOURCE });
  assert.equal(actors.length, 2);
  assert.equal(systemDecisions.length, 0);
});

void test('inferred external actor stays on the pipeline list, not the artifact', () => {
  const { artifact, actors } = normalizeNs5ModuleArtifact(validPayload({
    actors: [
      {
        actorId: 'caixa',
        kind: 'internal',
        origin: 'named',
        title: 'Cashier',
        description: 'Closes the order.',
      },
      {
        actorId: 'cliente',
        kind: 'external',
        origin: 'inferred',
        title: 'Customer',
        description: 'Brings the ticket.',
      },
    ],
  }), { sourcePrompt: SOURCE });
  const gate = validateNs5ModuleArtifact(artifact, { actors });
  assert.equal(gate.ok, true, gate.issues.map(issue => issue.code).join(', '));
  assert.equal('actors' in artifact, false);
  assert.equal(actors[1].origin, 'inferred');
  assert.equal(actors[1].kind, 'external');
});

void test('languages not cited in the request are discarded', () => {
  const { artifact, actors, i18nWarnings } = normalizeNs5ModuleArtifact(validPayload({
    productLanguages: ['pt-BR', 'en', 'es'],
    defaultLanguage: 'en',
  }), { sourcePrompt: SOURCE });
  assert.deepEqual(artifact.productLanguages, ['pt-BR']);
  assert.equal(artifact.defaultLanguage, 'pt-BR');
  assert.ok(i18nWarnings.length > 0);
  const gate = validateNs5ModuleArtifact(artifact, { actors });
  assert.equal(gate.ok, true);
});

void test('ownerStepId maps repair and transport planIds', () => {
  assert.equal(ownerStepId('module10'), 'module10');
  assert.equal(ownerStepId('module10-repair-1'), 'module10');
  assert.equal(ownerStepId('module10-transport-2'), 'module10');
  assert.equal(ownerStepId('module10-done'), '');
  assert.equal(ownerStepId('module10-clarification'), '');
  assert.equal(ownerStepId('journeys20'), 'journeys20');
});

void test('human prompt carries the source request and a fixed module name', () => {
  const human = buildNs5ModuleHumanPrompt({
    sourcePrompt: SOURCE,
    fixedModuleName: 'comandaRestaurante5',
    organizationContext: '## Modules already in this organization\n- sibling: actors a (internal)',
  });
  assert.match(human, /Source request/);
  assert.match(human, /comandaRestaurante5/);
  assert.match(human, /Modules already in this organization/);
});

void test('module10: what the provider lets through is normalized or refused with a reason', { todo: 'the normalizer passes an empty actors list and an empty actor description on to the gate (l4_p4_95 s3)' }, () => {
  const schema = JSON.parse(readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../schemas/module.schema.json'), 'utf8')) as Record<string, unknown>;
  const example = loadNs5FixtureJson<Record<string, unknown>>('fixtures/module10', 'controleEstoque-draft.json');
  const leaks: string[] = [];
  for (const item of providerEdgeCases(schema, example)) {
    let result: { artifact?: { actors?: unknown } } & Record<string, unknown>;
    try {
      result = normalizeNs5ModuleArtifact(item.value, { sourcePrompt: 'prompt' }) as never;
    } catch (error) {
      assert.ok(error instanceof Error && error.message.length > 10, `${item.path}: the refusal says why`);
      continue;
    }
    const text = JSON.stringify(result);
    if (item.rule === 'minItems' && item.path === 'actors' && /"actors":\[\]/u.test(text)) leaks.push(`${item.path} ${item.variant}`);
    if (item.rule === 'minLength' && /"description":""/u.test(text)) leaks.push(`${item.path} ${item.variant}`);
  }
  assert.deepEqual(leaks, []);
});

void test('l4_p4_420: a new title longer than 60 characters goes back to the model', () => {
  const request = 'a module for the depot, where the keeper records every crate that comes in';
  const codes = (title: string, sourcePrompt: string, newTitle: boolean): string[] => {
    const { artifact, actors } = normalizeNs5ModuleArtifact(validPayload({ title, sourcePrompt }), { sourcePrompt });
    return validateNs5ModuleArtifact(artifact, { actors, newTitle }).issues.map(issue => issue.code);
  };
  assert.deepEqual(codes('x'.repeat(61), request, true), ['NS5_MODULE_TITLE_LONG']);
  assert.deepEqual(codes(request, request, true), ['NS5_MODULE_TITLE_LONG']);
  // l4_p4_421: a short title that is the text of the request is a menu name like any other.
  assert.deepEqual(codes('Depot crates', 'depot  Crates', true), []);
  assert.deepEqual(codes('x'.repeat(60), request, true), []);
  // A module already on disk is read by the other flows as it is.
  assert.deepEqual(codes(request, request, false), []);
});

void test('l4_p4_420: module10 asks the title rule, and a refused request never reaches the gate', () => {
  const source = readFileSync(path.join(HERE, 'agentNs5Module.ts'), 'utf8');
  assert.match(source, /validateNs5ModuleArtifact\(artifact, \{ fixedModuleName, actors, newTitle: true \}\)/);
  assert.ok(source.indexOf("=== 'notAModuleRequest'") < source.indexOf('newTitle: true'));
});
