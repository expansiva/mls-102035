/// <mls fileReference="_102047_/l4/conteudo/journeys/consultarHistorico.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const consultarHistoricoJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "consultarHistorico",
  "business": {
    "actorRef": "editor",
    "title": "Consultar histórico de publicações",
    "goal": "Ver o que cada pessoa publicou e quando",
    "entry": {
      "mode": "coldStart"
    },
    "steps": [
      {
        "stepId": "listarPublicacoes",
        "kind": "locate",
        "entity": "PublicationHistory",
        "title": "Listar publicações",
        "description": "Localizar o histórico de publicações de conteúdo."
      },
      {
        "stepId": "verDetalhes",
        "kind": "inspect",
        "entity": "PublicationHistory",
        "title": "Ver detalhes",
        "description": "Inspecionar autor e data de cada publicação."
      }
    ],
    "outcome": {
      "statement": "O editor consulta o histórico de publicações por pessoa e data.",
      "evidence": [
        "Lista de publicações com autor e data exibida"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type ConsultarHistoricoJourneyType = typeof consultarHistoricoJourney;

export default consultarHistoricoJourney;
