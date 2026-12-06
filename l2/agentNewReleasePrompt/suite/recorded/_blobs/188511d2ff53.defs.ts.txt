/// <mls fileReference="_102047_/l4/repoHost/journeys/writeFile.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const writeFileJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "writeFile",
  "business": {
    "actorRef": "administrador",
    "title": "Gravar arquivo",
    "goal": "Gravar um arquivo novo ou alterado no repositório com uma mensagem de registro.",
    "entry": {
      "mode": "contextOrLookup"
    },
    "steps": [
      {
        "stepId": "locateItem",
        "kind": "locate",
        "entity": "RepositoryItem",
        "title": "Localizar pasta ou arquivo",
        "description": "Localiza a pasta ou o arquivo do repositório onde o conteúdo será gravado."
      },
      {
        "stepId": "writeFileContent",
        "kind": "act",
        "entity": "File",
        "effect": "create",
        "title": "Gravar arquivo com mensagem",
        "description": "Grava um arquivo novo ou alterado no repositório com a mensagem de registro."
      }
    ],
    "outcome": {
      "statement": "Arquivo gravado no repositório com mensagem de registro.",
      "evidence": [
        "Arquivo gravado no repositório",
        "Mensagem de registro registrada"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type WriteFileJourneyType = typeof writeFileJourney;

export default writeFileJourney;
