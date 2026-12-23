/// <mls fileReference="_102035_/l2/agentNewSolution5/journeyDeleteAndGroup.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { buildNs5OntologyPlanHumanPrompt } from '/_102035_/l2/agentNewSolution5/steps/ontology30/agentNs5Ontology.js';
import { buildNs5WorkflowsHumanPrompt } from '/_102035_/l2/agentNewSolution5/steps/workflows50/agentNs5Workflows.js';
import { runNs5Oracle } from '/_102035_/l2/solution/gates/finalize80/gate.js';
import { checkJourneyEntityGrants } from '/_102035_/l2/solution/gates/accessEntity/contracts.js';
import { normalizeNs5JourneysPayload, ns5JourneyFromDraft } from '/_102035_/l2/solution/gates/journeys20/contracts.js';
import { validateNs5Journeys } from '/_102035_/l2/solution/gates/journeys20/gate.js';
import { checkFrontendPlan } from '/_102035_/l2/solution/plan/check.js';
import type { FrontendPlanDraft } from '/_102035_/l2/solution/plan/types.js';
import { ns5OntologyEntityView } from '/_102035_/l2/solution/ontologyView.js';
import { loadNs5OracleSources } from '/_102035_/l2/solution/testing/ns5RealFixtures.test.js';
import type {
  Ns5IntegrationItem,
  Ns5JourneyArtifact,
  Ns5JourneyStep,
  Ns5ModuleActor,
  Ns5OntologyEntityV3,
  Ns5WorkflowTask,
} from '/_102035_/l2/solution/types.js';

type KeepsDeleteOut<Effect> = 'delete' extends Effect ? never : Effect;
const processEffect: KeepsDeleteOut<NonNullable<Ns5WorkflowTask['effect']>> = 'update';
const arrivalEffect: KeepsDeleteOut<NonNullable<Ns5IntegrationItem['effect']>> = 'update';
const journeyEffect: NonNullable<Ns5JourneyStep['effect']> = 'delete';
void processEffect;
void arrivalEffect;
void journeyEffect;

const actor: Ns5ModuleActor = { actorId: 'clerk', kind: 'internal', origin: 'named', title: 'Clerk', description: 'Keeps the lists.' };

function payload(step: Record<string, unknown>, journey: Record<string, unknown> = {}) {
  return {
    journeys: [{
      journeyId: 'keepTools',
      ...journey,
      business: {
        actorRef: 'clerk', title: 'Keep the tools', goal: 'The list stays right.', entry: { mode: 'coldStart' },
        steps: [{ stepId: 'drop', kind: 'act', entity: 'Tool', title: 'Drop a tool', description: 'The tool leaves the list.', ...step }],
        outcome: { statement: 'The list is right.', evidence: ['The tool is gone.'] },
      },
    }],
  };
}

const SCHEMA = '2026-09-17-ns5-ontology-v3.1';

function tool(capabilities: Record<string, string>): Ns5OntologyEntityV3 {
  return {
    schemaVersion: SCHEMA,
    moduleName: 'workshop',
    entityId: 'Tool',
    kind: 'entity',
    class: 'supporting',
    title: 'Tool',
    description: 'A tool on the rack.',
    displayField: 'name',
    storage: { target: 'moduleDatabase', table: 'tool' },
    record: { fields: { id: { type: 'uuid', required: true, description: 'Identity.' }, name: { type: 'string', required: true, description: 'Name.' } } },
    relationships: {},
    capabilities,
    rules: [],
  };
}

void test('types: a journey act may delete; a process task and an arrival may not', () => {
  assert.equal(journeyEffect, 'delete');
  assert.notEqual(processEffect, 'delete');
  assert.notEqual(arrivalEffect, 'delete');
});

