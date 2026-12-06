/// <mls fileReference="_102047_/l4/controleEstoque/journeys/atenderAvisoEstoqueMinimo.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const atenderAvisoEstoqueMinimoJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "atenderAvisoEstoqueMinimo",
  "business": {
    "actorRef": "estoquista",
    "title": "Atender aviso de estoque mínimo",
    "goal": "Responder ao aviso de saldo abaixo do mínimo registrando a reposição do produto.",
    "entry": {
      "mode": "fromNotification"
    },
    "steps": [
      {
        "stepId": "conferirSaldoMinimo",
        "kind": "inspect",
        "entity": "Product",
        "title": "Conferir saldo e mínimo",
        "description": "Confirma o saldo atual abaixo do mínimo a partir da notificação recebida."
      },
      {
        "stepId": "registrarReposicao",
        "kind": "act",
        "entity": "StockMovement",
        "effect": "create",
        "title": "Registrar reposição",
        "description": "Registra a entrada de reposição para elevar o saldo do produto acima do mínimo."
      }
    ],
    "outcome": {
      "statement": "Reposição registrada e aviso atendido.",
      "evidence": [
        "Entrada de reposição registrada",
        "Saldo do produto acima do mínimo ou aviso encerrado"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type AtenderAvisoEstoqueMinimoJourneyType = typeof atenderAvisoEstoqueMinimoJourney;

export default atenderAvisoEstoqueMinimoJourney;
