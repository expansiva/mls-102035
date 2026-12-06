/// <mls fileReference="_102047_/l4/controleEstoque/journeys/registrarSaida.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const registrarSaidaJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "registrarSaida",
  "business": {
    "actorRef": "estoquista",
    "title": "Registrar saída",
    "goal": "Registrar a saída de itens de um produto do estoque.",
    "entry": {
      "mode": "contextOrLookup"
    },
    "steps": [
      {
        "stepId": "localizarProduto",
        "kind": "locate",
        "entity": "Product",
        "title": "Localizar produto",
        "description": "Encontra o produto que terá a saída registrada."
      },
      {
        "stepId": "conferirSaldoAtual",
        "kind": "inspect",
        "entity": "Product",
        "title": "Conferir saldo atual",
        "description": "Mostra o saldo atual e o mínimo do produto para confirmar que há estoque suficiente antes da saída."
      },
      {
        "stepId": "registrarSaida",
        "kind": "act",
        "entity": "StockMovement",
        "effect": "create",
        "title": "Registrar saída",
        "description": "Registra a movimentação de saída com quantidade e data; após registrada não pode ser alterada."
      }
    ],
    "outcome": {
      "statement": "Saída registrada e saldo do produto atualizado.",
      "evidence": [
        "Movimentação de saída registrada e imutável",
        "Saldo atual do produto reduzido da quantidade"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type RegistrarSaidaJourneyType = typeof registrarSaidaJourney;

export default registrarSaidaJourney;
