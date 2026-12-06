/// <mls fileReference="_102047_/l4/repoHost/journeys/listRepositoryContent.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const listRepositoryContentJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "listRepositoryContent",
  "business": {
    "actorRef": "administrador",
    "title": "Listar pastas e arquivos",
    "goal": "Listar as pastas e os arquivos do repositório de conteúdo.",
    "entry": {
      "mode": "contextOrLookup"
    },
    "steps": [
      {
        "stepId": "chooseRepository",
        "kind": "locate",
        "entity": "Repository",
        "title": "Escolher repositório",
        "description": "Escolhe o repositório cujo conteúdo será listado."
      },
      {
        "stepId": "listItems",
        "kind": "inspect",
        "entity": "RepositoryItem",
        "title": "Listar pastas e arquivos",
        "description": "Exibe as pastas e os arquivos do repositório."
      }
    ],
    "outcome": {
      "statement": "Pastas e arquivos do repositório listados.",
      "evidence": [
        "Pastas do repositório exibidas",
        "Arquivos do repositório exibidos"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type ListRepositoryContentJourneyType = typeof listRepositoryContentJourney;

export default listRepositoryContentJourney;
