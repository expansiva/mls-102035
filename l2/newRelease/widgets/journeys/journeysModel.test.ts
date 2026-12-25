/// <mls fileReference="_102035_/l2/newRelease/widgets/journeys/journeysModel.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import type { Ns5JourneyArtifact, Ns5JourneyIndexArtifact, Ns5OntologyEntityArtifact } from '../../../solution/types.js';
import { createNewReleaseTranslator, loadNewReleaseMessages } from '../../helpers/i18n.js';
import { JOURNEY_ICON_DEFAULTS, resolveNewReleaseIcon, withNewReleaseIcon } from '../shared/iconModel.js';
import { JOURNEY_STEP_KINDS,
  journeyStepKindOptions, journeyStepGroups, validNewJourneyStepId, journeyTransitions, moveJourney, moveJourneyStep, orderedJourneys, syncJourneyIndex } from './journeysModel.js';

const journey = (journeyId: string, actorRef = 'buyer'): Ns5JourneyArtifact => ({
  schemaVersion: '2026-09-10-ns5-journey-v1', journeyId,
  business: { actorRef, title: journeyId, goal: `Goal ${journeyId}`, entry: { mode: 'coldStart' }, steps: [
    { stepId: 'first', kind: 'locate', entity: 'Order', title: 'First', description: 'First result' },
    { stepId: 'second', kind: 'inspect', entity: 'Order', title: 'Second', description: 'Second result' },
  ], outcome: { statement: 'Done', evidence: ['Record'] } }, businessHash: 'sha256:test',
});

const index: Ns5JourneyIndexArtifact = {
  schemaVersion: '2026-09-10-ns5-journey-v1', moduleName: 'orders', systemDecisions: [], journeys: [
    { journeyId: 'one', actorRef: 'buyer', title: 'one' }, { journeyId: 'two', actorRef: 'seller', title: 'two' },
  ],
};

test('the editor offers every kind declared by Ns5JourneyStep', () => {
  const source = ts.createSourceFile('types.ts',
    readFileSync(new URL('../../../solution/types.ts', import.meta.url), 'utf8'), ts.ScriptTarget.Latest);
  const step = source.statements.filter(ts.isInterfaceDeclaration).find(node => node.name.text === 'Ns5JourneyStep');
  const kind = step?.members.filter(ts.isPropertySignature).find(member =>
    ts.isIdentifier(member.name) && member.name.text === 'kind')?.type;
  assert.ok(kind && ts.isUnionTypeNode(kind));
  const kinds = kind.types.map(type => {
    assert.ok(ts.isLiteralTypeNode(type) && ts.isStringLiteral(type.literal));
    return type.literal.text;
  });
  assert.deepEqual([...JOURNEY_STEP_KINDS].sort(), kinds.sort());
});

test('explain uses the journey step label for the selected language', async () => {
  for (const [language, label] of [['en', 'Explain'], ['pt', 'Explicar'], ['es', 'Explicar']]) {
    const t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, language));
    assert.equal(t('journeys.kind.explain'), label, language);
  }
});

