/// <mls fileReference="_102047_/l4/conteudo/journeys/index.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyIndexArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const conteudoJourneyIndex = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "moduleName": "conteudo",
  "journeys": [
    {
      "journeyId": "explorarConteudo",
      "actorRef": "editor",
      "title": "Explorar conteúdo"
    },
    {
      "journeyId": "editarSalvarArquivo",
      "actorRef": "editor",
      "title": "Editar e salvar arquivo"
    },
    {
      "journeyId": "criarConteudo",
      "actorRef": "editor",
      "title": "Criar novo conteúdo"
    },
    {
      "journeyId": "consultarHistorico",
      "actorRef": "editor",
      "title": "Consultar histórico de publicações"
    }
  ],
  "systemDecisions": []
} as const satisfies Ns5Readonly<Ns5JourneyIndexArtifact>;

export type ConteudoJourneyIndexType = typeof conteudoJourneyIndex;

export default conteudoJourneyIndex;
