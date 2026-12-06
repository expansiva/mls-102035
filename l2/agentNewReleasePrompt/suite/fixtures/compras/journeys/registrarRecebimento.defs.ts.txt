/// <mls fileReference="_102047_/l4/compras/journeys/registrarRecebimento.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const registrarRecebimentoJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "registrarRecebimento",
  "business": {
    "actorRef": "almoxarife",
    "title": "Registrar recebimento",
    "goal": "Registrar o recebimento total ou parcial do pedido de compra, dando entrada no estoque dos produtos recebidos.",
    "entry": {
      "mode": "fromNotification"
    },
    "steps": [
      {
        "stepId": "conferirPedido",
        "kind": "inspect",
        "entity": "PedidoCompra",
        "title": "Conferir pedido",
        "description": "Ver o pedido de compra, o fornecedor e a data prevista de entrega."
      },
      {
        "stepId": "registrarRecebimento",
        "kind": "act",
        "entity": "Recebimento",
        "effect": "create",
        "title": "Registrar recebimento",
        "description": "Registrar o recebimento total ou parcial e dar entrada no estoque dos produtos recebidos."
      }
    ],
    "outcome": {
      "statement": "Recebimento registrado e estoque atualizado com os produtos recebidos.",
      "evidence": [
        "Recebimento total ou parcial registrado",
        "Entrada no estoque dos produtos recebidos"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type RegistrarRecebimentoJourneyType = typeof registrarRecebimentoJourney;

export default registrarRecebimentoJourney;