void test('journeys20: delete stays, needs no transition, and an unknown effect is refused by name', () => {
  const kept = normalizeNs5JourneysPayload(payload({ effect: 'delete', transitionRef: 'retire' }));
  assert.equal(kept.journeys[0].business.steps[0].effect, 'delete');
  assert.equal(kept.journeys[0].business.steps[0].transitionRef, undefined);
  assert.equal(kept.normalizations.some(item => item.kind === 'dropTransitionRef'), true);
  const gate = validateNs5Journeys(kept.journeys, { actors: [actor] });
  assert.equal(gate.ok, true, gate.issues.map(issue => issue.message).join('\n'));

  const refused = normalizeNs5JourneysPayload(payload({ effect: 'destroy' }));
  assert.equal(refused.journeys[0].business.steps[0].rejectedEffect, 'destroy');
  assert.equal(refused.journeys[0].business.steps[0].effect, undefined);
  const issue = validateNs5Journeys(refused.journeys, { actors: [actor] }).issues.find(item => item.code === 'NS5_JOURNEY_ACT_EFFECT');
  assert.equal(issue?.message, 'Step drop: effect destroy is not create, update or transition.');
  assert.equal(ns5JourneyFromDraft(refused.journeys[0]).business.steps[0].rejectedEffect, undefined);
});

void test('journeys20: group is settings or about, and settings carries the CRUD tables', () => {
  const settings = normalizeNs5JourneysPayload(payload({ effect: 'delete' }, {
    group: 'settings',
    tables: [
      { entity: 'Tool', maintenance: 'CRUD' },
      { entity: 'Member', maintenance: 'CRUD', without: [{ operation: 'create', why: 'The counter registers the person.' }] },
    ],
  }));
  assert.equal(settings.journeys[0].group, 'settings');
  const gate = validateNs5Journeys(settings.journeys, { actors: [actor] });
  assert.equal(gate.ok, true, gate.issues.map(issue => issue.message).join('\n'));
  const written = ns5JourneyFromDraft(settings.journeys[0]);
  assert.equal(written.group, 'settings');
  assert.equal(written.tables?.[1].without?.[0].operation, 'create');

  const about = normalizeNs5JourneysPayload(payload({ kind: 'explain', effect: undefined }, { group: 'about' }));
  assert.equal(about.journeys[0].group, 'about');
  assert.equal(validateNs5Journeys(about.journeys, { actors: [actor] }).ok, true);

  const business = normalizeNs5JourneysPayload(payload({ effect: 'update' }));
  assert.equal(business.journeys[0].group, undefined);
  assert.equal(business.journeys[0].tables, undefined);

  const named = normalizeNs5JourneysPayload(payload({ effect: 'update' }, { group: 'business' }));
  assert.equal(named.journeys[0].rejectedGroup, 'business');
  const groupIssue = validateNs5Journeys(named.journeys, { actors: [actor] }).issues.find(item => item.code === 'NS5_JOURNEY_GROUP');
  assert.match(groupIssue?.message || '', /business/);
});

void test('journey.schema.json does not offer delete: a business journey does not delete', () => {
  const schema = JSON.parse(readFileSync(new URL('./schemas/journey.schema.json', import.meta.url), 'utf8')) as {
    $defs: { step: { properties: { effect: { enum: string[] } } } };
  };
  assert.deepEqual(schema.$defs.step.properties.effect.enum, ['create', 'update', 'transition']);
});

void test('a ready journeys draft keeps its effects and gains no group', () => {
  const raw = JSON.parse(readFileSync(new URL('../solution/fixtures/journeys20/agendaClinica-draft.json', import.meta.url), 'utf8')) as {
    journeys: Array<{ business: { steps: Array<{ effect?: string }> } }>;
  };
  const normalized = normalizeNs5JourneysPayload(raw);
  const effects = (journeys: typeof raw.journeys) => journeys.flatMap(journey => journey.business.steps.map(step => step.effect || ''));
  assert.deepEqual(effects(normalized.journeys), effects(raw.journeys));
  assert.equal(normalized.journeys.every(journey => journey.group === undefined && journey.tables === undefined), true);
});

void test('finalize80 accepts delete and charges the delete capability on the table', () => {
  const sources = loadNs5OracleSources('agendaClinica');
  const before = runNs5Oracle(sources).errors.filter(issue => issue.checkId === 'I2' && /deletes /.test(issue.message));
  assert.deepEqual(before, []);

  const record = tool({});
  sources.entities.push(ns5OntologyEntityView(record));
  sources.journeys[0].business.steps.push({
    stepId: 'dropInvented', kind: 'act', entity: 'Tool', effect: 'delete',
    title: 'Drop', description: 'The record leaves.',
  });
  const missing = runNs5Oracle(sources).errors.find(issue => /has no delete capability/.test(issue.message));
  assert.match(missing?.message || '', /Tool/);

  record.capabilities.delete = 'Removes the record.';
  const after = runNs5Oracle(sources).errors.filter(issue => /has no delete capability/.test(issue.message));
  assert.deepEqual(after, []);
});

