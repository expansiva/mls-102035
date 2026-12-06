/// <mls fileReference="_102047_/l4/controleEstoque/journeys/registrarEntrada.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const registrarEntradaJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "registrarEntrada",
  "business": {
    "actorRef": "estoquista",
    "title": "Registrar entrada",
    "goal": "Registrar a entrada de itens de um produto no estoque.",
    "entry": {
      "mode": "contextOrLookup"
    },
    "steps": [
      {
        "stepId": "localizarProduto",
        "kind": "locate",
        "entity": "Product",
        "title": "Localizar produto",
        "description": "Encontra o produto que receberá a entrada."
      },
      {
        "stepId": "registrarEntrada",
        "kind": "act",
        "entity": "StockMovement",
        "effect": "create",
        "title": "Registrar entrada",
        "description": "Registra a movimentação de entrada com quantidade e data; após registrada não pode ser alterada."
      }
    ],
    "outcome": {
      "statement": "Entrada registrada e saldo do produto atualizado.",
      "evidence": [
        "Movimentação de entrada registrada e imutável",
        "Saldo atual do produto acrescido da quantidade"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type RegistrarEntradaJourneyType = typeof registrarEntradaJourney;

export default registrarEntradaJourney;
