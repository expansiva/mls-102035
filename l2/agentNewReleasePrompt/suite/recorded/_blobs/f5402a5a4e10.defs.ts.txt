/// <mls fileReference="_102047_/l4/repoHost/journeys/readFile.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const readFileJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "readFile",
  "business": {
    "actorRef": "administrador",
    "title": "Ler arquivo",
    "goal": "Ler o conteúdo de um arquivo do repositório.",
    "entry": {
      "mode": "contextOrLookup"
    },
    "steps": [
      {
        "stepId": "locateFile",
        "kind": "locate",
        "entity": "File",
        "title": "Localizar arquivo",
        "description": "Localiza o arquivo do repositório a ser lido."
      },
      {
        "stepId": "readFileContent",
        "kind": "inspect",
        "entity": "File",
        "title": "Ler conteúdo do arquivo",
        "description": "Exibe o conteúdo do arquivo lido do repositório."
      }
    ],
    "outcome": {
      "statement": "Conteúdo do arquivo lido e exibido.",
      "evidence": [
        "Conteúdo do arquivo exibido"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type ReadFileJourneyType = typeof readFileJourney;

export default readFileJourney;
