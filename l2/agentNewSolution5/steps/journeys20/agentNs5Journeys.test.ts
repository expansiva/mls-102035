/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/journeys20/agentNs5Journeys.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { lintToolSchema } from '/_102025_/l2/toolSchemaLint.js';
import { createNs4FlexibleWorkerTool } from '/_102035_/l2/solution/helpers/ns4WorkerTools.js';
import { ownerStepId } from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import { loadNs5FixtureJson, NS5_REAL_MODULES } from '/_102035_/l2/solution/testing/ns5RealFixtures.test.js';
import type { Ns5ModuleActor } from '/_102035_/l2/solution/types.js';
import { buildNs5JourneysHumanPrompt, buildNs5JourneysTool } from '/_102035_/l2/agentNewSolution5/steps/journeys20/agentNs5Journeys.js';
import {
  buildNs5JourneyIndex,
  countNs5DecideSteps,
  ns5JourneyFromDraft,
  normalizeNs5JourneysPayload,
  ns5JourneyOperationKey,
  NS5_JOURNEY_DROP_TRANSITION_REF,
  NS5_JOURNEY_DROP_UNKNOWN_ICON,
  type Ns5JourneyDraft,
} from '/_102035_/l2/solution/gates/journeys20/contracts.js';
import {
  applyNs5InferredActorDrop,
  formatNs5JourneyGate,
  ns5DropInferredActorDecisionId,
  NS5_JOURNEY_DROP_CHOICE,
  validateNs5Journeys,
} from '/_102035_/l2/solution/gates/journeys20/gate.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function loadSchema(): Record<string, unknown> {
  return JSON.parse(
    readFileSync(path.join(HERE, '../../schemas/journey.schema.json'), 'utf8'),
  ) as Record<string, unknown>;
}

const ACTORS: Ns5ModuleActor[] = [
  { actorId: 'garcom', kind: 'internal', origin: 'named', title: 'Waiter', description: 'Opens the table order.' },
  { actorId: 'caixa', kind: 'internal', origin: 'named', title: 'Cashier', description: 'Closes the order.' },
];

const CLIENT: Ns5ModuleActor = {
  actorId: 'cliente',
  kind: 'external',
  origin: 'named',
  title: 'Customer',
  description: 'Approves the budget on the portal.',
};

function actStep(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    stepId: 'closeOrder',
    kind: 'act',
    entity: 'Comanda',
    effect: 'update',
    title: 'Close the order.',
    description: 'The order is closed.',
    ...overrides,
  };
}

function validJourney(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const businessOverrides = (overrides.business || {}) as Record<string, unknown>;
  return {
    journeyId: 'fecharComanda',
    business: {
      actorRef: 'caixa',
      title: 'Close the order',
      goal: 'Take payment and free the table.',
      entry: { mode: 'contextOrLookup' },
      steps: [
        {
          stepId: 'locateComanda',
          kind: 'locate',
          entity: 'Comanda',
          title: 'Find the open order.',
          description: 'The open order is identified.',
        },
        actStep({ affects: ['Mesa'] }),
      ],
      outcome: {
        statement: 'The order is closed and the table is free.',
        evidence: ['Payment is recorded.', 'The table is free.'],
      },
      ...businessOverrides,
    },
    ...Object.fromEntries(Object.entries(overrides).filter(([key]) => key !== 'business')),
  };
}

function drafts(payload: unknown): Ns5JourneyDraft[] {
  return normalizeNs5JourneysPayload(payload).journeys;
}

void test('journeys20 tool schema is provider-clean', () => {
  const tool = buildNs5JourneysTool(loadSchema(), createNs4FlexibleWorkerTool);
  assert.equal(tool.function.name, 'submitNs5Journeys');
  assert.equal(lintToolSchema(JSON.stringify(tool.function.parameters)), null);
});

void test('journey.schema.json step title carries a description', () => {
  const schema = loadSchema() as { $defs: { step: { properties: { title: { description?: string } } } } };
  const description = schema.$defs.step.properties.title.description;
  assert.equal(typeof description, 'string');
  assert.ok((description ?? '').trim().length > 0);
});

void test('real journeys20 drafts of both runs pass the gate', () => {
  const actorsByModule: Record<string, Ns5ModuleActor[]> = {
    comandaRestaurante5: ACTORS,
    ordenServicio5: [
      { actorId: 'recepcionista', kind: 'internal', origin: 'named', title: 'Reception', description: 'Receives devices.' },
      { actorId: 'tecnico', kind: 'internal', origin: 'named', title: 'Technician', description: 'Diagnoses and repairs.' },
      CLIENT,
    ],
  };
  for (const moduleName of NS5_REAL_MODULES) {
    const draft = loadNs5FixtureJson<{ journeys: unknown[] }>('fixtures/journeys20', `${moduleName}-draft.json`);
    const journeys = drafts(draft);
    const gate = validateNs5Journeys(journeys, { actors: actorsByModule[moduleName], moduleName });
    assert.equal(gate.ok, true, `${moduleName}: ${gate.issues.map(issue => `${issue.code}: ${issue.message}`).join('\n')}`);
    assert.equal(journeys.every(journey => !('useRules' in journey.business)), true, moduleName);
  }
  const comanda = drafts(loadNs5FixtureJson('fixtures/journeys20', 'comandaRestaurante5-draft.json'));
  assert.equal(countNs5DecideSteps(comanda), 0);
  const orden = drafts(loadNs5FixtureJson('fixtures/journeys20', 'ordenServicio5-draft.json'));
  assert.equal(countNs5DecideSteps(orden), 1);
  const decide = orden.flatMap(journey => journey.business.steps).find(step => step.kind === 'decide');
  assert.equal(decide?.stepId, 'decidirRespuestaPresupuesto');
});

