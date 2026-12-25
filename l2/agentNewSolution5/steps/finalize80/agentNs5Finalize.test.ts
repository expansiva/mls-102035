/// <mls fileReference="_102035_/l2/agentNewSolution5/steps/finalize80/agentNs5Finalize.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { createAgent } from '/_102035_/l2/agentNewSolution5/agentNewSolution5.js';
import { markNs5Complete, nextNs5RunNn } from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import { NS5_STEP_HOOKS } from '/_102035_/l2/agentNewSolution5/helpers/ns5Dispatch.js';
import { loadNs5Defs, loadNs5FixtureJson, loadNs5OracleSources } from '/_102035_/l2/solution/testing/ns5RealFixtures.test.js';
import { buildSolutionRegistryModuleBlock } from '/_102035_/l2/solution/lib.js';
import type {
  Ns5AccessArtifact,
  Ns5IntegrationArtifact,
  Ns5JourneyArtifact,
  Ns5JourneyIndexArtifact,
  Ns5ModuleArtifact,
  Ns5OntologyAnyEntity,
  Ns5OntologyEntityArtifact,
  Ns5RulesArtifact,
  Ns5WorkflowsArtifact,
} from '/_102035_/l2/solution/types.js';
import type { Ns5OntologyAnyIndex } from '/_102035_/l2/solution/ontologyView.js';
import { collectNs5LifecycleSignal } from '/_102035_/l2/solution/gates/ontology30/contracts.js';
import {
  ensureConfigListsModule,
  NS5_FINALIZE_I2_ACT_WITHOUT_TRANSITION,
  NS5_FINALIZE_I2_POSSIBLE_MISSING_TRANSITION_REF,
  NS5_FINALIZE_I6_SYSTEM_TRANSITION_UNOWNED,
  NS5_FINALIZE_I7_ORPHAN_FILE,
  NS5_FINALIZE_I11_INBOUND_PENDING_IN_SIBLING,
  type Ns5OracleSources,
} from '/_102035_/l2/solution/gates/finalize80/contracts.js';
import { afterNs5FinalizePromptStep, beforeNs5FinalizePromptStep } from '/_102035_/l2/agentNewSolution5/steps/finalize80/agentNs5Finalize.js';
import { runNs5Oracle } from '/_102035_/l2/solution/gates/finalize80/gate.js';
import { formatNs5WorkflowsGate, validateNs5Workflows } from '/_102035_/l2/solution/gates/workflows50/gate.js';
import { isNs5OntologyV3Entity, ns5OntologyEntityViews } from '/_102035_/l2/solution/ontologyView.js';
import agendaClinicaConsulta from '/_102035_/l2/solution/fixtures/ontology30/agendaClinica-v3/Consulta.defs.js';
import type { Ns5OntologyEntityV3 } from '/_102035_/l2/solution/types.js';
import { ns5DefsOrphans, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import { NS5_FLOW_ID, ns5ResumeRefusal } from '/_102035_/l2/agentNewSolution5/helpers/ns5Core.js';
import { NS5_DEFS_WRITING_STEPS } from '/_102035_/l2/agentNewSolution5/helpers/ns5Compile.js';
import { NS5_PIPELINE_SCHEMA_VERSION, NS5_STEP_IDS } from '/_102035_/l2/solution/types.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function loadSources(name: 'comandaRestaurante.json' | 'ordenServicio.json'): Ns5OracleSources {
  return loadNs5OracleSources(name === 'comandaRestaurante.json' ? 'comandaRestaurante5' : 'ordenServicio5');
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function withLiftedPainel(sources: Ns5OracleSources): Ns5OracleSources {
  const journey = clone(loadNs5Defs<Ns5JourneyArtifact>(
    'fixtures/finalize80',
    'acompanharIndicadoresDaAcademia.defs.ts',
  ));
  const pipeline = loadNs5FixtureJson<{ liftedAggregateEntities: string[] }>(
    'fixtures/finalize80',
    'mensalidadesAcademia-ontology30-pipeline.json',
  );
  const details = loadNs5FixtureJson<Record<string, string>>(
    'fixtures/finalize80',
    'mensalidadesAcademia-module.details.json',
  );
  journey.business.actorRef = sources.access.actors[0].actorId;
  sources.journeys.push(journey);
  sources.journeyIndex.journeys.push({
    journeyId: journey.journeyId,
    actorRef: journey.business.actorRef,
    title: journey.business.title,
  });
  sources.liftedAggregateEntities = pipeline.liftedAggregateEntities;
  sources.module.details = details;
  return sources;
}

function withAcademiaEnrollment(
  sources: Ns5OracleSources,
  personStep: 'locate' | 'act',
): Ns5OracleSources {
  const aluno = clone(loadNs5Defs<Ns5OntologyEntityArtifact>(
    'fixtures/finalize80',
    'Aluno.defs.ts',
  ));
  const journey = clone(loadNs5Defs<Ns5JourneyArtifact>(
    'fixtures/finalize80',
    'matricularAlunoEmPlano.defs.ts',
  ));
  const mesa = sources.entities.find(entity => entity.entityId === 'Mesa')!;
  const comanda = sources.entities.find(entity => entity.entityId === 'Comanda')!;
  const plano: Ns5OntologyEntityArtifact = {
    ...clone(mesa),
    entityId: 'Plano',
    party: 'none',
    mdmSubtype: 'Product',
    storage: { ...clone(mesa.storage), mdmType: 'mensalidadesAcademia.Plano' },
  };
  const matricula: Ns5OntologyEntityArtifact = {
    ...clone(comanda),
    entityId: 'Matricula',
    party: 'none',
    lifecycleStates: [],
    transitions: [],
  };
  const actor = sources.access.actors.find(item => item.kind === 'internal')!;
  journey.business.actorRef = actor.actorId;
  const locate = journey.business.steps.find(step => step.stepId === 'localizarOuCadastrarAluno');
  if (locate) locate.kind = personStep;
  sources.entities.push(...ns5OntologyEntityViews([aluno, plano, matricula]));
  sources.ontologyIndex.entities.push('Aluno', 'Plano', 'Matricula');
  sources.journeys.push(journey);
  sources.journeyIndex.journeys.push({
    journeyId: journey.journeyId,
    actorRef: journey.business.actorRef,
    title: journey.business.title,
  });
  sources.access.grants.push({
    grantId: 'alunoCancelarPropriaMatricula',
    actorRef: sources.access.actors[0].actorId,
    title: sources.access.grants[0]?.title || 'Own student',
    description: sources.access.grants[0]?.description || 'Own student record.',
    entityRefs: ['Aluno'],
    dataScope: { mode: 'own', anchorEntity: 'Aluno', description: 'Own student record.' },
    disclosure: { mode: 'fullRecord', description: 'The student record.' },
  });
  return sources;
}

void test('I7 fails on the captured comandaRestaurante5 disk (19 journeys / index 4) and passes after reconcile', () => {
  const before = JSON.parse(
    readFileSync(path.join(HERE, 'fixtures/comandaRestaurante5-disk-before.json'), 'utf8'),
  ) as { journeys: string[]; ontology: string[] };
  const sources = clone(loadSources('comandaRestaurante.json'));
  assert.equal(before.journeys.filter(name => name !== 'index').length, 19);
  assert.equal(sources.journeyIndex.journeys.length, 4);
  const failing = runNs5Oracle({
    ...sources,
    journeyDiskFiles: before.journeys,
    ontologyDiskFiles: before.ontology,
  });
  assert.equal(failing.finalStatus, 'failed');
  const i7 = failing.errors.filter(issue => issue.code === NS5_FINALIZE_I7_ORPHAN_FILE);
  assert.ok(i7.some(issue => issue.path === 'journeys/' && /abrirComandaMesa/.test(issue.message)));
  assert.ok(i7.some(issue => issue.path === 'ontology/' && /Cardapio/.test(issue.message)));
  const afterJourneys = [
    'index',
    ...sources.journeyIndex.journeys.map(entry => entry.journeyId),
  ];
  const afterOntology = ['index', ...sources.ontologyIndex.entities];
  assert.deepEqual(
    ns5DefsOrphans(before.journeys, sources.journeyIndex.journeys.map(entry => entry.journeyId)).length,
    15,
  );
  const passing = runNs5Oracle({
    ...sources,
    journeyDiskFiles: afterJourneys,
    ontologyDiskFiles: afterOntology,
  });
  assert.equal(passing.finalStatus, 'passed', passing.errors.map(issue => `${issue.code} ${issue.message}`).join('\n'));
  assert.equal(passing.errors.filter(issue => issue.checkId === 'I7').length, 0);
  assert.equal(passing.checks.find(check => check.checkId === 'I7')?.status, 'passed');
});

void test('real comandaRestaurante5 sources pass I1–I10 without warnings', () => {
  const report = runNs5Oracle(loadSources('comandaRestaurante.json'));
  assert.equal(report.finalStatus, 'passed', report.errors.map(issue => `${issue.code} ${issue.path}: ${issue.message}`).join('\n'));
  assert.equal(report.errors.length, 0);
  assert.equal(report.warnings.length, 0);
  assert.equal(report.checks.find(check => check.checkId === 'I2')?.status, 'passed');
  assert.ok(report.checks.filter(check => check.checkId !== 'I2').every(check => check.status === 'passed'));
  assert.equal(report.checks.find(check => check.checkId === 'I9')?.status, 'passed');
  assert.equal(report.checks.find(check => check.checkId === 'I10')?.status, 'passed');
});

void test('real ordenServicio5 sources pass I1–I10: Cliente in capturarDatosRecepcion.affects is an internal write', () => {
  const sources = loadSources('ordenServicio.json');
  const reception = sources.journeys.find(journey => journey.journeyId === 'registrarRecepcionAparato')!;
  assert.equal(reception.business.steps[0].entity, 'OrdenServicio');
  assert.ok(reception.business.steps[0].affects?.includes('Cliente'));
  const report = runNs5Oracle(sources);
  assert.equal(report.finalStatus, 'passed', report.errors.map(issue => `${issue.code} ${issue.path}: ${issue.message}`).join('\n'));
  assert.equal(report.errors.length, 0);
  assert.ok(report.warnings.every(issue => issue.code === NS5_FINALIZE_I2_POSSIBLE_MISSING_TRANSITION_REF));
});

void test('I1 fails when a journey step names an unknown entity', () => {
  const sources = clone(loadSources('comandaRestaurante.json'));
  sources.journeys[0].business.steps[0].entity = 'Ghost';
  const report = runNs5Oracle(sources);
  assert.equal(report.finalStatus, 'failed');
  assert.ok(report.errors.some(issue => issue.code === 'NS5_FINALIZE_I1' && /Ghost/.test(issue.message)));
});

void test('I1 accepts PainelGerencial when ontology30 lifted it into module.details', () => {
  const sources = withLiftedPainel(clone(loadSources('comandaRestaurante.json')));
  const report = runNs5Oracle(sources);
  assert.equal(
    report.errors.filter(issue => issue.checkId === 'I1' && /PainelGerencial/.test(issue.message)).length,
    0,
    report.errors.map(issue => `${issue.code} ${issue.path}: ${issue.message}`).join('\n'),
  );
  sources.journeys[0].business.steps[0].affects = ['PainelGerencial'];
  const withAffects = runNs5Oracle(sources);
  assert.equal(
    withAffects.errors.filter(issue => issue.checkId === 'I1' && /PainelGerencial/.test(issue.message)).length,
    0,
    withAffects.errors.map(issue => `${issue.code} ${issue.path}: ${issue.message}`).join('\n'),
  );
});

void test('I1 still fails an unknown entity that was not lifted', () => {
  const sources = withLiftedPainel(clone(loadSources('comandaRestaurante.json')));
  sources.journeys[0].business.steps[0].entity = 'Ghost';
  const report = runNs5Oracle(sources);
  assert.ok(report.errors.some(issue => issue.code === 'NS5_FINALIZE_I1' && /Ghost/.test(issue.message)));
});

void test('I1 still fails a lifted id when module.details has no keys', () => {
  const sources = withLiftedPainel(clone(loadSources('comandaRestaurante.json')));
  delete sources.module.details;
  const report = runNs5Oracle(sources);
  assert.ok(report.errors.some(issue => issue.code === 'NS5_FINALIZE_I1' && /PainelGerencial/.test(issue.message)));
});

void test('I1 still fails PainelGerencial when it was not recorded as lifted', () => {
  const sources = withLiftedPainel(clone(loadSources('comandaRestaurante.json')));
  sources.liftedAggregateEntities = [];
  const report = runNs5Oracle(sources);
  assert.ok(report.errors.some(issue => issue.code === 'NS5_FINALIZE_I1' && /PainelGerencial/.test(issue.message)));
});

void test('loadSources reads ontology30 liftedAggregateEntities from pipeline.json', () => {
  const source = readFileSync(path.join(HERE, '../../helpers/ns5OracleSources.ts'), 'utf8');
  const load = source.slice(source.indexOf('async function readNs5OracleSources'));
  assert.match(load, /liftedAggregateEntities/);
  assert.match(load, /ontology30/);
});

void test('I2 uses ontology30 collectNs5LifecycleSignal without changing messages', () => {
  const sources = loadSources('comandaRestaurante.json');
  assert.equal(collectNs5LifecycleSignal(sources.journeys, 'Comanda').requiresTransitions, false);
  assert.equal(collectNs5LifecycleSignal(sources.journeys, 'ItemComanda').requiresTransitions, false);
  const report = runNs5Oracle(sources);
  assert.equal(report.errors.filter(issue => issue.code === 'NS5_FINALIZE_I2').length, 0);
});

void test('I2 warns when an act on a lifecycle entity omits transitionRef', () => {
  const sources = clone(loadSources('comandaRestaurante.json'));
  const step = sources.journeys.flatMap(journey => journey.business.steps).find(item => item.stepId === 'fecharComanda')!;
  delete step.effect;
  const report = runNs5Oracle(sources);
  assert.equal(report.errors.filter(issue => issue.checkId === 'I2').length, 0);
  assert.ok(report.warnings.some(issue =>
    issue.code === NS5_FINALIZE_I2_POSSIBLE_MISSING_TRANSITION_REF && /fecharComanda/.test(issue.message + issue.path),
  ));
});

void test('I2 fails a decide without two transitions from the same origin (task_6da10605 shape)', () => {
  const sources = clone(loadSources('ordenServicio.json'));
  const quote = sources.entities.find(entity => entity.entityId === 'Presupuesto')!;
  quote.lifecycleStates = [];
  quote.transitions = [];
  quote.mutability = 'appendOnly';
  const report = runNs5Oracle(sources);
  assert.equal(report.finalStatus, 'failed');
  assert.ok(report.errors.some(issue => issue.code === 'NS5_FINALIZE_I2'), report.errors.map(issue => `${issue.code} ${issue.path}: ${issue.message}`).join('\n'));
  const decide = report.errors.find(issue => /decidirRespuestaPresupuesto/.test(issue.message));
  assert.ok(decide, report.errors.map(issue => `${issue.path}: ${issue.message}`).join('\n'));
  assert.match(decide.message, /two transitions from the same origin state/);
});

void test('I2 does not apply to consultarMisOrdenes when it is locate then inspect', () => {
  const sources = clone(loadSources('ordenServicio.json'));
  const consult = loadNs5Defs<Ns5JourneyArtifact>('fixtures/finalize80', 'consultarMisOrdenes.defs.ts');
  assert.equal(consult.business.steps.some(step => step.kind === 'act' || step.kind === 'decide'), false);
  sources.journeys.push(consult);
  sources.journeyIndex.journeys.push({
    journeyId: consult.journeyId,
    actorRef: consult.business.actorRef,
    title: consult.business.title,
  });
  const report = runNs5Oracle(sources);
  assert.equal(report.errors.filter(issue => issue.checkId === 'I2').length, 0, report.errors.map(issue => `${issue.code} ${issue.message}`).join('\n'));
});

function levaDefs<T>(name: string): T {
  return loadNs5Defs<T>('fixtures/finalize80/leva', name);
}

function withStepIntent(
  journey: Ns5JourneyArtifact,
  stepId: string,
  patch: { effect?: 'create' | 'update' | 'transition'; transitionRef?: string },
): Ns5JourneyArtifact {
  const next = clone(journey);
  const step = next.business.steps.find(item => item.stepId === stepId);
  if (!step) throw new Error(`missing step ${stepId}`);
  Object.assign(step, patch);
  return next;
}

function i2OnlySources(
  moduleName: string,
  journeys: Ns5JourneyArtifact[],
  entities: Ns5OntologyEntityArtifact[],
): Ns5OracleSources {
  const actors = new Set<string>();
  for (const journey of journeys) {
    if (journey.business.actorRef) actors.add(journey.business.actorRef);
  }
  for (const entity of entities) {
    for (const transition of entity.transitions) {
      if (!Array.isArray(transition.by)) continue;
      for (const actor of transition.by) if (actor) actors.add(actor);
    }
  }
  return {
    module: {
      schemaVersion: '2026-09-10-ns5-module-v2',
      moduleName,
      title: moduleName,
      userLanguage: 'pt',
      productLanguages: ['pt'],
      defaultLanguage: 'pt',
      sourcePrompt: moduleName,
    },
    journeys,
    journeyIndex: {
      schemaVersion: '2026-09-10-ns5-journey-v1',
      moduleName,
      journeys: journeys.map(journey => ({
        journeyId: journey.journeyId,
        actorRef: journey.business.actorRef,
        title: journey.business.title,
      })),
      systemDecisions: [],
    },
    entities: ns5OntologyEntityViews(entities),
    ontologyIndex: {
      schemaVersion: '2026-09-11-ns5-ontology-v2',
      moduleName,
      businessDomain: moduleName,
      entities: entities.map(entity => entity.entityId),
      relationships: [],
      systemDecisions: [],
    },
    rules: { schemaVersion: '2026-09-10-ns5-rules-v1', moduleName, rules: [] },
    workflows: { schemaVersion: '2026-09-12-ns5-workflows-v2', moduleName, processes: [], journeyDecisions: [] },
    access: {
      schemaVersion: '2026-09-12-ns5-access-v3',
      moduleName,
      actors: [...actors].map(actorId => ({
        actorId,
        kind: 'internal' as const,
        origin: 'named' as const,
        title: actorId,
        description: actorId,
      })),
      grants: [],
    },
    integration: {
      schemaVersion: '2026-09-10-ns5-integration-v1',
      moduleName,
      inbound: [],
      outbound: [],
      plugins: [],
    },
  };
}

function i2Issues(report: ReturnType<typeof runNs5Oracle>, bucket: 'errors' | 'warnings') {
  return report[bucket].filter(issue => issue.checkId === 'I2');
}

void test('I1 fails an unknown transitionRef; I2 ignores it', () => {
  const sources = clone(loadSources('comandaRestaurante.json'));
  const step = sources.journeys.flatMap(journey => journey.business.steps).find(item => item.kind === 'act');
  assert.ok(step);
  step.effect = 'transition';
  step.transitionRef = 'ghostTransition';
  const report = runNs5Oracle(sources);
  assert.ok(report.errors.some(issue => issue.checkId === 'I1' && /ghostTransition/.test(issue.message)));
  assert.equal(report.errors.filter(issue => issue.code === NS5_FINALIZE_I2_ACT_WITHOUT_TRANSITION).length, 0);
});

void test('I2 passes leva acts with hand-placed effect', () => {
  const orden = runNs5Oracle(i2OnlySources(
    'ordenServicio',
    [levaDefs('entregarYfinalizarOrden.defs.ts')],
    [levaDefs('OrdenServicio.defs.ts')],
  ));
  assert.equal(i2Issues(orden, 'errors').length, 0, i2Issues(orden, 'errors').map(issue => issue.message).join('\n'));

  const clinica = runNs5Oracle(i2OnlySources(
    'agendaClinica',
    [levaDefs('registrarAtendimento.defs.ts')],
    [levaDefs('Consulta.defs.ts')],
  ));
  assert.equal(i2Issues(clinica, 'errors').length, 0, i2Issues(clinica, 'errors').map(issue => issue.message).join('\n'));

  const reembolso = runNs5Oracle(i2OnlySources(
    'reembolsoDespesas',
    [
      levaDefs('corrigirEreenviarDespesa.defs.ts'),
      levaDefs('registrarPagamentoDeDespesa.defs.ts'),
    ],
    [levaDefs('Despesa.defs.ts')],
  ));
  assert.equal(i2Issues(reembolso, 'errors').length, 0, i2Issues(reembolso, 'errors').map(issue => issue.message).join('\n'));
  assert.equal(i2Issues(reembolso, 'warnings').length, 0);

  const frota = runNs5Oracle(i2OnlySources(
    'manutencaoFrota',
    [levaDefs('tratarAlertaPreventivaVencida.defs.ts')],
    [levaDefs('OrdemManutencao.defs.ts')],
  ));
  assert.equal(i2Issues(frota, 'errors').length, 0, i2Issues(frota, 'errors').map(issue => issue.message).join('\n'));
  assert.equal(i2Issues(frota, 'warnings').length, 0);

  const evento = runNs5Oracle(i2OnlySources(
    'inscricaoEvento',
    [levaDefs('acompanharEexportarInscricoes.defs.ts')],
    [levaDefs('Evento.defs.ts')],
  ));
  assert.equal(i2Issues(evento, 'errors').length, 0, i2Issues(evento, 'errors').map(issue => issue.message).join('\n'));
  assert.equal(i2Issues(evento, 'warnings').length, 0);
});

void test('I2 accepts update without transitionRef but still rejects a transition by the wrong actor', () => {
  const journey = clone(levaDefs<Ns5JourneyArtifact>('corrigirEreenviarDespesa.defs.ts'));
  const entity = clone(levaDefs<Ns5OntologyEntityArtifact>('Despesa.defs.ts'));
  const step = journey.business.steps.find(item => item.stepId === 'corrigirDespesa')!;
  assert.equal(step.effect, 'update');
  assert.equal(step.transitionRef, undefined);
  const sources = i2OnlySources('reembolsoDespesas', [journey], [entity]);
  assert.equal(i2Issues(runNs5Oracle(sources), 'warnings').length, 0);

  const transition = entity.transitions.find(item => Array.isArray(item.by) && !item.by.includes(journey.business.actorRef))!;
  assert.ok(transition);
  step.effect = 'transition';
  step.transitionRef = transition.transitionId;
  const report = runNs5Oracle(sources);
  assert.ok(i2Issues(report, 'errors').some(issue =>
    issue.code === NS5_FINALIZE_I2_ACT_WITHOUT_TRANSITION && /does not include/.test(issue.message),
  ));
});

void test('I2 fails a transitionRef whose from is unreachable from source-SCC births', () => {
  const journey = withStepIntent(
    levaDefs('registrarPagamentoDeDespesa.defs.ts'),
    'registrarDataDePagamento',
    { effect: 'transition', transitionRef: 'recordPayment' },
  );
  const entity = clone(levaDefs<Ns5OntologyEntityArtifact>('Despesa.defs.ts'));
  entity.lifecycleStates = [...entity.lifecycleStates, { state: 'voided', reachedBy: 'time' }];
  const payment = entity.transitions.find(item => item.transitionId === 'recordPayment');
  assert.ok(payment);
  payment.from = ['voided'];
  const report = runNs5Oracle(i2OnlySources('reembolsoDespesas', [journey], [entity]));
  assert.ok(
    i2Issues(report, 'errors').some(issue =>
      issue.code === NS5_FINALIZE_I2_ACT_WITHOUT_TRANSITION && /registrarDataDePagamento/.test(issue.message),
    ),
    i2Issues(report, 'errors').map(issue => issue.message).join('\n'),
  );
});

void test('I3 fails when an actor has no grant', () => {
  const sources = clone(loadSources('comandaRestaurante.json'));
  sources.access.grants = sources.access.grants.filter(grant => grant.actorRef !== 'caixa');
  const report = runNs5Oracle(sources);
  assert.equal(report.finalStatus, 'failed');
  assert.ok(report.errors.some(issue => issue.code === 'NS5_FINALIZE_I3' && /caixa/.test(issue.message)));
});

void test('I4 on v2 ignores an uncited rule and fails an unknown ruleRef on a transition', () => {
  const sources = clone(loadSources('comandaRestaurante.json'));
  sources.rules.rules.push({
    ruleId: 'orphanHint',
    description: 'Not cited by any transition.',
  });
  const silent = runNs5Oracle(sources);
  assert.equal(silent.finalStatus, 'passed');
  assert.equal(silent.warnings.filter(issue => issue.checkId === 'I4').length, 0);
  const comanda = sources.entities.find(entity => entity.entityId === 'Comanda')!;
  comanda.transitions[0] = { ...comanda.transitions[0], ruleRefs: ['ghostRule'] };
  const report = runNs5Oracle(sources);
  assert.equal(report.finalStatus, 'failed');
  assert.ok(report.errors.some(issue => issue.code === 'NS5_FINALIZE_I4' && /ghostRule/.test(issue.message)));
});

void test('I5 fails an mdm entity without mdmSubtype', () => {
  const sources = clone(loadSources('comandaRestaurante.json'));
  const mesa = sources.entities.find(entity => entity.entityId === 'Mesa')!;
  delete mesa.mdmSubtype;
  const report = runNs5Oracle(sources);
  assert.equal(report.finalStatus, 'failed');
  assert.ok(report.errors.some(issue => issue.code === 'NS5_FINALIZE_I5' && /Mesa/.test(issue.message)));
});

void test('I5 fails an own grant whose non-mdm entity does not reach a person', () => {
  const sources = clone(loadSources('ordenServicio.json'));
  sources.ontologyIndex.relationships = [];
  const report = runNs5Oracle(sources);
  assert.equal(report.finalStatus, 'failed');
  assert.ok(report.errors.some(issue => issue.code === 'NS5_FINALIZE_I5' && /party:person/.test(issue.message)));
});

void test('I10 fails Plano without a writer; crud plus Aluno act passes; crud without internal grant fails', () => {
  const sources = withAcademiaEnrollment(clone(loadSources('comandaRestaurante.json')), 'act');
  const plano = sources.entities.find(entity => entity.entityId === 'Plano')!;
  plano.fields = [
    { fieldId: 'periodicidade', title: 'Period', type: 'string', required: true, description: 'Period.' },
    { fieldId: 'valor', title: 'Price', type: 'money', required: true, description: 'Price.' },
    { fieldId: 'diaVencimento', title: 'Due day', type: 'integer', required: true, description: 'Due day.' },
  ];
  const withoutWriter = runNs5Oracle(sources);
  assert.ok(
    withoutWriter.errors.some(issue => issue.checkId === 'I10' && /Plano/.test(issue.message) && /writer/.test(issue.message)),
    withoutWriter.errors.map(issue => `${issue.code} ${issue.message}`).join('\n'),
  );

  const viaAffects = clone(sources);
  const enroll = viaAffects.journeys.find(journey => journey.journeyId === 'matricularAlunoEmPlano');
  const act = enroll?.business.steps.find(step => step.kind === 'act');
  if (act) act.affects = [...(act.affects || []), 'Plano'];
  const affectsReport = runNs5Oracle(viaAffects);
  assert.equal(
    affectsReport.errors.filter(issue => issue.checkId === 'I10' && /Plano/.test(issue.message)).length,
    0,
    affectsReport.errors.map(issue => `${issue.code} ${issue.message}`).join('\n'),
  );

  const withCrud = clone(sources);
  const crudPlano = withCrud.entities.find(entity => entity.entityId === 'Plano')!;
  crudPlano.writer = 'crud';
  crudPlano.fields = plano.fields;
  const internal = withCrud.access.actors.find(actor => actor.kind === 'internal')!;
  withCrud.access.grants.push({
    grantId: 'recepcaoPlanos',
    actorRef: internal.actorId,
    title: 'Plans',
    description: 'Plan catalog.',
    entityRefs: ['Plano'],
    dataScope: { mode: 'organization', description: 'All plans.' },
    disclosure: { mode: 'fullRecord', description: 'Plan catalog.' },
  });
  const passing = runNs5Oracle(withCrud);
  assert.equal(
    passing.errors.filter(issue => issue.checkId === 'I10').length,
    0,
    passing.errors.map(issue => `${issue.code} ${issue.message}`).join('\n'),
  );

  const noGrant = clone(withCrud);
  noGrant.access.grants = noGrant.access.grants.filter(grant => !grant.entityRefs.includes('Plano'));
  const missingGrant = runNs5Oracle(noGrant);
  assert.ok(missingGrant.errors.some(issue => issue.checkId === 'I10' && /internal actor/.test(issue.message)));
});

void test('l4_p4_414: a crud entity that a journey writes passes the oracle', () => {
  const sources = withAcademiaEnrollment(clone(loadSources('comandaRestaurante.json')), 'act');
  const plano = sources.entities.find(entity => entity.entityId === 'Plano')!;
  plano.writer = 'crud';
  sources.access.grants.push({
    grantId: 'keeperPlans',
    actorRef: sources.access.actors.find(actor => actor.kind === 'internal')!.actorId,
    title: 'Plans',
    description: 'Plan catalog.',
    entityRefs: ['Plano', 'Matricula'],
    dataScope: { mode: 'organization', description: 'All plans.' },
    disclosure: { mode: 'fullRecord', description: 'Plan catalog.' },
  });

  const withAct = clone(sources);
  const enroll = withAct.journeys.find(journey => journey.journeyId === 'matricularAlunoEmPlano')!;
  enroll.business.steps.push({ stepId: 'registerPlan', kind: 'act', entity: 'Plano', effect: 'create', title: 'Register', description: 'Register.' });
  assert.deepEqual(runNs5Oracle(withAct).errors, []);
});

void test('I9 fails uniqueKeys that cite an unknown field and passes a real composite key', () => {
  const sources = clone(loadSources('comandaRestaurante.json'));
  const comanda = sources.entities.find(entity => entity.entityId === 'Comanda')!;
  comanda.uniqueKeys = [['ghostField', 'status']];
  const failing = runNs5Oracle(sources);
  assert.equal(failing.finalStatus, 'failed');
  assert.ok(failing.errors.some(issue => issue.checkId === 'I9' && /ghostField/.test(issue.message)));

  const passingSources = clone(loadSources('comandaRestaurante.json'));
  const item = passingSources.entities.find(entity => entity.entityId === 'ItemComanda')!;
  item.uniqueKeys = [['comanda', 'itemCardapio']];
  const passing = runNs5Oracle(passingSources);
  assert.equal(passing.errors.filter(issue => issue.checkId === 'I9').length, 0, passing.errors.map(issue => `${issue.code} ${issue.message}`).join('\n'));
});

void test('I6 warns when a handoff has no covering process', () => {
  const sources = clone(loadSources('comandaRestaurante.json'));
  const journey = sources.journeys[0];
  journey.business.steps.push({
    stepId: 'handToCashier',
    kind: 'handoff',
    entity: 'Comanda',
    handoffTo: 'caixa',
    title: 'Hand off',
    description: 'Pass the tab to the cashier.',
  });
  const report = runNs5Oracle(sources);
  assert.equal(report.finalStatus, 'passed');
  assert.ok(report.warnings.some(issue => issue.code === 'NS5_FINALIZE_I6' && /handToCashier/.test(issue.message)));
});

// --- ns5_49: `by: []` is the process's transition ---------------------------
// Since ns5_47 the v3 normalize writes "nobody in particular moves this" as `by: []`; the strings
// `'system'`/`'time'` survive only in v1/v2 artifacts. Both I2 and I6 read the empty list now.

void test('ns5_49: I6 warns on a by: [] transition no stage and no trigger owns', () => {
  const sources = clone(loadSources('comandaRestaurante.json'));
  const comanda = sources.entities.find(entity => entity.entityId === 'Comanda')!;
  comanda.lifecycleStates.push({ state: 'autoClosed', reachedBy: 'command' });
  comanda.transitions.push({
    transitionId: 'autoClose',
    from: ['aberta'],
    to: 'autoClosed',
    by: [],
    description: 'The process closes the tab.',
  });
  const report = runNs5Oracle(sources);
  assert.equal(report.finalStatus, 'passed');
  assert.ok(report.warnings.some(issue => issue.code === NS5_FINALIZE_I6_SYSTEM_TRANSITION_UNOWNED && /autoClose/.test(issue.message)));
});

void test('ns5_49: a mechanical stage may apply a by: [] transition, and I6 then falls silent', () => {
  const sources = clone(loadSources('comandaRestaurante.json'));
  const comanda = sources.entities.find(entity => entity.entityId === 'Comanda')!;
  comanda.lifecycleStates.push({ state: 'autoClosed', reachedBy: 'command' });
  comanda.transitions.push({
    transitionId: 'autoClose',
    from: ['aberta'],
    to: 'autoClosed',
    by: [],
    description: 'The process closes the tab.',
  });
  sources.workflows.processes.push({
    processId: 'fecharComandaAutomatico',
    title: 'Fechar comanda',
    description: 'Fecha a comanda.',
    trigger: { kind: 'event', event: 'Comanda.fecharComanda' },
    tasks: [{
      taskId: 'autoClose',
      kind: 'mechanical',
      entityRef: 'Comanda',
      effect: 'transition',
      transitionRef: 'autoClose',
      next: [],
      description: 'Fecha automaticamente.',
    }],
  });
  const report = runNs5Oracle(sources);
  assert.equal(
    report.errors.filter(issue => issue.code === NS5_FINALIZE_I2_ACT_WITHOUT_TRANSITION && /autoClose/.test(issue.message)).length,
    0,
    report.errors.map(issue => `${issue.code} ${issue.message}`).join('\n'),
  );
  assert.equal(report.warnings.some(issue => issue.code === NS5_FINALIZE_I6_SYSTEM_TRANSITION_UNOWNED && /autoClose/.test(issue.message)), false);
});

void test('ns5_49: a journey act is still refused on a by: [] transition (a person does not fire it)', () => {
  const journey = withStepIntent(
    levaDefs('registrarPagamentoDeDespesa.defs.ts'),
    'registrarDataDePagamento',
    { effect: 'transition', transitionRef: 'recordPayment' },
  );
  const entity = clone(levaDefs<Ns5OntologyEntityArtifact>('Despesa.defs.ts'));
  const payment = entity.transitions.find(item => item.transitionId === 'recordPayment');
  assert.ok(payment);
  payment.by = [];
  const report = runNs5Oracle(i2OnlySources('reembolsoDespesas', [journey], [entity]));
  assert.ok(
    i2Issues(report, 'errors').some(issue =>
      issue.code === NS5_FINALIZE_I2_ACT_WITHOUT_TRANSITION && /registrarDataDePagamento/.test(issue.message),
    ),
    i2Issues(report, 'errors').map(issue => issue.message).join('\n'),
  );
});

void test('I6 warns when a system/time transition is not owned by a stage or trigger', () => {
  const sources = clone(loadSources('comandaRestaurante.json'));
  const comanda = sources.entities.find(entity => entity.entityId === 'Comanda')!;
  comanda.lifecycleStates.push({ state: 'autoClosed', reachedBy: 'command' });
  comanda.transitions.push({
    transitionId: 'autoClose',
    from: ['aberta'],
    to: 'autoClosed',
    by: 'system',
    description: 'System closes the tab.',
  });
  const report = runNs5Oracle(sources);
  assert.equal(report.finalStatus, 'passed');
  assert.ok(report.warnings.some(issue => issue.code === NS5_FINALIZE_I6_SYSTEM_TRANSITION_UNOWNED && /autoClose/.test(issue.message)));
});

void test('I2 checks a mechanical transitionRef the same way as an act', () => {
  const sources = clone(loadSources('comandaRestaurante.json'));
  const comanda = sources.entities.find(entity => entity.entityId === 'Comanda')!;
  comanda.lifecycleStates.push({ state: 'autoClosed', reachedBy: 'command' });
  comanda.transitions.push({
    transitionId: 'autoClose',
    from: ['aberta'],
    to: 'autoClosed',
    by: 'system',
    description: 'System closes the tab.',
  });
  sources.workflows.processes.push({
    processId: 'fecharComandaAutomatico',
    title: 'Fechar comanda',
    description: 'Fecha a comanda.',
    trigger: { kind: 'event', event: 'Comanda.fecharComanda' },
    tasks: [{
      taskId: 'autoClose',
      kind: 'mechanical',
      entityRef: 'Comanda',
      effect: 'transition',
      transitionRef: 'autoClose',
      next: [],
      description: 'Fecha automaticamente.',
    }],
  });
  const report = runNs5Oracle(sources);
  assert.equal(
    report.errors.filter(issue => issue.code === NS5_FINALIZE_I2_ACT_WITHOUT_TRANSITION && /autoClose/.test(issue.message)).length,
    0,
    report.errors.map(issue => `${issue.code} ${issue.message}`).join('\n'),
  );
  assert.equal(report.warnings.some(issue => issue.code === NS5_FINALIZE_I6_SYSTEM_TRANSITION_UNOWNED && /autoClose/.test(issue.message)), false);
});

void test('I11 warns when inbound event is not published by the sibling; I12 checks outbound.on', () => {
  const sources = clone(loadSources('comandaRestaurante.json'));
  sources.siblings = [{
    moduleName: 'controleEstoque',
    roles: [],
    entities: [{ entityId: 'Product', kind: 'mdm', mdmSubtype: 'Product' }],
    events: [],
  }];
  sources.integration = {
    ...sources.integration,
    inbound: [{
      id: 'stockMoved',
      kind: 'event',
      from: 'controleEstoque',
      event: 'stockMoved',
      writes: [sources.entities[0].entityId],
      effect: 'create',
      description: 'Stock movement arrives.',
      entityRefs: [],
    }],
    outbound: [{
      id: 'tabClosed',
      kind: 'event',
      to: 'any',
      event: 'tabClosed',
      on: 'Ghost.create',
      description: 'Unknown entity.',
      entityRefs: [],
    }],
  };
  const report = runNs5Oracle(sources);
  assert.ok(report.warnings.some(issue => issue.code === NS5_FINALIZE_I11_INBOUND_PENDING_IN_SIBLING));
  assert.ok(report.errors.some(issue => issue.checkId === 'I12' && /Ghost/.test(issue.message)));
});

/** ns5_48: an alert stage owns no transition and no journey — I2 and I6 must stay quiet about it. */
void test('I12 accepts a plugin usedBy that points at an alert stage, and I2/I6 ignore the alert', () => {
  const sources = clone(loadSources('comandaRestaurante.json'));
  const actorRef = sources.access.actors[0].actorId;
  sources.workflows.processes.push({
    processId: 'avisarFechamento',
    title: 'Aviso mensal',
    description: 'Todo mes alguem fecha o caixa.',
    trigger: { kind: 'scheduled', schedule: 'todo mes, dia 1' },
    tasks: [{
      taskId: 'avisarCaixa',
      kind: 'alert',
      actorRef,
      next: [],
      description: 'Fechar o caixa do mes.',
    }],
  });
  sources.integration = {
    ...sources.integration,
    plugins: [{
      pluginId: 'calendar',
      usedBy: ['avisarFechamento.avisarCaixa'],
      description: 'Agenda o aviso.',
    }],
  };
  const report = runNs5Oracle(sources);
  assert.equal(report.errors.some(issue => issue.checkId === 'I12'), false,
    report.errors.map(issue => `${issue.code} ${issue.message}`).join('\n'));
  assert.equal(report.errors.some(issue => issue.checkId === 'I2' && /avisarCaixa/.test(issue.message)), false);
  assert.equal(report.warnings.some(issue => issue.checkId === 'I6' && /avisarCaixa/.test(issue.message)), false);
});

void test('I12 checks a call connection usedBy and entityRefs, and ignores serve usedBy prose', () => {
  const sources = clone(loadSources('comandaRestaurante.json'));
  const journey = sources.journeys[0];
  const step = journey.business.steps[0];
  const entityId = sources.entities[0].entityId;
  sources.integration = {
    ...sources.integration,
    connections: [
      {
        connectionId: 'cm',
        operationId: 'readAgent',
        direction: 'call',
        usedBy: [`${journey.journeyId}.${step.stepId}`],
        entityRefs: [entityId],
        effect: 'read',
        description: 'Reads one agent.',
      },
      {
        connectionId: 'cm',
        operationId: 'createAgent',
        direction: 'serve',
        usedBy: ['prose that is not a journey step'],
        entityRefs: [entityId],
        effect: 'create',
        description: 'An arrival creates the record.',
      },
    ],
  };
  const ok = runNs5Oracle(sources);
  assert.equal(ok.errors.some(issue => issue.checkId === 'I12'), false,
    ok.errors.map(issue => `${issue.code} ${issue.message}`).join('\n'));

  sources.integration.connections = [{
    connectionId: 'cm',
    operationId: 'readAgent',
    direction: 'call',
    usedBy: [`${journey.journeyId}.naoExiste`],
    entityRefs: ['Ghost'],
    effect: 'read',
    description: 'Bad refs.',
  }];
  const report = runNs5Oracle(sources);
  assert.ok(report.errors.some(issue => issue.checkId === 'I12' && /naoExiste/.test(issue.message)));
  assert.ok(report.errors.some(issue => issue.checkId === 'I12' && /Ghost/.test(issue.message)));
});

void test('I10 accepts writer inbound covered by a serve create connection', () => {
  const sources = clone(loadSources('comandaRestaurante.json'));
  const entity = sources.entities.find(item => item.entityId === 'Comanda')!;
  entity.writer = 'inbound';
  sources.integration = {
    ...sources.integration,
    connections: [{
      connectionId: 'cm',
      operationId: 'createAgent',
      direction: 'serve',
      usedBy: ['the cm asks this module to open the record'],
      entityRefs: ['Comanda'],
      effect: 'create',
      description: 'Opened by a connection.',
    }],
  };
  const report = runNs5Oracle(sources);
  assert.equal(
    report.errors.filter(issue => issue.checkId === 'I10' && /Comanda/.test(issue.message)).length,
    0,
    report.errors.map(issue => `${issue.code} ${issue.message}`).join('\n'),
  );
});

void test('I12 still rejects an unknown task under a process that carries an alert', () => {
  const sources = clone(loadSources('comandaRestaurante.json'));
  const actorRef = sources.access.actors[0].actorId;
  sources.workflows.processes.push({
    processId: 'avisarFechamento',
    title: 'Aviso mensal',
    description: 'Todo mes alguem fecha o caixa.',
    trigger: { kind: 'scheduled', schedule: 'todo mes, dia 1' },
    tasks: [{ taskId: 'avisarCaixa', kind: 'alert', actorRef, next: [], description: 'Fechar o caixa do mes.' }],
  });
  sources.integration = {
    ...sources.integration,
    plugins: [{
      pluginId: 'calendar',
      usedBy: ['avisarFechamento.naoExiste'],
      description: 'Agenda o aviso.',
    }],
  };
  const report = runNs5Oracle(sources);
  assert.ok(report.errors.some(issue => issue.checkId === 'I12' && /naoExiste/.test(issue.message)));
});

void test('I10 accepts writer inbound covered by inbound.writes', () => {
  const sources = clone(loadSources('comandaRestaurante.json'));
  const entity = sources.entities.find(item => item.entityId === 'Comanda')!;
  entity.writer = 'inbound';
  sources.integration = {
    ...sources.integration,
    inbound: [{
      id: 'openedElsewhere',
      kind: 'event',
      from: 'moduloOrigem',
      writes: ['Comanda'],
      effect: 'create',
      description: 'Opened elsewhere.',
      entityRefs: [],
    }],
  };
  const report = runNs5Oracle(sources);
  assert.equal(
    report.errors.filter(issue => issue.checkId === 'I10' && /Comanda/.test(issue.message)).length,
    0,
    report.errors.map(issue => `${issue.code} ${issue.message}`).join('\n'),
  );
});

void test('I1 resolves an affects path into an embedded child and fails an unknown one (ns5_43 T1/T5)', () => {
  const sources = clone(loadSources('comandaRestaurante.json'));
  const comanda = sources.entities.find(entity => entity.entityId === 'Comanda')!;
  const fieldId = comanda.fields[0].fieldId;
  const act = sources.journeys
    .flatMap(journey => journey.business.steps)
    .find(step => step.kind === 'act' && step.entity !== 'Comanda')!;

  act.affects = [`Comanda.${fieldId}`];
  const good = runNs5Oracle(sources);
  assert.equal(
    good.errors.filter(issue => issue.checkId === 'I1' && /Comanda/.test(issue.message)).length,
    0,
    good.errors.map(issue => `${issue.code} ${issue.message}`).join('\n'),
  );

  act.affects = ['Comanda.naoExisteEsteCampo'];
  const bad = runNs5Oracle(sources);
  assert.ok(
    bad.errors.some(issue => issue.checkId === 'I1' && /Unknown field Comanda\.naoExisteEsteCampo/.test(issue.message)),
    bad.errors.map(issue => `${issue.code} ${issue.message}`).join('\n'),
  );

  act.affects = ['NaoExiste.campo'];
  const unknownRoot = runNs5Oracle(sources);
  assert.ok(unknownRoot.errors.some(issue => issue.checkId === 'I1' && /Unknown entity NaoExiste/.test(issue.message)));
});

void test('I9 measures uniqueKeys against the stored columns of a v3 table, not the document (ns5_43 T5)', () => {
  const sources = clone(loadSources('comandaRestaurante.json'));
  const consulta = JSON.parse(JSON.stringify(agendaClinicaConsulta)) as Ns5OntologyEntityV3 & {
    uniqueKeys?: string[][];
  };
  consulta.uniqueKeys = [['profissionalId', 'scheduledAt']];
  sources.entities.push(...ns5OntologyEntityViews([consulta]));
  const ok = runNs5Oracle(sources);
  assert.equal(
    ok.errors.filter(issue => issue.checkId === 'I9' && /Consulta/.test(issue.path)).length,
    0,
    ok.errors.map(issue => `${issue.code} ${issue.message}`).join('\n'),
  );

  const drifted = clone(sources);
  const view = drifted.entities.find(entity => entity.entityId === 'Consulta')!;
  view.uniqueKeys = [['details.attendanceNote']];
  const bad = runNs5Oracle(drifted);
  assert.ok(
    bad.errors.some(issue => issue.checkId === 'I9' && /Unknown field details\.attendanceNote/.test(issue.message)),
    bad.errors.map(issue => `${issue.code} ${issue.message}`).join('\n'),
  );
});

/**
 * ns5_54. A `ddm` table is derived whole (`ontology30 contractsV3 markDerived`): nobody writes a summary,
 * so it has no written fields and I10 must not ask it for a writer. The same table with its marks removed
 * is the control — it is the one that must fail, or this case would be green for the wrong reason.
 */
void test('I10 asks no writer of a v3 table that is derived whole (ddm)', () => {
  const asDerivedTable = (): Ns5OntologyEntityV3 => {
    const table = JSON.parse(JSON.stringify(agendaClinicaConsulta)) as Ns5OntologyEntityV3;
    markDerivedDeep(table.record.fields as Record<string, { derived?: true; fields?: unknown }>);
    return table;
  };

  const derived = clone(loadSources('comandaRestaurante.json'));
  derived.entities.push(...ns5OntologyEntityViews([asDerivedTable()]));
  const derivedReport = runNs5Oracle(derived);
  assert.equal(
    derivedReport.errors.filter(issue => issue.checkId === 'I10' && /Consulta/.test(issue.path)).length,
    0,
    derivedReport.errors.map(issue => `${issue.code} ${issue.message}`).join('\n'),
  );

  const written = clone(loadSources('comandaRestaurante.json'));
  written.entities.push(...ns5OntologyEntityViews([
    JSON.parse(JSON.stringify(agendaClinicaConsulta)) as Ns5OntologyEntityV3,
  ]));
  const writtenReport = runNs5Oracle(written);
  assert.ok(
    writtenReport.errors.some(issue => issue.checkId === 'I10' && /Consulta/.test(issue.path) && /writer/.test(issue.message)),
    writtenReport.errors.map(issue => `${issue.code} ${issue.message}`).join('\n'),
  );
});

/** On a `ddm` every node of the record carries `derived`, branches included. */
function markDerivedDeep(fields: Record<string, { derived?: true; fields?: unknown }>): void {
  for (const field of Object.values(fields)) {
    field.derived = true;
    if (field.fields) markDerivedDeep(field.fields as Record<string, { derived?: true; fields?: unknown }>);
  }
}

void test('registry module block maps mdmSubtype to <mod>.<Entity>', () => {
  const sources = loadSources('comandaRestaurante.json');
  const block = buildSolutionRegistryModuleBlock({
    moduleName: sources.module.moduleName,
    actors: sources.access.actors,
    entities: sources.entities,
    updatedAt: '2026-09-10T00:00:00.000Z',
  });
  assert.deepEqual(
    block.roles.map(role => `${role.subtype} <- ${role.roleTag}`).sort(),
    ['Location <- comandaRestaurante5.Mesa', 'Product <- comandaRestaurante5.ItemCardapio'],
  );
  assert.deepEqual(block.actors.map(actor => actor.actorId), ['garcom', 'caixa']);
  assert.ok((block.entities || []).some(entity => entity.entityId === 'Comanda'));
  assert.deepEqual(block.events, []);
});

void test('ensureConfigListsModule writes moduleId without inventing navigation', () => {
  const config = ensureConfigListsModule({}, 'comandaRestaurante', 'pt-BR', 102047);
  const modules = config.modules as Array<{ moduleId: string; navigation: unknown[] }>;
  assert.equal(modules.length, 1);
  assert.equal(modules[0].moduleId, 'comandaRestaurante');
  assert.deepEqual(modules[0].navigation, []);
});

void test('nextNs5RunNn increments the newsolution5 slug', () => {
  assert.equal(nextNs5RunNn(['pipeline', 'finalize-report', 'run01_newsolution5']), '02');
  assert.equal(nextNs5RunNn(['run01_newsolution']), '01');
});

void test('markNs5Complete sets status complete and refuses a failed pipeline', () => {
  const now = '2026-09-10T12:00:00.000Z';
  const complete = markNs5Complete({
    schemaVersion: '2026-09-10-ns5-pipeline-v1',
    flowId: 'agentNewSolution5',
    moduleName: 'comandaRestaurante',
    status: 'inProgress',
    steps: {},
    sourcePrompt: 'x',
    invocation: { fast: true, module: 'comandaRestaurante', rebuildAll: false },
    updatedAt: now,
  }, now);
  assert.equal(complete.status, 'complete');
  assert.equal(complete.awaitingStep, undefined);
  const failed = markNs5Complete({ ...complete, status: 'failed' }, now);
  assert.equal(failed.status, 'failed');
});

void test('finalize80 is hooked and never mentions a CB/CF handoff', () => {
  assert.equal(typeof NS5_STEP_HOOKS.finalize80?.beforePromptStep, 'function');
  assert.equal(typeof NS5_STEP_HOOKS.finalize80?.afterPromptStep, 'function');
  const source = readFileSync(path.join(HERE, 'agentNs5Finalize.ts'), 'utf8');
  assert.doesNotMatch(source, /dispatchChangeBackendHandoff|agentChangeBackend|agentMaterializeL2|\/nochain/);
});

void test('l4_p4_284: the fit warns after the oracle, never changes the status, and writes its file only when there is a fit to keep', () => {
  const source = readFileSync(path.join(HERE, 'agentNs5Finalize.ts'), 'utf8');
  const hook = /export async function beforeNs5FinalizePromptStep[\s\S]*?\n\}\n/u.exec(source)?.[0] || '';
  assert.ok(hook.indexOf('runNs5Oracle(') < hook.indexOf('runIntegrationFit('));
  assert.ok(hook.indexOf('withIntegrationFitWarnings(') < hook.indexOf('writeJson(finalizeReportFile'));
  assert.match(hook, /if \(fitRun && shouldWriteIntegrationFit\(fitRun\.fit, fitRun\.previous\)\) \{\s*artifactPaths\.push\(await writeJson\(integrationFitFile\(moduleName\), fitRun\.fit\)\);/u);
  assert.match(hook, /report\.finalStatus !== 'passed'/u);
  assert.doesNotMatch(hook, /integrationFit[^\n]*finalStatus|finalStatus[^\n]*integrationFit/u);
});

void test('afterPromptStep fails because finalize80 is deterministic', async () => {
  const root: mls.msg.AIAgentStep = {
    type: 'agent',
    stepId: 1,
    interaction: null,
    stepTitle: 'plan',
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentNewSolution5',
    prompt: '',
    rags: [],
    planning: { planId: 'root', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  };
  const step: mls.msg.AIAgentStep = {
    type: 'agent',
    stepId: 80,
    interaction: { input: [], payload: [{ result: 'model reply' }] } as mls.msg.AIAgentStep['interaction'],
    stepTitle: 'Finalize',
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentNewSolution5',
    prompt: JSON.stringify({ planId: 'finalize80', moduleName: 'comandaRestaurante' }),
    rags: [],
    planning: { planId: 'finalize80', dependsOn: ['integration70-done'], executionMode: 'sequential', executionHost: 'client' },
  };
  const context = {
    message: { orderAt: 'msg-1', threadId: 'thread-1', content: '' },
    task: { PK: 'task-1', iaCompressed: { nextSteps: [root], longMemory: { moduleName: 'comandaRestaurante' } } },
  } as mls.msg.ExecutionContext;
  const intents = await afterNs5FinalizePromptStep(
    { agentName: 'agentNewSolution5' } as IAgentMeta,
    context,
    root,
    step,
    1,
  );
  const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.ok(status);
  assert.equal(status.status, 'failed');
  assert.match(String(status.traceMsg || ''), /deterministic/);
  assert.equal(status.cleaner, 'input_output');
});

void test('createAgent graph includes the finalize80 hook', () => {
  const agent = createAgent();
  assert.equal(typeof agent.beforePromptStep, 'function');
  assert.equal(NS5_STEP_HOOKS.finalize80?.beforePromptStep, beforeNs5FinalizePromptStep);
});

void test('fixture entities stay typed as ontology artifacts when cloned', () => {
  const sources = loadSources('comandaRestaurante.json');
  const entity = sources.entities[0];
  const journey: Ns5JourneyArtifact = sources.journeys[0];
  assert.equal(entity.kind, 'mdm');
  assert.equal(journey.business.steps[1].kind, 'act');
});

function tarefasDefs<T>(name: string): T {
  return loadNs5Defs<T>('fixtures/finalize80/tarefas', name);
}

void test('tarefas passa no workflows50 e no finalize80 (I1–I14) sem erro', () => {
  const journeyIndex = tarefasDefs<Ns5JourneyIndexArtifact>('journeys/index.defs.ts');
  const journeys = journeyIndex.journeys.map(entry =>
    tarefasDefs<Ns5JourneyArtifact>(`journeys/${entry.journeyId}.defs.ts`),
  );
  const entities = ['Tarefa', 'Lista'].map(entityId =>
    tarefasDefs<Ns5OntologyAnyEntity>(`ontology/${entityId}.defs.ts`),
  );
  const workflows = tarefasDefs<Ns5WorkflowsArtifact>('workflows.defs.ts');
  const ciclo = workflows.processes.find(process => process.processId === 'cicloTarefa');
  const prazos = workflows.processes.find(process => process.processId === 'avisarPrazos');
  assert.equal(ciclo?.room, 'exclusive');
  assert.deepEqual(ciclo?.tasks.find(task => task.taskId === 'aguardarAjuste')?.wake, { mode: 'periodic', every: 'P1D' });
  assert.equal(prazos?.room, 'person');
  const access = tarefasDefs<Ns5AccessArtifact>('access.defs.ts');
  const sources: Ns5OracleSources = {
    module: tarefasDefs<Ns5ModuleArtifact>('module.defs.ts'),
    journeys,
    journeyIndex,
    entities: ns5OntologyEntityViews(entities),
    ontologyIndex: tarefasDefs<Ns5OntologyAnyIndex>('ontology/index.defs.ts'),
    rules: tarefasDefs<Ns5RulesArtifact>('rules.defs.ts'),
    workflows,
    access,
    integration: tarefasDefs<Ns5IntegrationArtifact>('integration.defs.ts'),
    journeyDiskFiles: ['index', ...journeyIndex.journeys.map(entry => entry.journeyId)],
    ontologyDiskFiles: ['index', 'Tarefa', 'Lista'],
  };
  const gate = validateNs5Workflows(workflows.processes, {
    moduleName: 'tarefas',
    actorIds: access.actors.map(actor => actor.actorId),
    journeys,
    entities: sources.entities,
    journeyDecisions: workflows.journeyDecisions,
  });
  assert.equal(gate.ok, true, formatNs5WorkflowsGate(gate.issues));
  assert.equal(gate.issues.filter(issue => issue.severity === 'error').length, 0);
  const report = runNs5Oracle(sources);
  assert.equal(report.errors.length, 0, report.errors.map(issue => `${issue.checkId} ${issue.path}: ${issue.message}`).join('\n'));
  assert.equal(report.finalStatus, 'passed');
  for (const checkId of ['I1', 'I2', 'I3', 'I4', 'I5', 'I6', 'I7', 'I9', 'I10', 'I11', 'I12', 'I14']) {
    assert.equal(report.checks.find(check => check.checkId === checkId)?.status, 'passed', checkId);
  }
});

// l4_p4_108 rodada 1: the L4 the NS5 generated for `agents` (external entities of the cm).
function agentsDefs<T>(name: string, dir = 'fixtures/finalize80/agents'): T {
  return loadNs5Defs<T>(dir, name);
}

function agentsSources(dir = 'fixtures/finalize80/agents'): Ns5OracleSources {
  const journeyIndex = agentsDefs<Ns5JourneyIndexArtifact>('journeys/index.defs.ts', dir);
  const journeys = journeyIndex.journeys.map(entry =>
    agentsDefs<Ns5JourneyArtifact>(`journeys/${entry.journeyId}.defs.ts`, dir),
  );
  const ontologyIndex = agentsDefs<Ns5OntologyAnyIndex>('ontology/index.defs.ts', dir);
  const entityIds = (ontologyIndex as unknown as { entities: Array<{ entityId: string }> }).entities.map(row => row.entityId);
  const entities = entityIds.map(entityId => agentsDefs<Ns5OntologyAnyEntity>(`ontology/${entityId}.defs.ts`, dir));
  return {
    module: agentsDefs<Ns5ModuleArtifact>('module.defs.ts', dir),
    journeys,
    journeyIndex,
    entities: ns5OntologyEntityViews(entities),
    ontologyIndex,
    rules: agentsDefs<Ns5RulesArtifact>('rules.defs.ts', dir),
    workflows: agentsDefs<Ns5WorkflowsArtifact>('workflows.defs.ts', dir),
    access: agentsDefs<Ns5AccessArtifact>('access.defs.ts', dir),
    integration: agentsDefs<Ns5IntegrationArtifact>('integration.defs.ts', dir),
    journeyDiskFiles: ['index', ...journeyIndex.journeys.map(entry => entry.journeyId)],
    ontologyDiskFiles: ['index', ...entityIds],
  };
}

void test('l4_p4_108: agents (external entities) passes the finalize without transition lookups on the outside records', () => {
  const report = runNs5Oracle(agentsSources());
  assert.deepEqual(
    report.errors.map(issue => `${issue.checkId} ${issue.path}: ${issue.message}`),
    [],
  );
  assert.equal(report.finalStatus, 'passed');
});

void test('l4_p4_108: a step that moves an external record needs a call row naming it; the check is stronger, not weaker', () => {
  const sources = agentsSources();
  const without = clone(sources);
  const rows = (without.integration.connections || []) as Array<{ usedBy: string[]; direction: string }>;
  for (const row of rows) row.usedBy = row.usedBy.filter(use => use !== 'reviewAndActivateDraft.activateDraft');
  const report = runNs5Oracle(without);
  assert.deepEqual(
    report.errors.map(issue => `${issue.checkId} ${issue.path}`),
    ['I1 journeys.reviewAndActivateDraft.steps[5].entity'],
  );
  // a `serve` row never covers a step that calls out
  const asServe = clone(sources);
  for (const row of (asServe.integration.connections || []) as Array<{ usedBy: string[]; direction: string }>) {
    if (row.usedBy.includes('reviewAndActivateDraft.discardDraft')) row.direction = 'serve';
  }
  assert.deepEqual(
    runNs5Oracle(asServe).errors.map(issue => `${issue.checkId} ${issue.path}`),
    ['I1 journeys.reviewAndActivateDraft.steps[6].entity'],
  );
});

void test('l4_p4_109: a process trigger that is a serve operation of the connections is a known arrival; an invented one is not', () => {
  const base = agentsSources();
  const withTrigger = (event: string): Ns5OracleSources => {
    const sources = clone(base);
    sources.workflows.processes = [{
      processId: 'chooseNewTools', title: 'Choose new tools', description: 'Each agent gets its new tools.',
      trigger: { kind: 'event', event },
      tasks: [{ taskId: 'chooseTools', kind: 'llm', entityRef: 'AgentTool', effect: 'update', next: [], description: 'The model chooses.' }],
    }] as unknown as Ns5OracleSources['workflows']['processes'];
    return sources;
  };
  const triggerErrors = (event: string) => runNs5Oracle(withTrigger(event)).errors
    .filter(issue => issue.checkId === 'I1' && issue.path.endsWith('.trigger.event'));
  assert.deepEqual(triggerErrors('cm.agentDraftReady'), []);
  assert.equal(triggerErrors('cm.neverDelivered').length, 1);
});

void test('l4_p4_109 s3 r2: the agents L4 with a process triggered by a serve operation passes the finalize', () => {
  const report = runNs5Oracle(agentsSources('fixtures/finalize80/agents2'));
  assert.deepEqual(report.errors.map(issue => `${issue.checkId} ${issue.path}: ${issue.message}`.slice(0, 200)), []);
  assert.equal(report.finalStatus, 'passed');
});

void test('l4_p4_109 s3 r2: a record written by a process stage or a serve operation has a writer; one nobody writes still has none', () => {
  const sources = agentsSources('fixtures/finalize80/agents2');
  const i10 = (candidate: Ns5OracleSources) => runNs5Oracle(candidate).errors
    .filter(issue => issue.checkId === 'I10').map(issue => issue.path);
  assert.deepEqual(i10(sources), []);
  // no serve row and no process stage writes Tool any more: I10 charges it again
  const nobody = clone(sources);
  for (const row of (nobody.integration.connections || []) as Array<{ entityRefs?: string[] }>) {
    row.entityRefs = (row.entityRefs || []).filter(entity => entity !== 'Tool');
  }
  for (const process of nobody.workflows.processes) {
    for (const task of process.tasks as Array<{ entityRef?: string }>) {
      if (task.entityRef === 'Tool') task.entityRef = 'AgentTool';
    }
  }
  assert.deepEqual(i10(nobody), ['ontology.Tool.writer']);
});

void test('l4_p4_110: every act and inspect on an external entity names a call row; the L4 of agents (229d05b9) does, and a step without one is charged', () => {
  const sources = agentsSources('fixtures/finalize80/agents3');
  const i1 = (candidate: Ns5OracleSources) => runNs5Oracle(candidate).errors
    .filter(issue => issue.checkId === 'I1').map(issue => issue.path);
  assert.deepEqual(i1(sources), []);
  const without = (use: string): Ns5OracleSources => {
    const copy = clone(sources);
    for (const row of (copy.integration.connections || []) as Array<{ usedBy: string[] }>) {
      row.usedBy = row.usedBy.filter(item => item !== use);
    }
    return copy;
  };
  // an inspect (a read of AgentSimulation) and an act (a transition) are charged the same way
  const inspect = i1(without('reviewAndActivateDraft.simulateDraft'));
  assert.equal(inspect.length, 1);
  assert.match(inspect[0], /^journeys\.reviewAndActivateDraft\.steps\[\d+\]\.entity$/);
  const act = i1(without('changeMyConduct.changeConduct'));
  assert.equal(act.length, 1);
  assert.match(act[0], /^journeys\.changeMyConduct\.steps\[\d+\]\.entity$/);
});

void test('l4_p4_309: an explain step on an external entity asks for no call; act and inspect still do', () => {
  const sources = agentsSources('fixtures/finalize80/agents3');
  const i1 = (candidate: Ns5OracleSources) => runNs5Oracle(candidate).errors
    .filter(issue => issue.checkId === 'I1').map(issue => `${issue.path}: ${issue.message}`);
  const withExplain = clone(sources);
  const journey = withExplain.journeys.find(item => item.journeyId === 'reviewAndActivateDraft');
  assert.ok(journey);
  journey.business.steps.push({
    stepId: 'whyTheRecord',
    kind: 'explain',
    entity: 'AgentSimulation',
    title: 'Where the record comes from',
    description: 'The person needs to understand that this record lives outside the app.',
  });
  assert.equal(i1(withExplain).some(line => /whyTheRecord/.test(line)), false);
  assert.equal(
    runNs5Oracle(withExplain).errors.some(issue => issue.code === 'ENTITY_WITHOUT_GRANT' && /whyTheRecord/.test(issue.message)),
    false,
  );
  const without = (use: string): Ns5OracleSources => {
    const copy = clone(sources);
    for (const row of (copy.integration.connections || []) as Array<{ usedBy: string[] }>) {
      row.usedBy = row.usedBy.filter(item => item !== use);
    }
    return copy;
  };
  const inspect = i1(without('reviewAndActivateDraft.simulateDraft'));
  assert.equal(inspect.length, 1);
  assert.match(inspect[0], /needs a `call` row/);
  const act = i1(without('changeMyConduct.changeConduct'));
  assert.equal(act.length, 1);
  assert.match(act[0], /needs a `call` row/);
});

void test('l4_p4_140: I14 charges an external catalog entity with no call, and skips a connection the module declares', () => {
  const sources = agentsSources('fixtures/finalize80/agents3');
  const i14 = (candidate: Ns5OracleSources) => runNs5Oracle(candidate).errors.filter(issue => issue.checkId === 'I14');
  assert.deepEqual(i14(sources).map(issue => issue.path), []);

  const orphan = clone(sources);
  for (const row of orphan.integration.connections || []) {
    if (row.direction !== 'call' || !row.entityRefs) continue;
    row.entityRefs = row.entityRefs.filter(id => id !== 'AgentSimulation');
  }
  const charged = i14(orphan);
  assert.equal(charged.length, 1);
  assert.equal(charged[0]?.code, 'NS5_FINALIZE_I14');
  assert.equal(charged[0]?.path, 'ontology.AgentSimulation');
  assert.match(charged[0]?.message || '', /cm/);

  const declared = clone(sources);
  for (const view of declared.entities) {
    const source = view.source;
    if (isNs5OntologyV3Entity(source) && source.kind === 'external') source.connectionId = 'repoHost';
  }
  for (const row of declared.integration.connections || []) {
    if (row.direction === 'call') row.entityRefs = [];
  }
  assert.deepEqual(i14(declared), []);
});

const P439_PROJECT = 102999;
const P439_MODULE = 'cantinaInventada';

/** The disk of an invented module that passes: the comandaRestaurante5 sources under another name. */
function p439Disk() {
  const previous = (globalThis as { mls?: unknown }).mls;
  const files: Record<string, Ns5FileInfo & { status: string }> = {};
  const values = new Map<string, string>();
  const refused = new Set<string>();
  const key = (info: Ns5FileInfo) => `${info.project}:${info.level}:${info.folder}/${info.shortName}${info.extension}`;
  function add(info: Ns5FileInfo, value: string) {
    const at = key(info);
    values.set(at, value);
    return files[at] = {
      ...info, status: 'unchanged', versionRef: '1',
      getContent: async () => values.get(at) ?? '',
      getValueInfo: async () => ({ content: values.get(at) ?? '' }),
    } as typeof files[string];
  }
  (globalThis as { mls?: unknown }).mls = {
    actualProject: P439_PROJECT,
    events: { fireFileAction: () => undefined },
    stor: {
      files, getKeyToFile: key, addOrUpdateFile: async (info: Ns5FileInfo) => add(info, ''),
      localStor: {
        setContent: async (info: Ns5FileInfo, value: { content: string }) => { values.set(key(info), value.content); },
        deleteFile: async (info: Ns5FileInfo) => {
          if (refused.has(info.shortName)) throw new Error('disk says no');
          delete files[key(info)];
        },
      },
    },
  };
  const file = (folder: string, shortName: string, extension: string, value: unknown) => {
    const json = JSON.stringify(value).replaceAll('comandaRestaurante', P439_MODULE);
    add({ project: P439_PROJECT, level: 4, folder: folder ? `${P439_MODULE}/${folder}` : P439_MODULE, shortName, extension },
      extension === '.defs.ts' ? `export const value = ${json} as const;\n` : json);
  };
  const sources = loadSources('comandaRestaurante.json');
  file('', 'module', '.defs.ts', sources.module);
  file('journeys', 'index', '.defs.ts', sources.journeyIndex);
  for (const journey of sources.journeys) file('journeys', journey.journeyId, '.defs.ts', journey);
  file('ontology', 'index', '.defs.ts', sources.ontologyIndex);
  for (const entity of sources.entities) file('ontology', entity.entityId, '.defs.ts', entity.source);
  file('', 'rules', '.defs.ts', sources.rules);
  file('', 'workflows', '.defs.ts', sources.workflows);
  file('', 'access', '.defs.ts', sources.access);
  file('', 'integration', '.defs.ts', sources.integration);
  const at = '2026-12-23T00:00:00.000Z';
  const steps = Object.fromEntries(NS5_STEP_IDS.filter(id => id !== 'finalize80').map(id => [id, {
    status: 'approved', updatedAt: at,
    ...((NS5_DEFS_WRITING_STEPS as readonly string[]).includes(id) ? { compile: { status: 'clean', files: 1 } } : {}),
  }]));
  const pipeline = {
    schemaVersion: NS5_PIPELINE_SCHEMA_VERSION, flowId: NS5_FLOW_ID, moduleName: P439_MODULE, status: 'inProgress',
    sourcePrompt: 'cantina', invocation: {}, updatedAt: at, steps,
  };
  file('pipeline', 'pipeline', '.json', pipeline);
  file('pipeline', 'module10-draft', '.json', {});
  file('pipeline/improve/revisions', 'r1', '.json', {});
  add({ project: P439_PROJECT, level: 4, folder: `${P439_MODULE}Extra/pipeline`, shortName: 'pipeline', extension: '.json' }, '{}');
  const paths = () => Object.values(files).map(item => `${item.folder}/${item.shortName}${item.extension}`);
  return {
    refused,
    inPipeline: () => paths().filter(item => item.startsWith(`${P439_MODULE}/pipeline/`)).sort(),
    outside: () => paths().filter(item => !item.startsWith(`${P439_MODULE}/pipeline/`)).sort(),
    state: () => JSON.parse(values.get(`${P439_PROJECT}:4:${P439_MODULE}/pipeline/pipeline.json`) || 'null'),
    drop: (folder: string, shortName: string) => { delete files[`${P439_PROJECT}:4:${P439_MODULE}/${folder}/${shortName}.defs.ts`]; },
    restore: () => { (globalThis as { mls?: unknown }).mls = previous; },
  };
}

async function p439Run(done: boolean) {
  const anchor = { type: 'result', stepId: 90, planning: { planId: 'finalize80-done' } };
  const root = { type: 'agent', stepId: 1, status: 'waiting_human_input', nextSteps: done ? [anchor] : [] } as unknown as mls.msg.AIAgentStep;
  const step = { type: 'agent', stepId: 80, status: 'waiting_human_input', prompt: JSON.stringify({ moduleName: P439_MODULE }) } as unknown as mls.msg.AIAgentStep;
  const context = {
    message: { orderAt: 'msg-1', threadId: 'thread-1', content: '' },
    task: { PK: 'task-1', iaCompressed: { nextSteps: [root], longMemory: {} } },
  } as unknown as mls.msg.ExecutionContext;
  const intents = await beforeNs5FinalizePromptStep({ agentName: 'agentNewSolution5' } as IAgentMeta, context, root, step, 1);
  const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status' && intent.stepId === 80);
  const added = intents.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  return {
    status: status?.status,
    trace: String(status?.traceMsg || ''),
    result: added ? JSON.parse((added.step as mls.msg.AIResultStep).result || '{}') : null,
  };
}

void test('l4_p4_439 s2: a run that passed deletes pipeline/ and nothing else, and a second call ends well', async () => {
  const disk = p439Disk();
  try {
    const before = disk.outside();
    const run = await p439Run(false);
    assert.equal(run.status, 'completed', run.trace);
    assert.deepEqual(disk.inPipeline(), []);
    assert.deepEqual(before.filter(item => !disk.outside().includes(item)), []);
    assert.ok(Array.isArray(run.result.warnings));
    for (const warning of run.result.warnings) assert.deepEqual(Object.keys(warning), ['code', 'message']);
    const again = await p439Run(true);
    assert.equal(again.status, 'completed', again.trace);
    assert.equal(again.result, null);
    assert.deepEqual(disk.inPipeline(), []);
  } finally {
    disk.restore();
  }
});

void test('l4_p4_439 s2: a run that failed deletes nothing and /resume accepts it', async () => {
  const disk = p439Disk();
  try {
    disk.drop('journeys', 'index');
    const before = disk.inPipeline();
    const run = await p439Run(false);
    assert.equal(run.status, 'failed');
    for (const item of before) assert.ok(disk.inPipeline().includes(item), item);
    assert.equal(ns5ResumeRefusal(P439_MODULE, disk.state()), '');
  } finally {
    disk.restore();
  }
});

void test('l4_p4_439 s2: a file that cannot be deleted leaves the module approved and is named', async () => {
  const disk = p439Disk();
  try {
    disk.refused.add('module10-draft');
    const run = await p439Run(false);
    assert.equal(run.status, 'completed', run.trace);
    assert.match(run.trace, /l4\/cantinaInventada\/pipeline\/module10-draft\.json could not be deleted: disk says no/u);
    assert.equal(disk.state().status, 'complete');
    assert.equal(disk.state().steps.finalize80.status, 'approved');
  } finally {
    disk.restore();
  }
});

void test('l4_p4_439 s2: where the program removes folders, pipeline/ goes, and a file that holds it is only named', async () => {
  for (const held of [[] as string[], [`l4/${P439_MODULE}/pipeline/stray.bin`]]) {
    const disk = p439Disk();
    const calls: string[] = [];
    (mls.stor.localStor as unknown as { removeDir: unknown }).removeDir = (project: number, level: number, folder: string) => {
      calls.push(`${project}:l${level}/${folder}`);
      return held;
    };
    try {
      const run = await p439Run(false);
      assert.equal(run.status, 'completed', run.trace);
      assert.deepEqual(calls, [`${P439_PROJECT}:l4/${P439_MODULE}/pipeline`]);
      assert.equal(run.trace.includes('stray.bin'), held.length > 0, run.trace);
    } finally {
      disk.restore();
    }
  }
});

void test('l4_p4_439 s2: a removeDir that throws leaves the module approved and is named', async () => {
  const disk = p439Disk();
  (mls.stor.localStor as unknown as { removeDir: unknown }).removeDir = () => { throw new Error('disk says no to the folder'); };
  try {
    const run = await p439Run(false);
    assert.equal(run.status, 'completed', run.trace);
    assert.match(run.trace, /l4\/cantinaInventada\/pipeline\/ could not be deleted: disk says no to the folder/u);
    assert.deepEqual(disk.inPipeline(), []);
  } finally {
    disk.restore();
  }
});

void test('I2 charges a register step with the capabilities of its kind and place (l4_p4_464)', () => {
  const sources = clone(loadSources('comandaRestaurante.json'));
  const table = sources.entities.find(entity => entity.kind !== 'mdm' && entity.kind !== 'external');
  assert.ok(table);
  table.source = { capabilities: { create: 'c' } } as unknown as typeof table.source;
  const journey = sources.journeys[0];
  journey.business.steps = [{
    stepId: 'keepRecord', kind: 'crudDeactivate', entity: table.entityId, title: 'Keep', description: 'Keep.',
    deactivate: { where: 'organization', why: 'w', confirm: 'c' },
  }];
  sources.journeys = [journey];
  const messages = i2Issues(runNs5Oracle(sources), 'errors').map(issue => issue.message).filter(message => message.includes('keepRecord'));
  assert.equal(messages.length, 2);
  assert.match(messages[0], /table of the module and stops being used in module/);
  assert.match(messages[1], /needs the capabilities update\./);
});
