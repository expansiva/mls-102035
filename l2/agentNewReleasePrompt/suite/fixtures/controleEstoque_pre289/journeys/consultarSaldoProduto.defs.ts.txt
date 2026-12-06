/// <mls fileReference="_102047_/l4/controleEstoque/journeys/consultarSaldoProduto.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const consultarSaldoProdutoJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "consultarSaldoProduto",
  "business": {
    "actorRef": "estoquista",
    "title": "Consultar saldo por produto",
    "goal": "Acompanhar o saldo atual e a situação de estoque mínimo de um produto.",
    "entry": {
      "mode": "contextOrLookup"
    },
    "steps": [
      {
        "stepId": "localizarProduto",
        "kind": "locate",
        "entity": "Product",
        "title": "Localizar produto",
        "description": "Encontra o produto cujo saldo será consultado."
      },
      {
        "stepId": "verSaldoMinimo",
        "kind": "inspect",
        "entity": "Product",
        "title": "Ver saldo e mínimo",
        "description": "Mostra o saldo atual, o mínimo e a situação do produto, inclusive se está abaixo do mínimo."
      }
    ],
    "outcome": {
      "statement": "Saldo atual do produto conferido.",
      "evidence": [
        "Saldo atual e mínimo visíveis",
        "Situação de estoque mínimo identificada"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type ConsultarSaldoProdutoJourneyType = typeof consultarSaldoProdutoJourney;

export default consultarSaldoProdutoJourney;