void test('access passes a delete step through and does not treat it as create', () => {
  const journey = {
    journeyId: 'keepTools',
    business: {
      actorRef: 'clerk',
      steps: [{ stepId: 'drop', kind: 'act', entity: 'Tool', effect: 'delete' }],
    },
  };
  const edges = [{ fromEntity: 'Tool', toEntity: 'Rack', required: true, type: 'manyToOne' }];
  const grants = [{ grantId: 'keeps', actorRef: 'clerk', entityRefs: ['Tool'], disclosure: { mode: 'fullRecord' } }];
  const actors = [{ actorId: 'clerk', personEntity: '' }];
  const issues = checkJourneyEntityGrants([journey], grants, edges, actors);
  assert.equal(issues.some(issue => /creates /.test(issue.message)), false);
  const created = checkJourneyEntityGrants(
    [{ ...journey, business: { ...journey.business, steps: [{ ...journey.business.steps[0], effect: 'create' }] } }],
    grants,
    edges,
    actors,
  );
  assert.equal(created.some(issue => /creates /.test(issue.message)), true);
});

void test('the plan invents no delete address for a table without it; conference 5 still covers the act', () => {
  const entity = tool({});
  const view = ns5OntologyEntityView(entity);
  const journey: Ns5JourneyArtifact = {
    schemaVersion: '2026-09-10-ns5-journey-v1',
    journeyId: 'keepTools',
    business: {
      actorRef: 'clerk', title: 'Keep', goal: 'Keep.', entry: { mode: 'coldStart' },
      steps: [{ stepId: 'drop', kind: 'act', entity: 'Tool', effect: 'delete', title: 'Drop', description: 'Gone.' }],
      outcome: { statement: 'Gone.', evidence: ['Gone.'] },
    },
  };
  const plan: FrontendPlanDraft = { pages: [], withoutScreen: [] };
  const issues = checkFrontendPlan(plan, {
    access: { schemaVersion: '2026-09-12-ns5-access-v3', moduleName: 'workshop', actors: [], grants: [] },
    rules: { schemaVersion: '2026-09-16-ns5-rules-v2', moduleName: 'workshop', rules: {} },
    journeys: [journey],
    entities: [entity],
    workflows: { schemaVersion: '2026-09-17-ns5-workflows-v3', moduleName: 'workshop', processes: [], journeyDecisions: [] },
    integration: { schemaVersion: '2026-11-20-ns5-integration-v5', moduleName: 'workshop', inbound: [], outbound: [], plugins: [] },
  });
  const places = issues.filter(issue => issue.code === 'L4PLAN_NO_PLACE').map(issue => issue.message);
  assert.equal(places.some(message => message.includes('Tool.delete')), false);
  assert.ok(places.some(message => message.includes("journey step 'keepTools.drop'")));
  assert.equal(view.entityId, 'Tool');
});

void test('ontology and workflows prompts show effect=delete', () => {
  const journey: Ns5JourneyArtifact = {
    schemaVersion: '2026-09-10-ns5-journey-v1',
    journeyId: 'keepTools',
    business: {
      actorRef: 'clerk', title: 'Keep', goal: 'Keep.', entry: { mode: 'coldStart' },
      steps: [{ stepId: 'drop', kind: 'act', entity: 'Tool', effect: 'delete', title: 'Drop', description: 'The tool leaves.' }],
      outcome: { statement: 'Gone.', evidence: ['Gone.'] },
    },
  };
  const ontology = buildNs5OntologyPlanHumanPrompt({
    sourcePrompt: 'A workshop.',
    userLanguage: 'en',
    actors: [actor],
    journeys: [journey],
    platformCatalog: '(none)',
  });
  assert.match(ontology, /effect=delete/);
  const workflows = buildNs5WorkflowsHumanPrompt({
    sourcePrompt: 'A workshop.',
    userLanguage: 'en',
    actorIds: ['clerk'],
    journeys: [journey],
    entities: [],
  });
  assert.match(workflows, /## Journeys \(business\)[\s\S]*effect=delete/);
  assert.doesNotMatch(workflows.split('## Acts with effect create or transition')[1]?.split('##')[0] || '', /effect=delete/);
});
