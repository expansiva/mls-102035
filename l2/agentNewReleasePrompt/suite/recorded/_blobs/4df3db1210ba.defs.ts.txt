/// <mls fileReference="_102047_/l4/comandaRestaurante/journeys/cancelTabItem.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const cancelTabItemJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "cancelTabItem",
  "business": {
    "actorRef": "garcom",
    "title": "Cancelar item da comanda",
    "goal": "Cancelar um item lançado por engano enquanto a comanda está aberta.",
    "entry": {
      "mode": "contextOrLookup"
    },
    "steps": [
      {
        "stepId": "locateOpenTab",
        "kind": "locate",
        "entity": "Tab",
        "title": "Localizar comanda aberta",
        "description": "Encontrar a comanda aberta que contém o item a corrigir."
      },
      {
        "stepId": "reviewTabItems",
        "kind": "inspect",
        "entity": "Tab",
        "title": "Ver itens da comanda",
        "description": "Conferir os itens lançados para identificar o item lançado por engano."
      },
      {
        "stepId": "cancelItem",
        "kind": "act",
        "entity": "TabItem",
        "effect": "transition",
        "transitionRef": "cancelItem",
        "title": "Cancelar item",
        "description": "Marcar o item como cancelado, mantendo o histórico na comanda aberta."
      }
    ],
    "outcome": {
      "statement": "O item lançado por engano foi cancelado e a comanda permanece aberta.",
      "evidence": [
        "Item marcado como cancelado",
        "Comanda permanece aberta"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type CancelTabItemJourneyType = typeof cancelTabItemJourney;

export default cancelTabItemJourney;
