/// <mls fileReference="_102047_/l4/comandaRestaurante/journeys/garcomVerMesasEAbrirComanda.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const garcomVerMesasEAbrirComandaJourney = {
  "business": {
    "goal": "Ver as mesas do salão com a situação de cada uma (livre ou ocupada) e, na mesa, abrir a comanda ou continuar a comanda aberta.",
    "entry": {
      "mode": "coldStart"
    },
    "steps": [
      {
        "kind": "locate",
        "title": "Ver mesas do salão",
        "entity": "Table",
        "stepId": "locateTable",
        "description": "Ver as mesas do salão com a situação de cada uma: livre ou ocupada."
      },
      {
        "kind": "act",
        "title": "Abrir comanda",
        "effect": "create",
        "entity": "Tab",
        "stepId": "openTab",
        "description": "Abrir uma comanda para a mesa livre."
      },
      {
        "kind": "inspect",
        "title": "Continuar comanda aberta",
        "entity": "Tab",
        "stepId": "continueTab",
        "description": "Continuar a comanda já aberta da mesa ocupada."
      }
    ],
    "title": "Ver mesas e abrir comanda",
    "outcome": {
      "evidence": [
        "Mesas verificadas com situação livre ou ocupada",
        "Comanda aberta ou continuada na mesa"
      ],
      "statement": "As mesas do salão foram verificadas e a comanda da mesa foi aberta ou continuada."
    },
    "actorRef": "garcom"
  },
  "journeyId": "garcomVerMesasEAbrirComanda",
  "schemaVersion": "2026-09-10-ns5-journey-v1"
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type GarcomVerMesasEAbrirComandaJourneyType = typeof garcomVerMesasEAbrirComandaJourney;

export default garcomVerMesasEAbrirComandaJourney;
