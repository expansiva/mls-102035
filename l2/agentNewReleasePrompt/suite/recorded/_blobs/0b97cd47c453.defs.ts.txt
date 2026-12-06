/// <mls fileReference="_102047_/l4/comandaRestaurante/journeys/closeTab.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const closeTabJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "closeTab",
  "business": {
    "actorRef": "caixa",
    "title": "Fechar comanda",
    "goal": "Conferir o total, aplicar desconto, registrar o pagamento e liberar a mesa.",
    "entry": {
      "mode": "contextOrLookup"
    },
    "steps": [
      {
        "stepId": "locateOpenTab",
        "kind": "locate",
        "entity": "Tab",
        "title": "Localizar comanda aberta",
        "description": "Encontrar a comanda aberta que o cliente deseja fechar."
      },
      {
        "stepId": "reviewTotal",
        "kind": "inspect",
        "entity": "Tab",
        "title": "Conferir total",
        "description": "Conferir o total e os itens consumidos antes de fechar."
      },
      {
        "stepId": "applyDiscount",
        "kind": "act",
        "entity": "Tab",
        "effect": "update",
        "title": "Aplicar desconto",
        "description": "Registrar o desconto opcional sobre o total da comanda."
      },
      {
        "stepId": "registerPayment",
        "kind": "act",
        "entity": "Payment",
        "effect": "create",
        "title": "Registrar forma de pagamento",
        "description": "Registrar a forma de pagamento utilizada pelo cliente."
      },
      {
        "stepId": "closeTab",
        "kind": "act",
        "entity": "Tab",
        "effect": "transition",
        "transitionRef": "closeTab",
        "title": "Encerrar comanda",
        "description": "Encerrar a comanda e liberar a mesa para novos clientes."
      }
    ],
    "outcome": {
      "statement": "A comanda foi fechada, o pagamento registrado e a mesa está livre.",
      "evidence": [
        "Comanda fechada com total e desconto aplicados",
        "Forma de pagamento registrada",
        "Mesa liberada"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type CloseTabJourneyType = typeof closeTabJourney;

export default closeTabJourney;
