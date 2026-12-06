/// <mls fileReference="_102047_/l4/repoHost/journeys/index.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyIndexArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const repoHostJourneyIndex = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "moduleName": "repoHost",
  "journeys": [
    {
      "journeyId": "configureRepository",
      "actorRef": "administrador",
      "title": "Configurar repositório"
    },
    {
      "journeyId": "listRepositoryContent",
      "actorRef": "administrador",
      "title": "Listar pastas e arquivos"
    },
    {
      "journeyId": "readFile",
      "actorRef": "administrador",
      "title": "Ler arquivo"
    },
    {
      "journeyId": "writeFile",
      "actorRef": "administrador",
      "title": "Gravar arquivo"
    },
    {
      "journeyId": "reviewRepositoryChange",
      "actorRef": "administrador",
      "title": "Revisar mudança do repositório"
    }
  ],
  "systemDecisions": []
} as const satisfies Ns5Readonly<Ns5JourneyIndexArtifact>;

export type RepoHostJourneyIndexType = typeof repoHostJourneyIndex;

export default repoHostJourneyIndex;
