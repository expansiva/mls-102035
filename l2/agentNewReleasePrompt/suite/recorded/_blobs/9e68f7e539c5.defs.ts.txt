/// <mls fileReference="_102047_/l4/comandaRestaurante/journeys/gerenteCadastraEditaMesas.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const gerenteCadastraEditaMesasJourney = {
  "business": {
    "goal": "Cadastrar novas mesas e editar as mesas do salão.",
    "entry": {
      "mode": "coldStart"
    },
    "steps": [
      {
        "kind": "locate",
        "title": "Localizar mesa",
        "entity": "Table",
        "stepId": "locateTable",
        "description": "Encontrar a mesa do salão para cadastrar ou editar."
      },
      {
        "kind": "act",
        "title": "Cadastrar mesa",
        "effect": "create",
        "entity": "Table",
        "stepId": "createTable",
        "description": "Registrar uma nova mesa no salão."
      },
      {
        "kind": "act",
        "title": "Editar mesa",
        "effect": "update",
        "entity": "Table",
        "stepId": "updateTable",
        "description": "Alterar os dados de uma mesa existente."
      }
    ],
    "title": "Cadastrar e editar mesas",
    "outcome": {
      "evidence": [
        "Mesa cadastrada",
        "Mesa editada"
      ],
      "statement": "As mesas do salão estão cadastradas e atualizadas."
    },
    "actorRef": "gerente"
  },
  "journeyId": "gerenteCadastraEditaMesas",
  "schemaVersion": "2026-09-10-ns5-journey-v1"
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type GerenteCadastraEditaMesasJourneyType = typeof gerenteCadastraEditaMesasJourney;

export default gerenteCadastraEditaMesasJourney;