void test('normalize + gate accept a valid payload without decide', () => {
  const journeys = drafts({ schemaVersion: '2026-09-10-ns5-journey-v1', journeys: [validJourney()] });
  const gate = validateNs5Journeys(journeys, { actors: ACTORS });
  assert.equal(gate.ok, true, gate.issues.map(issue => `${issue.code}: ${issue.message}`).join('\n'));
  assert.equal(countNs5DecideSteps(journeys), 0);
});

void test('gate accepts a locate then inspect consultation journey', () => {
  const journeys = drafts({
    journeys: [{
      journeyId: 'consultarMisOrdenes',
      business: {
        actorRef: 'cliente',
        title: 'Consult my orders',
        goal: 'See the status of own orders.',
        entry: { mode: 'coldStart' },
        steps: [
          { stepId: 'localizarMisOrdenes', kind: 'locate', entity: 'OrdenServicio', title: 'Find.', description: 'Own orders are listed.' },
          { stepId: 'consultarDetalleDeMiOrden', kind: 'inspect', entity: 'OrdenServicio', title: 'Read.', description: 'Allowed facts are visible.' },
        ],
        outcome: { statement: 'The customer knows the allowed facts.', evidence: ['Status is visible.'] },
      },
    }],
  });
  const gate = validateNs5Journeys(journeys, { actors: [...ACTORS, CLIENT] });
  assert.equal(gate.ok, true, gate.issues.map(issue => `${issue.code}: ${issue.message}`).join('\n'));
  assert.equal(journeys[0].business.steps.some(step => step.kind === 'act' || step.kind === 'decide'), false);
});

void test('gate rejects affects that repeat the step entity', () => {
  const journeys = drafts({
    journeys: [validJourney({
      business: {
        actorRef: 'caixa',
        title: 'Close the order',
        goal: 'Take payment.',
        entry: { mode: 'coldStart' },
        steps: [actStep({ affects: ['Comanda'] })],
        outcome: { statement: 'Closed.', evidence: ['Closed.'] },
      },
    })],
  });
  // l4_p4_425 s3: the normalizer takes the repetition out; the gate still refuses a file that carries it.
  assert.equal(journeys[0].business.steps[0].affects, undefined);
  journeys[0].business.steps[0].affects = ['Comanda'];
  const gate = validateNs5Journeys(journeys, { actors: ACTORS });
  assert.equal(gate.ok, false);
  assert.ok(gate.issues.some(issue => issue.code === 'NS5_JOURNEY_STEP_AFFECTS_ENTITY'));
});

void test('affects may name an embedded child; the root is normalised and the path is kept (ns5_43 T1)', () => {
  const journeys = drafts({
    journeys: [validJourney({
      business: {
        actorRef: 'caixa',
        title: 'Close the order',
        goal: 'Take payment.',
        entry: { mode: 'coldStart' },
        steps: [actStep({ affects: ['pedido compra.details.itens', 'Mesa'] })],
        outcome: { statement: 'Closed.', evidence: ['Closed.'] },
      },
    })],
  });
  assert.deepEqual(journeys[0].business.steps[0].affects, ['PedidoCompra.details.itens', 'Mesa']);
  const gate = validateNs5Journeys(journeys, { actors: ACTORS });
  assert.equal(gate.ok, true, gate.issues.map(issue => `${issue.code}: ${issue.message}`).join('\n'));
});

void test('affects still rejects a display label, path or not (ns5_43 T1)', () => {
  const journeys = drafts({
    journeys: [validJourney({
      business: {
        actorRef: 'caixa',
        title: 'Close the order',
        goal: 'Take payment.',
        entry: { mode: 'coldStart' },
        steps: [actStep({ affects: ['Mesa'] })],
        outcome: { statement: 'Closed.', evidence: ['Closed.'] },
      },
    })],
  });
  journeys[0].business.steps[0].affects = ['Mesa.itens do pedido'];
  const gate = validateNs5Journeys(journeys, { actors: ACTORS });
  assert.equal(gate.ok, false);
  assert.ok(gate.issues.some(issue => issue.code === 'NS5_JOURNEY_STEP_AFFECTS_ID'));
});

void test('gate rejects an unknown actorRef', () => {
  const journeys = drafts({
    journeys: [validJourney({
      business: {
        actorRef: 'ghost',
        title: 'Close the order',
        goal: 'Take payment.',
        entry: { mode: 'coldStart' },
        steps: [actStep()],
        outcome: { statement: 'Closed.', evidence: ['Closed.'] },
      },
    })],
  });
  const gate = validateNs5Journeys(journeys, { actors: ACTORS });
  assert.equal(gate.ok, false);
  assert.ok(gate.issues.some(issue => issue.code === 'NS5_JOURNEY_ACTOR_UNKNOWN'));
});

void test('gate rejects twin journeys for the same actor and operations', () => {
  const twin = validJourney({ journeyId: 'fecharComandaAgain' });
  const journeys = drafts({ journeys: [validJourney(), twin] });
  const gate = validateNs5Journeys(journeys, { actors: ACTORS });
  assert.equal(gate.ok, false);
  assert.ok(gate.issues.some(issue => issue.code === 'NS5_JOURNEY_TWIN'));
});