test('the Slack onboarding journey shows four explanation steps in Portuguese', async () => {
  // Snapshot of the L4 proof journey from l4_p4_309.
  const slackJourney: Ns5JourneyArtifact = {
    business: {
      goal: "Explicar ao administrador, sem gravar nada, os primeiros passos para colocar o bot do Slack em funcionamento, da chave de acesso à primeira conversa.",
      icon: "map",
      entry: {
        mode: "coldStart"
      },
      steps: [
        {
          icon: "key",
          kind: "explain",
          title: "De onde vem a chave de acesso",
          entity: "SlackBot",
          stepId: "whereTheAccessKeyComesFrom",
          description: "Entender que a chave de acesso é criada no Slack, fora desta plataforma, e depois colada no registro do bot. Se der erro ao registrar, conferir se a chave foi gerada no Slack e copiada sem espaços ou caracteres a mais."
        },
        {
          icon: "plus",
          kind: "explain",
          title: "Registrar o bot",
          entity: "SlackBot",
          stepId: "registerTheBot",
          description: "Entender que o registro do bot pede o nome, o público, o agente que responde e a chave. Se der erro, conferir se todos esses dados foram preenchidos e se a chave é válida."
        },
        {
          icon: "check-circle",
          kind: "explain",
          title: "Conferir e ativar o bot",
          entity: "SlackBot",
          stepId: "checkAndActivateTheBot",
          description: "Entender que o bot só responde depois de ativado. Se ele não responder, conferir se foi ativado e se não está pausado ou desativado."
        },
        {
          icon: "message-circle",
          kind: "explain",
          title: "A primeira mensagem no Slack",
          entity: "SlackConversation",
          stepId: "firstMessageInSlack",
          description: "Entender que, ao enviar a primeira mensagem ao bot no Slack, a conversa passa a aparecer aqui. Se a conversa não aparecer, conferir se a mensagem foi enviada ao bot e se o bot está ativo."
        }
      ],
      title: "Primeiros passos com o Slack",
      outcome: {
        evidence: [
          "A jornada apenas explica e não cria ou altera entidade, campo, regra ou permissão.",
          "Cada etapa informa a intenção do ponto e o que conferir em caso de erro.",
          "A jornada pode ser aberta novamente a qualquer momento."
        ],
        statement: "O administrador entende os primeiros passos para deixar o bot do Slack funcionando, da chave de acesso à primeira conversa, sem que nada tenha sido gravado."
      },
      actorRef: "companyAdmin"
    },
    journeyId: "primeirosPassosComSlack",
    schemaVersion: "2026-09-10-ns5-journey-v1"
  };
  const t = createNewReleaseTranslator(await loadNewReleaseMessages(102035, 'pt'));
  const steps = journeyStepGroups(slackJourney).map(({ step }) => step);
  assert.deepEqual(
    steps.map(step => t(`journeys.kind.${step.kind}`)),
    ['Explicar', 'Explicar', 'Explicar', 'Explicar'],
  );

  const firstStep = steps[0];
  const fallback = JOURNEY_ICON_DEFAULTS[firstStep.kind];
  assert.equal(resolveNewReleaseIcon(firstStep.icon, fallback), 'key');
  const stepWithoutIcon = withNewReleaseIcon(firstStep, '');
  assert.equal(resolveNewReleaseIcon(stepWithoutIcon.icon, fallback), 'book-open');
});

test('journeys follow index order and reordering preserves their identity', () => {
  assert.deepEqual(orderedJourneys(index, [journey('two'), journey('one')]).map(item => item.journeyId), ['one', 'two']);
  assert.deepEqual(moveJourney(index, 'two', 'one').journeys.map(item => item.journeyId), ['two', 'one']);
});

test('editing one journey synchronizes only its catalogue row and can reorder steps', () => {
  const changed = { ...journey('one', 'manager'), business: { ...journey('one', 'manager').business, title: 'Approve order' } };
  const synced = syncJourneyIndex(index, changed);
  assert.deepEqual(synced.journeys[0], { journeyId: 'one', actorRef: 'manager', title: 'Approve order' });
  assert.deepEqual(synced.journeys[1], index.journeys[1]);
  assert.deepEqual(moveJourneyStep(changed, 'second', 'first').business.steps.map(step => step.stepId), ['second', 'first']);
});

test('transition options expose all exits but enable only transitions assigned to the actor', () => {
  const entity = {
    entityId: 'Order', transitions: [
      { transitionId: 'approve', from: ['open'], to: 'approved', by: ['buyer'], description: 'Approve' },
      { transitionId: 'expire', from: ['open'], to: 'expired', by: 'time', description: 'Expire' },
    ],
  } as Ns5OntologyEntityArtifact;
  assert.deepEqual(journeyTransitions([entity], 'Order', 'buyer').map(item => [item.transitionId, item.eligible]), [
    ['approve', true], ['expire', false],
  ]);
});

test('new step identities require lowerCamel and uniqueness without changing the journey', () => {
  const source = journey('one');
  const before = structuredClone(source);
  for (const id of ['', 'First', 'has space', 'has-dash', 'first']) assert.equal(validNewJourneyStepId(source, id), false, id);
  assert.equal(validNewJourneyStepId(source, 'reviewOrder2'), true);
  assert.deepEqual(source, before);
});

test('legacy steps remain sequential and explicit decision branches share one visual level', () => {
  const source = journey('one');
  assert.deepEqual(journeyStepGroups(source).map(group => [group.step.stepId, group.branches.length]), [['first', 0], ['second', 0]]);
  source.business.steps[0].kind = 'decide';
  source.business.steps[1].decisionRef = 'first';
  source.business.steps.push({ ...source.business.steps[1], stepId: 'other' });
  const groups = journeyStepGroups(source);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].branches.map(step => step.stepId), ['second', 'other']);
});

test('a register kind is offered only on a step that already is of it', () => {
  const business = ['locate', 'inspect', 'explain', 'act', 'decide', 'handoff'];
  assert.deepEqual(journeyStepKindOptions('act'), business);
  assert.deepEqual(journeyStepKindOptions('crud'), [...business, 'crud']);
  assert.deepEqual(journeyStepKindOptions('crudDeactivate'), [...business, 'crudDeactivate']);
});
