/// <mls fileReference="_102047_/l4/repoHost/journeys/configureRepository.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const configureRepositoryJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "configureRepository",
  "business": {
    "actorRef": "administrador",
    "title": "Configurar repositório",
    "goal": "Configurar o repositório de conteúdo e a chave de acesso do serviço de hospedagem.",
    "entry": {
      "mode": "coldStart"
    },
    "steps": [
      {
        "stepId": "locateRepository",
        "kind": "locate",
        "entity": "Repository",
        "title": "Localizar repositório",
        "description": "Localiza a configuração do repositório de conteúdo a ser informada."
      },
      {
        "stepId": "informRepositoryAndKey",
        "kind": "act",
        "entity": "Repository",
        "effect": "update",
        "title": "Informar repositório e chave",
        "description": "Informa qual é o repositório e a chave de acesso do serviço de hospedagem."
      }
    ],
    "outcome": {
      "statement": "Repositório e chave de acesso configurados.",
      "evidence": [
        "Repositório configurado",
        "Chave de acesso registrada"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type ConfigureRepositoryJourneyType = typeof configureRepositoryJourney;

export default configureRepositoryJourney;