function transitionJourney(journeyId: string, transitionRef: string, effect = 'transition'): Record<string, unknown> {
  return validJourney({
    journeyId,
    business: {
      title: journeyId,
      steps: [
        { stepId: 'locateComanda', kind: 'locate', entity: 'Comanda', title: 'Find the order.', description: 'The order is identified.' },
        actStep(effect === 'transition' ? { effect, transitionRef } : { effect }),
      ],
    },
  });
}

void test('journeys that apply different transitions of one entity are not twins', () => {
  const journeys = drafts({ journeys: [transitionJourney('closeComanda', 'close'), transitionJourney('reopenComanda', 'reopen')] });
  assert.notEqual(ns5JourneyOperationKey(journeys[0]), ns5JourneyOperationKey(journeys[1]));
  assert.match(ns5JourneyOperationKey(journeys[0]), /act:Comanda#close/);
  const gate = validateNs5Journeys(journeys, { actors: ACTORS });
  assert.equal(gate.issues.some(issue => issue.code === 'NS5_JOURNEY_TWIN'), false);
});

void test('journeys that apply the same transition are twins and the message keeps its shape', () => {
  const journeys = drafts({ journeys: [transitionJourney('closeComanda', 'close'), transitionJourney('closeAgain', 'close')] });
  const issue = validateNs5Journeys(journeys, { actors: ACTORS }).issues.find(item => item.code === 'NS5_JOURNEY_TWIN');
  assert.ok(issue);
  assert.match(issue.message, /^Journeys (.+?) are twins/u);
  assert.match(issue.message, /same actor \(caixa\)/u);
  assert.match(issue.message, /act:Comanda#close/);
});

void test('two update acts on one entity stay twins (only a transition enters the key)', () => {
  const journeys = drafts({ journeys: [transitionJourney('editA', '', 'update'), transitionJourney('editB', '', 'update')] });
  assert.equal(ns5JourneyOperationKey(journeys[0]).includes('#'), false);
  assert.ok(validateNs5Journeys(journeys, { actors: ACTORS }).issues.some(issue => issue.code === 'NS5_JOURNEY_TWIN'));
});

void test('inferred external actor without an exclusive step is dropped', () => {
  const inferred: Ns5ModuleActor = {
    actorId: 'cliente',
    kind: 'external',
    origin: 'inferred',
    title: 'Customer',
    description: 'Brings the ticket.',
  };
  const journeys = drafts({
    journeys: [
      validJourney(),
      validJourney({
        journeyId: 'pagarComanda',
        business: {
          actorRef: 'cliente',
          title: 'Pay',
          goal: 'Pay the order.',
          entry: { mode: 'coldStart' },
          steps: [actStep({ stepId: 'closeOrder', entity: 'Comanda', affects: ['Mesa'] })],
          outcome: { statement: 'Paid.', evidence: ['Paid.'] },
        },
      }),
    ],
  });
  const actors = [...ACTORS, inferred];
  const before = validateNs5Journeys(journeys, { actors });
  assert.equal(before.ok, true, before.issues.map(issue => issue.code).join(', '));
  const dropped = applyNs5InferredActorDrop(journeys, actors);
  assert.deepEqual(dropped.droppedActorIds, ['cliente']);
  assert.equal(dropped.journeys.some(journey => journey.business.actorRef === 'cliente'), false);
  assert.equal(dropped.actors.some(actor => actor.actorId === 'cliente'), false);
  assert.equal(dropped.systemDecisions[0]?.decisionId, ns5DropInferredActorDecisionId('cliente'));
  assert.equal(dropped.systemDecisions[0]?.chosen, NS5_JOURNEY_DROP_CHOICE);
  const after = validateNs5Journeys(dropped.journeys, { actors: dropped.actors });
  assert.equal(after.ok, true, after.issues.map(issue => issue.code).join(', '));
});

void test('kind system stays even with no exclusive step', () => {
  const system: Ns5ModuleActor = {
    actorId: 'originModule',
    kind: 'system',
    origin: 'inferred',
    title: 'Origin module',
    description: 'Receives a charge.',
  };
  const journeys = drafts({ journeys: [validJourney()] });
  const dropped = applyNs5InferredActorDrop(journeys, [...ACTORS, system]);
  assert.equal(dropped.droppedActorIds.length, 0);
  assert.equal(dropped.actors.some(actor => actor.actorId === 'originModule'), true);
  assert.equal(dropped.systemDecisions.length, 0);
});

void test('named external with exclusive decide is kept', () => {
  const orden = loadNs5FixtureJson<{ journeys: unknown[] }>('fixtures/journeys20', 'ordenServicio5-draft.json');
  const clienteJourney = drafts(orden).find(journey => journey.business.actorRef === 'cliente');
  assert.ok(clienteJourney);
  const journeys = drafts({
    journeys: [
      validJourney({
        journeyId: 'abrirOrden',
        business: {
          actorRef: 'caixa',
          title: 'Open',
          goal: 'Open an order.',
          entry: { mode: 'coldStart' },
          steps: [actStep({ entity: 'ServiceOrder', stepId: 'createOrder' })],
          outcome: { statement: 'Opened.', evidence: ['Opened.'] },
        },
      }),
      clienteJourney,
    ],
  });
  const dropped = applyNs5InferredActorDrop(journeys, [...ACTORS, CLIENT]);
  assert.equal(dropped.droppedActorIds.length, 0);
  assert.equal(dropped.journeys.some(journey => journey.business.actorRef === 'cliente'), true);
});

void test('normalize drops handoffTo except on handoff; mixed payload keeps the receiver', () => {
  const mixed = drafts({
    journeys: [validJourney({
      business: {
        actorRef: 'garcom',
        title: 'Hand off',
        goal: 'Pass the order to the cashier.',
        entry: { mode: 'coldStart' },
        steps: [
          actStep({ stepId: 'launchItem', entity: 'ItemComanda', handoffTo: 'garcom' }),
          {
            stepId: 'passToCashier',
            kind: 'handoff',
            entity: 'Comanda',
            title: 'Pass to cashier.',
            description: 'The cashier receives the open order.',
            handoffTo: 'caixa',
          },
        ],
        outcome: { statement: 'Handed off.', evidence: ['Cashier has the order.'] },
      },
    })],
  });
  assert.equal('handoffTo' in mixed[0].business.steps[0], false);
  assert.equal(mixed[0].business.steps[1].handoffTo, 'caixa');
  assert.equal(validateNs5Journeys(mixed, { actors: ACTORS }).ok, true);

  const selfLabel = drafts({
    journeys: [validJourney({
      business: {
        actorRef: 'caixa',
        title: 'Close',
        goal: 'Close.',
        entry: { mode: 'coldStart' },
        steps: [actStep({ handoffTo: 'caixa' })],
        outcome: { statement: 'Closed.', evidence: ['Closed.'] },
      },
    })],
  });
  assert.equal('handoffTo' in selfLabel[0].business.steps[0], false);
  assert.equal(validateNs5Journeys(selfLabel, { actors: ACTORS }).ok, true);
});

void test('live self-label payload (4 journeys, 17/17 non-handoff handoffTo) passes after normalize', () => {
  const fixture = JSON.parse(
    readFileSync(path.join(HERE, 'fixtures', 'comandaRestaurante5-handoffTo-self-label.json'), 'utf8'),
  ) as { derivedFrom: string; journeys: Array<{ business: { actorRef: string; steps: Array<{ kind: string; handoffTo?: string }> } }> };
  assert.match(fixture.derivedFrom, /journeys20-draft\.json$/);
  const labeled = fixture.journeys.flatMap(journey =>
    journey.business.steps.filter(step => step.kind !== 'handoff' && step.handoffTo === journey.business.actorRef),
  );
  assert.equal(fixture.journeys.length, 4);
  assert.equal(labeled.length, 17);
  const journeys = drafts(fixture);
  const leftover = journeys.flatMap(journey =>
    journey.business.steps.filter(step => step.kind !== 'handoff' && step.handoffTo),
  );
  assert.equal(leftover.length, 0);
  const gate = validateNs5Journeys(journeys, { actors: ACTORS });
  assert.equal(gate.ok, true, gate.issues.map(issue => `${issue.code}: ${issue.message}`).join('\n'));
  assert.equal(gate.issues.some(issue => issue.code === 'NS5_JOURNEY_HANDOFF_TO_KIND'), false);
});

void test('gate still requires a valid handoffTo on a handoff step', () => {
  const missing = drafts({
    journeys: [validJourney({
      business: {
        actorRef: 'garcom',
        title: 'Hand off',
        goal: 'Pass the order.',
        entry: { mode: 'coldStart' },
        steps: [
          actStep({ stepId: 'launchItem', entity: 'ItemComanda' }),
          {
            stepId: 'passToCashier',
            kind: 'handoff',
            entity: 'Comanda',
            title: 'Pass to cashier.',
            description: 'The cashier receives the open order.',
          },
        ],
        outcome: { statement: 'Handed off.', evidence: ['Cashier has the order.'] },
      },
    })],
  });
  const missingGate = validateNs5Journeys(missing, { actors: ACTORS });
  assert.ok(missingGate.issues.some(issue => issue.code === 'NS5_JOURNEY_HANDOFF_TO'));

  const unknown = drafts({
    journeys: [validJourney({
      business: {
        actorRef: 'garcom',
        title: 'Hand off',
        goal: 'Pass the order.',
        entry: { mode: 'coldStart' },
        steps: [
          actStep({ stepId: 'launchItem', entity: 'ItemComanda' }),
          {
            stepId: 'passToCashier',
            kind: 'handoff',
            entity: 'Comanda',
            title: 'Pass to cashier.',
            description: 'The cashier receives the open order.',
            handoffTo: 'ghost',
          },
        ],
        outcome: { statement: 'Handed off.', evidence: ['Cashier has the order.'] },
      },
    })],
  });
  const unknownGate = validateNs5Journeys(unknown, { actors: ACTORS });
  assert.ok(unknownGate.issues.some(issue => issue.code === 'NS5_JOURNEY_HANDOFF_TO_UNKNOWN'));
});

void test('gate still rejects handoffTo on a non-handoff step when normalize is skipped', () => {
  const journeys = drafts({
    journeys: [validJourney({
      business: {
        actorRef: 'caixa',
        title: 'Close',
        goal: 'Close.',
        entry: { mode: 'coldStart' },
        steps: [actStep()],
        outcome: { statement: 'Closed.', evidence: ['Closed.'] },
      },
    })],
  });
  journeys[0].business.steps[0].handoffTo = 'caixa';
  const gate = validateNs5Journeys(journeys, { actors: ACTORS });
  const handoffKind = gate.issues.find(issue => issue.code === 'NS5_JOURNEY_HANDOFF_TO_KIND');
  assert.ok(handoffKind);
  assert.match(handoffKind.message, /closeOrder/);
  assert.match(handoffKind.message, /remove the field handoffTo/);
  const feedback = formatNs5JourneyGate(gate.issues);
  assert.match(feedback, /NS5_JOURNEY_HANDOFF_TO_KIND/);
  assert.match(feedback, /steps\[0\]\.handoffTo/);
  const repairHuman = buildNs5JourneysHumanPrompt({
    sourcePrompt: 'close the order',
    userLanguage: 'en',
    actors: ACTORS,
    gateFeedback: feedback,
  });
  assert.match(repairHuman, /Deterministic repair required/);
  assert.match(repairHuman, /remove the field handoffTo/);
});

void test('journeys20 prompt omits handoffTo except on handoff', () => {
  const prompt = readFileSync(path.join(HERE, 'prompt.md'), 'utf8');
  assert.match(prompt, /Omit `handoffTo` on every other `kind`/);
  assert.match(prompt, /placeholders — use only ids that exist in the module/);
  assert.match(prompt, /"kind": "act"/);
  assert.match(prompt, /"kind": "handoff"/);
  assert.match(prompt, /only locates and inspects/);
  assert.match(prompt, /`locate`, `inspect`, `act`, `decide`, `handoff`, `explain`/);
  assert.match(prompt, /`explain`: the step only explains something to the person; it reads and writes nothing/);
  assert.match(prompt, /its description is the intention \(what the person needs to understand at that point\), not the final text/);
  assert.match(prompt, /Use it only when the request asks for an explanation or a guidance step/);
  assert.doesNotMatch(prompt, /Every journey has at least one `act` or `decide`/);
  assert.doesNotMatch(prompt, /comanda|garcom|waiter|stock|quantity/i);
  assert.doesNotMatch(prompt, /invite|verify e-mail|login index/i);
});

void test('act requires effect; transitionRef only with effect transition', () => {
  const missing = drafts({
    journeys: [validJourney({
      business: {
        actorRef: 'caixa',
        title: 'Close',
        goal: 'Close.',
        entry: { mode: 'coldStart' },
        steps: [actStep({ effect: undefined })],
        outcome: { statement: 'Closed.', evidence: ['Closed.'] },
      },
    })],
  });
  assert.equal(missing[0].business.steps[0].effect, undefined);
  const missingGate = validateNs5Journeys(missing, { actors: ACTORS });
  const required = missingGate.issues.find(issue => issue.code === 'NS5_JOURNEY_ACT_EFFECT_REQUIRED');
  assert.ok(required);
  assert.match(required.message, /Do not derive/);
  const requiredFeedback = formatNs5JourneyGate(missingGate.issues);
  assert.match(requiredFeedback, /NS5_JOURNEY_ACT_EFFECT_REQUIRED/);
  assert.match(requiredFeedback, /steps\[0\]\.effect/);

  const noRef = drafts({
    journeys: [validJourney({
      business: {
        actorRef: 'caixa',
        title: 'Close',
        goal: 'Close.',
        entry: { mode: 'coldStart' },
        steps: [actStep({ effect: 'transition' })],
        outcome: { statement: 'Closed.', evidence: ['Closed.'] },
      },
    })],
  });
  const noRefGate = validateNs5Journeys(noRef, { actors: ACTORS });
  const refRequired = noRefGate.issues.find(issue => issue.code === 'NS5_JOURNEY_TRANSITION_REF_REQUIRED');
  assert.ok(refRequired);
  assert.match(formatNs5JourneyGate(noRefGate.issues), /NS5_JOURNEY_TRANSITION_REF_REQUIRED/);

  const dropped = normalizeNs5JourneysPayload({
    journeys: [validJourney({
      business: {
        actorRef: 'caixa',
        title: 'Close',
        goal: 'Close.',
        entry: { mode: 'coldStart' },
        steps: [actStep({ effect: 'update', transitionRef: 'dummy' })],
        outcome: { statement: 'Closed.', evidence: ['Closed.'] },
      },
    })],
  });
  assert.equal(dropped.journeys[0].business.steps[0].effect, 'update');
  assert.equal(dropped.journeys[0].business.steps[0].transitionRef, undefined);
  assert.ok(dropped.normalizations.some(item => item.kind === NS5_JOURNEY_DROP_TRANSITION_REF));
  assert.equal(validateNs5Journeys(dropped.journeys, { actors: ACTORS }).ok, true);

  const locate = drafts({
    journeys: [validJourney({
      business: {
        actorRef: 'caixa',
        title: 'Close',
        goal: 'Close.',
        entry: { mode: 'coldStart' },
        steps: [{
          stepId: 'findOrder',
          kind: 'locate',
          entity: 'Comanda',
          title: 'Find.',
          description: 'Found.',
          effect: 'create',
          transitionRef: 'closeOrder',
        }],
        outcome: { statement: 'Found.', evidence: ['Found.'] },
      },
    })],
  });
  assert.equal(locate[0].business.steps[0].effect, undefined);
  assert.equal(locate[0].business.steps[0].transitionRef, undefined);
  locate[0].business.steps[0].effect = 'create';
  const kindGate = validateNs5Journeys(locate, { actors: ACTORS });
  assert.ok(kindGate.issues.some(issue => issue.code === 'NS5_JOURNEY_ACT_EFFECT_KIND'));

  const prompt = readFileSync(path.join(HERE, 'prompt.md'), 'utf8');
  assert.match(prompt, /Every `act` declares its `effect`/);
  assert.match(prompt, /Exporting, downloading, printing or sharing records the actor already sees is `inspect` on that entity, never `act`: an `act` always writes\./);
  assert.match(prompt, /transitionRef` only with `effect: 'transition'`/);
  assert.match(prompt, /"effect": "update"/);
  assert.doesNotMatch(prompt, /creates: true/);
  assert.doesNotMatch(prompt, /ACT_INTENT_BOTH/);
});

void test('icon null is absent and an unknown Lucide name is dropped and recorded', () => {
  const normalized = normalizeNs5JourneysPayload({
    journeys: [validJourney({
      business: {
        actorRef: 'caixa',
        title: 'Close the order',
        goal: 'Take payment and free the table.',
        icon: 'not-a-lucide-name',
        entry: { mode: 'contextOrLookup' },
        steps: [
          actStep({ icon: null, decisionRef: null }),
          actStep({ stepId: 'pay', icon: 'clipboard-check', decisionRef: null }),
        ],
        outcome: {
          statement: 'The order is closed and the table is free.',
          evidence: ['Payment is recorded.'],
        },
      },
    })],
  });
  const journey = normalized.journeys[0];
  assert.equal('icon' in journey.business, false);
  assert.equal('icon' in journey.business.steps[0], false);
  assert.equal('decisionRef' in journey.business.steps[0], false);
  assert.equal(journey.business.steps[1].icon, 'clipboard-check');
  assert.ok(normalized.normalizations.some(item =>
    item.kind === NS5_JOURNEY_DROP_UNKNOWN_ICON && item.stepId === '' && item.detail.includes('not-a-lucide-name'),
  ));
  assert.equal(validateNs5Journeys(normalized.journeys, { actors: ACTORS }).ok, true);
});

void test('decisionRef must name a decide step in the same journey', () => {
  const business = {
    actorRef: 'caixa',
    title: 'Close the order',
    goal: 'Take payment and free the table.',
    icon: null,
    entry: { mode: 'contextOrLookup' },
    steps: [
      {
        stepId: 'approve',
        kind: 'decide',
        entity: 'Comanda',
        title: 'Approve or reject.',
        description: 'The person chooses.',
        icon: 'scale',
        decisionRef: null,
      },
      actStep({ stepId: 'accept', decisionRef: 'approve', icon: null }),
      actStep({ stepId: 'continueAfter', decisionRef: null, icon: null }),
    ],
    outcome: { statement: 'Chosen.', evidence: ['A choice is recorded.'] },
  };
  const ok = drafts({ journeys: [validJourney({ business })] });
  assert.equal(ok[0].business.steps[1].decisionRef, 'approve');
  assert.equal(ok[0].business.icon, undefined);
  assert.equal(validateNs5Journeys(ok, { actors: ACTORS }).ok, true);

  const missing = drafts({
    journeys: [validJourney({
      business: { ...business, steps: [actStep({ decisionRef: 'missingDecide', icon: null })] },
    })],
  });
  const gate = validateNs5Journeys(missing, { actors: ACTORS });
  const issue = gate.issues.find(item => item.code === 'NS5_JOURNEY_DECISION_REF');
  assert.ok(issue);
  assert.match(issue.message, /closeOrder/);
  assert.match(formatNs5JourneyGate(gate.issues), /steps\[0\]\.decisionRef/);

  const notDecide = drafts({
    journeys: [validJourney({
      business: {
        ...business,
        steps: [
          actStep({ stepId: 'locateFirst', kind: 'locate', effect: undefined, icon: null, decisionRef: null }),
          actStep({ decisionRef: 'locateFirst', icon: null }),
        ],
      },
    })],
  });
  assert.ok(validateNs5Journeys(notDecide, { actors: ACTORS }).issues.some(item => item.code === 'NS5_JOURNEY_DECISION_REF'));
});

void test('journeys20 prompt states icon and decisionRef as intention', () => {
  const prompt = readFileSync(path.join(HERE, 'prompt.md'), 'utf8');
  assert.match(prompt, /`icon` is a Lucide icon name/);
  assert.match(prompt, /Send `null` when none fits/);
  assert.match(prompt, /`decisionRef` names the branch/);
  assert.doesNotMatch(prompt, /clipboard-check|scale|comanda|garcom/i);
  const schema = loadSchema() as {
    $defs: {
      business: { required: string[]; properties: { icon: { type: string } } };
      step: { required: string[]; properties: { icon: { type: string }; decisionRef: { type: string } } };
    };
  };
  assert.equal(schema.$defs.business.required.includes('icon'), false);
  assert.equal(schema.$defs.business.properties.icon.type, 'string');
  assert.equal(schema.$defs.step.required.includes('icon'), false);
  assert.equal(schema.$defs.step.required.includes('decisionRef'), false);
  assert.equal(schema.$defs.step.properties.icon.type, 'string');
  assert.equal(schema.$defs.step.properties.decisionRef.type, 'string');
});

void test('afterPrompt records journeys20 form normalizations on the draft', () => {
  const source = readFileSync(path.join(HERE, 'agentNs5Journeys.ts'), 'utf8');
  assert.match(source, /normalizations/);
  assert.match(source, /normalizeNs5JourneysPayload/);
});

void test('ns5JourneyFromDraft writes the journey without businessHash', () => {
  const left = ns5JourneyFromDraft(drafts({ journeys: [validJourney()] })[0]);
  const right = ns5JourneyFromDraft(drafts({ journeys: [validJourney()] })[0]);
  assert.equal('businessHash' in left, false);
  assert.deepEqual(left, right);
  const index = buildNs5JourneyIndex('comandaRestaurante5', [left], []);
  assert.equal(index.journeys[0]?.journeyId, 'fecharComanda');
  assert.equal(index.systemDecisions.length, 0);
});

void test('ownerStepId maps journeys20 repair planIds', () => {
  assert.equal(ownerStepId('journeys20'), 'journeys20');
  assert.equal(ownerStepId('journeys20-repair-1'), 'journeys20');
  assert.equal(ownerStepId('journeys20-done'), '');
});

void test('persistArtifacts reconciles journey defs against the index', () => {
  const source = readFileSync(path.join(HERE, 'agentNs5Journeys.ts'), 'utf8');
  const persist = source.slice(source.indexOf('async function persistArtifacts'));
  assert.match(persist, /reconcileModuleDefs\(\s*moduleName,\s*'journeys'/);
  assert.match(persist, /removedOrphans/);
  assert.match(persist, /normalizations/);
});

type JourneyJsonSchema = {
  type?: string;
  const?: unknown;
  enum?: unknown[];
  pattern?: string;
  minLength?: number;
  minItems?: number;
  required?: string[];
  additionalProperties?: boolean;
  properties?: Record<string, JourneyJsonSchema>;
  items?: JourneyJsonSchema;
  $ref?: string;
  $defs?: Record<string, JourneyJsonSchema>;
};

function journeySchemaNode(root: JourneyJsonSchema, schema: JourneyJsonSchema): JourneyJsonSchema {
  if (!schema.$ref) return schema;
  const name = schema.$ref.slice('#/$defs/'.length);
  const def = root.$defs?.[name];
  if (!def) throw new Error(`missing ${schema.$ref}`);
  return def;
}

/** The slice of draft 2020-12 that journey.schema.json uses. */
function journeySchemaAccepts(root: JourneyJsonSchema, schema: JourneyJsonSchema, value: unknown): boolean {
  const node = journeySchemaNode(root, schema);
  if (node.const !== undefined && value !== node.const) return false;
  if (node.enum && !node.enum.includes(value)) return false;
  if (node.type === 'string') {
    if (typeof value !== 'string') return false;
    if (node.minLength !== undefined && value.length < node.minLength) return false;
    if (node.pattern && !new RegExp(node.pattern).test(value)) return false;
  }
  if (node.type === 'array') {
    if (!Array.isArray(value)) return false;
    if (node.minItems !== undefined && value.length < node.minItems) return false;
    if (node.items && value.some(item => !journeySchemaAccepts(root, node.items as JourneyJsonSchema, item))) return false;
  }
  if (node.type === 'object') {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
    const record = value as Record<string, unknown>;
    for (const key of node.required ?? []) {
      if (!(key in record)) return false;
    }
    const known = new Set(Object.keys(node.properties ?? {}));
    if (node.additionalProperties === false && Object.keys(record).some(key => !known.has(key))) return false;
    for (const [key, child] of Object.entries(node.properties ?? {})) {
      if (key in record && !journeySchemaAccepts(root, child, record[key])) return false;
    }
  }
  return true;
}

void test('journey schema accepts an explain step and keeps the journey version', () => {
  const schema = loadSchema() as JourneyJsonSchema;
  const explain = {
    schemaVersion: '2026-09-10-ns5-journey-v1',
    baseRecords: [],
    journeys: [{
      journeyId: 'explainAccess',
      business: {
        actorRef: 'admin',
        title: 'First steps',
        goal: 'The person understands where the key comes from.',
        entry: { mode: 'coldStart' },
        steps: [{
          stepId: 'explainAccessKey',
          kind: 'explain',
          entity: 'Registration',
          title: 'Where the access key comes from',
          description: 'The person needs to understand that the key is created outside this app and pasted at registration.',
        }],
        outcome: {
          statement: 'The person knows where the key comes from.',
          evidence: ['The key source is stated.'],
        },
      },
    }],
  };
  assert.equal(journeySchemaAccepts(schema, schema, explain), true);
  const invented = structuredClone(explain);
  invented.journeys[0].business.steps[0].kind = 'invented';
  assert.equal(journeySchemaAccepts(schema, schema, invented), false);
  assert.equal(schema.properties?.schemaVersion?.const, '2026-09-10-ns5-journey-v1');
  const artifact = ns5JourneyFromDraft(drafts(explain)[0]);
  assert.equal(artifact.schemaVersion, '2026-09-10-ns5-journey-v1');
  assert.equal(artifact.business.steps[0]?.kind, 'explain');
});

function explainJourney(journeyId: string, steps: Record<string, unknown>[], actorRef = 'caixa'): Record<string, unknown> {
  return {
    journeyId,
    business: {
      actorRef,
      title: journeyId,
      goal: 'The person understands this point.',
      entry: { mode: 'coldStart' },
      steps,
      outcome: { statement: 'Understood.', evidence: ['The point is stated.'] },
    },
  };
}

function explainStep(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    stepId: 'explainAccessKey',
    kind: 'explain',
    entity: 'Registration',
    title: 'Where the key comes from',
    description: 'The person needs to understand that the key is created outside this app.',
    ...overrides,
  };
}

void test('gate accepts an explain step with stepId, entity, title and description', () => {
  const journeys = drafts({ journeys: [explainJourney('explainAccess', [explainStep()])] });
  const gate = validateNs5Journeys(journeys, { actors: ACTORS });
  assert.equal(gate.ok, true, gate.issues.map(issue => `${issue.code}: ${issue.message}`).join('\n'));
  assert.equal(ns5JourneyOperationKey(journeys[0]), '');
});

for (const field of ['effect', 'transitionRef', 'affects', 'handoffTo'] as const) {
  void test(`gate refuses ${field} on an explain step and says to remove it`, () => {
    const extra: Record<string, unknown> = {
      effect: { effect: 'update' },
      transitionRef: { transitionRef: 'activate' },
      affects: { affects: ['Mesa'] },
      handoffTo: { handoffTo: 'garcom' },
    }[field];
    // l4_p4_425 s3: the normalizer takes the field out; the gate still refuses a file that carries it.
    const journeys = drafts({ journeys: [explainJourney('explainAccess', [explainStep(extra)])] });
    const step = journeys[0].business.steps[0];
    assert.equal(step[field], undefined);
    Object.assign(step, extra);
    const gate = validateNs5Journeys(journeys, { actors: ACTORS });
    assert.equal(gate.ok, false);
    const issue = gate.issues.find(item => item.message.includes(`remove the field ${field}`));
    assert.ok(issue, gate.issues.map(item => item.message).join('\n'));
  });
}

void test('two explain-only journeys of one actor are not twins', () => {
  const journeys = drafts({
    journeys: [
      explainJourney('explainAccess', [explainStep()]),
      explainJourney('explainAgain', [explainStep({ stepId: 'explainPaste', title: 'Where to paste the key' })]),
    ],
  });
  assert.equal(validateNs5Journeys(journeys, { actors: ACTORS }).issues.some(issue => issue.code === 'NS5_JOURNEY_TWIN'), false);
});

void test('a journey with explain and operation steps is compared only by the operations', () => {
  const operation = actStep();
  const journeys = drafts({
    journeys: [
      explainJourney('closeWithNote', [explainStep(), operation]),
      explainJourney('closeAgain', [explainStep({ stepId: 'explainOther', entity: 'Mesa' }), operation]),
    ],
  });
  assert.equal(ns5JourneyOperationKey(journeys[0]), ns5JourneyOperationKey(journeys[1]));
  assert.equal(ns5JourneyOperationKey(journeys[0]).includes('explain'), false);
  assert.ok(validateNs5Journeys(journeys, { actors: ACTORS }).issues.some(issue => issue.code === 'NS5_JOURNEY_TWIN'));
});

void test('an actor whose only own step is explain has no exclusive step', () => {
  const inferred: Ns5ModuleActor = {
    actorId: 'cliente',
    kind: 'external',
    origin: 'inferred',
    title: 'Customer',
    description: 'Reads the explanation.',
  };
  const journeys = drafts({
    journeys: [
      explainJourney('cashierExplains', [explainStep()]),
      explainJourney('customerReads', [explainStep({ stepId: 'explainOwn', entity: 'Registration' })], 'cliente'),
    ],
  });
  const dropped = applyNs5InferredActorDrop(journeys, [...ACTORS, inferred]);
  assert.equal(dropped.droppedActorIds.includes('cliente'), true);
});

void test('unknown step kind lists the six kinds', () => {
  const journeys = drafts({ journeys: [explainJourney('explainAccess', [explainStep()])] });
  journeys[0].business.steps[0].kind = 'view' as Ns5JourneyDraft['business']['steps'][number]['kind'];
  const issue = validateNs5Journeys(journeys, { actors: ACTORS }).issues.find(item => item.code === 'NS5_JOURNEY_STEP_KIND');
  assert.ok(issue);
  assert.match(issue.message, /locate, inspect, act, decide, handoff or explain/);
});

void test('empty explain description does not ask for an observable result', () => {
  const journeys = drafts({ journeys: [explainJourney('explainAccess', [explainStep({ description: '  ' })])] });
  const issue = validateNs5Journeys(journeys, { actors: ACTORS }).issues.find(item => item.code === 'NS5_JOURNEY_STEP_DESCRIPTION');
  assert.ok(issue);
  assert.equal(issue.message.includes('observable result'), false);
  assert.match(issue.message, /what the person needs to understand/);
});

void test('human prompt carries the source request and module actors', () => {
  const human = buildNs5JourneysHumanPrompt({
    sourcePrompt: 'modulo comandaRestaurante, portugues. perfis: garcom e caixa.',
    userLanguage: 'pt',
    actors: ACTORS,
  });
  assert.match(human, /Source request/);
  assert.match(human, /garcom \(internal, named\)/);
  assert.match(human, /caixa \(internal, named\)/);
});

void test('journeys human prompt appends part 1 after the request and stays byte-identical without it', () => {
  const sourcePrompt = 'The clerk records the payment when the customer asks.';
  const part1 = 'The clerk closes the record when the customer pays.';
  const part2 = 'A loyalty balance the market would add.';
  const base = { sourcePrompt, userLanguage: 'en', actors: ACTORS };
  const today = buildNs5JourneysHumanPrompt(base);
  assert.equal(buildNs5JourneysHumanPrompt({ ...base, operationBlock: '' }), today);
  const block = [
    '## Client request, described further',
    'The client request has priority. The description that follows is a complement, and where they diverge the request wins.',
    '',
    part1,
  ].join('\n');
  const human = buildNs5JourneysHumanPrompt({ ...base, operationBlock: block });
  assert.ok(human.indexOf(part1) > human.indexOf(sourcePrompt));
  assert.equal(human.includes(part2), false);
  assert.match(human, /## Client request, described further/);
});

void test('l4_p4_464 s5: the base records come with the answer, and with them no journey of work is valid', () => {
  const answered = normalizeNs5JourneysPayload({ journeys: [], baseRecords: [{ name: 'Plano', why: 'oferecido' }, { name: 'Plano', why: 'outro' }] });
  assert.deepEqual(answered.baseRecords, [{ name: 'Plano', why: 'oferecido' }]);
  assert.equal(validateNs5Journeys([], { actors: ACTORS, baseRecords: answered.baseRecords }).ok, true);
  assert.equal(validateNs5Journeys([], { actors: ACTORS, baseRecords: [] }).ok, false);
});
